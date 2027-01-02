uniform sampler2D satellite;
uniform sampler2D ranges;
uniform highp sampler2DArray imagery;
uniform vec3 skySun;
uniform highp sampler2DArray aggregateFields;
uniform highp sampler2DArray localDEM;
uniform vec4 landmarkGrid;
uniform vec4 layers,intervals;
uniform vec2 origin,center,roadCorner;
varying float vSand;
centroid varying vec3 vGround,vSlope;
centroid varying float vAmbient;

// Match soilAt.pocket. A deeper drift has a fresher, paler surface with
// less of the old wheel marks showing through, even before driving into it.
float dunePocket(vec2 p,float drift){
    vec2 uv=vec2(3.*p.x+4.*p.y,4.*p.x-3.*p.y)/128.;
    ivec2 i=ivec2(floor(uv));
    vec2 jitter=vec2(soilCell(i-ivec2(19,0)),soilCell(i+ivec2(0,23)))-.5;
    vec2 q=(fract(uv)-.5+vec2(.37,.25)*jitter)/vec2(.305,.369);
    float depth=smoothstep(.49,.72,soilCell(i+ivec2(16,0)));
    return smoothstep(.56,.92,drift)*depth*(1.-smoothstep(.09,.96,dot(q,q)));
}

vec4 ortho(vec2 p) {
    vec2 at=(p-origin)/2048.;
    vec2 uv=fract(at);
    vec2 gx=dFdx(at),gy=dFdy(at);
    int page=(at.x<1.?0:1)+(at.y<1.?0:2);
    return textureGrad(imagery,vec3(uv,layers[page]),gx,gy);
}
// Preserve the 1 m lidar relief even where mesh triangles span several samples.
vec3 slope(int page,vec2 at){
    float cells=max(1.,intervals[page]);
    vec2 px=at*cells;
    vec3 coord=vec3((px+.5)/2049.,layers[page]);
    vec3 stepX=vec3(1./2049.,0.,0.);
    float l=textureLod(localDEM,coord-stepX,0.).r;
    float r=textureLod(localDEM,coord+stepX,0.).r;
    float t=textureLod(localDEM,coord-stepX.yxz,0.).r;
    float b=textureLod(localDEM,coord+stepX.yxz,0.).r;
    float y=textureLod(localDEM,coord,0.).r;
    if(px.x<1.)l=2.*y-r;
    if(px.y<1.)t=2.*y-b;
    if(px.x>cells-1.)r=2.*y-l;
    if(px.y>cells-1.)b=2.*y-t;
    float k=2048./cells;
    vec3 n=normalize(vec3(l-r,1.75*k,t-b));
    float ridges=clamp((y-.25*(l+r+t+b))*n.y/k,-.19,.14);
    return n*(1.+ridges);
}
// Two independent, gently meandering vehicle paths in world space. Moving
// the whole path preserves the wheel spacing through bends and crossings.
vec3 washDrift(vec2 q){
    vec2 cell=floor(q),t=fract(q);
    t=t*t*(3.-2.*t);
    return mix(mix(washHash(cell),washHash(cell+vec2(1.,0.)),t.x),
               mix(washHash(cell+vec2(0.,1.)),washHash(cell+1.),t.x),t.y);
}
// The three channels are independent photos of Fish Creek. Each node of
// this triangular lattice picks a crop and magnification. Sample gradients
// come from the undivided face, so mipmaps never pick up the cell borders.
vec3 fieldCrop(float atlas,vec2 cell,vec2 uv,vec2 dx,vec2 dy) {
    vec3 seed=washHash(cell);
    vec2 scale=vec2(seed.z<0.?-1.:1.,1.)*(.77+abs(seed.z)*.94);
    vec3 f=textureGrad(rockFields,vec3(uv*scale+seed.xy,atlas),dx*scale,dy*scale).rgb-mix(grainMean,bedMean,atlas);
    return seed.x<-.17?f.gbr:(seed.x>.17?f.brg:f);
}
vec3 fieldRock(float atlas,vec2 uv,vec2 dx,vec2 dy){
    vec2 lattice=mat2(1.,0.,-.57735027,1.15470054)*(uv*vec2(1.87,1.62));
    vec2 cell=floor(lattice),t=fract(lattice);
    float flip=step(1.,t.x+t.y);
    vec2 a=cell+flip,b=cell+vec2(1.,0.),c=cell+vec2(0.,1.);
    vec2 side=mix(t,1.-t.yx,flip);
    vec3 w=vec3(1.-side.x-side.y,side);
    w=w*w*(3.-2.*w);
    w*=w;
    w*=inversesqrt(dot(w,w));
    return fieldCrop(atlas,a,uv,dx,dy)*w.x+fieldCrop(atlas,b,uv,dx,dy)*w.y+fieldCrop(atlas,c,uv,dx,dy)*w.z;
}
float faceTone(vec2 q,vec2 dx,vec2 dy,float fold){
    const vec2 small=1./vec2(17.7,5.8),large=1./vec2(34.2,10.7);
    vec3 grain=fieldRock(0.,q*small,dx*small,dy*small);
    vec3 slabs=fieldRock(1.,q*large+vec2(7.17,5.2),dx*large,dy*large);
    return mix(grain.r,grain.g,fold)*.83+mix(slabs.b,slabs.r,fold)*1.88;
}
// Cut through irregular stones embedded in a fine matrix. Only a fraction
// of each stone protrudes through the eroded surface. Local layering and
// fragments vary in 3D, including where a vertical face turns underneath.
vec3 gravelLens(vec3 p,float r,float wear){
    vec3 base=floor(p),u=p-base;
    float closest=2.;
    vec3 chosen=vec3(0.),q=vec3(0.);
    for(int k=0;k<8;++k){
        vec3 corner=vec3(k&1,(k>>1)&1,k>>2);
        vec3 j=base+corner;
        vec3 seed=fract(j*vec3(.1079,.1187,.1031));
        seed+=dot(seed,seed.yxz+23.14);
        vec3 hash=fract((seed.xxy+seed.yzz)*seed.zyx)-.5;
        vec3 t=u-corner-.52*hash;
        vec3 limit=abs(t);
        vec3 mineral=fract(hash.zxy*37.46+hash.xyz*26.58);
        t.y+=dot(t.xz,(mineral.xy-.5)*.79);
        t.xz+=t.y*(mineral.yx-.5)*.48;
        t*=vec3(1.+mineral.x*.45,1.+mineral.y*1.06,1.+.87*mineral.z);
        vec3 v=abs(t);
        // Plane cuts on opposite sides retain chipped corners.
        float farthest=max(v.x,max(v.y,v.z));
        float span=.12+.38*fract(13.57*mineral.x+mineral.y*7.42);
        float rho=mix(dot(t,t),farthest*farthest,.36+.38*mineral.x);
        float split=dot(t,normalize(vec3(hash.y,.23,hash.x)));
        rho=max(rho,max(split*1.54,-split*1.92)*span-.39*span*span);
        rho/=span*span;
        // Catch the influence at the boundary of the eight-cell lookup.
        rho=max(rho,smoothstep(.56,.739,max(limit.x,max(limit.y,limit.z)))*1.78);
        if(rho<closest){
            closest=rho;
            chosen=mineral;
            q=t/span;
        }
    }
    float d=sqrt(max(.001,closest))+wear;
    float skin=1.-smoothstep(.51-r,1.06+r,d);
    float low=smoothstep(.09,.88,-q.y-.29*q.x-.27*q.z);
    float groove=(1.-smoothstep(.0,.37+r,abs(d-.92)))*low*(.09+.77*chosen.y);
    float protrusion=skin*(1.-.47*d*d)*(.55+.45*chosen.z)-.16*groove;
    return vec3(protrusion,skin*(chosen.x-.46+.27*q.y),groove);
}
// Sediment scours broad, smoother pockets across low channel walls.
// Return abrasion, sheltered groove, signed relief and mineral staining.
vec4 lowRock(vec3 p,float relative,float footprint,vec3 speck,vec3 scratches){
    vec3 broad=warpRock(p.xz*.091);
    vec3 local=warpRock(p.zx*.31+vec2(5.71,-6.24));
    float bed=relative+.61*local.x+.16*speck.g+.065*scratches.r;
    float limit=3.18+2.02*broad.z+1.47*local.z;
    float sanded=(1.-smoothstep(limit-1.,limit+1.93,bed))*(.78+.39*broad.y);
    // A little edge damage from the wall photos breaks the continuity
    // of the contact at centimetre scale.
    vec3 stone=p+vec3(0.,.046*speck.x+.025*scratches.y,0.);
    vec4 joint=channelBed(stone,relative,footprint);
    float bowl=smoothstep(-.04,.47,local.g+.44*broad.z+.11*speck.x);
    float d=relative+.54*local.z+.23*speck.r+.045*scratches.r;
    float arch=1.-smoothstep(.0,.71,abs(d-.63));
    float stain=.093*local.z+.085*speck.r+.055*scratches.r+.119*broad.g;
    stain+=.14*(1.-smoothstep(.23,.73,d))-.11*arch*bowl;
    return vec4(sanded,joint.y,joint.x-.07*arch*bowl,stain);
}
// Blend the registered traces into the east bank. Occluded rock and
// surfaces grazing the original lens keep their own physical bedding.
vec3 eastDetail(vec3 N,float pixelSize,float d,vec3 wear,inout float band,inout float cutDepth,
                inout vec3 photoSlope,inout float coverage,out float bare){
    bare=0.;
    vec3 q=vStone-vec3(-163.,20.,603.);
    vec3 delta=q*vec3(.55,.67,.88);
    float zone=1.-smoothstep(22.,43.,length(delta)+5.*wear.b);
    zone*=smoothstep(-30.,-10.,q.x+.17*q.z+wear.r*4.)*(1.-smoothstep(295.,335.,d));
    if(zone<=0.||d>335.)return vec3(1.);
    float rock=zone*smoothstep(.08,.47,1.-N.y)*smoothstep(-16.1,-12.9,q.y+wear.r*1.7);
    float rise=q.y-.151*q.x-.026*q.z;
    float bed=rise+.06*wear.r+.034*warpRock(q.xy*vec2(.46,1.51)).b;
    float warm=smoothstep(-5.32,-5.07,bed)*(1.-smoothstep(-3.04,-2.72,bed));
    float above=smoothstep(8.1,8.52,bed);
    float red=smoothstep(4.87,5.69,bed)*(1.-above);
    warm+=red;
    warm+=smoothstep(10.92,11.79,bed)*(1.-smoothstep(13.8,14.3,bed));
    float buff=smoothstep(-9.08,-8.64,bed)*(1.-smoothstep(-6.82,-6.54,bed));
    // The buff slab and upper red lip have broad, fresh fracture planes.
    // Reduce loose flecks in their interiors. Chipped edges keep the grit.
    bare=rock*(.73*buff+.83*red+.18*above);
    vec3 tint=mix(vec3(1.),mix(vec3(.82,.72,.609),vec3(.794,.602,.52),warm)
                         *(1.+.174*buff+.083*wear.r),rock);
    if(rock<.001)return tint;
    // Carry the local inclination and interrupted bedding across the
    // outer wall and into shadowed patches the camera could not see.
    float local=rock*(1.-smoothstep(105.,227.,d));
    vec3 chip=warpRock(q.xy*.81+q.z*vec2(.76,-.47));
    float levelBed=bed+.081*chip.g+.064*wear.b;
    float shift=q.x*.75+q.z*.66+.16*chip.x+.12*wear.y;
    float corner=warpRock(vec2(shift*.24,levelBed*.34)).x;
    vec3 split=weatherBed((shift-.19*levelBed+.93*corner)*.348+19.,pixelSize*.43);
    vec3 slab=weatherBed(levelBed*.71+63.,pixelSize);
    float matrix=smoothstep(-.32,.40,chip.x+.34*wear.z-.23*warm);
    vec3 fine=weatherBed((levelBed+.029*chip.x)*4.68+137.,4.1*pixelSize);
    float joint=.39*split.y*smoothstep(.02,.42,chip.x+corner)+.45*slab.y+.25*fine.y*matrix;
    float edgeTone=.13*split.x+.15*slab.x+.16*slab.z+matrix*(.21*fine.x+.19*fine.z);
    // Draw only the small-scale residual of the local fine plates.
    // The same broad block or dark joint must not repeat along the ridge.
    vec2 coord=vec2(shift,levelBed)+.12*chip.xy+.31*wear.rg;
    vec2 lattice=abs(fract(coord*vec2(.064,.135)+.39)-.5);
    vec2 sampleAt=vec2(1911.,.0)+lattice*vec2(590.,470.);
    sampleAt.y+=238.;
    vec3 lookup=vec3(sampleAt.x/3072.,1.-sampleAt.y/960.,2.);
    float stoneLevel=clamp(log2(max(1.,pixelSize*52.)),.41,4.);
    float fragment=textureLod(rockFields,lookup,stoneLevel).r-textureLod(rockFields,lookup,stoneLevel+2.23).r;
    float bridge=clamp(1.+edgeTone-1.27*joint+1.75*fragment,.35,1.69);
    band=mix(band,bridge+.70*(band-1.),.78*local);
    cutDepth=mix(cutDepth,.73*cutDepth+.56*edgeTone+.90*fragment-.81*joint,local);
    vec3 m=towerSample(vStone,N,pixelSize,chip.r);
    coverage=rock*m.b*(1.-smoothstep(140.,333.,d));
    // Compress deep seams gradually, retaining rock grain in shadow.
    float deltaLight=m.r-.5;
    float detail=.999+2.3*deltaLight*inversesqrt(1.+5.8*deltaLight*deltaLight);
    float stain=(m.g-.71)*smoothstep(.25,.65,m.g);
    tint*=mix(vec3(1.),vec3(1.+.31*stain,1.-.18*stain,1.-.32*stain),coverage);
    band=mix(band,detail,.955*coverage);
    cutDepth=mix(cutDepth,(detail-1.)*.51,coverage);
    photoSlope*=1.-.74*coverage;
    return tint;
}
// A separate sight line covers the cooler west bank and the scree
// beyond it. Compare log distances so precision follows the lens scale.
uniform mat3 bendProjection;
uniform vec3 bendEye;
vec3 bendDetail(vec3 N,float pixelSize,float d,vec3 wear,inout float band,inout float cutDepth,
                inout vec3 photoSlope,inout float registered){
    if(d>560.)return vec3(1.);
    vec3 q=vStone-vec3(-202.,13.,589.);
    float zone=(1.-smoothstep(238.,334.,length(q.xz+vec2(79.,86.))+22.*wear.r))
                *(1.-smoothstep(421.,560.,d));
    zone*=1.-smoothstep(18.,39.,q.x+.28*q.z+7.*wear.z);
    zone*=1.-smoothstep(8.,39.,q.z-.23*q.x+7.*wear.g);
    zone*=smoothstep(10.,28.,distance(vGround,vec3(32572.7,137.,-1422.8)));
    zone*=smoothstep(.013,.146,1.-N.y);
    if(zone<=.001)return vec3(1.);
    float r=length(q*vec3(.70,.63,.66));
    float front=1.-smoothstep(11.,35.,r+7.*wear.z);
    vec3 grain=warpRock(q.zy*.241+q.x*vec2(.19,.066));
    // The survey and shelf volume already block light in this recess.
    // Use the image for its relief, leaving exposure to the shared lighting.
    vec3 tint=mix(vec3(.938,.948,.957),vec3(.886,.9,.918),front);
    tint*=1.+.099*grain.y+.074*wear.z;
    vec3 ray=vStone-bendEye;
    vec3 frame=bendProjection*ray;
    float amount=0.,detail=1.;
    if(frame.z>32.){
        vec2 uv=(frame.xy/frame.z-vec2(0.,48.))/vec2(334.,288.);
        vec2 edge=min(uv,1.-uv);
        float fade=smoothstep(.0,.092,min(edge.x,edge.y)+.02*grain.b);
          fade*=smoothstep(.14,.57,dot(N,-normalize(ray)));
        if(fade>0.){
            float level=clamp(log2(max(1.,pixelSize*1750./frame.z)),0.,3.7);
            vec3 m=textureLod(rockFields,vec3(.375*uv.x,1.-uv.y,3.),level).rgb;
            float error=abs(log2(frame.z/32.)-m.b*4.);
            amount=fade*zone*smoothstep(.025,.57,m.g)*(1.-smoothstep(.018,.065,error));
            detail=clamp(.999+2.14*(m.r-.5),.27,1.67);
            tint*=1.+amount*(m.g-.71)*vec3(.19,-.035,-.23);
        }
    }
    // The lighter plates on top of the rise break into a darker,
    // irregular shoulder. Carry the rock around the hidden side with
    // oblique fractures, not a stretched edge of the source photograph.
    float nearRange=front*(1.-smoothstep(129.,236.,d));
    float shift=dot(q.xz,vec2(.6068,.7949));
    vec2 local=vec2(shift,q.y)+grain.xy*.38+.59*wear.rg;
    float fissure=0.,wedge=0.;
    if(nearRange>.001){
        vec3 crossBed=weatherBed(dot(local,vec2(.504,.226))+41.,.54*pixelSize);
        vec3 block=weatherBed(dot(local,vec2(-.17,.347))+23.,.40*pixelSize);
        float breakage=smoothstep(-.26,.37,grain.x+.35*wear.b);
        fissure=(crossBed.y*(.32+.66*breakage)+.59*block.y)*nearRange;
        wedge=(.136*crossBed.x+.094*block.z+.21*grain.g)*nearRange;
    }
    float crust=zone*nearRange;
    band=mix(band,clamp(1.+.58*(band-1.)+wedge-.98*fissure,.29,1.62),crust);
    band=mix(band,detail+.15*(band-1.),.82*amount);
    cutDepth=mix(cutDepth,.49*cutDepth+.82*wedge-.81*fissure,crust);
    cutDepth=mix(cutDepth,.51*(detail-1.),.84*amount);
    photoSlope*=1.-.63*max(amount,crust);
    registered=max(registered,amount);
    return mix(vec3(1.),tint,zone);
}
// The lighter sandstone around Wind Caves forms ledges with open
// seams and small solution pockets. Preserve their inclination around
// changes in the direction of the wall. The same field crosses from
// the measured protrusions back to the single-height valley side.
vec3 paleBank(vec3 p,vec3 wear,float pixel,float weight,inout float band,inout float cutDepth){
    vec3 q=p-vec3(-326.,29.,1262.);
    float local=1.-smoothstep(14.,62.,length(q*vec3(.94,.66,1.2))+7.*wear.x);
    float seam=weight*(.57+.43*local);
    vec4 cut=brokenSandstone(p,pixel);
    float uplift=cut.x,division=cut.y,cav=cut.z;
    float tone=clamp(1.+uplift-.89*division-.77*cav+.13*cut.w,.27,1.58);
    band=mix(band,tone+.40*(band-1.),seam*.79);
    cutDepth+=seam*(uplift-.76*division-.69*cav);
    vec3 tint=mix(vec3(.982,.948,.937),vec3(.86,.831,.818),local);
    return mix(vec3(1.),tint*(1.+.078*cut.w),weight);
}
// Pixel quads along a cliff silhouette can have no usable derivative
// in a low-resolution cube face. A single invalid normal contaminates
// every wider reflection mip. In that case keep the measured slope.
vec3 surfaceUnit(vec3 v,vec3 fallback){
    float len2=dot(v,v);
    if(len2<1.e-23||floatBitsToUint(len2)>=0x7f800000u)return fallback;
    return v*inversesqrt(len2);
}
vec3 catchment(vec2 p,vec2 dx,vec2 dy){
    return vec3(textureGrad(aggregateFields,vec3(p,0.),dx,dy).a,
                textureGrad(aggregateFields,vec3(p,1.),dx,dy).a,
                textureGrad(aggregateFields,vec3(p,2.),dx,dy).a)*2.-1.;
}
vec3 sediment(out vec3 N,out vec3 ledgeSky,vec3 eyePosition) {
    ledgeSky=vec3(1.);
    vec3 dPdx=dFdx(eyePosition)*mat3(viewMatrix),dPdy=dFdy(eyePosition)*mat3(viewMatrix);
    // Estimate a pixel's world size without the slope discontinuity
    // between adjoining triangles. Remove perspective foreshortening
    // before accounting for the interpolated orientation of the wall.
    vec2 uvEye=eyePosition.xy/min(-.0001,eyePosition.z);
    vec2 across=dFdx(eyePosition.xy)-uvEye*dFdx(eyePosition.z);
    vec2 down=dFdy(eyePosition.xy)-uvEye*dFdy(eyePosition.z);
    float pixelSize=max(length(across),length(down));
    vec2 p=vGround.xz;
    float d=distance(center,p);
    vec3 baseN=surfaceUnit(vSlope,vec3(0.,1.,0.));
    // Resolve small gullies from the existing 20 m elevation grid. The
    // outer triangles can span 128 m. Use a fixed baseline so driving past
    // a clip ring doesn't drag the lighting along the side of the hill.
    if(d>1100.){
        vec2 uv=((p+vec2(18432.,61440.))/20.+.5)/5120.;
        vec2 e=vec2(.70/5120.,0.);
        vec2 slope=vec2(textureLod(ranges,uv-e,0.).r-textureLod(ranges,uv+e,0.).r,
                        textureLod(ranges,uv-e.yx,0.).r-textureLod(ranges,uv+e.yx,0.).r);
        vec3 bank=normalize(vec3(slope.x,28.,slope.y));
        float rim=max(abs(p.x-center.x),abs(p.y-center.y));
        float weight=smoothstep(1100.,2550.,d)*(1.-smoothstep(11900.,14300.,rim));
        baseN=normalize(mix(baseN,bank,weight));
    }
    float ao=1.;
    if(d>595.&&d<7980.)for(int band=1;band>=0;band--){
        vec3 at;
        float confidence=middlePage(p,d,band==1,at);
        if(confidence>0.){
            // Keep fine slope and skylight through the 8, 16 and 32 m
            // triangle rings. Ridge crests and hollows stay in world space.
            float scale=band==1?2.:1.;
            // A survey post only a pixel wide can't carry fine convexity.
            // Widen the slope footprint and ease off the curvature contrast
            // before an oblique hillside turns into a comb of dark pixels.
            float span=max(length(dPdx.xz),length(dPdy.xz))/(4.*scale);
            float radius=mix(.84,1.85,smoothstep(.42,1.8,span));
            vec3 e=vec3(radius/1025.,0.,0.);
            at.xy=clamp(at.xy,vec2((.5+radius)/1025.),vec2((1024.5-radius)/1025.));
            vec4 h=vec4(middleHeight(at-e),middleHeight(at+e),
                        middleHeight(at-e.yxz),middleHeight(at+e.yxz));
            vec3 normal=normalize(vec3(h.x-h.y,8.*radius*scale,h.z-h.w));
            float curve=(dot(h,vec4(.25))-middleHeight(at))*normal.y*.75/(scale*radius);
            curve*=1.-smoothstep(.38,1.44,span);
            float w=confidence*smoothstep(595.,930.,d);
            baseN=normalize(mix(baseN,normal,w));
            // Broad highlights on the crests, narrower shadows along
            // the fine tributaries resolved in the 4 m and 8 m surveys.
            float relief=.52+.24*smoothstep(.024,.23,1.-normal.y);
            ao=mix(ao,clamp(1.-relief*curve,.61,1.22),w);
        }
    }
    vec3 topo=baseN;
    if(d<970.&&d>8.) {
        vec2 at=(p-origin)/2048.,uv=fract(at);
        vec3 n=slope(int(at.x)+2*int(at.y),uv);
        float w=(1.-smoothstep(615.,960.,d))*smoothstep(8.,48.,d);
        // Horizontal derivatives across a nearly vertical raster cell
        // describe the foot of the rock, not its entire facade.
        vec2 r=p-vec2(31872.,-4608.);
        vec2 edge=min(r,vec2(1536.,4608.)-r);
        w*=1.-smoothstep(0.,32.,min(edge.x,edge.y))*(1.-smoothstep(54.,115.,d));
        w*=smoothstep(.16,.67,topo.y);
        topo=surfaceUnit(mix(topo,surfaceUnit(n,topo),w),topo);
        ao=mix(ao,length(n),w);
    }
    // Resolve the half-metre channels even beyond the finest mesh ring.
    // The cardinals stay inside one survey, including at atlas corners.
    if(landmarkGrid.z>0.&&d<345.){
        vec2 at=(p-landmarkGrid.xy)*landmarkGrid.z;
        vec2 border=min(at,1023.-at);
        float w=smoothstep(2.,32.,min(border.x,border.y))*(1.-smoothstep(220.,345.,d));
        if(w>0.){
            vec2 slot=vec2(mod(landmarkGrid.w,2.),floor(.5*landmarkGrid.w));
            vec3 uv=vec3((at+slot*1024.+.5)/2049.,4.);
            vec3 e=vec3(.86/2049.,0.,0.);
            vec4 v=vec4(textureLod(localDEM,uv-e,0.).r,textureLod(localDEM,uv+e,0.).r,
                        textureLod(localDEM,uv-e.yxz,0.).r,textureLod(localDEM,uv+e.yxz,0.).r);
            float pitch=1./landmarkGrid.z;
            vec3 bank=normalize(vec3(v.x-v.y,1.72*pitch,v.z-v.w));
            float curve=(dot(v,vec4(.25))-textureLod(localDEM,uv,0.).r)*bank.y/pitch;
            float influence=w*smoothstep(.18,.49,topo.y)*smoothstep(4.,13.,d);
            topo=surfaceUnit(mix(topo,bank,influence),topo);
            ao=mix(ao,clamp(1.-1.04*curve,.56,1.21),influence);
        }
    }
    N=topo;
    vec3 rgb=texture2D(satellite,((p+vec2(18432.,61440.))/20.+.5)/5120.).rgb;
    vec4 aerial=ortho(p);
    rgb=mix(aerial.rgb,rgb,smoothstep(510.,970.,d));
    float lum=dot(rgb,vec3(.30,.57,.13));
    // Avoid lighting strong, pre-existing photographic shadows a second time.
    rgb=mix(rgb,vec3(.60,.51,.44)+rgb*.12,.85*(1.-smoothstep(.18,.67,lum)));
    rgb=mix(vec3(lum),rgb,1.07);
    vec3 land=mix(rgb,vec3(.665,.59,.51),.19)*vec3(.805,.773,.76);
    land=pow(max(vec3(.075),land),vec3(2.3))*ao;
    vec4 farRoad=vec4(0.);
    if(d>174.&&d<6100.)farRoad=highway(p,dPdx.xz,dPdy.xz,pixelSize,d);
    // Carry the pale silt of the badlands through the outer rings. The
    // same slope test applies crossing the 3.5 km material boundary.
    float basin=1.-smoothstep(.66,1.25,length((p-vec2(23200.,-29000.))/vec2(8400.,4700.)));
    vec3 distantSilt=dot(land,vec3(.3,.57,.13))*vec3(1.085,1.024,.94);
    land=mix(land,distantSilt,.42*basin*smoothstep(.034,.245,1.-topo.y)*smoothstep(2400.,3400.,d));
    if(d>3500.)return mix(land,farRoad.rgb,farRoad.a);
    vec3 distant=land;
    vec2 coord=(p-roadCorner)/512.;
    vec2 road=textureLod(roadMap,vec3(coord,0.),0.).rg*8.;
    road.x=mix(road.x,8.,smoothstep(144.,182.,d));
    // The second page is independently snapped to multiples of 384 m.
    // Hand off to the world-fixed vector road before reaching its directory.
    vec2 wideOrigin=floor((roadCorner+448.)/384.)*384.-768.;
    vec2 wideRoad=textureLod(roadMap,vec3((p-wideOrigin)/1536.,1.),0.).rg;
    float roadVisibility=1.-smoothstep(216.,276.,d);
    road.y=mix(road.y,wideRoad.r*8.,smoothstep(144.,182.,d));
    float overhead=0.;
    if(wideRoad.r>.93&&road.y<6.8){
        // Below a separate deck, the wide page carries pier proximity.
        // The moving shadow map still handles the direct beam of sunlight.
        float pier=1.-smoothstep(.01,.50,wideRoad.g);
        float roof=(1.-smoothstep(4.1,6.8,road.y))*(1.-smoothstep(106.,157.,d));
        overhead=(.53+.28*pier)*roof;
        road.y=8.;
    }
    float asphalt=max(farRoad.a,roadVisibility*(1.-smoothstep(3.65,3.95,road.y)));
    // Crossfade the near wheel marks to the same world routes in the
    // aerial mipmaps. Filtering coverage keeps thin trails from blinking.
    float corridor=(1.-aerial.a)*smoothstep(72.,148.,d)*(1.-smoothstep(670.,960.,d));
    corridor*=smoothstep(.82,.98,topo.y)*(1.-asphalt);
    float wash=max(1.-smoothstep(1.65,3.9,road.x),corridor);
    float steep=smoothstep(.023,.28,1.-topo.y);
    // Orthophotos only see the tops of near-vertical ledges. Transition to
    // a neutral rock albedo before projecting field textures along the wall.
    // Fine sediment stains the foot of a wall unevenly. Keep the wall
    // projection on near-vertical faces even where they meet the floor.
    vec3 scree=warpRock(vStone.xz*vec2(.69,.77)+vStone.y*vec2(.16,.48));
    vec3 scuff=warpRock(vStone.zx*2.6+vStone.y*vec2(1.2,-.8));
    float bank=smoothstep(-.18,1.44,vRise+1.09*scree.x+.36*scuff.z);
    float toe=mix(1.,bank,smoothstep(.15,.84,topo.y));
    float wall=smoothstep(.07,.46,1.-topo.y)*mix(.77,1.,toe);
    vec3 deposition=facies(vStone);
    vec3 mixture=bankMixture(vStone,topo,vScree.x,d);
    vec3 shadeFree=rgb/max(.32,dot(rgb,vec3(.30,.57,.13)));
    vec3 cliffColor=vec3(.292,.273,.252)*clamp(shadeFree,vec3(.97),vec3(1.04));
    cliffColor*=mix(1.015,.90+.23*smoothstep(.30,.86,lum),smoothstep(.08,.61,topo.y));
    cliffColor*=mix(vec3(1.),vec3(1.004,.861,.801),deposition.x);
    cliffColor*=mix(vec3(1.),vec3(.62,.665,.699),deposition.y);
    cliffColor*=mix(vec3(1.),vec3(1.14,1.09,.982),deposition.z);
    cliffColor*=mix(vec3(.96,.929,.88)+.072*scree.y,vec3(1.),bank);
    // On regional walls aerial colour is low-frequency evidence. Use
    // gentle chroma corrections only, without baking in overhead shade.
    vec2 regionEdge=min(vGround.xz-vec2(31872.,-4608.),vec2(33408.,0.)-vGround.xz);
    float regional=(1.-smoothstep(-160.,147.,min(regionEdge.x,regionEdge.y)))*
        (1.-smoothstep(485.,1040.,d));
    vec3 tint=clamp(shadeFree,vec3(.82),vec3(1.19));
    float tone=.91+.14*smoothstep(.29,.79,lum);
    cliffColor*=mix(vec3(1.),tone*mix(vec3(1.),tint,.56),regional);
    land=mix(land,cliffColor,wall*(1.-smoothstep(1250.,3250.,d)));
    float grit=clamp((.79-lum)*2.65+.29+.14*sin(dot(p,vec2(.33,.12))),.06,.95);
    grit=mix(grit,.08,wash);
    const mat2 rot=mat2(.8,-.6,.6,.8);
    vec3 sand=texture(aggregateFields,vec3(rot*p*.185,2.)).rgb;
    vec3 gravel=texture(aggregateFields,vec3(p*.132,0.)).rgb;
    vec3 grain=mix(sand,gravel,grit);
    vec3 broad=texture(aggregateFields,vec3(rot*p*.014,0.)).rgb;
    vec3 vein=texture(aggregateFields,vec3(p*.0039,2.)).rgb;
    // Strata bend over tens of metres. A separate, faster field varies the
    // fractures independently of bedding and across elevation contours.
    vec3 fold=washDrift(rot*p*.018);
    float along=dot(p,vec2(.61,.79));
    vec3 wear=washDrift(vec2(along,vGround.y)*.073);
    float strata=vStone.y+.155*vStone.x-.05*vStone.z+11.*fold.x+1.75*wear.y;
    float axis=mix(vAxis,smoothstep(.22,.78,abs(topo.z)),smoothstep(55.,109.,d));
    vec2 uvZ=vec2(vStone.z+2.25*wear.z,strata+.057*vStone.z);
    vec2 uvX=vec2(vStone.x+2.1*wear.x,strata-.033*vStone.x);
    vec3 rock=mix(texture(aggregateFields,vec3(uvZ*vec2(.06,.098),1.)).rgb,
                  texture(aggregateFields,vec3(uvX*vec2(.06,.098),1.)).rgb,axis);
    vec3 outcrop=texture(aggregateFields,vec3(vec2(along+7.*fold.z,strata)*vec2(.008,.013),1.)).rgb;
    #ifdef SPLIT_MOUNTAIN
    float splitChips=1.-wash,matched=0.;
    vec3 splitTracks=vec3(road.x,0.,0.);
    #endif
    #ifdef LOW_TERRAIN
    // One set of normal and colour samples. Omit the parallax walk, joint
    // intersections and individual stone fields on integrated graphics.
    float micro=1.-smoothstep(56.,215.,d);
    float ground=(1.-steep)*(1.-asphalt)*micro;
    float packedSand=vSand*(1.-wash*.72);
    float bedding=rock.b-.49+.62*(outcrop.b-.49);
    float granular=grain.b-.49+.45*(broad.b-.49);
    // Vary the dry track in the same world space as the full material.
    // Low uses the existing centreline sample and broad sediment field.
    float scoured=smoothstep(.055,.34,fold.x-.52*fold.y)*smoothstep(4.,6.,road.y);
    float wheel=abs(road.x-.79+.066*fold.z);
    float track=wash*(.109+.055*fold.y-(.073+.099*scoured)
                     *(1.-smoothstep(.095,.33+.064*scoured,wheel)));
    land*=clamp(1.+ground*(granular+track+.12*packedSand)+wall*bedding*1.5,.48,1.68);
    #else
    vec2 dxZ=dFdx(uvZ),dyZ=dFdy(uvZ),dxX=dFdx(uvX),dyX=dFdy(uvX);
    vec2 localZ=vec2(vStone.z,vStone.y+.127*vStone.x+.044*vStone.z);
    vec2 localX=vec2(vStone.x,vStone.y+.204*vStone.x-.04*vStone.z);
    vec2 zx=dFdx(localZ),zy=dFdy(localZ),xx=dFdx(localX),xy=dFdy(localX);
    // A sloping ceiling collapses both vertical projections. Carry the
    // field photograph around the lip on a horizontal tangent plane.
    // Derivatives precede dynamic branches and stay independent of blending.
    float ceiling=smoothstep(.24,.87,-topo.y);
    vec2 roof=rot*vStone.xz+.22*wear.xy;
    vec2 hx=dFdx(roof),hy=dFdy(roof);
    vec3 V=normalize(-eyePosition*mat3(viewMatrix));
    float footprint=pixelSize/max(.18,dot(V,topo));
    vec3 driftRay=V-topo*dot(V,topo);
    driftRay*=1./max(.31,dot(V,topo));
    vec4 shelf=shelfUV(vStone);
    vec4 reachUV=vec4(driftRay.z,driftRay.y,driftRay.x,driftRay.y)*vec2(.074,.204).xyxy;
    vec4 pxX=dFdx(shelf)*vec2(3072.,960.).xyxy,pxY=dFdy(shelf)*vec2(3072.,960.).xyxy;
    float lod=max(0.,.5*log2(max(.01,max(dot(pxX,pxX),dot(pxY,pxY))*.69)));
    // Limit discontinuous mip selection across steep, narrow triangles.
    float estimate=log2(max(1.,length(eyePosition)*.181/sqrt(max(.17,dot(V,topo)))));
    lod=clamp(lod,estimate-.38,estimate+.55);
    float band=1.,cutDepth=0.,polished=0.;
    float fines=0.,clastDepth=0.,flakeDust=0.;
    vec3 photoSlope=vec3(0.);
    float closeRange=1.-smoothstep(30.,95.,d);
    if(steep>.001){
        float beds=smoothstep(-.34,.34,fold.y+.56*wear.x);
        float z=0.,x=0.;
        if(axis<1.)z=faceTone(uvZ,dxZ,dyZ,beds);
        if(axis>0.)x=faceTone(uvX,dxX,dyX,beds);
        float face=mix(z,x,axis)*inversesqrt(axis*axis+(1.-axis)*(1.-axis));
        band=clamp(1.+face*.64+.13*wear.z+.17*fold.z,.62,1.56);
        if(closeRange>0.){
            vec3 weights=shelfWeights(vStone);
            float baseLOD=max(2.8,estimate);
            float mid=bench(rockFields,shelf,axis,weights,baseLOD);
            // Differentiate a disk on the wall, avoiding the visible mip
            // texel grid of screen derivatives at arm's length. Three equal
            // angular offsets sample the same photographic relief.
            vec3 U=vec3(topo.z,0.,-topo.x)/max(.0001,length(topo.xz));
            vec3 H=cross(topo,U);
            float eps=.021+.62*min(.095,footprint);
            vec4 du=vec4(U.z,U.y,U.x,U.y)*vec2(.074,.204).xyxy*eps;
            vec4 dv=vec4(H.z,H.y,H.x,H.y)*vec2(.074,.204).xyxy*eps;
            float north=bench(rockFields,shelf+dv,axis,weights,baseLOD);
            float west=bench(rockFields,shelf-.5*dv-.8660254*du,axis,weights,baseLOD);
            float east=bench(rockFields,shelf-.5*dv+.8660254*du,axis,weights,baseLOD);
            photoSlope=(H*(north-.5*(east+west))+U*(.8660254*(east-west)))/(1.5*eps);
            // Two bounded relief steps. An oblique view sees more of the
            // sheltered underside of each shelf. Clamp travel at grazing rays.
            float relief=bench(rockFields,shelf+reachUV*mid*.076,axis,weights,max(1.8,lod));
            float edge=bench(rockFields,shelf+reachUV*(mid+relief)*.039,axis,weights,lod);
            vec3 abrasion;
            vec4 cut=outcropField(rockFields,vStone,min(.21,footprint*.65),abrasion);
            // Additional material at centimetre scales. Retain small angular
            // breaks at the edges of a bed when viewed almost edge-on.
            vec2 scale=vec2(.188,.479);
            vec3 fineZ=fieldRock(1.,localZ*scale,zx*scale,zy*scale);
            vec3 fineX=fieldRock(1.,localX*scale,xx*scale,xy*scale);
            vec3 chips=mix(fineZ,fineX,axis);
            float chipsTone=dot(chips,vec3(.77,.41,.64));
            // High-pass the same local patch that supplies the chips.
            // Keep its fine marks on intact blocks when the larger cuts
            // are suppressed. Mip selection follows distance, not colour.
            float scaleMix=smoothstep(.009,.027,footprint)*(1.-smoothstep(.065,.13,footprint));
            if(scaleMix>.001&&vExposed>.001){
                vec2 k=vec2(.055,.162);
                float level=clamp(log2(max(1.,153.*sqrt(footprint*pixelSize))),.72,4.2);
                vec2 pz=(localZ+.063*localX.yx+.17*wear.xy)*k;
                vec2 px=(localX-.091*localZ.yx+.15*wear.yz)*k;
                vec3 chipZ=vec3(0.),chipX=vec3(0.);
                if(axis<1.)chipZ=textureLod(rockFields,vec3(pz,0.),level).rgb-textureLod(rockFields,vec3(pz,0.),level+1.85).rgb;
                if(axis>0.)chipX=textureLod(rockFields,vec3(px,0.),level).rgb-textureLod(rockFields,vec3(px,0.),level+1.85).rgb;
                flakeDust=scaleMix*dot(mix(chipZ,chipX,axis),vec3(.83,.61,.62))*inversesqrt(axis*axis+(1.-axis)*(1.-axis));
            }
            float grain=dot(abrasion,vec3(.24,.29,.16));
            float visible=closeRange*(1.-smoothstep(.05,.24,footprint));
            float highBank=vExposed;
            cutDepth=cut.x*visible*(1.+.66*highBank);
            float ledge=clamp(1.082+1.13*edge+.23*cut.z+.21*cut.w-.58*cut.y+.34*chipsTone+.24*grain,.27,1.65);
            ledge*=1.+highBank*clamp(.18*cut.z+.21*cut.w-.32*cut.y,-.4,.24);
            // Reuse the high frequencies in the local cliff photographs.
            // The difference of mips avoids imposing a second set of beds.
            // A scale just below 1 mm per texel gives fine grain at arm's length.
            float pores=1.-smoothstep(.006,.028,footprint);
            if(pores>0.){
                vec2 k=vec2(.42,1.03);
                vec2 uvz=(localZ+.124*localX.yx+.104*wear.xy)*k;
                vec2 uvx=(localX-.191*localZ.yx+.124*wear.yz)*k;
                float fineLOD=clamp(log2(max(1.,1350.*pixelSize/sqrt(max(.17,dot(V,topo))))),1.3,5.2);
                vec3 az=textureLod(rockFields,vec3(uvz,1.),fineLOD).rgb;
                vec3 ax=textureLod(rockFields,vec3(uvx,1.),fineLOD).rgb;
                vec3 bz=textureLod(rockFields,vec3(uvz,1.),fineLOD+2.25).rgb;
                vec3 bx=textureLod(rockFields,vec3(uvx,1.),fineLOD+2.25).rgb;
                fines=dot(mix(az-bz,ax-bx,axis),vec3(.71,.55,.46))*pores;
            }
            if(ceiling>.001){
                vec2 st=roof*vec2(.095,.24);
                vec2 tangent=(rot*driftRay.xz)*vec2(.095,.24);
                float base=dot(textureLod(rockFields,vec3(st,1.),baseLOD).rgb-bedMean,weights);
                float reliefY=dot(textureLod(rockFields,vec3(st+tangent*(.065*base),1.),lod).rgb-bedMean,weights);
                vec2 km=vec2(.183,.47);
                vec3 flake=fieldRock(1.,roof*km,hx*km,hy*km);
                float value=dot(flake,vec3(.62,.47,.71));
                float underside=clamp(1.04+1.41*reliefY+.73*value-.37*cut.y+.38*grain,.46,1.58);
                ledge=mix(ledge,underside,ceiling);
                band=mix(band,underside,ceiling);
                // A ceiling bump must perturb both horizontal axes.
                vec2 delta=eps*vec2(.095,.24);
                float du=dot(textureLod(rockFields,vec3(st+vec2(delta.x,0.),1.),baseLOD).rgb-bedMean,weights)-base;
                float dv=dot(textureLod(rockFields,vec3(st+vec2(0.,delta.y),1.),baseLOD).rgb-bedMean,weights)-base;
                vec2 slope=(vec2(du,dv)*rot)/eps;
                photoSlope=mix(photoSlope,vec3(slope.x,0.,slope.y),ceiling);
                cutDepth*=1.-.65*ceiling;
                fines*=1.-ceiling;
                rock=mix(rock,textureGrad(aggregateFields,vec3(roof*.07,1.),hx*.07,hy*.07).rgb,ceiling);
            }
            band=mix(band,ledge*mix(1.,band,.43),visible*toe);
            // Grain size and coverage follow the local unit and patches
            // exposed through the matrix. The second projection carries
            // the same material around returns and under overhangs.
            float darkBank=(1.-smoothstep(11.,48.,length(vStone-vec3(-202.,13.,589.))+7.*wear.r))
                *(1.-nearFold(vStone));
            float coarse=max(mixture.x+.71*mixture.y,.592*darkBank);
            if(coarse>.001){
                vec3 matrix=warpRock(vec2(dot(vStone.xz,vec2(.306,.277)),vStone.y*.64));
                float cobbles=smoothstep(-.36,.28,matrix.x+.31*matrix.z+.18*abrasion.g);
                float lens=smoothstep(-.47,.30,matrix.g+.37*wear.g+.29*matrix.r);
                float volume=visible*toe*coarse*smoothstep(.08,.57,1.-topo.y);
                float amount=volume*(.46+.41*cobbles+.12*lens);
                float resolve=1.-smoothstep(.026,.085,footprint);
                if(amount>.001){
                    float level=clamp(log2(max(1.,257.*sqrt(footprint*pixelSize))),.06,4.3);
                    vec3 mixAB=conglomerate(vStone,axis,matrix,level);
                    if(ceiling>.001)mixAB=mix(mixAB,cobbleField(roof*.741,level),ceiling);
                    float variable=.94+.28*wear.g;
                    vec3 fragment=mixAB*amount*variable;
                    float tone=1.61*fragment.r+.36*fragment.b;
                    land*=clamp(vec3(1.+tone)+vec3(.56,-.039,-.76)*fragment.g,vec3(.36),vec3(1.64));
                    clastDepth=.061*fragment.b*resolve;
                    cutDepth*=1.-amount*(.39+.33*lens);
                    band=mix(band,1.+.31*(band-1.),amount);
                    photoSlope*=1.-.55*amount;
                }
                if(volume*resolve>.001){
                    vec3 loc=vStone+vec3(0.,.094*vStone.z+.11*vStone.x,0.);
                    loc+=.086*matrix+.031*abrasion.yxz+.020*chips;
                    loc+=.042*warpRock(loc.zy*1.86+loc.x*.52);
                    float bite=clamp(.37*chipsTone+.096*grain+.19*fines,-.144,.144);
                    vec3 stones=gravelLens(loc*2.51,min(.19,3.1*footprint),bite);
                    stones*=volume*resolve*(.22+.65*lens);
                    float difference=stones.g*.72-.52*stones.b+.014*stones.r;
                    land*=clamp(vec3(1.+difference)+vec3(-.18,.122,.26)*stones.g,vec3(.38),vec3(1.71));
                    clastDepth+=.049*stones.r;
                }
            }
            float above=vStone.y-vChannel.x;
            if(vChannel.y>0.&&above<6.){
                float reserve=smoothstep(11.,23.,distance(vGround,vec3(32572.7,137.,-1422.8)));
                float activeZone=vChannel.y*visible*reserve*smoothstep(-.7,.25,above)*
                                 (1.-smoothstep(4.,6.,above))*smoothstep(.19,.67,1.-topo.y);
                vec4 patina=lowRock(vStone,above,footprint,scree,scuff);
                polished=activeZone*patina.x*(1.-.55*mixture.x-.30*mixture.y);
                land*=mix(vec3(1.),vec3(1.23,1.195,1.123)*(1.+patina.w)*max(.31,1.-1.04*patina.y),polished);
                band=mix(band,1.+.29*(band-1.)+.14*chipsTone,polished);
                // Narrow diffuse bounce under ceilings and shade at the
                // foot. Both vary with relief, fading through broken rock.
                float bottom=1.-smoothstep(.08,.89,above+.22*scree.x);
                float roofMask=smoothstep(.09,.78,-topo.y);
                land*=vec3(1.-.23*bottom*activeZone)+vec3(.21,.13,.062)*roofMask*activeZone;
                cutDepth=mix(cutDepth,cutDepth*.27+patina.z/.067,polished);
                clastDepth*=1.-.49*polished;
                photoSlope*=1.-.52*polished;
            }
        }
        vec3 mineral=mix(vec3(.917,.825,.76),vec3(1.05,1.095,1.15),beds);
        land*=mix(vec3(1.),mineral,steep*(1.-smoothstep(800.,3000.,d)));
    }
    float pale=mixture.z*steep*toe*(1.-smoothstep(65.,158.,d))*(1.-nearFold(vStone));
    pale*=smoothstep(31.,67.,distance(vGround,vec3(32602.,145.,-1449.)));
    if(pale>.001)land*=paleBank(vStone,wear,pixelSize,pale,band,cutDepth);
    float registered=0.,bare;
    land*=eastDetail(topo,pixelSize,d,wear,band,cutDepth,photoSlope,registered,bare);
    land*=bendDetail(topo,pixelSize,d,wear,band,cutDepth,photoSlope,registered);
    #ifdef SPLIT_MOUNTAIN
    matched=registered;
    #endif
    // The east shoulder continues the warmer rock exposed on the tower.
    vec3 returnQ=vStone-vec3(-163.,20.,603.);
    vec2 returnAxis=mat2(.75,-.66,.66,.75)*returnQ.xz;
    float returnRange=returnAxis.x+2.3*wear.b;
    float shoulderRock=smoothstep(9.,24.,returnRange)*(1.-smoothstep(42.,67.,returnRange))
        *(1.-smoothstep(9.,23.,abs(returnAxis.y)+2.3*wear.r))
        *smoothstep(-15.,-10.,returnQ.y+wear.r)*smoothstep(.17,.59,1.-topo.y)
        *(1.-smoothstep(98.,190.,d))*(1.-smoothstep(0.,.86,registered));
    land*=mix(vec3(1.),vec3(.865,.743,.627),shoulderRock);
    // Change the strength of the material on the same physical rock,
    // without introducing a second transparent mesh at the margin.
    float natural=vExposed*(1.-smoothstep(.11,.88,registered))
                 *(1.-smoothstep(.068,.25,footprint))*(1.-ceiling);
    float carved=0.,intact=0.,polish=0.;
    if(natural>.001){
        float mip=clamp(log2(max(.1,54.*sqrt(footprint*pixelSize))),-2.,4.2);
        vec4 joints,limits;
        // Slice the displaced surface with continuous world-space beds.
        // Interpolating the old height through a projected joint produces
        // little stair steps on the longest faces.
        vec4 beds=strataField(vStone,min(.28,footprint),0.,joints,limits);
        vec3 splitFace=shelfBreak(vStone,joints,limits,footprint);
        beds.x+=splitFace.x;
        beds.y=clamp(beds.y+splitFace.y,0.,1.);
        beds.z-=.24*splitFace.z;
        intact=beds.w*natural;
        // Preserve mineral grains on exfoliating stone. The resistant
        // interiors are smoother than the chipped faces either side.
        polish=.74*intact*smoothstep(.16,.69,beds.w+.38*wear.g)
               *smoothstep(14.,38.,length(returnQ.xz))*(1.-smoothstep(.10,.39,beds.y));
        vec2 platesHere=fractureSignal(vStone,vAxis,mip,joints);
        float fracture=clamp(platesHere.x,-.39,.3);
        float projected=1.+(2.11+shoulderRock*(.22+.53*smoothstep(.025,.18,-fracture)))*fracture;
        // Large resistant panels retain chips but lose unrelated through
        // cracks. Allow the colour to hold across a single jointed face.
        float scar=smoothstep(.056,.22,abs(fracture));
        projected=mix(projected,1.,beds.w*(.62-.34*scar));
        float ledge=clamp(1.-.76*beds.y+.62*beds.x,.26,1.22);
        ledge*=1.-.33*smoothstep(.52,1.,beds.y)*smoothstep(16.,42.,length(returnQ.xz));
        ledge*=1.+.54*splitFace.z;
        band=mix(band,(projected+mix(.36,.10,beds.w)*(band-1.))*ledge,natural*.94);
        float buffWall=(1.-smoothstep(18.,32.,returnQ.y))*(1.-smoothstep(20.,46.,length(returnQ.xz)));
        land*=1.+natural*(.018+.076*buffWall+.135*nearFold(vStone));
        land*=1.+vec3(.056,-.023,-.083)*beds.z*natural;
        // Differentiate the rock shape, never the edge of a photo mask.
        carved=beds.x;
        float patina=platesHere.y*natural;
        land*=vec3(1.+.28*patina,1.-.15*patina,1.-.37*patina);
        // Broad fractures have a calibrated tonal contrast even where
        // the source lacks enough resolution for a fine lighting normal.
        float resolved=smoothstep(.0015,.016,sqrt(footprint*pixelSize));
        cutDepth=mix(cutDepth,(cutDepth*.44+fracture*mix(.35,1.32,resolved))*(1.-.58*beds.w),natural);
        photoSlope*=1.-.45*natural-.37*intact;
        if(shoulderRock>.001){
            float heightBed=returnQ.y-.151*returnQ.x-.026*returnQ.z+.124*wear.x+.08*scree.g;
            float separation=min(min(abs(heightBed+8.8),abs(heightBed+5.2)),
                                 min(abs(heightBed+1.1),abs(heightBed-5.5)));
            float edge=.07+min(.18,footprint);
            float seam=(1.-smoothstep(.0,edge,separation))*.07/edge;
            float streak=smoothstep(-.28,.29,wear.y+1.16*scree.r-.38*scuff.g);
            float recess=natural*shoulderRock*seam*(.24+.76*streak);
            band*=1.-.62*recess;
            cutDepth-=.25*recess;
        }
    }
    // Concentrate fallen fragments in the concave pockets fed by an
    // uphill scarp. Match the same 4 m support field used by the CPU.
    float screeMask=vScree.x*smoothstep(.024,.11,1.-topo.y)*smoothstep(.58,.8,topo.y);
    if(screeMask>.001){
        float rockiness=clamp(screeMask*(.72+.17*vScree.y+.34*scree.r+.21*scuff.z),0.,1.);
        float level=clamp(log2(max(1.,154.*sqrt(footprint*pixelSize))),.1,5.63);
        vec2 gravelPos=rot*vStone.xz*vec2(.42,.49)+.079*wear.rb;
        vec3 grains=cobbleField(gravelPos,level);
        float roughStone=.42*(cobbleField(gravelPos*.32+.97,level-1.49).r);
        float relief=(1.31*grains.r+.31*grains.b+.81*roughStone)*(1.-.42*smoothstep(123.,305.,d));
        float base=max(.117,dot(land,vec3(.27,.59,.14)));
        vec3 dust=vec3(1.17,1.043,.926)*base;
        dust*=1.+vec3(.52,.035,-.57)*grains.g;
        land=mix(land,dust,rockiness*.73);
        land*=1.+clamp(relief-.019,-.64,.82)*rockiness;
        band=mix(band,1.,.58*rockiness);
        cutDepth*=1.-.62*rockiness;
        clastDepth+=rockiness*(.046*grains.b+.059*roughStone)*(1.-smoothstep(52.,141.,d));
    }
    // Surface-gradient bump mapping of the blended rock field. Use the
    // derivatives of the final crossfaded sample so the relief follows the
    // fractures across triplanar transitions and does not swim with the eye.
    // The sampled heights live on the actual triangle. Construct the
    // dual basis on that plane before transferring the gradient to the
    // shading normal. This remains bounded even on narrow slivers.
    vec3 triN=surfaceUnit(cross(dPdx,dPdy),topo);
    vec3 S=cross(dPdy,triN),T=cross(triN,dPdx);
    float det=dot(dPdx,S);
    vec3 layerSlope=(dFdx(band)*S+dFdy(band)*T)*sign(det)/max(1.e-7,abs(det));
    layerSlope=mix(layerSlope,photoSlope,smoothstep(.21,.88,closeRange));
    layerSlope*=mix(.017,.059,closeRange)*inversesqrt(1.+.018*dot(layerSlope,layerSlope));
    vec3 quartz=(dFdx(fines)*S+dFdy(fines)*T)*sign(det)/max(1.e-7,abs(det));
    layerSlope+=.00155*quartz*inversesqrt(1.+.0016*dot(quartz,quartz));
    vec3 cuts=(dFdx(cutDepth)*S+dFdy(cutDepth)*T)*sign(det)/max(1.e-7,abs(det));
    layerSlope+=.055*cuts*inversesqrt(1.+.039*dot(cuts,cuts));
    vec3 stoneSlope=(dFdx(clastDepth)*S+dFdy(clastDepth)*T)*sign(det)/max(1.e-7,abs(det));
    layerSlope+=stoneSlope*inversesqrt(1.+1.64*dot(stoneSlope,stoneSlope));
    // Shading follows the same signed height used for displacement,
    // including lips which are too small to resolve between vertices.
    vec3 ledgeSlope=(dFdx(carved)*S+dFdy(carved)*T)*sign(det)/max(1.e-7,abs(det));
    layerSlope+=natural*(1.-.41*intact)*ledgeSlope*inversesqrt(1.+1.27*dot(ledgeSlope,ledgeSlope));
    layerSlope-=topo*dot(topo,layerSlope);
    float micro=1.-smoothstep(65.,280.,d);
    // Preserve the local aerial tone before adding the cracked aggregate.
    float bedTone=dot(land,vec3(.27,.59,.14));
    float sandDetail=grain.b*2.04*mix(1.,broad.b*2.04,.34);
    float cliffDetail=mix(1.,rock.b*2.04,.50-.25*closeRange)*mix(1.,outcrop.b*2.04,.40-.17*closeRange)*band*mix(1.,grain.b*2.04,micro*.26*(1.-wall));
    cliffDetail=mix(cliffDetail,band,.87*registered);
    float detail=mix(sandDetail,cliffDetail,steep*(.84+.16*toe));
    land*=mix(1.,clamp(detail,.286,1.85),.69+micro*.28);
    // Surface grit belongs on top of the completed face. Keeping it
    // outside the height derivative prevents hot pixels at grazing light.
    land*=clamp(1.+fines*wall*1.48*(1.-.48*polish),.82,1.18);
    land*=1.+natural*(1.-bare*intact)*(1.-.56*polish)*clamp(flakeDust*(2.35-.76*intact),-.25,.24);
    land*=mix(1.,vein.b*2.04,.28*(1.-wall));
    land*=mix(vec3(1.),vec3(.99,.972,.965),steep);
    // The scans store normal XY and relative reflectance in RGB. Break up
    // the flat wash with pockets of coarse cobble, pale silt and loose sand.
    float ground=(1.-steep)*(1.-asphalt)*(1.-smoothstep(74.,150.,d));
    float packedSand=0.;
    vec2 gritNormal=vec2(0.);
    vec2 cobbleUV=rot*vec2(-p.x,p.y)*.064;
    vec2 cobbleDx=dFdx(cobbleUV),cobbleDy=dFdy(cobbleUV);
    if(ground>.001){
        vec3 cobble=textureGrad(aggregateFields,vec3(cobbleUV,0.),cobbleDx,cobbleDy).rgb;
        // Fixed mip for stable metre-scale patches as the camera moves.
        float bar=textureLod(aggregateFields,vec3(p*.0057,0.),3.).b-.49;
        float chips=smoothstep(-.035,.081,bar+.26*(broad.b-.49)+.04*(.75-lum));
        float loose=road.y<3.95?0.:vSand*(1.-.38*clamp(max(3.45-road.x,5.45-road.y),0.,1.));
        // The pale apron in DSC_3918 is a raised bar of coarser
        // shingle. Match its scatter footprint, breaking the edge with
        // measured aggregate and softening through the fine end.
        vec2 offset=p-vec2(32606.4,-1404.8);
        if(dot(offset,offset)<980.){
            float a=dot(offset,vec2(-.59,-.81));
            float r=dot(offset,vec2(.81,-.59));
            float bend=.46*sin(.42*a)+.28*cos(.85*a-.63*r);
            float crest=smoothstep(-12.,-5.,a)*(1.-smoothstep(16.,26.,a))
                *smoothstep(2.55,3.65,r+bend)*(1.-smoothstep(6.4,9.8,r-.85*sin(.41*a)));
            float wing=.54*smoothstep(-14.,-8.,a)*(1.-smoothstep(4.,11.,a))*smoothstep(5.,7.6,r)
                *(1.-smoothstep(10.,13.,r+.8*sin(.6*a)));
            vec2 local=p-vec2(32601.,-1427.5);
            float apron=max(crest,wing)*smoothstep(3.3,5.2,length(local));
            float pebbles=smoothstep(.08,.87,apron*(1.+bar*1.6+.44*(cobble.b-.49)));
            chips=mix(chips,1.,pebbles);
            land=mix(land,vec3(1.09,1.04,.98)*max(.219,dot(land,vec3(.23,.64,.13))),ground*pebbles*(1.-loose)*.66);
            // Diffuse contact shade where the two slabs enter the wash.
            vec2 q=vec2(dot(local,vec2(.96,-.28)),dot(local,vec2(.28,.96)));
            float east=length((q+vec2(.18,.10))*vec2(.379,.324));
            float west=length((q+vec2(4.32,-.96))*vec2(.402,.59));
            land*=.63+.37*smoothstep(.81,1.25,min(east,west)+.069*(cobble.b-.49));
        }
        float passes=0.;
        vec2 rutSlope=vec2(0.);
        if(road.x<6.){
            vec3 drift=washDrift(rot*p*.079);
            vec3 old=washDrift(p*.044+vec2(8.5,13.7));
            // A broad swept path through the finer sediment. An older pass
            // fans sideways, then meets the line again as the wash narrows.
            vec2 lane=coord+(drift.xy*1.36+old.yz*.79)/512.;
            float fan=smoothstep(-.25,.34,old.z+.65*drift.z);
            vec2 braid=lane+((old.xy-drift.yz*.31)*mix(.89,5.4,fan))/512.;
            float mainDist=textureLod(roadMap,vec3(lane,0.),0.).r*8.;
            float sideDist=textureLod(roadMap,vec3(braid,0.),0.).r*8.;
            float wear=(1.-smoothstep(4.,6.,road.x))*smoothstep(.94,.99,topo.y);
            float edge=min(mainDist,sideDist+.54)-.48*drift.y-.68*old.x;
            edge+=clamp(bar*3.3+.74*(broad.b-.49),-.48,.48);
            // Individual reaches broaden on fine deposits, then narrow
            // over hard gravel. Keep the paved edge and its apron clean.
            float dirt=smoothstep(4.25,6.1,road.y);
            float reach=dirt*(.62*fold.y+.42*old.z);
            float swept=wear*(1.-smoothstep(1.12+.56*reach,3.47+reach,edge));
            // Leave short gravel bars on the margins, with gaps and a
            // gradual change of grain size. Keep the original sandy pockets.
            float rim=wear*smoothstep(1.48,2.54,edge)*(1.-smoothstep(2.83,4.38,edge));
            float gritBar=rim*smoothstep(-.11,.34,drift.x-.59*old.y+1.51*bar);
            chips=mix(chips,1.,.78*gritBar)*(1.-.91*swept);
            packedSand=ground*swept*(1.-.64*loose);
            vec3 paleSand=vec3(1.145,1.018,.844)*(.145+.696*bedTone);
            paleSand*=1.+.076*old.y+.12*bar+.83*(sand.b-.49)+.12*reach;
            land=mix(land,paleSand,.78*packedSand);
            // Existing vehicle traces break at grit patches. Use a shallow
            // highlight on the displaced lip and lose the groove at distance.
            float scour=clamp((broad.b-.49)*.14+bar*.26+(cobble.b-.49)*.067,-.058,.058);
            float fresh=mainDist-.811+scour;
            float worn=sideDist-.761-.79*scour;
            float width=.129+.042*drift.z+.034*old.z;
            float resolved=wear*(1.-.75*chips)*(1.-smoothstep(.061,.21,footprint));
            float imprint=resolved*smoothstep(-.29,.24,drift.z+old.x*.34+bar*1.8);
            #ifdef SPLIT_MOUNTAIN
            // Let patches of soft sand fill the central groove and
            // soften its two shoulders together. Keep the older faint
            // imprint underneath, including where the two paths cross.
            float filled=splitDetail*vChannel.y*smoothstep(0.,32.,min(regionEdge.x,regionEdge.y))
                        *(1.-smoothstep(47.,115.,d))*(1.-smoothstep(.94,2.4,abs(vStone.y-vChannel.x)));
            float scoured=smoothstep(-.27,.28,scree.z+.56*scuff.x+.38*old.z+1.22*(sand.b-.49));
            float trace=1.-filled*(.28+.58*scoured);
            imprint*=trace;
            splitTracks.yz=vec2(fresh,imprint);
            #endif
            float tire=1.-smoothstep(width*.51,width+.081,abs(fresh));
            float lip=1.-smoothstep(.012,.085,abs(abs(fresh)-width-.041));
            float faded=1.-smoothstep(.05,.29,abs(worn));
            float older=resolved*smoothstep(-.075,.35,old.z-drift.y*.52-bar*1.55);
            passes=imprint*(.059*lip-.108*tire)-.081*older*faded*(1.-.8*tire);
            vec2 stepUV=vec2(.25/512.,0.);
            vec2 crossSlope=vec2(textureLod(roadMap,vec3(lane+stepUV,0.),0.).r,
                                 textureLod(roadMap,vec3(lane+stepUV.yx,0.),0.).r)*8.-mainDist;
            rutSlope=-crossSlope*sign(fresh)*imprint*lip*.45;
            // Repeated passes leave intermittent shallow twin channels.
            // Shade the derivative of a 3 cm trough and 1 cm shoulder,
            // fading the lip as its width falls below a pixel. The two
            // profiles share a tangent at the crest and sit on the same
            // wheel paths as the lighter surface marks above.
            float scourField=.78*old.x+.68*drift.x-.52*fold.y+.42*bar;
            float cut=dirt*resolved*smoothstep(.095,.39,scourField)*(1.-.68*loose);
            #ifdef SPLIT_MOUNTAIN
            cut*=trace;
            #endif
            float span=.12+width+.026*old.y;
            vec2 r=clamp((abs(fresh)-vec2(.027,span))/vec2(span-.027,.168),0.,1.);
            vec2 profile=r*r*(3.-2.*r);
            float ridge=profile.x-profile.y;
            passes+=cut*(.066*ridge-.128*(1.-profile.x));
            vec2 slope=6.*r*(1.-r)*vec2(.04/(span-.027),-.01/.168);
            rutSlope-=crossSlope*sign(fresh)*(4.*cut*(slope.x+slope.y));
        }
        chips*=1.-loose;
        #ifdef SPLIT_MOUNTAIN
        splitChips=chips;
        #endif
        float gritTone=(cobble.b-.49)*(.59+1.54*chips)+(grain.b-.49)*.48;
        float tone=1.+passes+(gritTone+.53*bar+.16*(broad.b-.49))*(1.-.81*packedSand);
        vec2 stones=(cobble.rg-vec2(.518,.508))*vec2(2.,-2.);
        gritNormal=rutSlope+(stones*rot)*vec2(-1.,1.)*(.32+.78*chips)*(1.-.8*packedSand);
        // Drift margins break around real gravel. Finer grains settle
        // in shallow pockets, reducing the contrast of old tracks.
        float drift=smoothstep(.02,.84,loose+.21*loose*(bar+.42*(grain.b-.49)));
        float sandTone=dot(land,vec3(.25,.61,.14));
        vec3 dune=mix(land,vec3(1.24,1.035,.806)*max(.188,sandTone),.64);
        land=mix(land,dune,drift);
        tone=mix(tone,1.054+.76*(sand.b-.49)+.13*bar,.88*drift);
        gritNormal*=1.-.78*drift;
        land*=mix(vec3(1.),clamp(tone,.56,1.53)*mix(vec3(1.04,1.02,.98),
                  vec3(.92,.93,.96),chips),ground);
    }
    #endif
    if(corridor>0.){
        float bed=dot(land,vec3(.25,.61,.14));
        vec3 trackTint=vec3(1.14,1.01,.85)*(.122+.77*bed);
        land=mix(land,trackTint,corridor*(.70+.13*fold.g));
    }
    // The near distance field has no sign. At the crown, sample on
    // opposite sides of the centre so sub-texel lines keep their width.
    float paintDist=road.y;
    if(road.y<.56&&d<220.){
        bool wide=d>161.;
        vec2 uv=wide?(p-wideOrigin)/1536.:coord;
        vec2 off=vec2(2.5/2048.,0.);
        vec2 channel=wide?vec2(4.,0.):vec2(0.,4.);
        float layer=wide?1.:0.;
        vec2 delta=vec2(
            dot(textureLod(roadMap,vec3(uv+off,layer),0.).rg-
                textureLod(roadMap,vec3(uv-off,layer),0.).rg,channel),
            dot(textureLod(roadMap,vec3(uv+off.yx,layer),0.).rg-
                textureLod(roadMap,vec3(uv-off.yx,layer),0.).rg,channel));
        paintDist=mix(max(abs(delta.x),abs(delta.y)),road.y,smoothstep(.31,.56,road.y));
    }
    vec2 roadDx=dFdx(p),roadDy=dFdy(p);
    float paintAA=clamp(max(.55*fwidth(paintDist),.27*pixelSize),.01,.55);
    float roadAA=clamp(.48*fwidth(road.y),.01,.62);
    if(road.y<6.7&&roadVisibility>0.){
        // Bleached gravel grades back to the original ortho. Use one
        // stable field for the encroaching wash and the ragged tar edge.
        float stones=gravel.b-.49, dust=sand.b-.49;
        float bars=clamp(.5+.86*fold.z+.6*(broad.b-.49),0.,1.);
        float ragged=.33*stones+.14*dust+.12*(broad.b-.49);
        float verge=road.y+1.7*ragged+.29*(bars-.5);
        float apron=(1.-smoothstep(4.12,5.94,verge))*roadVisibility;
        float value=clamp(dot(land,vec3(.27,.59,.14)),.102,.35);
        vec3 shoulder=vec3(1.18,1.01,.815)*(.068+.52*value);
        shoulder*=clamp(1.+1.46*stones+.52*dust+.22*(bars-.5),.53,1.58);
        land=mix(land,shoulder,.74*apron);
        float seal=roadVisibility*(1.-smoothstep(3.65-roadAA,3.95+roadAA,road.y+.82*ragged));
        if(seal>.001){
            // Fine scan chips, sun-bleached binder and darker wheel paths.
            // Reserve normal contrast for the fine aggregate on pavement.
            vec3 stone=grain;
            float repair=0.,renewal=0.;
            #ifndef LOW_TERRAIN
            if(d<95.){
                stone=textureGrad(aggregateFields,vec3(rot*p*.72,0.),rot*roadDx*.72,rot*roadDy*.72).rgb;
                vec3 lots=washDrift(p*.086+fold.xy*.32);
                vec3 chips=washDrift(rot*p*.61+lots.xy*.43);
                float close=1.-smoothstep(48.,95.,d);
                // A sparse network of crack seals and feathered resurfacing
                // patches. The two scales avoid a repeating asphalt tile.
                float line=abs(lots.x+.05*chips.y+.004*stones);
                float width=.0036+.0018*chips.z;
                float blur=clamp(.047*max(length(roadDx),length(roadDy)),.001,.085);
                float dark=1.-smoothstep(width-blur,width+blur,line);
                repair=dark*min(1.,width/blur)*smoothstep(-.03,.27,lots.z)*close;
                renewal=close*smoothstep(.189,.219,lots.y+.034*chips.x+.012*stones);
                // Occasional rectangular cuts. Orient the repair to the road
                // at its fixed centre so the corners stay straight on a bend.
                vec2 cell=floor(p*.125);
                vec3 seed=washHash(cell+vec2(83.,219.));
                if(seed.z>.27&&d<67.){
                    vec2 at=(cell+.5)*8.+seed.xy*2.;
                    vec2 uv=(at-roadCorner)/512.,tap=vec2(.75/512.,0.);
                    vec2 side=vec2(
                        textureLod(roadMap,vec3(uv+tap,0.),0.).g-textureLod(roadMap,vec3(uv-tap,0.),0.).g,
                        textureLod(roadMap,vec3(uv+tap.yx,0.),0.).g-textureLod(roadMap,vec3(uv-tap.yx,0.),0.).g);
                    float valid=smoothstep(.001,.021,dot(side,side))*(1.-smoothstep(39.,67.,d));
                    side*=inversesqrt(max(.0001,dot(side,side)));
                    vec2 q=p-at;
                    vec2 box=abs(vec2(dot(q,side),dot(q,vec2(-side.y,side.x))))-vec2(.82+.47*seed.x,1.76+.69*seed.y);
                    float margin=max(box.x,box.y)+.056*chips.y+.035*(stone.b-.49);
                    float soft=.012+clamp(.44*max(length(roadDx),length(roadDy)),.003,.12);
                    renewal=max(renewal,valid*(1.-smoothstep(-soft,soft,margin)));
                    float seam=1.-smoothstep(.013,.024+soft,abs(margin));
                    repair=max(repair,.74*valid*seam*min(1.,.023/soft));
                }
            }
            #endif
            float bleach=smoothstep(.14,.83,lum+.40*fold.y+.18*(vein.b-.49));
            float fleck=.72*(stone.b-.49)+.24*dust+.13*(broad.b-.49);
            float rut=abs(abs(road.y-1.68)-.765+.10*fold.y);
            float wear=(1.-smoothstep(.02,.40,rut))*(.45+.56*bars);
            float gray=.068+.029*bleach+.011*fold.x;
            gray*=1.-.085*wear-.174*renewal-.42*repair;
            vec3 paving=vec3(1.024,1.,.982)*gray*clamp(1.+fleck,.47,1.58);
            float sandLip=smoothstep(2.79,4.16,verge)*(.12+.40*bars);
            paving=mix(paving,shoulder,sandLip);
            // Yellow on the left of a divided carriageway, a broken
            // white divider on 86 and double yellow on two-way roads.
            float ink=(wideRoad.g*255.-128.)/127.;
            bool yellow=ink<0.,middle=paintDist<1.32;
            float axis=middle?(yellow?.13:0.):3.27;
            float halfWidth=middle&&yellow?.058:.073;
            float gap=abs(paintDist-axis);
            float stripe=clamp((halfWidth+paintAA-gap)/(2.*paintAA),0.,min(1.,halfWidth/paintAA));
            float paint=stripe*smoothstep(.22,.77,abs(ink))*(1.-smoothstep(216.,220.,d));
            paint*=clamp(.80+.52*fleck+.20*fold.x-.18*wear-.21*repair,.28,1.);
            vec3 colour=yellow?vec3(.66,.408,.061):vec3(.745,.723,.676);
            land=mix(land,mix(paving,colour,paint),seal);
            grain.rg=mix(grain.rg,.5+.56*(stone.rg-.5),seal);
            broad.rg=mix(broad.rg,vec2(.5),.72*seal);
        }
    }
    vec2 fine=((grain.rg*2.-1.)*micro+(broad.rg*2.-1.)*.30)*(1.-.64*packedSand);
    vec2 cliff=(rock.rg*2.-1.)*1.18+(outcrop.rg*2.-1.)*.82;
    vec3 gn=vec3(fine.x,0.,-fine.y);
    vec3 cn=vec3(topo.z*cliff.x,cliff.y,-topo.x*cliff.x);
    #ifdef LOW_TERRAIN
    vec3 detail=mix(gn*.88,cn*.58,steep)*micro;
    N=surfaceUnit(topo+(detail-topo*dot(topo,detail))*(1.-.72*asphalt),topo);
    #else
    vec3 rough=mix(gn,cn+gn*.44*(1.-wall),steep)+ground*vec3(gritNormal.x,0.,gritNormal.y);
    if(d<230.&&topo.y<.95){
        vec4 survey=surveyAt(vGround,d);
        float trust=length(survey.xyz);
        float outcrop=smoothstep(9.,17.,distance(vGround,vec3(32572.7,137.,-1422.8)));
        float strength=(1.-smoothstep(.70,.95,topo.y))*outcrop;
        // Nearby returns on the upper surface must not flip a ceiling
        // toward the sun. Trust the local mesh where the planes disagree.
        strength*=smoothstep(-.08,.52,dot(topo,survey.xyz)/max(.01,trust));
        topo=surfaceUnit(topo*(1.-.89*trust*strength)+survey.xyz*(.89*strength),topo);
        land*=1.+.13*survey.w*strength;
    }
    rough*=(1.-.53*registered)*(1.-.57*wall)*(1.-.55*polished)*(1.-.5*intact)*(1.-.33*polish);
    N=surfaceUnit(topo+(rough-topo*dot(topo,rough))*(1.12-.72*asphalt)-layerSlope*wall*micro,topo);
    // Buff sandstone continues beyond the reconstructed outcrop.
    float buff=nearFold(vStone);
    float lime=clamp(.24+.32*fold.y+.2*wear.x+.28*buff,0.,.7);
    float value=dot(land,vec3(.27,.59,.14));
    // The buff member surrounding the folded rock has a warmer mineral
    // colour. Retain its luminance variation right up to the outcrop.
    vec3 matrix=vec3(1.12,1.04,.94);
    land=mix(land,value*matrix,wall*lime);
    land=foldStone(land,vStone,.76*buff*wall);
    // For fine shelves under an occluding cliff the sky covers a larger
    // solid angle over the upper lip than under it. Use the signed
    // gradient of the ledge alone to avoid boosting surface grain.
    float opening=dot(topo*dot(topo,ledgeSlope)-ledgeSlope,vec3(.12,.963,.239));
    float orientation=opening*inversesqrt(.72+opening*opening);
    float profile=natural*(1.-.65*intact)*(1.-smoothstep(.025,.11,footprint))
               *smoothstep(16.,42.,length(returnQ.xz));
    ledgeSky=washReturn(N,wall*buff*(1.-registered));
    ledgeSky*=1.+profile*orientation*(.285+.146*orientation);
    #endif
    #ifdef SPLIT_MOUNTAIN
    splitSurface(aggregateFields,regionEdge,d,topo,dPdx,dPdy,matched,
                 deposition,ground,packedSand,splitChips,land,N,ledgeSky,splitTracks);
    #endif
    ledgeSky*=1.-vec3(.92,1.,1.035)*overhead;
    // Wind deposits climb slopes where a fluvial sand mask correctly
    // vanishes. Retain the underlying survey brightness and gravel margins.
    if(d<950.&&p.x>25440.&&p.x<60368.&&p.y> -22950.&&p.y<5900.){
        float drift=mappedSand(p)*smoothstep(.76,.90,baseN.y);
        float cover=smoothstep(.02,.86,drift)*(1.-asphalt)*(1.-smoothstep(600.,950.,d));
        if(cover>.001){
            float ripple=0.,swell=0.,rut=0.;
            vec2 scrape=vec2(0.);
            float footprint=max(length(dPdx.xz),length(dPdy.xz));
            if(footprint<.43&&d<124.){
                vec2 q=p-(p.x<50000.?vec2(28672.,-19400.):vec2(58400.,2600.));
                // Large sweeps of sand run across the fall line. The stoss
                // side rises gently, and a narrower lee edge catches shadow.
                vec2 wind=mat2(.56,.83,.83,-.56)*q;
                vec3 curl=warpRock(wind*vec2(.42,.16)+.35*fold.xy);
                vec3 rolls=warpRock(wind*vec2(1.27,.29)+curl.xz*1.56);
                float show=(1.-smoothstep(.14,.43,footprint))*(1.-smoothstep(82.,124.,d));
                swell=show*(.32*curl.g+.83*rolls.r)*(1.-.63*wash);
                if(footprint<.15){
                    // Vary crest spacing, inclination and exposure together.
                    // Fading patches leave breaks between adjacent ripples.
                    float resolved=1.-smoothstep(.029,.125,footprint);
                    vec3 crossing=warpRock(mat2(1.61,-.49,.79,.87)*wind+curl.xy);
                    float split=crossing.r+.42*rolls.g;
                    float t=fract(wind.x*3.68+1.76*curl.r+.69*rolls.b+.31*crossing.b
                                  +.36*smoothstep(-.18,.18,split));
                    float up=smoothstep(.09,.55,t)*(1.-smoothstep(.55,.66,t));
                    float lee=smoothstep(.55,.69,t)*(1.-smoothstep(.69,.94,t));
                    float rough=smoothstep(-.25,.20,rolls.g+.48*curl.b+.64*crossing.g);
                    float exposed=(.12+.88*rough)*(.28+.72*smoothstep(.01,.13,abs(split)));
                    ripple=show*resolved*exposed*(.79*up-1.2*lee)*(1.-.76*wash);
                }
                // The displaced lips and ruts wander together. A second,
                // older pair diverges and disappears beneath blown sand.
                if(road.x<4.8&&footprint<.24){
                    vec3 arc=warpRock(q*.087+.39*fold.xy);
                    vec2 lane=coord+(arc.xy*1.55+fold.yz*.91)/512.;
                    vec2 old=lane+(arc.zx*3.7-fold.xy*2.9)/512.;
                    float a=textureLod(roadMap,vec3(lane,0.),0.).r*8.;
                    float b=textureLod(roadMap,vec3(old,0.),0.).r*8.;
                    float worn=show*(1.-smoothstep(3.2,4.8,road.x))*(1.-smoothstep(.075,.24,footprint));
                    float edge=a-.803+.027*rolls.r;
                    float tyre=1.-smoothstep(.062,.21,abs(edge));
                    float rim=1.-smoothstep(.02,.113,abs(abs(edge)-.22));
                    float tracing=worn*(.64+.68*arc.g+.35*curl.y);
                    float older=worn*(1.-smoothstep(.079,.288,abs(b-.766)))*smoothstep(-.27,.36,arc.r+curl.g);
                    rut=tracing*(.128*rim-.233*tyre)-.152*older*(1.-tyre);
                    vec2 stepUV=vec2(.25/512.,0.);
                    vec2 axis=vec2(textureLod(roadMap,vec3(lane+stepUV,0.),0.).r,
                                   textureLod(roadMap,vec3(lane+stepUV.yx,0.),0.).r)*8.-a;
                    scrape=-axis*sign(edge)*tracing*rim*.74;
                }
            }
            float bed=clamp(.169*ao+.435*dot(distant,vec3(.3,.57,.13)),.18,.335);
            float loose=dunePocket(p,drift)*(1.-smoothstep(80.,160.,d));
            rut*=1.-.74*loose;
            scrape*=1.-.74*loose;
            bed*=1.+loose*(.086+.074*fold.r);
            vec3 grains=vec3(1.30,1.015,.707)*bed;
            grains*=1.+.77*(sand.b-.49)+.34*(broad.b-.49)+.112*fold.g
                    +.152*ripple+.231*swell+.106*wash+rut;
            land=mix(land,grains,.96*cover);
            vec2 grainSlope=(sand.rg-.5)*vec2(.32,-.32)+vec2(.56,.83)*(.19*ripple+.27*swell)+scrape;
            N=surfaceUnit(mix(N,baseN+vec3(grainSlope.x,0.,grainSlope.y),cover),baseN);
            ledgeSky=mix(ledgeSky,vec3(1.),cover);
        }
    }
    // Only the connected, gently tilted floor of Clark Dry Lake dries to
    // these plates. Keep the silt fans and dry stream mouths in the ortho.
    if(d<890.&&p.x>14336.&&p.x<20468.&&p.y> -40960.&&p.y< -36868.){
        vec2 lake=p-vec2(14336.,-40960.);
        float hardpan=vPlaya;
        hardpan*=smoothstep(.94,.998,baseN.y)*(1.-asphalt)*(1.-smoothstep(420.,880.,d));
        if(hardpan>.001){
            // About fifteen major fissures across the rectified tile.
            // A typical complete plate spans roughly a shoe length.
            const float patchSize=3.7;
            vec2 uv=lake/patchSize+.012*fold.xy+.009*(broad.rg-.5);
            // Use the unwarped footprint. A sharp transition in a warped
            // coordinate should never blur a thin fissure into a dark band.
            vec2 du=dPdx.xz/patchSize,dv=dPdy.xz/patchSize;
            vec3 plate=textureGrad(aggregateFields,vec3(uv,3.),du,dv).rgb;
            mat2 turn=mat2(.6,.8,-.8,.6);
            vec3 other=textureGrad(aggregateFields,vec3(turn*uv*.90+.35,3.),turn*du*.90,turn*dv*.90).rgb;
            other.rg=transpose(turn)*(other.rg-.5)+.5;
            float phase=smoothstep(-.048,.048,fold.x+.39*(broad.b-.5));
            plate=mix(plate,other,phase);
            float scuff=1.-.45*wash;
            float split=(plate.b-.735)*scuff;
            float chalk=clamp(.47+fold.z+.47*(broad.g-.5),0.,1.);
            vec3 silt=mix(vec3(.209,.181,.151),vec3(.302,.265,.219),chalk);
            silt=mix(silt,distant,.21+.79*smoothstep(85.,530.,d));
            silt*=clamp(1.+1.52*split,.32,1.25);
            land=mix(land,silt,hardpan);
            vec2 curl=1.23*(plate.rg-.5)*scuff;
            N=surfaceUnit(mix(N,baseN+vec3(curl.x,0.,curl.y),hardpan),baseN);
        }
    }
    // Project a gravity-aligned catchment onto the two exposed faces.
    // Long cuts persist at range, the shorter tributaries filter naturally.
    // Use gradual geographic weights to avoid tint boundaries in long views.
    float hawk=1.-smoothstep(.42,1.06,length((p-vec2(24027.,-21657.))/vec2(230.,422.)));
    float slotRock=1.-smoothstep(.52,1.20,length((p-vec2(23005.,-21792.))/vec2(430.,352.)));
    float ore=1.-smoothstep(.24,1.,length((p-vec2(32812.,-34772.))/vec2(176.,110.)));
    float soft=max(basin,slotRock);
    float scarp=smoothstep(.034,.245,1.-topo.y)*(1.-asphalt)*smoothstep(.03,.25,topo.y);
    float weather=scarp*(.27+.79*soft+.34*hawk+.15*ore);
    if(weather>.002){
        // Tangential derivative of the relief, positive for the west lip
        // of a cut. A field fixed to the world prevents moving fine shadows.
        float blend=smoothstep(.17,.79,abs(topo.z));
        vec3 shifted=vGround+vec3(4.7*fold.y,.78*wear.z,5.3*fold.x);
        vec2 u=vec2(shifted.z+.071*shifted.x,shifted.y)/vec2(87.,75.);
        vec2 v=vec2(shifted.x-.046*shifted.z,shifted.y)/vec2(104.,81.);
        vec3 r=catchment(u,dPdx.zy/vec2(87.,75.),dPdy.zy/vec2(87.,75.));
        vec3 t=catchment(v,dPdx.xy/vec2(104.,81.),dPdy.xy/vec2(104.,81.));
        vec3 flow=mix(vec3(0.,r.y,r.x),vec3(t.x,t.y,0.),blend);
        float valley=mix(r.z,t.z,blend)-.04;
        float outcropMask=smoothstep(-.57,.28,.76*fold.x+.42*wear.y+.14*scuff.z);
        float strength=weather*(.44+.53*outcropMask)*mix(.32,.98,smoothstep(12.,155.,d));
        vec3 ridge=flow-topo*dot(topo,flow);
        N=surfaceUnit(N+.49*strength*ridge,N);
        float slump=clamp(1.+strength*(.43*valley-.31*max(-valley,0.)),.57,1.36);
        land*=slump;
        // Grey-beige clay on the dissected rim, iron oxide bands at Hawk,
        // pale mineral seams on the fractured upper benches at Calcite.
        float bed=vGround.y+.062*(p.x-24027.)+.14*(p.y+21657.)+1.46*fold.x+.34*wear.y;
        float ochre=smoothstep(-.37,.34,sin(bed*.45)+.7*sin(bed*.175));
        vec3 bluff=mix(vec3(1.15,.94,.81),vec3(1.32,.81,.62),ochre);
        vec3 clay=vec3(1.085,1.024,.94)*dot(land,vec3(.3,.57,.13));
        land=mix(land,clay,(.42*basin*(1.-smoothstep(2400.,3400.,d))+.62*slotRock)*scarp);
        land*=mix(vec3(1.),bluff,hawk*scarp);
        land*=1.+ore*scarp*vec3(.11,.15,.22)*smoothstep(-.1,.25,wear.y+fold.x);
    }
    float haze=smoothstep(2800.,3500.,d);
    N=surfaceUnit(mix(N,baseN,haze),baseN);
    return mix(mix(land,distant,haze),farRoad.rgb,farRoad.a);
}
