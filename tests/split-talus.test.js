import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Scene,Texture} from 'three'
import {createTalus} from '../experiments/split-mountain/talus.js'
import {unpack} from '../src/decode.js'
import {gorgeSide,gorgeHeight} from '../src/gorge.js'
import {inspectionStart} from '../src/inspection.js'
import {roadClearance} from '../src/road-clearance.js'
import {washDatum} from '../src/wash.js'
import {addScree} from '../src/scree.js'

test('small gravel bars can cross an open wash without a cliff source or a stone in the lane',()=>{
  // With no break of slope this isolates the water-transported pebbles.
  const scene=new Scene(),controller=new AbortController()
  const update=createTalus(scene,{heightAt:()=>130},{value:1},controller.signal,new Texture())
  const {x,z}=inspectionStart('wall5')
  update(x,z)
  const [chips,slabs,shadows]=scene.children[0].children
  assert.ok(chips.count>0)
  assert.equal(slabs.count,0)
  assert.equal(chips.count,shadows.count)
  const p=chips.instanceMatrix.array,blocked=roadClearance()
  for(let k=0;k<chips.count*16;k+=16){
    const w=Math.hypot(p[k],p[k+1],p[k+2])
    assert.ok(w>=.028&&w<=.111)
    assert.ok(!blocked(p[k+12],p[k+14],.2+.8*w))
  }
  controller.abort()
})

test('Split Mountain fragments settle against the banks, clear the lane and return after travel',()=>{
  const load=file=>inflateSync(readFileSync(new URL('../public/land/'+file,import.meta.url)))
  const n=gorgeSide*gorgeSide,dem=new Float32Array(3*n)
  for(let i=0;i<3;i++)dem.set(unpack(load('gorge'+i+'.bin'),gorgeSide),i*n)
  const land={heightAt:(x,z)=>gorgeHeight(dem,x,z,0),screeAt:addScree(washDatum(dem),load('scree.bin'))}
  const scene=new Scene(),uniform={value:1},controller=new AbortController()
  const blocked=roadClearance(),grain=new Texture()
  const update=createTalus(scene,land,uniform,controller.signal,grain)
  const [group]=scene.children
  const [chips,plates,shade]=group.children
  const sample=()=>plates.instanceMatrix.array.slice(0,plates.count*16)
  let initial
  for(const stop of ['sculpt','vault','wall1','elephant','lower','closeTower']){
    const {x,z}=inspectionStart(stop)
    update(x,z)
    assert.equal(chips.count+plates.count,shade.count)
    let near=0
    for(const mesh of [chips,plates]){
      const p=mesh.instanceMatrix.array
      assert.ok(mesh.count>0&&mesh.count<mesh.instanceMatrix.count,stop)
      for(let k=0;k<mesh.count*16;k+=16){
        const px=p[k+12],py=p[k+13],pz=p[k+14]
        const w=Math.hypot(p[k],p[k+1],p[k+2])
        assert.ok(w>.02&&w<.30,stop)
        assert.ok(!blocked(px,pz,.2+.8*w),'trail clearance at '+stop)
        const embed=land.heightAt(px,pz)-py
        assert.ok(embed>-.002&&embed<.04,'pivots seated on the survey at '+stop)
        if((px-x)**2+(pz-z)**2<64)near++
      }
    }
    assert.ok(near>30,'camera sees fragments close to the bank at '+stop)
    if(stop==='sculpt')initial=sample()
  }
  update(0,0)
  assert.equal(group.visible,false)
  const {x,z}=inspectionStart('sculpt')
  update(x,z)
  assert.deepEqual(sample(),initial)
  uniform.value=0
  update(x,z)
  assert.equal(group.visible,false)
  uniform.value=1
  update(x,z)
  assert.equal(group.visible,true)
  assert.deepEqual(sample(),initial)
  grain.addEventListener('dispose',()=>assert.fail('shared desert texture disposed'))
  controller.abort()
  assert.equal(scene.children.length,0)
})
