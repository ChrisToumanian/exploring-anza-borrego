// Run from the project root. These three originals belong to the owner's
// Seventeen Palms field photographs. No full image or metadata ships.
import sharp from 'sharp'
import {join} from 'node:path'
import {randomFor} from '../src/flora.js'

const root=process.argv[2]??'E:/Photography/2004/03-03-04 Anza Borrego'
const {floor,min,max,sin,cos,abs}=Math
const clamp=v=>max(0,min(1,v))
const random=randomFor(17,2867)
const byte=x=>Math.round(255*clamp(x))
async function sample(id){
  const image=sharp(join(root,'IMG_'+id+'.JPG')).removeAlpha()
  const {data,info}=await image.raw().toBuffer({resolveWithObject:true})
  if(info.width!==3072||info.height!==2048)throw Error('Use original 3072 x 2048 photographs')
  return (x,y,c)=>{
    const i=floor(x),j=floor(y),k=3*(i+3072*j)+c,b=3072*3
    const u=x-i,v=y-j
    return ((1-v)*((1-u)*data[k]+u*data[k+3])+v*((1-u)*data[k+b]+u*data[k+b+3]))/255
  }
}
const leaf=await sample(2865),skirt=await sample(2867),stem=await sample(2868)
const atlas=Buffer.alloc(1024*512*4,255),bark=Buffer.alloc(512*512*3)
const save=(pixels,width,channels,name)=>sharp(pixels,{raw:{width,height:512,channels}})
  .webp({quality:90,alphaQuality:96,effort:5}).toFile('src/'+name+'.webp')

// Rectify the left stem above its wire. Blend a narrow border into the
// opposite edge before wrapping in both axes. Remove the broad cast shadow.
function trunk(u,v,c){
  const x=19+471*u+v*191,y=27+v*728
  return (stem(x,y,c)/[.53,.395,.29][c])**1.24*(.82-.14*v)
}
function strip(u,v,c){
  const a=clamp(u*8)
  return trunk(.86*u,v,c)*a+trunk(.86*(u+1),v,c)*(1-a)
}
for(let j=0;j<512;j++)for(let i=0;i<512;i++){
  const u=i/512,v=1-j/512,a=clamp(v*8)
  for(let c=0;c<3;c++){
    const val=strip(u,.86*v,c)*a+strip(u,.86*(1+v),c)*(1-a)
    bark[3*(j*512+i)+c]=byte(.035+val)
    if(i%2===0&&j%2===0)atlas[4*(j/2*1024+768+i/2)+c]=byte(.15+.83*val)
  }
}
await save(bark,512,3,'palm-stem')

// Unwrap one radiating leaf from IMG_2865 using its actual petiole.
// The folds and colour are photographic. Cut irregular slits and curling
// ends in alpha because the photographed tips overlap adjacent fans.
const ends=Array.from({length:60},()=>[.995-.26*random()**2,.29+.42*random(),.73+.36*random()])
for(let j=0;j<512;j++)for(let i=0;i<512;i++){
  const u=i/512,v=j/512,k=(j*1024+i)*4
  const n=u*49+.71*v*v*sin(21*u+v*3)+.18*v*sin(73*u)
  const [tip,start,shine]=ends[max(0,floor(n))]
  const f=n-floor(n),edge=1-abs(2*f-1)
  const a=clamp((tip-v)*54)*clamp((edge-.93*clamp((v-start)/(1-start))**1.52)*6+.41)
  const direction=-.68+u*2.03,r=16+v*168
  const x=686+r*cos(direction),y=706+r*sin(direction)
  const intensity=.24+2.03*leaf(x,y,1)
  const tone=intensity*shine*(.82+.29*edge+.12*(f>.5))
  atlas[k]=byte(tone*(.96+.3*v*v))
  atlas[k+1]=byte(tone)
  atlas[k+2]=byte(.85*tone+.12*leaf(x,y,2))
  atlas[k+3]=byte(a)
}

// A hanging skirt just left of the register, without any sky or wire.
for(let j=0;j<512;j++)for(let i=0;i<256;i++){
  const u=i/256,v=j/512,k=(j*1024+512+i)*4
  const x=207+u*357+118*v,y=4+792*v
  const n=39*u+.59*v*sin(9*v+15*u)+.24*sin(36*u)
  const f=n-floor(n),edge=1-abs(2*f-1)
  const [tip,start,shine]=ends[max(0,floor(n))]
  const depth=skirt(x,y,1)
  const split=clamp((v-start*.61)*.83)
  for(let c=0;c<3;c++)atlas[k+c]=byte((.055+skirt(x,y,c)*[1.03,1.16,1.34][c])*shine)
  atlas[k+3]=byte(clamp((tip-v)*79)*clamp(1+(edge+depth*.36-split*.97)*6))
}
// Preserve the shared atlas's grass cell and untextured neutral swatch.
for(let j=256;j<512;j++)for(let i=768;i<896;i++)atlas[(j*1024+i)*4+3]=0
for(let i=0;i<122;i++){
  const x=8+111*random(),h=50+195*random(),bend=(random()-.5)*.6
  for(let j=0;j<h;j++){
    const u=floor(x+bend*j*j/h)
    if(u<5||u>122)continue
    for(let k=0;k<(j<h*.64?3:1);k++){
      const idx=((256+j)*1024+768+u+k)*4
      atlas[idx]=atlas[idx+1]=atlas[idx+2]=byte(.4+.47*j/h)
      atlas[idx+3]=255
    }
  }
}
await save(atlas,1024,4,'palm-foliage')
