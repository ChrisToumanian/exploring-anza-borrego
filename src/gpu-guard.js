// One renderer per origin. Acquire before importing the game or fetching
// textures. Other tabs remain a lightweight HTML page until explicitly retried.
export async function acquireGame(locks,signal){
  if(!locks)return true
  return new Promise((resolve,reject)=>{
    locks.request('exploring-anza-borrego:renderer',{ifAvailable:true},lock=>{
      resolve(!!lock&&!signal.aborted)
      if(!lock||signal.aborted)return
      return new Promise(release=>signal.addEventListener('abort',()=>release(),{once:true}))
    }).catch(reject)
  })
}

// A busy graphics queue should slow visual updates, not physics. Only poll
// the previous submission, never block the main thread waiting for the GPU.
export function gpuPace(gl){
  let fence=null,next=0
  return {
    ready(now,fps){
      if(now+.4<next)return false
      if(fence){
        const status=gl.clientWaitSync(fence,0,0)
        if(status===gl.TIMEOUT_EXPIRED)return false
        gl.deleteSync(fence)
        fence=null
        if(status===gl.WAIT_FAILED)return false
      }
      if(gl.isContextLost())return false
      const interval=1000/fps
      next=Math.max(next+interval,now+interval*.57)
      return true
    },
    submitted(){
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    }
  }
}
