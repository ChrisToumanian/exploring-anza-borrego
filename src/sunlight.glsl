uniform highp sampler2DArray sunAtlas;
uniform vec3 terrainSun;

// Always query the same receiver in world space, even when the clipmap
// morphs to a different ring. No driver-relative light or LOD bias.
float hillSun(vec2 p){
    vec2 q=(p+vec2(8192.,24576.))*.125;
    vec2 edge=min(q,6144.-q);
    float rim=min(edge.x,edge.y);
    if(rim<=0.)return 1.;
    vec2 tile=floor(q/1536.);
    vec2 uv=(q-1536.*tile+.5)/1537.;
    float lit=texture(sunAtlas,vec3(uv,tile.x+4.*tile.y)).r;
    vec2 g=p-vec2(31872.,-4608.);
    vec2 border=min(g,vec2(1536.,4608.)-g);
    float inset=min(border.x,border.y);
    if(inset>0.){
        float i=floor(g.y/1536.);
        vec2 at=(g-vec2(0.,1536.*i)+.5)/1537.;
        float close=texture(sunAtlas,vec3(at,16.+i)).r;
        lit=mix(lit,close,smoothstep(0.,32.,inset));
    }
    return mix(1.,lit,smoothstep(0.,128.,rim));
}

// The small dynamic shadow camera follows the vehicle. Let nearby object
// shadows taper out at its perimeter instead of cutting them off abruptly.
float shadowBorder(vec4 projection){
    vec3 st=projection.xyz/projection.w;
    vec3 edge=min(st,1.-st);
    return smoothstep(.005,.09,min(edge.x,min(edge.y,edge.z)));
}
