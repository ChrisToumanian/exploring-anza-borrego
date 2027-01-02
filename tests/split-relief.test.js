import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {MathUtils} from 'three'
import sharp from 'sharp'
import {writeBankField} from '../experiments/split-mountain/bank.js'
import {unpack} from '../src/decode.js'
import routes from '../src/dirt-paths.js'
import {axle,driver,width as trackWidth} from '../src/drive.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {inspectionStart} from '../src/inspection.js'
import {washDatum} from '../src/wash.js'

test('Split Mountain plates wrap without a hard cut or a depth spike',async()=>{
  for(const id of ['1940','1916','1911','1991','1856','0043']){
    const file=new URL('../experiments/split-mountain/stone-'+id+'.png',import.meta.url)
    const {data,info}=await sharp(readFileSync(file)).raw().toBuffer({resolveWithObject:true})
    const {width:w,height:h,channels}=info
    assert.equal(channels,3)
    assert.equal(w,3*h)
    // The packer stores one depth and one ambient horizon per 2×2 colour
    // samples. Compare the seam to interior differences at the native pitch.
    for(const [c,name] of ['depth','grain','horizon'].entries()){
      const step=c===1?1:2
      let sum=0,squared=0,dx=0,dy=0,wrapX=0,wrapY=0,peak=0
      for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
        const k=3*(y*w+x)+c,v=data[k]
        const u=Math.abs(v-data[k-3*(x?step:step-w)])
        const t=Math.abs(v-data[k-3*w*(y?step:step-h)])
        if(!x)wrapX+=u
        if(!y)wrapY+=t
        dx+=u
        dy+=t
        peak=Math.max(peak,u,t)
        sum+=v
        squared+=v*v
      }
      const count=w*h/(step*step),mean=sum/count
      assert.ok(squared/count-mean*mean>25,id+' missing '+name+' variation')
      assert.ok(wrapX*w/step<2.5*dx&&wrapY*h/step<2.5*dy,id+' '+name+' seam')
      if(c===0){
        // 3.7 cm per neighbouring depth pair, rounded to the 2.56 m encoding.
        assert.ok(peak<=Math.ceil(.037*255/2.56),id+' depth jump')
        assert.ok(Math.abs(mean-127.5)<20,id+' biased toward a projection or recess')
      }
    }
  }
})

// Both fields place the first texel at half a sample from the survey edge.
function sample({image:{data,width,height}},x,z){
  const n=data.length/(width*height)
  const u=(x-31872)*width/1536-.5,v=(z+4608)*height/4608-.5
  const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j
  const out=[]
  for(let c=0;c<n;c++){
    const a=(i+j*width)*n+c,b=a+width*n
    out.push((1-t)*((1-s)*data[a]+s*data[a+n])+t*((1-s)*data[b]+s*data[b+n]))
  }
  return out
}

function survey(){
  const size=gorgeSide*gorgeSide,dem=new Float32Array(3*size)
  for(let i=0;i<3;i++){
    const tile=readFileSync(new URL('../public/land/gorge'+i+'.bin',import.meta.url))
    dem.set(unpack(inflateSync(tile),gorgeSide),i*size)
  }
  const width=2304,rows=768,stride=width*rows*4
  const data=new Uint8Array(10*stride)
  writeBankField(dem,{width,height:rows,data})
  const packed=new Float32Array(width*rows*3)
  for(let z=0;z<width;z++)for(let x=0;x<rows;x++){
    const k=4*stride+(x*width+z)*4+3,i=3*(z*rows+x)
    packed[i]=(data[k]-128)/127
    packed[i+1]=(data[k+stride]-128)/127
    packed[i+2]=(256*data[k+2*stride]+data[k+3*stride])/128
  }
  const bank={image:{data:packed,width:rows,height:width}},wash=washDatum(dem)
  const height=(x,z)=>gorgeHeight(dem,x,z,0)
  // Fully supported channel. Bound the maximum available relief before
  // camera and vehicle clearance attenuate either bank.
  function weight(x,z){
    const [weighted,support]=sample(wash,x,z)
    assert.ok(support>=4,'missing wash near '+[x,z])
    const [dx,dz]=sample(bank,x,z)
    const rise=height(x,z)-weighted/support
    return Math.hypot(dx,dz)*MathUtils.smoothstep(rise,.21,2.04)
  }
  return {bank,height,weight}
}

const {bank,height,weight}=survey()
test('Split Mountain relief leaves the wheel paths quiet and points out of the banks',()=>{
  const route=routes.find(r=>r.name==='Fish Creek Wash').points
  const walls=[0,0,0],inward=[0,0,0]
  let stops=0
  for(let i=1;i<route.length;i++){
    const [x0,z0]=route[i-1],[x1,z1]=route[i]
    const length=Math.hypot(x1-x0,z1-z0),u=(x1-x0)/length,v=(z1-z0)/length
    for(let m=0;m<length;m+=2){
      const x=x0+m*u,z=z0+m*v
      if(x<31940||x>33340||z< -4400||z> -220)continue
      stops++
      for(const r of [-1.35,-trackWidth/2,0,trackWidth/2,1.35]){
        const a=x-r*v,b=z+r*u
        assert.ok(weight(a,b)<(Math.abs(r)<1?.005:.04),'relief in lane near '+[a,b])
      }
      // Probe the first exposed ledge on each side. On the steepest banks
      // the displacement direction should point toward the wash.
      const floor=height(x,z)
      for(const side of [-1,1])for(let r=2;r<=32;r++){
        const a=x-r*v*side,b=z+r*u*side
        const rise=height(a,b)-floor
        if(rise<=4||rise>=20)continue
        const [dx,dz,low]=sample(bank,a,b)
        assert.ok(low>0&&low<=height(a,b)+5)
        const grade=Math.hypot(dx,dz)
        assert.ok(grade<=1.006)
        if(grade>.8){
          const strip=Math.floor((b+4608)/1536)
          walls[strip]++
          if(side*(v*dx-u*dz)>.5)inward[strip]++
        }
        break
      }
    }
  }
  assert.ok(stops>2000)
  for(let i=0;i<3;i++){
    assert.ok(walls[i]>100,'inactive banks in survey strip '+i)
    assert.ok(inward[i]>.9*walls[i],'incorrect direction in survey strip '+i)
  }
})

test('the four moving tyre footprints stay off relief when driving away from the preview stops',()=>{
  const pedal={throttle:1,reverse:0,steer:0,brake:0}
  for(const stop of ['sculpt','vault','wall1','wall2','wall3','wall4','lower']){
    const start=inspectionStart(stop)
    const {state:s,step}=driver(start,height,()=>({track:0}))
    for(let i=0;i<240;i++){
      step(1/120,pedal)
      assert.ok(!s.airborne&&!s.bodyRotation,stop)
      const dx=Math.sin(s.heading),dz=-Math.cos(s.heading)
      for(const f of [-axle/2,axle/2])for(const r of [-trackWidth/2,trackWidth/2]){
        const x=s.x+f*dx-r*dz,z=s.z+f*dz+r*dx
        assert.ok(weight(x,z)<.01,'wheel crossing relief at '+stop)
      }
    }
    assert.ok(Math.hypot(s.x-start.x,s.z-start.z)>8,stop)
  }
})
