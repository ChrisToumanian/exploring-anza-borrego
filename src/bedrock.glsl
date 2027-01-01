// World-anchored coordinates keep splits fixed when the chase camera turns.
// This origin preserves sub-centimetre UV precision on the Fish Creek walls.
const vec3 wallOrigin=vec3(32768.,128.,-2048.);
varying vec3 vStone;
varying float vRise;
const vec3 bedMean=vec3(.46333,.48537,.47188);
const vec3 grainMean=vec3(.49698,.49494,.49385);
vec3 stoneHash(float f){
    vec3 h=fract(f*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.xxy+h.yzz)*h.zyx);
}
// Vary the spacing of adjoining bedding planes. Between two contacts a
// resistant bed projects above a softer layer eroded back into the cliff.
// The distance to the closest contact stays continuous through every cell.
vec3 weatherBed(float s,float width){
    float b=floor(s);
    vec3 lo=stoneHash(b);
    b-=float(s<b+.15+.70*lo.x);
    lo=stoneHash(b);
    vec3 hi=stoneHash(b+1.);
    float t=s-b-.15-.70*lo.x;
    float lengthBed=1.+.70*(hi.x-lo.x);
    float farEdge=lengthBed-t;
    vec3 nearBed=t<farEdge?lo:hi;
    float nearest=min(t,farEdge);
    float w=.024+.083*nearBed.y;
    float cut=(1.-smoothstep(.0,w+width,nearest))*(.32+.68*nearBed.z)*w/(w+width);
    float slab=mix(lo.y,hi.y,smoothstep(.01,.19+width,t));
    float lip=smoothstep(.0,.17+width,t)*(1.-smoothstep(.06,.59,t))*lo.z;
    return vec3(slab-.5,cut,lip);
}
// Different cuts expose different inclinations. Long weak contacts die out
// in massive beds. Cross joints can terminate inside a layer. No location
// is assigned the distinctive geometry of the reconstructed fold.
vec3 warpRock(vec2 p){
    vec2 t=fract(p),i=floor(p);
    t=t*t*(3.-2.*t);
    float f=i.x+137.*i.y;
    return mix(mix(stoneHash(f),stoneHash(f+1.),t.x),
               mix(stoneHash(f+137.),stoneHash(f+138.),t.x),t.y)-.5;
}
// Broad transitions in the Split Mountain section, in relative metres.
// See docs/lithology.md for field stops and approximate unit boundaries.
// Red pebbly beds, angular megabreccia, lighter Lycium sandstone.
vec3 facies(vec3 p){
    vec3 variation=warpRock(vec2(p.x*.021+p.y*.033,p.z*.018));
    float along=p.z+variation.x*61.+.37*p.y;
    float corridor=1.-smoothstep(360.,665.,abs(p.x+.28*p.z+64.)+variation.y*84.);
    float debris=.36+.64*smoothstep(-1330.,-604.,along+2.25*p.y);
    float red=smoothstep(-1800.,-1410.,along)*(1.-smoothstep(48.,249.,along))*debris;
    float east=smoothstep(-136.,-66.,p.x+.23*(p.z-180.)+variation.y*21.);
    // The grey unit appears high on the east bank and descends to the wash.
    // The reference height follows a gentle rise southward along the floor.
    float above=p.y+4.-.009*(p.z-124.);
    float ledge=along+4.7*above+variation.z*42.;
    float breccia=smoothstep(26.,119.,ledge)*(1.-smoothstep(204.,344.,along))*(.15+.85*east);
    float light=smoothstep(143.,374.,along)*(1.-smoothstep(976.,1440.,along));
    return corridor*vec3(red*(1.-breccia),breccia,light);
}
// A single camera-independent envelope carries the buff stone beyond the
// photographic boundary. Coordinates follow the surveyed strike of the wall.
float nearFold(vec3 p){
    vec3 rel=p-vec3(-195.3,6.8,625.2);
    float station=dot(rel.xz,vec2(.6068,.7949));
    float depth=dot(rel.xz,vec2(.7949,-.6068));
    vec3 variation=warpRock(vec2(station*.093,rel.y*.123));
    float r=length(vec3(station,depth*2.,rel.y*1.16));
    return 1.-smoothstep(9.,32.,r+variation.x*4.8+variation.z*1.62);
}
vec3 rockBounce(vec3 n,float wall,vec3 light,vec3 pigment){
    float facing=dot(n,normalize(vec3(-.63,.54,.54)));
    vec3 bounce=mix(vec3(.17,.165,.19),vec3(.184,.208,.217),wall)
               +vec3(.192,.149,.106)*max(0.,facing);
    return (light+pigment*bounce)*(1.+wall*.28*facing);
}
// Sample one coherent strip of real rock at a time. The two horizontal
// projections meet continuously around corners. Vary scale, tilt and the
// relative strength of the three photographic sources over much larger areas.
vec3 shelfWeights(vec3 p){
    vec3 drift=warpRock(vec2(p.x*.085+p.y*.08,p.z*.102-p.y*.13));
    vec3 local=facies(p);
    vec3 w=vec3(.56,.48,.5)+drift*1.15;
    w+=vec3(.43,.04,-.12)*local.z+vec3(-.25,.38,.11)*local.y;
    w+=vec3(-.08,-.11,.27)*local.x;
    w=max(w,vec3(.02));
    return normalize(w*w);
}
vec4 shelfUV(vec3 p){
    vec3 v=warpRock(vec2(p.x*.050-p.z*.042,p.y*.097));
    vec3 t=warpRock(vec2(p.z*.037+p.x*.026,p.y*.069));
    float b=p.y+.177*p.x+.09*p.z+.86*v.y+.72*t.y;
    // Local drift disrupts both repeat axes on exposed sections.
    return vec4(p.z+v.x*2.73+t.x*1.36,b-.037*p.z,
                p.x+t.z*2.65+v.z*1.34,b-.08*p.x)*vec2(.074,.204).xyxy;
}
float bench(highp sampler2DArray photos,vec4 uv,float axis,vec3 weights,float level){
    vec3 z=textureLod(photos,vec3(uv.xy,1.),level).rgb;
    vec3 x=textureLod(photos,vec3(uv.zw,1.),level).rgb;
    return dot(mix(z,x,axis)-bedMean,weights)*inversesqrt(axis*axis+(1.-axis)*(1.-axis));
}
vec4 outcropField(highp sampler2DArray photos,vec3 p,float width,out vec3 grains){
    vec2 st=vec2(p.x*.72-p.z*.69,p.y+.132*p.x+.101*p.z);
    vec2 sj=vec2(p.z*.72+p.x*.69,p.y-.294*p.z+.211*p.x);
    vec3 warp=warpRock(st*.14)+.54*warpRock(sj*.22);
    vec3 a=textureLod(photos,vec3((st+warp.xy)*vec2(.066,.134),0.),4.).rgb-grainMean;
    vec3 b=textureLod(photos,vec3((sj+warp.zy)*vec2(.107,.211),1.),4.).rgb-bedMean;
    grains=a*1.54+b*1.21;
    float middle=smoothstep(-1300.,-760.,p.z)*(1.-smoothstep(-360.,210.,p.z));
    float inclined=smoothstep(-340.,200.,p.z)*(1.-smoothstep(860.,1360.,p.z));
    float access=smoothstep(-.34,.37,warp.r+.18*middle-.14*inclined+.28*grains.b);
    float abrasion=grains.r*.094+grains.g*.031;
    float bedding=p.y+.246*p.x+.108*p.z+warp.g*1.46+warp.r*.53+abrasion;
    float joints=p.x*.703-p.z*.601-p.y*.382+warp.b*1.13-grains.b*.117;
    vec3 shelf=weatherBed(bedding*.873,width*.873);
    vec3 split=weatherBed(joints*.497+113.,width*.497);
    float block=(1.-.57*access)*smoothstep(-.31,.14,warp.g+grains.g*.62);
    float recess=shelf.y*access+split.y*block;
    float relief=access*(shelf.x*1.78+shelf.z*.91)+block*split.x*1.4-recess*1.29;
    return vec4(relief,recess,shelf.x*access+split.x*.72*block,shelf.z*access);
}
