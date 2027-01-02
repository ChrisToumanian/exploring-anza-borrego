import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {wake} from '../src/wake.js'
import {axle,width} from '../src/drive.js'

function run(pavement,ground=()=>131){
  const scene=new Scene()
  const update=wake(scene,ground,pavement)
  const s={x:0,z:0,heading:0,speed:6,softness:1}
  const tracks=scene.getObjectByName('Tire impressions').geometry
  const dust=scene.getObjectByName('Wheel dust')
  function advance(n=1){
    for(let i=0;i<n;i++){
      update(1/60,s)
      s.z-=s.speed/60
    }
  }
  return {s,advance,tracks,dust,scene}
}

test('firm gravel leaves a pair of narrow rear treads without rolling grit',()=>{
  const {advance,tracks,dust}=run()
  advance(5)
  assert.equal(tracks.drawRange.count,12)
  const {position}=tracks.attributes
  assert.ok(Math.abs(position.getX(2)-position.getX(0)-.29)<.001)
  assert.ok(Math.abs(position.getZ(0)-axle/2)<.001)
  assert.equal(dust.visible,true)
  assert.ok(!dust.geometry.attributes.eddy.array.some((n,i)=>i%3===2&&n<0))
})

test('per-wheel sink widens the print and raises only the sand shoulders',()=>{
  const ground=(x,z)=>131+.13*x-.02*z
  const {s,advance,tracks}=run(undefined,ground)
  s.sink=[.011,.022,.033,.055]
  advance(5)
  const {position,rut}=tracks.attributes
  assert.equal(tracks.drawRange.count,4*5*6)
  for(let wheel=0;wheel<4;wheel++){
    const base=wheel*20
    const side=wheel%2?1:-1
    const half=side*width/2-position.getX(base)
    assert.ok(Math.abs(half-(.145+s.sink[wheel]))<.001)
    assert.ok(Math.abs(rut.getX(base)-s.sink[wheel]/.055)<.001)
    const lift=i=>position.getY(i)-ground(position.getX(i),position.getZ(i))
    assert.ok(Math.abs(lift(base+6)-.007)<.0001)
    assert.ok(lift(base+2)>lift(base+6)&&lift(base+2)<.0231)
  }
})

test('a deep pocket piles up more sand without increasing strip count or widening the tread',()=>{
  const {s,advance,tracks}=run()
  s.sink=[.055,.161,.055,.161]
  advance(5)
  const {position,rut}=tracks.attributes
  assert.equal(tracks.drawRange.count,4*5*6)
  const shoulder=i=>position.getY(i+2)-position.getY(i+6)
  const tread=i=>Math.abs(width/2-position.getX(i))/(1+.38*rut.getX(i))
  assert.ok(shoulder(20)>2*shoulder(0)&&shoulder(20)<.05)
  assert.ok(Math.abs(tread(20)-tread(60))<.001)
  assert.ok(Math.abs(tread(20)-.145)<.001)
})

test('a settled vehicle makes one print per sinking tyre and throws nothing while idle',()=>{
  const {s,advance,tracks,dust}=run()
  Object.assign(s,{speed:0,sink:[0,.03,0,.025]})
  advance(180)
  assert.equal(tracks.drawRange.count,60)
  const {rut}=tracks.attributes
  assert.equal(rut.getW(0),-1)
  assert.equal(rut.getW(1),1)
  assert.equal(dust.visible,false)
  Object.assign(s,{slip:1,wheelSpeed:7})
  advance(90)
  const count=tracks.drawRange.count
  assert.ok(count>60&&dust.visible)
  advance(180)
  assert.equal(tracks.drawRange.count,count)
})

test('a highway, a jump and landing do not draw ruts between ground contacts',()=>{
  const {s,advance,tracks,dust}=run((x,z)=>z>-10?1:0)
  Object.assign(s,{sink:Array(4).fill(.055),slip:.8,wheelSpeed:12})
  advance(50)
  s.airborne=true
  advance(110)
  assert.equal(tracks.drawRange.count,0)
  assert.equal(dust.visible,false)
  s.airborne=false
  advance(1)
  assert.equal(tracks.drawRange.count,0)
  advance(12)
  assert.ok(tracks.drawRange.count>0&&dust.visible)
  const {position}=tracks.attributes
  for(let i=0;i<tracks.drawRange.count;i++)assert.ok(position.getZ(tracks.index.getX(i))< -14)
})

test('only the loose side kicks up rolling grains and the geometry stays bounded',()=>{
  const {s,advance,tracks,dust,scene}=run(x=>Number(x>0))
  s.sink=[.055,.055,.055,.055]
  advance(10)
  const {eddy,amount,position}=dust.geometry.attributes
  const live=[]
  for(let i=0;i<amount.count;i++)if(amount.getX(i)>0&&eddy.getZ(i)<0)live.push(position.getX(i))
  assert.ok(live.length&&live.every(x=>x<0))
  advance(1800)
  assert.equal(scene.children.length,2)
  assert.equal(tracks.drawRange.count,tracks.index.count)
  assert.ok(tracks.drawRange.count/3<=6400)
  for(let i=0;i<tracks.attributes.position.count;i++)assert.ok(tracks.attributes.position.getX(i)<0)
})
