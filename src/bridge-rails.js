import * as T from 'three'
import bridges from './bridges.json' with {type:'json'}
import highways from './highways.json' with {type:'json'}
import {underpasses} from './underpasses.js'
import {halfDeck} from './openings.js'

// Caltrans-style concrete parapets, nested thrie-beam transitions and
// in-line terminals. Only the deck alignments are mapped. See docs/grades.md.
const {abs,max,min,hypot,ceil,floor}=Math
const spacing=1.905,approach=10*spacing
const spans=bridges.map(({way,route,segment,a:[x,z],b:[u,v]})=>{
  const len=hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len
  const path=highways[route].points
  // Track the adjacent road, even where the approach changes bearing.
  function slope(start,step){
    const [a,b]=path[start]
    let j=start
    do{
      j+=step
      const sx=path[j][0]-a,sz=path[j][1]-b,d=sx*dx+sz*dz
      if(abs(d)>=approach||!path[j+step])return (sz*dx-sx*dz)/d
    }while(true)
  }
  const before=slope(segment,-1),after=slope(segment+1,1)
  const drift=s=>s<0?s*before:s>len?(s-len)*after:0
  return {way,x,z,len,dx,dz,drift,width:route===0?4.78:5.16}
})

// One indexed mesh per visible span. Keep positions in the local deck
// frame, with X running along the bridge and Z pointing across the road.
function build(span,heightAt,detail){
  const {x,z,len,dx,dz,width,drift}=span
  const vertices=[],rgb=[],solid=[],steel=[],tint=new T.Color()
  let mirrored=false
  function face(color,points,metal=false){
    const i=vertices.length/3,indices=metal?steel:solid
    tint.setHex(color)
    for(const p of points){
      vertices.push(...p)
      rgb.push(tint.r,tint.g,tint.b)
    }
    for(let j=2;j<points.length;j++){
      if(mirrored)indices.push(i,i+j,i+j-1)
      else indices.push(i,i+j-1,i+j)
    }
  }
  function strip(a,b,colors,metal=false){
    for(let j=0;j+1<a.length;j++)
      face(colors[j%colors.length],[a[j],b[j],b[j+1],a[j+1]],metal)
  }
  function box(at,color,s,h,d,w,r,t,metal=false){
    const ring=k=>[at(s-w/2,h-r/2,k),at(s+w/2,h-r/2,k),at(s+w/2,h+r/2,k),at(s-w/2,h+r/2,k)]
    const a=ring(d-t/2),b=ring(d+t/2)
    for(let j=0;j<4;j++)face(color,[a[j],b[j],b[(j+1)%4],a[(j+1)%4]],metal)
    face(color,a,metal)
    face(color,b.reverse(),metal)
  }
  function station(s,side){
    const lateral=side*width+drift(s)
    const y=heightAt(x+s*dx-lateral*dz,z+s*dz+lateral*dx)
    return (along,h,d)=>[s+along,y+h,lateral+d*side]
  }

  const wall=detail?[
    [-.045,-.28],[-.045,.085],[.035,.228],[.114,.874],
    [.147,.914],[.341,.914],[.372,.883],[.435,-.32]
  ]:[[-.045,-.35],[.12,.914],[.36,.914],[.44,-.35]]
  function parapet(side){
    const finish=detail?[0x81786c,0xa9a193,0xbcb4a5,0xccc6b8,0xd0cabc,0xb9b4a8,0x928b7f]:
      [0xb9b1a1,0xcec8bc,0x948c7f]
    const section=s=>{
      const at=station(s,side)
      return wall.map(([d,h])=>at(0,h,d))
    }
    const pieces=ceil(len/(detail?5.7:9))
    let a=section(0)
    // Triangulate from the rear foot, clear of the concave toe.
    face(0xa19a90,[a.at(-1),...a.slice(0,-1)])
    for(let j=1;j<=pieces;j++){
      const s=j*len/pieces,b=section(s)
      if(detail&&j<pieces){
        const stop=section(s-.023)
        strip(a,stop,finish)
        strip(stop,b,[0x645f56])
        if(j%2){
          const at=station(s-.26,side)
          box(at,0x625f57,0,.71,.081,.17,.102,.04)
          box(at,side<0&&width>5?0xffbf43:0xece7d7,0,.71,.056,.133,.063,.018)
        }
      }else strip(a,b,finish)
      a=b
    }
    face(0xa19a90,a.reverse())
  }

  function terminal(at,dir){
    box(at,0x898e8a,-dir*.19,.59,.137,.48,.38,.29,true)
    const head=s=>[at(s,.24,-.06),at(s,.24,.32),at(s,.86,.32),at(s,.86,-.06)]
    const a=head(0),b=head(dir*.112)
    face(0x555653,a)
    strip([...a,a[0]],[...b,b[0]],[0x555653])
    // The dark diagonal bands descend toward the open travel lane.
    // Adjacent polygons form a single plane at every viewing distance.
    const lo=[.24,.29,.365,.465,.54,.64,.715,.86]
    const hi=lo.map((h,i)=>i===0||i===7?h:h+.11)
    strip(lo.map(h=>at(dir*.112,h,-.06)),hi.map(h=>at(dir*.112,h,.32)),[0xffbd35,0x262625])
  }
  function rail(side,dir){
    const anchor=dir<0?0:len
    const post=d=>station(anchor+dir*d,side)
    const profile=d=>{
      const at=post(d)
      // Reduce three corrugations at the bridge attachment to two in
      // the normal W-beam. Fold depth and vertical span change together.
      const extra=max(0,min(1,2-d/(2*spacing)))
      if(!detail)return [at(0,.79,0),at(0,.476-extra*.19,0)]
      return Array.from({length:19},(_,i)=>{
        const t=i/18,two=Math.cos(4*Math.PI*t),three=Math.cos(6*Math.PI*t)
        return at(0,.787+.026*extra-t*(.312+.194*extra),.041*(1+two+(three-two)*extra))
      })
    }
    if(detail){
      const base=post(0)
      box(base,0x777e80,dir*.055,.556,.024,.26,.526,.06,true)
      for(const h of [.366,.744])for(const s of [-.023,.139])
        box(base,0x45474a,dir*s,h,-.012,.036,.036,.018,true)
    }
    const zinc=detail?[0xa2a7a9,0xb0b5b4,0x9fa7aa]:[0xa4abae]
    let previous=profile(0)
    for(let j=1;j<=14;j++){
      const d=spacing*(j<=8?j*.5:j-4)
      const at=post(d)
      if(detail||j%2===0){
        const next=profile(d)
        strip(previous,next,zinc,true)
        previous=next
      }
      if(detail){
        // Recessed steel web, flanges, timber block-out and bolt head.
        box(at,0x686a65,0,.269,.367,.014,1,.143,true)
        for(const off of [.29,.44])box(at,0x8b8e89,0,.269,off,.125,1,.015,true)
        box(at,0x87735c,0,.584,.18,.139,.355,.208)
        box(at,0x656967,0,.634,.038,.037,.037,.10,true)
      }else box(at,0x85857e,0,.26,.11,.132,1,.24)
    }
    terminal(post(approach),dir)
  }
  for(const side of [-1,1]){
    // Reflecting across the centreline also reverses winding. Three uses
    // these normals for the shadow offset before two-sided illumination.
    mirrored=side>0
    parapet(side)
    for(const dir of [-1,1])rail(side,dir)
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  mesh.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  mesh.setIndex(solid.concat(steel))
  mesh.addGroup(0,solid.length,0)
  mesh.addGroup(solid.length,steel.length,1)
  mesh.computeVertexNormals()
  return mesh
}

export function bridgeRails(scene,heightAt,pavementAt){
  const openings=pavementAt&&underpasses(scene,heightAt,pavementAt)
  const material=(roughness,metalness)=>new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness,metalness
  })
  const finishes=[material(.87,.02),material(.48,.48)]
  const active=new Map()
  let lastX=Infinity,lastZ=Infinity
  function update(x,z,dirty=false){
    if(!dirty&&(x-lastX)**2+(z-lastZ)**2<24**2)return
    lastX=x;lastZ=z
    for(const span of spans){
      const a=x-span.x,b=z-span.z,s=a*span.dx+b*span.dz
      const dist2=(a*span.dz-b*span.dx)**2+max(0,-s,s-span.len)**2
      let mesh=active.get(span)
      if(dist2>(mesh?565:520)**2){
        if(mesh){
          scene.remove(mesh)
          mesh.geometry.dispose()
          active.delete(span)
          openings?.hide(span.way)
        }
        continue
      }
      const detail=dist2<(mesh?.userData.detail?177:145)**2
      if(mesh&&!dirty&&mesh.userData.detail===detail)continue
      const geometry=build(span,openings?.upperAt??heightAt,detail)
      openings?.show(span.way)
      if(mesh){
        mesh.geometry.dispose()
        mesh.geometry=geometry
      }else{
        mesh=new T.Mesh(geometry,finishes)
        mesh.name='Bridge '+span.way
        mesh.position.set(span.x,0,span.z)
        mesh.rotation.y=-Math.atan2(span.dz,span.dx)
        mesh.castShadow=mesh.receiveShadow=true
        active.set(span,mesh)
        scene.add(mesh)
      }
      mesh.userData.detail=detail
    }
  }
  // Collision must also work during travel, before the destination is drawn.
  // Keep a spatial index of the static plan, independent of the visible set.
  const bins=new Map()
  const key=(x,z)=>floor(x/128)*8192+floor(z/128)
  for(const span of spans){
    const x1=span.x+span.dx*span.len,z1=span.z+span.dz*span.len
    for(let x=floor((min(span.x,x1)-30)/128);x<=floor((max(span.x,x1)+30)/128);x++)
      for(let z=floor((min(span.z,z1)-30)/128);z<=floor((max(span.z,z1)+30)/128);z++){
        const id=key(x*128,z*128)
        if(!bins.has(id))bins.set(id,[])
        bins.get(id).push(span)
      }
  }
  update.heightAt=(x,z)=>{
    const bucket=bins.get(key(x,z))
    if(!bucket)return -Infinity
    for(const span of bucket){
      const a=x-span.x,b=z-span.z,s=a*span.dx+b*span.dz
      if(s< -approach-.12||s>span.len+approach+.12)continue
      const lateral=b*span.dx-a*span.dz
      const d=abs(lateral-span.drift(s))-span.width
      const deck=openings?.byWay.get(span.way)
      if(deck&&s>=0&&s<=span.len&&abs(lateral)<=halfDeck){
        return openings.contact(deck,s,lateral,x,z,d>=-.055&&d<=.45)
      }
      if(d<-.055||d>.45)continue
      return heightAt(x,z)+(s<0||s>span.len ? .79 : .914)
    }
    return -Infinity
  }
  if(openings){
    update.attach=openings.attach
    update.arrival=openings.arrival
    update.pavement=openings.pavement
    update.wallDistance=openings.wallDistance
  }
  return update
}
