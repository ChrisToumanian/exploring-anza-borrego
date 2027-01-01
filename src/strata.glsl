// In metres from wallOrigin, before displacement. Spacing and inclination
// approximate the principal edges in DSC_3918 (docs/tower-beds.md).
// X is signed relief out of the rock, Y is occlusion in [0,1], Z is
// warm (+) or buff (-) mineral stain. Footprint is in metres on the face.
vec3 strataField(vec3 r,float footprint){
    vec3 q=r-vec3(-163.,20.,603.);
    vec3 drift=warpRock(q.xz*.037);
    vec3 chip=warpRock(vec2(.23*q.x+.36*q.z,.41*q.y));
    float region=smoothstep(16.,96.,length(q.xz));
    // Keep the same dip as fractureSignal near the measured shoulder.
    // Farther away the planes steepen and flatten over tens of metres.
    float y=q.y-.151*q.x-.026*q.z
        +(1.2+4.8*region)*drift.x+.119*chip.g+.044*chip.r;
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
    float along=dot(dir,strike)+(.34*low.x-.18)*y+.52*drift.z+.38*chip.r
               +.41*mass.y+.364*wear.b+.196*chipFace+.089*split.y;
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
    float joint=((1.-smoothstep(.0,inset,left))*(.18+.82*a.z)+(1.-smoothstep(.0,inset,right))*(.18+.82*b.z))
               *exposed*fissure;
    // An eroded diagonal chamfer breaks away the corner where the two
    // cuts meet. Per-block attributes vanish at both shared edges.
    float bevel=min(side+.56*bed,bed+.52*side)-.38*chipFace;
    float core=smoothstep(.0,.095+.109*fissure+.42*chipFace+.43*width,side)*exposed;
    float broken=(1.-smoothstep(.15,.31+.24*b.y,bevel))*core*smoothstep(.0,.34,wear.r+.62*split.z);
    float rake=(right-left)/span;
    float slab=.207*(a.y-.44)+.123*rake*(a.z-.38)+.125*(low.z-.50);
    float body=core*slab*(.29+1.08*fissure)-.176*broken-.146*joint;
    float height=shape+.224*nose-.197*under-.093*seam+.038+body*(.58+.42*fade);
    float occlusion=.51*ravine+.60*under+.69*seam+.64*joint+.38*broken;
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
    float stain=(low.y-.48)*1.32*exposed+.52*mass.y+.47*chip.g+.26*drift.z;
    return vec3(height*inversesqrt(1.+4.9*height*height),clamp(occlusion,0.,1.),clamp(stain,-1.,1.));
}
