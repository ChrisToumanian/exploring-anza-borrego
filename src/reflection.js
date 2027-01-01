import * as T from 'three'

// Opaque smoke glass reflects more of the world at grazing angles.
export function tintedGlass() {
  return new T.ShaderMaterial({
    name:'Smoke glass',transparent:false,depthWrite:true,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{surroundings:{value:null}},
    vertexShader:`
      varying vec3 worldNormal, eye;
      void main() {
        vec4 wp=modelMatrix*vec4(position,1.);
        worldNormal=normalize(mat3(modelMatrix)*normal);
        eye=wp.xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform samplerCube surroundings;
      varying vec3 worldNormal,eye;
      void main() {
        vec3 v=normalize(eye),n=normalize(worldNormal);
        vec3 r=reflect(v,n);
        float grazing=pow(1.-abs(dot(v,n)),4.);
        vec3 reflected=textureCube(surroundings,r).rgb;
        vec3 glass=vec3(.002,.003,.004)+reflected*vec3(.178,.205,.22)*(.95+2.68*grazing);
        gl_FragColor=vec4(glass,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

// Refresh the reflected world after moving, spreading captures across frames.
// Leave the headlight sources in the scene to keep shader variants stable.
export function mountReflections(renderer,scene,root) {
  const target=new T.WebGLCubeRenderTarget(192,{type:T.HalfFloatType,generateMipmaps:false})
  const probe=new T.CubeCamera(.32,44000,target)
  probe.coordinateSystem=renderer.coordinateSystem
  probe.updateCoordinateSystem()
  const hide=[]
  root.traverse(m=>{
    if(!m.isMesh)return
    if(m.material.name==='Smoke glass')m.material.uniforms.surroundings.value=target.texture
    if(m.material.userData.probe)m.material.userData.probe.value=target.texture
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
    try{
      for(const mesh of hide)mesh.visible=false
      renderer.shadowMap.autoUpdate=false
      const count=first?6:1
      for(let i=0;i<count;i++) {
        renderer.setRenderTarget(target,face)
        renderer.render(scene,probe.children[face])
        face=(face+1)%6
      }
      first=false
    } finally {
      renderer.shadowMap.autoUpdate=auto
      renderer.setRenderTarget(null)
      hide.forEach((mesh,i)=>mesh.visible=visible[i])
    }
  }
}
