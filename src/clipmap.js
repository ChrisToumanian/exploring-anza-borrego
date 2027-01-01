import * as THREE from 'three'
import {sunset} from './light.js'
import heights from './relief.glsl?raw'
import surface from './surface.glsl?raw'

// The inner opening follows the finer ring, which can sit one grid step
// east or south of the coarser grid. Four index buffers cover all phases.
const R=112
function grid(hole) {
  const positions=[], indices=[]
  const side=2*R+1
  for(let z=-R;z<=R;z++)for(let x=-R;x<=R;x++) {
    positions.push(x,0,z)
    if(x===R||z===R)continue
    const dx=x-(hole&1), dz=z-(hole>>1)
    if(hole>=0&&dx>=-R/2&&dx<R/2&&dz>=-R/2&&dz<R/2)continue
    const a=(z+R)*side+R+x
    indices.push(a,a+side,a+1, a+1,a+side,a+side+1)
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setIndex(indices)
  return geo
}
export function clipmap(scene,uniforms) {
  const geometry=[-1,0,1,2,3].map(grid)
  const material=new THREE.MeshLambertMaterial({dithering:true})
  material.customProgramCacheKey=()=> 'fish-creek-land'
  material.onBeforeCompile=shader=>{
    shader.uniforms.skySun={value:sunset}
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=heights+'\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        float gridStep = modelMatrix[0][0];
        vec2 p = modelMatrix[3].xz + position.xz*gridStep;
        vec2 phase = abs(p-center)/gridStep;
        float edge = smoothstep(82.,109.,max(phase.x,phase.y));
        // Morph odd vertices onto the neighbouring even lattice. At the rim
        // every remaining sample is an exact vertex of the parent grid.
        vec2 q = p - mod(position.xz,2.) * edge * gridStep;
        float altitude = elevation(q);
        vGround = vec3(q.x,altitude,q.y);
        vec3 objectNormal = relief(q,altitude,gridStep,edge);
        vSlope=objectNormal;
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed=(vGround-modelMatrix[3].xyz)/gridStep;')
    shader.fragmentShader=surface+'\n'+shader.fragmentShader
      .replace('#include <map_fragment>', 'vec3 roughNormal; diffuseColor.rgb=sediment(roughNormal);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(mat3(viewMatrix)*roughNormal);')
      // A broad sky gradient provides irradiance for matte ground without
      // spending a seventeenth texture unit on prefiltered environment maps.
      .replace('#include <lights_fragment_maps>','')
      // Adjust only the sun. The two headlights must keep the same output
      // even when the vehicle crosses into the shadow of a cliff.
      .replace('#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= (.018+.982*vLight.x)/sunlight;'
      ))
      .replace('#include <opaque_fragment>',`
        float wall=1.-smoothstep(.22,.88,normalize(vSlope).y);
        float facing=dot(roughNormal,normalize(vec3(-.63,.54,.54)));
        vec3 bounce=vec3(.17,.165,.19)+vec3(.155,.103,.06)*max(0.,facing);
        float sculpt=1.+wall*.28*facing;
        outgoingLight=(outgoingLight+diffuseColor.rgb*bounce)*sculpt*vLight.y;
        #include <opaque_fragment>
      `)
      .replace('#include <fog_fragment>','')
      .replace('#include <tonemapping_fragment>',`
        vec3 ray=vGround-cameraPosition;
        float range=length(ray);
        float forwardGlow=pow(max(dot(normalize(ray),normalize(skySun)),0.),5.);
        float veil=1.-exp(-(.00013+.000049*forwardGlow)*range);
        vec3 dust=mix(vec3(.504,.464,.552),vec3(.878,.703,.636),smoothstep(2500.,25000.,range));
        dust+=forwardGlow*vec3(.34,.172,.037);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,pow(dust,vec3(2.23))*.86,veil);
        #include <tonemapping_fragment>
      `)
  }
  const rings=[]
  for(let s=.25;s<=256;s*=2) {
    const mesh=new THREE.Mesh(geometry[0],material)
    mesh.name='Ground '+s+'m'
    mesh.scale.setScalar(s)
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    mesh.renderOrder=rings.length
    scene.add(mesh)
    rings.push(mesh)
  }
  return (x,z)=>{
    for(let i=0;i<rings.length;i++){
      const mesh=rings[i],s=mesh.scale.x
      const ix=Math.floor(x/s),iz=Math.floor(z/s)
      mesh.position.set((ix&~1)*s,0,(iz&~1)*s)
      mesh.geometry=geometry[i?1+(ix&1)+2*(iz&1):0]
    }
  }
}
