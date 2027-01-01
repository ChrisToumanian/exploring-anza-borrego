import * as T from 'three'
import {coarseShore,shoreGrid} from './salton.js'
import manifest from './mid-manifest.json' with {type:'json'}
import outerManifest from './outer-manifest.json' with {type:'json'}

const side=1025,count=side*side
const key=(x,z)=>x+'_'+z
const slot=(x,z)=>(x%3+3)%3+3*((z%3+3)%3)
const order=[[0,0],[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]
const region=(tiles,span,offset,path)=>({
  span,offset,path,available:new Set(tiles.map(([x,z])=>key(x,z)))
})

// The 3x3 windows reach at least 4096 and 8192 m in every direction.
// Wrapping keeps six pages in their layers at a straight boundary.
export function midrange(decode,tiles=manifest,report=console.warn,outer=outerManifest){
  const bands=[region(tiles,4096,0,'mid/'),region(outer,8192,9,'outer/')]
  const cells=Array.from({length:18},()=>new T.Vector3())
  const borders=Array.from({length:18},()=>new T.Vector4())
  const uniforms={midDEM:{value:null},midIndex:{value:cells},midRim:{value:borders},outerEnabled:{value:false}}
  let wanted=new Map(),center='',pending=[],ready=[],disposed=false
  let texture,data
  const active=new Set()
  function setQuality(level){
    const far=level>=2
    if(texture&&far===uniforms.outerEnabled.value)return
    const depth=far?19:10
    const next=new Uint16Array(depth*count)
    if(texture){
      // Preserve the near pages and masks. Toggling the pause slider
      // doesn't touch these until the player actually resumes.
      next.set(data.subarray(0,10*count))
      texture.dispose()
      for(let i=9;i<18;i++)cells[i].z=0
      center=''
    }
    data=next
    texture=new T.DataArrayTexture(data,side,side,depth)
    texture.format=T.RedFormat
    texture.type=T.HalfFloatType
    texture.minFilter=texture.magFilter=T.LinearFilter
    texture.needsUpdate=true
    if(uniforms.midDEM.value)for(let i=0;i<10;i++){
      if(i===9||cells[i].z>0)texture.addLayerUpdate(i)
    }
    uniforms.midDEM.value=texture
    uniforms.outerEnabled.value=far
  }
  setQuality(0)
  function masks(horizon,playa,shore,dunes){
    // Transposing the 64 m shoreline leaves 343 complete rows for Clark.
    // Store signed metres directly, positive inside open water.
    const {w,d}=shoreGrid
    const metres=shore??coarseShore(horizon)
    const half=T.DataUtils.toHalfFloat
    for(let j=0;j<d;j++)for(let i=0;i<w;i++){
      data[9*count+i*side+j]=half((metres[j*w+i]-128)*4)
    }
    for(let j=0;j<342;j++)for(let i=0;i<512;i++){
      data[9*count+(w+j)*side+i]=half(playa[j*512+i]/255)
    }
    dunes?.write(data.subarray(9*count,10*count),side,half)
    texture.addLayerUpdate(9)
    texture.needsUpdate=true
  }
  function pump(){
    // Leave bandwidth and decoder time for the actual driving pages.
    while(!disposed&&pending.length&&active.size+ready.length<2){
      const id=pending.shift()
      if(active.has(id)||!wanted.has(id))continue
      active.add(id)
      decode(id,side).then(h=>{
        if(!wanted.has(id)||disposed)return
        if(h.length!==count)throw Error('Bad intermediate survey length')
        ready.push({id,h})
      }).catch(e=>{
        if(!disposed&&wanted.has(id))report('Optional middle-distance terrain '+id,e)
      }).finally(()=>{
        active.delete(id)
        pump()
      })
    }
  }
  function select(x,z){
    const next=key(Math.floor(x/4096),Math.floor(z/4096))
    if(next===center)return
    center=next
    wanted=new Map()
    pending=[]
    for(const {span,offset,path,available} of bands){
      if(offset&&!uniforms.outerEnabled.value)break
      const i=Math.floor(x/span),j=Math.floor(z/span)
      for(const [dx,dz] of order){
        const u=i+dx,v=j+dz,tile=key(u,v),id=path+tile
        if(!available.has(tile))continue
        const k=offset+slot(u,v),cell=cells[k]
        wanted.set(id,{u,v,k})
        if(cell.x===u&&cell.y===v&&cell.z>0)continue
        if(!active.has(id)&&!ready.some(r=>r.id===id))pending.push(id)
      }
    }
    ready=ready.filter(r=>wanted.has(r.id))
    pump()
  }
  const weight=(x,z,offset)=>{
    const c=cells[offset+slot(x,z)]
    return c.x===x&&c.y===z?c.z:0
  }
  function update(x,z,dt){
    select(x,z)
    let changed=false
    // Upload at most one replacement layer per rendered frame.
    if(ready.length&&!texture.layerUpdates.size){
      const {id,h}=ready.shift()
      const {u,v,k}=wanted.get(id)
      const layer=k>=9?k+1:k
      data.set(h,layer*count)
      texture.addLayerUpdate(layer)
      texture.needsUpdate=true
      cells[k].set(u,v,.00001)
      pump()
      changed=true
    }
    for(const c of cells){
      if(c.z>0&&c.z<1){
        c.z=Math.min(1,c.z+dt*1.45)
        changed=true
      }
    }
    if(changed)for(let i=0;i<cells.length;i++){
      const {x,z:fade,y}=cells[i],k=i>=9?9:0
      // Neighbours share the lesser confidence until both have arrived.
      if(fade>0)borders[i].set(weight(x-1,y,k),weight(x+1,y,k),weight(x,y-1,k),weight(x,y+1,k))
    }
    return changed
  }
  function dispose(){
    disposed=true
    wanted.clear()
    ready.length=pending.length=0
    texture.dispose()
  }
  return {uniforms,update,setQuality,dispose,masks}
}
