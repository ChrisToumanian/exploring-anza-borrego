import {DataArrayTexture,LinearFilter,RedFormat} from 'three'

// Pages 0..15 cover the region at 8 m. Pages 16..18 cover Fish Creek at
// 1 m. Adjacent pages share their last/first post for bilinear filtering.
export const sunSide=1537
export const sunPages=19

export function sunTexture(data){
  if(data.length!==sunPages*sunSide*sunSide)throw Error('Invalid terrain sunlight field')
  const atlas=new DataArrayTexture(data,sunSide,sunSide,sunPages)
  atlas.format=RedFormat
  atlas.minFilter=atlas.magFilter=LinearFilter
  atlas.needsUpdate=true
  return atlas
}

export async function loadSunlight(base){
  const response=await fetch(base+'land/sunlight.bin')
  if(!response.ok)throw Error('Missing terrain sunlight field')
  const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
  return sunTexture(new Uint8Array(await new Response(stream).arrayBuffer()))
}
