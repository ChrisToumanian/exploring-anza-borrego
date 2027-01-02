import * as THREE from 'three'
import {createSoil} from './soil.js'
import {loadPlaya} from './playa.js'
import {loadDunes} from './dunes.js'
import {loadCuyamaca,writeCuyamaca} from './cuyamaca.js'
import {midrange} from './midrange.js'
import {heightReader} from './height-reader.js'
import {tileSize as size,sameLocalGround,drivingWindow} from './land-window.js'
import {gorgeHeight,gorgeSide,primeGorge} from './gorge.js'
import {selectSurvey,surveyHeight,surveyPage} from './landmark-terrain.js'
import {regionalRock} from './regional.js'
import {addScree,screeData} from './scree.js'
import {loadSunlight} from './sunlight.js'
import {washDatum} from './wash.js'
import {trails} from './trails.js'
import {writeTrailCoverage} from './trail-coverage.js'
import {cliffVolume} from './cliff-volume.js'
import {clipmap} from './clipmap.js'
import {horizonSize,loadShore} from './salton.js'
import {eye,projector,bendEye,bendProjection} from './tower.js'
import {applyFloor} from './shelves.js'
import {windCaves} from './wind-caves.js'
import {mudCaves} from './mud-caves.js'
import {loadGroup} from './load-group.js'
import {splitComparison} from '../experiments/split-mountain/preview.js'
import {writeBankField} from '../experiments/split-mountain/bank.js'
import {writeTrackField} from '../experiments/split-mountain/track.js'
import {shiftSurvey,writeHillField} from '../experiments/split-mountain/hills.js'

const base=import.meta.env.BASE_URL
const {min,max,floor,round}=Math
const textureLoader=new THREE.TextureLoader()
async function loadImage(file) {
  const texture=await textureLoader.loadAsync(base+file)
  texture.flipY=false
  texture.anisotropy=4
  return texture
}
function grid(data,n) {
  const t=new THREE.DataTexture(data,n,n,THREE.RedFormat,THREE.FloatType)
  t.magFilter=t.minFilter=THREE.LinearFilter
  t.needsUpdate=true
  return t
}
function heightLayers(data,n,layers) {
  const t=new THREE.DataArrayTexture(data,n,n,layers)
  t.format=THREE.RedFormat
  t.type=THREE.FloatType
  t.magFilter=t.minFilter=THREE.LinearFilter
  t.needsUpdate=true
  return t
}
function sample(data,n,x,z) {
  x=max(0,min(n-1,x))
  z=max(0,min(n-1,z))
  const i=min(n-2,floor(x)), j=min(n-2,floor(z))
  const u=x-i,v=z-j,k=j*n+i
  return (1-v)*(data[k]*(1-u)+data[k+1]*u)+v*(data[k+n]*(1-u)+data[k+n+1]*u)
}
function decoder(signal){
  const worker=new Worker(new URL('./decode.worker.js',import.meta.url),{type:'module'})
  return heightReader(worker,new URL(base+'land/',location.href),signal)
}

// Pack the three aggregate scans together. The terrain and paint share
// the sand layer, leaving one texture unit for the wash elevation field.
function repeat(t){
  t.wrapS=t.wrapT=THREE.RepeatWrapping
  t.minFilter=THREE.LinearMipmapLinearFilter
  t.magFilter=THREE.LinearFilter
  t.anisotropy=4
  t.generateMipmaps=true
  t.needsUpdate=true
  return t
}
async function materialArray(width,height,names){
  const buffer=new Uint8Array(width*height*4*names.length)
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.setTransform(1,0,0,-1,0,height)
  await Promise.all(names.map(async(name,index)=>{
    const file=name.includes('/')?name:name==='clay'?'land/clay.webp':
      'materials/'+name+(name==='tower'||name==='west-bank'?'.webp':'.jpg')
    const t=await loadImage(file)
    if(name==='clay'){
      ctx.save()
      ctx.resetTransform()
    }
    ctx.drawImage(t.image,0,0,width,height)
    if(name==='clay')ctx.restore()
    buffer.set(ctx.getImageData(0,0,width,height).data,index*width*height*4)
    t.dispose()
  }))
  return repeat(new THREE.DataArrayTexture(buffer,width,height,names.length))
}
async function readExperiment(name){
  const res=await fetch(base+'experiments/split-mountain/'+name+'.bin')
  if(!res.ok)throw Error('Missing Split Mountain '+name)
  return new Response(res.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
}
async function materials(split){
  const layers=['dry_ground_rocks','quarry_wall_02','gravelly_sand','clay']
  const stones=['fish_creek','shelves','tower','west-bank']
  if(import.meta.env.DEV&&split){
    layers.push('experiments/split-mountain/relief.png')
    for(const id of ['1940','1916','1911','1991','1856','0043'])stones.push('experiments/split-mountain/stone-'+id+'.png')
  }
  const [aggregate,rock,rills,lake,passes]=await Promise.all([
    materialArray(2048,2048,layers),
    materialArray(3072,960,stones),
    loadImage('materials/rills.webp'),loadCuyamaca(base),
    import.meta.env.DEV&&split&&readExperiment('passes')
  ])
  writeCuyamaca(rock.image,lake)
  // All sixteen texture bindings are already in use. Store the two slope
  // components and signed cavity term in unused aggregate alpha channels.
  const sheet=document.createElement('canvas')
  const {data:pixels,width,height}=aggregate.image
  const n=width*height*4
  if(import.meta.env.DEV&&passes){
    writeTrackField(rock.image)
    const bytes=new Uint8Array(passes)
    if(bytes.length!==n/2)throw Error('Invalid Split Mountain wash data')
    // G and B remain the sand and shingle grains. R and A share the
    // same filtering and store signed bed height and tyre compaction.
    for(let k=0,i=4*n;k<bytes.length;k+=2,i+=4){
      pixels[i]=bytes[k]
      pixels[i+3]=bytes[k+1]
    }
  }
  // Avoid a second 16 MiB canvas plus a 16 MiB readback on small devices.
  // Clip the full draw to each strip so interpolation crosses its edges.
  sheet.width=width
  sheet.height=256
  const ctx=sheet.getContext('2d',{willReadFrequently:true})
  for(let y=0;y<height;y+=sheet.height){
    ctx.drawImage(rills.image,0,-y,width,height)
    const flow=ctx.getImageData(0,0,width,sheet.height).data
    for(let i=0,k=y*width*4+3;i<flow.length;i+=4,k+=4){
      pixels[k]=flow[i]
      pixels[n+k]=flow[i+1]
      pixels[2*n+k]=flow[i+2]
    }
  }
  rills.dispose()
  sheet.width=sheet.height=1
  return {aggregateFields:{value:aggregate},rockFields:{value:rock}}
}

export async function createLand(scene,start,renderer,progress,chaseEye,signal) {
  const decode=decoder(signal)
  const roads=trails()
  roads.update(start.x,start.z)
  // The page count and sample spacing must match the worker's height grids,
  // even for a driver who played the previous build a moment ago.
  const cacheVersion='?v='+import.meta.env.VITE_GAME_VERSION
  const manifest=await (await fetch(base+'land/index.json'+cacheVersion)).json()
  const available=new Map(manifest.map(([i,j,k])=>[i+'_'+j,k]))
  const tiles=new Map()
  const loading=new Map()
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const uniforms={
    // Use one clearance envelope for the main pass and every reflection.
    chaseEye:{value:chaseEye??new THREE.Vector3()},
    bendProjection:{value:bendProjection},
    bendEye:{value:bendEye.clone().sub(new THREE.Vector3(32768,128,-2048))},
    towerProjection:{value:projector},
    towerEye:{value:eye.clone().sub(new THREE.Vector3(32768,128,-2048))},
    center:{value:new THREE.Vector2(start.x,start.z)},
    origin:{value:new THREE.Vector2()},
    roadMap:{value:roads.texture}, roadCorner:{value:roads.origin},
  }
  // Local inspection only. Zero depth rejects the two fixed sight lines
  // in both shader stages. Reusable rock samples and survey geometry stay.
  if(import.meta.env.DEV){
    const params=new URLSearchParams(location.search)
    if(params.get('split')==='1')uniforms.splitDetail=splitComparison(signal,()=>revision++)
    if(params.has('check')&&params.has('noProjection')){
      uniforms.towerProjection.value=projector.clone().multiplyScalar(0)
      uniforms.bendProjection.value=bendProjection.clone().multiplyScalar(0)
    }
  }
  const rangeWidth=5120
  const coarse=decode('ranges',rangeWidth)
  const horizon=decode('salton',horizonSize)
  const satellite=loadImage('land/satellite.webp')
  const rangesDusk=loadImage('land/ranges-dusk.webp')
  const maps=materials(uniforms.splitDetail)
  const groundMaterial=new THREE.MeshLambertMaterial({dithering:true})
  const mud=mudCaves(scene,groundMaterial)
  const screeMap=screeData(base).catch(e=>{console.warn('Scree layer unavailable',e);return null})
  const gorge=new Float32Array(3*gorgeSide*gorgeSide)
  const corridor=[0,1,2].map(async i=>{
    gorge.set(await decode('gorge'+i,gorgeSide),i*gorgeSide*gorgeSide)
  })
  const side=size+1
  const pages=new Float32Array(5*side*side)
  const atlas=heightLayers(pages,side,5)
  const survey=pages.subarray(4*side*side)
  let currentSurvey=null
  const landmarkGrid=new THREE.Vector4()
  uniforms.landmarkGrid={value:landmarkGrid}
  const resident=[],layers=new THREE.Vector4(),intervals=new THREE.Vector4()
  uniforms.localDEM={value:atlas}
  uniforms.layers={value:layers}
  uniforms.intervals={value:intervals}
  // A quartet of separate texture samplers would exceed the 16 units
  // available on some devices. Match the DEM layers by tile parity.
  const imagery=new THREE.DataArrayTexture(new Uint8Array(4*size*size*4),size,size,4)
  imagery.magFilter=THREE.LinearFilter
  imagery.minFilter=THREE.LinearMipmapLinearFilter
  imagery.generateMipmaps=true
  imagery.anisotropy=4
  uniforms.imagery={value:imagery}
  const copy=document.createElement('canvas')
  copy.width=copy.height=size
  const ortho=copy.getContext('2d',{willReadFrequently:true})
  let tileX, tileZ, swapping, revision=0, localRevision=0, timer=0
  function fetchTile(i,j) {
    const key=i+'_'+j
    if(!available.has(key)||tiles.has(key))return
    if(loading.has(key))return loading.get(key)
    const k=available.get(key), n=size/k+1
    const pending=Promise.all([decode(key,n),loadImage('land/'+key+'.webp'+cacheVersion)]).then(async ([data,image])=>{
      if(i===12&&j===3)await mud.prepare(i,j,data)
      ctx.drawImage(image.image,0,0,512,512)
      const pixels=ctx.getImageData(0,0,512,512).data
      tiles.set(key,{i,j,data,n,k,image,pixels})
    }).finally(()=>loading.delete(key))
    loading.set(key,pending)
    return pending
  }
  function setTiles(i,j,travel=false) {
    const quartet=[0,1,2,3].map(a=>[i+(a%2),j+(a>>1)])
    // Slot four is shared by two geographically separate sets of inserts.
    // Install with the matching quartet so a late response cannot change
    // wheel height under a new map destination.
    const page=surveyPage(i,j)
    const pending=page&&page!==currentSurvey?decode(page,side):null
    return Promise.all([pending,...quartet.map(([x,z])=>fetchTile(x,z))]).then(([data])=>{
      if(travel){tileX=i;tileZ=j}
      else if(i!==tileX||j!==tileZ)return
      if(data){
        survey.set(data)
        currentSurvey=page
        atlas.addLayerUpdate(4)
        atlas.needsUpdate=true
        selectSurvey(landmarkGrid,uniforms.center.value.x,uniforms.center.value.y,page)
      }
      // New far imagery can change roadside poles and reflections without
      // displacing any local stone, shrub, wheel contact or relief sample.
      if(!revision||!sameLocalGround(uniforms.origin.value,i,j,uniforms.center.value,travel))localRevision++
      uniforms.origin.value.set(i*size,j*size)
      quartet.forEach(([x,z],a)=>{
        const t=tiles.get(x+'_'+z)
        // Keep the same wrappers for the on-screen and reflection shaders.
        // Parity keeps overlapping tiles in their slots as the quartet moves.
        const slot=(x&1)+2*(z&1)
        layers.setComponent(a,slot)
        intervals.setComponent(a,t?t.n-1:0)
        if(t&&resident[slot]!==t){
          const offset=slot*side*side
          if(t.n===side)pages.set(t.data,offset)
          else for(let row=0;row<t.n;row++)
            pages.set(t.data.subarray(row*t.n,(row+1)*t.n),offset+row*side)
          resident[slot]=t
          atlas.addLayerUpdate(slot)
          atlas.needsUpdate=true
          ortho.drawImage(t.image.image,0,0,size,size)
          const rgba=ortho.getImageData(0,0,size,size).data
          writeTrailCoverage(rgba,x,z)
          imagery.image.data.set(rgba,slot*size*size*4)
          imagery.addLayerUpdate(slot)
          imagery.needsUpdate=true
        }
      })
      revision++
      for(const [key,t] of tiles){
        if(t.i<i-1||t.i>i+2||t.j<j-1||t.j>j+2){
          t.image.dispose()
          tiles.delete(key)
        }
      }
    })
  }
  tileX=round(start.x/size)-1
  tileZ=round(start.z/size)-1
  const [rangeData,sat,detail,loose,sun,distant,dusk,playa,shore,dunes,hills]=await loadGroup([
    coarse,satellite,maps,screeMap,loadSunlight(base),horizon,rangesDusk,
    loadPlaya(base),loadShore(base),loadDunes(base),
    import.meta.env.DEV&&uniforms.splitDetail?readExperiment('hills'):Promise.resolve(null),
    setTiles(tileX,tileZ),...corridor
  ],progress)
  uniforms.sunAtlas={value:sun}
  const datum=washDatum(gorge)
  if(import.meta.env.DEV&&uniforms.splitDetail){
    const delta=new Int8Array(hills)
    writeHillField(delta,detail.aggregateFields.value.image)
    let active=uniforms.splitDetail.value
    if(active)shiftSurvey(gorge,delta,1)
    writeBankField(gorge,detail.rockFields.value.image)
    uniforms.splitDetail.changeSurvey=enabled=>{
      if(enabled===active)return
      active=enabled
      shiftSurvey(gorge,delta,enabled?1:-1)
      primeGorge(uniforms.corridor.value).needsUpdate=true
      localRevision++
    }
  }
  if(loose)addScree(datum,loose)
  const deposits=regionalRock(heightAt,datum,!!loose)
  const {screeAt}=deposits
  uniforms.washDatum={value:deposits.texture}
  uniforms.rockCorner={value:deposits.origin}
  uniforms.corridor={value:primeGorge(heightLayers(gorge,gorgeSide,3))}
  uniforms.ranges={value:grid(rangeData,rangeWidth)}
  // The CPU retains the original survey. R16F storage for the 20 m
  // backdrop saves 50 MiB, more than the new two distance layers use.
  uniforms.ranges.value.internalFormat='R16F'
  signal?.throwIfAborted()
  const middle=midrange(decode)
  signal?.addEventListener('abort',middle.dispose,{once:true})
  middle.masks(distant,playa.bytes,shore,dunes)
  Object.assign(uniforms,middle.uniforms)
  uniforms.horizon={value:grid(distant,horizonSize)}
  // At 64 m even the base level is smaller than a pixel across most
  // distant ridges. An isotropic mip at grazing angles erases whole ridges.
  dusk.generateMipmaps=false
  dusk.minFilter=THREE.LinearFilter
  dusk.anisotropy=1
  uniforms.rangesDusk={value:dusk}
  uniforms.satellite={value:sat}
  Object.assign(uniforms,detail)
  const cliffs=cliffVolume(uniforms)
  cliffs(start.x,start.z,0)
  function restoreFloor(floor){
    applyFloor(gorge,floor)
    uniforms.corridor.value.addLayerUpdate(2)
    uniforms.corridor.value.needsUpdate=true
    revision++
    localRevision++
  }
  const rings=clipmap(scene,uniforms,heightAt,restoreFloor,groundMaterial)
  const caves=windCaves(scene,detail.aggregateFields,restoreFloor)
  await caves.update(start.x,start.z)
  mud.update(start.x,start.z)
  const visibleHeight=(x,z)=>Math.max(heightAt(x,z),caves.heightAt(x,z),mud.heightAt(x,z))
  const wallDistance=(x,y,z)=>Math.min(rings.wallDistance(x,y,z),caves.wallDistance(x,y,z),mud.wallDistance(x,y,z))
  const locate=(x,z)=>tiles.get(floor(x/size)+'_'+floor(z/size))
  function heightAt(x,z) {
    const t=locate(x,z)
    const regional=t?sample(t.data,t.n,(x-size*t.i)/t.k,(z-size*t.j)/t.k):
      sample(rangeData,rangeWidth,(x+18432)/20,(z+61440)/20)
    const baseHeight=gorgeHeight(gorge,x,z,regional)
    return currentSurvey?surveyHeight(survey,x,z,baseHeight,currentSurvey):baseHeight
  }
  function surfaceAt(x,z,out={}) {
    const t=locate(x,z)
    out.track=roads.mask(x,z)
    out.playa=playa.at(x,z)
    out.dune=dunes.at(x,z)
    if(!t){out.r=188;out.g=168;out.b=140;return out}
    const idx=(floor((x-size*t.i)*.25)+512*floor((z-size*t.j)*.25))*4
    out.r=t.pixels[idx];out.g=t.pixels[idx+1];out.b=t.pixels[idx+2]
    return out
  }
  deposits.update(start.x,start.z,localRevision)
  let seen=revision,localSeen=localRevision,nearChanged=false,streaming=false
  function update(x,z,dt) {
    uniforms.center.value.set(x,z)
    streaming=middle.update(x,z,dt)
    if(currentSurvey)selectSurvey(landmarkGrid,x,z,currentSurvey)
    const i=drivingWindow(x,size,dt>0?tileX:undefined)
    const j=drivingWindow(z,size,dt>0?tileZ:undefined)
    roads.update(x,z)
    timer-=dt
    if(timer<=0){
      timer=1
      // Entering the last 220 metres of the current grid triggers the next row.
      const dx=Math.sign(x-(i+1)*size), dz=Math.sign(z-(j+1)*size)
      const preX=Math.abs(x-(i+1)*size)>800, preZ=Math.abs(z-(j+1)*size)>800
      if(preX&&preZ)fetchTile(i+(dx>0?2:-1),j+(dz>0?2:-1))?.catch(console.warn)
      if(preX||preZ)for(let a=0;a<2;a++) {
        if(preX)fetchTile(i+(dx>0?2:-1),j+a)?.catch(console.warn)
        if(preZ)fetchTile(i+a,j+(dz>0?2:-1))?.catch(console.warn)
      }
    }
    if(i!==tileX||j!==tileZ){
      tileX=i;tileZ=j
      swapping=setTiles(i,j).catch(error=>{console.warn(error);tileX=tileZ=NaN})
    }
    caves.update(x,z)
    mud.update(x,z)
    deposits.update(x,z,localRevision)
    cliffs(x,z,dt)
    rings.update(x,z,localRevision)
    const changed=seen!==revision
    seen=revision
    nearChanged=localSeen!==localRevision
    localSeen=localRevision
    return changed
  }
  async function prepareTravel(x,z){
    // Finish an in-flight driving swap before fetching a distant quartet.
    // Otherwise its cache eviction can discard the new destination tiles.
    await swapping
    const i=round(x/size)-1,j=round(z/size)-1
    await Promise.all([
      i!==tileX||j!==tileZ?setTiles(i,j,true):null,
      rings.prepareTravel(x,z),caves.update(x,z)
    ])
    update(x,z,0)
  }
  function setQuality(level){
    middle.setQuality(level)
    rings.setQuality(level)
    caves.setQuality(level)
    mud.setQuality(level)
  }
  return {heightAt:visibleHeight,surfaceAt,screeAt,setQuality,prepareTravel,ledgeAt:rings.ledgeAt,wallDistance,
    ...(import.meta.env.DEV&&uniforms.splitDetail?{splitDetail:uniforms.splitDetail}:{}),
    get nearChanged(){return nearChanged},
    get shelter(){return uniforms.shelfShade.value},
    get survey(){return uniforms.surveyFade.value===1?uniforms.cliffVoxels.value:null},
    get surveyFading(){const f=uniforms.surveyFade.value;return streaming||f>0&&f<1},
    rockFields:detail.rockFields,soilAt:createSoil(visibleHeight,roads,playa.at,dunes.at),pavement:roads.pavement,sand:detail.aggregateFields.value,update}
}
