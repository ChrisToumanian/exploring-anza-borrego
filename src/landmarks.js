import * as THREE from 'three'
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js'

// A DEM stores one height per map position. Add a small three-dimensional
// sandstone formation with real undercuts where the survey cannot show them.
function sandstone(){
  const n=68
  const material=new THREE.MeshStandardMaterial({roughness:1,vertexColors:true})
  const field=new MarchingCubes(n,material,false,false,52000)
  field.isolation=0
  const {min,max,sin,cos}=Math
  const lobes=[[-.55,-.11,.02,.36,.57,.71],[-.21,-.08,.04,.38,.72,.78],
    [.17,.06,-.04,.28,.76,.67],[.44,-.16,.06,.29,.64,.70],[.68,-.22,-.11,.21,.49,.6]]
  const voids=[[-.61,.13,.56,.135,.145,.33],[-.38,-.06,.68,.084,.17,.26],
    [-.20,.19,.53,.136,.24,.53],[.06,.34,.49,.08,.105,.24],[.13,-.08,.52,.084,.188,.33],
    [.26,.18,.54,.072,.13,.26],[.46,-.055,.5,.115,.236,.45],[.64,.02,.4,.048,.07,.24],
    [-.14,-.31,.38,.058,.09,.34],[.15,.52,.39,.054,.078,.16]]
  function shape(x,y,z,parts){
    let value=10
    for(const [a,b,c,w,h,d] of parts){
      const r=((x-a)/w)**2+((y-b)/h)**2+((z-c)/d)**2
      value=min(value,r)
    }
    return value
  }
  for(let k=1;k<n-1;k++)for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
    const x=i*2/n-1, y=j*2/n-1, z=k*2/n-1
    const wave=.016*sin(14*x+5*z)+.024*cos(27*x-4*y)
    const a=shape(x,y+wave,z+wave,lobes)
    const b=shape(x+wave*.33,y,z+.06*sin(9*x+7*y),voids)
    field.field[i+n*(j+n*k)]=min(1-a,b-1)+.038*sin(31*y+6*z+7*x)+.023*sin(63*x+12*z)*cos(68*z-y)
  }
  field.update()
  const geo=new THREE.BufferGeometry()
  const count=field.geometry.drawRange.count
  for(const name of ['position','normal'])geo.setAttribute(name,new THREE.BufferAttribute(field.geometry.attributes[name].array.slice(0,count*3),3))
  field.geometry.dispose()
  const rgb=new Float32Array(count*3)
  const p=geo.attributes.position, normal=geo.attributes.normal
  for(let i=0;i<count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const inner=shape(x,y,z,lobes)
    const v=max(.09,min(1,inner))*(.84+.078*sin(47*y+6*x)+.08*cos(19*y-3*x))*(normal.getY(i)<0?.76:1)
    rgb.set([.61*v,.445*v,.285*v],3*i)
  }
  geo.setAttribute('color',new THREE.BufferAttribute(rgb,3))
  geo.scale(11,6,6)
  geo.normalizeNormals()
  const stone=new THREE.Mesh(geo,material)
  stone.rotation.y=-1.37
  stone.castShadow=stone.receiveShadow=true
  return stone
}

function marker(label,heading) {
  const group=new THREE.Group()
  const c=document.createElement('canvas')
  c.width=768;c.height=168
  const ctx=c.getContext('2d')
  ctx.fillStyle='#503726'
  ctx.fillRect(0,0,768,168)
  ctx.strokeStyle=ctx.fillStyle='#f2ddb4'
  ctx.lineWidth=5
  ctx.strokeRect(12,12,744,144)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='bold 76px Arial'
  ctx.fillText(label,384,87,694)
  const map=new THREE.CanvasTexture(c)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  const wood=new THREE.MeshStandardMaterial({color:0x775338,roughness:.86})
  const face=new THREE.MeshStandardMaterial({map,roughness:.91})
  const board=new THREE.Mesh(new THREE.BoxGeometry(2.05,.45,.072),[wood,wood,wood,wood,face,face])
  board.position.y=1.45
  group.add(board)
  for(const x of [-.68,.68]){
    const post=new THREE.Mesh(new THREE.BoxGeometry(.09,2.2,.095),wood)
    post.position.set(x,.52,-.085)
    group.add(post)
  }
  group.rotation.y=heading
  group.children.forEach(m=>m.castShadow=m.receiveShadow=true)
  return group
}

export function landmarks(scene,heightAt) {
  const places=[
    [32356,-893,-2.5,()=>marker('WIND CAVES',-2.5),210],
    [27838,17381,1.87,()=>marker('CARRIZO BADLANDS',1.87),210],
    [32924,-620,0,sandstone,1250],
  ]
  return (x,z)=>{
    for(const p of places){
      const [px,pz,,make,range]=p
      if(Math.hypot(x-px,z-pz)>range){if(p.mesh)p.mesh.visible=false; continue}
      if(!p.mesh){
        p.mesh=make()
        scene.add(p.mesh)
      }
      p.mesh.visible=true
      p.mesh.position.set(px,heightAt(px,pz),pz)
    }
  }
}
