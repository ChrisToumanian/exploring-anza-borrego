// Prepare the user-supplied Ddiaz Design GLB. This is a lossless subset of
// the exterior geometry. Keep the original UVs, PBR textures and attribution.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname} from 'node:path'
import {parseArgs} from 'node:util'
const {values:{out},positionals:[input]}=parseArgs({
  allowPositionals:true,options:{out:{type:'string',default:'public/defender/1997.glb'}}
})
const source=readFileSync(input)
if(createHash('sha256').update(source).digest('hex')!=='5b702eedf0fbb8ea14ad02a2e13be55962092409f0ca6382de3294efdc63f3cd')
  throw Error('Expected the original supplied 1997_land_rover_defender_90.glb')
const end=20+source.readUInt32LE(12)
const g=JSON.parse(source.toString('utf8',20,end)),bin=source.subarray(end+8)
// 78/79 are the complete pair of sliders and their four mounting brackets.
const omit=i=>i>=33&&i<=53||i>=99&&i<=118||[78,79,89,90,92,93,94,169,170].includes(i)
// The source checksum pins the original face ordering. Each half-open span
// below selects complete disconnected parts in a shared material mesh,
// identified by welding position seams at 0.1 mm. Keep the fender arches,
// antenna, roof gutters, windscreen seals, wipers and door hardware.
const cuts=[
  [82,[[834,2938],[3974,4302]]], // outer cage, crossbar, clamps and feet
  [86,[[46,54]]],                // clamp fasteners
  [155,[[78,120],[2564,2565],[2567,3797],[5375,5567]]], // snorkel and intake
  [160,[[12,40]]],               // intake and tube fasteners
  [161,[[4,6]]]                  // snorkel badge
]
const bytesFor=a=>{
  const view=g.bufferViews[a.bufferView]
  const start=(view.byteOffset||0)+(a.byteOffset||0)
  return bin.subarray(start,start+a.count*(view.byteStride||4))
}
for(const [id,spans] of cuts){
  const [primitive]=g.meshes[g.nodes[id].mesh].primitives
  const indices=g.accessors[primitive.indices]
  const bytes=bytesFor(indices),kept=new Map()
  let count=0
  for(let i=0;i<indices.count;i+=3){
    if(spans.some(([a,b])=>i>=3*a&&i<3*b))continue
    for(let j=0;j<3;j++){
      const k=bytes.readUInt32LE((i+j)*4)
      if(!kept.has(k))kept.set(k,kept.size)
      bytes.writeUInt32LE(kept.get(k),count++*4)
    }
  }
  indices.count=count
  // Compact every stream using the same vertex map, including extra UVs.
  // Copy the source before reordering to preserve all float data verbatim.
  for(const index of Object.values(primitive.attributes)){
    const a=g.accessors[index],target=bytesFor(a),original=Buffer.from(target)
    const stride=g.bufferViews[a.bufferView].byteStride
    a.min.fill(Infinity)
    a.max.fill(-Infinity)
    for(const [old,k] of kept){
      original.copy(target,k*stride,old*stride,(old+1)*stride)
      for(let j=0;j<a.min.length;j++){
        const v=target.readFloatLE(k*stride+4*j)
        a.min[j]=Math.min(a.min[j],v)
        a.max[j]=Math.max(a.max[j],v)
      }
    }
    a.count=kept.size
  }
}
const remap=(array,used)=>{
  const indices=new Map()
  const list=array.filter((_,i)=>{if(!used.has(i))return false;indices.set(i,indices.size);return true})
  return [list,i=>{if(!indices.has(i))throw Error('Invalid reference '+i);return indices.get(i)}]
}
g.nodes.forEach((node,id)=>{node.extras={...node.extras,sourceId:id}})
const [nodes,nodeID]=remap(g.nodes,new Set(g.nodes.map((_,i)=>i).filter(i=>!omit(i))))
for(const n of [...nodes,...g.scenes]){
  const key=n.children?'children':'nodes'
  if(n[key])n[key]=n[key].filter(i=>!omit(i)).map(nodeID)
}
const [meshes,meshID]=remap(g.meshes,new Set(nodes.map(n=>n.mesh)))
for(const n of nodes)if(n.mesh!==undefined)n.mesh=meshID(n.mesh)
const prims=meshes.flatMap(m=>m.primitives)
const [materials,matID]=remap(g.materials,new Set(prims.map(p=>p.material)))
const [accessors,accID]=remap(g.accessors,new Set(prims.flatMap(p=>[p.indices,...Object.values(p.attributes)])))
let triangles=0
for(const p of prims) {
  p.material=matID(p.material)
  p.indices=accID(p.indices)
  triangles+=accessors[p.indices].count/3
  for(const k in p.attributes)p.attributes[k]=accID(p.attributes[k])
}
const refs=[]
function scan(obj) {
  for(const [k,v] of Object.entries(obj)) {
    if(/Texture$/.test(k)&&v.index!==undefined)refs.push(v)
    else if(v&&typeof v==='object')scan(v)
  }
}
scan(materials)
const [textures,texID]=remap(g.textures,new Set(refs.map(t=>t.index)))
for(const t of refs)t.index=texID(t.index)
const [images,imgID]=remap(g.images,new Set(textures.map(t=>t.source)))
for(const t of textures)t.source=imgID(t.source)
const bufferViews=[],chunks=[]
let offset=0
const push=bytes=>{
  chunks.push(bytes,Buffer.alloc((4-bytes.length%4)%4))
  offset+=Math.ceil(bytes.length/4)*4
}
for(const item of [...accessors,...images]) {
  const view=g.bufferViews[item.bufferView]
  const start=(view.byteOffset||0)+(item.byteOffset||0)
  const length=item.count?item.count*(view.byteStride||4):view.byteLength
  if(item.count&&item.componentType!==5126&&item.componentType!==5125)throw Error('Unexpected component type')
  item.bufferView=bufferViews.length
  delete item.byteOffset
  bufferViews.push({...view,byteOffset:offset,byteLength:length})
  push(bin.subarray(start,start+length))
}
Object.assign(g,{nodes,meshes,materials,accessors,textures,images,bufferViews,buffers:[{byteLength:offset}]})
g.asset.extras.modifications='Removed interior, snorkel, side rails and external roof cage. Green paint, window reflections, lighting and suspension in the application. Adaptation under CC BY-NC-SA 4.0.'
const json=Buffer.from(JSON.stringify(g))
const header=Buffer.alloc(20),binary=Buffer.alloc(8)
const padding=Buffer.alloc((4-json.length%4)%4,32)
header.write('glTF')
header.writeUInt32LE(2,4)
header.writeUInt32LE(28+json.length+padding.length+offset,8)
header.writeUInt32LE(json.length+padding.length,12)
header.write('JSON',16)
binary.writeUInt32LE(offset)
binary.write('BIN',4)
mkdirSync(dirname(out),{recursive:true})
writeFileSync(out,Buffer.concat([header,json,padding,binary,...chunks]))
console.log({meshes:meshes.length,triangles,images:images.length})
