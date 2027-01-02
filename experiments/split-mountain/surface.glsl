// Opt-in local comparison. Channel R is bedded sandstone, G is the
// fine travel lane and B is shingle. Each channel is centred on 128.
#define SPLIT_MOUNTAIN
uniform float splitDetail;

// Keep the light on the same diagonal cuts as the real-time strata mesh.
// The lengths in joints and limits are measured from a single block, in
// metres. Terminate the ledge before its neighbour and bevel one corner.
vec2 splitLedge(vec4 joints,vec4 limits,float footprint){
    vec3 block=stoneHash(limits.z+73.);
    vec3 bed=stoneHash(limits.w+3903.);
    float end=block.y<.5?limits.x:limits.y;
    float top=joints.y;
    float reach=.14+.44*bed.x;
    float bevel=max(top,top*.53+.31+.32*block.x-end*(.48+.23*block.z));
    float rim=1.-smoothstep(.015,.09+footprint,abs(bevel-reach));
    float hollow=1.-smoothstep(.03,reach+.48*footprint,bevel);
    // Both beds must reach the original light exactly at their contact.
    float strength=smoothstep(.0,.045+footprint,top)*smoothstep(.04,.36,joints.z)*smoothstep(.11,.48,joints.x)
                  *smoothstep(.1,.67,bed.y+.32*block.z)*(1.-smoothstep(.055,.19,footprint));
    return strength*vec2(.52*hollow-.13*rim,.56*rim-.41*hollow);
}

// Sample both sides of each cut at a stable physical spacing. Screen-space
// derivatives of the fine image produce visible 2x2 steps at arm's length.
vec3 splitRock(highp sampler2DArray fields,vec2 uv,vec2 dx,vec2 dy){
    vec3 at=vec3(uv,4.);
    float grain=textureGrad(fields,at,dx,dy).r-128./255.;
    float size=max(.0033,.75*max(length(dx),length(dy)));
    float mip=log2(2048.*size);
    vec3 u=vec3(size,0.,0.),v=u.yxz;
    vec2 flank=vec2(textureLod(fields,at+u,mip).r-textureLod(fields,at-u,mip).r,
                    textureLod(fields,at+v,mip).r-textureLod(fields,at-v,mip).r);
    return vec3(grain,flank*vec2(.004,.0057)/size);
}

void splitSurface(highp sampler2DArray fields,vec2 edge,float d,vec3 slope,
                  vec3 dx,vec3 dy,float wall,float matched,vec3 unit,vec2 ledge,
                  float ground,float packedSand,float chips,
                  inout vec3 colour,inout vec3 normal,inout vec3 sky){
    float region=splitDetail*smoothstep(0.,32.,min(edge.x,edge.y))*(1.-smoothstep(89.,177.,d));
    float face=region*wall*(1.-smoothstep(.55,.87,abs(slope.y)))
              *(1.-smoothstep(.03,.75,matched))*(1.-nearFold(vStone));
    // Less bedding in the red conglomerate and in the grey breccia.
    face*=clamp(.85+.15*unit.z-.43*unit.x-.72*unit.y,.13,1.);
    float floorMask=region*ground*vChannel.y*(1.-smoothstep(32.,74.,d))
                   *(1.-smoothstep(1.1,2.8,abs(vStone.y-vChannel.x)));
    const vec3 up=vec3(-.151,1.,-.026);
    if(face>.001){
        vec3 q=vStone-vec3(-163.,20.,603.);
        vec3 drift=warpRock(q.xz*.037);
        vec3 chip=warpRock(vec2(.23*q.x+.36*q.z,.41*q.y));
        float bed=bedDatum(q,smoothstep(16.,96.,length(q.xz)),drift,chip);
        vec3 block=warpRock(q.xz*.11+q.y*vec2(.018,.046));
        vec2 run=q.xz+2.4*drift.yz+1.28*block.xy+.09*chip.yz;
        vec2 scale=vec2(1./7.9,1./6.6);
        vec2 x=vec2(run.x,bed)*scale;
        vec2 z=vec2(-run.y,bed)*scale+vec2(.37,.57);
        // Use explicit footprints even in pixels at a material boundary.
        vec2 dip=vec2(dot(dx,up),dot(dy,up));
        vec3 a=splitRock(fields,x,vec2(dx.x,dip.x)*scale,vec2(dy.x,dip.y)*scale);
        vec3 b=splitRock(fields,z,vec2(-dx.z,dip.x)*scale,vec2(-dy.z,dip.y)*scale);
        float axis=smoothstep(-.52,.52,abs(slope.z)-abs(slope.x));
        vec3 rock=mix(b,a,axis);
        // Leave quiet areas on the interiors of broad weathered slabs.
        float plates=.46+.54*smoothstep(-.29,.26,block.z+.48*drift.g);
        vec3 gradient=face*(plates*(vec3(a.y*axis,0.,-b.y*(1.-axis))+up*rock.z)-up*ledge.y);
        colour*=(1.-face*ledge.x)*(1.+face*plates*clamp(1.69*rock.x,-.52,.39));
        sky*=1.-clamp(.52*gradient.y,-.31,.46);
        gradient-=normal*dot(gradient,normal);
        normal=normalize(normal-gradient*inversesqrt(1.+1.95*dot(gradient,gradient)));
    }
    if(floorMask>.001){
        mat2 turn=mat2(.8,.6,-.6,.8);
        vec3 scatter=warpRock(vStone.xz*.23);
        vec2 uv=turn*vStone.xz+.62*scatter.xy;
        vec2 grains=textureGrad(fields,vec3(uv/3.6,4.),turn*dx.xz/3.6,turn*dy.xz/3.6).gb;
        vec2 fines=textureGrad(fields,vec3(uv.yx/2.1,4.),(turn*dx.xz).yx/2.1,(turn*dy.xz).yx/2.1).gb;
        vec2 deposit=mix(grains,fines,smoothstep(-.33,.31,scatter.z))-128./255.;
        float bar=clamp((.18+.82*chips)*(1.-.97*packedSand),0.,1.);
        float grit=mix(1.94*deposit.x,2.26*deposit.y,bar);
        colour*=1.+floorMask*clamp(grit,-.57,.71);
    }
}
