import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {MathUtils,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'

test('both original wheel liners accumulate dust on faces exposed to the tread',async()=>{
  const bytes=readFileSync(new URL('../public/defender/1997.glb',import.meta.url))
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const ids=new Map()
  scene.traverse(m=>{if(m.isMesh)ids.set(m.name,m.userData.sourceId)})
  const {root}=rigDefender(scene)
  const liners=[]
  const {smoothstep}=MathUtils
  root.traverse(m=>{
    if(!m.isMesh||!m.material.name.startsWith('Plastic'))return
    const shader={...ShaderLib.physical,uniforms:{}}
    m.material.onBeforeCompile(shader)
    if(m.material.name!=='PlasticSmoothBlack_Mat1'){
      assert.doesNotMatch(shader.vertexShader,/toWheel/)
      return
    }
    liners.push(ids.get(m.name))
    assert.match(shader.vertexShader,/archDeposit=\.095\*spray\*exposed/)
    assert.match(shader.fragmentShader,/roughnessFactor\+=1\.45\*archDeposit/)
    const {position,normal}=m.geometry.attributes
    let pale=0,clean=0
    for(let i=0;i<position.count;i++){
      const p=new Vector3().fromBufferAttribute(position,i)
      const n=new Vector3().fromBufferAttribute(normal,i)
      const d=new Vector3(Math.sign(p.x)*.741,.392,Math.sign(p.z)*1.189).sub(p)
      assert.ok(d.length()>.20)
      const spray=1-smoothstep(Math.abs(d.x),.12,.28)
      const facing=n.dot(d.normalize())
      const deposit=.095*spray*smoothstep(facing,.18,.94)
      if(facing<=0)assert.equal(deposit,0)
      if(deposit>.07)pale++
      if(!deposit)clean++
    }
    assert.ok(pale>10&&clean>position.count*.35)
  })
  assert.deepEqual(liners.sort(),[153,164])
})
