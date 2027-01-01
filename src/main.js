import * as THREE from 'three'
import {createFilm} from './film.js'
import {mountReflections} from './reflection.js'
import {vehicleContact} from './contact.js'
import {createDefender} from './defender.js'
import {createDesert} from './desert.js'
import {createLand} from './land.js'
import {controls} from './controls.js'
import {driver} from './drive.js'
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
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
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
  const input=controls(canvas)
  const engine=driveSound()
  // The terrain and both panoramas load concurrently. Weight the phases
  // independently of completion order and reserve the end for rendering.
  let terrain=0,sky=0
  const landscape=()=>progress(.08+.40*terrain+.14*sky)
  landscape()
  const [land,illuminate]=await Promise.all([
    createLand(scene,start,renderer,f=>{terrain=f;landscape()}),
    light(scene,renderer,f=>{sky=f;landscape()})
  ])
  progress(.65)
  const {surfaceAt}=land
  const slab=tiltedSlab(scene,land.sand)
  let rockAt=()=>-Infinity
  const ground=(x,z)=>Math.max(land.heightAt(x,z),slab(x,z),land.ledgeAt(x,z),rockAt(x,z))
  const {heightAt,wallDistance,update:updateFold}=await fold(scene,ground,foldMaterial(land.rockFields))
  progress(.70)
  const [rover,desert]=await loadGroup([
    createDefender(ground,land.sand),
    createDesert(scene,land.heightAt,surfaceAt,land.soilAt,land.screeAt)
  ],f=>progress(.70+.16*f))
  rockAt=desert.rockAt
  scene.add(rover.root)
  const contact=vehicleContact(scene,rover.root)
  const reflect=mountReflections(renderer,scene,rover.root)
  let shelter=land.shelter
  const sim=driver(start,heightAt,surfaceAt,land.soilAt)
  const s=sim.state
  const follow=chase(camera,s,ground,(x,y,z)=>Math.min(wallDistance(x,y,z),land.wallDistance(x,y,z)))
  const dust=wake(scene,ground,land.pavement)
  const points=landmarks(scene,land.heightAt)
  const profile=import.meta.env.DEV && new URLSearchParams(location.search).has('check')
  let last=performance.now(),accumulator=0,ready=false,frames=0,since=last
  const instruments=createInstruments(land.heightAt)
  const motor=dieselDrive()
  let time=0,paused=false
  const fixed=1/120
  function draw(now) {
    const dt=Math.min(.09,Math.max(0,(now-last)*.001))
    last=now
    if(document.hidden)return
    const c=input(dt)
    if(c.pause){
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
    resized=false
    accumulator+=dt
    while(accumulator>=fixed) {
      sim.step(fixed,c)
      accumulator-=fixed
    }
    const changed=land.update(s.x,s.z,dt)
    if(changed)desert.invalidate()
    if(changed||shelter!==land.shelter){
      shelter=land.shelter
      reflect.invalidate()
    }
    updateFold(s.x,s.z)
    desert.update(s.x,s.z,s.heading,s.clearance)
    rover.root.position.set(s.x,s.y,s.z)
    rover.root.rotation.set(s.pitch,-s.heading,s.roll,'YXZ')
    rover.update({...s,dt})
    contact()
    follow(dt,c)
    land.light(illuminate(s,land.heightAt))
    dust(dt,s)
    points(s.x,s.z)
    time+=dt
    const {rpm,gear}=motor(time,s,s.brake?0:Math.max(c.throttle,c.reverse))
    if(!paused)engine(s,c,land.pavement(s.x,s.z),rpm)
    instruments.update(dt,s,gear,rpm)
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
  while(!ready)draw(await new Promise(resolve=>requestAnimationFrame(resolve)))
  renderer.setAnimationLoop(draw)
}
