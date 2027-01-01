import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DataArrayTexture,Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'

async function prepare(scan){
  const bytes=readFileSync('public/defender/1997.glb')
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const file=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const original=file.parser.json.materials.find(m=>m.name==='Roof_Color')
  const {root}=rigDefender(file.scene,()=>0,scan)
  const part=name=>root.children.find(m=>m.material?.name===name)
  return {roof:part('Roof_Color'),enamel:part('BodyColour_Mat1'),original}
}
function shader(m){
  const program={...ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(program)
  return program
}

test('moulded roof preserves the supplied warm white, recesses and both rounded side apertures',async()=>{
  const {roof,original}=await prepare()
  const m=roof.material
  assert.deepEqual(m.color.toArray(),original.pbrMetallicRoughness.baseColorFactor.slice(0,3))
  assert.equal(m.metalness,0)
  const f0=m.specularIntensity*((m.ior-1)/(m.ior+1))**2
  assert.ok(f0>.032&&f0<.042&&m.roughness>.33&&m.roughness<.55)
  const ray=new Raycaster()
  for(const side of [-1,1])for(const z of [.79,1.12,1.45]){
    const y=1.875+.018*z
    const hit=h=>{
      ray.set(new Vector3(side,h,z),new Vector3(-side,0,0))
      return ray.intersectObject(roof,false).some(q=>q.distance<.45)
    }
    assert.ok(!hit(y)&&hit(y+.08)&&hit(y-.08))
    assert.ok(hit(1.791+.0094*z+.016))
  }
})

test('roof and enamel use the completed probe and sample the same filtered finish scan',async()=>{
  for(const scan of [undefined,new Texture(),new DataArrayTexture()]){
    const {roof,enamel}=await prepare(scan)
    const paint=shader(enamel.material),plastic=shader(roof.material)
    assert.equal(enamel.material.color.getHex(),0x456554)
    assert.ok(enamel.material.clearcoatRoughness<roof.material.roughness)
    assert.equal(plastic.uniforms.surroundings,roof.material.userData.probe)
    for(const s of [paint,plastic]){
      assert.equal(s.uniforms.paintDetail?.value,scan)
      assert.equal(s.fragmentShader.includes('sampler2DArray paintDetail'),!!scan?.isDataArrayTexture)
    }
    assert.ok(paint.fragmentShader.indexOf('vec3 coatShift=')>0)
    assert.ok(paint.fragmentShader.indexOf('panelRay+coatShift')>paint.fragmentShader.indexOf('vec3 coatShift='))
    assert.ok(!plastic.fragmentShader.includes('reflectedLight.directDiffuse*='))
  }
})
