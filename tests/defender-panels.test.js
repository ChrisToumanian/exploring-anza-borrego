import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'

const bytes=readFileSync('public/defender/1997.glb')
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const {root}=rigDefender(scene)
const ids=new Map()
scene.traverse(m=>{if(m.isMesh)ids.set(m.name,m.userData.sourceId)})
function first(from,direction){
  const ray=new Raycaster(new Vector3(...from),new Vector3(...direction))
  const [hit]=ray.intersectObjects(root.children,false)
  return {id:ids.get(hit.object.name),point:hit.point,material:hit.object.material}
}
function program(material){
  const shader={...ShaderLib.physical,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader.fragmentShader
}

test('the door and wing shading align with both original grips and arch mouldings',()=>{
  for(const side of [-1,1]){
    const hit=(y,z)=>first([side,y,z],[-side,0,0])
    const grip=hit(1.014,.2035),door=hit(1.04,.2035)
    assert.equal(grip.id,171)
    assert.equal(door.id,174)
    assert.ok(Math.abs(side*(grip.point.x-door.point.x)-.034)<.002)
    assert.equal(hit(.993,1.189).id,146)
    assert.equal(hit(1.025,1.189).id,144)
    assert.equal(hit(.993,-1.189).id,155)
    assert.equal(hit(1.025,-1.189).id,158)
    const shader=program(door.material)
    assert.match(shader,/abs\(pz-\.2035\)/)
    assert.match(shader,/float archShade=/)
    const crown=shader.indexOf('vec3 crown=')
    assert.ok(crown>=0&&crown<shader.indexOf('#include <clearcoat_normal_fragment_begin>'))
    assert.equal(door.material.color.getHex(),0x456554)
  }
})

test('the roof hatch shading follows the real 728 by 422 mm aperture and 20 mm back return',()=>{
  const top=(x,z)=>first([x,3,z],[0,-1,0]).id
  assert.equal(top(0,.294),81)
  for(const sign of [-1,1]){
    assert.equal(top(.357*sign,.294),83)
    assert.equal(top(.371*sign,.294),88)
    assert.equal(top(0,.294+.204*sign),83)
    assert.equal(top(0,.294+.219*sign),88)
  }
  const rear=y=>first([.60,y,3],[0,0,-1])
  const lip=rear(1.820),skin=rear(1.879)
  assert.equal(lip.id,88)
  assert.equal(skin.id,88)
  assert.ok(Math.abs(lip.point.z-skin.point.z-.020)<.002)
  const shader=program(skin.material)
  assert.match(shader,/float hatch=/)
  assert.match(shader,/float backReturn=/)
  assert.ok(!shader.includes('totalEmissiveRadiance+='))
})
