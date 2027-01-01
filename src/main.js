import * as THREE from 'three'
import {createFilm} from './film.js'
import {mountReflections} from './reflection.js'
import {vehicleContact} from './contact.js'
import {createDefender} from './defender.js'
import {createDesert} from './desert.js'
import {createLand} from './land.js'
import {controls} from './controls.js'
import {driver} from './drive.js'
import {driveLoop} from './drive-loop.js'
import {sceneRedraw} from './redraw.js'
import {light} from './light.js'
import {chase} from './chase.js'
import {wake} from './wake.js'
import {dieselDrive} from './transmission.js'
import {createInstruments} from './instruments.js'
import {driveSound} from './sound.js'
import {startAtFold} from './fold-data.js'
import {fold} from './fold.js'
import {foldMaterial} from './fold-material.js'
import {inspectionStart} from './inspection.js'
import {tiltedSlab} from './slab.js'
import {landmarks} from './landmarks.js'
import {loadGroup} from './load-group.js'

const start={...startAtFold}
if(import.meta.env.DEV) {
  const view=new URLSearchParams(location.search).get('check')
  if(view)start.anticline=false
  Object.assign(start,inspectionStart(view))
  if(view==='jump'||view==='entrance')Object.assign(start,{x:33081.8,z:-4307.48,heading:view==='jump'?2.042:-2.635})
  if(view==='climb')Object.assign(start,{x:32701.074,z:-1309.953,heading:-2.092507})
  if(view==='gorge')Object.assign(start,{x:32976.35,z:-3253.36,heading:-2.50})
  if(view==='wind')Object.assign(start,{x:32343.78,z:-913.11,heading:2.76})
  if(view==='bend')Object.assign(start,{x:32355,z:-526,heading:1.415})
  if(view==='overlook')Object.assign(start,{x:27858.64,z:17384.39,heading:-1.4})
  if(view==='rock')Object.assign(start,{x:32901,z:-618,heading:1.5})
  if(view==='road')Object.assign(start,{x:28342.67,z:17793.12,heading:3})
}
export async function run(progress){
  const canvas=document.getElementById('world')
  const profile=import.meta.env.DEV && new URLSearchParams(location.search).has('check')
  const still=import.meta.env.DEV&&profile&&new URLSearchParams(location.search).has('still')
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:still,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.04
  if(!renderer.extensions.has('OES_texture_float_linear'))throw Error('This scene needs linear floating-point texture filtering.')
  const scene=new THREE.Scene()
  scene.fog=new THREE.FogExp2(0xc9afac,.00047)
  const camera=new THREE.PerspectiveCamera(54,1,.14,48000)
  let resized=true
  function resize(){
    resized=true
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(3800000/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  resize()
  addEventListener('resize',resize)
  const film=createFilm(renderer,camera)
  const input=still?()=>({throttle:0,reverse:0,brake:0,steer:0,yaw:0,pitch:0,zoom:0,looking:false,pause:false}):controls(canvas)
  const engine=still?()=>{}:driveSound()
  // The terrain and both panoramas load concurrently. Weight the phases
  // independently of completion order and reserve the end for rendering.
  let terrain=0,sky=0
  const landscape=()=>progress(.08+.40*terrain+.14*sky)
  landscape()
  const [land,illuminate]=await Promise.all([
    createLand(scene,start,renderer,f=>{terrain=f;landscape()},camera.position),
    light(scene,renderer,f=>{sky=f;landscape()})
  ])
  progress(.65)
  const {surfaceAt}=land
  const slab=tiltedSlab(scene,land.sand)
  let rockAt=()=>-Infinity
  const ground=(x,z)=>Math.max(land.heightAt(x,z),slab(x,z),land.ledgeAt(x,z),rockAt(x,z))
  const omitPhoto=profile&&new URLSearchParams(location.search).has('noProjection')
  const {heightAt,wallDistance,update:updateFold}=await fold(scene,ground,foldMaterial(land.rockFields,omitPhoto))
  progress(.70)
  const [rover,desert]=await loadGroup([
    createDefender(ground,land.sand),
    createDesert(scene,land.heightAt,surfaceAt,land.soilAt,land.screeAt,slab)
  ],f=>progress(.70+.16*f))
  rockAt=desert.rockAt
  scene.add(rover.root)
  const contact=vehicleContact(scene,rover.root)
  const reflect=mountReflections(renderer,scene,rover.root)
  const redraw=sceneRedraw(scene,land,camera,reflect)
  const sim=driver(start,heightAt,surfaceAt,land.soilAt,land.pavement)
  const s=sim.state
  const follow=chase(camera,s,ground,(x,y,z)=>Math.min(wallDistance(x,y,z),land.wallDistance(x,y,z)))
  const dust=wake(scene,ground,land.pavement)
  const points=landmarks(scene,land.heightAt)
  let launch,accumulator=0,ready=false,frames=0,since=performance.now()
  let observations=0,submissions=0,period=0
  const instruments=createInstruments(land.heightAt)
  const motor=dieselDrive()
  let time=0,paused=false
  const fixed=1/120
  function draw(now,dt) {
    if(document.hidden)return
    const c=input(dt)
    if(c.pause){
      launch=undefined
      paused=!paused
      instruments.pause(paused)
      if(paused)engine.mute()
      accumulator=0
    }
    if(paused&&ready){
      if(resized)film(scene)
      resized=false
      return
    }
    if(import.meta.env.DEV&&profile){
      const full=c.throttle>.98
      if(full&&!launch)launch={now,time,last:now,peak:0,next:4,distance:0}
      if(launch){
        launch.peak=Math.max(launch.peak,now-launch.last)
        launch.last=now
        if(!full||time-launch.time>=launch.next){
          console.debug(full?'Drive':'Released',((now-launch.now)/1000).toFixed(2),'s, sim',(time-launch.time).toFixed(2),
            's, longest frame',Math.round(launch.peak),'ms,',launch.distance.toFixed(1),'m,',s.speed.toFixed(2),'m/s')
          launch.next+=4
        }
        if(!full)launch=undefined
      }
    }
    accumulator+=dt
    while(accumulator>=fixed) {
      sim.step(fixed,c)
      if(import.meta.env.DEV&&launch)launch.distance+=Math.abs(s.speed)*fixed
      accumulator-=fixed
    }
    const changed=land.update(s.x,s.z,dt)
    if(changed)desert.invalidate()
    updateFold(s.x,s.z)
    desert.update(s.x,s.z,s.heading,s.clearance)
    const particles=dust(dt,s)
    points(s.x,s.z)
    time+=dt
    const {rpm,gear}=motor(time,s,s.brake?0:Math.max(c.throttle,c.reverse))
    if(!paused)engine(s,c,land.pavement(s.x,s.z),rpm)
    instruments.update(dt,s,gear,rpm)
    const present=redraw(now,s,c,particles,changed,resized||!ready||still)
    if(import.meta.env.DEV&&profile&&!still&&ready){
      if(!period)period=now
      observations++
      if(present)submissions++
      if(now-period>=4000){
        console.debug('Scene',observations,'input polls',submissions,'draws in',Math.round(now-period),'ms')
        observations=submissions=0
        period=now
      }
    }
    resized=false
    follow(dt,c,present)
    if(!present)return
    rover.root.position.set(s.x,s.y,s.z)
    rover.root.rotation.set(s.pitch,-s.heading,s.roll,'YXZ')
    rover.update({...s,dt})
    contact()
    land.light(illuminate(s,land.heightAt))
    reflect()
    const stats=film(scene)
    if(profile && ++frames===240) {
      console.debug(Math.round(240000/(now-since))+' fps',Math.round(s.x),Math.round(s.z))
      since=now
      frames=0
    }
    if(!ready) {
      ready=true
      document.body.classList.add('ready')
      console.info('Fish Creek Wash ready',stats.calls,'draw calls',stats.triangles,'triangles')
    }
  }
  progress(.90)
  // Keep startup errors on the loading screen through the first visible
  // frame, including the initial reflection capture and terrain upload.
  while(!ready)draw(await new Promise(resolve=>requestAnimationFrame(resolve)),0)
  // Reproducible local comparisons. Settle the suspension and let the
  // streamed shelf and reflection cube finish before freezing the view.
  if(still){
    for(let i=0;i<32;i++){
      await new Promise(resolve=>setTimeout(resolve,90))
      draw(performance.now(),1/12)
    }
    let pending=false
    function reframe(){
      if(pending||document.hidden)return
      pending=true
      requestAnimationFrame(now=>{pending=false;draw(now,0)})
    }
    addEventListener('resize',reframe)
    document.addEventListener('visibilitychange',reframe)
    reframe()
    document.body.dataset.still='ready'
    return
  }
  const loop=driveLoop(draw,()=>document.hidden)
  document.addEventListener('visibilitychange',()=>{
    resized=true
    accumulator=0
    launch=undefined
    loop.reset()
    if(import.meta.env.DEV)observations=submissions=period=0
  })
  renderer.setAnimationLoop(loop.frame)
}
