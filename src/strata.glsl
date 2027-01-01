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
    float fork=abs(mass.z+.28*chip.x+.14*mass.y+.14*wear.r);
    float ravine=(1.-smoothstep(.004,.088+.1*width,fork))
                 *smoothstep(-.29,.38,chip.y-.53*mass.y);
    float flake=min(.43*chip.y+wear.r-.38*split.g,.16+.45*wear.b+split.r);
    float shape=.212*buttress+.104*mass.x-.131*ravine+.072*wear.g
               -.136*chipFace+.064*split.z+.137*max(-.3,flake);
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
    float edge=.065+.61*width;
    float nose=smoothstep(.0,.142+edge,base)*(1.-smoothstep(.19,.78,base))*lip;
    float under=smoothstep(.0,.078+edge,top)*(1.-smoothstep(.09,.52,top))*cave;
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
    float inset=.081+.096*chipFace+.16*width;
    float exposed=smoothstep(.0,.19+.41*chipFace+.44*width,bed);
    float fissure=smoothstep(-.16,.31,chip.g+.82*wear.g+.36*mass.z+.28*chip.x+.41*split.g);
    float joint=((1.-smoothstep(.0,inset,left))*a.z+(1.-smoothstep(.0,inset,right))*b.z)
               *exposed*fissure;
    // An eroded diagonal chamfer breaks away the corner where the two
    // cuts meet. Per-block attributes vanish at both shared edges.
    float bevel=min(side+.56*bed,bed+.52*side)-.38*chipFace;
    float core=smoothstep(.0,.14+.18*fissure+.74*chipFace+.43*width,side)*exposed;
    float broken=(1.-smoothstep(.07,.37+.24*b.y,bevel))*core*smoothstep(.10,.46,wear.r+.57*split.z);
    float rake=(right-left)/span;
    float slab=.177*(a.y-.44)+.066*rake*(a.z-.38)+.129*(low.z-.50);
    float body=core*slab*(.19+1.19*fissure)-.235*broken-.164*joint;
    // Thin partings pinch out in lenses. Terminate them at the two
    // joint bevels and at distance.
    float vein=abs(base-(.08+.27*a.z+.22*chip.r+.15*wear.b));
    float parting=(1.-smoothstep(.01,.053+width,vein))*core
                 *smoothstep(-.19,.38,chip.z+.46*mass.x)
                 *(1.-smoothstep(.025,.113,width));
    float height=shape+.224*nose-.197*under-.093*seam+.035
                +body*(.58+.42*fade)-.025*parting;
    float occlusion=.51*ravine+.60*under+.69*seam+.64*joint+.38*broken+.32*parting;
    float stain=(low.y-.48)*1.32*exposed+.52*mass.y+.47*chip.g+.26*drift.z;
    return vec3(height*inversesqrt(1.+4.9*height*height),clamp(occlusion,0.,1.),clamp(stain,-1.,1.));
}
