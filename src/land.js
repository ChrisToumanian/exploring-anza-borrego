import * as THREE from 'three'
import {createSoil} from './soil.js'
import {gorgeHeight,gorgeSide} from './gorge.js'
import {selectSurvey,surveyHeight} from './landmark-terrain.js'
import {regionalRock} from './regional.js'
import {addScree,screeData} from './scree.js'
import {loadSunlight} from './sunlight.js'
import {washDatum} from './wash.js'
import {trails} from './trails.js'
import {cliffVolume} from './cliff-volume.js'
import {clipmap} from './clipmap.js'
import {horizonSize} from './salton.js'
import {eye,projector,bendEye,bendProjection} from './tower.js'
import {applyFloor} from './shelves.js'
import {windCaves} from './wind-caves.js'
import {loadGroup} from './load-group.js'

const base=import.meta.env.BASE_URL
const size=2048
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
function decoder() {
  const worker=new Worker(new URL('./decode.worker.js',import.meta.url),{type:'module'})
  const queue=new Map()
  worker.onmessage=({data:{url,error,heights}})=>{
    const request=queue.get(url)
    queue.delete(url)
    if(error)request.reject(Error(url+' '+error))
    else request.resolve(heights)
  }
  worker.onerror=e=>{for(const r of queue.values())r.reject(Error(e.message))}
  return (key,n)=>new Promise((resolve,reject)=>{
    const url=new URL(base+'land/'+key+'.bin',location.href).href
    queue.set(url,{resolve,reject})
    worker.postMessage({url,n})
  })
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
    const t=await loadImage('materials/'+name+(name==='tower'||name==='west-bank'?'.webp':'.jpg'))
    ctx.drawImage(t.image,0,0,width,height)
    buffer.set(ctx.getImageData(0,0,width,height).data,index*width*height*4)
    t.dispose()
  }))
  return repeat(new THREE.DataArrayTexture(buffer,width,height,names.length))
}
async function materials(){
  const [aggregate,rock]=await Promise.all([
    materialArray(2048,2048,['dry_ground_rocks','quarry_wall_02','gravelly_sand']),
    materialArray(3072,960,['fish_creek','shelves','tower','west-bank'])
  ])
  return {aggregateFields:{value:aggregate},rockFields:{value:rock}}
}

export async function createLand(scene,start,renderer,progress,chaseEye) {
  const decode=decoder()
  const roads=trails()
  roads.update(start.x,start.z)
  const manifest=await (await fetch(base+'land/index.json')).json()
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
    if(params.has('check')&&params.has('noProjection')){
      uniforms.towerProjection.value=projector.clone().multiplyScalar(0)
      uniforms.bendProjection.value=bendProjection.clone().multiplyScalar(0)
    }
  }
  const rangeWidth=5120
  const coarse=decode('ranges',rangeWidth)
  const horizon=decode('salton',horizonSize)
  const satellite=loadImage('land/satellite.webp')
  const maps=materials()
  const screeMap=screeData(base).catch(e=>{console.warn('Scree layer unavailable',e);return null})
  const gorge=new Float32Array(3*gorgeSide*gorgeSide)
  const corridor=[0,1,2].map(async i=>{
    gorge.set(await decode('gorge'+i,gorgeSide),i*gorgeSide*gorgeSide)
  })
  const side=size+1
  const pages=new Float32Array(5*side*side)
  const atlas=heightLayers(pages,side,5)
  const survey=pages.subarray(4*side*side)
  const surveys=decode('landmark-survey',side).then(data=>{
    survey.set(data)
    atlas.addLayerUpdate(4)
    atlas.needsUpdate=true
  })
  const landmarkGrid=new THREE.Vector4()
  selectSurvey(landmarkGrid,start.x,start.z)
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
  let tileX, tileZ, swapping, revision=0, timer=0
  function fetchTile(i,j) {
    const key=i+'_'+j
    if(!available.has(key)||tiles.has(key))return
    if(loading.has(key))return loading.get(key)
    const k=available.get(key), n=size/k+1
    const pending=Promise.all([decode(key,n),loadImage('land/'+key+'.webp')]).then(([data,image])=>{
      ctx.drawImage(image.image,0,0,512,512)
      const pixels=ctx.getImageData(0,0,512,512).data
      tiles.set(key,{i,j,data,n,k,image,pixels})
    }).finally(()=>loading.delete(key))
    loading.set(key,pending)
    return pending
  }
  function setTiles(i,j,travel=false) {
    const quartet=[0,1,2,3].map(a=>[i+(a%2),j+(a>>1)])
    return Promise.all(quartet.map(([x,z])=>fetchTile(x,z))).then(()=>{
      if(travel){tileX=i;tileZ=j}
      else if(i!==tileX||j!==tileZ)return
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
          imagery.image.data.set(ortho.getImageData(0,0,size,size).data,slot*size*size*4)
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
  const [rangeData,sat,detail,loose,sun,distant]=await loadGroup([
    coarse,satellite,maps,screeMap,loadSunlight(base),horizon,setTiles(tileX,tileZ),surveys,...corridor
  ],progress)
  uniforms.sunAtlas={value:sun}
  const datum=washDatum(gorge)
  if(loose)addScree(datum,loose)
  const deposits=regionalRock(heightAt,datum,!!loose)
  const {screeAt}=deposits
  uniforms.washDatum={value:deposits.texture}
  uniforms.rockCorner={value:deposits.origin}
  uniforms.corridor={value:heightLayers(gorge,gorgeSide,3)}
  uniforms.ranges={value:grid(rangeData,rangeWidth)}
  uniforms.horizon={value:grid(distant,horizonSize)}
  uniforms.satellite={value:sat}
  Object.assign(uniforms,detail)
  const cliffs=cliffVolume(uniforms)
  cliffs(start.x,start.z,0)
  function restoreFloor(floor){
    applyFloor(gorge,floor)
    uniforms.corridor.value.addLayerUpdate(2)
    uniforms.corridor.value.needsUpdate=true
    revision++
  }
  const rings=clipmap(scene,uniforms,heightAt,restoreFloor)
  const caves=windCaves(scene,detail.aggregateFields,restoreFloor)
  await caves.update(start.x,start.z)
  const visibleHeight=(x,z)=>Math.max(heightAt(x,z),caves.heightAt(x,z))
  const wallDistance=(x,y,z)=>Math.min(rings.wallDistance(x,y,z),caves.wallDistance(x,y,z))
  const locate=(x,z)=>tiles.get(floor(x/size)+'_'+floor(z/size))
  function heightAt(x,z) {
    const t=locate(x,z)
    const regional=t?sample(t.data,t.n,(x-size*t.i)/t.k,(z-size*t.j)/t.k):
      sample(rangeData,rangeWidth,(x+18432)/20,(z+61440)/20)
    return surveyHeight(survey,x,z,gorgeHeight(gorge,x,z,regional))
  }
  function surfaceAt(x,z) {
    const t=locate(x,z),track=roads.mask(x,z)
    if(!t)return {r:188,g:168,b:140,track}
    const idx=(floor((x-size*t.i)*.25)+512*floor((z-size*t.j)*.25))*4
    return {r:t.pixels[idx],g:t.pixels[idx+1],b:t.pixels[idx+2],track}
  }
  deposits.update(start.x,start.z,revision)
  let seen=revision
  function update(x,z,dt) {
    uniforms.center.value.set(x,z)
    selectSurvey(landmarkGrid,x,z)
    const i=round(x/size)-1,j=round(z/size)-1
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
    deposits.update(x,z,revision)
    cliffs(x,z,dt)
    rings.update(x,z,revision)
    const changed=seen!==revision
    seen=revision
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
    rings.setQuality(level)
    caves.setQuality(level)
  }
  return {heightAt:visibleHeight,surfaceAt,screeAt,setQuality,prepareTravel,ledgeAt:rings.ledgeAt,wallDistance,
    get shelter(){return uniforms.shelfShade.value},
    get survey(){return uniforms.surveyFade.value===1?uniforms.cliffVoxels.value:null},
    get surveyFading(){const f=uniforms.surveyFade.value;return f>0&&f<1},
    rockFields:detail.rockFields,soilAt:createSoil(visibleHeight,roads),pavement:roads.pavement,sand:detail.aggregateFields.value,update}
}
