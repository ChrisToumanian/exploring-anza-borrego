uniform vec2 center,origin;
uniform highp sampler2DArray corridor,localDEM;
uniform vec4 layers,intervals;
uniform vec4 landmarkGrid;
uniform sampler2D ranges;
// Long, nearly level triangles at the far lip of a playa can cover a
// single MSAA sample. Sample within the triangle so position and exposure
// cannot extrapolate across the eye plane at the pixel centre.
centroid varying vec3 vGround,vSlope;
centroid varying float vAmbient;
float surveyWeight(vec2 p,float d,out vec2 at) {
    at=(p-landmarkGrid.xy)*landmarkGrid.z;
    vec2 edge=min(at,1023.-at);
    return smoothstep(0.,32.,min(edge.x,edge.y))*(1.-smoothstep(220.,345.,d));
}
float regionalHeight(vec2 p) {
    return textureLod(ranges,((p+vec2(18432.,61440.))/20.+.5)/5120.,0.).r;
}
bool onPage(vec2 uv) {
    return all(greaterThanEqual(uv,vec2(0.)))&&all(lessThan(uv,vec2(2.)));
}
float localHeight(vec2 p,vec2 uv,float d) {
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
    if(landmarkGrid.z>0.&&d<345.){
        vec2 at;
        float w=surveyWeight(p,d,at);
        if(w>0.){
            vec2 slot=vec2(mod(landmarkGrid.w,2.),floor(.5*landmarkGrid.w));
            h=mix(h,textureLod(localDEM,vec3((at+slot*1024.+.5)/2049.,4.),0.).r,w);
        }
    }
    return h;
}
// Cliff and wash probes never reach beyond 167 m. Keep the two streamed
// distance bands out of each inlined copy of these probes on ANGLE.
float nearElevation(vec2 p) {
    vec2 uv=(p-origin)/2048.;
    return onPage(uv)?localHeight(p,uv,distance(p,center)):regionalHeight(p);
}
// Two opposing pairs. The probes need not be perpendicular.
vec4 nearPairs(vec2 p,vec2 a,vec2 b) {
    vec4 heights=vec4(0.);
    for(int i=0;i<4;i++){
        vec2 delta=i<2?a:b;
        heights[i]=nearElevation(p+((i&1)==0?delta:-delta));
    }
    return heights;
}
vec2 nearGradient(vec2 p,float r) {
    vec4 pair=nearPairs(p,vec2(r,0.),vec2(0.,r));
    return pair.yw-pair.xz;
}
float elevation(vec2 p) {
    float d=distance(p,center);
    vec2 uv=(p-origin)/2048.;
    bool local=d<992.&&onPage(uv);
    float h=0.;
    if(d>590.||!local){
        h=regionalHeight(p);
        if(d>590.&&d<7980.){
            vec3 at;
            float w=middlePage(p,d,true,at);
            if(w>0.)h=mix(h,textureLod(midDEM,at,0.).r,w);
            w=middlePage(p,d,false,at);
            if(w>0.)h=mix(h,textureLod(midDEM,at,0.).r,w);
        }
        if(d>=992.)h=lakeHeight(p,h);
    }
    if(local)h=mix(localHeight(p,uv,d),h,smoothstep(590.,992.,d));
    return h;
}
// Use one sampling loop for the four normal and four sky probes. This
// keeps a single copy of the full survey lookup in the compiler's IR.
vec3 relief(vec2 p,float height,float stepSize,float edge) {
    float e=max(.51,stepSize*(.82+edge*.82));
    float rSky=8.;
    vec4 ring=vec4(0.),skyline=vec4(0.);
    for(int i=0;i<8;i++){
        float offset=(i<4?e:rSky)*((i&1)==0?-1.:1.);
        float y=elevation(p+((i&2)==0?vec2(offset,0.):vec2(0.,offset)));
        if(i<4)ring[i]=y;
        else skyline[i-4]=y;
    }
    vec3 N=normalize(vec3(ring.x-ring.y,2.*e,ring.z-ring.w));
    float occlusion=max(0.,dot(ring-vec4(height),vec4(.25))/e)*N.y;
    // Exposure to a band of sky several metres away adds shape even
    // when the whole valley is in shadow. Keep the response bounded.
    vec4 slopes=(skyline-vec4(height))/rSky;
    float concavity=dot(slopes*inversesqrt(1.+slopes*slopes),vec4(.25));
    // Sun visibility is evaluated separately per fragment from a fixed
    // receiver atlas. The moving grid only supplies local sky exposure.
    vAmbient=clamp(1.-occlusion*.45-.64*concavity,.67,1.18);
    return N;
}

// Blend Catmull-Rom and cubic B-spline on the Mitchell-Netravali
// line 2C+B=1. Compute both analytic partials from the same samples.
// Negative outer weights preserve local contrast at a steep break.
void wallBasis(float t,float B,out vec4 w,out vec4 dw){
    vec4 p=vec4(t,t,1.-t,1.-t);
    vec4 c0=vec4(B/6.,1.-B/3.,1.-B/3.,B/6.);
    vec4 c1=vec4(-.5,0.,0.,-.5);
    vec4 c2=vec4(1.-.5*B,1.5*B-2.5,1.5*B-2.5,1.-.5*B);
    vec4 c3=vec4(B/3.-.5,1.5-B,1.5-B,B/3.-.5);
    w=c0+p*(c1+p*(c2+p*c3));
    dw=(c1+p*(2.*c2+p*3.*c3))*vec4(1.,1.,-1.,-1.);
}
vec3 wallSpline(highp sampler2DArray field,vec2 at,float page,float size,float cell,vec2 basis){
    vec4 wx,wz,dx,dz;
    wallBasis(fract(at.x),basis.x,wx,dx);
    wallBasis(fract(at.y),basis.y,wz,dz);
    ivec2 first=clamp(ivec2(floor(at))-1,ivec2(0),ivec2(size-4.));
    vec4 h,hx;
    for(int j=0;j<4;j++){
        ivec3 s=ivec3(first.x,first.y+j,int(page));
        vec4 row=vec4(texelFetch(field,s,0).r,
                      texelFetch(field,s+ivec3(1,0,0),0).r,
                      texelFetch(field,s+ivec3(2,0,0),0).r,
                      texelFetch(field,s+ivec3(3,0,0),0).r);
        h[j]=dot(row,wx);
        hx[j]=dot(row,dx);
    }
    return vec3(-vec2(dot(hx,wz),dot(h,dz))/cell,dot(h,wz));
}
// At survey edges without a halo smoothly resume normal DEM sampling.
float smoothCliff(vec2 p,float h,inout vec3 N,float weight,vec2 strike){
    if(landmarkGrid.z>0.){
        vec2 at;
        weight*=1.-surveyWeight(p,length(p-center),at);
        if(weight<=0.)return h;
    }
    vec2 r=p-vec2(31872.,-4608.);
    vec2 edge=min(r,vec2(1536.,4608.)-r);
    float width=min(edge.x,edge.y);
    vec3 fit=vec3(0.,0.,h);
    if(width>16.){
        vec2 cell=fract(r/1536.)*3072.;
        float margin=min(cell.y,3072.-cell.y);
        weight*=smoothstep(32.,38.,width)*smoothstep(2.,6.,margin);
        // Stronger low-pass along the face. Keep more of the steep
        // height change across the bank to preserve the measured toe.
        float across=strike.x*strike.x/(dot(strike,strike)+.001);
        vec2 basis=vec2(1.,.5)+vec2(-.5,.5)*across;
        fit=wallSpline(corridor,cell,floor(r.y/1536.),3073.,.5,basis);
    }else{
        vec2 tile=(p-origin)/2048.;
        int page=clamp(int(tile.x)+2*int(tile.y),0,3);
        float n=max(1.,intervals[page]);
        vec2 cell=fract(tile)*n;
        vec2 margin=min(cell,n-cell);
        weight*=(1.-smoothstep(-5.,0.,width))*smoothstep(2.,6.,min(margin.x,margin.y));
        fit=wallSpline(localDEM,cell,layers[page],2049.,2048./n,vec2(.25));
    }
    vec3 filtered=normalize(vec3(fit.x,1.,fit.y));
    // A metre upward on a sheer cliff can be only a few centimetres
    // perpendicular to the rock. Bound the latter, retain corners and
    // align the normal with the same slope used by the position fit.
    float side=abs(fit.z-h)*max(N.y,filtered.y);
    float amount=weight*min(1.,.20/max(.001,side));
    N=normalize(mix(N,filtered,.78*amount));
    return mix(h,fit.z,amount);
}
