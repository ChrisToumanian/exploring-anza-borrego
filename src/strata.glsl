// In metres from wallOrigin. Spacing and inclination
// approximate the principal edges in DSC_3918 (docs/tower-beds.md).
// X is signed relief out of the rock, Y is occlusion in [0,1], Z is
// warm (+) or buff (-) mineral stain. W is the surviving planar face.
// Footprint is in metres on the face.
// Diffuse sky obscured by a long near step. At a given distance from
// the foot only the rock above the receiving plane blocks the horizon.
float stepShade(float separation,float projection){
    float run=separation+.051;
    float rise=max(0.,projection);
    return .5*(1.-run*inversesqrt(run*run+rise*rise));
}
float bedDatum(vec3 q,float region,vec3 drift,vec3 chip);
vec4 strataField(vec3 r,float footprint,float broadWeight,out vec4 joints){
    vec3 q=r-vec3(-163.,20.,603.);
    vec3 drift=warpRock(q.xz*.037);
    vec3 chip=warpRock(vec2(.23*q.x+.36*q.z,.41*q.y));
    float region=smoothstep(16.,96.,length(q.xz));
    // Keep the same dip as fractureSignal near the measured shoulder.
    // Farther away the planes steepen and flatten over tens of metres.
    float y=bedDatum(q,region,drift,chip);
    vec2 strike=vec2(q.x+.38*q.z-.18*q.y,q.z-.51*q.x+.22*q.y);
    vec3 mass=warpRock(strike*vec2(.203,.179)+y*vec2(.041,.127)+.48*drift.yz);
    vec3 wear=warpRock(vec2(.76*q.x-.81*q.z,.98*y+.276*q.z)+.81*mass.xy);
    float width=clamp(footprint,0.,.68);
    vec3 split=warpRock(vec2(.96*q.x+1.48*q.z,.48*q.x+2.77*y)+.76*wear.zx)*(1.-smoothstep(.09,.34,width));
    float chipFace=max(0.,wear.x-.41*wear.z+.19*chip.x+.61*split.y);
    // Resistant ribs run through several beds. A split can break them
    // back into shadow, or fade out altogether where the face is solid.
    float ridge=mass.y+.42*mass.x+.15*chip.z;
    float buttress=smoothstep(-.28,.31,ridge)-.5;
    float fork=abs(mass.z+.28*chip.x+.14*mass.y+.14*wear.r+.018*split.b);
    float ravine=(1.-smoothstep(.006,.067+.13*width,fork))
                 *smoothstep(-.29,.38,chip.y-.53*mass.y);
    float flake=min(.43*chip.y+wear.r-.38*split.g,.16+.45*wear.b+split.r);
    float shape=.212*buttress+.104*mass.x-.131*ravine+.072*wear.g
               -.136*chipFace+.057*split.z+.135*max(-.3,flake);
    // Stagger principal contacts around 2.19 m apart. The seed and
    // datum align the broad breaks on the photographed eastern wall.
    float level=(y+14.034+.32*mass.z+.111*wear.g-.182*chipFace+.057*split.r)/2.19+.5;
    float k=floor(level);
    k-=float(level<k+.195+.61*stoneHash(k+3902.).x);
    vec3 low=stoneHash(k+3902.),high=stoneHash(k+3903.);
    float base=(level-k-.195-.61*low.x)*2.19;
    float top=(k+1.195+.61*high.x-level)*2.19;
    float bed=min(base,top);
    // Hard lower edges project over a hollowed upper edge on the
    // preceding bed. The two sides share both the erosion and the cut.
    float erosion=.36+.79*mass.z-.81*chip.b+.48*drift.y+.87*wear.z-.83*chipFace+.34*split.x;
    float lip=smoothstep(.03,.99,erosion+.61*(low.g-.41));
    float cave=smoothstep(.03,.99,erosion+.61*(high.g-.41));
    float edge=.061+.59*width;
    float nose=smoothstep(.0,.097+edge,base)*(1.-smoothstep(.24+.17*wear.g,.65+.21*chip.g,base))*lip;
    float under=smoothstep(.0,.084+edge,top)*(1.-smoothstep(.105,.46,top))*cave;
    float seam=(1.-smoothstep(.0,edge,base))*lip+(1.-smoothstep(.0,edge,top))*cave;
    // Change the direction of the shorter cross joints at each bed.
    // Their offsets and tilt remain fixed in space around a corner.
    vec2 dir=low.z<.37?vec2(.26,.97):vec2(.99,-.16);
    // The photographed tower sets the two nearby joint families.
    // Beyond it vary the orientation by bed in the fixed strike frame.
    // Both families then cut the north-south walls of the wash.
    float distant=smoothstep(57.,195.,length(q.xz));
    vec2 east=normalize(vec2(1.,.115+.57*low.y));
    vec2 west=normalize(vec2(-.565+.61*low.x,1.));
    dir=mix(dir,mix(west,east,step(.37,low.z)),distant);
    float along=dot(dir,strike)+(.34*low.x-.18)*y+.52*drift.z+.38*chip.r
               +.41*mass.y+.364*wear.b+.196*chipFace+.089*split.y;
    // Let the joint terminations lean by different amounts on each bed.
    float lean=.5*(base-top);
    along+=distant*(lean*(.49*low.y-.245)+.158*wear.g-.12*chip.z+.09*split.z);
    float span=1.81+1.14*low.y;
    float t=along/span+low.z*27.;
    float cell=floor(t),seed=513.+17.*k;
    // Jitter plus lean stays inside each cell. The minimum spacing
    // (.17 * 1.81 m) exceeds the joint inset even at maximum footprint.
    vec2 tilt=vec2(.53,.60*(base/(base+top)-.5));
    cell-=float(t<cell+.5+dot(tilt,stoneHash(cell+seed).xy-.5));
    vec3 a=stoneHash(cell+seed),b=stoneHash(cell+seed+1.);
    float left=(t-cell-.5-dot(tilt,a.xy-.5))*span;
    float right=(cell+1.5+dot(tilt,b.xy-.5)-t)*span;
    float side=min(left,right);
    float fade=1.-smoothstep(.08,.58,width);
    float inset=.054+.136*chipFace+.14*width;
    float exposed=smoothstep(.0,.19+.41*chipFace+.44*width,bed);
    float fissure=smoothstep(-.18,.20,chip.g+.79*wear.g+.36*mass.z+.28*chip.x+.55*split.g);
    // Let block faces keep a coherent depth through the weaker
    // parts of a joint. Reserve fine variation for the chipped edge.
    float splitBed=smoothstep(-.42,.29,.87*chip.g+.44*mass.z+.17*wear.g+.18*chip.x);
    fissure=mix(fissure,.151+.37*splitBed+.479*fissure,distant);
    float joint=((1.-smoothstep(.0,inset,left))*(.18+.82*a.z)+(1.-smoothstep(.0,inset,right))*(.18+.82*b.z))
               *exposed*fissure;
    // An eroded diagonal chamfer breaks away the corner where the two
    // cuts meet. Per-block attributes vanish at both shared edges.
    float bevel=min(side+.56*bed,bed+.52*side)-.38*chipFace;
    float core=smoothstep(.0,.095+.109*fissure+.42*chipFace+.43*width,side)*exposed;
    float broken=(1.-smoothstep(.15,.31+.24*b.y,bevel))*core*smoothstep(.0,.34,wear.r+.62*split.z);
    float rake=(right-left)/span;
    joints=vec4(base,top,side,core);
    // One depth, slight lean and mineral character per coherent block.
    // A recessed shared border keeps the field continuous when the
    // neighbouring block has a different depth or tilt. Cross joints
    // die back into continuous beds in unfractured rock.
    float stepBack=.65*(a.y-.45)+.11*rake*(a.z-.38);
    float stack=.32*(low.z-.42)+.10*(.5-base/(base+top))*(low.g-.30);
    float firm=smoothstep(.0,.22+.39*width+.094*chipFace,bed);
    float nicked=smoothstep(.0,.56,.24*chip.z+.43*mass.x+.86*wear.y+.36*split.b);
    float corner=1.-smoothstep(.08,.57,bed);
    float widthCut=.158+.54*width+.132*chipFace;
    float ramp=widthCut+distant*(.179*nicked+.22*corner-.021);
    float reveal=smoothstep(.0,ramp,side);
    // Each flake has its own slight lean. The taper goes to zero
    // at every boundary, where the next flake can change shape.
    stepBack+=distant*(.049*(a.y-.5)+.30*(a.x-.5)*(.5-base/(base+top)));
    float plate=firm*(stack*(1.-distant*.17)+fissure*(stepBack*reveal-.147*(1.-reveal)));
    // Short planar cuts through a corner give a different silhouette
    // than inflating each face. Keep one common recessed floor where
    // the two sides meet. Low, broad beds carry a few resistant slabs.
    float strong=smoothstep(.13,.85,low.y+.24*chip.y+.091*drift.z);
    float cap=mix(.087,.35,a.z)+.12*width+.049*chipFace;
    float bevelDepth=min(bed*1.38,side*1.19);
    bevelDepth=min(bevelDepth,.68*(side+bed)-cap*.31);
    float planar=clamp(bevelDepth/(cap+width*.63),0.,1.);
    float face=firm*(stack*.81+fissure*mix(-.176,stepBack*1.21,planar));
    float cutWeight=strong*(.37+.58*fade);
    float body=mix(plate,face,cutWeight)-.14*broken-.119*joint;
    float height=shape*(.76-.31*core*strong)+.221*nose-.227*under-.116*seam+.05+body*(.74+.26*fade);
    float pocket=(1.-firm)*(.67*lip+.33*cave)+firm*fissure*(1.-reveal);
    float occlusion=.44*ravine+.54*under+.53*seam+.46*joint+.38*broken+.29*pocket;
    // Read the same neighbouring seeds as the geometry, so the high
    // side stays exposed and shade falls into the lower block. Taper
    // close to shared seams to mask uncertainty at broken corners.
    float previous=stoneHash(cell+seed-1.).y;
    float depth=mix(-.147,stepBack,reveal);
    float fromLeft=stepShade(left,fissure*(.65*(previous-.45)-depth));
    float fromRight=stepShade(right,fissure*(.65*(b.y-.45)-depth));
    float overhang=.32*(high.z-.42)-plate+.195*cave;
    float beneath=.32*(stoneHash(k+3901.).z-.42)-plate+.108*lip;
    float shade=(fromLeft+fromRight)*firm*smoothstep(.0,.064,side);
    shade+=firm*(stepShade(top,overhang)+.41*stepShade(base,beneath));
    occlusion+=.97*shade;
    if(width<.119){
        // Within weaker beds a stack of thin plates develops. Their dip
        // crosses some joints while the unsupported edge of each plate
        // crumbles away at a different point. DSC_3918 shows 17-28 cm
        // between these breaks. Preserve the surveyed major contacts.
        float rate=3.49+1.86*low.x+.53*low.z;
        float plane=y+.21*mass.z+.048*wear.g-.062*chipFace+.043*split.r;
        float line=rate*plane+11.51*low.y+.41*a.z+.21*max(0.,.54*split.y-wear.b);
        vec3 grain=stoneHash(floor(line)+173.5+13.*k);
        float delta=fract(line)-(.28+.44*grain.x);
        float decay=smoothstep(-.21,.54,.76*chip.z+.44*mass.y+.39*wear.r+.62*low.z-.045);
        float scar=abs(left-(.06+.88*grain.g)*(left+right)+.41*split.z+.23*wear.r);
        float brokenEdge=min(side,scar+.19*grain.x);
        float nick=abs(left-(.24+.54*a.z)*(left+right)+(.61*b.y-.38)*base+.21*split.z+.14*wear.r);
        float crack=(1.-smoothstep(.01,.067+.39*width,nick))*core*smoothstep(.0,.42,wear.g+.31*chip.z);
        float chipEnd=smoothstep(.04,.31,brokenEdge+.21*split.x+.17*delta);
        float plates=core*decay*smoothstep(-.01,.86,grain.b+.57*wear.r+.34*chip.b+.92*split.g+.04);
        plates*=.12+.88*chipEnd;
        float detail=1.-smoothstep(.023,.119,width);
        // Each contact has a sharp rim with a recess just below. Its
        // support ends before the neighbouring random interval can change.
        float hood=1.-smoothstep(.067+.069*grain.g,.277,abs(delta));
        float rim=smoothstep(-.057,.085,delta);
        float parting=hood*plates*detail;
        height+=parting*(.050*rim-.031)-.064*crack*detail;
        occlusion+=.38*parting*(1.-rim)+.47*crack*detail;
    }
    // Preserve bulk displacement on long triangles, but move narrow
    // lips and cracks wholly into the continuous surface gradient.
    float broad=.05+.178*buttress+.091*mass.x+.028*wear.y;
    float bell=smoothstep(0.,.45+.35*width,bed);
    float rounded=broad+.105*(nose-under)+bell*(stack+.86*fissure*stepBack*reveal);
    height=mix(height,rounded,broadWeight);
    float stain=(low.y-.48)*1.32*exposed+.52*mass.y+.47*chip.g+.26*drift.z+.46*(a.g-.53)*core;
    // Neighbouring beds alternate plain durable slabs and thinner,
    // friable cuts. A bare face is allowed its own unbroken interior.
    float intact=firm*reveal*(1.-broken)*(.25+.75*smoothstep(.21,.78,.63*low.z+.52*a.x+.24*strong));
    return vec4(height*inversesqrt(1.+2.48*height*height),clamp(occlusion,0.,1.),clamp(stain,-1.,1.),intact);
}
float shelfHeight(vec3 r,float span3d){
    vec4 joints;
    return strataField(r,clamp(.72*span3d,.11,.52),smoothstep(.08,.28,span3d),joints).x;
}
