import * as THREE from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {loadGroup} from './load-group.js'

// The centre of the solar disc is at (2457,954) in the 4096 x 2048 capture.
// Positive Z points south. Nothing in this lighting model advances with time.
const bearing=Math.atan2(.54,-1)
const elevation=Math.PI*(.5-954/2048)
export const sunset=new THREE.Vector3(Math.cos(bearing),Math.tan(elevation),Math.sin(bearing))
const sunVector=sunset.clone().normalize()

// The terrain shader divides by this value to apply its own sun visibility.
// Leave a positive denominator. A larger residual can light clearcoat
// through the canyon even when the sun is completely behind the rock.
const blocked=.0005
export function directSun(s,heightAt){
  let fade=1
  for(let i=2;i<1600;i*=1.18) {
    const slope=(heightAt(s.x+sunset.x*i,s.z+sunset.z*i)-s.y-1)/i
    fade=Math.min(fade,1-THREE.MathUtils.smoothstep(slope,sunset.y-.026,sunset.y+.026))
    if(!fade)break
  }
  return blocked+fade*(1-blocked)
}

export async function light(scene,renderer,progress) {
  const [sky,clouds]=await loadGroup(['sunset','sky'].map(file=>
    new HDRLoader().loadAsync(import.meta.env.BASE_URL+'materials/'+file+'.hdr')),progress)
  clouds.wrapS=THREE.RepeatWrapping
  sky.mapping=THREE.EquirectangularReflectionMapping
  sky.wrapS=THREE.RepeatWrapping
  const angle=bearing-2*Math.PI*(2457/4096-.5)
  // Direct sun is handled by a shadow-casting light. Limit just the solar
  // hotspot before prefiltering so it does not also light the cabin in shade.
  const pixels=sky.image.data,limit=THREE.DataUtils.toHalfFloat(20)
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i]<=limit)continue
    const gain=20/THREE.DataUtils.fromHalfFloat(pixels[i])
    for(let k=i;k<i+3;k++)pixels[k]=THREE.DataUtils.toHalfFloat(THREE.DataUtils.fromHalfFloat(pixels[k])*gain)
  }
  const pmrem=new THREE.PMREMGenerator(renderer)
  scene.environment=pmrem.fromEquirectangular(sky).texture
  scene.environmentRotation.y=-angle
  scene.environmentIntensity=.29
  pmrem.dispose()
  const dome=new THREE.Mesh(new THREE.SphereGeometry(40000,48,32),new THREE.ShaderMaterial({
    depthWrite:false,side:THREE.BackSide,
    uniforms:{atlas:{value:sky},cloudAtlas:{value:clouds},offset:{value:angle},daylight:{value:sunVector}},
    vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
    fragmentShader:`varying vec3 ray;
      uniform sampler2D atlas,cloudAtlas;
      uniform float offset;
      uniform vec3 daylight;
      void main(){
        vec3 v=normalize(ray);
        float h=asin(clamp(v.y,.001,1.));
        vec2 uv=vec2(atan(v.z,v.x)-offset,h*2.)*.159154943+.5;
        float facing=max(dot(v,daylight),0.);
        vec3 c=texture2D(atlas,uv).rgb*vec3(.352,.255,.233);
        // Grade the entire cloud panorama in linear light. The blend varies
        // only with view direction, preserving the photographed cloud edges.
        float cloudH=h+.17*sin(2.*h);
        vec2 cloudUV=vec2(uv.x+.205,.5+cloudH*.318309886);
        vec3 layer=texture2D(cloudAtlas,cloudUV).rgb;
        // The second photograph contains a midday solar disk at (2437,479).
        // Correct its broad exposure gradient, fading to the sunset panorama
        // around that disk so the scene has only one sun.
        const float dayAltitude=3.14159265*(.5-479./2048.);
        float azimuth=(cloudUV.x-2437./4096.)*6.28318531;
        float facingDay=cos(azimuth)*cos(cloudH)*cos(dayAltitude)
                       +sin(cloudH)*sin(dayAltitude);
        float gain=.13+.88*pow(1.-clamp(facingDay,0.,1.),.70);
        vec3 cloud=layer*gain;
        cloud/=1.+.09*dot(cloud,vec3(.24,.66,.10));
        // Continuous warm highlight rolloff keeps fine wisps, bright billows
        // and the cooler interior of each cloud in the same photograph.
        float glow=pow(facing,5.);
        float warm=cloud.r*cloud.r/(cloud.r+.65);
        cloud*=vec3(.95+.42*glow,.81-.07*glow,.79-.35*glow);
        cloud+=vec3(1.23,.28,.045)*warm*(1.+glow);
        float blend=smoothstep(.025,.216,cloudH)*(1.-smoothstep(.922,.998,facingDay));
        c=mix(c,cloud,blend*(.82-.1*glow));
        c+=pow(facing,20.)*vec3(.68,.133,.036)+pow(facing,700.)*vec3(1.1,.36,.08);
        c+=vec3(10.,7.,3.)*smoothstep(.999982,.999994,facing);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  dome.name='Fixed sunset'
  dome.renderOrder=100
  dome.frustumCulled=false
  scene.add(dome)
  const hemi=new THREE.HemisphereLight(0xc6d8ff,0xffbf95,1.51)
  const sun=new THREE.DirectionalLight(0xff995a,4.05)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-26,right:26,bottom:-16,top:16,near:1,far:150})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias=-.0002
  sun.shadow.normalBias=.026
  sun.shadow.radius=1.65
  scene.add(sun,hemi,sun.target)
  return (s,heightAt)=>{
    sun.target.position.set(s.x,s.y,s.z)
    sun.position.copy(sun.target.position).addScaledVector(sunVector,75)
    const amount=directSun(s,heightAt)
    sun.intensity=amount*4.05
    return amount
  }
}
