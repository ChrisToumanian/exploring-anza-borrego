import * as T from 'three'

const near=.32,far=44000,size=192
export function reflectionUniforms(){
  return {
    surroundings:{value:null},
    surroundingsDepth:{value:null},
    reflectionOrigin:{value:new T.Vector3()}
  }
}

// A single invalid half-float can propagate through a whole mip chain.
// Test the sampled RGB before any blend (even a zero weight propagates
// NaN). Preserve every finite HDR value, including real black shadows.
export const probeSafety=`
  vec3 probeOr(vec3 hdr,vec3 fallback){
    uvec3 bits=floatBitsToUint(abs(hdr));
    return any(greaterThanEqual(bits,uvec3(0x7f800000u)))?fallback:hdr;
  }
`

// The colour and depth are from the same six perspective views. Depth is
// measured along each face's dominant axis, not along the reflected ray.
export const parallaxGLSL=`
  ${probeSafety}
  uniform samplerCube surroundings;
  uniform highp samplerCube surroundingsDepth;
  uniform vec3 reflectionOrigin;
  float probeRange(vec3 ray){
    float d=textureLod(surroundingsDepth,ray,0.).r;
    vec3 a=abs(ray);
    return ${near}/((1.-d*${1-near/far})*max(max(a.x,a.y),a.z));
  }
  vec3 nearReflection(vec3 ray,vec3 toEye){
    // Keep the offset small even at 33 km from the scene origin.
    vec3 offset=(cameraPosition-reflectionOrigin)-toEye*mat3(viewMatrix);
    float r=probeRange(ray);
    // A perpendicular shift approximates the direction to the same wall
    // from the panel. Limit to 15 degrees at very close range.
    vec3 shift=offset-ray*dot(offset,ray);
    shift/=max(r,3.74*length(shift));
    float other=probeRange(normalize(ray+shift));
    // Trust continuous surfaces only. Fade to the distant reflection at
    // silhouettes, for the sky, or when outdriving the last capture.
    float weight=smoothstep(.8,1.8,r)*(1.-smoothstep(13.,32.,r));
    weight*=1.-smoothstep(.14,.42,abs(other-r)/r);
    weight*=1.-smoothstep(2.7,5.5,length(offset));
    return normalize(ray+shift*weight);
  }
`

// An opaque, dark cabin behind a thin, tinted pane. Keep the existing depth
// and shadow behavior even though this exterior model has no interior.
export function tintedGlass() {
  return new T.ShaderMaterial({
    name:'Smoke glass',transparent:false,depthWrite:true,side:T.DoubleSide,forceSinglePass:true,
    uniforms:reflectionUniforms(),
    vertexShader:`
      varying vec3 paneNormal, paneEye, panePoint;
      void main() {
        // Start in camera space to retain precision 33 km from the origin.
        vec4 eye=modelViewMatrix*vec4(position,1.);
        panePoint=position;
        paneNormal=normalMatrix*normal;
        paneEye=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      #include <common>
      ${parallaxGLSL}
      varying vec3 paneNormal,paneEye,panePoint;
      // The four main apertures have different head and sill heights. Fade
      // the light scattered in the film where the seals and roof shade it.
      float filmAccess(vec3 p) {
        float side=smoothstep(.69,.71,abs(p.x));
        float rear=step(1.75,p.z);
        float cargo=step(.48,p.z);
        float head=mix(1.822,1.747,side);
        float sill=mix(mix(1.441,1.366,rear),mix(1.276,1.331,cargo),side);
        float end=mix(mix(.702,.388,rear)-abs(p.x),
                      mix(.371-abs(p.z+.046),.524-abs(p.z-1.132),cargo),side);
        float openPane=smoothstep(.003,.085,min(end,p.y-sill))
                     *smoothstep(.004,.156,head-p.y);
        // Smaller panes in the sides of the roof and behind the pillars.
        return .19+.81*openPane;
      }
      void main() {
        vec3 v=normalize(paneEye),n=normalize(paneNormal);
        vec3 ray=inverseTransformDirection(reflect(-v,n),viewMatrix);
        // Unpolarized Fresnel at the front face. A second, attenuated
        // reflection crosses the tinted glass twice at the refracted angle.
        const float eta=1.52;
        float c=clamp(abs(dot(n,v)),0.,1.);
        float t=sqrt(1.-(1.-c*c)/(eta*eta));
        vec2 a=vec2(c,eta*c),b=vec2(eta*t,t);
        vec2 amp=(a-b)/(a+b);
        float F=.5*dot(amp,amp);
        vec3 throughPane=pow(vec3(.42,.55,.59),vec3(1./t));
        vec3 twice=throughPane*throughPane;
        vec3 reflectance=F+F*(1.-F)*(1.-F)*twice/(1.-F*F*twice);
        // Keep filtering tied to the pane's normals, independent of depth steps.
        vec3 reflected=textureGrad(surroundings,nearReflection(ray,paneEye),dFdx(ray),dFdy(ray)).rgb;
        // Low frequency skylight behind the specular reflection. Keep the
        // exterior opaque, with the strongest tint across the shaded edges.
        vec3 broad=probeOr(textureLod(surroundings,vec3(ray.x,.56+.39*ray.y,ray.z),5.4).rgb,
                           vec3(.18,.205,.24));
        float daylight=dot(broad,vec3(.24,.68,.08));
        vec3 scatter=throughPane*filmAccess(panePoint)*(.011+.032*daylight/(daylight+.34));
        vec3 glass=mix(vec3(.006,.008,.009)+scatter,probeOr(reflected,broad),reflectance);
        gl_FragColor=vec4(glass,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Refresh the reflected world after moving, spreading captures across frames.
// Leave the headlight sources in the scene to keep shader variants stable.
export function mountReflections(renderer,scene,root) {
  const capture=()=>{
    const cube=new T.WebGLCubeRenderTarget(size,{
      type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
    })
    cube.depthTexture=new T.CubeDepthTexture(size)
    return cube
  }
  // Publish only complete cubemaps. Rendering a face directly into the
  // displayed cube makes nearby cliffs jump across face boundaries.
  let target=capture(),displayed=capture()
  const probe=new T.CubeCamera(near,far,target)
  probe.coordinateSystem=renderer.coordinateSystem
  probe.updateCoordinateSystem()
  const hide=[],bindings=new Set(),fields=new Set()
  root.traverse(m=>{
    if(!m.isMesh)return
    const field=m.material.name==='Smoke glass'?m.material.uniforms:m.material.userData.reflectionField
    if(field)fields.add(field)
    else if(m.material.userData.probe)bindings.add(m.material.userData.probe)
    hide.push(m)
  })
  let face=0,first=true,frame=0,dirty=false
  const prev=new T.Vector3()
  const reflect=()=>{
    const p=root.position
    if(!first && (frame++%2 || (!face && !dirty && p.distanceToSquared(prev)<1.44)))return
    if(!face){
      dirty=false
      prev.copy(p)
      probe.position.set(p.x,p.y+1.62,p.z)
      probe.updateMatrixWorld()
    }
    const visible=hide.map(m=>m.visible)
    const auto=renderer.shadowMap.autoUpdate
    const previousTarget=renderer.getRenderTarget()
    try{
      for(const mesh of hide)mesh.visible=false
      renderer.shadowMap.autoUpdate=false
      const count=first?6:1
      for(let i=0;i<count;i++) {
        // Generate mipmaps only once per completed set, as CubeCamera does.
        target.texture.generateMipmaps=face===5
        renderer.setRenderTarget(target,face)
        renderer.render(scene,probe.children[face])
        face=(face+1)%6
        if(!face){
          const spare=displayed
          displayed=target
          target=spare
          for(const uniform of bindings)uniform.value=displayed.texture
          for(const field of fields){
            field.surroundings.value=displayed.texture
            field.surroundingsDepth.value=displayed.depthTexture
            field.reflectionOrigin.value.copy(probe.position)
          }
        }
      }
      // The initial sweep precedes the main pass that builds the sun
      // shadow map. Refresh once with that map even if parked.
      if(first && renderer.shadowMap.enabled)dirty=true
      first=false
    } finally {
      renderer.shadowMap.autoUpdate=auto
      renderer.setRenderTarget(previousTarget)
      hide.forEach((mesh,i)=>mesh.visible=visible[i])
    }
  }
  // Discard incomplete captures if streamed geometry changes mid-sweep.
  reflect.invalidate=()=>{dirty=true;face=0}
  reflect.pending=()=>first||dirty||face!==0
  return reflect
}
