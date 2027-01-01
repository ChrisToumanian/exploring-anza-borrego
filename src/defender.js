import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {axle,width,radius} from './drive.js'
import {addContactShadow} from './jeep.js'
import {tintedGlass} from './reflection.js'

// The supplied Sketchfab file uses centimetre scale twice. Bake its node
// transforms once in metres, with the mid-axle at the origin and -Z forward.
const basis=new T.Matrix4().makeScale(-100,100,-100).setPosition(0,.012,.444)
const {clamp}=T.MathUtils
const asset=import.meta.env?.BASE_URL??'/'
const wheelNodes=[[6,8,10],[13,15,17],[20,22,24],[27,29,31]]

import {finishPaint} from './paint.js'

// The lamp meshes include the indicators. Restrict the illuminated region
// to the original round headlights, rear running lamps and reversing light.
function lens(material,kind,brake,reverse) {
  const m=material.clone()
  m.transmission=0
  m.transmissionMap=null
  m.depthWrite=false
  m.opacity=.81
  m.forceSinglePass=true
  m.customProgramCacheKey=()=> 'lamp-'+kind
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{brake,reverse})
    shader.vertexShader='varying vec3 lamp;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlamp=position;')
    const glow=kind==='front'?`
      float r=length(vec2(abs(lamp.x)-.544,lamp.y-.928));
      totalEmissiveRadiance+=vec3(6.7,4.37,2.07)*(1.-smoothstep(.072,.084,r))*(.67+.47*abs(normal.z));
    `:kind==='centre'?`
      totalEmissiveRadiance+=vec3(3.3,.045,.014)*brake;
    `:`
      float x=abs(lamp.x);
      if(abs(x-.649)<.049) totalEmissiveRadiance+=vec3(1.,.022,.008)*(.41+brake*3.1);
      if(x<.58) totalEmissiveRadiance+=vec3(2.2,1.92,1.55)*reverse;
    `
    shader.fragmentShader='varying vec3 lamp;uniform float brake,reverse;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+glow)
  }
  return m
}

// Use the tyre's existing tread and baked occlusion to retain dark grooves.
function dustTyre(m) {
  m.roughness=.84
  m.metalness=.015
  m.customProgramCacheKey=()=> 'sand-on-tyres'
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 wheelPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nwheelPoint=position;')
    shader.fragmentShader='varying vec3 wheelPoint;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
      #include <color_fragment>
      float radial=length(wheelPoint.yz);
      float tread=smoothstep(.22,.40,radial);
      float coat=.024+.236*tread*tread;
      coat*=.71+.29*sin(28.*wheelPoint.y+2.*cos(17.*wheelPoint.z))*sin(44.*wheelPoint.z);
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        coat*=vColor.r;
      #endif
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.224,.149,.097),coat);
    `)
  }
}

function beams(root) {
  for(const sign of [-1,1]){
    const light=new T.SpotLight(0xffdfb7,134,42,.445,.96,1.78)
    light.position.set(sign*.544,.928,-1.763)
    light.target.position.set(sign*1.52,.11,-16)
    root.add(light,light.target)
  }
}

function suspension(mesh,front) {
  const g=mesh.geometry, p=g.getAttribute('position')
  const lift=[0,1].map(side=>{
    const array=new Float32Array(3*p.count)
    for(let i=0;i<p.count;i++){
      const right=clamp(.5+p.getX(i)/width,0,1)
      const z=p.getZ(i)*(front?-1:1)
      const w=clamp(z/(axle*.45),0,1)*(1-T.MathUtils.smoothstep(p.getY(i),.40,.72))
      array[3*i+1]=w*(side?right:1-right)
    }
    return new T.BufferAttribute(array,3)
  })
  g.morphTargetsRelative=true
  g.morphAttributes.position=lift
  mesh.updateMorphTargets()
  return offsets=>{
    mesh.morphTargetInfluences[0]=offsets[front?0:2]
    mesh.morphTargetInfluences[1]=offsets[front?1:3]
  }
}

export async function createDefender(heightAt,scan) {
  const loader=new GLTFLoader()
  const model=await loader.loadAsync(asset+'defender/1997.glb')
  return rigDefender(model.scene,heightAt,scan)
}

export function rigDefender(scene,heightAt,scan) {
  const root=new T.Group()
  root.name='1997 Land Rover Defender 90'
  const brake={value:0}, reverse={value:0}
  const windows=tintedGlass()
  const springs=[],prepared=new Set()
  const hubs=wheelNodes.map((ids,i)=>{
    const hub=new T.Group(),spin=new T.Group()
    hub.name=['FL','FR','RL','RR'][i]
    hub.position.set((i%2-.5)*width,radius,(i<2?-.5:.5)*axle)
    hub.add(spin)
    root.add(hub)
    return {hub,spin,ids}
  })
  scene.updateMatrixWorld(true)
  let triangles=0
  scene.traverse(src=>{
    if(!src.isMesh)return
    const id=src.userData.sourceId
    const g=src.geometry.clone()
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(basis,src.matrixWorld))
    triangles+=g.index.count/3
    let m=src.material
    if(!prepared.has(m)){
      if(m.name==='BodyColour_Mat1')finishPaint(m,scan)
      if(m.name.startsWith('RAM_1500TRX'))dustTyre(m)
      if(/Rubber|Plastic|TyreCover/.test(m.name)){m.metalness=.065;m.roughness=.68}
      if(m.transmission>0){m.transmission=0;m.transmissionMap=null}
      if(m.transparent){m.depthWrite=false;m.forceSinglePass=true}
      prepared.add(m)
    }
    if(id===81||id===166)m=windows
    if(id===135||id===149||id===87)m=lens(m,id===135?'front':id===149?'rear':'centre',brake,reverse)
    const mesh=new T.Mesh(g,m)
    mesh.name=src.name
    mesh.castShadow=!m.transparent
    mesh.receiveShadow=true
    const wheel=hubs.find(w=>w.ids.includes(id))
    if(wheel){
      const p=wheel.hub.position
      g.translate(-p.x,-p.y,-p.z)
      // Brake calipers steer and travel with the hubs without spinning.
      const parent=id===wheel.ids[1]?wheel.hub:wheel.spin
      parent.add(mesh)
    }else{
      if(id>=55&&id<=59)springs.push(suspension(mesh,id>=58))
      root.add(mesh)
    }
  })
  if(triangles!==125008||hubs.some(w=>w.spin.children.length!==2)||springs.length!==4)
    throw Error('The supplied 1997 Defender did not match its suspension rig.')
  beams(root)
  const shadow=addContactShadow(root,heightAt)
  function update({dt,speed,steer,offsets,brake:pressure}){
    brake.value=pressure
    reverse.value=speed<-.15?1:0
    const tangent=Math.tan(steer)
    hubs.forEach(({hub,spin},i)=>{
      const forward=1-tangent*hub.position.x/axle
      const lateral=i<2?tangent:0
      hub.position.y=radius+offsets[i]
      hub.rotation.y=-Math.atan2(lateral,forward)
      spin.rotation.x=(spin.rotation.x-dt*speed/radius*Math.hypot(forward,lateral))%(2*Math.PI)
    })
    for(const spring of springs)spring(offsets)
    shadow(offsets)
  }
  return {root,update}
}
