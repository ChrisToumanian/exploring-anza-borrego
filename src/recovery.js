import {constrain} from './boundary.js'
import {axle,width} from './drive.js'
import roads from './dirt-paths.js'
import highways from './highways.json' with {type:'json'}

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

// The active 2x2 terrain grid includes at least a kilometre in every
// direction. Stay within it, including room for the bumper checks.
export const recoveryRange=960
function* nearbyRoads(x,z){
  // The full network would leave ~195,000 reset poses in memory. Reject
  // segments by their bounds first and only sample the local pieces.
  const points=[]
  const minX=x-recoveryRange,maxX=x+recoveryRange,minZ=z-recoveryRange,maxZ=z+recoveryRange
  let visited=0
  for(const {points:line} of [...roads,...highways]){
    for(let i=1;i<line.length;i++){
      if(++visited%2048===0)yield
      const [x0,z0]=line[i-1],[x1,z1]=line[i]
      if(x0<minX&&x1<minX||x0>maxX&&x1>maxX||z0<minZ&&z1<minZ||z0>maxZ&&z1>maxZ)continue
      const dx=x1-x0,dz=z1-z0
      const count=Math.ceil(Math.hypot(dx,dz)/7)
      const heading=Math.atan2(dx,-dz)
      for(let j=0;j<count;j++){
        const u=x0+dx*j/count,v=z0+dz*j/count
        const distance=Math.hypot(u-x,v-z)
        if(distance>=4&&distance<=recoveryRange)points.push({x:u,z:v,heading,distance})
      }
    }
  }
  return points.sort((a,b)=>a.distance-b.distance)
}

// Spread a long search over frames in the pause menu. Keep a synchronous
// entry point for CPU tests and offline route checks.
export function* recoverySweep(s,heightAt,wallDistance,rejected=[],terrainAt=heightAt){
  // On level ground stand a rolled vehicle back on its tyres exactly
  // where it stopped. An upright but stuck vehicle still needs room to move.
  if((s.overturned||s.tumbling)&&!rejected.length&&!constrain(s.x,s.z,4.7).blocked&&
    Number.isFinite(footingScore(s,heightAt,wallDistance))){
    return {x:s.x,z:s.z,heading:s.heading}
  }
  let best=null,cost=Infinity
  const turns=[0,Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4]
  function probe(x,z,radius,roadAngle){
    if(rejected.some(p=>Math.hypot(p.x-x,p.z-z)<3))return
    // Reject steep terrain with four inexpensive samples before doing
    // per-tyre, overhang and exact boundary tests at alternative bearings.
    if(radius>40){
      const dx=terrainAt(x+1,z)-terrainAt(x-1,z)
      const dz=terrainAt(x,z+1)-terrainAt(x,z-1)
      if(dx*dx+dz*dz>.40*.40)return
    }
    const rise=Math.abs(heightAt(x,z)-s.y)
    const base=radius+.85*rise
    if(base>=cost||!Number.isFinite(base))return
    const road=roadAngle!==undefined
    for(const turn of road?[0,Math.PI]:turns){
      const heading=(road?roadAngle:s.heading)+turn
      const score=base+(turn?3:0)+footingScore({x,z,heading},heightAt,wallDistance)
      if(score<cost){
        if(constrain(x,z,4.7).blocked)return
        best={x,z,heading};cost=score
      }
      if(!turn&&score<Infinity)break
    }
  }
  let checked=0,ring=0,access
  for(let radius=4;radius<=recoveryRange&&radius<cost;
      radius+=radius<20?1.5:radius<48?3:radius<146?5:radius<325?7:radius<610?10:13){
    if(radius>=112&&!access){
      yield radius
      access=yield* nearbyRoads(s.x,s.z)
      for(const p of access){
        if(p.distance>=cost)break
        let heading=p.heading
        if(Math.cos(s.heading-heading)<0)heading+=Math.PI
        probe(p.x,p.z,p.distance,heading)
        if(++checked%64===0)yield radius
      }
    }
    const count=radius<=112?Math.min(92,Math.ceil(Math.PI*radius)):
      Math.min(320,Math.ceil(Math.PI*radius/3.5))
    // Stagger outer samples to avoid blind radial strips in narrow washes.
    const phase=radius<=112?0:++ring*2.39996323
    for(let i=0;i<count;i++){
      const a=s.heading+phase+2*Math.PI*i/count
      probe(s.x+radius*Math.sin(a),s.z-radius*Math.cos(a),radius)
      if(++checked%64===0)yield radius
    }
  }
  return best
}

export function findRecovery(...args){
  const it=recoverySweep(...args)
  let next
  do next=it.next();while(!next.done)
  return next.value
}

export async function searchRecovery(s,heightAt,wallDistance,rejected,terrainAt,signal){
  const it=recoverySweep(s,heightAt,wallDistance,rejected,terrainAt)
  let start=performance.now()
  while(true){
    signal.throwIfAborted()
    const next=it.next()
    if(next.done)return next.value
    if(performance.now()-start>=6){
      await new Promise(done=>requestAnimationFrame(done))
      start=performance.now()
    }
  }
}
