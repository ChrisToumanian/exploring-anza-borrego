// Signed changes to the survey in metres, sampled directly above the
// same hill. Carry the incisions through the distant, coarser mesh rings.
float hillShift(highp sampler2DArray fields,vec2 p){
    float page=step(1152.,p.y);
    vec2 at=p+vec2(1024.,-1152.)*page;
    return (255.*textureLod(fields,vec3((at+.5)/2048.,3.),0.).a-128.)/32.;
}

void splitHills(highp sampler2DArray fields,vec2 edge,float d,vec3 slope,
                vec3 dx,vec3 dy,float plates,float matched,float road,
                inout vec3 colour,inout vec3 normal,inout vec3 sky){
    if(splitDetail<=0.||min(edge.x,edge.y)<=26.||d>=1120.)return;
    float span=max(length(dx),length(dy));
    float weight=smoothstep(26.,70.,min(edge.x,edge.y))*(1.-smoothstep(740.,1120.,d));
    weight*=smoothstep(.24,.59,slope.y)*(1.-smoothstep(.94,.992,slope.y));
    weight*=(1.-smoothstep(.06,.48,plates))*(1.-matched)*smoothstep(3.9,6.7,road);
    weight*=1.-vChannel.y*(1.-smoothstep(1.1,3.2,vStone.y-vChannel.x))
                       *(1.-smoothstep(320.,410.,d));
    if(!(weight>.002))return;

    vec2 post=(vStone.xz+vec2(896.,2560.))*.5;
    float lift=hillShift(fields,post);
    vec2 e=vec2(.76,0.);
    vec4 ring=vec4(hillShift(fields,post-e),hillShift(fields,post+e),
                   hillShift(fields,post-e.yx),hillShift(fields,post+e.yx));
    vec2 fall=(ring.xz-ring.yw)/3.04;
    float crease=clamp(dot(ring,vec4(.25))-lift,-.57,.68);
    float farHill=smoothstep(56.,116.,d)*(1.-smoothstep(570.,960.,d));
    // At close range relief() already differentiates the changed survey.
    // Farther away the surface normal has switched to the regional DEM.
    vec3 face=normalize(slope+farHill*slope.y*vec3(fall.x,0.,fall.y));
    vec3 drift=warpRock(.022*vStone.xz+vec2(.014,-.008)*vStone.y);
    vec3 wear=warpRock(.112*vStone.xz+vec2(.066,.031)*vStone.y);
    // The gravel cap cascades into the cuts. Pale cohesive beds emerge
    // where the drainage has steepened and scoured a bank. The dip and
    // thickness of a bed continue around the sides of its buttress.
    float bed=vStone.y-.087*vStone.x+.053*vStone.z+.93*drift.z+.13*wear.z;
    float lens=.44*sin(.68*bed)+.29*sin(1.23*bed+1.6)+.24*sin(.29*bed+.13);
    float channel=smoothstep(.09,1.7,-lift+.72*crease);
    float load=.47*drift.x+.38*wear.y+.21*lens+.13*lift-.33*channel;
    float rubble=smoothstep(.48,.91,face.y+load);
    float definition=1.-smoothstep(1.1,4.6,span);

    // Resolve two different sizes of stone with their own footprint.
    // A continuous plan projection avoids crossing two perpendicular
    // layers of striations on the return faces.
    const mat2 turn=mat2(.6,.8,-.8,.6);
    vec2 uv=vStone.xz+.23*wear.xz+1.4*drift.xy;
    vec3 chips=textureGrad(fields,vec3(turn*uv*.039,0.),turn*dx.xz*.039,turn*dy.xz*.039).rgb;
    vec3 fines=textureGrad(fields,vec3(uv*.12,0.),dx.xz*.12,dy.xz*.12).rgb;
    vec2 grain=(chips.rg-.5)*turn+.72*(fines.rg-.5);
    vec3 tangent=vec3(grain.x,0.,grain.y);
    tangent-=face*dot(face,tangent);
    vec3 rough=normalize(face+definition*(.19+.96*rubble)*tangent);
    normal=normalize(mix(normal,rough,.86*weight));

    float gravel=clamp(2.35*(chips.b-.49)+1.57*(fines.b-.49),-.62,.79);
    vec3 matrix=mix(vec3(.286,.209,.136),vec3(.394,.324,.242),.52+.4*lens);
    vec3 cap=mix(vec3(.124,.097,.076),vec3(.228,.196,.158),.52+.76*drift.y);
    vec3 deposit=mix(matrix,cap,.89*rubble);
    deposit*=1.+definition*(gravel*(.32+.68*rubble)+.27*wear.x);
    // Suppress the competing cross-hatched cliff projection here.
    colour=mix(colour,deposit,weight*(.68+.19*rubble));
    sky*=1.+weight*clamp(.11*lift-.33*crease,-.29,.12);
}
