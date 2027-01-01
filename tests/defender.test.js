import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Texture,Box3,WebGLCoordinateSystem,ShaderLib} from 'three'
import {rigDefender} from '../src/defender.js'
import {paints} from '../src/customization.js'
import {mountReflections} from '../src/reflection.js'
import {driver,axle,width,radius} from '../src/drive.js'

async function loadDefender(){
  const data=readFileSync(new URL('../public/defender/1997.glb',import.meta.url))
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  return loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
}

test('supplied exterior, smoke glass, lamps and individually suspended hubs',async()=>{
  const file=await loadDefender()
  assert.ok(file.parser.json.asset.extras.source.endsWith('8896fdfcb98542d290c04f198766e61c'))
  assert.equal(file.parser.json.meshes.length,110)
  assert.ok(!file.parser.json.nodes.some(n=>/driver|interior|seatbelt/i.test(n.name)))
  assert.ok(!file.parser.json.nodes.some(n=>[78,79].includes(n.extras?.sourceId)))
  const {root,update}=rigDefender(file.scene,()=>0)
  const meshes=root.children.filter(m=>m.isMesh)
  const glass=meshes.filter(m=>m.material.name==='Smoke glass')
  assert.equal(glass.length,2)
  assert.ok(glass.every(m=>!m.material.transparent&&m.material.depthWrite))
  assert.equal(meshes.find(m=>m.material.name==='BodyColour_Mat1').material.color.getHex(),0x456554)
  assert.equal(root.children.filter(m=>m.isSpotLight&&m.intensity>0&&m.target.position.z<-10).length,2)
  const hubs=['FL','FR','RL','RR'].map(name=>root.getObjectByName(name))
  hubs.forEach((h,i)=>{
    assert.equal(h.position.z,(i<2?-.5:.5)*axle)
    assert.equal(h.position.x,(i%2-.5)*width)
    assert.ok(Math.abs(new Box3().setFromObject(h).min.y)<.004)
  })
  const offsets=[.04,.12,-.14,-.08]
  update({dt:1/60,speed:6,brake:0,steer:.26,offsets})
  hubs.forEach((h,i)=>{
    assert.equal(h.position.y,radius+offsets[i])
    assert.ok(h.children[0].rotation.x<0)
    assert.equal(h.children[1].rotation.x,0)
  })
  assert.ok(hubs[1].rotation.y<hubs[0].rotation.y&&hubs[0].rotation.y<0)
  assert.equal(Math.abs(hubs[2].rotation.y),0)
  for(const m of meshes.filter(m=>m.morphTargetInfluences)){
    const front=m.name.includes('SuspensionFront')
    assert.deepEqual(m.morphTargetInfluences,front?offsets.slice(0,2):offsets.slice(2))
  }
})

test('six paint finishes change only the body and matching bonnet reflection, with badges hidden',async()=>{
  const {scene}=await loadDefender()
  const {root,setPaint}=rigDefender(scene)
  const parts=new Map(),materials=new Map()
  scene.traverse(o=>{
    if(o.isMesh)parts.set(o.userData.sourceId,root.getObjectByName(o.name))
  })
  for(const id of [142,150,161])assert.equal(parts.get(id).visible,false)
  for(const id of [176,188,77])assert.equal(parts.get(id).visible,true)
  root.traverse(o=>{
    if(o.material?.color)materials.set(o.material,[o.material.color.getHex(),o.material.metalness,o.material.roughness])
  })
  const shader={...ShaderLib.physical,uniforms:{}}
  parts.get(163).material.onBeforeCompile(shader)
  assert.equal(Object.keys(paints).length,6)
  for(const [finish,color] of [...Object.entries(paints),['Unknown',paints.Green]]){
    setPaint(finish)
    assert.equal(shader.uniforms.bonnetColor.value.getHex(),color)
    for(const [m,initial] of materials){
      if(m.name==='BodyColour_Mat1'){
        assert.equal(m.color.getHex(),color)
        assert.equal(m.metalness,finish==='Silver'?.33:0)
      }else assert.deepEqual([m.color.getHex(),m.metalness,m.roughness],initial,m.name)
    }
  }
})

test('all four tyres and rims spin uphill during rollback without lighting the reverse lamps',async()=>{
  const {scene}=await loadDefender()
  const {root,update}=rigDefender(scene)
  const start={x:32701.074,z:-1309.953,heading:0}
  const {step,state:s}=driver(start,(_,z)=>130+(start.z-z)*1.3,()=>({track:0}))
  const lamp=root.children.find(m=>m.material?.name==='TaillightsGlass_Mat1').material
  const shader={...ShaderLib.physical,uniforms:{}}
  lamp.onBeforeCompile(shader)
  const {reverse,brake}=shader.uniforms
  const hubs=['FL','FR','RL','RR'].map(name=>root.getObjectByName(name))
  const dt=1/120
  function run(throttle,reverse,brake,ticks){
    for(let i=0;i<ticks;i++)step(dt,{throttle,reverse,brake,steer:0})
    const angles=hubs.map(h=>h.children[0].rotation.x)
    update({...s,dt})
    hubs.forEach((hub,i)=>{
      const [spin,caliper]=hub.children
      assert.equal(spin.children.length,2)
      assert.ok(Math.abs(spin.rotation.x-angles[i]+s.wheelSpeed*dt/radius)<1e-8)
      assert.equal(caliper.rotation.x,0)
    })
  }
  run(1,0,0,360)
  assert.ok(s.speed<-.15 && s.wheelSpeed>4)
  assert.equal(reverse.value,0)
  run(0,0,1,120)
  assert.equal(s.wheelSpeed,0)
  assert.equal(brake.value,1)
  run(0,1,0,120)
  assert.ok(s.wheelSpeed<0)
  assert.equal(reverse.value,1)
  assert.equal(brake.value,0)
})

test('glass, body, mirrors and rims share only completed reflection captures',async()=>{
  const {scene}=await loadDefender()
  const {root}=rigDefender(scene)
  const materials=new Map(),meshes=[]
  root.traverse(m=>{
    if(!m.isMesh)return
    materials.set(m.material.name,m.material)
    meshes.push(m)
  })
  const glass=materials.get('Smoke glass').uniforms.surroundings
  const bindings=['BodyColour_Mat1','DefenderMirror_Mat1','wheelWheel_Customisable_A_Mat1']
    .map(name=>materials.get(name).userData.probe)
  const original={},passes=[]
  let target=original,face
  const renderer={
    coordinateSystem:WebGLCoordinateSystem,shadowMap:{autoUpdate:true},
    getRenderTarget:()=>target,
    setRenderTarget(t,i){target=t;face=i},
    render(){
      assert.ok(meshes.every(m=>!m.visible))
      assert.equal(this.shadowMap.autoUpdate,false)
      assert.notEqual(target.texture,glass.value)
      assert.equal(target.texture.generateMipmaps,face===5)
      passes.push(face)
    }
  }
  meshes[0].visible=false
  const visibility=meshes.map(mesh=>mesh.visible)
  const reflect=mountReflections(renderer,scene,root)
  function frame(){
    reflect()
    assert.equal(renderer.shadowMap.autoUpdate,true)
    assert.equal(target,original)
    assert.deepEqual(meshes.map(mesh=>mesh.visible),visibility)
    assert.ok(glass.value?.isCubeTexture)
    for(const binding of bindings)assert.equal(binding.value,glass.value)
  }
  for(let k=0;k<5;k++){
    reflect()
    assert.equal(reflect.initialized(),false)
  }
  frame()
  const first=glass.value
  assert.deepEqual(passes,[0,1,2,3,4,5])
  for(let i=0;i<16;i++)frame()
  assert.equal(passes.length,6)
  root.position.x+=5
  for(let i=0;i<24 && passes.length<12;i++){
    frame()
    if(passes.length<12)assert.equal(glass.value,first)
  }
  assert.deepEqual(passes.slice(6),[0,1,2,3,4,5])
  assert.notEqual(glass.value,first)
})
