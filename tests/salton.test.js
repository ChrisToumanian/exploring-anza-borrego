import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {PerspectiveCamera,Vector3} from 'three'
import {horizonSize as n,horizonStep as cell,west,north,seaLevel,earthRadius} from '../src/salton.js'
import {inspectionStart,fieldCamera} from '../src/inspection.js'
import {unpack} from '../src/decode.js'
import {contains} from '../src/boundary.js'

const bytes=readFileSync(new URL('../public/land/salton.bin',import.meta.url))
const dem=unpack(inflateSync(bytes),n)
const sample=(x,z)=>dem[Math.round((x-west)/cell)+n*Math.round((z-north)/cell)]
const wet=h=>h===-128

test('Sentinel-2 open water is confined to the distant Salton basin',()=>{
  let cells=0
  for(let i=0;i<dem.length;i++){
    if(!wet(dem[i]))continue
    cells++
    assert.ok(!contains(west+(i%n)*cell,north+Math.floor(i/n)*cell))
  }
  const area=cells*cell**2/1e6
  assert.ok(area>760&&area<785)
  assert.ok(Math.abs(seaLevel-(-242.60+2.113)*.3048)<.01)
  // The hydro-flattened USGS survey includes older, wider shorelines.
  // This dry playa and adjacent water are both below ordinary sea level.
  assert.ok(sample(55500,-32600)<-70&&!wet(sample(55500,-32600)))
  assert.ok(wet(sample(56000,-32600))&&wet(sample(67200,-21000)))
  assert.ok(sample(78000,-54000)>700)
})

// Columns of the packed far DEM, in angular slope from the eye. Keep the
// highest foreground obstruction and apply the same Earth drop to land
// and water. This tests geometry independent of colour and camera exposure.
function visibleBand(x,y,z,bearing){
  let bank=-Infinity,open=0,first=Infinity,last=0
  for(let d=cell;d<68000;d+=cell){
    const h=sample(x+d*Math.sin(bearing),z-d*Math.cos(bearing))
    const angle=((wet(h)?seaLevel:h)-y)/d-d/(2*earthRadius)
    if(wet(h)){
      first=Math.min(first,d)
      last=d
      open=Math.max(open,angle-bank)
    }else bank=Math.max(bank,angle)
  }
  return {first,last,open}
}

test('the NE ridge sees a narrow band across the original far plane',()=>{
  const lens=new PerspectiveCamera()
  fieldCamera(lens,'salton')
  const {x,y,z}=lens.position
  const dir=lens.getWorldDirection(new Vector3())
  const {first,last,open}=visibleBand(x,y,z,Math.atan2(dir.x,-dir.z))
  assert.ok(first>35000&&first<38000&&last>56000)
  assert.ok(open>.007&&open<.011)
})

test('the low Split Mountain Road view is screened by intervening terrain',()=>{
  const {x,z}=inspectionStart('pavement')
  // Include the direct bearing to open water, not just the road heading.
  for(const degrees of [20,30,45,55,62,66]){
    const {first,open}=visibleBand(x,52,z,degrees*Math.PI/180)
    assert.ok(Number.isFinite(first))
    assert.equal(open,0)
  }
})
