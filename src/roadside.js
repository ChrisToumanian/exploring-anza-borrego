import * as THREE from 'three'
import highways from './highways.json' with {type:'json'}
import tracks from './roads.json' with {type:'json'}

// All distances are metres on the game UTM grid. Signs are reconstructed,
// not a catalogue of individual sign positions. 86 follows OSM one-way order.
const routes={
  'State Route 78':'78', 'State Route 86':'86',
  'Great Southern Overland Stage Route':'S2', 'Sweeney Pass Road':'S2', 'Imperial Highway':'S2',
  'Borrego Salton Sea Way':'S22', 'Borrego Salton Seaway':'S22', 'Split Mountain Road':'Split'
}
// OpenStreetMap way 1462827074, San Felipe substation eastward.
const poles=[
  [32540,-12779],[32568,-12768],[32613,-12752],[32676,-12724],[32799,-12675],
  [32923,-12625],[33047,-12576],[33171,-12528],[33295,-12473],[33420,-12420],
  [33548,-12372],[33672,-12322],[33790,-12273],[33916,-12223],[34043,-12170],
  [34163,-12123],[34289,-12071],[34457,-12002],[34577,-11954],[34697,-11906],
  [34758,-11883],[34825,-11854],[34946,-11805],[35072,-11752],[35197,-11702],
  [35321,-11652],[35443,-11602],[35566,-11552],[35712,-11494],[35719,-11435]
]
// Selected Ocotillo Wells footprints, reduced to oriented envelopes,
// width, depth, yaw, eaves. No businesses or advertising on the facades.
const buildings=[
  [30229,-17528,19,17,0,5.1],[30249,-17527,8,13,0,3.2],
  [30477,-17541,12,15,0,3.1],[30492,-17476,26,17,0,3.6],
  [30605,-17494,22,11,0,3],[30713,-17632,13,11,.31,3.4],
  [30728,-17605,18,7,.33,2.9],[30854,-17579,20,16,0,3.9],
  [30906,-17568,9,5,.33,3],[30918,-17544,8,10,.33,3.5]
]

function bucket(size){
  const bins=new Map()
  function visit(x,z,r,fn){
    for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)
      for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++)
        fn(i*65536+j)
  }
  return {
    add(item,x,z,r=0){
      visit(x,z,r,k=>{
        if(!bins.has(k))bins.set(k,[])
        bins.get(k).push(item)
      })
    },
    near(x,z,r,fn){visit(x,z,r,k=>bins.get(k)?.forEach(fn))}
  }
}

// The pavement lookup is a small moving texture. Also check all mapped
// centerlines here, even for objects several hundred metres ahead of it.
function exclusion(paved,dirt){
  const grid=bucket(96)
  for(const {name,points} of [...paved,...dirt]){
    const clearance=name==='State Route 86'?6:routes[name]?4.85:3.4
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i],dx=u-x,dz=v-z
      const n=Math.ceil(Math.hypot(dx,dz)/80)
      const s={x,z,dx,dz,inv:1/(dx*dx+dz*dz),clearance}
      const radius=Math.max(Math.abs(dx),Math.abs(dz))/(2*n)+8
      for(let j=0;j<n;j++)grid.add(s,x+dx*(j+.5)/n,z+dz*(j+.5)/n,radius)
    }
  }
  return (x,z,r=0)=>{
    let blocked=false
    grid.near(x,z,0,s=>{
      const a=x-s.x,b=z-s.z,t=Math.max(0,Math.min(1,(a*s.dx+b*s.dz)*s.inv))
      if((a-t*s.dx)**2+(b-t*s.dz)**2<(s.clearance+r)**2)blocked=true
    })
    return blocked
  }
}

function measured(points) {
  const arc=[0]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[a,b]=points[i]
    arc.push(arc[i-1]+Math.hypot(a-x,b-z))
  }
  function at(d){
    let i=0,j=arc.length-1
    while(j-i>1){
      const k=(i+j)>>1
      if(arc[k]<=d)i=k
      else j=k
    }
    const [x,z]=points[i],[a,b]=points[j]
    const t=Math.min(1,Math.max(0,(d-arc[i])/(arc[j]-arc[i]||1)))
    return [x+t*(a-x),z+t*(b-z)]
  }
  return {at,length:arc.at(-1),arc}
}

export function roadFurniture(paved=highways,dirt=tracks){
  const blocked=exclusion(paved,dirt), items=[]
  for(const {name,points} of paved){
    const route=routes[name]
    if(!route||points.length<2)continue
    const {at,length,arc}=measured(points)
    const freeway=route==='86',directions=freeway?[1]:[1,-1]
    const horizontal=route==='78'||route==='S22'
    const forward=Math.sign(points.at(-1)[horizontal?0:1]-points[0][horizontal?0:1])
    const labels=horizontal?['WEST','EAST']:['NORTH','SOUTH']
    function place(d,dir,kind,label,shield=route){
      if(d<11||d>length-11)return
      const [a,b]=at(d-6),[c,e]=at(d+6),[u,v]=at(d)
      const n=Math.hypot(c-a,e-b)
      if(n<9)return
      const dx=dir*(c-a)/n,dz=dir*(e-b)/n
      const offset=(freeway?6.95:5.8)+(kind==='post'?0:kind==='guide'?2.65:1.15)
      const x=u-dz*offset,z=v+dx*offset
      if(blocked(x,z,kind==='guide'?1.85:kind==='post'?.18:.65))return
      if(kind==='post'&&signs.some(s=>(x-s.x)**2+(z-s.z)**2<17**2))return
      const p={kind,route,x,z,dx,dz,label,shield}
      if(kind!=='post')signs.push(p)
      items.push(p)
    }
    const signs=[]
    // Junction warning on the approach, confirmation after the turn.
    const gates={
      '78':[[30883,-17614,'Split'],[56772,-15813,'86'],[-1042,-12138,'S2']],
      '86':[[56802,-15814,'78'],[46441,-32703,'S22']],
      Split:[[30883,-17614,'78']],S22:[[46441,-32703,'86']],S2:[[-1042,-12138,'78']]
    }
    for(const [gx,gz,crossing] of gates[route]){
      let k=0,best=Infinity
      points.forEach(([x,z],i)=>{const r=(x-gx)**2+(z-gz)**2;if(r<best){best=r;k=i}})
      if(best>100**2)continue
      for(const dir of directions){
        const side=forward*dir
        if(crossing==='Split'){
          place(arc[k]-dir*105,dir,'guide',side>0?'Split Mountain Rd  →':'←  Split Mountain Rd')
          place(arc[k]-dir*(side>0?975:685),dir,'guide','Ocotillo Wells')
        }else place(arc[k]-dir*(freeway?355:180),dir,'shield','JCT',crossing)
        if(route!=='Split')place(arc[k]+dir*215,dir,'shield',labels[+(side>0)])
      }
    }
    for(const dir of directions){
      for(let s=route==='Split'?380:570;s<length-150;s+=route==='Split'?7300:8300){
        const d=dir>0?s:length-s,side=forward*dir
        const [x,z]=at(d)
        if(signs.some(p=>p.dx*(at(d+5)[0]-x)*dir+p.dz*(at(d+5)[1]-z)*dir>0&&(p.x-x)**2+(p.z-z)**2<1250**2))continue
        if(route==='Split')place(d,dir,'guide','Split Mountain Rd')
        else place(d,dir,'shield',labels[+(side>0)])
      }
    }
    // Closer delineation through bends. Avoid a picket fence on the straights.
    for(let s=34;s<length-18;){
      const [a,b]=at(s-28),[x,z]=at(s),[c,d]=at(s+28)
      const bend=Math.abs((x-a)*(d-z)-(z-b)*(c-x))>28*28*.085
      for(const dir of directions)place(s,dir,'post')
      s+=bend?37:freeway?125:98
    }
  }
  let last
  for(const [x,z] of poles){
    // Some mapped points almost coincide with the Old Kane Springs track.
    // Step toward the NE shoulder instead of placing timber in the wheel ruts.
    let step=0
    while(step<=6&&blocked(x+.375*step,z-.927*step,.9))step++
    if(step>6){last=undefined;continue}
    const p={kind:'pole',x:x+.375*step,z:z-.927*step,last}
    items.push(p)
    last=p
  }
  for(const [x,z,w,d,angle,h] of buildings){
    let clear=true
    const ca=Math.cos(angle),sa=Math.sin(angle)
    for(let a=-w/2;a<w/2+2;a+=2)for(let b=-d/2;b<d/2+2;b+=2)
      if(blocked(x+ca*a-sa*b,z+sa*a+ca*b,1.7))clear=false
    if(clear)items.push({kind:'shed',x,z,w,d,angle,h})
  }
  return items
}

const ca=[[.014,.07],[.18,.025],[.50,0],[.82,.025],[.986,.07],[1,.33],[.98,.5],
  [.91,.68],[.77,.84],[.5,1],[.23,.84],[.09,.68],[.02,.5],[0,.33]]
const county=[[.015,.2],[.5,0],[.985,.2],[.985,.96],[.94,1],[.06,1],[.015,.96]]
const rect=[[0,0],[1,0],[1,1],[0,1]]
const cards={}
for(const [i,route] of ['78','86','S2','S22','S2i','S22i'].entries())
  cards[route]=[8+i*168,8,152,152,i<2?ca:county]
for(const [i,word] of ['NORTH','SOUTH','EAST','WEST'].entries())
  cards[word]=[8+i*249,180,228,76,rect]
cards.JCT=[807,409,135,65,rect]
cards['Ocotillo Wells']=[518,403,270,75,rect]
for(const [i,word] of ['Split Mountain Rd  →','←  Split Mountain Rd','Split Mountain Rd'].entries())
  cards[word]=[8+(i%2)*510,284+112*(i>>1),490,90,rect]

// One small atlas for the entire route network, including a plain white
// swatch for all colored solid geometry. Lettering belongs on the front only.
function makeAtlas(){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=512
  const c=canvas.getContext('2d')
  c.fillStyle='white'
  c.fillRect(0,0,1024,512)
  c.textAlign='center'
  c.textBaseline='middle'
  c.lineJoin='round'
  for(const [id,[x,y,w,h,shape]] of Object.entries(cards)){
    const blue=shape===county
    c.fillStyle=blue?'#164e88':'#086946'
    c.fillRect(x-6,y-6,w+12,h+12)
    c.fillStyle=c.strokeStyle=blue?'#ffcf42':'#fffdf1'
    c.lineWidth=shape===rect?3:4
    c.beginPath()
    for(const [u,v] of shape)c.lineTo(x+5+(w-10)*u,y+5+(h-10)*v)
    c.closePath()
    c.stroke()
    function text(value,px,center,limit=.91){
      c.font='bold '+px+'px Arial,sans-serif'
      c.fillText(value,x+w/2,y+h*center,w*limit)
    }
    if(shape===ca){text('CALIFORNIA',17,.20,.84);text(id,89,.53,.75)}
    else if(blue){
      text(id.endsWith('i')?'IMPERIAL':'SAN DIEGO',17,.25,.78)
      text(id.slice(0,id.endsWith('i')?-1:undefined),72,.565,.81)
      text('COUNTY',18,.86)
    }else text(id,50,.54)
  }
  const t=new THREE.CanvasTexture(canvas)
  t.colorSpace=THREE.SRGBColorSpace
  t.anisotropy=4
  return t
}

function batch(x0,z0){
  const pos=[],rgb=[],uv=[],indices=[],color=new THREE.Color()
  function vertex(p,u=978,v=440){
    pos.push(p[0]-x0,p[1],p[2]-z0)
    rgb.push(color.r,color.g,color.b)
    uv.push(u/1024,1-v/512)
  }
  function polygon(tint,points,card){
    color.set(tint)
    const start=pos.length/3
    for(let i=0;i<points.length;i++){
      if(card){
        const [x,y,w,h,shape]=card,[u,v]=shape[i]
        vertex(points[i],x+w*u,y+h*v)
      }else vertex(points[i])
      if(i>1)indices.push(start,start+i-1,start+i)
    }
  }
  function beam(a,b,r,tint,sides=4,tip=r){
    const axis=new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a)).normalize()
    const right=new THREE.Vector3(Math.abs(axis.y)>.98?1:0,Math.abs(axis.y)>.98?0:1,0)
    right.cross(axis).normalize()
    const up=axis.clone().cross(right)
    function ring(p,width){
      return Array.from({length:sides},(_,i)=>{
        const t=i*2*Math.PI/sides
        return new THREE.Vector3().fromArray(p).addScaledVector(right,width*Math.cos(t))
          .addScaledVector(up,width*Math.sin(t)).toArray()
      })
    }
    const lo=ring(a,r),hi=ring(b,tip)
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides
      polygon(tint,[lo[i],lo[j],hi[j],hi[i]])
    }
    if(sides>4)polygon(tint,hi)
  }
  function frame(x,y,z,rx,rz){
    function point(a,b,c=0){return [x+rx*a-rz*c,y+b,z+rz*a+rx*c]}
    function box(tint,a,b,c,w,h,d,tilt=0){
      const end=(i,j,k)=>point(a+i*w/2,b+j*h/2+k*tilt/2,c+k*d/2)
      const f=[end(-1,-1,1),end(1,-1,1),end(1,1,1),end(-1,1,1)]
      const r=[end(-1,-1,-1),end(1,-1,-1),end(1,1,-1),end(-1,1,-1)]
      polygon(tint,f)
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        polygon(tint,[f[i],r[i],r[j],f[j]])
      }
      polygon(tint,r.reverse())
    }
    function sign(id,b,w,h){
      const card=cards[id]
      const face=(depth)=>card[4].map(([u,v])=>point((u-.5)*w,b+(.5-v)*h,depth))
      const front=face(.081),rear=face(.06)
      polygon(0xcacac2,rear)
      for(let i=0;i<rear.length;i++){
        const j=(i+1)%rear.length
        polygon(0xb1afa8,[rear[i],front[i],front[j],rear[j]])
      }
      polygon(0xfffefa,front.reverse(),[...card.slice(0,4),card[4].slice().reverse()])
    }
    return {box,point,sign}
  }
  function finish(){
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
  return {frame,beam,polygon,finish}
}

function marker(b,p,ground){
  const {x,z,dx,dz,kind,label,route}=p,y=ground(x,z)
  const {box,sign,point}=b.frame(x,y,z,-dz,dx)
  if(kind==='post'){
    // Narrow sun-faded upright with a pair of distinct reflective targets.
    box(0xd8d5c7,0,.365,0,.107,1.45,.032)
    box(0x4c4943,0,.888,.02,.102,.34,.012)
    for(const h of [.8,.974])box(0xfffbdf,0,h,.032,.078,.105,.015)
    return
  }
  const guide=kind==='guide'
  const feet=(guide?[-1.07,1.07]:[0]).map(u=>{
    const [a,,c]=point(u,0,-.012)
    return {u,h:ground(a,c)-y}
  })
  if(feet.some(f=>Math.abs(f.h)>.45))return
  const rise=Math.max(0,...feet.map(f=>f.h)),top=(guide?2.08:2.59)+rise
  for(const {u,h} of feet){
    const bottom=h-.45
    box(0x99806a,u,(top+bottom)/2,-.012,.103,top-bottom,.135)
    for(const offset of [-.06,-.32])box(0x807970,u,top+offset,-.086,.04,.04,.018)
  }
  if(guide)sign(label,1.925+rise,label==='Ocotillo Wells'?2.72:3.52,.65)
  else{
    const width=route==='86'?.915:.765
    // The Imperial / San Diego line follows a near meridian in this region.
    const imperial=p.shield.startsWith('S')&&x>33959+.009*(21696-z)
    sign(p.shield+(imperial?'i':''),1.97+rise,width,width)
    sign(label,1.97+width/2+.17+rise,label==='JCT'?.55:.79,.265)
  }
}

const arms=[[-2.25,13.72],[2.25,13.72],[0,16.04]]
function utility(b,p,ground,visible){
  const {x,z,last}=p
  const {box,point}=b.frame(x,ground(x,z),z,-.375,.927)
  b.beam(point(0,-.8),point(0,15.65),.265,0x785743,8,.154)
  box(0x88705a,0,14.6,0,5.25,.205,.21)
  for(const side of [-1,1])b.beam(point(0,13.34),point(side*1.62,14.54),.06,0x665345)
  const prev=last&&visible.has(last)&&b.frame(last.x,ground(last.x,last.z),last.z,-.375,.927)
  for(const [u,h] of arms){
    const end=h>15?15.63:14.56
    b.beam(point(u,h),point(u,end),.083,0x535456,6)
    for(let i=1;i<=4;i++)box(0x8f9a94,u,h+(end-h)*i/5,0,.235,.056,.235)
    if(!prev)continue
    const a=prev.point(u,h),c=point(u,h)
    const span=Math.hypot(a[0]-c[0],a[2]-c[2])
    const sag=Math.min(3.25,span*span*.000137)
    const line=[a]
    let clear=true
    for(let j=1;j<=8;j++){
      const t=j/8
      const q=a.map((v,i)=>v+t*(c[i]-v))
      q[1]-=4*sag*t*(1-t)
      if(q[1]<ground(q[0],q[2])+7)clear=false
      line.push(q)
    }
    if(clear)for(let j=1;j<line.length;j++)b.beam(line[j-1],line[j],.023,0x443e39,3)
  }
}

function shed(b,p,ground){
  const {x,z,w,h,d,angle}=p
  const ca=-Math.cos(angle),sa=-Math.sin(angle)
  const heights=[ground(x,z)]
  for(const u of [-w/2,w/2])for(const v of [-d/2,d/2])
    heights.push(ground(x+u*ca-v*sa,z+u*sa+v*ca))
  const base=Math.max(...heights),depth=base-Math.min(...heights)+.55
  if(depth>2.8)return
  const {box,point}=b.frame(x,base,z,ca,sa)
  const wall=[0xb59979,0xd8c8ac,0xcebfac,0xb9b1a0][x%4]
  const roof=[0x92776a,0xcecdc5,0xbeb7ab][x%3]
  const lift=d*.061,front=d/2
  box(wall,0,(h-depth)/2,0,w,h+depth,d)
  box(0x867969,0,(.05-depth)/2,0,w+.13,.05+depth,d+.13)
  for(const side of [-1,1]){
    // Two shallow roof pitches and a raked fascia. Fill under the ridge.
    const run=front+.48,tilt=lift*run/front
    const end=side*w/2
    b.polygon(wall,[point(end,h,side*front),point(end,h,-side*front),point(end,h+lift,0)])
    box(roof,0,h+lift-tilt/2+.07,-side*run/2,w+1,.18,run,side*tilt)
    box(0x837566,0,h-.05,side*(front+.44),w+1,.17,.1)
    box(0x544c41,w*.494*side,h*.5,front+.06,.105,h,.105)
  }
  const bays=w>16?2:1
  for(let i=0;i<bays;i++){
    const u=(i-(bays-1)/2)*4.55-w*.11
    const dh=h*.86
    box(0x817971,u,(.04-depth)/2,front+.43,4.1,depth+.04,.88)
    box(0x60584d,u,dh/2,front+.045,3.98,dh+.13,.14)
    box(x%3?0xa89c87:0x9b6752,u,dh/2,front+.13,3.65,dh,.06)
    for(let j=1;j<6;j++)box(0x695d50,u,j*dh/6,front+.17,3.66,.027,.034)
  }
  for(const side of [-1,1]){
    box(0xbdb6a5,side*(w/2+.03),h*.56,0,.12,1.18,d*.56)
    box(0x485056,side*(w/2+.1),h*.56,0,.065,1.02,d*.55)
    for(const a of [-.13,0,.13])box(wall,side*(w/2+.14),h*.56,d*a,.055,1.04,.062)
  }
  box(0x897b6b,w*.35,(.06-depth)/2,front+.61,1.62,depth+.06,1.3)
  box(0x62584c,w*.35,1.05,front+.12,1.02,2.1,.28)
  box(0x42494b,w*.35,1.54,front+.265,.76,.71,.038)
  box(roof,w*.35,2.34,front+.48,1.98,.105,1.2,-.18)
  box(0xaaa393,-w*.25,h+lift+.3,0,1.45,.72,1.15)
  box(0x6b655c,-w*.25,h+lift+.38,.585,1.28,.3,.04)
}

// One shadow-receiving mesh, built only inside the sight radius. Keep XZ
// vertices local even in the far east of the region. The optional dirty flag
// re-seats supports on arrival of higher-resolution terrain while parked.
export function roadside(scene,heightAt,pavement=()=>0){
  const cells=bucket(384)
  for(const p of roadFurniture())cells.add(p,p.x,p.z)
  let mesh,lastX=Infinity,lastZ=Infinity,active=new Set()
  return (x,z,dirty=false)=>{
    if(!dirty&&(x-lastX)**2+(z-lastZ)**2<48**2)return
    lastX=x
    lastZ=z
    const visible=new Set()
    cells.near(x,z,1050,p=>{
      const limit=p.kind==='pole'?1050:p.kind==='shed'?895:p.kind==='post'?368:595
      if((x-p.x)**2+(z-p.z)**2<=limit**2&&pavement(p.x,p.z)<.01)visible.add(p)
    })
    if(!dirty&&visible.size===active.size&&[...visible].every(p=>active.has(p)))return
    active=visible
    if(!visible.size){
      if(mesh)mesh.visible=false
      return
    }
    const b=batch(x,z)
    for(const p of visible){
      if(p.kind==='pole')utility(b,p,heightAt,visible)
      else if(p.kind==='shed')shed(b,p,heightAt)
      else marker(b,p,heightAt)
    }
    const geo=b.finish()
    if(!mesh){
      const mat=new THREE.MeshStandardMaterial({map:makeAtlas(),vertexColors:true,roughness:.84})
      mesh=new THREE.Mesh(geo,mat)
      mesh.name='Roadside'
      mesh.castShadow=mesh.receiveShadow=true
      scene.add(mesh)
    }else{
      mesh.geometry.dispose()
      mesh.geometry=geo
    }
    mesh.position.set(x,0,z)
    mesh.visible=true
  }
}
