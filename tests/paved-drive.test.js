import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {driver} from '../src/drive.js'
import {arrival} from '../src/destinations.js'
import {duneField} from '../src/dunes.js'
import {clarkBed} from '../src/playa.js'
import {inspectionStart} from '../src/inspection.js'
import {trails} from '../src/trails.js'
import paths from '../src/dirt-paths.js'
import {createSoil} from '../src/soil.js'
import {unpack} from '../src/decode.js'
import {constrain} from '../src/boundary.js'
import {mph} from '../src/powertrain.js'

const file=name=>readFileSync(new URL('../public/land/'+name,import.meta.url))
const index=new Map(JSON.parse(file('index.json')).map(([i,j,h])=>[i+'_'+j,h]))
const pages=new Map()
function ground(x,z){
  const i=Math.floor(x/2048),j=Math.floor(z/2048),name=i+'_'+j,h=index.get(name)
  const n=2048/h+1
  if(!pages.has(name)){
    assert.ok(h,'missing elevation data in '+name)
    pages.set(name,unpack(inflateSync(file(name+'.bin')),n))
  }
  const data=pages.get(name),u=(x-i*2048)/h,v=(z-j*2048)/h
  const a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b,k=b*n+a
  return (1-t)*(data[k]*(1-s)+data[k+1]*s)+t*(data[k+n]*(1-s)+data[k+n+1]*s)
}

test('at 10 mph the surveyed dirt routes keep all 224 traversals moving without takeoff or rollover',()=>{
  const roads=trails(),dune=duneField(inflateSync(file('dunes.bin')))
  const surface=(x,z)=>({track:roads.mask(x,z)})
  const soil=createSoil(ground,roads,undefined,dune.at)
  const target=10*.44704
  for(const name of ['Hapaha Flat Road','Fonts Point Wash','Quarry Road','Fish Creek Wash',
    'Shell Reef Expressway','Arroyo Tapiado','Buttes Pass Road']){
    const path=paths.find(t=>t.name===name).points
    // Sample both directions along the surveyed segments, away from turns.
    const legs=path.slice(1).map((end,i)=>[path[i],end]).filter(([[a,b],[c,d]])=>Math.hypot(c-a,d-b)>20)
    assert.ok(legs.length>=16,name)
    for(let i=0;i<16;i++){
      const leg=legs[Math.floor((i+.5)*legs.length/16)]
      for(const dir of [0,1]){
        const [a,b]=leg[dir],[c,d]=leg[1-dir]
        const length=Math.hypot(c-a,d-b),distance=Math.min(46,length-3)
        const x=a+(c-a)/length,z=b+(d-b)/length,heading=Math.atan2(c-a,b-d)
        roads.update(x,z)
        const {state:s,step}=driver({x,z,heading},ground,surface,soil,roads.pavement)
        s.speed=target
        const label=name+' at '+x+', '+z
        for(let tick=0;tick<60*distance&&Math.hypot(s.x-x,s.z-z)<distance;tick++){
          const throttle=Math.min(1,Math.max(0,.27+(target-s.speed)*1.7))
          const brake=Math.min(1,Math.max(0,s.speed-target-.1))
          step(1/120,{steer:0,throttle,brake,reverse:0})
          assert.ok(!s.airborne&&!s.bodyRotation&&s.speed>1,label)
        }
        assert.ok(Math.hypot(s.x-x,s.z-z)>=distance,label)
      }
    }
    pages.clear()
  }
})

test('10 mph through the first Arroyo Tapiado bank in both directions',()=>{
  const {max,min,hypot,atan2,sin}=Math
  const roads=trails(),soil=createSoil(ground,roads,undefined,duneField(inflateSync(file('dunes.bin'))).at)
  const surface=(x,z)=>({track:roads.mask(x,z)})
  const route=paths.find(r=>r.name==='Arroyo Tapiado').points
  const from=route.findIndex(([x,z])=>x===21457.96&&z===1277.34)
  const to=route.findIndex(([x,z])=>x===21490.06&&z===1306.32)
  assert.ok(from>0&&to>from)
  const line=route.slice(from,to+1),target=10*.44704
  // Aim 4.5 m ahead on the same line used by the map and trail mask.
  // The old southbound line stopped at x 21489.20, z 1286.81.
  for(const path of [line,line.toReversed()]){
    const at=[0]
    for(let i=1;i<path.length;i++)at.push(at[i-1]+hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
    function point(d){
      let i=1
      while(i<path.length-1&&at[i]<d)i++
      const [x,z]=path[i-1],u=(d-at[i-1])/(at[i]-at[i-1])
      return [x+u*(path[i][0]-x),z+u*(path[i][1]-z)]
    }
    const [x,z]=path[0],[a,b]=point(4)
    roads.update(x,z)
    const {state:s,step}=driver({x,z,heading:atan2(a-x,z-b)},ground,surface,soil,roads.pavement)
    s.speed=target
    let d=0,command
    for(let tick=0;tick<2400&&d<at.at(-1)-3;tick++){
      if(tick%4===0){
        const [u,v]=point(d),[p,q]=point(d+1)
        d+=max(-.15,min(.4,(s.x-u)*(p-u)+(s.z-v)*(q-v)))
        const [f,g]=point(d+4.5)
        const steer=max(-1,min(1,2.05*sin(atan2(f-s.x,s.z-g)-s.heading)))
        command={steer,throttle:min(1,max(0,.27+(target-s.speed)*1.7)),brake:max(0,s.speed-target-.1),reverse:0}
      }
      step(1/120,command)
      d+=s.speed/120
      assert.ok(!s.airborne&&!s.bodyRotation&&s.speed>4,'bank contact at '+[s.x,s.z])
    }
    assert.ok(hypot(s.x-path.at(-1)[0],s.z-path.at(-1)[1])<4)
  }
})

test('Split Mountain Road covers 1.4 km through five gears on the surveyed grade',t=>{
  const start=inspectionStart('pavement'),roads=trails()
  const surface=(x,z)=>({track:roads.mask(x,z)})
  roads.update(start.x,start.z)
  const {state:s,step}=driver(start,ground,surface,createSoil(ground,roads),roads.pavement)
  const run={steer:0,throttle:1,brake:0,reverse:0}
  const gears=[s.gear]
  let timeTo60,travel=0,distance=0,fastest=0
  for(let tick=1;tick<=120*65;tick++){
    if(tick%4===0)roads.update(s.x,s.z)
    step(1/120,run)
    if(gears.at(-1)!==s.gear)gears.push(s.gear)
    travel+=s.speed/120
    distance=Math.hypot(s.x-start.x,s.z-start.z)
    assert.ok(!constrain(s.x,s.z,3).blocked&&!s.airborne)
    assert.equal(roads.pavement(s.x,s.z),1)
    if(!timeTo60&&s.speed>=60*.44704)timeTo60=tick/120
    fastest=Math.max(s.speed,fastest)
    if([600,1200,1776,2400,3600,4800].includes(tick))
      t.diagnostic(`${tick/120} s  ${mph(s.speed)} mph  ${distance.toFixed(1)} m  grid ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`)
    if(distance>=1400)break
  }
  t.diagnostic(`60 mph in ${timeTo60?.toFixed(2)} s, peak ${(fastest/.44704).toFixed(2)} mph, travel ${travel.toFixed(2)} m over ${distance.toFixed(2)} m`)
  assert.deepEqual(gears,[1,2,3,4,5])
  assert.ok(distance>=1400&&travel>=distance&&travel-distance<.8)
  assert.ok(Math.abs(timeTo60-13.50)<.25)
  assert.ok(Math.abs(fastest/.44704-85.71)<.5)
})

test('the 128 m Blowsand climb loses speed against the same surveyed drive without sand',t=>{
  const start=arrival('blowsand'),roads=trails()
  const surface=(x,z)=>({track:roads.mask(x,z)})
  const dune=duneField(inflateSync(file('dunes.bin')))
  const sand=createSoil(ground,roads,clarkBed(file('clark.bin')),dune.at)
  const command={steer:0,throttle:1,brake:0,reverse:0}
  function run(soil,low){
    roads.update(start.x,start.z)
    const {state:s,step,shift}=driver(start,ground,surface,soil,roads.pavement)
    if(low)shift({manual:true,toggleRange:true})
    const y=s.y
    let depth=0,slip=0,soft=0,enter=0,slowest=Infinity
    for(let tick=1;tick<=120*40;tick++){
      if(tick%20===0)roads.update(s.x,s.z)
      step(1/120,command)
      assert.ok(!s.airborne&&!s.bodyRotation&&s.heading===start.heading)
      depth=Math.max(depth,...s.sink)
      slip=Math.max(slip,s.slip)
      soft+=s.softness
      const distance=Math.hypot(s.x-start.x,s.z-start.z)
      if(distance<62)enter=s.speed
      if(distance>=62&&distance<80)slowest=Math.min(slowest,s.speed)
      if(distance>98||distance<60)assert.ok(s.sink.every(v=>v<=.055))
      // The left tyres graze a second drift. The right pair stays clear.
      if(distance>=85&&distance<=95)assert.ok(s.sink[1]<=.055&&s.sink[3]<=.055)
      if(distance>=128){
        assert.ok(s.y-y>25&&s.y-y<28)
        const time=tick/120,mean=soft/tick
        t.diagnostic(time.toFixed(2)+' s, '+(s.y-y).toFixed(2)+' m rise, '
          +(depth*1000).toFixed(1)+' mm sink, mean softness '+mean.toFixed(3))
        return {time,depth,slip,mean,speed:s.speed,enter,slowest}
      }
    }
    assert.fail('Blowsand drive stopped short of the summit')
  }
  // Same ordinary softness with and without the extra thickness field.
  const ordinary=(x,z)=>sand(x,z)
  const firm=run(undefined,false),auto=run(ordinary,false),low=run(ordinary,true)
  assert.ok(Math.abs(firm.time-12.43)<.4&&firm.depth===0)
  assert.ok(auto.time>firm.time+2&&Math.abs(auto.time-15.37)<.8)
  assert.ok(auto.depth>.035&&auto.depth<=.055&&auto.mean>.68)
  assert.ok(auto.speed<firm.speed-2)
  assert.ok(Math.abs(low.time-32.38)<1&&low.slip<auto.slip&&low.speed>3.6)
  const deep=run(sand,false),crawl=run(sand,true)
  assert.ok(deep.time>auto.time+.5&&deep.time<19&&deep.depth>.115&&deep.depth<=.161)
  assert.ok(crawl.time>low.time+.5&&crawl.time<38&&crawl.depth>.15&&crawl.depth<=.161)
  for(const pass of [deep,crawl]){
    assert.ok(pass.slowest>1&&pass.slowest<pass.enter*.7)
    assert.ok(pass.speed>pass.slowest*1.5)
  }
})

test('a stopped Defender can restart in the deep Blowsand pocket in either range',t=>{
  const origin=arrival('blowsand'),roads=trails(),heading=origin.heading
  const start={x:origin.x+Math.sin(heading)*69,z:origin.z-Math.cos(heading)*69,heading}
  const surface=(x,z)=>({track:roads.mask(x,z)})
  roads.update(start.x,start.z)
  const dune=duneField(inflateSync(file('dunes.bin')))
  const sand=createSoil(ground,roads,clarkBed(file('clark.bin')),dune.at)
  const command={steer:0,throttle:1,brake:0,reverse:0}
  function restart(low){
    const {state:s,step,shift}=driver(start,ground,surface,sand,roads.pavement)
    if(low)shift({manual:true,toggleRange:true})
    for(let tick=0;tick<360;tick++)step(1/120,{...command,throttle:0})
    assert.ok(s.grade>.19&&s.grade<.27&&s.speed===0)
    assert.ok(s.sink.every(v=>v>.13&&v<=.161))
    let slip=0
    for(let tick=1;tick<=120*15;tick++){
      step(1/120,command)
      assert.ok(!s.airborne&&!s.bodyRotation&&s.speed>=0)
      slip=Math.max(slip,s.slip)
      if(Math.hypot(s.x-start.x,s.z-start.z)>=16){
        assert.ok(s.sink.every(v=>v<.055))
        t.diagnostic((low?'Low first':'Automatic high')+' starts 69 m into climb, 16 m in '
          +(tick/120).toFixed(2)+' s, peak slip '+slip.toFixed(3))
        return {time:tick/120,slip}
      }
    }
    assert.fail('could not crawl out of the drift')
  }
  const high=restart(false),low=restart(true)
  assert.ok(low.time<high.time-1&&low.slip<high.slip-.08)
})
