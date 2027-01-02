import {Group,WebGLRenderTarget} from 'three'

// compile() visits invisible descendants too. Use a flat view so we submit
// only active batches, retaining the actual scene's fog, environment and
// lights exactly once. The six reflection faces see beyond the chase camera.
function openingView(scene,camera){
  const view=new Group()
  scene.traverseVisible(object=>{
    if(!object.material||!object.layers.test(camera.layers))return
    if(object.isInstancedMesh&&!object.count)return
    const material=Array.isArray(object.material)
      ?object.material.filter(m=>m.visible):object.material
    if(Array.isArray(material)?!material.length:!material.visible)return
    // Reparenting or cloning instanced meshes would disturb the live scene
    // or duplicate buffers. Only the traversal and material list differ.
    const sample=Object.create(object)
    sample.children=[]
    sample.material=material
    view.children.push(sample)
  })
  return view
}

export async function prepareGraphics(renderer,scene,camera,signal,report){
  signal.throwIfAborted()
  const previous=renderer.getRenderTarget()
  const target=new WebGLRenderTarget(1,1)
  const existing=new Set(renderer.info.programs)
  try{
    renderer.setRenderTarget(target)
    renderer.compile(openingView(scene,camera),camera,scene)
  }finally{
    renderer.setRenderTarget(previous)
    target.dispose()
  }

  // Three r183 compileAsync polls a material at a time. Poll the same
  // readiness flag once per newly linked program (including both sides
  // of transparent materials), and stop immediately on context loss.
  const pending=new Set(renderer.info.programs.filter(program=>!existing.has(program)))
  const total=pending.size
  while(pending.size){
    signal.throwIfAborted()
    const before=pending.size
    for(const program of pending)if(program.isReady())pending.delete(program)
    if(pending.size!==before)report?.(total-pending.size,total)
    if(pending.size)await new Promise(resolve=>setTimeout(resolve,40))
  }
  return total
}
