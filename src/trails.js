import * as THREE from 'three'
import dirt from './dirt-paths.js'
import paved from './highways.json' with {type:'json'}
import {hideBridgePaint} from './openings.js'
import {highwayAtlas} from './highway-atlas.js'

const n=2048,scale=4,bytes=2*n*n
const {max,min,floor,ceil,abs,hypot,round,sqrt}=Math

function lines(){
  const tracks=[],roads=[],joints=new Map()
  for(const r of paved){
    r.points.forEach((p,i)=>{
      const count=i===0||i===r.points.length-1?1:2
      joints.set(String(p),(joints.get(String(p))||0)+count)
    })
  }
  // The short westbound fork and the matching eastbound stretch of 78
  // are separated. Both SR 86 carriageways follow traffic direction.
  const fork=paved.filter(r=>r.name==='State Route 78').sort((a,b)=>a.points.length-b.points.length)[0]
  const ends=[String(fork.points[0]),String(fork.points.at(-1))]
  for(const r of [...dirt,...paved]){
    const isPaved=paved.includes(r),list=isPaved?roads:tracks
    let [x,z]=r.points[0]
    if(r.name==='Carrizo Badlands Overlook'){
      tracks.push({x:28339.33,z:17815.37,a:x,b:z})
    }
    const divided=r.name==='State Route 86'
    let split=r===fork||!!r.oneway||!!r.circle,s=0
    for(let i=1;i<r.points.length;i++){
      const [a,b]=r.points[i]
      if(!isPaved)list.push({x,z,a,b})
      else{
        const start=String(r.points[i-1]),end=String(r.points[i])
        if(r!==fork&&r.name==='State Route 78'&&ends.includes(start))split=!split
        const length=hypot(a-x,b-z)
        // Suppress stripes inside junctions without narrowing the tarmac.
        const gapA=joints.get(start)>2?5.8:i===1?1.5:0
        const gapB=joints.get(end)>2?5.8:i===r.points.length-1?1.5:0
        list.push({x,z,a,b,divided,split,s,length,gapA,gapB})
        s+=length
      }
      x=a;z=b
    }
  }
  return {tracks,roads}
}

// On the wider page R is the distance and G is the line colour. Mid-grey
// leaves the pavement bare. Dashes run 12 ft on and 36 ft off along the
// continuous road, so an update or a turn cannot restart the sequence.
function stripe(line,t,side,centre){
  const s=t*line.length
  if(s<line.gapA||s>line.length-line.gapB)return 128
  if(!line.divided&&!line.split)return centre?0:255
  if(!centre)return side<0?0:255
  return line.divided&&(line.s+s)%14.6304<3.6576?255:128
}

function raster(pixels,lines,x,z,scale,ch,wide=false){
  const radius=scale*8,reach=n/scale+8,core=(1.65*scale)**2
  let touched=false
  for(const l of lines){
    if((l.x<x-8&&l.a<x-8)||(l.x>x+reach&&l.a>x+reach)||
       (l.z<z-8&&l.b<z-8)||(l.z>z+reach&&l.b>z+reach))continue
    const x0=(l.x-x)*scale-.5,z0=(l.z-z)*scale-.5
    const x1=(l.a-x)*scale-.5,z1=(l.b-z)*scale-.5
    const left=max(0,floor(min(x0,x1)-radius)),right=min(n,ceil(max(x0,x1)+radius))
    const top=max(0,floor(min(z0,z1)-radius)),bottom=min(n,ceil(max(z0,z1)+radius))
    if(left>=right||top>=bottom)continue
    const dx=x1-x0,dz=z1-z0,square=dx*dx+dz*dz,inv=1/(square||1)
    // Intersect the bounding box with an infinite road strip per scanline.
    // A long diagonal used to test every texel in the surrounding square.
    const slope=dz?dx/dz:0,half=dz?radius*sqrt(square)/abs(dz)+1:Infinity
    for(let j=top;j<bottom;j++){
      const v=j-z0,mid=x0+v*slope
      const lo=max(left,floor(mid-half)),hi=min(right,ceil(mid+half))
      for(let i=lo;i<hi;i++){
        const u=i-x0,t=min(1,max(0,(u*dx+v*dz)*inv))
        const d2=(u-t*dx)**2+(v-t*dz)**2
        if(d2>=radius*radius)continue
        const code=round(sqrt(d2)*255/radius),offset=(j*n+i)*2+ch
        if(code>=pixels[offset])continue
        pixels[offset]=code
        if(wide)pixels[offset+1]=stripe(l,t,v*dx-u*dz,d2<core)
        touched=true
      }
    }
  }
  return touched
}

export function trails(){
  // Two independently uploaded layers, one sampler. The original near
  // field doubles as the unmodified CPU mask for the tyres and roadside.
  const {tracks,roads}=lines()
  const index=highwayAtlas(roads)
  const origin=new THREE.Vector2(Infinity,Infinity)
  const data=new Uint8Array(2*bytes)
  const pixels=data.subarray(0,bytes),wide=data.subarray(bytes)
  const texture=new THREE.DataArrayTexture(data,n,n,2)
  texture.format=THREE.RGFormat
  texture.minFilter=texture.magFilter=THREE.LinearFilter
  let farX,farZ,nearUsed=true,farUsed=true
  function snap(value,corner){
    // On a normal crossing place the new page a little ahead of travel.
    // Keep the 68 m trigger in either direction and centre fast jumps.
    const delta=value-corner-256,dist=abs(delta)
    return round(value/16)*16+(dist>=68&&dist<96?Math.sign(delta)*24:0)
  }
  function update(x,z){
    if(max(abs(x-origin.x-256),abs(z-origin.y-256))<68)return
    const cx=snap(x,origin.x),cz=snap(z,origin.y)
    origin.set(cx-256,cz-256)
    if(nearUsed)pixels.fill(255)
    const hasDirt=raster(pixels,tracks,origin.x,origin.y,scale,0)
    const hasAsphalt=raster(pixels,roads,origin.x,origin.y,scale,1)
    if(nearUsed||hasDirt||hasAsphalt)texture.addLayerUpdate(0)
    nearUsed=hasDirt||hasAsphalt
    // 75 cm per texel, snapped in 384 m strides. The same integer grid
    // is reconstructed from roadCorner in the fragment shader.
    const u=round(cx/384)*384-768,v=round(cz/384)*384-768
    if(u!==farX||v!==farZ){
      farX=u;farZ=v
      if(farUsed)wide.fill(255)
      const used=raster(wide,roads,u,v,4/3,0,true)
      if(used)hideBridgePaint(wide,u,v,n)
      wide.set(index)
      if(farUsed||used)texture.addLayerUpdate(1)
      farUsed=used
    }
    if(texture.layerUpdates.size)texture.needsUpdate=true
  }
  function mask(x,z) {
    const u=Math.floor((x-origin.x)*scale),v=Math.floor((z-origin.y)*scale)
    if(u<0||v<0||u>=n||v>=n)return 0
    const i=(u+v*n)*2
    return Math.min(1,Math.max(0,3.45-pixels[i]*8/255,5.45-pixels[i+1]*8/255))
  }
  // Match the bilinear green-channel lookup and shoulder fade in surface.glsl.
  // This is narrower than the clearance margin used for roadside objects.
  function pavement(x,z) {
    const u=(x-origin.x)*scale-.5, v=(z-origin.y)*scale-.5
    if(u<0||v<0||u>=n-1||v>=n-1)return 0
    const a=Math.floor(u), b=Math.floor(v), i=2*(a+n*b)+1, j=i+2*n
    const top=THREE.MathUtils.lerp(pixels[i],pixels[i+2],u-a)
    const bottom=THREE.MathUtils.lerp(pixels[j],pixels[j+2],u-a)
    const d=THREE.MathUtils.lerp(top,bottom,v-b)*8/255
    return 1-THREE.MathUtils.smoothstep(d,3.65,3.95)
  }
  return {texture,origin,update,mask,pavement}
}
