import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'

async function exterior(){
  const bytes=readFileSync('public/defender/1997.glb')
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const {root}=rigDefender(scene)
  root.updateMatrixWorld(true)
  const names=new Map()
  scene.traverse(m=>{if(m.isMesh)names.set(m.userData.sourceId,m.name)})
  return {root,piece:id=>root.getObjectByName(names.get(id))}
}

test('the sill closes the sightline while preserving both original door edges and a recess',async()=>{
  const {root,piece}=await exterior()
  const sill=root.getObjectByName('Rear sill return')
  assert.equal(sill.material,piece(144).material)
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1))
  for(const x of [-.446,.03,.443]){
    const hit=y=>{
      ray.ray.origin.set(x,y,3)
      return ray.intersectObject(root,true)[0]
    }
    const bottom=hit(.751),lip=hit(.759),slot=hit(.766),door=hit(.770)
    assert.equal(bottom.object.name,piece(144).name)
    assert.ok([piece(61),piece(73)].includes(door.object))
    for(const h of [hit(.755),lip,slot])assert.equal(h.object.name,sill.name)
    assert.ok(lip.point.z<Math.min(bottom.point.z,door.point.z))
    assert.ok(lip.point.z-slot.point.z>.003&&door.point.z-slot.point.z<.015)
  }
})

test('the spare, rear lenses and satin trim receive the moving reflection without losing their maps',async()=>{
  const {piece}=await exterior()
  for(const id of [77,149,190]){
    const m=piece(id).material
    const shader={...ShaderLib.physical,uniforms:{}}
    m.onBeforeCompile(shader)
    assert.ok(m.userData.probe)
    assert.equal(shader.uniforms.surroundings,m.userData.probe)
    assert.equal(shader.fragmentShader.split('uniform samplerCube surroundings').length,2)
    assert.ok(m.specularIntensity>.7&&m.specularIntensity<=1)
    if(id!==190)assert.ok(m.map&&m.normalMap)
  }
  for(const id of [81,166]){
    const m=piece(id).material
    assert.ok(m.depthWrite&&!m.transparent&&m.uniforms.surroundingsDepth)
  }
})
