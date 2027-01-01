// The visible Chrome tab can miss animation callbacks for a second at a
// time even while input and normal timers are running. Keep one fallback
// timer for these gaps and share a single time base with the main loop.
export function driveLoop(draw,hidden,clock=performance,timers=window){
  let last=clock.now(),backup=false,timer,debt=0
  function schedule(){
    const remaining=58-(clock.now()-last)
    timer=timers.setTimeout(watch,Math.max(8,Math.ceil(remaining)))
  }
  function watch(){
    if(hidden())return
    if(clock.now()-last>=58)paint(true)
    schedule()
  }
  function paint(fallback){
    const now=clock.now(),delta=now-last
    if(hidden()||(!fallback&&backup&&delta<8))return
    last=now
    backup=fallback
    // Amortise a short terrain-upload hitch. Never integrate a long
    // suspension as a single jump or keep chasing a slow machine.
    const elapsed=Math.max(0,delta)
    const step=Math.min(90,elapsed+Math.min(debt,elapsed*.2))
    debt=elapsed>400?0:Math.min(180,Math.max(0,debt+elapsed-step))
    draw(now,step*.001)
  }
  function reset(){
    timers.clearTimeout(timer)
    last=clock.now()
    backup=false
    debt=0
    if(!hidden())schedule()
  }
  reset()
  return {frame:()=>paint(false),reset}
}
