// Run node scripts/edge-phase.mjs [path/to/strata.glsl] from the repository root.
// CPU diagnostic for docs/screenshots/wind-caves-corner.jpg, the left sloping
// seam above the windshield in the parked ?check=lower view. This estimates
// sensitivity of the procedural normal to a one-pixel change of derivative
// group. It omits the small vertex detail, other channels and final lighting.
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Vector3, PerspectiveCamera, Raycaster} from 'three'
import {readShelves} from '../src/shelves.js'
import assert from 'node:assert/strict'
import {strataSampler,percentile} from './strata-sampler.mjs'

const column=strataSampler(process.argv[2])
const {fround:f,min,max}=Math
const camera=new PerspectiveCamera(54,1701/1097,.14,48000)
// Fixed by chase() in scripts/cliff-support.mjs, vehicle settled on packed DEM.
camera.position.set(32430.77843888,146.94148033,-766.88707670)
camera.quaternion.set(.1045024351,-.3173613486,.035211861,.9418710848)
camera.updateMatrixWorld()
const buf=inflateSync(readFileSync('public/land/cliffs/lower-reach.bin'))
const [wall]=readShelves(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),1).blocks
const vertices=Array.from({length:wall.geo.attributes.position.count},(_,i)=>{
  const p=new Vector3().fromBufferAttribute(wall.geo.attributes.position,i)
  p.x=f(p.x+wall.x)
  p.z=f(p.z+wall.z)
  return p
})
const faces=[],indices=wall.geo.index.array
for(let i=0;i<indices.length;i+=3){
  const tri=[0,1,2].map(k=>vertices[indices[i+k]])
  if(tri.some(p=>p.x>32437&&p.x<32442&&p.z< -777&&p.z> -781&&p.y>148&&p.y<151))faces.push(tri)
}
const eye=new Raycaster(),point=new Vector3(),samples=new Map()
function sample(x,y){
  const key=x+1701*y
  if(samples.has(key))return samples.get(key)
  eye.setFromCamera({x:(x+.5)*2/1701-1,y:1-(y+.5)*2/1097},camera)
  let range=Infinity,p
  for(const [a,b,c] of faces)if(eye.ray.intersectTriangle(a,b,c,false,point)){
    const r=point.distanceTo(camera.position)
    if(r<range){range=r;p=point.clone()}
  }
  assert.ok(p,'seam needs to be inside the scanned wall')
  // For a ~15 m range, a pixel covers ~1.4 cm. Approximate the projection
  // to the oblique face at a constant 1.7 cm footprint across the sample.
  const {side,channels:[h,,,intact]}=column(p.x,p.z,.017)(p.y)
  const item={p,h,intact,side}
  samples.set(key,item)
  return item
}
function normal(x,y,phase){
  const a=x-(phase^(x&1)), b=y-(phase^((y+1)&1))
  const {p,intact}=sample(x,y)
  const dx=(sample(a+1,y).h-sample(a,y).h)/p.distanceTo(sample(x+1,y).p)
  const dy=(sample(x,b+1).h-sample(x,b).h)/p.distanceTo(sample(x,y+1).p)
  // Unit exposure in the local tangent frame. Same nonlinear slope limit
  // as surface.glsl, neglecting obliquity between derivative directions.
  const s=(1-.41*intact)/Math.sqrt(1+1.27*(dx*dx+dy*dy))
  return new Vector3(s*dx,s*dy,1).normalize()
}
const changes=[],depths=[]
for(let y=545;y<597;y++){
  // Trace of the diagonal joint on the screenshot, allowing 14 px per side.
  const centre=Math.round(820-.565*(y-540)),row=[]
  for(let x=centre-14;x<=centre+14;x++){
    const {side,h}=sample(x,y)
    if(side>.2)continue
    row.push(h)
    changes.push(normal(x,y,0).angleTo(normal(x,y,1))*180/Math.PI)
  }
  if(row.length>2)depths.push(max(...row)-min(...row))
}

const p90=percentile(changes,.90),p99=percentile(changes,.99),relief=percentile(depths,.5)
console.log({count:changes.length,p90,p99,over12:changes.filter(x=>x>12).length/changes.length,relief})
assert.ok(changes.length>1000&&depths.length>=48,'check estimated pose and support')
assert.ok(p90<15&&p99<27,'large jumps between pairs of fragment derivatives')
assert.ok(relief>.075,'cross joint flattened to remove artifacts')
