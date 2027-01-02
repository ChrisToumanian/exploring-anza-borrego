import * as THREE from 'three'
import {randomFor} from './flora.js'

const {sin,cos,PI,abs,sqrt,max,min}=Math
const tau=PI*2
const clamp=a=>min(max(a,0),1)

// A small linear grain mask. UVs run along each board. The upper corner
// carries a neutral swatch for the metal and the shaded chinks.
function grain(){
  const size=256,data=new Uint8Array(size*size*8)
  const rng=randomFor(17,53,201),chips=randomFor(126,54,628)
  const grains=Float32Array.from({length:64*64},()=>chips()-.5)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const v=j+.52*sin(i*.028+j*.11)+.88*sin(i*.067+j*.014)
    const w=v+.38*sin(i*.165+v*.09)
    const knot=Math.hypot((i-154)*.29,(j-67)*.8)
    const rings=sin(w*2.46+.4*sin(w*3.2)+.8*sin(i*.15))*.064
    const summer=sin(.37*w+.24*sin(i*.018))*.085+.032*cos(1.44*w)
    const core=.54*Math.exp(-knot*.16)*(.86+.42*sin(3*knot))
    const scatter=rng()-.5
    const gouge=rng()<.033?.22:0
    const shade=.805+rings*.79+summer*.75+.27*scatter-core-gouge
    const n=(j*size*2+i)*4
    // Granite chips use the right half. Speckle and mineral inclusions
    // run across the facets without following the stave direction.
    const fleck=grains[(j>>2)*64+(i>>2)]
    const granite=.735+.53*scatter+.33*fleck+.21*grains[(j>>4)*64+(i>>4)]-gouge
    data[n]=data[n+1]=data[n+2]=Math.round(255*clamp(i>236&&j>236?1:shade))
    const m=n+size*4
    data[m]=data[m+1]=data[m+2]=Math.round(255*clamp(granite))
    data[m+3]=data[n+3]=255
  }
  const texture=new THREE.DataTexture(data,2*size,size)
  texture.name='Seventeen Palms oak'
  texture.generateMipmaps=true
  texture.magFilter=THREE.LinearFilter
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.anisotropy=2
  texture.needsUpdate=true
  return texture
}

// In the register's frame, U is the viewer's right (north), V points up
// and W points out of the opening (east). All construction measures are
// in metres. The entire register, its shims and its guys share one mesh.
export function oasisRegister(x,z,y){
  const pos=[],uv=[],rgb=[],ids=[]
  const rng=randomFor(172,98,73)
  const oak=new THREE.Color(0xaa7754),endgrain=new THREE.Color(0xebb983)
  const zinc=new THREE.Color(0xd8d6cb),strap=new THREE.Color(0x80807a)
  const cable=new THREE.Color(0x989c98),shadow=new THREE.Color(0x463328)
  const graphite=new THREE.Color(0x624938),rock=new THREE.Color(0xc5bcae)
  function v(u,h,w,c,lit=1,s=.96,t=.96){
    const idx=pos.length/3
    pos.push(x+w,y+h,z-u)
    uv.push((c===rock?.5:0)+s*.5,t)
    rgb.push(c.r*lit,c.g*lit,c.b*lit)
    return idx
  }
  function quad(a,b,c,d){ids.push(a,b,d,b,c,d)}
  // Path rings for wire rope, eyes, hinge pins and screw heads.
  function wire(path,r,tint,n=5,cap=false){
    const pts=path.map(p=>new THREE.Vector3(...p))
    let previous,side
    for(let i=0;i<pts.length;i++){
      const p=pts[i],axis=pts[min(i+1,pts.length-1)].clone().sub(pts[max(i-1,0)]).normalize()
      if(!side)side=abs(axis.y)<.87?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1)
      side.addScaledVector(axis,-axis.dot(side)).normalize()
      const up=new THREE.Vector3().crossVectors(axis,side)
      const start=pos.length/3
      for(let j=0;j<n;j++){
        const a=j*tau/n,q=p.clone().addScaledVector(up,r*sin(a)).addScaledVector(side,r*cos(a))
        v(q.x,q.y,q.z,tint,1+.16*sin(a+2*i))
      }
      for(let j=0;j<n;j++){
        const next=(j+1)%n
        if(i)quad(previous+j,previous+next,start+next,start+j)
        if(cap&&i===0&&j>0&&j<n-1)ids.push(start,start+j+1,start+j)
        if(cap&&i===pts.length-1&&j>0&&j<n-1)ids.push(start,start+j,start+j+1)
      }
      previous=start
    }
  }
  const front=.45,rear=-.14,ru=.207
  const radius=w=>ru+.026*sin(PI*(w-rear)/(front-rear))
  // Separate bulging staves with a recessed dark lining between them.
  const count=24
  for(let i=0;i<count;i++){
    const b=.72+.42*rng()
    const lo=i*tau/count,hi=(i+1)*tau/count
    for(const seam of [false,true]){
      let last
      for(let j=0;j<=6;j++){
        const w=rear+(front-rear)*j/6
        const r=radius(w)-(seam?.0015:0)
        for(const a of seam?[lo-.008,lo+.008]:[lo+.008,hi-.008]){
          const q=seam?shadow:oak
          v(cos(a)*r,sin(a)*r,w,q,b*(.4+.6*j/6)*(.84+.18*sin(a)),.02+.83*j/6,.024+(i%10)*.08+(a-lo)*.26)
        }
        const k=pos.length/3-2
        if(j)quad(last,last+1,k+1,k)
        last=k
      }
    }
  }
  for(const [w,width] of [[-.1,.025],[.062,.016],[.231,.018],[.348,.019],[.414,.03]]){
    const s=32
    let prev
    for(const [dw,dr,light] of [[0,-.003,.47],[.001,.004,.89],[width-.002,.004,1],[width,0,1.22]]){
      const start=pos.length/3
      for(let j=0;j<s;j++){
        const a=tau*j/s,r=radius(w+dw)+dr
        v(cos(a)*r,sin(a)*r,w+dw,strap,light*(.8+.36*rng()))
      }
      if(prev!==undefined)for(let j=0;j<s;j++)quad(prev+j,prev+(j+1)%s,start+(j+1)%s,start+j)
      prev=start
    }
  }
  function disk(w,c,reverse){
    const center=v(0,0,w,c,.86)
    for(let i=0;i<36;i++)v(ru*cos(i*tau/36),ru*sin(i*tau/36),w,c)
    for(let i=0;i<36;i++){
      const a=center+i+1,b=center+(i+1)%36+1
      if(reverse)ids.push(center,b,a)
      else ids.push(center,a,b)
    }
  }
  disk(rear,shadow,true)
  disk(front-.002,shadow,false)
  // A shallow lip around each plank catches the light along the hatch.
  const cuts=[-ru,-.117,-.037,.041,.12,ru]
  for(let j=0;j<cuts.length-1;j++){
    const q=.79+.21*rng(),w=front+.002*rng()
    const start=cuts[j]+.00125,stop=cuts[j+1]-.00125
    for(let i=0;i<=8;i++){
      const h=start+(stop-start)*i/8,extent=sqrt(ru*ru-h*h),k=pos.length/3
      for(const side of [-1,1])v(side*extent,h,w,endgrain,q*(i===0?.7:i===8?1.1:1),
        .44+side*extent*2,.06+j*.153+.135*i/8)
      if(i)quad(k-2,k-1,k+1,k)
    }
  }
  function fastener(u,h,w,r=.004){
    wire([[u,h,w],[u,h,w+.0025]],r,strap,8,true)
    wire([[u-r*.69,h,w+.0028],[u+r*.69,h,w+.0028]],.00054,shadow,4)
  }
  for(const a of [-.35,.35,1.57,2.86,3.62,4.7])fastener(.185*cos(a),.185*sin(a),.453)
  for(const side of [-1,1]){
    const u=.096*side
    for(const s of [-1,1]){
      const k=pos.length/3
      for(const [delta,r] of [[.004,.019],[.025,.017],[.071,.007]]){
        for(const e of [-1,1])v(u+e*r,.041+s*delta,.454,zinc,.9+.22*rng())
      }
      for(const j of [k,k+2]){
        if(s>0)quad(j,j+1,j+3,j+2)
        else quad(j+2,j+3,j+1,j)
      }
      for(const d of [.018,.053])fastener(u,.041+s*d,.4545,.0038)
    }
    for(const offset of [-.013,0,.013]){
      const t=u+offset
      wire([[t-.006,.041,.457],[t+.006,.041,.457]],.0055,offset?cable:zinc,8,true)
    }
    // Steel side lug and bent eye, followed by a slack cable wrapping
    // the outer face of each tree. A short double-back hooks into a crimp.
    const lug=pos.length/3
    for(const a of [-1,1])for(const b of [-1,1]){
      v(.239*side,a*.041,.303+b*.035,cable,(b>0?1.08:.8))
    }
    quad(lug,lug+1,lug+3,lug+2)
    wire([[.222*side,.026,.31],[.249*side,.026,.31],[.268*side,.022,.31],
      [.273*side,0,.31],[.266*side,-.02,.31],[.226*side,-.025,.31]],.004,zinc,6)
    const run=[]
    for(let i=0;i<=10;i++){
      const t=i/10
      run.push([side*(.27+.345*t),-.014-.071*sin(PI*t)-.107*t,.31+.078*t])
    }
    for(let j=1;j<=14;j++){
      const a=3.7*j/14
      run.push([side*(.615+.388*sin(a)),-.121-.021*sin(2*a),.388*cos(a)])
    }
    wire(run,.0038,cable,5)
    wire([[.313*side,-.055,.318],[.27*side,-.027,.31],[.258*side,-.016,.306],
      [.267*side,-.008,.305],[.319*side,-.046,.32],[.36*side,-.061,.321]],.0033,cable)
    wire([[.304*side,-.042,.318],[.32*side,-.056,.32]],.011,strap,6,true)
  }
  // A few rubbed pencil traces and a scratched fan palm low on the door.
  function scratch(coords,width=.0013){
    wire(coords.map(([u,h])=>[u,h,.4526]),width,graphite,3)
  }
  scratch([[-.024,-.183],[-.018,-.158],[-.02,-.136]])
  for(const end of [-.039,-.022,.014,.031,.045]){
    scratch([[-.02,-.14],[end*.54-.02,-.133-.006*rng()],[end-.02,-.137-.017*rng()]])
  }
  // Faded trail initials. Broken strokes avoid a printed label.
  const marks=[
    [[0,0],[.25,1],[.45,.16],[.68,1],[1,.05]],
    [[0,1],[.5,.45],[1,1],[.5,.45],[.46,0]],
    [[0,.12],[.4,.9],[.6,.93],[1,.08]],
    [[0,.51],[.97,.61]],[[0,0],[.08,1],[1,.1],[1,1]],
    [[.09,.56],[.96,.57]],[[.99,.77],[.91,.98],[.17,.94],[.03,.56],[.23,.13],[.89,.16]],
    [[.89,1],[.24,.56],[.07,.13],[.83,.06],[.93,.4],[.11,.41]]
  ]
  for(let i=0;i<13;i++){
    const u=-.177+i*.017,h=-.087-rng()*.012,q=.019+.017*rng()
    const shape=marks[Math.floor(rng()*marks.length)]
    scratch(shape.map(([a,b])=>[u+.014*a+.002*rng(),h+q*b]),.0011)
  }
  // Rough broken slabs brace the underside and taper into the two trunks.
  function wedge(u,h,w,rx,ry,rz,tilt){
    const shape=new THREE.DodecahedronGeometry(1,2)
    const a=shape.getAttribute('position')
    const shared=new Map()
    for(let j=0;j<a.count;j++){
      const dx=a.getX(j),dy=a.getY(j),dz=a.getZ(j)
      const key=[dx,dy,dz].map(q=>Math.round(q*1e4)).join()
      if(!shared.has(key)){
        const block=1/Math.pow(dx**6+dy**6+dz**6,1/6)
        const warp=block*(.98+.034*sin(35*dx+14*dy-9*dz)+.048*cos(dx*6-18*dz))
        const q=v(u+dx*rx*warp,h+(dy+tilt*dx)*ry*warp,w+dz*rz*warp,rock,
          (.9+.21*rng())*(.87+.17*dy)*(.8+.23*dz),.5+.46*dx,.51+.36*dz-.239*dy)
        shared.set(key,q)
      }
      ids.push(shared.get(key))
    }
    shape.dispose()
  }
  wedge(0,-.343,.134,.333,.075,.209,-.14)
  wedge(.091,-.289,.277,.116,.068,.141,.27)
  wedge(-.071,-.259,.319,.104,.038,.082,-.14)
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geometry.setIndex(ids)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({map:grain(),vertexColors:true,side:THREE.DoubleSide}))
  mesh.name='Seventeen Palms barrel register'
  mesh.receiveShadow=mesh.castShadow=true
  return mesh
}
