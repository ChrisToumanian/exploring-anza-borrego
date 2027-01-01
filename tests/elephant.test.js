import test from 'node:test'
import {checkBurial} from './rock-checks.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Scene,Mesh,MeshBasicMaterial,DoubleSide,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {shelves,readShelves,clearance} from '../src/shelves.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {inspectionStart} from '../src/inspection.js'
import {chase} from '../src/chase.js'

const raw=name=>readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url))
const bytes=inflateSync(raw('cliffs/elephant'))
const buf=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)
const {blocks,floor,shelter}=readShelves(buf,2)
const dem=new Float32Array(3*gorgeSide*gorgeSide)
dem.set(unpack(inflateSync(raw('gorge1')),gorgeSide),gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(dem,x,z,0)
const material=new MeshBasicMaterial({side:DoubleSide})
const rocks=blocks.map(({geo,x,z})=>{
  const mesh=new Mesh(geo,material)
  mesh.position.set(x,0,z)
  mesh.updateMatrixWorld()
  return mesh
})
const east=new Vector3(1,0,0)
const hit=(y,z)=>new Raycaster(new Vector3(32870,y,z),east).intersectObjects(rocks,false)[0]

test('Elephant Trees preserves the open wash and both separated exposures',()=>{
  assert.deepEqual(floor,[])
  assert.equal(shelter.length,2*96**3*4)
  for(const [y,z,expected] of [[126,-2512,32900.35],[134,-2512,32900.55],[127,-2475,32888.5]]){
    const wall=hit(y,z)
    assert.ok(wall&&wall.face.normal.x<0,'wall should face the wash')
    assert.ok(Math.abs(wall.point.x-expected)<.36,JSON.stringify(wall.point))
    assert.ok(terrain(wall.point.x,z)<119)
  }
  for(let y=120;y<140;y+=2)assert.equal(hit(y,-2485.5),undefined)
  const bad=buf.slice(0)
  new DataView(bad).setUint32(8,1,true)
  assert.throws(()=>readShelves(bad,2),/header/)
  assert.throws(()=>readShelves(buf))
  assert.throws(()=>readShelves(buf.slice(0,-1),2))
})

test('all open edges of both east wall meshes are inside the elevation grid',()=>{
  checkBurial(blocks,terrain)
})

test('the Defender can accelerate while the camera passes both projecting lips',()=>{
  const checks=blocks.map(clearance)
  const distance=(x,y,z)=>Math.min(...checks.map(f=>f(x,y,z)))
  for(const key of ['elephant','gravel','wall3']){
    const start=inspectionStart(key)
    const {state:s,step}=driver(start,terrain,()=>({track:1}))
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,s,terrain,distance)
    const input={steer:0,throttle:0,reverse:0,brake:0,yaw:.019,pitch:0,zoom:0,looking:true}
    let nearest=Infinity
    for(let tick=0;tick<520;tick++){
      if(tick===125)input.throttle=.67
      step(1/120,input)
      follow(1/120,input)
      const {x,y,z}=camera.position
      nearest=Math.min(nearest,distance(x,y,z))
      assert.ok(y-terrain(x,z)>.57&&distance(x,y,z)>.26,key+' blocked lens at '+tick)
      assert.ok(!s.airborne&&Math.abs(s.pitch)<.13&&Math.abs(s.roll)<.13,key+' lost wheel contact')
    }
    assert.ok(Math.hypot(s.x-start.x,s.z-start.z)>11,key+' blocked drive')
    assert.ok(nearest<.35,key+' missed wall')
  }
})

test('a late overhang response cannot switch a nearer bank to distant shading',async t=>{
  const callbacks=new Map()
  t.mock.method(globalThis,'fetch',path=>new Promise(resolve=>{
    const name=path.split('/').pop().replace('.bin','')
    callbacks.set(name,()=>resolve(new Response(raw('cliffs/'+name))))
  }))
  const scene=new Scene(),uniforms={}
  let restored=0
  const banks=shelves(scene,material,edits=>{restored+=edits.length},uniforms)
  banks.update(32630,-1170)
  banks.update(32897,-2494)
  for(const [name,count] of [['elephant',2],['shelves',6]]){
    const loaded=new Promise(resolve=>{
      const check=()=>{
        if(scene.children.length!==count)return
        scene.removeEventListener('childadded',check)
        resolve()
      }
      scene.addEventListener('childadded',check)
    })
    callbacks.get(name)()
    await loaded
    banks.update(32897,-2494)
    assert.deepEqual(uniforms.shelfZone.value.toArray(),[32897,-2494,66,2])
    assert.equal(uniforms.shelfShade.value.image.depth,192)
    assert.equal(scene.children.filter(m=>m.visible).length,2)
  }
  const pocket=hit(126,-2512).point
  assert.ok(banks.distance(pocket.x,pocket.y,pocket.z)<0)
  assert.equal(restored,1026)
  banks.update(32630,-1170)
  assert.deepEqual(uniforms.shelfZone.value.toArray(),[32630,-1170,42,4])
  assert.equal(uniforms.shelfShade.value.image.depth,384)
  assert.equal(scene.children.filter(m=>m.visible).length,4)
  // Scree is a ground surface. Even when its response arrives after
  // the overhang it cannot take that bank's sky volume or floor edits.
  const shade=uniforms.shelfShade.value
  const ready=new Promise(resolve=>{
    scene.addEventListener('childadded',function added({child}){
      if(child.name!=='land/cliffs/talus.bin 0')return
      scene.removeEventListener('childadded',added)
      resolve()
    })
  })
  assert.equal(banks.ledgeAt(32541.676,-1579.110),-Infinity)
  callbacks.get('talus')()
  await ready
  banks.update(32630,-1170)
  assert.equal(uniforms.shelfShade.value,shade)
  assert.equal(restored,1026)
  assert.ok(banks.ledgeAt(32541.676,-1579.110)>130)
  assert.deepEqual([...callbacks.keys()].sort(),['elephant','elephant-north','lower-reach','nose','shelves','talus','tower','turn','west'])
})
