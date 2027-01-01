import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {Vector3} from 'three'
import {eye,projector} from '../src/tower.js'

const asset=fileURLToPath(new URL('../public/materials/tower.webp',import.meta.url))
const {data,info}=await sharp(asset).raw().toBuffer({resolveWithObject:true})
const point=([x,y,z])=>new Vector3(x,y,z).sub(eye).applyMatrix3(projector)

test('the lossless rock array shares 64 identical rows across its mip overlap',()=>{
  assert.deepEqual([info.width,info.height,info.channels],[3072,960,3])
  const row=(x,y)=>data.subarray(3*(y*3072+x),3*(y*3072+x+1536))
  for(let y=0;y<64;y++)assert.deepEqual(row(0,896+y),row(1536,y))
})

test('the east tower registers the survey tip, lower slab and cleft at the correct depth',()=>{
  const tip=point([32604.29,163.53,-1446.68])
  assert.ok(Math.abs(tip.x/tip.z-295)<.5&&Math.abs(tip.y/tip.z-77)<2.5)
  for(const xyz of [[32606,145,-1444.3],[32610,149,-1444.4],[32614,149,-1442.4],[32604,151,-1445]]){
    const p=point(xyz)
    const u=(p.x/p.z-228)/372
    let x=Math.floor(1536*u*(1.55-.55*u)),y=Math.floor((1856/330)*p.y/p.z)
    if(y>=928){x+=1536;y-=896}
    const k=3*(y*3072+x)
    assert.ok(data[k+1]>.54*255)
    assert.ok(Math.abs(20+64*data[k+2]/255-p.z)<.77)
  }
})
