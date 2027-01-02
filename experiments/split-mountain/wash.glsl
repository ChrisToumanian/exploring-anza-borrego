// Travel sand and gravel occupy G and B of the same layer. Give each patch
// a different origin, orientation and grain size. Carry gradients through
// the rotation so oblique tyre views retain an anisotropic footprint.
vec3 washPatch(highp sampler2DArray fields,vec2 node,vec2 p,vec2 dx,vec2 dy,
               float gravel,float nearEye){
    vec3 seed=washHash(node);
    vec3 crop=washHash(node+vec2(40.,-82.));
    float theta=6.283185*seed.x;
    vec2 axis=vec2(cos(theta),sin(theta));
    mat2 turn=mat2(axis,vec2(-axis.y,axis.x))*(.418+.16*seed.y);
    vec3 st=vec3(turn*p+crop.xy,4.);
    vec2 du=turn*dx,dv=turn*dy;
    vec2 pair=textureGrad(fields,st,du,dv).gb-128./255.;
    float value=mix(pair.x,pair.y,gravel);
    vec2 gradient=vec2(0.);
    #ifndef LOW_TERRAIN
    if(nearEye>.01){
        // Filter the slope over a few grains. The same clasts that receive
        // warm grazing light catch the headlights after the vehicle turns.
        vec3 e=vec3(.0035,0.,0.);
        vec2 a=textureGrad(fields,st+e,du,dv).gb-128./255.;
        vec2 b=textureGrad(fields,st+e.yxz,du,dv).gb-128./255.;
        // The finest sand still has a little tooth even where the
        // tyres have pushed the larger gravel to the sides.
        vec2 gain=vec2(.78,2.08)*vec2(1.-gravel,gravel);
        gradient=(vec2(dot(a-pair,gain),dot(b-pair,gain))*turn)*nearEye;
    }
    #endif
    return vec3(value,gradient);
}

// Floodwater sorts the wash into broad pale ribbons and raised shingle.
// The existing track solver supplies road distance, signed wheel offset
// and local imprint. Reuse its bends and interruptions at gravel bars.
void splitWash(highp sampler2DArray fields,vec2 edge,float d,vec3 slope,
               vec3 dx,vec3 dy,float ground,float packedSand,float chips,
               inout vec3 colour,inout vec3 normal,inout vec3 sky,vec3 tracks){
    float rise=vStone.y-vChannel.x;
    float strength=splitDetail*ground*vChannel.y*smoothstep(.80,.98,slope.y)
                  *smoothstep(0.,32.,min(edge.x,edge.y))*(1.-smoothstep(47.,115.,d))
                  *(1.-smoothstep(.94,2.4,abs(rise)));
    if(strength<.001)return;
    vec2 p=vStone.xz;
    vec3 reach=warpRock(p*.031);
    vec3 drift=warpRock(p*mat2(.097,.084,-.084,.097)+reach.xy*.78);
    vec3 scour=warpRock(p*.67+.71*drift.xy);
    float lane=max(packedSand,(1.-smoothstep(1.21,3.53,tracks.x+.89*drift.y))*.72);
    float tread=tracks.z*(1.-smoothstep(.068,.218,abs(tracks.y)));
    // In the archive the bar starts only a few centimetres above the lane.
    // Exposed patches run out into low fingers, interrupted by smooth pools.
    float raised=smoothstep(.064,.34,rise+.094*scour.x+.083*drift.z);
    float rim=smoothstep(1.6,3.8,tracks.x+.94*scour.y+1.5*drift.x);
    float belt=.64*drift.x+.56*scour.y+.55*reach.z+.75*raised+.56*chips+.25*rim+.18*vScree.x;
    // Neighbouring high ground feeds the channel edges. Keep low hollows
    // in the wheel path sandy and allow raised edges to catch gravel.
    float supply=smoothstep(.12,.72,vBank.w);
    belt+=supply*(.27*rim-.18*lane);
    float apron=smoothstep(.31,.99,belt);
    float gravel=(.10+.84*apron)*(1.-.91*lane)*(1.-.78*tread);
    float span=max(length(dx.xz),length(dy.xz));
    float close=1.-smoothstep(.014,.071,span);

    vec2 q=p*.76+.12*scour.xz;
    vec2 b=mat2(1.,0.,-.57735027,1.15470054)*q;
    vec2 cell=floor(b),uv=fract(b);
    float flip=step(1.,uv.x+uv.y);
    vec2 t=mix(uv,1.-uv.yx,flip);
    vec3 w=vec3(1.-t.x-t.y,t);
    w=w*w*(3.-2.*w);
    w=normalize(w*w);
    vec3 grains=washPatch(fields,cell+flip,p,dx.xz,dy.xz,gravel,close)*w.x
               +washPatch(fields,cell+vec2(1.,0.),p,dx.xz,dy.xz,gravel,close)*w.y
               +washPatch(fields,cell+vec2(0.,1.),p,dx.xz,dy.xz,gravel,close)*w.z;
    // Smaller stones and fine sand fill out the gaps. At grazing angles
    // retain low-frequency ripples of pale silt along the swept wheel path.
    vec2 fines=textureGrad(fields,vec3(p*.91,4.),dx.xz*.91,dy.xz*.91).gb-128./255.;
    float grit=grains.x*(2.12+.58*gravel)+dot(fines,vec2(.86,.44*gravel));
    // Pale fines drift across the low parts of a bar in irregular sheets.
    // Let the pebbles near the head of each bar remain sharp.
    float powder=(1.-gravel)*smoothstep(-.27,.21,reach.y+.79*drift.x+.37*scour.z+.45*lane);
    grit*=1.-.26*powder;
    float driftTone=.073*reach.x+.093*drift.z+.064*scour.x;
    float wear=tracks.z*(1.-smoothstep(.01,.07,abs(abs(tracks.y)-.154)));
    float tone=1.+driftTone+.054*wear-.048*tread-.072*gravel+.095*powder;
    // Preserve the light and dark impressions already in the terrain,
    // including the shadows where the detached slabs meet the wash.
    float light=dot(colour,vec3(.25,.61,.14));
    vec3 dust=mix(vec3(1.036,1.,.945),vec3(1.054,1.,.905),reach.y+.5);
    // Gravel near a fall retains the parent rock's colour. Fine sediment
    // travels farther, leaving the central lane pale through these changes.
    vec3 unit=facies(vStone);
    dust+=gravel*(unit.x*vec3(.053,-.073,-.146)+unit.y*vec3(-.089,-.052,-.003)
                  +unit.z*vec3(.059,.051,.023));
    vec3 base=mix(colour,light*dust,.74);
    vec3 deposit=base*(1.24+.08*lane)*clamp(tone+grit,.39,1.74);
    colour=mix(colour,deposit,strength);
    vec3 lift=normal-vec3(grains.y,0.,grains.z);
    normal=normalize(mix(normal,lift,strength));
    sky*=1.+strength*(gravel*clamp(grains.x*.62,-.19,.09)-.034*tread);
}
