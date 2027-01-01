import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'
import sharp from 'sharp'
const bytes=readFileSync('public/defender/1997.glb')
const bin=bytes.subarray(28+bytes.readUInt32LE(12))
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async i=>{const t=new T.Texture(); t.name='tex'+i;return t}}))
const {scene,parser:{json}}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const ids=new Map()
scene.traverse(m=>{if(m.isMesh)ids.set(m.userData.sourceId,m.name)})
const {root,update}=rigDefender(scene,undefined,new T.DataArrayTexture())
root.updateMatrixWorld(true)
const piece=id=>root.getObjectByName(ids.get(id))
const ray=new T.Raycaster()
const atlas=async i=>{
 const tex=json.textures[i],img=json.images[tex.source??tex.extensions.EXT_texture_webp.source],bv=json.bufferViews[img.bufferView]
 const {data,info}=await sharp(bin.subarray(bv.byteOffset,bv.byteOffset+bv.byteLength)).raw().toBuffer({resolveWithObject:true})
 const {width,height,channels}=info
 return uv=>{const idx=(Math.floor((uv.x%1+1)%1*width)+width*Math.floor((uv.y%1+1)%1*height))*channels;return Array.from(data.slice(idx,idx+3))}
}

const cover=piece(77)
const p=cover.geometry.attributes.position
const mat=json.materials.find(m=>m.name===cover.material.name)
const a=await atlas(mat.pbrMetallicRoughness.baseColorTexture.index)
const b=await atlas(mat.normalTexture.index)
const centre=new T.Vector2(.0834,1.1655)
function ring(theta,t,side=false){
 const dx=Math.cos(theta),dy=Math.sin(theta)
 if(side)ray.set(new T.Vector3(centre.x+dx*.6,centre.y+dy*.6,t),new T.Vector3(-dx,-dy,0))
 else ray.set(new T.Vector3(centre.x+dx*t,centre.y+dy*t,2.5),new T.Vector3(0,0,-1))
 const [hit]=ray.intersectObject(cover,false)
 if(!hit)return null
 return {x:hit.point.x,y:hit.point.y,z:hit.point.z,r:Math.hypot(hit.point.x-centre.x,hit.point.y-centre.y),normal:hit.normal,uv:hit.uv,color:a(hit.uv),normalMap:b(hit.uv)}
}

const median=(values)=>values.sort((x,y)=>x-y)[values.length>>1]
const sample=(t,side=false)=>Array.from({length:96},(_,i)=>ring(i*Math.PI/48,t,side))
function compile(mesh){
 const shader={...T.ShaderLib.physical,uniforms:{}}
 mesh.material.onBeforeCompile(shader)
 return shader
}
const program=compile(cover)
test('face recess and dust lip clear the entire printed oval',()=>{
 const ink=sample(.166).filter(q=>q.color[1]>=48)
 assert.ok(ink.length>1)
 for(const r of [.174,.178,.186,.194])
   for(const q of sample(r))assert.ok(q.color[1]<45)
 const low=median(sample(.19).map(h=>h.z)),high=median(sample(.25).map(h=>h.z))
 assert.ok(high-low>.013&&high-low<.014)
 const slope=median(sample(.215).map(h=>h.z))
 assert.ok(slope>low+.004&&slope<high-.004)
 assert.match(program.vertexShader,/coverXY=position.xy-vec2\(.0834,1.1655\)/)
 assert.match(program.fragmentShader,/surround=canvas\*smoothstep\(.174,.195,coverRadius\)/)
 assert.match(program.fragmentShader,/seam=surround\*.*abs\(coverRadius-.198\)/)
})

test('band lip follows the real constant-radius retaining strip and retains both original maps',()=>{
 const zs=Array.from({length:p.count},(_,i)=>p.getZ(i))
 for(const edge of [1.8733,2.0639])assert.ok(zs.filter(q=>Math.abs(q-edge)<.0001).length>=80)
 const band=sample(1.95,true)
 const r=median(band.map(q=>q.r))
 assert.ok(r>.374&&r<.376)
 assert.ok(median(band.map(q=>q.color[1]))>130)
 assert.ok(median(band.map(q=>Math.abs(q.normalMap[0]-127.5)))<=1.5)
 assert.ok(median(sample(2.075,true).map(q=>q.color[1]))<55)
 assert.ok(cover.material.map&&cover.material.normalMap)
 assert.match(program.fragmentShader,/trimLight.z-1.8733,2.0639-trimLight.z/)
 assert.match(program.fragmentShader,/metalnessFactor=.54\*band\*\(1.-residue\)/)
 assert.match(program.fragmentShader,/band\*\(-.145\+.078\*patina\)/)
 for(const grit of [-.72,.72]){
   for(const lower of [.012,.075]){
     const roughness=cover.material.roughness+1.35*lower-.145+.078*grit
     assert.ok(roughness>.32&&roughness<.54)
   }
 }
})

test('one filtered sample goes to the cover alone',()=>{
 assert.ok(program.uniforms.coverSand.value.isDataArrayTexture)
 assert.equal(program.fragmentShader.match(/texture\(coverSand,/g).length,1)
 assert.equal(compile(piece(190)).uniforms.coverSand,undefined)
 assert.equal(compile(piece(174)).uniforms.coverSand,undefined)
})
