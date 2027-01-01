import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Euler,PerspectiveCamera,Vector3} from 'three'
import {buildFold,collisionHeight} from '../src/fold.js'
import {site,east,north,columns,rows} from '../src/fold-data.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'

const read=name=>readFileSync(new URL('../public/'+name,import.meta.url))
const packed=read('materials/anticline.bin')
const heights=new Float32Array(3*gorgeSide*gorgeSide)
heights.set(unpack(inflateSync(read('land/gorge2.bin')),gorgeSide),2*gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(heights,x,z,0)
const {geometry,contact,wallDistance,select,near,far}=buildFold(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.length),terrain)
const collision=collisionHeight(terrain,contact)

// Mirror the metre-wide strip on the right of the opening view across
// the image midpoint, station +0.61 m. Check the full grid, including
// both sides of each partially buried return, to catch one-post spikes.
for(const [start,end] of [[-12,-11],[12.22,13.22]]){
  test('upper fold flank turns smoothly into the bank at station '+start+' m',()=>{
    const {position:p,color}=geometry.attributes
    const steps=[],bends=[]
    let free=0,maskStep=0
    for(let k=columns;k<p.count-columns;k++){
      const z=p.getZ(k),y=p.getY(k)
      if(z<start||z>end||y<7.5||y>12)continue
      const x=p.getX(k),mask=color.getW(k)
      const gap=site.y+y-terrain(site.x+x*east+z*north,site.z-x*north+z*east)
      if(mask>.065&&gap>=7.5&&gap<=12)free++
      const left=p.getX(k-1),right=p.getX(k+1),up=p.getX(k-columns),down=p.getX(k+columns)
      steps.push(Math.max(Math.abs(x-left),Math.abs(x-right),Math.abs(x-up),Math.abs(x-down)))
      bends.push(Math.max(Math.abs(2*x-left-right),Math.abs(2*x-up-down)))
      for(const d of [-1,1,-columns,columns])maskStep=Math.max(maskStep,Math.abs(mask-color.getW(k+d)))
    }
    steps.sort((a,b)=>a-b)
    bends.sort((a,b)=>a-b)
    assert.ok(free>500,'upper face disappeared into the DEM')
    assert.ok(steps.at(-1)<.20,'isolated depth jump of '+steps.at(-1)+' m')
    assert.ok(steps[Math.floor(steps.length*.5)]>.01,'flattened relief')
    assert.ok(bends[Math.floor(bends.length*.95)]<.065,'noisy depth across adjacent rows or columns')
    assert.ok(maskStep<.055,'single-pixel changes in image support leaked into geometry')
  })
}

test('upper flank treatment preserves packed depth in the surveyed core and vehicle contact at the toe',()=>{
  const {position:p,color,uv}=geometry.attributes
  let core=0
  for(let k=0;k<p.count;k++){
    const u=uv.getX(k),mask=packed[3*k+2]/255
    if(p.getY(k)<2.25)assert.equal(color.getW(k),Math.fround(mask))
    if(u<.192||u>.806||mask<=.68)continue
    assert.equal(p.getX(k),Math.fround(.001*packed.readInt16LE(3*k)))
    core++
  }
  assert.ok(core>79000)
  // Pre-change envelope in mm, from both endpoints through the projecting rib.
  for(const [i,mm] of [[116,-30000],[117,-1511],[223,1201],[320,1636],[407,1039],[417,788],[418,-30000]]){
    assert.equal(Math.round(1000*contact[i]),mm,'contact at column '+i)
  }
})

test('the horizon estimate leaves both open rock and occluded joints in the supported face',()=>{
  const {color}=geometry.attributes
  let open=0,shaded=0
  for(let k=0;k<color.count;k++){
    const sky=color.getY(k)
    assert.ok(sky>=.4599&&sky<=1)
    if(color.getW(k)<.06)assert.equal(sky,1)
    if(color.getW(k)<.74)continue
    if(sky>.98)open++
    if(sky<.76)shaded++
  }
  assert.ok(open>1000&&shaded>1000,'unsupported range of sky visibility '+open+' '+shaded)
})

test('local fold shading separates recessed contacts from rims on a tilted plane',()=>{
  // A 96 mm vertical groove and a horizontal rib, each three posts
  // either side of its centre. Sample away from their crossing.
  const data=new ArrayBuffer(3*columns*rows),grid=new DataView(data)
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const k=3*(i+j*columns)
    const cut=Math.max(0,3-Math.abs(i-200))
    const crest=Math.max(0,3-Math.abs(j-125))
    grid.setInt16(k,17*(i-280)-8*(j-152)-32*cut+32*crest,true)
    grid.setUint8(k+2,255)
  }
  const {color}=buildFold(data).geometry.attributes
  const factor=(i,j)=>color.getZ(i+j*columns)
  assert.equal(factor(280,225),1,'a sloping plane is neutral')
  assert.ok(factor(200,225)<.87,'the groove floor lost its shadow')
  assert.ok(factor(280,125)>1.02,'the projecting lip disappeared')
  assert.equal(factor(210,225),1,'joint shading leaked onto the adjacent plane')
})

test('the packed arch retains both shadowed contacts and undisturbed stone',()=>{
  const {position:p,color}=geometry.attributes
  let samples=0,cut=0,rim=0,flat=0
  for(let k=0;k<p.count;k++){
    const factor=color.getZ(k),mask=color.getW(k)
    assert.ok(factor>=.63&&factor<=1.12,'unbounded local shading')
    if(mask<.12)assert.equal(factor,1,'buried edge acquired a false seam')
    if(mask<.74||p.getY(k)<.35||p.getY(k)>5.8||Math.abs(p.getZ(k))>4.7)continue
    samples++
    if(factor<.84)cut++
    if(factor>1.05)rim++
    if(Math.abs(factor-1)<.003)flat++
  }
  assert.ok(samples>12000)
  assert.ok(cut>.025*samples&&cut<.18*samples,'too little or too much joint shadow')
  assert.ok(rim>.03*samples&&rim<.2*samples,'too little or too much rim contrast')
  assert.ok(flat>.2*samples,'flat stone lost its neutral tone')
})

test('both fold resolutions separate the buried return from the measured core',()=>{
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
