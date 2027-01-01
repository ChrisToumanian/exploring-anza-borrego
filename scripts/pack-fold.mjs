// Only rock samples enter the game. Discard the lower left area of the
// reference containing the wash, parked vehicle and visitor, plus metadata.
import sharp from 'sharp'
const input=process.argv[2]
const image=sharp(input)
const {width,height}=await image.metadata()
if(width!==700||height!==467)throw Error('Pass the original IMG_0156_2.jpg')
const w=700,h=402
const pixels=await image.extract({top:0,left:0,width:w,height:h}).removeAlpha().raw().toBuffer()
for(let j=356;j<h;j++)for(let i=0;i<w;i++){
  const bottom=i<115?356:i>468?382:397
  const dst=(j*w+i)*3,src=(Math.min(j,bottom)*w+i)*3
  if(j>bottom)pixels.copy(pixels,dst,src,src+3)
}
await sharp(pixels,{raw:{width:w,height:h,channels:3}}).webp({quality:95}).toFile('public/materials/anticline.webp')
