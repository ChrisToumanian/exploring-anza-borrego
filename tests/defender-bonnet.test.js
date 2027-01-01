import test from 'node:test'
import assert from 'node:assert/strict'
import {MathUtils,MeshPhysicalMaterial,ShaderLib,Vector3} from 'three'
import {finishPaint} from '../src/paint.js'

const {smoothstep}=MathUtils
function widen(y,z,spread,dx,dy){
  const bonnet=smoothstep(y,1.08,1.17)*(1-smoothstep(z,-.76,-.53))
  const width=bonnet*Math.min(.015,1.85*spread)
  return Math.max(1,width/Math.max(1e-6,dx.length(),dy.length()))
}

test('flat bonnet overlaps the four clearcoat taps without another texture read',t=>{
  const m=finishPaint(new MeshPhysicalMaterial())
  const shader={...ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(shader)
  const fs=shader.fragmentShader
  assert.equal(fs.match(/textureGrad\(surroundings,/g).length,4)
  assert.match(fs,/float coatWidth=bonnet\*min\(\.015,1\.85\*spread\)/)
  assert.match(fs,/vec3 dx=dFdx\(ray\)[\s\S]*dx\*=widen;\s*dy\*=widen;[\s\S]*textureGrad\(surroundings,/)

  // Cast against part 120 at (859,800), (860,800), (859,801) from
  // the 1701×1097 bonnet capture. Use the original geometric normals,
  // before the scan adds any higher-frequency variation.
  const ray=new Vector3(.5906369,.6236815,-.5120248)
  const dx=new Vector3(.5911694,.623772,-.5112995).sub(ray)
  const dy=new Vector3(.5901501,.6243637,-.5117547).sub(ray)
  const spread=.42*m.clearcoatRoughness**2
  const gain=widen(1.235,-1.080,spread,dx,dy)

  // On the +Y face, coordinates are (x/y,z/y). Compare the angular
  // distance between adjacent taps with the wider of the two gradients.
  const texels=d=>96*Math.hypot(d.x-ray.x*d.y/ray.y,d.z-ray.z*d.y/ray.y)/ray.y
  const before=Math.max(texels(dx),texels(dy))
  const after=gain*before
  const taps=[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]].map(a=>new Vector3(...a).multiplyScalar(spread))
  const gaps=taps.map(a=>Math.min(...taps.filter(b=>b!==a).map(b=>texels(b.clone().sub(a)))))
  t.diagnostic('Footprint in texels '+before.toFixed(2)+' to '+after.toFixed(2)+', widest nearest gap '+Math.max(...gaps).toFixed(2))
  assert.ok(before<.5)
  assert.ok(after>Math.max(...gaps)&&after<3)
})

test('distant views, strong bends, front grille and doors retain their native gradients',()=>{
  const dx=new Vector3(.001,0,0),dy=new Vector3(0,.001,0)
  const spread=.42*.113**2
  assert.equal(widen(.93,-1.7,spread,dx,dy),1)
  assert.equal(widen(1.5,-.45,spread,dx,dy),1)
  assert.equal(widen(1.3,.72,spread,dx,dy),1)
  assert.equal(widen(1.21,-1.3,.022,new Vector3(.016,0,0),dy),1)
  assert.ok(Number.isFinite(widen(1.21,-1.3,.022,new Vector3(),new Vector3())))
})
