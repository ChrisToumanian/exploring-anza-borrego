// A cross section through successive vehicles in soft wash sediment.
// Two scalar fields survive the bake: height and the sorted, compacted
// surface left behind. Coordinates are metres across and along the trail.
import {writeFileSync} from 'node:fs'
import {deflateSync} from 'node:zlib'

const {sin,PI,abs,min,max,round,floor}=Math
const W=512,H=1920,rows=H*4,period=240
let seed=1234512
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const clip=x=>min(1,max(0,x))
const smooth=x=>clip(x)**2*(3-2*clip(x))
const lerp=(a,b,t)=>a+(b-a)*t
function drift(interval){
  const n=round(period/interval),a=Float32Array.from({length:n},()=>2*rand()-1)
  return s=>{
    const f=s*n/period,i=floor(f)
    return lerp(a[i%n],a[(i+1)%n],smooth(f-i))
  }
}
const lane=drift(16),braids=drift(23),sand=drift(12),pools=drift(4.6)
const slip=drift(7),rolls=drift(3.2),silt=drift(.73)
const paths=Array.from({length:15},(_,i)=>({
  offset:(2*rand()-1)*(i<10?1.46:.54),
  arc:drift(15+9*rand()),weave:drift(5+5*rand()),chatter:drift(.36),
  spacing:.704+.20*rand(),width:.098+rand()*.064,
  load:.5+.52*rand(),age:i/14,blocks:round(period/(.086+.053*rand())),
  tread:2*PI*rand(),bias:rand()-.5
}))
const packed=Buffer.alloc(2048*2048*2)
const h=new Float32Array(W),pressure=new Float32Array(W)
const xAt=u=>9*((u+.5)/W-.5)
for(let row=0;row<rows;row++){
  const s=(row+.5)/32
  const soft=smooth(.37+.67*sand(s)+.34*pools(s))
  const spread=.83+.41*braids(s)+.18*slip(s)
  const drifted=.39*lane(s)+.119*slip(s)
  const wave=sin(2*PI*s*353/period+2.7*rolls(s))
  h.fill(0)
  pressure.fill(0)
  for(const pass of paths){
    const {offset,arc,weave,chatter,spacing,width,load,age,blocks,tread,bias}=pass
    const centre=drifted+offset*spread+.583*arc(s)+.176*weave(s)+.010*chatter(s)
    const pitch=2*PI*blocks*s/period+tread
    const depth=load*(.005+.017*soft)*(.62+.38*age)
    // Older edges collapse and spread before a later tyre crosses them.
    // A tyre passing down the flank of a berm compresses that flank too.
    const reach=width+.069*(1-age)
    for(const side of [-1,1]){
      const path=centre+side*spacing
      const middle=round(W*(.5+path/9))
      for(let u=max(0,middle-26);u<min(W,middle+27);u++){
        const q=(xAt(u)-path)/reach,r=abs(q)
        const contact=1-smooth((r-.49)/.64)
        const rim=1-smooth(abs(r-1.21)/.81)
        const lug=sin(pitch+3.8*r+1.2*q+side*tread)
        const churn=age**4*(.52+.48*soft)*(.7*lug+.3*sin(13*q))
        const crush=1/(1+.48*max(0,pressure[u]))
        h[u]*=1-.39*contact
        h[u]+=depth*(rim*(.43+bias*q*.21)-contact*(1+.27*churn))*crush
        pressure[u]=pressure[u]*(1-.29*contact)+load*(contact*(1+.14*churn)-.26*rim)
      }
    }
  }
  // Four adjacent 60 m sections with a two metre gutter copied from the
  // preceding and following section so anisotropic footprints cross joins.
  const strip=floor(row/H),y=row%H
  const destinations=[(y+64)*2048+strip*W]
  if(y<64)destinations.push((H+y+64)*2048+((strip+3)%4)*W)
  if(y>=H-64)destinations.push((y-H+64)*2048+((strip+1)%4)*W)
  const ripple=wave*(.0008+.0017*rolls(s))+.0008*silt(s)
  for(let u=0;u<W;u++){
    const edge=smooth((4.36-abs(xAt(u)))/.68)
    const down=clip(pressure[u]*.67)
    const relief=edge*(h[u]+down*ripple)
    const sorted=edge*(.26*pressure[u]+.12*down*wave)
    for(const start of destinations){
      packed[2*(start+u)]=round(255*clip(.5+relief/.104))
      packed[2*(start+u)+1]=round(255*clip(.25+sorted))
    }
  }
}
writeFileSync(new URL('../experiments/split-mountain/passes.bin',import.meta.url),deflateSync(packed))
