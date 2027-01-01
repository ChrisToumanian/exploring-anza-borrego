import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {kneesGeometry,kneesWeight} from '../src/knees.js'

const file=new URL('../public/land/knees.bin',import.meta.url)
const bytes=inflateSync(readFileSync(file))
const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
const geometry=kneesGeometry(data)
const {position,normal,strata}=geometry.attributes

test('Elephant Knees forms one continuous, upward triangulation inside the overlap',()=>{
  const indices=geometry.index.array,edges=new Set()
  const p=position.array
  let area=0
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
    const cross=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])
    assert.ok(cross>0,'Reversed or collapsed face')
    area+=cross/2
    for(let k=0;k<3;k++){
      const u=indices[i+k],v=indices[i+(k+1)%3]
      if(!edges.delete(v*65536+u))edges.add(u*65536+v)
    }
  }
  assert.equal(area,1408*1024)
  let perimeter=0
  for(const edge of edges){
    const u=Math.floor(edge/65536)*3,v=(edge%65536)*3
    const side=p[u]===p[v]&&(p[u]===31488||p[u]===32896)
    const end=p[u+2]===p[v+2]&&(p[u+2]===352||p[u+2]===1376)
    assert.ok(side||end,'Unpaired internal edge')
    perimeter+=Math.hypot(p[u]-p[v],p[u+2]-p[v+2])
  }
  assert.equal(perimeter,2*(1408+1024))
})

test('The two high shoulders in the Wind Caves view retain the lower saddle',()=>{
  const heights=[0,0,0],bearings=[204,207,211]
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i),y=position.getY(i)
    const bearing=180+Math.atan2(32914-x,z+633)*180/Math.PI
    for(let j=0;j<3;j++)if(Math.abs(bearing-bearings[j])<.09)heights[j]=Math.max(heights[j],y)
    assert.ok(normal.getY(i)>0)
    if(y>300)assert.ok(strata.getZ(i)>.90,'Missing cap')
  }
  assert.ok(heights[0]>301&&heights[0]<304)
  assert.ok(heights[1]>287&&heights[1]<293)
  assert.ok(heights[2]>301&&heights[2]<304)
})

test('The overlay is fully active at Wind Caves and absent near the wheels and far away',()=>{
  assert.equal(kneesWeight(32914,-633),1)
  assert.equal(kneesWeight(32356,-893),1)
  assert.equal(kneesWeight(32058,820),0)
  assert.equal(kneesWeight(31300,532),0)
  assert.equal(kneesWeight(32196,5030),0)
  let weight=0
  for(let z=352;z>=-1000;z--){
    const next=kneesWeight(32192,z)
    assert.ok(next>=weight&&next-weight<.004)
    weight=next
  }
  assert.throws(()=>kneesGeometry(data.slice(0,-2)),/Invalid Elephant Knees/)
})
