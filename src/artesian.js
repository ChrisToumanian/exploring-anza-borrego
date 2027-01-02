import * as THREE from 'three'
import {randomFor} from './flora.js'
import {streamOases} from './oasis.js'

const {sin,cos,PI,hypot,max,min}=Math
const tau=PI*2
const color=hex=>new THREE.Color(hex)
const stone=color(0xa4937e),timber=color(0x998471),stem=color(0x856d49)
const iron=color(0x654939),rust=color(0x9c613c),wire=color(0x736b5f)

function fittings(bed){
  const {vertex,quad,tri,wood}=bed
  const axis=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3()
  const up=new THREE.Vector3(0,1,0),east=new THREE.Vector3(1,0,0)
  return (a,b,r1,r2,c,n=6,grain=false)=>{
    const [x,y,z]=a
    axis.set(b[0]-x,b[1]-y,b[2]-z).normalize()
    u.crossVectors(axis,Math.abs(axis.y)<.9?up:east).normalize()
    v.crossVectors(axis,u)
    let first
    for(let j=0;j<2;j++){
      const [x,y,z]=j?b:a
      const r=j?r2:r1
      for(let i=0;i<=n;i++){
        const angle=(i+(n===4?.5:0))*tau/n
        const f=1+.1*cos(5*angle)
        const dx=cos(angle)*r,dz=sin(angle)*r
        const k=vertex(x+dx*u.x+dz*v.x,y+dx*u.y+dz*v.y,z+dx*u.z+dz*v.z,
          c,f,grain?wood:undefined,i/n,j)
        if(!j&&!i)first=k
        if(i&&j)quad(k-n-2,k-n-1,k,k-1)
      }
    }
    for(let i=1;i<n-1;i++){
      tri(first,first+i,first+i+1)
      tri(first+n+1,first+n+1+i,first+n+2+i)
    }
  }
}

// The planted palm beside the well has arched, pinnate fronds, unlike
// the wild Washingtonias. Give the ribs two ranks of tapered leaflets.
function plantedPalm(bed,beam,x,z){
  const y=bed.ground(x,z)
  const rng=randomFor(72,83)
  const rise=2.35
  const top=[x+.18,y+rise,z+.09]
  beam([x,y-.34,z],top,.24,.205,stem,11,true)
  bed.root(x,z,.65)
  if(bed.near)for(let i=0;i<86;i++){
    const t=i/86,a=i*2.4,h=t*rise
    const dx=cos(a),dz=sin(a),u=x+.18*t,v=z+.09*t
    beam([u+.18*dx,y+h,v+.18*dz],[u+.265*dx,y+h+.19,v+.265*dz],
      .087,.058,i%3?stem:timber,4,true)
  }
  const count=39
  const leaf=color(0x738243)
  for(let i=0;i<count;i++){
    const t=i/count,a=i*2.4+rng()*.21,c=cos(a),s=sin(a)
    const spread=.31+sin(t*2.12)*1.96+.22*rng()
    const high=2.05-3.04*t+rng()*.37
    const sag=.61+.47*rng()
    const extent=.38+.27*rng()
    const tint=leaf.clone().lerp(timber,min(1,max(0,(t-.7)*3.7)))
    const at=(f,u=0,lift=0)=>[
      top[0]+c*spread*f-s*u,
      top[1]+high*f+sag*4*f*(1-f)-.33*t+lift,
      top[2]+s*spread*f+c*u
    ]
    const n=bed.near?24:9
    const seed=randomFor(56,i)
    const w=bed.near?.077:.155
    if(!bed.near&&i%3===1)continue
    for(let k=0;k<4;k++)beam(at(k*.25),at((k+1)*.25),.039-.007*k,.032-.007*k,tint,3)
    for(let k=0;k<n;k++)for(const sign of [-1,1]){
      const f=.13+k*.85/n
      const length=extent*(.36+.74*sin(PI*f))*(.87+.2*seed())
      const side=length*sign
      const lift=length*(.12+.47*cos(PI*f)-.3*seed())
      const shade=.79+.41*seed()
      const b=bed.vertex(...at(f),tint,.68)
      bed.vertex(...at(f+w*.49),tint,.77)
      bed.vertex(...at(f+.075,side*.63,lift*.91),tint,shade)
      bed.vertex(...at(f+.10+w*.39,side,lift-length*.32),tint,shade)
      bed.vertex(...at(f+.075+w*.28,side*.62,lift),tint,shade*.85)
      bed.tri(b,b+1,b+2)
      bed.tri(b+1,b+4,b+2)
      bed.tri(b+2,b+4,b+3)
    }
  }
}

// A split rail surrounds the wet ground. Shorter stakes carry the
// intermediate strands. Keep a pedestrian gap on the front approach.
function fence(bed,beam){
  const {ground,near}=bed
  const rng=randomFor(1641,77)
  const spans=[
    [[-.36,3.75],[-11.05,2.16]],[[-11.05,2.16],[-9.34,-4.34]],
    [[-9.34,-4.34],[2.8,-4.02]],[[2.8,-4.02],[5.5,1.3]],
    [[5.5,1.3],[2.17,3.71]]
  ]
  let last
  for(const [[x,z],[u,v]] of spans){
    const n=Math.ceil(hypot(u-x,v-z)/2.87)
    for(let j=0;j<=n;j++){
      const a=x+(u-x)*j/n,b=z+(v-z)*j/n
      if(!j&&last)continue
      const y=ground(a,b)
      const top=[a+rng()*.047,y+1.03+.08*rng(),b+rng()*.047]
      const c=timber.clone().multiplyScalar(.89+.29*rng())
      beam([a,y-.28,b],top,.095,.088,c,near?8:5,true)
      if(near)bed.root(a,b,.22)
      const post=[a,y,b]
      if(last){
        for(const h of [.25,.48,.7,.91]){
          const p=[last[0],last[1]+h,last[2]],q=[a,y+h,b]
          const rail=h===.91
          if(!rail&&!near)continue
          if(rail)beam(p,q,.058,.058,c,4,true)
          else{
            const mid=[(p[0]+a)/2,(p[1]+q[1])/2-.042,(p[2]+b)/2]
            beam(p,mid,.006,.006,wire,3)
            beam(mid,q,.006,.006,wire,3)
          }
        }
      }
      last=post
    }
  }
}

// Level water in a long, sectioned metal tank. A few ringlets and an
// interrupted stream show a single instant of the intermittent discharge.
// Keep these surfaces in one small, rough specular batch for the sky.
function trough(bed,beam){
  const {ground,vertex,quad}=bed
  const floor=max(ground(-.41,0),ground(1.7,0),ground(.54,.32))
  const y=floor+.58
  const rng=randomFor(864,506)
  const aluminum=color(0xb5afa1),scale=color(0xd8cdb0)
  const n=bed.near?22:12
  const row=(h,width,light,tint)=>{
    let first
    for(let i=0;i<=n;i++){
      const a=i/n*tau
      const x=.57+1.42*width*cos(a)
      const z=.465*width*sin(a)*(1+.13*cos(a))
      const c=tint.clone().lerp(rust,.11+.26*rng())
      const k=vertex(x,y+h,z,c,light*(.83+.31*rng()))
      if(i===0)first=k
    }
    return first
  }
  let prev
  for(const [h,width,light,c] of [
    [-.73,.63,.64,rust],[-.2,.936,.8,aluminum],[-.03,1,.94,aluminum],
    [.03,1.02,.88,stone],[.053,1.019,1.15,scale],[.053,.942,.97,scale],
    [-.11,.91,.55,iron]
  ]){
    const k=row(h,width,light,c)
    if(prev!==undefined)for(let i=0;i<n;i++)quad(prev+i,prev+i+1,k+i+1,k+i)
    prev=k
  }
  // Oxidised rings, mineral-stained outlet and dark bore.
  const px=-.43,pz=-.05
  const pipe=(a,b,r,c)=>beam([px,y+a,pz],[px,y+b,pz],r,r,c,bed.near?17:10)
  pipe(-.16,.51,.134,iron)
  pipe(-.04,.08,.162,scale)
  pipe(.07,.14,.14,stone)
  pipe(.37,.41,.145,rust)
  pipe(.465,.52,.148,stone)
  pipe(.519,.524,.116,color(0x322a25))
  beam([-.16,floor-.56,-.49],[-.16,y-.19,-.455],.091,.08,iron)
  beam([1.34,floor-.56,-.49],[1.34,y-.19,-.455],.096,.078,iron)
  bed.patch(.64,0,2.36,1.18,0,0x392718,.54)
  if(!bed.near)return
  const positions=[],indices=[],colors=[]
  const water=color(0x577d7b),foam=color(0xd4d9c9)
  function point(x,h,z,shade,c=water){
    const i=positions.length/3
    positions.push(x,y+h,z)
    colors.push(c.r*shade,c.g*shade,c.b*shade)
    return i
  }
  const center=point(-.17,-.009,-.05,1.11)
  for(let ring=1;ring<=15;ring++)for(let i=0;i<=n;i++){
    const a=i/n*tau,r=ring/15
    const x=.57+1.365*cos(a),z=.447*sin(a)*(1+.13*cos(a))
    const u=r*(x+.17),v=r*(z+.05)
    const d=hypot(u,v)
    const wave=.013*sin(48*d)*Math.exp(-d*3.2)+.0021*sin(13*z+u*11)
    const k=point(-.17+u,wave-.013,v-.05,.91-.12*r+.08*rng())
    if(!i)continue
    if(ring===1)indices.push(center,k,k-1)
    else indices.push(k-n-2,k-1,k,k-n-2,k,k-n-1)
  }
  // Curved, tapering threads that run down one side of the iron casing.
  for(let j=0;j<8;j++){
    const angle=-.68+j*.21,spread=.17+rng()*.086
    const size=.012+.019*rng()
    for(let i=0;i<=9;i++){
      const t=i/9,d=.069+spread*t
      const h=.53+.14*t-.675*t*t
      const x=px+cos(angle)*d,z=pz+sin(angle)*d
      const k=point(x,h,z,1.1,foam)
      point(x+.009,h,z+size*(1-.72*t),.67,foam)
      point(x-.008,h+.009,z+.002,1.12,water)
      if(i)indices.push(k-3,k-2,k+1,k-3,k+1,k,k-2,k-1,k+2,k-2,k+2,k+1)
    }
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const surface=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    side:THREE.DoubleSide,vertexColors:true,roughness:.21,metalness:0
  }))
  surface.name='Well water'
  surface.receiveShadow=true
  return surface
}

// An original diagram drawn for the in-game interpretive panel.
function notice(bed,beam){
  const x=-3.75,z=4.21
  const slope=.21,base=bed.ground(x,z)
  for(const a of [-.76,.76])
    beam([x+a,bed.ground(x+a,z)-.25,z],[x+a,base+1.43,z],.079,.079,iron,4)
  const paint=color(0x6c5442)
  beam([x-1.13,base+1.22,z],[x+1.13,base+1.22,z],.061,.061,timber,4,true)
  const pinned=(dx,dy)=>[x+dx,base+1.38+dy*cos(slope),z-dy*sin(slope)]
  for(const h of [-.43,.43])beam(pinned(-1.12,h),pinned(1.12,h),.043,.043,paint,4)
  for(const a of [-1.11,1.11])beam(pinned(a,-.44),pinned(a,.44),.043,.043,paint,4)
  const {vertex,quad}=bed
  const k=vertex(...pinned(-1.11,-.43),paint)
  vertex(...pinned(1.11,-.43),paint)
  vertex(...pinned(1.11,.43),paint)
  vertex(...pinned(-1.11,.43),paint)
  quad(k,k+1,k+2,k+3)
  if(!bed.near||typeof document==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=768
  canvas.height=288
  const c=canvas.getContext('2d')
  if(!c)return
  c.fillStyle='#c6b896'
  c.fillRect(0,0,768,288)
  c.fillStyle='#48362a'
  c.fillRect(0,0,768,88)
  c.font='bold 58px Georgia,serif'
  c.fillStyle='#f1e4c7'
  c.fillText('Artesian Well',26,63)
  c.font='bold 20px Arial,sans-serif'
  c.fillText('OCOTILLO WELLS',564,53)
  c.fillStyle='#503728'
  c.font='bold 27px Georgia,serif'
  c.fillText('Water in the oil field',25,133)
  c.font='21px Arial,sans-serif'
  for(const [i,line] of [
    'Drillers in search of oil struck hot water',
    'under pressure. A trickle still reaches the',
    'desert surface through the old casing.'
  ].entries())c.fillText(line,26,174+i*32)
  for(const [i,col] of ['#ae754b','#7f4d38','#6b8485','#71402c'].entries()){
    c.fillStyle=col
    c.beginPath()
    c.moveTo(474,268)
    for(let j=0;j<=64;j++)c.lineTo(474+j*4,133+i*31+16*sin(j*.081+i*.52))
    c.lineTo(730,268)
    c.fill()
  }
  c.fillStyle='#504437'
  c.fillRect(587,109,16,112)
  c.fillStyle='#b0cdcd'
  c.fillRect(592,99,6,125)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=2
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.16,.81),
    new THREE.MeshLambertMaterial({map}))
  sign.position.set(x,base+1.38,z+.023)
  sign.rotation.x=-slope
  sign.name='Artesian Well interpretive panel'
  sign.receiveShadow=true
  return sign
}

function build(bed,site,map){
  const beam=fittings(bed)
  fence(bed,beam)
  plantedPalm(bed,beam,1.71,1.42)
  const panel=notice(bed,beam)
  const water=trough(bed,beam)
  const moss=color(0x667339),tuft=color(0x7a733d)
  const rng=randomFor(745,62)
  for(const [x,z,h] of [[-6.56,-2.15,.73],[-8.12,-.36,1.02],[-10.14,.34,1.34],
    [-1.3,-.4,.57],[.37,-.49,.38],[1.43,.86,.49],[2.06,1.14,.57],[.93,.6,.32]]){
    for(let j=0;j<(bed.near?9:3);j++){
      const a=j*2.4,r=rng()*.7*h
      bed.tussock(x+cos(a)*r,z+sin(a)*r,h*.87,h*(1-r*.34),j%3?moss:tuft,rng)
    }
  }
  const group=bed.finish(map)
  if(panel)group.add(panel)
  if(water)group.add(water)
  return group
}

export function artesian(scene,heightAt){
  return streamOases(scene,heightAt,[{x:48444.8,z:-20258.7,name:'Artesian Well',build}])
}
