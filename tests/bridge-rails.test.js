import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {bridgeRails} from '../src/bridge-rails.js'
import {roadFurniture} from '../src/roadside.js'
import {driver} from '../src/drive.js'
import bridges from '../src/bridges.json' with {type:'json'}
import highways from '../src/highways.json' with {type:'json'}

test('every bridge has finite local geometry clear of traffic and sign supports',()=>{
  const scene=new Scene(),rails=bridgeRails(scene,()=>350)
  const furniture=roadFurniture()
  const point=new Vector3()
  let road=Infinity,clearance=Infinity
  for(const {way,a:[x,z],b:[u,v],route,segment} of bridges){
    rails(x,z)
    const mesh=scene.children.find(m=>m.name==='Bridge '+way)
    assert.ok(mesh.userData.detail)
    mesh.updateMatrixWorld()
    const {position,normal}=mesh.geometry.attributes
    const nearby=furniture.filter(p=>Math.hypot(x-p.x,z-p.z)<Math.hypot(x-u,z-v)+30)
    const path=highways[route].points
    for(let j=0;j<position.count;j++){
      const n=point.fromBufferAttribute(normal,j).length()
      if(!(n>.99&&n<1.01))assert.fail('Invalid normal on bridge '+way)
      const {x:gx,y,z:gz}=point.fromBufferAttribute(position,j).applyMatrix4(mesh.matrixWorld)
      if(!(y>349.5&&y<351))assert.fail('Invalid elevation on bridge '+way)
      for(const p of nearby){
        const radius={post:.07,shield:.46,guide:1.76}[p.kind]??.5
        clearance=Math.min(clearance,Math.hypot(gx-p.x,gz-p.z)-radius)
      }
      // Check adjacent legs as well as the straight deck underneath.
      for(let k=segment-1;k<=segment+1;k++){
        const [a,b]=path[k],[c,d]=path[k+1],dx=c-a,dz=d-b
        const t=Math.max(0,Math.min(1,((gx-a)*dx+(gz-b)*dz)/(dx*dx+dz*dz)))
        road=Math.min(road,Math.hypot(gx-a-t*dx,gz-b-t*dz))
      }
    }
  }
  assert.ok(road>4.65)
  assert.ok(clearance>.4)
})

test('the bridge stays seated through page arrivals, detail switches and departure',()=>{
  let ground=120
  const scene=new Scene(),rails=bridgeRails(scene,()=>ground)
  const {a:[x,z]}=bridges[0]
  rails(x,z)
  const [mesh]=scene.children
  const vertex=()=>mesh.geometry.attributes.position.getY(0)
  const before=vertex()
  const original=mesh.geometry
  rails(x+1,z)
  assert.equal(mesh.geometry,original)
  ground+=4
  rails(x,z,true)
  assert.equal(vertex(),before+4)
  rails(x-350,z)
  assert.ok(!mesh.userData.detail)
  assert.ok(mesh.geometry.index.count<original.index.count/4)
  let disposed=false
  mesh.geometry.addEventListener('dispose',()=>{disposed=true})
  rails(x-800,z)
  assert.ok(disposed)
  assert.equal(scene.children.length,0)
})

test('the collision query leaves the deck open and stops the Defender at the rail before rendering',()=>{
  const rails=bridgeRails(new Scene(),()=>100)
  const ground=(x,z)=>Math.max(100,rails.heightAt(x,z))
  for(const {route,a:[x,z],b:[u,v]} of bridges){
    const len=Math.hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len
    for(const side of [-1,1]){
      const cx=(x+u)/2,cz=(z+v)/2
      assert.equal(ground(cx-side*dz*3.8,cz+side*dx*3.8),100)
      const offset=(route===0?5:5.36)*side
      assert.equal(ground(cx-dz*offset,cz+dx*offset),100.914)
      if(route!==0)continue
      for(const s of [len/2,-9]){
        const a=x+dx*s,b=z+dz*s
        const sim=driver({x:a,z:b,heading:Math.atan2(-dz*side,-dx*side)},ground,()=>({track:1}),()=>0,()=>1)
        for(let k=0;k<420;k++)sim.step(1/120,{throttle:1,steer:0,brake:0,reverse:0})
        const travel=Math.hypot(sim.state.x-a,sim.state.z-b)
        assert.ok(travel>2.45&&travel<3)
        assert.ok(Math.abs(sim.state.speed)<.01)
      }
    }
  }
})
