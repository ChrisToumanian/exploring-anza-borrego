import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {RGBAFormat,TextureLoader,Texture,Scene,Matrix4,Vector3} from 'three'
import sharp from 'sharp'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {createDesert} from '../src/desert.js'
import {addScree} from '../src/scree.js'
import {washDatum} from '../src/wash.js'
import {clastBlend} from '../src/clasts.js'
import {bendEye,bendProjection} from '../src/tower.js'
import {trails} from '../src/trails.js'

const read=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const heights=new Float32Array(3*gorgeSide*gorgeSide)
for(let i=0;i<3;i++)heights.set(unpack(read('gorge'+i),gorgeSide),i*gorgeSide*gorgeSide)
const at=(x,z)=>gorgeHeight(heights,x,z,139)
const texture=washDatum(heights)
const original=texture.image.data
const scree=addScree(texture,read('scree'))
const roads=trails()

test('packing the scree maps preserves the existing wash and matches CPU and GPU samples',()=>{
  const {data,width,height}=texture.image
  assert.equal(texture.format,RGBAFormat)
  assert.equal(data.length,width*height*4)
  for(let i=0;i<width*height;i++){
    assert.ok(data[4*i]===original[2*i]&&data[4*i+1]===original[2*i+1])
    assert.ok(data[4*i+2]>=0&&data[4*i+2]<=1&&data[4*i+3]>=0&&data[4*i+3]<=1)
    if(i%131!==0)continue
    const x=31874+i%width*4,z=-4606+Math.floor(i/width)*4
    for(let c=0;c<2;c++)assert.ok(Math.abs(scree(x,z,c)-data[4*i+2+c])<1e-6)
  }
  assert.ok(scree(32499,-1605)>.98)
  assert.equal(scree(32572,-1422),0)
  assert.equal(scree(32610,-1402),0)
  assert.equal(scree(32435.76,-773.44),0)
  assert.equal(scree(29620,-2487),0)
  assert.throws(()=>addScree(texture,new Uint8Array(7)),/Invalid scree/)
})

test('revisiting the fan reproduces both stone sizes with tyre support on their rendered surfaces',async t=>{
  t.mock.method(TextureLoader.prototype,'loadAsync',async()=>new Texture())
  const scene=new Scene()
  const color=(x,z)=>({r:170,g:146,b:130,track:roads.mask(x,z)})
  const desert=await createDesert(scene,at,color,()=>0,scree)
  const meshes=['Scree blocks','Scree splinters'].map(name=>scene.getObjectByName(name))
  const move=(x,z)=>{roads.update(x,z);desert.update(x,z)}
  const snapshot=()=>meshes.map(m=>m.instanceMatrix.array.slice(0,m.count*16))
  move(32499,-1605)
  const initial=snapshot()
  let contact=0
  const matrix=new Matrix4(),p=new Vector3(),q=new Vector3()
  for(const mesh of meshes){
    assert.ok(mesh.count>200&&mesh.count<mesh.instanceMatrix.count)
    const {position,otherPosition}=mesh.geometry.attributes
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const [x,y,z]=matrix.elements.slice(12,15)
      assert.equal(roads.mask(x,z),0)
      assert.ok(y<at(x,z)+.003)
      if(Math.hypot(x-32499,z+1605)>12)continue
      const f=clastBlend(x,z)
      for(let k=0;k<position.count;k+=3){
        p.fromBufferAttribute(position,k).lerp(q.fromBufferAttribute(otherPosition,k),f).applyMatrix4(matrix)
        if(p.y<at(p.x,p.z)+.03)continue
        // Numerical contact near the centre of the face avoids testing
        // the wrong neighbour on an exactly shared edge.
        const a=p.clone()
        for(let j=1;j<3;j++){
          p.fromBufferAttribute(position,k+j).lerp(q.fromBufferAttribute(otherPosition,k+j),f).applyMatrix4(matrix)
          a.add(p)
        }
        a.multiplyScalar(1/3)
        const top=desert.rockAt(a.x,a.z)
        assert.ok(top>=a.y-.0001)
        contact++
      }
    }
  }
  assert.ok(contact>500)
  move(32900,-2604)
  assert.equal(desert.rockAt(32499,-1605),-Infinity)
  move(32499,-1605)
  assert.deepEqual(snapshot(),initial)
  desert.invalidate()
  move(32499,-1605)
  assert.deepEqual(snapshot(),initial)
  desert.dispose()
})

test('DSC_3921 excludes sky and the visitor, with the same depth on the shoulder and the distant blocks',async()=>{
  const photo=readFileSync(new URL('../public/materials/west-bank.webp',import.meta.url))
  const {data,info}=await sharp(photo).raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],[3072,960,3])
  const offset=(u,v)=>3*(3072*Math.floor((v-48)*960/288)+Math.floor(u*1152/334))
  for(const [u,v] of [[220,120],[233,320],[230,301],[329,270]]){
    const i=offset(u,v)
    assert.equal(data[i],128)
    assert.equal(data[i+1],0)
  }
  for(const xyz of [[32566.58,143,-1459],[32484.7,180.9,-1649.5],[32500.5,164,-1603.8]]){
    const p=new Vector3(...xyz).sub(bendEye).applyMatrix3(bendProjection)
    const i=offset(p.x/p.z,p.y/p.z)
    assert.ok(data[i+1]>100)
    assert.ok(Math.abs(32*2**(data[i+2]*4/255)-p.z)<.5)
  }
})
