import * as THREE from 'three'
import {escarpment} from './escarpment.js'
import stone from './bedrock.glsl?raw'
import {sunset} from './light.js'
import heights from './relief.glsl?raw'
import soil from './soil.glsl?raw'
import cloud from './cliff-volume.glsl?raw'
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
    if(dx>=-R/2&&dx<R/2&&dz>=-R/2&&dz<R/2)continue
    const a=(z+R)*side+R+x
    indices.push(a,a+side,a+1, a+1,a+side,a+side+1)
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setIndex(indices)
  return geo
}
export function clipmap(scene,uniforms,heightAt) {
  const inner=escarpment(heightAt,R)
  const geometry=[0,1,2,3].map(grid)
  const material=new THREE.MeshLambertMaterial({dithering:true})
  material.customProgramCacheKey=()=> 'fish-creek-land'
  material.onBeforeCompile=shader=>{
    shader.uniforms.skySun={value:sunset}
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=cloud+stone+'\nuniform highp sampler2DArray rockFields;\n'+heights+'\nvarying float vSand;\n'+soil+'\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        float gridStep = modelMatrix[0][0];
        vec2 p = modelMatrix[3].xz + position.xz*gridStep;
        vec2 phase = abs(p-center)/gridStep;
        float edge = smoothstep(82.,109.,max(phase.x,phase.y));
        // Morph odd vertices onto the neighbouring even lattice. At the rim
        // every remaining sample is an exact vertex of the parent grid.
        vec2 q = p - mod(position.xz,2.) * edge * gridStep;
        if(gridStep<.26){
          float radius=max(phase.x,phase.y)*gridStep;
          // Collapse fine intervals before the CPU removes them. All
          // neighboring patches sample the same positions along an edge.
          vec2 f=position.xz;
          f-=mod(f,.25)*smoothstep(5.,7.9,radius);
          f-=mod(f,.50)*smoothstep(8.3,12.,radius);
          f-=mod(f,1.)*smoothstep(13.,18.,radius);
          q+=(f-position.xz)*gridStep;
        }
        float altitude = elevation(q);
        vGround = vec3(q.x,altitude,q.y);
        vec3 objectNormal = relief(q,altitude,gridStep,edge);
        vStone=vGround-wallOrigin;
        vRise=3.;
        vSlope=objectNormal;
        vSand=deposit(q,altitude,objectNormal);
        float dist=distance(q,center);
        if(objectNormal.y<.942&&dist<112.){
          // A planar raster interpolant has kinks on the half-metre sample
          // lines. Round the ridge in the direction normal to the steep
          // face, avoiding vertical motion of the driveable wash.
          float rounding=0.;
          if(objectNormal.y<.67&&dist<47.){
            vec2 h=vec2(.22,0.);
            float average=.25*(elevation(q+h)+elevation(q-h)+elevation(q+h.yx)+elevation(q-h.yx));
            rounding=clamp((average-altitude)*objectNormal.y*1.33,-.085,.085)
                     *(1.-smoothstep(.30,.67,objectNormal.y))*(1.-smoothstep(27.,47.,dist));
          }
          vec4 survey=surveyAt(vGround,dist);
          float confidence=length(survey.xyz);
          // Offset only the steep rock. Calibrate the smaller, unresolved
          // departures on the 42,220 fitted patches in docs/calibration.md.
          float slopeWeight=1.-smoothstep(.61,.94,objectNormal.y);
          float outcrop=smoothstep(10.,19.,distance(vGround,vec3(32572.7,137.,-1422.8)));
          vec3 r=vStone;
          vec3 grit;
          vec4 cut=outcropField(rockFields,r,.07,grit);
          // Cap the geometric bandwidth along very steep slopes. The
          // fragment shader supplies the smaller breaks continuously.
          float resolved=smoothstep(.07,.46,objectNormal.y);
          float axis=smoothstep(.22,.78,abs(objectNormal.z));
          vec3 weights=shelfWeights(r);
          float stoneFace=bench(rockFields,shelfUV(r),axis,weights,5.8);
          float signal=clamp(cut.x*(.41+.56*resolved)+stoneFace*4.32+resolved*dot(grit,vec3(.36,.61,.47)),-2.1,2.1);
          float rise=altitude-elevation(q+normalize(objectNormal.xz)*3.5);
          vRise=mix(3.,clamp(rise,0.,3.),(1.-smoothstep(70.,103.,dist))*slopeWeight);
          float sigma=min(.045,.055*length(objectNormal.xz));
          float fine=signal*sigma*(1.-.30*confidence)*(1.-smoothstep(24.,56.,dist));
          float laser=clamp(.82*survey.w,-.24,.24)*(1.-smoothstep(65.,112.,dist));
          vec3 offset=objectNormal*(laser+fine+rounding*(1.-.66*confidence))*slopeWeight*outcrop*smoothstep(.08,.66,vRise);
          vGround+=offset;
          vStone+=offset;
        }
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed=(vGround-modelMatrix[3].xyz)/gridStep;')
    shader.fragmentShader=cloud+stone+surface+'\n'+shader.fragmentShader
      .replace('#include <map_fragment>', 'vec3 roughNormal; diffuseColor.rgb=sediment(roughNormal,-vViewPosition);')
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
        vec3 bounce=mix(vec3(.17,.165,.19),vec3(.184,.208,.217),wall)
                   +vec3(.192,.149,.106)*max(0.,facing);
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
  return (x,z,revision)=>{
    for(let i=0;i<rings.length;i++){
      const mesh=rings[i],s=mesh.scale.x
      const ix=Math.floor(x/s),iz=Math.floor(z/s)
      mesh.position.set((ix&~1)*s,0,(iz&~1)*s)
      mesh.geometry=i?geometry[(ix&1)+2*(iz&1)]:inner(mesh.position.x,mesh.position.z,revision)
    }
  }
}
