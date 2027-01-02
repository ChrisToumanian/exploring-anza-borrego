import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {meadows} from '../src/meadows-data.js'
import {supplemental} from '../src/meadows-additions.js'
import {destinations,arrival} from '../src/destinations.js'
import {skyArt} from '../src/meadows.js'

test('all stops stream into one indexed mesh apiece, valid at vehicle scale',()=>{
  const scene=new THREE.Scene(),update=skyArt(scene,()=>198)
  for(const stop of [...meadows,...supplemental]){
    const key=stop.id===11?'dragon':'art'+stop.id
    const pose=arrival(key)
    assert.ok(destinations.some(a=>a[0]===key&&a[2]===stop.x&&a[3]===stop.z))
    update(pose.x,pose.z,true)
    const mesh=scene.children.find(m=>m.name==='Sky Art '+stop.id+' / '+stop.name)
    assert.ok(mesh,stop.name)
    const g=mesh.geometry
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite),stop.name)
    assert.ok(g.index.count>0&&g.index.count<150000,stop.name)
    assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
    assert.ok(scene.children.every(m=>m.material===mesh.material))
    const [u,v]=update.arrival(pose.x,pose.z,pose.heading)
    assert.equal(update.heightAt(u,v),-Infinity,stop.name)
    update(u,v,true)
    assert.ok(scene.children.includes(mesh))
  }
  update(0,0)
  assert.equal(scene.children.length,0)
  assert.equal(update.heightAt(8010.2,-33609.7),-Infinity)
})

test('serpent anchors and gate posts are solid and road crossings stay open',()=>{
  const update=skyArt(new THREE.Scene(),()=>100)
  update(8010,-33610)
  assert.ok(update.heightAt(8010.2,-33609.7)>101)
  assert.ok(update.distance(8010.2,101,-33609.7)<0)
  assert.notDeepEqual(update.arrival(8010.2,-33609.7,0),[8010.2,-33609.7])
  for(let x=8062;x<=8080;x++)assert.equal(update.heightAt(x,-33622),-Infinity)
  for(const {x,z,heading,pieces} of supplemental.filter(s=>s.pieces[0]==='gate')){
    update(x,z)
    assert.equal(update.heightAt(x,z),-Infinity)
    for(const i of [-5.15,5.15])assert.ok(update.heightAt(x+i*Math.cos(heading),z+i*Math.sin(heading))>103)
  }
})
