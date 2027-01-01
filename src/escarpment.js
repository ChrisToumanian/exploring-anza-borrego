import {BufferGeometry,BufferAttribute,DynamicDrawUsage} from 'three'

// Each half-metre cell can have 2, 4, 8 or 16 intervals. A fine cell meeting
// a coarser neighbor omits odd edge vertices and fans its triangles to the
// same endpoints as the neighbor. No skirts, overlaps or separate rock mesh.
function pattern(n,mask){
  const side=n+1,indices=[]
  for(let j=0;j<n;j+=2)for(let i=0;i<n;i+=2){
    const a=i+j*side, m=a+side+1
    const left=i===0&&(mask&1), right=i===n-2&&(mask&2)
    const top=j===0&&(mask&4), bottom=j===n-2&&(mask&8)
    if(!left&&!right&&!top&&!bottom){
      for(const v of [a,a+1,a+side,a+side+1])
        indices.push(v,v+side,v+1,v+1,v+side,v+side+1)
      continue
    }
    const loop=[a]
    if(!left)loop.push(m-1)
    loop.push(m+side-1)
    if(!bottom)loop.push(m+side)
    loop.push(m+side+1)
    if(!right)loop.push(m+1)
    loop.push(a+2)
    if(!top)loop.push(a+1)
    for(let k=0;k<loop.length;k++)indices.push(m,loop[k],loop[(k+1)%loop.length])
  }
  return new Uint16Array(indices)
}

function quad(ix,k,a,b,c,d){
  ix[k]=a
  ix[k+1]=c
  ix[k+2]=b
  ix[k+3]=b
  ix[k+4]=c
  ix[k+5]=d
}

const patterns=[]
for(const n of [2,4,8,16])patterns[n]=Array.from({length:16},(_,mask)=>pattern(n,mask))

// Keep the grid aligned with the inner clipmap, in half-metre steps.
// Pass the land tile revision to refresh the DEM cache after a page swap.
export function escarpment(heightAt,radius=112){
  const span=radius,half=span/2,row=span+1
  const heights=new Float32Array(row*row), resolution=new Uint8Array(span*span)
  const previous=new Uint8Array(resolution.length)
  const limits=new Uint8Array(resolution.length)
  for(let j=0;j<span;j++)for(let i=0;i<span;i++){
    const d=Math.max(Math.abs(i+.5-half),Math.abs(j+.5-half))
    limits[j*span+i]=d<19?16:d<28?8:d<40?4:2
  }
  const maxTriangles=416000, maxPoints=262144
  const geo=new BufferGeometry()
  const positions=new BufferAttribute(new Float32Array(maxPoints*3),3).setUsage(DynamicDrawUsage)
  const indices=new BufferAttribute(new Uint32Array(maxTriangles*3),1).setUsage(DynamicDrawUsage)
  geo.setAttribute('position',positions)
  geo.setIndex(indices)
  const pos=positions.array, ix=indices.array
  const local=new Uint32Array(17*17)
  // Cache only shared vertices on cell boundaries. Two 16-step rows and a
  // column cost much less than a dense map at maximum refinement.
  let above=new Uint32Array(span*16+1), below=above.slice()
  const left=new Uint32Array(17)
  // Rows above the refinement window are a fixed prefix in both buffers.
  // Save their last edge for stitching and leave the prefix resident after
  // each attribute has actually reached the renderer.
  const margin=half-40
  let prefix,positionStart=0,indexStart=0
  positions.onUpload(()=>{if(prefix)positionStart=prefix.verts*3})
  indices.onUpload(()=>{if(prefix)indexStart=prefix.count})
  let prevX,prevZ,prevRevision
  return (x,z,revision=0)=>{
    const sameData=prevRevision===revision
    if(sameData&&x===prevX&&z===prevZ)return geo
    // The elevation grid moves in half-metre increments over fixed DEMs.
    // Slide its overlapping rectangle and sample only newly exposed strips.
    const dx=(x-prevX)*2,dz=(z-prevZ)*2
    const reuse=sameData&&Number.isInteger(dx)&&Number.isInteger(dz)&&Math.abs(dx)<=80&&Math.abs(dz)<=80
    if(reuse){
      const shift=dz*row+dx
      heights.copyWithin(Math.max(0,-shift),Math.max(0,shift))
    }
    for(let j=margin;j<=span-margin;j++){
      const overlap=reuse&&j+dz>=margin&&j+dz<=span-margin
      const start=overlap&&dx>=0?span-margin-dx+1:margin
      const end=overlap&&dx<0?margin-dx-1:span-margin
      for(let i=start;i<=end;i++)heights[j*row+i]=heightAt(x+(i-half)*.5,z+(j-half)*.5)
    }
    prevRevision=revision
    prevX=x
    prevZ=z
    resolution.fill(2)
    for(let j=margin;j<span-margin;j++)for(let i=margin;i<span-margin;i++){
      const a=j*row+i
      const h=heights[a],r=heights[a+1],b=heights[a+row],q=heights[a+row+1]
      const rise=Math.max(Math.abs(h-r),Math.abs(h-b),Math.abs(b-q),Math.abs(r-q))
      resolution[j*span+i]=rise>3.3?16:rise>1.28?8:rise>.40?4:2
    }
    // Enforce a 2:1 ratio around each refinement level, also around corners.
    for(let n=16;n>=8;n/=2)for(let k=span;k<resolution.length-span;k++)if(resolution[k]===n){
      const h=n/2
      if(resolution[k-1]<h)resolution[k-1]=h
      if(resolution[k+1]<h)resolution[k+1]=h
      if(resolution[k-span]<h)resolution[k-span]=h
      if(resolution[k+span]<h)resolution[k+span]=h
    }
    // Promote neighbours from the terrain alone, then apply the distance
    // limits. Otherwise a moving limit can remove a transition fan in a
    // neighbouring cell while its vertices are still visible.
    for(let k=0;k<resolution.length;k++)resolution[k]=Math.min(resolution[k],limits[k])
    // Bound work in pathological terrain, retaining the same edge rules.
    for(let cap=16;cap>2;cap/=2){
      let faces=0
      for(const n of resolution)faces+=2*n*n
      if(faces<=maxTriangles)break
      for(let i=0;i<resolution.length;i++)if(resolution[i]===cap)resolution[i]=cap/2
    }
    // Skip both mesh generation and GPU uploads on uniform terrain.
    let changed=0
    while(changed<resolution.length&&resolution[changed]===previous[changed])changed++
    if(changed===resolution.length)return geo
    previous.set(resolution)
    let count=prefix?.count??0,verts=prefix?.verts??0
    if(prefix)above.set(prefix.edge)
    for(let j=prefix?margin:0;j<span;j++){
      for(let i=0;i<span;i++){
        const k=i+j*span,n=resolution[k],stride=16/n
        // Most cells use the original 25 cm grid. These can never have a
        // coarser neighbor. Reuse the five top and left vertices and emit
        // the four new ones directly in the same row-major order.
        if(n===2&&i&&j){
          const x=2*(i-half),z=2*(j-half),col=i*16,p=verts*3
          const a=above[col],b=above[col+8],c=above[col+16]
          const d=left[8],e=verts,f=e+1
          const g=left[16],h=e+2,q=e+3
          pos[p]=pos[p+6]=x+1
          pos[p+3]=pos[p+9]=x+2
          pos[p+2]=pos[p+5]=z+1
          pos[p+8]=pos[p+11]=z+2
          below[col]=g
          below[col+8]=h
          below[col+16]=left[16]=q
          left[8]=f
          quad(ix,count,a,b,d,e)
          quad(ix,count+6,b,c,e,f)
          quad(ix,count+12,d,e,g,h)
          quad(ix,count+18,e,f,h,q)
          verts+=4
          count+=24
          continue
        }
        const mask=(resolution[k-1]<n?1:0)|(resolution[k+1]<n?2:0)|
                   (resolution[k-span]<n?4:0)|(resolution[k+span]<n?8:0)
        // The top and left edges already exist. Emit each row's new
        // vertices contiguously, skipping odd samples on coarser edges.
        const stepSize=2/n, col=i*16
        if(j)for(let u=0;u<=n;u++)local[u]=above[col+u*stride]
        for(let v=j?1:0;v<=n;v++){
          const start=v*(n+1),zCoord=2*(j-half)+v*stepSize
          const step=v===n&&(mask&8)?2:1
          const last=(v&1)&&(mask&2)?n-1:n
          if(i)local[start]=left[v*stride]
          for(let u=i?step:0;u<=last;u+=step){
            pos[verts*3]=2*(i-half)+u*stepSize
            pos[verts*3+2]=zCoord
            local[start+u]=verts++
          }
          left[v*stride]=local[start+n]
        }
        for(let u=0;u<=n;u++)below[col+u*stride]=local[n*(n+1)+u]
        const list=patterns[n][mask]
        for(let t=0;t<list.length;t+=3){
          ix[count++]=local[list[t]]
          ix[count++]=local[list[t+1]]
          ix[count++]=local[list[t+2]]
        }
      }
      const swap=above
      above=below
      below=swap
      if(j+1===margin)prefix={count,verts,edge:above.slice()}
    }
    for(const [attr,start,end] of [[positions,positionStart,verts*3],[indices,indexStart,count]]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(start,end-start)
      attr.needsUpdate=true
    }
    geo.setDrawRange(0,count)
    geo.userData.vertices=verts
    return geo
  }
}
