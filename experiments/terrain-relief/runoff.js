// One metre posts. Keep the downhill paths continuous in XZ. Snapping a
// path to one of eight neighbours embosses diagonal lines on long slopes.
const {abs,floor,max,min,sqrt}=Math
const ramp=(a,b,x)=>{
  const f=min(1,max(0,(x-a)/(b-a)))
  return f*f*(3-2*f)
}

// Separable running box with repeated edges. Two passes give a tent.
function smooth(a,w,h,r){
  const tmp=new Float32Array(a.length),out=new Float32Array(a.length)
  const inv=1/(2*r+1)
  for(let j=0;j<h;j++){
    const start=j*w
    let sum=(r+1)*a[start]
    for(let i=1;i<=r;i++)sum+=a[start+i]
    for(let i=0;i<w;i++){
      tmp[start+i]=sum*inv
      sum+=a[start+min(w-1,i+r+1)]-a[start+max(0,i-r)]
    }
  }
  for(let i=0;i<w;i++){
    let sum=(r+1)*tmp[i]
    for(let j=1;j<=r;j++)sum+=tmp[i+w*j]
    for(let j=0;j<h;j++){
      out[i+j*w]=sum*inv
      sum+=tmp[i+w*min(j+r+1,h-1)]-tmp[i+w*max(0,j-r)]
    }
  }
  return out
}

// Independent of iteration order and of the size of a page.
function noise(x,z,seed){
  let n=Math.imul(x,374761393)^Math.imul(z,668265263)^seed
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}

function rain(bed,w,h,x0,z0,seed){
  const dx=new Float32Array(bed.length),dz=new Float32Array(bed.length)
  const flux=new Float32Array(bed.length)
  for(let i=w+1;i<bed.length-w-1;i++){
    dx[i]=(bed[i-1]-bed[i+1])*.5
    dz[i]=(bed[i-w]-bed[i+w])*.5
  }
  for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
    const k=i+j*w
    if(dx[k]*dx[k]+dz[k]*dz[k]<.018)continue
    let x=i+noise(i+x0,j+z0,seed),z=j+noise(i+x0,j+z0,seed+73)
    let u=0,v=0,water=1
    for(let step=0;step<64;step++){
      if(x<1||z<1||x>=w-2||z>=h-2)break
      const a=floor(x),b=floor(z),p=a+b*w,s=x-a,t=z-b
      const nw=(1-s)*(1-t),ne=s*(1-t),sw=(1-s)*t,se=s*t
      const gx=nw*dx[p]+ne*dx[p+1]+sw*dx[p+w]+se*dx[p+w+1]
      const gz=nw*dz[p]+ne*dz[p+1]+sw*dz[p+w]+se*dz[p+w+1]
      const grade=sqrt(gx*gx+gz*gz)
      if(grade<.062)break
      // Turn with the local gradient, keeping some momentum around spurs.
      u=.32*u+gx/grade
      v=.32*v+gz/grade
      const length=sqrt(u*u+v*v)
      u/=length
      v/=length
      x+=u
      z+=v
      flux[p]+=nw*water
      flux[p+1]+=ne*water
      flux[p+w]+=sw*water
      flux[p+w+1]+=se*water
      water*=.964*min(1,grade*5.4)
      if(water<.04)break
    }
  }
  return flux
}

// Estimate *additional* relief, not total erosion. A converging flow
// should deepen an existing hollow, a sheet of water should not lower
// the entire hill. Contrast local discharge against its neighbourhood.
export function runoff(dem,w,h,x0=0,z0=0){
  if(w<48||h<48||dem.length!==w*h)throw Error('Invalid one metre runoff grid')
  const n=dem.length
  const fine=smooth(dem,w,h,1),shoulder=smooth(smooth(fine,w,h,4),w,h,4)
  const broad=smooth(smooth(shoulder,w,h,10),w,h,10)
  const grit=new Float32Array(n),bed=new Float32Array(n)
  for(let j=0,p=0;j<h;j++)for(let i=0;i<w;i++,p++)
    grit[p]=noise(x0+i,z0+j,1229)-.5
  const joints=smooth(grit,w,h,1),patch=smooth(grit,w,h,4)
  for(let p=0;p<n;p++){
    // The survey retains the major divides. Small variations in
    // resistance give tributaries a way to start on smooth planes.
    bed[p]=.65*fine[p]+.35*dem[p]+.84*joints[p]+3.6*patch[p]
  }
  const rill=new Float32Array(n)
  for(let pass=0;pass<2;pass++){
    const flow=rain(bed,w,h,x0,z0,117*pass+201)
    const apron=smooth(flow,w,h,1),mean=smooth(apron,w,h,6)
    for(let p=0;p<n;p++){
      const stream=.58*flow[p]+.42*apron[p]
      const q=(stream-mean[p])/(stream+mean[p]+9)
      // Preserve some deposition between channels. More water carries
      // more sediment away. The second storm follows the first cuts.
      const depth=q*(q>0?1.16+.94*ramp(17,135,stream):.51)
      bed[p]-=.53*depth
      rill[p]+=depth*(pass?.62:.38)
    }
  }
  const apron=smooth(rill,w,h,1)
  const delta=new Float32Array(n)
  for(let j=2;j<h-2;j++)for(let i=2;i<w-2;i++){
    const k=i+w*j
    const gx=fine[k-1]-fine[k+1],gz=fine[k-w]-fine[k+w]
    const grade=.5*sqrt(gx*gx+gz*gz)
    // Keep flats and cliffs. On a divide the two sides cancel in the
    // gradient, so use local convexity as evidence of a ridge as well.
    const crest=fine[k]-shoulder[k]
    const active=ramp(.105,.36,grade+.26*max(0,crest))*(1-ramp(.89,1.49,grade))
    if(!active)continue
    const spur=shoulder[k]-broad[k]
    const rib=.72*crest/sqrt(1+.16*crest*crest)+.31*spur/sqrt(1+.06*spur*spur)
    // Recover the survey's short breaks, including the terrace at the
    // toe, without amplifying individual quantized elevation steps.
    const joint=.61*(dem[k]-fine[k])+.58*joints[k]+.095*grit[k]
    const scour=.73*rill[k]+.61*apron[k]
    const cut=rib+joint-scour
    delta[k]=active*cut/sqrt(1+.061*cut*cut)
  }
  return delta
}
