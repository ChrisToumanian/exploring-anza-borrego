// World-anchored coordinates keep splits fixed when the chase camera turns.
// This origin preserves sub-centimetre UV precision on the Fish Creek walls.
const vec3 wallOrigin=vec3(32768.,128.,-2048.);
varying vec3 vStone;
const vec3 bedMean=vec3(.46333,.48537,.47188);
const vec3 grainMean=vec3(.49698,.49494,.49385);
vec3 stoneHash(float f){
    vec3 h=fract(f*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.xxy+h.yzz)*h.zyx);
}
// Vary the spacing of adjoining bedding planes. Between two contacts a
// resistant bed projects above a softer layer eroded back into the cliff.
// The distance to the closest contact stays continuous through every cell.
vec3 weatherBed(float s,float width){
    float b=floor(s);
    vec3 lo=stoneHash(b);
    b-=float(s<b+.15+.70*lo.x);
    lo=stoneHash(b);
    vec3 hi=stoneHash(b+1.);
    float t=s-b-.15-.70*lo.x;
    float lengthBed=1.+.70*(hi.x-lo.x);
    float farEdge=lengthBed-t;
    vec3 nearBed=t<farEdge?lo:hi;
    float nearest=min(t,farEdge);
    float w=.024+.083*nearBed.y;
    float cut=(1.-smoothstep(.0,w+width,nearest))*(.32+.68*nearBed.z)*w/(w+width);
    float slab=mix(lo.y,hi.y,smoothstep(.01,.19+width,t));
    float lip=smoothstep(.0,.17+width,t)*(1.-smoothstep(.06,.59,t))*lo.z;
    return vec3(slab-.5,cut,lip);
}
// Different cuts expose different inclinations. Long weak contacts die out
// in massive beds. Cross joints can terminate inside a layer. No location
// is assigned the distinctive geometry of the reconstructed fold.
vec3 warpRock(vec2 p){
    vec2 t=fract(p),i=floor(p);
    t=t*t*(3.-2.*t);
    float f=i.x+137.*i.y;
    return mix(mix(stoneHash(f),stoneHash(f+1.),t.x),
               mix(stoneHash(f+137.),stoneHash(f+138.),t.x),t.y)-.5;
}
// An erodible bed dips through the wash. Set its phase in world metres
// to keep adjacent blocks and the native bank in register. The gentler
// northern bedding transitions to more inclined southern ledges.
vec4 channelBed(vec3 p,float rise,float footprint){
    vec3 body=warpRock(p.xz*.128);
    vec3 cut=warpRock(p.zx*.39+vec2(5.71,-6.24));
    float turn=p.z+1040.;
    float datum=p.y+.081*p.x+.019*p.z+.089*(turn+sqrt(turn*turn+5000.));
    vec3 fracture=warpRock(vec2(p.x*.85+p.z*.48+p.y*.35,p.z*.81-p.x*.58-p.y*.43));
    float notch=.057*abs(fracture.z-.14)+.066*max(0.,fracture.r+.24*body.y);
    float level=(datum+.43*body.x+.16*cut.z+notch)*.79;
    float k=floor(level);
    k-=float(level<k+.21+.58*stoneHash(k+396.).x);
    vec3 a=stoneHash(k+396.),b=stoneHash(k+397.);
    float fromLow=(level-k-.21-.58*a.x)/.79;
    float fromHigh=(k+1.21+.58*b.x-level)/.79;
    float seam=min(fromLow,fromHigh);
    vec3 end=fromLow<fromHigh?a:b;
    float cover=smoothstep(-.48,.34,body.y+cut.x*.46+.37*(end.z-.38));
    cover*=.21+.79*smoothstep(-.31,.22,fracture.g+.31*body.z+.15*end.g);
    float width=.014+.031*end.y;
    float worn=smoothstep(.16,.66,rise)*(1.-smoothstep(1.3,3.65,rise+.97*body.z));
    // The soft bed recedes under a resistant cap. Where the next bed
    // comes within reach of the sand it acquires a thin rounded nose.
    float groove=(1.-smoothstep(.0,width+footprint,seam))*width/(width+footprint);
    float recess=(1.-smoothstep(.04,.34+.11*b.y,fromHigh))*smoothstep(.0,.065,fromHigh);
    float toe=(1.-smoothstep(.08,.40,fromLow))*smoothstep(.0,.11,fromLow);
    float hollow=recess*(.80+.51*body.g);
    float line=(.80*groove+.49*hollow-.24*toe)*cover;
    float form=(-.037*groove-.119*hollow+.055*toe)*cover;
    return vec4(form,line,worn,cover);
}
// Broad transitions in the Split Mountain section, in relative metres.
// See docs/lithology.md for field stops and approximate unit boundaries.
// Red pebbly beds, angular megabreccia, lighter Lycium sandstone.
vec3 facies(vec3 p){
    vec3 variation=warpRock(vec2(p.x*.021+p.y*.033,p.z*.018));
    float along=p.z+variation.x*61.+.37*p.y;
    float corridor=1.-smoothstep(360.,665.,abs(p.x+.28*p.z+64.)+variation.y*84.);
    float debris=.36+.64*smoothstep(-1330.,-604.,along+2.25*p.y);
    float red=smoothstep(-1800.,-1410.,along)*(1.-smoothstep(48.,249.,along))*debris;
    float east=smoothstep(-136.,-66.,p.x+.23*(p.z-180.)+variation.y*21.);
    // The grey unit appears high on the east bank and descends to the wash.
    // The reference height follows a gentle rise southward along the floor.
    float above=p.y+4.-.009*(p.z-124.);
    float ledge=along+4.7*above+variation.z*42.;
    float breccia=smoothstep(26.,119.,ledge)*(1.-smoothstep(204.,344.,along))*(.15+.85*east);
    float light=smoothstep(143.,374.,along)*(1.-smoothstep(976.,1440.,along));
    return corridor*vec3(red*(1.-breccia),breccia,light);
}
// A single camera-independent envelope carries the buff stone beyond the
// photographic boundary. Coordinates follow the surveyed strike of the wall.
float nearFold(vec3 p){
    vec3 rel=p-vec3(-195.3,6.8,625.2);
    float station=dot(rel.xz,vec2(.6068,.7949));
    float depth=dot(rel.xz,vec2(.7949,-.6068));
    float r=length(vec3(station,depth*2.,rel.y*1.16));
    if(r>=35.21)return 0.;
    vec3 variation=warpRock(vec2(station*.093,rel.y*.123));
    return 1.-smoothstep(11.,35.,r+variation.x*4.8+variation.z*1.62);
}
// Both the reconstructed fold and the underlying bank expose this bed.
// Keep luminance (including cracks and pale veins) independent of pigment.
vec3 foldStone(vec3 color,vec3 p,float weight){
    if(weight<.001)return color;
    float value=dot(color,vec3(.27,.59,.14));
    float bed=p.y-.151*p.x-.026*p.z;
    vec3 wash=warpRock(vec2(.086*(p.z+p.x),bed*.56));
    vec3 hue=vec3(1.102,.986,.865)+vec3(.069,-.009,-.086)*(wash.x+.54*wash.y);
    return mix(color,value*hue,weight);
}
// Light returned from the buff wash below the anticline. The model
// approximates the colour of the facing bank and sunlit sand. Apply to
// diffuse fill only, on the inferred rock on both sides of the join.
vec3 washReturn(vec3 n,float weight){
    float view=smoothstep(.16,.98,dot(n,normalize(vec3(.8,-.45,-.40))));
    return 1.+weight*view*vec3(.066,.018,-.045);
}
vec3 rockBounce(vec3 n,float wall,vec3 light,vec3 pigment){
    float facing=dot(n,normalize(vec3(-.63,.54,.54)));
    vec3 bounce=mix(vec3(.17,.165,.19),vec3(.184,.208,.217),wall)
               +vec3(.192,.149,.106)*max(0.,facing);
    return (light+pigment*bounce)*(1.+wall*.28*facing);
}
// Sample one coherent strip of real rock at a time. The two horizontal
// projections meet continuously around corners. Vary scale, tilt and the
// relative strength of the three photographic sources over much larger areas.
vec3 shelfWeights(vec3 p){
    vec3 drift=warpRock(vec2(p.x*.085+p.y*.08,p.z*.102-p.y*.13));
    vec3 local=facies(p);
    vec3 w=vec3(.56,.48,.5)+drift*1.15;
    w+=vec3(.43,.04,-.12)*local.z+vec3(-.25,.38,.11)*local.y;
    w+=vec3(-.08,-.11,.27)*local.x;
    w=max(w,vec3(.02));
    return normalize(w*w);
}
vec4 shelfUV(vec3 p){
    vec3 v=warpRock(vec2(p.x*.050-p.z*.042,p.y*.097));
    vec3 t=warpRock(vec2(p.z*.037+p.x*.026,p.y*.069));
    float b=p.y+.177*p.x+.09*p.z+.86*v.y+.72*t.y;
    // Local drift disrupts both repeat axes on exposed sections.
    return vec4(p.z+v.x*2.73+t.x*1.36,b-.037*p.z,
                p.x+t.z*2.65+v.z*1.34,b-.08*p.x)*vec2(.074,.204).xyxy;
}
float bench(highp sampler2DArray photos,vec4 uv,float axis,vec3 weights,float level){
    vec3 z=textureLod(photos,vec3(uv.xy,1.),level).rgb;
    vec3 x=textureLod(photos,vec3(uv.zw,1.),level).rgb;
    return dot(mix(z,x,axis)-bedMean,weights)*inversesqrt(axis*axis+(1.-axis)*(1.-axis));
}
// An asymmetric joint network follows the dip of the beds. Each bed
// picks different joint spacing, tilt and resistance. Terminate each
// split at its bounding contacts. Surface and vertex relief share this
// field, including across the free-standing meshes above the wash.
vec4 beddingBlock(vec3 p,vec3 warp,vec3 grain,float footprint){
    vec2 lateral=mat2(.764,.645,-.645,.764)*p.xz;
    vec3 crop=warpRock(vec2(lateral.x*.086,p.y*.19+lateral.y*.047));
    float level=p.y+.133*p.x+.055*p.z+.58*warp.g+.19*warp.x+.26*crop.y;
    // Bedding gradually pinches out and steepens. Break the edges
    // with the fine rock survey before taking distances to joints.
    level+=.087*grain.x+.043*grain.y+.073*abs(grain.z);
    level+=.22*max(0.,.43*crop.x-.60*warp.y+grain.r*.15);
    float k=floor(level);
    k-=float(level<k+.094+.812*stoneHash(k+277.).x);
    vec3 lo=stoneHash(k+277.),hi=stoneHash(k+278.);
    float lower=level-k-.094-.812*lo.x;
    float upper=1.094+.812*hi.x+k-level;
    float face=min(lower,upper);
    // Joints cut blocks a few metres across. A small rotation between
    // neighboring sets avoids projecting a single grid into the cliff.
    vec2 strike=lo.y>.59?vec2(.30,.95):vec2(.986,-.167);
    float t=dot(lateral,strike)+p.y*(lo.z-.53)*.74+warp.b*.46;
    float crossBed=t*(.21+.42*lo.y)+lo.z*32.+.026*grain.z+.014*grain.g;
    float a=floor(crossBed),seed=k*27.+519.;
    a-=float(crossBed<a+.11+.78*stoneHash(seed+a).x);
    vec3 l=stoneHash(seed+a),r=stoneHash(seed+a+1.);
    float left=crossBed-a-.11-.78*l.x;
    float right=a+1.11+.78*r.x-crossBed;
    float joint=min(left,right)/(.21+.42*lo.y);
    float shoulder=smoothstep(.004,.11+.12*l.y,face);
    float cut=1.-smoothstep(.002,.027+.043*lo.y+footprint,face);
    float crack=(1.-smoothstep(.003,.021+.069*r.y+footprint,joint))*shoulder;
    float wear=1.-smoothstep(.001,.13+.15*l.y,joint);
    float height=(.83*(lo.z-.5)+.91*(l.z-.5)+.24*(right-left)*(r.z-.5)-.54*wear);
    height=mix(-.38,height,shoulder)-.30*cut-.33*crack;
    // A resistant bed shelters the softer one below it. Give the
    // underside an eroded bevel and a longer, diffuse shadow. Short
    // diagonal fractures break away the corners of the overhangs.
    float thick=upper+lower;
    float width=min(thick*.45,.078+.37*lo.y);
    float ledge=smoothstep(.002,width,lower+min(.0,joint-.26)*.57);
    float chisel=1.-smoothstep(.01,.145+footprint,min(face+.56*joint,joint+.22*face));
    float faceTilt=clamp((right-left)*.6,-.68,.68)*(r.z-.5);
    float peak=smoothstep(.04,.47,l.y+.41*crop.g);
    float shelf=peak*(ledge*(1.-.52*lower/thick)-.44);
    float shade=(1.-smoothstep(.0,min(.62,.62*thick),upper))*(.24+.72*hi.y);
    shade+=.63*(1.-ledge)*(.20+.64*lo.y)+.31*chisel;
    float cover=smoothstep(-.34,.23,crop.z+.54*warp.r-.18*grain.b);
    float broken=smoothstep(-.45,.25,.51*crop.x+.97*warp.b+.24*grain.x+.11*grain.y);
    float exposed=.36+.64*broken;
    float plane=lo.z-.5+.81*faceTilt+.39*(l.y-.5);
    // Neighboring blocks must agree at their common crack. Otherwise
    // a change in hash creates an infinitely sharp normal discontinuity.
    float body=height+1.26*shelf+.69*faceTilt-.50*chisel;
    body=mix(-.94,body,smoothstep(.001,.038,joint));
    body=mix(-.81,body,smoothstep(.001,.041,face));
    return vec4(body,
                (.86*cut+.86*crack)*(.49+.48*l.z)*exposed+.67*shade*(.69+.31*broken),
                plane,shelf)*cover;
}
vec4 outcropField(highp sampler2DArray photos,vec3 p,float width,out vec3 grains){
    vec2 st=vec2(p.x*.72-p.z*.69,p.y+.132*p.x+.101*p.z);
    vec2 sj=vec2(p.z*.72+p.x*.69,p.y-.294*p.z+.211*p.x);
    vec3 warp=warpRock(st*.14)+.54*warpRock(sj*.22);
    vec3 a=textureLod(photos,vec3((st+warp.xy)*vec2(.066,.134),0.),4.).rgb-grainMean;
    vec3 b=textureLod(photos,vec3((sj+warp.zy)*vec2(.107,.211),1.),4.).rgb-bedMean;
    grains=a*1.54+b*1.21;
    float middle=smoothstep(-1300.,-760.,p.z)*(1.-smoothstep(-360.,210.,p.z));
    float inclined=smoothstep(-340.,200.,p.z)*(1.-smoothstep(860.,1360.,p.z));
    float access=smoothstep(-.34,.37,warp.r+.18*middle-.14*inclined+.28*grains.b);
    float abrasion=grains.r*.094+grains.g*.031;
    float bedding=p.y+.246*p.x+.108*p.z+warp.g*1.46+warp.r*.53+abrasion;
    float joints=p.x*.703-p.z*.601-p.y*.382+warp.b*1.13-grains.b*.117;
    vec3 shelf=weatherBed(bedding*.873,width*.873);
    vec3 split=weatherBed(joints*.497+113.,width*.497);
    float block=(1.-.57*access)*smoothstep(-.31,.14,warp.g+grains.g*.62);
    float recess=shelf.y*access+split.y*block;
    float relief=access*(shelf.x*1.78+shelf.z*.91)+block*split.x*1.4-recess*1.29;
    vec4 breaks=beddingBlock(p,warp,grains,width);
    float erosion=.54+.39*inclined-.23*middle;
    return vec4(.78*relief+breaks.x*erosion*1.49,
                .78*recess+breaks.y*erosion,
                shelf.x*access+split.x*.72*block+breaks.z*erosion,
                shelf.z*access+1.06*breaks.w*erosion);
}
