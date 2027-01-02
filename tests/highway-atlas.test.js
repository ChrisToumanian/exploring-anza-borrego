import test from 'node:test'
import assert from 'node:assert/strict'
import paved from '../src/highways.json' with {type:'json'}
import {decks} from '../src/openings.js'
import {trails} from '../src/trails.js'

// Read the packed bytes sent to the GPU, with the same origin, page size,
// station and unsigned RG8 word convention as highway.glsl.
function decoder(roads){
  const {data,width}=roads.texture.image
  const start=2*width*width
  const word=k=>data[start+2*k]+256*data[start+2*k+1]
  return (x,z)=>{
    const u=Math.floor(x/64),v=Math.floor(z/64)
    const page=word((u>>3)+32+176*((v>>3)+84))
    if(!page)return
    const entry=word(22528+64*(page-1)+(u&7)+8*(v&7))
    if(!entry)return
    const first=81920+(entry-1)*6,count=word(first+4)&255
    let hit
    for(let k=first;k<first+6*count;k+=6){
      const a=word(k)/128,b=word(k+1)/128
      const dx=word(k+2)/128-a,dz=word(k+3)/128-b
      const p=x-u*64+224-a,q=z-v*64+224-b
      const length=Math.hypot(dx,dz)
      const t=Math.max(0,Math.min(length,(p*dx+q*dz)/length))
      const d=Math.hypot(p-t*dx/length,q-t*dz/length)
      if(d>12||hit&&d>=hit.d)continue
      const meta=word(k+4),gaps=word(k+5)
      const phase=(t+(meta>>8)*14.6304/255)%14.6304
      hit={d,kind:gaps&3,phase,side:Math.sign(q*dx-p*dz),
        bare:t<((gaps>>2)&127)/16||length-t<(gaps>>9)/16}
    }
    return hit
  }
}

test('one remote road page covers the entire highway network across both lane edges',t=>{
  const roads=trails()
  roads.update(32575,-1420) // unpaved Fish Creek, far from all these roads
  const read=decoder(roads)
  let total=0,worst=0,overlap=0
  for(const {points} of paved){
    for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],[a,b]=points[j]
      const len=Math.hypot(a-x,b-z),dx=(a-x)/len,dz=(b-z)/len
      const n=Math.ceil(len/7)
      for(let i=0;i<=n;i++)for(const side of [-3.8,0,3.8]){
        const k=len*i/n
        const p=x+k*dx-side*dz,q=z+k*dz+side*dx
        const probe=read(p,q)
        assert.ok(probe&&probe.d<=Math.abs(side)+.006,`uncovered pavement at ${p},${q}`)
        // The nearest road can be even closer at bends and intersections.
        if(!side)worst=Math.max(worst,probe.d)
        else if(probe.d<3.794)overlap++
        total++
      }
    }
  }
  assert.ok(overlap<total*.04)
  t.diagnostic(total+' pavement probes, peak centreline offset '+(worst*1000).toFixed(2)+' mm')
})

test('wide raster updates preserve the vector index and the eight deck exceptions',()=>{
  const roads=trails(),read=decoder(roads)
  const {data,width}=roads.texture.image
  const atlas=data.subarray(2*width*width,2*width*(width+192))
  roads.update(-1015,-14520)
  const first=atlas.slice()
  for(const [x,z] of [[32575,-1420],[29200,-18300],[43000,-35720],[67000,-15800],[-1030,-14520]]){
    roads.update(x,z)
    assert.deepEqual(atlas,first)
    for(const p of decks){
      const d=read(p.x+p.dx*p.len*.5,p.z+p.dz*p.len*.5)
      assert.ok(d.d<.006&&d.kind===3)
    }
  }
})

test('the SR 86 lane pattern stays on station as projected fragments cross tile edges',()=>{
  const roads=trails(),read=decoder(roads)
  roads.update(10000,0)
  for(const route of paved.filter(line=>line.name==='State Route 86')){
    let s=0,checked=0
    for(let j=1;j<route.points.length;j++){
      const [x,z]=route.points[j-1],[a,b]=route.points[j]
      const len=Math.hypot(a-x,b-z),dx=(a-x)/len,dz=(b-z)/len
      for(let k=8;k<len-8;k+=9){
        for(const side of [-3.27,3.27]){
          const q=read(x+dx*k-dz*side,z+dz*k+dx*side)
          assert.ok(q.kind===2||q.kind===3)
          assert.equal(q.side,Math.sign(side))
          assert.ok(!q.bare)
          const phase=Math.abs(q.phase-(s+k)%14.6304)
          assert.ok(Math.min(phase,14.6304-phase)<.04)
          checked++
        }
      }
      s+=len
    }
    assert.ok(checked>5000)
  }
  assert.equal(read(...paved[4].points[1]).kind,1)
  assert.ok(read(...paved[8].points[0]).bare)
})
