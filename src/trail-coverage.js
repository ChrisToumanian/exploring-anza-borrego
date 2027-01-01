import tracks from './dirt-paths.js'

// The aerial pages are opaque. Their unused fourth component can carry
// the fraction of undisturbed surface, including in the existing mip chain.
// Keep all distances in metres so crossings of the 2 km seam stay aligned.
const {min,max,ceil,floor,sqrt}=Math
const size=2048,edge=3.5
export function writeTrailCoverage(rgba,i,j,routes=tracks){
  const left=i*size+.5,top=j*size+.5
  for(const {points} of routes){
    for(let k=1;k<points.length;k++){
      const p=points[k-1],q=points[k]
      const x=p[0]-left,z=p[1]-top,u=q[0]-left,v=q[1]-top
      if(min(x,u)>size+edge||max(x,u)<-edge||min(z,v)>size+edge||max(z,v)<-edge)continue
      const dx=u-x,dz=v-z,square=dx*dx+dz*dz,inv=1/(square||1)
      const a=max(0,ceil(min(x,u)-edge)),b=min(size-1,floor(max(x,u)+edge))
      const start=max(0,ceil(min(z,v)-edge)),end=min(size-1,floor(max(z,v)+edge))
      const slope=dz?dx/dz:0,radius=dz?edge*sqrt(square)/Math.abs(dz):Infinity
      for(let row=start;row<=end;row++){
        const h=row-z,c=x+h*slope
        const lo=max(a,ceil(c-radius)),hi=min(b,floor(c+radius))
        for(let col=lo;col<=hi;col++){
          const w=col-x,t=max(0,min(1,(w*dx+h*dz)*inv))
          const d2=(w-t*dx)**2+(h-t*dz)**2
          if(d2>=edge*edge)continue
          const f=max(0,(sqrt(d2)-1.1)/(edge-1.1))
          const at=(row*size+col)*4+3
          rgba[at]=min(rgba[at],Math.round(255*f*f*(3-2*f)))
        }
      }
    }
  }
}
