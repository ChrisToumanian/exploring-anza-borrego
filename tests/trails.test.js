import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MathUtils,RGFormat,Scene,Texture,TextureLoader} from 'three'
import {trails} from '../src/trails.js'
import {createDesert} from '../src/desert.js'
import paved from '../src/highways.json' with {type:'json'}

// Walk the direction of travel in the source file. Positive offsets go right.
function point(route,s,offset=0){
  const p=paved[route].points
  for(let j=1;j<p.length;j++){
    const [x,z]=p[j-1],dx=p[j][0]-x,dz=p[j][1]-z,len=Math.hypot(dx,dz)
    if(s<=len)return [x+(s*dx-offset*dz)/len,z+(s*dz+offset*dx)/len]
    s-=len
  }
  assert.fail('past end of route')
}

// CPU mirror of the wider page in surface.glsl, including negative Z snaps.
function sample({origin,texture},[x,z]){
  const {data,width:n}=texture.image
  const from=p=>Math.floor((p+448)/384)*384-768
  // Subtract the exact integer page offset after converting to texels.
  // This keeps the fractional weights bit-identical across page changes.
  const u=x/.75-from(origin.x)/.75-.5,v=z/.75-from(origin.y)/.75-.5
  assert.ok(u>=0&&v>=0&&u<n-1&&v<n-1,'outside wider road page')
  const a=Math.floor(u),b=Math.floor(v),i=2*(n*n+a+n*b)
  const row=j=>MathUtils.lerp(data[j],data[j+2],u-a)
  const value=j=>MathUtils.lerp(row(j),row(j+n*2),v-b)
  return [value(i)*8/255,Math.round(value(i+1))]
}

test('SR 78 pavement keeps its width across recentering and both raster scales',()=>{
  const roads=trails(),s=55977
  const [x,z]=point(0,s)
  roads.update(x,z)
  const {texture}=roads
  assert.equal(texture.format,RGFormat)
  assert.equal(texture.image.depth,2)
  assert.equal(texture.image.data.byteLength,16*1024*1024)
  assert.deepEqual([...texture.layerUpdates],[0,1])
  texture.clearLayerUpdates()
  const edge=point(0,s,3.8),reference=sample(roads,edge)
  assert.ok(Math.abs(roads.pavement(...edge)-.5)<.09)
  assert.ok(Math.abs(reference[0]-3.8)<.022)
  assert.equal(roads.pavement(...point(0,s,3.6)),1)
  assert.equal(roads.pavement(...point(0,s,4)),0)
  for(const distance of [144,161,182,330,480]){
    for(const sign of [-1,1]){
      const [d,ink]=sample(roads,point(0,s+distance,3.8*sign))
      assert.ok(Math.abs(d-3.8)<.022)
      assert.equal(ink,255)
    }
  }
  roads.update(x+32,z)
  assert.equal(texture.layerUpdates.size,0)
  const dir=Math.sign(Math.round(x/384)*384-x)
  roads.update(x+dir*80,z)
  assert.deepEqual([...texture.layerUpdates],[0])
  texture.clearLayerUpdates()
  roads.update(x+dir*400,z)
  assert.deepEqual([...texture.layerUpdates],[0,1])
  assert.deepEqual(sample(roads,edge),reference)
})

test('paint follows each carriageway, including the fork on SR 78 and both directions of SR 86',()=>{
  const roads=trails()
  function paint(r,s,offset=0){return sample(roads,point(r,s,offset))[1]}
  for(const [r,station] of [[5,21406],[6,20708]]){
    const s=Math.floor(station/14.6304)*14.6304+1.8288
    roads.update(...point(r,s))
    for(let j=-3;j<=3;j++){
      const along=s+14.6304*j
      assert.equal(paint(r,along),255,'white lane divider')
      assert.equal(paint(r,along+7.3152),128,'gap')
      assert.equal(paint(r,along,-3.27),0,'yellow median edge')
      assert.equal(paint(r,along,3.27),255,'white verge edge')
    }
  }
  roads.update(...point(0,34120))
  for(const [r,s] of [[0,34120],[4,170]]){
    assert.equal(paint(r,s),128)
    assert.equal(paint(r,s,-3.27),0)
    assert.equal(paint(r,s,3.27),255)
  }
  assert.equal(paint(0,33700),0,'double yellow resumes on undivided 78')
})

test('moving up and back on SR 78 keeps both pages resident within the old upload budget',()=>{
  const roads=trails(),{texture,origin}=roads
  const s=55977
  roads.update(...point(0,s))
  texture.clearLayerUpdates()
  let layers=0
  for(let i=1;i<=800;i++){
    const station=s+3*(400-Math.abs(i-400))
    const [x,z]=point(0,station)
    roads.update(x,z)
    layers+=texture.layerUpdates.size
    texture.clearLayerUpdates()
    assert.ok(Math.max(Math.abs(x-origin.x-256),Math.abs(z-origin.y-256))<68)
    assert.equal(roads.mask(x,z),1)
    assert.ok(Math.abs(roads.pavement(...point(0,station,3.8))-.5)<.09)
    for(const sign of [-1,1]){
      const [d,ink]=sample(roads,point(0,station+480*sign,-3.27))
      assert.ok(Math.abs(d-3.27)<.02)
      assert.equal(ink,255)
    }
  }
  // Previously one full 8 MiB page every 64 m on this straight.
  assert.ok(layers>24&&layers<=38,'upload count '+layers)
})

test('Split Mountain junction leaves bare pavement and clears roadside scatter at startup',async t=>{
  const roads=trails(),[x,z]=paved[8].points[0]
  roads.update(x,z)
  assert.equal(sample(roads,[x,z])[1],128)
  assert.equal(roads.pavement(x,z),1)
  assert.equal(roads.mask(x,z),1)
  t.mock.method(TextureLoader.prototype,'loadAsync',async()=>new Texture())
  const scene=new Scene()
  const surface=(u,v)=>({r:195,g:160,b:130,track:roads.mask(u,v)})
  const desert=await createDesert(scene,()=>100,surface,()=>0)
  t.after(()=>desert.dispose())
  desert.update(x,z,Math.PI)
  const stones=scene.getObjectByName('Sandstone')
  assert.ok(stones.count>0)
  const data=stones.instanceMatrix.array
  for(let i=0;i<stones.count*16;i+=16)assert.equal(roads.pavement(data[i+12],data[i+14]),0)
})
