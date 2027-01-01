import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {axle,width,radius,droop,compression} from './drive.js'
import {clastBlend} from './clasts.js'
import {tintedGlass} from './reflection.js'

// The supplied Sketchfab file uses centimetre scale twice. Bake its node
// transforms once in metres, with the mid-axle at the origin and -Z forward.
const basis=new T.Matrix4().makeScale(-100,100,-100).setPosition(0,.012,.444)
const {clamp}=T.MathUtils
const asset=import.meta.env?.BASE_URL??'/'
const wheelNodes=[[6,8,10],[13,15,17],[20,22,24],[27,29,31]]

import {finishPaint} from './paint.js'

// The converted body has no baked occlusion texture. Use the measured gaps in
// the supplied sheet metal and the same local HDR capture as the varnish.
function bodyEnamel(m,scan){
  finishPaint(m,scan)
  const prepare=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'-panels'
  m.clearcoatRoughness=.12
  m.onBeforeCompile=(shader,renderer)=>{
    prepare.call(m,shader,renderer)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <lights_fragment_end>',`
        // A broad cubemap footprint gives each panel some of the light
        // reflected off the opposing cliff. Retain the prefiltered sky.
        vec3 panelN=inverseTransformDirection(geometryNormal,viewMatrix);
        vec3 bounce=textureLod(surroundings,panelN,5.75).rgb;
        irradiance=mix(irradiance,PI*min(bounce,vec3(.94)),.18);
        vec3 panelRay=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
        float panelMip=clamp(log2(96.*material.roughness*material.roughness),0.,6.);
        radiance=mix(radiance,textureLod(surroundings,panelRay,panelMip).rgb,.36);
        #include <lights_fragment_end>
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        // The front gap follows the inclined A-pillar above the beltline.
        // Attenuate the indirect light just inside the rolled edges. As the
        // footprint widens in the distance the narrow recess loses contrast.
        float py=bodyPoint.y,pz=bodyPoint.z;
        float frontGap=-.479-.013*clamp(py-.624,0.,.69)+.476*max(0.,py-1.321);
        float backGap=.403-.020*clamp(py-.624,0.,.55)-.009*max(0.,py-1.174);
        float door=max(max(frontGap-pz,pz-backGap),max(.624-py,py-1.788));
        float footprint=fwidth(door);
        float joint=(1.-smoothstep(.003,.016+.4*footprint,abs(door)))*.016/(.016+footprint);
        float sidePanel=smoothstep(.68,.72,abs(bodyPoint.x));
        float gutter=1.-smoothstep(.005,.067,abs(py-1.79));
        float spare=length(bodyPoint.xy-vec2(.083,1.174));
        float carrier=smoothstep(1.71,1.80,pz)*(1.-smoothstep(.35,.49,spare));
        float lowPanel=(1.-smoothstep(.50,1.55,py))*(1.-smoothstep(.04,.68,panelN.y));
        float exposure=clamp(1.-sidePanel*(.24*joint+.14*gutter)-.29*carrier-.145*lowPanel,.54,1.);
        reflectedLight.indirectDiffuse*=exposure;
        float panelNV=saturate(dot(geometryNormal,geometryViewDir));
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(panelNV,exposure,material.roughness);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect*=sqrt(exposure);
        #endif
      `)
  }
}

// Only the exposed plastic lips beside the painted arches collect this dust.
// Mirrors, window trim and grille share the material.
function archDust(m){
  m.customProgramCacheKey=()=> 'defender-arch-dust'
  m.onBeforeCompile=shader=>{
    const varying='varying float archDeposit;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float edge=smoothstep(.811,.884,abs(position.x));
      float archRadius=length(vec2(abs(position.z)-1.189,position.y-.392));
      archDeposit=edge*(1.-smoothstep(.69,.79,archRadius))
        *(.028+.068*(1.-smoothstep(.56,1.17,position.y)));
    `)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.224,.149,.097),archDeposit);
    `)
  }
}

// The lamp meshes include the indicators. Restrict the illuminated region
// to the original round headlights, rear running lamps and reversing light.
function lens(material,kind,brake,reverse) {
  const m=material.clone()
  m.transmission=0
  m.transmissionMap=null
  m.depthWrite=false
  m.opacity=.81
  m.forceSinglePass=true
  m.customProgramCacheKey=()=> 'lamp-'+kind
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{brake,reverse})
    shader.vertexShader='varying vec3 lamp;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlamp=position;')
    const glow=kind==='front'?`
      float r=length(vec2(abs(lamp.x)-.544,lamp.y-.928));
      totalEmissiveRadiance+=vec3(6.7,4.37,2.07)*(1.-smoothstep(.072,.084,r))*(.67+.47*abs(normal.z));
    `:kind==='centre'?`
      totalEmissiveRadiance+=vec3(3.3,.045,.014)*brake;
    `:`
      float x=abs(lamp.x);
      if(abs(x-.649)<.049) totalEmissiveRadiance+=vec3(1.,.022,.008)*(.41+brake*3.1);
      if(x<.58) totalEmissiveRadiance+=vec3(2.2,1.92,1.55)*reverse;
    `
    shader.fragmentShader='varying vec3 lamp;uniform float brake,reverse;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+glow)
  }
  return m
}

// This GLB's tyre COLOR_0 is grayscale occlusion, with zero alpha. Keep
// recesses dark under ambient light without tinting the entire direct term.
function dustTyre(m) {
  m.roughness=.72
  m.metalness=0
  m.specularIntensity=.69
  m.customProgramCacheKey=()=> 'rubber-tread'
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying float tyreRadius;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ntyreRadius=length(position.yz);')
    shader.fragmentShader='varying float tyreRadius;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
      float relief=1.;
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        relief=vColor.r;
      #endif
      float shoulder=smoothstep(.28,.39,tyreRadius);
      float deposit=(.027+.19*shoulder)*(.17+.83*relief);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.224,.149,.097),deposit);
      diffuseColor.rgb*=mix(.65,1.,relief);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor+=.54*deposit;
    `).replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      float rubberAO=mix(.35,1.,relief);
      reflectedLight.indirectDiffuse*=rubberAO;
      reflectedLight.indirectSpecular*=computeSpecularOcclusion(
        saturate(dot(geometryNormal,geometryViewDir)),rubberAO,material.roughness);
    `)
  }
}

// Use the same moving landscape capture as the glass and paint. A mip
// footprint approximates the broad brushed-alloy lobe on the rim. The
// existing prefiltered HDR still supplies the low-frequency component.
function reflectedMetal(m,rim) {
  const probe=m.userData.probe={value:null}
  m.metalness=rim?.89:1
  m.roughness=rim?.37:.066
  if(!rim)m.color.setScalar(.82)
  m.customProgramCacheKey=()=>rim?'cast-alloy':'side-mirror'
  m.onBeforeCompile=shader=>{
    shader.uniforms.surroundings=probe
    shader.fragmentShader='uniform samplerCube surroundings;\n'+shader.fragmentShader
    if(rim){
      // In this wheel mesh, spokes and lips stand 11–14 cm from the
      // centre plane. The recessed barrel has much less sky exposure.
      const varying='varying float rimExposure;\n'
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        rimExposure=.38+.62*smoothstep(.045,.117,abs(position.x));
      `)
      shader.fragmentShader=varying+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor+=(1.-rimExposure)*.29;
        `)
        .replace('#include <aomap_fragment>',`
          #include <aomap_fragment>
          reflectedLight.indirectDiffuse*=rimExposure;
          reflectedLight.indirectSpecular*=computeSpecularOcclusion(
            saturate(dot(geometryNormal,geometryViewDir)),rimExposure,material.roughness);
        `)
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`
      #include <lights_fragment_maps>
      #ifdef RE_IndirectSpecular
        vec3 localRay=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
        float mip=clamp(log2(96.*material.roughness*material.roughness),0.,6.);
        vec3 field=textureLod(surroundings,localRay,mip).rgb;
        radiance=mix(radiance,field,${rim?'.56':'1.'});
      #endif
    `)
  }
}

function beams(root) {
  for(const sign of [-1,1]){
    const light=new T.SpotLight(0xffdfb7,134,42,.445,.96,1.78)
    light.position.set(sign*.544,.928,-1.763)
    light.target.position.set(sign*1.52,.11,-16)
    root.add(light,light.target)
  }
}

function suspension(mesh,front) {
  const g=mesh.geometry, p=g.getAttribute('position')
  const lift=[0,1].map(side=>{
    const array=new Float32Array(3*p.count)
    for(let i=0;i<p.count;i++){
      const right=clamp(.5+p.getX(i)/width,0,1)
      const z=p.getZ(i)*(front?-1:1)
      const w=clamp(z/(axle*.45),0,1)*(1-T.MathUtils.smoothstep(p.getY(i),.40,.72))
      array[3*i+1]=w*(side?right:1-right)
    }
    return new T.BufferAttribute(array,3)
  })
  g.morphTargetsRelative=true
  g.morphAttributes.position=lift
  mesh.updateMorphTargets()
  return offsets=>{
    mesh.morphTargetInfluences[0]=offsets[front?0:2]
    mesh.morphTargetInfluences[1]=offsets[front?1:3]
  }
}

// The solver samples four wheel centres. At render time seat each rounded
// tread on the actual incline and any exposed stones between samples. Only
// the hub, its attached caliper and the spring travel change.
function tyreSupport(root,hubs,heightAt) {
  const point=new T.Vector3(),other=new T.Vector3(),pose=new T.Matrix4(),stone=new T.Matrix4()
  const inverse=hubs.map(()=>new T.Matrix4()),travel=[0,0,0,0]
  const tread=[]
  for(const x of [-.11,0,.11])for(const z of [-.18,-.09,0,.09,.18]){
    const r=x?radius-.003:radius
    tread.push(new T.Vector3(x,-Math.sqrt(r*r-z*z),z))
  }
  let batches
  return (offsets,sink)=>{
    root.updateMatrix()
    for(let i=0;i<4;i++){
      const {hub}=hubs[i]
      hub.updateMatrix()
      pose.multiplyMatrices(root.matrix,hub.matrix)
      inverse[i].copy(pose).invert()
      let lift=-Infinity
      for(const sample of tread){
        point.copy(sample).applyMatrix4(pose)
        const rise=heightAt(point.x,point.z)-point.y-sink[i]
        // Leave walls above the axle to the collision solver.
        if(rise<radius)lift=Math.max(lift,rise)
      }
      // Project the vertical terrain error onto the local suspension axis.
      travel[i]=offsets[i]+(Number.isFinite(lift)?lift*pose.elements[5]:0)
    }
    // Each desert batch stores world-space transforms. Cull on the packed
    // translations before touching the nearby triangles.
    if(!batches&&root.parent)batches=['Shale','Sandstone','Wash cobbles','Gravel']
      .map(name=>root.parent.getObjectByName(name)).filter(m=>m?.isInstancedMesh)
    if(batches)for(const mesh of batches){
      if(!mesh.visible)continue
      const matrices=mesh.instanceMatrix.array,{position,otherPosition}=mesh.geometry.attributes
      for(let k=0;k<mesh.count*16;k+=16){
        if(Math.abs(matrices[k+12]-root.position.x)>2.5||Math.abs(matrices[k+14]-root.position.z)>2.5)continue
        for(let i=0;i<4;i++){
          stone.fromArray(matrices,k).premultiply(inverse[i])
          const e=stone.elements
          if(Math.abs(e[12])>.65||Math.abs(e[14])>.9||Math.abs(e[13])>.9)continue
          const form=otherPosition?clastBlend(matrices[k+12],matrices[k+14]):0
          for(let j=0;j<position.count;j++){
            point.fromBufferAttribute(position,j)
            if(form)point.lerp(other.fromBufferAttribute(otherPosition,j),form)
            point.applyMatrix4(stone)
            const x=Math.abs(point.x),z=point.z
            if(x>.15||Math.abs(z)>radius||point.y>0)continue
            // Let the tread absorb 6 mm, then taper onto the rounded shoulder.
            const shoulder=Math.max(0,x-.105)
            const rise=point.y+Math.sqrt(radius*radius-z*z)-.006-66*shoulder*shoulder
            travel[i]=Math.max(travel[i],offsets[i]+rise)
          }
        }
      }
    }
    for(let i=0;i<4;i++){
      travel[i]=clamp(travel[i],-droop,compression)
      hubs[i].hub.position.y=radius+travel[i]
    }
    return travel
  }
}

export async function createDefender(heightAt,scan) {
  const loader=new GLTFLoader()
  const model=await loader.loadAsync(asset+'defender/1997.glb')
  return rigDefender(model.scene,heightAt,scan)
}

export function rigDefender(scene,heightAt,scan) {
  const root=new T.Group()
  root.name='1997 Land Rover Defender 90'
  const brake={value:0}, reverse={value:0}
  const windows=tintedGlass()
  const springs=[],prepared=new Set()
  const hubs=wheelNodes.map((ids,i)=>{
    const hub=new T.Group(),spin=new T.Group()
    hub.name=['FL','FR','RL','RR'][i]
    hub.position.set((i%2-.5)*width,radius,(i<2?-.5:.5)*axle)
    hub.add(spin)
    root.add(hub)
    return {hub,spin,ids}
  })
  scene.updateMatrixWorld(true)
  let triangles=0
  scene.traverse(src=>{
    if(!src.isMesh)return
    const id=src.userData.sourceId
    const g=src.geometry.clone()
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(basis,src.matrixWorld))
    triangles+=g.index.count/3
    let m=src.material
    if(!prepared.has(m)){
      if(m.name==='BodyColour_Mat1')bodyEnamel(m,scan)
      if(m.name==='PlasticRoughBlack_Y_Mat1')archDust(m)
      if(m.name.startsWith('RAM_1500TRX'))dustTyre(m)
      if(m.name==='wheelWheel_Customisable_A_Mat1')reflectedMetal(m,true)
      if(m.name==='DefenderMirror_Mat1')reflectedMetal(m,false)
      if(/Rubber|Plastic|TyreCover/.test(m.name)){m.metalness=0;m.roughness=.68}
      if(m.name==='PaintSatinBlack_Y_Mat1'){m.metalness=0;m.roughness=.46}
      if(/^(Headlights|Taillights)Glass/.test(m.name)){
        m.metalness=0
        m.roughness=.14
        m.specularIntensity=.94
      }
      if(m.transmission>0){m.transmission=0;m.transmissionMap=null}
      if(m.transparent){m.depthWrite=false;m.forceSinglePass=true}
      prepared.add(m)
    }
    if(id===81||id===166)m=windows
    if(id===135||id===149||id===87)m=lens(m,id===135?'front':id===149?'rear':'centre',brake,reverse)
    const mesh=new T.Mesh(g,m)
    mesh.name=src.name
    mesh.castShadow=!m.transparent
    mesh.receiveShadow=true
    const wheel=hubs.find(w=>w.ids.includes(id))
    if(wheel){
      const p=wheel.hub.position
      g.translate(-p.x,-p.y,-p.z)
      // Brake calipers steer and travel with the hubs without spinning.
      const parent=id===wheel.ids[1]?wheel.hub:wheel.spin
      parent.add(mesh)
    }else{
      if(id>=55&&id<=59)springs.push(suspension(mesh,id>=58))
      root.add(mesh)
    }
  })
  if(triangles!==125008||hubs.some(w=>w.spin.children.length!==2)||springs.length!==4)
    throw Error('The supplied 1997 Defender did not match its suspension rig.')
  beams(root)
  const support=tyreSupport(root,hubs,heightAt)
  function update({dt,speed,wheelSpeed=speed,steer,offsets,brake:pressure,sink,airborne}){
    brake.value=pressure
    reverse.value=speed<-.15&&wheelSpeed<0?1:0
    const tangent=Math.tan(steer)
    hubs.forEach(({hub,spin},i)=>{
      const forward=1-tangent*hub.position.x/axle
      const lateral=i<2?tangent:0
      hub.position.y=radius+offsets[i]
      hub.rotation.y=-Math.atan2(lateral,forward)
      spin.rotation.x=(spin.rotation.x-dt*wheelSpeed/radius*Math.hypot(forward,lateral))%(2*Math.PI)
    })
    const travel=heightAt&&sink&&!airborne?support(offsets,sink):offsets
    for(const spring of springs)spring(travel)
  }
  return {root,update}
}
