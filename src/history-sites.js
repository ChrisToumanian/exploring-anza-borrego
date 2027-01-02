import * as THREE from 'three'
import {randomFor} from './flora.js'
import {ledgeHeight} from './ledge-height.js'

const {cos,sin,PI,min,max,hypot,abs,floor}=Math
const V=(x,y,z)=>new THREE.Vector3(x,y,z)
const up=V(0,1,0)
const granite=[0x9f8d7b,0xb29881,0xb09e8d,0xc1a98e,0x8f8276,0x928377]
const oxide=0x81472b, timber=0x73614e

// Horizontal coordinates are local to each landmark. Y remains in survey
// metres, so the wheel and wall queries can use the same triangles.
function frame(x,z,angle){
  const c=cos(angle),s=sin(angle)
  return (u,y,v=0)=>V(x+c*u-s*v,y,z+s*u+c*v)
}

function surfaces(group,grain,random){
  const pos=[],colors=[],uv=[],index=[],tint=new THREE.Color()
  function face(a,b,c,d,hex,light=1){
    const i=pos.length/3
    tint.set(hex).multiplyScalar(light)
    for(const p of d?[a,b,c,d]:[a,b,c]){
      pos.push(p.x,p.y,p.z)
      colors.push(tint.r,tint.g,tint.b)
      uv.push(.79*p.x+.41*p.z,.72*p.y-.55*p.z)
    }
    index.push(i,i+1,i+2)
    if(d)index.push(i,i+2,i+3)
  }
  function join(a,b,hex,light=1){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      face(a[i],b[i],b[j],a[j],hex,light*(.93+.12*random()))
    }
  }
  function block(f,x,y,z,w,h,d,hex){
    const rim=b=>[f(x-w/2,b,z-d/2),f(x+w/2,b,z-d/2),f(x+w/2,b,z+d/2),f(x-w/2,b,z+d/2)]
    const bottom=rim(y-h/2),top=rim(y+h/2)
    join(bottom,top,hex)
    face(...bottom,hex,.78)
    face(...top.reverse(),hex)
  }
  // A taper with a square section for beams or more sides for pipes.
  function rod(a,b,r,hex,sides=4,tip=r){
    const axis=b.clone().sub(a).normalize()
    const u=axis.clone().cross(abs(axis.y)>.97?V(1,0,0):up).normalize()
    const v=u.clone().cross(axis)
    const A=[],B=[]
    for(let i=0;i<sides;i++){
      const t=2*PI*(i+.5)/sides
      const p=u.clone().multiplyScalar(cos(t)).addScaledVector(v,sin(t))
      A.push(a.clone().addScaledVector(p,r))
      B.push(b.clone().addScaledVector(p,tip))
    }
    join(A,B,hex)
    for(let i=2;i<sides;i++){
      face(A[0],A[i-1],A[i],null,hex,.72)
      face(B[0],B[i],B[i-1],null,hex)
    }
  }
  // Separate irregular rings leave actual relief across the exposed faces
  // of the fieldstones, including a broken shoulder and an asymmetric cap.
  function stone(x,y,z,w,h,d,angle,hex,sides=7){
    const f=frame(x,z,angle),low=[],mid=[],high=[]
    const pick=t=>Math.sign(t)*Math.pow(abs(t),.68)
    const cut=random()*.13-.065
    for(let i=0;i<sides;i++){
      const a=(i+.2*random())*2*PI/sides
      const u=w*.5*pick(cos(a)),v=d*.5*pick(sin(a))
      const taper=.72+.23*random()
      low.push(f(.92*u,y-h*(.28+.15*random()),v*.91))
      mid.push(f(u,y+h*(.04+.13*random()),v))
      high.push(f(taper*u+w*cut,y+h*(.35+.14*random()),taper*v))
    }
    join(low,mid,hex,.83)
    join(mid,high,hex)
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides
      face(high[i],f(.6*w*cut,y+h*.51),high[j],null,hex)
      face(low[j],f(0,y-h*.52),low[i],null,hex,.69)
    }
  }
  function finish(name){
    if(!pos.length)return
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    geo.setIndex(index)
    geo.computeVertexNormals()
    const material=new THREE.MeshStandardMaterial({
      vertexColors:true,map:grain??null,roughness:.94
    })
    const mesh=new THREE.Mesh(geo,material)
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
    return geo
  }
  return {face,block,rod,stone,finish}
}

// One small, original text map per sign. No photographic texturing or fonts
// need to be fetched, and disposal never touches the shared rock grain.
function lettering(group,name,p,angle,w,h,bronze,lines){
  const canvas=document.createElement('canvas')
  canvas.width=768
  canvas.height=Math.round(768*h/w)
  const ctx=canvas.getContext('2d')
  ctx.fillStyle=bronze?'#433d31':'#583b27'
  ctx.fillRect(0,0,768,canvas.height)
  ctx.fillStyle=ctx.strokeStyle=bronze?'#ceb889':'#f0e3c4'
  ctx.lineWidth=5
  ctx.strokeRect(12,12,744,canvas.height-24)
  if(bronze){
    ctx.lineWidth=2
    ctx.strokeRect(22,22,724,canvas.height-44)
  }
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  for(const [s,y,size] of lines){
    ctx.font='bold '+size+'px '+(bronze?'Georgia, serif':'Arial, sans-serif')
    ctx.fillText(s,384,y,690)
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  const mat=new THREE.MeshStandardMaterial({map,roughness:bronze?.66:.84,metalness:bronze?.25:0})
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat)
  mesh.name=name
  mesh.position.copy(p)
  mesh.rotation.y=-angle
  mesh.receiveShadow=true
  group.add(mesh)
}

// Folded blue-grey leaf blades. The oldest leaves around the base lie
// almost flat and have browned tips. An occasional spent flower stalk
// breaks the silhouette at the overlook.
function agave({detail,ground,rnd},x,z,size,stalk=false){
  const y=ground(x,z)-.045
  for(let i=0;i<31;i++){
    const f=frame(x,z,2.4*i+.44*rnd()),t=(i+.5*rnd())/31
    const w=size*(.038+.034*rnd()),h=size*(.18+.72*t+.12*rnd())
    const l=size*(1-.81*t)*(.61+.29*rnd())
    const hex=t<.16?0x907659:t<.43?0x738077:rnd()<.5?0x869588:0x95a499
    const left=f(.51*l,y+.65*h,-w),right=f(.51*l,y+.65*h,w)
    const fold=f(.5*l,y+.65*h-.38*w),tip=f(l,y+h,(rnd()-.5)*.15*size)
    const base=f(0,y)
    // Give each side its own normal. Both faces are visible from road level.
    for(const [a,b] of [[left,fold],[fold,right]]){
      detail.face(base,a,tip,b,hex,.86+.26*rnd())
      detail.face(base,b,tip,a,hex,.72)
    }
  }
  if(!stalk)return
  const p=t=>V(x+.19*t,y+size*3.54*t,z+.11*t*t)
  detail.rod(p(0),p(1),.042,0x8c7049,6,.012)
  for(let i=0;i<17;i++){
    const t=.58+i*.023,f=frame(0,0,2.4*i)
    const v=p(t).add(f(.045+(1-t)*.46,.041))
    detail.rod(p(t),v,.011,0x705a3e)
    detail.rod(v,v.clone().addScaledVector(up,.079),.028,0x694631,4,.013)
  }
}

function trailhead(site){
  const {group,detail,ground}=site
  const a=-2.57,f=frame(0,0,a),y=ground(0,0)
  detail.block(f,0,y+.75,0,.075,1.85,.086,0x665743)
  detail.block(f,0,y+1.47,.076,1.32,.415,.075,0x593d2a)
  lettering(group,'Marshal South Home trail sign',f(0,y+1.47,.115),a,1.307,.401,false,[
    ['Marshal South Home',81,68],['←    1.0 Mile',163,65]
  ])
  for(const b of [1.34,1.62])detail.rod(f(0,y+b,.114),f(0,y+b,.12),.008,0xa2947c,6)
  agave(site,-1.55,.09,.78)
  agave(site,1.54,.82,.54)
}

// The stone marker faces the S2 turnout. Fieldstones wrap a mortar core,
// leaving an actual recess for the raised metal plate and its fasteners.
function boxCanyon(site){
  const {group,solid,detail,rnd,ground}=site
  // D24 11SNS552653. The long edge runs 12.6 degrees east of south.
  // The cut stones on top sit about 1.73 m above the packed terrain.
  const angle=-PI/2-.22,at=frame(0,0,angle),grade=ground(0,0)
  const f=(u,h,v)=>at(u*1.36,grade+h*1.33,v*1.75)
  const stones=[0x675243,0x84786b,0x7e5a41,0x4b433e,0x665444,0x957c68,0x514337,0x5d4a3e]
  const pick=()=>stones[floor(rnd()*stones.length)]
  solid.block(f,0,-.017,0,1.61,.19,.86,0x867564)
  solid.block(f,0,.63,0,1.334,1.19,.602,0x705e4b)
  solid.block(f,0,1.228,0,1.395,.117,.702,0x907a65)
  function course(left,right,level,z,h,n){
    let edge=left
    for(let i=1;i<=n;i++){
      const end=i===n?right:left+(right-left)*(i+.64*(rnd()-.5))/n
      const p=f((edge+end)/2,level+.051*(rnd()-.5),z+.019*(rnd()-.5))
      solid.stone(p.x,p.y,p.z,1.47*(end-edge),1.37*h*(.88+.45*rnd()),.26+.12*rnd(),
        angle+.54*(rnd()-.5),pick(),6+i%3)
      edge=end
    }
  }
  for(let row=0;row<6;row++){
    const level=.18+.188*row
    const edge=.717-.009*row
    course(-edge,edge,level,-.289,.18,4+row%3)
    if(row<2)course(-edge,edge,level,.287,.19,4-row)
    else for(let side=-1;side<=1;side+=2){
      course(min(side*.46,side*edge),max(side*.46,side*edge),level,.28,.19,1)
    }
    for(const side of [-edge,edge]){
      const n=2+row%2
      for(let i=0;i<n;i++){
        const p=f(side,level+.043*(rnd()-.5),.43*((i+.5)/n-.5))
        solid.stone(p.x,p.y,p.z,.19+.083*rnd(),.245+.079*rnd(),.87/n,angle+.44*(rnd()-.5),pick())
      }
    }
  }
  for(const z of [-.321,.321])course(-.71,.71,1.219,z,.104,6)
  const plate=.826
  detail.block(f,0,plate,.297,.931,.697,.098,0x413527)
  detail.block(f,0,plate,.351,.906,.67,.015,0x9d8763)
  lettering(group,'Box Canyon • State Landmark 472',f(0,plate,.362),angle,1.202,.869,true,[
    ['BOX CANYON',79,64],
    ['THE SOUTHERN EMIGRANT TRAIL RAN THROUGH',153,25],
    ['THIS GORGE. IN JANUARY 1847 THE MORMON',192,25],
    ['BATTALION CUT INTO THE ROCK BY HAND TO',231,25],
    ['MAKE ROOM FOR ITS WAGONS. THE BUTTERFIELD',270,25],
    ['OVERLAND MAIL LATER FOLLOWED THIS ROUTE.',309,25],
    ['STATE REGISTERED LANDMARK NO. 472',389,28],
    ['COUNTY OF SAN DIEGO',456,23],['HISTORICAL MARKERS COMMITTEE',491,21]
  ])
  for(const u of [-.403,.403])for(const v of [-.282,.282]){
    detail.rod(f(u,plate+v,.356),f(u,plate+v,.372),.014,0xa3937b,8,.011)
  }
  for(let i=0;i<42;i++){
    const u=i%3?(rnd()*.17+.52)*(i%2?1:-1):rnd()*1.29-.645
    const p=f(u,.081+.188*floor(rnd()*(abs(u)<.49?3:7)),.304)
    detail.stone(p.x,p.y,p.z,.067+.09*rnd(),.055+.05*rnd(),.13,angle+rnd(),pick(),5)
  }
  agave(site,-.88,-1.85,.94)
  agave(site,-1.55,-2.31,.58)
  agave(site,.65,2.53,.95)
  agave(site,-1.05,2.43,.61)
  // Slim, tall returns here stand well beyond the monument's cap.
  agave(site,-5.88,-2.46,1.09,true)
  agave(site,5.54,7.66,1.05,true)
}

// Irregular, swept adobe sections. The top is eroded through the wall
// thickness and the apron widens toward grade. Profiles run in metres.
function adobe({solid,ground,rnd},f,x,z,distance,axis,width,profile){
  const n=Math.ceil(distance/.16),c=cos(axis),s=sin(axis)
  let previous
  for(let i=0;i<=n;i++){
    const t=i/n,k=t*(profile.length-1),a=floor(k)
    const h=profile[a]+((profile[a+1]??profile[a])-profile[a])*(k-a)
    const u=x+c*t*distance,v=z+s*t*distance
    const point=f(u,0,v),y=ground(point.x,point.z)
    const w=width*(.47+.18*rnd()),erosion=.08*sin(10*t)+.04*(rnd()-.5)
    const p=(offset,height)=>f(u-s*(offset+erosion),y+height,v+c*(offset+erosion))
    const ring=[p(w*1.45,-.22),p(w*1.22,h*.13),p(w*.82,(.29+.23*rnd())*h),
      p(w*(.48+.36*rnd()),(.65+.18*rnd())*h),p(.36*w,h*(.82+.25*rnd())),
      p(-.44*w,h*(.8+.23*rnd())),p(-.83*w,h*(.42+.27*rnd())),
      p(-1.08*w,h*(.18+.17*rnd())),p(-1.48*w,-.24)]
    if(previous)for(let b=0;b<ring.length-1;b++){
      const k=b===0||b===7?.74:b===4?1.11:.95
      solid.face(previous[b],ring[b],ring[b+1],previous[b+1],0x9e886f,k*(.87+.23*rnd()))
    }
    // Pebbles protruding from the weathered matrix and accumulating at
    // its base break up the silhouette without a repeating brick course.
    if(i&&i<n){
      const row=rnd()<.32?3:1
      const q=ring[row].clone().lerp(ring[row+1],.48*rnd())
      const r=.06+.105*rnd()
      solid.stone(q.x,q.y,q.z,r*1.3,r*.81,r,axis+.62*rnd(),granite[i%6],5)
    }
    if(i===0||i===n){
      const end=i===n?[...ring].reverse():ring
      for(let b=2;b<end.length;b++)solid.face(end[0],end[b-1],end[b],null,0x9b846a)
    }
    previous=ring
  }
}

function barrel({solid,ground,rnd},x,z,visible,lean){
  const y=ground(x,z),h=visible+.17
  const n=18,rows=[]
  for(let i=0;i<n;i++){
    const theta=i*PI*2/n
    const size=.274+.011*rnd(), dent=.017*rnd()
    rows.push([[-.17,0],[.26*h-.17,0],[.27*h-.17,.013],[.3*h-.17,0],
      [.65*h-.17,0],[.67*h-.17,.013],[.69*h-.17,0],[visible+dent,.003],
      [visible+dent,-.009],[visible+dent-.27,-.018]].map(([v,r])=>
        V(x+(size+r)*cos(theta)+lean*v,y+v,z+(size+r)*sin(theta))))
  }
  for(let i=0;i<n;i++){
    const a=rows[i],b=rows[(i+1)%n]
    const tint=.78+.38*rnd()
    for(let j=0;j<9;j++){
      const k=j===7?1.48:j===8?.5:j===1||j===4?.61:1
      solid.face(a[j],a[j+1],b[j+1],b[j],oxide,k*tint)
    }
    solid.face(a[9],V(x,y+visible-.31,z),b[9],null,0x453022)
  }
}

// The rectangular water stores have an open dark well, chipped concrete
// returns and rough stone backing. Heights describe the exposed front.
function cistern(site,x,z,angle,w,d,h){
  const {solid,ground,rnd}=site
  const y=ground(x,z)+h,f=frame(x,z,angle)
  const n=Math.ceil(w/.23), m=Math.ceil(d/.23)
  const ring=[]
  function corner(u,v){
    const above=y-.06*v+(rnd()-.5)*.046
    const p=f(u,0,v),b=ground(p.x,p.z)-.18
    const inside=level=>f(u*(1-.29/w),level,v*(1-.29/d))
    ring.push([f(u*1.16,b,v*1.24),f(u,above,v),inside(above),inside(y-.59)])
  }
  for(let i=0;i<n;i++)corner((i/n-.5)*w,-d*.5)
  for(let i=0;i<m;i++)corner(w*.5,(i/m-.5)*d)
  for(let i=0;i<n;i++)corner((.5-i/n)*w,d*.5)
  for(let i=0;i<m;i++)corner(-w*.5,(.5-i/m)*d)
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    solid.face(a[0],a[1],b[1],b[0],0x998778,.92+.13*rnd())
    solid.face(a[1],a[2],b[2],b[1],0xb6a48f,.88+.2*rnd())
    solid.face(a[2],a[3],b[3],b[2],0x605045)
    solid.face(a[3],f(0,y-.6),b[3],null,0x524337)
    const exposed=a[1].y-a[0].y
    const stages=2+floor(2*rnd())
    for(let j=0;j<stages;j++){
      const p=a[0].clone().lerp(a[1],.18+.72*j/stages+.12*rnd())
      if(j===stages-1&&rnd()<.4)continue
      const r=.21+.2*rnd()
      solid.stone(p.x,p.y,p.z,r,.88*exposed/stages,r*.89,angle+.85*rnd(),
        granite[floor(6*rnd())],6)
    }
  }
}

// Thin rusting bedstead including the sag between its rails. These small
// parts and the overhead lintel are deliberately outside tyre support.
function bedstead({detail,ground},x,z,angle){
  const f=frame(x,z,angle)
  let y=ground(x,z)
  for(const u of [-.52,.52])for(const v of [-.96,.96]){
    const p=f(u,0,v)
    y=max(y,ground(p.x,p.z)-.14)
  }
  for(const u of [-.52,.52]){
    detail.rod(f(u,y+.28,-.96),f(u,y+.28,.96),.021,oxide)
    for(const v of [-.96,.96]){
      const p=f(u,0,v)
      detail.rod(f(u,ground(p.x,p.z)-.08,v),f(u,y+(v<0?.83:.62),v),.019,oxide,6)
    }
  }
  for(const v of [-.96,.96]){
    const h=v<0?.81:.61
    for(const a of [.28,h])detail.rod(f(-.52,y+a,v),f(.52,y+a,v),.017,oxide,6)
    for(let i=-3;i<=3;i++){
      const u=i*.13
      detail.rod(f(u,y+.28,v),f(u,y+h,v),.008,oxide)
    }
  }
  for(let i=0;i<10;i++){
    const v=.17*i-.83
    const mid=f(.08,y+.18+.045*cos(i),v+.03)
    detail.rod(f(-.52,y+.28,v),mid,.006,oxide)
    detail.rod(mid,f(.52,y+.28,v),.006,oxide)
  }
}

function doorway(site,f){
  const {solid,detail,ground}=site
  const p=f(0,0),base=ground(p.x,p.z)
  const high=base+1.97
  // The wind-scoured jambs lean together, with one remaining lintel.
  for(const side of [-1,1]){
    const u=side*.527
    const top=f(u-.162,high+.01*side,-.044)
    solid.rod(f(u,base-.24,.014),top,.093,timber,4,.079)
    detail.rod(f(u+.023,base+.58,.058),f(u-.144,high-.06,.019),.011,0x504334)
    detail.rod(f(u-.116,high-.42,-.031),f(u*.36-.154,high,-.066),.044,timber)
  }
  detail.rod(f(-.785,high-.035,-.052),f(.509,high+.036,-.052),.089,0x645848)
}

function yaquitepec(site){
  const {ground,solid,rnd}=site
  const f=frame(0,0,.39)
  doorway(site,f)
  adobe(site,f,-3.45,0,2.91,0,.57,[.17,.26,.18,.52,.44,.69,1.14,.91])
  adobe(site,f,.55,0,2.74,0,.56,[1.18,.85,.82,.44,.25,.38,.16])
  adobe(site,f,-3.4,0,3.2,-PI/2,.46,[.21,.16,.23,.37,.59,.42,.19])
  adobe(site,f,.23,-3.52,3.6,0,.56,[.21,.35,.42,.19,.14,.32,.34])
  for(const [x,z,h,tip] of [[-3.25,-.32,1.29,.14],[-1.83,-3.13,1.94,-.24],
    [.71,-3.44,1.57,-.17],[2.41,-2.47,1.02,.1],[2.72,.02,.87,-.31]]){
    const p=f(x,0,z),y=ground(p.x,p.z)
    solid.rod(f(x,y-.19,z),f(x+tip,y+h,z-.11),.06,timber,4,.044)
  }
  for(let i=0;i<85;i++){
    const u=(.97+2.86*rnd())*(i%2?1:-1)
    const p=f(u,0,(rnd()-.4)*1.85)
    const r=.045+.35*rnd()**2
    solid.stone(p.x,ground(p.x,p.z)+r*.06,p.z,r,r*(.42+.64*rnd()),r*.81,
      rnd()*PI,granite[i%6],5)
  }
  bedstead(site,1.8,-.99,.47)
  cistern(site,-6.5,4.4,-.19,2.18,1.62,1.12)
  cistern(site,-4.3,6.1,-.1,1.49,2.05,.79)
  // Narrow, sloping stone channel at the catchment.
  const a=frame(-6.5,4.4,-.19),h=ground(-6.5,4.4)+1.12
  for(const u of [-.17,.17])solid.rod(a(u,h-.05,-.74),a(u,h+.21,-2.11),.09,0xa7947e)
  solid.rod(a(0,h-.13,-.74),a(0,h+.11,-2.11),.146,0x8a7860)
  for(let i=0;i<5;i++){
    const v=-.97-i*.255,p=a(0,h,v),bottom=ground(p.x,p.z)-.15
    const rise=h-.07+i*.046-bottom
    solid.block(a,0,bottom+.5*rise,v,.36,rise,.28,0x796654)
    for(let j=0;j<3;j++){
      const r=.44-.058*j
      solid.stone(p.x,bottom+rise*(.27+.29*j),p.z,r*1.52,rise*.51,r,.15*rnd(),granite[j+i%3])
    }
  }
  barrel(site,-8.33,5.11,.79,-.08)
  barrel(site,-8.79,5.59,.81,-.12)
  barrel(site,3.78,2.67,.45,.29)
  agave(site,4.1,1.41,.89)
  agave(site,-4,.87,.71)
  agave(site,-9.67,1.18,.97,true)
  for(const [x,z,r] of [[-5.1,-3.2,1.55],[-5.9,-2.2,1.13],[-5.73,-3.58,.7],
    [5.12,-4.3,1.38],[3.9,-4.34,1.83],[6,-5.16,.86],[5.96,2.44,.73]]){
    solid.stone(x,ground(x,z)+r*.053,z,1.23*r,r*.93,r*.88,PI*rnd(),granite[floor(rnd()*6)],9)
  }
}

const sites=[
  {name:'Box Canyon',x:2036.84,z:-3102.04,radius:240,build:boxCanyon},
  {name:'Yaquitepec',x:7336,z:-1571,radius:265,build:yaquitepec},
  {name:'Marshal South trailhead',x:6993.5,z:-1828.4,radius:150,build:trailhead}
]

function build(site,heightAt,grain){
  const {x,z,name}=site
  const rnd=randomFor(x,z,472)
  const group=new THREE.Group()
  group.position.set(x,0,z)
  group.name=name
  const ground=(u,v)=>heightAt(x+u,z+v)
  const solid=surfaces(group,grain,rnd),detail=surfaces(group,grain,rnd)
  site.build({group,ground,rnd,solid,detail})
  const geo=solid.finish(name+' masonry')
  detail.finish(name+' details')
  const top=geo?ledgeHeight({geo,x,z}):null
  function dispose(){
    group.removeFromParent()
    for(const mesh of group.children){
      mesh.geometry.dispose()
      if(mesh.material.map!==grain)mesh.material.map?.dispose()
      mesh.material.dispose()
    }
  }
  return {group,top,dispose}
}

// A terrain revision may replace the regional fallback beneath a site.
// Re-seat every component and rebuild the matching support query together.
export function historySites(scene,heightAt){
  const visible=new Map()
  function update(x,z,changed=false){
    for(const site of sites){
      const nearby=(site.x-x)**2+(site.z-z)**2 < site.radius**2
      if(visible.has(site)&&(!nearby||changed)){
        visible.get(site).dispose()
        visible.delete(site)
      }
      if(nearby&&!visible.has(site)){
        const model=build(site,heightAt,update.grain)
        visible.set(site,model)
        scene.add(model.group)
      }
    }
  }
  update.heightAt=(x,z)=>{
    if(!visible.size)return -Infinity
    let y=-Infinity
    for(const model of visible.values())if(model.top)y=max(y,model.top(x,z))
    return y
  }
  update.exclude=(x,z)=>abs(x-2036.84)<2.4&&abs(z+3102.04)<2.3 ||
    abs(x-6993.5)<2.3&&abs(z+1828.4)<1.45 ||
    abs(x-7336)<4.7&&abs(z+1572.3)<4.6 ||
    abs(x-7330)<3.6&&abs(z+1566)<2.9
  update.dispose=()=>{
    for(const model of visible.values())model.dispose()
    visible.clear()
  }
  return update
}
