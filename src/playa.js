const nx=512,nz=342
export function clarkBed(bytes){
  if(bytes.length!==nx*nz)throw Error('Invalid Clark playa grid')
  return function playaAt(x,z){
    if(x<14336||x>=20468||z< -40960||z>= -36868)return 0
    const u=(x-14336)/12,v=(z+40960)/12
    const i=Math.floor(u),j=Math.floor(v),k=j*nx+i,a=u-i,b=v-j
    return ((1-b)*(bytes[k]*(1-a)+bytes[k+1]*a)+b*(bytes[k+nx]*(1-a)+bytes[k+nx+1]*a))/255
  }
}
export async function loadPlaya(base){
  const res=await fetch(base+'land/clark.bin')
  if(!res.ok)throw Error('Could not load the Clark playa grid')
  const bytes=new Uint8Array(await res.arrayBuffer())
  const at=clarkBed(bytes)
  return {bytes,at}
}
