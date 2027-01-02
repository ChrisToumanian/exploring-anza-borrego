import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Scene} from 'three'
import {driver,axle,width} from '../src/drive.js'
import {arrival} from '../src/destinations.js'
import {trails} from '../src/trails.js'
import {ocotillo} from '../src/ocotillo.js'
import {unpack} from '../src/decode.js'
import {duneField} from '../src/dunes.js'
import {createSoil} from '../src/soil.js'

const start={x:32575,z:-1434,heading:0},dt=1/120
const dirt=()=>({track:0})
const pedal=dir=>({throttle:dir>0?1:0,reverse:dir<0?1:0,steer:0,brake:0})
const {abs,hypot,max,floor}=Math

test('a tyre rolls up a short rock lip but a taller block or rising face stops it',()=>{
  for(const dir of [-1,1])for(const kind of ['lip','block','ramp']){
    const height=(x,z)=>{
      const d=(start.z-z)*dir
      const edge=d-5
      const base=130+.23*d
      if(edge<0||edge>.4||abs(x-start.x-width/2)>.15)return base
      return base+(kind==='lip'?.27:kind==='block'?.34:.13+edge*1.85)
    }
    const {step,state:s}=driver(start,height,dirt)
    const command=pedal(dir)
    let compression=0
    for(let tick=0;tick<420;tick++){
      const {speed,pitch,roll}=s
      step(dt,command)
      if(kind==='lip'){
        assert.ok(abs(speed)-abs(s.speed)<.1)
        assert.ok(max(abs(s.pitch-pitch),abs(s.roll-roll))<.022)
        compression=max(compression,s.offsets[1],s.offsets[3])
      }
    }
    const distance=dir*(start.z-s.z)
    if(kind==='lip'){
      assert.ok(distance>15&&dir*s.speed>6&&compression>.1)
    }else{
      assert.ok(distance+axle/2<=5.05&&s.speed===0&&s.slip>.9)
    }
  }
})

test('fresh height data under the whole truck cannot masquerade as a wall',()=>{
  let added=0
  const {state:s,step}=driver(start,(_,z)=>130+.25*(start.z-z)+added,dirt)
  const original=driver(start,(_,z)=>130+.25*(start.z-z),dirt)
  const command=pedal(1)
  for(let i=0;i<72;i++)step(dt,command)
  const before=s.speed
  added=.14
  step(dt,command)
  assert.ok(s.speed>=before&&s.slip===0)
  for(let i=0;i<180;i++)step(dt,command)
  for(let i=0;i<253;i++)original.step(dt,command)
  assert.ok(abs(s.speed-original.state.speed)<1e-6&&abs(s.z-original.state.z)<1e-6)
})

test('rolling resistance cannot alternate the direction of drive at the climbing limit',()=>{
  for(const dir of [-1,1])for(const mode of ['auto','manual','low']){
    const grade=mode==='manual'?.63:.97
    const {state:s,step,shift}=driver(start,(_,z)=>131+grade*dir*(start.z-z),dirt,()=>.8)
    if(mode!=='auto')shift({manual:true,toggleRange:mode==='low'})
    const command=pedal(dir)
    for(let i=0;i<480;i++){
      step(dt,command)
      if(i>120)assert.equal(s.speed,0)
    }
    assert.equal(s.z,start.z)
    assert.ok(s.wheelSpeed*dir>0)
  }
})

test('a 15 cm ground correction at speed cannot launch the truck',()=>{
  for(const speed of [4.47,12,20,30]){
    let height=129
    const {state:s,step}=driver(start,()=>height,dirt)
    s.speed=speed
    const command={...pedal(1),throttle:.44}
    for(let i=0;i<360;i++){
      if(i===40)height+=.15
      step(dt,command)
      assert.ok(!s.airborne&&!s.bodyRotation&&s.verticalSpeed<1.6)
    }
    assert.ok(abs(s.y-height)<.005)
  }
})

function surveyedRocks(t,columns,row){
  // The route-centre run in paved-drive misses these real shoulder meshes.
  // Include the tile to the west for off-route soil and rock probes.
  const read=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
  const tiles=new Map(columns.map(col=>{
    const bytes=read(col+'_'+row),n=Math.sqrt(bytes.length/2)
    return [col,{n,data:unpack(bytes,n)}]
  }))
  const terrain=(x,z)=>{
    const col=floor(x/2048),{n,data}=tiles.get(col)
    const u=(x/2048-col)*(n-1),v=(z/2048-row)*(n-1)
    const a=floor(u),b=floor(v),s=u-a,r=v-b,i=b*n+a
    return (1-r)*(data[i]*(1-s)+data[i+1]*s)+r*(data[i+n]*(1-s)+data[i+n+1]*s)
  }
  // Only the location sign needs a drawing context when building the rock mesh.
  const previous=globalThis.document
  const ctx={fillRect(){},strokeRect(){},fillText(){}}
  globalThis.document={createElement(){return {getContext:()=>ctx}}}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const roads=trails(),dune=duneField(read('dunes'))
  const soil=createSoil(terrain,roads,undefined,dune.at)
  const support=ocotillo(new Scene(),terrain,roads.pavement)
  const surface=(x,z)=>({track:roads.mask(x,z)})
  const h=(x,z)=>max(terrain(x,z),support.rockAt(x,z))
  const stoneAt=(x,z)=>{
    const top=support.rockAt(x,z)
    if(top===-Infinity)return top
    const rise=top-terrain(x,z)
    return rise>0&&rise<=.52?top:-Infinity
  }
  return {terrain,roads,soil,support,surface,h,stoneAt}
}

test('Pumpkin Patch rounded stones support a rolling tyre in both directions',t=>{
  const {roads,soil,support,surface,h,stoneAt}=surveyedRocks(t,[17,18],-13)
  roads.update(36809,-26350)
  support(36809,-26350)
  for(const heading of [0,Math.PI]){
    const p={x:36773.1,z:heading?-26389.11:-26306.11,heading}
    const {step,state:s,shift}=driver(p,h,surface,soil,roads.pavement,stoneAt)
    shift({toggleRange:true})
    s.speed=3.2
    for(let i=0;i<4200&&abs(s.z-p.z)<83;i++){
      step(dt,{...pedal(1),throttle:Math.min(1,max(0,.34+(3.2-s.speed)*.7))})
      assert.ok(s.speed>1&&!s.airborne&&!s.bodyRotation)
    }
    assert.ok(abs(s.z-p.z)>=83)
  }
})

test('the two rocky right shoulders at Blowsand keep momentum at the first tyre strike',t=>{
  const {terrain,roads,soil,support,surface,h,stoneAt}=surveyedRocks(t,[13,14],-10)
  const command=pedal(1)
  for(const heading of [.479,.489]){
    const p={...arrival('blowsand'),heading}
    roads.update(p.x,p.z)
    support(p.x,p.z)
    const {step,state:s}=driver(p,h,surface,soil,roads.pavement,stoneAt)
    let distance=0,peak=0
    for(let i=0;i<120*32&&distance<136;i++){
      if(i%24===0)roads.update(s.x,s.z)
      const {speed,pitch,roll}=s
      step(dt,command)
      distance=hypot(s.x-p.x,s.z-p.z)
      assert.ok(!s.bodyRotation&&!s.airborne)
      assert.ok(speed-s.speed<.17)
      if(distance>126){
        assert.ok(s.speed>6)
        assert.ok(max(abs(s.pitch-pitch),abs(s.roll-roll))<.022)
        for(const side of [-width/2,width/2]){
          const x=s.x+Math.sin(heading)*axle/2+Math.cos(heading)*side
          const z=s.z-Math.cos(heading)*axle/2+Math.sin(heading)*side
          peak=max(peak,h(x,z)-terrain(x,z))
        }
      }
    }
    assert.ok(distance>=136&&peak>.22&&peak<.32)
    t.diagnostic(heading+' rad, '+(100*peak).toFixed(1)+' cm rock, '+s.speed.toFixed(2)+' m/s after crossing')
  }
})
