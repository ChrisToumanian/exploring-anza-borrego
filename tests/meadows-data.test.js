import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { meadows } from '../src/meadows-data.js'
import { bird } from '../src/meadows-birds.js'
import { contains } from '../src/boundary.js'
import { supplemental, additionalFigure } from '../src/meadows-additions.js'

test('all 47 numbered Sky Art stops and their individual poses are in bounds', () => {
  assert.deepEqual(meadows.map(m=>m.id), Array.from({length:47},(_,i)=>i+1))
  const positions = new Set()
  for (const {id,x,z,heading,pieces,offsets} of meadows) {
    assert.ok(contains(x,z) && Number.isFinite(heading), 'stop '+id)
    assert.equal(pieces.length,offsets.length)
    for (const [i,[dx,dz,facing]] of offsets.entries()) {
      assert.match(pieces[i],/^[a-z]+$/)
      assert.ok(contains(x+dx,z+dz) && Number.isFinite(facing), 'piece at '+id)
      const key = [x+dx,z+dz].join()
      assert.ok(!positions.has(key), 'overlaid poses at '+id)
      positions.add(key)
    }
  }
  for (const [id,n] of [[6,4],[7,12],[8,2],[9,3],[11,1],[18,6],[24,3],[43,3],[44,2],[45,2],[47,3]])
    assert.equal(meadows[id-1].pieces.length,n,'stop '+id)
})

test('the serpent points down the line through all five visible 2024 NAIP sections', () => {
  const {x,z,heading}=meadows[10]
  for (const [east,north] of [[558010.2,3683609.7],[558028.1,3683613.7],[558043.7,3683616.8],
    [558087.2,3683625.9],[558103.2,3683628.9]]) {
    const dx=east-550000-x, dz=3650000-north-z
    assert.ok(Math.abs(dx*Math.cos(heading)+dz*Math.sin(heading))<1)
    assert.ok(dx*Math.sin(heading)-dz*Math.cos(heading)<.01)
  }
})

test('permanent festival works and Battle of the Desert remain separate and drivable under the arches', () => {
  assert.deepEqual(supplemental.map(s=>s.id), [48,49,50,51,52])
  for (const {id,pieces,offsets,x,z} of supplemental) {
    for (const [i,tag] of pieces.entries()) {
      const [dx,dz]=offsets[i]
      assert.ok(contains(x+dx,z+dz))
      const model=additionalFigure(tag,id,i)
      const box=new THREE.Box3().setFromObject(model,true)
      assert.ok(box.min.y<.02 && box.max.y>2.5)
      let count=0
      model.traverse(({geometry})=>{
        if (!geometry) return
        const {position,normal}=geometry.attributes
        count+=(geometry.index?.count ?? position.count)/3
        assert.ok(position.array.every(Number.isFinite))
        for(let j=0;j<normal.count;j++){
          assert.ok(Math.abs(Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))-1)<.001)
          if(tag==='gate' && Math.abs(position.getX(j))<3.2) assert.ok(position.getY(j)>3.4)
        }
      })
      assert.ok(count>0 && count<3200)
    }
  }
})

test('bird and theropod variants have grounded bases and agree with D24 height picks', () => {
  const peaks={44:[4.30,3.65],46:[3.29]}
  for (const id of [25,26,28,42,43,44,45,46,47]) {
    const m=meadows[id-1]
    for (const [i,tag] of m.pieces.entries()) {
      const model=bird(tag,id,i)
      const box=new THREE.Box3().setFromObject(model,true)
      assert.ok(box.min.y>=-.12 && box.min.y<.02 && box.max.y>.69, 'grounding '+tag)
      if (peaks[id]) assert.ok(Math.abs(box.max.y-peaks[id][i])<.18, 'D24 '+tag)
      let count=0
      model.traverse(({geometry})=>{
        if (!geometry) return
        count+=geometry.index.count/3
        const {position,normal}=geometry.attributes
        assert.ok(position.array.every(Number.isFinite))
        for (let j=0;j<normal.count;j++)
          assert.ok(Math.abs(Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))-1)<.001)
      })
      assert.ok(count>0 && count<3200,tag)
    }
  }
})
