import {test} from 'node:test'
import assert from 'node:assert/strict'
import {acquireGame,gpuPace} from '../src/gpu-guard.js'
import {lightingSource} from '../src/light.js'
import * as T from 'three'

test('one active game per origin and a retry is possible when the owner leaves',async()=>{
  let held=false
  const locks={async request(name,options,fn){
    assert.equal(options.ifAvailable,true)
    if(held)return fn(null)
    held=true
    await fn({name})
    held=false
  }}
  const a=new AbortController(),b=new AbortController()
  assert.ok(await acquireGame(locks,a.signal))
  assert.equal(await acquireGame(locks,b.signal),false)
  a.abort()
  await Promise.resolve()
  assert.ok(await acquireGame(locks,b.signal))
  b.abort()
})
test('pace caps submissions on fast displays and skips queued frames without waiting',()=>{
  let busy=false,lost=false
  const gl={SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,WAIT_FAILED:3,
    isContextLost:()=>lost,fenceSync:()=>({}),deleteSync(){},
    clientWaitSync(f,flags,timeout){assert.ok(f);assert.equal(flags+timeout,0);return busy?2:4}}
  for(const cap of [30,60]){
    const pace=gpuPace(gl)
    let count=0
    for(let t=0;t<1000;t+=1000/144)if(pace.ready(t,cap)){count++;pace.submitted()}
    assert.ok(Math.abs(count-cap)<=1)
    busy=true
    assert.equal(pace.ready(1200,cap),false)
    busy=false
    assert.equal(pace.ready(1400,cap),true)
    lost=true
    assert.equal(pace.ready(2000,cap),false)
    lost=false
  }
})
test('prefilter reduces HDR lighting targets without modifying the visible sky',()=>{
  const sky=new T.DataTexture(new Uint16Array(4096*2*4).fill(15360),4096,2,T.RGBAFormat,T.HalfFloatType)
  const copy=lightingSource(sky)
  assert.equal(copy.image.width,2048)
  assert.ok(copy.image.data.every(v=>v===15360))
  assert.equal(lightingSource(copy),copy)
  assert.equal(sky.image.width,4096)
})
