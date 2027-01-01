import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {FloatType,RGFormat,LinearFilter} from 'three'
import {gorgeSide,gorgeHeight} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {inspectionStart} from '../src/inspection.js'
import {washDatum} from '../src/wash.js'

const dem=new Float32Array(3*gorgeSide*gorgeSide)
for(let i=0;i<3;i++){
  const src=readFileSync(new URL('../public/land/gorge'+i+'.bin',import.meta.url))
  dem.set(unpack(inflateSync(src),gorgeSide),gorgeSide*gorgeSide*i)
}
const texture=washDatum(dem)
function sample(x,z,t=texture){
  const {data,width,height}=t.image
  const u=(x-31872)/1536*width-.5,v=(z+4608)/4608*height-.5
  let total=0,weight=0
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){
    const i=Math.floor(u)+a,j=Math.floor(v)+b,k=(j*width+i)*2
    const factor=(1-Math.abs(u-i))*(1-Math.abs(v-j))
    total+=factor*data[k]
    weight+=factor*data[k+1]
  }
  return [total/Math.max(weight,.001),weight]
}

test('the wash reference follows the packed ground through three gorge tiles',()=>{
  assert.equal(texture.format,RGFormat)
  assert.equal(texture.type,FloatType)
  assert.equal(texture.magFilter,LinearFilter)
  assert.equal(texture.minFilter,LinearFilter)
  assert.equal(texture.image.data.byteLength,384*1152*8)
  for(const id of ['narrows','wall1','cap','buttress','wall2','elephant','gravel','wall3','wall4','wall5','recess','lip']){
    const {x,z}=inspectionStart(id)
    const [h,w]=sample(x,z)
    assert.ok(w>4,id+' has no wash')
    assert.ok(Math.abs(h-gorgeHeight(dem,x,z,0))<.16,id+' misses floor')
  }
})

test('the same channel elevation extends under rock and stops before remote ridges',()=>{
  for(const [id,delta] of [['wall1',-7],['wall2',7],['gravel',7],['wall4',-7],['recess',-7]]){
    const {x,z}=inspectionStart(id)
    const [road]=sample(x,z),[bank,weight]=sample(x+delta,z)
    assert.ok(weight>4)
    assert.ok(Math.abs(bank-road)<.1)
    assert.ok(gorgeHeight(dem,x+delta,z,0)-bank>9)
  }
  assert.deepEqual(sample(32000,-3300),[0,0])
})

test('a reversed route with extra vertices gives the same weathering reference',()=>{
  const a=[32846,-3312],b=[32846,-3304],mid=[32846,-3308]
  const original=washDatum(dem,[a,b])
  const revised=washDatum(dem,[b,mid,mid,a])
  for(let z=a[1];z<=b[1];z+=.25){
    const [ah,aw]=sample(32844,z,original)
    const [bh,bw]=sample(32844,z,revised)
    assert.ok(aw>4&&Math.abs(aw-bw)<.00001)
    assert.ok(Math.abs(ah-bh)<.0001)
  }
  assert.deepEqual(sample(32846,-3360,original),[0,0])
})
