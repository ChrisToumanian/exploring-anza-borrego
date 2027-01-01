// The survey patch extends under the surrounding regional surface.
// Lower the original terrain only on the inside of a 64 m overlap.
// This changes only the displayed vertices. Sun rays, the camera, wheels
// and local terrain still use elevation() with no artificial depression.
uniform float kneesBlend;
float kneesDrop(vec2 q) {
    vec2 inset = vec2(704.,512.)-abs(q-vec2(32192.,864.));
    return kneesBlend*48.*smoothstep(64.,152.,min(inset.x,inset.y));
}
