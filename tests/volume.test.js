import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {cliffVolume,readSection,joinSections} from '../src/cliff-volume.js'

const packed=id=>readFileSync(new URL('../public/land/cliffs/section'+id+'.bin',import.meta.url))
function read(id){
  const data=inflateSync(packed(id))
  return readSection(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),id)
}
const plane=176*36
function checkRow(section,page){
  const address=section.directory[page]
  if(!address)return null
  assert.ok(address<=section.count)
  const id=address-1
  const base=(Math.floor(id/784)*252*252+(Math.floor(id/28)%28)*252+id%28)*9*4
  return (x,y,z)=>{
    const k=base+(x+y*252+z*252*252)*4
    return section.data[k]+section.data[k+1]*256+section.data[k+2]*65536+section.data[k+3]*16777216
  }
}

test('survey strip boundaries share normals, confidence and signed offsets',()=>{
  let a=read(0),checks=0
  for(let id=1;id<9;id++){
    const b=read(id)
    for(let k=0;k<plane;k++){
      const lower=checkRow(a,63*plane+k),upper=checkRow(b,k)
      if(!lower&&!upper)continue
      for(let y=0;y<9;y++)for(let x=0;x<9;x++){
        const u=lower?lower(x,y,8):0x80808080,v=upper?upper(x,y,0):0x80808080
        assert.equal(u,v,'strip '+id+' at '+[k,x,y])
        checks++
      }
    }
    a=b
  }
  assert.ok(checks>10000)
})
test('the resident survey volume stays within WebGL 2 minimum dimensions',()=>{
  const a=read(5),b=read(6),joint=joinSections(a,b)
  assert.ok(joint.depth<=256)
  assert.equal(joint.directory.length,128*plane)
  assert.equal(joint.data.length,252*252*joint.depth*4)
  for(let k=0;k<a.directory.length;k++){
    assert.equal(joint.directory[k],a.directory[k])
    assert.equal(joint.directory[k+a.directory.length],b.directory[k]?b.directory[k]+a.layers*784:0)
  }
})

function stream(t,respond){
  const calls=[]
  t.mock.method(globalThis,'fetch',(url,options)=>{
    const id=Number(url.match(/section(\d+)\.bin$/)[1])
    calls.push([id,options?.cache])
    return respond(id)??new Response(packed(id))
  })
  const uniforms={}
  const update=cliffVolume(uniforms)
  const visit=(pair,dt=0)=>update(32573,-4608+512*(pair+1),dt)
  return {calls,uniforms,visit}
}

test('brief reversals at a survey edge reuse the volume and travel still seeks directly',async t=>{
  const {calls,uniforms,visit}=stream(t,()=>{})
  await visit(0)
  const first=uniforms.cliffVoxels.value
  for(const delta of [-7,1,-4,4,-2,8])await visit(.5+delta/512,.016)
  assert.equal(calls.length,2)
  assert.equal(uniforms.cliffVoxels.value,first)
  await visit(.5+13/512,.016)
  for(const delta of [-8,1,-5])await visit(.5+delta/512,.016)
  assert.equal(calls.length,3)
  assert.equal(uniforms.cliffZ.value,-4096)
  await visit(.5-1/512,0)
  assert.equal(uniforms.cliffZ.value,-4608)
})

test('a failed initial request retries only its missing section without driving away',async t=>{
  const warning=t.mock.method(console,'warn',()=>{})
  let fail=true
  const {calls,uniforms,visit}=stream(t,id=>{
    if(id===0&&fail)return new Response(null,{status:503})
  })
  await visit(0)
  assert.equal(uniforms.cliffVoxels.value,null)
  assert.equal(uniforms.surveyFade.value,0)
  fail=false
  await visit(0,.5)
  assert.equal(calls.length,2)
  await visit(0,.5)
  assert.deepEqual(calls,[[0,undefined],[1,undefined],[0,'reload']])
  assert.equal(warning.mock.callCount(),1)
  assert.equal(uniforms.cliffZ.value,-4608)
  assert.equal(uniforms.surveyFade.value,0)
  assert.ok(uniforms.cliffVoxels.value.isData3DTexture)
  await visit(0,.25)
  assert.ok(uniforms.surveyFade.value>0&&uniforms.surveyFade.value<1)
})

test('failed decode retains the previous textures and backs off before swapping',async t=>{
  t.mock.method(console,'warn',()=>{})
  let broken=true
  const {calls,uniforms,visit}=stream(t,id=>{
    if(id===2&&broken)return new Response(new Uint8Array([1,2,3]))
  })
  await visit(0)
  const previous=uniforms.cliffVoxels.value
  const index=uniforms.brickIndex.value
  let disposed=0
  for(const texture of [previous,index])texture.addEventListener('dispose',()=>disposed++)
  await visit(1,1)
  await visit(1,1)
  broken=false
  await visit(1,1)
  assert.equal(calls.length,4)
  assert.equal(disposed,0)
  assert.equal(uniforms.cliffVoxels.value,previous)
  assert.equal(uniforms.brickIndex.value,index)
  assert.equal(uniforms.cliffZ.value,-4608)
  await visit(1,1)
  assert.equal(disposed,2)
  assert.equal(uniforms.cliffZ.value,-4096)
  assert.equal(uniforms.surveyFade.value,1)
  assert.deepEqual(calls.map(([id])=>id),[0,1,2,2,2])
})

test('turning back while an adjacent pair loads cancels the stale swap',async t=>{
  let resolve
  const deferred=new Promise(done=>{resolve=done})
  const {calls,uniforms,visit}=stream(t,id=>id===2?deferred:null)
  await visit(0)
  const previous=uniforms.cliffVoxels.value
  const late=visit(1)
  await visit(1,.1)
  await visit(0,.1)
  resolve(new Response(packed(2)))
  await late
  assert.equal(uniforms.cliffVoxels.value,previous)
  assert.equal(uniforms.cliffZ.value,-4608)
  await visit(1)
  assert.equal(uniforms.cliffZ.value,-4096)
  assert.equal(calls.length,3)
})
