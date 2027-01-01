import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Texture, Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'
import {driver,axle} from '../src/drive.js'
import {arrival} from '../src/destinations.js'
import {unpack} from '../src/decode.js'
import {surveyHeight} from '../src/landmark-terrain.js'
import {trails} from '../src/trails.js'

const data=unpack(inflateSync(readFileSync('public/land/landmark-survey.bin')),2049)
const height=(x,z)=>surveyHeight(data,x,z,-1)
const entry=arrival('squeeze')
const {sin,cos,min,max,abs}=Math
const dx=sin(entry.heading),dz=-cos(entry.heading)
const roads=trails()
roads.update(entry.x,entry.z)
const surface=(x,z)=>({track:roads.mask(x,z)})

async function mirrorTips(){
  const bytes=readFileSync('public/defender/1997.glb')
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NoTextureUpload',loadTexture:async()=>new Texture()}))
  const file=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const {root}=rigDefender(file.scene,height)
  root.updateMatrixWorld()
  const point=new Vector3(),left=new Vector3(),right=new Vector3()
  root.traverse(mesh=>{
    if(!mesh.isMesh)return
    const p=mesh.geometry.attributes.position
    for(let j=0;j<p.count;j++){
      point.fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld)
      if(point.x<left.x)left.copy(point)
      if(point.x>right.x)right.copy(point)
    }
  })
  assert.ok(abs(right.x-left.x-1.91666)<.001)
  return [left,right]
}

test('the surveyed slot admits the actual Defender and a 2.20 m envelope without steering',async t=>{
  const tips=await mirrorTips()
  // Retain the actual bumper heights and extend both sides to 1.10 m.
  // Sample at the sills, axles, mirrors and lower edges of both bumpers.
  const envelope=[]
  for(const side of [-1,1]){
    for(const z of [-axle/2,0,axle/2])envelope.push(new Vector3(1.10*side,.31,z))
    envelope.push(new Vector3(side*1.10,.55,-1.85),new Vector3(side*1.10,.51,1.85))
  }
  const world=new Vector3()
  let count=0,lowest=Infinity,mirror=Infinity,roll=0
  for(const way of ['east','west','reverse'])for(const offset of [-.15,0,.15])for(const throttle of [.42,1]){
    const along=way==='east'?0:28/dx
    const start={x:entry.x+dx*along-dz*offset,z:entry.z+dz*along+dx*offset,
      heading:entry.heading+(way==='west'?Math.PI:0)}
    const {state:s,step}=driver(start,height,surface,undefined,roads.pavement)
    const c={steer:0,brake:0,throttle:way==='reverse'?0:throttle,reverse:way==='reverse'?throttle:0}
    let crossed=false
    for(let i=0;i<120*11;i++){
      step(1/120,c)
      assert.ok(!s.bodyRotation && s.heading===start.heading)
      if(way==='east'?s.x>entry.x+28:s.x<entry.x){crossed=true;break}
      if(s.x<14247||s.x>14265)continue
      roll=max(roll,abs(s.roll))
      // Use the actual suspended pose. Vertical world-space offsets hide
      // excursions of a leaning mirror and the uphill bumper.
      const cp=cos(s.pitch),sp=sin(s.pitch),cr=cos(s.roll),sr=sin(s.roll)
      const ch=cos(s.heading),sh=sin(s.heading)
      const clearance=p=>{
        const u=p.x*cr-p.y*sr,v=p.x*sr+p.y*cr
        const w=v*sp+p.z*cp
        world.set(s.x+ch*u-sh*w,s.y+cp*v-sp*p.z,s.z+sh*u+ch*w)
        return world.y-height(world.x,world.z)
      }
      for(const tip of tips)mirror=min(mirror,clearance(tip))
      for(const point of envelope)lowest=min(lowest,clearance(point))
    }
    assert.ok(crossed,way+' '+offset+' m at '+throttle+' throttle stopped at '+s.x)
    count++
  }
  t.diagnostic(count+' crossings, minimum vertical clearance '+lowest.toFixed(3)+' m at 2.20 m width, '
    +mirror.toFixed(3)+' m at the actual mirror tips, peak body roll '+(roll*180/Math.PI).toFixed(1)+' degrees')
  assert.ok(lowest>.04 && lowest<.31)
  assert.ok(mirror>.85 && mirror<2)
  assert.ok(roll<.16)
})
