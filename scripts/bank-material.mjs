// Pack the measured west bank and two local conglomerate patches into
// one RGB layer. All samples are relative to their own neighbourhood.
import sharp from 'sharp'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {Vector3} from 'three'
import {bendEye,bendProjection} from '../src/tower.js'
import {rockDepth} from './rock-depth.mjs'

const w=1152,h=960
const project=(x,y,z)=>{
  const a=new Vector3(x,y,z).sub(bendEye).applyMatrix3(bendProjection)
  return [a.x/a.z*w/334-.5,(a.y/a.z-48)*h/288-.5,1/a.z]
}
const depth=await rockDepth({name:['nose','talus'],w,h,far:512,project,x0:32200,x1:32614,z0:-1870,z1:-1415})

const [input,folder,output]=process.argv.slice(2)
if(!input||!folder)throw Error('Pass DSC_3921.JPG and the folder with DSC_1717.NEF and DSC_1710.NEF')
const pixels=Buffer.alloc(3072*h*3)
const clamp=v=>Math.min(1,Math.max(0,v))
const smooth=v=>clamp(v)**2*(3-2*clamp(v))
const rgb=(at,r,g,b)=>{
  pixels[at]=Math.round(255*clamp(r))
  pixels[at+1]=Math.round(63*clamp(g))*4
  pixels[at+2]=Math.round(255*clamp(b))
}
const blur=(data,width,sigma)=>sharp(data,{raw:{width,height:h,channels:1}})
  .greyscale().blur(sigma).raw().toBuffer()
const luminance=(photo,k)=>.29*photo[3*k]+.58*photo[3*k+1]+.13*photo[3*k+2]
const logRatio=(a,b)=>Math.log((a+15)/(b+15))

// Hand traces in the reference camera. Drop the sky, east bank, bar,
// visitor and wash floor before any local contrast operation.
const sky=[[0,59],[32,68],[80,81],[108,94],[145,121],[186,135],[225,164],
  [257,183],[299,199],[334,217]]
const shoulder=[[48,72],[80,80],[130,100],[162,107],[195,137],[222,148],
  [254,153],[275,158],[297,156],[312,151],[336,139]]
function trace(points,x){
  const i=Math.max(1,points.findIndex(([a])=>x<=a))
  const [l,u]=points[i-1],[r,v]=points[i]
  return u+(v-u)*clamp((x-l)/(r-l))
}
const metadata=await sharp(input).metadata()
if(metadata.width!==6048||metadata.height!==4032)throw Error('Expected original 6048 × 4032 photo')
const shot=await sharp(input).extract({left:0,top:484,width:3367,height:2903})
  .resize(w,h,{fit:'fill'}).removeAlpha().raw().toBuffer()
const lum=Buffer.alloc(w*h),mask=new Float32Array(w*h)
for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=j*w+i,x=(i+.5)*334/w,y=48+(j+.5)*288/h
  const bottom=329-28*smooth((x-169)/43)
  const side=trace(shoulder,y)-x
  const front=depth[k]<102
  const base=front?53:102
  const keep=smooth((y-trace(sky,x))/11)*smooth((bottom-y)/13)*smooth((318-x)/22)
    *smooth(x/21)*smooth((front?side-2:-side-1)/11)*smooth((490-depth[k])/47)
    *smooth((shot[3*k]-shot[3*k+2]+21)/16)
  mask[k]=keep
  lum[k]=Math.round(base+(luminance(shot,k)-base)*keep)
}
const [fine,wide]=await Promise.all([blur(lum,w,6),blur(lum,w,46)])
for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=j*w+i
  const stain=(shot[3*k]-shot[3*k+2])/(23+lum[k])
  const signal=.66*logRatio(lum[k],fine[k])+.51*logRatio(fine[k],wide[k])
    +.29*logRatio(wide[k],depth[k]<102?53:102)
  rgb((j*3072+i)*3,.5+signal*mask[k],mask[k]*clamp(.69+.79*stain),.25*Math.log2(depth[k]/32))
}

// Full-resolution JPEG previews in the two NEF originals. Raw sensor
// decoding and camera metadata are unnecessary for relative contrast.
async function panel(id,start,end,left,top,size,column){
  const nef=await readFile(join(folder,'DSC_'+id+'.NEF'))
  const src=sharp(nef.subarray(start,end))
  const m=await src.metadata()
  if(m.width!==6048||m.height!==4032)throw Error('Unexpected preview in '+id)
  const photo=await src.extract({left,top,width:size,height:size}).resize(h,h).raw().toBuffer()
  const light=Buffer.alloc(h*h)
  for(let i=0;i<h*h;i++)light[i]=Math.round(luminance(photo,i))
  const [base,mid,far]=await Promise.all([blur(light,h,2),blur(light,h,12),blur(light,h,64)])
  for(let j=0;j<h;j++)for(let i=0;i<h;i++){
    const k=j*h+i
    // Softer shoulders on highlights and pits. Infer rounded relief
    // mainly from the mid wavelengths. The blue channel is relief here.
    const grain=logRatio(light[k],base[k])
    const core=logRatio(base[k],mid[k])
    const cobble=logRatio(mid[k],far[k])
    const tone=.56*grain+.43*core+.31*cobble
    const stain=(photo[3*k]-photo[3*k+2]-21)/(58+light[k])
    rgb((j*3072+column+i)*3,.5+.5*Math.tanh(2.26*tone),.5+stain*1.55,
      .5+.48*Math.tanh(.93*core+1.37*cobble))
  }
}
await panel(1717,1206272,4448706,32,2060,1840,w)
await panel(1710,1323008,4893232,800,1260,1540,w+h)
const file=await sharp(pixels,{raw:{width:3072,height:h,channels:3}}).webp({lossless:true,effort:5}).toBuffer()
await writeFile(output??new URL('../public/materials/west-bank.webp',import.meta.url),file)
console.log('Bend and conglomerate material',file.length,'bytes')
