import {createLoadingScreen} from './loading.js'
import {acquireGame} from './gpu-guard.js'

// Keep the title and error handling available while Three.js downloads.
const lifetime=new AbortController()
const screen=createLoadingScreen(lifetime.signal)
const canvas=document.getElementById('world')
function notice(text,button,action){
  const panel=document.createElement('div')
  panel.id='graphics-notice'
  panel.setAttribute('role','alert')
  const message=document.createElement('p')
  message.textContent=text
  const retry=document.createElement('button')
  retry.textContent=button
  retry.onclick=action
  panel.append(message,retry)
  document.body.append(panel)
  retry.focus()
}
window.addEventListener('pagehide',()=>lifetime.abort(),{once:true})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
canvas.addEventListener('webglcontextlost',event=>{
  // Don't let Three restore the entire scene in a loop on a struggling GPU.
  event.stopImmediatePropagation()
  if(lifetime.signal.aborted)return
  lifetime.abort()
  notice('Graphics stopped responding. The drive has paused.','Restart on Low',()=>{
    const url=new URL(location.href)
    url.searchParams.set('quality','low')
    location.replace(url)
  })
},{once:true})
async function start(){
  if(!await acquireGame(navigator.locks,lifetime.signal)){
    if(!lifetime.signal.aborted)notice('The game is already open in another tab. Close that tab to play here.','Try again',()=>location.reload())
    return
  }
  const {run}=await import('./main.js')
  lifetime.signal.throwIfAborted()
  screen.progress(.04)
  await run(screen.progress,lifetime.signal)
  screen.finish()
}

start().catch(error=>{
  if(lifetime.signal.aborted)return
  lifetime.abort()
  console.error(error)
  screen.fail('Unable to load the landscape. '+(error.message||'Please reload the page.'))
})
