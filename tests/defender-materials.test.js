import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Color,Mesh,Raycaster,ShaderChunk,ShaderLib,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import sharp from 'sharp'
import {rigDefender} from '../src/defender.js'

const bytes=readFileSync('public/defender/1997.glb')
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const {scene,parser:{json}}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const {root}=rigDefender(scene)
const parts=new Map()
scene.traverse(m=>{if(m.isMesh)parts.set(m.userData.sourceId,root.getObjectByName(m.name))})
const ray=new Raycaster()
function program(id){
  const shader={...ShaderLib.physical,uniforms:{}}
  parts.get(id).material.onBeforeCompile(shader)
  return shader
}

test('exposed satin is confined to the rear crossmember despite the shared GLB material',()=>{
  const frame=parts.get(190).material
  const exposed=[]
  for(const [id,mesh] of parts){
    if(mesh.material!==frame)continue
    const {position:p,normal:n}=mesh.geometry.attributes
    for(let i=0;i<p.count;i++){
      if(p.getZ(i)>1.815&&p.getY(i)<.80&&n.getZ(i)>.40){
        exposed.push(id)
        break
      }
    }
  }
  assert.deepEqual(exposed,[190])
  assert.equal(parts.get(193).material,frame)
  const shader=program(190)
  assert.match(shader.vertexShader,/frameFace=smoothstep\(1\.815,1\.835,position\.z\)/)
  assert.match(shader.fragmentShader,/float residue=trimLight\.z/)
  assert.match(shader.fragmentShader,/indirectSpecular\*=computeSpecularOcclusion/)
})

test('plain spare cover suppresses both the original printed ink and raised logo before adding dust',async()=>{
  const cover=parts.get(77)
  const m=json.materials.find(m=>m.name===cover.material.name)
  const tex=json.textures[m.pbrMetallicRoughness.baseColorTexture.index]
  const image=json.bufferViews[json.images[tex.source].bufferView]
  const offset=28+bytes.readUInt32LE(12)+image.byteOffset
  const {data,info}=await sharp(bytes.subarray(offset,offset+image.byteLength)).raw().toBuffer({resolveWithObject:true})
  function sample(x,y){
    ray.set(new Vector3(x,y,3),new Vector3(0,0,-1))
    const [h]=ray.intersectObject(cover,false)
    const u=(h.uv.x%1+1)%1,v=(h.uv.y%1+1)%1
    const i=info.channels*(Math.floor(u*info.width)+info.width*Math.floor(v*info.height))
    const green=new Color().setScalar(data[i+1]/255).convertSRGBToLinear().g
    return {green,depth:h.point.z}
  }
  assert.ok(sample(.083,1.33).green<.022)
  assert.ok(sample(.083,1.12).green>.036&&sample(.083,1.174).green>.036)
  assert.ok(sample(-.17,.89).depth<2.075)
  const fragment=program(77).fragmentShader
  assert.ok(fragment.indexOf('float plain=')<fragment.indexOf('float canvas='))
  assert.ok(fragment.includes('diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.012,.013),plain)'))
  assert.ok(fragment.includes('normal=normalize(mix(normal,fabricNormal,plain))'))
  assert.match(program(77).fragmentShader,/canvas=\(1\.-smoothstep\(\.022,\.036,diffuseColor.g\)\)\*smoothstep\(2\.075,2\.117,trimLight.z\)/)
})

test('the rolled shoulder preserves the green and uses curvature once for reflection filtering',()=>{
  const door=parts.get(174)
  function tilt(y){
    ray.set(new Vector3(1,y,.12),new Vector3(-1,0,0))
    return ray.intersectObject(door,false)[0].normal.y
  }
  assert.ok(tilt(1.10)<.05&&tilt(1.16)>.70)
  const m=door.material
  assert.equal(m.color.getHex(),0x456554)
  const top=.04*m.clearcoat
  const f0=top+(1-top)*m.specularIntensity*((m.ior-1)/(m.ior+1))**2
  assert.ok(f0>.04&&f0<.052)
  const {fragmentShader:code}=program(174)
  assert.match(ShaderChunk.lights_physical_fragment,/float geometryRoughness =/)
  const physical=code.indexOf('#include <lights_physical_fragment>')
  assert.ok(physical>=0&&physical<code.indexOf('min(.18,geometryRoughness)'))
  assert.match(code,/textureGrad\(surroundings,direction/)
})

test('all treads carry baked transverse shading before wheel well and foot contact',()=>{
  for(const id of [6,13,20,27]){
    const tyre=parts.get(id)
    const local=new Mesh(tyre.geometry,tyre.material)
    const sign=Math.sign(tyre.parent.parent.position.x)
    const c=tyre.geometry.attributes.color
    function median(x){
      const values=[]
      for(let i=0;i<48;i++){
        const angle=i*Math.PI/24,dir=new Vector3(0,Math.cos(angle),Math.sin(angle))
        const point=dir.clone().multiplyScalar(.5)
        point.x=x*sign
        ray.set(point,dir.negate())
        const [hit]=ray.intersectObject(local,false)
        if(.5-hit.distance<.388||hit.normal.dot(dir)>-.93)continue
        const f=hit.face,b=hit.barycoord
        values.push(c.getX(f.a)*b.x+c.getX(f.b)*b.y+c.getX(f.c)*b.z)
      }
      assert.ok(values.length>15)
      return values.sort((a,b)=>a-b)[values.length>>1]
    }
    assert.ok(median(-.09)<.34&&median(.09)>.65)
    const s=program(id).fragmentShader
    assert.match(s,/access=mix\(outside,1\.,\.80\*pad\)/)
    assert.match(s,/rubberAO=.*access\).*recess/)
    assert.match(s,/rubberAO\*=.*wheelProfile\.w/)
  }
})
