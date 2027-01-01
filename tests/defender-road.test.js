import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'
import sharp from 'sharp'

const bytes=readFileSync('public/defender/1997.glb')
const bin=bytes.subarray(28+bytes.readUInt32LE(12))
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async i=>{const t=new T.Texture(); t.name='tex'+i;return t}}))
const {scene,parser:{json}}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const ids=new Map()
scene.traverse(m=>{if(m.isMesh)ids.set(m.userData.sourceId,m.name)})
const {root,update}=rigDefender(scene)
root.updateMatrixWorld(true)
const piece=id=>root.getObjectByName(ids.get(id))
const atlas=async id=>{
 const i=json.materials.find(m=>m.name===piece(id).material.name).pbrMetallicRoughness.baseColorTexture.index
 const tex=json.textures[i],img=json.images[tex.source??tex.extensions.EXT_texture_webp.source],bv=json.bufferViews[img.bufferView]
 const {data,info}=await sharp(bin.subarray(bv.byteOffset,bv.byteOffset+bv.byteLength)).raw().toBuffer({resolveWithObject:true})
 const {width,height,channels}=info
 return uv=>{const idx=(Math.floor((uv.x%1+1)%1*width)+width*Math.floor((uv.y%1+1)%1*height))*channels;return Array.from(data.slice(idx,idx+3))}
}

// Albedo reference on the actual GLB vertices. Keep fine grain at its
// mean, excluding narrow sidewall ribs in the masks below. The existing
// well and footprint terms apply equally to the before and after samples.
const ss=T.MathUtils.smoothstep
const mix=(a,b,t)=>a+(b-a)*t
const earth=[.215,.148,.101]
function shade({x,r,arc,relief,map,y},newDust=true,powder=.5){
 const outside=ss(x,-.13,.11),shoulder=ss(r,.296,.358),belt=ss(r,.358,.382)
 const pad=ss(r+.0032*ss(Math.abs(x),.071,.116),.3854,.3892)*ss(arc,.57,.93)
 const recess=belt*(1-pad)
 const embossed=(1-shoulder)*outside*(1-ss(map[0],.009,.017))
 const access=mix(outside,1,.8*pad)
 const rolled=ss(x,.107,.118)*ss(r,.370,.382)*ss(arc,.44,.74)
 const pickup=Math.max(pad,.42*rolled)
 let coating=mix(.018+.067*powder,.065+.16*powder,shoulder)
 coating=mix(coating,mix(.024+.034*powder,.095+.21*powder,pad),belt)
 let retention=.43+.57*relief
 if(newDust){
   coating=mix(.038+.110*powder,.080+.189*powder,shoulder)
   coating=mix(coating,mix(.030+.040*powder,.145+.255*powder,pickup),belt)
   retention=mix(.43+.57*relief,.80+.20*relief,.52*pickup)
 }
 const deposit=coating*retention*(.67+.33*access)*(1-.73*embossed)
 const well=ss(.392+y,.37,.75),foot=1-ss(.392+y,.004,.098)
 const ao=mix(.46,1,relief)*mix(.58,1,access)*(1-.22*recess)*(1-mix(.55,.28,outside)*well)*(1-.64*foot)
 const albedo=map.map((c,i)=>mix(.93*c,earth[i],deposit))
 return {deposit,pad,rolled,ao,albedo,embossed,yLight:.2126*albedo[0]+.7152*albedo[1]+.0722*albedo[2]}
}

const tex=await atlas(27)
const rows=[]
for(const id of [6,13,20,27]){
 const m=piece(id),g=m.geometry.attributes
 const xSign=Math.sign(m.parent.parent.position.x)
 for(let i=0;i<g.position.count;i++){
  const x=g.position.getX(i)*xSign,y=g.position.getY(i),z=g.position.getZ(i)
  const r=Math.hypot(y,z),arc=(y*g.normal.getY(i)+z*g.normal.getZ(i))/r
  const relief=g.color.getX(i)
  const rgb=tex(new T.Vector2(g.uv.getX(i),g.uv.getY(i)))
  const map=new T.Color(...rgb.map(c=>c/255)).convertSRGBToLinear().toArray()
  const row={id,x,y,r,arc,relief,map}
  const next=shade(row),prev=shade(row,false)
  rows.push({...row,next,prev})
 }
}
const med=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
const masks={
 exposed:a=>a.x>.13&&a.r>.25&&a.r<.296&&a.map[0]>.017,
 lettering:a=>a.x>.13&&a.r>.25&&a.r<.296&&a.map[0]<.011,
 shoulder:a=>a.x>.125&&a.r>.328&&a.r<.359,
 raised:a=>a.next.pad>.90,
 inward:a=>a.next.pad>.90&&a.x<-.05,
 outer:a=>a.next.pad>.90&&a.x>.06,
 rolled:a=>a.next.rolled>.28&&a.next.pad<.07,
 channel:a=>a.next.pad<.05&&a.r>.38&&a.arc<.40,
 top:a=>a.next.pad>.90&&a.y>.345,
 foot:a=>a.next.pad>.90&&a.y<-.35
}

// A warm, dim reference with a small neutral specular component and
// the exposure and toe of the scene's ACES curve, evaluated on Y.
function sunset({albedo,ao}){
 const e=[.46,.34,.27]
 const input=albedo.map((v,i)=>(v*e[i]+.0027)*ao*1.04/.6)
 const v=.2126*input[0]+.7152*input[1]+.0722*input[2]
 const y=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081)
 return 255*new T.Color().setScalar(Math.max(0,y)).convertLinearToSRGB().r
}

test('the four original tyres reuse their existing atlas and procedural dust sample',()=>{
 for(const id of [6,13,20,27]){
  const m=piece(id).material
  const shader={...T.ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(shader)
  assert.ok(m.map && m.normalMap && m.vertexColors)
  const src=shader.fragmentShader
  assert.equal(src.match(/textureGrad\(rubberGrain/g)?.length,2)
  assert.match(src,/float pickup=max\(pad,.42\*rolled\)/)
  assert.match(src,/coating=mix\(.038\+.110\*powder,.080\+.189\*powder,shoulder\)/)
  assert.match(src,/\.030\+\.040\*powder,\.145\+\.255\*powder,pickup/)
  assert.match(src,/retention=mix\(.43\+.57\*relief,.80\+.20\*relief,.52\*pickup\)/)
  assert.match(src,/rubberAO\*=1\.-.64\*wheelProfile.w/)
 }
})

test('road pickup reaches the lug ends, keeps bevels and channels distinct and preserves lettering',t=>{
 const results={}
 for(const [name,mask] of Object.entries(masks)){
  const group=rows.filter(mask)
  for(const id of [6,13,20,27])assert.ok(group.some(row=>row.id===id))
  const before=med(group.map(row=>row.prev.yLight))
  const after=med(group.map(row=>row.next.yLight))
  results[name]=after
  if(name==='raised'||name==='exposed'){
   assert.ok(after/before>1.18 && after/before<1.36)
   t.diagnostic(name+' linear diffuse reflectance '+before.toFixed(4)+' to '+after.toFixed(4))
  }
  if(name==='channel')assert.ok(after/before<1.08)
 }
 assert.ok(results.lettering<.55*results.exposed)
 assert.ok(results.raised>2*results.channel)
 assert.ok(results.channel<results.rolled && results.rolled<results.raised)
 assert.ok(results.inward>.75*results.outer && results.inward<results.outer)
})

test('the sunset reference brightens the exposed rubber while keeping the well and footprint shaded',()=>{
 const levels={}
 for(const [name,mask] of Object.entries(masks)){
  const group=rows.filter(mask)
  const old=med(group.map(row=>sunset(row.prev)))
  const next=med(group.map(row=>sunset(row.next)))
  assert.ok(next-old>=0 && next-old<6)
  if(name==='exposed'||name==='raised')assert.ok(next-old>2)
  levels[name]=next
 }
 assert.ok(levels.foot<levels.top && levels.top<levels.outer)
 assert.ok(levels.channel<levels.rolled && levels.rolled<levels.outer)
})
