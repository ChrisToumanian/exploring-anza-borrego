import * as THREE from 'three'
import {ledgeHeight} from './ledge-height.js'
import {clearance} from './shelves.js'

// Every patch lies entirely inside the original 1 m Arroyo Tapiado page.
const sites=[
  ['Plunge Pool Cave',25250,266,6468,26,18],
  ['Chasm Cave',25610,260,6668,22,22],
  ['Carey’s Big Mud Cave',25798,257,6772,22,20]
]
const side=2049

export function decodeMudCaves(buffer){
  const header=new DataView(buffer)
  if(header.getUint32(0)!==0x4d554431)throw Error('Invalid mud caves header')
  let offset=4
  function word(){
    const value=header.getUint32(offset,true)
    offset+=4
    return value
  }
  const blocks=sites.map(([name,x,y,z,w,d])=>{
    if([x,y,z,w,d].some(v=>word()!==v))throw Error('Invalid mud cave bounds')
    const cut=new Uint16Array(buffer,offset,(w+1)*(d+1))
    offset+=cut.byteLength
    const floor=[]
    for(let row=0;row<=d;row++)for(let col=0;col<=w;col++){
      const drop=cut[row*(w+1)+col]/64
      if(!drop)continue
      if(row===0||row===d||col===0||col===w||drop>24)throw Error('Invalid mud cave backing')
      floor.push([(z+row-6144)*side+x+col-24576,drop])
    }
    function shell(limit){
      const n=word(),faces=word()
      if(n<4||n>65535||faces<4||faces>limit||offset+8*n+6*faces>buffer.byteLength)
        throw Error('Invalid mud cave shell')
      const xyz=new Uint16Array(buffer,offset,3*n)
      const light=new Uint8Array(buffer,offset+6*n,2*n)
      const index=new Uint16Array(buffer,offset+8*n,3*faces)
      offset+=8*n+6*faces
      const p=new Float32Array(3*n)
      for(let i=0;i<p.length;i+=3){
        if(xyz[i]>500*w||xyz[i+1]>20000||xyz[i+2]>500*d)throw Error('Invalid mud cave coordinates')
        p[i]=xyz[i]*.002
        p[i+1]=xyz[i+1]*.002+y
        p[i+2]=xyz[i+2]*.002
      }
      for(let i=0;i<index.length;i++)if(index[i]>=n)throw Error('Invalid mud cave face')
      const geo=new THREE.BufferGeometry()
      geo.setAttribute('position',new THREE.BufferAttribute(p,3))
      geo.setAttribute('exposure',new THREE.BufferAttribute(light,2,true))
      geo.setIndex(new THREE.BufferAttribute(index,1))
      geo.computeVertexNormals()
      geo.computeBoundingBox()
      return geo
    }
    return {name,x,z,w,d,floor,geo:shell(26000),small:shell(5400)}
  })
  if(offset!==buffer.byteLength)throw Error('Unexpected mud caves data')
  return blocks
}

// Use the surrounding bank's terrain material, world-space textures and
// lighting. Extra components carry the measured sky and sun visibility in
// the recess. Ordinary ledges use only the first (cavity) component.
function recessLight(geo){
  const visibility=geo.getAttribute('exposure')
  const packed=new Float32Array(3*visibility.count)
  for(let i=0;i<visibility.count;i++){
    packed[3*i+1]=1+visibility.getX(i)
    packed[3*i+2]=visibility.getY(i)
  }
  geo.setAttribute('cavity',new THREE.BufferAttribute(packed,3))
  return geo
}

async function load(){
  const response=await fetch(import.meta.env.BASE_URL+'land/mud-caves.bin')
  if(!response.ok)throw Error('Arroyo Tapiado '+response.status)
  const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
  return new Response(stream).arrayBuffer()
}

export function mudCaves(scene,material,read=load){
  let blocks=[],pending,quality=3
  const applied=new WeakSet()
  async function build(){
    const bytes=await read()
    return decodeMudCaves(bytes).map(b=>{
      const mesh=new THREE.Mesh(recessLight(b.geo),material)
      recessLight(b.small)
      mesh.name=b.name
      mesh.position.set(b.x,0,b.z)
      mesh.receiveShadow=true
      mesh.visible=false
      return {...b,mesh,top:ledgeHeight(b),distance:clearance(b)}
    })
  }
  async function prepare(i,j,data){
    if(i!==12||j!==3||data.length!==side*side||applied.has(data))return
    try{
      // Never change a post until both resolutions and collision are
      // ready. Keep cached geometry when a new copy of 12_3 streams in.
      const ready=await (pending??=build())
      if(applied.has(data))return
      if(!blocks.length){
        scene.add(...ready.map(b=>b.mesh))
        blocks=ready
      }
      for(const b of blocks)for(const [at,drop] of b.floor)data[at]-=drop
      applied.add(data)
    }catch(error){
      // A missing optional pack leaves the complete original bank.
      pending=undefined
      console.warn(error)
    }
  }
  function select(b){
    b.mesh.visible=b.range<990
    b.mesh.castShadow=quality>0&&b.range<80
    b.mesh.geometry=quality===0||b.range>100?b.small:b.geo
  }
  function update(x,z){
    for(const b of blocks){
      b.range=Math.hypot(x-b.x-b.w*.5,z-b.z-b.d*.5)
      select(b)
    }
  }
  function heightAt(x,z){
    for(const b of blocks)if(x>=b.x&&x<=b.x+b.w&&z>=b.z&&z<=b.z+b.d)return b.top(x,z)
    return -Infinity
  }
  function wallDistance(x,y,z){
    for(const b of blocks)if(x>b.x-1&&x<b.x+b.w+1&&z>b.z-1&&z<b.z+b.d+1)return b.distance(x,y,z)
    return Infinity
  }
  return {prepare,update,heightAt,wallDistance,setQuality(level){quality=level;blocks.forEach(select)}}
}
