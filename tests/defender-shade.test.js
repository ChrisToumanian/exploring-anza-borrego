import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {DataArrayTexture,Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {rigDefender} from '../src/defender.js'

async function model(scan){
  const file=readFileSync(new URL('../public/defender/1997.glb',import.meta.url))
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')
  return rigDefender(scene,()=>0,scan).root
}
function prepare(material){
  const shader={...ShaderLib.physical,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('each door recess follows a real gap in the supplied exterior, including the inclined pillar',async()=>{
  const root=await model()
  const paint=root.children.filter(m=>m.material?.name==='BodyColour_Mat1')
  const ray=new Raycaster()
  // Cast normal to the sides in the baked vehicle frame. The centre of
  // each reveal is open and there is paint 13 mm either side of it.
  for(const side of [-1,1])for(const y of [.64,.85,1.02,1.16,1.29,1.36,1.44,1.52,1.6,1.72]){
    const front=-.479-.013*Math.min(y-.624,.69)+.476*Math.max(0,y-1.321)
    const rear=.403-.020*Math.min(y-.624,.55)-.009*Math.max(0,y-1.174)
    for(const centre of [front,rear]){
      const cover=[-.013,0,.013].map(d=>{
        ray.set(new Vector3(side,y,centre+d),new Vector3(-side,0,0))
        return ray.intersectObjects(paint,false).some(hit=>hit.distance<.4)
      })
      assert.deepEqual(cover,[true,false,true],'door joint at '+[side,y,centre])
    }
  }
})

test('filtered canyon light reuses the varnish capture and preserves untextured, single and array paint variants',async()=>{
  const keys=new Set()
  for(const scan of [undefined,new Texture(),new DataArrayTexture()]){
    const root=await model(scan)
    const material=name=>root.children.find(m=>m.material?.name===name).material
    const body=material('BodyColour_Mat1')
    assert.equal(body.color.getHex(),0x456554)
    assert.ok(body.clearcoat>0&&body.clearcoatRoughness>.09)
    const {fragmentShader:s,uniforms}=prepare(body)
    keys.add(body.customProgramCacheKey())
    assert.equal(uniforms.surroundings,body.userData.probe)
    assert.equal(uniforms.paintDetail?.value,scan)
    if(scan?.isDataArrayTexture){
      assert.match(s,/sampler2DArray paintDetail/)
      assert.match(s,/texture\(paintDetail,vec3\(uv,2\.\),bias\)/)
    }else assert.doesNotMatch(s,/sampler2DArray paintDetail/)
    assert.equal(s.split('uniform samplerCube surroundings').length,2)
    assert.ok(s.includes('clearcoatRadiance=mix('))
    assert.ok(s.indexOf('vec3 bounce=')>s.indexOf('#include <lights_fragment_maps>'))
    assert.ok(s.indexOf('irradiance=mix(')<s.indexOf('#include <lights_fragment_end>'))
    assert.ok(s.includes('reflectedLight.indirectDiffuse*=exposure'))
    assert.ok(!s.includes('reflectedLight.directDiffuse*=exposure'))
    const arch=prepare(material('PlasticRoughBlack_Y_Mat1'))
    assert.ok(arch.vertexShader.includes('archDeposit=')&&arch.fragmentShader.includes('archDeposit);'))
    assert.ok(material('Roof_Color').color.r>.7)
    assert.equal(material('Smoke glass').transparent,false)
  }
  assert.equal(keys.size,3)
})
