import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Vector4} from 'three'
import {unpack} from '../src/decode.js'
import {constrain} from '../src/boundary.js'
import {arrival} from '../src/destinations.js'
import {selectSurvey,surveyHeight} from '../src/landmark-terrain.js'
import grids from '../src/landmark-grids.json' with {type:'json'}

const atlas=unpack(inflateSync(readFileSync('public/land/landmark-survey.bin')),2049)
const h=(x,z)=>surveyHeight(atlas,x,z,-1)
test('survey atlas matches each approach and has seamless outer edges',()=>{
  const v=new Vector4()
  for(const [i,[key,x0,z0,step]] of grids.entries()){
    const {x,z}=arrival(key)
    assert.equal(constrain(x,z,3).blocked,false)
    selectSurvey(v,x,z)
    assert.deepEqual(v.toArray(),[x0,z0,1/step,i])
    assert.ok(Math.abs(h(x,z)-[393,1093,1028,349][i])<1)
    assert.equal(h(x0,z),-1)
    assert.equal(h(x,z0+1023*step),-1)
    assert.ok(Math.abs(h(x0+.001,z)+1)<.01)
    assert.ok(Math.abs(h(x+1,z)-h(x-1,z))<.65)
  }
  selectSurvey(v,32573,-1431)
  assert.equal(v.z,0)
  assert.equal(arrival('unknown'),undefined)
})
test('the slot admits a Defender and drop-offs follow the surveyed fall',()=>{
  const x=14255.5,z=-6982.62
  for(const side of [-1,1]){
    assert.ok(h(x,z+side*2.3)>h(x,z)+1.1)
    assert.ok(Math.abs(h(x,z+side*.76)-h(x,z))<.15)
  }
  assert.ok(h(15343,-6943)-h(15366.8,-6922.5)>11)
  assert.ok(h(25888,3410)-h(25966,3390)>18)
  assert.ok(h(21430,-30016)-h(21430,-29950)>30)
})
