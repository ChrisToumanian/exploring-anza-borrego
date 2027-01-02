// Pack the three generated material scans into one extra aggregate layer.
// Each channel is a local contrast residual. Keep the aerial and calibrated
// field colour in the game, without carrying over broad baked illumination.
import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'

const source=process.argv[2]??'.cache/split-mountain'
const side=1152,overlap=102
const width=side+overlap
const rgb=Buffer.alloc(3*side*side)
function blend(i){
  const t=Math.min(1,i/(overlap-1))
  return t*t*(3-2*t)
}
for(const [channel,name] of ['wall','wash','bar'].entries()){
  const input=sharp(source+'/'+name+'.png').removeAlpha().greyscale().resize(width,width)
  const raw=await input.clone().raw().toBuffer()
  const broad=await input.blur(channel===0?52:27).raw().toBuffer()
  const detail=Float32Array.from(raw,(v,i)=>v-broad[i])
  // Wrap both ends through a short shared margin before generating mips.
  for(let y=0;y<width;y++)for(let x=0;x<overlap;x++){
    const k=y*width+x
    detail[k]+=(detail[k+side]-detail[k])*(1-blend(x))
  }
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const k=y*width+x
    let d=detail[k]
    if(y<overlap)d+=(detail[k+width*side]-d)*(1-blend(y))
    rgb[3*(y*side+x)+channel]=Math.max(0,Math.min(255,Math.round(128+d)))
  }
}
await mkdir('experiments/split-mountain',{recursive:true})
await sharp(rgb,{raw:{width:side,height:side,channels:3}})
  .png().toFile('experiments/split-mountain/relief.png')
