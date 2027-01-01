// One worker owns terrain decompression for the entire drive. The same
// 2 km tile can be requested by prefetch and map travel before either
// finishes. Share its promise and clear every pending consumer on teardown.
export function heightReader(worker,root,signal){
  const queue=new Map()
  let closed
  function stop(error){
    if(closed)return
    closed=error||Error('Terrain decoder stopped')
    worker.terminate()
    for(const request of queue.values())request.reject(closed)
    queue.clear()
  }
  worker.onmessage=({data:{url,error,heights}})=>{
    const request=queue.get(url)
    if(!request)return
    queue.delete(url)
    if(error)request.reject(Error(url+' '+error))
    else request.resolve(heights)
  }
  worker.onerror=e=>stop(Error(e.message||'Terrain decoder failed'))
  worker.onmessageerror=()=>stop(Error('Unreadable terrain response'))
  if(signal?.aborted)stop(signal.reason)
  else signal?.addEventListener('abort',()=>stop(signal.reason),{once:true})
  return (key,n)=>{
    if(closed)return Promise.reject(closed)
    const url=new URL(key+'.bin',root).href
    const current=queue.get(url)
    if(current)return current.promise
    const request={}
    request.promise=new Promise((resolve,reject)=>Object.assign(request,{resolve,reject}))
    queue.set(url,request)
    try{
      worker.postMessage({url,n})
    }catch(error){
      queue.delete(url)
      request.reject(error)
    }
    return request.promise
  }
}
