uniform highp usampler3D brickIndex;
uniform highp sampler3D cliffVoxels;
uniform float cliffZ,surveyFade;
// RGB contains the fitted normal multiplied by confidence. Alpha holds
// the same weight times signed perpendicular distance from the laser plane.
vec4 surveyAt(vec3 pos,float d){
    vec3 p=(pos-vec3(32000.,104.,cliffZ))*.125;
    if(d>=230.||any(lessThan(p,vec3(0.)))||any(greaterThanEqual(p,vec3(176.,36.,128.))))
        return vec4(0.);
    int brick=int(texelFetch(brickIndex,ivec3(p),0).r)-1;
    if(brick<0)return vec4(0.);
    vec3 addr=vec3(brick%28,(brick/28)%28,brick/784)*9.+fract(p)*8.+.5;
    vec3 coord=addr/vec3(textureSize(cliffVoxels,0));
    vec4 m=textureLod(cliffVoxels,coord,0.)*(255./127.)-vec4(128./127.);
    return m*(1.-smoothstep(130.,230.,d))*surveyFade;
}
