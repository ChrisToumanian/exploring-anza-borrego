// node scripts/fold-partings.mjs [--detail] [new-side.jpg ...] from repo root
// Fixed ?check=foldSide&still framing. Dark linear marks, not a physical
// fracture inventory. Overlapping samples describe the same joint.
import sharp from 'sharp'
import {basename} from 'node:path'
const W=1701,H=1097
const panels=[
  ['west ledges',330,93,455,232],
  ['west foot',352,335,452,201],
  ['fold upper',1000,182,445,164],
  ['fold middle',1010,360,442,187],
  ['fold base',1080,569,349,116],
  ['left pillar',44,172,170,327]
]
const {min,max,abs,floor,sqrt,exp,round}=Math
async function read(file){
  const {data,info}=await sharp(file).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true})
  if(info.width!==W||info.height!==H||info.channels!==3)throw Error('Expected 1701 x 1097 frame in '+file)
  const raw=new Float32Array(W*H)
  for(let p=0;p<raw.length;p++)raw[p]=.2126*data[p*3]+.7152*data[p*3+1]+.0722*data[p*3+2]
  return raw
}

// Near-horizontal partings. Average a 47 px strip across each possible
// bearing within ten degrees of horizontal, keeping only well supported
// minima in the vertical profile. Count stripes of nearly equal spacing.
function partings(raw,[panel,x0,z0,w,h]){
  // Subtract vertical luminance profiles at 0.55 and 2 px blur.
  const response=new Float32Array(w*h)
  for(const sigma of [2,.55]){
    const n=round(sigma*4)
    const kernel=Array.from({length:2*n+1},(_,i)=>exp(-.5*((i-n)/sigma)**2))
    const sum=kernel.reduce((a,b)=>a+b)
    for(let z=0;z<h;z++)for(let x=0;x<w;x++){
      let value=0
      for(let d=-n;d<=n;d++){
        const r=z+d,j=r<0?-1-r:r>=h?2*h-1-r:r
        value+=kernel[n+d]*raw[x+x0+W*(j+z0)]
      }
      response[x+z*w]+=(sigma===2?1:-1)*value/sum
    }
  }
  let contrast=0,windows=0,cuts=0,three=0,four=0
  for(const r of response)contrast+=r*r
  for(let cx=27;cx<w-26;cx+=13){
    windows++
    let a=0,b=0
    for(let z=0;z<h;z++)for(let d=-23;d<=23;d++){
      const v=response[cx+d+z*w]
      a+=v;b+=v*v
    }
    const std=max(1,sqrt(b/(47*h)-(a/(47*h))**2))
    const score=new Float64Array(h),bearing=score.slice(),support=score.slice()
    for(let k=-6;k<=6;k++)for(let z=0;z<h;z++){
      const slope=k*.03
      if(z<23*abs(slope)||z+23*abs(slope)>h-1)continue
      let energy=0,count=0
      for(let d=-23;d<=23;d++){
        const r=z+d*slope,j=min(h-2,floor(r)),t=r-j,p=cx+d+j*w
        const value=(response[p]*(1-t)+response[p+w]*t)/std
        energy+=min(3,max(-3,value))
        if(value>.24)count++
      }
      if(energy/47>score[z]){
        score[z]=energy/47
        support[z]=count
        bearing[z]=slope
      }
    }
    // Separate peaks by six rows with 0.44 standard deviations
    // of prominence and support along at least 33 of the 47 columns.
    const peaks=[]
    for(let i=1;i<h-1;i++)if(score[i]>=.85&&score[i]>score[i-1]&&score[i]>=score[i+1])peaks.push(i)
    const distinct=[]
    for(const i of peaks.sort((a,b)=>score[b]-score[a]))
      if(distinct.every(j=>abs(i-j)>=6))distinct.push(i)
    const rows=distinct.filter(i=>support[i]>=33&&[-1,1].every(d=>{
      for(let j=i+d;j>=0&&j<h&&score[j]<=score[i];j+=d)if(score[j]<=score[i]-.44)return true
      return false
    })).sort((a,b)=>a-b)
    cuts+=rows.length
    // Adjacent gaps agree to 19% of their median or 1.25 px.
    let longest=[]
    for(let i=0;i<rows.length;i++)for(let j=i+3;j<=rows.length;j++){
      const block=rows.slice(i,j),angles=block.map(x=>bearing[x])
      const gaps=block.slice(1).map((v,k)=>v-block[k]).sort((a,b)=>a-b)
      if(max(...gaps)>21||max(...angles)-min(...angles)>.13)break
      const n=gaps.length,m=.5*(gaps[floor((n-1)/2)]+gaps[floor(n/2)])
      if(gaps.every(v=>abs(v-m)<=max(1.25,.19*m))&&block.length>longest.length)longest=block
    }
    if(longest.length>=3)three++
    if(longest.length>=4){
      four++
      if(process.argv.includes('--detail'))console.log(panel,x0+cx,longest.map(y=>z0+y).join('/'))
    }
  }
  return {panel,contrast:+sqrt(contrast/(w*h)).toFixed(2),cuts,run3:three+'/'+windows,run4:four+'/'+windows}
}

const files=['docs/screenshots/fold-side-photo.jpg','docs/screenshots/fold-side-stone.jpg',
  ...process.argv.slice(2).filter(f=>!f.startsWith('--'))]
if(process.argv.includes('--east'))files.push('docs/screenshots/tower-planes.jpg','docs/screenshots/tower-final.jpg')
const rows=[]
for(const file of files){
  const image=await read(file)
  const east=basename(file).startsWith('tower-')
  if(process.argv.includes('--detail'))console.log(basename(file))
  for(const roi of east?panels.slice(0,2):panels){
    const row=partings(image,roi)
    if(east)row.panel=row.panel.replace('west','east')
    rows.push({file:basename(file),...row})
  }
}
console.log('Contrast is vertical band-pass RMS. Cuts are supported troughs across overlapping strips.')
console.log('Run3 and run4 count strips containing at least three or four nearly equidistant cuts.')
console.table(rows)
