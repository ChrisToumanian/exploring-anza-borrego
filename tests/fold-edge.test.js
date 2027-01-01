import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Euler,PerspectiveCamera,Vector3} from 'three'
import {buildFold,collisionHeight} from '../src/fold.js'
import {site,east,north,columns} from '../src/fold-data.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'

const read=name=>readFileSync(new URL('../public/'+name,import.meta.url))
const packed=read('materials/anticline.bin')
const {geometry,contact,wallDistance,select,near,far}=buildFold(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length))
const heights=new Float32Array(3*gorgeSide*gorgeSide)
heights.set(unpack(inflateSync(read('land/gorge2.bin')),gorgeSide),2*gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(heights,x,z,0)
const collision=collisionHeight(terrain,contact)

test('both fold resolutions separate the translucent fringe from the solid depth pass',()=>{
  for(const index of [far,near]){
    select(index)
    const [inner,edge]=geometry.groups
    assert.ok(inner.count>0&&edge.count>0)
    assert.equal(inner.materialIndex,0)
    assert.equal(edge.materialIndex,1)
    assert.equal(inner.count,edge.start)
    assert.equal(inner.count+edge.count,index.count)
    for(let k=0;k<inner.count;k++){
      const i=index.array[k]
      assert.ok(geometry.attributes.color.getW(i)>.74&&geometry.attributes.uv.getX(i)<.806)
    }
  }
})

test('the collision profile covers the projecting rib without isolated barriers in the feathered mask',()=>{
  const {position,color}=geometry.attributes
  const first=contact.findIndex(r=>r>-30),last=contact.findLastIndex(r=>r>-30)
  assert.ok(first>0&&first<last&&last<columns-1)
  for(let i=first;i<=last;i++)assert.ok(contact[i]>-30,'missing column '+i)
  for(let k=0;k<position.count;k++){
    const y=position.getY(k)
    if(y>0&&y<2.25&&color.getW(k)>.68)assert.ok(contact[k%columns]>=position.getX(k))
  }
})

// Actual body-space points from the rear spare (source 77) and the
// upper rear corner (84) that previously entered the rock at this seam.
const rear=[[.424,1.032,2.077],[.318,1.419,2.110],[.470,1.743,1.841]]
for(const [along,yaw] of [[-6.5,0],[-7.791,-.2],[-9.371,-.4]]){
  test('reversing into the fold at '+yaw+' rad keeps the spare, body and camera clear',()=>{
    const start={x:site.x+7*east+along*north,z:site.z-7*north+along*east,heading:Math.atan2(east,north)+yaw}
    const {state:s,step}=driver(start,collision,()=>({track:0}))
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,s,terrain,wallDistance)
    const input={steer:0,brake:0,throttle:0,reverse:.55,yaw:0,pitch:0,zoom:0}
    const rotation=new Euler(),point=new Vector3()
    for(let tick=0;tick<440;tick++){
      step(1/120,input)
      follow(1/120,input)
      rotation.set(s.pitch,-s.heading,s.roll,'YXZ')
      for(const q of rear){
        point.fromArray(q).applyEuler(rotation).add(s)
        assert.ok(wallDistance(point.x,point.y,point.z)>.03,'rear clip at tick '+tick)
      }
      const {x,y,z}=camera.position
      assert.ok(wallDistance(x,y,z)>.27&&y>terrain(x,z)+.58)
    }
    assert.ok(Math.hypot(s.x-start.x,s.z-start.z)>3)
    assert.ok(Math.abs(s.speed)<.1&&s.slip>.45)
  })
}
