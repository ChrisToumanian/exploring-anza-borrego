import * as T from 'three'
import {decks,deckLevel,halfDeck,thickness} from './openings.js'

const {abs,max,min,ceil}=Math
const pier=.265,end=.43,cap=.25
const width=halfDeck
const byWay=new Map(decks.map(p=>[p.way,p]))

function near(x,z,pad=2){
  if(x>47800||x<41100||z> -30700||z< -41800)return
  for(const p of decks){
    const a=x-p.x,b=z-p.z
    if(abs(a)>p.len+10||abs(b)>p.len+10)continue
    const s=a*p.dx+b*p.dz,d=b*p.dx-a*p.dz
    if(s>=-pad&&s<=p.len+pad&&abs(d)<=width+pad)return p
  }
}
function support(p,s,d){
  let dist=max(min(s,p.len-s)-p.inset-end,abs(d)-width)
  for(const at of p.supports){
    const side=abs(s-at-p.skew*d)-pier
    dist=min(dist,max(side,abs(d)-width+.42))
  }
  return dist
}

// The roadway remains on the original centreline at the graded elevation.
// The lower terrain never changes as the car moves between the two levels.
export function underpasses(scene,floorAt,pavementAt){
  let actor,material
  const visible=new Map()
  const below=y=>actor&&actor.y<y-1.16
  function contact(p,s,d,x,z,rail){
    const y=deckLevel(p,s,d)
    // Low water openings stop the vehicle at the fascia. Full-height
    // piers and the front walls at each abutment also block passage.
    if(below(y)&&support(p,s,d)>.02&&y-floorAt(x,z)>thickness+2.36)return -Infinity
    return y+(rail ? .914 : 0)
  }
  // Select one level for all four tyres during a map reset. A click on
  // a clear mouth stays on the wash even if a tyre passes under the lip.
  // Move the centre only when the vehicle would intersect solid concrete.
  function arrival(pose){
    actor=null
    const {x,z,heading}=pose,p=near(x,z,2.6)
    if(!p)return pose
    const a=x-p.x,b=z-p.z,s=a*p.dx+b*p.dz,d=b*p.dx-a*p.dz
    if(s<0||s>p.len)return pose
    const side=Math.sign(d)||1
    const along=Math.sin(heading)*p.dx-Math.cos(heading)*p.dz
    const across=(-Math.cos(heading)*p.dx-Math.sin(heading)*p.dz)*side
    // Bumper corners, sills and the rear spare follow the same footprint
    // as the driver's contact probes. Keep a 5 cm clearance at the rail.
    const reach=v=>max(1.94*abs(v)+.91*abs(along),1.60*abs(v)+.93*abs(along),
      -2.23*v+.39*abs(along))
    const move=delta=>({...pose,x:x-delta*side*p.dz,z:z+delta*side*p.dx})
    if(abs(d)<=width){
      const correction=5.055-abs(d)-reach(across)
      return correction<0?move(correction):pose
    }
    const overlap=width+reach(-across)-abs(d)
    if(overlap<=0)return pose
    // At a pier or low span, solve only for the outward displacement.
    // Clear sky beneath a suspended deck needs no displacement at all.
    function clear(delta){
      for(let i=-11;i<=10;i++){
        const f=i===-11 ? -2.23 : .194*i
        const radius=i===-11 ? .39 : abs(i)===10 ? .91 : .93
        for(let j=-5;j<=5;j++){
          const r=radius*j/5,t=s+f*along-r*across
          const k=d+side*(delta+f*across+r*along)
          if(t<0||t>p.len||abs(k)>width)continue
          const u=p.x+t*p.dx-k*p.dz,v=p.z+t*p.dz+k*p.dx
          if(support(p,t,k)<.05||deckLevel(p,t,k)-floorAt(u,v)<=thickness+2.36)return false
        }
      }
      return true
    }
    let at=pose
    if(!clear(0)){
      let lo=0,hi=overlap+.03
      for(let i=0;i<9;i++){
        const mid=(lo+hi)*.5
        if(clear(mid))hi=mid
        else lo=mid
      }
      at=move(hi+.04)
    }
    actor={y:floorAt(at.x,at.z)}
    return at
  }
  function pavement(x,z){
    const p=near(x,z)
    if(p){
      const a=x-p.x,b=z-p.z,s=a*p.dx+b*p.dz,d=b*p.dx-a*p.dz
      if(s>=0&&s<=p.len&&below(deckLevel(p,s,d)))return 0
    }
    return pavementAt(x,z)
  }
  function wallDistance(x,y,z){
    const p=near(x,z)
    if(!p)return Infinity
    const a=x-p.x,b=z-p.z,s=a*p.dx+b*p.dz,d=b*p.dx-a*p.dz
    const h=y-deckLevel(p,s,d)
    const ends=max(-s,s-p.len)
    const slab=max(ends,abs(d)-width,h,-h-thickness)
    const lip=max(ends,abs(abs(d)-5.33)-.26,h-.92,-h)
    const post=max(ends,support(p,s,d)-(h> -thickness-cap ? .18 : 0),h)
    return min(slab,lip,post)
  }
  function upperAt(x,z){
    const p=near(x,z)
    if(p){
      const a=x-p.x,b=z-p.z,s=a*p.dx+b*p.dz,d=b*p.dx-a*p.dz
      if(s>=-.001&&s<=p.len+.001)return deckLevel(p,s,d)
    }
    return floorAt(x,z)
  }
  function hide(way){
    const obj=visible.get(way)
    if(!obj)return
    scene.remove(obj)
    obj.geometry.dispose()
    visible.delete(way)
  }
  function show(way){
    const p=byWay.get(way)
    if(!p||visible.has(way))return
    material??=finish()
    const obj=new T.Mesh(build(p,floorAt),material)
    obj.name='Deck '+p.structure
    obj.position.set(p.x,0,p.z)
    obj.rotation.y=-Math.atan2(p.dz,p.dx)
    obj.castShadow=obj.receiveShadow=true
    scene.add(obj)
    visible.set(way,obj)
  }
  return {byWay,show,hide,upperAt,contact,pavement,wallDistance,arrival,attach:s=>{actor=s}}
}

function finish(){
  const n=256,pixels=new Uint8Array(4*n*n)
  let seed=1337
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5)
  // Give the concrete fine grains and low-contrast vertical drainage
  // marks. Every octave wraps without a join and shares the same map.
  const shade=new Float32Array(n*n)
  for(const [w,h,gain] of [[8,8,25],[23,17,19],[57,5,15],[95,34,16]]){
    const samples=Float32Array.from({length:w*h},random)
    for(let j=0;j<n;j++){
      const v=j*h/n,b=Math.floor(v),t=v-b
      const top=b*w,base=((b+1)%h)*w
      for(let i=0;i<n;i++){
        const u=i*w/n,a=Math.floor(u),f=u-a,c=(a+1)%w
        const x=samples[top+a]*(1-f)+samples[top+c]*f
        const y=samples[base+a]*(1-f)+samples[base+c]*f
        shade[j*n+i]+=gain*(x+(y-x)*t)
      }
    }
  }
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=pixels[i+1]=pixels[i+2]=min(255,198+shade[i/4]+52*random())
    pixels[i+3]=255
  }
  const map=new T.DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.90})
}

function build(p,floorAt){
  const pos=[],rgb=[],uv=[],tris=[],color=new T.Color()
  function strip(a,b,c,d,shade,paving=false,upper){
    const i=pos.length/3
    color.setHex(shade)
    for(const q of d?[a,b,c,d]:[a,b,c]){
      if(upper!==undefined&&q===c)color.setHex(upper)
      let gain=1
      if(paving){
        const rut=abs(abs(q[2])-1.68)-.765
        gain=1-.096*Math.exp(-rut*rut*14)+.031*Math.sin(q[0]*.68+p.phase*.01+q[2]*.37)
      }
      pos.push(...q)
      rgb.push(color.r*gain,color.g*gain,color.b*gain)
      if(upper!==undefined)uv.push((q[0]+q[2])*.17,q[1]*.17)
      else uv.push((q[0]+q[2]*.43)*.265,(q[1]+q[2])*.265)
    }
    tris.push(i,i+1,i+2)
    if(d)tris.push(i,i+2,i+3)
  }
  const point=(s,d,h=0)=>[s,deckLevel(p,s,d)+h,d]
  const half=[.073,.55,.915,1.26,1.64,2.06,2.445,2.82,3.197,3.343,3.8,4.67,width]
  const marks=[...half.map(x=>-x).reverse(),...half]
  // A small lip seats the geometry above the graded approach post.
  const lip=.009
  // Split the paving at every actual paint endpoint. Carry the same measured
  // arc length through expansion joints, both rail LODs and the terrain.
  const rows=[0,.15,.20,p.len-.20,p.len-.15,p.len]
  const count=ceil(p.len/2)
  for(let j=1;j<count;j++)rows.push(j*p.len/count)
  for(let at=-(p.phase%14.6304);at<p.len;at+=14.6304){
    for(const s of [at,at+3.6576])if(s>0&&s<p.len)rows.push(s)
  }
  rows.sort((a,b)=>a-b)
  for(let j=1;j<rows.length;j++){
    const a=rows[j-1],b=rows[j],s=(a+b)/2
    if(b-a<.00001)continue
    const joint=min(s,p.len-s)>.15&&min(s,p.len-s)<.2
    const dash=(p.phase+s)%14.6304<3.6576
    for(let k=0;k+1<marks.length;k++){
      const d=marks[k],e=marks[k+1],u=abs((d+e)*.5)
      const stripe=abs(u-3.27)<.01||dash&&u===0
      const verge=u>4.67?0x938d84:u>3.8?0x89827b:u>3.3?0x666361:0x605e5d
      const shade=joint?0x3f3b38:stripe?d<-3?0xf7c64c:0xf6f5ee:verge
      strip(point(a,d,lip),point(a,e,lip),point(b,e,lip),point(b,d,lip),shade,!joint&&!stripe)
    }
    for(const d of [-width,width]){
      const u=d>0?b:a,v=d>0?a:b
      strip(point(u,d,lip),point(v,d,lip),point(v,d,-.08),point(u,d,-.08),0xb9ac99)
      strip(point(u,d,-.08),point(v,d,-.08),point(v,d,-.12),point(u,d,-.12),0x645a52)
      strip(point(u,d,-.12),point(v,d,-.12),point(v,d,-thickness),point(u,d,-thickness),0xb9ac99)
    }
    for(const d of [-width,0]){
      strip(point(a,d,-thickness),point(b,d,-thickness),point(b,d+width,-thickness),point(a,d+width,-thickness),0x766c61)
    }
  }
  for(const s of [0,p.len]){
    const w=s?width:-width
    strip(point(s,-w,lip),point(s,w,lip),point(s,w,-thickness),point(s,-w,-thickness),0x8e8375)
  }
  function post(s,r,w,skew){
    // Dust builds from the actual floor at each corner. Interpolate stain
    // colour continuously instead of drawing horizontal bands on every pier.
    const stacks=[[-1,-w],[1,-w],[1,w],[-1,w]].map(([side,d])=>{
      const at=s+side*r+skew*d
      const floor=floorAt(p.x+at*p.dx-d*p.dz,p.z+at*p.dz+d*p.dx)
      const h=max(-6.5,min(-1.60,floor-deckLevel(p,at,d)))
      const scale=min(1,(-h-.87)*.5)
      const stain=.5+.5*Math.sin(at*5.9+d*1.78)
      const column=[-7.1,h+.04,h+(.42+.32*stain)*scale,h+(1.1+.49*stain)*scale,-.87]
        .map(y=>point(at,d,y))
      column.push(point(at+side*.18,d,-thickness-cap),point(at+side*.18,d,-.28))
      return column
    })
    const tones=[0x6a594b,0x817160,0xad9881,0xc6b5a1,0x9e9186,0xa99987,0x8d8177]
    for(let j=0;j<4;j++){
      const a=stacks[(j+1)%4],b=stacks[j]
      for(let i=1;i<tones.length;i++){
        strip(a[i-1],b[i-1],b[i],a[i],tones[i-1],false,tones[i])
      }
    }
  }
  post(p.inset,end,width,0)
  post(p.len-p.inset,end,width,0)
  for(const s of p.supports)post(s,pier,width-.42,p.skew)
  // Narrow striped target plates on the two support faces beside the wash.
  // Each 45 degree band descends toward the centre of the opening.
  function marker(s,sign){
    const d=sign*(width-.42+.018),at=s+p.skew*d
    const ground=floorAt(p.x+at*p.dx-d*p.dz,p.z+at*p.dz+d*p.dx)
    const y=min(ground+.91,deckLevel(p,at,d)-1.84)
    const vertex=(i,j)=>[at+Math.sign(p.at-s)*(i-1)*.1524,y+j*.1524,d]
    for(let i=0;i<2;i++)for(let j=0;j<6;j++){
      const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i+1,j+1),h=vertex(i,j+1)
      const odd=(i+j)%2
      strip(a,b,h,null,odd?0x292622:0xffbf32)
      strip(b,c,h,null,odd?0xffbf32:0x292622)
    }
  }
  for(const sign of [-1,1]){
    const left=p.supports.filter(s=>s<p.at).at(-1),right=p.supports.find(s=>s>p.at)
    if(left!==undefined)marker(left,sign)
    if(right!==undefined)marker(right,sign)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(tris)
  geometry.computeVertexNormals()
  return geometry
}
