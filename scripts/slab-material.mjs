// A neutral, feathered relief field for the southern face. Broad shading
// comes from the actual mesh, sky and headlights in the game.
import sharp from 'sharp'
const input=process.argv[2]
if(!input)throw Error('Pass the original DSC_3917.JPG')
const info=await sharp(input).metadata()
if(info.width!==6048||info.height!==4032)throw Error('Expected 6048 x 4032')
const w=1240,h=888
const source=await sharp(input).resize(4800)
  .extract({left:2360,top:1464,width:w,height:h}).greyscale().raw().toBuffer()
const raw={width:w,height:h,channels:1}
const blur=sigma=>sharp(source,{raw}).blur(sigma).greyscale().raw().toBuffer()
const [local,large]=await Promise.all([blur(9),blur(42)])
// Stay inside the stone, excluding the cobbles across the foreground.
const border=[[65,779],[104,701],[177,632],[218,594],[295,577],[337,546],
  [402,508],[552,514],[610,486],[716,433],[731,409],[770,433],[811,475],
  [777,372],[808,305],[884,263],[936,282],[1019,388],[1118,558],[1210,769],
  [1187,761],[1113,695],[963,719],[882,789],[755,792],[715,835],[552,799],
  [383,833],[173,848],[118,821]]
const mask=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <polygon fill="white" points="${border.flat().join(' ')}"/></svg>`))
  .ensureAlpha().extractChannel(3).raw().toBuffer()
const feather=await sharp(mask,{raw}).blur(14).greyscale().raw().toBuffer()
const values=Buffer.alloc(w*h)
for(let k=0;k<values.length;k++){
  const mix=Math.max(0,feather[k]/127.5-1)*mask[k]/255
  const relief=Math.log((source[k]+4)/(local[k]+4))+.81*Math.log((local[k]+4)/(large[k]+4))
  values[k]=Math.max(0,Math.min(255,Math.round(128+155*mix*relief)))
}
await sharp(values,{raw}).webp({quality:92}).toFile('public/materials/tilt.webp')
