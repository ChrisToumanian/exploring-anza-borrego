// Bake a world-space normal and occlusion field for the dry bed. The Nikon
// frame is a local input only. No scenic pixels or EXIF enter the game.
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
const file=process.argv[2]
if(!file)throw Error('Pass the local DSC_7647.JPG path')
const n=1536,overlap=222,size=n+overlap
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
async function ground(frame,mm,horizon,roll,far,span) {
  const {data,info:{width,height}}=await sharp(frame).greyscale().raw().toBuffer({resolveWithObject:true})
  if(width!==6048||height!==4032)throw Error('Expected a full-resolution Clark frame')
  const raw=new Float32Array(size*size)
  const lens=mm*width/35.9,tilt=Math.atan((2016-horizon)/lens)
  const c=Math.cos(tilt),s=Math.sin(tilt)
  for(let j=0;j<size;j++){
    const d=far-span*j/size
    const scale=lens/(c*d+s)
    for(let i=0;i<size;i++){
      const x=(i/size-.5)*span*scale
      const u=width*.5+x,v=height*.5+(c-s*d)*scale+roll*x
      if(u<0||v<2570||u>width-2||v>height-2)throw Error('Ray outside the near ground')
      const t=u%1,r=v%1,k=Math.floor(v)*width+Math.floor(u)
      raw[j*size+i]=((1-r)*((1-t)*data[k]+t*data[k+1])+r*((1-t)*data[k+width]+t*data[k+width+1]))/255
    }
  }
  return raw
}
// The 27 mm view contains unbroken plates in focus. Take only the fine
// flaking of their edges from the later close-up, at its own projection.
const wide=file.replace(/7647\.jpg$/i,'7642.JPG')
if(wide===file)throw Error('Expected DSC_7647.JPG next to DSC_7642.JPG')
const raw=await ground(wide,27,1760,.009,4.725,2.57)
const near=await ground(file,34.5,1658,.017,4.84,2.36)
// Separate broad exposure falloff from relief. A running box mean avoids
// boosting tiny, dark inclusions as though they were broad plate boundaries.
function box(src,w,r,periodic){
  let next=new Float32Array(w*w)
  const at=i=>periodic?(i+w)%w:clamp(i,0,w-1)
  for(let pass=0;pass<2;pass++){
    for(let j=0;j<w;j++){
      let sum=0
      const row=j*w
      for(let k=-r;k<=r;k++)sum+=src[row+at(k)]
      for(let x=0;x<w;x++){
        next[x*w+j]=sum/(2*r+1)
        sum+=src[row+at(x+r+1)]-src[row+at(x-r)]
      }
    }
    src=next
    next=new Float32Array(w*w)
  }
  return src
}
const base=box(box(raw,size,142,false),size,92,false)
for(let i=0;i<raw.length;i++)raw[i]=clamp(raw[i]/Math.max(.1,base[i]),0,1.8)

// Join the two overlapping strips through a minimum-error path. A narrow
// blend keeps one real edge at a join and does not superimpose crack networks.
function wrap(src,w,h){
  const out=new Float32Array(n*h)
  const cost=new Float32Array(overlap*h),path=new Int8Array(overlap*h)
  for(let j=0;j<h;j++)for(let i=0;i<overlap;i++){
    const k=j*overlap+i,p=j*w+i
    let best=0
    if(j){
      best=cost[k-overlap]
      for(let u=-1;u<=1;u+=2)if(i+u>=0&&i+u<overlap&&cost[k-overlap+u]<best){
        best=cost[k-overlap+u]
        path[k]=u
      }
    }
    const a=src[p],b=src[p+n]
    cost[k]=best+(a-b)**2+.24*Math.max(0,.9-Math.min(a,b))**2+
      .1*Math.max(0,12-Math.min(i,overlap-1-i))
  }
  let q=0
  const last=(h-1)*overlap
  for(let i=1;i<overlap;i++)if(cost[last+i]<cost[last+q])q=i
  for(let j=h-1;j>=0;j--){
    for(let i=0;i<n;i++){
      const k=j*w+i
      const t=smooth(.5+(i-q)/11)
      out[i*h+j]=t===1?src[k]:src[k]*t+src[k+n]*(1-t)
    }
    q+=path[j*overlap+q]
  }
  return out
}
const tone=wrap(wrap(raw,size,size),size,n)
const nearTile=wrap(wrap(near,size,size),size,n)
const nearMean=box(nearTile,n,2,true)
const fine=box(tone,n,1,true),mid=box(tone,n,4,true),field=box(tone,n,17,true)
const level=new Float32Array(n*n),out=Buffer.alloc(3*n*n)
for(let i=0;i<tone.length;i++){
  const fracture=smooth((.91-fine[i])/.52)
  const flake=(nearTile[i]-nearMean[i])*(.25+.75*fracture)
  level[i]=-.006*fracture+.0025*(mid[i]-field[i])+.001*flake
  out[3*i+2]=Math.round(255*clamp(.746+.55*(tone[i]-1)-.04*fracture+.24*flake,.12,.97))
}
for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=j*n+i
  const dx=(level[j*n+(i+n-1)%n]-level[j*n+(i+1)%n])*(n/7.4)
  const dz=(level[((j+n-1)%n)*n+i]-level[((j+1)%n)*n+i])*(n/7.4)
  const scale=127.5/Math.hypot(dx,dz,1)
  out[k*3]=Math.round(127.5+dx*scale)
  out[k*3+1]=Math.round(127.5+dz*scale)
}
const target=new URL('../public/land/clay.webp',import.meta.url)
const result=await sharp(out,{raw:{width:n,height:n,channels:3}}).webp({quality:95,smartSubsample:true}).toFile(fileURLToPath(target))
console.log(result.width,result.height,result.size)
