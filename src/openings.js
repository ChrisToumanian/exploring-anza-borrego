import bridges from './bridges.json' with {type:'json'}
import profiles from './openings.json' with {type:'json'}

const {abs,floor,hypot,max,min}=Math
const ramp=(a,b,x)=>{
  const t=max(0,min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
export const halfDeck=5.7,thickness=.46

// Use the same orthonormal deck frame in the terrain worker, draw meshes,
// tyre contacts and chase camera. S increases along traffic and D to the right.
export const decks=profiles.map(p=>{
  const {a:[x,z],b:[u,v]}=bridges.find(b=>b.way===p.way)
  const len=hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len
  const span=(len-p.extent)*.5,inset=max(1.9,span)
  const page=floor(x/2048)+'_'+floor(z/2048)
  // The survey locates the road and wash. It does not locate the individual
  // supporting walls. Keep the mapped track in a bay, clear of the pillars.
  const supports=[]
  for(let i=1;i<p.bays;i++){
    const s=inset+(len-2*inset)*i/p.bays
    const shift=s-p.at
    supports.push(abs(shift)<3.85?p.at+Math.sign(shift||1)*3.85:s)
  }
  const silver=p.trail==='Silver Sands Drive'
  return {...p,dx,dz,x,z,len,inset,page,supports,silver}
})

export function deckLevel({len,levels},s,d){
  const last=levels.length-1,t=min(1,max(0,s/len))*last,i=min(last-1,floor(t))
  const edge=abs(d)>1.5,dir=d<0?-1:1,k=edge?2+dir:2
  const u=edge?(abs(d)-1.5)/(halfDeck-1.5):abs(d)/1.5
  const j=k+dir,a=levels[i],b=levels[i+1]
  const h=a[k]+(a[j]-a[k])*u,g=b[k]+(b[j]-b[k])*u
  return (h+(g-h)*(t-i))*.001
}

function deckBounds(p,pad,visit){
  const u=p.x+p.dx*p.len,v=p.z+p.dz*p.len
  visit(min(p.x,u)-pad,min(p.z,v)-pad,max(p.x,u)+pad,max(p.z,v)+pad)
}

// Save only posts inside a potential fill. After ordinary grading, put the
// native channel back below each suspended deck. All eight spans and their
// 14 m shoulders lie inside a single 1 m tile apiece.
export function preserveWashes(id,data,n){
  const affected=decks.filter(p=>p.page===id)
  if(!affected.length||n!==2049)return
  const [i,j]=id.split('_').map(Number)
  const saved=[]
  for(const p of affected){
    deckBounds(p,15,(x0,z0,x1,z1)=>{
      for(let z=floor(z0);z<=z1;z++)for(let x=floor(x0);x<=x1;x++){
        const a=x-p.x,b=z-p.z,s=a*p.dx+b*p.dz,d=b*p.dx-a*p.dz
        if(abs(d)>14)continue
        const blend=ramp(max(.8,p.inset-1.1),p.inset+2.5,min(s,p.len-s))
        if(blend===0)continue
        const k=x-i*2048+(z-j*2048)*n
        let floorY=data[k]
        if(p.silver){
          // D21 stops west of this wash. Interpolate the adjacent 2010
          // laser returns along the track, retaining the low headroom.
          const delta=abs(s-p.at-p.skew*d)
          const w=(1-ramp(2.5,7,delta))*(1-ramp(7,14,abs(d)))
          const y=p.way===104803495?-43.04+.019*d:-43.58-.018*d
          floorY+=w*(y-floorY)
        }
        saved.push(k,blend,floorY)
      }
    })
  }
  return ()=>{
    for(let i=0;i<saved.length;i+=3){
      const k=saved[i]
      data[k]+=saved[i+1]*(saved[i+2]-data[k])
    }
  }
}

// Mask only the wider page. Wheel contact and scatter retain their near
// masks above the bridge. Dirt-track distance remains visible below it.
export function hideBridgePaint(pixels,x0,z0,side){
  if(x0>47800||x0+1536<41100||z0> -30700||z0+1536< -41800)return
  for(const p of decks){
    deckBounds(p,9,(x,z,u,v)=>{
      const left=max(0,floor((x-x0)/.75)),top=max(0,floor((z-z0)/.75))
      const right=min(side,(u-x0)/.75),bottom=min(side,(v-z0)/.75)
      if(left>=right||top>=bottom)return
      for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
        const a=x0+(i+.5)*.75-p.x,b=z0+(j+.5)*.75-p.z
        const s=a*p.dx+b*p.dz,d=b*p.dx-a*p.dz
        if(s<.45||s>p.len-.45||abs(d)>7.25)continue
        const q=(i+j*side)*2
        pixels[q]=255
        // While the asphalt is absent, the paint byte can describe the
        // extra obstruction of the sky close to a broad concrete pier.
        let clearance=min(s,p.len-s)-p.inset
        for(const at of p.supports)clearance=min(clearance,abs(s-at-p.skew*d))
        pixels[q+1]=Math.round(128*ramp(.20,2.05,clearance))
      }
    })
  }
}
