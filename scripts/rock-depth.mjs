import {readFile} from 'node:fs/promises'
import {inflateSync} from 'node:zlib'
import {readShelves} from '../src/shelves.js'
import {unpack} from '../src/decode.js'

const base=new URL('../public/land/',import.meta.url)
const raw=async file=>inflateSync(await readFile(new URL(file,base)))

export async function rockDepth({name,w,h,far,project,x0,x1,z0,z1}){
  const depth=new Float32Array(w*h).fill(far)
  // Perspective-correct nearest depth from the packed mesh and the
  // continuous wall behind it. Reject back layers through the front rock.
  function raster(a,b,c){
    const [x,y,iz]=a
    if(iz<=0||b[2]<=0||c[2]<=0)return
    const ax=b[0]-x,ay=b[1]-y,bx=c[0]-x,by=c[1]-y
    const det=ax*by-ay*bx
    if(Math.abs(det)<1e-8)return
    const i0=Math.max(0,Math.ceil(Math.min(x,b[0],c[0])))
    const i1=Math.min(w-1,Math.floor(Math.max(x,b[0],c[0])))
    const j0=Math.max(0,Math.ceil(Math.min(y,b[1],c[1])))
    const j1=Math.min(h-1,Math.floor(Math.max(y,b[1],c[1])))
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const u=((i-x)*by-(j-y)*bx)/det,v=(ax*(j-y)-ay*(i-x))/det
      if(u<0||v<0||u+v>1)continue
      const k=j*w+i
      depth[k]=Math.min(depth[k],1/(iz+u*(b[2]-iz)+v*(c[2]-iz)))
    }
  }
  for(const file of [name].flat()){
    const mesh=await raw('cliffs/'+file+'.bin')
    const {blocks:[block]}=readShelves(mesh.buffer.slice(mesh.byteOffset,mesh.byteOffset+mesh.length),1)
    const mapped=[],p=block.geo.attributes.position.array,index=block.geo.index.array
    for(let i=0;i<p.length;i+=3)mapped.push(project(p[i]+block.x,p[i+1],p[i+2]+block.z))
    for(let j=0;j<index.length;j+=3)raster(mapped[index[j]],mapped[index[j+1]],mapped[index[j+2]])
  }
  let previous,grid,origin
  for(let z=z0;z<=z1;z+=.5){
    if(grid===undefined||z>=origin+1536){
      const tile=Math.floor(z/1536)+3
      origin=1536*(tile-3)
      grid=unpack(await raw('gorge'+tile+'.bin'),3073)
    }
    const row=[]
    for(let x=x0;x<=x1;x+=.5){
      const y=grid[((z-origin)*3073+x-31872)*2]
      row.push(project(x,y,z))
    }
    if(previous)for(let i=1;i<row.length;i++){
      raster(previous[i-1],row[i-1],previous[i])
      raster(previous[i],row[i-1],row[i])
    }
    previous=row
  }
  return depth
}
