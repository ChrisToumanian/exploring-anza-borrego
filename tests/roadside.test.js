import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {roadFurniture,roadside} from '../src/roadside.js'
import highways from '../src/highways.json' with {type:'json'}
import tracks from '../src/roads.json' with {type:'json'}

const items=roadFurniture()

test('each route gets directionally correct shields, junctions and community guides',()=>{
  const signs=items.filter(p=>p.kind==='shield')
  for(const route of ['78','86','S2','S22']){
    const labels=signs.filter(p=>p.route===route).map(p=>p.label)
    const compass=route==='78'||route==='S22'?['EAST','WEST']:['NORTH','SOUTH']
    for(const c of compass)assert.ok(labels.includes(c),route+' '+c)
    assert.ok(labels.includes('JCT'))
  }
  const arrows=items.filter(p=>p.route==='78'&&p.kind==='guide'&&p.label.includes('Split'))
  assert.equal(arrows.length,2)
  for(const p of arrows){
    assert.ok((30883-p.x)*p.dx>70)
    assert.ok(p.dx>0?p.label.endsWith('→'):p.label.startsWith('←'))
  }
  const town=items.filter(p=>p.label==='Ocotillo Wells')
  assert.equal(town.length,2)
  assert.ok(town.every(p=>(30883-p.x)*p.dx>400))
  for(const p of signs.filter(p=>p.route==='86'&&p.label!=='JCT'))
    assert.ok(p.label==='NORTH'?p.dz<0:p.dz>0)
})

test('check every support and shed perimeter against all roads, including minor dirt tracks',()=>{
  const checks=[]
  for(const p of items){
    const {x,z,w,d,angle}=p
    if(p.kind==='shed'){
      const c=Math.cos(angle),s=Math.sin(angle)
      for(const side of [-1,1]){
        for(let i=-w/2;i<=w/2;i++)
          checks.push([x+c*i-s*side*d/2,z+s*i+c*side*d/2,1.35])
        for(let i=-d/2;i<=d/2;i++)
          checks.push([x+c*side*w/2-s*i,z+s*side*w/2+c*i,1.35])
      }
    }else checks.push([x,z,{guide:1.76,post:.07,pole:.3,shield:.46}[p.kind]])
  }
  // Independent sorted-X query instead of reusing the runtime spatial bins.
  checks.sort((a,b)=>a[0]-b[0])
  for(const r of [...highways,...tracks]){
    const radius=r.name==='State Route 86'?5.2:highways.includes(r)?3.95:3
    for(let i=1;i<r.points.length;i++){
      const [a,b]=r.points[i-1],[u,v]=r.points[i],dx=u-a,dz=v-b
      let lo=0,hi=checks.length
      while(lo<hi){
        const k=(lo+hi)>>1
        if(checks[k][0]<Math.min(a,u)-9)lo=k+1
        else hi=k
      }
      for(let k=lo;k<checks.length&&checks[k][0]<=Math.max(a,u)+9;k++){
        const [x,z,w]=checks[k]
        if(z<Math.min(b,v)-9||z>Math.max(b,v)+9)continue
        const t=THREE.MathUtils.clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1)
        assert.ok(Math.hypot(x-a-t*dx,z-b-t*dz)>radius+w,r.name+' near '+x+', '+z)
      }
    }
  }
})

test('divided highway delineators face approaching traffic on the outside only',()=>{
  const oneWay=points=>({name:'State Route 86',points})
  const layout=roadFurniture([oneWay([[100,0],[100,2000]]),oneWay([[140,2000],[140,0]])],[])
  for(const p of layout.filter(p=>p.route==='86')){
    assert.ok(p.dz>0?p.x<94:p.x>146)
    assert.ok(p.label===undefined||p.label===(p.dz>0?'SOUTH':'NORTH'))
  }
})

// Record lettering and inspect real geometry with no GPU or browser required.
function fakeCanvas(t){
  const words=[]
  const ctx={fillRect(){},beginPath(){},lineTo(){},closePath(){},stroke(){},fillText(s){words.push(s)}}
  const old=globalThis.document
  globalThis.document={createElement(){return {getContext:()=>ctx}}}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  return words
}

test('one lit mesh, readable front UVs and a plain reverse, dirty height re-seat and culling',t=>{
  const words=fakeCanvas(t),scene=new THREE.Scene()
  let ground=61,blocked=false
  const draw=roadside(scene,()=>ground,()=>blocked?1:0)
  draw(32573,-1431)
  assert.equal(scene.children.length,0)
  const sign=items.find(p=>p.label==='Split Mountain Rd  →')
  const {x,z,dx,dz}=sign
  draw(x,z)
  assert.equal(scene.children.length,1)
  assert.ok(words.includes(sign.label))
  const mesh=scene.children[0],geo=mesh.geometry
  assert.ok(mesh.castShadow&&mesh.receiveShadow)
  assert.equal(mesh.material.map.colorSpace,THREE.SRGBColorSpace)
  assert.ok(geo.index.count/3<9000)
  const {position:p,normal:n,uv}=geo.attributes
  const face=[]
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),b=p.getZ(i)
    const depth=-dx*a-dz*b
    if(Math.hypot(a,b)<2&&Math.abs(depth-.081)<.0001&&-dx*n.getX(i)-dz*n.getZ(i)>.99){
      face.push({x:-a*dz+b*dx,y:p.getY(i)-ground,u:uv.getX(i),v:uv.getY(i)})
    }
  }
  assert.equal(face.length,4)
  for(const q of face){
    assert.ok((q.x>0)===(q.u>.25))
    assert.ok((q.y>1.925)===(q.v>.34))
  }
  draw(x+5,z+6)
  assert.equal(mesh.geometry,geo)
  let disposed=false
  geo.addEventListener('dispose',()=>{disposed=true})
  ground+=3
  draw(x,z,true)
  assert.ok(disposed)
  assert.ok(Math.abs(mesh.geometry.attributes.position.getY(0)-p.getY(0)-3)<1e-4)
  blocked=true
  draw(x,z,true)
  assert.equal(mesh.visible,false)
  blocked=false
  draw(x,z,true)
  assert.ok(mesh.visible)
  draw(32573,-1431)
  assert.equal(mesh.visible,false)
})

test('mapped pole line has sagging conductors that clear even a sloping wash',t=>{
  fakeCanvas(t)
  const poles=items.filter(p=>p.kind==='pole')
  assert.equal(poles.length,30)
  assert.equal(poles.filter(p=>!p.last).length,1)
  const scene=new THREE.Scene()
  const ground=(x,z)=>119-.02*(x-33300)+.014*(z+12500)
  const draw=roadside(scene,ground)
  draw(33300,-12500)
  const mesh=scene.children[0]
  const {position:p,color:c,normal:n}=mesh.geometry.attributes
  const wire=new THREE.Color(0x443e39)
  let lowest=Infinity,vertices=0
  for(let i=0;i<p.count;i++){
    assert.ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.99)
    if(Math.abs(c.getX(i)-wire.r)>1e-6)continue
    const h=p.getY(i)-ground(p.getX(i)+mesh.position.x,p.getZ(i)+mesh.position.z)
    lowest=Math.min(lowest,h)
    vertices++
  }
  assert.ok(vertices>1500)
  assert.ok(lowest>10&&lowest<12)
  assert.ok(mesh.geometry.index.count/3<10000)
})
