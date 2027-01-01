import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Scene,Vector3,PerspectiveCamera} from 'three'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {footingScore} from '../src/recovery.js'
import {trails} from '../src/trails.js'
import {createSoil} from '../src/soil.js'
import {bridgeRails} from '../src/bridge-rails.js'
import {roadFurniture} from '../src/roadside.js'
import {decks,deckLevel,preserveWashes,thickness} from '../src/openings.js'
import {gradeHighways} from '../src/grades.js'
import {unpack} from '../src/decode.js'

// Keep only one full tile and its previous single-surface grade in memory.
let last,data,graded
function floorAt(x,z,original=false){
  const i=Math.floor(x/2048),j=Math.floor(z/2048),id=i+'_'+j
  if(id!==last){
    data=unpack(inflateSync(readFileSync(new URL('../public/land/'+id+'.bin',import.meta.url))),2049)
    const restore=preserveWashes(id,data,2049)
    gradeHighways(id,data,2049)
    graded=data.slice()
    restore?.()
    last=id
  }
  x-=i*2048;z-=j*2048
  const h=original?graded:data
  const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b,q=a+2049*b
  return (1-v)*((1-u)*h[q]+u*h[q+1])+v*((1-u)*h[q+2049]+u*h[q+2050])
}
const roads=trails(),scene=new Scene()
const rails=bridgeRails(scene,floorAt,roads.pavement)
const ground=(x,z)=>Math.max(floorAt(x,z),rails.heightAt(x,z))
const soil=createSoil(floorAt,roads)
const surface=(x,z)=>({track:roads.mask(x,z)})
const point=(p,s,d)=>[p.x+s*p.dx-d*p.dz,p.z+s*p.dz+d*p.dx]
const crossing=(p,d,offset=0)=>point(p,p.at+p.skew*d+offset,d)
const heading=(p,sign)=>Math.atan2(sign*(-p.dz+p.skew*p.dx),-sign*(p.dx+p.skew*p.dz))

test('eight independently suspended bridge surfaces retain the grade, crown and tyre mask',()=>{
  assert.equal(decks.length,8)
  const posts=roadFurniture().filter(p=>p.kind==='post')
  const vec=new Vector3()
  rails.attach(null)
  for(const p of decks){
    roads.update(p.x,p.z)
    rails(p.x,p.z,true)
    const mesh=scene.getObjectByName('Deck '+p.structure)
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    assert.ok(mesh.geometry.index.count/3<5000)
    const {normal,position}=mesh.geometry.attributes
    for(let i=0;i<normal.count;i++){
      assert.ok(Math.abs(vec.fromBufferAttribute(normal,i).length()-1)<1e-5)
      assert.ok(Number.isFinite(vec.fromBufferAttribute(position,i).length()))
    }
    for(const item of posts){
      const a=item.x-p.x,b=item.z-p.z,s=a*p.dx+b*p.dz
      if(s>=0&&s<=p.len)assert.ok(Math.abs(b*p.dx-a*p.dz)>9)
    }
    for(let s=-.25;s<p.len+.5;s+=.5)for(const d of [-5,-3.8,-1.5,-.5,0,.5,1.5,3.8,5]){
      const [x,z]=point(p,s,d)
      assert.ok(Math.abs(ground(x,z)-floorAt(x,z,true))<.006,p.structure)
      if(Math.abs(d)<=1.5){
        assert.equal(rails.pavement(x,z),1)
        assert.equal(soil(x,z),0)
      }
    }
    const [x,z]=crossing(p,0)
    const level=deckLevel(p,p.at,0),free=level-floorAt(x,z)-thickness
    assert.ok(p.silver?free<2:free>3.1)
    // Keep open earth on the lower terrain while retaining the deck mask.
    const pixel=(x,corner)=>Math.floor((x-Math.floor((corner+448)/384)*384+768)/.75)
    const offset=2*(2048**2+pixel(x,roads.origin.x)+2048*pixel(z,roads.origin.y))
    assert.deepEqual([...roads.texture.image.data.subarray(offset,offset+2)],[255,128])
    assert.equal(roads.pavement(x,z),1)
    assert.ok(rails.wallDistance(x,level-.2,z)<0)
  }
  rails(32575,-1430)
  assert.equal(scene.children.length,0)
})

const controls={steer:0,brake:0,reverse:0,throttle:1,looking:true,pitch:0,yaw:0,zoom:0}
test('drive both directions through both carriageways, with Silver Sands blocked before the low opening',()=>{
  const camera=new PerspectiveCamera(54,1.65,.14,48000)
  for(const p of decks.filter(p=>p.structure.endsWith('L'))){
    for(const sign of [-1,1])for(const speed of [0,16]){
      const [x,z]=crossing(p,sign>0?-42:22,speed?.8:-.8)
      roads.update(x,z)
      rails.attach(null)
      const sim=driver({x,z,heading:heading(p,sign)},ground,surface,soil,rails.pavement)
      const s=sim.state
      rails.attach(s)
      const follow=chase(camera,s,ground,rails.wallDistance)
      s.speed=s.wheelSpeed=speed
      let distance=0
      for(let i=0;i<12*120;i++){
        sim.step(1/120,controls)
        if(i%3===0){
          follow(1/40,controls)
          const eye=camera.position
          assert.ok(rails.wallDistance(eye.x,eye.y,eye.z)>.278)
          assert.equal(rails.pavement(s.x,s.z),0)
          assert.ok(!s.tumbling)
        }
        distance=Math.hypot(s.x-x,s.z-z)
        if(distance>60)break
      }
      if(p.silver){
        assert.ok(distance>3&&distance<16)
        assert.ok(Math.abs(s.speed)<.03)
      }else assert.ok(distance>60,p.structure)
    }
  }
})

test('underpass camera, pier collision and recovery work even when a bridge is outside the render set',()=>{
  const camera=new PerspectiveCamera(54,1.65,.14,48000)
  for(const p of decks.filter(p=>!p.silver)){
    const [x,z]=crossing(p,0),y=floorAt(x,z)
    const s={x,z,y,heading:heading(p,1),speed:0,pitch:0,roll:0}
    rails.attach(s)
    assert.equal(ground(x,z),y)
    assert.equal(rails.pavement(x,z),0)
    assert.ok(Number.isFinite(footingScore(s,ground,rails.wallDistance)),p.structure)
    for(const a of p.supports){
      const [u,v]=point(p,a,0)
      assert.ok(ground(u,v)>y+2)
      assert.ok(rails.wallDistance(u,y+1.5,v)<0)
    }
    for(const pitch of [-1.4,.274,1.29])for(const distance of [4.25,15]){
      for(let i=0;i<8;i++){
        s.view={pitch,distance,look:i*Math.PI/4}
        chase(camera,s,ground,rails.wallDistance)(1/60,controls)
        const eye=camera.position
        assert.ok(rails.wallDistance(eye.x,eye.y,eye.z)>.278)
      }
    }
  }
})

test('a map reset from a wash selects the top surface. Every deck carries the moving Defender',()=>{
  for(const p of decks){
    const [x,z]=crossing(p,0)
    roads.update(x,z)
    const sim=driver({x,z,heading:heading(p,1)},ground,surface,soil,rails.pavement)
    const s=sim.state
    s.y=floorAt(x,z)
    rails.attach(s)
    assert.equal(rails.pavement(x,z),0)
    sim.reset(rails.arrival({x,z,heading:Math.atan2(p.dx,-p.dz)}))
    rails.attach(s)
    assert.ok(Math.abs(s.y-deckLevel(p,p.at,0))<.04,p.structure)
    assert.equal(rails.pavement(x,z),1)
    const [a,b]=point(p,-9,1.65)
    sim.reset({x:a,z:b,heading:s.heading})
    s.speed=s.wheelSpeed=19
    for(let i=0;i<1000&&Math.hypot(s.x-a,s.z-b)<p.len+16;i++){
      sim.step(1/120,controls)
      assert.ok(!s.tumbling&&!s.airborne)
      assert.ok(Math.abs(s.y-ground(s.x,s.z))<.04)
      assert.equal(rails.pavement(s.x,s.z),1)
    }
    assert.ok(Math.hypot(s.x-a,s.z-b)>p.len+15)
  }
})

test('map clicks preserve clear mouths and lane centres while resolving impossible overlaps with the bridge',()=>{
  const ordinary={x:32575,z:-1430,heading:1}
  assert.equal(rails.arrival(ordinary),ordinary)
  for(const p of decks){
    roads.update(p.x,p.z)
    const sim=driver({x:p.x,z:p.z,heading:1},ground,surface,soil,rails.pavement)
    for(const d of [-7,-6,-5.2,-1.6,1.6,5.2,6,7])for(const rotation of [0,Math.PI/4,Math.PI/2,Math.PI]){
      const [x,z]=crossing(p,d)
      const pose={x,z,heading:Math.atan2(p.dx,-p.dz)+rotation}
      const requestedDeck=Math.abs(d)<5.7
      // Deliberately choose an old state that would put us on the wrong level.
      rails.attach({y:requestedDeck?-100:300})
      const next=rails.arrival(pose)
      if(Math.abs(d)<2||!p.silver&&!requestedDeck)assert.equal(next,pose)
      if(Math.abs(d)===5.2)assert.notEqual(next,pose)
      assert.ok(Math.hypot(next.x-x,next.z-z)<2.65)
      const s=sim.reset(next)
      rails.attach(s)
      const target=requestedDeck?floorAt(s.x,s.z,true):floorAt(s.x,s.z)
      assert.ok(Math.abs(s.y-target)<.20,p.structure+' offset '+d)
      assert.ok(rails.wallDistance(s.x,s.y+1.36,s.z)>.28)
      for(let j=0;j<24;j++)sim.step(1/120,{...controls,throttle:0})
      assert.ok(!s.tumbling)
    }
  }
})
