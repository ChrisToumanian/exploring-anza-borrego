import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {Scene,RepeatWrapping} from 'three'
import sharp from 'sharp'
import {oasis} from '../src/oasis.js'

test('photographic fan and hanging skirt retain separated tips and an intact base',async()=>{
  const texture=name=>sharp(fileURLToPath(new URL('../src/palm-'+name+'.webp',import.meta.url)))
  const {info,data}=await texture('foliage').raw().toBuffer({resolveWithObject:true})
  assert.equal(info.width,1024)
  assert.equal(info.height,512)
  assert.equal(info.channels,4)
  for(const [x0,x1] of [[0,512],[512,768]]){
    function cover(y){
      let n=0
      for(let x=x0;x<x1;x++)if(data[(y*1024+x)*4+3]>96)n++
      return n/(x1-x0)
    }
    assert.ok(cover(32)>.96)
    assert.ok(cover(451)<.78&&cover(451)>.12)
  }
  const stem=await texture('stem').metadata()
  assert.equal(stem.width,512)
  assert.equal(stem.height,512)
  assert.ok(!stem.exif)
})

test('late photo loads follow the active grove and never revive a discarded trunk',t=>{
  const requests=[]
  const restore={document:globalThis.document,Image:globalThis.Image}
  globalThis.Image=class extends EventTarget {}
  globalThis.document={createElementNS(){
    const image=new Image()
    requests.push(image)
    return image
  }}
  t.after(()=>{
    for(const [key,old] of Object.entries(restore)){
      if(old===undefined)delete globalThis[key]
      else globalThis[key]=old
    }
  })
  const scene=new Scene(),move=oasis(scene,()=>0)
  assert.equal(requests.length,2,'both crops start loading before the first view')
  const stem=()=>scene.getObjectByName('Exposed palm trunks')
  const grove=()=>scene.getObjectByName('Seventeen Palms Oasis').children[0]
  move(32840,-29880)
  requests[0].dispatchEvent(new Event('error'))
  requests[1].dispatchEvent(new Event('error'))
  assert.ok(stem().material.map.isDataTexture&&grove().material.map.isDataTexture)
  move(0,0)
  move(32840,-29880)
  const discarded=stem(),placeholder=discarded.material.map
  move(32840,-30104)
  requests[3].dispatchEvent(new Event('load'))
  assert.equal(discarded.material.map,placeholder)
  requests[2].dispatchEvent(new Event('load'))
  assert.equal(grove().material.map.image,requests[2])
  move(32840,-29880)
  const close=stem().material
  assert.equal(close.map.image,requests[3])
  assert.equal(close.map,close.bumpMap)
  assert.equal(close.map.wrapS,RepeatWrapping)
  assert.equal(grove().material.map.image,requests[2])
  let released=0
  for(const map of [close.map,grove().material.map])map.addEventListener('dispose',()=>released++)
  move(0,0)
  assert.equal(released,2)
  move(32840,-29880)
  assert.equal(requests.length,4,'revisit uploads the two cached images without another request')
  assert.equal(stem().material.map.image,requests[3])
  assert.equal(grove().material.map.image,requests[2])
  assert.notEqual(stem().material.map,close.map,'the GPU texture itself was recreated')
})
