// Estimate the physical slope from the registered depth, rather than
// differentiating triangles stretched across a near-vertical DEM cell.
// A five-tap stencil at a fixed scale in metres also works at LOD joins.
vec3 plateSample(vec3 coord,float layer,vec2 size,vec3 right,vec3 up,
                 vec2 dx,vec2 dy,inout vec3 slope){
    if(coord.z<.001)return vec3(0.);
    vec2 cell;
    float flip;
    vec3 w=splitCell(coord.xy,cell,flip);
    vec3 rock=vec3(0.);
    vec3 h=vec3(.071/size,0.);
    float level=3.38;
    vec2 diff=vec2(0.);
    for(int k=0;k<3;k++){
        if(w[k]<=0.)continue;
        float scale;
        vec3 q=splitAddress(coord.xy,cell,flip,k,layer,scale);
        rock+=w[k]*textureGrad(rockFields,q,dx*scale,dy*scale).rgb;
        // Retain the seam colour even when its contribution to the
        // shading normal is too small to justify four extra fetches.
        float share=w[k]*coord.z;
        if(share<=.028)continue;
        float u=textureLod(rockFields,q+h.xzz,level).r-textureLod(rockFields,q-h.xzz,level).r;
        float v=textureLod(rockFields,q+h.zyz,level).r-textureLod(rockFields,q-h.zyz,level).r;
        diff+=w[k]*scale*smoothstep(.028,.098,share)*vec2(u,v);
    }
    slope+=coord.z*(diff.x*right+diff.y*up)*((1.21+1.03*vBank.z)/.142);
    return rock*coord.z;
}

void splitSurface(highp sampler2DArray fields,vec2 edge,float d,vec3 slope,
                  vec3 dx,vec3 dy,float matched,vec3 unit,
                  float ground,float packedSand,float chips,
                  inout vec3 colour,inout vec3 normal,inout vec3 sky,vec3 tracks){
    float region=splitDetail*smoothstep(0.,32.,min(edge.x,edge.y))*(1.-smoothstep(89.,177.,d));
    float amount=vPlateA.z+vPlateB.z+vPlateC.z+vPlateD.z+vPlateE.z+vPlateF.z;
    vec2 ax=dFdx(vPlateA.xy),ay=dFdy(vPlateA.xy);
    vec2 bx=dFdx(vPlateB.xy),by=dFdy(vPlateB.xy);
    vec2 cx=dFdx(vPlateC.xy),cy=dFdy(vPlateC.xy);
    vec2 ex=dFdx(vPlateD.xy),ey=dFdy(vPlateD.xy);
    vec2 fx=dFdx(vPlateE.xy),fy=dFdy(vPlateE.xy);
    vec2 gx=dFdx(vPlateF.xy),gy=dFdy(vPlateF.xy);
    vec2 travelX=dFdx(vTravel),travelY=dFdy(vTravel);
    if(region>0.&&amount>.01){
        vec3 g=vec3(0.);
        vec3 stone=plateSample(vPlateA,4.,vec2(17.2,6.28),vec3(.77,.11,-.638),vec3(-.023,1.,.019),ax,ay,g);
        stone+=plateSample(vPlateB,5.,vec2(24.8,8.45),vec3(.638,-.13,.77),vec3(-.109,1.,-.132),bx,by,g);
        stone+=plateSample(vPlateC,6.,vec2(26.2,8.62),vec3(0.,.13,-1.),vec3(.054,1.,.39),cx,cy,g);
        stone+=plateSample(vPlateD,7.,vec2(15.4,5.2),vec3(1.,-.33,-.25),vec3(-.065,1.,-.029),ex,ey,g);
        stone+=plateSample(vPlateE,8.,vec2(17.,6.),vec3(1.,.17,.28),vec3(-.092,1.,.018),fx,fy,g);
        stone+=plateSample(vPlateF,9.,vec2(24.,8.),vec3(.21,0.,-1.),vec3(0.,1.,.34),gx,gy,g);
        stone/=amount;
        // Separate narrowly inked cracks in the distant phone frame from
        // the softer contrast of the closer, obliquely lit SLR frames.
        stone.g=mix(stone.g,.5,.34*vPlateF.z/amount);
        vec3 ledge=splitContact(vBedding.x)*vBedding.y;
        g+=ledge.z*vec3(-.128,1.,-.041)*1.24;
        if(vBedding.w>.001){
            vec3 lip=splitContact(vBedding.z)*vBedding.w;
            g+=lip.z*vec3(.362,1.,-.3)*1.09;
            ledge.y+=.79*lip.y;
        }
        vec3 outward=vec3(vBank.x,0.,vBank.y);
        vec3 plane=normalize(slope*max(.45,1.+dot(g,outward))-g*dot(slope,outward));
        vec3 grit=warpRock(vStone.xz*.49+vStone.y*vec2(.56,-.29));
        vec3 mass=warpRock(vStone.xz*.071+vStone.y*vec2(.043,.018));
        vec3 tint=vec3(.292,.243,.193)*mix(vec3(1.),vec3(1.,.79,.69),unit.x);
        tint*=mix(vec3(1.),vec3(.67,.71,.77),unit.y);
        tint*=mix(vec3(1.),vec3(1.09,1.105,1.12),unit.z);
        // Let the photograph carry the large fractures. World-space
        // projections keep the fine grain crisp across the return faces.
        vec3 sand=vec3(0.);
        if(d<41.){
            vec3 texels=plane*plane;
            vec2 scale=vec2(.43,1.15);
            vec3 x=textureGrad(rockFields,vec3(vStone.zy*scale,1.),dx.zy*scale,dy.zy*scale).rgb;
            vec3 z=textureGrad(rockFields,vec3(vStone.xy*scale,1.),dx.xy*scale,dy.xy*scale).rgb;
            vec3 y=textureGrad(rockFields,vec3(vStone.xz*scale,1.),dx.xz*scale,dy.xz*scale).rgb;
            // Remove the low frequencies of the grain source so its bedding
            // cannot draw a second set of fractures through the larger slabs.
            x-=textureLod(rockFields,vec3(vStone.zy*scale,1.),4.2).rgb;
            y-=textureLod(rockFields,vec3(vStone.xz*scale,1.),4.2).rgb;
            z-=textureLod(rockFields,vec3(vStone.xy*scale,1.),4.2).rgb;
            sand=(x*texels.x+y*texels.y+z*texels.z)*(1.-smoothstep(18.,41.,d));
        }
        // Where a single plane dominates let its natural hairline joints
        // carry the definition. Competing seams soften a whole exposure.
        float single=max(vPlateA.z,vPlateC.z)/amount;
        // The photographs already contain shadows. Compress that part
        // of their contrast before shading the new relief. A contact in
        // the depth field and a dark band often describe the same cut.
        float grain=(stone.g-.5)*(2.12+.47*single);
        grain/=1.+max(-grain,0.)*(.79+.91*stone.b);
        grain+=dot(sand,vec3(.68,.53,.57));
        float value=1.+grain+.18*mass.x+.09*grit.z+.12*(stone.r-.5);
        // Share the original ground's mineral colour and the lateral
        // beds, particularly at low angles across the wash.
        // The sandstone library has no embedded cobbles. Keep the base
        // matrix distinct in gravel and retain the actual photographed
        // cracks wherever the calibrated views cover the surface.
        float blend=min(1.,1.43*amount)*(1.-.79*matched)*(1.-.55*unit.x-.51*unit.y);
        // At the turn under a shelf the upright projection is edge-on.
        // Fall back to the surveyed surface detail on those narrow returns.
        blend*=.56+.44*smoothstep(.04,.48,abs(dot(slope,outward)));
        float weather=.5+mass.z+.23*grit.x;
        tint*=mix(vec3(1.05,.97,.867),vec3(.91,.98,1.09),weather);
        float rust=clamp(ledge.y+.19*grit.x,0.,1.);
        tint*=mix(vec3(1.),vec3(1.08,.87,.67),rust);
        float fracture=vPlateA.z/max(.01,amount);
        vec3 deposit=mix(colour,tint,.62+.22*fracture);
        colour=mix(colour,deposit*clamp(value,.31,1.93),.95*blend);
        vec3 face=normalize(.14*slope+.86*plane+.074*grit+.68*sand);
        vec3 bounce=mix(vec3(.97,.86,.75),vec3(1.12,1.11,1.08),smoothstep(-.83,.53,face.y));
        bounce*=clamp(1.145-.76*stone.b-.40*ledge.y,.52,1.15);
        sky=mix(sky,bounce,blend);
        normal=normalize(mix(normal,face,blend*.94));
    }
    splitHills(fields,edge,d,slope,dx,dy,amount,matched,tracks.x,colour,normal,sky);
    splitWash(fields,edge,d,slope,dx,dy,ground,packedSand,chips,colour,normal,sky,tracks,travelX,travelY);
}

// The sky visibility volume only counts incident light from above.
// Downward-facing shelves also see a broad, pale, illuminated wash.
// Treat this as a second diffuse source with a finite reach, tapering
// into the enclosed joints where very little ground is visible.
vec3 splitSandLight(vec3 n,vec3 pigment,float visibility,vec3 indirect,float grade,float range){
    if(splitDetail<=0.||vChannel.y<=0.)return vec3(0.);
    float rise=vStone.y-vChannel.x;
    float edge=min(768.-abs(vStone.x+128.),2304.-abs(vStone.z+256.));
    float support=vChannel.y*smoothstep(0.,54.,edge)*smoothstep(.12,1.02,rise)
                 *(1.-smoothstep(9.,32.,rise))*(1.-smoothstep(85.,159.,range));
    float wall=1.-smoothstep(.36,.94,grade);
    float view=clamp(.5-.45*n.y,0.,1.);
    float access=smoothstep(.065,.49,visibility);
    float fraction=support*wall*view*(.19+.81*access);
    float blocked=1.-clamp(visibility*indirect.g,0.,1.);
    return pigment*vec3(1.,.869,.726)*fraction*(.042+.42*blocked);
}
