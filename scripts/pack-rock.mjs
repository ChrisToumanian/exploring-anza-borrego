// Only the cliff above the vehicles enters the material. No EXIF or camera data.
// node scripts/pack-rock.mjs <2073.jpg> <2119.jpg> <1796.JPG>
import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'
const alternate=process.argv[2]==='--beds'
const files=process.argv.slice(alternate?3:2)
if(files.length!==3)throw Error('Pass DSC_2073.jpg, DSC_2119.jpg and DSC_1796.JPG in that order.')
const w=alternate?3072:2048,h=alternate?960:640,pad=alternate?192:128
const packed=Buffer.alloc(3*w*h)
const clamp=t=>Math.max(0,Math.min(1,t))
function weight(x) {
  const s=clamp(x/pad)
  return s*s*(3-2*s)
}
for(let c=0;c<3;c++){
  const source=sharp(files[c])
  const {width,height}=await source.metadata()
  // The three shelf studies are crops from the unmodified, camera-embedded previews.
  const crop=alternate?[
    {left:472,top:40,width:5440,height:1920},
    {left:0,top:272,width:3400,height:1200},
    {left:4,top:252,width:2040,height:720}
  ][c]:{left:0,top:0,width,height:Math.floor(height*[.412,.495,.49][c])}
  const expanded=source.extract(crop).resize(w+pad,h+pad,{fit:'fill'}).greyscale()
  const luma=await expanded.clone().raw().toBuffer()
  const local=await expanded.clone().blur(alternate?79:55).raw().toBuffer()
  const mean=luma.reduce((a,b)=>a+b,0)/luma.length
  const sample=(x,y)=>{
    const i=y*(w+pad)+x
    return Math.log((luma[i]+22)/(alternate?.86*local[i]+.14*mean+22:.64*local[i]+.36*mean+22))
  }
  // Crossfade both borders, preserving small cracks and removing most exposure variation.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const u=weight(x),v=weight(y)
    const line=row=>sample(x,row)*u+(x<pad?sample(x+w,row)*(1-u):0)
    const a=line(y)*v+(y<pad?line(y+h)*(1-v):0)
    packed[3*(y*w+x)+c]=Math.round(255*clamp(.5+a*(alternate?[.69,1.25,.85][c]:1.12)))
  }
}
await mkdir('public/materials',{recursive:true})
await sharp(packed,{raw:{width:w,height:h,channels:3}}).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile('public/materials/'+(alternate?'shelves':'fish_creek')+'.jpg')
