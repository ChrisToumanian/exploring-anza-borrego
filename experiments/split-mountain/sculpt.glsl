uniform highp sampler2DArray aggregateFields;
uniform highp sampler2DArray roadMap;
uniform vec2 roadCorner;

// Carry continuous, unwrapped travel distance across triangles. The
// texture atlas wraps only after interpolation in the fragment shader.
float splitTraffic(float d){
    vTravel=vec2(32.,0.);
    if(splitDetail<=0.||d>=104.||vChannel.y<=0.)return 0.;
    vec2 point=vStone.xz+vec2(896.,2560.);
    vec2 edge=min(point,vec2(1536.,4608.)-point);
    if(min(edge.x,edge.y)<=1.)return 0.;
    vec2 post=(point.yx*.5+vec2(640.,0.))/vec2(3072.,960.);
    vec2 across=vec2(textureLod(rockFields,vec3(post,0.),0.).a,
                     textureLod(rockFields,vec3(post,1.),0.).a);
    float t=(dot(across,vec2(65280.,255.))-32768.)/1024.;
    if(abs(t)>10.)return 0.;
    vec2 along=vec2(textureLod(rockFields,vec3(post,2.),0.).a,
                    textureLod(rockFields,vec3(post,3.),0.).a);
    float s=dot(along,vec2(6528.,25.5));
    vec3 bend=warpRock(vec2(.018*s,17.2));
    vTravel=vec2(t*(1.+.24*bend.y)+.61*bend.x,s+9.2*bend.z);
    #ifdef LOW_TERRAIN
    return 0.;
    #else
    if(d>42.||abs(vTravel.x)>4.2||vSlope.y<.94)return 0.;
    float road=textureLod(roadMap,vec3((vGround.xz-roadCorner)/512.,0.),0.).r*8.;
    float layer=vChannel.y*smoothstep(.94,.998,vSlope.y)*(1.-smoothstep(4.6,6.6,road))
               *(1.-smoothstep(.27,1.12,abs(vStone.y-vChannel.x)))
               *(1.-smoothstep(19.,42.,d))*(1.-smoothstep(3.36,4.2,abs(vTravel.x)));
    // Retain the larger displaced rims in the 25 cm mesh. Tread edges
    // and pea gravel are finer than that mesh and belong in the normal.
    float track=textureLod(aggregateFields,vec3(passUV(vTravel),4.),2.75).r;
    return layer*.076*(track-.5);
    #endif
}

vec2 splitDepth(vec3 plate,float layer,float lod){
    if(plate.z<.0005)return vec2(0.);
    vec2 cell;
    float flip;
    vec3 w=splitCell(plate.xy,cell,flip);
    vec2 depth=vec2(0.);
    for(int k=0;k<3;k++){
        if(w[k]<=0.)continue;
        float scale;
        vec3 uv=splitAddress(plate.xy,cell,flip,k,layer,scale);
        // Only the larger sample is allowed to move an entire overhang.
        depth+=w[k]*vec2(textureLod(rockFields,uv,lod).r,textureLod(rockFields,uv,7.3).r);
    }
    return plate.z*depth;
}

// Each coordinate system is a projection through the whole outcrop.
// Its U axis lies approximately along the bank. Keep the original
// coordinates when moving the vertices so grain and joints move together.
vec3 splitOffset(float d){
    vPlateA=vPlateB=vPlateC=vPlateD=vPlateE=vPlateF=vec3(0.);
    vBank=vec4(0.);
    vBedding=vec4(0.);
    vec2 size=vec2(1536.,4608.);
    vec2 point=vGround.xz-vec2(31872.,-4608.);
    vec2 edge=min(point,size-point);
    float zone=splitDetail*(1.-smoothstep(56.,136.,d))*smoothstep(20.,65.,min(edge.x,edge.y));
    if(zone<=0.)return vec3(0.);
    vec2 post=point.yx*.5/vec2(3072.,960.);
    vec4 data=255.*vec4(textureLod(rockFields,vec3(post,4.),0.).a,
                       textureLod(rockFields,vec3(post,5.),0.).a,
                       textureLod(rockFields,vec3(post,6.),0.).a,
                       textureLod(rockFields,vec3(post,7.),0.).a);
    vec3 bank=vec3((data.xy-128.)/127.,dot(data.zw,vec2(256.,1.))/128.);
    float grade=min(1.,length(bank.xy));
    vBank.xy=bank.xy;
    float continuity=textureLod(rockFields,vec3(post,8.),0.).a;
    float hollow=(255.*textureLod(rockFields,vec3(post,9.),0.).a-128.)/127.;
    vBank.w=hollow*zone;
    vec2 outwards=bank.xy/max(.001,grade);
    float above=mix(vGround.y-bank.z,vStone.y-vChannel.x,vChannel.y);
    float toe=smoothstep(.21,2.04,above);
    float weight=zone*grade*toe*(1.-nearFold(vStone));

    vec3 p=vStone-vec3(-73.,10.9,822.);
    vec2 line=vec2(.77,-.638);
    vec2 across=vec2(.638,.77);
    vec3 grain=warpRock(p.xz*.038+p.y*.012);
    float bend=.34*sin(.091*p.y+.108*p.x-.068*p.z)+.29*grain.y;
    float s=dot(line,p.xz),t=dot(across,p.xz);
    // A long-wavelength slip varies the spacing between related joints
    // without breaking the line of a ledge at a terrain tile boundary.
    vec3 drift=warpRock(vec2(.043*s+.016*t,.084*p.y-.024*t));
    vec3 lens=warpRock(vec2(.076*s-.032*t,.13*p.y+.042*t)+vec2(42.,-17.));
    float y=p.y+bend+.84*drift.z;
    s+=2.42*drift.x;
    t+=2.91*drift.y;
    // Use a single scale for this projection. Interpolating differently
    // scaled world coordinates would stretch the bed far from the origin.
    vec2 a=vec2(dot(line,p.xz)+.11*p.y+.58*drift.x,p.y-.03*s+.31*bend+.31*drift.z)
           /vec2(17.2,6.28)+vec2(.428,.537);
    vec2 b=vec2(t-.13*y+.39*grain.y,y-.171*t)/vec2(24.8,8.45)+vec2(.47,.46);
    vec2 c=vec2(-p.z+.13*y+2.5*drift.y+.48*grain.y,y+.39*p.z+.054*p.x)/vec2(26.2,8.62)+vec2(.72,.49);

    vec2 e=vec2(p.x-.25*p.z-.33*y+2.9*drift.x,y-.065*p.x-.029*p.z)/vec2(15.4,5.2)+vec2(.23,.59);

    vec2 quiet=vec2(p.x+.28*p.z+.17*y+drift.y,y-.092*p.x+.018*p.z)/vec2(17.,6.);
    vec2 fractured=vec2(-p.z+.21*p.x+1.53*drift.x,y+.34*p.z)/vec2(24.,8.);
    // Use the same rock proportions as the base renderer. A fractured
    // unit, gravel-rich matrix and fine sandstone erode differently.
    vec3 material=bankMixture(vStone,vSlope,vScree.x,d);
    float gravel=smoothstep(.38,.99,material.x);
    float angular=material.y;
    float pale=material.z;
    float quietBed=1.-max(max(gravel,angular),pale);
    float intact=smoothstep(.76,.977,continuity);
    float prow=smoothstep(.15,.85,-hollow);
    float foot=smoothstep(.12,.79,hollow);
    weight*=(1.-.51*gravel-.18*quietBed)*(.78+.22*intact);
    // Prefer one family of bedding at a time. Let each lens end through
    // a broad curved transition rather than on a fixed rectangular border.
    float joint=abs(dot(outwards,across));
    float ac=smoothstep(.49,.84,joint+.27*grain.x);
    float ridge=smoothstep(.61,.99,abs(outwards.x)+.41*grain.z-.09*joint);
    // Quieter jointed stone runs through all three deposits. It is
    // common on the opposite bank and only intermittent in the vaults.
    float massive=smoothstep(.055,.384,lens.y+.38*grain.y+.39*max(0.,-outwards.y));
    massive*=smoothstep(.21,.78,abs(outwards.y+.25*outwards.x));
    // Deflections lasting a few metres split the members within a reach.
    float block=smoothstep(.10,.41,lens.z+.24*quietBed+.38*angular+.12*gravel+.09*drift.y);
    block*=smoothstep(.32,.76,abs(outwards.x+.21*outwards.y))*(1.-.96*pale);
    float calm=smoothstep(.12,.47,lens.x+.34*max(0.,-outwards.y)+.16*grain.x);
    calm*=smoothstep(.24,.82,abs(outwards.y-.28*outwards.x))*(1.-block)*(.7-.56*max(0.,outwards.y));
    // Follow coherent cliffs through bends. At a projecting nose,
    // switch to smaller broken members. Prefer an edge-on view of
    // bedding on long, straight faces with a sheltered foot.
    float continuous=intact*(1.-.81*gravel)*(1.-.75*angular)*(1.-.57*prow);
    float tilted=continuous*smoothstep(.82,.978,joint)*(.37+.63*pale);
    float plates=continuous*(1.-tilted)*smoothstep(.78,.965,abs(outwards.x))
                 *(.36+.64*foot);
    ac=mix(ac,1.,tilted);
    ridge=mix(ridge*(1.-tilted),1.,plates);
    massive*=1.-max(tilted,.88*plates);
    calm*=1.-max(tilted,.88*plates);
    block*=1.-max(tilted,.94*plates);
    float rest=weight*(1.-calm-block);
    vec3 w=rest*(1.-massive)*vec3(ac*(1.-ridge),(1.-ac)*(1.-ridge),ridge);
    vPlateA=vec3(a,w.x);
    vPlateB=vec3(b,w.y);
    vPlateC=vec3(c,w.z);
    vPlateD=vec3(e,rest*massive);
    vPlateE=vec3(quiet,weight*calm);
    vPlateF=vec3(fractured,weight*block);
    // A column ending on the sand still needs a continuous bed
    // coordinate. Interpolating from zero here bunches many seams into
    // the last triangle. Only their intensity should vanish at the toe.
    float level=p.y-.128*p.x-.041*p.z+.92*grain.y;
    vBedding.x=level;
    float inclined=p.y+.47*dot(line,p.xz)+.28*bend+.14*drift.x;
    vBedding.z=inclined*3.13;
    if(weight<=.0001)return vec3(0.);
    float lod=4.22+2.35*smoothstep(8.,58.,d);
    vec2 depths=splitDepth(vPlateA,4.,lod)+splitDepth(vPlateB,5.,lod)
               +splitDepth(vPlateC,6.,lod)+splitDepth(vPlateD,7.,lod)
               +splitDepth(vPlateE,8.,lod)+splitDepth(vPlateF,9.,lod);
    float prominence=depths.y/weight;
    float strong=smoothstep(.52,.79,prominence)*(.88+.24*grain.z);
    strong*=(1.-.61*quietBed-.58*gravel)*(.86+.14*intact);
    vBank.z=strong;
    float depth=weight*(.052+.17*strong)+(1.05+1.12*strong)*(depths.x-.5*weight);
    depth*=.84+.20*pale-.16*quietBed+.065*prow;
    // Carry the longer beds through the independent fracture patches.
    // Mineral contacts grow through a resistant face, fade in gravel,
    // and soften below the main ledges with the wash.
    float solid=smoothstep(.11,.64,prominence+.23*grain.x);
    float bed=weight*(1.-.76*gravel)*(.44+.56*solid)
             *(1.-smoothstep(36.,88.,d))*(1.-.52*ac*pale);
    vBedding.x+=.047*warpRock(.28*p.xz+.21*p.y).g;
    vBedding.y=bed;
    depth+=bed*splitContact(vBedding.x).x;
    // A second, finer set of partings follows the inclined beds.
    // Wetting and drying prise apart some rims and leave others intact.
    if(tilted>0.){
        float flaky=smoothstep(-.34,.23,lens.x-.42*grain.y+.36*drift.z);
        vBedding.w=weight*tilted*flaky*(1.-smoothstep(12.,32.,d));
        depth+=.28*vBedding.w*splitContact(vBedding.z).x;
    }
    // Keep the chase lens and vehicle clear. Fade both signs near the tyres.
    float room=smoothstep(.26,1.92,distance(vGround,chaseEye));
    room*=mix(smoothstep(1.52,3.18,d),1.,smoothstep(2.1,3.14,above));
    depth*=room;
    return vec3(outwards.x,0.,outwards.y)*depth;
}
