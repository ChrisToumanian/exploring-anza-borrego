import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,PerspectiveCamera,Mesh,Group,InstancedMesh,MeshLambertMaterial,SpotLight} from 'three'
import {prepareGraphics} from '../src/prepare-graphics.js'

function setup(compile){
  const scene=new Scene(),camera=new PerspectiveCamera()
  const old={},lifetime=new AbortController()
  let target=old,disposed=0
  const renderer={
    info:{programs:[{isReady(){assert.fail('unrelated program polled')}}]},
    getRenderTarget:()=>target,
    setRenderTarget(value){target=value},
    compile(view,eye,world){
      assert.equal(eye,camera)
      assert.equal(world,scene)
      assert.equal(target.width,1)
      target.addEventListener('dispose',()=>disposed++)
      compile(view,this.info.programs)
    }
  }
  const run=report=>prepareGraphics(renderer,scene,camera,lifetime.signal,report)
  function restored(){
    assert.equal(target,old)
    assert.equal(disposed,1)
  }
  return {scene,lifetime,run,restored}
}

test('compile visible batches once with the original lights and without moving meshes',async()=>{
  const progress=[]
  let checks=0
  const {scene,run,restored}=setup((view,programs)=>{
    const entries=[]
    view.traverse(o=>{if(o!==view)entries.push(o)})
    assert.equal(entries.length,2)
    assert.equal(entries[0].geometry,body.geometry)
    assert.deepEqual(entries[0].material,[paint])
    assert.equal(entries[1].instanceMatrix,stones.instanceMatrix)
    assert.equal(entries[1].material,paint)
    programs.push({isReady:()=>true},{isReady:()=>++checks===2})
  })
  const paint=new MeshLambertMaterial(),hidden=new MeshLambertMaterial()
  hidden.visible=false
  const body=new Mesh(undefined,[paint,hidden]),beams=new SpotLight()
  const stones=new InstancedMesh(undefined,paint,2)
  body.add(beams,stones)
  const hiddenSite=new Group(),otherLayer=new Mesh()
  hiddenSite.add(new Mesh())
  hiddenSite.visible=false
  otherLayer.layers.set(2)
  scene.add(body,hiddenSite,otherLayer,new Mesh(undefined,hidden),new InstancedMesh(undefined,paint,0))
  assert.equal(await run((done,total)=>progress.push([done,total])),2)
  restored()
  assert.deepEqual(progress,[[1,2],[2,2]])
  assert.equal(body.parent,scene)
  assert.equal(stones.parent,body)
  assert.equal(beams.parent,body)
  assert.deepEqual(body.material,[paint,hidden])
})

test('a pending link is never queried again after context loss',async()=>{
  let polls=0
  const {run,lifetime,restored}=setup((view,programs)=>{
    programs.push({isReady(){polls++;return false}})
  })
  const pending=run()
  lifetime.abort()
  await assert.rejects(pending,{name:'AbortError'})
  restored()
  assert.equal(polls,1)
})

test('a failed compilation restores the previous framebuffer',async()=>{
  const {run,restored}=setup(()=>{throw Error('failed compile')})
  await assert.rejects(run(),/failed compile/)
  restored()
})
