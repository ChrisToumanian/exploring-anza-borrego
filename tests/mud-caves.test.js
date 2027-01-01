import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {decodeMudCaves,mudCaves} from '../src/mud-caves.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {arrival} from '../src/destinations.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
const asset=read('public/land/mud-caves.bin')
const bytes=inflateSync(asset)
const raw=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
const blocks=decodeMudCaves(raw)
const side=2049
const original=unpack(inflateSync(read('public/land/12_3.bin')),side)
const scene=new Scene(),mud=mudCaves(scene,{},()=>raw)
const page=original.slice()
await mud.prepare(12,3,page)
function sample(data,x,z){
  const i=Math.floor(x),j=Math.floor(z),k=(j-6144)*side+i-24576
  const u=x-i,v=z-j
  return (1-v)*(data[k]*(1-u)+data[k+1]*u)+v*(data[k+side]*(1-u)+data[k+side+1]*u)
}
const height=(x,z)=>Math.max(sample(page,x,z),mud.heightAt(x,z))

test('Arroyo Tapiado fits one optional pack and rejects malformed shells',()=>{
  assert.ok(asset.length<525000)
  assert.equal(blocks.length,3)
  assert.ok(blocks.reduce((sum,b)=>sum+b.geo.index.count/3,0)<=58000)
  assert.throws(()=>decodeMudCaves(raw.slice(0,-4)))
  const bad=raw.slice()
  new DataView(bad).setUint16(bad.byteLength-2,65535,true)
  assert.throws(()=>decodeMudCaves(bad),/face/)
})

test('no excavation on failure, no duplicate shells or double excavation on re-entry',async t=>{
  const local=new Scene()
  const warn=t.mock.method(console,'warn',()=>{})
  let calls=0
  const bank=mudCaves(local,{},()=>++calls===1?raw.slice(0,-2):raw)
  const data=original.slice()
  await bank.prepare(12,2,data)
  assert.equal(calls,0)
  await bank.prepare(12,3,data)
  assert.equal(warn.mock.callCount(),1)
  assert.equal(local.children.length,0)
  assert.deepEqual(data,original)
  await Promise.all([bank.prepare(12,3,data),bank.prepare(12,3,data)])
  assert.deepEqual(data,page)
  bank.update(25261,6481)
  const mesh=local.getObjectByName('Plunge Pool Cave')
  const full=mesh.geometry
  assert.ok(mesh.visible)
  bank.setQuality(0)
  assert.ok(mesh.geometry.index.count<full.index.count/4)
  bank.update(32500,-1400)
  assert.ok(local.children.every(m=>!m.visible))
  const fresh=original.slice()
  await bank.prepare(12,3,fresh)
  bank.setQuality(3)
  bank.update(25261,6481)
  assert.deepEqual(fresh,page)
  assert.equal(calls,2)
  assert.ok(mesh.visible&&mesh.geometry===full)
  assert.equal(local.children.length,3)
})

// Survey axes through the three mouths. The upper ray must meet the
// outer face, the lower one the dark return several metres behind it.
const views=[
  [[25255,271.65,6490],[25262,270.04,6480]],
  [[25632,265.6,6662],[25620,265,6681]],
  [[25820,262.3,6780],[25808,262.4,6783]]
]
for(const level of ['geo','small'])test(level+' has three recessed, closed and sheltered mouths',()=>{
  for(const [i,b] of blocks.entries()){
    const [eye,aim]=views[i],geo=b[level]
    const mesh=new Mesh(geo,new MeshBasicMaterial())
    const origin=new Vector3(...eye),direction=new Vector3(...aim).sub(origin).normalize()
    origin.sub(new Vector3(b.x,0,b.z))
    const ray=new Raycaster(origin,direction,0,40)
    function hit(){
      const a=ray.intersectObject(mesh)[0]
      assert.ok(a,b.name+' must have a solid return')
      const sky=[a.face.a,a.face.b,a.face.c].map(k=>geo.attributes.exposure.getX(k))
      return {range:a.distance,sky:a.barycoord.dot(new Vector3(...sky))}
    }
    const back=hit()
    for(let t=.1;t<back.range-.08;t+=.12){
      const p=ray.ray.at(t,new Vector3())
      assert.ok(sample(page,p.x+b.x,p.z+b.z)<p.y,b.name+' backing should be hidden')
    }
    ray.ray.origin.y+=3
    const lip=hit()
    assert.ok(back.range-lip.range>2.7&&back.range-lip.range<7,b.name)
    assert.ok(back.sky<.14&&lip.sky>.40,b.name)
  }
})

test('outer edges meet the backing surface below grade at both resolutions',()=>{
  for(const b of blocks)for(const geo of [b.geo,b.small]){
    const edges=new Map(),ix=geo.index.array,p=geo.attributes.position
    for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
      const a=ix[i+j],c=ix[i+(j+1)%3]
      const key=Math.min(a,c)*65536+Math.max(a,c)
      edges.set(key,(edges.get(key)??0)+1)
    }
    for(const [key,count] of edges){
      assert.ok(count<=2,'non-manifold edge in '+b.name)
      if(count!==1)continue
      const u=new Vector3().fromBufferAttribute(p,Math.floor(key/65536))
      const v=new Vector3().fromBufferAttribute(p,key%65536)
      for(const f of [0,.25,.5,.75,1]){
        const q=u.clone().lerp(v,f)
        assert.ok(sample(page,q.x+b.x,q.z+b.z)-q.y>.39,b.name+' skirt is exposed')
      }
    }
  }
})

test('real Arroyo Tapiado road stays intact and the Jeep can reverse off the lip',()=>{
  const route=JSON.parse(read('src/roads.json')).find(r=>r.name==='Arroyo Tapiado').points
  let stations=0
  for(let k=1;k<route.length;k++){
    const [x,z]=route[k-1],[u,v]=route[k]
    if(x<25150||x>25900)continue
    const d=Math.hypot(u-x,v-z),dx=(u-x)/d,dz=(v-z)/d
    for(let t=0;t<d;t+=.5){
      stations++
      for(const a of [-3,-1.5,0,1.5,3]){
        const px=x+t*dx-a*dz,pz=z+t*dz+a*dx
        assert.equal(height(px,pz),sample(original,px,pz))
      }
    }
  }
  assert.ok(stations>1300)
  const start={x:25261,z:6486,heading:.157}
  const {state:s,step}=driver(start,height,()=>({track:1}))
  for(let i=0;i<480;i++)step(1/120,{throttle:.45,steer:0,brake:0,reverse:0})
  assert.ok(s.z>6482.5&&s.z<6484.5&&Math.abs(s.speed)<.1)
  assert.ok(mud.heightAt(25262,6480)>s.y+2)
  for(let i=0;i<180;i++)step(1/120,{throttle:0,steer:0,brake:0,reverse:1})
  assert.ok(s.z>6487&&s.speed< -2)
})

test('each map stop gives the chase camera a sight line and the Jeep room to move',()=>{
  const targets=[
    ['mud',25261.8,269.79,6480.8],
    ['chasm',25620,265.05,6681],
    ['careys',25809,262.64,6783.15]
  ]
  for(const [i,[id,x,y,z]] of targets.entries()){
    const start=arrival(id),b=blocks[i]
    const {state:s,reset,step}=driver(start,height,()=>({track:0}))
    const camera=new PerspectiveCamera(55,1.69,.12,300)
    chase(camera,s,height,mud.wallDistance)(1/120,{yaw:0,pitch:0,zoom:0})
    camera.updateMatrixWorld()
    const eye=camera.position,aim=new Vector3(x,y,z),uv=aim.clone().project(camera)
    assert.ok(Math.abs(uv.x)<.78&&Math.abs(uv.y)<.78,id+' is out of frame')
    assert.ok(mud.wallDistance(eye.x,eye.y,eye.z)>.27,id+' camera intersects clay')
    const origin=eye.clone().sub(new Vector3(b.x,0,b.z))
    const ray=new Raycaster(origin,aim.clone().sub(eye).normalize())
    const hit=ray.intersectObject(new Mesh(b.geo,new MeshBasicMaterial()))[0]
    assert.ok(hit&&hit.distance>eye.distanceTo(aim)+.6,id+' opening is obstructed')
    for(const reverse of [0,1]){
      reset(start)
      for(let t=0;t<225;t++)step(1/120,{throttle:reverse?0:.6,steer:0,brake:0,reverse})
      assert.ok(Math.hypot(s.x-start.x,s.z-start.z)>1,id+' parking spot is blocked')
    }
  }
})
