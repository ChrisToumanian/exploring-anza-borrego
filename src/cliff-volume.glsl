uniform highp usampler3D brickIndex;
uniform highp sampler3D cliffVoxels;
uniform float cliffZ,surveyFade;
// RGB contains the fitted normal multiplied by confidence. Alpha holds
// the same weight times signed perpendicular distance from the laser plane.
vec4 surveyAt(vec3 pos,float d){
    vec3 p=(pos-vec3(32000.,104.,cliffZ))*.125;
    // The bottom of the survey cuts through the northern canyon. Taper both
    // normal and displacement over 3 m at the outside of the resident pair.
    // The shared 512 m strip boundary stays at full strength.
    vec3 edge=min(p,vec3(176.,36.,128.)-p);
    float border=8.*min(min(edge.x,edge.y),edge.z);
    if(surveyFade<=0.||d>=230.||border<=0.)return vec4(0.);
    int brick=int(texelFetch(brickIndex,ivec3(p),0).r)-1;
    if(brick<0)return vec4(0.);
    vec3 addr=vec3(brick%28,(brick/28)%28,brick/784)*9.+fract(p)*8.+.5;
    vec3 coord=addr/vec3(textureSize(cliffVoxels,0));
    vec4 m=textureLod(cliffVoxels,coord,0.)*(255./127.)-vec4(128./127.);
    return m*smoothstep(0.,3.,border)*(1.-smoothstep(130.,230.,d))*surveyFade;
}
