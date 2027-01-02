import * as THREE from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {randomFor} from './flora.js'
import {ledgeHeight} from './ledge-height.js'

// Build only one locality at a time. Positions in the buffers are relative
// to its centre, so the bevels and mineral fragments retain mm precision.
const localities=[
  ['The Slot',23264,-21747,trailhead],
  ['Hawk Canyon',24038,-21651,hawk],
  ['Borrego Mountain Drop-Off',22416,-22175,drop],
  ['Calcite Mine',32814,-34748,mine],
  ['Vista del Malpaís',24850,-30484,rim]
]
const {cos,sin,abs,max,min,PI}=Math
const clay=[0xb88c70,0xb8937c,0x9f7054,0xc79870,0xb07f63]
const marl=[0xb9a493,0xa48d7a,0xb4a293,0x978371,0xc2ad99]

function sign(label,w,h,detail){
  const canvas=document.createElement('canvas')
  canvas.width=768
  canvas.height=Math.round(768*h/w)
  const ctx=canvas.getContext('2d'),b=canvas.height
  ctx.fillStyle='#563a27'
  ctx.fillRect(0,0,768,b)
  ctx.strokeStyle=ctx.fillStyle='#f5ebd5'
  ctx.lineWidth=6
  ctx.strokeRect(14,14,740,b-28)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='bold '+Math.round(min(112,b*.46))+'px Arial'
  ctx.fillText(label,384,b*(detail?.35:.52),670)
  if(detail){
    ctx.font='bold '+Math.round(min(58,b*.2))+'px Arial'
    ctx.fillText(detail,384,b*.73,665)
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  return new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map,roughness:.9}))
}

function landscape(site,heightAt,grain){
  const [name,x0,z0,make]=site
  const group=new THREE.Group()
  group.position.set(x0,0,z0)
  group.name=name
  const pieces=[],random=randomFor(x0,z0,71)
  const color=new THREE.Color()
  function push(g,x,y,z,tint,angle=0,scale=1){
    g.rotateY(angle).translate(x-x0,y,z-z0)
    const pos=g.getAttribute('position')
    const rgb=new THREE.BufferAttribute(new Float32Array(3*pos.count),3)
    color.set(tint)
    for(let i=0;i<pos.count;i++){
      const light=scale*(.91+.16*random())
      rgb.setXYZ(i,color.r*light,color.g*light,color.b*light)
    }
    g.setAttribute('color',rgb)
    pieces.push(g)
  }
  function box(x,y,z,a,b,c,tint,angle=0,tilt=0){
    const g=new THREE.BoxGeometry(a,b,c).rotateX(tilt)
    push(g,x,y,z,tint,angle)
  }
  function board(x,z,yaw,label,detail,w=2.1,h=.7){
    const y=heightAt(x,z)+1.48
    box(x,y,z,w+.04,h+.04,.08,0x61462d,yaw)
    for(const side of [-1,1]){
      const a=x+side*w*.31*cos(yaw),b=z-side*w*.31*sin(yaw)
      const bottom=heightAt(a,b)-.26
      box(a,(y+bottom)/2,b,.102,y-bottom,.102,0x8d6b4e,yaw)
    }
    const plate=sign(label,w,h,detail)
    plate.position.set(x-x0+.042*sin(yaw),y,z-z0+.042*cos(yaw))
    plate.rotation.y=yaw
    group.add(plate)
  }
  // Skew the six faces to preserve the rhombohedral appearance of the
  // calcite fragments. Mixed orientation avoids a vertical crystal garden.
  function shard(x,z,r){
    const g=new THREE.BoxGeometry(r*.9,r*.86,r*1.41)
    g.applyMatrix4(new THREE.Matrix4().makeShear(0,0,.29,.19,.15,0))
    g.rotateX(.75*random()-.46).rotateZ(.55*random())
    g.deleteAttribute('normal')
    g.computeVertexNormals()
    push(g,x,heightAt(x,z)+.04*r,z,random()<.42?0xdcd2af:0xe1ddd0,random()*1.2+.16,.68+.32*random())
  }
  // Each fallen plate fractures on an inclined plane. Embed its perimeter
  // into the surveyed slope so the low side cannot hang clear of the fan.
  function bed(x,z,rx,rz,rise,angle,palette=clay){
    const n=8,verts=[],uv=[],tri=[],colors=[],base=heightAt(x,z)
    const layers=[[-.7,.87,.38],[.14,1,.69],[.75,.78,.94],[1,.38,1]]
    const rock=new THREE.Color(palette[Math.floor(random()*palette.length)])
    const cut=.43+.53*random(),tilt=.64*(random()-.5),rake=.58*(random()-.5)
    const corners=Array.from({length:n},(_,i)=>{
      const th=(i+.37*(random()-.5))*2*PI/n,r=.71+random()*.46
      const a=rx*min(cut,cos(th)*r),b=rz*sin(th)*r
      const px=a*cos(angle)+b*sin(angle),pz=b*cos(angle)-a*sin(angle)
      return [px,pz,heightAt(x+px,z+pz)-base,.33*(random()-.5)]
    })
    for(let j=0;j<layers.length;j++){
      const [t,r,light]=layers[j]
      for(let i=0;i<n;i++){
        const [a,b,dh,chip]=corners[i]
        const scale=r*(.90+random()*.18),px=a*scale,pz=b*scale
        const y=base+scale*(dh*(1-.17*j)+tilt*a+rake*b)+(t+chip)*rise
        verts.push(x-x0+px,y,z-z0+pz)
        const l=light*(.79+.26*random())
        colors.push(rock.r*l,rock.g*l,rock.b*l)
        uv.push((px+.59*pz)*1.2,(y+.48*pz)*1.2)
        if(j){
          const k=(j-1)*n+i,q=(j-1)*n+(i+1)%n
          tri.push(k,k+n,q,k+n,q+n,q)
        }
      }
    }
    const last=(layers.length-1)*n
    for(let i=1;i<n-1;i++)tri.push(last,last+i+1,last+i)
    const g=new THREE.BufferGeometry()
    g.setIndex(tri)
    for(const [key,a,s] of [['position',verts,3],['uv',uv,2],['color',colors,3]])
      g.setAttribute(key,new THREE.Float32BufferAttribute(a,s))
    g.computeVertexNormals()
    pieces.push(g)
  }
  make({bed,board,box,shard,random,h:heightAt})
  if(!pieces.length)return {group,top:()=>-Infinity}
  const geo=mergeGeometries(pieces)
  for(const g of pieces)g.dispose()
  const material=new THREE.MeshStandardMaterial({vertexColors:true,map:grain,bumpMap:grain,bumpScale:.0035,roughness:.91})
  const mesh=new THREE.Mesh(geo,material)
  mesh.castShadow=mesh.receiveShadow=true
  group.add(mesh)
  return {group,top:ledgeHeight({geo,x:x0,z:z0})}
}

function trailhead({box,board,random,h}){
  // The walking route leaves a gravel pullout. Keep the two road throats
  // clear and mark the foot entrance rather than paving a road into the slot.
  const x=23281.8,z=-21741.1,y=h(x,z)
  box(x,y+.02,z,4.88,.34,3.8,0xa49482)
  box(x,y+1.31,z,4.05,2.58,2.88,0xc4a77d)
  for(const side of [-1,1]){
    box(x+side*1.24,y+2.84,z,3.76,.135,2.62,0x674c37,side*PI/2,.24)
    for(let i=-4;i<=4;i++)box(x+side*1.24,y+2.91,z+i*.41,.048,.039,2.64,0x927356,side*PI/2,.24)
    const door=z+.76*side
    box(x-2.042,y+1.18,door,.09,2.03,1.012,0x5e5645)
    box(x-2.10,y+1.19,door,.055,1.89,.87,0x665448)
    box(x-2.13,y+1.67,door,.029,.224,.196,0xc0c1ad)
    box(x-2.16,y+1.06,door-.32,.09,.073,.17,0x9b947f)
    box(x+.39,y+2.29,z+side*1.45,1.92,.36,.08,0x302e26)
    for(let j=0;j<4;j++)box(x+.39,y+2.13+j*.105,z+side*1.51,2,.044,.07,0x705941)
    box(x+1.36,y+2.84,z+.86*side,.21,1.33,.21,0x3e392e)
    box(x+1.36,y+3.54,z+.86*side,.31,.09,.31,0x372f23)
  }
  board(23259,-21749.7,.68,'THE SLOT','TRAILHEAD',2.08,.73)
  // Low wood bollards at the eroding edge of the lot and a sheltered kiosk.
  for(let i=0;i<18;i++){
    const a=23237+i*2.46,b=-21754.1+.75*sin(.45*i)
    if(abs(a-23258)<2.4)continue
    box(a,h(a,b)+.22,b,.159,.86+random()*.12,.159,0x815f42,.05*i)
  }
  const kx=23270.7,kz=-21751.6,s=h(kx,kz)
  for(const u of [-1,1]){
    box(kx+.91*u,s+1.11,kz,.16,2.68,.15,0x725237)
    box(kx,s+2.39,kz+.285*u,2.63,.099,.69,0x624530,0,.34*u)
  }
  box(kx,s+1.49,kz,2,1.36,.139,0x553b28)
  box(kx-.345,s+1.54,kz+.079,1.04,.938,.021,0xceb992)
  for(let i=0;i<7;i++)box(kx-.34+.13*sin(i*1.9),s+1.21+.107*i,kz+.099,.082,.14,.019,0xa28e68)
  for(let i=0;i<3;i++)box(kx+.56,s+1.22+i*.31,kz+.08,.483,.235,.02,i===2?0xd6a254:0xe0d3ae)
}

function hawk({bed,random,h}){
  // The west bank is continuous relief in the half-metre survey. Place
  // talus only below its steepest break, in small fans below the chutes.
  for(let z=-21686;z<-21609;z+=3.8+random()*7.8){
    let x=24020,fall=0
    for(let u=24015;u<24047;u+=.5){
      const d=h(u-1.5,z)-h(u+1.5,z)
      if(d>fall){fall=d;x=u}
    }
    if(fall<2.5)continue
    for(let j=0;j<22;j++){
      const spread=random()**1.6
      const a=x+6+spread*24,b=z+(5+spread*11)*(random()-.5)
      const radius=.07+random()**4*(1.47-spread)
      bed(a,b,radius*(.63+.36*random()),radius,radius*(.29+.28*random()),random()*3,clay)
    }
  }
}

function mine({bed,shard,random}){
  // Two short sections of the old workings visible as negative relief in
  // D24. Follow the sides of the cut, leaving the trench itself open.
  for(const [x,z,dx,dz,count] of [[32795,-34731,1,.9,16],[32810,-34802,.49,1,11]]){
    for(let i=0;i<count;i++){
      const a=x+i*dx,b=z+i*dz
      for(const sign of [-1,1]){
        const u=a+sign*dz*1.56,v=b-sign*dx*1.56
        bed(u,v,.47+random()*.52,.28+random()*.32,.130+random()*.41,-.76,marl)
        for(let k=0;k<6;k++)shard(u+random()-.67,v+random()-.44,.065+random()**2*.3)
      }
    }
  }
  // Tailings and loose chips at the turnout. The working is a shallow
  // excavation, with no invented shaft, headframe or mine machinery.
  for(let i=0;i<135;i++){
    const a=32831+random()*22,b=-34775-(a-32831)*.31-5*random()
    if(i%4===0)bed(a,b,.16+random()*.31,.15+random()*.29,.09+random()*.16,-.96,marl)
    else shard(a,b,.05+random()**4*.22)
  }
}

function drop({bed,board,random}){
  board(22338.2,-22151.4,-.61,'4 x 4 VEHICLES ONLY','ONE WAY',1.87,.81)
  // Rubble follows the two cut banks of the steep section. Leave more
  // than four metres clear across the surveyed route at every station.
  const path=[[22345.14,-22161.44],[22374.96,-22171.74],[22402.9,-22167.85],
    [22439.82,-22169.5],[22472.53,-22177.97],[22501.7,-22188]]
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z
    for(let j=0;j<43;j++){
      const t=random(),offset=(j%2?-1:1)*(3.55+random()**2*6.4)
      const r=.18+random()**3*min(1.16,.3*(abs(offset)-2.62))
      bed(x+t*dx,z+t*dz+offset,r*1.08,r*.63,r*.44,random()*.85-.4,marl)
    }
  }
}

function rim({bed,random,h}){
  // Coherent thin cap rock broken into short runs on the lee side. Seat
  // each block against the last break above a real drainage channel.
  for(let x=24825;x<24900;x+=1.15+random()*1.9){
    let z=-30474
    while(z<-30432&&h(x,z-2)-h(x,z+2)<2.4)z+=.5
    if(z>=-30432)continue
    const tilt=.21*random()-.13
    for(let k=0;k<3;k++){
      const space=.78*k
      bed(x,z+space,1.03+random(),.65+.51*random(),.22+.15*random(),tilt,marl)
    }
  }
  for(let i=0;i<72;i++){
    const x=24834+random()*32,z=-30487+random()*10
    if(abs(x-24848)<4)continue
    const r=.047+random()**4*.23
    bed(x,z,r*1.31,r,r*.39,random()*PI,marl)
  }
}

export function badlandsSites(scene,heightAt){
  let site=null,active
  function update(x,z,changed=false){
    const next=localities.find(([,a,b])=>abs(x-a)<390&&abs(z-b)<390)??null
    if(site===next&&(!changed||!site))return
    if(active){
      scene.remove(active.group)
      active.group.traverse(o=>{
        if(!o.isMesh)return
        o.geometry.dispose()
        if(o.material.map!==update.grain)o.material.map?.dispose()
        o.material.dispose()
      })
      active=null
    }
    site=next
    if(!site)return
    active=landscape(site,heightAt,update.grain)
    scene.add(active.group)
  }
  update.heightAt=(x,z)=>active?active.top(x,z):-Infinity
  update.rockAt=(x,z)=>site&&site[3]!==trailhead?active.top(x,z):-Infinity
  update.exclude=(x,z)=>x>23234&&x<23290&&z>-21758&&z<-21732
  // At the busy junction, keep a misplaced map click out of the vault
  // toilet building and put the wheels on its apron.
  update.arrival=(x,z)=>abs(x-23281.8)<3.45&&abs(z+21741.1)<3.65?[23277.8,z]:[x,z]
  return update
}
