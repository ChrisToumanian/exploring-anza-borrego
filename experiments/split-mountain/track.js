import paths from '../../src/dirt-paths.js'

// Texel centres in the three adjacent Split Mountain surveys. A column
// of the survey is a row of the rock array, after Cuyamaca's lake data.
const x0=31873,z0=-4607,nx=768,nz=2304,offset=640
const radius=18

function routeColumns(){
  const route=paths.find(path=>path.name==='Fish Creek Wash').points
  const columns=Array.from({length:nx},()=>[])
  // The stored route runs upstream. Walk from north to south, starting
  // one full segment before the padded survey so the first UVs don't clip.
  const padding=32+20 // survey blend width and a full kernel beyond it
  const nearby=([x,z])=>x>=31872-padding&&x<=33408+padding&&z>=-4608-padding&&z<=padding
  const start=Math.min(route.length-1,route.findLastIndex(nearby)+1)
  const end=Math.max(0,route.findIndex(nearby)-1)
  let station=0
  for(let i=start;i>end;i--){
    const [ax,az]=route[i],[bx,bz]=route[i-1]
    const length=Math.hypot(bx-ax,bz-az)
    if(!length)continue
    const tx=(bx-ax)/length,tz=(bz-az)/length
    // Integrate along arc length so a dense run of vertices has no more
    // influence than a long straight segment of the same physical length.
    const count=Math.ceil(length/1.25),step=length/count
    for(let j=0;j<count;j++){
      const d=(j+.5)*step,x=ax+tx*d,z=az+tz*d
      const sample={x,z,tx,tz,step,s:station+d}
      const lo=Math.max(0,Math.ceil((x-radius-x0)/2))
      const hi=Math.min(nx-1,Math.floor((x+radius-x0)/2))
      for(let u=lo;u<=hi;u++)columns[u].push(sample)
    }
    station+=length
  }
  return columns
}

export function writeTrackField({data,width,height}){
  const stride=width*height*4
  if(width<offset+nz||height<nx||data.length<4*stride)throw Error('Insufficient rock texture storage')
  const columns=routeColumns()
  const sums=Array.from({length:7},()=>new Float64Array(nz))
  const [total,along,across,sumX,sumZ,sumTX,sumTZ]=sums
  for(let u=0;u<nx;u++){
    if(!columns[u].length)continue
    for(const row of sums)row.fill(0)
    for(const {x,z,tx,tz,step,s} of columns[u]){
      const dx=x0+2*u-x
      const lo=Math.max(0,Math.ceil((z-radius-z0)/2))
      const hi=Math.min(nz-1,Math.floor((z+radius-z0)/2))
      for(let v=lo;v<=hi;v++){
        const dz=z0+2*v-z
        const f=1-(dx*dx+dz*dz)/(radius*radius)
        if(f<=0)continue
        // Blend local tangent projections, not nearest points. The latter
        // collapse an entire wedge of UVs to one station at every bend.
        const f2=f*f,f4=f2*f2,w=step*f4*f4
        total[v]+=w
        sumX[v]+=w*dx
        sumZ[v]+=w*dz
        sumTX[v]+=w*tx
        sumTZ[v]+=w*tz
        across[v]+=w*(tx*dz-tz*dx)
        along[v]+=w*(s+tx*dx+tz*dz)
      }
    }
    for(let v=0;v<nz;v++){
      if(total[v]<1e-8)continue // keep the opaque 0xffff sentinel outside the halo
      // On a curve the average of the tangents hugs the outside while
      // the centroid of the samples cuts inside. Average these two line
      // fits to cancel first-order curvature bias, then normalize the
      // common normal (-tz,tx) to keep the track width in metres.
      const centroid=(sumTX[v]*sumZ[v]-sumTZ[v]*sumX[v])/total[v]
      const lateral=(across[v]+centroid)/(2*Math.hypot(sumTX[v],sumTZ[v]))
      const t=32768+Math.round(1024*lateral)
      const s=Math.max(0,Math.min(65535,Math.round(10*along[v]/total[v])))
      const k=4*(u*width+offset+v)+3
      data[k]=t>>8
      data[k+stride]=t&255
      data[k+2*stride]=s>>8
      data[k+3*stride]=s&255
    }
  }
}
