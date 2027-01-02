import test from 'node:test'
import assert from 'node:assert/strict'
import {createLoadingScreen} from '../src/loading.js'
import {loadGroup} from '../src/load-group.js'

function fixture(t,reduced=false){
  const fade=Promise.withResolvers()
  const overlay={
    style:{},animations:0,removals:0,
    animate(){this.animations++;return {finished:fade.promise}},
    remove(){this.removals++}
  }
  const meter={value:0,parentElement:{hidden:false}}
  const percent={textContent:'0%'}
  const error={hidden:true,textContent:''}
  const slow={hidden:true},elapsed={},retry={textContent:'Restart on Low'}
  const elements={loading:overlay,'loading-progress':meter,'loading-percent':percent,error,
    'loading-slow':slow,'loading-time':elapsed,'loading-retry':retry}
  const lifetime=new AbortController()
  let now=0,callback
  for(const [key,value] of Object.entries({
    document:{getElementById:id=>elements[id]},
    location:{href:'http://localhost/?start=blowsand#drive'},
    performance:{now:()=>now},
    setInterval:fn=>{assert.equal(callback,undefined);callback=fn;return 1},
    clearInterval:id=>{if(id===1)callback=undefined},
    matchMedia:query=>({matches:reduced&&query==='(prefers-reduced-motion: reduce)'})
  })){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{
      if(original)Object.defineProperty(globalThis,key,original)
      else delete globalThis[key]
    })
  }
  return {screen:createLoadingScreen(lifetime.signal),overlay,meter,percent,error,fade,slow,retry,elapsed,lifetime,
    wait:ms=>{now+=ms;callback?.()},active:()=>!!callback}
}

test('slow graphics recovery stays in the same drive and cleans up on finish',t=>{
  const {screen,wait,slow,retry,elapsed,active}=fixture(t,true)
  screen.progress(.86)
  wait(15000)
  assert.equal(active(),false)
  screen.progress(.87)
  wait(9000)
  assert.ok(slow.hidden)
  screen.progress(.9)
  wait(1000)
  assert.equal(slow.hidden,false)
  assert.match(elapsed.textContent,/10s/)
  assert.equal(retry.href,'http://localhost/?start=blowsand&quality=low#drive')
  screen.finish()
  assert.ok(slow.hidden&&!active())
})

test('context loss stops graphics feedback even if the pending program never finishes',t=>{
  const {screen,lifetime,wait,slow,active,retry}=fixture(t)
  location.href='http://localhost/?quality=low'
  screen.progress(.88)
  wait(14000)
  assert.equal(retry.textContent,'Try again')
  lifetime.abort()
  assert.ok(slow.hidden&&!active())
})

test('startup progress is monotonic, finite and capped at 100%',t=>{
  const {screen,meter,percent}=fixture(t)
  for(const f of [-1,NaN,Infinity,.01,.29,.25])screen.progress(f)
  assert.equal(meter.value,.29)
  assert.equal(percent.textContent,'29%')
  screen.progress(.999)
  assert.equal(percent.textContent,'99%')
  screen.progress(1.5)
  assert.equal(meter.value,1)
  assert.equal(percent.textContent,'100%')
})

test('finishing completes the meter and removes the title once the fade ends',async t=>{
  const {screen,overlay,meter,percent,error,fade}=fixture(t)
  screen.finish()
  screen.finish()
  screen.fail('Late error')
  assert.equal(meter.value,1)
  assert.equal(percent.textContent,'100%')
  assert.equal(error.hidden,true)
  assert.equal(overlay.animations,1)
  assert.equal(overlay.removals,0)
  fade.resolve()
  await fade.promise
  assert.equal(overlay.removals,1)
})

test('reduced motion removes the title immediately',t=>{
  const {screen,overlay}=fixture(t,true)
  screen.finish()
  assert.equal(overlay.animations,0)
  assert.equal(overlay.removals,1)
})

test('failed startup stays readable when another asset finishes later',t=>{
  const {screen,overlay,meter,error}=fixture(t)
  screen.progress(.55)
  screen.fail(new Error('Terrain unavailable'))
  screen.progress(.9)
  screen.finish()
  assert.equal(error.hidden,false)
  assert.equal(error.textContent,'Terrain unavailable')
  assert.equal(meter.parentElement.hidden,true)
  assert.equal(meter.value,.55)
  assert.equal(overlay.animations,0)
  assert.equal(overlay.removals,0)
})

test('loadGroup reports completions out of order and returns results in request order',async()=>{
  const jobs=[Promise.withResolvers(),Promise.withResolvers(),Promise.withResolvers()]
  const progress=[]
  const result=loadGroup(jobs.map(job=>job.promise),f=>progress.push(f))
  assert.deepEqual(progress,[])
  jobs[2].resolve('sky')
  await jobs[2].promise
  assert.deepEqual(progress,[1/3])
  jobs[0].resolve('terrain')
  await jobs[0].promise
  assert.deepEqual(progress,[1/3,2/3])
  jobs[1].resolve('vehicle')
  assert.deepEqual(await result,['terrain','vehicle','sky'])
  assert.deepEqual(progress,[1/3,2/3,1])
})

test('loadGroup propagates the original failure without counting it as completed work',async()=>{
  const error=new Error('Missing terrain tile')
  const progress=[]
  const result=loadGroup([Promise.resolve('sky'),Promise.reject(error)],f=>progress.push(f))
  await assert.rejects(result,reason=>reason===error)
  assert.deepEqual(progress,[.5])
})
