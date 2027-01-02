// Run from the project root with Node >=22.15. One-time setup:
//   node -e "require('node:fs').mkdirSync('.cache/shader-qa',{recursive:true})"
//   npm pack @moreplease/glslang@16.6.0-1 --ignore-scripts --pack-destination .cache/shader-qa
//   tar xf .cache/shader-qa/moreplease-glslang-16.6.0-1.tgz -C .cache/shader-qa
//   node scripts/check-shaders.mjs [src] [--split]
// The checker creates .cache/shader-qa if needed. Subsequent checks are offline.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {WebGLPrograms} from 'three/src/renderers/webgl/WebGLPrograms.js'

const src=process.argv.slice(2).find(arg=>arg!=='--split')??'src'
const split=process.argv.includes('--split')
const temp='.cache/shader-qa'
mkdirSync(temp,{recursive:true})
const validator=join(temp,'package/dist/glslang.mjs')
if(!existsSync(validator))throw Error('Unpack @moreplease/glslang in '+temp+' as described at the top of this script.')
const {validate,formatDiagnostic,version}=await import(pathToFileURL(validator))
console.log('Khronos glslang '+version+' | Three r'+T.REVISION+' | '+src)

// Mirror Vite's ?raw imports without running a dev server.
registerHooks({load(url,context,next){
  if(url.endsWith('/clipmap.js')){
    const result=next(url,context)
    return {...result,source:'import.meta.env={DEV:'+split+'};\n'+result.source}
  }
  if(!url.endsWith('.glsl?raw'))return next(url,context)
  const text=readFileSync(new URL(url),'utf8')
  return {format:'module',source:'export default '+JSON.stringify(text),shortCircuit:true}
}})
const load=file=>import(pathToFileURL(join(src,file)))
const {clipmap}=await load('clipmap.js')
const {foldMaterial}=await load('fold-material.js')
const {buildFold}=await load('fold.js')
const pack=readFileSync('public/materials/anticline.bin')
const foldMap=new T.Texture()
const foldMesh=new T.Mesh(buildFold(pack.buffer.slice(pack.byteOffset,pack.byteOffset+pack.length)).geometry,
  new T.MeshLambertMaterial({map:foldMap,bumpMap:foldMap,bumpScale:.013,vertexColors:true,
    transparent:true,alphaTest:.018,depthWrite:true,dithering:true}))
foldMesh.material.onBeforeCompile=foldMaterial({value:new T.DataArrayTexture()})
const {rigDefender}=await load('defender.js')
const {slabMaterial,slabSurface}=await load('slab.js')
const slab=new T.Mesh(slabSurface().geo,slabMaterial(new T.Texture(),new T.DataArrayTexture()))
const scene=new T.Scene()
scene.fog=new T.FogExp2(0xc9afac,.00047)
scene.environment=new T.Texture({height:4096})
scene.environment.mapping=T.CubeUVReflectionMapping
clipmap(scene,split?{splitDetail:{value:1}}:{},()=>0,()=>{})
const terrain=scene.children.find(m=>m.material?.customProgramCacheKey()===(split?'fish-creek-land-split':'fish-creek-land'))
assert.ok(terrain)
const horizon=scene.getObjectByName('Ground 256m')
assert.ok(horizon&&horizon.material!==terrain.material)
// Check both geometry layouts. Adding normals to a shelf must not make
// Three link a second copy of the terrain program on approach.
const cliff=new T.Mesh(new T.PlaneGeometry(),terrain.material)
const bytes=readFileSync('public/defender/1997.glb')
const loader=new GLTFLoader()
loader.register(()=>({name:'OfflineTexture',loadTexture:async()=>new T.Texture()}))
const model=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const {root}=rigDefender(model.scene,()=>0,new T.DataArrayTexture())
const lamps=[],panels=new Map()
root.traverse(mesh=>{
  if(mesh.isSpotLight)lamps.push(mesh)
  if(mesh.isMesh&&!panels.has(mesh.material))panels.set(mesh.material,mesh)
})
assert.equal(lamps.length,2)
const lights={
  spot:lamps,directional:[{}],hemi:[{}],rectArea:[],point:[],
  directionalShadowMap:[{}],spotShadowMap:[],spotLightMap:[],pointShadowMap:[],
  numLightProbes:0,numSpotLightShadowsWithMaps:0
}

// Keep Three's actual material parameters, shader preamble, chunk expansion,
// light counts and unrolled loops. Only capture the input to shaderSource.
const gl={
  VERTEX_SHADER:'vert',FRAGMENT_SHADER:'frag',
  createShader:type=>({type}),shaderSource(stage,code){stage.code=code},
  createProgram:()=>({}),compileShader(){},attachShader(){},linkProgram(){},bindAttribLocation(){}
}
let target=null
const renderer={
  getContext:()=>gl,getRenderTarget:()=>target,
  outputColorSpace:T.SRGBColorSpace,toneMapping:T.ACESFilmicToneMapping,
  shadowMap:{enabled:true,type:T.PCFShadowMap},
  state:{buffers:{depth:{getReversed:()=>false}}}
}
const programs=WebGLPrograms(renderer,{get:x=>x},{has:()=>false},
  {precision:'highp',logarithmicDepthBuffer:false},{},{numPlanes:0,numIntersection:0})

// glslang checks matching types but accepts a fragment input with no
// vertex output of that name. Check the project's varying declarations
// before Three expands its conditional library chunks.
function varyings(source){
  const names=new Set()
  for(const [,list] of source.matchAll(/\bvarying\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+([^;]+);/g)){
    for(const item of list.split(','))names.add(item.trim())
  }
  return names
}
let count=0,aliases=0
async function check(name,mesh){
  const material=mesh.material
  const params=programs.getParameters(material,lights,lights.directionalShadowMap,scene,mesh)
  params.uniforms=programs.getUniforms(material)
  material.onBeforeCompile(params,renderer)
  const outputs=varyings(params.vertexShader)
  for(const input of varyings(params.fragmentShader))
    assert.ok(outputs.has(input),name+' missing vertex output '+input)
  const program=programs.acquireProgram(params,name)
  const stages=[program.vertexShader,program.fragmentShader]
  const files=stages.map(({type,code})=>{
    assert.ok(code.startsWith('#version 300 es'))
    return {name:join(temp,name+'.'+type),source:code}
  })
  if(material===terrain.material){
    // Fail if the new cliff field silently drops out during chunk injection.
    for(const {source} of files)assert.ok(source.split('strataField(').length>=3)
    for(const {source} of files)assert.equal(source.includes('#define SPLIT_MOUNTAIN'),split)
  }
  let result=await validate(files,{target:'webgl2'})
  // Khronos glslang 16.6 treats 'average' as a reserved name. Only
  // rename the unused helper in Three r183's common chunk when it is
  // the sole error. Keep line numbers and fail on every other error.
  const helper='float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }'
  if(!result.ok && result.diagnostics.every(d=>d.message.startsWith("'average' :"))){
    for(const f of files)f.source=f.source.replace(helper,helper.replace('average','threeAverage'))
    result=await validate(files,{target:'webgl2'})
    aliases++
  }
  for(const f of files)writeFileSync(f.name,f.source)
  if(!result.ok)throw Error(result.diagnostics.map(formatDiagnostic).join('\n'))
  const textures=result.program.uniforms.filter(u=>u.type.includes('sampler'))
  const units=stage=>textures.reduce((n,u)=>n+(u.stages.includes(stage)?u.size:0),0)
  assert.ok(units('vertex')<=16&&units('fragment')<=16,name+' exceeds per-stage texture budget')
  assert.ok(textures.reduce((n,u)=>n+u.size,0)<=16,name+' exceeds 16 distinct Three.js texture bindings')
  if(material===horizon.material){
    for(const id of ['horizon','ranges','satellite','lakeSky','rangesDusk','sunAtlas'])assert.ok(textures.some(u=>u.name===id),name+' missing '+id)
  }else if(material===slab.material){
    for(const id of ['map','aggregates'])assert.ok(textures.some(u=>u.name===id),name+' missing '+id)
  }else if(material===foldMesh.material){
    for(const id of ['map','rockFields','bumpMap','foldGuides'])assert.ok(textures.some(u=>u.name===id),name+' missing '+id)
    assert.ok(files[1].source.includes('step(.065,vColor.a)'))
  }else if(material!==terrain.material){
    assert.ok(textures.some(u=>u.name==='surroundings'),name+' is missing its reflection sampler')
    if(material.name==='Smoke glass'||material.name==='BodyColour_Mat1')
      assert.ok(textures.some(u=>u.name==='surroundingsDepth'),name+' is missing its depth sampler')
  }
  console.log('linked',name,'| active samplers V/F',units('vertex')+'/'+units('fragment'))
  count++
}
for(const pass of ['hdr','screen']){
  // HDR film and the reflection probe use linear colour. With no HDR
  // framebuffer the same scene is tone mapped directly to the canvas.
  target=pass==='hdr'?{}:null
  const key=mesh=>programs.getProgramCacheKey(programs.getParameters(
    mesh.material,lights,lights.directionalShadowMap,scene,mesh))
  assert.equal(key(terrain),key(cliff),'shelf and grid must share the terrain program')
  await check(pass+'-terrain',terrain)
  terrain.material.defines={...terrain.material.defines,LOW_TERRAIN:1}
  await check(pass+'-low',terrain)
  delete terrain.material.defines.LOW_TERRAIN
  await check(pass+'-horizon',horizon)
  await check(pass+'-shelf',cliff)
  await check(pass+'-slab',slab)
  await check(pass+'-fold',foldMesh)
  let id=0
  for(const [material,mesh] of panels){
    if(!material.userData.probe&&material.name!=='Smoke glass')continue
    await check(pass+'-'+(++id)+'-'+material.name.replace(/[^\w-]/g,'-'),mesh)
  }
  for(const part of ['BodyColour_Mat1','Roof_Color','Smoke glass','DefenderMirror_Mat1'])
    assert.ok([...panels.keys()].some(m=>m.name===part&&(m.userData.probe||m.name==='Smoke glass')),part+' not tested')
}
console.log(count+' programs compiled and linked. Source pairs in '+temp)
if(aliases)console.log(aliases+" pairs needed the Three r183 'average' helper renamed for glslang.")
