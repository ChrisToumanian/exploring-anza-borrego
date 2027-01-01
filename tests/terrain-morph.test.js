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

test('the three detail bands move toward a common northeast post',()=>{
  assert.deepEqual(bands.map(b=>b[0]),[.25,.50,1])
  assert.ok(shader.includes('vec2toward=vec2(-1.,1.);vec2f=position.xz*toward;'))
  assert.ok(shader.includes('abs((modelMatrix[3].xz-center)+floor(f)*toward*gridStep)'))
  assert.ok(shader.includes('q+=(f*toward-position.xz)*gridStep;'))
})

// Wall 2 has steep cells in every detail band. Keep the centre fixed at
// the instant the mesh origin changes. A hidden diagonal swap still moves
// the interpolated height inside a non-planar quad with identical corners.
test('all surviving wall 2 triangles match across X, Z and simultaneous half-metre snaps',t=>{
  const s=inspectionStart('wall2')
  const x=Math.round(s.x*2)*.5,z=Math.round(s.z*2)*.5
  const layer=Math.floor((z+4608)/1536)
  const posts=unpack(inflateSync(readFileSync(new URL('../public/land/gorge'+layer+'.bin',import.meta.url))),gorgeSide)
  const update=escarpment((a,b)=>posts[(b+4608-1536*layer)*2*gorgeSide+(a-31872)*2])
  function triangles(dx,dz){
    const g=update(x+dx,z+dz),p=g.attributes.position,idx=g.index.array
    const n=g.userData.vertices
    const xs=new Float32Array(n),zs=new Float32Array(n),keys=new Float64Array(n)
    for(let i=0;i<n;i++){
      const u=-p.getX(i),v=p.getZ(i)
      const r=Math.max(Math.abs(dx-.25*Math.floor(u)),Math.abs(dz+.25*Math.floor(v)))
      xs[i]=Math.fround(x+dx-fold(u,r))-x
      zs[i]=Math.fround(z+dz+fold(v,r))-z
      // At this location both world coordinates are float32 multiples
      // of 1/4096 m. The 56 m patch fits in 18 bits per axis.
      keys[i]=(xs[i]+30)*4096*262144+(zs[i]+30)*4096
    }
    const faces=new Set()
    for(let k=0;k<g.drawRange.count;k+=3){
      const i=idx[k],j=idx[k+1],l=idx[k+2]
      const a=keys[i],b=keys[j],c=keys[l]
      if(a===b||b===c||a===c)continue // fully collapsed
      const det=(zs[j]-zs[i])*(xs[l]-xs[i])-(xs[j]-xs[i])*(zs[l]-zs[i])
      if(!(det>=0))assert.fail('inverted facet after morph')
      // X rounds to 3.9 mm here while Z rounds to .24 mm. Collinear
      // points can survive briefly as they converge toward a lattice post.
      // Exclude only the moving outer strip, beyond the last refinement.
      if(Math.max(Math.abs(xs[i]+xs[j]+xs[l]),Math.abs(zs[i]+zs[j]+zs[l]))>=3*21)continue
      const key=a<b&&a<c?a+','+b+','+c:b<c?b+','+c+','+a:c+','+a+','+b
      if(faces.has(key))assert.fail('duplicate triangle')
      faces.add(key)
    }
    return faces
  }
  const base=triangles(0,0)
  assert.ok(base.size>2*(42/.25)**2,'expected refinement within the overlap')
  for(const [dx,dz] of [[-.5,0],[0,-.5],[-.5,-.5]]){
    const prior=triangles(dx,dz)
    assert.equal(prior.size,base.size)
    for(const key of prior)if(!base.has(key))assert.fail('changed diagonal at '+[dx,dz])
  }
  t.diagnostic(base.size+' shared projected triangles, including transition fans')
})
