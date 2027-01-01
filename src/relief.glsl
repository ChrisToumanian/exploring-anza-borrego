uniform vec3 skySun;
uniform vec2 center,origin;
uniform highp sampler2DArray corridor,localDEM;
uniform vec4 layers,intervals;
uniform sampler2D ranges;
varying vec3 vGround,vSlope;
varying vec2 vLight;
float elevation(vec2 p) {
    vec2 diff=abs(p-center);
    float d=length(diff);
    float farHeight=textureLod(ranges,((p+vec2(24576.,36864.))/16.+.5)/4608.,0.).r;
    if(d>=992.) return farHeight;
    vec2 uv=(p-origin)/2048.;
    if(any(lessThan(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(2.))))return farHeight;
    int page=int(uv.x)+2*int(uv.y);
    vec2 coord=(fract(uv)*intervals[page]+.5)/2049.;
    float h=textureLod(localDEM,vec3(coord,layers[page]),0.).r;
    vec2 r=p-vec2(31872.,-4608.);
    vec2 edge=min(r,vec2(1536.,4608.)-r);
    float width=min(edge.x,edge.y);
    if(width>0.){
        vec2 uvFine=(fract(r/1536.)*3072.+.5)/3073.;
        float close=textureLod(corridor,vec3(uvFine,floor(r.y/1536.)),0.).r;
        h=mix(h,close,smoothstep(0.,32.,width));
    }
    return mix(h,farHeight,smoothstep(590.,992.,d));
}
vec3 relief(vec2 p,float height,float stepSize,float edge) {
    float e=max(.51,stepSize*(.82+edge*.82));
    vec2 off=vec2(e,0.);
    vec4 ring=vec4(elevation(p-off),elevation(p+off),elevation(p-off.yx),elevation(p+off.yx));
    vec3 N=normalize(vec3(ring.x-ring.y,2.*e,ring.z-ring.w));
    float occlusion=max(0.,dot(ring-vec4(height),vec4(.25))/e)*N.y;
    // Exposure to a band of sky several metres away adds shape even
    // when the whole valley is in shadow. Keep the response bounded.
    float rSky=max(e,8.);
    vec2 o=vec2(rSky,0.);
    vec4 skyline=vec4(elevation(p-o),elevation(p+o),elevation(p-o.yx),elevation(p+o.yx));
    vec4 slopes=(skyline-vec4(height))/rSky;
    float concavity=dot(slopes*inversesqrt(1.+slopes*slopes),vec4(.25));
    float light=1.;
    // Distant cast shadows come from the DEM itself, including beyond
    // Three's close shadow map. Terrain and sun share the same direction.
    if(stepSize<64.) {
        float r=max(1.6,e*1.4);
        for(int i=0;i<14;i++) {
            float dz=elevation(p+skySun.xz*r)-height;
            light=min(light,1.-smoothstep(skySun.y-.022,skySun.y+.022,(dz-.28)/r));
            r*=1.48;
        }
        light=mix(light,1.,smoothstep(2200.,3460.,distance(center,p)));
    }
    vLight=vec2(light,clamp(1.-occlusion*.45-.64*concavity,.67,1.18));
    return N;
}
