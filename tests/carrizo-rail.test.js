import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import * as THREE from 'three'
import {unpack} from '../src/decode.js'
import {carrizoRail} from '../src/carrizo-rail.js'
import {railStops,railLooks,alignment} from '../src/carrizo-data.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {arrival} from '../src/destinations.js'
import {contains,constrain} from '../src/boundary.js'
import {mapPoint} from '../src/map-pointer.js'

const pages=new Map()
function height(x,z){
  const i=Math.floor(x/2048),j=Math.floor(z/2048),id=i+'_'+j
  if(!pages.has(id)){
    const data=inflateSync(readFileSync(new URL('../public/land/'+id+'.bin',import.meta.url)))
    const n=Math.sqrt(data.length/2)
    pages.set(id,{n,p:unpack(data,n)})
  }
  const {n,p}=pages.get(id)
  const u=(x/2048-i)*(n-1),v=(z/2048-j)*(n-1),a=Math.floor(u),b=Math.floor(v)
  const s=u-a,t=v-b,k=b*n+a
  return (1-t)*(p[k]*(1-s)+p[k+1]*s)+t*(p[k+n]*(1-s)+p[k+n+1]*s)
}


function fixture(id){
  const scene=new THREE.Scene(),update=carrizoRail(scene,height)
  const start=arrival(id)
  update(start.x,start.z)
  scene.updateMatrixWorld()
  return {scene,start,update}
}

test('the upland, western road and sunset starts have stable wheel support',()=>{
  for(const key of ['sunrise','coyote','jasper','sheep','sunset']){
    const pose=arrival(key)
    assert.equal(constrain(pose.x,pose.z,3).blocked,false,key)
    const sim=driver(pose,height,()=>({track:0}))
    const camera=new THREE.PerspectiveCamera(54,16/9,.1,14000)
    const follow=chase(camera,sim.state,height)
    for(const throttle of [0,.42]){
      const input={throttle,steer:0,brake:0,reverse:0,pitch:0,zoom:0,yaw:0}
      for(let i=0;i<360;i++){
        sim.step(1/120,input)
        if(i%4===3)follow(1/30,input)
      }
      const travel=Math.hypot(sim.state.x-pose.x,sim.state.z-pose.z)
      assert.ok(!sim.state.overturned,key)
      assert.ok(throttle?travel>2:travel<.05,key+' displacement '+travel)
      assert.ok(camera.position.y>height(camera.position.x,camera.position.z),key)
      if(key==='sunset'){
        const heading=sim.state.heading,look=camera.getWorldDirection(new THREE.Vector3())
        const forward=look.x*Math.sin(heading)-look.z*Math.cos(heading)
        assert.ok(throttle?forward>.86:forward<.6,'panorama should return to chase on departure')
      }
    }
  }
})

test('the full Carrizo alignment and adjacent ground accept driving and map travel',()=>{
  const points=alignment.flatMap(section=>section.flatMap(row=>row[3]))
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[u,v]=points[i]
    const steps=Math.max(1,Math.ceil(Math.hypot(a-u,b-v)/5))
    for(let j=0;j<=steps;j++){
      const x=a+(u-a)*j/steps,z=b+(v-b)*j/steps
      for(const offset of [-150,0,150]){
        const target=mapPoint({x,z,metres:10},.5+offset/3500,.5)
        assert.ok(target&&Math.abs(target.x-x-offset)<1e-8&&target.z===z)
        assert.equal(constrain(target.x,target.z).blocked,false)
        assert.ok(Number.isFinite(height(target.x,target.z)))
      }
    }
  }
})

test('the truck can cross the old railway exclusion and teleport back onto the crossing',()=>{
  // The old survey line crossed this open terrain around X 26006.
  const pose={x:26014,z:26216.3,heading:-Math.PI/2}
  const sim=driver(pose,height,()=>({track:0}))
  const input={throttle:.65,steer:0,brake:0,reverse:0}
  for(let i=0;i<480;i++)sim.step(1/120,input)
  assert.ok(sim.state.x<26001&&!sim.state.overturned)
  const click=mapPoint({...pose,metres:.5},.5-14/175,.5)
  assert.deepEqual(click,{x:26000,z:pose.z})
  const s=sim.reset({...click,heading:pose.heading})
  assert.equal(s.x,click.x)
  assert.equal(s.z,click.z)
  assert.ok(!s.airborne&&!s.overturned&&Number.isFinite(s.y))
})

test('railway viewpoints settle and release to a real four-second drive',()=>{
  for(const [key] of railStops){
    const pose=arrival(key),[x,y,z,a,b,c,fov]=railLooks[key]
    assert.ok(contains(x,z))
    assert.ok(contains(a,c))
    assert.deepEqual(mapPoint({x:a,z:c,metres:10},.5,.5),{x:a,z:c})
    assert.equal(constrain(a,c,3).blocked,false)
    assert.equal(constrain(pose.x,pose.z,3).blocked,false)
    assert.ok(y-height(x,z)>3)
    const sim=driver(pose,height,()=>({track:0}))
    const drift=()=>Math.hypot(sim.state.x-pose.x,sim.state.z-pose.z)
    const camera=new THREE.PerspectiveCamera(54,16/9,.1,14000)
    const follow=chase(camera,sim.state,height)
    for(const throttle of [0,.5]){
      const input={throttle,steer:0,brake:0,reverse:0,pitch:0,zoom:0,yaw:0}
      for(let i=0;i<480;i++)sim.step(1/120,input)
      follow(1/60,input)
      assert.ok(!sim.state.overturned)
      if(!throttle){
        assert.ok(drift()<.01)
        assert.equal(camera.fov,fov)
        assert.deepEqual(camera.position.toArray(),[x,y,z])
        const look=camera.getWorldDirection(new THREE.Vector3())
        assert.ok(look.dot(new THREE.Vector3(a-x,b-y,c-z).normalize())>.9999)
      }else{
        assert.ok(drift()>6)
        assert.equal(camera.fov,54)
      }
    }
  }
})

test('Goat Canyon follows the lidar curve and brace feet meet the ravine',()=>{
  const {scene}=fixture('goat')
  const g=scene.getObjectByName('Carrizo Gorge 0')
  const beams=g.getObjectByName('Bents, sleepers and ballast')
  const mat=new THREE.Matrix4()
  let contacts=0,high=0
  for(let i=0;i<beams.count;i++){
    beams.getMatrixAt(i,mat)
    const p=new THREE.Vector3(0,-.5,0).applyMatrix4(mat)
    const q=new THREE.Vector3(0,.5,0).applyMatrix4(mat)
    if(p.y-q.y>2&&Math.hypot(p.x-q.x,p.z-q.z)<.30*(p.y-q.y)){
      assert.ok(q.y-height(q.x,q.z)<.04)
      high=Math.max(high,p.y-q.y)
      contacts++
    }
  }
  assert.ok(contacts>160&&high>43)
  const deck=alignment[0][1][3]
  const curve=new THREE.CatmullRomCurve3(deck.map(([x,z])=>new THREE.Vector3(x,0,z)))
  assert.ok(Math.abs(curve.getLength()-194.72)<.15)
  for(const [x,z,y] of [[26408.15,28478.41,694.6],[26484.47,28463.94,693.6],[26537.39,28422.35,692.8]]){
    // Test paired standard-gauge rail heads at actual mesh locations.
    const q=deck.findIndex(([u,v])=>u===x&&v===z)
    const p=curve.getTangent(q/(deck.length-1))
    for(const sign of [-1,1]){
      const origin=new THREE.Vector3(x+sign*.7525*p.z,696,z-sign*.7525*p.x)
      const [hit]=new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0)).intersectObject(g.getObjectByName('Rails and catwalks'))
      assert.ok(hit&&Math.abs(hit.point.y-y)<.17)
    }
  }
})

test('two freight shells agree with measured inclinations and have distinct bearings',()=>{
  const {scene}=fixture('boxcars')
  const mesh=scene.getObjectByName('Fallen freight cars')
  const m=new THREE.Matrix4(),shells=[]
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m)
    const size=new THREE.Vector3().setFromMatrixScale(m)
    if(size.x>2.8&&size.z>2.8&&size.y>14){
      const a=new THREE.Vector3(0,-.5,-.5).applyMatrix4(m)
      const b=new THREE.Vector3(0,.5,-.5).applyMatrix4(m)
      assert.ok(size.y<17&&a.y-b.y>9)
      assert.ok(a.y>=height(a.x,a.z)&&b.y>=height(b.x,b.z))
      shells.push([a,b])
    }
  }
  assert.equal(shells.length,2)
  const [[a,b],[c,d]]=shells
  assert.ok(b.x-a.x>3&&d.x-c.x< -6)
  assert.ok(a.distanceTo(c)>11&&b.distanceTo(d)<6)
  assert.ok(a.distanceTo(new THREE.Vector3(25838.3,654,26507.6))<.3)
  assert.ok(c.distanceTo(new THREE.Vector3(25849.4,650.7,26511.8))<.3)
})

test('the rail corridor streams as bounded instance batches and releases its GPU resources',t=>{
  for(const [key] of railStops){
    const {scene,start,update}=fixture(key)
    const objects=scene.children.flatMap(g=>g.children)
    const owned=new Set(objects)
    let triangles=0,disposed=0
    for(const m of objects){
      assert.ok(m.isInstancedMesh)
      assert.ok(m.instanceMatrix.array.every(Number.isFinite))
      const mx=new THREE.Matrix4()
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,mx)
        assert.ok(mx.determinant()>1e-8)
      }
      owned.add(m.geometry)
      owned.add(m.material)
      if(m.material.map)owned.add(m.material.map)
      triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)*m.count/3
    }
    t.diagnostic(key+' '+objects.length+' batches, '+triangles+' triangles')
    assert.ok(objects.length<=16&&triangles<130000)
    for(const o of owned)o.addEventListener('dispose',()=>disposed++)
    update(start.x,start.z,true)
    assert.equal(disposed,0)
    update(32587,-1326)
    assert.equal(disposed,owned.size)
    assert.equal(scene.children.length,0)
  }
})
