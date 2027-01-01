uniform highp sampler2DArray rockFields;
varying vec4 vFaceData;
vec3 washHash(vec2 cell){
    vec3 h=fract(cell.xyx*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yxz+33.33);
    return fract((h.xxy+h.yxx)*h.zyx)-.5;
}
// Alternate three full-width strips of shelves with interior fragments
// of the DSC_3918 atlas. Keep the camera depth channel for
// the single real camera registration at the tower. Reversing along
// strike preserves the vertical order of resistant and eroded layers.
vec2 platePatch(vec2 cell,vec2 lattice,float level){
    vec3 sel=washHash(cell+vec2(-83.,117.));
    vec3 seed=washHash(cell+vec2(33.,-8.));
    vec2 off=mat2(1.,0.,.5,.8660254)*(lattice-cell);
    off*=inversesqrt(1.+3.3*max(0.,dot(off,off)-.28));
    // Atlas rows run downward, with the upper beds at smaller indices.
    off*=vec2(seed.z<0.?-1.:1.,-1.);
    bool tower=sel.z>-.075;
    vec2 at;
    if(tower){
        vec2 centre=sel.x<0.?
            (sel.y<0.?vec2(620.,705.):vec2(1090.,566.)):
            (sel.y<0.?vec2(2060.,355.):vec2(2548.,272.));
        at=centre+vec2(301.,161.)*seed.xy+vec2(385.,228.)*off*(.95+.39*sel.y);
        float dip=sel.x<0.?(sel.y<0.?.24:.54):(sel.y<0.?.27:.24);
        at.y-=off.x*(.95+.39*sel.y)*385.*dip;
    }else{
        at=vec2(1536.,480.)+vec2(2048.,327.)*seed.xy+vec2(720.,397.)*off;
        // Remove most of the source dip before projecting onto a new bed.
        at.y+=off.x*(sel.y<-.16?82.:sel.y<.21?110.:294.);
    }
    vec3 uv=vec3(at.x/3072.,1.-at.y/960.,tower?2.:1.);
    vec3 raw=textureLod(rockFields,uv,level+(tower?0.:.73)).rgb;
    vec2 rock;
    if(tower)rock=(raw.rg-vec2(.5,.71))*smoothstep(.19,.50,raw.g);
    else{
        vec3 channels=raw-bedMean;
        rock=vec2((sel.y<-.16?channels.r:sel.y<.21?channels.g:channels.b)*.73,.0);
    }
    // Compress the darkest parts of a photographed cast shadow. The
    // wall gets its own illumination from its shape at sunset.
    rock.x*=inversesqrt(1.+5.1*rock.x*rock.x);
    return rock;
}
// Overlapping triangular patches avoid a repeated rectangular section.
// Favour the centre of each patch to keep a single set of joints.
vec2 plates(vec2 loc,float level){
    vec2 g=mat2(1.,0.,-.57735027,1.15470054)*(loc*vec2(.147,.22));
    vec2 cell=floor(g),f=fract(g);
    float flip=step(1.,f.x+f.y);
    vec2 pair=mix(f,1.-f.yx,flip);
    vec3 w=max(vec3(1.-pair.x-pair.y,pair),vec3(0.));
    w=w*w*w;
    w*=inversesqrt(dot(w,w));
    return w.x*platePatch(cell+flip,g,level)
          +w.y*platePatch(cell+vec2(1.,0.),g,level)
          +w.z*platePatch(cell+vec2(0.,1.),g,level);
}
vec2 fractureSignal(vec3 p,float axis,float level){
    // Use the bed inclination measured on the east wall. Away from
    // Split Mountain the local dip changes over tens of metres.
    vec3 q=p-vec3(-163.,20.,603.);
    vec3 undulation=warpRock(q.xz*.037);
    vec3 chip=warpRock(vec2(.23*q.x+.36*q.z,.41*q.y));
    float regional=smoothstep(16.,96.,length(q.xz));
    float y=q.y-.151*q.x-.026*q.z
      +(1.2+4.8*regional)*undulation.x+.119*chip.g+.044*chip.r;
    vec2 z=vec2(0.),x=vec2(0.);
    float t=smoothstep(.12,.88,axis);
    if(t<1.)z=plates(vec2(q.z+.46*chip.x+.71*undulation.z,y),level);
    if(t>0.)x=plates(vec2(q.x+.34*chip.z+.91*undulation.y,y)+vec2(6.3,8.7),level);
    return mix(z,x,t)*inversesqrt(t*t+(1.-t)*(1.-t));
}
// Beyond the mapped units, carry over the mechanics of weathering.
// Estimate mixtures from slope, elevation and nearby debris,
// not from a repeated outcrop. No measured fold or sight line moves.
vec3 bankMixture(vec3 p,vec3 normal,float talus,float d){
    vec3 mapped=facies(p);
    vec2 edge=min(p.xz-vec2(-896.,-2560.),vec2(640.,2048.)-p.xz);
    float region=(1.-smoothstep(-160.,147.,min(edge.x,edge.y)))
        *(1.-smoothstep(107.,222.,d));
    if(region<=.001)return mapped;
    vec3 belt=warpRock(vec2(.0061*p.x+.003*p.z,.0074*p.z-.0041*p.x));
    vec3 regionGrain=warpRock(vec2(.033*p.x+.027*p.z,p.y*.054+.016*p.z));
    float breaks=smoothstep(-.32,.36,belt.r+.51*regionGrain.g+.27*regionGrain.b);
    float gravel=smoothstep(-.33,.33,belt.z+.67*regionGrain.x+.16*breaks);
    float cliff=1.-smoothstep(.35,.93,normal.y);
    // Dominant coarse material on broken slopes and thinner plates
    // across the smoother cliff. Regional proportions are estimates.
    float angular=.16+.57*breaks;
    float packedGrains=(.14+.69*gravel)*(1.-.53*angular);
    float porous=(.22+.70*(1.-breaks))*(.61+.39*cliff);
    vec3 field=vec3(packedGrains,angular,porous);
    field.x=mix(field.x,.78,talus*.72);
    return mix(mapped,field,region);
}
// Take interior samples only. The three overlapping patches are anchored
// to a triangular lattice in metres. No source edge wraps onto itself.
// Each dot in one exposure stays a single dot as the camera goes past.
vec3 cobblePatch(vec2 node,vec2 lattice,float level){
    vec3 seed=washHash(node),origin=washHash(node+vec2(-16.,73.));
    vec2 off=mat2(1.,0.,.5,.8660254)*(lattice-node);
    float angle=seed.z*1.08;
    float c=cos(angle),s=sin(angle);
    off=mat2(c,s,-s,c)*off;
    // Remap the outer tail of each node, where the next node already
    // dominates. This leaves room to choose a fresh centre in either
    // photograph without seeing a repeated core or an atlas seam.
    off*=inversesqrt(1.+3.4*max(0.,dot(off,off)-.215));
    float size=.341+.113*seed.y;
    off.x*=seed.x<0.?-1.:1.;
    vec2 tile=.5+off*size+.401*origin.xz;
    tile.x=(1152.+960.*(step(0.,origin.y)+tile.x))/3072.;
    return textureLod(rockFields,vec3(tile,3.),clamp(level+log2(size/.34),0.,5.8)).rgb-.5;
}
vec3 cobbleField(vec2 uv,float level){
    vec2 p=mat2(1.,0.,-.57735027,1.15470054)*uv;
    vec2 cell=floor(p),t=fract(p);
    float flip=step(1.,t.x+t.y);
    vec2 side=mix(t,1.-t.yx,flip);
    vec3 weight=vec3(1.-side.x-side.y,side);
    weight=weight*weight*(3.-2.*weight);
    weight*=weight;
    weight*=inversesqrt(dot(weight,weight));
    return cobblePatch(cell+flip,p,level)*weight.x+
           cobblePatch(cell+vec2(1.,0.),p,level)*weight.y+
           cobblePatch(cell+vec2(0.,1.),p,level)*weight.z;
}


// This same surface sample displaces the measured vertices at longer
// wavelengths and shades their small grains per pixel.
vec3 conglomerate(vec3 p,float axis,vec3 drift,float level){
    vec3 a=vec3(0.),b=vec3(0.);
    vec2 localZ=vec2(p.z,p.y+.127*p.x+.044*p.z);
    vec2 localX=vec2(p.x,p.y+.204*p.x-.04*p.z);
    if(axis<1.)a=cobbleField((localZ+.048*drift.rg)*.741,level);
    if(axis>0.)b=cobbleField((localX+.048*drift.bg)*.741+vec2(27.,5.),level);
    return mix(a,b,axis)*inversesqrt(axis*axis+(1.-axis)*(1.-axis));
}
// At a pale sand bed's lower contact a soft layer recesses, leaving
// a projecting rim. Joint direction changes gently over a few metres.
vec4 brokenSandstone(vec3 p,float pixel){
    float y=p.y+.149*p.x+.061*p.z;
    float along=dot(p.xz,vec2(.82,.573));
    vec3 bend=warpRock(vec2(along*.083,y*.101)+p.z*.024);
    vec3 warp=warpRock(vec2(along,y)*vec2(.23,.49)+.34*bend.rg);
    float bed=y+.24*bend.b+.093*warp.x+.053*warp.z;
    vec3 layers=weatherBed(bed*.779+113.,.8*pixel);
    vec3 shelves=weatherBed(bed*2.86+18.,2.9*pixel);
    float t=dot(p.xz,vec2(.73,-.683))+.19*bed+.40*warp.g+.44*bend.z;
    vec3 cracks=weatherBed(t*.42+265.,.5*pixel);
    float section=smoothstep(-.37,.34,warp.y+.49*bend.r);
    float division=.61*layers.y+.39*section*shelves.y+.54*cracks.y*(1.-section);
    float uplift=.24*layers.x+.37*layers.z+.12*shelves.x*section+.16*cracks.x;
    vec3 spots=warpRock(vec2(along+.31*p.z,bed)*vec2(2.13,3.73)+.31*warp.xz);
    float lip=spots.x+.49*spots.y;
    if(pixel<.062){
        vec3 pits=warpRock(vec2(t-.71*p.z,bed)*vec2(5.3,8.7)+.53*warp.zy);
        lip+=.28*pits.y*(1.-smoothstep(.043,.062,pixel));
    }
    float cav=smoothstep(.015,.46,lip)*smoothstep(-.067,.32,warp.y+.56*bend.b+.17*layers.x);
    cav*=1.-smoothstep(.057,.19,pixel);
    return vec4(uplift,division,cav,warp.b);
}
