import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MathUtils,Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'

const bytes=readFileSync(new URL('../public/defender/1997.glb',import.meta.url))
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)
const {scene,parser:{json}}=await loader.parseAsync(buffer,'')
const ids=new Map()
scene.traverse(m=>{if(m.isMesh)ids.set(m.userData.sourceId,m.name)})
const {root}=rigDefender(scene)
root.updateMatrixWorld(true)
const piece=id=>root.getObjectByName(ids.get(id))
const plate=piece(163)

// Mirror the approximate bonnet edge used for wing reflections. Compare
// the predicted obstruction with the actual bonnet and vent triangles.
function blocked(p,d){
  const {smoothstep}=MathUtils
  const inward=.238*d.z-Math.sign(p.x)*d.x
  const along=Math.max(0,Math.abs(p.x)-.792-.238*p.z)/Math.max(.04,inward)
  const q=p.clone().addScaledVector(d,along)
  const top=1.248-.055*(q.z+.64)**2
  const blur=.012+along*plate.material.roughness**2
  return smoothstep(inward,.04,.25)*smoothstep(q.z,-1.75,-1.63)*
    (1-smoothstep(q.z,-.57,-.47))*(1-smoothstep(q.y,top-blur,top+blur))
}

test('wing chequer plate keeps the original finish and uses the completed landscape reflection',()=>{
  const m=plate.material
  const original=json.materials.find(o=>o.name==='MetalDiamond_Y_Mat1')
  assert.equal(m.name,original.name)
  assert.ok(m.map&&m.normalMap)
  assert.equal(m.roughness,original.pbrMetallicRoughness.roughnessFactor)
  assert.equal(m.metalness,original.pbrMetallicRoughness.metallicFactor)
  assert.deepEqual([...ids.keys()].filter(id=>piece(id).material===m),[163])

  const shader={...ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(shader)
  assert.ok(m.userData.probe)
  assert.equal(shader.uniforms.surroundings,m.userData.probe)
  assert.match(shader.fragmentShader,/probeOr\(trimSky,radiance\)/)
  assert.match(shader.fragmentShader,/abs\(platePoint\.x\)-\.792-\.238\*platePoint\.z/)
  assert.match(shader.fragmentShader,/1\.248-\.055\*\(q\.z\+\.64\)\*\(q\.z\+\.64\)/)
  assert.match(shader.fragmentShader,/radiance=mix\(radiance,bonnet,\.82\*blocked\)/)
})

test('the taper estimate agrees with GLB bonnet intersections from grazing and elevated viewpoints',t=>{
  // The first view is the starting camera in local chassis metres. The
  // others cover front and rear obliques and open-sky reflections.
  const views=[[1.678,-1.435],[3.5,-3.8],[4,1],[7.1,-1.435],[2.7,5]]
  const bonnet=[piece(120),piece(127)]
  const ray=new Raycaster()
  const down=new Vector3(0,-1,0)
  for(const sign of [-1,1]){
    let hits=0,total=0,matches=0
    for(let z=-1.63;z<-.63;z+=.05)for(let x=.47;x<.77;x+=.025){
      ray.set(new Vector3(sign*x,1.4,z),down)
      const [surface]=ray.intersectObject(plate,false)
      if(!surface||surface.normal.y<.98)continue
      const p=surface.point
      const n=surface.normal.clone().normalize()
      for(const [y,z0] of views){
        const eye=new Vector3(sign*9.39,y,z0)
        const d=p.clone().sub(eye).normalize().reflect(n)
        ray.set(p.clone().addScaledVector(d,.002),d)
        const hit=ray.intersectObjects(bonnet,false).length>0
        if(hit)hits++
        if(hit===(blocked(p,d)>.5))matches++
        total++
      }
    }
    assert.ok(hits>400)
    assert.ok(total-hits>150)
    assert.ok(matches/total>.95)
    t.diagnostic(`Wing ${sign} correctly classified ${matches} of ${total} reflections`)
  }
})
