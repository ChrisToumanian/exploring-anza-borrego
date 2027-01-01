import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {InstancedMesh,Matrix4,MeshBasicMaterial,Scene,Texture,Vector3} from 'three'
import {rigDefender} from '../src/defender.js'
import {driver,compression,droop,radius} from '../src/drive.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {readShelves,applyFloor} from '../src/shelves.js'
import {unpack} from '../src/decode.js'
import {trails} from '../src/trails.js'
import {createSoil} from '../src/soil.js'
import {clast,clastBlend} from '../src/clasts.js'

const read=name=>readFileSync(new URL('../public/'+name,import.meta.url))
const buffer=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)
const idle={throttle:0,steer:0,brake:0,reverse:0}

async function vehicle(terrain){
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const model=await loader.parseAsync(buffer(read('defender/1997.glb')),'')
  const {root,update}=rigDefender(model.scene,terrain)
  const hubs=['FL','FR','RL','RR'].map(name=>root.getObjectByName(name))
  function draw(s){
    root.position.set(s.x,s.y,s.z)
    root.rotation.set(s.pitch,-s.heading,s.roll,'YXZ')
    update({...s,dt:1/60})
    root.updateMatrixWorld(true)
  }
  return {root,hubs,draw}
}

test('rotating GLB treads follow the corrected sloping wash and settle into sand',async()=>{
  const heights=new Float32Array(3*gorgeSide*gorgeSide)
  heights.set(unpack(inflateSync(read('land/gorge2.bin')),gorgeSide),2*gorgeSide*gorgeSide)
  applyFloor(heights,readShelves(buffer(inflateSync(read('land/cliffs/shelves.bin')))).floor)
  const terrain=(x,z)=>gorgeHeight(heights,x,z,0)
  const start={x:32682.93,z:-1211.65,heading:Math.atan2(.6,.8)}
  const roads=trails()
  roads.update(start.x,start.z)
    const {state:s,step}=driver(start,terrain,(x,z)=>({track:roads.mask(x,z)}),createSoil(terrain,roads),roads.pavement)
  const {draw,hubs}=await vehicle(terrain)
  const point=new Vector3()
  let depth=0,bank=0,dist=0
  for(let tick=0;tick<450&&dist<8;tick++){
    step(1/120,{...idle,throttle:Math.min(.62,Math.max(0,(3.4-s.speed)*.75+.1))})
    dist=Math.hypot(s.x-start.x,s.z-start.z)
    if(tick%2)continue
    draw(s)
    depth=Math.max(depth,...s.sink)
    bank=Math.max(bank,Math.abs(s.roll))
    if(tick%8)continue
    for(const [i,hub] of hubs.entries()){
      const tyre=hub.children[0].children.find(m=>m.material.name.startsWith('RAM_1500TRX'))
      const p=tyre.geometry.attributes.position
      let gap=Infinity
      for(let k=0;k<p.count;k++){
        point.fromBufferAttribute(p,k).applyMatrix4(tyre.matrixWorld)
        gap=Math.min(gap,point.y-terrain(point.x,point.z)+s.sink[i])
      }
      assert.ok(Math.abs(gap)<.009,hub.name+' tread gap '+gap+' m at '+dist+' m')
    }
  }
  assert.ok(dist>=8&&depth>.015&&bank>.10)
})

test('a rendered cobble lifts only the contacting hub and spring within travel limits',async()=>{
  const terrain=()=>100
  const {root,hubs,draw}=await vehicle(terrain)
  const scene=new Scene()
  const rock=new InstancedMesh(clast(6,2,44),new MeshBasicMaterial(),1)
  rock.name='Wash cobbles'
  scene.add(root,rock)
  const start={x:32690,z:-1211,heading:0}
  const {state:s}=driver(start,terrain,()=>({track:0}))
  const initial=structuredClone(s)
  const hub=hubs[0],pivot=new Matrix4()
  const x=s.x+hub.position.x,z=s.z+hub.position.z
  rock.setMatrixAt(0,pivot.makeScale(.18,.17,.15).setPosition(x,s.y,z))
  draw(s)
  const {position,otherPosition}=rock.geometry.attributes
  const point=new Vector3(),other=new Vector3()
  rock.getMatrixAt(0,pivot)
  const form=clastBlend(pivot.elements[12],pivot.elements[14])
  let top=-Infinity
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).lerp(other.fromBufferAttribute(otherPosition,i),form).applyMatrix4(pivot)
    top=Math.max(top,point.y-s.y)
  }
  const lift=hub.position.y-radius
  assert.ok(lift>.04&&Math.abs(top-lift)<.012)
  assert.ok(hubs.slice(1).every(h=>h.position.y===radius))
  const front=root.children.filter(m=>m.morphTargetInfluences&&m.name.includes('SuspensionFront'))
  assert.ok(front.length>0&&front.every(m=>Math.abs(m.morphTargetInfluences[0]-lift)<1e-6))
  assert.deepEqual(s,initial)
  rock.setMatrixAt(0,pivot.makeScale(.32,.5,.32).setPosition(x,s.y,z))
  draw(s)
  assert.equal(hub.position.y,radius+compression)
  draw({...s,airborne:true,offsets:Array(4).fill(-droop)})
  assert.ok(hubs.every(h=>h.position.y===radius-droop))
  rock.count=0
  draw(s)
  assert.ok(hubs.every(h=>h.position.y===radius))
})
