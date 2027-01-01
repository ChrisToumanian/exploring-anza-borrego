import * as THREE from 'three'
import {randomFor,shrub} from './flora.js'
import {ledgeHeight} from './ledge-height.js'

const {sin,cos,hypot,min,max,abs,PI}=Math
const TAU=2*PI,deg=PI/180
// Local radial fit to USGS 3DEP San Diego D24, 11SNS579668.
// Coordinates are clockwise from grid east, altitude in survey metres.
const X=29166.14,Z=-18294.68
const arcs=[[14.4,66.6,3],[83.9,176.7,5],[193.9,246.4,3]]
const oxide=0x9f6d5d,trim=0x794c40,iron=0x62534a,cream=0xbdb19d
const varies=random=>.955+.09*random()

// Work in a few indexed batches. Shared scene lights and fog handle all
// shading. The small-scale variations are fixed in the local site frame.
const V=(x,y,z)=>new THREE.Vector3(x,y,z)
const radial=(r,t,y)=>V(r*cos(t),y,r*sin(t))
const up=V(0,1,0)
function frame(x,z,angle){
  const c=cos(angle),s=sin(angle)
  return (u,y,v=0)=>V(x+c*u-s*v,y,z+s*u+c*v)
}

function batch(){
  const position=[],index=[],color=[],uv=[]
  const tint=new THREE.Color()
  function vertex(p,k,u=0,v=0){
    position.push(p.x,p.y,p.z)
    color.push(tint.r*k,tint.g*k,tint.b*k)
    uv.push(u,v)
  }
  function face(a,b,c,d,hex,k=1,rect){
    const start=position.length/3
    tint.set(hex)
    if(rect){
      const [u,v,w,h]=rect
      vertex(a,k,u,v);vertex(b,k,u+w,v);vertex(c,k,u+w,v+h);vertex(d,k,u,v+h)
    }else{
      vertex(a,k);vertex(b,k);vertex(c,k);vertex(d,k)
    }
    index.push(start,start+1,start+2,start,start+2,start+3)
  }
  function prism(center,u,v,w,hex,k=1){
    function corner(i,j,l){
      return center.clone().addScaledVector(u,i*.5).addScaledVector(v,j*.5).addScaledVector(w,l*.5)
    }
    const f=[corner(-1,-1,1),corner(1,-1,1),corner(1,1,1),corner(-1,1,1)]
    const r=[corner(-1,-1,-1),corner(1,-1,-1),corner(1,1,-1),corner(-1,1,-1)]
    face(f[0],f[1],f[2],f[3],hex,k)
    face(r[3],r[2],r[1],r[0],hex,k)
    for(let j=0;j<4;j++){
      const i=(j+1)%4
      face(f[j],r[j],r[i],f[i],hex,k*(j===0?.72:j===2?1:.94))
    }
  }
  function box(center,w,h,d,angle,hex,k=1){
    const c=cos(angle),s=sin(angle)
    prism(center,V(w*c,0,w*s),V(0,h,0),V(-d*s,0,d*c),hex,k)
  }
  function beam(a,b,w,h,hex,k=1){
    const axis=b.clone().sub(a)
    const right=axis.clone().cross(up).setLength(w)
    const normal=right.clone().cross(axis).setLength(h)
    prism(a.clone().lerp(b,.5),axis,normal,right,hex,k)
  }
  function pipe(a,b,r,hex,sides=6,tip=r,k=1,closed=false){
    const axis=b.clone().sub(a).normalize()
    const u=axis.clone().cross(abs(axis.y)>.95?V(1,0,0):up).normalize()
    const v=axis.clone().cross(u)
    const start=position.length/3
    tint.set(hex)
    for(let i=0;i<sides;i++){
      const t=TAU*i/sides
      const arm=u.clone().multiplyScalar(cos(t)).addScaledVector(v,sin(t))
      vertex(a.clone().addScaledVector(arm,r),k*.87)
      vertex(b.clone().addScaledVector(arm,tip),k)
      const m=start+i*2,n=start+((i+1)%sides)*2
      index.push(m,n,m+1,n,n+1,m+1)
    }
    if(closed){
      for(let i=1;i<sides-1;i++)index.push(start+1,start+i*2+1,start+i*2+3,start,start+i*2+2,start+i*2)
    }
  }
  function finish(name,material,group){
    if(!index.length)return
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(position,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(color,3))
    if(material.map)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const mesh=new THREE.Mesh(g,material)
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
    return mesh
  }
  return {face,box,beam,pipe,finish}
}

// Low rails block the wheels and the chase camera. A roof is an overhead
// surface only. It must never be returned as a driveable ground elevation.
function clearance(){
  const shapes=[],bins=new Map()
  const cell=(x,z)=>Math.floor(x/4)+Math.floor(z/4)*2048
  function add(x,z,w,d,angle,lo,hi,pad=.18,roof=false){
    const c=cos(angle),s=sin(angle)
    const shape={x,z,w:w/2,d:d/2,c,s,lo,hi,pad,roof}
    shapes.push(shape)
    const r=1.6+hypot(w,d)/2
    for(let i=Math.floor((x-r)/4);i<=Math.floor((x+r)/4);i++){
      for(let j=Math.floor((z-r)/4);j<=Math.floor((z+r)/4);j++){
        const key=i+2048*j
        if(!bins.has(key))bins.set(key,[])
        bins.get(key).push(shape)
      }
    }
  }
  function rockAt(x,z){
    const near=bins.get(cell(x,z))
    if(!near)return -Infinity
    let high=-Infinity
    for(const p of near){
      if(p.roof||p.hi<=high)continue
      const a=x-p.x,b=z-p.z
      if(abs(a*p.c+b*p.s)<=p.w+p.pad&&abs(b*p.c-a*p.s)<=p.d+p.pad)high=p.hi
    }
    return high
  }
  function wallDistance(x,y,z){
    const near=bins.get(cell(x,z))
    if(!near)return Infinity
    let distance=Infinity
    for(const p of near){
      const a=x-p.x,b=z-p.z
      const u=abs(a*p.c+b*p.s)-p.w,v=abs(b*p.c-a*p.s)-p.d,h=max(p.lo-y,y-p.hi)
      distance=min(distance,max(u,v,h))
    }
    return distance
  }
  function arrival(x,z,heading){
    // Separating axes of the actual heading and each solid footprint. If the
    // request is already clear (including inside the plaza), keep it exact.
    const c=cos(heading),s=sin(heading),w=1.04,d=2.34
    function clear(u,v){
      for(const p of shapes){
        if(p.roof)continue
        const a=u-p.x,b=v-p.z
        if(abs(a)>p.w+p.d+3||abs(b)>p.w+p.d+3)continue
        const C=abs(p.c*c+p.s*s),S=abs(p.s*c-p.c*s)
        const pw=p.w+p.pad,pd=p.d+p.pad
        if(abs(a*p.c+b*p.s)>pw+C*w+S*d||abs(b*p.c-a*p.s)>pd+S*w+C*d)continue
        if(abs(a*c+b*s)>w+C*pw+S*pd||abs(b*c-a*s)>d+S*pw+C*pd)continue
        return false
      }
      return true
    }
    if(clear(x,z))return [x,z]
    for(let r=.3;r<=17;r+=.3){
      for(let i=0;i<32;i++){
        const t=i*PI/16,u=x+r*cos(t),v=z+r*sin(t)
        if(clear(u,v))return [u,v]
      }
    }
    return [x,z]
  }
  return {add,rockAt,wallDistance,arrival}
}

// Lettering is original canvas work, with blank anodized backs. No
// downloaded sign imagery or separate network dependencies.
const glyphs={
  entrance:[8,8,694,224],toilets:[8,248,460,88],shower:[8,356,376,86],
  wash:[489,248,218,89],access:[740,8,188,232],fee:[742,260,168,216]
}
function letters(){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  for(const [id,[x,y,w,h]] of Object.entries(glyphs)){
    const blue=id==='access',steel=id==='fee'
    ctx.save()
    ctx.translate(x,y)
    ctx.fillStyle=blue?'#135698':steel?'#999e9b':'#503422'
    ctx.fillRect(-6,-6,w+12,h+12)
    ctx.strokeStyle=ctx.fillStyle=steel?'#282a29':'#fff4d8'
    ctx.lineWidth=5
    ctx.strokeRect(8,8,w-16,h-16)
    function label(text,size,f=.52){
      ctx.font='bold '+size+'px Arial,sans-serif'
      ctx.fillText(text,w/2,h*f,w*.9)
    }
    if(id==='entrance'){
      label('MAIN STREET',80,.32)
      label('EVENT CENTER',72,.72)
    }else if(blue){
      ctx.lineWidth=13
      ctx.beginPath();ctx.arc(82,42,15,0,TAU);ctx.fill()
      ctx.beginPath();ctx.arc(81,133,41,-.17,4.36);ctx.stroke()
      ctx.beginPath();ctx.moveTo(82,64);ctx.lineTo(86,106)
      ctx.lineTo(126,106);ctx.lineTo(145,151);ctx.lineTo(159,146)
      ctx.moveTo(84,80);ctx.lineTo(121,80);ctx.stroke()
      label('PARKING',23,.87)
    }else if(steel){
      label('SHOWERS',24,.18)
      ctx.fillRect(25,66,115,38)
      ctx.fillRect(75,124,10,47)
    }else label(id==='wash'?'SINKS':id==='shower'?'SHOWERS':'RESTROOMS',54)
    ctx.restore()
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  return map
}

function plaque(ctx,id,at,width,y,v=0){
  const [x,t,w,h]=glyphs[id],u=width/2,k=u*h/w
  const offset=v+.023
  ctx.labels.face(at(-u,y-k,offset),at(u,y-k,offset),at(u,y+k,offset),at(-u,y+k,offset),
    0xfffcef,1,[x/1024,1-(t+h)/512,w/1024,h/512])
  ctx.solid.beam(at(-u,y,v),at(u,y,v),.034,k*2,0x928f85)
}

function entrance(ctx,x,z,angle){
  const {solid,height,barriers}=ctx,at=frame(x,z,angle)
  const y=height(x,z)
  for(const a of [-1.11,1.11]){
    const p=at(a,0,-.097),bottom=height(p.x,p.z)-.37
    solid.box(at(a,(bottom+y+2.41)*.5,-.097),.188,y+2.41-bottom,.16,angle,0x7e5a43)
    for(const h of [1.56,2.28])solid.box(at(a,y+h,-.187),.048,.052,.02,angle,0x89817a)
    solid.box(at(a,bottom+.37+.12,-.097),.29,.37,.29,angle,0x9e9283)
  }
  plaque(ctx,'entrance',at,3.17,y+1.906)
  solid.box(at(0,y+2.496,-.053),3.47,.16,.74,angle,0x765548)
  solid.box(at(0,y+1.35,-.034),3.36,.117,.181,angle,0x664932)
  barriers.add(x,z,3.32,.38,angle,y,y+2.57,.29)
}

// Isolated returns by the entrance form a narrow mast with two raised
// rectangular arrays. The mounting details are an approximation.
function mast(ctx){
  const {solid,metal,height,barriers}=ctx
  const x=96.87,z=15.45,a=.107,y=height(x,z),at=frame(x,z,a)
  metal.pipe(at(0,y-.21),at(0,y+9.81),.134,0x95887c,9,.1)
  solid.box(at(0,y+.145),.52,.49,.52,a,0xaba192)
  for(const h of [8.07,9.72]){
    const w=h>9?1.49:.88
    metal.beam(at(-w,y+h-.139),at(w,y+h-.139),.094,.103,0x938e81)
    for(const s of [-1,1]){
      const lo=at(.02*s,y+h+.104,-.33),hi=at(.02*s,y+h-.123,.47)
      metal.beam(lo,hi,.05,.072,0xb4b2a6)
      metal.beam(at(s*w/2,y+h+.104,-.33),at(s*w/2,y+h-.123,.47),w-.041,.066,0x5f6e74)
    }
  }
  barriers.add(x,z,.52,.52,a,y,y+9.82,.37)
}


// Build each radial course with sheet, fascia, and a separate darker soffit.
// Four sides per course keep the sloping edge visible from below in chase.
function course(batch,t,u,r,R,y,Y,d,tint,edge,under,k){
  const a=radial(r,t,y),b=radial(r,u,y),c=radial(R,u,Y),e=radial(R,t,Y)
  const lower=p=>p.clone().addScaledVector(up,-d)
  const A=lower(a),B=lower(b),C=lower(c),E=lower(e)
  batch.face(a,b,c,e,tint,k)
  batch.face(E,C,B,A,under,k)
  batch.face(b,a,A,B,edge)
  batch.face(e,c,C,E,edge)
  return [a,e,E,A,b,c,C,B]
}

function canopy(ctx,start,end,bays){
  const {solid,metal,paving,height,barriers,rand,datum}=ctx
  const first=start*deg,last=end*deg
  const sheet=r=>datum+95.091-.1558*r
  const parts=bays*9
  const dr=(last-first)/parts
  const inner=10.1,outer=17.89
  // The survey includes the concrete datum. Sample it locally so the
  // individual pads can meet the eroding ground on both sides.
  const floor=(r,t)=>height(cos(t)*r,sin(t)*r)+.061
  for(let i=0;i<parts;i++){
    const t=first+i*dr,u=t+dr,a=(t+u)/2
    const edge=course(solid,t,u,inner,outer,sheet(inner),sheet(outer),.086,
      oxide,trim,0x897268,varies(rand))
    if(i===0)solid.face(...edge.slice(0,4),trim)
    if(i===parts-1)solid.face(...edge.slice(4).reverse(),trim)
    solid.beam(radial(inner,t,sheet(inner)),radial(outer,t,sheet(outer)),.036,.056,0xa67260)
    for(const r of [inner,outer]){
      solid.beam(radial(r,t,sheet(r)-.09),radial(r,u,sheet(r)-.09),.106,.174,trim)
    }
    // Narrow roof-only sectors block the camera above the rafters.
    barriers.add(14*cos(a),14*sin(a),8.08,17.9*dr,a,sheet(outer)-.3,sheet(inner)+.03,0,true)
    for(const [lo,hi,shade] of [[9.59,9.88,.89],[9.88,11,.94],[11,14,.78],[14,16.9,.78],[16.9,18.18,.95],[18.18,18.47,.89]]){
      const v=(r,s)=>radial(r,s,floor(r,s)-(r===9.59||r===18.47?.151:0))
      paving.face(v(lo,t),v(lo,u),v(hi,u),v(hi,t),cream,shade*varies(rand))
    }
    for(const t0 of [first,last]){
      if(!((i===0&&t0===first)||(i===parts-1&&t0===last)))continue
      const a=radial(9.88,t0,floor(9.88,t0)),b=radial(18.18,t0,floor(18.18,t0))
      const d=radial(9.88,t0,a.y-.29),c=radial(18.18,t0,b.y-.29)
      if(t0===first)solid.face(a,b,c,d,0x898076)
      else solid.face(d,c,b,a,0x898076)
    }
  }
  for(let i=0;i<=bays;i++){
    const t=first+.034+(last-first-.068)*i/bays
    solid.beam(radial(inner,t,sheet(inner)-.185),radial(outer,t,sheet(outer)-.185),.168,.245,iron)
    for(const r of [10.96,16.99]){
      const foot=floor(r,t),top=sheet(r)-.15
      const q=radial(r,t,0)
      solid.box(radial(r,t,(top+foot)/2),.203,top-foot,.203,t,iron)
      solid.box(radial(r,t,foot+.077),.344,.24,.344,t,0x8d8274)
      metal.box(radial(r,t,foot+.196),.302,.039,.302,t,0x807874)
      solid.box(radial(r,t,top-.143),.27,.28,.26,t,0x51423b)
      const near=r<14?r+1.09:r-1.09
      solid.beam(radial(r,t,top-.92),radial(near,t,sheet(near)-.23),.107,.139,iron)
      barriers.add(q.x,q.z,.26,.26,t,foot,top,.37)
      if(i===0)continue
      const prev=t-(last-first-.068)/bays
      for(const y of [r,r+1.51,r+2.97]){
        if(y>17.1)continue
        solid.beam(radial(y,prev,sheet(y)-.123),radial(y,t,sheet(y)-.123),.109,.126,0x75605a)
      }
    }
  }
  for(let j=0;j<bays;j++){
    const angle=first+(last-first)*(j+.5)/bays
    for(const r of [12.52,15.47]){
      const p=radial(r,angle,floor(r,angle))
      picnic(ctx,p,angle-PI/2)
    }
  }
}


function picnic(ctx,p,angle){
  const {solid,metal,barriers,rand}=ctx
  const {x,y,z}=p,at=frame(x,z,angle)
  // Two galvanized A-frames and independent seat rails. Sink the legs
  // slightly into the pad to absorb the survey's shallow crossfall.
  for(const side of [-1,1]){
    const u=.79*side
    metal.beam(at(u,y+.39,-.84),at(u,y+.39,.84),.101,.078,0x868783)
    for(const v of [-1,1]){
      metal.pipe(at(u,y-.062,.63*v),at(u,y+.73,.22*v),.038,0x868782)
      metal.box(at(u,y+.027,.602*v),.18,.06,.225,angle,0x696b67)
    }
    solid.box(at(0,y+.457,.715*side),2.39,.063,.293,angle,0x90694e,varies(rand))
    metal.beam(at(u,y+.697,-.36),at(u,y+.697,.36),.1,.07,0x817d77)
  }
  for(const v of [-.252,0,.252])
    solid.box(at(0,y+.755,v),2.39,.066,.24,angle,0x9e785d,varies(rand))
  barriers.add(x,z,2.39,1.725,angle,y,y+.79,.085)
}

function fireRing(ctx){
  const {solid,metal,height,barriers}=ctx
  const y=height(0,0)
  // 10 ft fire ring. No flames, ash particles or extra lights.
  solid.pipe(V(0,y-.22,0),V(0,y+.057,0),1.446,0x49423a,40,1.446,1,true)
  for(let i=0;i<48;i++){
    const t=TAU*i/48,u=t+TAU/48
    course(metal,t,u,1.418,1.524,y+.275,y+.275,.44,0x77655b,0x6b5045,0x403a36,1)
    if(i%4===0)metal.box(radial(1.528,t,y+.188),.025,.129,.12,t,0x533e33)
  }
  barriers.add(0,0,2.54,2.54,0,y,y+.275,.09)
}

function barbecue(ctx,x,z,length,angle){
  const {metal,height,barriers}=ctx
  const y=height(x,z),at=frame(x,z,angle)
  for(const s of [-1,1]){
    metal.pipe(at(length*.37*s,y-.13),at(length*.37*s,y+.57),.062,0x635b55)
    metal.box(at(length*.5*s,y+.705),.035,.326,.69,angle,0x5a4c43)
  }
  metal.box(at(0,y+.552),length,.067,.68,angle,0x393735)
  metal.box(at(0,y+.719,-.32),length,.364,.05,angle,0x47423d)
  for(let i=0;i<11;i++)
    metal.pipe(at(-length/2,y+.755,i*.055-.258),at(length/2,y+.755,i*.055-.258),.012,0x716960,5)
  for(const s of [-1,1])
    metal.pipe(at(length*.32*s,y+.753,-.246),at(length*.32*s,y+.753,.42),.019,0x62554b)
  barriers.add(x,z,length,.7,angle,y,y+.91,.12)
}


// The east service building has a distinct two-sided roof. Its 5° yaw,
// ridge elevation and 1:4 pitch are independently fitted from the LPC.
function service(ctx){
  const {solid,metal,paving,barriers,datum,height}=ctx
  const x=39.61,z=6.08,a=.08661
  const at=frame(x,z,a)
  const ridge=datum+92.408
  const roof=v=>ridge-.24763*abs(v)
  const floor=max(datum+88.946,height(x,z)+.066)
  const top=roof(3.75)-.086
  const tint=0xb5977a
  solid.box(at(0,(floor+top)/2),9.22,top-floor+.036,7.5,a,tint)
  solid.box(at(0,floor+.123),9.285,.275,7.555,a,0x86786c)
  barriers.add(x,z,9.28,7.56,a,floor-.18,ridge,.17)
  // Follow the terrain along the full length of each edge. The dusty
  // lower strip continues below the DEM even across a shallow hollow.
  const perimeter=(w,d,y)=>[at(-w,y,d),at(w,y,d),at(w,y,-d),at(-w,y,-d)]
  const pad=perimeter(6.28,5.55,floor)
  const bevel=perimeter(6.94,6.12,floor),toe=perimeter(7.27,6.41,floor)
  paving.face(...pad,0xb2a797)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    let lastTop,lastEdge,lastToe
    for(let k=0;k<=24;k++){
      const along=ring=>ring[i].clone().lerp(ring[j],k/24)
      const p=along(pad),q=along(bevel),r=along(toe)
      q.y=min(floor-.03,height(q.x,q.z)+.042)
      r.y=min(q.y-.09,height(r.x,r.z)-.13)
      if(k){
        paving.face(lastTop,lastEdge,q,p,0xa69a89)
        paving.face(lastEdge,lastToe,r,q,0x897664)
      }
      lastTop=p;lastEdge=q;lastToe=r
    }
  }
  for(const s of [-1,1]){
    const clip=s*4.7,eave=roof(clip)
    const side=v=>at(s*5.25,roof(v),v)
    // Gable fill, lap siding, overhanging roof sheets, folded drip edge.
    const edge=s*4.614
    const p=at(edge,top,s*3.75),q=at(edge,top,-s*3.75)
    solid.face(p,q,at(edge,ridge-.055,-s*.05),at(edge,ridge-.055,s*.05),tint)
    // Continuous weatherboards with downward-facing laps. Thin boxes
    // exposed a sun-facing top edge between boards outside shadow range.
    let last=floor+.25,depth=4.633
    function board(y,u,color){
      solid.face(at(s*depth,last,s*3.75),at(s*depth,last,-s*3.75),
        at(s*u,y,-s*3.75),at(s*u,y,s*3.75),color)
      last=y;depth=u
    }
    for(let i=0;i<8;i++){
      board(floor+.383+i*.25,4.614,tint)
      board(floor+.405+i*.25,4.633,0x967a63)
    }
    board(top,4.614,tint)
    for(let i=0;i<21;i++){
      const u=-5+i*.5
      solid.beam(at(u,eave-.065,clip),at(u,ridge-.065),.503,.14,0xc2b9a5,1-(i%3)*.016)
      solid.beam(at(u-.25,eave,clip),at(u-.25,ridge),.031,.041,0x958b7b)
    }
    solid.beam(at(-5.28,eave-.10,clip),at(5.28,eave-.10,clip),.106,.232,0x685950)
    for(const v of [-4.7,4.7]){
      solid.beam(side(v).addScaledVector(up,-.103),side(0).addScaledVector(up,-.103),.11,.235,0x786655)
    }
    // Four individual privacy doors on each long elevation.
    for(let j=0;j<4;j++){
      const u=-3.51+j*2.34
      metal.box(at(u,floor+1.06,s*3.792),1.176,2.155,.089,a,0x5b5147)
      solid.box(at(u,floor+1.043,s*3.847),1.023,2.04,.045,a,0x7e7464)
      metal.box(at(u+s*.372,floor+1.04,s*3.895),.105,.22,.063,a,0xafa998)
      metal.box(at(u+s*.315,floor+1.05,s*3.93),.18,.043,.037,a,0x8d8678)
      for(let k=0;k<5;k++)
        metal.box(at(u,floor+.215+k*.055,s*3.89),.6,.039,.031,a,0x474440)
    }
    const base=at(0,floor,s*3.831)
    plaque(ctx,s>0?'shower':'toilets',frame(base.x,base.z,s>0?a:a+PI),1.66,floor+2.34)
  }
  solid.beam(at(-5.3,ridge),at(5.3,ridge),.229,.12,0x888174)
  // Two blue-grey banks are visible on the south roof in May 2024 NAIP.
  for(let j=0;j<2;j++){
    const l=.34+j*2.07,r=l+1.74
    for(let i=0;i<9;i++){
      const u=-4.48+i,v=u+.931
      metal.face(at(u,roof(r)+.129,r),at(v,roof(r)+.129,r),
        at(v,roof(l)+.129,l),at(u,roof(l)+.129,l),0x536576)
      metal.beam(at(u,roof(l)+.124,l),at(u,roof(r)+.124,r),.047,.04,0xacaba2)
    }
    for(const t of [l,r])
      metal.beam(at(-4.51,roof(t)+.114,t),at(4.51,roof(t)+.114,t),.052,.076,0x999b99)
  }
  // West wall wash station faces the plaza.
  const west=at(-4.684,floor)
  const f=frame(west.x,west.z,a+PI/2)
  metal.box(f(0,floor+.75,.276),2.32,.201,.64,a+PI/2,0x9b9b94)
  metal.box(f(0,floor+1.02),2.31,.32,.055,a+PI/2,0x909189)
  for(const u of [-.57,.57]){
    metal.box(f(u,floor+.855,.314),.85,.016,.419,a+PI/2,0x585956)
    metal.pipe(f(u,floor+1.051),f(u,floor+1.051,.272),.031,0xc4c2b6)
    metal.pipe(f(u,floor+1.06,.24),f(u,floor+.965,.24),.025,0xb2b4b0)
    metal.pipe(f(u,floor,.21),f(u,floor+.721,.21),.044,0x807c74)
  }
  plaque(ctx,'wash',f,.635,floor+1.72)
  const pay=at(0,floor,3.97)
  metal.box(pay.clone().addScaledVector(up,1.23),.409,.593,.301,a,0x77756d)
  plaque(ctx,'fee',frame(pay.x,pay.z,a),.367,floor+1.25,.15)
  barriers.add(west.x,west.z,1.14,2.32,a,floor,floor+1.1,.19)
}


// The tube fence returns fit a circle of radius 25.60 m, about 1.06 m high.
// Widen the east entrance to let a player placed inside drive back out.
function plaza(ctx){
  const {height,solid,metal,barriers}=ctx
  const radius=25.60
  let previous
  for(let i=0;i<=55;i++){
    const t=(1+343*i/55)*deg
    const p=radial(radius,t,0)
    p.y=height(p.x,p.z)
    const foot=p.clone().addScaledVector(up,-.28)
    const top=p.clone().addScaledVector(up,1.063)
    metal.pipe(foot,top,.064,0x80533d,8,.064,1,true)
    if(previous){
      const a=previous.clone().addScaledVector(up,1.046)
      const b=top.clone().addScaledVector(up,-.017)
      metal.pipe(a,b,.052,0x956349,8)
      const mid=a.clone().lerp(b,.5)
      barriers.add(mid.x,mid.z,hypot(a.x-b.x,a.z-b.z)+.07,.125,
        Math.atan2(b.z-a.z,b.x-a.x),min(a.y,b.y)-1.08,max(a.y,b.y)+.064,.216)
    }else metal.pipe(top.clone().addScaledVector(up,-.28),top,.069,0xd0ccb6,8,.069)
    previous=p
  }
  entrance(ctx,95.8,24.81,-.071)
  mast(ctx)

  const y=height(26.6,12.4)
  metal.pipe(V(26.6,y-.26,12.4),V(26.6,y+1.82,12.4),.042,0x96918b)
  const at=frame(26.6,12.4,-PI/2+.34)
  plaque(ctx,'access',at,.49,y+1.68,.062)
  barriers.add(26.6,12.4,.23,.45,0,y,y+1.95,.28)

  fireRing(ctx)
  barbecue(ctx,-5.7,-4.6,.86,-.92)
  barbecue(ctx,5.8,5,.86,-.89)
  barbecue(ctx,-4.34,5.24,1.4,.68)
  for(const [x,z,a] of [[-7.4,4.6,1.08],[-3.1,8.1,.318]]){
    const y=height(x,z)
    const f=frame(x,z,a)
    solid.box(f(0,y+.78),2.38,.14,.815,a,0xa39685)
    for(const s of [-1,1])solid.box(f(.77*s,y+.309),.23,.866,.725,a,0x817569)
    barriers.add(x,z,2.38,.82,a,y,y+.85,.16)
  }
}

// Local centers, widths and heights from D24 non-ground returns checked
// against the May 2024 NAIP near-infrared response. The first eleven are
// the watered trees. Scrub on the surrounding aprons is lower and denser.
const plants=[
  [-1.3,-18.8,2.63,1.75],[-11.8,-17.7,3.83,2.82],[-18.5,-4.6,2.26,1.6],
  [-19.9,.6,2.87,2.38],[-14.9,14,3.6,2.31],[-7.8,17.5,2.14,1.42],
  [2.7,20.4,3.1,1.55],[7.4,18.2,2.9,2.08],[15.7,10.5,3.49,2.22],
  [18.7,5.9,3.54,3.28],[19.3,-.9,2.63,1.76],
  [-18.3,-10.2,1.9,1.3],[-22,6,2.18,1.36],[-14.5,-23.6,5.2,1.92],
  [29.4,6,6.83,4.03],[22.4,12.9,1.5,1.15],
  [-37.3,-50.2,9.9,5.2],[-27.1,-51.9,4.48,2.06],[-19.4,-44,5.2,2],
  [-51.3,-20.7,2.64,1.51],[-54.4,-5.4,3.53,1.42],[-60.3,9.4,4.85,3],
  [-12.8,44,3.29,2],[-22.5,46.9,4.13,1.97],[32.9,33.8,4.2,1.74]
]

function gardens(ctx){
  const {solid,height,rand,leaves}=ctx
  for(let i=0;i<plants.length;i++){
    const [x,z,w,h]=plants[i]
    const y=height(x,z),tree=i<11
    const trunk=V(x,y-.19,z)
    const root=V(x+(rand()-.5)*.17,y+h*(tree?.254:.09),z+(rand()-.5)*.17)
    solid.pipe(trunk,root,w*.029,0x68543c,7,w*.022)
    for(let k=0;k<10;k++){
      const t=k*2.399+.5*rand(),radius=w*(k<7?.24+.087*rand():.121)
      const arm=V(x+cos(t)*radius,y+h*(k<7?.42+.14*rand():.643),z+sin(t)*radius)
      const bend=root.clone().lerp(arm,.52).addScaledVector(up,h*(rand()-.38)*.155)
      solid.pipe(root,bend,.036,0x705a45,5,.027)
      solid.pipe(bend,arm,.029,0x73634f,4,.013)
      for(let j=0;j<2;j++){
        const a=t+j*2.3
        const tip=arm.clone().add(V(cos(a)*.085*w,h*(.15+.08*rand()),sin(a)*.085*w))
        solid.pipe(arm,tip,.013,0x71624b,4,.006)
      }
      const lift=h*(tree?.435:.587)
      const canopy=arm.clone().addScaledVector(up,-lift*.24)
      const m=new THREE.Matrix4().makeRotationY(t)
      m.scale(V(w*.427,lift,w*.449)).setPosition(canopy)
      const color=new THREE.Color(tree?0xf5ffd2:0xf6ebdc).multiplyScalar(.88+rand()*.33)
      leaves.push({m,color})
    }
  }
}

function foliage(group,leaves,atlas){
  const mat=new THREE.MeshLambertMaterial({
    map:atlas,alphaTest:.28,alphaToCoverage:true,side:THREE.DoubleSide,shadowSide:THREE.DoubleSide
  })
  const canopy=new THREE.InstancedMesh(shrub([0,1,0,1]),mat,leaves.length)
  canopy.name='Main Street foliage'
  canopy.castShadow=canopy.receiveShadow=true
  leaves.forEach(({m,color},i)=>{
    canopy.setMatrixAt(i,m)
    canopy.setColorAt(i,color)
  })
  canopy.computeBoundingSphere()
  group.add(canopy)
}


function build(heightAt){
  const group=new THREE.Group()
  group.position.set(X,0,Z)
  group.name='Main Street Event Center'
  const height=(u,v)=>heightAt(X+u,Z+v)
  // Keep measured roof altitudes on the full DEM, but track a fallback
  // elevation change while coarse pages are in use.
  const datum=height(0,0)-89.36625
  const barriers=clearance(),leaves=[]
  const solid=batch(),metal=batch(),paving=batch(),labels=batch()
  const ctx={solid,metal,paving,labels,leaves,barriers,height,datum,rand:randomFor(29166,18295)}
  for(const row of arcs)canopy(ctx,...row)
  plaza(ctx)
  service(ctx)
  gardens(ctx)
  const paint=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.774})
  solid.finish('Main Street structures',paint,group)
  metal.finish('Main Street metal',new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.55,metalness:.47
  }),group)
  const pad=paving.finish('Main Street pads',paint,group)
  labels.finish('Main Street lettering',new THREE.MeshStandardMaterial({
    map:letters(),vertexColors:true,roughness:.84
  }),group)
  const padAt=ledgeHeight({x:X,z:Z,geo:pad.geometry})
  return {group,barriers,padAt,leaves}
}

// Covers the actual clearing and entry but leaves the adjoining campsites
// and the rest of the wash available for ordinary procedural scatter.
function exclude(x,z){
  const u=x-X,v=z-Z
  if(abs(u)>101||abs(v)>58)return false
  if(u*u+v*v<29**2||(u>22&&u<52&&v> -15&&v<17)
     ||(u>49&&u<95&&abs(v+4)<6)||(u>93&&u<99&&v>14&&v<27))return true
  for(let i=16;i<plants.length;i++){
    const [a,b,w]=plants[i]
    if((u-a)**2+(v-b)**2<(.57*w)**2)return true
  }
  return false
}

export function mainStreet(scene,heightAt){
  let site
  function remove(){
    if(!site)return
    scene.remove(site.group)
    const materials=new Set()
    for(const m of site.group.children){
      if(m.isInstancedMesh)m.dispose()
      m.geometry.dispose()
      materials.add(m.material)
    }
    for(const mat of materials){
      if(mat.map&&mat.map!==update.atlas)mat.map.dispose()
      mat.dispose()
    }
    site=undefined
  }
  function update(x,z,changed=false){
    if((x-X)**2+(z-Z)**2>590**2){remove();return}
    if(changed)remove()
    if(!site){
      site=build(heightAt)
      scene.add(site.group)
    }
    if(update.atlas&&site.leaves){
      foliage(site.group,site.leaves,update.atlas)
      site.leaves=null
    }
  }
  update.exclude=exclude
  update.rockAt=(x,z)=>site?max(site.padAt(x,z),site.barriers.rockAt(x-X,z-Z)):-Infinity
  update.wallDistance=(x,y,z)=>site?site.barriers.wallDistance(x-X,y,z-Z):Infinity
  update.arrival=(x,z,heading=0)=>{
    if(!site||abs(x-X)>103||abs(z-Z)>34)return [x,z]
    const [u,v]=site.barriers.arrival(x-X,z-Z,heading)
    return [X+u,Z+v]
  }
  return update
}
