import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {mountReflections,tintedGlass} from '../src/reflection.js'
import {finishPaint} from '../src/paint.js'

function fixture(){
  const root=new T.Group(),glass=tintedGlass(),paint=finishPaint(new T.MeshPhysicalMaterial())
  const shader={...T.ShaderLib.physical,uniforms:{}}
  paint.onBeforeCompile(shader)
  root.add(new T.Mesh(new T.BoxGeometry(),glass),new T.Mesh(new T.BoxGeometry(),paint))
  root.position.set(32604,149.93,-1449)
  const passes=[]
  let target=null,face
  const renderer={
    coordinateSystem:T.WebGLCoordinateSystem,shadowMap:{enabled:true,autoUpdate:true},
    getRenderTarget:()=>target,
    setRenderTarget(t,i){target=t;face=i},
    render(scene,camera){
      assert.ok(target.depthTexture.isCubeDepthTexture)
      assert.equal(target.depthTexture.image.length,6)
      assert.equal(target.depthTexture.image[face].width,target.width)
      assert.notEqual(glass.uniforms.surroundingsDepth.value,target.depthTexture)
      assert.notEqual(shader.uniforms.surroundings.value,target.texture)
      passes.push({face,target,origin:camera.parent.position.clone()})
    }
  }
  const reflect=mountReflections(renderer,new T.Scene(),root)
  function draw(count){
    for(let i=0;i<count;i++){
      reflect()
      const published=passes.findLast(p=>p.face===5)
      if(!published){
        assert.equal(reflect.initialized(),false)
        continue
      }
      for(const uniforms of [glass.uniforms,shader.uniforms]){
        assert.equal(uniforms.surroundingsDepth.value,published.target.depthTexture)
        assert.equal(uniforms.surroundings.value,published.target.texture)
        assert.deepEqual(uniforms.reflectionOrigin.value,published.origin)
      }
    }
  }
  return {root,passes,draw,reflect}
}

test('the first shadow map refreshes the parked capture once, then it stays idle',()=>{
  const {passes,draw}=fixture()
  draw(6)
  assert.deepEqual(passes.map(p=>p.face),[0,1,2,3,4,5])
  draw(12)
  assert.deepEqual(passes.slice(6).map(p=>p.face),[0,1,2,3,4,5])
  assert.notEqual(passes[0].target,passes[6].target)
  draw(120)
  assert.equal(passes.length,12)
})

test('streaming a new wall discards partial faces and coalesces repeat invalidations',()=>{
  const {passes,draw,reflect}=fixture()
  draw(18)
  reflect.invalidate()
  draw(6)
  reflect.invalidate()
  reflect.invalidate()
  draw(120)
  assert.deepEqual(passes.slice(12).map(p=>p.face),[0,1,2,0,1,2,3,4,5])
})

test('movement mid-sweep never separates the capture origin from glass and clearcoat depth',()=>{
  const {root,passes,draw}=fixture()
  draw(18)
  root.position.x+=2
  draw(4)
  assert.equal(passes.length,14)
  root.position.x+=.75
  draw(64)
  assert.equal(passes.length,18)
  for(const pass of passes.slice(12))assert.equal(pass.origin.x,32606)
})
