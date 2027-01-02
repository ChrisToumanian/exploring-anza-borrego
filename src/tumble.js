import {Vector3,Quaternion,Euler} from 'three'
import {constrain} from './boundary.js'
import {idleRPM} from './powertrain.js'

// The regular suspension uses a height plane through the tyres. When the
// centre of mass leaves that support polygon, follow the entire chassis as
// a rigid body. All lengths in metres, local -Z forward, origin at tyre level.
const cg=.815
const inverseInertia=new Vector3(1/1.43,1/1.54,1/.535) // per unit mass
const hull=[]
for(const side of [-1,1]){
  for(const z of [-1.189,1.189]){
    // Tread and both wheel shoulders.
    for(const x of [.63,.85])hull.push([x*side,.0,z],[x*side,.39,z-.38],[x*side,.39,z+.38])
  }
  for(const z of [-1.68,-.55,.56,1.72])hull.push([side*.90,.52,z],[side*.91,1.13,z])
  for(const z of [-.60,.53,1.70])hull.push([side*.79,1.93,z],[side*.85,1.73,z])
  // Highest points of the actual fiberglass roof, inside the gutter.
  for(const z of [0,.82,1.72])hull.push([side*.55,2.013,z])
  hull.push([side*.82,.59,-1.98],[side*.82,1.28,-1.82],[side*.83,.57,1.91])
}
for(const z of [-.57,.55,1.69])hull.push([0,1.99,z])
hull.push([0,.68,2.18],[0,1.36,2.18],[0,.25,0])

export function startTumble(s,heightAt,rollRate,pitchRate,yawRate){
  const rotation=new Quaternion().setFromEuler(new Euler(s.pitch,-s.heading,s.roll,'YXZ'))
  const originOffset=new Vector3(0,cg,0).applyQuaternion(rotation)
  const pos=new Vector3(s.x,s.y,s.z).add(originOffset)
  const inv=new Quaternion(),stepQ=new Quaternion()
  const spin=new Vector3(pitchRate,0,rollRate).applyQuaternion(rotation)
  spin.y-=yawRate
  const forward=new Vector3(0,0,-1).applyQuaternion(rotation)
  const velocity=forward.clone().multiplyScalar(s.speed)
  velocity.y=s.verticalSpeed
  // While tipping over a tyre, the mass centre has lateral velocity.
  const lever=new Vector3(0,cg,0).applyQuaternion(rotation)
  velocity.add(new Vector3().crossVectors(spin,lever))
  const points=hull.map(([x,y,z])=>({point:new Vector3(x,y-cg,z),r:new Vector3(),
    normal:new Vector3(),tangent:new Vector3(),torque:new Vector3(),response:new Vector3()}))
  const arm=new Vector3(),impulse=new Vector3(),contactVelocity=new Vector3(),axis=new Vector3()
  const up=new Vector3(),angles=new Euler(0,0,0,'YXZ')
  const restPosition=new Vector3(),restRotation=new Quaternion()
  let still=0,age=0,planted=0
  s.tumbling=true
  s.overturned=false
  s.impact=0
  s.steer=s.softness=s.slip=s.grade=s.rough=s.airTime=0
  s.sink.fill(0)
  s.offsets.fill(0)
  // Keep the camera centred on the mass centre as the root swings over it.
  s.bodyCenter=pos
  s.bodyRotation=rotation
  s.bodySpin=spin.length()

  function inertia(out,v){
    return out.copy(v).applyQuaternion(inv).multiply(inverseInertia).applyQuaternion(rotation)
  }
  function apply(dir,angular,j){
    velocity.addScaledVector(dir,j)
    spin.addScaledVector(angular,j)
  }
  function integrate(dt){
    if(s.overturned)return
    age+=dt
    velocity.y-=9.81*dt
    pos.addScaledVector(velocity,dt)
    const rate=spin.length()
    if(rate>.000001)rotation.premultiply(stepQ.setFromAxisAngle(axis.copy(spin).divideScalar(rate),rate*dt)).normalize()
    inv.copy(rotation).conjugate()
    const bounded=constrain(pos.x,pos.z,3)
    if(bounded.blocked){
      pos.x=bounded.x;pos.z=bounded.z
      const into=Math.min(0,velocity.x*bounded.nx+velocity.z*bounded.nz)
      velocity.x-=into*bounded.nx;velocity.z-=into*bounded.nz
    }
    let bottom=Infinity,touching=0,hit=0
    for(const p of points){
      const r=p.r.copy(p.point).applyQuaternion(rotation)
      const x=pos.x+r.x,z=pos.z+r.z
      const gap=pos.y+r.y-heightAt(x,z)
      bottom=Math.min(bottom,gap)
      p.active=gap<.022
      if(!p.active)continue
      touching++
      const n=p.normal.set(heightAt(x-.12,z)-heightAt(x+.12,z),.24,
                           heightAt(x,z-.12)-heightAt(x,z+.12)).normalize()
      p.torque.crossVectors(r,n)
      inertia(p.response,p.torque)
      p.mass=1/(1+p.torque.dot(p.response))
      const vn=velocity.dot(n)+spin.dot(p.torque)
      hit=Math.max(hit,-vn)
      const bias=Math.max(-1,Math.min(2.15,(-gap*n.y-.004)*.19/dt))
      p.target=Math.max(bias,vn< -1.6?-.105*vn:0)
      p.force=0
      p.tangent.set(0,0,0)
    }
    // Projected impulses with Coulomb friction. Each pass can release
    // pressure applied by another corner. This lets the roof settle flat.
    for(let pass=0;pass<6&&touching;pass++){
      for(const p of points){
        if(!p.active)continue
        const n=p.normal,r=p.r
        const vn=velocity.dot(n)+spin.dot(p.torque)
        const normal=Math.max(0,p.force+(p.target-vn)*p.mass)
        apply(n,p.response,normal-p.force)
        p.force=normal
        contactVelocity.crossVectors(spin,r).add(velocity)
        contactVelocity.addScaledVector(n,-contactVelocity.dot(n))
        const speed=contactVelocity.length()
        if(speed<.00001)continue
        contactVelocity.divideScalar(speed)
        arm.crossVectors(r,contactVelocity)
        const mass=1/(1+arm.dot(inertia(axis,arm)))
        impulse.copy(p.tangent).addScaledVector(contactVelocity,-speed*mass)
        impulse.clampLength(0,.62*p.force)
        arm.subVectors(impulse,p.tangent)
        p.tangent.copy(impulse)
        velocity.add(arm)
        spin.add(inertia(axis,arm.crossVectors(r,arm)))
      }
    }
    spin.multiplyScalar(Math.exp(-dt*(touching?.49:.055))).clampLength(0,10)
    velocity.clampLength(0,52)
    // Derive the rendering origin from the solved centre and quaternion.
    up.set(0,1,0).applyQuaternion(rotation)
    s.x=pos.x-up.x*cg;s.y=pos.y-up.y*cg;s.z=pos.z-up.z*cg
    angles.setFromQuaternion(rotation)
    s.roll=angles.z
    s.pitch=angles.x
    forward.set(0,0,-1).applyQuaternion(rotation)
    if(Math.abs(forward.y)<.94){
      const heading=Math.atan2(forward.x,-forward.z)
      s.heading+=Math.atan2(Math.sin(heading-s.heading),Math.cos(heading-s.heading))
    }
    s.speed=velocity.dot(forward)
    s.verticalSpeed=velocity.y
    s.airborne=!touching
    s.clearance=Math.max(0,bottom)
    s.impact=Math.max(hit,s.impact-dt*22,0)
    s.landing=Math.min(1,s.impact/8)
    s.wheelSpeed*=Math.exp(-dt*1.65)
    s.engineRPM+=(idleRPM-s.engineRPM)*(1-Math.exp(-dt*6))
    s.bodySpin=spin.length()
    // A vehicle balanced briefly on a pair of shoulders near the tipping
    // point is still moving. Sleep only on a settled patch of the hull.
    if(touching>=3&&velocity.lengthSq()<.017&&spin.lengthSq()<.0016)still+=dt
    else still=0
    if(age>.3&&touching>=3&&up.y>.83&&spin.length()<.6&&Math.abs(velocity.y)<.9){
      const lateral=velocity.x*Math.cos(s.heading)+velocity.z*Math.sin(s.heading)
      if(still>.17||Math.abs(lateral)<1.2)return 'wheels'
    }
    // Alternating tyre and sill contacts on a ledge can produce tiny
    // impulses forever. Demand a stable pose for twice the regular sleep
    // interval before ignoring that jitter. Do not arrest a slow slide.
    if(touching>=3&&velocity.lengthSq()<.017&&spin.lengthSq()<.0064){
      if(!planted||pos.distanceToSquared(restPosition)>.0001||Math.abs(rotation.dot(restRotation))<.999985){
        restPosition.copy(pos)
        restRotation.copy(rotation)
        planted=0
      }
      planted+=dt
    }else planted=0
    if(still>.65||planted>1.4){
      s.overturned=true
      s.tumbling=false
      s.gear='N'
      s.engineRPM=0
      s.speed=s.wheelSpeed=s.verticalSpeed=s.bodySpin=s.landing=s.impact=0
      s.airborne=false
      // Ask the suspension once whether this is a stable landing on an
      // inclined bed. A body on its side or roof remains asleep.
      return 'rest'
    }
  }
  return integrate
}
