import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,MathUtils,Quaternion,Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'

const bytes=readFileSync(new URL('../public/defender/1997.glb',import.meta.url))
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const {root}=rigDefender(scene)
root.updateMatrixWorld(true)

const bounds=[]
root.traverse(m=>{if(m.isMesh)bounds.push([m,new Box3().setFromObject(m)])})
const ray=new Raycaster()
function cheek(hub,y,z=0){
  const tyre=hub.children[0].children[0]
  const side=Math.sign(hub.position.x)
  const origin=hub.position.clone().add(new Vector3(-side*.35,y,z))
  ray.set(origin,new Vector3(side,0,0))
  const [hit]=ray.intersectObject(tyre,false)
  const {a,b,c}=hit.face,colour=tyre.geometry.attributes.color
  const relief=hit.barycoord.dot(new Vector3(colour.getX(a),colour.getX(b),colour.getX(c)))
  return {point:hit.point,normal:hit.normal.transformDirection(tyre.matrixWorld),relief}
}

// Cosine-weighted samples in the actual surface hemisphere. A ray heading
// down without striking the vehicle reaches the wash on level ground.
function seesWash({point,normal}){
  const n=64,frame=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),normal)
  const origin=point.clone().addScaledVector(normal,.002)
  let clear=0
  for(let i=0;i<n;i++){
    const a=2.39996323*i,r=Math.sqrt((i+.5)/n)
    const d=new Vector3(r*Math.cos(a),Math.sqrt(1-r*r),r*Math.sin(a)).applyQuaternion(frame)
    if(d.y>=0)continue
    ray.set(origin,d)
    ray.far=-origin.y/d.y
    if(!bounds.some(([part,box])=>ray.ray.intersectsBox(box)&&ray.intersectObject(part,false).length))clear++
  }
  ray.far=Infinity
  return clear/n
}

test('the GLB bakes equal darkness onto inner tyre faces with very different access to the ground',t=>{
  const hub=root.getObjectByName('RL')
  const lower=cheek(hub,-.294),upper=cheek(hub,.294)
  const down=seesWash(lower),up=seesWash(upper)
  t.diagnostic('Lower and upper ground fractions '+down.toFixed(2)+' and '+up.toFixed(2))
  assert.ok(down>.42&&up<.19)
  assert.ok(Math.abs(lower.relief-upper.relief)<.01)
  assert.ok(lower.relief>.18&&lower.relief<.24)
  // The shoulder rolls toward the tread but still sees wash light.
  const shoulder=cheek(hub,-.270,.238)
  assert.ok(seesWash(shoulder)>.42)
  assert.ok(Math.abs(lower.relief-shoulder.relief)<.03)
})

test('only lower inner sidewalls relax the baked shadow, away from tread blocks and contact',()=>{
  const s=MathUtils.smoothstep
  const mask=(x,r,well=0,contact=0)=>(1-s(x,-.130,-.085))*(1-s(r,.354,.384))*(1-well)*(1-contact)
  for(const name of ['FL','FR','RL','RR']){
    const hub=root.getObjectByName(name)
    const {point,relief}=cheek(hub,-.294)
    const inward=(point.x-hub.position.x)*Math.sign(hub.position.x)
    assert.equal(mask(inward,.294),1)
    assert.equal(mask(-inward,.294),0)
    assert.equal(mask(inward,.354),1)
    assert.ok(mask(inward,.367)>.5&&mask(inward,.367)<.65)
    assert.equal(mask(inward,.384),0)
    assert.equal(mask(-inward,.354),0)
    assert.equal(mask(inward,.294,1),0)
    assert.equal(mask(inward,.294,0,1),0)
    const gain=1/Math.sqrt(Math.max(.16,relief))
    assert.ok(relief*gain>.40&&relief*gain<.50)
    const shader={...ShaderLib.physical,uniforms:{}}
    hub.children[0].children[0].material.onBeforeCompile(shader)
    const code=shader.fragmentShader
    assert.match(code,/washSide=.*axial\)\).*smoothstep\(\.354,\.384,r\)\)\s*\*\(1\.-wheelProfile\.z\)\*\(1\.-wheelProfile\.w\)/)
    assert.match(code,/inversesqrt\(max\(\.16,relief\)\),washSide/)
    assert.match(code,/access=mix\(access,1\.,washSide\);\s*float rubberAO=/)
  }
})
