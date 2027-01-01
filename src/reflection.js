import * as T from 'three'

// An opaque, dark cabin behind a thin, tinted pane. Keep the existing depth
// and shadow behavior even though this exterior model has no interior.
export function tintedGlass() {
  return new T.ShaderMaterial({
    name:'Smoke glass',transparent:false,depthWrite:true,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{surroundings:{value:null}},
    vertexShader:`
      varying vec3 paneNormal, paneEye;
      void main() {
        // Start in camera space to retain precision 33 km from the origin.
        vec4 eye=modelViewMatrix*vec4(position,1.);
        paneNormal=normalMatrix*normal;
        paneEye=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      #include <common>
      uniform samplerCube surroundings;
      varying vec3 paneNormal,paneEye;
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
        vec3 reflected=textureCube(surroundings,ray).rgb;
        vec3 glass=mix(vec3(.004,.006,.007),reflected,reflectance);
        gl_FragColor=vec4(glass,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Refresh the reflected world after moving, spreading captures across frames.
// Leave the headlight sources in the scene to keep shader variants stable.
export function mountReflections(renderer,scene,root) {
  const capture=()=>new T.WebGLCubeRenderTarget(192,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  // Publish only complete cubemaps. Rendering a face directly into the
  // displayed cube makes nearby cliffs jump across face boundaries.
  let target=capture(),displayed=capture()
  const probe=new T.CubeCamera(.32,44000,target)
  probe.coordinateSystem=renderer.coordinateSystem
  probe.updateCoordinateSystem()
  const hide=[],bindings=new Set()
  root.traverse(m=>{
    if(!m.isMesh)return
    if(m.material.name==='Smoke glass')bindings.add(m.material.uniforms.surroundings)
    if(m.material.userData.probe)bindings.add(m.material.userData.probe)
    hide.push(m)
  })
  let face=0,first=true,frame=0
  const prev=new T.Vector3()
  return ()=>{
    const p=root.position
    if(!first && (frame++%2 || (!face && p.distanceToSquared(prev)<1.44)))return
    if(!face){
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
        }
      }
      first=false
    } finally {
      renderer.shadowMap.autoUpdate=auto
      renderer.setRenderTarget(previousTarget)
      hide.forEach((mesh,i)=>mesh.visible=visible[i])
    }
  }
}
