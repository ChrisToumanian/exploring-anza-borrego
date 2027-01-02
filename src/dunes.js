import fields from './dunes.json' with {type:'json'}

// Four surveyed areas in the remaining space beside the lake and playa.
// Grid locations are pinned to world coordinates, including during travel.
const count=fields.reduce((n,f)=>n+f.w*f.h,0)

export function duneField(bytes) {
  if(bytes.length!==count)throw Error('Invalid dune fields')
  let offset=0
  const maps=fields.map(f=>{
    const start=offset
    offset+=f.w*f.h
    return {...f,start}
  })
  function at(x,z){
    for(const f of maps){
      const a=(x-f.x)/f.step,b=(z-f.z)/f.step
      if(a<0||a>=f.w-1||b<0||b>=f.h-1)continue
      const i=Math.floor(a),j=Math.floor(b),k=f.start+i+j*f.w
      const u=a-i,v=b-j
      return ((1-v)*((1-u)*bytes[k]+u*bytes[k+1])+v*((1-u)*bytes[k+f.w]+u*bytes[k+f.w+1]))/255
    }
    return 0
  }
  function write(data,side,half){
    for(const f of maps)for(let j=0;j<f.h;j++){
      const start=(f.v+j)*side+f.u
      for(let i=0;i<f.w;i++)data[start+i]=half(bytes[f.start+j*f.w+i]/255)
    }
  }
  return {at,write}
}

export async function loadDunes(base){
  try{
    const res=await fetch(base+'land/dunes.bin')
    if(!res.ok)throw Error(res.statusText)
    const stream=res.body.pipeThrough(new DecompressionStream('deflate'))
    return duneField(new Uint8Array(await new Response(stream).arrayBuffer()))
  }catch(error){
    console.warn('Dune survey unavailable. Using channel deposits.',error)
    return duneField(new Uint8Array(count))
  }
}

// Generate the GLSL lookup from the same origins and spacing as the wheels.
export const duneLookup=`
float mappedSand(vec2 p){
  float sand=0.;
  ${fields.map(({x,z,step,u,v,w,h})=>`
  if(p.x>=${x}.&&p.y>=${z}.&&p.x<${x+step*(w-1)}.&&p.y<${z+step*(h-1)}.){
    vec2 at=(p-vec2(${x}.,${z}.))/${step}.;
    sand=textureLod(midDEM,vec3((at+vec2(${u}.5,${v}.5))/1025.,9.),0.).r;
  }`).join('else')}
  return sand;
}
`
