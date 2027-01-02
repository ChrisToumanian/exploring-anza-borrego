import * as THREE from 'three'
import {alignment} from './carrizo-data.js'
import {freightCars,wreckFooting,weathering} from './carrizo-cars.js'

const {abs,hypot,max,min,round,ceil}=Math
const vec=(x,y,z)=>new THREE.Vector3(x,y,z)
const up=vec(0,1,0)
const add=(p,u,d)=>p.clone().addScaledVector(u,d)
const trestles=new Set([56462390,56462396,56462400,1104531056,56462353,56462356,56462362,56462366,56462369,56462372])
const portals=new Set([56462345,56462391,324110360,56462397,56462403,1104531055,56462379])
const redwood=0x804528,weathered=0x634330,rust=0x894e32,steel=0xa2967c

// One unit beam for all the structure. Keep +Y along the grain, +X along
// the chosen face. Each instance stores only its transform and linear colour.
function timbers(){
  const geometry=new THREE.BoxGeometry()
  const {position,uv}=geometry.attributes
  for(let i=0;i<uv.count;i++){
    const t=position.getY(i)
    uv.setXY(i,.5+position.getX(i)+position.getZ(i),.5+t)
  }
  const w=64,h=256,data=new Uint8Array(w*h*4)
  let n=122
  const next=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)
  for(let x=0;x<w;x++){
    const a=238-48*next()
    let tone=0
    for(let y=0;y<h;y++){
      const k=(x+w*y)*4
      tone=tone*.93+(next()-.5)*12
      const l=min(255,a+tone+22*next()-11)
      data.set([l,l,l,255],k)
    }
  }
  const map=new THREE.DataTexture(data,w,h)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.magFilter=THREE.LinearFilter
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  const wood=new THREE.MeshStandardMaterial({map,roughness:.91})
  const iron=new THREE.MeshStandardMaterial({roughness:.73,metalness:.22})
  const stone=new THREE.IcosahedronGeometry(.5,0)
  return {geometry,wood,iron,stone,dispose(){
    geometry.dispose()
    stone.dispose()
    map.dispose()
    this.patina?.map.dispose()
    this.patina?.dispose()
    wood.dispose()
    iron.dispose()
  }}
}

function batch(seed){
  const poses=[],rgb=[],color=new THREE.Color()
  function beam(a,b,w,d,tint,side,variation=.36){
    const y=b.clone().sub(a)
    const len=y.length()
    if(len<.001)return
    y.multiplyScalar(1/len)
    const x=side?side.clone():abs(y.y)>.98?vec(1,0,0):vec(y.z,0,-y.x)
    x.addScaledVector(y,-x.dot(y)).normalize()
    const z=x.clone().cross(y)
    x.multiplyScalar(w);y.multiplyScalar(len);z.multiplyScalar(d)
    poses.push(x.x,x.y,x.z,0,y.x,y.y,y.z,0,z.x,z.y,z.z,0,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,1)
    seed=Math.imul(seed,1664525)+1013904223>>>0
    color.setHex(tint).multiplyScalar(1+(seed/4294967296-.5)*variation)
    rgb.push(color.r,color.g,color.b)
  }
  function make(group,geometry,material,name){
    if(!rgb.length)return
    const mesh=new THREE.InstancedMesh(geometry,material,rgb.length/3)
    mesh.name=name
    mesh.instanceMatrix.array.set(poses)
    mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(rgb),3)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  return {beam,make}
}

function path([id,Y,end,points]){
  const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>vec(x,0,z)))
  const length=curve.getLength()
  function frame(at){
    const t=min(1,max(0,at/length))
    const p=curve.getPointAt(t)
    const tangent=curve.getTangentAt(t),right=vec(tangent.z,0,-tangent.x)
    p.y=Y+t*(end-Y)
    // run along, across and below rail head in metres
    function point(u=0,v=0,d=0){
      return vec(p.x+u*right.x+d*tangent.x,p.y-v,p.z+u*right.z+d*tangent.z)
    }
    return {p,tangent,right,point}
  }
  return {id,length,frame}
}

// Timber portals are closed scenic faces. There is no drive-through route
// or cut into the canyon. The failed portal north of the slide stays buried.
function mouth(frame,d,wood,metal){
  const {point:q,tangent:t,right:r}=frame
  if(d===0)return
  metal(q(0,.11,d*.65),q(0,-5.8,d*.65),4.25,.23,0x181411,r,0)
  for(let i=0;i<4;i++){
    const k=d*(.48-.36*i)
    for(const s of [-1,1])wood(q(s*2.18,.68,k),q(s*2.18,-5.76,k),.35,.29,weathered,r)
    wood(q(-2.54,-5.72,k),q(2.54,-5.72,k),.31,.4,redwood,t)
  }
  for(const s of [-1,1]){
    wood(q(2.05*s,-4.35,-.67*d),q(.92*s,-5.61,-.67*d),.21,.24,weathered,t)
    for(let i=0;i<15;i++)
      wood(q(s*2.34,-i*.346,-.62*d),q(s*3.93,-i*.346,d*1.16),.17,.34,weathered)
  }
  for(let i=0;i<3;i++)wood(q(-3.5,-5.98-.27*i),q(3.5,-5.98-.27*i),.22,.28,weathered,t)
}

// A bent is one transverse support. Rather than stamping a fixed rectangular
// tower, follow the bottom of each ravine independently at every post.
function bents(route,wood,heightAt,large){
  // Peaks in class-1 support returns below the class-17 deck. The deeper
  // middle bays are pitched at about 6.06 m, the outer bays at 4.55 m.
  const locations=[2.2,8,14.5,19,23.8,28.2,32.8,37.2,42,46.5,51,55.5,
    60.2,66.2,72.5,78.5,84.5,90.5,96.5,102.5,108.8,114.8,120.8,
    126.8,132.8,139,145,149.5,154,158.8,163,167.8,172.2,176.5,181.2,187.2,191.8]
  const count=large?locations.length-1:round(route.length/4.51)
  let previous
  for(let i=0;i<=count;i++){
    const f=route.frame(large?locations[i]:route.length*i/count),{point:q,p,tangent:t,right:r}=f
    const drop=u=>{
      const a=q(u)
      return p.y-heightAt(a.x,a.z)
    }
    const level=large?5.49:4.13
    const batter=v=>large?1.14+.252*v:1.72+.16*max(0,v-1)
    const corner=(s,v,back=.04)=>q(s*batter(v),v,back)
    function foot(h){
      let b=drop(h*1.71)
      for(let j=0;j<5;j++)b=.45*b+.55*drop(h*batter(b))
      return max(1,b)
    }
    const left=foot(-1),right=foot(1),low=max(left,right,drop(0))
    if(low<1.15){previous=null;continue}
    const cap=1.06
    wood(q(-2.06,cap),q(2.06,cap),.42,.34,redwood,t)
    for(const s of [-1,1]){
      const end=s<0?left:right
      wood(corner(s,cap),corner(s,end+.87),.34,.34,redwood,t)
      const u=(large?.245:.68)*s,h=drop(u)
      if(h>1)wood(q(u,cap),q(u,h+.59),.328,.323,redwood,t)
      if(large&&low>12){
        const w=s*.50,v=foot(w)+.8
        wood(q(w*batter(cap),cap),q(w*batter(v),v),.32,.32,weathered,t)
      }
      const base=corner(s,end)
      wood(add(base,up,-.85),add(base,up,.33),.71,.69,0x928070,r)
    }
    // Repeated stories with lateral bracing and through-sills. Darker wood
    // beneath caps separates the members at grazing angles.
    for(let j=0,v=cap;v<low-.65;j++,v+=level){
      const w=min(low+.4,v+level)
      const half=batter(w)+.205
      wood(q(-half,w),q(half,w),.388,.31,weathered,t)
      for(const s of [-1,1]){
        const a=corner(s,v,.223*s),b=corner(-s,w,.223*s)
        if(large&&j>1){
          wood(a,q(0,w,.223*s),.136,.248,redwood,t)
          wood(q(0,v,.223*s),corner(-s,w,.223*s),.136,.248,redwood,t)
        }else wood(a,b,.123,.228,redwood,t)
        if(!previous||v>min(s<0?previous.left:previous.right,s<0?left:right)-.22)continue
        const u=s*batter(v)
        wood(previous.q(u,v),q(u,v),.179,.224,weathered)
        const current=corner(s,v,.16),next=previous.q(s*batter(w),w,-.16)
        wood(current,next,.158,.197,redwood)
        if(large&&j>0)wood(corner(s,w),previous.q(s*batter(v),v),.16,.197,redwood)
      }
    }
    previous={q,left,right}
  }
}

function way(route,wood,metal,heightAt,near){
  const {id,length,frame}=route
  const large=id===56462390,bridge=trestles.has(id)
  if(bridge)bents(route,wood,heightAt,large)
  if(portals.has(id)){
    if(id===56462345||id===56462397||id===1104531055)mouth(frame(0),-1,wood,metal)
    if(id===56462391||id===324110360||id===56462403||id===56462379)mouth(frame(length),1,wood,metal)
  }
  const count=ceil(length/(near?2.2:5.85))
  let a=frame(0)
  for(let i=1;i<=count;i++){
    const b=frame(length*i/count)
    for(const s of [-1,1]){
      // 1,435 mm clear standard gauge, head width 70 mm.
      const u=.7525*s
      metal(a.point(u,.075,-.018),b.point(u,.075,.018),.07,.15,rust)
      if(near)metal(a.point(u,.012,-.02),b.point(u,.012,.02),.074,.026,steel)
      if(bridge){
        wood(a.point(u,.65,-.041),b.point(u,.65,.041),.59,.473,weathered)
        wood(a.point(s*1.44,.217,-.02),b.point(s*1.44,.217,.02),.18,.17,weathered)
      }
    }
    if(bridge){
      // Galvanized walks and cable rail. Two shoulders on the main deck.
      for(const side of large?[-1,1]:[-1]){
        const k=side*2.42
        metal(a.point(side*1.96,.259,-.012),b.point(side*1.96,.259,.012),.904,.084,0x908775)
        if(near||large){
          metal(a.point(k,.51),a.point(k,-.91),.052,.05,0x716452)
          for(const v of [-.82,-.318])metal(a.point(k,v),b.point(k,v),.026,.025,0x63574a)
        }
      }
      if(large&&i%14===0){
        wood(a.point(-1.32,.365),a.point(-2.94,.365),.33,.21,weathered)
        metal(a.point(-2.17,.213,-.91),a.point(-2.17,.213,.91),1.52,.11,0x796653)
      }
    }else{
      // A narrow ballast prism hides small differences between the fitted
      // track grade and the bare-earth surface along the steep outer edge.
      const fill=p=>p.y-heightAt(p.x,p.z)
      const depth=min(4.6,max(near?1.14:2.28,fill(a.p),fill(b.p))+.12)
      const center=a.point(0,depth*.5+.16,-.038),end=b.point(0,depth*.5+.16,.038)
      wood(center,end,2.877,depth,0x998469,undefined,.12)
    }
    a=b
  }
  if(near||bridge){
    const ties=round(length/(bridge?.406:.622))
    for(let i=0;i<ties;i++){
      const q=frame((i+.5)*length/ties)
      wood(q.point(bridge?-1.56:-1.328,.265),q.point(bridge?1.56:1.328,.265),
        bridge?.257:.223,bridge?.209:.211,i%7?weathered:0x8a644b,q.tangent,.55)
    }
  }
}

const reach=alignment.map(row=>{
  const coords=row.flatMap(segment=>segment[3]),xs=coords.map(p=>p[0]),zs=coords.map(p=>p[1])
  return [min(...xs),min(...zs),max(...xs),max(...zs)]
})
function span(group,row,materials,heightAt,near){
  const wood=batch(row[0][0]),iron=batch(row[0][0]+1)
  for(const segment of row)way(path(segment),wood.beam,iron.beam,heightAt,near)
  wood.make(group,materials.geometry,materials.wood,'Bents, sleepers and ballast')
  iron.make(group,materials.geometry,materials.iron,'Rails and catwalks')
  if(row[0][0]===1104531055){
    const cars=batch(575623)
    freightCars(cars.beam,heightAt)
    if(near)wreckFooting(group,materials.stone,materials.wood,heightAt)
    materials.patina??=weathering()
    cars.make(group,materials.geometry,materials.patina,'Fallen freight cars')
  }
}

// The track runs through a separate railway right of way. Keep all driving
// and camera limits on the park side. A rail deck never raises a tyre probe
// from the canyon floor, and there is no artificial road cut up to the cars.
export function carrizoRail(scene,heightAt){
  let materials
  const live=new Map()
  function release(id){
    const entry=live.get(id)
    if(!entry)return
    scene.remove(entry.group)
    for(const mesh of entry.group.children)mesh.dispose()
    live.delete(id)
  }
  return function update(x,z,changed=false){
    if(x<23300||x>28600||z<23900||z>30300){
      if(!materials)return
      for(const id of live.keys())release(id)
      materials.dispose()
      materials=null
      return
    }
    for(let i=0;i<alignment.length;i++){
      const [a,b,c,d]=reach[i],entry=live.get(i)
      const dist=hypot(max(0,a-x,x-c),max(0,b-z,z-d))
      const limit=i===0?1340:i===4?1080:840
      if(dist>limit+(entry?75:0)){
        release(i)
        continue
      }
      const near=dist<(i===0||i===4?584:354)+(entry?.near?45:0)
      if(entry&&entry.near===near&&(!changed||entry.anchors.every(
        ([u,v,y])=>abs(y-heightAt(u,v))<.031)))continue
      release(i)
      materials??=timbers()
      const group=new THREE.Group()
      group.name='Carrizo Gorge '+i
      span(group,alignment[i],materials,heightAt,near)
      scene.add(group)
      // Large spans can straddle a DEM page while approaching. Re-seat
      // their feet when the high-resolution surface reaches either end.
      const anchors=[[a,b],[c,d],[a,d],[c,b]].map(([u,v])=>[u,v,heightAt(u,v)])
      live.set(i,{group,near,anchors})
    }
    if(!live.size&&materials){materials.dispose();materials=null}
  }
}
