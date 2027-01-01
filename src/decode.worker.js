import {unpack} from './decode.js'
self.onmessage=async({data:{url,n}})=>{
  try {
    const response=await fetch(url)
    if (!response.ok)throw Error(response.statusText)
    const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
    const heights=unpack(new Uint8Array(await new Response(stream).arrayBuffer()),n)
    self.postMessage({url,heights},[heights.buffer])
  } catch (e) { self.postMessage({url,error:String(e)}) }
}
