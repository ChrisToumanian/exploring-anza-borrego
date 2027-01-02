import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Scene,Texture} from 'three'
import {createTalus} from '../experiments/split-mountain/talus.js'
import {shiftSurvey} from '../experiments/split-mountain/hills.js'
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
  let margin=0
  for(let k=0;k<chips.count*16;k+=16){
    const w=Math.hypot(p[k],p[k+1],p[k+2])
    assert.ok(w>=.028&&w<=.111)
    if(blocked(p[k+12],p[k+14],.88))margin++
    assert.ok(!blocked(p[k+12],p[k+14],.2+.8*w))
  }
  assert.ok(margin>0&&margin<chips.count,'fine groups reach the smooth margin')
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
  for(const stop of ['sculpt','vault','wall1','elephant','lower','closeTower','tower']){
    const {x,z}=inspectionStart(stop)
    update(x,z)
    assert.equal(chips.count+plates.count,shade.count)
    let near=0,cobbles=0,bright=0,dark=0,buried=0,clustered=0
    for(const mesh of [chips,plates]){
      const p=mesh.instanceMatrix.array
      const polish=mesh.geometry.attributes.polish.array
      assert.ok(mesh.count>0&&mesh.count<mesh.instanceMatrix.count,stop)
      for(let k=0;k<mesh.count*16;k+=16){
        const px=p[k+12],py=p[k+13],pz=p[k+14]
        const w=Math.hypot(p[k],p[k+1],p[k+2])
        const hill=mesh.geometry.attributes.stoneRange.array[k/16]>36
        assert.ok(w>.02&&w<(hill ? .59 : .30),stop)
        assert.ok(!blocked(px,pz,.2+.8*w),'trail clearance at '+stop)
        const embed=land.heightAt(px,pz)-py
        assert.ok(embed>-.002&&embed<.04,'pivots seated on the survey at '+stop)
        if(hill)continue
        const square=(px-x)**2+(pz-z)**2
        if(square<64)near++
        if(polish[k/16]&&square>=25&&square<=625&&w>.18){
          cobbles++
          if(embed>.007)buried++
          const green=mesh.instanceColor.array[3*k/16+1]
          assert.ok(green<.47&&polish[k/16]<190,'dusty faces retain some fracture')
          if(green>.31)bright++
          if(green<.145)dark++
          // Check for fines deposited within one stone width of the
          // cobble, excluding unrelated angular debris at the cliff.
          const f=chips.instanceMatrix.array
          let neighbours=0
          for(let j=0;j<chips.count&&neighbours<2;j++){
            if(!chips.geometry.attributes.polish.array[j])continue
            if((px-f[16*j+12])**2+(pz-f[16*j+14])**2<w*w)neighbours++
          }
          if(neighbours===2)clustered++
        }
      }
    }
    assert.ok(near>30,'camera sees fragments close to the bank at '+stop)
    if(stop==='tower'||stop==='elephant'){
      assert.ok(cobbles>35&&bright&&dark,'large mixed stones along a raised bar at '+stop)
      assert.ok(clustered>.75*cobbles,'mixed-size mounds at '+stop)
      assert.ok(buried>.7*cobbles,'variable burial of coarse stones at '+stop)
    }
    if(stop==='sculpt')initial=sample()
  }
  // Look across the shelf at the hill east of the Wind Caves sign.
  // Test the distance fade too, so an entirely hidden layer can't pass.
  const windX=32344,windZ=-913
  const delta=new Int8Array(inflateSync(readFileSync(new URL('../experiments/split-mountain/hills.bin',import.meta.url))))
  // A survey swap can occur while parked. Evict both the near bank and
  // the hillside tiles and re-seat them against the new height field.
  update(windX,windZ)
  shiftSurvey(dem,delta,1)
  land.nearChanged=true
  update(windX,windZ)
  const level=land.heightAt(windX,windZ)
  let visible=0,large=0
  for(const mesh of [chips,plates]){
    const p=mesh.instanceMatrix.array
    for(let i=0;i<mesh.count;i++){
      const k=i*16
      const embed=land.heightAt(p[k+12],p[k+14])-p[k+13]
      assert.ok(embed>-.002&&embed<.04,'seated after survey update')
      const range=mesh.geometry.attributes.stoneRange.array[i]
      if(range<=36)continue
      const dx=p[k+12]-windX,dz=p[k+14]-windZ,dy=p[k+13]-level
      const bearing=Math.atan2(dx,-dz)*180/Math.PI
      if(bearing<110||bearing>153||dy<2||Math.hypot(dx,dz)<40)continue
      const w=Math.hypot(p[k],p[k+1],p[k+2])
      const d=Math.hypot(dx,2*dy,dz)
      const t=Math.min(1,Math.max(0,(range-d)/(.42*range)))
      const pixels=w*940*t*t*(3-2*t)/(Math.hypot(dx,dz)+6)
      if(pixels>3)visible++
      if(pixels>6)large++
      assert.ok(!blocked(p[k+12],p[k+14],.4+w),'hillside clearance')
      assert.ok(mesh.instanceColor.array[3*i+1]<.44,'muted gravel')
    }
  }
  assert.ok(visible>80&&large>15,'vary the exposed sizes on the far slope')
  shiftSurvey(dem,delta,-1)
  update(windX,windZ)
  land.nearChanged=false
  // Dense positions on a four-metre sample of the Fish Creek centreline.
  for(const [x,z] of [[32547.52,-1121.51],[32665.78,-1819.15],[32872.66,-2653.26]]){
    update(x,z)
    assert.ok(chips.count<chips.instanceMatrix.count)
    assert.ok(plates.count<plates.instanceMatrix.count)
    assert.equal(chips.count+plates.count,shade.count)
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
