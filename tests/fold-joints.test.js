import test from 'node:test'
import assert from 'node:assert/strict'
import {LinearFilter,RGFormat} from 'three'
import {foldJoints,foldLines} from '../src/fold-joints.js'

const guides=foldJoints()
const {data,width,height}=guides.image
const at=(x,y)=>2*(y*width+x)

test('joint field stays inside the supported section without a clamped stripe',()=>{
  assert.equal(guides.format,RGFormat)
  assert.equal(guides.minFilter,LinearFilter)
  assert.equal(guides.magFilter,LinearFilter)
  assert.equal(data.byteLength,1310720)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(x>0&&x<width-1&&y>0&&y<height-1)continue
    const k=at(x,y)
    assert.equal(data[k],255)
    assert.equal(data[k+1],0)
  }
})

test('all internal control points lie in a narrow fracture with a soft extent',()=>{
  let points=0
  for(const [strength,...xy] of foldLines){
    assert.ok(strength>.5&&strength<=1)
    assert.ok(xy.length>=6&&xy.length%2===0)
    for(let i=2;i<xy.length-2;i+=2){
      const k=at(Math.floor((xy[i]+1000)*width/2400),Math.floor(xy[i+1]*height/1500))
      assert.ok(data[k]*.26/255<.018,'missed fracture near '+xy.slice(i,i+2))
      assert.ok(data[k+1]>128,'interior contact faded')
      points++
    }
  }
  assert.equal(points,214)
  const next=foldJoints()
  assert.deepEqual(next.image.data,data)
  next.dispose()
})
