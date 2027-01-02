import * as THREE from 'three'
import {createFilm} from './film.js'
import {mountReflections} from './reflection.js'
import {vehicleContact} from './contact.js'
import {createDefender} from './defender.js'
import {createDesert} from './desert.js'
import {createLand} from './land.js'
import {controls} from './controls.js'
import {pauseMenu,presets,applyQuality} from './graphics.js'
import {driver} from './drive.js'
import {constrain} from './boundary.js'
import {searchRecovery,footingScore} from './recovery.js'
import {driveLoop} from './drive-loop.js'
import {gpuPace} from './gpu-guard.js'
import {prepareGraphics} from './prepare-graphics.js'
import {sceneRedraw} from './redraw.js'
import {light} from './light.js'
import {chase} from './chase.js'
import {wake} from './wake.js'
import {dieselDrive} from './transmission.js'
import {createInstruments} from './instruments.js'
import {driveSound} from './sound.js'
import {splitMuted} from '../experiments/split-mountain/preview.js'
import {startAtFold} from './fold-data.js'
import {arrival,railView} from './destinations.js'
import {fold} from './fold.js'
import {foldMaterial} from './fold-material.js'
import {inspectionStart,fieldCamera} from './inspection.js'
import {tiltedSlab} from './slab.js'
import {landmarks} from './landmarks.js'
import {roadside} from './roadside.js'
import {bridgeRails} from './bridge-rails.js'
import {mainStreet} from './main-street.js'
import {ocotillo} from './ocotillo.js'
import {fieldSites} from './field-sites.js'
import {mountPlate} from './plate.js'
import {loadGroup} from './load-group.js'

const start=arrival(new URLSearchParams(location.search).get('start'))??{...startAtFold}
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
export async function run(progress,signal){
  const canvas=document.getElementById('world')
  const profile=import.meta.env.DEV && new URLSearchParams(location.search).has('check')
  const still=import.meta.env.DEV&&profile&&new URLSearchParams(location.search).has('still')
  // The film pass already resolves MSAA into a full-screen quad. A second
  // multisampled default framebuffer adds memory without improving edges.
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:still,powerPreference:'high-performance'})
  const pace=gpuPace(renderer.getContext())
  signal.addEventListener('abort',()=>{
    renderer.setAnimationLoop(null)
    const lost=renderer.getContext().isContextLost()
    renderer.dispose()
    if(!lost)renderer.forceContextLoss()
  },{once:true})
  if(renderer.capabilities.maxTextureSize<5120)throw Error('The regional map needs 5120 pixel texture support.')
  if(!renderer.extensions.has('EXT_color_buffer_float')&&!renderer.extensions.has('EXT_color_buffer_half_float'))
    throw Error('The sky needs floating-point render targets.')
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.04
  if(!renderer.extensions.has('OES_texture_float_linear'))throw Error('This scene needs linear floating-point texture filtering.')
  const scene=new THREE.Scene()
  scene.fog=new THREE.FogExp2(0xc9afac,.00047)
  const camera=new THREE.PerspectiveCamera(54,1,.14,48000)
  const menu=pauseMenu(document.getElementById('paused'))
  let level=menu.level
  let resized=true
  function resize(){
    resized=true
    menu.resize(renderer,camera,window,level)
  }
  resize()
  addEventListener('resize',resize,{signal})
  const film=createFilm(renderer,camera)
  const input=still?()=>({throttle:0,reverse:0,brake:0,steer:0,yaw:0,pitch:0,zoom:0,looking:false,pause:false}):controls(canvas,menu)
  const engine=still?()=>{}:driveSound()
  signal.addEventListener('abort',()=>{
    engine.mute?.()
    input.release?.()
  },{once:true})
  // The terrain and both panoramas load concurrently. Weight the phases
  // independently of completion order and reserve the end for rendering.
  let terrain=0,sky=0
  const landscape=()=>progress(.08+.40*terrain+.14*sky)
  landscape()
  const [land,illuminate]=await Promise.all([
    createLand(scene,start,renderer,f=>{terrain=f;landscape()},camera.position,signal),
    light(scene,renderer,f=>{sky=f;landscape()},level)
  ])
  progress(.65)
  signal.throwIfAborted()
  const {surfaceAt}=land
  const slab=tiltedSlab(scene,land.sand)
  let rockAt=()=>-Infinity
  const sites=ocotillo(scene,land.heightAt,land.pavement)
  const rails=bridgeRails(scene,land.heightAt,land.pavement)
  const eventSite=mainStreet(scene,land.heightAt)
  const field=fieldSites(scene,land.heightAt)
  const ground=(x,z)=>Math.max(land.heightAt(x,z),slab(x,z),land.ledgeAt(x,z),rockAt(x,z),
    sites.rockAt(x,z),rails.heightAt(x,z),eventSite.rockAt(x,z),field.heightAt(x,z))
  const omitPhoto=profile&&new URLSearchParams(location.search).has('noProjection')
  const {heightAt,wallDistance,update:updateFold}=await fold(scene,ground,foldMaterial(land.rockFields,omitPhoto))
  progress(.70)
  const [rover,desert]=await loadGroup([
    createDefender(ground,land.sand),
    createDesert(scene,land.heightAt,surfaceAt,land.soilAt,land.screeAt,slab,
      (x,z)=>eventSite.exclude(x,z)||field.exclude(x,z))
  ],f=>progress(.70+.16*f))
  rockAt=desert.rockAt
  let talus
  if(import.meta.env.DEV&&land.splitDetail){
    const {createTalus}=await import('../experiments/split-mountain/talus.js')
    talus=createTalus(scene,land,land.splitDetail,signal,desert.grain)
  }
  sites.grain=desert.grain
  eventSite.atlas=desert.atlas
  field.prepare(desert,land.sand)
  field(start.x,start.z)
  eventSite(start.x,start.z)
  sites(start.x,start.z)
  scene.add(rover.root)
  rover.setPaint(menu.paint)
  const setPlate=mountPlate(rover.root,menu.plate,menu.legacy)
  signal.addEventListener('abort',()=>setPlate.dispose(),{once:true})
  const contact=vehicleContact(scene,rover.root)
  const reflect=mountReflections(renderer,scene,rover.root)
  applyQuality(level,scene,land,desert)
  const redraw=sceneRedraw(scene,land,camera,reflect)
  // Keep structures, cliffs and tall boulders on their full collision
  // surface. Only low detached rock can support the tyre's rolling arc.
  const stoneAt=(x,z)=>{
    const top=Math.max(rockAt(x,z),sites.rockAt(x,z),field.stoneAt(x,z))
    if(top===-Infinity)return top
    const rise=top-land.heightAt(x,z)
    return rise>0&&rise<=.52?top:-Infinity
  }
  const sim=driver(start,heightAt,surfaceAt,land.soilAt,rails.pavement,stoneAt)
  const s=sim.state
  sim.shift({manual:menu.manual})
  rails.attach(s)
  const distanceToRock=(x,y,z)=>Math.min(wallDistance(x,y,z),land.wallDistance(x,y,z),
    eventSite.wallDistance(x,y,z),rails.wallDistance(x,y,z),field.distance(x,y,z))
  let follow=chase(camera,s,ground,distanceToRock)
  function placeVehicle(pose,mapArrival=false){
    wheelTravel=0
    // A map click on a bridge targets its deck. During a local recovery
    // the current height still distinguishes a wash from the road above.
    if(mapArrival)pose=rails.arrival(pose)
    try{sim.reset(pose)}
    finally{if(mapArrival)rails.attach(s)}
    s.anticline=false
    s.view=mapArrival?railView(s.x,s.z):undefined
    follow=chase(camera,s,ground,distanceToRock)
  }
  async function recoverVehicle(){
    if(switching||travelling)return
    travelling=true
    engine.mute?.()
    launch=undefined
    if(paused)menu.searching(true)
    else{
      shiftMessage.textContent='Finding level ground…'
      shiftMessage.hidden=false
      shiftHint=0
    }
    const rejected=[]
    let moved=false
    const placeScenery=({x,z,heading,clearance})=>{
      sites(x,z,true)
      eventSite(x,z,true)
      field(x,z,true)
      desert.invalidate()
      desert.update(x,z,heading,clearance)
    }
    try{
      for(let attempt=0;attempt<6;attempt++){
        const pose=await searchRecovery(s,heightAt,distanceToRock,rejected,land.heightAt,signal)
        if(!pose)break
        // Load the final pages, props and near-tyre rocks before committing
        // to the new position. A distant bare DEM can miss a ledge or fence.
        await land.prepareTravel(pose.x,pose.z)
        signal.throwIfAborted()
        placeScenery(pose)
        if(Number.isFinite(footingScore(pose,heightAt,distanceToRock))){
          placeVehicle(pose)
          moved=true
          instruments.invalidate()
          break
        }
        rejected.push(pose)
        await land.prepareTravel(s.x,s.z)
        placeScenery(s)
      }
    }catch(error){
      if(!signal.aborted){
        console.warn('Recovery failed',error)
        await land.prepareTravel(s.x,s.z).catch(console.warn)
        placeScenery(s)
      }
    }finally{
      if(paused)menu.searching(false)
      travelling=false
      input.release()
      if(!signal.aborted){
        // Even on an isolated ridge with no safe relocation, cancel
        // the tumble and put the suspension back on the current ground.
        const inPlace=!moved&&(!paused||s.overturned||s.tumbling)
        if(inPlace){
          placeVehicle({x:s.x,z:s.z,heading:s.heading})
          instruments.invalidate()
        }
        if(paused)resumePending=menu.recover(()=>moved||inPlace)
        else{
          if(inPlace){
            shiftMessage.textContent='Reset in place · Click the map to relocate'
            shiftHint=3.5
          }
          shiftMessage.hidden=moved
        }
        accumulator=0
        resized=true
        reflect.invalidate()
        loop.reset()
      }
    }
  }
  const dust=wake(scene,ground,rails.pavement)
  const points=landmarks(scene,land.heightAt)
  const shoulders=roadside(scene,land.heightAt,land.pavement)
  let launch,accumulator=0,wheelTravel=0,ready=false,frames=0,since=performance.now()
  let observations=0,submissions=0,period=0
  const instruments=createInstruments(land.heightAt,teleport,()=>input.toggleRange?.())
  const shiftMessage=document.getElementById('shift-message')
  let shiftHint=0
  const motor=dieselDrive()
  let time=0,paused=false
  let switching=false,resumePending=false,travelling=false
  async function teleport({x,z}){
    if(!ready||still||paused||switching||travelling||constrain(x,z,3).blocked)return
    travelling=true
    engine.mute()
    try{
      await land.prepareTravel(x,z)
      sites(x,z,true)
      eventSite(x,z,true)
      field(x,z,true)
      const point=eventSite.arrival(x,z,s.heading)
      const landing=field.arrival(point[0],point[1],s.heading)
      x=landing[0]
      z=landing[1]
      // Place the tyres on the clicked terrain, including off-trail rocks.
      // Only an explicit recovery searches for flatter ground.
      desert.invalidate()
      desert.update(x,z,s.heading)
      placeVehicle({x,z,heading:s.heading},true)
      instruments.invalidate()
      launch=undefined
    }catch(error){
      land.update(s.x,s.z,0)
      sites(s.x,s.z,true)
      eventSite(s.x,s.z,true)
      field(s.x,s.z,true)
      desert.invalidate()
      desert.update(s.x,s.z,s.heading,s.clearance)
      throw error
    }finally{
      input.release()
      reflect.invalidate()
      resized=true
      accumulator=0
      loop.reset()
      travelling=false
    }
  }
  async function prepareSelectedLevel(){
    switching=true
    menu.preparing(true)
    // Let the browser paint feedback before allocating the HDR targets.
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    try{
      const next=menu.level
      await illuminate.setQuality(next)
      const terrainChanged=(level===0)!==(next===0)
      level=next
      resize()
      applyQuality(level,scene,land,desert)
      if(terrainChanged)await prepareGraphics(renderer,scene,camera,signal)
      reflect.invalidate()
      resumePending=true
    }catch(error){
      console.error(error)
      document.getElementById('recovery-message').textContent='Could not prepare graphics. Try a lower setting.'
    }finally{
      menu.preparing(false)
      switching=false
    }
  }
  const fixed=1/120
  function updateScenery(dt){
    const changed=land.update(s.x,s.z,dt)
    if(import.meta.env.DEV)talus?.(s.x,s.z)
    sites(s.x,s.z,changed)
    eventSite(s.x,s.z,changed)
    const activity=field(s.x,s.z,land.nearChanged,dt)
    if(changed&&land.nearChanged)desert.invalidate()
    updateFold(s.x,s.z)
    desert.update(s.x,s.z,s.heading,s.clearance)
    points(s.x,s.z)
    shoulders(s.x,s.z,changed)
    rails(s.x,s.z,changed)
    return changed||activity
  }
  function draw(now,dt) {
    if(signal.aborted||document.hidden||switching||travelling)return
    if(ready&&!still&&!document.hasFocus())return
    const c=input(dt)
    if(resumePending){
      resumePending=false
      c.pause=true
      dt=0
    }
    if(ready&&c.reset&&!c.pause){
      recoverVehicle()
      return
    }
    // During a drag the menu previews the resolution without redrawing
    // the world. Pay for only the final selection, never the intervening stops.
    if(paused&&c.pause&&level!==menu.level){
      prepareSelectedLevel()
      return
    }
    if(c.pause){
      launch=undefined
      shiftMessage.hidden=true
      shiftHint=0
      paused=!paused
      instruments.pause(paused)
      menu.pause(paused,c.menuAxis)
      if(paused)engine.mute?.()
      else{
        if(s.manual!==menu.manual)sim.shift({manual:menu.manual})
        rover.setPaint(menu.paint)
        setPlate(menu.plate,menu.legacy)
        resized=true
      }
      accumulator=0
    }
    if(paused&&ready){
      if(resized&&pace.ready(now,30)){
        film(scene,presets[level])
        pace.submitted()
        resized=false
      }
      return
    }
    if(import.meta.env.DEV&&profile){
      const full=c.throttle>.98
      if(full&&!launch)launch={now,time,last:now,peak:0,next:4,distance:0,draws:0}
      if(launch){
        launch.peak=Math.max(launch.peak,now-launch.last)
        launch.last=now
        if(!full||time-launch.time>=launch.next){
          console.debug(full?'Drive':'Released',((now-launch.now)/1000).toFixed(2),'s, sim',(time-launch.time).toFixed(2),
            's, longest frame',Math.round(launch.peak),'ms,',launch.distance.toFixed(1),'m,',s.speed.toFixed(2),'m/s,',
            (1000*launch.draws/Math.max(1,now-launch.now)).toFixed(1),'rendered fps')
          launch.next+=4
        }
        if(!full)launch=undefined
      }
    }
    if(c.shiftUp||c.shiftDown||c.toggleRange){
      const notice=sim.shift(c)
      shiftMessage.textContent=notice||''
      shiftMessage.hidden=!notice
      shiftHint=notice?2.3:0
    }
    if(shiftHint>0&&((shiftHint-=dt)<=0||s.overturned))shiftMessage.hidden=true
    accumulator+=dt
    while(accumulator>=fixed) {
      sim.step(fixed,c)
      wheelTravel+=s.wheelSpeed*fixed
      if(import.meta.env.DEV&&launch)launch.distance+=Math.abs(s.speed)*fixed
      accumulator-=fixed
    }
    const changed=updateScenery(dt)
    const particles=dust(dt,s)
    time+=dt
    const {rpm,gear}=motor(time,s,s.brake?0:Math.max(c.throttle,c.reverse))
    if(s.overturned||(import.meta.env.DEV&&splitMuted))engine.mute?.()
    else if(!paused)engine(s,c,rails.pavement(s.x,s.z),rpm)
    instruments.update(dt,s,gear,rpm)
    const requested=redraw(now,s,c,particles,changed,resized||!ready||still)
    const present=requested&&pace.ready(now,level===0?30:60)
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
    if(present)resized=false
    follow(dt,c,present)
    if(import.meta.env.DEV&&still&&fieldCamera(camera,new URLSearchParams(location.search).get('check'))){
      rover.root.visible=false
    }
    if(!present)return
    rover.root.position.set(s.x,s.y,s.z)
    if(s.bodyRotation)rover.root.quaternion.copy(s.bodyRotation)
    else rover.root.rotation.set(s.pitch,-s.heading,s.roll,'YXZ')
    rover.update({...s,dt,wheelTravel})
    wheelTravel=0
    contact()
    illuminate(s,land.heightAt)
    reflect(presets[level].cadence)
    if(!reflect.initialized()){
      pace.submitted()
      if(!ready)progress(.94+.005*reflect.facesReady(),'Reflections '+reflect.facesReady()+' / 6')
      return
    }
    if(!ready)progress(.97,'Rendering')
    const stats=film(scene,presets[level])
    if(import.meta.env.DEV&&land.splitDetail?.photo)land.splitDetail.saveFrame(canvas,s.x,s.z)
    pace.submitted()
    if(import.meta.env.DEV&&launch)launch.draws++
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
  // Populate visibility and instance counts before choosing the programs.
  progress(.87,'Placing scenery')
  await new Promise(resolve=>requestAnimationFrame(resolve))
  signal.throwIfAborted()
  updateScenery(0)
  progress(.88,'Compiling shaders')
  const compiling=performance.now()
  const count=await prepareGraphics(renderer,scene,camera,signal,(done,total)=>{
    progress(.88+.05*done/total,'Shaders '+done+' / '+total)
  })
  const capturing=performance.now()
  progress(.94,'Reflections')
  // Keep startup errors on the loading screen through the first visible
  // frame, including the initial reflection capture and terrain upload.
  while(!ready){
    signal.throwIfAborted()
    draw(await new Promise(resolve=>requestAnimationFrame(resolve)),0)
  }
  console.info('Opening view',count,'shader programs in',Math.round(capturing-compiling),
    'ms, reflections and first frame in',Math.round(performance.now()-capturing),'ms')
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
  const loop=driveLoop(draw,()=>signal.aborted||document.hidden||!document.hasFocus())
  function resetClock(){
    resized=true
    accumulator=0
    launch=undefined
    loop.reset()
    if(import.meta.env.DEV)observations=submissions=period=0
  }
  addEventListener('focus',resetClock)
  addEventListener('blur',resetClock)
  document.addEventListener('visibilitychange',resetClock)
  signal.throwIfAborted()
  renderer.setAnimationLoop(loop.frame)
}
