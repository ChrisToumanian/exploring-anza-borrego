import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Matrix3,Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import sharp from 'sharp'
import {rigDefender} from '../src/defender.js'
import {droop,radius} from '../src/drive.js'

const glb=readFileSync(new URL('../public/defender/1997.glb',import.meta.url))
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const {scene,parser}=await loader.parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),'')
const {root,update}=rigDefender(scene)
const idle={dt:0,speed:0,brake:0,steer:0,offsets:[0,0,0,0]}
function prepare(material){
  const shader={...ShaderLib.physical,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('rear lamp masks select red and clear lenses in the original texture atlas',async()=>{
  const {materials,textures,images,bufferViews}=parser.json
  const lens=root.children.find(m=>m.material?.customProgramCacheKey()==='lamp-rear')
  const {uniforms}=prepare(lens.material)
  const {x,y,z,w}=uniforms.rearLenses.value
  const idx=materials.find(m=>m.name===lens.material.name).pbrMetallicRoughness.baseColorTexture.index
  const view=bufferViews[images[textures[idx].source].bufferView]
  const start=28+glb.readUInt32LE(12)+view.byteOffset
  const {data,info}=await sharp(glb.subarray(start,start+view.byteLength)).raw().toBuffer({resolveWithObject:true})
  function sample(u,v){
    const ray=new Raycaster(new Vector3(u,v,2.2),new Vector3(0,0,-1))
    const [hit]=ray.intersectObject(lens,false)
    if(!hit)return null
    const i=Math.floor((hit.uv.x%1)*info.width),j=Math.floor((hit.uv.y%1)*info.height)
    const k=(j*info.width+i)*info.channels
    return data.subarray(k,k+3)
  }
  for(const sign of [-1,1]){
    const [r,g,b]=sample(sign*x,y)
    assert.ok(r>160&&g<5&&b<5)
    const [red,green]=sample(sign*.649,y)
    assert.ok(red>150&&green>45,'amber indicator')
  }
  const clear=sample(z,w)
  assert.ok(Math.min(...clear)>185&&Math.max(...clear)-Math.min(...clear)<5)
  assert.equal(sample(-z,w),null)
  update({...idle,brake:.65})
  assert.equal(uniforms.brake.value,.65)
  assert.equal(uniforms.reverse.value,0)
  update({...idle,speed:-2})
  assert.equal(uniforms.reverse.value,1)
  assert.equal(uniforms.brake.value,0)
})

test('wheel lighting follows the moving contact area on both sides under steer and body roll',()=>{
  const wheels=['FL','FR','RL','RR'].map(name=>{
    const hub=root.getObjectByName(name)
    const [tyre,rim]=hub.children[0].children
    const rubber=prepare(tyre.material),metal=prepare(rim.material)
    assert.equal(rubber.uniforms.axleFrame,metal.uniforms.axleFrame)
    assert.equal(rubber.uniforms.axleOrigin.value,root.position)
    assert.match(metal.vertexShader,/position.x\*sign\(hub.x\)/)
    assert.match(rubber.fragmentShader,/rubberAO\*=1\.-.64\*wheelProfile.w/)
    return {hub,tyre,rim,frame:rubber.uniforms.axleFrame.value}
  })
  root.position.set(32694.45,135.65,-1219.42)
  root.rotation.set(.11,2.4386,-.16,'YXZ')
  function inspect({hub,tyre,rim,frame}){
    const hubPoint=new Vector3().setFromMatrixPosition(tyre.matrixWorld).sub(root.position).applyMatrix3(frame)
    assert.ok(hubPoint.distanceTo(hub.position)<1e-8)
    const side=Math.sign(hubPoint.x)
    const xs=rim.geometry.attributes.position
    let inside=0,outside=0
    for(let j=0;j<xs.count;j++){
      const x=xs.getX(j)*side
      if(x<-.12)inside++
      if(x>.12)outside++
    }
    assert.ok(inside>0&&outside>0)
    const p=tyre.geometry.attributes.position,point=new Vector3()
    const basis=new Matrix3().setFromMatrix4(tyre.matrixWorld).premultiply(frame)
    let bottom=Infinity,index
    for(let j=0;j<p.count;j++){
      point.fromBufferAttribute(p,j).applyMatrix3(basis)
      if(point.y<bottom){bottom=point.y;index=j}
    }
    assert.ok(Math.abs(bottom+radius)<.002)
    return {p,basis,index}
  }
  update({...idle,steer:.34,offsets:[.08,-droop,-.07,.025]})
  root.updateMatrixWorld(true)
  const contact=wheels.map(inspect)
  root.rotation.set(-.075,2.16,.065,'YXZ')
  update({...idle,dt:.1,speed:Math.PI*radius*10})
  root.updateMatrixWorld(true)
  for(const [i,wheel] of wheels.entries()){
    const {p,basis,index}=inspect(wheel)
    assert.notEqual(index,contact[i].index)
    const oldFoot=new Vector3().fromBufferAttribute(p,contact[i].index).applyMatrix3(basis)
    assert.ok(oldFoot.y>radius-.002,'old footprint should now be on top')
  }
})
