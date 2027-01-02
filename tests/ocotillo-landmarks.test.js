import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import * as THREE from 'three'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {arrival} from '../src/destinations.js'
import {ocotilloLandmarks} from '../src/ocotillo-landmarks.js'
import routes from '../src/dirt-paths.js'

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

const east=[47900,-21524.2,0],west=[47253,-21706,Math.PI]
const discovery=[27589.1,-18746,-2.81],course=[41779,-30413,-.49]
const signStart=arrival('hollywood')
const hollywood=[signStart.x,signStart.z,signStart.heading]
const poleX=24386.3,poleZ=8682.58,poleHeight=3.22
function setup(t){
  const old=globalThis.document,labels=[]
  const c={save(){},restore(){},translate(){},fillRect(){},strokeRect(){},
    beginPath(){},arc(){},moveTo(){},lineTo(){},fill(){},fillText(v){labels.push(v)}}
  globalThis.document={createElement:()=>({getContext:()=>c})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const scene=new THREE.Scene(),update=ocotilloLandmarks(scene,height)
  const floor=(x,z)=>Math.max(height(x,z),update.heightAt(x,z))
  function install([x,z]){
    update(x,z)
    scene.updateMatrixWorld()
    return scene.children[0]
  }
  function run(x,z,heading,target){
    const sim=driver({x,z,heading},floor,()=>({track:1}))
    const s=sim.state
    let advance=0,maxHeight=0
    for(let n=0;n<2050&&advance<target;n++){
      sim.step(1/120,{throttle:.61,brake:0,reverse:0,steer:0})
      advance=(s.x-x)*Math.sin(heading)-(s.z-z)*Math.cos(heading)
      maxHeight=Math.max(maxHeight,s.y-height(s.x,s.z))
    }
    assert.ok(!s.overturned&&Number.isFinite(advance))
    return {advance,s,maxHeight}
  }
  return {scene,update,labels,floor,install,run}
}

test('the two fenced Gas Domes animate over level clay without moving the support surface',t=>{
  const {install,run,update,labels}=setup(t)
  for(const [start,x,z] of [[east,47900,-21538],[west,47253,-21690.8]]){
    const group=install(start)
    const bubbles=group.getObjectByName('Mud bubbles')
    const water=group.getObjectByName('Muddy water')
    const before=bubbles.instanceMatrix.array.slice()
    const y=update.heightAt(x,z)
    assert.ok(y>height(x,z))
    const origin=new THREE.Vector3(x,y+1,z)
    const [wet]=new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0)).intersectObject(water,false)
    assert.ok(wet&&Math.abs(wet.point.y-y-.005)<.001)
    assert.ok(update(start[0],start[1],false,.093))
    assert.notDeepEqual(bubbles.instanceMatrix.array,before)
    assert.equal(update.heightAt(x,z),y)
    assert.equal(update(x+85,z,false,.1),false)
    const {advance,s}=run(...start,14)
    assert.ok(advance>1&&advance<5&&Math.abs(s.speed)<.1)
    const p=update.arrival(x,z)
    assert.ok(Math.hypot(x-p[0],z-p[1])>11)
    assert.deepEqual(update.arrival(...p),p)
    assert.deepEqual(update.arrival(...start),start.slice(0,2))
    assert.ok(update.exclude(x,z))
  }
  assert.ok(labels.includes('GAS DOMES'))
})

test('the actual driver crosses all eleven Truckhaven challenges from both directions',t=>{
  const {install,run,labels,update}=setup(t)
  const group=install(course),surface=group.getObjectByName('Wheel surfaces')
  const exercises=[
    [41776.6,-30391.7,2.63-Math.PI,14,'PYRAMID'],
    [41763.4,-30430.4,2.29-Math.PI,26,'CROSS OVER PEAK'],
    [41717,-30400,-1.52,16,'BO’S BOWL'],
    [41824,-30376,-.19,37.25,'LIL’ WUPPDIDO'],
    [41820,-30401,.2,37.25,'LIL’ TWISTER'],
    [41866,-30434,1.18,24,'KCHP'],
    [41820,-30465,-.26,24,'GET TIRED'],
    [41851,-30507,-.23,24,'LOG JAM'],
    [41829,-30528,-.22,24,'LIL’ RUBICON'],
    [41848,-30568,-.21,22,'FLEX TEST'],
    [41729,-30617,-1.31,26,'HYDRA']
  ]
  for(const [x,z,a,length,title] of exercises){
    assert.ok(labels.includes(title))
    assert.ok(update.exclude(x,z))
    for(const side of [-1,1]){
      const heading=a+side*Math.PI/2,start=length/2+5
      const {advance,maxHeight}=run(x-Math.sin(heading)*start,z+Math.cos(heading)*start,heading,length+9)
      assert.ok(advance>=length+9,title+' stalled after '+advance+' m')
      if(title==='PYRAMID')assert.ok(maxHeight>1.87&&maxHeight<2.42)
      if(title==='CROSS OVER PEAK'){
        assert.ok(maxHeight>5.8&&maxHeight<6.42)
        assert.ok(Math.abs(update.heightAt(x,z)-21.63)<.025)
      }
      if(title==='LIL’ WUPPDIDO')assert.ok(maxHeight>.8&&maxHeight<1.15)
    }
    for(const d of [-2.53,.007,1.836]){
      const u=x+d*Math.cos(a),v=z+d*Math.sin(a)
      const ray=new THREE.Raycaster(new THREE.Vector3(u,100,v),new THREE.Vector3(0,-1,0))
      const hit=ray.intersectObject(surface,false)[0]
      assert.ok(hit&&Math.abs(hit.point.y-update.heightAt(u,v))<.001,title+' mismatched support')
    }
  }
})

test('both surveyed gates stay open, side fences stop the car and buildings constrain arrival and camera',t=>{
  const {install,update,run,labels}=setup(t)
  install(course)
  assert.ok(run(41820,-30695,Math.PI,23).advance>=23)
  assert.ok(run(41595,-30279,0,23).advance>=23)
  const offGate=run(41790,-30695,Math.PI,23)
  assert.ok(offGate.advance<4&&Math.abs(offGate.s.speed)<.1)
  install(discovery)
  assert.ok(labels.includes('DISCOVERY CENTER')&&labels.includes('RANGER STATION'))
  for(const [x,z] of [[27582,-18726],[27498,-18792]]){
    const y=height(x,z)
    assert.ok(update.heightAt(x,z)>y+2.6)
    assert.ok(update.distance(x,y+1.53,z)<0)
    const p=update.arrival(x,z,.2)
    assert.ok(Math.hypot(x-p[0],z-p[1])>4)
    assert.deepEqual(update.arrival(...p,.2),p)
  }
  const block=run(...discovery,24)
  assert.ok(block.advance>8&&block.advance<17&&Math.abs(block.s.speed)<.1)
})

test('nine open barrels fit the reference with four half-buried and the top pair under the flat crest',t=>{
  const {install}=setup(t)
  const group=install(course)
  const a=2.29-Math.PI,c=Math.cos(a),s=Math.sin(a)
  const x=41763.4,z=-30430.4,h=height(x,z)
  const camera=new THREE.PerspectiveCamera(26.4648,1.5,.14,48000)
  camera.position.set(41781.2571,17.05,-30411.5386)
  camera.lookAt(41763.9535,18.93,-30426.6907)
  camera.updateMatrixWorld()
  for(let row=0;row<3;row++)for(let i=0;i<4-row;i++){
    const u=(2*i+row-3)*1.19,y=h+[.164,2.374,4.424][row]
    const front=new THREE.Vector3(x+c*u-s*2.86,y,z+s*u+c*2.86)
    if(row===0)assert.ok(Math.abs(front.y-height(front.x,front.z))<.44)
    const q=front.project(camera)
    assert.ok(Math.abs(600*(1+q.x)-(516+176*i+88*row))<9)
    assert.ok(Math.abs(400*(1-q.y)-[653,484,340][row])<7)
    for(const side of [-1,1])for(let k=0;k<=12;k++){
      const d=k===12?0:1.01*Math.cos(k*Math.PI/6)
      const v=k===12?u:u+1.01*Math.sin(k*Math.PI/6)
      const start=new THREE.Vector3(x+c*v-s*side*3.4,y+d,z+s*v+c*side*3.4)
      const ray=new THREE.Raycaster(start,new THREE.Vector3(s*side,0,-c*side),0,6.8)
      const collisions=ray.intersectObject(group,true)
      assert.equal(collisions.length,0,'blocked pipe row '+row+' at offset '+d)
    }
    // An empty space must not pass the bore test without a real lining.
    const p=new THREE.Vector3(x+c*u,y,z+s*u)
    const [lining]=new THREE.Raycaster(p,new THREE.Vector3(0,1,0)).intersectObject(group,true)
    assert.ok(lining&&Math.abs(lining.distance-1.066)<.005)
  }
})

test('Truckhaven pipe shoulders join the deck, support the wheels and release the shared dust map',t=>{
  const {install,update}=setup(t)
  const group=install(course),drive=group.getObjectByName('Wheel surfaces')
  const map=drive.material.map
  assert.equal(map,group.getObjectByName('Timber and masonry').material.map)
  assert.equal(map.image.width,256)
  assert.ok(map.generateMipmaps)
  const a=2.29-Math.PI,c=Math.cos(a),s=Math.sin(a)
  for(const u of [-8.27,8.27])for(const face of [-1,1]){
    let edge
    for(const v of [2.37,2.39,3.1,3.9,4.65]){
      const x=41763.4+c*u-s*v*face,z=-30430.4+s*u+c*v*face
      const ray=new THREE.Raycaster(new THREE.Vector3(x,80,z),new THREE.Vector3(0,-1,0))
      const [hit]=ray.intersectObject(drive,false)
      const y=update.heightAt(x,z)
      assert.ok(hit&&Math.abs(y-hit.point.y)<.001)
      assert.ok(y>height(x,z)+.4)
      if(v===2.37)edge=y
      if(v===2.39)assert.ok(Math.abs(y-edge)<.03)
      if(v===4.65)assert.ok(y<edge-.65)
    }
  }
  let releases=0
  map.addEventListener('dispose',()=>releases++)
  update(32573,-1431)
  assert.equal(releases,1)
})

test('Cross Over Peak has buried approaches, off-centre clearance and gravel at scale on the inside banks',t=>{
  const {install,update,run}=setup(t)
  const drive=install(course).getObjectByName('Wheel surfaces')
  const a=2.29-Math.PI,c=Math.cos(a),s=Math.sin(a)
  const x=41763.4,z=-30430.4
  const {position,uv}=drive.geometry.attributes
  const p=i=>new THREE.Vector3().fromBufferAttribute(position,i)
  const tex=i=>new THREE.Vector3(uv.getX(i)*3.41,0,uv.getY(i)*3.41)
  for(const side of [-1,1]){
    for(let v=-2;v<=2;v+=.25){
      const X=x+12*side*c-v*s,Z=z+12*side*s+v*c
      assert.ok(update.heightAt(X,Z)<height(X,Z)-.1)
    }
    for(const offset of [-.75,.75]){
      const {advance,maxHeight}=run(x-17.5*side*c-offset*s,z-17.5*side*s+offset*c,a+side*Math.PI/2,34)
      assert.ok(advance>=34&&maxHeight>5.8)
    }
    // A projection only in XZ stretched the aggregate into vertical
    // stripes next to the pipe collars. Check the actual visible faces.
    for(const u of [-4.9,-4.61,4.61,4.9]){
      const eye=new THREE.Vector3(x+c*u-s*side*7,19.1,z+s*u+c*side*7)
      const ray=new THREE.Raycaster(eye,new THREE.Vector3(s*side,0,-c*side))
      const [hit]=ray.intersectObject(drive,false)
      assert.ok(hit&&hit.distance<5)
      const {a:i,b:j,c:k}=hit.face
      const area=p(j).sub(p(i)).cross(p(k).sub(p(i)))
      const scale=tex(j).sub(tex(i)).cross(tex(k).sub(tex(i))).y/area.length()
      assert.ok(area.y>0&&scale>.45&&scale<1.8)
    }
  }
})

test('the visitor area roof spans follow the distinct San Diego D24 ridge profiles',t=>{
  const {install}=setup(t)
  const group=install(discovery)
  for(const [x,z,y,a,w] of [
    [27582,-18726.1,116.46,.319,12],
    [27498.52,-18791.15,121.22,-.662,12],
    [27587.81,-18686.48,114.2,.269,2],
    [27604.81,-18666.2,113.86,-.136,2]
  ])for(const u of [-w,0,w]){
    const eye=new THREE.Vector3(x+u*Math.cos(a),140,z+u*Math.sin(a))
    const ray=new THREE.Raycaster(eye,new THREE.Vector3(0,-1,0))
    const [hit]=ray.intersectObject(group,true)
    assert.ok(hit&&Math.abs(hit.point.y-y)<.16)
  }
})

test('Hollywood & Vine sits on the ridge above the wash with four readable faces',t=>{
  const {install,labels,update,floor}=setup(t)
  const group=install(hollywood),panels=group.getObjectByName('Interpretive panels')
  assert.deepEqual(labels,['HOLLYWOOD','VINE'])
  const x=poleX,z=poleZ,h=height(x,z)
  assert.ok(h-height(24369.55,8684.54)>5)
  assert.ok(h>height(x-1,z)&&h>height(x+2,z))
  assert.ok(update.exclude(x,z))
  assert.ok(update.distance(x,h+1,z)<0)
  assert.ok(floor(x,z)>h+3)
  assert.notDeepEqual(update.arrival(x,z),[x,z])
  assert.equal(panels.geometry.index.count,24)
  for(const [a,y] of [[-.536,poleHeight*.973],[-.536+Math.PI/2,poleHeight*.9086]])for(const side of [-1,1]){
    const normal=new THREE.Vector3(-side*Math.sin(a),0,side*Math.cos(a))
    const eye=new THREE.Vector3(x,h+y,z).addScaledVector(normal,2)
    const ray=new THREE.Raycaster(eye,normal.negate())
    const [hit]=ray.intersectObject(group,true)
    assert.equal(hit.object,panels)
    assert.ok(hit.distance>1.96&&hit.distance<2)
  }
})

test('the crossed signs match the supplied photo from the crest looking over the wash',t=>{
  const {install}=setup(t)
  const group=install(hollywood),panels=group.getObjectByName('Interpretive panels')
  // Use the original photo height. A different aspect ratio simply extends
  // the landscape beyond the cropped frame in either horizontal direction.
  const camera=new THREE.PerspectiveCamera(58.76,2.37,.14,48000)
  const h=height(poleX,poleZ)
  camera.position.set(poleX+1.128*poleHeight,h+.538*poleHeight,poleZ+.394*poleHeight)
  camera.lookAt(poleX,h+.52*poleHeight,poleZ)
  camera.updateMatrixWorld()
  const project=p=>{
    const q=p.project(camera)
    return [219.5+q.x*2.37*339,339-q.y*339]
  }
  const corners=[[259,113],[184,134],[185,108],[259,85],[251,166],[184,143],[184,116],[251,140]]
  corners.forEach(([a,b],i)=>{
    const world=new THREE.Vector3().fromBufferAttribute(panels.geometry.attributes.position,i<4?i:i+8)
      .applyMatrix4(panels.matrixWorld)
    const [u,v]=project(world)
    assert.ok(Math.hypot(u-a,v-b)<6,'photo corner '+i+' projects to '+[u,v])
  })
  const [u,v]=project(new THREE.Vector3(poleX,h,poleZ))
  assert.ok(Math.abs(u-218)<4&&Math.abs(v-601)<6)
  const x=23885,z=8534
  const [px,py]=project(new THREE.Vector3(x,height(x,z),z))
  assert.ok(Math.abs(px-185)<12&&Math.abs(py-283)<10)
  assert.ok(height(x,z)-height(24135,8608)>30)
})

test('the driver can hold the sign view, then drive past the post',t=>{
  const {install,update,floor,run}=setup(t)
  const [x,z,heading]=hollywood
  install(hollywood)
  const sim=driver(signStart,floor,()=>({track:1}))
  const s=sim.state
  for(let i=0;i<600;i++)sim.step(1/120,{throttle:0,brake:0,reverse:0,steer:0})
  assert.ok(Math.hypot(s.x-x,s.z-z)<.025&&!s.overturned)
  const camera=new THREE.PerspectiveCamera(54,16/9,.14,48000)
  chase(camera,s,floor,update.distance)(1/60,{yaw:0,pitch:0,zoom:0})
  camera.updateMatrixWorld()
  const foot=new THREE.Vector3(poleX,height(poleX,poleZ)+.08,poleZ)
  const v=foot.clone().project(camera)
  // The whole pole clears the bonnet and the bottom of the frame.
  assert.ok(Math.abs(v.x)>.42&&Math.abs(v.x)<.75&&v.y>-.67)
  for(let j=1;j<100;j++){
    const a=camera.position.clone().lerp(foot,j/100)
    assert.ok(a.y>height(a.x,a.z))
  }
  assert.ok(run(...hollywood,15).advance>=15)
})

test('landmark views clear the camera, their signs and the existing drive corridors',t=>{
  const {install,update,floor}=setup(t)
  for(const [start,pitch,distance,point,route] of [
    [discovery,.13,8.5,[27582,115.2,-18732],'Ranger Station Road'],
    [course,.13,8.4,[41763.4,21.63,-30430.4],'Holly Road'],
    [east,.33,6.6,[47900,45,-21538],'Gas Dome Trail'],
    [west,.33,6.6,[47253,21.91,-21691],'Gas Dome Trail'],
    [hollywood,signStart.view.pitch,signStart.view.distance,[poleX,height(poleX,poleZ)+poleHeight,poleZ],'Vallecito Creek Road']
  ]){
    const [x,z,heading]=start
    install(start)
    assert.deepEqual(update.arrival(x,z,heading),[x,z])
    const {state}=driver({x,z,heading,view:{pitch,distance}},floor,()=>({track:1}))
    const camera=new THREE.PerspectiveCamera(54,16/9,.14,48000)
    chase(camera,state,floor,update.distance)(1/60,{yaw:0,pitch:0,zoom:0})
    camera.updateMatrixWorld()
    const p=new THREE.Vector3(...point).project(camera)
    assert.ok(Math.abs(p.x)<.8&&p.y>0&&p.y<.8&&p.z<1)
    assert.ok(update.distance(...camera.position.toArray())>.32)
    for(const {points,name} of routes)if(name===route){
      for(let i=1;i<points.length;i++){
        const [a,b]=points[i-1],[u,v]=points[i],d=Math.hypot(u-a,v-b)
        if(Math.hypot(a-x,b-z)>220&&Math.hypot(u-x,v-z)>220)continue
        for(let k=0;k<d;k+=.75)for(const side of [-2,0,2]){
          const q=a+((u-a)*k+(v-b)*side)/d,r=b+((v-b)*k-(u-a)*side)/d
          assert.ok(floor(q,r)-height(q,r)<.085,name+' blocked by prop near '+q+', '+r)
        }
      }
    }
  }
})

test('each site streams as a small batch and releases all temporary data when leaving',t=>{
  const {install,scene,update}=setup(t)
  let releasedShared=false
  update.atlas=new THREE.Texture()
  update.atlas.addEventListener('dispose',()=>{releasedShared=true})
  for(const start of [course,east,west,discovery,hollywood]){
    const [x,z]=start
    const group=install(start)
    assert.equal(scene.children.length,1)
    assert.equal(install(start),group)
    if(start===discovery)assert.ok(group.getObjectByName('Discovery Center trees').count>100)
    let triangles=0,freed=0
    assert.ok(group.children.length<=7)
    for(const child of group.children){
      const {position,normal}=child.geometry.attributes
      assert.ok(position.array.every(Number.isFinite))
      for(let i=0;i<normal.count;i++)assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.98)
      triangles+=child.geometry.index.count/3*(child.count??1)
      child.geometry.addEventListener('dispose',()=>{freed++})
    }
    assert.ok(triangles<94000)
    t.diagnostic(group.name+' '+triangles+' triangles')
    update(32573,-1431)
    assert.equal(releasedShared,false)
    assert.equal(freed,group.children.length)
    assert.equal(scene.children.length,0)
    assert.equal(update.heightAt(x,z),-Infinity)
    assert.equal(update.distance(x,42,z),Infinity)
    assert.deepEqual(update.arrival(x,z),[x,z])
  }
})
