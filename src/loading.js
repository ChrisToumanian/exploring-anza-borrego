// Static markup paints before the game module and its assets arrive.
export function createLoadingScreen() {
  const screen=document.getElementById('loading')
  const meter=document.getElementById('loading-progress')
  const percent=document.getElementById('loading-percent')
  const error=document.getElementById('error')
  let closed=false

  function progress(fraction,label) {
    if(closed || !Number.isFinite(fraction) || fraction<=meter.value)return
    meter.value=Math.min(1,fraction)
    if(label&&meter.labels?.[0])meter.labels[0].textContent=label
    percent.textContent=Math.floor((meter.value+Number.EPSILON)*100)+'%'
  }
  function finish() {
    if(closed)return
    progress(1)
    closed=true
    screen.style.pointerEvents='none'
    if(!screen.animate || matchMedia('(prefers-reduced-motion: reduce)').matches){
      screen.remove()
      return
    }
    const fade=screen.animate([{opacity:1},{opacity:0}],{duration:400,easing:'ease-in-out'})
    const remove=()=>screen.remove()
    fade.finished.then(remove,remove)
  }
  function fail(message) {
    if(closed)return
    closed=true
    meter.parentElement.hidden=true
    error.hidden=false
    error.textContent=String(message?.message??message??'').trim() ||
      'Unable to load the landscape. Please reload to try again.'
  }
  return {progress,finish,fail}
}
