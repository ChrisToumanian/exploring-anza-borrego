import * as T from 'three'

const near=.32,far=44000,size=192
export function reflectionUniforms(){
  return {
    surroundings:{value:null},
    surroundingsDepth:{value:null},
    reflectionOrigin:{value:new T.Vector3()}
  }
}

// Invalid half-floats can spread into a whole mip chain. Some drivers
// return large negative finite samples after filtering. ACES can map
// those to white. Check before mixing, keeping black and the solar disk.
export const probeSafety=`
  vec3 probeOr(vec3 hdr,vec3 fallback){
    // Linear reflected light is nonnegative. Unsigned bits above 32.0
    // include negative values, infinities and NaNs of either sign.
    return any(greaterThan(floatBitsToUint(hdr),uvec3(0x42000000u)))?fallback:hdr;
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
    // Unusable depth is a distant surface, never a parallax offset.
    // The unsigned comparison rejects negative, NaN and infinite depth.
    if(floatBitsToUint(d)>0x3f800000u)return ${far}.;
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

// Positive distance into the pane in metres and relative height. The two
// side openings also locate the seals on the painted window surrounds.
export const paneEdges=`
  vec2 paneRect(vec2 local,vec2 halfSize,float radius){
    vec2 q=abs(local)-halfSize+radius;
    float inside=radius-length(max(q,vec2(0.)))-min(0.,max(q.x,q.y));
    return vec2(inside,clamp(.5+.5*local.y/halfSize.y,0.,1.));
  }
  vec2 sideOpening(vec3 p){
    // Both lower seals climb slightly toward the rear of the vehicle.
    if(p.z>.48){
      float y=p.y-.014*(p.z-1.132);
      return paneRect(vec2(p.z-1.132,y-1.541),vec2(.523,.204),.049);
    }
    float y=p.y-.011*(p.z+.046);
    vec2 door=paneRect(vec2(p.z+.046,y-1.525),vec2(.371,.216),.039);
    door.x=min(door.x,.90*(p.z+.417-.476*max(0.,p.y-1.349)));
    return door;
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
      ${paneEdges}
      varying vec3 paneNormal,paneEye,panePoint;
      vec2 opening(vec3 p){
        if(p.y>1.835){
          if(p.z<.60)return paneRect(p.xz-vec2(0.,.294),vec2(.341,.188),.037);
          return paneRect(vec2(p.z-1.128,p.y-1.899-.018*(p.z-1.128)),vec2(.421,.050),.050);
        }
        if(p.z>1.78){
          if(abs(p.x)>.45)return paneRect(vec2(abs(p.x)-.604,p.y-1.558),vec2(.095,.184),.042);
          return paneRect(p.xy-vec2(0.,1.598),vec2(.388,.232),.045);
        }
        if(abs(p.x)<.705)return paneRect(p.xy-vec2(0.,1.632),vec2(.702,.191),.036);
        return sideOpening(p);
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
        // Most of the tint sits toward the cabin. The second highlight
        // travels through a thinner effective absorber than cabin light.
        // Both returns remain bounded by the two clear air/glass faces.
        vec3 twice=sqrt(throughPane);
        vec3 reflectance=F+F*(1.-F)*(1.-F)*twice/(1.-F*F*twice);
        // Keep filtering tied to the pane's normals, independent of depth steps.
        vec3 reflected=textureGrad(surroundings,nearReflection(ray,paneEye),dFdx(ray),dFdy(ray)).rgb;
        vec2 aperture=opening(panePoint);
        // A 25 mm overlap behind the outer cargo pane is already in
        // the GLB. It blocks cabin light but leaves the front reflection.
        float pixel=max(.001,fwidth(panePoint.z));
        float rail=saturate((.0125+.5*pixel-abs(panePoint.z-1.1115))/pixel)
                  *min(1.,.025/pixel)*(1.-step(1.76,panePoint.y));
        float access=(.14+.86*smoothstep(.002,.067,aperture.x))*(1.-.82*rail);
        // Keep the sharper reflected cliffs over a soft, tinted interior
        // contribution. The glass near the roof picks up more overhead sky.
        float upper=smoothstep(.10,.84,aperture.y);
        vec3 field=vec3(ray.x,max(.12,.27+.39*ray.y+.56*upper),ray.z);
        vec3 broad=probeOr(textureLod(surroundings,field,4.65).rgb,
                           vec3(.18,.205,.24));
        float daylight=max(0.,dot(broad,vec3(.24,.68,.08)));
        vec3 fill=mix(vec3(daylight),max(broad,vec3(0.)),.50)/(.31+daylight);
        vec3 scatter=throughPane*access*(.008+(.029+.038*upper)*min(fill,vec3(1.)));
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
  const reflect=(cadence=2)=>{
    const p=root.position
    if(!first && (frame++%cadence || (!face && !dirty && p.distanceToSquared(prev)<1.44)))return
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
      // PCF shaders require a depth comparison texture even on the first
      // cube face and after a graphics switch releases the shadow target.
      // A null shadow atlas binds an ordinary texture to sampler2DShadow.
      if(!face&&renderer.shadowMap.enabled&&scene.children.some(
        light=>light.isDirectionalLight&&light.castShadow&&!light.shadow.map
      ))renderer.shadowMap.needsUpdate=true
      renderer.shadowMap.autoUpdate=false
      // Spread even the startup sweep over six separate GPU submissions.
      {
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
      if(!face&&first){
        if(renderer.shadowMap.enabled)dirty=true
        first=false
      }
    } finally {
      renderer.shadowMap.autoUpdate=auto
      renderer.setRenderTarget(previousTarget)
      hide.forEach((mesh,i)=>mesh.visible=visible[i])
    }
  }
  // Discard incomplete captures if streamed geometry changes mid-sweep.
  reflect.invalidate=()=>{dirty=true;face=0}
  reflect.pending=()=>first||dirty||face!==0
  reflect.initialized=()=>!first
  reflect.facesReady=()=>first?face:6
  return reflect
}
