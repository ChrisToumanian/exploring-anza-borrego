import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {PerspectiveCamera,Vector3} from 'three'
import {inspectionStart} from '../src/inspection.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {readSection} from '../src/cliff-volume.js'
import {contains} from '../src/boundary.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {trails} from '../src/trails.js'
import {createSoil} from '../src/soil.js'

const load=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const high=new Float32Array(3*gorgeSide*gorgeSide)
for(let i=0;i<3;i++)high.set(unpack(load('gorge'+i),gorgeSide),i*gorgeSide*gorgeSide)
// All views and their runouts are inside the full-strength half-metre grid.
const heightAt=(x,z)=>gorgeHeight(high,x,z,0)
const roads=trails()
const soilAt=createSoil(heightAt,roads)
const surfaceAt=(x,z)=>({track:roads.mask(x,z)})

// Same sparse brick addressing as cliff-volume.glsl. Check the fitted laser
// normal at the nearest survey sample, since a steep DEM can lack lidar detail.
function confidence({x,y,z}){
  const id=Math.floor((z+4608)/512)
  const bytes=load('cliffs/section'+id)
  const {directory,data}=readSection(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),id)
  const p=[x-32000,y-104,z+4608-id*512]
  const [i,j,k]=p.map(v=>Math.floor(v/8))
  const brick=directory[i+176*(j+36*k)]-1
  assert.ok(brick>=0,'missing survey brick')
  const [u,v,w]=p.map(c=>Math.round(c%8))
  const a=9*(brick%28)+u,b=9*(Math.floor(brick/28)%28)+v,c=9*Math.floor(brick/784)+w
  const offset=4*(a+252*(b+252*c))
  return Math.hypot(data[offset]-128,data[offset+1]-128,data[offset+2]-128)/127
}

test('inspection stops leave existing previews and the default start alone',()=>{
  for(const key of [null,'','jump','gorge','wall6','constructor'])assert.equal(inspectionStart(key),undefined)
})

for(const [index,side] of [1,-1,-1,1,1].entries()){
  const key='wall'+(index+1)
  test(key+' frames a surveyed cliff with room to drive out',()=>{
    const start=inspectionStart(key)
    if(index)assert.ok(start.z>inspectionStart('wall'+index).z+300)
    assert.ok(contains(start.x,start.z))
    roads.update(start.x,start.z)
    const {state:s,step}=driver(start,heightAt,surfaceAt,soilAt,roads.pavement)
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,s,heightAt)
    const controls={steer:0,throttle:0,reverse:0,brake:0,yaw:0,pitch:0,zoom:0}
    follow(1/60,controls)
    camera.updateMatrixWorld()
    const eye=camera.position
    assert.ok(Math.hypot(eye.x-s.x,eye.z-s.z)>8,'camera boom obstructed')
    assert.ok(Math.max(Math.abs(s.pitch),Math.abs(s.roll))<.06)

    // Sightline a quarter of the screen in from the chosen side, above the car.
    const dir=new Vector3(side*.5,.4,.5).unproject(camera).sub(eye).normalize()
    const point=new Vector3()
    for(let d=.05;d<6;d+=.05){
      point.copy(eye).addScaledVector(dir,d)
      if(heightAt(point.x,point.z)>=point.y)break
    }
    const {x,y,z}=point
    assert.ok(heightAt(x,z)>=y&&point.distanceTo(eye)>1,'wall should be 1–6 m away')
    const slope=Math.hypot(heightAt(x+.4,z)-heightAt(x-.4,z),heightAt(x,z+.4)-heightAt(x,z-.4))/.8
    assert.ok(slope>4,'shallow face')
    assert.ok(confidence(point)>.5,'weak laser coverage')

    // One second parked, then 4.25 s on the 300Tdi torque curve.
    // A sandy runout can take up to 5 s to cover the same 35 metres.
    let sandy=false
    for(let tick=0;tick<720;tick++){
      if(tick===120)controls.throttle=1
      step(1/120,controls)
      sandy||=s.softness>.25
      if(tick%2===0)follow(1/60,controls)
      assert.ok(!s.airborne&&eye.y-heightAt(eye.x,eye.z)>1)
      if(tick>=629&&(!sandy||Math.hypot(s.x-start.x,s.z-start.z)>35))break
    }
    assert.ok(Math.hypot(s.x-start.x,s.z-start.z)>35&&s.speed>12)
  })
}
