import * as T from 'three'
import {ledgeHeight} from './ledge-height.js'
import {gorgeSide} from './gorge.js'

// The DEM remains underneath. These surveyed upper surfaces occupy the
// same X/Z as the wash in places, so a height sample cannot encode them.
export function readShelves(buffer,expected=4){
  const data=new DataView(buffer)
  const blocks=[]
  let offset=0
  const word=()=>{offset+=4;return data.getInt32(offset-4,true)}
  const version=word(),count=word()
  const changes=word()
  const formatOK=(version===7&&expected===1)||(version===6&&(expected===1||expected===3))||(version===5&&(expected===2||expected===4))||
                 (version===4&&expected===4)
  if(!formatOK||count!==expected||count<1||count>4||changes<0||changes>8192||(expected!==4&&changes!==0))throw Error('Invalid shelf header')
  const scale=version>=6 ? .002 : .001
  const floor=[]
  for(let i=0;i<changes;i++){
    const col=data.getUint16(offset,true),row=data.getUint16(offset+2,true)
    const h=data.getUint16(offset+4,true)/64
    offset+=6
    if(col<1380||col>1660||row<590||row>880||h<130||h>176)throw Error('Invalid wash floor')
    floor.push({at:(2*gorgeSide+row)*gorgeSide+col,h})
  }
  // The detached scree ledges use the cavity term alone. Their sparse
  // extent is far larger than a near-vertical wall's sky volume.
  const stride=version===7?0:4*96**3
  const shelter=new Uint8Array(count*stride)
  for(let i=0;i<count;i++){
    const x=word(),y=word(),z=word()
    const n=word(),faces=word()
    if(n<3||n>65535||faces<1||faces>3*n)throw Error('Invalid shelf dimensions')
    const positions=new Float32Array(n*3)
    for(let j=0;j<n*3;j++){
      const coord=data.getInt16(offset,true)*scale
      positions[j]=j%3===1?coord+y:coord
      offset+=2
    }
    const indices=new Uint16Array(faces*3)
    for(let j=0;j<indices.length;j++){
      const id=data.getUint16(offset,true)
      if(id>=n)throw Error('Invalid shelf index')
      indices[j]=id
      offset+=2
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(positions,3))
    geo.setIndex(new T.BufferAttribute(indices,1))
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    blocks.push({geo,x,y,z})
    shelter.set(new Uint8Array(buffer,offset,stride),i*stride)
    offset+=stride
    const shade=version>=5?new Uint8Array(buffer,offset,n).slice():new Uint8Array(n)
    geo.setAttribute('cavity',new T.BufferAttribute(shade,1,true))
    if(version>=5)offset+=n
  }
  if(offset!==buffer.byteLength)throw Error('Trailing shelf data')
  return {blocks,floor,shelter}
}

// Only change the lower layer when the matching upper layer is available.
// The camera, wheels and renderer all use this same array.
export function applyFloor(heights,floor){
  for(const {at,h} of floor)heights[at]=Math.min(heights[at],h)
}

// Bucket faces into local metre cells. The test must include the middles
// of long triangles as well as their corners. A little clearance remains
// for small render-only displacements.
export function clearance({geo,x,z}){
  const p=geo.getAttribute('position').array,ix=geo.index.array
  const box=geo.boundingBox.clone().expandByScalar(.6)
  const index=new Map()
  const key=(i,j,k)=>i+j*128+k*65536
  const tri=new T.Triangle(),range=new T.Box3()
  function set(t){
    tri.a.fromArray(p,ix[t]*3)
    tri.b.fromArray(p,ix[t+1]*3)
    tri.c.fromArray(p,ix[t+2]*3)
  }
  for(let t=0;t<ix.length;t+=3){
    set(t)
    range.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
    const a=range.min.floor(),b=range.max.floor()
    for(let i=a.x;i<=b.x;i++)for(let j=a.y;j<=b.y;j++)for(let k=a.z;k<=b.z;k++){
      const id=key(i,j,k)
      if(!index.has(id))index.set(id,[])
      index.get(id).push(t)
    }
  }
  const q=new T.Vector3(),point=new T.Vector3()
  return (px,py,pz)=>{
    q.set(px-x,py,pz-z)
    if(!box.containsPoint(q))return Infinity
    let best=Infinity
    for(let a=Math.floor(q.x-.55);a<=q.x+.55;a++)
      for(let b=Math.floor(q.y-.55);b<=q.y+.55;b++)
        for(let c=Math.floor(q.z-.55);c<=q.z+.55;c++){
          const ids=index.get(key(a,b,c))
          if(ids)for(const t of ids){
            set(t)
            tri.closestPointToPoint(q,point)
            const squared=point.distanceToSquared(q)
            if(squared<best)best=squared
          }
        }
    return Math.sqrt(best)-.14
  }
}

function volume(data,side,layers){
  const t=new T.Data3DTexture(data,side,side,side*layers)
  t.minFilter=t.magFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}
// One texture unit serves the nearest cluster of overhangs. Shelf lighting
// fades before switching to another set of rock volumes.
const sites=[
  {file:'land/cliffs/talus.bin',x:32500,z:-1614,count:1,prefetch:635,scree:true},
  {file:'land/cliffs/lower-reach.bin',x:32442,z:-786,width:56,count:1,prefetch:644},
  {file:'land/cliffs/shelves.bin',x:32630,z:-1170,width:42,count:4,prefetch:850},
  {file:'land/cliffs/tower.bin',x:32604,z:-1449,width:56,count:1,prefetch:694,
    adjacent:{file:'land/cliffs/nose.bin',x:32566,z:-1459,count:1}},
  {file:'land/cliffs/west.bin',x:32712,z:-2120,width:66,count:1,prefetch:694},
  {file:'land/cliffs/elephant.bin',x:32897,z:-2494,width:66,count:2,prefetch:694,
    adjacent:{file:'land/cliffs/elephant-north.bin',x:32903,z:-2599,count:1}},
  {file:'land/cliffs/turn.bin',x:33166,z:-2949,width:66,count:1,prefetch:694},
  {file:'land/cliffs/north.bin',x:32872,z:-3264,width:128,count:3,prefetch:694}
]
export function shelves(scene,material,restoreFloor,uniforms){
  const origins=Array.from({length:4},()=>new T.Vector3())
  const shade=uniforms.shelfShade={value:volume(new Uint8Array(4),1,1)}
  const strength=uniforms.shelfStrength={value:0}
  const zone=new T.Vector4(0,0,1,0)
  uniforms.shelfOrigin={value:origins}
  uniforms.shelfZone={value:zone}
  // Adjacent outcrops with the same scale can share up to four layers.
  // Keep independent requests so a missing extension never hides its
  // neighbour or delays wheel and camera clearance.
  const banks=sites.map(info=>{
    const parts=[info,info.adjacent].filter(Boolean).map(part=>({...part,pending:false,cooldown:0}))
    return {parts,width:info.width,prefetch:info.prefetch,surfaces:[],boxes:[],blocks:[],bounds:new T.Box3()}
  })
  let active=null,footing=()=>-Infinity
  const sample=new T.Vector3()
  async function load(bank,part){
    const response=await fetch((import.meta.env?.BASE_URL??'')+part.file,{cache:part.cooldown?'reload':'default'})
    if(!response.ok)throw Error('Missing upper shelf data')
    const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
    const {blocks,floor,shelter}=readShelves(await new Response(stream).arrayBuffer(),part.count)
    if(Boolean(part.scree)!==(shelter.length===0))throw Error('Unexpected shelf format')
    const boxes=part.scree?[]:blocks.map(clearance)
    if(part.scree)footing=ledgeHeight(blocks[0])
    const total=blocks.length+bank.blocks.length
    if(total>origins.length)throw Error('Too many shading layers')
    let packed=shelter
    if(bank.texture){
      // Repack once, in file order even if the smaller file arrived first.
      const old=bank.texture.image.data
      const first=part===bank.parts[0]
      packed=new Uint8Array(old.length+shelter.length)
      packed.set(first?shelter:old)
      packed.set(first?old:shelter,first?shelter.length:old.length)
      bank.texture.dispose()
    }
    if(packed.length)bank.texture=volume(packed,96,total)
    if(floor.length)restoreFloor(floor)
    bank.boxes.push(...boxes)
    if(part===bank.parts[0])bank.blocks.unshift(...blocks)
    else bank.blocks.push(...blocks)
    part.loaded=true
    const other=bank.parts.find(p=>p!==part&&p.loaded)??part
    bank.x=(part.x+other.x)*.5
    bank.z=(part.z+other.z)*.5
    for(const [i,block] of blocks.entries()){
      const mesh=new T.Mesh(block.geo,material)
      mesh.position.set(block.x,0,block.z)
      bank.bounds.union(block.geo.boundingBox.clone().translate(mesh.position).expandByScalar(.6))
      mesh.receiveShadow=true
      mesh.visible=false
      mesh.name=part.file+' '+i
      scene.add(mesh)
      bank.surfaces.push(mesh)
    }
  }
  function update(x,z){
    let closest=null,best=Infinity,next=Infinity
    for(const bank of banks){
      let d2=Infinity
      for(const part of bank.parts){
        const r2=(x-part.x)**2+(z-part.z)**2
        d2=Math.min(d2,r2)
        if(part.loaded||part.pending||r2>=bank.prefetch**2||performance.now()<part.cooldown)continue
        part.pending=load(bank,part).catch(e=>{
          console.warn('Using base terrain pending another shelf request',e)
          part.cooldown=performance.now()+15000
        }).finally(()=>{part.pending=false})
      }
      if(!bank.parts[0].scree){
        if(d2<best){closest=bank;next=best;best=d2}
        else if(d2<next)next=d2
      }
      for(const mesh of bank.surfaces)mesh.visible=(x-mesh.position.x)**2+(z-mesh.position.z)**2<640**2
    }
    // A single texture serves every site. The tower and southern shelves
    // meet well inside the shader's distance fade, so fade local occlusion
    // over the last 50 m of a straight drive to the bisector. Select by
    // location even while loading, regardless of request completion order.
    if(!closest?.texture){strength.value=0;return}
    strength.value=T.MathUtils.smoothstep(Math.sqrt(next)-Math.sqrt(best),0,100)
    if(closest!==active||shade.value!==closest.texture){
      if(!active)shade.value.dispose()
      active=closest
      shade.value=active.texture
      active.blocks.forEach(({x,y,z},i)=>origins[i].set(x,y,z))
      zone.set(active.x,active.z,active.width,active.blocks.length)
    }
  }
  function distance(x,y,z){
    let d=Infinity
    sample.set(x,y,z)
    for(const bank of banks){
      if(!bank.bounds.containsPoint(sample))continue
      for(const f of bank.boxes)d=Math.min(d,f(x,y,z))
    }
    return d
  }
  function prepareTravel(x,z){
    update(x,z)
    const nearby=banks.flatMap(bank=>bank.parts).filter(p=>Math.hypot(p.x-x,p.z-z)<200)
    return Promise.all(nearby.map(p=>p.pending))
  }
  return {update,prepareTravel,distance,ledgeAt:(x,z)=>footing(x,z)}
}
