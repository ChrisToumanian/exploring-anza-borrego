import roads from './roads.json' with {type:'json'}
import highways from './highways.json' with {type:'json'}

const inner=8.5,outer=15,step=4
const segments=[]
function add(ax,az,bx,bz){
  const dx=bx-ax,dz=bz-az
  segments.push({ax,az,dx,dz,inv:1/(dx*dx+dz*dz||1),
    left:Math.min(ax,bx)-outer,right:Math.max(ax,bx)+outer,
    top:Math.min(az,bz)-outer,bottom:Math.max(az,bz)+outer})
}
for(const {name,points} of [...roads,...highways]){
  let [ax,az]=points[0]
  // Include the short approach drawn by trails.js.
  if(name==='Carrizo Badlands Overlook')add(28339.33,17815.37,ax,az)
  for(let i=1;i<points.length;i++){
    const [bx,bz]=points[i]
    // Bound the test rectangle for long diagonal highway segments.
    const pieces=Math.ceil(Math.hypot(bx-ax,bz-az)/80)||1
    for(let j=1;j<=pieces;j++){
      const t=j/pieces,u=(j-1)/pieces
      add(ax+(bx-ax)*u,az+(bz-az)*u,ax+(bx-ax)*t,az+(bz-az)*t)
    }
    ax=bx
    az=bz
  }
}

// Keep only the nearest segment at each touched cell. Applying each fade
// separately would cut deeper troughs around joins and winding sections.
let proximity=new Float32Array(0)
const touched=[]
export function maskRoutes(data,x0,z0,n){
  if(proximity.length<n*n)proximity=new Float32Array(n*n)
  const x=x0+step*.5,z=z0+step*.5
  const endX=x+step*(n-1),endZ=z+step*(n-1)
  let count=0
  for(const s of segments){
    if(s.right<x||s.left>endX||s.bottom<z||s.top>endZ)continue
    const lo=Math.max(0,Math.ceil((s.left-x)/step))
    const hi=Math.min(n-1,Math.floor((s.right-x)/step))
    const top=Math.max(0,Math.ceil((s.top-z)/step))
    const bottom=Math.min(n-1,Math.floor((s.bottom-z)/step))
    for(let j=top;j<=bottom;j++)for(let i=lo;i<=hi;i++){
      const k=j*n+i
      const u=x+step*i-s.ax,v=z+step*j-s.az
      const t=Math.min(1,Math.max(0,(u*s.dx+v*s.dz)*s.inv))
      const value=outer*outer-(u-t*s.dx)**2-(v-t*s.dz)**2
      if(value<=proximity[k])continue
      if(!proximity[k])touched[count++]=k
      proximity[k]=value
    }
  }
  for(let i=0;i<count;i++){
    const k=touched[i],d=Math.sqrt(outer*outer-proximity[k])
    const t=Math.max(0,(d-inner)/(outer-inner))
    const fade=t*t*(3-2*t)
    data[4*k+2]*=fade
    data[4*k+3]*=fade
    proximity[k]=0
  }
  return data
}
