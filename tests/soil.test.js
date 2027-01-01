import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {unpack} from '../src/decode.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {createSoil} from '../src/soil.js'
import {startAtFold} from '../src/fold-data.js'

const bare={mask:()=>0,pavement:()=>0}
const valley=(x,z)=>120+Math.max(0,Math.abs(x-83)-18)*.28

test('flat uplands, hillsides, one-sided banks and high benches reject loose sand',()=>{
  const surfaces=[
    ()=>740,
    (x,z)=>600+.04*x+.03*z,
    (x,z)=>540-.025*(x-83)**2,
    (x,z)=>140+Math.max(0,x-95)*.31,
    (x,z)=>valley(x,z)-.065*z,
    (x,z)=>valley(x,z)+.18*(x-83)
  ]
  for(const ground of surfaces){
    const soil=createSoil(ground,bare)
    for(let z=-220;z<=220;z++)assert.equal(soil(83,z),0)
  }
})

test('diagonal banks also retain sediment, while a locally steep bed stays hard',()=>{
  // The cardinal samples stay on the valley floor. Only the diagonal
  // crossing sees sediment banks in this broad channel.
  const h=(x,z)=>160+.85*Math.max(0,Math.abs((x-83)+(z-60))*.7071-36)
  assert.equal(createSoil(h,bare)(83,60),1)
  const steep=(x,z)=>h(x,z)+Math.max(-.5,Math.min(.5,.24*(x-83)))
  assert.equal(createSoil(steep,bare)(83,60),0)
})

test('paving excludes sand, dirt tracks compact only the deposits already present',()=>{
  const off=createSoil(valley,bare)
  const dirt=createSoil(valley,{...bare,mask:()=>1})
  const asphalt=createSoil(valley,{mask:()=>1,pavement:()=>1})
  const shoulder=createSoil(valley,{mask:()=>1,pavement:()=>.15})
  for(let z=-200;z<=200;z++){
    assert.equal(dirt(83,z),off(83,z)*.62)
    assert.equal(asphalt(83,z),0)
    assert.equal(shoulder(83,z),0)
  }
  assert.equal(createSoil(()=>150,{...bare,mask:()=>1})(83,60),0)
})

test('pockets repeat in world coordinates and soften gradually over several metres',()=>{
  const a=createSoil(valley,bare),b=createSoil(valley,bare)
  const lengths=[]
  let length=0,previous=0
  for(let i=0;i<12000;i++){
    const z=i*.25-1500
    const raw=a(83,z)
    assert.ok(raw>=0&&raw<=1)
    if(i)assert.ok(Math.abs(raw-previous)<.17)
    previous=raw
    if(raw>.18)length+=.25
    else if(length>0){lengths.push(length);length=0}
  }
  for(let z=1300;z>=-1300;z-=3)assert.equal(a(83,z),b(83,z))
  assert.ok(lengths.length>40)
  assert.ok(lengths.filter(d=>d>=3&&d<=18).length/lengths.length>.65)
})

test('surveyed Fish Creek floor has a pocket ahead of the anticline and firm canyon walls',()=>{
  const path=new URL('../public/land/gorge2.bin',import.meta.url)
  const grid=new Float32Array(3*gorgeSide*gorgeSide)
  grid.set(unpack(inflateSync(readFileSync(path)),gorgeSide),2*gorgeSide*gorgeSide)
  const soil=createSoil((x,z)=>gorgeHeight(grid,x,z,0),bare)
  const {x,z,heading}=startAtFold
  const ahead=d=>soil(x+Math.sin(heading)*d,z-Math.cos(heading)*d)
  assert.ok(ahead(0)>.15&&ahead(0)<.5)
  assert.equal(ahead(10),0)
  assert.ok(ahead(22)>.6)
  assert.equal(soil(32562,-1438),0)
  assert.equal(soil(32701.074,-1309.953),0)
})
