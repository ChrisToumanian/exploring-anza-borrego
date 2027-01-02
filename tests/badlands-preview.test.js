import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {PerspectiveCamera,Scene,Texture,Vector4} from 'three'
import {arrival} from '../src/destinations.js'
import {constrain} from '../src/boundary.js'
import {badlandsSites} from '../src/badlands-sites.js'
import {chase} from '../src/chase.js'
import {driver} from '../src/drive.js'
import {unpack} from '../src/decode.js'
import {createSoil} from '../src/soil.js'
import {duneField} from '../src/dunes.js'
import {trails} from '../src/trails.js'
import {drivingWindow,tileSize} from '../src/land-window.js'
import {selectSurvey,surveyHeight,surveyPage} from '../src/landmark-terrain.js'
import original from '../src/landmark-grids.json' with {type:'json'}
import badlands from '../src/badlands-grids.json' with {type:'json'}

const read=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const current='badlands-survey'
const survey=unpack(read(current),2049)
const tiles=new Map()
function terrain(x,z){
  const i=Math.floor(x/tileSize),j=Math.floor(z/tileSize),key=i+'_'+j
  if(!tiles.has(key)){
    const raw=read(key),n=Math.sqrt(raw.length/2)
    tiles.set(key,{n,data:unpack(raw,n)})
  }
  const {n,data}=tiles.get(key)
  const a=(x/tileSize-i)*(n-1),b=(z/tileSize-j)*(n-1)
  const u=Math.floor(a),v=Math.floor(b),t=a-u,r=b-v,k=u+v*n
  return (1-r)*((1-t)*data[k]+t*data[k+1])+r*((1-t)*data[k+n]+t*data[k+n+1])
}
const floor=(x,z)=>surveyHeight(survey,x,z,terrain(x,z),current)

test('all former and new 2×2 driving windows keep their inserts through the tile hysteresis band',()=>{
  // A live window can be held 12 m beyond its nominal halfway switch.
  // Its largest local cache reaches 528 m and can travel 80 m before refresh.
  const reach=tileSize/2+12+528+80
  const slot=new Vector4()
  for(const [page,grids] of [['landmark-survey',original],[current,badlands]]){
    for(const [i,[key,x0,z0,step]] of grids.entries()){
      const {x,z}=arrival(key)
      const choice=surveyPage(drivingWindow(x,tileSize),drivingWindow(z,tileSize))
      assert.equal(choice,page,key)
      selectSurvey(slot,x,z,choice)
      assert.deepEqual(slot.toArray(),[x0,z0,1/step,i],key)
      const span=1023*step
      for(let a=Math.ceil((x0-reach)/tileSize);a*tileSize<=x0+span+reach;a++){
        for(let b=Math.ceil((z0-reach)/tileSize);b*tileSize<=z0+span+reach;b++){
          assert.equal(surveyPage(a-1,b-1),page,key+' near '+a+','+b)
        }
      }
      if(page===current){
        assert.equal(surveyHeight(survey,x0,z,-99,page),-99)
        assert.equal(surveyHeight(survey,x,z0+span,-99,page),-99)
        assert.ok(Math.abs(surveyHeight(survey,x0+.001,z,-99,page)+99)<.01)
        assert.ok(Math.abs(surveyHeight(survey,x,z,-99,page)-floor(x,z))<.01)
      }
    }
  }
  // Drop-Off uses a normal survey page west of the smaller Slot insert.
  const {x,z}=arrival('drop')
  const page=surveyPage(drivingWindow(x,tileSize),drivingWindow(z,tileSize))
  assert.equal(page,current)
  selectSurvey(slot,x,z,page)
  assert.equal(slot.z,0)
  assert.equal(floor(x,z),terrain(x,z))
  assert.equal(surveyPage(0,0),undefined)
})

test('the five Badlands stops seat the vehicle and chase camera and allow driving away in either direction',t=>{
  const old=globalThis.document
  const ctx={fillRect(){},strokeRect(){},fillText(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const scene=new Scene(),sites=badlandsSites(scene,floor)
  const roads=trails(),dune=duneField(read('dunes'))
  sites.grain=new Texture()
  const soil=createSoil(floor,roads,undefined,dune.at)
  const surface=(x,z)=>({track:roads.mask(x,z)})
  const height=(x,z)=>Math.max(floor(x,z),sites.heightAt(x,z))
  const stone=(x,z)=>{
    const y=sites.rockAt(x,z)
    if(y===-Infinity)return y
    const rise=y-floor(x,z)
    return rise>0&&rise<=.52?y:-Infinity
  }
  for(const [key,expected] of [
    ['theslot',249.83],['hawk',192.25],['malpais',316.36],['drop',236.99],['calcite',342.17]
  ]){
    const pose=arrival(key),{x,z}=pose
    roads.update(x,z)
    sites(x,z)
    assert.equal(constrain(x,z).blocked,false)
    assert.deepEqual(sites.arrival(x,z),[x,z])
    assert.ok(Math.abs(floor(x,z)-expected)<.5,key+' altitude')
    assert.equal(scene.children.length,1)
    let faces=0
    scene.traverse(m=>{
      if(!m.isMesh)return
      const {position,normal}=m.geometry.attributes
      assert.ok(position.array.every(Number.isFinite))
      for(let i=0;i<normal.count;i++){
        assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.95)
      }
      faces+=m.geometry.index.count/3
    })
    assert.ok(faces>250 && faces<24000,key+' geometry')
    if(key==='theslot'){
      const a=23281.8,b=-21741.1
      assert.ok(sites.heightAt(a,b)>floor(a,b)+2.5)
      assert.equal(sites.rockAt(a,b),-Infinity,'roof cannot become a climbable stone')
      const safe=sites.arrival(a,b)
      assert.equal(sites.heightAt(...safe),-Infinity)
    }
    for(const sign of [-1,1]){
      const {state:s,step}=driver(pose,height,surface,soil,roads.pavement,stone)
      assert.ok(Math.abs(s.pitch)<.33 && Math.abs(s.roll)<.23,key+' starting grade')
      const cam=new PerspectiveCamera(54,16/9,.14,48000)
      chase(cam,s,height)(1/60,{yaw:0,pitch:0,zoom:0})
      const p=cam.position
      assert.ok(Math.hypot(p.x-x,p.z-z)>5 && p.y-height(p.x,p.z)>.6,key+' camera')
      const pedal={throttle:sign>0?.42:0,reverse:sign<0?.42:0,steer:0,brake:0}
      const calcite=key==='calcite'&&sign===1
      // Check the entire initial downhill leg at the mine. Heading into
      // the right-hand bank instead caused over 30 degrees of body roll.
      for(let i=0;i<(calcite?540:360);i++){
        const before=s.y
        step(1/120,pedal)
        assert.ok(!s.bodyRotation&&!s.airborne&&Math.abs(s.y-before)<.055,key+' wheel contact')
        if(calcite)assert.ok(Math.abs(s.roll)<.26,'Calcite Mine Road cross-slope')
      }
      const distance=Math.hypot(s.x-x,s.z-z)
      assert.ok(sign*s.speed>0&&distance>(calcite?24:2.5),key+' free travel')
    }
  }
  sites(0,0)
  assert.equal(scene.children.length,0)
  assert.equal(sites.heightAt(23281.8,-21741.1),-Infinity)
})

test('a temporarily unresolved Hawk bank has no phantom talus',()=>{
  const scene=new Scene(),sites=badlandsSites(scene,()=>0)
  const {x,z}=arrival('hawk')
  sites(x,z)
  assert.equal(sites.heightAt(x,z),-Infinity)
  assert.equal(sites.rockAt(24040,-21651),-Infinity)
  sites(0,0)
  assert.equal(scene.children.length,0)
})
