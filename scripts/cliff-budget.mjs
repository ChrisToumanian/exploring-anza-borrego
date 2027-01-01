// node scripts/cliff-budget.mjs [--check]
// Evaluate half-metre mesh anchors throughout the unblended gorge interior.
// No graphics context or saved imagery is required.
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {classifyCells,escarpment,subdivisionLimit} from '../src/escarpment.js'
import {unpack} from '../src/decode.js'
import {gorgeSide,gorgeHeight} from '../src/gorge.js'
import {readShelves,applyFloor} from '../src/shelves.js'
import roads from '../src/roads.json' with {type:'json'}

const {floor,ceil,min,max}=Math
const decode=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const side=gorgeSide,width=side-1,height=3*width
const dem=new Float32Array(3*side*side)
for(let i=0;i<3;i++)dem.set(unpack(decode('gorge'+i),side),i*side*side)
for(const name of ['north','turn','elephant-north','elephant','west','tower','nose','shelves','lower-reach','talus']){
  const data=decode('cliffs/'+name)
  const set=readShelves(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),data.readInt32LE(4))
  applyFloor(dem,set.floor)
}
const ground=(x,z)=>gorgeHeight(dem,x,z,0)
const update=escarpment(ground)
const first=update(32610,-1425)
const capacity=first.index.count/3
// A closed, 56 m square grid has two triangles per ordinary 25 cm cell.
// At each smaller radius count only the increase over its enclosing square.
const bands=[]
for(let radius=56,level=2;radius>0;radius--){
  const next=subdivisionLimit(radius-.5)
  if(next!==level)bands.push({radius,level,next})
  level=next
}

// Distances from the two mapped wash centrelines, rounded up to whole metres.
// Leave 64 m to the DEM perimeter for the 32 m blend and the grid footprint.
const margin=128,west=31872,north=-4608
const buffers=[5,12,25,Infinity]
const reach=buffers.at(-2)
const distance=new Uint8Array(side*(height+1)).fill(255)
for(const {name,points} of roads){
  if(name!=='Fish Creek Wash'&&name!=='North Fork Fish Creek Wash')continue
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i]
    const dx=u-x,dz=v-z,d2=dx*dx+dz*dz
    if(!d2)continue
    const left=max(margin,ceil(2*(min(x,u)-west-reach)))
    const right=min(width-margin,floor(2*(max(x,u)-west+reach)))
    const top=max(margin,ceil(2*(min(z,v)-north-reach)))
    const end=min(height-margin,floor(2*(max(z,v)-north+reach)))
    for(let b=top;b<=end;b++)for(let a=left;a<=right;a++){
      const p=west+a*.5-x,q=north+b*.5-z,t=max(0,min(1,(dx*p+dz*q)/d2))
      const k=b*side+a
      distance[k]=min(distance[k],ceil(Math.hypot(p-t*dx,q-t*dz)))
    }
  }
}

// Classify each strip once. A 64-cell halo covers the complete moving
// window and allows neighbour promotion from beyond its sampling edge.
// The resulting pre-stitch counts can slightly overstate the moving mesh.
const strip=256,halo=64
const posts=new Float32Array((strip+2*halo+1)*side)
const cols=new Uint8Array((strip+2*halo)*width),rows=cols.slice(),support=cols.slice()
const tables=bands.map(()=>new Uint32Array(posts.length))
const results=buffers.map(m=>({withinMetres:m,anchors:0,aboveBudget:0,estimate:0,x:0,z:0}))
for(let start=margin;start<height-margin;start+=strip){
  const length=min(strip,height-margin-start)
  for(let j=0;j<=length+2*halo;j++){
    const z=start+j-halo
    const k=(z+floor(z/width))*side // survey pages repeat the edge row
    posts.set(dem.subarray(k,k+side),j*side)
  }
  classifyCells(posts,width,1,cols,rows,support)
  for(let i=0;i<bands.length;i++){
    const table=tables[i],{level,next}=bands[i]
    for(let j=0;j<length+2*halo;j++){
      let sum=0,k=j*width,t=(j+1)*side+1
      for(let x=0;x<width;x++,k++,t++){
        const a=cols[k],b=rows[k]
        sum+=2*(min(a,next)*min(b,next)-min(a,level)*min(b,level))
        table[t]=table[t-side]+sum
      }
    }
  }
  for(let j=0;j<length;j++)for(let x=margin;x<=width-margin;x++){
    const k=(j+halo)*side+x
    let faces=112*112*8
    for(let i=0;i<bands.length;i++){
      const table=tables[i],r=bands[i].radius,low=k-r*side,high=k+r*side
      faces+=table[high+r]-table[high-r]-table[low+r]+table[low-r]
    }
    const d=distance[(j+start)*side+x]
    for(const result of results)if(d<=result.withinMetres){
      result.anchors++
      if(faces>capacity)result.aboveBudget++
      if(faces>result.estimate){
        result.estimate=faces
        result.x=west+x*.5
        result.z=north+(j+start)*.5
      }
    }
  }
}
// Verify the estimated maximum at its actual mesh origin. Deliberately
// rebuild from scratch to avoid inheriting a different window's samples.
for(const row of results){
  if(!row.anchors)throw Error('No anchors for route buffer '+row.withinMetres)
  const g=update(row.x,row.z,row.withinMetres)
  row.centred=g.userData.pressure
  row.submitted=g.drawRange.count/3
}
console.log('Triangle budget',capacity,'per adaptive mesh before stitching. Infinity covers all sampled anchors.')
console.table(results)
if(process.argv.includes('--check')&&results.some(r=>r.aboveBudget||r.centred>capacity))process.exitCode=1
