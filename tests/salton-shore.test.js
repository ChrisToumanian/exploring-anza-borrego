import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {inflateSync} from 'node:zlib'
import {DataUtils,MathUtils} from 'three'
import sharp from 'sharp'
import {constrain,contains} from '../src/boundary.js'
import {unpack} from '../src/decode.js'
import {midrange} from '../src/midrange.js'
import {earthRadius,horizonSize,horizonStep,west,north,seaLevel,shoreGrid,loadShore} from '../src/salton.js'

const read=name=>readFileSync(new URL('../public/land/'+name,import.meta.url))
const horizon=unpack(inflateSync(read('salton.bin')),horizonSize)
const fine=inflateSync(read('shore.bin'))
const {w,d,step,x:x0,z:z0}=shoreGrid
const {lerp,smoothstep}=MathUtils

test('the July lake includes the northwest arm and stays outside every driving contact',()=>{
  assert.equal(fine.length,w*d)
  let wet=0,northwest=0,clearance=Infinity
  for(let k=0;k<fine.length;k++){
    if(fine[k]<=128)continue
    const x=x0+k%w*step,z=z0+Math.floor(k/w)*step
    wet++
    if(x<43000)northwest++
    if(fine[k-1]>128&&fine[k+1]>128&&fine[k-w]>128&&fine[k+w]>128)continue
    const hit=constrain(x,z,0)
    clearance=Math.min(clearance,Math.hypot(x-hit.x,z-hit.z))
  }
  const km2=step*step/1e6
  assert.ok(wet*km2>770&&wet*km2<783)
  assert.ok(northwest*km2>54&&northwest*km2<60)
  // Include the shore apron and one complete cell of interpolation.
  assert.ok(clearance>992+448+step)
})

test('the optional 64 m shore and fallback keep both axes aligned in the shared mask layer',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(read('shore.bin')))
  const mask=await loadShore('/')
  assert.deepEqual(Buffer.from(mask),fine)
  const m=midrange(assert.fail,[],assert.fail,[])
  const playa=new Uint8Array(512*342)
  const side=m.uniforms.midDEM.value.image.width
  const metres=(i,j)=>DataUtils.fromHalfFloat(m.uniforms.midDEM.value.image.data[9*side*side+i*side+j])
  m.masks(horizon,playa,mask)
  for(let i=0;i<w;i+=5)for(let j=0;j<d;j+=7)assert.equal(metres(i,j),(fine[j*w+i]-128)*4)
  assert.ok(metres((42624-x0)/step,(-43776-z0)/step)>0)

  t.mock.method(console,'warn',()=>{})
  fetch.mock.mockImplementation(async()=>new Response(new Uint8Array([0,1,2])))
  const fallback=await loadShore('/')
  assert.equal(fallback,null)
  m.masks(horizon,playa,fallback)
  // Check all the old survey posts, including the previously clipped arm.
  const ratio=horizonStep/step
  for(let i=0;i<w;i+=ratio)for(let j=0;j<d;j+=ratio){
    const u=(x0+i*step-west)/horizonStep,v=(z0+j*step-north)/horizonStep
    assert.equal(metres(i,j)>0,horizon[u+v*horizonSize]===-128)
  }
  m.dispose()
})

function bilinear(a,n,x,z) {
  const u=Math.floor(x),v=Math.floor(z),k=u+v*n
  return lerp(lerp(a[k],a[k+1],x-u),lerp(a[k+n],a[k+n+1],x-u),z-v)
}

test('the water spans both legacy hydroflats and is visible from Harves Lane and S22',()=>{
  const base=unpack(inflateSync(read('ranges.bin')),5120)
  const height=(x,z)=>bilinear(base,5120,(x+18432)/20,(z+61440)/20)
  const coast=(x,z)=>(bilinear(fine,w,(x-x0)/step,(z-z0)/step)-128)*4
  const surface=(x,z)=>lerp(height(x,z),seaLevel,smoothstep(coast(x,z),-116,0))
  assert.equal(height(42624,-43776),-72.5)
  assert.equal(height(43584,-43776),-70.25)
  assert.equal(surface(42624,-43776),seaLevel)
  assert.equal(surface(43584,-43776),seaLevel)
  assert.equal(surface(55500,-32600),height(55500,-32600))

  // These first crossings remain inside the 20 m elevation grid. Stop
  // before the blend to the 192 m horizon starts, or at the old cutoff.
  for(const [x,y,z,bearing,limit,first,span] of [
    [39985,3,-40953,19,9000,4064,.009],
    [38613,111,-32249,68,14700,12064,.002]
  ]){
    assert.ok(contains(x,z))
    let edge=Infinity,bank=-Infinity,angle=0
    for(let r=64;r<limit;r+=32){
      const p=x+r*Math.sin(bearing*Math.PI/180),q=z-r*Math.cos(bearing*Math.PI/180)
      const a=(surface(p,q)-y)/r-smoothstep(r,1000,5000)*r/(2*earthRadius)
      if(coast(p,q)>0){
        edge=Math.min(r,edge)
        angle=Math.max(angle,a-bank)
      }else bank=Math.max(bank,a)
    }
    assert.ok(Math.abs(first-edge)<128)
    assert.ok(angle>span)
  }
})

test('sunset relief stays registered to the USGS slopes on each side of the basin',async()=>{
  const {data,info}=await sharp(read('ranges-dusk.webp')).removeAlpha().raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],[2048,1920,3])
  // Use the independent, coarser DEM at its exact shared posts. On steep
  // land, west-southwest facing slopes should be lighter than the backs.
  const offsets=[0,3,-3,3*info.width,-3*info.width]
  for(const [minX,maxX,minZ,maxZ] of [[-2000,30000,-45000,-33000],[57000,94000,-67500,-33500]]){
    const front=offsets.map(()=>0),back=offsets.map(()=>0)
    let nFront=0,nBack=0
    for(let z=north;z<=maxZ;z+=horizonStep)for(let x=west;x<=maxX;x+=horizonStep){
      if(x<minX||z<minZ)continue
      const k=(x-west)/horizonStep+(z-north)/horizonStep*horizonSize
      if(horizon[k]<70)continue
      const dx=horizon[k+1]-horizon[k-1],dz=horizon[k+horizonSize]-horizon[k-horizonSize]
      const exposure=(dx-.54*dz)/(2*horizonStep)
      if(Math.abs(exposure)<.16)continue
      const index=(x+23552)/64+info.width*(z+79872)/64
      const sums=exposure>0?front:back
      if(exposure>0)nFront++
      else nBack++
      offsets.forEach((offset,i)=>{
        const j=3*(index+offset)
        sums[i]+=.3*data[j]**2+.57*data[j+1]**2+.13*data[j+2]**2
      })
    }
    assert.ok(Math.min(nFront,nBack)>100)
    const [aligned,...shifted]=front.map((light,i)=>(light/nFront)/(back[i]/nBack))
    assert.ok(aligned>1.3)
    assert.ok(aligned>Math.max(...shifted)+.02)
  }
})
