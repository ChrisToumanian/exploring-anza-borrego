import {DataTexture,FloatType,RGFormat,LinearFilter} from 'three'
import routes from './roads.json' with {type:'json'}
import {gorgeHeight} from './gorge.js'

// Smooth reference elevation of the dry channel between the surveyed banks.
// This field only guides the weathering. The tires still follow the DEM.
const wash=routes.find(route=>route.name==='Fish Creek Wash').points
const west=31872,north=-4608,step=4,width=384,height=1152
const radius=10
export function washDatum(dem,points=wash){
  const data=new Float32Array(width*height*2)
  const samples=[]
  function add(x,z,length) {
    const u=(x-west)/step-.5,v=(z-north)/step-.5
    if(u<2||v<2||u>width-3||v>height-3)return
    // Low quartile in a disk 4 m across rejects points on boulders and high
    // returns where the mapped centre line wanders onto a steep bank.
    samples.length=0
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      if(i*i+j*j<=4)samples.push(gorgeHeight(dem,x+i,z+j,0))
    }
    samples.sort((a,b)=>a-b)
    const reference=samples[3]
    if(samples[6]-reference>.52||reference-samples[0]>.52)return
    const lo=Math.max(0,Math.ceil(v-radius)),hi=Math.min(height-1,Math.floor(v+radius))
    const left=Math.max(0,Math.ceil(u-radius)),right=Math.min(width-1,Math.floor(u+radius))
    for(let j=lo;j<=hi;j++)for(let i=left;i<=right;i++){
      const d=((u-i)**2+(v-j)**2)/(radius*radius)
      if(d>=1)continue
      // Weight a continuous reach by length, independently of OSM vertices.
      const w=(1-d)**2*Math.exp(-8*d)*length
      const k=(i+j*width)*2
      data[k]+=reference*w
      data[k+1]+=w
    }
  }
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[x,z]=points[i]
    const length=Math.hypot(x-a,z-b),n=Math.ceil(length/2)
    for(let j=0;j<n;j++){
      const t=(j+.5)/n
      add(a+(x-a)*t,b+(z-b)*t,length/n)
    }
  }
  // Interpolating weighted elevation and support separately keeps the
  // height continuous around bends and at the edge of the fitted area.
  const t=new DataTexture(data,width,height,RGFormat,FloatType)
  t.minFilter=t.magFilter=LinearFilter
  t.needsUpdate=true
  return t
}
