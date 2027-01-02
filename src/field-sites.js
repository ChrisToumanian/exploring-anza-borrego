import {badlandsSites} from './badlands-sites.js'
import {oasis} from './oasis.js'
import {artesian} from './artesian.js'
import {historySites} from './history-sites.js'
import {ocotilloLandmarks} from './ocotillo-landmarks.js'

// All landing paths load the same nearby features before seating the wheels.
export function fieldSites(scene,heightAt){
  const cliffs=badlandsSites(scene,heightAt)
  const palms=oasis(scene,heightAt)
  const well=artesian(scene,heightAt)
  const history=historySites(scene,heightAt)
  const east=ocotilloLandmarks(scene,heightAt)
  function update(x,z,changed=false,dt=0){
    cliffs(x,z,changed)
    palms(x,z,changed)
    well(x,z,changed)
    history(x,z,changed)
    return east(x,z,changed,dt)
  }
  update.prepare=desert=>{
    history.grain=cliffs.grain=desert.grain
    east.atlas=desert.atlas
  }
  update.exclude=(x,z)=>cliffs.exclude(x,z)||history.exclude(x,z)||east.exclude(x,z)
  update.arrival=(x,z,heading)=>{
    const [a,b]=cliffs.arrival(x,z)
    return east.arrival(a,b,heading)
  }
  update.heightAt=(x,z)=>Math.max(cliffs.heightAt(x,z),history.heightAt(x,z),east.heightAt(x,z))
  update.stoneAt=cliffs.rockAt
  update.distance=east.distance
  return update
}
