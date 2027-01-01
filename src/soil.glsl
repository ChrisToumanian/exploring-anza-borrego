// Match src/soil.js at the fine terrain vertices. Pavement and track
// compaction are applied by the fragment shader at the road mask resolution.
float soilCell(ivec2 p){
    uint h=(uint(p.x)*1597334677u)^(uint(p.y)*3812015801u);
    h=(h^(h>>16u))*73244475u;
    return float((h^(h>>16u))>>8u)/16777216.;
}
float soilNoise(vec2 p){
    ivec2 i=ivec2(floor(p));
    vec2 f=fract(p);
    f=f*f*(3.-2.*f);
    float a=mix(soilCell(i),soilCell(i+ivec2(1,0)),f.x);
    float b=mix(soilCell(i+ivec2(0,1)),soilCell(i+ivec2(1)),f.x);
    return mix(a,b,f.y);
}
float deposit(vec2 p,float altitude,vec3 N){
    vec2 delta=p-center;
    float d2=dot(delta,delta);
    if(d2>=14400.||N.y<=.988)return 0.;
    float broad=soilNoise(vec2(5.*p.x+3.*p.y,5.*p.y-3.*p.x)/64.+vec2(13.5,7.25));
    float fine=soilNoise(vec2(4.*p.x-7.*p.y,4.*p.y+7.*p.x)/32.+vec2(-3.5,33.5));
    float fill=.76*broad+.24*fine;
    float pocket=max(smoothstep(.51,.855,fill),.49*smoothstep(.34,.735,.5*(broad+fine)));
    if(pocket<=0.)return 0.;

    vec2 axis=vec2(47.,0.),diag=vec2(33.,33.),crossing=vec2(33.,-33.);
    vec4 banks=vec4(min(elevation(p+axis),elevation(p-axis)),
                    min(elevation(p+axis.yx),elevation(p-axis.yx)),
                    min(elevation(p+diag),elevation(p-diag)),
                    min(elevation(p+crossing),elevation(p-crossing)))-altitude;
    float higher=max(max(banks.x,banks.y),max(banks.z,banks.w));
    float lower=min(min(banks.x,banks.y),min(banks.z,banks.w));
    float bottom=smoothstep(.42,2.3,higher)*smoothstep(-2.2,-.9,lower);
    return pocket*smoothstep(.988,.9968,N.y)*bottom*(1.-smoothstep(9216.,14400.,d2));
}
