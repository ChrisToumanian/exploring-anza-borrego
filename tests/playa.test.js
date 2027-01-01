import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {DataUtils} from 'three'
import sharp from 'sharp'
import {clarkBed} from '../src/playa.js'
import {createSoil} from '../src/soil.js'
import {arrival} from '../src/destinations.js'
import {midrange} from '../src/midrange.js'
import {shoreGrid} from '../src/salton.js'

const mask=readFileSync('public/land/clark.bin')
const at=clarkBed(mask)
test('Clark hardpan follows the surveyed flat and fades before every page edge',()=>{
  const {x,z}=arrival('clark')
  assert.equal(at(x,z),1)
  assert.ok(at(15550,-38760)>.8&&at(18800,-38800)>.8)
  assert.equal(at(20000,-40000),0)
  assert.equal(at(32590,-1420),0)
  for(let i=0;i<512;i++)for(const j of [0,1,340,341])assert.equal(mask[j*512+i],0)
  for(let j=0;j<342;j++)for(const i of [0,1,510,511])assert.equal(mask[j*512+i],0)
  const area=mask.reduce((a,b)=>a+b,0)*144/(1e6*255)
  assert.ok(area>6.8&&area<7)
  assert.throws(()=>clarkBed(mask.subarray(1)))
})

test('the visual mask and wheel sampler agree, including along the shore mask packing seam',()=>{
  const m=midrange(assert.fail,[],assert.fail,[])
  const shore=inflateSync(readFileSync('public/land/shore.bin'))
  m.masks(null,mask,shore)
  const data=m.uniforms.midDEM.value.image.data
  const get=(i,j)=>DataUtils.fromHalfFloat(data[(9*1025+shoreGrid.w+j)*1025+i])
  for(let i=0;i<512;i+=7){
    assert.equal(get(i,-1),4*(shore[i*shoreGrid.w+shoreGrid.w-1]-128))
    for(let j=0;j<=341;j+=5){
      assert.ok(Math.abs(get(i,j)-at(14336+i*12,-40960+j*12))<.0005)
    }
  }
  m.dispose()
})

test('a hard clay bed stays firm even where the survey alone would yield soft sand',()=>{
  const {x,z}=arrival('clark')
  const banks=(_x,v)=>Math.abs(z-v)>40?5:0
  const roads={pavement:()=>0,mask:()=>0}
  const sand=createSoil(banks,roads)
  const hard=createSoil(banks,roads,at)
  let peak=0
  for(let u=x-30;u<=x+30;u++){
    peak=Math.max(peak,sand(u,z))
    assert.equal(hard(u,z),0)
  }
  assert.ok(peak>.1)
})

test('the relief tile has two normal components and a separate fissure field, with no camera metadata',async()=>{
  const clay=sharp('public/land/clay.webp')
  const {width,height,channels,exif}=await clay.metadata()
  assert.deepEqual([width,height,channels,exif],[1536,1536,3,undefined])
  const {channels:[dx,dz,tone]}=await clay.stats()
  assert.ok(Math.abs(dx.mean-128)<1&&Math.abs(dz.mean-128)<1)
  assert.ok(tone.min<65&&tone.max>200&&tone.stdev>14)
})
