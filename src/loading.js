// Static markup paints before the game module and its assets arrive.
export function createLoadingScreen(signal) {
  const screen=document.getElementById('loading')
  const meter=document.getElementById('loading-progress')
  const percent=document.getElementById('loading-percent')
  const error=document.getElementById('error')
  const slow=document.getElementById('loading-slow')
  let closed=false,timer

  function stopTimer(){
    clearInterval(timer)
    slow.hidden=true
  }
  signal?.addEventListener('abort',stopTimer,{once:true})
  function showWait(){
    const retry=document.getElementById('loading-retry')
    const elapsed=document.getElementById('loading-time')
    const url=new URL(location.href)
    if(url.searchParams.get('quality')==='low')retry.textContent='Try again'
    url.searchParams.set('quality','low')
    retry.href=url.href
    const since=performance.now()
    timer=setInterval(()=>{
      const seconds=Math.floor((performance.now()-since)/1000)
      if(seconds<10)return
      elapsed.textContent='Preparing this view · '+seconds+'s'
      slow.hidden=false
    },1000)
  }

  function progress(fraction,label) {
    if(closed || !Number.isFinite(fraction) || fraction<=meter.value)return
    meter.value=Math.min(1,fraction)
    if(timer===undefined&&meter.value>=.87&&meter.value<1)showWait()
    if(label&&meter.labels?.[0])meter.labels[0].textContent=label
    percent.textContent=Math.floor((meter.value+Number.EPSILON)*100)+'%'
  }
  function finish() {
    if(closed)return
    progress(1)
    stopTimer()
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
    stopTimer()
    closed=true
    meter.parentElement.hidden=true
    error.hidden=false
    error.textContent=String(message?.message??message??'').trim() ||
      'Unable to load the landscape. Please reload to try again.'
  }
  return {progress,finish,fail}
}
