import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {escarpment} from '../src/escarpment.js'
import {inspectionStart} from '../src/inspection.js'
import {unpack} from '../src/decode.js'
import {gorgeSide} from '../src/gorge.js'

// Mirror the inner shader on the CPU. Extract the actual intervals so
// changing a fade distance exercises the same pre-displacement topology.
const shader=readFileSync(new URL('../src/clipmap.js',import.meta.url),'utf8').replace(/\s+/g,'')
const bands=[...shader.matchAll(/f-=mod\(f,([\d.]+)\)\*smoothstep\(([\d.]+),([\d.]+),radius\)/g)]
  .map(m=>m.slice(1).map(Number))
function fold(q,r){
  for(const [step,a,b] of bands){
    const u=Math.max(0,Math.min(1,(r-a)/(b-a)))
    q-=(q-step*Math.floor(q/step))*u*u*(3-2*u)
  }
  return q*.25
}

test('the four detail bands move toward a common northeast post',()=>{
  assert.deepEqual(bands.map(b=>b[0]),[.125,.25,.50,1])
  assert.ok(shader.includes('vec2toward=vec2(-1.,1.);vec2f=position.xz*toward;'))
  assert.ok(shader.includes('abs((modelMatrix[3].xz-center)+floor(f)*toward*gridStep)'))
  assert.ok(shader.includes('q+=(f*toward-position.xz)*gridStep;'))
})

const file=name=>readFileSync(new URL('../public/land/'+name,import.meta.url))
function gorgeAt(z){
  const layer=Math.floor((z+4608)/1536)
  const posts=unpack(inflateSync(file('gorge'+layer+'.bin')),gorgeSide)
  return (a,b)=>posts[(b+4608-1536*layer)*2*gorgeSide+(a-31872)*2]
}

// Hold the continuous centre fixed while the CPU anchor shifts. A hidden
// diagonal swap moves the interpolated height even if all corners match.
function checkShifts(x,z,cx,cz,shifts,height=gorgeAt(z)){
  const update=escarpment(height)
  const ids=new Map()
  function triangles(dx,dz){
    const g=update(x+dx,z+dz),p=g.attributes.position,idx=g.index.array
    const n=g.userData.vertices
    const xs=new Float32Array(n),zs=new Float32Array(n),keys=new Uint32Array(n)
    for(let i=0;i<n;i++){
      const u=-p.getX(i),v=p.getZ(i)
      const r=Math.max(Math.abs(dx-cx-.25*Math.floor(u)),Math.abs(dz-cz+.25*Math.floor(v)))
      xs[i]=Math.fround(x+dx-fold(u,r))-x
      zs[i]=Math.fround(z+dz+fold(v,r))-z
      // These float32 coordinates are multiples of 1/16384 m. Give each
      // distinct projected point one shared ID across all mesh anchors.
      const key=(xs[i]+30)*16384*1048576+(zs[i]+30)*16384
      let id=ids.get(key)
      if(id===undefined){id=ids.size;ids.set(key,id)}
      keys[i]=id
    }
    const faces=new Set()
    for(let k=0;k<g.drawRange.count;k+=3){
      const i=idx[k],j=idx[k+1],l=idx[k+2]
      let a=keys[i],b=keys[j],c=keys[l]
      if(a===b||b===c||a===c)continue // fully collapsed
      const det=(zs[j]-zs[i])*(xs[l]-xs[i])-(xs[j]-xs[i])*(zs[l]-zs[i])
      if(!(det>=0))assert.fail('inverted facet after morph')
      // Exclude only the moving outer strip, beyond the last refinement.
      if(Math.max(Math.abs(xs[i]+xs[j]+xs[l]),Math.abs(zs[i]+zs[j]+zs[l]))>=3*26)continue
      // Canonical cyclic order. Integer keys avoid allocating and comparing
      // a million strings. Reserve 19 bits for the first point and 17 per
      // offset to its neighbours in row-major order.
      if(b<a&&b<c){const tmp=a;a=b;b=c;c=tmp}
      else if(c<a&&c<b){const tmp=a;a=c;c=b;b=tmp}
      if(a>=524288||b-a>=131072||c-a>=131072)assert.fail('unexpected projected vertex or ID overflow')
      const key=(a*131072+(b-a))*131072+(c-a)
      if(faces.has(key))assert.fail('duplicate triangle')
      faces.add(key)
    }
    return faces
  }
  const base=triangles(0,0)
  assert.ok(base.size>2*(42/.25)**2,'expected refinement within the overlap')
  for(const [dx,dz] of shifts){
    const prior=triangles(dx,dz)
    assert.equal(prior.size,base.size,'projected face count at '+[dx,dz])
    for(const key of prior)if(!base.has(key))assert.fail('changed diagonal at '+[dx,dz])
  }
  return base.size
}

test('all surviving wall 2 triangles match across X, Z and simultaneous half-metre snaps',t=>{
  const s=inspectionStart('wall2')
  const n=checkShifts(Math.round(s.x*2)*.5,Math.round(s.z*2)*.5,0,0,[[-.5,0],[0,-.5],[-.5,-.5]])
  t.diagnostic(n+' shared projected triangles, including transition fans')
})

test('a Z snap at the west plates preserves triangles promoted by a steep outer cell',t=>{
  // Freeze this actual platesWest anchor independently of the camera preset.
  // The cell at the outer limit can promote two neighbours. Before a Z snap
  // the 26 m window ends 0.5 m sooner, so topology can change at +24.5 m.
  // A 25 m fade endpoint left 13 extra points near (-13, +24.5) here.
  const n=checkShifts(32610,-1425,.5-1/256,0,[[0,-.5]])
  t.diagnostic(n+' shared projected triangles at a near-corner phase')
})

function regionalAt(site){
  // Bilinearly sample one regional tile at half-metre intervals, as in land.js.
  const s=inspectionStart(site)
  const x=Math.round(s.x*2)*.5,z=Math.round(s.z*2)*.5
  const [i,j,k]=JSON.parse(file('index.json')).find(([a,b])=>a===Math.floor(x/2048)&&b===Math.floor(z/2048))
  const side=2048/k+1,posts=unpack(inflateSync(file(i+'_'+j+'.bin')),side)
  function height(a,b){
    const u=(a-i*2048)/k,v=(b-j*2048)/k,l=Math.floor(u),m=Math.floor(v)
    const r=l+m*side,f=u-l,g=v-m
    return (posts[r]*(1-f)+posts[r+1]*f)*(1-g)+(posts[r+side]*(1-f)+posts[r+side+1]*f)*g
  }
  return {height,k,x,z}
}

test('an X snap on a regional sandstone page keeps the same projected rock surface',t=>{
  const {height,k,x,z}=regionalAt('sandstone')
  const n=checkShifts(x,z,0,.5-1/256,[[-.5,0]],height)
  t.diagnostic(n+' shared projected triangles on a '+k+' m DEM')
})


test('anisotropic cells keep every surviving triangle at Canyon Sin Nombre',t=>{
  const {height,x,z}=regionalAt('sinNombre')
  const g=escarpment(height)(x,z),p=g.attributes.position,idx=g.index.array
  let fine=0
  for(let k=0;k<g.drawRange.count;k+=3){
    const a=idx[k],b=idx[k+1],c=idx[k+2]
    const dx=Math.max(p.getX(a),p.getX(b),p.getX(c))-Math.min(p.getX(a),p.getX(b),p.getX(c))
    const dz=Math.max(p.getZ(a),p.getZ(b),p.getZ(c))-Math.min(p.getZ(a),p.getZ(b),p.getZ(c))
    if(dx===1/16&&dz>=1/4)fine++ // 1.5625 cm X spacing and at least 6.25 cm Z
  }
  assert.ok(fine>1000,'missing fine, narrow X cells on the steep west wall')
  assert.ok(g.userData.vertices<160000,'over-refined along the shelf')
  const n=checkShifts(x,z,0,0,[[-.5,0],[0,-.5],[-.5,-.5]],height)
  t.diagnostic(n+' shared projected triangles across the inclined beds, '+fine+' narrow X faces')
})

test('an X snap at wall 1 has no inverted sliver at the end of the 12.5 cm collapse',()=>{
  // At this phase the X component of a square fan can round to its target
  // before Z, putting an edge beyond its neighbour if the diagonal is wrong.
  checkShifts(32840.5,-3326,0,.32,[[-.5,0]])
})

test('the third neighbour promotion survives a Z snap at the buttress',()=>{
  // Without one extra half-metre of DEM samples, the old window dropped
  // six projected faces near 24 m before the last collapse had finished.
  checkShifts(32894.5,-3215.5,.10,0,[[0,-.5]])
})

test('directional promotions along the ledges do not reach the outer collapse',()=>{
  // The extra DEM row alone left twenty unmatched faces in this phase.
  checkShifts(32581,-1429,.4,0,[[0,-.5]])
})

test('diagonal walls preserve world-space triangles through the Wind Caves and tower snaps',()=>{
  for(const name of ['lower','tip','platesSouth']){
    const s=inspectionStart(name)
    const x=Math.round(2*s.x)*.5,z=Math.round(2*s.z)*.5
    checkShifts(x,z,0,0,[[-.5,0],[0,-.5],[-.5,-.5]])
  }
})

test('a 32 by 4 shelf stays stitched halfway through the finest morph',()=>{
  const x=32610,z=-1425
  // Rise over the two half-metres nearest the inflection is 3.05 m
  // in X and -0.31 m in Z. The SW–NE diagonal would add both rises.
  const ridge=(u,v)=>3.6*Math.tanh(2.5*(u-x-10))-.62*(v-z)
  const g=escarpment(ridge)(x,z),p=g.attributes.position
  let fine=0
  for(let i=0;i<g.userData.vertices;i++){
    if(p.getX(i)>39&&p.getX(i)<40&&p.getZ(i)>=0&&p.getZ(i)<2)fine++
  }
  assert.equal(fine,15*4,'expected a full quarter-metre strip with 32 by 4 subdivisions')
  // The 10 m anchor minus 0.225 m places the cell at r = 9.775 m.
  // The finest interval is then exactly half collapsed during a Z snap.
  const [,start,end]=bands[0]
  const phase=10-.5*(start+end)
  assert.ok(phase>0&&phase<.5)
  checkShifts(x,z,phase,0,[[0,-.5]],ridge)
  const across=(u,v)=>ridge(x+v-z,z+u-x)
  checkShifts(x,z,0,phase,[[-.5,0]],across)
})
