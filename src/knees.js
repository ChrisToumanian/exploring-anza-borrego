import * as THREE from 'three'
import {sunset,terrainSun} from './light.js'

// The distant clipmap is 16–32 m between posts from Wind Caves. Keep
// Elephant Knees at its surveyed location and use a denser independent
// surface there only when the close driving grid is insufficient.
const x0=31488,z0=352,width=1408,depth=1024
const {abs,hypot,max,sqrt}=Math
const {smoothstep}=THREE.MathUtils

export function kneesWeight(x,z){
  const dx=abs(x-(x0+width/2)),dz=abs(z-(z0+depth/2))
  const edge=hypot(max(0,dx-width/2),max(0,dz-depth/2))
  return smoothstep(edge,360,820)*(1-smoothstep(hypot(dx,dz),3100,4100))
}

export function kneesGeometry(buffer){
  const header=new DataView(buffer)
  const n=header.getUint32(4,true),length=header.getUint32(8,true)
  if(header.getUint32(0,false)!==0x454b4e31||n>65535||n<4||length%3||!length||
      buffer.byteLength!==12+n*11+length*2)throw Error('Invalid Elephant Knees survey')
  const posts=new Uint16Array(buffer,12,n*3)
  const index=new Uint16Array(buffer,12+n*6,length)
  const fields=new Uint8Array(buffer,12+n*6+length*2)
  const positions=new Float32Array(n*3),normals=new Float32Array(n*3)
  const strata=new Uint8Array(n*3)
  for(let i=0;i<n;i++){
    const j=i*3,k=i*5
    if(posts[j]>width||posts[j+2]>depth||posts[j+1]<3200||posts[j+1]>10240)
      throw Error('Elephant Knees survey post outside area')
    positions[j]=x0+posts[j]
    positions[j+1]=posts[j+1]/32
    positions[j+2]=z0+posts[j+2]
    const nx=fields[k]/127.5-1,nz=fields[k+1]/127.5-1
    normals[j]=nx
    normals[j+1]=sqrt(max(.001,1-nx*nx-nz*nz))
    normals[j+2]=nz
    strata[j]=fields[k+2]
    strata[j+1]=fields[k+3]
    strata[j+2]=fields[k+4]
  }
  for(let i=0;i<length;i++)if(index[i]>=n)throw Error('Invalid Elephant Knees triangle')
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3))
  geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3))
  geometry.setAttribute('strata',new THREE.BufferAttribute(strata,3,true))
  geometry.setIndex(new THREE.BufferAttribute(index,1))
  // The perimeter extends down into the unmodified surrounding terrain.
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=100
  return geometry
}

function kneesMaterial(uniforms){
  const material=new THREE.MeshLambertMaterial({dithering:true})
  material.customProgramCacheKey=()=> 'elephant-knees'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms,{skySun:{value:sunset},terrainSun:{value:terrainSun}})
    const varyings='varying vec3 vRidge,vRock,vExposure;\nvarying float vSurvey;\n'
    shader.vertexShader=varyings+`
      attribute vec3 strata;
      uniform float kneesBlend;
      uniform sampler2D ranges;
      float regional(vec2 p){
        return textureLod(ranges,((p+vec2(24576.,36864.))/16.+.5)/4608.,0.).r;
      }
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec2 p=position.xz;
      vec2 margin=vec2(704.,512.)-abs(p-vec2(32192.,864.));
      float inset=min(margin.x,margin.y);
      vSurvey=kneesBlend*smoothstep(38.,166.,inset);
      float h=mix(regional(p),position.y,vSurvey);
      // Bring the perimeter up to the regional grid *before* that grid
      // starts descending. Reversing the order digs an artificial ditch.
      h-=56.*(1.-smoothstep(0.,32.,inset))+46.*(1.-smoothstep(0.,.025,kneesBlend));
      h+=.18*smoothstep(0.,32.,inset)*(1.-smoothstep(64.,152.,inset));
      vec2 e=vec2(16.,0.);
      vec3 broad=normalize(vec3(regional(p-e)-regional(p+e),32.,
                                regional(p-e.yx)-regional(p+e.yx)));
      vRock=mix(broad,normal,vSurvey);
      vExposure=vec3(strata.r,.55+.70*strata.g,strata.b);
      vec3 transformed=vec3(p.x,h,p.y);
      vRidge=transformed;
    `)
    shader.fragmentShader=varyings+`
      uniform sampler2D satellite;
      uniform vec3 skySun;
      uniform vec3 terrainSun;
    `+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 rgb=texture2D(satellite,((vRidge.xz+vec2(24576.,36864.))/16.+.5)/4608.).rgb;
        float lum=dot(rgb,vec3(.30,.57,.13));
        rgb=mix(rgb,vec3(.60,.51,.44)+rgb*.12,.85*(1.-smoothstep(.18,.67,lum)));
        rgb=mix(vec3(lum),rgb,1.07);
        vec3 land=mix(rgb,vec3(.665,.59,.51),.19)*vec3(.805,.773,.76);
        land=pow(max(vec3(.075),land),vec3(2.3));
        vec3 slope=normalize(vRock);
        // Light grey fluted mudstone below the darker, resistant cap.
        // The cap follows the summit extracted from each survey column.
        vec3 ribs=vec3(.303,.275,.236);
        vec3 reef=mix(ribs,vec3(.160,.143,.120),vExposure.z);
        float bank=smoothstep(179.,228.,vRidge.y);
        diffuseColor.rgb=mix(land,reef,vSurvey*(.13+.69*bank));
      `)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(mat3(viewMatrix)*slope);')
      .replace('#include <lights_fragment_maps>','')
      .replace('#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        `getDirectionalLightInfo( directionalLight, directLight );
        directLight.color = terrainSun*(.018+.982*vExposure.x);`
      ))
      .replace('#include <opaque_fragment>',`
        // The same broad sky gradient and warm return as the surrounding rock.
        float wall=1.-smoothstep(.22,.88,slope.y);
        float facing=dot(slope,normalize(vec3(-.63,.54,.54)));
        vec3 bounce=mix(vec3(.17,.165,.19),vec3(.184,.208,.217),wall)
                   +vec3(.192,.149,.106)*max(0.,facing);
        vec3 ambient=(reflectedLight.indirectDiffuse+diffuseColor.rgb*bounce)*(1.+wall*.28*facing);
        outgoingLight=ambient*mix(1.,vExposure.y,vSurvey)+reflectedLight.directDiffuse;
        #include <opaque_fragment>
      `)
      .replace('#include <fog_fragment>','')
      .replace('#include <tonemapping_fragment>',`
        vec3 ray=vRidge-cameraPosition;
        float range=length(ray);
        float forwardGlow=pow(max(dot(normalize(ray),normalize(skySun)),0.),5.);
        float veil=1.-exp(-(.00013+.000049*forwardGlow)*range);
        vec3 dust=mix(vec3(.504,.464,.552),vec3(.878,.703,.636),smoothstep(2500.,25000.,range));
        dust+=forwardGlow*vec3(.34,.172,.037);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,pow(dust,vec3(2.23))*.86,veil);
        #include <tonemapping_fragment>
      `)
  }
  return material
}

async function loadSurvey(){
  const response=await fetch(import.meta.env.BASE_URL+'land/knees.bin')
  if(!response.ok)throw Error(response.statusText)
  const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
  return kneesGeometry(await new Response(stream).arrayBuffer())
}

export function elephantKnees(scene,uniforms){
  const blend=uniforms.kneesBlend={value:0}
  let ridge
  const update=(x,z)=>{
    if(!ridge)return
    blend.value=kneesWeight(x,z)
    ridge.visible=blend.value>0
  }
  // The offline shader checker builds the grid outside the Vite runtime.
  if(!import.meta.env)return update
  loadSurvey().then(geometry=>{
    ridge=new THREE.Mesh(geometry,kneesMaterial(uniforms))
    ridge.name='Elephant Knees'
    const p=uniforms.center.value
    update(p.x,p.y)
    scene.add(ridge)
  }).catch(error=>console.warn('Using regional terrain at Elephant Knees',error))
  return update
}
