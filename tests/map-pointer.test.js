import test from 'node:test'
import assert from 'node:assert/strict'
import {boundary} from '../src/boundary.js'
import {startAtFold} from '../src/fold-data.js'
import {driver} from '../src/drive.js'
import {mapPointer,mapPoint,defaultScale,nextScale,width,height} from '../src/map-pointer.js'

const view={...startAtFold,metres:defaultScale}
test('north-up clicks retain off-trail coordinates and stay centered through all zoom levels',()=>{
  assert.deepEqual(mapPoint(view,.75,.25),{x:view.x+875,z:view.z-540})
  let metres=defaultScale
  for(let i=0;i<30;i++)metres=nextScale(metres,-1)
  assert.equal(metres,.5)
  for(let i=0;i<30;i++){
    assert.deepEqual(mapPoint({...view,metres},.5,.5),{x:view.x,z:view.z})
    metres=nextScale(metres,1)
  }
  const span=d=>Math.max(...boundary.map(p=>p[d]))-Math.min(...boundary.map(p=>p[d]))
  assert.ok(width*metres/2>=span(0)&&height*metres/2>=span(1))
})
test('out-of-area map clicks are rejected without projecting onto the nearest edge',()=>{
  assert.equal(mapPoint({...view,metres:100},.98,.5),null)
  assert.equal(mapPoint({...view,metres:400},.5,0),null)
  assert.equal(mapPoint({...view,metres:400},.5,1),null)
  assert.equal(mapPoint(view,-.01,.5),null)
  assert.equal(mapPoint(view,NaN,.5),null)
})

function bind(travel=()=>{}){
  const events={},zooms=[],text={},range={}
  const target={style:{},toggleAttribute(k,b){this[k]=b},setAttribute(k){this[k]=true}}
  const hint={querySelector:k=>k==='strong'?text:range}
  const canvas={
    style:{},clientLeft:1,clientTop:1,width:700,height:432,
    getBoundingClientRect:()=>({left:19,top:639,width:282,height:174.8}),
    parentElement:{querySelector:k=>k==='#trail-target'?target:hint},
    ownerDocument:{defaultView:new EventTarget()},
    addEventListener(k,handler){events[k]=handler}
  }
  const pointer=mapPointer(canvas,d=>zooms.push(d),travel)
  pointer.painted(view.x,view.z,view.metres)
  const fire=(name,options={})=>events[name]({clientX:230,clientY:683.2,
    button:0,isPrimary:true,pointerId:1,...options})
  return {pointer,fire,zooms,target,text}
}
test('the hover pin and click agree through a scaled bordered canvas',async()=>{
  const visits=[]
  const {fire,target,text}=bind(point=>visits.push(point))
  fire('pointerenter')
  assert.equal(target.hidden,false)
  assert.equal(text.textContent,'Click to teleport')
  assert.equal(target.style.left,'211px')
  fire('pointerdown')
  await fire('pointerup')
  assert.equal(visits.length,1)
  assert.ok(Math.abs(visits[0].x-view.x-875)<1e-8)
  assert.ok(Math.abs(visits[0].z-view.z+540)<1e-8)
  fire('pointerleave')
  assert.equal(target.hidden,true)
})
test('a drag, including one that comes back to its starting point, never teleports or pans',async()=>{
  const visits=[]
  const {fire,zooms}=bind(p=>visits.push(p))
  for(const action of ['pointermove','pointercancel','pointerleave']){
    fire('pointerdown')
    fire(action,{clientX:245})
    await fire('pointerup')
  }
  fire('pointerdown',{button:2})
  await fire('pointerup',{button:2})
  assert.deepEqual(visits,[])
  assert.deepEqual(zooms,[])
})
test('map wheel consumes scrolling, handles trackpad deltas and cancels a pending click',async()=>{
  const visits=[]
  const {fire,zooms}=bind(p=>visits.push(p))
  let prevented=0,stopped=0
  fire('pointerdown')
  for(const deltaY of [-12,-12,-12,100])fire('wheel',{deltaY,timeStamp:100,
    preventDefault(){prevented++},stopPropagation(){stopped++}})
  await fire('pointerup')
  assert.deepEqual(zooms,[-1,1])
  assert.equal(stopped,4)
  assert.equal(prevented,4)
  assert.deepEqual(visits,[])
})
test('outside clicks have no pin and cannot dispatch a jump',async()=>{
  const visits=[]
  const {fire,pointer,target,text}=bind(p=>visits.push(p))
  pointer.painted(view.x,view.z,100)
  fire('pointerdown')
  await fire('pointerup')
  assert.equal(target.hidden,true)
  assert.equal(text.textContent,'Outside driving area')
  assert.deepEqual(visits,[])
})
test('only one terrain request runs while the last jump is loading',async()=>{
  let finish,calls=0
  const {fire,text}=bind(()=>new Promise(resolve=>{calls++;finish=resolve}))
  fire('pointerdown')
  const jump=fire('pointerup')
  assert.equal(text.textContent,'Loading terrain…')
  fire('pointerdown')
  await fire('pointerup')
  assert.equal(calls,1)
  finish()
  await jump
  assert.equal(text.textContent,'Click to teleport')
})
test('a distant slope landing preserves the exact point, seats all wheels and clears momentum',()=>{
  const point=mapPoint({...view,metres:160},.21,.4)
  assert.ok(point)
  const terrain=(x,z)=>200+(x-point.x)*.29-(z-point.z)*.14
  const sim=driver(startAtFold,terrain,()=>({track:0}))
  Object.assign(sim.state,{speed:22,verticalSpeed:6,airborne:true})
  const s=sim.reset({...point,heading:view.heading})
  assert.equal(s.x,point.x)
  assert.equal(s.z,point.z)
  assert.equal(s.heading,view.heading)
  assert.equal(s.airborne,false)
  assert.equal(s.speed,0)
  assert.equal(s.verticalSpeed,0)
  assert.ok(Math.abs(s.y-200)<1e-8&&Math.abs(s.roll)>.1)
})
