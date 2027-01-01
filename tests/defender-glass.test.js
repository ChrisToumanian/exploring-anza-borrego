import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Raycaster,ShaderLib,Texture,Vector3} from 'three'
import {rigDefender} from '../src/defender.js'
import {paneEdges,parallaxGLSL} from '../src/reflection.js'

const bytes=readFileSync('public/defender/1997.glb')
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const {root}=rigDefender(scene)
const ids=new Map()
scene.traverse(m=>{if(m.isMesh)ids.set(m.name,m.userData.sourceId)})
function hits(point,dir){
  const ray=new Raycaster(new Vector3(...point),new Vector3(...dir),0,1)
  return ray.intersectObjects(root.children,false).map(hit=>({
    id:ids.get(hit.object.name),material:hit.object.material,point:hit.point
  }))
}
function side(x,y,z){return hits([.9*x,y,z],[-x,0,0])}
const glass=side(-1,1.53,-.06)[0].material

test('all seven aperture shapes stay on the supplied opaque glass material',()=>{
  const panes=[side(-1,1.53,-.06),side(1,1.51,.83),
    hits([.58,1.54,2],[0,0,-1]),hits([.28,1.56,2],[0,0,-1]),
    hits([.5,1.56,-1],[0,0,1]),side(-1,1.894,1),hits([0,2.5,.294],[0,-1,0])]
  for(const [hit] of panes)assert.equal(hit.material,glass)
  assert.equal(glass.transparent,false)
  assert.equal(glass.depthWrite,true)
  assert.ok(glass.fragmentShader.includes(paneEdges))
  assert.match(glass.fragmentShader,/abs\(p\.x\)-\.604/)
  assert.match(glass.fragmentShader,/p\.y>1\.835/)
  assert.match(glass.fragmentShader,/abs\(p\.x\)<\.705/)
})

test('the cargo overlap filters the cabin side only and follows the inner mesh on both sides',()=>{
  for(const sign of [-1,1]){
    const layers=z=>side(sign,1.49,z).filter(hit=>hit.id===81).length
    assert.deepEqual([1.098,1.101,1.1115,1.122,1.126].map(layers),[2,4,4,4,2])
  }
  assert.match(glass.fragmentShader,/fwidth\(panePoint\.z\)/)
  assert.match(glass.fragmentShader,/abs\(panePoint\.z-1\.1115\)/)
  assert.match(glass.fragmentShader,/probeOr\(reflected,broad\),reflectance/)
})

test('the measured gaskets separate the glass from the upper painted panels',()=>{
  for(const sign of [-1,1]){
    const sill=side(sign,1.299,-.06)[0],rubber=side(sign,1.323,.83)[0]
    const pillar=side(sign,1.506,.581)[0]
    assert.deepEqual([sill.id,rubber.id,pillar.id],[172,83,84])
    assert.equal(side(sign,1.506,.587)[0].id,83)
    assert.equal(side(sign,1.506,.618)[0].id,81)
    assert.equal(sill.material,rubber.material)
    const m=rubber.material,f0=m.specularIntensity*((m.ior-1)/(m.ior+1))**2
    assert.ok(m.metalness===0&&m.roughness>.52&&f0>.022&&f0<.04)
    const shader={...ShaderLib.physical,uniforms:{}}
    pillar.material.onBeforeCompile(shader)
    assert.ok(shader.fragmentShader.includes(paneEdges))
    assert.ok(shader.fragmentShader.includes('sideOpening(bodyPoint)'))
    assert.equal(pillar.material.color.getHex(),0x456554)
  }
})

test('the additional glass return remains below a clear slab at every incidence angle',()=>{
  assert.match(glass.fragmentShader,/twice=sqrt\(throughPane\)/)
  for(let i=0;i<=100;i++){
    const c=i/100,eta=1.52,t=Math.sqrt(1-(1-c*c)/(eta*eta))
    const F=.5*(((c-eta*t)/(c+eta*t))**2+((eta*c-t)/(eta*c+t))**2)
    for(const tint of [.42,.55,.59]){
      const twice=Math.sqrt(tint**(1/t))
      const total=F+F*(1-F)**2*twice/(1-F*F*twice)
      assert.ok(total>=F&&total<=2*F/(1+F)+1e-12)
      if(i===100)assert.ok(total>.067&&total<.074)
    }
  }
})

test('glass and paint keep real highlights but reject invalid filtered radiance before tone mapping',()=>{
  const ceiling=Number(parallaxGLSL.match(/greaterThan\(floatBitsToUint\(hdr\),uvec3\((0x[\da-f]+)u/i)[1])
  const value=new Float32Array(1),bits=new Uint32Array(value.buffer)
  for(const channel of [NaN,Infinity,-Infinity,-65504,-.001,0,.02,1,16,20,32,33,65504]){
    value[0]=channel
    assert.equal(bits[0]>ceiling,!(channel>=0&&channel<=32))
  }
})

test('invalid probe depths cannot introduce a non-finite correction into paint or glass',()=>{
  const threshold=Number(parallaxGLSL.match(/floatBitsToUint\(d\)>(0x[\da-f]+)u/i)[1])
  const value=new Float32Array(1),bits=new Uint32Array(value.buffer)
  for(const d of [NaN,Infinity,-Infinity,-.2,0,.46,.999999,1,1.001]){
    value[0]=d
    assert.equal(bits[0]>threshold,!(d>=0&&d<=1))
  }
  assert.ok(glass.fragmentShader.includes(parallaxGLSL))
})
