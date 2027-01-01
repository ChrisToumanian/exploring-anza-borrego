// Run from the project root with node scripts/social-preview.mjs.
// Keep the title and color grade separate from the game renderer.
import sharp from 'sharp'

function smooth(a,b,x){
  const v=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return v*v*(3-2*v)
}

const {data:pixels,info}=await sharp('docs/screenshots/sunset-drive.jpg').removeAlpha()
  .raw().toBuffer({resolveWithObject:true})
const {width,height,channels}=info
if(width!==2400||height!==1260||channels!==3)throw Error('Expected a 2400 × 1260 RGB game frame')

// Diffuse the brightest highlights of the actual exposure at two scales.
const hot=new Uint8Array(width*height)
for(let i=0;i<hot.length;i++){
  hot[i]=Math.round(255*smooth(247,254,pixels[3*i+1])*smooth(251,255,pixels[3*i]))
}
const blur=radius=>sharp(hot,{raw:{width,height,channels:1}})
  .resize(1200).blur(radius).greyscale().raw().toBuffer()
const [flare,glow]=await Promise.all([blur(14),blur(6)])

for(let row=0,i=0;row<height;row++)for(let col=0;col<width;col++,i+=3){
  // Filter positions are in the final 1200 × 630 card's coordinate system.
  const x=col/2,y=row/2
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
  const l=.26*r+.63*g+.11*b
  const mid=smooth(47,159,l)*(1-smooth(155,246,l))
  const amber=smooth(-4,36,r-b)*smooth(167,247,l)*(1-smooth(220,252,b))
  const white=smooth(230,255,b)*smooth(242,255,r)
  const rgb=[
    r*1.04+(r-l)*.09+1-44*mid,
    g*1.045+(g-l)*.04-1-63*mid-43*amber,
    b*.98+(b-l)*.02+3-65*mid-76*amber
  ]

  // Graduated filter for the warm, bright sky and hazy distant ridges.
  const sky=1-smooth(-68,189,y)
  const bright=smooth(195,236,r)*(1-smooth(283,326,y))*smooth(13,26,r-b)
  const deep=1-smooth(213,249,g)
  const tone=[
    255-2.98*Math.min(21,255-r)-139*sky-41*deep+sky*1.9*(255-r),
    183-1.34*Math.min(50,244-g)-68*sky-29*deep,
    104+.52*(b-214)+.58*Math.min(44,244-g)-20*sky+3*deep
  ]

  // Bring down the exposure behind the lettering, preserving the headlights.
  const shade=(1-smooth(288,687,x))*(.99-.74*smooth(438,559,y))
  const vignette=Math.max(0,Math.hypot((x-660)/810,(y-323)/484)-.5)
  const detail=(1-.71*shade)*(1-.49*vignette)
  const gain=detail+bright*(1-detail)*.93
  const k=Math.floor(x)+1200*Math.floor(y)
  const diffuse=flare[k]*.97+glow[k]*.23
  for(let c=0;c<3;c++){
    let v=rgb[c]*(1-bright)+bright*tone[c]
    v=v*gain+[12,4,13][c]*(1-gain)
    v=v*(1-white)+[255,251,226][c]*white
    v+=diffuse*[1,.50,.16][c]*(1-Math.max(v,0)/255)
    pixels[i+c]=Math.round(Math.max(0,Math.min(255,v)))
  }
}

await sharp(pixels,{raw:{width,height,channels}}).resize(1200)
  .composite([{input:'docs/anza-wordmark.png',left:57,top:156}])
  .jpeg({quality:94,chromaSubsampling:'4:4:4'})
  .toFile('public/assets/anza-borrego-drive.jpg')
