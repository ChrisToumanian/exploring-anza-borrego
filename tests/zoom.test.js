import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {chase,maxZoom,zoomLens,wideLens} from '../src/chase.js'
import {readPad} from '../src/controls.js'

const idle=readPad(),level=()=>150
const pose=()=>({x:0,y:150,z:0,pitch:0,roll:0,heading:0,speed:0})

test('full extension is a rectilinear 15 mm lens across common landscape formats',()=>{
  for(const aspect of [4/3,16/10,16/9,2,21/9]){
    const camera=new PerspectiveCamera(54,aspect,.14,48000)
    const original=camera.projectionMatrix.clone()
    assert.equal(zoomLens(camera,11.6),0)
    assert.equal(camera.fov,54)
    assert.equal(zoomLens(camera,maxZoom),1)
    if(aspect<=2)assert.ok(Math.abs(camera.getFocalLength()-wideLens)<.001)
    assert.ok(camera.fov>=54&&camera.getFocalLength()<=15.001)
    zoomLens(camera,4.25)
    assert.ok(camera.projectionMatrix.equals(original))
  }
})

test('camera can pull 28 m out, retract for a wall, and remember the zoom after travel',()=>{
  const camera=new PerspectiveCamera(54,16/9),s=pose()
  const follow=chase(camera,s,level)
  for(let i=0;i<180;i++)follow(1/60,{...idle,zoom:i===0?40:0})
  assert.equal(s.cameraZoom,maxZoom)
  assert.ok(Math.abs(camera.position.z-28*Math.cos(.274))<.001)
  assert.ok(Math.abs(camera.getFocalLength()-15)<.001)
  s.x=4357
  const obstructed=chase(camera,s,level,(_x,_y,z)=>Math.abs(z-12))
  obstructed(1/60,idle)
  assert.equal(camera.position.x,s.x)
  assert.ok(camera.position.z<11.65&&camera.position.z>11.62)
  assert.ok(Math.abs(camera.getFocalLength()-15)<.001)
  for(let i=0;i<180;i++)obstructed(1/60,{...idle,zoom:i===0?-40:0})
  assert.equal(camera.fov,54)
  assert.equal(s.cameraZoom,4.25)
})

test('the shoulder buttons traverse both ends at 30 and 60 fps',()=>{
  for(const fps of [30,60]){
    const camera=new PerspectiveCamera(54,16/9),s=pose()
    const follow=chase(camera,s,level)
    for(const index of [5,4]){
      const pad=readPad({axes:[],buttons:{[index]:{value:1}}})
      for(let i=0;i<4*fps;i++)follow(1/fps,{...idle,zoom:pad.zoom*5/fps},i%2===1)
      assert.equal(s.cameraZoom,index===5?maxZoom:4.25)
    }
    assert.equal(camera.fov,54)
  }
})
