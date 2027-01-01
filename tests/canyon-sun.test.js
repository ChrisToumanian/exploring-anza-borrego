import test from 'node:test'
import assert from 'node:assert/strict'
import {directSun,sunset} from '../src/light.js'

const s={x:32605,y:130,z:-1445}
test('a blocked sun cannot flash through the clearcoat or cause division by zero on terrain',()=>{
  assert.equal(directSun(s,()=>s.y),1)
  const shade=directSun(s,(x,z)=>s.y+(Math.hypot(x-s.x,z-s.z)>7.5?14:0))
  assert.ok(shade>0 && Number.isFinite(1/shade))
  // The reverse-view sample in Sandstone Canyon reached 2.302 linear
  // red at a .038 floor. Retain less than .04 in this geometry.
  assert.ok(2.302*shade/.038<.04)
})

test('the blocked fraction of the disc changes smoothly at a canyon crest',()=>{
  let previous=1
  for(let j=-26;j<=26;j++){
    const grade=sunset.y+j*.001
    const amount=directSun(s,(x,z)=>s.y+1+grade*Math.hypot(x-s.x,z-s.z))
    if(j===0)assert.ok(Math.abs(amount-.5)<.001)
    assert.ok(amount<=previous&&previous-amount<.03)
    previous=amount
  }
  assert.ok(previous>0&&previous<.001)
})
