import * as T from 'three'
import {gorgeSide} from './gorge.js'

// The DEM remains underneath. These surveyed upper surfaces occupy the
// same X/Z as the wash in places, so a height sample cannot encode them.
export function readShelves(buffer){
  const data=new DataView(buffer)
  const blocks=[]
  let offset=0
  const word=()=>{offset+=4;return data.getInt32(offset-4,true)}
  const version=word(),count=word()
  const changes=word()
  if((version!==4&&version!==5)||count!==4||changes<0||changes>8192)throw Error('Invalid shelf header')
  const floor=[]
  for(let i=0;i<changes;i++){
    const col=data.getUint16(offset,true),row=data.getUint16(offset+2,true)
    const h=data.getUint16(offset+4,true)/64
    offset+=6
    if(col<1380||col>1660||row<590||row>880||h<130||h>176)throw Error('Invalid wash floor')
    floor.push({at:(2*gorgeSide+row)*gorgeSide+col,h})
  }
  const stride=4*96**3
  const shelter=new Uint8Array(count*stride)
  for(let i=0;i<count;i++){
    const x=word(),y=word(),z=word()
    const n=word(),faces=word()
    if(n<3||n>65535||faces<1||faces>3*n)throw Error('Invalid shelf dimensions')
    const positions=new Float32Array(n*3)
    for(let j=0;j<n*3;j++){
      const coord=data.getInt16(offset,true)*.001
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
    const shade=version===5?new Uint8Array(buffer,offset,n).slice():new Uint8Array(n)
    geo.setAttribute('cavity',new T.BufferAttribute(shade,1,true))
    if(version===5)offset+=n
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

function volume(data,side){
  const t=new T.Data3DTexture(data,side,side,side*4)
  t.minFilter=t.magFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}
export function shelves(scene,material,restoreFloor,uniforms){
  const origins=Array.from({length:4},()=>new T.Vector3())
  const shade=uniforms.shelfShade={value:volume(new Uint8Array(16),1)}
  uniforms.shelfOrigin={value:origins}
  let pending=false,cooldown=0
  const surfaces=[]
  const boxes=[]
  const bounds=new T.Box3(),sample=new T.Vector3()
  async function load(){
    const response=await fetch(import.meta.env.BASE_URL+'land/cliffs/shelves.bin',{cache:cooldown?'reload':'default'})
    if(!response.ok)throw Error('Missing upper shelf data')
    const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
    const {blocks,floor,shelter}=readShelves(await new Response(stream).arrayBuffer())
    const tests=blocks.map(clearance)
    restoreFloor(floor)
    shade.value.dispose()
    shade.value=volume(shelter,96)
    blocks.forEach(({x,y,z},i)=>origins[i].set(x,y,z))
    boxes.push(...tests)
    for(const block of blocks){
      const mesh=new T.Mesh(block.geo,material)
      mesh.position.set(block.x,0,block.z)
      bounds.union(block.geo.boundingBox.clone().translate(mesh.position).expandByScalar(.6))
      mesh.receiveShadow=true
      mesh.name='Fish Creek upper surface '+surfaces.length
      scene.add(mesh)
      surfaces.push(mesh)
    }
  }
  function update(x,z){
    const d2=(x-32630)**2+(z+1170)**2
    if(!surfaces.length&&!pending&&d2<850**2&&performance.now()>=cooldown){
      pending=true
      load().catch(e=>{
        console.warn('Using base terrain pending another shelf request',e)
        cooldown=performance.now()+15000
      }).finally(()=>{pending=false})
    }
    for(const mesh of surfaces)mesh.visible=(x-mesh.position.x)**2+(z-mesh.position.z)**2<640**2
  }
  function distance(x,y,z){
    if(!bounds.containsPoint(sample.set(x,y,z)))return Infinity
    let d=Infinity
    for(const f of boxes)d=Math.min(d,f(x,y,z))
    return d
  }
  return {update,distance}
}
