import {readFileSync,writeFileSync} from 'node:fs'
import {deflateSync,inflateSync} from 'node:zlib'
import {unpack} from '../src/decode.js'
import {gorgeSide as n} from '../src/gorge.js'
import {roadClearance} from '../src/road-clearance.js'
import {runoff} from '../experiments/terrain-relief/runoff.js'
import {columns as w,rows as h} from '../experiments/split-mountain/hills.js'

const {abs,min,max,round}=Math
const ramp=(a,b,x)=>{
  const f=min(1,max(0,(x-a)/(b-a)))
  return f*f*(3-2*f)
}
const dem=new Float32Array(w*h)
for(let tile=0;tile<3;tile++){
  const src=unpack(inflateSync(readFileSync('public/land/gorge'+tile+'.bin')),n)
  for(let j=0;j<w;j++)for(let i=0;i<w;i++)dem[(1536*tile+j)*w+i]=src[2*j*n+2*i]
}
const delta=runoff(dem,w,h,31872,-4608)
const bytes=new Int8Array(delta.length)
const road=roadClearance()
// The channel has an independent wash surface. Fade the hillside work
// out along mapped routes, surveyed upper shells and the anticline.
for(let j=32;j<h-32;j++)for(let i=32;i<w-32;i++){
  const x=31872+i,z=j-4608,k=i+j*w
  if(!delta[k]||road(x,z,2))continue
  let strength=ramp(32,92,min(i,j,w-1-i,h-1-j))
  strength*=ramp(0,29,max(abs(x-32907)-43,abs(z+629)-36))
  strength*=ramp(0,38,max(abs(x-32632)-75,abs(z+1168)-78))
  strength*=ramp(0,39,max(abs(x-32592)-48,abs(z+1416)-38))
  if(road(x,z,4))strength*=.32
  // Control the depth of cuts leaving the bluff. Use local relief to
  // stop at the wash instead of cutting a moat into the valley floor.
  const floor=min(dem[k-4],dem[k+4],dem[k-4*w],dem[k+4*w],
    dem[k-3*w-3],dem[k-3*w+3],dem[k+3*w-3],dem[k+3*w+3])
  const relief=max(0,dem[k]-floor)
  const incision=max(-.72*relief,delta[k])
  bytes[k]=round(32*strength*ramp(.12,.87,relief)*incision)
}
const packed=deflateSync(bytes,{level:9})
console.log('Hill relief',packed.length,'bytes')
writeFileSync('experiments/split-mountain/hills.bin',packed)
