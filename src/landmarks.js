import * as THREE from 'three'

function marker(label,heading) {
  const group=new THREE.Group()
  const c=document.createElement('canvas')
  c.width=768;c.height=168
  const ctx=c.getContext('2d')
  ctx.fillStyle='#503726'
  ctx.fillRect(0,0,768,168)
  ctx.strokeStyle=ctx.fillStyle='#f2ddb4'
  ctx.lineWidth=5
  ctx.strokeRect(12,12,744,144)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='bold 76px Arial'
  ctx.fillText(label,384,87,694)
  const map=new THREE.CanvasTexture(c)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  const wood=new THREE.MeshStandardMaterial({color:0x775338,roughness:.86})
  const face=new THREE.MeshStandardMaterial({map,roughness:.91})
  const board=new THREE.Mesh(new THREE.BoxGeometry(2.05,.45,.072),[wood,wood,wood,wood,face,face])
  board.position.y=1.45
  group.add(board)
  for(const x of [-.68,.68]){
    const post=new THREE.Mesh(new THREE.BoxGeometry(.09,2.2,.095),wood)
    post.position.set(x,.52,-.085)
    group.add(post)
  }
  group.rotation.y=heading
  group.children.forEach(m=>m.castShadow=m.receiveShadow=true)
  return group
}

export function landmarks(scene,heightAt) {
  const places=[
    [32356,-893,-2.5,()=>marker('WIND CAVES',-2.5),210],
    [27838,17381,1.87,()=>marker('CARRIZO BADLANDS',1.87),210],
  ]
  return (x,z)=>{
    for(const p of places){
      const [px,pz,,make,range]=p
      if(Math.hypot(x-px,z-pz)>range){if(p.mesh)p.mesh.visible=false; continue}
      if(!p.mesh){
        p.mesh=make()
        scene.add(p.mesh)
      }
      p.mesh.visible=true
      p.mesh.position.set(px,heightAt(px,pz),pz)
    }
  }
}
