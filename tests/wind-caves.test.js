import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Mesh,MeshBasicMaterial,DoubleSide,Raycaster,Vector3} from 'three'
import {decodeCaves} from '../src/wind-caves.js'
import {ledgeHeight} from '../src/ledge-height.js'
import {clearance} from '../src/shelves.js'

const asset=readFileSync(new URL('../public/land/wind-caves.bin',import.meta.url))
const bytes=inflateSync(asset)
const raw=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
const site=decodeCaves(raw)
const size=geo=>geo.index.count/3

test('both cave resolutions and their shared floor fit in half a megabyte',()=>{
  assert.ok(asset.length<500000)
  assert.ok(size(site.geo)<=46000&&size(site.small)<=11000)
  assert.equal(site.floor.length,165*137)
  assert.throws(()=>decodeCaves(raw.slice(0,-2)))
  const broken=raw.slice(0)
  new DataView(broken).setUint16(broken.byteLength-2,65535,true)
  assert.throws(()=>decodeCaves(broken),/Invalid Wind Caves face/)
})

for(const name of ['geo','small'])test(name+' has a pierced hood and a separate blind chamber',()=>{
  const geo=site[name]
  const mesh=new Mesh(geo,new MeshBasicMaterial({side:DoubleSide}))
  function hit(x,y,z,reach){
    const ray=new Raycaster(new Vector3(x-site.x,y,z-site.z),new Vector3(1,0,0),0,reach)
    return ray.intersectObject(mesh)[0]?.distance
  }
  for(const z of [-647,-646.8,-646.5]){
    assert.equal(hit(32907,223.50,z,12),undefined)
    assert.ok(hit(32907,225.08,z,8)>0)
  }
  const back=hit(32891,218.3,-642,14)
  assert.ok(back>8&&back<11)
  const cap=ledgeHeight({...site,geo})(32913,-647)
  assert.ok(cap>225&&cap<226)
  const distance=clearance({...site,geo})
  assert.ok(distance(32913,223.52,-647)>.45)
  assert.ok(distance(32913,cap,-647)<.05)
})
