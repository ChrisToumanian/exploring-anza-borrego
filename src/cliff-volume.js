import * as T from 'three'
import {drivingWindow} from './land-window.js'

// Stream two adjacent 512 m survey strips. Each directory entry points at
// a 9³ grid of measurements on an 8 m cube. Page zero denotes empty space.
const side=28, pitch=9, edge=side*pitch
const pageSize=176*36*64
export function readSection(data,id){
  const [index,layers,n,block,count,samples]=new Uint32Array(data,0,6)
  if(index!==id||layers>14||!layers||n!==side||block!==pitch-1||
    count>n*n*layers||data.byteLength!==24+2*pageSize+edge*edge*layers*pitch*4)
    throw Error('Invalid survey section '+id)
  return {layers,count,samples,directory:new Uint16Array(data,24,pageSize),
    data:new Uint8Array(data,24+2*pageSize)}
}

export function joinSections(a,b){
  const directory=new Uint16Array(pageSize*2)
  const pages=a.layers*side*side
  directory.set(a.directory)
  for(let i=0;i<pageSize;i++){
    const p=b.directory[i]
    if(p)directory[pageSize+i]=p+pages
  }
  const data=new Uint8Array(a.data.length+b.data.length)
  data.set(a.data)
  data.set(b.data,a.data.length)
  return {directory,data,depth:(a.layers+b.layers)*pitch}
}

function textures({directory,data,depth}){
  const index=new T.Data3DTexture(directory,176,36,128)
  index.format=T.RedIntegerFormat
  index.type=T.UnsignedShortType
  index.internalFormat='R16UI'
  index.needsUpdate=true
  const volume=new T.Data3DTexture(data,edge,edge,depth)
  volume.minFilter=volume.magFilter=T.LinearFilter
  volume.needsUpdate=true
  return {index,volume}
}

async function fetchSection(id,retry){
  const base=import.meta.env?.BASE_URL??'/'
  const r=await fetch(base+'land/cliffs/section'+id+'.bin',retry?{cache:'reload'}:undefined)
  if(!r.ok)throw Error('Missing cliff survey section '+id+' (HTTP '+r.status+')')
  const stream=r.body.pipeThrough(new DecompressionStream('deflate'))
  return readSection(await new Response(stream).arrayBuffer(),id)
}

export function cliffVolume(uniforms){
  const cache=new Map()
  const placeholder=new T.Data3DTexture(new Uint16Array(1),1,1,1)
  placeholder.format=T.RedIntegerFormat
  placeholder.type=T.UnsignedShortType
  placeholder.internalFormat='R16UI'
  placeholder.needsUpdate=true
  const order={value:placeholder},field={value:null},base={value:-15000},amount={value:0}
  Object.assign(uniforms,{brickIndex:order,cliffVoxels:field,cliffZ:base,surveyFade:amount})
  let resident=-1,target=-1,pending=null,retryIn=0,backoff=1
  function section(id){
    if(cache.has(id))return cache.get(id)
    const job=fetchSection(id,backoff>1).catch(error=>{
      // Preserve the other half, including a request shared with a new pair.
      if(cache.get(id)===job)cache.delete(id)
      throw error
    })
    cache.set(id,job)
    return job
  }
  function update(x,z,dt){
    const at=(z+4608)/512
    const inRange=x>31700&&x<33708&&at>-.4&&at<9.4
    const last=target>=0&&dt>0?target:undefined
    const pair=inRange?T.MathUtils.clamp(drivingWindow(z+4608,512,last),0,7):-1
    if(resident>=0)amount.value=Math.min(1,amount.value+dt*1.9)
    if(target!==pair){
      target=pair
      pending=null
      retryIn=0
      backoff=1
    }
    if(pair<0||pair===resident||pending)return
    retryIn=Math.max(0,retryIn-dt)
    if(retryIn>0)return
    for(const id of cache.keys())if(id<pair||id>pair+1)cache.delete(id)
    const job=Promise.all([section(pair),section(pair+1)]).then(parts=>{
      // Returning to the resident pair also cancels the pending swap.
      if(pending!==job)return
      const {index,volume}=textures(joinSections(...parts))
      if(resident<0||Math.abs(resident-pair)>1)amount.value=0
      order.value?.dispose()
      field.value?.dispose()
      order.value=index
      field.value=volume
      base.value=-4608+512*pair
      resident=pair
      pending=null
    }).catch(error=>{
      if(pending!==job)return
      pending=null
      retryIn=backoff
      if(backoff===1)console.warn('Cliff survey unavailable, retrying',error)
      backoff=Math.min(30,backoff*2)
    })
    pending=job
    return job
  }
  return update
}
