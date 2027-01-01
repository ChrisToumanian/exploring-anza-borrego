import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Texture,Box3} from 'three'
import {rigDefender} from '../src/defender.js'
import {axle,width,radius} from '../src/drive.js'

test('supplied exterior, smoke glass, lamps and individually suspended hubs',async()=>{
  const data=readFileSync(new URL('../public/defender/1997.glb',import.meta.url))
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const file=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
  assert.ok(file.parser.json.asset.extras.source.endsWith('8896fdfcb98542d290c04f198766e61c'))
  assert.equal(file.parser.json.meshes.length,110)
  assert.ok(!file.parser.json.nodes.some(n=>/driver|interior|seatbelt/i.test(n.name)))
  assert.ok(!file.parser.json.nodes.some(n=>[78,79].includes(n.extras?.sourceId)))
  const {root,update}=rigDefender(file.scene,()=>0)
  const meshes=root.children.filter(m=>m.isMesh)
  const glass=meshes.filter(m=>m.material.name==='Smoke glass')
  assert.equal(glass.length,2)
  assert.ok(glass.every(m=>!m.material.transparent&&m.material.depthWrite))
  assert.equal(meshes.find(m=>m.material.name==='BodyColour_Mat1').material.color.getHex(),0x456554)
  assert.equal(root.children.filter(m=>m.isSpotLight&&m.intensity>0&&m.target.position.z<-10).length,2)
  const hubs=['FL','FR','RL','RR'].map(name=>root.getObjectByName(name))
  hubs.forEach((h,i)=>{
    assert.equal(h.position.z,(i<2?-.5:.5)*axle)
    assert.equal(h.position.x,(i%2-.5)*width)
    assert.ok(Math.abs(new Box3().setFromObject(h).min.y)<.004)
  })
  const offsets=[.04,.12,-.14,-.08]
  update({dt:1/60,speed:6,brake:0,steer:.26,offsets})
  hubs.forEach((h,i)=>{
    assert.equal(h.position.y,radius+offsets[i])
    assert.ok(h.children[0].rotation.x<0)
    assert.equal(h.children[1].rotation.x,0)
  })
  assert.ok(hubs[1].rotation.y<hubs[0].rotation.y&&hubs[0].rotation.y<0)
  assert.equal(Math.abs(hubs[2].rotation.y),0)
  for(const m of meshes.filter(m=>m.morphTargetInfluences)){
    const front=m.name.includes('SuspensionFront')
    assert.deepEqual(m.morphTargetInfluences,front?offsets.slice(0,2):offsets.slice(2))
  }
})
