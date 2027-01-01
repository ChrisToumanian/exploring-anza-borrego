// The three surveyed squares share the last row of each northern tile with
// the first row of the next. Mirror the perimeter blend in relief.glsl.
export const gorgeSide=3073
export function gorgeHeight(heights,x,z,regular){
  const edge=Math.min(x-31872,33408-x,z+4608,-z)
  if(edge<=0)return regular
  const layer=Math.floor((z+4608)/1536)
  const sx=(x-31872)*2,sz=(z+4608-layer*1536)*2
  const ix=Math.floor(sx),iz=Math.floor(sz),u=sx-ix,v=sz-iz
  const n=gorgeSide,k=(layer*n+iz)*n+ix
  const h=(heights[k]*(1-u)+heights[k+1]*u)*(1-v)+(heights[k+n]*(1-u)+heights[k+n+1]*u)*v
  const f=Math.min(1,edge/32)
  return regular+(h-regular)*f*f*(3-2*f)
}
