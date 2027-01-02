import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flushed} from 'node:timers/promises'
import {UnsignedByteType,RGFormat} from 'three'
import {midrange} from '../src/midrange.js'
import {unpack} from '../src/decode.js'

const side=1025,count=2*side*side
const page=(n=1)=>new Uint8Array(count).fill(n)
test('mountain normals retain sixteenth-metre steps across 16 m boundaries above 2 km',()=>{
  // An inclined plane through a byte carry at 2048 m.
  const base=16*(2048+256)-1
  const grid=Uint8Array.of(base&255,1,2,0,base>>8,0,0,0)
  const bytes=unpack(grid,2,true)
  const at=(k,c)=>bytes[2*k+c]/255
  const plane=unpack(grid,2)
  assert.equal(bytes.byteLength,8)
  assert.deepEqual([...plane],[2047.9375,2048,2048.0625,2048.125])
  for(const u of [0,.125,.3,.5,.875,1])for(const v of [0,.2,.75,1]){
    const filtered=c=>(1-v)*((1-u)*at(0,c)+u*at(1,c))+v*((1-u)*at(2,c)+u*at(3,c))
    const interpolated=4080*filtered(0)+15.9375*filtered(1)-256
    assert.ok(Math.abs(interpolated-(plane[0]+(u+2*v)/16))<1e-8)
  }
})
const grid=[]
for(let z=-2;z<=0;z++)for(let x=-1;x<=2;x++)grid.push([x,z])
async function drain(m,x,z){
  const log=[]
  for(let i=0;i<32;i++){
    m.update(x,z,1)
    const texture=m.uniforms.midDEM.value
    assert.ok(texture.layerUpdates.size<=1)
    log.push(...texture.layerUpdates)
    texture.clearLayerUpdates()
    await flushed()
  }
  return log
}

test('one layer submission per render, six shared tiles on a straight crossing',async()=>{
  const requests=[]
  const m=midrange(async(name,n)=>{
    assert.equal(n,side)
    requests.push(name)
    return page(requests.length)
  },grid,assert.fail,grid)
  const {midDEM,midIndex,midRim}=m.uniforms
  assert.equal(midDEM.value.type,UnsignedByteType)
  assert.equal(midDEM.value.format,RGFormat)
  const uploads=await drain(m,4095,-30)
  assert.equal(requests[0],'mid/0_-1')
  assert.deepEqual(uploads.slice().sort(),[0,1,2,3,4,5,6,7,8])
  assert.equal(requests.length,9)
  assert.deepEqual(midRim.value[6].toArray(),[1,1,1,1])
  assert.deepEqual(midIndex.value[6].toArray(),[0,-1,1])
  const crossed=await drain(m,4096,-30)
  assert.deepEqual(crossed.slice().sort(),[2,5,8])
  assert.equal(requests.length,12)
  assert.deepEqual(midRim.value[6].toArray(),[0,1,1,1])
  assert.ok(crossed.every(i=>midIndex.value[i].x===2))
  m.dispose()
})

test('late tiles sharing a slot cannot overwrite the destination after a map jump',async()=>{
  const requests=new Map(),messages=[]
  const m=midrange(name=>new Promise(resolve=>requests.set(name,resolve)),
    [[0,0],[0,1],[1,1],[9,0],[9,1]],(...args)=>messages.push(args),[])
  m.update(1,1,.03)
  assert.equal(requests.size,2)
  m.update(9*4096+1,1,.03)
  assert.equal(requests.size,2)
  requests.get('mid/0_0')(page(5))
  requests.get('mid/0_1')(page(7))
  await flushed()
  assert.equal(requests.has('mid/1_1'),false)
  requests.get('mid/9_0')(page(11))
  requests.get('mid/9_1')(page(12))
  await flushed()
  m.update(9*4096+1,1,.1)
  const texture=m.uniforms.midDEM.value
  assert.equal(texture.image.data[0],11)
  assert.equal(texture.layerUpdates.size,1)
  assert.ok(m.uniforms.midIndex.value[0].z>0&&m.uniforms.midIndex.value[0].z<1)
  m.update(9*4096+1,1,.1)
  assert.equal(texture.layerUpdates.size,1)
  texture.clearLayerUpdates()
  assert.deepEqual(await drain(m,9*4096+1,1),[3])
  assert.equal(texture.image.data[3*count],12)
  assert.equal(messages.length,0)
  m.dispose()
})

test('changing quality preserves the 4 m tiles and combined masks and frees the 8 m window',async()=>{
  const names=[]
  const m=midrange(async name=>{names.push(name);return page(name.startsWith('mid/')?43:91)},[[0,0]],assert.fail,[[0,0]])
  const {midDEM,outerEnabled}=m.uniforms
  m.setQuality(1)
  const first=midDEM.value
  assert.equal(first.image.depth,10)
  m.masks(null,new Uint8Array(512*342).fill(255),new Uint8Array(682*721).fill(140))
  assert.deepEqual([...first.layerUpdates],[9])
  first.clearLayerUpdates()
  await drain(m,0,0)
  let freed=false
  first.addEventListener('dispose',()=>{freed=true})
  m.setQuality(2)
  const t=midDEM.value
  assert.ok(freed&&outerEnabled.value)
  assert.equal(t.image.depth,19)
  assert.deepEqual([...t.layerUpdates],[0,9])
  t.clearLayerUpdates()
  assert.deepEqual(await drain(m,0,0),[10])
  m.setQuality(3)
  assert.equal(midDEM.value,t)
  assert.equal(t.image.data[count*10],91)
  m.setQuality(0)
  assert.ok(!outerEnabled.value)
  assert.equal(midDEM.value.image.depth,10)
  const a=midDEM.value.image.data
  assert.equal(a[0],43)
  assert.equal(a[count*9],140)
  assert.equal(a[count*9+2*682*side],255)
  assert.deepEqual(names,['mid/0_0','outer/0_0'])
  m.dispose()
})

test('missing, truncated or late optional data leave the regional terrain intact',async()=>{
  const messages=[]
  let complete
  const m=midrange(async name=>{
    if(name==='mid/0_0')return new Uint16Array(2)
    if(name==='mid/1_0')throw Error('unavailable')
    return new Promise(resolve=>complete=resolve)
  },[[0,0],[1,0],[0,1]],name=>messages.push(name),[])
  assert.deepEqual(await drain(m,0,0),[])
  assert.equal(messages.length,2)
  m.dispose()
  complete(page(4))
  await flushed()
  assert.ok(m.uniforms.midIndex.value.every(c=>c.z===0))
})
