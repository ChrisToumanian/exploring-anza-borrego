import * as THREE from 'three'
import {ledgeHeight} from './ledge-height.js'
import {randomFor,shrub} from './flora.js'

// X,Z are absolute survey metres until the geometry buffer is written. Work
// locally on the GPU so wire, tread and lettering survive the UTM offsets.
const {PI,abs,min,max,sin,cos,hypot,floor,ceil,atan2}=Math
const tau=2*PI
const V=(x,y,z)=>new THREE.Vector3(x,y,z)
const up=V(0,1,0)
const umber=0x735541,oxide=0x924f38,metal=0x757777,almond=0xd9c8ac
const cream=0xe4d7bd,shadow=0x393632,wood=0x9b8064,concrete=0xb7ad9c
const lerp=(a,b,t)=>a+(b-a)*t
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
function frame(x,z,a=0){
  const c=cos(a),s=sin(a)
  return (u,y,v=0)=>V(x+c*u-s*v,y,z+s*u+c*v)
}

// Batch by finish instead of by prop. Roads, obstacle tops and pads share
// their exact indexed triangles with the wheel-height lookup.
function batch(X,Z,mapped=false){
  const xyz=[],rgb=[],uv=[],index=[]
  const palette=new Map()
  function vertex(p,color,shade=1,u=0,v=0){
    xyz.push(p.x-X,p.y,p.z-Z)
    let tint=palette.get(color)
    if(!tint){tint=new THREE.Color(color);palette.set(color,tint)}
    rgb.push(shade*tint.r,shade*tint.g,shade*tint.b)
    if(mapped)uv.push(u,v)
    return xyz.length/3-1
  }
  function quad(a,b,c,d,color,shade=1,rect){
    const [u,v,w,h]=rect||[0,0,0,0]
    const i=vertex(a,color,shade,u,v)
    vertex(b,color,shade,u+w,v)
    vertex(c,color,shade,u+w,v+h)
    vertex(d,color,shade,u,v+h)
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  function prism(c,u,v,w,color,k=1){
    const at=(i,j,l)=>c.clone().addScaledVector(u,i/2).addScaledVector(v,j/2).addScaledVector(w,l/2)
    const f=[at(-1,-1,1),at(1,-1,1),at(1,1,1),at(-1,1,1)]
    const b=[at(-1,-1,-1),at(1,-1,-1),at(1,1,-1),at(-1,1,-1)]
    quad(f[0],f[1],f[2],f[3],color,k)
    quad(b[3],b[2],b[1],b[0],color,k)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(f[i],b[i],b[j],f[j],color,k*(i===0?.64:i===2?1:.91))
    }
  }
  function box(center,w,h,d,a,color,k=1){
    prism(center,V(w*cos(a),0,w*sin(a)),V(0,h,0),V(-d*sin(a),0,d*cos(a)),color,k)
  }
  function beam(a,b,w,h,color,k=1){
    const axis=b.clone().sub(a),across=axis.clone().cross(up).setLength(w)
    const normal=across.clone().cross(axis).setLength(h)
    prism(a.clone().lerp(b,.5),axis,normal,across,color,k)
  }
  function pole(a,b,r,color,sides=7,top=r,k=1){
    const n=b.clone().sub(a).normalize()
    const u=n.clone().cross(abs(n.y)>.9?V(1,0,0):up).normalize()
    const v=n.clone().cross(u)
    const p=xyz.length/3
    for(let i=0;i<sides;i++){
      const t=tau*i/sides
      const d=u.clone().multiplyScalar(cos(t)).addScaledVector(v,sin(t))
      vertex(a.clone().addScaledVector(d,r),color,k*.77)
      vertex(b.clone().addScaledVector(d,top),color,k)
      const l=p+2*i,m=p+2*((i+1)%sides)
      index.push(l,m,m+1,l,m+1,l+1)
    }
    for(let i=1;i<sides-1;i++)index.push(p,p+i*2+2,p+i*2,p+1,p+i*2+1,p+i*2+3)
  }
  // The first axis runs left to right, the second from front to rear.
  function grid(cols,rows,sample){
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const k=vertex(...sample(i/cols,j/rows,i,j))
      if(i&&j)index.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
    }
  }
  // A single shared centre avoids pinholes and zero-area faces at a vent.
  function disk(cols,rows,sample){
    const center=vertex(...sample(0,0))
    for(let j=1;j<=rows;j++)for(let i=0;i<=cols;i++){
      const k=vertex(...sample(i/cols,j/rows))
      if(!i)continue
      if(j===1)index.push(center,k,k-1)
      else index.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
    }
  }
  function finish(group,name,options={}){
    if(!index.length)return
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
    if(mapped)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
      vertexColors:true,roughness:.88,...options
    }))
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
    return mesh
  }
  return {quad,box,beam,pole,grid,disk,finish}
}

// Short oriented spans keep queries local on the kilometre-long course
// perimeter. An overhead shelter shades the car without lifting the tyres.
function obstacles(X,Z,enclosure){
  const bins=new Map()
  const key=(x,z)=>floor((x-X)/5)+256*floor((z-Z)/5)
  function add(p,w,d,a,lo,hi,overhead=false,grade=0){
    const {x,z}=p,c=cos(a),s=sin(a)
    const o={x,z,c,s,lo,hi,w:w/2,d:d/2,overhead,grade}
    const rx=(abs(c)*w+abs(s)*d)/2+3,rz=(abs(s)*w+abs(c)*d)/2+3
    for(let j=floor((z-Z-rz)/5);j<=floor((z-Z+rz)/5);j++){
      for(let i=floor((x-X-rx)/5);i<=floor((x-X+rx)/5);i++){
        const cell=i+256*j
        if(!bins.has(cell))bins.set(cell,[])
        bins.get(cell).push(o)
      }
    }
  }
  function height(x,z){
    const list=bins.get(key(x,z))
    let y=-Infinity
    if(list)for(const o of list){
      if(o.overhead)continue
      const dx=x-o.x,dz=z-o.z,u=dx*o.c+dz*o.s
      if(abs(u)<=o.w&&abs(dz*o.c-dx*o.s)<=o.d)y=max(y,o.hi+u*o.grade)
    }
    return y
  }
  function distance(x,y,z){
    const list=bins.get(key(x,z))
    let result=Infinity
    if(list)for(const o of list){
      const dx=x-o.x,dz=z-o.z,u=dx*o.c+dz*o.s
      result=min(result,max(abs(u)-o.w,abs(dz*o.c-dx*o.s)-o.d,o.lo-y,y-o.hi-u*o.grade))
    }
    return result
  }
  function arrival(x,z,heading){
    const c=cos(heading),s=sin(heading)
    const halfX=abs(c)*1.06+abs(s)*2.38,halfZ=abs(s)*1.06+abs(c)*2.38
    function clear(x,z){
      // Do not maroon a map arrival inside a closed pool fence.
      if(enclosure&&x>enclosure[0]-halfX&&x<enclosure[2]+halfX&&
        z>enclosure[1]-halfZ&&z<enclosure[3]+halfZ)return false
      const list=bins.get(key(x,z))
      if(list)for(const p of list){
        if(p.overhead)continue
        const dx=x-p.x,dz=z-p.z,C=abs(p.c*c+p.s*s),S=abs(p.s*c-p.c*s)
        if(abs(dx*c+dz*s)>1.06+C*p.w+S*p.d||abs(dz*c-dx*s)>2.38+C*p.d+S*p.w)continue
        if(abs(dx*p.c+dz*p.s)<=p.w+C*1.06+S*2.38&&abs(dz*p.c-dx*p.s)<=p.d+C*2.38+S*1.06)return false
      }
      return true
    }
    if(!clear(x,z)){
      for(let r=.25;r<=24;r+=.25)for(let n=0;n<32;n++){
        const a=n*PI/16,u=x+r*cos(a),v=z+r*sin(a)
        if(clear(u,v))return [u,v]
      }
    }
    return [x,z]
  }
  return {add,height,distance,arrival}
}

// One site-sized sheet for all the small brown wayfinding panels. Difficulty
// symbols use circle, square and diamond silhouettes in addition to colour.
function lettering(){
  const items=[]
  function region(title,line,kind){
    const n=items.length
    items.push({title,line,kind})
    const w=508/1024,h=156/2048
    return [((n%2)*512+2)/1024,1-(160*floor(n/2)+158)/2048,w,h]
  }
  function texture(){
    const image=document.createElement('canvas')
    image.width=1024
    image.height=2**ceil(Math.log2(160*ceil(items.length/2)))
    const c=image.getContext('2d')
    c.textAlign='center';c.textBaseline='middle'
    items.forEach(({title,line,kind},i)=>{
      c.save()
      c.translate(i%2*512,160*floor(i/2))
      if(kind==='street'){
        streetFace(c,title)
        c.restore()
        return
      }
      c.fillStyle=kind==='info'?'#315254':'#54392a'
      c.fillRect(0,0,512,160)
      c.strokeStyle=c.fillStyle='#fff2d4'
      c.lineWidth=4;c.strokeRect(10,10,492,140)
      const ranked=typeof kind==='number',section=kind==='info'&&title==='GAS DOMES'
      if(section){
        c.fillStyle='#f1e1bf'
        c.fillRect(337,24,149,112)
        for(let j=0;j<4;j++){
          c.fillStyle=['#80543b','#b67b51','#bda47b','#765c44'][j]
          c.beginPath()
          c.moveTo(343,130-j*13)
          c.lineTo(343,117-j*13)
          c.lineTo(412,96-j*13)
          c.lineTo(480,115-j*13)
          c.lineTo(480,130-j*13)
          c.fill()
        }
        c.fillStyle='#2e6266'
        c.fillRect(408,57,7,72)
        for(const [x,y,r] of [[412,58,9],[403,48,4],[417,37,5]]){
          c.beginPath();c.arc(x,y,r,0,tau);c.fill()
        }
      }
      if(ranked){
        c.fillRect(22,26,110,108)
        c.fillStyle=['#1d6948','#2069a8','#282624'][kind]
        c.beginPath()
        if(kind===0)c.arc(77,80,39,0,tau)
        if(kind===1)c.fillRect(40,44,74,73)
        if(kind===2){
          c.moveTo(77,33);c.lineTo(122,80);c.lineTo(77,127);c.lineTo(32,80)
        }
        c.fill()
      }
      const x=ranked?317:section?173:256,w=ranked?335:section?294:458
      c.fillStyle='#fff2d4'
      c.font='bold '+(line?62:75)+'px Arial,sans-serif'
      c.fillText(title,x,line?58:82,w)
      if(line){
        c.fillStyle='#e8d9bc'
        c.font='bold 32px Arial,sans-serif'
        c.fillText(line,x,115,w)
      }
      c.restore()
    })
    const map=new THREE.CanvasTexture(image)
    map.repeat.y=2048/image.height
    map.offset.y=1-map.repeat.y
    map.colorSpace=THREE.SRGBColorSpace
    map.anisotropy=4
    return map
  }
  return {region,texture}
}

// Each side reads the same way. The intact, narrow keyline and open
// margins on VINE are conspicuous in the supplied field photograph.
function streetFace(c,name){
  const random=randomFor(24386,8683,name.length)
  c.fillStyle='#086340'
  c.fillRect(0,0,512,160)
  for(let j=0;j<160;j++){
    c.fillStyle='rgba(220,217,179,'+(.01+.06*(1-j/160)+.014*random())+')'
    c.fillRect(0,j,512,1)
  }
  c.strokeStyle='#f8efd5'
  c.lineWidth=3
  c.strokeRect(10,10,492,140)
  c.fillStyle='#fffbe9'
  c.font='bold 99px Arial,sans-serif'
  c.fillText(name,256,85,name==='VINE'?179:460)
  for(let j=0;j<170;j++){
    c.fillStyle=j%4?'rgba(245,202,159,.19)':'rgba(70,49,28,.25)'
    c.fillRect(random()*512,random()*160,1+random()*4,1+random()*3)
  }
  for(let j=0;j<6;j++){
    const x=12+random()*488,y=9+random()*142,r=.7+random()*2
    for(const [k,col] of [[1.4,'#b68b63'],[.86,'#463e38']]){
      c.fillStyle=col
      c.beginPath()
      c.arc(x,y,k*r,0,tau)
      c.fill()
    }
  }
}

// Vallecito Creek Road, Anza-Borrego. Ratios fitted to the two plates
// and the unbroken pole in the photograph. See docs/ocotillo-landmarks.md.
const postX=24386.3,postZ=8682.58,postHeight=3.22
function hollywood(site){
  const {H,solid,ground,alloy,labels,type,random}=site
  const x=postX,z=postZ,y=H(x,z)
  const at=h=>V(x,y+h,z)
  // The shaft emerges directly out of the gravel. Keep the scattered
  // stones low enough that the footing remains the measured crest.
  for(let i=0;i<62;i++){
    const angle=i*2.4,d=.18+random()*1.23,r=.014+random()**3*.052
    const u=x+d*cos(angle),v=z+d*sin(angle),h=H(u,v)
    ground.pole(V(u,h-r*2,v),V(u+.29*r,h+r*.63,v-.18*r),r,
      [0x826c5a,0x7e7162,0xba9d82,0x665748][i%4],6,.64*r,.72+random()*.38)
  }
  const height=postHeight,shaft=height*.0129,blade=height*.054
  const gap=height*.0104,neck=height-2*blade-gap
  alloy.pole(at(-.39),at(neck-.018),shaft,0xb2b6b3,16,shaft)
  alloy.pole(at(neck-.092),at(neck-.009),shaft*1.16,0x717477,16,shaft*1.2)
  // Faint bands are remnants of stickers and a dark clamp below VINE.
  for(const [f,d,color] of [[.647,.013,0x985533],[.655,.008,0xc0c4c1],[.733,.046,0xaea06c],
    [.802,.063,0xd8d6ca],[.819,.012,0x757773],[.847,.009,0x3d3c39]]){
    const h=f*height
    alloy.pole(at(h),at(h+d),shaft+.001,color,16)
  }
  solid.add(at(0),.18,.18,0,y-.4,y+height)
  for(const [name,a,h,w] of [
    ['HOLLYWOOD',-.536,height-.5*blade,height*.2],
    ['VINE',-.536+PI/2,neck+.5*blade,height*.206]
  ]){
    const p=frame(x,z,a),u=w/2,b=y+h
    const rect=type.region(name,null,'street')
    alloy.box(at(h),w+.008,blade,.008,a,0x687369)
    alloy.box(at(h-.5*blade-.009),.151,.031,.04,a,0x403f3b)
    alloy.box(at(h-.5*blade-.018),.101,.035,.059,a,0x686865)
    for(const side of [-1,1]){
      // Reverse the local horizontal direction for the opposite face.
      const v=side*.0055,m=blade*.495
      labels.quad(p(-side*u,b-m,v),p(side*u,b-m,v),
        p(side*u,b+m,v),p(-side*u,b+m,v),0xffffff,1,rect)
      for(const d of [-.059,.059])
        alloy.pole(p(d,b-.5*blade-.01,v),p(d,b-.5*blade-.01,side*.024),.006,metal,6)
    }
    solid.add(at(h),w,.042,a,b-blade*.5,b+blade*.5,true)
  }
}

function sign(site,p,a,w,title,line,kind){
  const {hard,labels,type}=site
  const f=frame(p.x,p.z,a),h=w*.307
  hard.box(p,w+.05,h+.045,.065,a,wood)
  labels.quad(f(-w/2,p.y-h/2,.034),f(w/2,p.y-h/2,.034),
    f(w/2,p.y+h/2,.034),f(-w/2,p.y+h/2,.034),0xffffff,1,type.region(title,line,kind))
  for(const u of [-.46,.46])for(const v of [-.38,.38])
    hard.box(f(u*w,p.y+h*v,.037),.018,.018,.008,a,metal)
}
function postSign(site,x,z,a,w,title,line,kind,h=1.48){
  const p=frame(x,z,a),y=site.H(x,z)+h
  for(const s of [-1,1]){
    const u=p(s*w*.33,0),d=site.H(u.x,u.z)-.25
    site.hard.box(p(s*w*.33,(y+d)/2,-.099),.1,y-d+.05,.11,a,umber)
    site.solid.add(u,.33,.35,a,d,y)
  }
  sign(site,p(0,y),a,w,title,line,kind)
  site.solid.add(p(0,y),w,.16,a,y-w*.16,y+w*.16,true)
}

// Both wire and timber fences follow the ground between successive survey
// corners. Gaps are explicit, so a painted gateway is also clear in physics.
function fence(site,points,wire=false){
  const {H,hard,alloy,solid,random}=site
  for(let j=1;j<points.length;j++){
    if(!points[j-1]||!points[j])continue
    const [x,z]=points[j-1],[ex,ez]=points[j]
    const angle=atan2(ez-z,ex-x),step=ceil(hypot(ex-x,ez-z)/(wire?3.12:3.75))
    let prev
    for(let i=0;i<=step;i++){
      const u=lerp(x,ex,i/step),v=lerp(z,ez,i/step),h=H(u,v)
      const height=wire?1.07:1.19
      if(i||!points[j-2]){
        const rad=wire?.054:.075
        hard.box(V(u,h+.4,v),2*rad,height+.43,2*rad,angle,wood,.76+.24*random())
        hard.box(V(u,h+height/2+.616,v),2.03*rad,.02,2.03*rad,angle,almond,.86)
      }
      const curr=V(u,h,v)
      if(prev){
        for(const y of wire?[.42,.71,1]:[.49,.99]){
          const p=prev.clone(),q=curr.clone();p.y+=y;q.y+=y
          if(wire)alloy.pole(p,q,.008,metal,4)
          else hard.beam(p,q,.085,.132,wood,.85)
        }
        const length=hypot(curr.x-prev.x,curr.z-prev.z)
        solid.add(prev.clone().lerp(curr,.5),length+.12,.37,angle,min(prev.y,h)-.15,
          (prev.y+h)/2+(wire?1:1.056),false,(h-prev.y)/length)
      }
      prev=curr
    }
  }
}

// These are the mapped fenced areas, not the diameters of the waterholes.
// The low eastern summit also survives in the shipped 2 m elevation page.
function vent(site,x,z,r,skew){
  const {ground,wet,hard,H,random,pools}=site
  let level=H(x,z)
  for(let i=0;i<16;i++){
    const t=tau*i/16
    level=max(level,H(x+cos(t)*r,z+sin(t)*r*skew))
  }
  level+=.054
  function bank(t,f){
    const radius=(1+.053*sin(t*3+1)+.07*sin(t*5)+.026*cos(t*11))*r
    const a=x+cos(t)*f*radius,b=z+sin(t)*f*radius*skew
    const top=level+.115+.027*sin(t*7)-.044*sin(t)+.026*cos(t*13+f*6)
    const y=f<1.12?lerp(level-.082,top,smooth((f-.941)/.179))
      :lerp(top,H(a,b)-.064,smooth(((f-1.12)/2.2)**.55))
    return V(a,y,b)
  }
  const rings=[.93,.99,1.04,1.12,1.25,1.42,1.61,1.83,2.14,2.54,2.96,3.38]
  ground.grid(92,rings.length-1,(u,v,i,j)=>{
    const p=bank(tau*u,rings[j])
    const col=[0x554a42,0x6f655b,0x928476,0xb3a08c,0xd0bdab,0xd5c4b0,0xdecfbe,0xdbcab8,0xd3c2ad,0xcab9a5,0xc6b59c,0xbfac93]
    return [p,col[j],(.77+.19*random())*(1-.39*smooth((j-3)/6))]
  })
  // Narrow channels and torn, sun-dried scales of clay on the lip.
  for(let k=0;k<ceil(36*r);k++){
    let t=random()*tau,f=1.15+random()*.7
    for(let j=0;j<4;j++){
      const a=bank(t,f)
      t+=(random()-.5)*.13;f+=random()*.22+.06
      const b=bank(t,f)
      hard.beam(a,b,.009+.016*random(),.012,0x806c5d,.81)
      if(random()<.47){
        const p=bank(t+.05,f)
        hard.box(p,.045+random()*.11,.012+.04*random(),.05+.05*random(),-t,0xd3bca2,.71)
      }
    }
  }
  // The opaque pool is horizontal even on a tilted hillside. Vary the
  // exposed water edge to match its bank and keep a dark wet perimeter.
  wet.disk(92,6,(u,v)=>{
    const p=bank(tau*u,1.036)
    return [V(lerp(x,p.x,v),level,lerp(z,p.z,v)),0x948b7c,1.02-.45*v**4+.025*sin(31*u+8*v)]
  })
  // Thin contact plane beneath the water. Bubbles never push a tyre.
  ground.disk(46,1,(u,v)=>{
    const p=bank(tau*u,1.005)
    return [V(lerp(x,p.x,v),level-.005,lerp(z,p.z,v)),0x786d5d]
  })
  pools.push({x,z,level,r,skew})
}

// A single pair of instanced draws, independent cycles, no per-frame mesh
// construction. Rings spread just after each small gas pocket breaks.
function animatePools(group,pools,X,Z,random){
  const jets=[]
  for(const {x,z,level,r,skew} of pools)for(let i=0;i<ceil(r*4);i++){
    const t=random()*tau,d=r*random()*.56
    jets.push({x:x-X+cos(t)*d,y:level,z:z-Z+sin(t)*d*skew,
      delay:random(),rate:.42+.86*random(),radius:min(.074*r,.034+.075*random())})
  }
  const bubbles=new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,6),
    new THREE.MeshStandardMaterial({color:0xaba291,roughness:.19}),jets.length)
  const ripples=new THREE.InstancedMesh(new THREE.TorusGeometry(1,.034,4,28).rotateX(PI/2),
    new THREE.MeshStandardMaterial({color:0xc1b29a,roughness:.29}),jets.length)
  bubbles.name='Mud bubbles'
  ripples.name='Surface ripples'
  bubbles.frustumCulled=ripples.frustumCulled=false
  group.add(bubbles,ripples)
  let time=0
  const matrix=new THREE.Matrix4()
  function tick(dt){
    time+=dt
    for(let i=0;i<jets.length;i++){
      const {x,y,z,delay,rate,radius}=jets[i]
      const q=(time*rate+delay)%1
      const r=radius*smooth(q*4)
      const height=q<.32?sin(q*PI/.4)*r:0
      matrix.makeScale(r,max(.001,height),r).setPosition(x,y-(height?0:.023),z)
      bubbles.setMatrixAt(i,matrix)
      const t=smooth((q-.31)/.62),wave=radius*(1+3*t)
      matrix.makeScale(wave,.14*(1-t)+.01,wave).setPosition(x,y+(t>0&&t<1?.002-.005*t:-.025),z)
      ripples.setMatrixAt(i,matrix)
    }
    bubbles.instanceMatrix.needsUpdate=ripples.instanceMatrix.needsUpdate=true
  }
  tick(0)
  return tick
}

function gasDomes(site,east){
  if(east){
    vent(site,47900,-21538,1.66,.83)
    vent(site,47915.4,-21542.8,.86,.82)
    vent(site,47886.2,-21548.3,.57,.97)
    fence(site,[[47933.88,-21528.28],[47933.51,-21565.46],[47869.49,-21564.82],
      [47869.56,-21528.24],[47933.88,-21528.28]],true)
    postSign(site,47895.9,-21528.17,-.16,2.84,'GAS DOMES','A GEOLOGIC CURIOSITY','info',1.64)
    postSign(site,47906.1,-21528.29,.21,1.88,'PROTECTED','STAY OUTSIDE FENCE',null,1.1)
    postSign(site,47928,-21528.17,.32,1.85,'GAS DOMES')
  }else{
    vent(site,47253,-21690.8,1.06,.93)
    fence(site,[[47262.41,-21701.01],[47263.09,-21681.02],[47242.99,-21680.82],
      [47242.8,-21700.34],[47262.41,-21701.01]],true)
    postSign(site,47257.2,-21701,PI,2.12,'GAS DOMES','MUD SPRINGS','info')
  }
}

// Weathered cast slabs between the buildings. Sample both edges rather
// than carrying the floor elevation of one structure across the whole fan.
function path(site,points,width=1.63,paint=concrete){
  const {ground,H}=site
  // Share the same bisector at a bend so adjacent runs close the outside
  // corner without overlapping on the inside.
  const across=([u,v],[a,b])=>V(v-b,0,a-u).normalize()
  const edges=points.map((p,i)=>{
    const prev=points[i-1],next=points[i+1]
    const b=next?across(p,next):across(prev,p)
    const a=i?across(prev,p):b
    const m=a.clone().add(b).normalize()
    return m.multiplyScalar(width/max(.67,m.dot(b)))
  })
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i]
    const slabs=ceil(hypot(x-u,z-v)/2.7)
    function walk(s,t){
      const edge=edges[i-1].clone().lerp(edges[i],s)
      const q=V(lerp(x,u,s),0,lerp(z,v,s)).addScaledVector(edge,.5-t)
      q.y=H(q.x,q.z)+.057
      return q
    }
    ground.grid(slabs*5,4,(s,t,j)=>{
      const q=walk(s,t)
      return [q,paint,.84+.04*cos(5*j)-.14*(2*t-1)**8]
    })
    for(let j=0;j<slabs;j++){
      const left=walk(j/slabs,.003),right=walk(j/slabs,.997)
      ground.beam(left,right,.019,.009,0x736152)
    }
    for(const t of [0,1]){
      for(let j=0;j<slabs*5;j++){
        const left=walk(j/(5*slabs),t),right=walk((j+1)/(5*slabs),t)
        site.hard.quad(left,right,right.clone().addScaledVector(up,-.14),
          left.clone().addScaledVector(up,-.14),0x877968)
      }
    }
  }
}

// Seamed sheet roofs with exposed rafters, trim and a raised ridge cap.
// Span coordinates are in the building's own horizontal frame.
function roof(site,x,z,a,w,d,eave,rise,color){
  const {hard,alloy,solid}=site
  const p=frame(x,z,a),sheets=ceil(w/.64)
  for(const side of [-1,1]){
    const t=side*d/2
    alloy.beam(p(0,eave,t),p(0,eave+rise,0),w,.09,color)
    hard.box(p(0,eave-.1,t),w+.06,.26,.094,a,umber)
    for(let j=0;j<=sheets;j++){
      const u=w*(j/sheets-.5)
      alloy.beam(p(u,eave+.055,t),p(u,eave+rise+.055),.031,.052,color,.84)
      if(j%3===0||j===sheets)hard.beam(p(u,eave-.136,t),p(u,eave+rise-.136),.09,.18,umber,.87)
    }
    for(const u of [-w*.5,w*.5])hard.beam(p(u,eave-.09,t),p(u,eave+rise-.09),.11,.24,wood)
  }
  alloy.box(p(0,eave+rise+.066),w+.1,.12,.24,a,color)
  solid.add(p(0,eave),w,d,a,eave-.2,eave+rise+.13,true)
}

function ramada(site,x,z,a,eave=2.71,rise=.64){
  const {hard,ground,alloy,H,solid}=site
  const p=frame(x,z,a),y=H(x,z)+.12
  ground.box(p(0,y-.32),5.96,.64,5.8,a,concrete)
  roof(site,x,z,a,6.3,6.1,y+eave,rise,oxide)
  for(const t of [-2.25,2.25]){
    for(const u of [-2.4,2.4]){
      const q=p(u,y+eave*.5-.06,t)
      hard.box(q,.17,eave-.03,.17,a,wood)
      alloy.box(p(u,y+.22,t),.205,.42,.205,a,metal)
      hard.beam(p(u,y+eave-.81,t),p(u*.72,y+eave-.11,t),.115,.115,wood)
      solid.add(q,.35,.35,a,y,y+eave-.09)
    }
    hard.box(p(0,y+eave-.2,t),5.78,.235,.15,a,umber)
  }
  for(const r of [-1.21,1.21]){
    const table=p(0,y,r)
    for(const t of [-.7,.7]){
      for(const u of [-.88,.88])alloy.pole(p(u,y,r+t),p(u,y+.4,r+t),.038,metal)
      hard.box(p(0,y+.451,r+t),2.56,.11,.29,a,0xb39b78)
    }
    for(const t of [-.24,0,.24])hard.box(p(0,y+.788,r+t),2.6,.085,.23,a,0xc5ae87)
    for(const u of [-.88,.88]){
      alloy.pole(p(u,y+.34,r-.72),p(u,y+.34,r+.72),.052,metal)
      alloy.pole(p(u,y,r),p(u,y+.77,r),.065,metal)
    }
    solid.add(table,2.58,1.64,a,y,y+.83)
  }
}

function office(site,museum){
  const {hard,alloy,glass,ground,H,solid}=site
  // D24 11SNS577668 upper returns show the low-pitch full roof even
  // where only its west half reads as white in the May aerial.
  const [x,z,a,w,d]=museum?[27582,-18726.1,.319,25.38,6.92]:[27498.52,-18791.15,-.662,27.6,10.02]
  const p=frame(x,z,a)
  const y=H(x,z)+.18,h=museum?3.52:2.86,rise=museum?.28:2.09
  const wall=museum?0xd5c7ad:0xc4a082
  hard.box(p(0,y+(h-.9)*.5),w,h+.9,d,a,wall)
  hard.box(p(0,y+.095),w+.18,.19,d+.18,a,umber)
  hard.box(p(0,y+h-.14),w+.21,.26,d+.21,a,0x7c6048)
  solid.add(p(0,y),w,d,a,y-1.1,y+h+rise)
  roof(site,x,z,a,w+1.2,d+1.3,y+h,rise,museum?0xe8e2d5:0x975851)
  for(const u of [-w/2,w/2]){
    for(const v of [-d*.5,d*.5])hard.box(p(u,y+h*.5,v),.146,h,.146,a,wood)
    for(const v of [-1,0,1])alloy.box(p(u,y+1.25,v*.72+.3),.24,1.31,.56,a,metal)
    for(let n=0;n<7;n++)alloy.box(p(u,y+.81+.139*n,.3),.31,.038,2.1,a,shadow)
    for(const side of [-1,1]){
      const u0=u+Math.sign(u)*.015
      hard.quad(p(u0,y+h-.03),p(u0,y+h-.03,side*d*.5),
        p(u0,y+h+.07,side*d*.5),p(u0,y+h+rise),wall)
    }
  }
  for(const side of [-1,1]){
    const f=side*(d*.5+.021)
    for(let j=0;j<floor(w/.235);j++){
      const u=j*.235-w*.5
      hard.box(p(u,y+h*.5,side*d*.5),.021,h-.025,.024,a,wall,.82)
    }
    const panels=museum?[-10,-6.5,-3.4,0,3.4,6.5,10]:[-11,-8,-4,0,4,8,11]
    for(const u of panels){
      const door=u===0,bottom=door?0:1.018,top=door?2.36:2.23,width=door?1.985:1.68
      const y0=y+(top+bottom)*.5
      hard.box(p(u,y0,f),width+.16,top-bottom+.144,.066,a,0x57412f)
      glass.box(p(u,y0,f+side*.076),width,top-bottom,.036,a,door?0x32413d:0x465454)
      alloy.box(p(u,y0,f+side*.116),.074,top-bottom,.052,a,0x635b4b)
      hard.box(p(u,y+bottom+.01,f+side*.084),width+.21,.088,.19,a,wood)
      hard.box(p(u,y+top+.03,f+side*.087),width+.21,.091,.19,a,wood)
      for(const d of [-1,1]){
        if(door){
          alloy.box(p(u+d*.135,y+1.105,f+side*.126),.057,.42,.09,a,almond)
          alloy.box(p(u+d*.48,y+.164,f+side*.107),.893,.275,.022,a,metal)
        }else hard.box(p(u,y+1.7,f+side*.128),width,.048,.052,a,wood)
      }
    }
    for(const u of [1.45,-1.45]){
      hard.box(p(u,y+2.07,f+side*.11),.245,.31,.152,a,shadow)
      hard.box(p(u,y+2.07,f+side*.14),.18,.228,.17,a,cream)
    }
  }

  // Front porch, shade columns and weatherproof map case.
  const dir=museum?-1:1,facade=dir*d*.5,front=facade+dir*2.46
  const span=museum?12.75:13.6
  ground.box(p(0,y-.48,facade+dir*1.52),span+1,.96,3.04,a,concrete)
  const awning=museum?0xb9b5a6:oxide
  alloy.beam(p(0,y+h-.074,facade),p(0,y+2.68,front+dir*.46),span+.39,.11,awning)
  hard.box(p(0,y+2.56,front),span+.27,.23,.175,a,wood)
  for(let j=-3;j<=3;j+=2){
    const u=j*span*.155
    hard.box(p(u,y+1.29,front),.185,2.58,.185,a,umber)
    solid.add(p(u,y,front),.34,.34,a,y,y+2.63)
    for(const q of [-.47,.47])hard.beam(p(u,y+2.03,front),p(u+q,y+2.48,front),.105,.11,wood)
    hard.box(p(u,y+.22,front),.26,.44,.26,a,0x9e8e75)
  }
  const faceAngle=a+(museum?PI:0)
  sign(site,p(0,y+2.75,front+dir*.14),faceAngle,3.36,museum?'DISCOVERY CENTER':'RANGER STATION','OCOTILLO WELLS')
  sign(site,p(-2.09,y+1.42,facade+dir*.18),faceAngle,.99,'MAPS','INFORMATION','info')
  for(let j=0;j<2;j++)ground.box(p(0,y-.185-.072*j,front+dir*(.77+.37*j)),3.44,.274,.37,a,concrete)
}

function amphitheatre(site){
  const {H,ground,hard,solid}=site
  const x=27432.4,z=-18782.9
  const y=H(x,z)
  ground.box(V(x,y-.22,z+.9),6.85,.79,3.8,-.2,wood)
  for(let i=0;i<18;i++)hard.box(V(x-.72+i*.083,y+1,z+.17),.07,1.3,.71,-.2,umber)
  solid.add(V(x,y,z+.29),1.57,.85,-.2,y,y+1.68)
  for(let row=0;row<4;row++)for(let k=-3;k<=3;k++){
    const t=k*.264,r=5.08+row*1.217,p=frame(x+r*sin(t),z-r*cos(t),t)
    const b=p(0,0),h=H(b.x,b.z)
    ground.box(p(0,h+.47),r*.246,.11,.416,t,wood)
    for(const u of [-.08,.08])hard.box(p(r*u,h+.135),.11,.676,.34,t,umber)
    solid.add(b,r*.246,.416,t,h,h+.525)
  }
}

// Near-infrared clusters on USDA's May 2024 aerial. They constrain the
// footprint of the crowns. Branching and the species mix are illustrative.
const plantings=[
  [27528,-18753,8.7,4],[27538,-18752,8.4,4.6],[27521,-18766,9.2,4.3],
  [27521.7,-18805.6,7.5,4],[27479.8,-18784.6,6.7,4.1],
  [27555.6,-18734.9,6.6,4.4],[27507.6,-18754.2,6.2,3.6],
  [27577.3,-18695.8,5.8,3.1],[27489.7,-18751.9,4.6,2.7],
  [27541.3,-18797.3,4.1,2.3],[27515,-18715.9,3.8,2.1],
  [27581,-18712,3.3,2.1],[27492.4,-18716.6,3,1.96]
]
function garden(site){
  const {H,hard,random,leaves}=site
  for(const [x,z,w,h] of plantings){
    const y=H(x,z),foot=V(x,y-.21,z),fork=V(x+.06,y+h*.24,z-.11)
    hard.pole(foot,fork,.047*h,0x665039,7,.03*h)
    for(let k=0;k<9;k++){
      const a=k*2.394+random()*.53,r=w*(k<6?.27:.121)
      const limb=V(x+r*cos(a),y+h*(k<6?.425:.628),z+r*sin(a))
      const elbow=fork.clone().lerp(limb,.54)
      elbow.y+=.115*h*(random()-.5)
      hard.pole(fork,elbow,.077,0x685340,5,.049)
      hard.pole(elbow,limb,.05,0x725e4b,4,.014)
      leaves.push([limb,a,w*(.38+random()*.15),h*(.423+random()*.15)])
    }
  }
}

function treeCrowns(group,leaves,atlas){
  const material=new THREE.MeshLambertMaterial({map:atlas,alphaTest:.32,alphaToCoverage:true,
    side:THREE.DoubleSide,shadowSide:THREE.DoubleSide})
  const mesh=new THREE.InstancedMesh(shrub([0,1,0,1]),material,leaves.length)
  mesh.name='Discovery Center trees'
  mesh.castShadow=mesh.receiveShadow=true
  leaves.forEach(([p,a,w,h],i)=>{
    const pos=p.clone().sub(group.position)
    pos.y-=.19*h
    mesh.setMatrixAt(i,new THREE.Matrix4().makeRotationY(a).scale(V(w,h,w)).setPosition(pos))
    mesh.setColorAt(i,new THREE.Color(0xf2f7d9).multiplyScalar(.97+.16*sin(a)))
  })
  mesh.computeBoundingSphere()
  group.add(mesh)
}

function campus(site){
  const {H,solid,hard,alloy,ground}=site
  office(site,true)
  office(site,false)
  ramada(site,27587.81,-18686.48,.269,2.19,.93)
  ramada(site,27604.81,-18666.2,-.136,2.24,.96)
  amphitheatre(site)
  garden(site)
  path(site,[[27599.89,-18721.77],[27591.08,-18739.47],[27589.96,-18740.7],[27584.75,-18742.34],[27580.69,-18730.87]])
  path(site,[[27545.38,-18730.7],[27549.54,-18726.2],[27556.46,-18721.14],[27575.31,-18710.87],[27590.55,-18704.92],
    [27596.47,-18706.96],[27599.89,-18721.77],[27600.94,-18726.35],[27593.07,-18741.91],[27590.11,-18744.38],
    [27566.41,-18751.91],[27564.35,-18751.89],[27560.79,-18750.37],[27555.83,-18745.92],[27545.38,-18730.7],
    [27540.59,-18726.68],[27533.24,-18723.64],[27523.06,-18722],[27516.99,-18723.2],[27509.06,-18728.43],
    [27492.26,-18741.49],[27487.1,-18746.73],[27483.24,-18751.94],[27480.77,-18755.64]])
  postSign(site,27594.71,-18735.67,-2.41,2.42,'MAPS & INFO','DISCOVERY CENTER')
  postSign(site,27572.4,-18740.4,PI+.52,2.32,'OCOTILLO WELLS','DESERT DISCOVERY TRAIL','info')
  postSign(site,27529.8,-18791.5,.29,2.32,'RANGER STATION')
  postSign(site,27598,-18714.8,-1.96,1.64,'PARKING','DAY USE')
  // Paired interpretive displays with a physical section of uplifted beds.
  for(const [x,z,angle,name,sub] of [[27577,-18739,PI+.56,'ANCIENT SEAS','SHELL REEF'],[27590.9,-18733.8,PI-.14,'THE BADLANDS','WATER AND WIND']]){
    const p=frame(x,z,angle),y=H(x,z)
    postSign(site,x,z,angle,1.94,name,sub,'info',1.51)
    for(let n=0;n<5;n++)hard.beam(p(-.79,y+.35+n*.102,.055),p(.79,y+.639+n*.102,.055),.146,.137,[oxide,wood,cream,umber,almond][n])
    hard.box(p(0,y+1.89),2.18,.08,.49,angle,wood)
  }
  // Flag with an undulating fly, raised hems and a dark blue canton.
  const poleX=27573.81,poleZ=-18735.81,b=H(poleX,poleZ)
  alloy.pole(V(poleX,b-.2,poleZ),V(poleX,b+8.8,poleZ),.084,metal,10,.044)
  solid.add(V(poleX,b,poleZ),.32,.32,0,b,b+8.8)
  for(let j=0;j<13;j++)for(let i=0;i<20;i++){
    const edge=(i,j)=>V(poleX+i*.106,b+8.7-j*.086-i*.009-.06*sin(i*.44),poleZ-.02*i+.133*sin(i*.56))
    hard.quad(edge(i,j+1),edge(i+1,j+1),edge(i+1,j),edge(i,j),i<8&&j<7?0x374572:j%2?cream:0xad4033)
  }
  for(let i=0;i<7;i++)for(let j=0;j<5;j++){
    const u=.88+i*1.011
    hard.box(V(poleX+u*.106,b+8.653-j*.12-u*.009-.06*sin(u*.44),poleZ-.02*u+.133*sin(u*.56)),.026,.026,.032,0,cream)
  }
  for(let i=0;i<6;i++){
    const x=27600.21+i*.965,z=-18694.04+i*2.284
    ground.box(V(x,H(x,z)+.027,z),1.96,.157,.2,1.15,concrete)
  }
}

// Surveyed course perimeter from OSM 234786012, split at both mapped gates.
// Leave an open bypass around every constructed exercise.
const courseFence=[
  [41600,-30289],[41617,-30294],[41636,-30297],[41653,-30292],
  [41703,-30298],[41763,-30314],[41780,-30315],[41814,-30304],[41835,-30304],
  [41851,-30311],[41874,-30350],[41887,-30380],[41895,-30414],[41925,-30491],
  [41935,-30505],[41926,-30527],[41916,-30545],[41903,-30580],[41899,-30606],
  [41891,-30635],[41880,-30656],[41860,-30671],[41825,-30685],null,
  [41814,-30688],[41794,-30691],[41740,-30691],[41714,-30687],[41694,-30676],
  [41614,-30605],[41597,-30584],[41579,-30571],[41549,-30510],[41549,-30495],
  [41557,-30445],[41557,-30420],[41556,-30400],[41558,-30364],[41590,-30290]
]

function exercise(site,x,z,a,length,width,title,rank,profile,color=concrete,step=.36){
  const p=frame(x,z,a),{H,ground,random}=site
  // The last rows fade BELOW the actual DEM. No open side or invisible
  // vertical riser at the boundary of the tyre-support patch.
  const cols=ceil(length/step),rows=ceil(width/step)
  ground.grid(cols,rows,(i,j)=>{
    const u=(i-.5)*length,v=(.5-j)*width,f=p(u,0,v)
    const edge=smooth(min(i,1-i)*length/1.4)*smooth(min(j,1-j)*width/.85)
    const bearing=H(f.x,f.z)
    const raised=profile(u,v,bearing)
    f.y=lerp(bearing-.11,raised,edge)
    const polish=Math.exp(-((abs(v)-.8)**2)/.07)
    return [f,color,.81+.13*random()+polish*.11+.055*sin(u*1.88+sin(v*3))]
  })
  if(title){
    const post=p(-length*.47,0,-width*.5-1.75)
    postSign(site,post.x,post.z,a+PI*.5+.35,1.67,title,
      ['EASY','MORE DIFFICULT','MOST DIFFICULT'][rank],rank,1.35)
  }
}

// A concrete tube or tyre is hollow. Only its exterior profile supports
// the rolling tread. Dark interiors and pale chamfers describe both mouths.
function tube(site,x,y,z,a,r,length,rubber=false){
  const p=frame(x,z,a),{ground,hard}=site
  const sides=rubber?20:r>1?32:22
  const middle=rubber?.52:.823
  const shade=rubber?0x4d4842:0xbcb6a9
  function ring(batch,r0,z0,r1,z1,color,factor){
    batch.grid(sides,1,(t,s)=>{
      const θ=t*tau,R=lerp(r0,r1,s)*r
      return [p(R*cos(θ),y+R*sin(θ),lerp(z0,z1,s)*length),color,factor*(.928+.064*cos(6*θ))]
    })
  }
  ring(ground,1,-.44,1,.44,shade,1)
  // Recesses darken rapidly on leaving either lip. Keep the centre
  // completely open so both mouths remain visible at grazing angles.
  hard.grid(sides,r>1?6:1,(t,s)=>{
    if(r>1)s=.5-.5*cos(s*PI)
    const angle=t*tau
    return [p(middle*r*cos(angle),y+middle*r*sin(angle),(.49-.98*s)*length),shade,
      (r>1?.021+.32*(2*s-1)**6:.21)*(.81-.3*sin(angle)+.044*cos(13*angle))]
  })
  for(const side of [-1,1]){
    const piece=(b,r0,z0,r1,z1,col,k)=>side>0?ring(b,r0,z0,r1,z1,col,k):ring(b,r1,-z1,r0,-z0,col,k)
    piece(ground,1,.44,rubber?.87:.96,.5,shade,.88)
    piece(hard,rubber?.87:.96,.5,middle+.03,.5,shade,1.07)
    piece(hard,middle+.03,.5,middle,.49,shade,.52)
    if(rubber)piece(hard,.74,.505,.644,.505,0x363431,.92)
  }
  if(rubber){
    for(let i=0;i<10;i++){
      const θ=i*PI/9
      for(const side of [-1,1]){
        const at=(d,u)=>p((r+.01)*cos(θ+d),y+(r+.01)*sin(θ+d),u)
        hard.beam(at(.058,.012*side),at(-.06,length*.4*side),r*.121,.04,0x3f3c37)
      }
    }
  }
}

// EarthMRI 11SNS910800. The 584 returns >2.3 m off the ground have a
// principal axis of 2.29 radians. Their 97th percentile is Y21.63 here.
// Match the stacked concrete tubes to that crest, ease the cheek ramps
// for the simulated wheelbase and leave both sets of mouths exposed.
function crossOver(site){
  const x=41763.4,z=-30430.4,a=2.29-PI,r=1.15,p=frame(x,z,a)
  const {ground,hard,alloy,H,random}=site
  const h=site.H(x,z)-.054
  const crown=u=>6.287-.71*(hypot(u,.94)-.94)
  ground.box(p(0,h-.56),7.96,1.21,6.51,a,0x958475)
  // A thin riding surface sits ON the tubes. A conventional skirt or
  // a draped pad over this span would seal all six bores.
  function deck(u,v){
    const f=p(u,0,v),g=H(f.x,f.z)
    f.y=max(g+.038,h+crown(u))-.19*smooth((abs(u)-10.6)/1.87)
    return f
  }
  ground.grid(96,20,(i,j)=>{
    const u=(i-.5)*25,v=(.5-j)*4.76
    return [deck(u,v),0x9b8a76,.72+.165*random()+.19*Math.exp(-((abs(v)-.86)**2)/.19)]
  })
  for(const side of [-1,1]){
    const at=p(-11.3*side,0,4.72*side)
    postSign(site,at.x,at.z,a+(side>0?-.32:PI-.32),2.65,'CROSS OVER PEAK','MOST DIFFICULT',2,1.46)
    for(const face of [-1,1]){
      const v=face*2.37
      for(let i=0;i<14;i++){
        const j=side*i*.737,k=side*(i+1)*.737
        const b=deck(j,v),c=deck(k,v)
        // A shallow cap straddles the upper pipe. A full girder across
        // the crown would protrude through the lining above the opening.
        const depth=i<2?.095:.28
        alloy.beam(b.addScaledVector(up,-depth/2),c.addScaledVector(up,-depth/2),.13,depth,0x796556)
        hard.box(b,.088,.089,.161,a,metal)
      }
      // Triangular braces over the pipe shoulders. Each concrete toe
      // starts outside the lowest row of tubes.
      for(let i=0;i<2;i++){
        const u=side*(1.63+i*1.14)
        const foot=p(u,h+3.94-i*1.976,v)
        for(const dir of [-1,1])alloy.beam(foot,deck(u+dir*.68,v).addScaledVector(up,-.11),.143,.185,0x715644)
      }
      // Irregular stone faces follow the sloping cheek and apron.
      hard.grid(12,6,(i,j)=>{
        const u=(3.49+6.58*i)*side,t=deck(u,v)
        const point=p(u,0,v+face*(1-j)*(.42+.24*random()))
        point.y=lerp(h-.45,t.y-.115,j)
        return [point,0x76614e,.51+.37*j+.22*random()]
      })
      const end=p(3.49*side,h-.45,v)
      hard.quad(end,deck(3.49*side,v),deck(3.49*side,0),p(3.49*side,h-.45),0x574a40)
      for(let i=0;i<7;i++){
        const u=side*(3.81+i*.73)
        const top=deck(u,v).y-.21
        const rows=ceil((top-h+.23)/.493)
        for(let j=0;j<rows;j++){
          const t=(j+.52)/rows,y=lerp(h-.27,top,t)
          const stone=p(u+random()*.2-.1,y,v+face*(.51-.48*t+random()*.144))
          const c=[0x84715c,0x6d5a4e,0x8d7761,0x6a6058,0x867764][floor(5*random())]
          hard.pole(stone.clone().addScaledVector(up,-.293),
            stone.addScaledVector(up,.23),.393,c,5,.225,.61+.54*random())
        }
      }
    }
  }
  for(let row=0;row<3;row++){
    for(let i=0;i<3-row;i++){
      const q=p((i*2+row-2)*r,h+(1+Math.sqrt(3)*row)*r)
      tube(site,q.x,q.y,q.z,a,r,5.66)
    }
  }
  for(const side of [-1,1])for(let i=0;i<17;i++){
    const u=side*(1.7+i*.43),y=h+crown(u)
    ground.box(p(u,y,0),.112,.08,4.36,a,0x786c56)
  }
}

function exercises(site){
  const {H,ground,random}=site
  crossOver(site)
  // Interpret the detached 2.3 m return cluster as the three-tier Pyramid
  // described in the park's 2014 obstacle project. No ID in the survey.
  exercise(site,41776.6,-30391.7,2.63-PI,14,12,'PYRAMID',1,(u,v,h)=>{
    const r=max(abs(u),abs(v))
    return h+.053+.746*(smooth((5.1-r)/1.42)+smooth((3.5-r)/1.42)+smooth((1.9-r)/1.42))
  },0xb7afa0,.289)

  // An outcrop at the toe of the mapped bowl. Work with its steep bank.
  exercise(site,41717,-30400,-1.52,16,11,'BO’S BOWL',2,(u,v,h)=>{
    const radius=hypot(u-1.8,v)
    return h+.11+.41*Math.exp(-((radius-4.19)**2)/1.09)+.068*sin(u*3.82)*sin(v*2.7)
  },0xafa494,.3)

  // The park's maintenance schedule specifies 3–4 ft for these crests.
  function earth(x,z,a,count,offset,title){
    const length=count*7.45
    exercise(site,x,z,a,length,7.8,title,offset?1:0,(u,v,h)=>{
      const phase=(u/length+.5)*count*tau+(offset?1.03*Math.tanh(v*1.3):0)
      const rise=.515*(1-cos(phase))*(1-.031*v*v)*smooth((length/2-abs(u))/3.5)
      return h+.035+rise+.017*sin(u*2.96+v)
    },0xb9a185,.35)
  }
  earth(41824,-30376,-.19,5,false,'LIL’ WUPPDIDO')
  earth(41820,-30401,.2,5,true,'LIL’ TWISTER')

  // Offset embedded loader tyres and concrete rings leave distinct paths
  // for each wheel. The rounded shoulders actually lift the vehicle.
  for(const [x,z,a,rings] of [[41866,-30434,1.18,true],[41820,-30465,-.26,false]]){
    const p=frame(x,z,a)
    exercise(site,x,z,a,24,6.2,rings?'KCHP':'GET TIRED',1,
      (u,v,h)=>h+.047+.032*cos(u*2.2+v),0xada08d,.37)
    for(let k=-3;k<=3;k++)for(const s of [-1,1]){
      const q=p(k*2.66+s*.37,0,s*.916),h=H(q.x,q.z)
      const tire=!rings||(k+s+1)%3!==0
      tube(site,q.x,h-.325,q.z,a,.636,tire?.93:1.58,tire)
    }
  }

  // Half-buried sleepers and exposed stone beds. Larger verticals stay
  // beside the driving line, with a gentler entry at either end.
  for(const [x,z,a,logs] of [[41851,-30507,-.23,true],[41829,-30528,-.22,false]]){
    const p=frame(x,z,a)
    exercise(site,x,z,a,24,6.7,logs?'LOG JAM':'LIL’ RUBICON',logs?0:1,
      (u,v,h)=>h+.061+.054*sin(u*2.7)*cos(v*3),0xae9b83)
    if(logs){
      for(let i=-4;i<=4;i++){
        const end=s=>{
          const q=p(2*i+s*.29*sin(5*i),0,2.25*s)
          q.y=H(q.x,q.z)+.038
          return q
        }
        ground.pole(end(-1),end(1),.186,wood,14,.166)
      }
    }else{
      for(let i=0;i<98;i++){
        const q=p(18*(random()-.5),0,4.87*(random()-.5))
        const high=H(q.x,q.z)+.12+.147*random(),r=.22+.251*random()
        ground.pole(V(q.x,high-.48,q.z),V(q.x+.043,high,q.z),r,0x90806f,7,r*.54,.78+.34*random())
      }
    }
  }
  exercise(site,41848,-30568,-.21,22,6.87,'FLEX TEST',1,(u,v,h)=>{
    const shoulder=smooth((u+8)/10)*smooth((10-u)/5)
    return h+.064+shoulder*.89*smooth((v+.68)/1.7)
  })
  // The steep hydro-armoured runs are bedded into the northern landform.
  for(let i=-1;i<=1;i++)exercise(site,41729+i*7,-30617,-1.31,26,5.26,i===0?'HYDRA':null,2,
    (u,v,h)=>h+.109+.072*sin(4*u+i)*cos(v*3),0xa69d8e,.348)
}

function truckhaven(site){
  const {hard,solid,H}=site
  fence(site,courseFence)
  exercises(site)
  for(const [x,z,a] of [[41820,-30687,PI+.22],[41594.82,-30289.38,.04]]){
    const p=frame(x,z,a)
    const board=p(8.38,0,1.5)
    postSign(site,board.x,board.z,a,4.14,'TRUCKHAVEN','4×4 TRAINING AREA',null,2)
    for(const u of [-4.72,4.72]){
      const q=p(u,0),y=H(q.x,q.z)
      hard.box(p(u,y+.68),.24,1.97,.24,a,umber)
      hard.box(p(u,y+1.47),.254,.14,.254,a,cream)
      solid.add(q,.39,.39,a,y,y+1.67)
    }
    for(let i=0;i<3;i++){
      const q=p(-7.6,0,1.2)
      if(!i)postSign(site,q.x,q.z,a,2.4,'OBSTACLE RATINGS','CHOOSE YOUR LINE',null,2.39)
      const v=p(-7.6,H(q.x,q.z)+1.695-i*.53,1.2)
      sign(site,v,a,1.66,['EASIEST','MORE DIFFICULT','MOST DIFFICULT'][i],null,i)
    }
  }
  // The shaded observation area and vault building are distinct groups of
  // elevated returns, away from the driveable obstacles.
  ramada(site,41829.5,-30435.3,.58)
  ramada(site,41852.1,-30466.9,.04)
  const x=41670,z=-30679.4,a=-.692,p=frame(x,z,a),b=H(x,z)
  hard.box(p(0,b+1),5.02,2.68,3.42,a,0xb39573)
  roof(site,x,z,a,5.44,3.93,b+2.35,.48,oxide)
  solid.add(p(0,b),5.02,3.42,a,b-.5,b+2.83)
  for(const u of [-1.26,1.26]){
    hard.box(p(u,b+1.042,1.759),1.05,2.08,.075,a,0x5c4a3a)
    hard.box(p(u-.43,b+.91,1.822),.072,.163,.047,a,cream)
    sign(site,p(u,b+1.6,1.819),a,.733,'RESTROOM')
  }
}

const stops=[
  {name:'Hollywood & Vine',x:postX,z:postZ,r:300,build:hollywood},
  {name:'Truckhaven 4×4 Training Area',x:41737,z:-30485,r:628,build:truckhaven},
  {name:'Ocotillo Wells Discovery Center',x:27582,z:-18726,r:544,build:campus},
  {name:'Gas Domes',x:47900,z:-21538,r:284,enclosure:[47869.49,-21565.46,47933.88,-21528.24],build:s=>gasDomes(s,true)},
  {name:'West Gas Domes',x:47253,z:-21691,r:230,enclosure:[47242.8,-21701.01,47263.09,-21680.82],build:s=>gasDomes(s,false)}
]

function construct(scene,H,stop){
  const {name,x,z}=stop
  const group=new THREE.Group()
  group.position.set(x,0,z)
  group.name=name
  const ground=batch(x,z),hard=batch(x,z),wet=batch(x,z),alloy=batch(x,z)
  const glass=batch(x,z),labels=batch(x,z,true),type=lettering()
  const solid=obstacles(x,z,stop.enclosure),random=randomFor(x,z,214),pools=[],leaves=[]
  stop.build({H,ground,hard,alloy,glass,wet,labels,type,random,pools,solid,leaves})
  const drive=ground.finish(group,'Wheel surfaces')
  hard.finish(group,'Timber and masonry',{side:THREE.DoubleSide})
  alloy.finish(group,'Metalwork',{metalness:.34,roughness:.54})
  glass.finish(group,'Glazing',{metalness:.46,roughness:.32})
  const signs=labels.finish(group,'Interpretive panels',{map:type.texture()})
  signs.castShadow=false
  const top=ledgeHeight({geo:drive.geometry,x,z})
  const water=wet.finish(group,'Muddy water',{roughness:.22})
  if(water)water.castShadow=false
  const animate=pools.length?animatePools(group,pools,x,z,random):null
  const elevations=[H(x,z),H(x-35,z),H(x+35,z)]
  function stale(){
    return H(x,z)!==elevations[0]||H(x-35,z)!==elevations[1]||H(x+35,z)!==elevations[2]
  }
  scene.add(group)
  function remove(){
    scene.remove(group)
    for(const obj of group.children){
      obj.geometry.dispose()
      if(obj===signs)obj.material.map.dispose()
      obj.material.dispose()
      if(obj.isInstancedMesh)obj.dispose()
    }
  }
  return {stop,top,solid,remove,animate,stale,group,leaves}
}

// Independent of load order so the first scatter after a map jump excludes
// the courses, developed ground and fenced basins even before construction.
function exclude(x,z){
  if(z>0)return abs(x-postX)<2.5&&abs(z-postZ)<2.5
  if(z> -18590||z< -30710)return false
  if(z< -30280)return x>41543&&x<41942
  if(x>47000)return abs(x-47902)<36&&abs(z+21547)<22||abs(x-47253)<13&&abs(z+21691)<13
  if(x<27418||x>27639||z< -18812)return false
  return x<27532?z< -18722:z< -18653&&z> -18763
}

export function ocotilloLandmarks(scene,heightAt){
  let current
  function update(x,z,changed=false,dt=0){
    let next
    for(const stop of stops){
      if((x-stop.x)**2+(z-stop.z)**2<=stop.r**2){next=stop;break}
    }
    if(current&&(current.stop!==next||changed&&current.stale())){
      current.remove()
      current=null
    }
    if(next&&!current)current=construct(scene,heightAt,next)
    if(current&&update.atlas&&current.leaves.length){
      treeCrowns(current.group,current.leaves,update.atlas)
      current.leaves.length=0
    }
    if(current?.animate&&dt>0&&(x-next.x)**2+(z-next.z)**2<60**2){
      current.animate(dt)
      return true
    }
    return false
  }
  update.heightAt=(x,z)=>current?max(current.solid.height(x,z),current.top(x,z)):-Infinity
  update.distance=(x,y,z)=>current?current.solid.distance(x,y,z):Infinity
  update.arrival=(x,z,heading=0)=>current?current.solid.arrival(x,z,heading):[x,z]
  update.exclude=exclude
  return update
}
