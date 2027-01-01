import * as THREE from 'three'
import {createFilm} from './film.js'
import {mountReflections} from './reflection.js'
import {createDefender} from './defender.js'
import {createDesert} from './desert.js'
import {createLand} from './land.js'
import {controls} from './controls.js'
import {driver} from './drive.js'
import {light} from './light.js'
import {chase} from './chase.js'
import {wake} from './wake.js'
import {driveSound} from './sound.js'
import {landmarks} from './landmarks.js'

const start={x:32574.95,z:-1433.4,heading:2.62,anticline:true}
if(import.meta.env.DEV) {
  const view=new URLSearchParams(location.search).get('check')
  if(view)start.anticline=false
  if(view==='jump'||view==='entrance')Object.assign(start,{x:33081.8,z:-4307.48,heading:view==='jump'?2.042:-2.635})
  if(view==='gorge')Object.assign(start,{x:32976.35,z:-3253.36,heading:-2.50})
  if(view==='wind')Object.assign(start,{x:32343.78,z:-913.11,heading:2.76})
  if(view==='bend')Object.assign(start,{x:32355,z:-526,heading:1.415})
  if(view==='overlook')Object.assign(start,{x:27858.64,z:17384.39,heading:-1.4})
  if(view==='rock')Object.assign(start,{x:32901,z:-618,heading:1.5})
  if(view==='road')Object.assign(start,{x:28342.67,z:17793.12,heading:3})
}
async function run(){
  const canvas=document.querySelector('canvas')
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.04
  if(!renderer.extensions.has('OES_texture_float_linear'))throw Error('This scene needs linear floating-point texture filtering.')
  const scene=new THREE.Scene()
  scene.fog=new THREE.FogExp2(0xc9afac,.00047)
  const camera=new THREE.PerspectiveCamera(54,1,.14,48000)
  function resize(){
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
  const [land,illuminate]=await Promise.all([createLand(scene,start,renderer),light(scene,renderer)])
  const {heightAt,surfaceAt}=land
  const [rover,desert]=await Promise.all([createDefender(heightAt,land.sand),createDesert(scene,heightAt,surfaceAt)])
  scene.add(rover.root)
  const reflect=mountReflections(renderer,scene,rover.root)
  const sim=driver(start,heightAt,surfaceAt)
  const s=sim.state
  const follow=chase(camera,s,heightAt)
  const dust=wake(scene,heightAt,land.pavement)
  const points=landmarks(scene,heightAt)
  const profile=import.meta.env.DEV && new URLSearchParams(location.search).has('check')
  let last=performance.now(),accumulator=0,ready=false,frames=0,since=last
  const fixed=1/120
  function draw(now) {
    const dt=Math.min(.09,Math.max(0,(now-last)*.001))
    last=now
    if(document.hidden)return
    const c=input(dt)
    accumulator+=dt
    while(accumulator>=fixed) {
      sim.step(fixed,c)
      accumulator-=fixed
    }
    if(land.update(s.x,s.z,dt))desert.invalidate()
    desert.update(s.x,s.z,s.heading,s.clearance)
    rover.root.position.set(s.x,s.y,s.z)
    rover.root.rotation.set(s.pitch,-s.heading,s.roll,'YXZ')
    rover.update({...s,dt})
    follow(dt,c)
    land.light(illuminate(s,heightAt))
    dust(dt,s)
    points(s.x,s.z)
    engine(s,c,land.pavement(s.x,s.z))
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
  renderer.setAnimationLoop(draw)
}
run().catch(error=>{
  console.error(error)
  const banner=document.getElementById('error')
  banner.hidden=false
  banner.textContent='Unable to load the landscape. '+error.message
})
