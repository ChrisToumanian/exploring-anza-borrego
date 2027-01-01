// Compile DSC_3918 into reflectance, warmth and depth. Only field rock
// enters the texture. No image, sky, vehicle, people or metadata are shipped.
import sharp from 'sharp'
import {readFile,writeFile} from 'node:fs/promises'
import {inflateSync} from 'node:zlib'
import {Vector3} from 'three'
import {eye,projector} from '../src/tower.js'
import {readShelves} from '../src/shelves.js'
import {unpack} from '../src/decode.js'

const input=process.argv[2]
if(!input)throw Error('Pass path to DSC_3918.JPG')
const w=1536,h=1856
const clamp=x=>Math.max(0,Math.min(1,x))
const depth=new Float32Array(w*h).fill(100)
const base=new URL('../public/',import.meta.url)
const raw=async file=>inflateSync(await readFile(new URL(file,base)))
const mesh=await raw('land/cliffs/tower.bin')
const {blocks:[block]}=readShelves(mesh.buffer.slice(mesh.byteOffset,mesh.byteOffset+mesh.length),1)
const grid=unpack(await raw('land/gorge2.bin'),3073)

function project(x,y,z){
  const a=new Vector3(x,y,z).sub(eye).applyMatrix3(projector)
  const u=(a.x/a.z-228)/372
  return [(1.55-.55*u)*u*w-.5,a.y/a.z*h/330-.5,1/a.z]
}
// Perspective-correct nearest depth from the packed mesh and the
// continuous wall behind it. Reject back layers through the front rock.
function raster(a,b,c){
  const [x,y,iz]=a
  if(iz<=0||b[2]<=0||c[2]<=0)return
  const ax=b[0]-x,ay=b[1]-y,bx=c[0]-x,by=c[1]-y
  const det=ax*by-ay*bx
  if(Math.abs(det)<1e-8)return
  const i0=Math.max(0,Math.ceil(Math.min(x,b[0],c[0])))
  const i1=Math.min(w-1,Math.floor(Math.max(x,b[0],c[0])))
  const j0=Math.max(0,Math.ceil(Math.min(y,b[1],c[1])))
  const j1=Math.min(h-1,Math.floor(Math.max(y,b[1],c[1])))
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const u=((i-x)*by-(j-y)*bx)/det,v=(ax*(j-y)-ay*(i-x))/det
    if(u<0||v<0||u+v>1)continue
    const k=j*w+i
    depth[k]=Math.min(depth[k],1/(iz+u*(b[2]-iz)+v*(c[2]-iz)))
  }
}
const mapped=[],p=block.geo.attributes.position.array,index=block.geo.index.array
for(let i=0;i<p.length;i+=3)mapped.push(project(p[i]+block.x,p[i+1],p[i+2]+block.z))
for(let j=0;j<index.length;j+=3)raster(mapped[index[j]],mapped[index[j+1]],mapped[index[j+2]])
let previous
for(let z=-1478;z<=-1419;z+=.5){
  const row=[]
  for(let x=32588;x<=32645;x+=.5){
    const y=grid[((z+1536)*3073+x-31872)*2]
    row.push(project(x,y,z))
  }
  if(previous)for(let i=1;i<row.length;i++){
    raster(previous[i-1],row[i-1],previous[i])
    raster(previous[i],row[i-1],row[i])
  }
  previous=row
}

const info=await sharp(input).metadata()
if(info.width!==6048||info.height!==4032)throw Error('Use the original 6048 × 4032 frame.')
// The depth channel must be lossless. Small JPEG chroma errors along a
// dark fracture can otherwise make visible stone fail its depth test.
// Only the measured east bank. Bound the skyline and the foot with
// traced knots before estimating the local exposure on the rock.
// Spend more pixels on the narrow projecting rock at the left. A
// quadratic map keeps the sampling rate continuous across the wall.
const columns=3750
const photo=await sharp(input).extract({left:2298,top:0,width:columns,height:3326})
  .resize(columns,h,{fit:'fill'}).raw().toBuffer()
const source=Buffer.alloc(w*h*3)
const border=[[228,237,286],[244,218,299],[250,201,303],[260,196,314],[264,190,319],
  [265,145,319],[268,129,319],[269,109,319],[279,92,319],[288,90,319],[294,80,319],
  [300,94,319],[325,91,313],[335,74,310],[359,64,297],[377,59,281],[400,45,267],
  [421,43,259],[453,32,249],[485,14,240],[508,1,245],[536,0,224],[573,0,222],[600,0,202]]
const inv=u=>(1.55-Math.sqrt(1.55**2-2.2*u))/1.1
const bounds=x=>{
  const i=Math.max(1,border.findIndex(([a])=>x<=a))
  const [left,top,foot]=border[i-1],[right,u,v]=border[i]
  const t=clamp((x-left)/(right-left))
  return [top+(u-top)*t,foot+(v-foot)*t]
}
const mask=new Float32Array(w*h)
const lum=Buffer.alloc(w*h)
for(let i=0;i<w;i++){
  const x=228+inv((i+.5)/w)*372
  const left=inv(i/w)*columns,right=inv((i+1)/w)*columns
  const [top,foot]=bounds(x)
  for(let j=0;j<h;j++){
    const y=(j+.5)*330/h,k=j*w+i
    for(let c=0;c<3;c++){
      let sum=0
      for(let u=Math.floor(left);u<Math.min(right,columns);u++){
        const area=Math.min(u+1,right)-Math.max(u,left)
        sum+=area*photo[(j*columns+u)*3+c]
      }
      source[3*k+c]=Math.round(sum/(right-left))
    }
    const r=source[k*3],g=source[k*3+1],b=source[k*3+2]
    const visible=clamp((y-top)*.19)*clamp((foot-y)*.072)*clamp((x-228)/24)*clamp((600-x)/62)
    const alpha=visible*clamp((r-b+17)*.10)*clamp((81-depth[k])*.18)*clamp((depth[k]-26)*.21)
    mask[k]=alpha
    lum[k]=Math.round(76+alpha*(.29*r+.58*g+.13*b-76))
  }
}
const blur=sigma=>sharp(lum,{raw:{width:w,height:h,channels:1}}).greyscale().blur(sigma).raw().toBuffer()
const [near,wide]=await Promise.all([blur(8),blur(87)])
const pixels=Buffer.alloc(w*2*960*3)
for(let j=0;j<960;j++)for(let i=0;i<2*w;i++){
  // Two overlapping vertical strips fit a single layer of the rock
  // texture array. The centre 64 rows exist in both strips for mips.
  const k=(j+(i>=w?896:0))*w+i%w
  const at=(j*2*w+i)*3
  const fine=Math.log((lum[k]+12)/(near[k]+12))
  const scale=Math.log((near[k]+12)/(wide[k]+12))
  const broad=Math.log((wide[k]+20)/96)
  const warmth=(source[k*3]-source[k*3+1])/(15+lum[k])
  const value=.68*fine+.64*scale+.33*broad
  pixels[at]=Math.round(255*clamp(.5+.73*value*mask[k]))
  pixels[at+1]=4*Math.round(63*clamp((.71+Math.max(-.20,Math.min(.22,(warmth-.172)*1.18)))*mask[k]))
  pixels[at+2]=Math.round(255*clamp((depth[k]-20)/64))
}
const encoded=await sharp(pixels,{raw:{width:3072,height:960,channels:3}}).webp({lossless:true,effort:5}).toBuffer()
await writeFile(process.argv[3]??new URL('materials/tower.webp',base),encoded)
console.log('Depth-tested tower material',encoded.length,'bytes')
