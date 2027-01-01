import * as THREE from 'three'
import tracks from './roads.json' with {type:'json'}
import {randomFor,stoneGrain} from './flora.js'
import {ledgeHeight} from './ledge-height.js'

// World metre positions from OpenStreetMap. Positive Z points south.
// The viewing signs stand off the approach, outside the exposed beds.
const sites=[
  {name:'Pumpkin Patch',x:36809.1,z:-26350.1,sign:[-25,-44,Math.PI],build:concretions},
  {name:'Shell Reef',x:36874.2,z:-22681.2,sign:[-10,85,0],build:reef},
  {name:'Blowsand Hill',x:28670.5,z:-19393.4,sign:[2,105,.04],build:dune}
]
// Simplified OSM way 53763717 in site-local coordinates.
const patch=[[-91,-22],[-84,-5],[-23,36],[5,59],[77,19],[58,-38],[-27,-40],[-60,-34]]
const {sin,cos,abs,min,max,hypot,PI}=Math
const TAU=PI*2

function inPatch(x,z){
  let inside=false
  for(let i=0,j=patch.length-1;i<patch.length;j=i++){
    const [u,v]=patch[i],[a,b]=patch[j]
    if((v>z)!==(b>z)&&x<(a-u)*(z-v)/(b-v)+u)inside=!inside
  }
  return inside
}

function clearOfTrail(site,pavement){
  // The expressway and Pumpkin Patch trail are beyond the exposed beds.
  // Three separate tracked alignments run around and over Blowsand Hill.
  const segments=[]
  if(site.build===dune)for(const {name,points} of tracks){
    if(name!=='Blow Sand Hill')continue
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[c,d]=points[i]
      const dx=c-a,dz=d-b
      segments.push({x:a-site.x,z:b-site.z,dx,dz,inv:1/(dx*dx+dz*dz||1)})
    }
  }
  return (x,z,r)=>{
    if(pavement(x+site.x,z+site.z)>.01)return false
    for(const s of segments){
      const u=x-s.x,v=z-s.z,t=min(1,max(0,(u*s.dx+v*s.dz)*s.inv))
      if((u-s.dx*t)**2+(v-s.dz*t)**2<(4.45+r)**2)return false
    }
    return true
  }
}

const globule=[[.54,-.44,.39],[.90,-.06,.63],[1,.26,.81],[.90,.62,.96],[.61,.87,1.03]]
const block=[[1,-.52,.47],[.93,.29,.74],[.81,.77,.93],[.62,.88,1.06]]
const flake=[[1,-.56,.61],[.88,.6,.88],[.66,.85,1.04]]
const chip=[[1,-.55,.58],[.7,.73,.97]]
const chalk=[0xc6bbab,0xb7ac9f,0xbdb3a1,0xd0c6af,0xb0a594]
const stone=[0xa48b75,0xb29880,0xb39b84,0x998171,0xad927e,0xb8a089]
const crust=[0x77635a,0x938075,0x76675d,0x877365,0x977864]

// One indexed mesh and one matching surface for the tyre probes. Vertices
// stay close to the origin in X/Z. Y is the absolute survey elevation.
function deposit(site,heightAt,pavement){
  // Bounded, single-upload batch. Leave room for an entire layer to
  // weather out even on the coarse fallback terrain.
  const limit=32768
  const position=new Float32Array(3*limit),color=new Float32Array(3*limit)
  const index=new Uint16Array(6*limit),uv=new Float32Array(2*limit)
  let count=0,faces=0
  function triangle(a,b,c){
    index[faces++]=a
    index[faces++]=b
    index[faces++]=c
  }
  const rand=randomFor(site.x,site.z,9983)
  const height=(x,z)=>heightAt(x+site.x,z+site.z)
  const clear=clearOfTrail(site,pavement)
  const tint=new THREE.Color()
  function vertex(x,y,z,shade){
    const i=count++
    position[3*i]=x
    position[3*i+1]=y
    position[3*i+2]=z
    color[3*i]=tint.r*shade
    color[3*i+1]=tint.g*shade
    color[3*i+2]=tint.b*shade
    uv[2*i]=.58*x+.23*y
    uv[2*i+1]=1.11*z-.65*y
  }
  function rock(x,z,r,aspect,h,angle,palette,profile,sides){
    if(profile===flake&&r<.16)profile=chip
    if(count+sides*profile.length+1>limit)return
    if(!clear(x,z,r*1.24))return
    const round=profile===globule
    const c=cos(angle),s=sin(angle)
    const base=height(x,z)
    const weather=round?.068:.185
    const begin=count
    tint.set(palette[Math.floor(rand()*palette.length)])
    // Correlate irregularities through the layers so that erosion rounds
    // a single mass. Some outer crusts have split away along a plane.
    const cut=rand()<(round?.17:.49)?.69+rand()*.15:1.2
    const phase=rand()*TAU,lean=(rand()-.5)*.19
    const rim=[]
    for(let i=0;i<sides;i++){
      const t=(i+(rand()-.5)*.29)*TAU/sides
      const u=cos(t),v=sin(t)
      const edge=min(1+weather*(.55*sin(3*t+phase)+rand()-.5),cut/max(.01,u))
      const a=u*edge*r,b=v*edge*r*aspect
      const dx=a*c-b*s,dz=a*s+b*c
      rim.push({dx,dz,dy:height(x+dx,z+dz)-base,k:rand()-.5,rake:lean*v})
    }
    for(let j=0;j<profile.length;j++){
      const [width,rise,shade]=profile[j]
      for(let i=0;i<sides;i++){
        const {dx,dz,dy,k,rake}=rim[i]
        const span=width*(1+(rand()-.5)*weather*.47)
        const level=rise+weather*k+rake
        const y=base+dy*span*(round&&j>0?.45:1)+level*h
        vertex(x+dx*span,y,z+dz*span,shade*(1+k*.13+(rand()-.5)*.08))
        if(j){
          const a=begin+(j-1)*sides+i,b=begin+(j-1)*sides+(i+1)%sides
          triangle(a,a+sides,b)
          triangle(b,a+sides,b+sides)
        }
      }
    }
    const top=count
    vertex(x,base+h*(round?1:.93),z,1.035)
    for(let i=0;i<sides;i++)triangle(top,top-sides+(i+1)%sides,top-sides+i)
  }
  site.build({rand,rock,clear,height,vertex,tint,triangle,size:()=>count})
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.BufferAttribute(position.subarray(0,count*3),3))
  geo.setAttribute('color',new THREE.BufferAttribute(color.subarray(0,count*3),3))
  geo.setAttribute('uv',new THREE.BufferAttribute(uv.subarray(0,count*2),2))
  geo.setIndex(new THREE.BufferAttribute(index.subarray(0,faces),1))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

function concretions({rand,rock,height}){
  // Neighbouring globes weather out together from the same resistant bed.
  // Keep quiet pockets between clusters and bury some almost completely.
  const occupied=[]
  for(let i=0;i<170;i++){
    const u=i<21?rand()*34-36:rand()*164-89
    const v=i<21?rand()*16-34:rand()*96-39
    if(!inPatch(u,v))continue
    const count=2+rand()*5
    for(let j=0;j<count;j++){
      const x=u+(rand()-.5)*10,z=v+(rand()-.5)*6
      if(!inPatch(x,z)||abs(height(x,z+1)-height(x,z-1))>.69)continue
      const r=.122+.272*rand()**1.4
      if(occupied.some(p=>(x-p.x)**2+(z-p.z)**2<(p.r+r+.115)**2))continue
      occupied.push({x,z,r})
      const lift=r*(.44+rand()*.86)
      rock(x,z,r,.77+.23*rand(),lift,TAU*rand(),stone,globule,r>.27?12:8)
      if(rand()<.28){
        const angle=TAU*rand(),a=.09+rand()*.06
        rock(x+cos(angle)*(r+.17),z+sin(angle)*(r+.17),a,.71,a*.46,angle,stone,flake,6)
      }
    }
  }
}

function reef({rand,rock,height}){
  // The high point is about 7 m east of the pin. A resistant oyster bed
  // breaks out in short, overlapping courses on the south-facing scarp.
  const crest=height(7,3)
  for(let row=0;row<3;row++){
    for(let x=-37;x<48;x+=.8+rand()*.95){
      const bed=crest-1.5-row*2.8-.045*x+.47*sin(x*.21+row*.33)
      let z=52
      while(z> -21&&height(x,z)<bed)z-=.5
      if(z<=-21||rand()<.18)continue
      const r=.72+rand()*.83
      rock(x,z,r,.35+rand()*.31,.27+rand()*.39,-.52+rand()*.62,chalk,block,9)
      for(let k=0;k<4;k++){
        const dx=(rand()-.5)*1.9,fall=1.1+rand()*3
        rock(x+dx,z+fall,.1+.23*rand(),.52,.06+.14*rand(),rand()*PI,chalk,flake,6)
      }
    }
  }
  // Fragments get finer as the fan reaches the flat near the expressway.
  for(let i=0;i<148;i++){
    const v=rand(),z=7+v*72,u=(rand()-.51)*(49+v*39)-.26*z
    const amount=3+rand()*6
    for(let j=0;j<amount;j++){
      const x=u+(rand()-.5)*4,b=z+(rand()-.5)*3
      const r=.04+rand()**2*(.21-v*.1)
      rock(x,b,r,.52+rand()*.41,r*(.23+.4*rand()),rand()*PI,rand()<.82?chalk:stone,flake,6)
    }
  }
}

function dune({rand,rock,height,clear,vertex,tint,triangle,size}){
  // The large dune is already in the elevation model. Add low wind drifts
  // across its SE face, with a long windward rise and a shorter lee side.
  // Every cross-section follows the surveyed elevation, including the toes.
  const profile=[[-1,-.12],[-.62,.12],[-.14,.71],[.05,1],[.21,.85],[.53,-.12]]
  for(let i=0;i<87;i++){
    const x=rand()*111-55,z=rand()*136-53
    const angle=-.6+.25*sin(.13*z)+.21*rand()
    const c=cos(angle),s=sin(angle),l=2.1+rand()*5.8,w=.9+rand()*1.9
    const lift=.12+.056*w
    if(!clear(x,z,l+1.4))continue
    tint.set(i%3===0?0xb59f83:0xb19b80)
    const count=Math.ceil(l*2.4),start=size(),n=profile.length
    for(let j=0;j<=count;j++){
      const t=j/count*2-1,end=1-t*t
      for(let k=0;k<n;k++){
        const [u,y]=profile[k]
        const a=l*t,b=w*(u*(.36+.64*end)+.13*sin(t*4+.31*x))
        const px=x+c*a-s*b,pz=z+s*a+c*b
        const level=y*lift*end-.09*(1-end)-.018
        vertex(px,height(px,pz)+level,pz,.955+.059*y)
        if(j&&k){
          const q=start+j*n+k
          triangle(q-n-1,q-n,q-1)
          triangle(q-1,q-n,q)
        }
      }
    }
  }
  // Darker blocky fragments at the rocky shoulders, not across the run.
  for(let i=0;i<62;i++){
    const x=rand()<.75?-51-rand()*35:71+rand()*24
    const z=-85+rand()*153
    const count=2+rand()*6
    for(let j=0;j<count;j++){
      const r=.115+rand()**3*(j===0?1.11:.59)
      rock(x+(rand()-.5)*8,z+(rand()-.5)*7,r,.48+rand()*.45,
        r*(.42+rand()*.7),rand()*PI,crust,r>.34?block:flake,r>.34?8:6)
    }
  }
}

// Two seated supports and a small two-sided brown location board. The
// geological mesh alone contributes to rockAt, never the sign or its posts.
function marker(site,heightAt,pavement){
  const [x,z,heading]=site.sign
  if(!clearOfTrail(site,pavement)(x,z,1.15))return
  const canvas=document.createElement('canvas')
  canvas.width=768
  canvas.height=192
  const c=canvas.getContext('2d')
  c.fillStyle='#583d2b'
  c.fillRect(0,0,768,192)
  c.fillStyle=c.strokeStyle='#ecdfc4'
  c.lineWidth=5
  c.strokeRect(13,13,742,166)
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='bold 78px Arial,sans-serif'
  c.fillText(site.name.toUpperCase(),384,100,697)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  const boardGeo=new THREE.BoxGeometry(1.95,.488,.076)
  // Side, cap and underside use a plain brown swatch of the board texture.
  for(let i=0;i<16;i++)boardGeo.attributes.uv.setXY(i,.04,.77)
  const board=new THREE.Mesh(boardGeo,new THREE.MeshStandardMaterial({map,roughness:.88}))
  const sides=[-.63,.63]
  const bases=sides.map(u=>heightAt(site.x+x+u*cos(heading),site.z+z-u*sin(heading)))
  const y=max(...bases)+1.22
  const wood=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
    new THREE.MeshStandardMaterial({color:0x7a5d43,roughness:.92}),2)
  for(let i=0;i<2;i++){
    const h=y-bases[i]+.26
    wood.setMatrixAt(i,new THREE.Matrix4().makeScale(.097,h,.1).setPosition(sides[i],-h/2-.242,0))
  }
  board.position.set(x,y,z)
  board.rotation.y=heading
  board.add(wood)
  board.castShadow=board.receiveShadow=wood.castShadow=wood.receiveShadow=true
  return board
}

export function ocotillo(scene,heightAt,pavement=()=>0){
  let current,mesh,top,grain
  function update(x,z,changed=false){
    const site=sites.find(p=>(x-p.x)**2+(z-p.z)**2<285**2)
    if(site===current&&(!changed||!site))return
    if(mesh){
      scene.remove(mesh)
      mesh.traverse(m=>{
        m.geometry.dispose()
        if(m.material.map!==grain)m.material.map?.dispose()
        m.material.dispose()
        if(m.isInstancedMesh)m.dispose()
      })
      mesh=null
      top=null
    }
    current=site
    if(!site)return
    const geo=deposit(site,heightAt,pavement)
    if(!geo.index.count){geo.dispose();return}
    grain??=update.grain??stoneGrain()
    mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
      map:grain,bumpMap:grain,bumpScale:.003,vertexColors:true,roughness:.94
    }))
    mesh.position.set(site.x,0,site.z)
    mesh.name=site.name
    mesh.castShadow=mesh.receiveShadow=true
    const sign=marker(site,heightAt,pavement)
    if(sign)mesh.add(sign)
    scene.add(mesh)
    top=ledgeHeight({geo,x:site.x,z:site.z})
  }
  update.rockAt=(x,z)=>top?top(x,z):-Infinity
  return update
}
