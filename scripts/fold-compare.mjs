// node scripts/fold-compare.mjs [candidate.jpg ...] from the repository root.
// Use unchanged 1701 x 1097 opening camera captures. The reference is the
// registered render, not the archive photograph. No image files are written.
import sharp from 'sharp'
import {basename} from 'node:path'

const W=1701,H=1097
// x, y, width, height in CSS-independent screenshot pixels. Allow a
// 20 px sampling margin around every panel, away from the HUD and car.
const panels=[
  ['upper left',185,100,356,258],
  ['upper mid',580,92,338,268],
  ['lower core',354,398,484,347],
  ['shoulder',955,110,208,479],
  ['right edge',1185,109,149,487],
  ['control',1550,103,120,492]
]
const {min,max,sqrt,cos,sin,PI,floor}=Math
const axes=Array.from({length:12},(_,k)=>[cos(PI*k/12),sin(PI*k/12)])
const median=a=>a.length?a.sort((a,b)=>a-b)[floor(a.length/2)]:null
const fixed=v=>v===null?null:+v.toFixed(2)

async function luminance(file){
  const {data,info}=await sharp(file).toColourspace('srgb').removeAlpha()
    .raw().toBuffer({resolveWithObject:true})
  if(info.width!==W||info.height!==H||info.channels!==3)
    throw Error(file+' must be an unscaled '+W+' x '+H+' opening frame')
  // Rec.709 coefficients on display code values. A small binomial kernel
  // limits single-pixel JPEG noise without hiding a 2–3 px dark seam.
  const raw=new Float32Array(W*H),luma=new Float32Array(W*H)
  for(let i=0;i<raw.length;i++)raw[i]=.2126*data[3*i]+.7152*data[3*i+1]+.0722*data[3*i+2]
  for(let i=W+1;i<raw.length-W-1;i++)
    luma[i]=(4*raw[i]+2*(raw[i-1]+raw[i+1]+raw[i-W]+raw[i+W])
      +raw[i-W-1]+raw[i-W+1]+raw[i+W-1]+raw[i+W+1])/16
  return luma
}

function measure(y,[panel,x0,y0,w,h]){
  const count=w*h
  function at(x,z){
    const u=floor(x),v=floor(z),i=u+v*W,a=x-u,b=z-v
    return (y[i]*(1-a)+y[i+1]*a)*(1-b)+(y[i+W]*(1-a)+y[i+W+1]*a)*b
  }
  // The darker of the two shoulders limits the dip. A simple one-sided
  // edge or gradual lighting change does not pass this test by itself.
  const dip=(x,z,u,v)=>min(at(x+8*u,z+8*v),at(x-8*u,z-8*v))-at(x,z)
  let sum=0,fine=0,troughs=0,thin=0
  const widths=[],contrasts=[]
  for(let z=y0;z<y0+h;z++)for(let x=x0;x<x0+w;x++){
    const p=x+z*W,c=y[p]
    sum+=c
    fine+=(y[p+1]-c)**2+(y[p+W]-c)**2
    let peak=0,best=0,axis
    for(const a of axes){
      const d=dip(x,z,a[0],a[1])
      if(d<8||1.4*d<best)continue
      // A narrow line can have equally bright shoulders in several
      // directions. Prefer the axis with the steeper inner walls.
      const strength=d+.4*max(0,min(d,dip(x,z,a[0]*.25,a[1]*.25)))
      if(strength>best){peak=d;best=strength;axis=a}
    }
    // A centre must be a local minimum across the crack. Require a
    // drop of at least 16% of the weaker shoulder and eight code values.
    if(peak<max(8,.16*(peak+c)))continue
    const [u,v]=axis
    if(c>at(x+u,z+v)||c>=at(x-u,z-v))continue
    troughs++
    // Check the same cross-section 8 px along the tangent in both
    // directions. Allow curvature or an offset of up to two pixels.
    function continues(d){
      for(let t=-2;t<=2;t++){
        if(dip(x+d*v+t*u,z-d*u+t*v,u,v)>=max(6,.45*peak))return true
      }
      return false
    }
    if(!continues(-8)||!continues(8))continue
    // Width at half of the centre-to-shoulder brightness change. This
    // is a local width at an 8 px scale, not a physical fracture width.
    function half(sign){
      let prev=c
      for(let d=.5;d<=8;d+=.5){
        const next=at(x+sign*u*d,z+sign*v*d)
        if(next>=c+.5*peak)return d-.5+.5*(c+.5*peak-prev)/(next-prev)
        prev=next
      }
      return 8
    }
    const width=half(1)+half(-1)
    widths.push(width)
    contrasts.push(100*peak/(c+peak))
    if(width<4)thin++
  }
  return {panel,luma:fixed(sum/count),fine:fixed(sqrt(fine/(2*count))),
    dipPct:fixed(median(contrasts)),widthPx:fixed(median(widths)),
    continuityPct:troughs?fixed(100*widths.length/troughs):null,
    linked10k:fixed(widths.length*1e4/count),thin10k:fixed(thin*1e4/count)}
}

const results=[]
for(const file of ['docs/screenshots/fold-stone.jpg','docs/screenshots/fold-shoulders.jpg',...process.argv.slice(2)]){
  const y=await luminance(file)
  for(const roi of panels)results.push({file:basename(file),...measure(y,roi)})
}
console.log('Luma and RMS adjacent differences in 8-bit values. Median dip and width on linked trough centres.')
console.log('Continuity is the linked share of candidate centres. Counts per 10k are samples, not individual joints. Thin <4 px.')
console.table(results)
