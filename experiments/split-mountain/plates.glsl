#define SPLIT_MOUNTAIN
uniform float splitDetail;
centroid varying vec3 vPlateA,vPlateB,vPlateC,vPlateD,vPlateE,vPlateF;
centroid varying vec4 vBank;
centroid varying vec4 vBedding;
centroid varying vec2 vTravel;

// Each of the four strips has a 2 m gutter at both ends so a long
// filtering footprint can reach into the next section around a bend.
vec2 passUV(vec2 path){
    float part=floor(path.y/60.);
    return vec2((mod(part,4.)+.5+clamp(path.x/9.,-.49,.49))*.25,
                (path.y-part*60.+2.)/64.);
}

// Triangular lattice in bed coordinates. Each vertex chooses a new piece
// of stone, with the same slip applied to measured depth, colour and shade.
// Never rotate a horizontal seam into a cross joint. The lattice slides
// along a bank instead of lining up with the edges of elevation tiles.
vec3 splitCell(vec2 uv,out vec2 cell,out float flip){
    vec2 st=uv-vec2(.58,.53);
    vec2 grid=vec2(1.36*st.x-.701*st.y,1.48*st.y);
    cell=floor(grid);
    vec2 f=fract(grid);
    flip=step(1.,f.x+f.y);
    vec2 t=mix(f,1.-f.yx,flip);
    vec3 w=vec3(max(0.,1.-t.x-t.y),t);
    w=w*w*(3.-2.*w);
    // Ease the last slight trace out of each patch before normalizing.
    // A near-zero contributor otherwise still costs a full depth stencil.
    w=max(vec3(0.),w*w-.009);
    return w/dot(w,vec3(1.));
}
vec3 splitAddress(vec2 uv,vec2 cell,float flip,int k,float layer,out float scale){
    vec2 node=cell+(k==0?vec2(flip):(k==1?vec2(1.,0.):vec2(0.,1.)));
    // Three-colour the lattice so the most recognisable patches
    // have distinct sources at neighbouring nodes.
    float family=mod(node.x-node.y,3.);
    vec3 seed=washHash(node+vec2(43.,37.)*layer);
    if(layer==7.||layer==8.){
        if(family==1.)layer=15.-layer;
        if(family==2.)layer=5.;
    }else if(layer==4.&&family==2.)layer=7.;
    else if(layer==5.&&family==1.)layer=8.;
    else if(layer==6.&&family==2.)layer=4.;
    // Centre the scale change on this node. This keeps the same feature
    // anchored when the other two vertices of the triangle change.
    vec2 pivot=vec2((node.x+.701*node.y/1.48)/1.36,node.y/1.48)+vec2(.58,.53);
    scale=1.+.29*seed.z;
    return vec3(uv+seed.xy+(scale-1.)*(uv-pivot),layer);
}

// Harder material forms a long shelf above a worn contact. Keep both
// ends of the profile at zero so a variable-thickness bed can end inside
// either a surveyed wall or a detached overhang without cutting a seam.
vec3 splitContact(float height){
    float level=height/2.84;
    float index=floor(level);
    index-=float(level<index+.16+.68*stoneHash(index+575.).x);
    vec3 seed=stoneHash(index+575.);
    float base=index+.16+.68*seed.x;
    float thickness=1.+.68*(stoneHash(index+576.).x-seed.x);
    float y=(level-base)/thickness;
    float under=smoothstep(.02,.19,y)*(1.-smoothstep(.22,.32,y));
    float top=smoothstep(.29,.38,y)*(1.-smoothstep(.41,.98,y));
    float scale=(.28+.72*seed.y)*min(1.,thickness*1.4);
    return vec3((.24*top-.125*under)*scale,
                scale*(.66*under-.3*top),
                scale*(smoothstep(.22,.325,y)*(1.-smoothstep(.325,.435,y))-.15*top));
}
