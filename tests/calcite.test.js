import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Raycaster,Scene,Texture,Vector3} from 'three'
import {badlandsSites} from '../src/badlands-sites.js'
import {surveyHeight} from '../src/landmark-terrain.js'
import {ledgeHeight} from '../src/ledge-height.js'
import {unpack} from '../src/decode.js'
import paths from '../src/dirt-paths.js'

const grid=unpack(inflateSync(readFileSync(
  new URL('../public/land/badlands-survey.bin',import.meta.url)
)),2049)
const ground=(x,z)=>surveyHeight(grid,x,z,0,'badlands-survey')
const near=[32848.3,-34774.1]

test('Calcite exposes the surveyed cut and leaves the turnaround and both wheel paths open',t=>{
  const scene=new Scene(),sites=badlandsSites(scene,ground)
  sites.grain=new Texture()
  sites(...near)
  scene.updateMatrixWorld()
  const mine=scene.getObjectByName('Calcite Mine')
  assert.equal(mine.children.length,2)
  const triangles=mine.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
  assert.ok(triangles<24000)
  const floor=ground(32810,-34802)
  for(const x of [32806,32814])assert.ok(ground(x,-34802)-floor>4)
  for(let d=-.3;d<=.3;d+=.05){
    const x=32810+.898*d,z=-34802-.44*d
    assert.ok(sites.heightAt(x,z)<=ground(x,z),'empty centre of the trench')
  }
  // Sample the entire footprint of a wide vehicle on the final bend.
  let samples=0
  for(const {points} of paths)for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[x,z]=points[i]
    if(Math.abs(x-near[0])>65||Math.abs(z-near[1])>65)continue
    const dx=x-a,dz=z-b,n=Math.hypot(dx,dz)
    for(let u=0;u<n;u+=.19)for(let v=-2.4;v<=2.4;v+=.24){
      assert.equal(sites.heightAt(a+(u*dx+v*dz)/n,b+(u*dz-v*dx)/n),-Infinity)
      samples++
    }
  }
  assert.ok(samples>7000)
  t.diagnostic(triangles+' triangles, '+samples+' road footprint samples')
  // A vertical ray at each camera hit must agree with both terrain
  // support paths. This catches detached geometry and inverted strips.
  for(const [a,b] of [
    [[32843.65,344.15,-34774.89],[32840.68,344.32,-34777.31]],
    [[32809.81,352.05,-34802.46],[32812.36,351.67,-34800.74]]
  ]){
    const eye=new Vector3(...a),dir=new Vector3(...b).sub(eye).normalize()
    const hit=new Raycaster(eye,dir).intersectObject(mine,true)[0]
    assert.ok(hit,'the camera looks at an exposed face')
    assert.match(hit.object.name,/Calcite veins/)
    const {x,y,z}=hit.point
    assert.ok(y>ground(x,z))
    assert.ok(Math.abs(sites.heightAt(x,z)-y)<.001)
    assert.equal(sites.rockAt(x,z),sites.heightAt(x,z))
  }
})

test('sandstone texture coordinates cover all cut directions without collapsing to streaks',t=>{
  const scene=new Scene(),sites=badlandsSites(scene,ground)
  sites(...near)
  const g=scene.getObjectByName('Weathered mine cuts').geometry
  const {position,uv}=g.attributes,indices=g.index.array
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  let lowest=Infinity
  for(let i=0;i<indices.length;i+=3){
    const j=indices[i],k=indices[i+1],l=indices[i+2]
    a.fromBufferAttribute(position,j)
    b.fromBufferAttribute(position,k).sub(a)
    c.fromBufferAttribute(position,l).sub(a)
    const du=uv.getX(k)-uv.getX(j),dv=uv.getY(k)-uv.getY(j)
    const area=Math.abs(du*(uv.getY(l)-uv.getY(j))-dv*(uv.getX(l)-uv.getX(j)))
    lowest=Math.min(lowest,area/b.cross(c).length())
  }
  assert.ok(lowest>.05,'a projection that nearly loses a dimension smears the stone grain')
  t.diagnostic('Minimum mapped area '+lowest.toFixed(3)+' UV² per m²')
})

test('both high trench shoulders retain a thin, broken layer of dark scree',t=>{
  const scene=new Scene(),sites=badlandsSites(scene,ground)
  sites(...near)
  const mine=scene.getObjectByName('Calcite Mine')
  const {x:x0,z:z0}=mine.position
  const host=ledgeHeight({geo:mine.getObjectByName('Weathered mine cuts').geometry,x:x0,z:z0})
  const {position:p,color:c}=mine.getObjectByName('Calcite veins and cleavage fragments').geometry.attributes
  const shoulders=[[],[]]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+x0,z=p.getZ(i)+z0,y=p.getY(i)
    const along=(x-32810)*.44+(z+34802)*.898
    const across=(x-32810)*.898-(z+34802)*.44
    // Sample dark vertices in the upper metre or so of the working,
    // relative to the stone and soil that actually support each one.
    if(Math.abs(along)>5.8||Math.abs(across)>5||Math.abs(across)<1.4||y<354)continue
    if(Math.max(c.getX(i),c.getY(i),c.getZ(i))>.19)continue
    const rise=y-Math.max(ground(x,z),host(x,z))
    if(rise>0)shoulders[across>0?1:0].push(rise)
  }
  for(const a of shoulders){
    a.sort((a,b)=>a-b)
    const median=a[Math.floor(a.length/2)]
    assert.ok(a.length>90,'scree on both banks')
    assert.ok(median>.02&&median<.09,'most stones are small')
    assert.ok(a.at(-1)>.12&&a.at(-1)<.23,'occasional larger varnished blocks')
    t.diagnostic(a.length+' exposed vertices, median '+(100*median).toFixed(1)+' cm')
  }
})

test('no detached mine pieces while the survey is absent, and no private texture allocation',()=>{
  let ready=false,released=0
  const scene=new Scene(),sites=badlandsSites(scene,(x,z)=>ready?ground(x,z):0)
  sites.grain=new Texture()
  sites.grain.addEventListener('dispose',()=>assert.fail('released the shared stone grain'))
  sites(...near)
  assert.equal(scene.children[0].children.length,0)
  ready=true
  sites(...near,true)
  const meshes=scene.children[0].children
  const geometry=meshes.map(m=>m.geometry.attributes.position.array)
  for(const mesh of meshes){
    assert.equal(mesh.material.map,sites.grain)
    mesh.geometry.addEventListener('dispose',()=>released++)
  }
  sites(0,0)
  assert.equal(released,2)
  assert.equal(sites.rockAt(32840.64,-34777.31),-Infinity)
  sites(...near)
  assert.deepEqual(scene.children[0].children.map(m=>m.geometry.attributes.position.array),geometry)
})
