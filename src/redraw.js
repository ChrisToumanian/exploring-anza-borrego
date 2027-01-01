// Decide only whether to submit the 3D scene. The normal loop still polls
// controls, integrates physics, streams land, advances dust and runs audio.
export function sceneRedraw(scene,land,camera,reflect){
  let shelf=land.shelter,survey=land.survey,objects=scene.children.length
  let moving=false,last,hold=0,next=0
  return (now,s,c,particles,changed,force)=>{
    const motion=!!(s.tumbling||s.speed||s.wheelSpeed||s.airborne||s.landing||particles)
    // A stopped cube can retain the last cloud of dust. Capture the clean
    // scene once after it clears and after each completed terrain change.
    if(changed||shelf!==land.shelter||survey!==land.survey||
        objects!==scene.children.length||(moving&&!motion)){
      shelf=land.shelter
      survey=land.survey
      objects=scene.children.length
      reflect.invalidate()
    }
    moving=motion
    const p=camera.position,q=camera.quaternion
    const pose=[s.x,s.y,s.z,s.heading,s.pitch,s.roll,s.steer,s.brake,...s.offsets,...s.sink,
      p.x,p.y,p.z,q.x,q.y,q.z,q.w,c.steer,c.brake,camera.fov??0]
    // Compare to the last visible state so slow changes accumulate. Leave
    // grace for the camera to damp out and for inputs between physics steps.
    if(force||motion||c.pause||c.looking||c.yaw||c.pitch||c.zoom||
        c.throttle>.03||c.reverse>.03||land.surveyFading||reflect.pending()||
        !last||pose.some((v,i)=>Math.abs(v-last[i])>1e-5))hold=now+350
    if(now>hold&&now<next)return false
    last=pose
    next=now+250 // periodic refresh for late resources without a change flag
    return true
  }
}
