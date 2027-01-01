// Only for detached talus that can support a tyre from above. The other
// shelf meshes can overhang an open road and need 3D clearance instead.
export function ledgeHeight({geo,x,z}){
  const p=geo.attributes.position.array
  const ix=geo.index?.array??Uint32Array.from({length:p.length/3},(_,i)=>i)
  if(!ix.length)return ()=>-Infinity
  if(!geo.boundingBox)geo.computeBoundingBox()
  const {min,max}=geo.boundingBox
  const scale=4 // 25 cm cells over a roughly 15 cm survey mesh
  const col=u=>Math.floor((u-min.x)*scale)
  const row=v=>Math.floor((v-min.z)*scale)
  const width=col(max.x)+1
  const starts=new Uint32Array(width*(row(max.z)+1)+1)

  // Count references, then fill one compact list backwards from each
  // cell's end. A triangle belongs to every cell of its projected bounds.
  function bin(faces){
    for(let t=0;t<ix.length;t+=3){
      const a=3*ix[t],b=3*ix[t+1],c=3*ix[t+2]
      const left=col(Math.min(p[a],p[b],p[c])),right=col(Math.max(p[a],p[b],p[c]))
      const top=row(Math.min(p[a+2],p[b+2],p[c+2])),bottom=row(Math.max(p[a+2],p[b+2],p[c+2]))
      for(let j=top;j<=bottom;j++)for(let k=j*width+left;k<=j*width+right;k++){
        if(faces)faces[--starts[k]]=t
        else starts[k]++
      }
    }
  }
  bin()
  for(let k=1;k<starts.length;k++)starts[k]+=starts[k-1]
  const faces=new Uint32Array(starts.at(-1))
  bin(faces)

  // Shelf X and Z are local to the block. The decoder has already added
  // its altitude to Y. Interpolate on the actual indexed diagonal.
  return (worldX,worldZ)=>{
    const u=worldX-x,v=worldZ-z
    if(u<min.x||u>max.x||v<min.z||v>max.z)return -Infinity
    const cell=row(v)*width+col(u)
    let highest=-Infinity
    for(let k=starts[cell];k<starts[cell+1];k++){
      const t=faces[k],a=3*ix[t],b=3*ix[t+1],c=3*ix[t+2]
      const dx=u-p[a],dz=v-p[a+2]
      const bx=p[b]-p[a],bz=p[b+2]-p[a+2]
      const cx=p[c]-p[a],cz=p[c+2]-p[a+2]
      const det=bx*cz-bz*cx
      if(det===0)continue
      const s=(dx*cz-dz*cx)/det
      if(s< -1e-9||s>1+1e-9)continue
      const r=(dz*bx-dx*bz)/det
      if(r< -1e-9||s+r>1+1e-9)continue
      highest=Math.max(highest,p[a+1]+s*(p[b+1]-p[a+1])+r*(p[c+1]-p[a+1]))
    }
    return highest
  }
}
