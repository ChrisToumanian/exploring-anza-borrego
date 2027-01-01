import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {escarpment} from '../src/escarpment.js'
import {inspectionStart} from '../src/inspection.js'
import {unpack} from '../src/decode.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'

// All coordinates here are local to the inner clipmap, in 25 cm units.
const radius=112, side=2*radius+1
function checkMesh(g){
  const {position:p}=g.attributes,idx=g.index.array
  const n=g.userData.vertices,count=g.drawRange.count
  assert.ok(n<=p.count&&count<=idx.length&&count%3===0)
  assert.equal(g.drawRange.start,0)
  assert.deepEqual(p.updateRanges,[{start:0,count:n*3}])
  assert.deepEqual(g.index.updateRanges,[{start:0,count}])

  // Cancel opposite directed edges by shared index. A T junction or a
  // duplicate seam leaves an unmatched edge strictly inside the square.
  const edges=new Set()
  function edge(a,b){
    if(edges.delete(b*n+a))return
    if(edges.has(a*n+b))assert.fail('duplicate oriented edge')
    edges.add(a*n+b)
  }
  let area=0
  for(let i=0;i<count;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    if(a>=n||b>=n||c>=n)assert.fail('out of range vertex')
    const det=(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-
      (p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a))
    if(!(det>0))assert.fail('inverted or degenerate triangle')
    area+=det*.5
    edge(a,b)
    edge(b,c)
    edge(c,a)
  }
  assert.equal(area,(2*radius)**2)
  assert.equal(edges.size,8*radius)
  assert.equal(count/3,2*n-2-edges.size,'triangulated disk')
  for(const key of edges){
    const a=Math.floor(key/n),b=key%n
    const x=p.getX(a),z=p.getZ(a)
    const dx=Math.abs(p.getX(b)-x),dz=Math.abs(p.getZ(b)-z)
    assert.ok((Math.abs(x)===radius&&dx===0&&dz===1)||
      (Math.abs(z)===radius&&dz===0&&dx===1),'crack or irregular outer rim')
  }
}

test('full refinement pressure stays within the mesh buffers and leaves a watertight interior',()=>{
  checkMesh(escarpment((x,z)=>8*x+6*z)(0,0))
})

test('one half-metre move keeps the same world triangles near a fixed ledge',()=>{
  const mesh=escarpment((x,z)=>5*Math.tanh(4*x+Math.sin(3*z)))
  function centre(x,z){
    const g=mesh(x,z),p=g.attributes.position,idx=g.index.array
    const vertices=[]
    for(let i=0;i<g.drawRange.count;i+=3){
      const a=idx[i]
      if(Math.abs(p.getX(a)+4*x)>12||Math.abs(p.getZ(a)+4*z)>12)continue
      for(let j=i;j<i+3;j++)vertices.push(p.getX(idx[j])+4*x,p.getZ(idx[j])+4*z)
    }
    return vertices
  }
  const original=centre(0,0)
  const g=mesh(0,0),version=g.index.version
  assert.ok(original.length>24*24*2*6,'ledge was refined')
  assert.equal(mesh(0,0),g)
  assert.equal(g.index.version,version,'stationary camera re-uploaded the mesh')
  assert.deepEqual(centre(.5,-.5),original)
  assert.ok(g.index.version>version)
  checkMesh(g)
  assert.deepEqual(centre(0,0),original)
})

const high=new Float32Array(3*gorgeSide*gorgeSide)
for(let i=0;i<3;i++){
  const bytes=readFileSync(new URL('../public/land/gorge'+i+'.bin',import.meta.url))
  high.set(unpack(inflateSync(bytes),gorgeSide),i*gorgeSide*gorgeSide)
}
const ground=(x,z)=>gorgeHeight(high,x,z,0)

test('short movements past the two busiest walls avoid whole-mesh detail switches',()=>{
  const mesh=escarpment(ground)
  for(const key of ['wall1','wall5']){
    const {x,z,heading}=inspectionStart(key)
    let previous=0
    // A global refinement cap used to alternate between 250k and 410k
    // triangles on consecutive half-metre steps through these bends.
    for(let step=16;step<=34;step++){
      const u=Math.floor(x*2+step*Math.sin(heading))*.5
      const v=Math.floor(z*2-step*Math.cos(heading))*.5
      const count=mesh(u,v).drawRange.count
      if(previous)assert.ok(Math.abs(count-previous)<previous*.2,key+' step '+step)
      previous=count
    }
  }
})

// Compare the longest 3D edge in each 50 cm DEM cell. Count each cell once,
// so adding finer triangles does not give the refined cells more weight.
function spans(g,x,z){
  const {position:p}=g.attributes,idx=g.index.array
  const y=new Float32Array(g.userData.vertices)
  for(let i=0;i<y.length;i++)y[i]=ground(x+p.getX(i)*.25,z+p.getZ(i)*.25)
  const span=new Float64Array(radius*radius)
  function edge(a,b){
    const dx=(p.getX(a)-p.getX(b))*.25,dz=(p.getZ(a)-p.getZ(b))*.25
    return dx*dx+dz*dz+(y[a]-y[b])**2
  }
  for(let f=0;f<g.drawRange.count;f+=3){
    const a=idx[f],b=idx[f+1],c=idx[f+2]
    const i=Math.floor((p.getX(a)+p.getX(b)+p.getX(c))/6)+56
    const j=Math.floor((p.getZ(a)+p.getZ(b)+p.getZ(c))/6)+56
    const k=i+j*radius
    span[k]=Math.max(span[k],edge(a,b),edge(b,c),edge(c,a))
  }
  return span.map(Math.sqrt)
}

// Within 11 m along each axis, use a fixed rise threshold across both meshes.
function steepCells(x,z,before,after){
  const raw=[],refined=[]
  for(let j=-22;j<22;j++)for(let i=-22;i<22;i++){
    const u=x+i*.5,v=z+j*.5
    const a=ground(u,v),b=ground(u+.5,v),c=ground(u,v+.5),d=ground(u+.5,v+.5)
    if(Math.max(Math.abs(a-b),Math.abs(a-c),Math.abs(b-d),Math.abs(c-d))<=2.1)continue
    const k=i+56+(j+56)*radius
    raw.push(before[k])
    refined.push(after[k])
  }
  return {raw,refined}
}

test('subdivision shortens stretched DEM triangles at every Fish Creek wall preview',t=>{
  // The flat sampler gives the original quarter-metre mesh. Project both
  // meshes back onto the same measured surface before any shader offsets.
  const fixed=escarpment(()=>0)(0,0),adaptive=escarpment(ground)
  assert.equal(fixed.userData.vertices,side*side)
  assert.equal(fixed.drawRange.count,6*(side-1)**2)
  const all=[],fine=[]
  for(let i=1;i<=5;i++){
    const start=inspectionStart('wall'+i)
    const x=Math.floor(start.x*2)/2,z=Math.floor(start.z*2)/2
    const mesh=adaptive(x,z)
    checkMesh(mesh)
    const {raw,refined}=steepCells(x,z,spans(fixed,x,z),spans(mesh,x,z))
    assert.ok(raw.length>100,'insufficient steep coverage at wall'+i)
    assert.ok(refined.every((v,j)=>v>0&&v<raw[j]*.5),'long edge at wall'+i)
    all.push(...raw)
    fine.push(...refined)
  }
  function summary(a){
    a.sort((a,b)=>a-b)
    return [.5,.95].map(q=>a[Math.floor(a.length*q)].toFixed(3)).join(' / ')
  }
  t.diagnostic(all.length+' steep cells, median / p95 longest edge (m) '+summary(all)+' → '+summary(fine))
})

test('a diagonal face can change strike without changing its sample count',()=>{
  let slope=1.5
  const update=escarpment((x,z)=>2*x+slope*z)
  function sample(revision){
    const g=update(0,0,revision),p=g.attributes.position,ix=g.index.array
    let count=0,tall=0
    const y=i=>.25*(2*p.getX(i)+slope*p.getZ(i))
    for(let i=0;i<g.drawRange.count;i+=3){
      const a=ix[i],b=ix[i+1],c=ix[i+2]
      if(Math.max(Math.abs(p.getX(a)),Math.abs(p.getZ(a)))>=16)continue
      const h=Math.max(y(a),y(b),y(c))-Math.min(y(a),y(b),y(c))
      if(h>.25)tall++
      count++
    }
    assert.ok(count>1000)
    checkMesh(g)
    return {n:g.userData.vertices,faces:g.drawRange.count,tall:tall/count}
  }
  const same=sample(0)
  slope=-1.5
  const opposite=sample(1)
  assert.equal(same.n,opposite.n)
  assert.equal(same.faces,opposite.faces)
  assert.equal(same.tall,0)
  assert.ok(opposite.tall<.30,'most triangles should follow the contour')
})
