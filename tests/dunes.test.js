import test from 'node:test'
import assert from 'node:assert/strict'
import {DataUtils} from 'three'
import {midrange} from '../src/midrange.js'
import {shoreGrid} from '../src/salton.js'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {unpack} from '../src/decode.js'
import {duneField} from '../src/dunes.js'
import fields from '../src/dunes.json' with {type:'json'}
import {createSoil} from '../src/soil.js'
const read=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const data=read('dunes')
const dunes=duneField(data)
const track={mask:()=>1,pavement:()=>0}

function blowsand(){
  const n=2049,h=unpack(read('14_-10'),n)
  return (x,z)=>{
    const a=x-28672,b=z+20480
    const i=Math.floor(a),j=Math.floor(b),k=i+j*n
    const u=a-i,v=b-j
    return (1-v)*((1-u)*h[k]+u*h[k+1])+v*((1-u)*h[k+n]+u*h[k+n+1])
  }
}

test('Blowsand D24 ramp retains loose sand despite its 21% average grade',()=>{
  const h=blowsand()
  const sand=createSoil(h,track,null,dunes.at),wash=createSoil(h,track)
  const x=28684,start=-19255
  const gain=h(x,start-128)-h(x,start)
  assert.ok(gain>25&&gain<29)
  let total=0
  for(let i=0;i<=128;i++){
    const z=start-i
    assert.equal(wash(x,z),0)
    const soft=sand(x,z)
    assert.ok(soft>.50&&soft<=1)
    total+=soft
  }
  assert.ok(total/129>.7)
  // The mapped dune crosses the join of the two metre-resolution pages.
  assert.ok(dunes.at(28671,-19393)>.9&&dunes.at(28673,-19393)>.9)
  assert.ok(dunes.at(28535,-19390)<.03&&dunes.at(28758,-19428)<.1)
})

test('sand aprons avoid rock, cliffs, paved roads, hardpan and remote sites',()=>{
  assert.ok(dunes.at(59080,2680)>.8) // Superstition
  assert.ok(dunes.at(33013,-21450)>.85&&dunes.at(32600,-21365)<.1) // Devil's Slide
  assert.ok(dunes.at(26305,-21710)>.55) // Blow Sand Canyon
  for(const p of [[36874,-22681],[36809,-26350],[17859,-37000],[32562,-1438]]){
    assert.equal(dunes.at(...p),0)
  }
  const point=[28684,-19255]
  const gentle=(x,z)=>.22*z
  assert.ok(createSoil(gentle,track,null,dunes.at)(...point)>.6)
  assert.equal(createSoil((x,z)=>z,track,null,dunes.at)(...point),0)
  assert.equal(createSoil(gentle,track,()=>1,dunes.at)(...point),0)
  assert.equal(createSoil(gentle,{...track,pavement:()=>.1},null,dunes.at)(...point),0)
  assert.throws(()=>duneField(data.subarray(1)),/Invalid dune/)
})

test('thick deposits are local, repeatable and confined to sandy ground',()=>{
  const slope=(x,z)=>-.22*z
  const a=createSoil(slope,track,null,dunes.at)
  const b=createSoil(slope,track,null,dunes.at)
  const point=[28684.63,-19325]
  assert.ok(a.pocket(...point)>.9)
  assert.equal(a.pocket(28684,-19255),0)
  assert.equal(a.pocket(28535,-19390),0)
  assert.equal(createSoil((x,z)=>z,track,null,dunes.at).pocket(...point),0)
  assert.equal(createSoil(slope,track,()=>1,dunes.at).pocket(...point),0)
  assert.equal(createSoil(slope,{...track,pavement:()=>1},null,dunes.at).pocket(...point),0)
  let previous=0,deep=0
  for(let k=0;k<512;k++){
    const z=-19255-k*.25
    const depth=a.pocket(28684.63,z)
    assert.equal(depth,b.pocket(28684.63,z))
    assert.ok(depth>=0&&depth<=1&&Math.abs(previous-depth)<.12)
    previous=depth
    if(depth>.75)deep++
  }
  assert.ok(deep>=8&&deep<48)
})

test('bilinear shared texture agrees with tyre masks without touching Clark or Salton',()=>{
  const s=1025
  const atlas=midrange(assert.fail,[],assert.fail,[])
  const {w,d}=shoreGrid
  atlas.masks(null,new Uint8Array(512*342).fill(255),new Uint8Array(w*d).fill(144),dunes)
  for(const quality of [0,3,1]){
    atlas.setQuality(quality)
    const texels=atlas.uniforms.midDEM.value.image.data
    const value=(u,v)=>DataUtils.fromHalfFloat(texels[9*s*s+v*s+u])
    for(let v=0;v<w;v++)assert.equal(value(d-1,v),64)
    for(let v=w;v<w+342;v++)assert.equal(value(511,v),1)
    for(const f of fields){
      assert.ok(f.u+f.w<=s&&f.v+f.h<=s)
      const at=(x,z)=>value(f.u+x,f.v+z)
      for(let j=0;j<f.h;j++){
        assert.equal(at(0,j)+at(f.w-1,j),0)
      }
      for(let i=0;i<f.w;i++){
        assert.equal(at(i,0)+at(i,f.h-1),0)
      }
      let samples=0
      for(let j=0;j<f.h-1;j+=7)for(let i=0;i<f.w-1;i+=7){
        const shader=.75*(.5*at(i,j)+.5*at(i+1,j))+.25*(.5*at(i,j+1)+.5*at(i+1,j+1))
        const ground=dunes.at(f.x+(i+.5)*f.step,f.z+(j+.25)*f.step)
        assert.ok(Math.abs(shader-ground)<.0005)
        if(ground>.5)samples++
      }
      assert.ok(samples>10)
    }
  }
  atlas.dispose()
})
