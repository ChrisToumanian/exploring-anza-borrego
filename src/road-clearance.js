import highways from './highways.json' with {type:'json'}
import trails from './dirt-paths.js'

// A plant tile can enter the cache beyond the edge of the near driving
// texture, then persist all the way to the bonnet. Test the actual routes
// once at placement, independently of texture uploads and camera position.
const cell=64
const {min,max,floor,ceil,hypot}=Math
const id=(x,z)=>x*65536+z
let shared

export function roadClearance(paved=highways,dirt=trails){
  const common=paved===highways&&dirt===trails
  if(common&&shared)return shared
  const bins=new Map()
  function index({points},clearance){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[bx,bz]=points[i]
      const dx=bx-x,dz=bz-z
      const n=ceil(hypot(dx,dz)/cell)
      if(!n)continue
      const line={x,z,dx,dz,inv:1/(dx*dx+dz*dz),clearance}
      // A long diagonal should not fill the whole bounding rectangle.
      // Pad for the widest crown as well as the paved shoulder.
      const pad=clearance+4
      for(let j=0;j<n;j++){
        const x0=x+dx*j/n,z0=z+dz*j/n,x1=x+dx*(j+1)/n,z1=z+dz*(j+1)/n
        for(let u=floor((min(x0,x1)-pad)/cell);u<=floor((max(x0,x1)+pad)/cell);u++)
          for(let v=floor((min(z0,z1)-pad)/cell);v<=floor((max(z0,z1)+pad)/cell);v++){
            const key=id(u,v)
            let lines=bins.get(key)
            if(!lines)bins.set(key,lines=[])
            if(lines.at(-1)!==line)lines.push(line)
          }
      }
    }
  }
  for(const road of paved)index(road,road.name==='State Route 86'?6:4.85)
  for(const road of dirt)index(road,3.4)
  function blocked(x,z,r=0){
    const lines=bins.get(id(floor(x/cell),floor(z/cell)))
    if(!lines)return false
    for(const line of lines){
      const a=x-line.x,b=z-line.z,t=max(0,min(1,(a*line.dx+b*line.dz)*line.inv))
      if((a-t*line.dx)**2+(b-t*line.dz)**2<(line.clearance+r)**2)return true
    }
    return false
  }
  if(common)shared=blocked
  return blocked
}
