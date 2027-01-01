import * as THREE from 'three'
import { axle, width, radius } from './drive.js'

// Approximate the cosine-weighted sky blocked by a rectangle using two
// crossed strips. Each strip integrates over a hemisphere, so the edges
// soften and the shadow weakens continuously with increasing clearance.
const contactGLSL = `
  uniform vec3 vehicleOrigin;
  uniform mat3 vehicleBasis;
  uniform vec4 tyreBase, frontAngles;
  float blockedSky(vec2 p, vec2 halfExtent, float clearance) {
    vec4 edge = vec4(halfExtent-p,halfExtent+p);
    vec4 projected = edge * inversesqrt(edge*edge + clearance*clearance);
    vec2 coverage = .5*(projected.xy+projected.zw);
    return coverage.x*coverage.y;
  }
  float vehicleSky(vec3 viewToCamera) {
    // Both the displaced terrain and the instanced rocks already have
    // view coordinates. Subtract in that frame to retain centimetres.
    vec3 offset = mat3(viewMatrix)*(cameraPosition-vehicleOrigin)-viewToCamera;
    float d2 = dot(offset,offset);
    if (d2 > 16.) return 1.;
    vec3 p = vehicleBasis * (offset * mat3(viewMatrix));

    // The GLB sill is at 0.54 m, the frame begins at 0.40 m. Leave room
    // for light reflected back from the wash, even beneath the frame.
    float body = .77*blockedSky(p.xz,vec2(.817,1.84),max(.16,.49-p.y));
    vec2 side = step(vec2(0.),p.xz);
    vec2 tyre = p.xz - (side-.5)*vec2(${width},${axle});
    vec2 seats = mix(tyreBase.xy,tyreBase.zw,side.y);
    float gap = max(0.,mix(seats.x,seats.y,side.x)-p.y);
    if (p.z < 0.) {
      vec2 turn = mix(frontAngles.xy,frontAngles.zw,side.x);
      tyre = mat2(turn.x,turn.y,-turn.y,turn.x)*tyre;
    }
    // Two sections of the GLB tyre. The low tread blocks the sky at
    // contact and the curved shoulders shade the gravel beyond the print.
    // The upper section can only occlude sky left open by the lower one.
    float dTread = dot(tyre,tyre);
    float tread = 0.;
    if (dTread < .43 && gap < .34) {
      float patchSky = .84*blockedSky(tyre,vec2(.123,.148),.040+gap);
      float shoulder = .68*blockedSky(tyre,vec2(.150,.320),.170+gap);
      tread = patchSky + (1.-patchSky)*shoulder;
      tread *= (1.-smoothstep(.02,.34,gap))*(1.-smoothstep(.16,.43,dTread));
    }
    float visibility = 1.-smoothstep(.23,.48,p.y);
    visibility *= (1.-smoothstep(.65,1.65,-p.y))*(1.-smoothstep(9.,16.,d2));
    return 1.-visibility*(body+(1.-body)*tread);
  }
`

// Install after creating the terrain and the Defender. The clipmap rings
// share a material, as do the two largest stone batches. Patch each once.
export function vehicleContact(scene, root) {
  const [fl,fr,rl,rr] = ['FL','FR','RL','RR'].map(name => root.getObjectByName(name))
  const basis = new THREE.Matrix3(), rotation = new THREE.Matrix4()
  const offsets = new THREE.Vector4(), angles = new THREE.Vector4()
  const uniforms = {
    vehicleOrigin: { value: root.position }, vehicleBasis: { value: basis },
    tyreBase: { value: offsets }, frontAngles: { value: angles }
  }
  const receivers = ['Ground 0.25m','Shale','Sandstone','Wash cobbles','Gravel']
  const materials = new Set(receivers.map(name => scene.getObjectByName(name)?.material))
  for (const material of materials) {
    if (!material) continue
    const prepare = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + '-vehicle-sky-shoulder'
    material.onBeforeCompile = function(shader, renderer) {
      prepare.call(this,shader,renderer)
      Object.assign(shader.uniforms,uniforms)
      // The direct sun and headlight terms have already been accumulated.
      // Attenuate the hemisphere and the later diffuse bounce only.
      shader.fragmentShader = contactGLSL + shader.fragmentShader.replace(
        '#include <aomap_fragment>', `
        #include <aomap_fragment>
        float skyFraction = vehicleSky(vViewPosition);
        reflectedLight.indirectDiffuse *= skyFraction;
        diffuseColor.rgb *= skyFraction;
      `)
    }
    material.needsUpdate = true
  }
  return () => {
    rotation.makeRotationFromQuaternion(root.quaternion)
    basis.setFromMatrix4(rotation).transpose()
    offsets.set(fl.position.y-radius, fr.position.y-radius, rl.position.y-radius, rr.position.y-radius)
    angles.set(Math.cos(fl.rotation.y),Math.sin(fl.rotation.y),Math.cos(fr.rotation.y),Math.sin(fr.rotation.y))
  }
}
