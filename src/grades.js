import highways from './highways.json' with {type:'json'}
import grades from './grades.json' with {type:'json'}

// Work in world metres. The same Float32 posts are sampled by the tyres
// and the terrain shader. The grade, crossfall and crown are independent
// of the loaded neighbours and the current position of the vehicle.
const size=2048, block=32, shoulder=6.35, edge=14, blend=5
const {max,min,abs,floor,hypot,sqrt}=Math
const key=(x,z)=>x*8192+z
const ramp=(a,b,x)=>{
  const t=max(0,min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

function indexRoads(){
  const blocks=new Map()
  highways.forEach(({points,circle},i)=>{
    const {length,ties,rise,bank}=grades.roads[i]
    const last=rise.length-1, scale=last/length
    const height=new Float64Array(last+3)
    const angle=new Float32Array(last+1), crown=new Float32Array(last+1)
    let y=0
    for(let j=0;j<=last;j++){
      y+=rise[j]
      height[j+1]=y*.001
      const slope=bank[j]*.001
      angle[j]=slope*ramp(.006,.03,abs(slope))
      // Roll a shallow two-sided crown into measured banking on bends.
      // Within each intersection all arms share a single fitted plane.
      let factor=1-ramp(.016,.041,abs(slope))
      for(const at of ties){
        const weight=ramp(7,20,abs(j/scale-at))
        factor*=weight
        angle[j]=slope+(angle[j]-slope)*weight
      }
      crown[j]=.016*factor
    }
    height[0]=2*height[1]-height[2]
    height[last+2]=2*height[last+1]-height[last]
    const profile={height,angle,crown,last,scale}
    let s=0
    for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],[bx,bz]=points[j]
      const dx=bx-x,dz=bz-z,len=hypot(dx,dz)
      const line={x,z,ux:dx/len,uz:dz/len,len,s,profile,first:!circle&&j===1,end:!circle&&j===points.length-1}
      // Split only for spatial indexing. Some straight sections span
      // several kilometres, while individual curves can be only 2 m.
      const pieces=Math.ceil(len/block)
      for(let k=0;k<pieces;k++){
        const x0=x+k*dx/pieces,z0=z+k*dz/pieces
        const x1=x0+dx/pieces,z1=z0+dz/pieces
        for(let a=floor((min(x0,x1)-edge)/block);a<=floor((max(x0,x1)+edge)/block);a++){
          for(let b=floor((min(z0,z1)-edge)/block);b<=floor((max(z0,z1)+edge)/block);b++){
            const id=key(a,b)
            let bucket=blocks.get(id)
            if(!bucket)blocks.set(id,bucket=[])
            if(bucket[bucket.length-1]!==line)bucket.push(line)
          }
        }
      }
      s+=len
    }
    if(abs(s-length)>.001)throw Error('Highway geometry changed. Rebuild grades.json')
  })
  return blocks
}

function section({height,angle,crown,last,scale},s,d){
  // Catmull-Rom interpolation keeps the longitudinal slope continuous
  // between six-metre stations. Bank and crown vary more slowly.
  const u=max(0,min(last,s*scale)),j=min(last-1,floor(u)),t=u-j
  const a=height[j],b=height[j+1],c=height[j+2],e=height[j+3]
  const level=b+.5*t*(c-a+t*(2*a-5*b+4*c-e+t*(3*(b-c)+e-a)))
  const tilt=angle[j]+t*(angle[j+1]-angle[j])
  const fall=crown[j]+t*(crown[j+1]-crown[j])
  return level+d*tilt-fall*(sqrt(d*d+.36)-.6)
}

function grade(lines,x,z,original){
  let weight=0,total=0,nearest=edge*edge
  for(let i=0;i<lines.length;i++){
    const l=lines[i],dx=x-l.x,dz=z-l.z
    const along=dx*l.ux+dz*l.uz, past=along-l.len
    if((along<=-blend&&!l.first)||(past>=blend&&!l.end))continue
    const side=dz*l.ux-dx*l.uz
    const over=max(0,-along,past),d2=side*side+over*over
    if(d2>=edge*edge)continue
    nearest=min(nearest,d2)
    // Adjacent segment projections overlap at bends. Blend the grade
    // across them and favour pavement over any intersecting shoulder.
    const share=(l.first?1:ramp(-blend,blend,along))-(l.end?0:ramp(-blend,blend,past))
    const penalty=max(0,(sqrt(d2)-3.8)*.6)
    const w=share/(1+penalty**4)
    weight+=w
    total+=w*section(l.profile,l.s+along,side)
  }
  if(!weight)return original
  return original+(total/weight-original)*(1-ramp(shoulder,edge,sqrt(nearest)))
}

function stitch(data,n,seams,touched){
  // The odd posts on a fine edge must lie on the straight segment from
  // the coarser page. Leave original data outside the road band alone.
  for(let side=0;side<4;side++){
    const k=seams[side]
    if(k===1)continue
    const stride=side<2?n:1,base=[0,n-1,0,n*(n-1)][side]
    for(let a=0;a<n-1;a+=k){
      let changed=false
      for(let b=0;b<=k;b++)if(touched[side*n+a+b])changed=true
      if(!changed)continue
      const i=base+a*stride,lo=data[i],hi=data[i+k*stride]
      for(let b=1;b<k;b++)data[i+b*stride]=lo+(hi-lo)*(b/k)
    }
  }
}

let blocks
export function gradeHighways(id,data,n){
  const tile=/^(-?\d+)_(-?\d+)$/.exec(id)
  if(!tile)return
  blocks??=indexRoads()
  const x0=Number(tile[1])*size,z0=Number(tile[2])*size
  const step=size/(n-1),span=block/step
  const seams=grades.seams[id],touched=seams&&new Uint8Array(4*n)
  for(let row=0;row<n;row+=span)for(let col=0;col<n;col+=span){
    const lines=blocks.get(key(x0/block+col/span,z0/block+row/span))
    if(!lines)continue
    const bottom=min(n,row+span),right=min(n,col+span)
    for(let j=row;j<bottom;j++)for(let i=col;i<right;i++){
      const a=j*n+i,h=data[a]
      data[a]=grade(lines,x0+i*step,z0+j*step,h)
      if(!touched||data[a]===h)continue
      if(i===0)touched[j]=1
      if(i===n-1)touched[n+j]=1
      if(j===0)touched[2*n+i]=1
      if(j===n-1)touched[3*n+i]=1
    }
  }
  if(seams)stitch(data,n,seams,touched)
}
