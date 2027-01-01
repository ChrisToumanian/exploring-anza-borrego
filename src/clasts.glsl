uniform highp sampler2DArray rockFields;
uniform vec3 towerEye;
uniform mat3 towerProjection;
// The depth test and recesses share one calibrated camera. Sample along
// its rays so projecting the final face preserves the original trace.
vec3 towerSample(vec3 base,vec3 N,float metres,float irregularity){
    vec3 ray=base-towerEye;
    vec3 frame=towerProjection*ray;
    if(frame.z<=20.||frame.z>84.)return vec3(.5,.71,0.);
    vec2 uv0=frame.xy/frame.z;
    float u=(uv0.x-228.)/372.;
    if(u<=0.||u>=1.)return vec3(.5,.71,0.);
    vec2 p=vec2((1.55-.55*u)*u*1536.,uv0.y*(1856./330.));
    vec2 margin=min(p,vec2(1536.,1856.)-p);
    float edge=min(margin.x,margin.y);
    // At grazing incidence a few pixels can span metres of rock.
    float facing=dot(N,-normalize(ray));
    float weight=smoothstep(.22,.65,facing)*smoothstep(0.,155.,edge+36.*irregularity);
    if(weight<=0.||edge<0.)return vec3(.5,.71,0.);
    float level=clamp(log2(max(1.,metres*2720./frame.z)),0.,4.);
    // 64 repeated rows straddle this join. Mips stay inside the overlap.
    if(p.y>=928.)p+=vec2(1536.,-896.);
    vec3 m=textureLod(rockFields,vec3(p.x/3072.,1.-p.y/960.,2.),level).rgb;
    float error=abs(m.b*64.+20.-frame.z);
    weight*=smoothstep(.03,.54,m.g)*(1.-smoothstep(.59,1.64,error));
    return vec3(m.rg,weight);
}
vec3 washHash(vec2 cell){
    vec3 h=fract(cell.xyx*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yxz+33.33);
    return fract((h.xxy+h.yxx)*h.zyx)-.5;
}
// Keep photographed and measured rock unchanged throughout Fish Creek.
float regionalBank(vec3 p){
    vec2 edge=min(p.xz-vec2(-896.,-2560.),vec2(640.,2048.)-p.xz);
    return 1.-smoothstep(-160.,147.,min(edge.x,edge.y));
}
// A derivative of bilinear rock height has a jump at each texel.
// At close range filter the magnified channel with a cubic B-spline.
// Pair adjacent taps, allowing hardware interpolation inside each pair.
vec3 smoothCrust(vec3 uv){
    const vec2 dims=vec2(3072.,960.);
    vec2 pixel=uv.xy*dims-.5;
    vec2 f=fract(pixel),g=1.-f;
    vec2 outerL=g*g*g/6.,outerR=f*f*f/6.;
    vec2 a=(4.+f*f*(3.*f-6.))/6.+outerL;
    vec2 b=1.-a;
    vec2 p0=(floor(pixel)+.5-outerL/a)/dims;
    vec2 p1=(floor(pixel)+1.5+outerR/b)/dims;
    vec3 top=mix(textureLod(rockFields,vec3(p0,uv.z),0.).rgb,
                 textureLod(rockFields,vec3(p1.x,p0.y,uv.z),0.).rgb,b.x);
    vec3 bottom=mix(textureLod(rockFields,vec3(p0.x,p1.y,uv.z),0.).rgb,
                    textureLod(rockFields,vec3(p1,uv.z),0.).rgb,b.x);
    return mix(top,bottom,b.y);
}
// Alternate three full-width strips of shelves with interior fragments
// of the DSC_3918 atlas. Keep the camera depth channel for
// the single real camera registration at the tower. Reversing along
// strike preserves the vertical order of resistant and eroded layers.
vec2 platePatch(vec2 cell,vec2 lattice,float level,float regional,float coverage){
    vec3 sel=washHash(cell+vec2(-83.,117.));
    vec3 seed=washHash(cell+vec2(33.,-8.));
    vec2 off=mat2(1.,0.,.5,.8660254)*(lattice-cell);
    // Preserve the source crop, but ease into its edge gradually offsite.
    // A clamped radius can pull one dark pixel into a long straight cut.
    float rr=dot(off,off);
    off*=mix(inversesqrt(1.+3.3*max(0.,rr-.28)),1.15*inversesqrt(1.+3.50*rr),regional);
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
    vec3 raw;
    if(coverage<1.)raw=textureLod(rockFields,uv,level+(tower?0.:.73)).rgb;
    else raw=vec3(0.);
    if(coverage>0.)raw=mix(raw,smoothCrust(uv),coverage);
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
vec2 plates(vec2 loc,float level,float regional){
    vec2 g=mat2(1.,0.,-.57735027,1.15470054)*(loc*vec2(.147,.22));
    vec2 cell=floor(g),f=fract(g);
    float flip=step(1.,f.x+f.y);
    vec2 pair=mix(f,1.-f.yx,flip);
    vec3 w=max(vec3(1.-pair.x-pair.y,pair),vec3(0.));
    w=w*w*w;
    w*=inversesqrt(dot(w,w));
    float coverage=1.-smoothstep(-1.36,-.30,level);
    level=max(.12,level);
    return w.x*platePatch(cell+flip,g,level,regional,coverage)
          +w.y*platePatch(cell+vec2(1.,0.),g,level,regional,coverage)
          +w.z*platePatch(cell+vec2(0.,1.),g,level,regional,coverage);
}
vec2 fractureSignal(vec3 p,float axis,float level,vec4 joints){
    // Use the bed inclination measured on the east wall. Away from
    // Split Mountain the local dip changes over tens of metres.
    vec3 q=p-vec3(-163.,20.,603.);
    vec3 undulation=warpRock(q.xz*.037);
    vec3 chip=warpRock(vec2(.23*q.x+.36*q.z,.41*q.y));
    float regional=smoothstep(16.,96.,length(q.xz));
    float y=bedDatum(q,regional,undulation,chip);
    // Apply the same edge treatment along Fish Creek away from
    // the two registered photographic exposures and their shoulders.
    float field=max(regionalBank(p),.76*smoothstep(18.,59.,length(q.xz)));
    vec2 z=vec2(0.),x=vec2(0.);
    float t=smoothstep(.12,.88,axis);
    if(t<1.)z=plates(vec2(q.z+.46*chip.x+.71*undulation.z,y),level,field);
    if(t>0.)x=plates(vec2(q.x+.34*chip.z+.91*undulation.y,y)+vec2(6.3,8.7),level,field);
    vec2 rock=mix(z,x,t)*inversesqrt(t*t+(1.-t)*(1.-t));
    if(field<=0.)return rock;
    // Registered geometry already provides contact shadows and relief.
    // Restrict the photographic fracture contrast to intact block faces.
    // Side distance changes when a new bed begins. Core tends to zero
    // before that change, and before a neighbouring block takes over.
    float bed=min(joints.x,joints.y);
    float interior=joints.w*smoothstep(.01,.18,bed)*smoothstep(.01,.14,joints.z);
    float lens=smoothstep(-.33,.39,chip.z+.53*undulation.y);
    float sampleRock=rock.x*inversesqrt(1.+17.*rock.x*rock.x);
    float body=sampleRock*(.16+interior*(.48+.34*lens));
    // A weak lens of silt pinches out along the lower part of a bed.
    // Different bed thicknesses make a soft transition in the matrix,
    // away from both bounding planes. No dark lines at arbitrary offsets.
    float f=joints.x/max(.1,joints.x+joints.y);
    float silt=(1.-lens)*(1.-smoothstep(.04,.38,abs(f-.28-.25*chip.y)));
    body+=interior*(.035*silt+.019*chip.r-.012);
    return mix(rock,vec2(body,rock.y*(.56+.37*interior)-.028*interior*silt),field);
}
vec2 fractureSignal(vec3 p,float axis,float level){
    return fractureSignal(p,axis,level,vec4(1.));
}
// Break through a plate in short, angular segments. Distances are
// measured along this block's own bedding and cross joints. The local
// curvature of the Split Mountain fold never enters this field.
// Outputs are signed relief, cavity shade and exposed mineral.
vec3 shelfBreak(vec3 p,vec4 joints,vec4 limits,float pixel){
    float edge=min(joints.x,joints.y);
    float support=smoothstep(.005,.102,edge)*smoothstep(.005,.096,joints.z);
    support*=1.-smoothstep(.035,.112,pixel);
    if(support<=0.)return vec3(0.);
    vec3 seed=stoneHash(limits.z+1287.73);
    vec3 tip=stoneHash(limits.z+22.191*limits.w+281.63);
    // A family of inclined breaks on the bedding and a family of
    // shorter cross joints. Alternating endpoints limit their reach.
    bool across=seed.y<.47;
    vec2 along=across?limits.xy:joints.xy;
    vec2 sides=across?joints.xy:limits.xy;
    float u=tip.x<.5?along.x:along.y;
    float v=seed.x<.5?sides.x:sides.y;
    float span=sides.x+sides.y;
    float stick=.41+.47*tip.z;
    float phase=u/stick+.7*seed.z;
    float segment=floor(phase),s=fract(phase);
    // Form a common integer key before adding the fractional seed.
    // Rounding the two offsets separately can split a shared endpoint.
    float node=limits.z+segment;
    vec3 a=stoneHash(node+199.291);
    vec3 b=stoneHash((node+1.)+199.291);
    // Offset changes at each bend. Both segments meet at one point.
    float rake=(tip.y-.5)*(across?1.12:1.27);
    float vein=(.16+.52*seed.z)*span+rake*(u-.81);
    vein+=stick*(mix(a.x,b.x,s)-.5)*.56;
    vec3 chip=warpRock(vec2(dot(p.xz,vec2(5.63,-4.22)),p.y*6.91));
    float d=v-vein+.041*chip.x+.025*chip.z;
    float range=(across?1.21:.72)+1.74*abs(2.*seed.x-1.)+.62*tip.z;
    float strength=smoothstep(.07,.47,abs(2.*tip.x-1.));
    strength*=1.-smoothstep(range-.54,range,u);
    strength*=mix(.32,1.,smoothstep(.01,.61,mix(a.y,b.y,s)+.29*chip.y));
    float taper=.016+.028*mix(a.z,b.z,s);
    float groove=(1.-smoothstep(.001,taper+.66*pixel,abs(d)))*taper/(taper+.32*pixel);
    // Erode one face up to the break and let the neighbouring edge
    // catch light. Chip only the unsupported corners.
    float lip=(1.-smoothstep(.008,.115+pixel,abs(d)))*smoothstep(-.046,.059,d);
    float lost=1.-smoothstep(.004,.076+pixel,abs(d+.059));
    lost*=smoothstep(.01,.46,chip.r+.51*chip.g+.43*mix(a.y,b.y,s)-.2);
    float back=(1.-smoothstep(.026,.147+pixel,abs(d)))*(1.-smoothstep(-.067,.021,d));
    // A triangular flake can split off along a short splay. Its acute
    // end rejoins the same fracture. The broken edge is picked out by
    // the open sky, while its opposing face stays in the recess.
    float rakeOff=u-(.26+.72*tip.y);
    float section=(.22+.61*tip.x)*rakeOff;
    float branch=1.-smoothstep(.38,.78+.42*seed.z,rakeOff);
    branch*=smoothstep(.0,.26,rakeOff)*smoothstep(.26,.71,tip.z+.16*chip.g);
    float gap=d+section+.038*chip.g;
    float fork=(1.-smoothstep(.0,.68*taper+.81*pixel,abs(gap)))*branch;
    float shard=smoothstep(.0,.035+pixel,gap)*(1.-smoothstep(-.10,-.007,d))*branch;
    float height=.043*lip-.053*groove-.072*lost-.064*back+.078*shard-.044*fork;
    float shade=1.06*groove+.42*back+.46*lost-.33*lip+.94*fork-.28*shard;
    return support*strength*vec3(height,shade,lip-.39*back+.76*shard);
}
// Beyond the mapped units, carry over the mechanics of weathering.
// Estimate mixtures from slope, elevation and nearby debris,
// not from a repeated outcrop. No measured fold or sight line moves.
vec3 bankMixture(vec3 p,vec3 normal,float talus,float d){
    vec3 mapped=facies(p);
    float region=regionalBank(p)*(1.-smoothstep(107.,222.,d));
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
    // The north-dipping sedimentary section is overlain by coarse,
    // flatter mesa deposits. A broad change in grain rather than a
    // surveyed formation boundary. World heights here are 228-273 m.
    float cap=smoothstep(118.,141.,p.y+5.*belt.b+2.4*regionGrain.y);
    vec3 sand=vec3(.12+.26*gravel,.10+.14*breaks,.66+.22*cliff);
    vec3 mesa=vec3(.62+.25*gravel,.18+.16*breaks,.19+.12*cliff);
    field=mix(field,mix(sand,mesa,cap),sinNombreBank(p.xz));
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
vec4 localSandstone(vec3 p,float pixel){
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
// On regional cliffs the major contacts and joints already live in
// strataField. Only sandy indentations survive between them. The same
// datum steers both this secondary displacement and its shading.
vec4 sandyLenses(vec3 p,float pixel){
    vec3 q=p-vec3(-163.,20.,603.);
    vec3 drift=warpRock(q.xz*.037);
    vec3 chip=warpRock(vec2(.23*q.x+.36*q.z,.41*q.y));
    float y=bedDatum(q,1.,drift,chip);
    float along=.66*q.x+.75*q.z;
    vec3 lens=warpRock(vec2(.189*along,.94*y)+.44*chip.rg);
    vec3 grit=warpRock(vec2(.78*q.x-1.33*q.z,3.48*y)+.36*lens.zx);
    float soft=smoothstep(-.32,.34,lens.y+.41*chip.x+.33*grit.y);
    float pore=0.;
    if(pixel<.16){
        vec3 scallop=warpRock(vec2(along*2.63,5.36*y)+.44*grit.yx);
        pore=smoothstep(.086,.50,scallop.x+.51*grit.z)*soft*(1.-smoothstep(.04,.16,pixel));
    }
    return vec4(.12*lens.x+.072*grit.b,.108*soft*soft,.63*pore,.73*lens.z);
}
vec4 brokenSandstone(vec3 p,float pixel){
    float field=regionalBank(p);
    // Keep a single call site per rock field. Some drivers inline both
    // branches, including every noise octave in the local beds.
    vec4 rock=vec4(0.);
    if(field<1.)rock=localSandstone(p,pixel);
    if(field>0.)rock=mix(rock,sandyLenses(p,pixel),field);
    return rock;
}
