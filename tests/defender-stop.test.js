import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {AdditiveBlending,FrontSide,Mesh,Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'

const bytes=readFileSync('public/defender/1997.glb')
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const {root,update}=rigDefender(scene)
const supplied=new Map()
scene.traverse(m=>{if(m.isMesh)supplied.set(m.userData.sourceId,m)})
const lamp=root.getObjectByName(supplied.get(87).name)
const pane=root.getObjectByName(supplied.get(81).name)
function prepare(m){
  const s={...ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(s)
  return s
}

test('the high brake lens adds only transmitted light, sharing the service brake with the outer lamps',()=>{
  const m=lamp.material,source=supplied.get(87).material
  assert.equal(m.map,source.map)
  assert.equal(m.normalMap,source.normalMap)
  assert.equal(m.side,FrontSide)
  assert.equal(m.blending,AdditiveBlending)
  assert.ok(m.transparent&&m.depthTest&&!m.depthWrite&&!m.premultipliedAlpha)
  assert.ok(!pane.material.transparent&&pane.material.depthWrite)
  const high=prepare(m)
  const outer=prepare(root.getObjectByName(supplied.get(149).name).material)
  assert.equal(high.uniforms.brake,outer.uniforms.brake)
  assert.match(high.fragmentShader,/diffuseColor\.a\*=brake/)
  assert.match(high.fragmentShader,/passGlass=pow\(vec3\(\.42,\.55,\.59\)/)
  for(const brake of [0,.38,1,0]){
    update({dt:0,speed:-1,steer:0,offsets:[0,0,0,0],brake})
    assert.equal(high.uniforms.brake.value,brake)
    assert.equal(outer.uniforms.reverse.value,1)
  }
})

test('the original high-stop face sits behind the glass and only its rendered depth clears the pane',()=>{
  const program=prepare(lamp.material)
  const offset=Number(program.vertexShader.match(/transformed\.z\+=([.\d]+)/)[1])
  assert.ok(offset>.0023&&offset<.004)
  const projected=new Mesh(lamp.geometry.clone().translate(0,0,offset),lamp.material)
  const ray=new Raycaster()
  for(const eye of [new Vector3(0,3.64,8.81),new Vector3(3.2,1.35,2.8),new Vector3(-8.5,2.2,7.6)]){
    for(const x of [-.072,0,.072])for(const y of [1.772,1.79,1.811]){
      const point=new Vector3(x,y,1.816706)
      ray.set(eye,point.clone().sub(eye).normalize())
      const original=ray.intersectObjects([lamp,pane],false)
      assert.equal(original[0].object,pane)
      assert.ok(original.some(hit=>hit.object===lamp))
      point.z+=offset
      ray.set(eye,point.sub(eye).normalize())
      const visible=ray.intersectObjects([projected,pane],false)
      assert.equal(visible[0].object,projected)
      assert.equal(visible[1].object,pane)
      assert.ok(visible[1].distance-visible[0].distance>.00075)
    }
  }
  projected.geometry.dispose()
})
