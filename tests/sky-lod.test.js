import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DataTexture,PMREMGenerator,Scene,WebGLRenderTarget} from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {light,sunsetAtlas,sunsetAngle,sunsetAir} from '../src/light.js'
import {shoreLight} from '../src/salton.js'

test('the Low sky files decode as finite 1024 × 512 linear HDR panoramas',()=>{
  for(const name of ['sunset','sky']){
    const bytes=readFileSync(new URL('../public/materials/'+name+'-low.hdr',import.meta.url))
    assert.ok(bytes.length<1600000)
    const {width,height,data}=new HDRLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length))
    assert.deepEqual([width,height],[1024,512])
    assert.equal(data.byteLength,4*1024*1024)
    assert.ok(data.every(v=>v<0x7c00))
  }
})

function fixture(t){
  const scene=new Scene(),files=[],releases=[]
  t.mock.method(HDRLoader.prototype,'loadAsync',async name=>{
    files.push(name)
    const sky=new DataTexture(new Uint16Array(4),1,1)
    sky.addEventListener('dispose',()=>releases.push(name))
    return sky
  })
  t.mock.method(PMREMGenerator.prototype,'fromEquirectangular',()=>{
    const target=new WebGLRenderTarget(1,1)
    target.addEventListener('dispose',()=>releases.push('PMREM'))
    return target
  })
  t.after(()=>{sunsetAtlas.value=null})
  return {scene,files,releases}
}

test('the dome and lake use the same horizon response with just the two sky samples',async t=>{
  const {scene}=fixture(t)
  const illuminate=await light(scene,{},undefined,0)
  const dome=scene.getObjectByName('Fixed sunset').material
  assert.ok(shoreLight.includes(sunsetAir))
  assert.match(shoreLight,/lowSky\(textureLod\(lakeSky,uv/)
  assert.ok(dome.fragmentShader.includes(sunsetAir))
  assert.match(dome.fragmentShader,/lowSky\(texture2D\(atlas,uv/)
  assert.equal(dome.fragmentShader.match(/texture2D\(/g).length,2)
  await illuminate.setQuality(3)
  assert.equal(scene.getObjectByName('Fixed sunset').material,dome)
})

test('Low promotes both sky textures and filtered lighting once after a higher preset is requested',async t=>{
  const {scene,files,releases}=fixture(t)
  const illuminate=await light(scene,{},undefined,0)
  assert.deepEqual(files,['/materials/sunset-low.hdr','/materials/sky-low.hdr'])
  const {uniforms:u}=scene.getObjectByName('Fixed sunset').material
  const sky=u.atlas.value,clouds=u.cloudAtlas.value,environment=scene.environment
  assert.equal(u.offset.value,sunsetAngle)
  assert.equal(u.atlas,sunsetAtlas)
  assert.equal(await illuminate.setQuality(0),false)
  const first=illuminate.setQuality(1),second=illuminate.setQuality(3)
  assert.equal(u.atlas.value,sky)
  await Promise.all([first,second])
  assert.notEqual(u.atlas.value,sky)
  assert.notEqual(u.cloudAtlas.value,clouds)
  assert.notEqual(scene.environment,environment)
  assert.deepEqual(releases.sort(),[...files.slice(0,2),'PMREM'].sort())
  assert.equal(await illuminate.setQuality(0),false)
  assert.equal(await illuminate.setQuality(2),false)
  assert.deepEqual(files.slice(2),['/materials/sunset.hdr','/materials/sky.hdr'])
})

test('returning to Low before the download resolves keeps the smaller atlas active',async t=>{
  const {scene,releases}=fixture(t)
  const illuminate=await light(scene,{},undefined,0)
  const old=scene.environment
  const pending=illuminate.setQuality(2)
  await illuminate.setQuality(0)
  assert.equal(await pending,false)
  assert.equal(old,scene.environment)
  assert.equal(releases.length,2)
  assert.equal(await illuminate.setQuality(3),true)
})

test('the default preset goes straight to the full panorama pair',async t=>{
  const {scene,files}=fixture(t)
  const illuminate=await light(scene,{})
  assert.deepEqual(files,['/materials/sunset.hdr','/materials/sky.hdr'])
  assert.equal(await illuminate.setQuality(2),false)
})

test('a failed promotion keeps the working sky and allows a later retry',async t=>{
  const {scene}=fixture(t)
  const illuminate=await light(scene,{},undefined,0)
  const atlas=sunsetAtlas.value,environment=scene.environment
  t.mock.method(console,'warn',()=>{})
  HDRLoader.prototype.loadAsync.mock.mockImplementationOnce(async()=>{throw Error('offline')})
  assert.equal(await illuminate.setQuality(1),false)
  assert.equal(scene.environment,environment)
  assert.equal(sunsetAtlas.value,atlas)
  assert.equal(await illuminate.setQuality(2),true)
  assert.notEqual(scene.environment,environment)
})
