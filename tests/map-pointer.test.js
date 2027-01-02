import test from 'node:test'
import assert from 'node:assert/strict'
import {playableRings,contains} from '../src/boundary.js'
import {startAtFold} from '../src/fold-data.js'
import {driver} from '../src/drive.js'
import {mapPointer,mapPoint,defaultScale,nextScale,width,height} from '../src/map-pointer.js'
import {createTrailMap,indexRoads,vehicleRoute} from '../src/minimap.js'

test('selection tests real ground width and route identity in world coordinates',()=>{
  const section=(z,highway)=>({left:0,right:30,top:z,bottom:z,start:0,end:1,
    route:{path:[[0,z],[30,z]],highway,name:'Same name'}})
  const chunks=[section(0,false),section(10,true)]
  assert.equal(vehicleRoute(chunks,15,2.79),chunks[0].route)
  assert.equal(vehicleRoute(chunks,15,2.81),null)
  assert.equal(vehicleRoute(chunks,15,6.3),chunks[1].route)
  assert.equal(vehicleRoute(chunks,32,12),chunks[1].route)
  assert.equal(vehicleRoute(chunks,33,13),null)
  assert.equal(vehicleRoute(indexRoads(),32564.82,-1566.08).name,'Fish Creek Wash')
})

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
  const boundary=playableRings.flat()
  const span=d=>Math.max(...boundary.map(p=>p[d]))-Math.min(...boundary.map(p=>p[d]))
  assert.ok(width*metres/2>=span(0)&&height*metres/2>=span(1))
})
test('out-of-area map clicks are rejected without projecting onto the nearest edge',()=>{
  assert.equal(mapPoint({...view,metres:400},.98,.5),null)
  // This former northern limit now lands on park land.
  assert.ok(mapPoint({...view,metres:400},.5,0))
  assert.equal(mapPoint({...view,metres:1000},.5,0),null)
  assert.equal(mapPoint({...view,metres:400},.5,1),null)
  assert.equal(mapPoint(view,-.01,.5),null)
  assert.equal(mapPoint(view,NaN,.5),null)
})

function panel(){
  const events={},text={},range={}
  const target={style:{},toggleAttribute(k,b){this[k]=b},setAttribute(k){this[k]=true}}
  const arrow={style:{},toggleAttribute(k,b){this[k]=b}}
  const hint={querySelector:k=>k==='strong'?text:range}
  const canvas={
    style:{},clientLeft:1,clientTop:1,width:700,height:432,
    getBoundingClientRect:()=>({left:19,top:639,width:282,height:174.8}),
    parentElement:{querySelector:k=>k==='#trail-target'?target:k==='#trail-heading'?arrow:hint},
    ownerDocument:{defaultView:new EventTarget()},
    addEventListener(k,handler){events[k]=handler}
  }
  const fire=(name,options={})=>events[name]({clientX:230,clientY:683.2,
    button:0,isPrimary:true,pointerId:1,...options})
  return {fire,target,text,range,canvas,arrow}
}
function bind(travel=()=>{}){
  let clock=0
  const ui=panel(),zooms=[]
  const pointer=mapPointer(ui.canvas,d=>zooms.push(d),travel,()=>clock)
  pointer.painted(view.x,view.z,view.metres)
  return {...ui,pointer,zooms,at:t=>{clock=t}}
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
test('a drag returning to its starting point, cancelled press or lost capture never teleports',async()=>{
  const visits=[]
  const {fire,zooms}=bind(p=>visits.push(p))
  for(const action of ['pointermove','pointercancel','pointerleave','lostpointercapture']){
    fire('pointerdown')
    fire(action,{clientX:245})
    await fire('pointerup')
  }
  fire('pointerdown',{button:2})
  await fire('pointerup',{button:2})
  assert.deepEqual(visits,[])
  assert.deepEqual(zooms,[])
})
test('dragging a bordered, scaled map holds the grabbed world point and preserves click and range after zoom',async()=>{
  const visits=[]
  const {pointer,fire,target,canvas,range,zooms}=bind(p=>visits.push(p))
  const end={clientX:190,clientY:699.2}
  fire('pointerdown')
  fire('pointermove',end)
  assert.equal(target.hidden,true)
  assert.equal(canvas.style.cursor,'grabbing')
  const center=pointer.center(view)
  assert.equal(center.x,view.x+500)
  assert.ok(Math.abs(center.z-view.z+200)<1e-8)
  const world=mapPoint({...center,metres:view.metres},170/280,59.2/172.8)
  assert.ok(Math.abs(world.x-(view.x+875))<1e-8&&Math.abs(world.z-(view.z-540))<1e-8)
  await fire('pointerup',end)
  assert.deepEqual(visits,[])
  pointer.painted(center.x,center.z,view.metres,view)
  fire('wheel',{deltaY:-100,timeStamp:10,preventDefault(){},stopPropagation(){}})
  assert.deepEqual(zooms,[-1])
  pointer.painted(center.x,center.z,nextScale(view.metres,-1),view)
  const middle={clientX:160,clientY:726.4}
  fire('pointermove',middle)
  assert.equal(range.textContent,'0.3 mi')
  fire('pointerdown',middle)
  await fire('pointerup',middle)
  assert.equal(visits.length,1)
  assert.ok(Math.abs(visits[0].x-center.x)<1e-8&&Math.abs(visits[0].z-center.z)<1e-8)
})
test('the map holds while parked and follows a moving car gently after three quiet seconds',async()=>{
  const {pointer,fire,at}=bind()
  const moving={...view,x:view.x+80,speed:-6}
  fire('pointerdown')
  await fire('pointerup',{clientX:150})
  const held=pointer.center(view)
  assert.equal(held.x,view.x+1000)
  at(2999)
  assert.equal(pointer.center(moving).x,held.x)
  at(8000)
  assert.equal(pointer.center({...view,speed:0}).x,held.x)
  assert.equal(pointer.center(moving).x,held.x)
  at(8475)
  const halfway=pointer.center(moving)
  assert.equal(halfway.x,(moving.x+held.x)/2)
  pointer.painted(halfway.x,halfway.z,view.metres,moving)
  fire('wheel',{deltaY:120,timeStamp:8475,preventDefault(){},stopPropagation(){}})
  at(11474)
  assert.equal(pointer.center(moving).x,halfway.x)
  at(11475)
  assert.equal(pointer.center(moving).x,halfway.x)
  at(12425)
  const arrived={...moving,x:moving.x+12}
  assert.equal(pointer.center(arrived),arrived)
})
test('captured drags can start in shade and run off the map, pause cancels, travel restores following',async()=>{
  const visits=[]
  const {fire,canvas,pointer}=bind(p=>visits.push(p))
  let captured
  canvas.setPointerCapture=id=>{captured=id}
  canvas.hasPointerCapture=id=>captured===id
  canvas.releasePointerCapture=()=>{captured=undefined}
  pointer.painted(view.x,view.z,640)
  fire('pointerdown')
  assert.equal(captured,1)
  fire('pointerleave')
  fire('pointermove',{clientX:389,pointerId:2,isPrimary:false})
  assert.equal(pointer.center(view).x,view.x)
  fire('pointermove',{clientX:390})
  const p=pointer.center(view)
  assert.ok(p.x!==view.x&&contains(p.x,p.z))
  pointer.leave()
  assert.equal(captured,undefined)
  await fire('pointerup')
  assert.deepEqual(visits,[])
  pointer.reset()
  const landing={...view,x:view.x+8100,speed:0}
  assert.equal(pointer.center(landing),landing)
})
test('the live map moves the marker independently, hides it off-map and restores it on arrival',async t=>{
  // Exercise projection, the static relief cache and label layout entirely in Node.
  let draws=0,gold=0
  const noop=()=>{}
  const c=new Proxy({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    measureText:text=>({width:text.length*6}),
    drawImage:()=>{draws++;gold=0},
    stroke(){if(this.strokeStyle==='#ffc561')gold++}
  },{get:(target,k)=>target[k]??noop})
  globalThis.document={createElement:()=>({getContext:()=>c})}
  globalThis.Path2D=class {lineTo(){} closePath(){} addPath(){} rect(){}}
  globalThis.DOMMatrix=class {}
  t.after(()=>{delete globalThis.document;delete globalThis.Path2D;delete globalThis.DOMMatrix})
  const {fire,canvas,arrow}=panel(),visits=[]
  Object.assign(canvas,{clientWidth:280,clientHeight:173,getContext:()=>c})
  const map=createTrailMap(canvas,()=>40,p=>visits.push(p))
  map.draw(view)
  fire('pointerdown')
  await fire('pointerup',{clientX:190})
  map.draw(view)
  assert.match(arrow.style.transform,/translate\(-40px,0px\)/)
  const before=draws
  map.draw({...view,x:view.x+100})
  assert.match(arrow.style.transform,/translate\(-32px,0px\)/)
  assert.equal(draws,before)
  map.draw({...view,x:32564.82,z:-1566.08})
  assert.equal(gold,1,'panned away from the vehicle, highlight the occupied trail')
  map.draw({...view,x:32580,z:-1566.08})
  assert.equal(gold,0,'walking off the strip invalidates even a stationary map')
  map.draw({...view,x:32564.82,z:-1566.08})
  assert.equal(gold,1)
  map.draw({...view,x:view.x-2000})
  assert.ok(arrow.hidden)
  const middle={clientX:160,clientY:726.4}
  fire('pointerdown',middle)
  await fire('pointerup',middle)
  assert.equal(visits.length,1)
  assert.equal(visits[0].x,view.x+500)
  map.invalidate()
  map.draw({...view,...visits[0]})
  assert.equal(arrow.hidden,false)
  assert.match(arrow.style.transform,/translate\(0px,0px\)/)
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
  pointer.painted(view.x,view.z,640)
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
