import * as THREE from 'three'
import {meadows} from './meadows-data.js'
import {supplemental,additionalFigure} from './meadows-additions.js'
import {mammal} from './meadows-mammals.js'
import {figure} from './meadows-figures.js'
import {bird} from './meadows-birds.js'
import {coils,hump,serpent} from './serpent.js'
import {obstacles} from './ocotillo-landmarks.js'

const people=new Set(['padre','dog','miner','mule','jeep','head','scorpion','grasshopper','farmworker','rider'])
const reptiles=new Set(['windgod','spinosaurus','velociraptor','carnotaurus','allosaurus','utahraptor','tyrannosaurus'])
const {min,max,sin,cos,hypot}=Math
const artworks=[...meadows,...supplemental]
function cast(tag,id,i){
  if(id>=48)return additionalFigure(tag,id,i)
  if(tag==='dragon')return serpent()
  return (people.has(tag)?figure:reptiles.has(tag)?bird:mammal)(tag,id,i)
}

// Tileable pits, mill scale and patchy runoff. Generated only when a stop
// first enters range. The same material serves every location.
function patina(){
  const size=256, data=new Uint8Array(size*size*4)
  let seed=91831
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)
  const field=new Float32Array(size*size)
  function layer(w,h,gain){
    const samples=Float32Array.from({length:w*h},random)
    const get=(x,y)=>samples[(x%w)+w*(y%h)]
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=x*w/size,v=y*h/size,i=u|0,j=v|0,s=u-i,t=v-j
      field[y*size+x]+=gain*((1-t)*((1-s)*get(i,j)+s*get(i+1,j))+t*((1-s)*get(i,j+1)+s*get(i+1,j+1)))
    }
  }
  layer(6,6,.54)
  layer(19,18,.41)
  layer(83,10,.26)
  layer(72,72,.38)
  for(let j=0;j<field.length;j++){
    const f=field[j]+random()*.39
    const value=min(255,max(47,201+163*f-(f<-.343?54:0)))
    data.set([value,min(255,value*(1-.187*f)),min(255,value*(1-.314*f)),255],4*j)
  }
  const t=new THREE.DataTexture(data,size,size)
  t.wrapS=t.wrapT=THREE.RepeatWrapping
  t.minFilter=THREE.LinearMipmapLinearFilter
  t.magFilter=THREE.LinearFilter
  t.generateMipmaps=t.needsUpdate=true
  return new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
    roughness:.77,metalness:.26,map:t,bumpMap:t,bumpScale:.013})
}

// Flatten all the sheets in a tableau into one opaque draw. Vertices stay in
// site-local metres, including the grain coordinates, so seams survive at 34km.
export function sculpture(stop,ground,material){
  const {id,x,z,pieces,offsets}=stop
  const p=[],n=[],rgb=[],uv=[],indices=[]
  const normalMatrix=new THREE.Matrix3(),pt=new THREE.Vector3(),normal=new THREE.Vector3()
  const blockers=obstacles(x,z)
  function post(dx,dz,w,d,angle,h){
    const y=ground(x+dx,z+dz)
    blockers.add({x:x+dx,z:z+dz},w,d,angle,y-.25,y+h)
  }
  function place(rig,dx,dz,heading,tag){
    const lift=ground(x+dx,z+dz)-.045
    const group=new THREE.Group()
    group.add(rig)
    group.rotation.y=-heading
    group.position.set(dx,lift,dz)
    group.updateMatrixWorld(true)
    const box=new THREE.Box3()
    group.traverse(node=>{
      if(!node.isMesh)return
      const geo=node.geometry,{position,normal:vn,color}=geo.attributes
      const base=p.length/3,c=node.material.color
      normalMatrix.getNormalMatrix(node.matrixWorld)
      for(let j=0;j<position.count;j++){
        pt.fromBufferAttribute(position,j).applyMatrix4(node.matrixWorld)
        normal.fromBufferAttribute(vn,j).applyNormalMatrix(normalMatrix)
        const {x:a,y:level,z:f}=pt
        const y=level-lift
        if(y<1.75)box.expandByPoint(pt)
        const cloud=sin(a*4.7+f*2.4+sin(level*8))*cos(f*4.3-level*2.1)
        const streak=sin(a*32+f*24+cos(2*level+f))
        const v=(1+.137*cloud+.062*streak)*(.72+.28*min(1,max(0,y*1.7)))
        p.push(a,level,f)
        n.push(normal.x,normal.y,normal.z)
        uv.push((a+.71*f)*.61,(level+.42*f-.3*a)*.45)
        // Keep the iron close to weathered umber in the warm sunset light.
        const r=c.r*(color?.getX(j)??1),g=c.g*(color?.getY(j)??1),b=c.b*(color?.getZ(j)??1)
        if(id<48)rgb.push(r*.39*v,(g*.71+r*.079)*v*(1+.07*cloud),(b*.81+r*.079)*v)
        else rgb.push(r*v,g*v,b*v)
      }
      if(geo.index)for(const idx of geo.index.array)indices.push(idx+base)
      else for(let j=0;j<position.count;j++)indices.push(j+base)
      geo.dispose()
      node.material.dispose()
    })
    if(tag==='coil')return
    if(tag==='gate'){
      for(const s of [-5.15,5.15])post(dx+s*cos(heading),dz+s*sin(heading),.22,.22,heading,4.65)
      return
    }
    if(tag==='dragon')return post(dx,dz,1.9,1.85,heading,4.55)
    if(!box.isEmpty()){
      const size=box.getSize(new THREE.Vector3()),mid=box.getCenter(new THREE.Vector3())
      post(mid.x,mid.z,min(2.5,size.x*.68),min(2.5,size.z*.68),0,size.y)
    }
  }
  pieces.forEach((tag,i)=>place(cast(tag,id,i),...offsets[i],tag))
  if(id===11)for(const coil of coils){
    const [dx,dz,span,,r]=coil,h=-1.78
    place(hump(coil),dx,dz,h,'coil')
    for(const t of span?[-.5,.5]:[0])post(dx+span*t*sin(h),dz-span*t*cos(h),r*1.52,r*1.54,h,1.96)
  }
  const geo=new THREE.BufferGeometry()
  for(const [key,data,components] of [['position',p,3],['normal',n,3],['color',rgb,3],['uv',uv,2]]){
    geo.setAttribute(key,new THREE.Float32BufferAttribute(data,components))
  }
  geo.setIndex(indices)
  const mesh=new THREE.Mesh(geo,material)
  mesh.name='Sky Art '+id+' / '+stop.name
  mesh.position.set(x,0,z)
  mesh.castShadow=mesh.receiveShadow=true
  return {mesh,blockers,level:ground(x,z)}
}

export function skyArt(scene,ground){
  const active=new Map()
  let steel
  function update(x,z,changed=false){
    if(!active.size&&(x<5800||x>15400||z< -36000||z> -19400))return
    for(const s of artworks){
      const prev=active.get(s)
      const near=hypot(s.x-x,s.z-z)<(s.id===11?460:260)+(prev?36:0)
      if(prev&&(!near||changed&&Math.abs(prev.level-ground(s.x,s.z))>.014)){
        scene.remove(prev.mesh)
        prev.mesh.geometry.dispose()
        active.delete(s)
      }
      if(!near||active.has(s))continue
      steel??=patina()
      const item=sculpture(s,ground,steel)
      active.set(s,item)
      scene.add(item.mesh)
    }
  }
  update.heightAt=(x,z)=>{
    let h=-Infinity
    for(const [s,{blockers}] of active)if(Math.abs(x-s.x)<105&&Math.abs(z-s.z)<50)h=max(h,blockers.height(x,z))
    return h
  }
  update.exclude=(x,z)=>Number.isFinite(update.heightAt(x,z))
  update.distance=(x,y,z)=>{
    let d=Infinity
    for(const {blockers} of active.values())d=min(d,blockers.distance(x,y,z))
    return d
  }
  update.arrival=(x,z,h)=>{
    for(const {blockers} of active.values())[x,z]=blockers.arrival(x,z,h)
    return [x,z]
  }
  return update
}
