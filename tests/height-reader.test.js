import test from 'node:test'
import assert from 'node:assert/strict'
import {heightReader} from '../src/height-reader.js'

const root='http://localhost/anzaborrego/land/'
function setup(){
  const controller=new AbortController()
  const messages=[]
  const worker={
    postMessage:data=>messages.push(data),
    stops:0,terminate(){this.stops++}
  }
  const read=heightReader(worker,root,controller.signal)
  return {worker,read,messages,controller}
}

test('a simultaneous prefetch and arrival share one height page, including with a site prefix',async()=>{
  const {worker,read,messages}=setup()
  const a=read('13_-4',2049),b=read('13_-4',2049)
  assert.equal(a,b)
  const url=root+'13_-4.bin'
  assert.deepEqual(messages,[{url,n:2049}])
  const heights=new Float32Array(1)
  worker.onmessage({data:{url,heights}})
  assert.equal(await a,heights)
  const retry=read('13_-4',2049)
  worker.onmessage({data:{url,error:'unavailable'}})
  await assert.rejects(retry,/unavailable/)
  assert.equal(messages.length,2)
})

test('a page exit or lost context releases all terrain requests and ignores late replies',async()=>{
  const {worker,read,messages,controller}=setup()
  const pending=[read('mid/5_-8',1025),read('outer/2_-4',1025),read('12_3',2049)]
  controller.abort()
  pending.push(read('8_-19',2049))
  for(const p of pending)await assert.rejects(p,{name:'AbortError'})
  worker.onmessage({data:{url:messages[0].url}})
  assert.equal(worker.stops,1)
  assert.equal(messages.length,3)
})

test('a failed decoder cannot leave map travel waiting for an absent worker',async()=>{
  const {worker,read,controller}=setup()
  const active=read('ranges',5120)
  worker.onerror({message:'decode crashed'})
  await assert.rejects(active,/decode crashed/)
  await assert.rejects(read('salton',1024),/decode crashed/)
  controller.abort()
  assert.equal(worker.stops,1)
})
