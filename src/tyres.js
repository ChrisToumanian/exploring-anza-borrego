import {Matrix3,Matrix4} from 'three'
import {droop,radius} from './drive.js'

// These materials are shared by all four wheels. Local X follows the axle
// even as the wheel spins. The hub's position in the body frame tells us
// which end faces the road outside and how far the spring has extended.
export function wheelLighting(root){
  const frame={value:new Matrix3()},origin={value:root.position}
  const rotation=new Matrix4()
  function update(){
    frame.value.setFromMatrix4(rotation.makeRotationFromQuaternion(root.quaternion)).transpose()
  }
  function prepare(shader){
    shader.uniforms.axleFrame=frame
    shader.uniforms.axleOrigin=origin
    const varying='varying vec4 wheelProfile;\n'
    shader.vertexShader=varying+'uniform mat3 axleFrame; uniform vec3 axleOrigin;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 hub=axleFrame*(modelMatrix[3].xyz-axleOrigin);
        float h=(axleFrame*(mat3(modelMatrix)*position)).y;
        float well=smoothstep(.37,.75,hub.y+h);
        float loaded=smoothstep(${radius-droop},${radius-droop+.035},hub.y);
        float foot=loaded*(1.-smoothstep(.004,.098,h+${radius}));
        wheelProfile=vec4(position.x*sign(hub.x),length(position.yz),well,foot);
      `)
    shader.fragmentShader=varying+shader.fragmentShader
  }

  function rubber(m){
    m.roughness=.72
    m.metalness=0
    m.specularIntensity=.69
    m.customProgramCacheKey=()=> 'defender-rubber-contact'
    m.onBeforeCompile=shader=>{
      prepare(shader)
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        // The supplied COLOR_0 stores cavity depth in RGB and zero alpha.
        // Use it once for ambient lighting and to keep dust out of grooves.
        float relief=1.;
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
          relief=vColor.r;
        #endif
        float outside=smoothstep(-.13,.11,wheelProfile.x);
        float shoulder=smoothstep(.255,.39,wheelProfile.y);
        float deposit=(.045+.21*shoulder)*(.28+.72*relief)*(.75+.25*outside);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.224,.149,.097),deposit);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor+=.45*deposit;
      `).replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        float rubberAO=mix(.46,1.,relief)*mix(.58,1.,outside);
        rubberAO*=1.-mix(.55,.28,outside)*wheelProfile.z;
        rubberAO*=1.-.64*wheelProfile.w;
        reflectedLight.indirectDiffuse*=rubberAO;
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(
          saturate(dot(geometryNormal,geometryViewDir)),rubberAO,material.roughness);
      `)
    }
  }

  function alloy(shader){
    prepare(shader)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        // The axle-facing lip at -14 cm sits beneath the vehicle. Only
        // the spokes and outer rim at +11 to +14 cm see the open sky.
        float rimExposure=mix(.15,1.,smoothstep(-.035,.113,wheelProfile.x));
        rimExposure*=1.-mix(.42,.18,rimExposure)*wheelProfile.z;
        roughnessFactor+=(1.-rimExposure)*.29;
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=rimExposure;
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(
          saturate(dot(geometryNormal,geometryViewDir)),rimExposure,material.roughness);
      `)
  }
  return {update,rubber,alloy}
}
