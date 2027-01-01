uniform highp sampler2DArray sunAtlas;
uniform vec3 terrainSun;

// Sample the shared row and column of posts on each page join. Select
// level zero explicitly so branches never depend on screen derivatives.
float sunPage(vec2 q,float first,float columns){
    vec2 tile=floor(q/1536.);
    vec2 uv=(q-1536.*tile+.5)/1537.;
    return textureLod(sunAtlas,vec3(uv,first+tile.x+columns*tile.y),0.).r;
}

float sunInset(vec2 p,vec2 extent){
    vec2 edge=min(p,extent-p);
    return min(edge.x,edge.y);
}

// Always query the same receiver in world space. The 8 m and 16 m fields
// blend over 1,024 m. Only the overlap needs both samples.
float hillSun(vec2 p){
    vec2 q=(p+vec2(8192.,24576.))*.125;
    float rim=sunInset(q,vec2(6144.));
    float lit=1.;
    if(rim<128.){
        vec2 wide=(p+vec2(3072.,46080.))*.0625;
        float border=sunInset(wide,vec2(4608.));
        if(border>0.)lit=mix(1.,sunPage(wide,19.,3.),smoothstep(0.,64.,border));
    }
    if(rim>0.)lit=mix(lit,sunPage(q,0.,4.),smoothstep(0.,128.,rim));
    // Fish Creek and Fonts Point have their own 1 m receivers.
    vec2 g=p-vec2(31872.,-4608.);
    float inset=sunInset(g,vec2(1536.,4608.));
    if(inset>0.)lit=mix(lit,sunPage(g,16.,1.),smoothstep(0.,32.,inset));
    vec2 f=p-vec2(20736.,-30720.);
    float margin=sunInset(f,vec2(1536.));
    if(margin>0.)lit=mix(lit,sunPage(f,28.,1.),smoothstep(0.,32.,margin));
    return lit;
}

// The small dynamic shadow camera follows the vehicle. Let nearby object
// shadows taper out at its perimeter instead of cutting them off abruptly.
float shadowBorder(vec4 projection){
    vec3 st=projection.xyz/projection.w;
    vec3 edge=min(st,1.-st);
    return smoothstep(.005,.09,min(edge.x,min(edge.y,edge.z)));
}
