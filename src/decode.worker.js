import {unpack} from './decode.js'
import {gradeHighways} from './grades.js'
import {preserveWashes} from './openings.js'
import {toHalfFloat} from 'three/src/extras/DataUtils.js'
self.onmessage=async({data:{url,n}})=>{
  try {
    // Keep the unversioned page ID for grading and the worker reply.
    const response=await fetch(url+'?v='+import.meta.env.VITE_GAME_VERSION)
    if (!response.ok)throw Error(response.statusText)
    const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
    let heights=unpack(new Uint8Array(await new Response(stream).arrayBuffer()),n)
    if(url.includes('/land/mid/')||url.includes('/land/outer/')){
      // Only the visual intermediate layer is quantized to half floats.
      heights=Uint16Array.from(heights,toHalfFloat)
    }else{
      // Grade the shared page before the tyre sampler and terrain atlas see it.
      const id=url.slice(url.lastIndexOf('/')+1,-4)
      const restore=preserveWashes(id,heights,n)
      gradeHighways(id,heights,n)
      restore?.()
    }
    self.postMessage({url,heights},[heights.buffer])
  } catch (e) { self.postMessage({url,error:String(e)}) }
}
