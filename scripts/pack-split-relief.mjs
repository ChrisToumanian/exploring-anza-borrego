// Build registered relief, colour and sky access. These are fields in
// wall coordinates. Only the six resulting PNGs need to ship in a checkout.
import sharp from 'sharp'
import {mkdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'

const root='.cache/split-mountain'
const dest='experiments/split-mountain'
const shots=['1940','1916','1911','1991','1856','0043']
const only=process.argv[3]
if(only&&!shots.includes(only))throw Error('Unknown photo '+only)
if(process.argv[2]&&process.argv[2]!=='--plate'){
  const originals=process.argv[2]
  await mkdir(root,{recursive:true})
  const rectangles=[
    [join(originals,'DSC_1940.jpg'),210,14,4680],
    ['.cache/rock-reference/DSC_1916-preview.jpg',455,30,5442],
    ['.cache/rock-reference/DSC_1911-preview.jpg',66,195,5850],
    // Keep the broad bed. The isolated knob on the left and the shrub
    // in the upper right make unmistakable landmarks when reused.
    ['.cache/rock-reference/DSC_1991-preview.jpg',818,805,2142],
    ['.cache/rock-reference/DSC_1856-preview.jpg',32,1022,3690],
    ['.cache/rock-reference/IMG_0043-crop.jpg',0,10,2040]
  ]
  for(const [i,[source,left,top,width]] of rectangles.entries()){
    if(only&&only!==shots[i])continue
    await sharp(source).extract({left,top,width,height:width/3})
      .resize(3072,1024).jpeg({quality:97}).toFile(join(root,shots[i]+'.input.jpg'))
  }
  process.exit(0)
}

const w=1536,h=512,W=1296,H=432
const clamp=t=>Math.max(0,Math.min(1,t))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const byte=t=>Math.round(255*clamp(t))
const mix=(a,b,t)=>a+(b-a)*t

// Separable running average. At a border keep the slope of a tilted
// plane by odd reflection around the last valid sample.
function blur(a,r){
  const b=new Float32Array(w*h),c=new Float32Array(w*h)
  function pass(input,out,m,n,dx,dy){
    for(let i=0;i<m;i++){
      const j=i*dy,last=j+(n-1)*dx
      let sum=input[j]*(2*r+1)
      out[j]=input[j]
      for(let x=1;x<n;x++){
        const lo=x-r-1,hi=x+r
        sum-=(lo<0?2*input[j]-input[j-lo*dx]:input[j+lo*dx])
        sum+=(hi>=n?2*input[last]-input[last-(hi-n+1)*dx]:input[j+hi*dx])
        out[j+x*dx]=sum/(2*r+1)
      }
    }
  }
  pass(a,b,h,w,1,w)
  pass(b,c,w,h,w,1)
  return c
}
function wrap(src,scale=1){
  const pitch=w*scale,width=W*scale,height=H*scale
  const out=new Float32Array(width*height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=smooth(1-(x+.5)/(pitch-width)),v=smooth(1-(y+.5)/((h-H)*scale))
    const k=y*pitch+x
    const top=u?mix(src[k],src[k+width],u):src[k]
    const lo=k+pitch*height
    out[y*width+x]=v?mix(top,u?mix(src[lo],src[lo+width],u):src[lo],v):top
  }
  return out
}
function rms(field){
  return Math.sqrt(field.reduce((sum,x)=>sum+x*x,0)/field.length)
}

function sculpt(depth,guide){
  // Discard the camera-to-wall trend. It is several times larger than
  // the useful signal at the oblique views. Preserve ledges at two scales.
  const broad=blur(blur(depth,157),125),medium=blur(blur(depth,37),32)
  const plane=depth.map((x,i)=>x-broad[i])
  const edge=depth.map((x,i)=>x-medium[i])
  const coarse=blur(blur(guide,22),15),soft=blur(blur(guide,5),4)
  const P=.316/rms(plane),E=.082/rms(edge)
  const raw=plane.map((x,i)=>P*x+E*edge[i]+.0035*(coarse[i]-128)+.0016*(soft[i]-coarse[i]))
  const field=wrap(blur(blur(raw,4),3)).map(v=>1.28*Math.tanh(v/1.28))
  // Enforce an upper bound on the pitch of a fracture. Even a hard
  // foreground/background jump cannot become a needle in the mesh.
  for(let sweep=0;sweep<5;sweep++){
    for(let i=0;i<field.length;i++){
      const k=sweep%2?field.length-i-1:i
      const east=k%W===W-1?k+1-W:k+1,south=(k+W)%field.length
      const step=.037
      field[k]=Math.min(field[k],field[east]+step,field[south]+step)
      field[east]=Math.min(field[east],field[k]+step)
      field[south]=Math.min(field[south],field[k]+step)
    }
  }
  return field
}

// Integrate a local horizon over the carved stone. Give occluders above
// the sample more weight than those below, where the wash reflects light.
function horizon(a){
  const light=new Float32Array(a.length)
  for(let ray=0;ray<10;ray++){
    const theta=ray*Math.PI/5
    const dx=Math.cos(theta),dy=Math.sin(theta)
    const steps=[5,9,14,21,32,47,66,94,133,181].map(r=>[
      Math.round(dx*r),Math.round(dy*r),1/(.014*r+.04)])
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const k=y*W+x
      let slope=0
      for(let j=0;j<steps.length;j++){
        const s=steps[j],t=(x+W+s[0])%W+W*((y+H+s[1])%H)
        slope=Math.max(slope,(a[t]-a[k])*s[2])
      }
      light[k]+=(1-.63*dy)*slope/Math.sqrt(1+slope*slope)/10
    }
  }
  return light
}
for(const name of shots){
  if(only&&only!==name)continue
  const bytes=await readFile(join(root,name+'.f32'))
  if(bytes.byteLength!==w*h*Float32Array.BYTES_PER_ELEMENT)throw Error('Invalid depth grid')
  const depth=new Float32Array(bytes.buffer,bytes.byteOffset,w*h)
  const guide=await sharp(join(dest,(name==='1916'||name==='1991')?'scallops.png':'blades.png'))
    .greyscale().resize(w,h,{fit:'fill'}).raw().toBuffer()
  const field=sculpt(depth,guide)
  const shade=horizon(field)
  const photo=sharp(join(root,name+'.input.jpg')).greyscale()
  const fine=await photo.clone().raw().toBuffer()
  const broad=await photo.blur(118).raw().toBuffer()
  const grain=wrap(Float32Array.from(fine,(v,i)=>Math.log((v+26)/(broad[i]+26))),2)
  const rgb=Buffer.alloc(12*W*H)
  for(let y=0;y<H*2;y++)for(let x=0;x<W*2;x++){
    const i=y*W*2+x,k=(y>>1)*W+(x>>1)
    rgb[i*3]=byte(.5+field[k]/2.56)
    rgb[i*3+1]=byte(.5+.66*grain[i])
    rgb[i*3+2]=byte(shade[k])
  }
  console.log(name,'RMS metres',rms(field),'mean horizon',shade.reduce((a,b)=>a+b,0)/shade.length)
  await sharp(rgb,{raw:{width:2*W,height:2*H,channels:3}}).png()
    .toFile(join(dest,'stone-'+name+'.png'))
}
