import grids from './landmark-grids.json' with {type:'json'}

// Four independent square surveys share one localDEM layer. Keep lookup cheap
// for the thousands of tyre, scatter and surface probes outside the inserts.
const sites=grids.map(([name,x,z,step],i)=>({
  x,z,k:1/step,slot:i,half:511.5*step,offset:1024*((i&1)+(i>>1)*2049)
}))
export function selectSurvey(uniform,x,z){
  let nearest=Infinity,site
  for(const s of sites){
    const dx=Math.max(0,Math.abs(x-s.x-s.half)-s.half)
    const dz=Math.max(0,Math.abs(z-s.z-s.half)-s.half)
    const d=dx*dx+dz*dz
    if(d<nearest){nearest=d;site=s}
  }
  // Two expanded footprints never overlap within the shader's fade
  // distance. The selected page can change only after it has faded.
  if(nearest>345*345)uniform.set(0,0,0,0)
  else uniform.set(site.x,site.z,site.k,site.slot)
}
export function surveyHeight(data,x,z,h){
  for(const s of sites){
    const u=(x-s.x)*s.k
    if(u<=0||u>=1023)continue
    const v=(z-s.z)*s.k
    const edge=Math.min(u,v,1023-u,1023-v)
    if(edge<=0)continue
    const i=Math.floor(u),j=Math.floor(v),k=s.offset+2049*j+i
    const a=u-i,b=v-j
    const height=(1-b)*(data[k]*(1-a)+data[k+1]*a)+b*(data[k+2049]*(1-a)+data[k+2050]*a)
    const f=Math.min(1,edge/32)
    return h+(height-h)*f*f*(3-2*f)
  }
  return h
}
