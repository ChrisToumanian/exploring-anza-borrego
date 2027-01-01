// Pack the wash-facing portion of DSC_0986 and the registered stereo field.
// The input coordinates below come from a 1250 px wide proof. The variable
// foot line excludes the parked car, foreground gravel and plants.
import sharp from 'sharp'
import {site,east,north,columns as cols,rows,along,altitude} from '../src/fold-data.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {inflateSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
const src=process.argv[2]
const {width,height}=await sharp(src).metadata()
if(width!==6048||height!==4032)throw Error('Use DSC_0986.JPG')
const registration=JSON.parse(readFileSync('.cache/registered.json'))
const clamp=t=>Math.min(1,Math.max(0,t))
function curve(knots,x){
  for(let i=2;i<knots.length;i+=2)if(x<=knots[i])
    return knots[i-1]+(knots[i+1]-knots[i-1])*clamp((x-knots[i-2])/(knots[i]-knots[i-2]))
  return knots.at(-1)
}
function bottom(x){
  return curve([0,592,75,568,115,523,203,530,251,552,271,616,359,624,465,640,565,648,702,661,760,661,828,648,890,647,901,624,935,597,1250,594],x)
}
function sample(x,y,data,w,h){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,k=i+j*w
  return (1-v)*(data[k]*(1-u)+data[k+1]*u)+v*(data[k+w]*(1-u)+data[k+w+1]*u)
}
const w=4800,h=2592
const raw={width:w,height:h,channels:3}
const pixels=await sharp(src).extract({left:0,top:0,width,height:Math.round(width*h/w)}).resize(w,h).removeAlpha().raw().toBuffer()
const soft=await sharp(pixels,{raw}).blur(53).raw().toBuffer()
for(let i=0;i<w;i++){
  const x=(i+.5)*1250/w, toe=bottom(x)*w/1250
  for(let j=0;j<h;j++){
    const k=(j*w+i)*3
    if(j>toe||j<46&&x<172) {
      const q=((j>toe?Math.floor(toe):46)*w+i)*3
      pixels.copy(pixels,k,q,q+3)
      continue
    }
    // Suppress the noon exposure gradient while retaining warm and cool
    // sediment and the small contact shadows within the fractures.
    const l=(pixels[k]+pixels[k+1]*2+pixels[k+2])*.25
    const avg=(soft[k]+soft[k+1]*2+soft[k+2])*.25
    const gain=(142/Math.max(52,avg))**.56*(1-.16*clamp((l-175)/70))
    for(let c=0;c<3;c++){
      const albedo=(l+(pixels[k+c]-l)*.86)*gain*[1.08,1.02,.935][c]
      pixels[k+c]=Math.min(243,Math.max(15,albedo))
    }
  }
}
await sharp(pixels,{raw}).webp({quality:94,effort:5}).toFile('public/materials/anticline.webp')

// Geometry has three channels, signed relief (millimetres) and a soft edge.
// Use a small, bounded amount of inferred relief from the sediment cracks.
// This term is independent of the much larger triangulated offsets.
const wall=Int16Array.from(new Int16Array(readFileSync('.cache/wall-depth.bin').buffer))
const heights=new Float32Array(3*gorgeSide*gorgeSide)
heights.set(unpack(inflateSync(readFileSync('public/land/gorge2.bin')),gorgeSide),2*gorgeSide*gorgeSide)
function eastFace(z,y){
  let a=-10,b=15
  for(let step=0;step<13;step++){
    const m=(a+b)*.5
    if(gorgeHeight(heights,site.x+east*m+north*z,site.z+east*z-north*m,0)>=site.y+y)a=m
    else b=m
  }
  return b
}
const laser=(z,h)=>sample((18+z)*10,Math.max(0,h*10),wall,361,201)*.001
const field=Buffer.alloc(cols*rows*3)
const depthMap=new Float32Array(cols*rows)
const layers=await Promise.all([0,2,10,34].map(async sigma=>{
  let map=sharp(pixels,{raw}).resize(cols,rows,{fit:'fill'}).greyscale()
  if(sigma)map=map.blur(sigma)
  return map.raw().toBuffer()
}))
for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const k=j*cols+i
  const x=1250*i/(cols-1), y=675*j/(rows-1)
  const toe=bottom(x)
  const {width:W,height:H}=registration
  const read=data=>sample(x/1250*(W-1.00001),y/750*(H-1),data,W,H)
  const stereo=read(registration.meters),support=read(registration.weight)
  const [a,b,c,d]=layers.map(layer=>layer[k])
  const inferred=(a-b)*.00145+(b-c)*.0038+(c-d)*(.008-.006*support)
  const z=along(i),h=altitude(i,j)
  const dem=eastFace(z,Math.max(1.02+.024*z,h))
  const actual=laser(z,h)
  // Use the cloud for projecting rock masses. Blend out very low-frequency
  // bulges underneath the triangulated beds to avoid adding their depth twice.
  const broad=(laser(z-1.2,h)+laser(z+1.2,h)+laser(z,h+1)+laser(z,h-1))*.25
  const shape=actual+.63*support*(broad-actual)
  const relief=.94*stereo+Math.max(-.24,Math.min(.25,inferred))
  const mask=Math.min((x-10)/207,(1238-x)/226,(y-9)/156,(toe-y+3)/10,
    (toe-y+4)/126+clamp((x-224)/120)*clamp((944-x)/112))
  const irregular=clamp(mask+(a-c)/145+.11*Math.sin(.042*x+.015*y)*Math.cos(.056*y))
  const coverage=irregular**2*(3-2*irregular)
  const face=shape+.32+.56*support+relief
  const offset=.11+.16*support
  // Geometry and colour get separate transitions. Pixel-scale variation
  // must never move an entire projecting rib back into the underlying DEM.
  const edge=Math.min((x-9)/155,(1241-x)/182,(y-2)/145,
    (toe-y+34)/110+clamp((x-226)/85)*clamp((941-x)/63))
  const f=clamp(edge)
  depthMap[k]=dem-.07+f*f*(3-2*f)*(Math.max(offset,face-dem)+.07)
  field[3*k+2]=Math.round(255*coverage)
}
// Constrain steep changes at sparse cloud samples and along the cut edge.
// A neighbouring vertex spans about 55 mm on the wall.
for(let pass=0;pass<14;pass++){
  const prev=depthMap.slice()
  for(let k=0;k<depthMap.length;k++){
    const i=k%cols
    const left=i?prev[k-1]:prev[k],right=i<cols-1?prev[k+1]:prev[k]
    const above=prev[k-cols]??prev[k],below=prev[k+cols]??prev[k]
    const limit=Math.max(.09,.17*field[k*3+2]/255)
    const high=Math.min(left,right,above,below)+limit
    const low=Math.max(left,right,above,below)-limit
    if(prev[k]<low||prev[k]>high)depthMap[k]=.2*prev[k]+.2*(left+right+above+below)
  }
}
for(let k=0;k<depthMap.length;k++)field.writeInt16LE(Math.round(depthMap[k]*1000),k*3)
writeFileSync('public/materials/anticline.bin',field)
