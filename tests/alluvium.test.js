import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Scene,Texture,TextureLoader,Triangle,Vector3} from 'three'
import {clast} from '../src/clasts.js'
import {createDesert,towerApron} from '../src/desert.js'
import {inspectionStart} from '../src/inspection.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {trails} from '../src/trails.js'
import {createSoil} from '../src/soil.js'

test('Fish Creek bars follow the shoulder, leave sand and the wheel path clear, and reload stably', async t => {
  t.mock.method(TextureLoader.prototype,'loadAsync',async()=>new Texture())
  const tile=readFileSync(new URL('../public/land/gorge2.bin',import.meta.url))
  const dem=new Float32Array(gorgeSide*gorgeSide*3)
  dem.set(unpack(inflateSync(tile),gorgeSide),2*gorgeSide*gorgeSide)
  const height=(x,z)=>gorgeHeight(dem,x,z,0)
  const roads=trails(),soil=createSoil(height,roads)
  const surface=(x,z)=>({r:182,g:161,b:138,track:roads.mask(x,z)})
  const scene=new Scene()
  let soft=false
  const desert=await createDesert(scene,height,surface,(x,z)=>soft?1:soil(x,z))
  t.after(()=>desert.dispose())

  function stones(key,sand){
    const {x,z,heading}=inspectionStart(key)
    roads.update(x,z)
    soft=sand
    desert.invalidate()
    desert.update(x,z,heading)
    const result=new Map()
    for(const name of ['Sandstone','Shale','Wash cobbles','Gravel']){
      const m=scene.getObjectByName(name)
      const e=m.instanceMatrix.array
      for(let i=0;i<m.count*16;i+=16){
        const x=e[i+12],y=e[i+13],z=e[i+14],w=Math.hypot(e[i],e[i+1],e[i+2])
        result.set(x+','+z,{x,y,z,w,faces:m.geometry.attributes.position.count/3})
      }
    }
    return result
  }
  function added(key){
    // Full sand suppresses only new bars. Other stones retain their seed.
    const normal=stones(key,false)
    const patches=scene.getObjectByName('Ground contact 68'),e=patches.instanceMatrix.array
    const shadows=new Map()
    for(let i=0;i<patches.count*16;i+=16){
      shadows.set(e[i+12]+','+e[i+14],Math.hypot(e[i],e[i+1],e[i+2]))
    }
    const sand=stones(key,true)
    for(const point of sand.keys())assert.ok(normal.delete(point),'existing stone displaced')
    for(const {x,y,z,w} of normal.values()){
      assert.ok(y<=height(x,z)+.002&&height(x,z)-y<.03,'cobble must meet the floor')
      if(w>.093)assert.ok(shadows.get(x+','+z)>1.8*w,'missing edge shadow')
      const r=.62*w
      assert.equal(roads.mask(x,z)+roads.mask(x-r,z)+roads.mask(x+r,z)+roads.mask(x,z-r)+roads.mask(x,z+r),0)
    }
    return [...normal.values()]
  }
  const approach=added('tower')
  const bank=approach.filter(({x,z})=>towerApron(x,z)>0)
  assert.ok(bank.length>750)
  assert.ok(approach.reduce((n,s)=>n+s.faces,0)<45000,'scatter budget')
  let dense=0,thin=0
  for(const {x,z,w} of bank){
    const dx=x-32606.4,dz=z+1404.8
    const across=.81*dx-.59*dz,along=-.59*dx-.81*dz
    assert.ok(across-.5*w>1.55,'approach lane')
    assert.ok(Math.hypot(x-32601,z+1427.5)-.5*w>2.7,'slab clearance')
    if(along<0||along>15)continue
    if(across>3&&across<7)dense++
    if(across>8&&across<12)thin++
  }
  const front=approach.filter(({x,z})=>Math.abs(x-32601)<6&&z> -1425&&z< -1421)
  assert.ok(front.some(({x,z})=>x>32599&&z< -1423.8),'missing gravel near eastern slab')
  assert.ok(front.some(({x})=>x<32599),'missing gravel near western slab')
  assert.ok(dense>2*thin&&thin>0,'core should be denser than the outer lobe')
  assert.ok(added('recess').length>50,'no gravel on the other mapped reach')
  assert.deepEqual(added('tower'),approach)
})

test('the gravel apron does not add scatter outside the mapped wash',async t=>{
  t.mock.method(TextureLoader.prototype,'loadAsync',async()=>new Texture())
  const scene=new Scene()
  const desert=await createDesert(scene,()=>100,()=>({r:187,g:148,b:123,track:0}),
    ()=>assert.fail('sampled alluvial sand away from the gorge'))
  t.after(()=>desert.dispose())
  desert.update(12100,6130)
  assert.equal(towerApron(12100,6130),0)
})

test('the two low-poly cobble shapes keep an uneven broad cap through their blend',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3()
  for(const [sides,seed] of [[5,17],[6,44]]){
    const {position,otherPosition}=clast(sides,2,seed).attributes
    for(const t of [0,.25,.5,.75,1]){
      const point=(p,i)=>p.fromBufferAttribute(position,i)
        .lerp(new Vector3().fromBufferAttribute(otherPosition,i),t)
      // Each sector ends with a cap triangle after the base and side pair.
      for(let i=9;i<position.count;i+=12){
        Triangle.getNormal(point(a,i),point(b,i+1),point(c,i+2),normal)
        assert.ok(normal.y>.7,'steep or inverted cap')
      }
    }
  }
})
