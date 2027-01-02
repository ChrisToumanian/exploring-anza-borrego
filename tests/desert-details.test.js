import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import sharp from 'sharp'
import {Texture,TextureLoader,Scene} from 'three'
import {createDesert} from '../src/desert.js'
import {unpack} from '../src/decode.js'
import {trails} from '../src/trails.js'
import {inspectionStart} from '../src/inspection.js'

test('Sin Nombre scrub follows the local ortho islands and keeps its roots across quality changes', async t=>{
  t.mock.method(TextureLoader.prototype,'loadAsync',async()=>new Texture())
  const scene=new Scene(),roads=trails()
  const {x,z}=inspectionStart('sinNombre')
  roads.update(x,z)
  const read=ext=>readFileSync(new URL('../public/land/14_7.'+ext,import.meta.url))
  const rgb=await sharp(read('webp')).removeAlpha().resize(512,512).raw().toBuffer()
  const dem=inflateSync(read('bin')),n=Math.sqrt(dem.length/2),posts=unpack(dem,n)
  function height(x,z){
    const u=(x/2048-14)*(n-1),v=(z/2048-7)*(n-1)
    const a=Math.floor(u),b=Math.floor(v),i=a+n*b,s=u-a,f=v-b
    return (1-f)*((1-s)*posts[i]+s*posts[i+1])+f*((1-s)*posts[i+n]+s*posts[i+n+1])
  }
  function surface(x,z){
    const k=3*(Math.floor(x/4)-14*512+512*(Math.floor(z/4)-7*512))
    return {r:rgb[k],g:rgb[k+1],b:rgb[k+2],track:roads.mask(x,z)}
  }
  const desert=await createDesert(scene,height,surface)
  t.after(()=>desert.dispose())
  desert.update(x,z,0,6)
  const shrubs=scene.children[0].children.filter(m=>m.userData.flex && !m.name.startsWith('Ocotillo') && m.name!=='Straw')
  let dark=0,bright=0
  const green=(x,z)=>surface(x,z).g
  for(const m of shrubs){
    const e=m.instanceMatrix.array
    for(let k=12;k<m.count*16;k+=16){
      const a=e[k],b=e[k+2]
      if(Math.hypot(a-x,b-z)>160)continue
      // Independent four-neighbour difference in the original green band.
      const delta=(green(a+4,b)+green(a-4,b)+green(a,b+4)+green(a,b-4))/4-green(a,b)
      if(delta>8)dark++
      if(delta< -8)bright++
      assert.ok(roads.mask(a,b)<.14)
      assert.ok(Math.abs(height(a,b)-e[k+1])<.004)
    }
  }
  assert.ok(dark>80 && bright<dark*.15, 'dark islands and open silt should differ')
  function snapshot(){
    return shrubs.map(m=>m.instanceMatrix.array.slice(0,m.count*16))
  }
  const before=snapshot()
  desert.setQuality(0)
  desert.update(x+14,z-5,0,6)
  desert.invalidate()
  desert.update(x,z,0,6)
  desert.setQuality(3)
  assert.deepEqual(snapshot(),before)
})

test('pale alluvium carries less loose gravel than a rocky bank, with no chips inside structures',async t=>{
  t.mock.method(TextureLoader.prototype,'loadAsync',async()=>new Texture())
  const scene=new Scene(),exclude=(x,z)=>Math.abs(x)<3&&Math.abs(z)<6
  let light=155
  const desert=await createDesert(scene,()=>0,()=>({r:light+9,g:light,b:light-24}),undefined,undefined,undefined,exclude)
  t.after(()=>desert.dispose())
  function chips(){
    desert.invalidate()
    desert.update(0,0)
    const m=scene.getObjectByName('Gravel'),e=m.instanceMatrix.array
    for(let k=12;k<m.count*16;k+=16)assert.ok(!exclude(e[k],e[k+2]))
    return m.count
  }
  const bank=chips()
  light=214
  const silt=chips()
  assert.ok(silt>120 && silt<.62*bank)
  assert.equal(desert.rockAt(8,-9),-Infinity)
})
