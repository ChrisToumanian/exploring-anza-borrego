import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DataUtils,ShaderLib,Texture} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'
import {probeSafety} from '../src/reflection.js'

test('all half-float encodings outside the positive scene radiance range use the fallback',()=>{
  const threshold=Number(probeSafety.match(/uvec3\((0x[\da-f]+)u\)/i)[1])
  const f=new Float32Array(1),bits=new Uint32Array(f.buffer)
  for(let word=0;word<65536;word++){
    const value=DataUtils.fromHalfFloat(word)
    f[0]=value
    // Reject both signs of NaN and the negative sign bit, including -0.
    assert.equal(bits[0]>threshold,word>=0x8000||!Number.isFinite(value)||value>32)
  }
})

test('each Defender probe consumer has a fallback for each reflected light term',async()=>{
  const bytes=readFileSync('public/defender/1997.glb')
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const {root}=rigDefender(scene)
  const materials=new Set()
  root.traverse(m=>{if(m.isMesh)materials.add(m.material)})
  const checked=new Set()
  for(const material of materials){
    const shader=material.isShaderMaterial?material:{...ShaderLib.physical,uniforms:{}}
    if(!material.isShaderMaterial)material.onBeforeCompile(shader)
    if(!shader.uniforms.surroundings)continue
    const name=material.name
    checked.add(name)
    const chunks=shader.fragmentShader.split(probeSafety)
    assert.equal(chunks.length,2,name+' needs one guard definition')
    // One guard per term, after combining the four clearcoat taps.
    const terms=name==='BodyColour_Mat1'?3:['Roof_Color','Smoke glass'].includes(name)?2:1
    assert.equal((chunks.join('').match(/probeOr\(/g)??[]).length,terms,name)
  }
  for(const name of ['BodyColour_Mat1','Smoke glass','Roof_Color','TyreCover_Y_Mat1',
    'PaintSatinBlack_Y_Mat1','TaillightsGlass_Mat1','wheelWheel_Customisable_A_Mat1'])
    assert.ok(checked.has(name),name)
})
