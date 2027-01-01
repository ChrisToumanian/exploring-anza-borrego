import {BufferGeometry,BufferAttribute,DynamicDrawUsage} from 'three'

// Each half-metre cell has 2–32 intervals on each axis. A fine cell meeting
// a coarser neighbor omits odd edge vertices and fans its triangles to the
// same endpoints as the neighbor. No skirts, overlaps or separate rock mesh.
function pattern(n,mRows,mask){
  const side=n+1,indices=[]
  // Collapse odd posts on a 2:1 boundary in the same direction as
  // the shader does. Either order of independent X and Z collapse must
  // give an identical triangulation when the distance cap changes.
  function post(i,j){
    if(i%2&&(j===0&&(mask&4)||j===mRows&&(mask&8)))i++
    if(j%2&&(i===0&&(mask&1)||i===n&&(mask&2)))j--
    return i+j*side
  }
  function triangle(a,b,c){
    if(a!==b&&b!==c&&a!==c)indices.push(a,b,c)
  }
  for(let j=0;j<mRows;j++)for(let i=0;i<n;i++){
    const a=post(i,j),b=post(i+1,j),c=post(i,j+1),d=post(i+1,j+1)
    // The SW post of every surviving quad is fixed through the NE
    // collapse, including on a 2:1 edge. Keep the old diagonal if
    // that post belongs to the parent 25 cm grid. Otherwise a snap at
    // the outer limit could flip an already visible parent triangle.
    const alternate=(mask&16)&&(i%(n/2)!==0||(j+1)%(mRows/2)!==0)
    // On square transitions keep the diagonal reaching the far corner
    // of the shared edge to prevent slivers after world-space rounding.
    const corner=n===mRows&&((mask&2&&i===n-1&&j%2)||(mask&4&&j===0&&!(i%2)))
    if(alternate||corner){
      triangle(a,c,d)
      triangle(a,d,b)
    }else{
      triangle(a,c,b)
      triangle(b,c,d)
    }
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
const splits=[2,4,8,16,32]
for(const n of splits)for(const m of splits)patterns[n*33+m]=[]

// Terrain-only subdivision before applying a moving distance cap. The game
// supplies a square of cells. The offline budget check uses wider strips.
// Each classification overwrites all three outputs, independent of history.
export function classifyCells(heights,span,margin,resolution,rows,support,diagonal){
  const row=span+1,length=resolution.length/span
  resolution.fill(2)
  rows.fill(2)
  support.fill(2)
  diagonal?.fill(0)
  for(let j=margin;j<length-margin;j++)for(let i=margin;i<span-margin;i++){
    const a=j*row+i,k=j*span+i
    const h=heights[a],r=heights[a+1],b=heights[a+row],q=heights[a+row+1]
    const dx=Math.max(Math.abs(h-r),Math.abs(b-q))
    const dz=Math.max(Math.abs(h-b),Math.abs(r-q))
    const rise=Math.max(dx,dz)
    // Spend samples on the steeper axis. Near a diagonal ridge, both
    // directions contribute enough rise to keep the original square cells.
    if(rise>.40){
      // Use the NW–SE split where it shortens the rise across the cell
      // by over 35 cm. Ignore weak cross-slopes near an axial wall.
      if(diagonal&&Math.abs(h-q)+.35<Math.abs(r-b))diagonal[k]=16
      const minor=Math.min(dx,dz)
      if(rise<minor*1.65){
        resolution[k]=rows[k]=rise>3.3?16:rise>1.34?8:4
      }else{
        const high=rise>2.64?32:rise>1.34?16:rise>.68?8:4
        const low=rise>3.3&&minor>.88?8:4
        resolution[k]=dx>dz?high:low
        rows[k]=dz>dx?high:low
      }
    }
    support[k]=Math.max(resolution[k],rows[k])
  }
  // Set a local 4-step support band independently of the directional
  // promotions below. Those can travel along a long scarp and must
  // not add or remove 4-step intervals during the final collapse.
  for(let n=32;n>=8;n/=2){
    const h=n/2
    for(let k=span;k<support.length-span;k++)if(support[k]===n){
      if(support[k-1]<h)support[k-1]=h
      if(support[k+1]<h)support[k+1]=h
      if(support[k-span]<h)support[k-span]=h
      if(support[k+span]<h)support[k+span]=h
    }
  }
  for(let k=0;k<support.length;k++)if(support[k]>=4){
    if(rows[k]<4)rows[k]=4
    if(resolution[k]<4)resolution[k]=4
  }
  // Enforce 2:1. On a rectangle, the finer axis collapses before
  // its other axis. Keep its centre vertex's NE target on the shared
  // edge. Otherwise one fan triangle may project to a vertical sliver.
  for(let n=32;n>=4;n/=2){
    for(let k=resolution.length-span-1;k>=span;k--){
      if(resolution[k]!==n)continue
      const h=n/2
      if(resolution[k+span]<h)resolution[k+span]=h
      const top=rows[k]>n?n:h
      if(resolution[k-span]<top)resolution[k-span]=top
    }
    for(let k=span;k<rows.length-span;k++){
      if(rows[k]!==n)continue
      const h=n/2
      if(rows[k-1]<h)rows[k-1]=h
      const right=resolution[k]>n?n:h
      if(rows[k+1]<right)rows[k+1]=right
    }
  }
}

// Distance from the snapped centre in half-metre cells.
export function subdivisionLimit(d){
  return d<24?32:d<30?16:d<34?8:d<52?4:2
}

// Keep the grid aligned with the inner clipmap, in half-metre steps.
// Pass the land tile revision to refresh the DEM cache after a page swap.
export function escarpment(heightAt,radius=112){
  const span=radius,half=span/2,row=span+1
  const heights=new Float32Array(row*row), resolution=new Uint8Array(span*span)
  const rows=new Uint8Array(resolution.length)
  const support=new Uint8Array(resolution.length)
  const previous=new Uint8Array(resolution.length)
  const diagonal=resolution.slice(),previousDiagonal=resolution.slice()
  const previousRows=new Uint8Array(resolution.length)
  const limits=new Uint8Array(resolution.length)
  for(let j=0;j<span;j++)for(let i=0;i<span;i++){
    const d=Math.max(Math.abs(i+.5-half),Math.abs(j+.5-half))
    limits[j*span+i]=subdivisionLimit(d)
  }
  // scripts/cliff-budget.mjs measured a peak of 854,928 triangles before
  // stitching in the gorge interior. Reserve room for that peak to avoid
  // switching detail levels across the whole mesh. A triangulated disk
  // with this rim needs at most half the triangle count plus 449 points.
  const maxTriangles=860000, maxPoints=434000
  const geo=new BufferGeometry()
  const positions=new BufferAttribute(new Float32Array(maxPoints*3),3).setUsage(DynamicDrawUsage)
  const indices=new BufferAttribute(new Uint32Array(maxTriangles*3),1).setUsage(DynamicDrawUsage)
  geo.setAttribute('position',positions)
  geo.setIndex(indices)
  const pos=positions.array, ix=indices.array
  const local=new Uint32Array(33*33)
  // Cache only shared vertices on cell boundaries. Two 32-step rows and a
  // column cost much less than a dense map at maximum refinement.
  let above=new Uint32Array(span*32+1), below=above.slice()
  const left=new Uint32Array(33)
  // Rows above the refinement window are a fixed prefix in both buffers.
  // Save their last edge for stitching and leave the prefix resident after
  // each attribute has actually reached the renderer.
  // The 32→16→8→4 chain reaches three half-metre cells. Read a halo
  // beyond the 52-cell refinement window so a snap cannot change active
  // fans during the last metres of the outer collapse.
  const margin=half-53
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
    classifyCells(heights,span,margin,resolution,rows,support,diagonal)
    // Promote neighbours before applying the distance limits. The extra
    // support remains through the matching GPU transition to a coarser grid.
    for(let k=0;k<resolution.length;k++){
      const cap=limits[k]
      resolution[k]=Math.min(resolution[k],cap)
      rows[k]=Math.min(rows[k],cap)
    }
    // Retain the same edge rules under pathological refinement pressure.
    for(let cap=32;cap>2;cap/=2){
      let faces=0
      for(let k=0;k<resolution.length;k++)faces+=2*resolution[k]*rows[k]
      if(cap===32)geo.userData.pressure=faces
      if(faces<=maxTriangles)break
      for(let k=0;k<resolution.length;k++){
        if(resolution[k]===cap)resolution[k]=cap/2
        if(rows[k]===cap)rows[k]=cap/2
      }
    }
    // Skip both mesh generation and GPU uploads on uniform terrain.
    let changed=0
    while(changed<resolution.length&&resolution[changed]===previous[changed]&&
          rows[changed]===previousRows[changed]&&diagonal[changed]===previousDiagonal[changed])changed++
    if(changed===resolution.length)return geo
    previous.set(resolution)
    previousRows.set(rows)
    previousDiagonal.set(diagonal)
    let count=prefix?.count??0,verts=prefix?.verts??0
    if(prefix)above.set(prefix.edge)
    for(let j=prefix?margin:0;j<span;j++){
      for(let i=0;i<span;i++){
        const k=i+j*span,n=resolution[k],m=rows[k],sx=32/n,sz=32/m
        // Most cells use the original 25 cm grid. These can never have a
        // coarser neighbor. Reuse the five top and left vertices and emit
        // the four new ones directly in the same row-major order.
        if(n===2&&m===2&&i&&j){
          const x=2*(i-half),z=2*(j-half),col=i*32,p=verts*3
          const a=above[col],b=above[col+16],c=above[col+32]
          const d=left[16],e=verts,f=e+1
          const g=left[32],h=e+2,q=e+3
          pos[p]=pos[p+6]=x+1
          pos[p+3]=pos[p+9]=x+2
          pos[p+2]=pos[p+5]=z+1
          pos[p+8]=pos[p+11]=z+2
          below[col]=g
          below[col+16]=h
          below[col+32]=left[32]=q
          left[16]=f
          quad(ix,count,a,b,d,e)
          quad(ix,count+6,b,c,e,f)
          quad(ix,count+12,d,e,g,h)
          quad(ix,count+18,e,f,h,q)
          verts+=4
          count+=24
          continue
        }
        const mask=diagonal[k]|(rows[k-1]<m?1:0)|(rows[k+1]<m?2:0)|
                   (resolution[k-span]<n?4:0)|(resolution[k+span]<n?8:0)
        // The top and left edges already exist. Emit each row's new
        // vertices contiguously, skipping odd samples on coarser edges.
        const stepSize=2/n,stepRows=2/m, col=i*32
        if(j)for(let u=0;u<=n;u++)local[u]=above[col+u*sx]
        for(let v=j?1:0;v<=m;v++){
          const start=v*(n+1),zCoord=2*(j-half)+v*stepRows
          const step=v===m&&(mask&8)?2:1
          const last=(v&1)&&(mask&2)?n-1:n
          if(i)local[start]=left[v*sz]
          for(let u=i?step:0;u<=last;u+=step){
            pos[verts*3]=2*(i-half)+u*stepSize
            pos[verts*3+2]=zCoord
            local[start+u]=verts++
          }
          left[v*sz]=local[start+n]
        }
        for(let u=0;u<=n;u++)below[col+u*sx]=local[m*(n+1)+u]
        const list=patterns[n*33+m][mask]??=pattern(n,m,mask)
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
