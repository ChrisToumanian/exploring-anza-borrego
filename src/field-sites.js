import {badlandsSites} from './badlands-sites.js'
import {oasis} from './oasis.js'
import {artesian} from './artesian.js'
import {historySites} from './history-sites.js'
import {ocotilloLandmarks} from './ocotillo-landmarks.js'
import {skyArt} from './meadows.js'
import {clarkShack} from './clark-shack.js'
import {carrizoRail} from './carrizo-rail.js'

// All landing paths load the same nearby features before seating the wheels.
export function fieldSites(scene,heightAt){
  const cliffs=badlandsSites(scene,heightAt)
  const palms=oasis(scene,heightAt)
  const well=artesian(scene,heightAt)
  const history=historySites(scene,heightAt)
  const east=ocotilloLandmarks(scene,heightAt)
  const art=skyArt(scene,heightAt)
  const shack=clarkShack(scene,heightAt)
  const rail=carrizoRail(scene,heightAt)
  function update(x,z,changed=false,dt=0){
    cliffs(x,z,changed)
    palms(x,z,changed)
    well(x,z,changed)
    history(x,z,changed)
    art(x,z,changed)
    shack(x,z,changed)
    rail(x,z,changed)
    return east(x,z,changed,dt)
  }
  update.prepare=(desert,aggregate)=>{
    cliffs.aggregate=aggregate
    history.grain=cliffs.grain=desert.grain
    east.atlas=desert.atlas
  }
  update.exclude=(x,z)=>cliffs.exclude(x,z)||history.exclude(x,z)||east.exclude(x,z)||art.exclude(x,z)||shack.exclude(x,z)
  update.arrival=(x,z,heading)=>{
    const [a,b]=cliffs.arrival(x,z)
    const [u,v]=east.arrival(a,b,heading)
    return shack.arrival(...art.arrival(u,v,heading),heading)
  }
  update.heightAt=(x,z)=>Math.max(cliffs.heightAt(x,z),history.heightAt(x,z),east.heightAt(x,z),art.heightAt(x,z),shack.heightAt(x,z))
  update.stoneAt=cliffs.rockAt
  update.distance=(x,y,z)=>Math.min(east.distance(x,y,z),art.distance(x,y,z),shack.distance(x,y,z))
  return update
}
