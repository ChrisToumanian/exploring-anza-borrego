import {idleRPM} from './powertrain.js'

// CC0 engine-bay recording. Each loop contains a known number of firing
// pulses. Mix by indicated RPM, play back at actual crank speed.
const clips=[
  ['idle',76,780],['crawl',56,1050],['drive',52,1570],
  ['pull',80,2100],['rev',76,2930]
]
const clamp=x=>Math.min(1,Math.max(0,x))
async function engineBank(context,output){
  const voices=await Promise.all(clips.map(async ([name,pulses,center])=>{
    try{
      const response=await fetch(`${import.meta.env.BASE_URL}audio/${name}.wav`,{cache:'no-cache'})
      if(!response.ok)throw new Error(`${response.status} ${name}`)
      const buffer=await context.decodeAudioData(await response.arrayBuffer())
      const sound=context.createBufferSource(), amp=context.createGain()
      sound.buffer=buffer
      sound.loop=true
      amp.gain.value=0
      sound.connect(amp).connect(output)
      // Four cylinders, four strokes => two combustion events per revolution.
      const rpm=30*pulses/buffer.duration
      sound.playbackRate.value=idleRPM/rpm
      return {sound,gain:amp.gain,rpm,center}
    } catch(error){
      console.warn('Diesel loop unavailable',name,error)
      return null
    }
  }))
  // Start all sources on one sample clock to preserve phase while blending.
  const start=context.currentTime+.025
  const bank=voices.filter(Boolean)
  for(const v of bank)v.sound.start(start)
  return bank
}

export function tyreGain(s,paved){
  if(s.airborne)return 0
  const roll=Math.min(1,Math.abs(s.speed)*.12)*(.07+Math.min(.18,s.rough*.26)+.08*s.brake)
  // Soil softness averages all four contact patches. Fade out 3 dB of
  // gravel hiss in loose sand, including the wheelspin contribution.
  return (roll+.125*s.slip)*(1-.9*clamp(paved))*(1-.29*clamp(s.softness??0))
}

export function driveSound(){
  let context,master,gain,gravel,impact,wind,filter
  let audible=false,bank=[]
  const start=()=>{
    if(!window.AudioContext)return
    if(context){context.resume().catch(()=>{});return}
    context=new AudioContext()
    master=context.createGain()
    master.gain.value=0
    master.connect(context.destination)
    gain=context.createGain()
    filter=context.createBiquadFilter()
    filter.type='lowpass'
    filter.frequency.value=2400
    filter.Q.value=-3
    gain.connect(filter).connect(master)
    engineBank(context,gain).then(voices=>{bank=voices})
    const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate)
    const signal=buffer.getChannelData(0)
    for(let i=0;i<signal.length;i++)signal[i]=Math.random()*2-1
    function noise(hz,Q,level,to){
      const sound=context.createBufferSource(),eq=context.createBiquadFilter()
      eq.type='bandpass'; eq.frequency.value=hz; eq.Q.value=Q
      const amp=context.createGain()
      amp.gain.value=level
      sound.buffer=buffer; sound.loop=true
      sound.connect(eq).connect(amp).connect(to)
      sound.start(0,Math.random())
      return amp.gain
    }
    gravel=noise(2150,.55,0,master)
    impact=noise(94,1.5,0,master)
    wind=noise(360,.65,0,master)
  }
  window.addEventListener('keydown',start)
  window.addEventListener('pointerdown',start)
  const mute=()=>{
    if(!master||!audible)return
    audible=false
    master.gain.setTargetAtTime(0,context.currentTime,.04)
  }
  window.addEventListener('blur',mute)
  document.addEventListener('visibilitychange',mute)
  function update(s,c,paved,rpm){
    const demand=Math.max(c.throttle,c.reverse)
    if(!context&&demand>.08)start()
    if(!context||document.hidden||!document.hasFocus())return
    const t=context.currentTime
    if(!audible){
      master.gain.setTargetAtTime(.32,t,.3)
      audible=true
    }
    const a=Math.abs(s.speed)
    // The opposite pedal is a brake until the transmission engages.
    const throttle=s.brake?0:demand
    const load=throttle*(s.airborne?.24:clamp(.85+(s.grade||0)*.8))
    // Throttle opens the intake and brings in the more heavily loaded
    // recording earlier without changing its pitch relative to the others.
    const mix=rpm+load*180
    for(let i=0;i<bank.length;i++){
      const v=bank[i]
      const next=bank[i+(mix<v.center?-1:1)]
      const distance=next?clamp((mix-v.center)/(next.center-v.center)):0
      const weight=Math.cos(distance*Math.PI*.5)
      v.sound.playbackRate.setTargetAtTime(rpm/v.rpm,t,.105)
      v.gain.setTargetAtTime(weight,t,.08)
    }
    gain.gain.setTargetAtTime(.57+.52*load+.16*clamp(a*.11),t,.08)
    filter.frequency.setTargetAtTime(1800+rpm*.55+load*3000,t,.09)
    impact.setTargetAtTime((s.landing??0)**2*.92,t,.02)
    gravel.setTargetAtTime(tyreGain(s,paved),t,.055+.05*clamp(s.softness??0))
    wind.setTargetAtTime(.013+.00045*a*a,t,.1)
  }
  update.mute=mute
  return update
}
