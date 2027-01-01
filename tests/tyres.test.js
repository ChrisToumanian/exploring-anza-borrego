import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {LinearMipmapLinearFilter,Mesh,Raycaster,RepeatWrapping,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'
import {radius} from '../src/drive.js'

async function vehicle(){
  const bytes=readFileSync('public/defender/1997.glb')
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  let source
  scene.traverse(m=>{if(m.userData.sourceId===6)source=m.material})
  const {map,normalMap}=source
  const {root,update}=rigDefender(scene)
  const pairs=['FL','FR','RL','RR'].map(id=>root.getObjectByName(id).children[0].children)
  return {map,normalMap,pairs,update}
}
function program(m){
  const shader={...ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(shader)
  return shader
}

test('all four supplied tyres preserve their real tread depths and original atlas maps',async()=>{
  const {pairs,map,normalMap}=await vehicle()
  assert.ok(map&&normalMap&&map!==normalMap)
  const ray=new Raycaster()
  for(const [tyre,rim] of pairs){
    assert.equal(tyre.material.map,map)
    assert.equal(tyre.material.normalMap,normalMap)
    assert.equal(tyre.material.metalness,0)
    assert.ok(rim.material.metalness>.8)
    const geo=tyre.geometry
    assert.equal(geo.index.count,7774*3)
    assert.equal(geo.attributes.color.itemSize,4)
    geo.computeBoundingBox()
    assert.ok(Math.abs(geo.boundingBox.getSize(new Vector3()).x-.300)<.001)
    // Intersect the central tread in the wheel's own frame. The footprint
    // follows the high pads while the channels sit several mm below them.
    const local=new Mesh(geo,tyre.material)
    const radii=Array.from({length:96},(_,i)=>{
      const a=i*Math.PI/48
      const dir=new Vector3(0,Math.sin(a),Math.cos(a))
      ray.set(dir.clone().multiplyScalar(.5),dir.negate())
      return .5-ray.intersectObject(local,false)[0].distance
    })
    assert.ok(Math.abs(Math.max(...radii)-radius)<.001)
    assert.ok(Math.max(...radii)-Math.min(...radii)>.006)
  }
})

test('wheel-local wear shares one mipmapped texture without replacing the rim shader',async()=>{
  const {pairs,update}=await vehicle()
  const first=program(pairs[0][0].material)
  const texture=first.uniforms.rubberGrain.value
  assert.equal(texture.wrapS,RepeatWrapping)
  assert.equal(texture.wrapT,RepeatWrapping)
  assert.equal(texture.minFilter,LinearMipmapLinearFilter)
  assert.equal(texture.generateMipmaps,true)
  assert.ok(texture.image.data.some(x=>x<40)&&texture.image.data.some(x=>x>215))
  const version=texture.version
  const copy=texture.image.data.slice()
  for(const speed of [4,-4]){
    update({dt:.1,speed,brake:0,steer:.23,offsets:[.08,-.08,.02,-.02]})
    for(const [tyre,rim] of pairs){
      const rubber=program(tyre.material),alloy=program(rim.material)
      assert.equal(rubber.uniforms.rubberGrain.value,texture)
      assert.equal(alloy.uniforms.rubberGrain,undefined)
      assert.equal(alloy.uniforms.axleFrame,rubber.uniforms.axleFrame)
      assert.match(rubber.vertexShader,/tyrePosition=vec4\(position\.yz,/)
      assert.match(rubber.fragmentShader,/textureGrad\(rubberGrain,/)
      assert.match(rubber.fragmentShader,/#include <normal_fragment_maps>[\s\S]*normal=normalize\(normal\+arc/)
      assert.match(alloy.fragmentShader,/textureLod\(surroundings,/)
    }
  }
  assert.equal(texture.version,version)
  assert.deepEqual(texture.image.data,copy)
})
