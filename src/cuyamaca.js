// Signed distance to the July 2025 shoreline, followed by vegetation
// index from the same Sentinel-2 pass. Store both in unused alpha lanes.
const layers=[[130,130],[460,315]]
const count=layers.reduce((n,[w,h])=>n+w*h,0)

export async function loadCuyamaca(base){
  try{
    const response=await fetch(base+'land/cuyamaca.bin')
    if(!response.ok)throw Error(response.statusText)
    const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
    if(bytes.length!==count)throw Error('Incomplete Cuyamaca field')
    return bytes
  }catch(error){
    console.warn('Lake Cuyamaca using aerial imagery',error)
    return new Uint8Array(count)
  }
}

export function writeCuyamaca({data,width,height},bytes){
  let k=0
  for(const [layer,[w,h]] of layers.entries()){
    for(let j=0;j<h;j++){
      const first=(layer*height+j)*width*4+3
      for(let i=0;i<w;i++)data[first+i*4]=bytes[k++]
    }
  }
}
