uniform highp sampler2DArray roadMap;

// Each RG8 texel in the static strip is one little-endian unsigned word.
// Keep the directory and vector payload on integer fetches, independent
// of the bilinear sampler used for tracks and the close asphalt pages.
int roadWord(int k){
    vec2 bytes=texelFetch(roadMap,ivec3(k&2047,k>>11,1),0).rg;
    return int(dot(bytes,vec2(255.,65280.))+.5);
}
float roadLine(float offset,float halfWidth,float aa){
    return clamp((halfWidth+aa-abs(offset))/(2.*aa),0.,min(1.,halfWidth/aa));
}
vec4 highway(vec2 p,vec2 dx,vec2 dz,float pixel,float d){
    ivec2 cell=ivec2(floor(p/64.));
    ivec2 page=(cell>>3)+ivec2(4,84);
    if(any(lessThan(page,ivec2(0)))||any(greaterThanEqual(page,ivec2(144,128))))return vec4(0.);
    int square=roadWord(page.x+144*page.y);
    if(square==0)return vec4(0.);
    int entry=roadWord(18432+64*(square-1)+(cell.x&7)+8*(cell.y&7));
    if(entry==0)return vec4(0.);
    int first=65536+6*(entry-1);
    int count=roadWord(first+4)&63;
    vec2 q=p-64.*vec2(cell)+224.;
    float best=144.,along=0.,len=0.,side=0.;
    int hit=0;
    vec2 lateral=vec2(0.);
    for(int j=0;j<count;j++){
        int k=first+6*j;
        vec2 a=vec2(roadWord(k),roadWord(k+1))/128.;
        vec2 b=vec2(roadWord(k+2),roadWord(k+3))/128.;
        vec2 e=b-a,u=q-a;
        float l2=max(.0001,dot(e,e));
        float t=clamp(dot(u,e)/l2,0.,1.);
        vec2 v=u-e*t;
        float squareDist=dot(v,v);
        if(squareDist<best){
            best=squareDist;
            hit=k;
            len=sqrt(l2);
            along=t*len;
            lateral=vec2(-e.y,e.x)/len;
            side=dot(v,lateral);
        }
    }
    if(hit==0)return vec4(0.);
    int meta=roadWord(hit+4),kind=(meta>>6)&3;
    // Project the pixel onto the road normal. At a shallow viewing angle
    // a pixel spans many metres along the road but only centimetres across.
    vec2 across=vec2(dot(dx,lateral),dot(dz,lateral));
    float aa=clamp(max(.44*pixel,.50*length(across)),.11,5.);
    float r=sqrt(best);
    float seal=roadLine(r,3.8,aa);
    float verge=roadLine(r,5.15,aa+.65);
    float coverage=seal+.58*max(0.,verge-seal);
    if(coverage<.001)return vec4(0.);
    vec3 tar=vec3(.086,.084,.082);
    if(d<1850.&&r<5.8){
        int gaps=roadWord(hit+5);
        if(along>=float(gaps&255)/32.&&len-along>=float(gaps>>8)/32.){
            // Keep the measured dash phase through a cell or page change.
            // Resolve an entire dash period to its painted fraction at grazing angles.
            float divider=0.;
            if(kind==0){
                divider=roadLine(r-.13,.058,aa)+roadLine(r+.13,.058,aa);
            }else if(kind>=2){
                float station=along+float(meta>>8)*(14.6304/255.);
                vec2 tangent=vec2(lateral.y,-lateral.x);
                float extent=length(vec2(dot(dx,tangent),dot(dz,tangent)));
                float dash=roadLine(mod(station+5.4864,14.6304)-7.3152,1.8288,max(.1,.5*extent));
                divider=roadLine(r,.073,aa)*mix(dash,.25,smoothstep(4.,11.,extent));
            }
            float edge=roadLine(r-3.27,.073,aa);
            vec3 gold=vec3(.66,.408,.061),ivory=vec3(.745,.723,.676);
            float opacity=.78*(1.-smoothstep(740.,1850.,d));
            tar=mix(tar,kind==0?gold:ivory,divider*opacity);
            tar=mix(tar,kind!=0&&side<0.?gold:ivory,edge*opacity);
        }
    }
    vec3 colour=mix(vec3(.184,.158,.127),tar,seal/coverage);
    // Keep the channel clear underneath the separate SR 86 decks.
    // Start replacing them before the last span is removed at 520 m.
    if(kind==3)coverage*=smoothstep(360.,510.,d);
    // The smallest terrain budget starts using the horizon shader at
    // 6.4 km on an axial view. Finish the fade inside that shared radius.
    coverage*=smoothstep(174.,216.,d)*(1.-smoothstep(3900.,6100.,d));
    return vec4(colour,coverage);
}
