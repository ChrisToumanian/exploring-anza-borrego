import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {unpack} from '../src/decode.js'
import {gorgeHeight,gorgeSide,primeGorge} from '../src/gorge.js'
import {buildFold,collisionHeight} from '../src/fold.js'
import {site,startAtFold,east,north,columns,rows} from '../src/fold-data.js'
import {DataArrayTexture,PerspectiveCamera} from 'three'
import {chase} from '../src/chase.js'
import {driver} from '../src/drive.js'
import {contains,boundary} from '../src/boundary.js'
import roads from '../src/roads.json' with {type:'json'}

const root=new URL('../public/land/',import.meta.url)
const read=name=>readFileSync(new URL(name,root))
const tiles=JSON.parse(read('index.json'))
const size=2048
const coverage=new Map(tiles.map(([x,z,k])=>[x+'_'+z,k]))
const cache=new Map()
const high=new Float32Array(3*gorgeSide*gorgeSide)
for(let layer=0;layer<3;layer++)high.set(unpack(inflateSync(read('gorge'+layer+'.bin')),gorgeSide),layer*gorgeSide*gorgeSide)
test('early floor edits cannot omit the two northern Fish Creek strips on first upload',()=>{
  const map=primeGorge(new DataArrayTexture(high,gorgeSide,gorgeSide,3))
  map.addLayerUpdate(2) // a cached shelf finished before the first draw
  assert.deepEqual([...map.layerUpdates],[0,1,2])
  for(const z of [-3264,-3072.5,-3072,-1614,-1536.5,-1536,-1431]){
    const layer=Math.floor((z+4608)/1536)
    const y=map.layerUpdates.has(layer)?gorgeHeight(map.image.data,32573,z,0):0
    assert.ok(y>100,'missing elevation at '+z)
    assert.equal(y,gorgeHeight(high,32573,z,0))
  }
  map.clearLayerUpdates() // Three clears this after the first transfer
  map.addLayerUpdate(2)
  assert.deepEqual([...map.layerUpdates],[2])
})
function heightAt(x,z) {
  const i=Math.floor(x/size), j=Math.floor(z/size), id=i+'_'+j
  const k=coverage.get(id)
  assert.ok(k,'Missing '+id)
  const n=size/k+1
  if(!cache.has(id))cache.set(id,unpack(inflateSync(read(id+'.bin')),n))
  const data=cache.get(id)
  const u=(x-i*size)/k, v=(z-j*size)/k
  const a=Math.floor(u), b=Math.floor(v), idx=a+b*n
  const base=(data[idx]*(1-u+a)+data[idx+1]*(u-a))*(1-v+b)+(data[idx+n]*(1-u+a)+data[idx+n+1]*(u-a))*(v-b)
  return gorgeHeight(high,x,z,base)
}

test('half-metre gorge survey has continuous joins and a smooth return to the base grid',()=>{
  for(let layer=1;layer<3;layer++){
    const start=layer*gorgeSide*gorgeSide
    assert.deepEqual(high.subarray(start-gorgeSide,start),high.subarray(start,start+gorgeSide))
  }
  for(const v of high)if(!Number.isFinite(v)||v<85||v>505)assert.fail('Bad OPR elevation '+v)
  for(const [x,z] of [[31872,-2400],[33408,-800],[32005,0],[32888,-4608]]){
    assert.equal(gorgeHeight(high,x,z,199.5),199.5)
    assert.ok(Math.abs(heightAt(x+.001,z+.001)-heightAt(x-.001,z-.001))<.1)
  }
})
const packedFold=read('../materials/anticline.bin')
const {geometry,wallDistance,contact}=buildFold(packedFold.buffer.slice(packedFold.byteOffset,packedFold.byteOffset+packedFold.byteLength))
const collision=collisionHeight(heightAt,contact)
test('the projected rock is continuous and the camera samples the same wall',()=>{
  const p=geometry.attributes.position
  let largest=0
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
    if(i%columns)largest=Math.max(largest,Math.abs(x-p.getX(i-1)))
    if(i>=columns)largest=Math.max(largest,Math.abs(x-p.getX(i-columns)))
    if(i%53===0&&i%columns>1&&i%columns<columns-2&&i>columns*2&&i<columns*(rows-2))
      assert.ok(Math.abs(wallDistance(site.x+x*east+z*north,site.y+y,site.z+z*east-x*north))<.001)
  }
  assert.ok(largest<.65,'largest adjacent depth difference '+largest)
})
test('a reverse approach to the reconstructed wall stops with the camera off the face',()=>{
  const start={x:site.x+7*east,z:site.z-7*north,heading:Math.atan2(east,north)}
  const {step,state:s}=driver(start,collision,()=>({track:0}))
  const camera=new PerspectiveCamera()
  const follow=chase(camera,s,heightAt,wallDistance)
  const input={steer:0,brake:0,throttle:0,reverse:1,yaw:0,pitch:0,zoom:0}
  let prev
  for(let i=0;i<600;i++){
    step(1/120,input)
    follow(1/120,input)
    const {x,y,z}=camera.position
    assert.ok(wallDistance(x,y,z)>.27)
    assert.ok(y>heightAt(x,z)+.58)
    if(prev)assert.ok(Math.abs(prev-y)<.3,'camera moved vertically '+(prev-y))
    prev=y
  }
  assert.ok(Math.abs(s.speed)<.1&&s.slip>.5)
  assert.ok(Math.abs(s.pitch)<.15)
})
test('the new start is on the wash beside the steep western fold and can drive forward',()=>{
  const start=startAtFold
  const {step,state}=driver(start,collision,()=>({track:1}))
  assert.ok(state.y>130&&state.y<132&&contains(state.x,state.z))
  assert.ok(heightAt(32562,-1438)>state.y+20)
  assert.ok(Math.abs(state.roll)<.1&&Math.abs(state.pitch)<.1)
  // Include the first R380 shift before measuring the departure.
  for(let i=0;i<252;i++)step(1/120,{throttle:1,steer:0,reverse:0,brake:0})
  assert.ok(state.speed>9&&state.z>start.z+8)
})
test('coverage includes the whole boundary and matching orthophotos',()=>{
  for(const [x,z] of boundary)
    assert.ok(coverage.has(Math.floor(x/size)+'_'+Math.floor(z/size)))
  for(const [i,j] of tiles){
    const id=i+'_'+j
    assert.ok(read(id+'.bin').length>1024)
    assert.equal(read(id+'.webp').toString('ascii',8,12),'WEBP')
  }
})

test('?check=jump launches from the Fish Creek bank and lands under full throttle',()=>{
  const start={x:33081.8,z:-4307.48,heading:2.042}
  // This approach leaves the wash almost perpendicular to its centerline.
  const surface=(x,z)=>({track:Math.max(0,Math.min(1,3.45-Math.hypot(x-start.x,z-start.z)))})
  const {state:s,step}=driver(start,heightAt,surface)
  const pedal={throttle:1,reverse:0,brake:0,steer:0}
  let launch,peak=0,flight=0,impact=0
  for(let i=0;i<7*120;i++){
    step(1/120,pedal)
    if(s.airborne){
      launch??={...s}
      peak=Math.max(peak,s.clearance)
      flight=Math.max(flight,s.airTime)
    }
    impact=Math.max(impact,s.landing)
  }
  assert.ok(launch && launch.verticalSpeed>3)
  assert.ok(Math.hypot(launch.x-33126,launch.z+4285)<3)
  assert.ok(peak>1 && flight>1 && impact>.4)
  assert.ok(!s.airborne && s.landing===0 && s.speed>12)
})

test('?check=climb crawls up the surveyed bank, spins at the limit and reverses out',()=>{
  const start={x:32701.074,z:-1309.953,heading:-2.092507}
  // The approach and the steep bank are both off the mapped driving lines.
  const {state:s,step}=driver(start,heightAt,()=>({track:0}))
  const forward={throttle:1,reverse:0,brake:0,steer:0}
  const initial=s.y
  let crawlTicks=0
  for(let tick=0;tick<1200;tick++){
    step(1/120,forward)
    if(s.grade>.8 && s.speed>.3 && s.speed<2 && s.slip>.4) crawlTicks++
    assert.ok(!s.airborne && s.brake===0)
  }
  assert.ok(crawlTicks>3*120)
  assert.ok(Math.hypot(s.x-32691.83,s.z+1304.64)<1)
  assert.ok(s.y-initial>6 && s.y-initial<8)
  assert.ok(Math.abs(s.speed)<.1 && s.slip>.8 && s.wheelSpeed>5)
  for(let tick=0;tick<60;tick++)step(1/120,{...forward,throttle:0,brake:1})
  const highPoint=s.y
  assert.equal(s.wheelSpeed,0)
  for(let tick=0;tick<360;tick++)step(1/120,{...forward,throttle:0,reverse:1})
  assert.ok(s.y<highPoint-3 && s.speed<-2 && s.speed>-4)
  assert.equal(s.slip,0)
})

test('drive the real Fish Creek Wash route through the gorge to the trailhead',()=>{
  const route=roads.find(r=>r.name==='Fish Creek Wash').points.slice(545,696).reverse()
  const sim=driver({x:route[0][0],z:route[0][1],heading:-2.635},collision,()=>({track:1}))
  const s=sim.state
  assert.ok(s.y>75&&s.y<145)
  let index=1
  let worst=0
  // Test-only pursuit controller. Take corners at scouting speed.
  for(let tick=0; tick<120*650;tick++){
    let [x,z]=route[index]
    const [px,pz]=route[index-1]
    const len=Math.hypot(x-px,z-pz)
    const along=((s.x-px)*(x-px)+(s.z-pz)*(z-pz))/len
    const cross=Math.abs((s.x-px)*(z-pz)-(s.z-pz)*(x-px))/len
    worst=Math.max(worst,cross)
    if(along>len-2.5) {
      if(index===route.length-1)break
      index++
      continue
    }
    const look=Math.min(1,(along+7)/len)
    x=px+(x-px)*look
    z=pz+(z-pz)*look
    const yaw=Math.atan2(x-s.x,s.z-z)-s.heading
    const steer=Math.max(-1,Math.min(1,Math.sin(yaw)*1.85))
    const throttle=Math.max(0,Math.min(1,(9-s.speed)*.33))
    sim.step(1/120,{steer,throttle,reverse:0,brake:0})
    if(tick%120===0)assert.ok(contains(s.x,s.z))
  }
  assert.ok(Math.hypot(s.x-32349.15,s.z+893.52)<5,'stopped at point '+index+' '+s.x+','+s.z+' max deviation '+worst)
  assert.ok(worst<10)
})
