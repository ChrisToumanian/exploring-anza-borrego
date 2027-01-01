import {constrain} from './boundary.js'
import {axle,width} from './drive.js'

// Check the four contact patches, both bumpers, the underbody and free
// space above them. A flat point on the cap of a very narrow rock or the
// hidden terrain behind a surveyed wall makes a poor recovery position.
export function footingScore({x,z,heading},heightAt,wallDistance){
  const dx=Math.sin(heading),dz=-Math.cos(heading)
  const sample=(f,r)=>heightAt(x+dx*f-dz*r,z+dz*f+dx*r)
  const y=heightAt(x,z)
  const pitch=(sample(2,0)-sample(-2,0))*.25
  const roll=(sample(0,1.15)-sample(0,-1.15))/2.3
  const slope=Math.hypot(pitch,roll)
  if(!Number.isFinite(y+slope)||slope>.115)return Infinity
  let rough=0
  for(const f of [axle/2,-axle/2])for(const r of [width/2,-width/2]){
    rough=Math.max(rough,Math.abs(sample(f,r)-y-pitch*f-roll*r))
  }
  if(rough>.078)return Infinity
  for(const f of [0,-2.44,2.44,-1.8,1.8,-1.2,1.2,-.6,.6]){
    for(const r of [0,-1.23,1.23,-.62,.62]){
      const plane=y+pitch*f+roll*r
      const deviation=Math.abs(sample(f,r)-plane)
      if(!Number.isFinite(deviation)||deviation>.145)return Infinity
      rough=Math.max(rough,deviation)
      if(wallDistance)for(const h of [.58,1.36,2.14]){
        if(wallDistance(x+dx*f-dz*r,plane+h,z+dz*f+dx*r)<.48)return Infinity
      }
    }
  }
  // Leave a short roll-out on both sides, including a little extra room
  // to drive forward without immediately catching the same step.
  for(const f of [-3.3,3.3,4.2])for(const r of [-1,0,1]){
    if(!(Math.abs(sample(f,r)-y-f*pitch-r*roll)<.29))return Infinity
  }
  return slope*44+rough*35
}

// Sweep rings around the car, preferring level, close positions with a
// modest change of elevation. Preserve the driver's bearing on open ground.
export function findRecovery(s,heightAt,wallDistance,rejected=[]){
  let best=null,cost=Infinity
  for(let radius=4;radius<=112&&radius<cost;radius+=radius<20?1.5:radius<48?3:5){
    const count=Math.min(92,Math.ceil(2*Math.PI*radius/2))
    for(let i=0;i<count;i++){
      const a=s.heading+2*Math.PI*i/count
      const x=s.x+radius*Math.sin(a),z=s.z-radius*Math.cos(a)
      if(rejected.some(p=>Math.hypot(p.x-x,p.z-z)<3))continue
      const rise=Math.abs(heightAt(x,z)-s.y)
      const base=radius+.85*rise
      if(base>=cost||rise>radius*.9+2||constrain(x,z,4.7).blocked)continue
      for(const turn of [0,Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4]){
        const heading=s.heading+turn
        const score=base+(turn?3:0)+footingScore({x,z,heading},heightAt,wallDistance)
        if(score<cost){best={x,z,heading};cost=score}
        if(!turn&&score<Infinity)break
      }
    }
  }
  return best
}
