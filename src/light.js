import * as THREE from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {loadGroup} from './load-group.js'

// The centre of the solar disc is at (2457,954) in the 4096 x 2048 capture.
// Positive Z points south. Nothing in this lighting model advances with time.
const bearing=Math.atan2(.54,-1)
const elevation=Math.PI*(.5-954/2048)
export const sunset=new THREE.Vector3(Math.cos(bearing),Math.tan(elevation),Math.sin(bearing))
export const sunsetAtlas={value:null}
export const sunsetAngle=bearing-2*Math.PI*(2457/4096-.5)
const sunVector=sunset.clone().normalize()
export const terrainSun=new THREE.Color(0xff995a).multiplyScalar(4.05)

// Match the sky seen directly, at the end of the terrain fade, and in
// grazing reflections. At dusk the shadowed, distant mountain air can
// outshine the raw photograph just above its eastern horizon. Add the
// long path through illuminated dust there, preserving the bright solar
// side. All three callers work in scene-linear radiance, before ACES.
export const sunsetAir=`
  vec3 lowSky(vec3 radiance,float elevation){
    float energy=dot(radiance,vec3(.2126,.7152,.0722));
    float path=1.-smoothstep(.0,.157,elevation);
    float fill=path*(1.-smoothstep(.18,.65,energy));
    return radiance+fill*vec3(.239,.129,.103);
  }
`

// The directional light looks down its local -Z axis. Move the orthographic
// camera by whole shadow texels along its other axes so a stationary rock's
// shadow samples the same places as the car moves, including on Low.
const right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),sunVector).normalize()
const up=new THREE.Vector3().crossVectors(sunVector,right)
export function positionSun(sun,s){
  const {camera,mapSize}=sun.shadow
  const u=(camera.right-camera.left)/mapSize.x
  const v=(camera.top-camera.bottom)/mapSize.y
  const origin=sun.target.position.set(s.x,s.y,s.z)
  const x=origin.dot(right),y=origin.dot(up)
  origin.addScaledVector(right,Math.round(x/u)*u-x)
        .addScaledVector(up,Math.round(y/v)*v-y)
  sun.position.copy(origin).addScaledVector(sunVector,75)
}

// The vehicle and nearby props share this local attenuation. Static
// terrain uses terrainSun and the independent visibility of each point.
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

async function panorama(low,progress){
  const base=import.meta.env?.BASE_URL??'/'
  const [sky,clouds]=await loadGroup(['sunset','sky'].map(file=>
    new HDRLoader().loadAsync(base+'materials/'+file+(low?'-low.hdr':'.hdr'))),progress)
  clouds.wrapS=THREE.RepeatWrapping
  sky.mapping=THREE.EquirectangularReflectionMapping
  sky.wrapS=THREE.RepeatWrapping
  // Direct sun is handled by a shadow-casting light. Limit just the solar
  // hotspot before prefiltering so it does not also light the cabin in shade.
  const pixels=sky.image.data,limit=THREE.DataUtils.toHalfFloat(20)
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i]<=limit)continue
    const gain=20/THREE.DataUtils.fromHalfFloat(pixels[i])
    for(let k=i;k<i+3;k++)pixels[k]=THREE.DataUtils.toHalfFloat(THREE.DataUtils.fromHalfFloat(pixels[k])*gain)
  }
  return {sky,clouds}
}

// The visible sky and window reflections retain the original capture.
// The convolution used for indirect light only needs a lower bandwidth
// copy. Downsample before allocating PMREM's two large half-float targets.
export function lightingSource(sky){
  const {data,width,height}=sky.image
  if(width<=2048)return sky
  const pixels=new Uint16Array(width*height)
  const from=THREE.DataUtils.fromHalfFloat,to=THREE.DataUtils.toHalfFloat
  for(let y=0,j=0;y<height;y+=2)for(let x=0;x<width;x+=2){
    const offset=(y*width+x)*4
    for(let k=0;k<3;k++){
      const a=offset+k,b=a+width*4
      pixels[j++]=to((from(data[a])+from(data[a+4])+from(data[b])+from(data[b+4]))*.25)
    }
    pixels[j++]=15360
  }
  const source=new THREE.DataTexture(pixels,width/2,height/2,THREE.RGBAFormat,THREE.HalfFloatType)
  source.mapping=sky.mapping
  source.flipY=sky.flipY
  source.colorSpace=sky.colorSpace
  source.wrapS=sky.wrapS
  source.minFilter=source.magFilter=THREE.LinearFilter
  source.needsUpdate=true
  return source
}

export async function light(scene,renderer,progress,level=3) {
  const cloudAtlas={value:null}
  let environment,full=level!==0,wantFull=full,pending
  function install({sky,clouds}){
    // Both panoramas and the matching filtered light change together.
    const pmrem=new THREE.PMREMGenerator(renderer)
    let next
    const source=lightingSource(sky)
    try{next=pmrem.fromEquirectangular(source)}
    finally{
      if(source!==sky)source.dispose()
      pmrem.dispose()
    }
    const oldSky=sunsetAtlas.value,oldClouds=cloudAtlas.value,oldMap=environment
    environment=next
    scene.environment=next.texture
    sunsetAtlas.value=sky
    cloudAtlas.value=clouds
    oldMap?.dispose()
    oldSky?.dispose()
    oldClouds?.dispose()
  }
  install(await panorama(!full,progress))
  // Three includes cube-UV height in material program keys. Promote a Low
  // startup once and reuse the full map on subsequent slider changes.
  async function setQuality(next){
    wantFull=next!==0
    if(!wantFull||full)return false
    if(!pending)pending=panorama(false).then(pair=>{
      if(!wantFull){
        pair.sky.dispose()
        pair.clouds.dispose()
        return false
      }
      install(pair)
      full=true
      return true
    }).catch(e=>{
      console.warn('Keeping the low-resolution sky',e)
      return false
    }).finally(()=>{pending=null})
    return pending
  }
  scene.environmentRotation.y=-sunsetAngle
  scene.environmentIntensity=.29
  const dome=new THREE.Mesh(new THREE.SphereGeometry(40000,48,32),new THREE.ShaderMaterial({
    depthWrite:false,side:THREE.BackSide,
    uniforms:{atlas:sunsetAtlas,cloudAtlas,offset:{value:sunsetAngle},daylight:{value:sunVector}},
    vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
    fragmentShader:sunsetAir+`varying vec3 ray;
      uniform sampler2D atlas,cloudAtlas;
      uniform float offset;
      uniform vec3 daylight;
      void main(){
        vec3 v=normalize(ray);
        float h=asin(clamp(v.y,.001,1.));
        vec2 uv=vec2(atan(v.z,v.x)-offset,h*2.)*.159154943+.5;
        float facing=max(dot(v,daylight),0.);
        vec3 c=lowSky(texture2D(atlas,uv).rgb*vec3(.352,.255,.233),h);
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
        // Keep the original partial cover. The long path to the low sun
        // warms the bright lobes while skylight fills the violet undersides.
        // Use a continuous exposure curve so the wisps have no cutout rim.
        float glow=pow(facing,5.);
        float warm=cloud.r*cloud.r/(cloud.r+.65);
        float grazing=1.-smoothstep(.11,.82,h);
        float illumination=(.24+.76*grazing)*(.72+.28*facing);
        cloud*=vec3(.79+.35*glow,.65-.07*glow,.74-.31*glow);
        cloud+=mix(vec3(1.23,.34,.10),vec3(2.79,.52,-.69),illumination)*warm*(1.+.63*glow);
        cloud=max(cloud,vec3(0.));
        float blend=smoothstep(.012,.174,cloudH)*(1.-smoothstep(.922,.998,facingDay));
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
  const illuminate=(s,heightAt)=>{
    positionSun(sun,s)
    const amount=directSun(s,heightAt)
    sun.intensity=amount*4.05
    return amount
  }
  illuminate.setQuality=setQuality
  return illuminate
}
