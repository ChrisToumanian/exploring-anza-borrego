import * as THREE from 'three'

// Local metres. X runs east, Z runs down the face towards the expressway.
const {min,max,abs,cos,sin,PI,hypot,floor}=Math
const tau=PI*2
const lime=[0xaaa293,0xb9b3a4,0x9e9789,0xc8c1b1,0xada899]
const silt=[0x696963,0x77746b,0x908b80,0x827e73,0x605e59,0x948e7e]
const chunk=[[1,-.59,.44],[.99,.22,.64],[.88,.39,.91],[.84,.79,1.03],[.62,.92,.96]]
const splinter=[[1,-.62,.57],[.71,.75,.96]]

// Broken lenses just below the crest. Every outer row continues below
// the surveyed surface, even where the relief dies out at a fracture.
const section=[
  [-1.62,-.61,0x858175],[-1.05,.16,0x938d81],[-.58,.42,0x9a9588],
  [-.22,.71,0xa49f91],[.03,.98,0xaea999],[.32,.95,0xaaa698],
  [.43,.71,0x938f83],[.48,.46,0x807e75],[.65,.32,0x6c6960],
  [.83,.21,0x817e73],[1.19,.12,0x928e84],[1.68,-.68,0x77736c]
]

export function reef({rand,rock,height,clear,vertex,tint,triangle,size}){
  const crest=height(7,3),fall=[]
  // Trace the first intersection from the south. Interrupt the bed at
  // drainage channels and saddles. Short exposures die away at both ends.
  for(const [row,dip,width] of [[1.24,.027,.61],[3.01,.036,.42]]){
    let run=[]
    function lay(){
      if(run.length<6){run=[];return}
      const start=size(),n=section.length
      for(let i=0;i<run.length;i++){
        const [x,z]=run[i],bed=.81+.14*sin(.99*x+row)+.06*sin(3.7*x)
        const edge=min(i,run.length-1-i)
        const span=width*(.76+.18*sin(x*.75)+.13*rand())
        const lip=.48*(.68+.32*width)*bed*(.91+.14*rand())
        const fracture=rand()<.092?.54:1
        for(let j=0;j<n;j++){
          const [offset,rise,color]=section[j]
          const v=z+offset*span
          const h=edge===0?-.23:rise*lip*min(1,edge*.52)*fracture
          tint.set(color)
          vertex(x,height(x,v)+h,v,(.87+.18*rand())*(fracture<1?.72:1))
          if(i&&j){
            const k=start+i*n+j
            triangle(k-n-1,k-n,k-1)
            triangle(k-1,k-n,k)
          }
        }
        if(i%3===1)fall.push([x,z+1.14*span])
      }
      run=[]
    }
    let stop=-58
    for(let x=-48;x<51;x+=.37){
      const ledge=crest-row-dip*x+.36*sin(.23*x+row)+.18*cos(.48*x)
      let z=74
      while(z>0&&height(x,z)<ledge)z-=.54
      if(z<=0||x<stop||!clear(x,z,2.4)){lay();continue}
      const h=height(x,z),lower=height(x,z+.54)
      z+=(h-ledge)*.54/max(.001,h-lower)
      if(run.length&&abs(z-run.at(-1)[1])>.72)lay()
      if(run.length>5&&(run.length>=14||rand()<.19)){lay();stop=x+.68+rand()*2.4;continue}
      run.push([x,z+.055*sin(x*4.7)])
    }
    lay()
  }

  // A partly exposed curved valve with a narrow hinge, radiating ribs,
  // an irregular scalloped rim and a hollow in the open examples.
  function valve(x,z,r){
    const n=16
    if(size()+n*4+1>32768||!clear(x,z,r*1.6))return
    const yaw=rand()*tau,a=cos(yaw),b=sin(yaw),k=rand()*tau
    const hollow=rand()>.43,begin=size(),ratio=.56+.28*rand()
    tint.set(lime[floor(rand()*lime.length)])
    const layers=hollow?[[-.25,1.13,.56],[.25,1,.96],[.28,.86,1.13],[.055,.52,.66]]:
      [[-.27,1.1,.59],[.118,.97,1.02],[.27,.63,.93],[.38,.33,1.02]]
    for(let j=0;j<layers.length;j++){
      const [rise,scale,shade]=layers[j]
      for(let i=0;i<n;i++){
        const t=tau*i/n,rib=i%2?.955:1.045
        const d=scale*r*rib*(1+.072*cos(3*t+k))
        const u=cos(t)*d,v=sin(t)*d*(1+.246*cos(t))*ratio
        const X=x+a*u-b*v,Z=z+b*u+a*v
        const top=r*(rise+.04*sin(3*t+k)+.086*cos(t)+(i%2?.018:-.018))
        vertex(X,height(X,Z)+top,Z,shade*(i%2?.81:1.05))
        if(j){
          const m=begin+(j-1)*n+i,q=begin+(j-1)*n+(i+1)%n
          triangle(m,m+n,q)
          triangle(q,m+n,q+n)
        }
      }
    }
    const pole=size()
    vertex(x,height(x,z)+r*(hollow?.027:.44),z,hollow?.6:1.07)
    for(let i=0;i<n;i++)triangle(pole,pole-n+(i+1)%n,pole-n+i)
  }
  // Concentrate visible whole shells and shell-rich blocks on the apron
  // and near the interpretive panels, separated by quiet sandy patches.
  for(let i=0;i<134;i++){
    const x=i<64?rand()*29-18:rand()*61-29
    const z=i<64?79+rand()*5:47+rand()*30
    if(z>79&&(abs(x+12.2)<2.5||abs(x-.37)<2.4||abs(x-10.61)<2.4))continue
    valve(x,z,.077+.094*rand())
    if(i<47)valve(x+.19,z+.08,.064+rand()*.044)
  }
  for(const [x,z] of fall){
    if(rand()>.54)continue
    const r=.23+rand()**2*.5
    rock(x,z+rand()*.68,r,.5+rand()*.28,.16+.32*rand(),rand()-.51,
      rand()<.28?lime:silt,chunk,8)
  }
  // Loose grey-brown fragments in short downslope trains, grading into
  // finer gravel at the toe. Five-sided flakes keep the whole hill batched.
  for(let i=0;i<350&&size()+11<=32768;i++){
    const u=(rand()-.53)*86,v=9+rand()*65
    const count=3+8*rand(),spread=.85+rand()*2.2
    for(let j=0;j<count;j++){
      const x=u+(rand()-.5)*spread,z=v+rand()*5.2
      const r=.081+rand()**2*(z>58?.158:.258)
      rock(x,z,r,.52+.42*rand(),r*(.39+.42*rand()),rand()*PI,
        rand()<.042?lime:silt,splinter,5)
    }
  }
}

// One small sheet covers the location board, protection notices and
// original interpretive illustrations. A blank white patch tints the
// remaining metal, timber and wire faces from vertex colours.
function exhibitSheet(){
  const image=document.createElement('canvas')
  image.width=image.height=1024
  const c=image.getContext('2d')
  const fill=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  fill(0,0,1024,1024,'#ffffff')
  const cream='#eee5ce',brown='#553728',ink='#292926'
  c.textAlign='center'
  c.textBaseline='middle'
  const text=(x,y,title,px,w,color)=>{
    c.fillStyle=color
    c.font='bold '+px+'px Arial,sans-serif'
    c.fillText(title,x,y,w)
  }
  fill(0,0,1024,252,brown)
  c.strokeStyle=cream
  c.lineWidth=7
  c.strokeRect(14,14,996,224)
  text(512,133,'SHELL REEF',128,916,cream)
  const cards=[
    ['AN INLAND SEA','Marine sediments','beneath the desert'],
    ['FOSSIL OYSTERS','Curved valves','and growth lines'],
    ['WIND & WATER','How erosion','reveals the reef'],
    ['LAYERS OF TIME','Shell beds among','layers of silt'],
    ['A CHANGING LAND','From seabed','to desert hills'],
    ['FRAGILE FOSSILS','Leave each shell','where it rests']
  ]
  for(let j=0;j<cards.length;j++){
    const x=j%3*340,y=258+floor(j/3)*184
    const [title,a,b]=cards[j]
    fill(x,y,336,176,cream)
    fill(x+6,y+7,324,26,ink)
    fill(x+6,y+36,324,2,ink)
    text(x+168,y+21,title,17,285,cream)
    text(x+88,y+83,a,15,143,ink)
    text(x+88,y+105,b,15,143,ink)
    for(let i=0;i<=138;i++){
      const s=i/138,u=x+176+i
      if(j===1||j===5){
        const t=(s-.5)*2,k=Math.sqrt(1-t*t)
        const ridge=sin((9+j)*t)+.34*cos(22*t)
        const top=y+99-42*k+ridge*4,h=92*k
        fill(u,top,1,h,'#c2baa9')
        for(let n=0;n<=5;n++)fill(u,top+h*n*.2,1,1.5,'#655f56')
      }else{
        const g=y+90+(j===0?5:15)*cos((6+j)*s)+3*sin(29*s+j)+s*8
        fill(u,g,1,y+150-g,'#c6bfaf')
        fill(u,g,1,2,ink)
        for(let n=1;n<=3;n++)fill(u,g+(y+150-g)*n*.26,1,2,'#817d73')
        if(j===0&&i%14<8)fill(u,y+78,1,1,ink)
      }
    }
  }
  fill(0,640,666,209,brown)
  c.strokeStyle=cream
  c.lineWidth=4
  c.strokeRect(10,650,646,189)
  text(333,707,'PROTECTED AREA',61,602,cream)
  text(333,785,'LEAVE FOSSILS IN PLACE',39,610,cream)
  const map=new THREE.CanvasTexture(image)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function reefDisplay(site,heightAt,pavement){
  const H=(x,z)=>heightAt(site.x+x,site.z+z)
  const boardX=-12.2,boardZ=82.5
  if(pavement(site.x+boardX,site.z+boardZ)>.01)return
  const pos=[],colors=[],uv=[],indices=[],spans=[]
  const tmp=new THREE.Vector3(),color=new THREE.Color()
  const Y=H(boardX,boardZ)+1.91
  const metal=0x756e61,wood=0x976f4d
  function box(x,y,z,w,h,d,tint,yaw=0,pitch=0,print=null){
    const rotation=new THREE.Euler(pitch,yaw,0,'YXZ')
    const face=(a,b,c,f,brightness,rect)=>{
      const [l,t,sw,sh]=rect??[930,911,1,1]
      const first=pos.length/3
      color.set(tint).multiplyScalar(brightness)
      if(rect)color.set(0xffffff)
      let n=0
      for(const i of [a,b,c,f]){
        tmp.set(w*(i&1?.5:-.5),h*(i&2?.5:-.5),d*(i&4?.5:-.5)).applyEuler(rotation)
        pos.push(x+tmp.x-boardX,y+tmp.y-Y,z+tmp.z-boardZ)
        colors.push(color.r,color.g,color.b)
        uv.push((l+(n===1||n===2?sw:0))/1024,1-(t+(n<2?sh:0))/1024)
        n++
      }
      indices.push(first,first+1,first+2,first,first+2,first+3)
    }
    face(4,5,7,6,1,print)
    face(1,0,2,3,.82)
    face(0,4,6,2,.86)
    face(5,1,3,7,.93)
    face(2,6,7,3,1.08)
    face(0,1,5,4,.65)
  }
  function span(x,z,u,v,lo,hi,r){
    const a=u-x,b=v-z
    spans.push({x,z,a,b,lo,hi,r,inv:1/(a*a+b*b||1)})
  }
  function post(x,z,y,w,paint){
    const g=H(x,z)-.24
    box(x,(y+g)/2,z,w,y-g,w,paint)
    box(x,y,z,w+.011,.025,w+.011,0xb6a287)
    span(x,z,x,z,y,y,w*.5+.09)
  }
  // The surveyed terrain has a clear apron between the foot of the
  // exposure and the expressway. Follow the apron and turn up each side.
  const corners=[[-51,49],[-46,67],[-31,77],[-17,79.8],[9,80.75],[26,78],[38,62],[44,43]]
  for(let j=1;j<corners.length;j++){
    const [a,b]=corners[j-1],[u,v]=corners[j]
    const n=Math.ceil(hypot(u-a,v-b)/3.46)
    let prev
    for(let i=0;i<=n;i++){
      const x=a+(u-a)*i/n,z=b+(v-b)*i/n,y=H(x,z)
      if(i||j===1)post(x,z,y+1.11,.127,i%3===0?0x72553c:wood)
      if(i===0||i===n)box(x,y+.96,z,.137,.09,.137,0xe1d5bb)
      if(prev){
        const [px,py,pz]=prev
        const w=hypot(px-x,pz-z),yaw=Math.atan2(x-px,z-pz)
        for(const rise of [.31,.64,.98]){
          const sag=.068
          for(const s of [-1,1]){
            const f=.5+s*.25,dh=(y-py)*.5+s*sag
            box(px+(x-px)*f,py+(y-py)*f+rise-sag/2,pz+(z-pz)*f,
              .018,.021,hypot(w/2,dh)+.009,0x79736a,yaw,-Math.atan2(dh,w/2))
          }
        }
        span(px,pz,x,z,py+.98,y+.98,.14)
      }
      prev=[x,y,z]
    }
  }
  // A pair of large posts and a faced, bolted timber location sign.
  const angle=.212
  for(const s of [-1,1]){
    post(boardX+s*1.057,boardZ-s*.226-.083,Y+.19,.161,0x78543c)
    for(const d of [-.23,.23])box(boardX+s*1.057,Y+d,boardZ-s*.226+.064,.049,.045,.046,metal,angle)
  }
  box(boardX,Y,boardZ,3.22,.792,.123,wood,angle,0,[3,3,1018,245])
  box(boardX,Y+.416,boardZ,3.27,.062,.151,0x745139,angle)
  for(const [x,z,yaw] of [[-23,79.16,.08],[14.16,80.0,-.11]]){
    const y=H(x,z)
    post(x,z,y+1.46,.103,wood)
    box(x,y+1.271,z+.08,1.435,.46,.065,wood,yaw,0,[2,642,662,205])
  }
  // Inclined enamel panels on narrow steel legs. Their names and
  // illustrations are independent of the park's actual interpretive text.
  const steel=0x47484a,pitch=-.39
  for(let group=0;group<2;group++)for(let i=0;i<3;i++){
    const yaw=group?-.48:-.19
    const x=(group?10.61:.37)+(i-1)*1.52*cos(yaw)
    const z=(group?82.75:83.05)-(i-1)*1.52*sin(yaw)
    const y=H(x,z)+1.17
    for(const s of [-1,1]){
      const a=x+s*.479*cos(yaw)-.12*sin(yaw),b=z-s*.479*sin(yaw)-.12*cos(yaw)
      post(a,b,y+.016,.074,steel)
      box(a,y,b,.102,.48,.104,steel,yaw,pitch)
      box(a,H(a,b)+.019,b,.258,.119,.258,0xb0a896)
    }
    box(x,y,z,1.342,.724,.103,0x313233,yaw,pitch)
    box(x+.061*cos(pitch)*sin(yaw),y-.061*sin(pitch),z+.061*cos(pitch)*cos(yaw),
      1.259,.644,.024,steel,yaw,pitch,[i*340+2,260+184*group,332,172])
    span(x-.67*cos(yaw),z+.67*sin(yaw),x+.67*cos(yaw),z-.67*sin(yaw),y+.35,y+.35,.24)
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:exhibitSheet(),vertexColors:true,roughness:.81}))
  mesh.name='Shell Reef viewing area'
  mesh.position.set(boardX,Y,boardZ)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.userData.contact=(X,Z)=>{
    const x=X-site.x,z=Z-site.z
    if(z<42||z>84||x< -52||x>45)return -Infinity
    let h=-Infinity
    for(const q of spans){
      const a=x-q.x,b=z-q.z
      if(abs(a)>abs(q.a)+q.r||abs(b)>abs(q.b)+q.r)continue
      const t=min(1,max(0,(q.a*a+q.b*b)*q.inv))
      if((a-q.a*t)**2+(b-q.b*t)**2<=q.r*q.r)h=max(h,q.lo+(q.hi-q.lo)*t)
    }
    return h
  }
  return mesh
}
