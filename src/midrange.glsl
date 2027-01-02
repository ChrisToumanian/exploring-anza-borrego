uniform highp sampler2DArray midDEM;
uniform vec3 midIndex[18];
uniform vec4 midRim[18];
uniform bool outerEnabled;

// Bilinear interpolation commutes with the fixed-point decode, even
// when neighbours straddle a low-byte carry. Same 2 bytes per post.
float middleHeight(vec3 at){
    return dot(textureLod(midDEM,at,0.).rg,vec2(4080.,15.9375))-256.;
}

// A single point in world space always uses the same four-metre posts.
// Blend to the regional grid only at the survey limit or a missing tile.
float middlePage(vec2 p,float d,bool outerBand,out vec3 coord){
    coord=vec3(0.);
    if(outerBand&&(!outerEnabled||d<2250.))return 0.;
    float enter=outerBand?smoothstep(2250.,2980.,d):1.;
    float scale=outerBand?2.:1.;
    d/=scale;
    if(d>=3990.)return 0.;
    p/=scale;
    vec2 grid=floor(p/4096.);
    ivec2 tile=ivec2(mod(grid,3.));
    int id=tile.x+3*tile.y+(outerBand?9:0);
    vec3 cell=midIndex[id];
    if(any(notEqual(cell.xy,grid))||cell.z==0.)return 0.;
    vec2 uv=p-grid*4096.;
    coord=vec3((uv*.25+.5)/1025.,float(id)+(outerBand?1.:0.));
    vec4 edge=smoothstep(vec4(0.),vec4(144.),vec4(uv.x,4096.-uv.x,uv.y,4096.-uv.y));
    vec4 w=mix(midRim[id],vec4(1.),edge);
    float fade=min(cell.z,min(min(w.x,w.y),min(w.z,w.w)));
    // At a corner all four tiles must agree, even with a slow diagonal.
    vec2 sides=min(edge.xz,edge.yw);
    float corner=max(sides.x,sides.y);
    if(corner<1.){
        vec2 next=grid+sign(uv-2048.);
        ivec2 q=ivec2(mod(next,3.));
        vec3 diagonal=midIndex[q.x+3*q.y+(outerBand?9:0)];
        float ready=all(equal(diagonal.xy,next))?diagonal.z:0.;
        fade=min(fade,mix(ready,1.,corner));
    }
    return enter*smoothstep(0.,1.,fade)*(1.-smoothstep(2980.,3990.,d));
}
