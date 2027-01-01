import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {axle,width,radius,droop,compression} from './drive.js'
import {clastBlend} from './clasts.js'
import {tintedGlass,probeSafety,paneEdges} from './reflection.js'
import {wheelLighting} from './tyres.js'

// The supplied Sketchfab file uses centimetre scale twice. Bake its node
// transforms once in metres, with the mid-axle at the origin and -Z forward.
const basis=new T.Matrix4().makeScale(-100,100,-100).setPosition(0,.012,.444)
const {clamp}=T.MathUtils
const asset=import.meta.env?.BASE_URL??'/'
const wheelNodes=[[6,8,10],[13,15,17],[20,22,24],[27,29,31]]

import {finishPaint,finishRoof} from './paint.js'
import {paints,validPaint} from './customization.js'

// The converted body has no baked occlusion texture. Use the measured gaps in
// the supplied sheet metal and the same local HDR capture as the varnish.
function bodyEnamel(m,scan){
  finishPaint(m,scan)
  const prepare=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'-panels'
  m.onBeforeCompile=(shader,renderer)=>{
    prepare.call(m,shader,renderer)
    shader.fragmentShader=paneEdges+shader.fragmentShader
      .replace('#include <lights_fragment_end>',`
        // A broad cubemap footprint gives each panel some of the light
        // reflected off the opposing cliff. Retain the prefiltered sky.
        vec3 panelN=inverseTransformDirection(geometryNormal,viewMatrix);
        // The ground fills more of the hemisphere near the sill and the
        // upper shoulders pick up more sky, even on a broad flat door.
        // Keep the upper pillars directional all the way up to the roof.
        float lift=(smoothstep(.59,1.70,bodyPoint.y)-.5)*(1.-abs(panelN.y));
        vec3 bounce=textureLod(surroundings,panelN+vec3(0.,1.14*lift,0.),5.30).rgb;
        irradiance=mix(irradiance,PI*min(probeOr(bounce,irradiance/PI),vec3(.94)),.29);
        vec3 panelRay=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
        // Keep the broad reflection centred under the varnish at close
        // walls. Reuse the same depth correction, fading it out in dust.
        #if defined(USE_CLEARCOAT) && defined(RE_IndirectSpecular)
          panelRay=normalize(panelRay+coatShift*(1.-smoothstep(.36,.61,material.roughness)));
        #endif
        float panelMip=clamp(log2(96.*material.roughness*material.roughness),0.,6.);
        radiance=mix(radiance,probeOr(textureLod(surroundings,panelRay,panelMip).rgb,radiance),.36);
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
        float gutter=1.-smoothstep(.005,.084,abs(py-1.79-.0094*pz));
        // The cargo gasket stands about 23 mm outside the visible glass.
        // On the front door the wider rubber strip is confined to the sill.
        float seal=0.;
        if(py>1.21&&pz>-.47&&pz<1.76&&abs(bodyPoint.x)>.699){
          float width=pz>.48?.023:.005+.022*(1.-smoothstep(1.274,1.325,py));
          float edge=sideOpening(bodyPoint).x+width;
          seal=smoothstep(-.047,-.002,edge);
        }
        float spare=length(bodyPoint.xy-vec2(.083,1.174));
        float carrier=smoothstep(1.71,1.80,pz)*(1.-smoothstep(.35,.49,spare));
        // The 125 mm handle sits 34 mm proud of the door. Resolve the
        // soft contact with the paint and the arch flare under the wing.
        vec2 grip=vec2(max(abs(pz-.2035)-.050,0.),py-1.014);
        float handle=1.-smoothstep(.008,.055,length(grip));
        vec2 flare=abs(vec2(abs(pz)-1.189,py-.392))/vec2(.513,.616);
        float archShade=1.-smoothstep(.96,1.43,dot(flare*flare,flare));
        float lowPanel=(1.-smoothstep(.56,1.19,py))*(1.-smoothstep(.04,.68,panelN.y));
        float exposure=clamp(1.-sidePanel*(.24*joint+.17*gutter+.31*handle+.24*archShade+.18*seal)
          -.29*carrier-.246*lowPanel,.47,1.);
        reflectedLight.indirectDiffuse*=exposure;
        float panelNV=saturate(dot(geometryNormal,geometryViewDir));
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(panelNV,exposure,material.roughness);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect*=sqrt(exposure);
        #endif
      `)
  }
}

// Reuse the completed glass capture for the arch mouldings, lenses,
// spare and crossmember. Their original normal maps steer the reflection.
function trimReflection(m,strength){
  const probe=m.userData.probe={value:null}
  return shader=>{
    shader.uniforms.surroundings=probe
    shader.fragmentShader=probeSafety+'uniform samplerCube surroundings;\n'+shader.fragmentShader.replace('#include <lights_fragment_maps>',`
      #include <lights_fragment_maps>
      #ifdef RE_IndirectSpecular
        vec3 trimRay=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
        float trimMip=clamp(log2(96.*material.roughness*material.roughness),0.,6.);
        vec3 trimSky=textureLod(surroundings,trimRay,trimMip).rgb;
        radiance=mix(radiance,probeOr(trimSky,radiance),${strength}*(1.-smoothstep(.48,.84,material.roughness)));
      #endif
    `)
  }
}

// The aluminium tread plates sit below the bonnet. At grazing angles
// the reflected view runs back into the painted edge, which the vehicle's
// own reflection capture omits. Fit that edge in the GLB's local metres.
function wingPlate(m,bonnetColor){
  const reflect=trimReflection(m,.88)
  m.customProgramCacheKey=()=> 'defender-wing-plate'
  m.onBeforeCompile=shader=>{
    reflect(shader)
    shader.uniforms.bonnetColor={value:bonnetColor}
    const varying='varying vec3 platePoint;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nplatePoint=position;')
    shader.fragmentShader=varying+'uniform mat3 normalMatrix;\nuniform vec3 bonnetColor;\n'+shader.fragmentShader
      .replace('#include <lights_fragment_end>',`
        #ifdef RE_IndirectSpecular
          vec3 bounce=reflect(-geometryViewDir,geometryNormal)*normalMatrix;
          // Test the line 45 mm inside the rounded fold of the bonnet.
          float inward=.238*bounce.z-sign(platePoint.x)*bounce.x;
          float along=max(0.,abs(platePoint.x)-.792-.238*platePoint.z)/max(.04,inward);
          vec3 q=platePoint+along*bounce;
          float top=1.248-.055*(q.z+.64)*(q.z+.64);
          float blur=.012+along*material.roughness*material.roughness;
          float blocked=smoothstep(.04,.25,inward)*smoothstep(-1.75,-1.63,q.z)
            *(1.-smoothstep(-.57,-.47,q.z))*(1.-smoothstep(top-blur,top+blur,q.y));
          vec3 bonnet=irradiance*RECIPROCAL_PI*bonnetColor;
          radiance=mix(radiance,bonnet,.82*blocked);
        #endif
        #include <lights_fragment_end>
      `)
  }
}

// Smooth and textured mouldings have a similar dielectric interface but
// scatter reflections over different angles. Preserve the GLB's black tones.
function blackPlastic(m,rough){
  m.metalness=0
  m.ior=1.47
  m.specularIntensity=rough?.79:.88
  m.roughness=rough?.57:.37
  const reflect=trimReflection(m,.45)
  m.customProgramCacheKey=()=>rough?'defender-arch-dust':'defender-wheel-liner'
  m.onBeforeCompile=shader=>{
    reflect(shader)
    // Rough plastic is shared with the grille, mirrors and window trim.
    // The smooth parts (153 and 164) are exclusively the well liners.
    // Carry dust onto the faces exposed to the 300 mm wide tread.
    const dust=rough?`
      float edge=smoothstep(.811,.884,abs(position.x));
      float archRadius=length(vec2(abs(position.z)-1.189,position.y-.392));
      archDeposit=edge*(1.-smoothstep(.69,.79,archRadius))
        *(.028+.068*(1.-smoothstep(.56,1.17,position.y)));
    `:`
      vec3 toWheel=vec3(sign(position.x)*.741,.392,sign(position.z)*1.189)-position;
      float exposed=smoothstep(.18,.94,dot(normal,normalize(toWheel)));
      float spray=1.-smoothstep(.12,.28,abs(toWheel.x));
      archDeposit=.095*spray*exposed;
    `
    const varying='varying float archDeposit;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n'+dust)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.224,.149,.097),archDeposit);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor+=1.45*archDeposit;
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
  m.opacity=kind==='rear'?.94:.81
  if(kind==='rear'){
    m.roughness=.20
    m.color.multiplyScalar(.70)
  }else if(kind==='centre'){
    // Face 87 is 2.1–2.3 mm behind the opaque rear glass. Keep the
    // original trapezoid and maps, adding only transmitted brake light.
    m.side=T.FrontSide
    m.blending=T.AdditiveBlending
    m.transparent=true
  }
  m.forceSinglePass=true
  const reflect=kind==='rear'?trimReflection(m,.69):null
  m.customProgramCacheKey=()=> 'lamp-'+kind
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{brake,reverse})
    if(kind==='centre'){
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        // Place the emitting surface just above the pane for depth
        // testing. Closer metal, terrain and the spare still occlude it.
        transformed.z+=.0032;
      `)
      shader.fragmentShader='uniform float brake;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        // Same cabin tint and index as tintedGlass. Keep the front-face
        // reflection already drawn by the pane, even while braking.
        float incidence=saturate(dot(nonPerturbedNormal,normalize(vViewPosition)));
        float refracted=sqrt(1.-(1.-incidence*incidence)/(1.52*1.52));
        vec3 passGlass=pow(vec3(.42,.55,.59),vec3(1./refracted));
        float ribs=.72+.28*saturate(dot(normal,nonPerturbedNormal));
        outgoingLight=vec3(3.3,.045,.014)*passGlass*ribs*(1.-pow(1.-incidence,5.));
        diffuseColor.a*=brake;
        #include <opaque_fragment>
      `)
      return
    }
    reflect?.(shader)
    if(kind==='rear')shader.uniforms.rearLenses={value:new T.Vector4(.7555,.8185,-.5303,.819)}
    shader.vertexShader='varying vec3 lamp;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlamp=position;')
    const glow=kind==='front'?`
      float r=length(vec2(abs(lamp.x)-.544,lamp.y-.928));
      totalEmissiveRadiance+=vec3(6.7,4.37,2.07)*(1.-smoothstep(.072,.084,r))*(.67+.47*abs(normal.z));
    `:`
      // The GLB atlas puts red on the two outer lenses. The inner pair
      // are amber indicators and the single clear lens is on the left.
      float stopRadius=length(vec2(abs(lamp.x),lamp.y)-rearLenses.xy);
      float backRadius=length(lamp.xy-rearLenses.zw);
      float stopLens=1.-smoothstep(.032,.049,stopRadius);
      float backLens=1.-smoothstep(.032,.049,backRadius);
      // Modulate the bulb through the ribbed normal map. The idle glow
      // leaves the reflector visible through the supplied red atlas.
      float facing=abs(dot(normal,normalize(vViewPosition)));
      float lensRibs=.71+.38*facing*facing;
      float running=.155+.137*(1.-smoothstep(.010,.042,stopRadius));
      totalEmissiveRadiance+=vec3(1.,.022,.008)*(running+brake*3.1)*stopLens*lensRibs;
      totalEmissiveRadiance+=vec3(2.2,1.92,1.55)*reverse*backLens;
    `
    shader.fragmentShader='varying vec3 lamp;uniform float brake,reverse;uniform vec4 rearLenses;\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+glow)
  }
  return m
}

// Dust catches the light on the exposed edges of the frame. The spare
// cover is sheltered against the rear door and underneath the carrier.
function lowerTrim(m,spare,sand){
  m.ior=1.5
  m.specularIntensity=spare?.89:.83
  if(spare)m.roughness=.51
  const reflect=trimReflection(m,spare?.74:.58)
  const scan=sand?.value??sand
  m.customProgramCacheKey=()=>spare?'defender-cover-'+(scan?.isDataArrayTexture?'array':scan?'scan':'dry'):'defender-frame'
  m.onBeforeCompile=shader=>{
    reflect(shader)
    const varying='varying vec3 trimLight;\n'+(spare?'varying vec2 coverXY;\n':'')
    const field=spare?`
      coverXY=position.xy-vec2(.0834,1.1655);
      float lower=1.-smoothstep(.79,1.18,position.y);
      float behind=1.-smoothstep(1.85,2.035,position.z);
      trimLight=vec3(.012+.063*lower,(1.-.32*behind)*(1.-.33*lower),position.z);
    `:`
      float road=1.-smoothstep(.49,.79,position.y);
      float edge=max(smoothstep(.37,.80,abs(position.x)),smoothstep(1.35,1.8,abs(position.z)));
      // Only the flat rear crossmember sits here. The front bumper,
      // suspension, hitch and door hardware share this satin material.
      float frameFace=smoothstep(1.815,1.835,position.z)*(1.-smoothstep(.75,.80,position.y))
                     *smoothstep(.40,.91,normal.z);
      trimLight=vec3(road*(.083+.056*edge+.025*max(normal.y,0.)),
                     1.-road*(.32-.17*edge),frameFace*(.044-.014*road));
    `
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+field)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // Plain black canvas in place of the printed and embossed oval.
      // Extend through both edges of the ink, then blend into the original lip.
      ${spare?`float coverRadius=length(coverXY);
      float plain=(1.-smoothstep(.175,.194,coverRadius))*smoothstep(2.075,2.11,trimLight.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.012,.013),plain);
      float canvas=(1.-smoothstep(.022,.036,diffuseColor.g))*smoothstep(2.075,2.117,trimLight.z);
      float residue=.040*canvas*(1.-smoothstep(.012,.075,trimLight.x));
      float surround=canvas*smoothstep(.174,.195,coverRadius);
      float seam=surround*(1.-smoothstep(.002,.022,abs(coverRadius-.198)));
      vec2 coverUV=(coverXY+(trimLight.z-2.)*vec2(.78,-.47))*.194+.42;
      vec3 sediment=${scan?.isDataArrayTexture?'texture(coverSand,vec3(coverUV,2.),1.15).rgb':
                       scan?'texture2D(coverSand,coverUV,1.15).rgb':'vec3(.505,.498,.488)'};
      float patina=clamp(8.*(sediment.b-.488),-.72,.72);
      residue+=plain*.013*patina;
      residue+=surround*(.019+.034*patina)+seam*.043*(.5-2.*coverXY.y);
      // Follow the real retaining band between its turned edges.
      float band=(1.-smoothstep(2.045,2.072,trimLight.z))*smoothstep(.084,.163,diffuseColor.g);
      float lip=band*(1.-smoothstep(.004,.023,min(trimLight.z-1.8733,2.0639-trimLight.z)));
      residue+=band*(.046+.052*patina)+.075*lip;`:
      'float residue=trimLight.z;'}
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.198,.143,.101),trimLight.x+residue);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor+=1.35*trimLight.x;
    `).replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      reflectedLight.indirectDiffuse*=trimLight.y;
      reflectedLight.indirectSpecular*=computeSpecularOcclusion(
        saturate(dot(geometryNormal,geometryViewDir)),trimLight.y,material.roughness);
    `)
    if(spare){
      if(scan){
        shader.uniforms.coverSand={value:scan}
        shader.fragmentShader=(scan.isDataArrayTexture?'uniform highp sampler2DArray coverSand;\n':
          'uniform sampler2D coverSand;\n')+shader.fragmentShader
      }
      shader.fragmentShader='uniform mat3 normalMatrix;\n'+shader.fragmentShader
        .replace('#include <metalnessmap_fragment>',`
          #include <metalnessmap_fragment>
          metalnessFactor=.54*band*(1.-residue);
          roughnessFactor+=band*(-.145+.078*patina)+.052*lip+.055*patina*surround;
        `).replace('#include <normal_fragment_maps>',`
          vec3 fabricNormal=normal;
          #include <normal_fragment_maps>
          normal=normalize(mix(normal,fabricNormal,plain));
          // The band normal map is almost constant outside the clasp.
          // A soft edge roll catches the sky as the camera orbits.
          vec2 grit=(sediment.rg-vec2(.505,.498))*(.26*band+.12*surround);
          vec3 bump=normalMatrix*vec3(grit,dot(grit,vec2(.78,-.47))
                        +.13*lip*sign(trimLight.z-1.9686));
          normal=normalize(normal+bump-normal*dot(normal,bump));
        `).replace('#include <aomap_fragment>',`
          #include <aomap_fragment>
          reflectedLight.indirectDiffuse*=1.-.17*seam;
        `)
    }
  }
}

// Looking through the 14 mm slot between the sill and rear door on the
// supplied shell sees right through to the front of the vehicle. Slip a
// folded return behind the two existing edges, keeping a narrow reveal.
function rearSill(paint){
  const profile=[[.751,1.823],[.755,1.826],[.762,1.826],[.765,1.819],[.771,1.819]]
  const g=new T.BufferGeometry(),points=[],triangles=[]
  for(const [y,z] of profile){
    const i=points.length/3
    points.push(-.465,y,z,.465,y,z)
    if(i)triangles.push(i-2,i-1,i,i,i-1,i+1)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(triangles)
  g.computeVertexNormals()
  const sill=new T.Mesh(g,paint)
  sill.name='Rear sill return'
  sill.receiveShadow=true
  return sill
}

// Use the same moving landscape capture as the glass and paint. A mip
// footprint approximates the broad brushed-alloy lobe on the rim. The
// existing prefiltered HDR still supplies the low-frequency component.
function reflectedMetal(m,wheel) {
  const probe=m.userData.probe={value:null}
  m.metalness=wheel?.89:1
  m.roughness=wheel?.37:.066
  if(!wheel)m.color.setScalar(.82)
  m.customProgramCacheKey=()=>wheel?'cast-alloy':'side-mirror'
  m.onBeforeCompile=shader=>{
    shader.uniforms.surroundings=probe
    shader.fragmentShader=probeSafety+'uniform samplerCube surroundings;\n'+shader.fragmentShader
    if(wheel)wheel.alloy(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`
      #include <lights_fragment_maps>
      #ifdef RE_IndirectSpecular
        vec3 localRay=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
        float mip=clamp(log2(96.*material.roughness*material.roughness),0.,6.);
        vec3 field=textureLod(surroundings,localRay,mip).rgb;
        radiance=mix(radiance,probeOr(field,radiance),${wheel?'.56':'1.'});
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
function tyreSupport(root,hubs,heightAt,seat) {
  const point=new T.Vector3(),other=new T.Vector3(),pose=new T.Matrix4(),stone=new T.Matrix4()
  const inverse=hubs.map(()=>new T.Matrix4()),travel=[0,0,0,0]
  const bed=new Float64Array(9)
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
      let k=0
      for(const sample of tread){
        point.copy(sample).applyMatrix4(pose)
        const rise=heightAt(point.x,point.z)-point.y-sink[i]
        // Estimate the plane under the footprint using the existing nine
        // centre probes. Their offsets follow the rounded tread, so remove
        // that arc before comparing them with the seated hub.
        if(Math.abs(sample.z)<=.09)bed[k++]=offsets[i]+rise*pose.elements[5]+sample.y+radius
        // Leave walls above the axle to the collision solver.
        if(rise<radius)lift=Math.max(lift,rise)
      }
      // Project the vertical terrain error onto the local suspension axis.
      travel[i]=offsets[i]+(Number.isFinite(lift)?lift*pose.elements[5]:0)
      // Fit a small contact plane in the steered hub frame. Bias it to
      // the high side so the casing cannot flatten through raised ground.
      const dx=(bed[7]-bed[1])/.22,dz=(bed[5]-bed[3])/.18
      let low=Infinity,high=-Infinity
      for(let j=0;j<9;j++){
        const height=bed[j]-.11*(Math.floor(j/3)-1)*dx-.09*(j%3-1)*dz
        low=Math.min(low,height)
        high=Math.max(high,height)
      }
      if(Number.isFinite(high-low))seat[i].set(dx,dz,high,1-T.MathUtils.smoothstep(high-low,.002,.012))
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
      // An isolated stone, a ledge or a hanging wheel cannot support a
      // flat patch. Fade the casing flex without changing physical travel.
      const loaded=T.MathUtils.smoothstep(travel[i],-droop,-.065)
      const patch=seat[i]
      patch.z-=travel[i]
      patch.w*=loaded*(1-T.MathUtils.smoothstep(Math.abs(patch.z),.010,.032))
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
  const wheelLight=wheelLighting(root)
  root.name='1997 Land Rover Defender 90'
  const brake={value:0}, reverse={value:0}
  const windows=tintedGlass()
  const bonnetColor=new T.Color(paints.Green)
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
      if(m.name==='Roof_Color')finishRoof(m,scan)
      if(m.name.startsWith('RAM_1500TRX'))wheelLight.rubber(m)
      if(m.name==='wheelWheel_Customisable_A_Mat1')reflectedMetal(m,wheelLight)
      if(m.name==='DefenderMirror_Mat1')reflectedMetal(m)
      if(m.name==='MetalDiamond_Y_Mat1')wingPlate(m,bonnetColor)
      if(m.name==='PlasticRoughBlack_Y_Mat1'||m.name==='PlasticSmoothBlack_Mat1')
        blackPlastic(m,m.name==='PlasticRoughBlack_Y_Mat1')
      else if(m.name==='Rubber_Y_Mat1'){
        // The original seal shared metallic tuning with the trim. A rough
        // dielectric picks up a soft highlight on the rounded rubber lip.
        m.metalness=0
        m.ior=1.49
        m.roughness=.57
        m.specularIntensity=.73
      }
      else if(/Rubber|Plastic|TyreCover/.test(m.name)){m.metalness=0;m.roughness=.68}
      if(m.name==='PaintSatinBlack_Y_Mat1'){m.metalness=0;m.roughness=.46;lowerTrim(m,false)}
      if(m.name==='TyreCover_Y_Mat1')lowerTrim(m,true,scan)
      if(m.name==='Taillights_Mat1'){m.roughness=.36;m.color.multiplyScalar(.58)}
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
    // The atlas also contains the locks and bumper hardware. Only these
    // source meshes carry the grille, rear and front-wing emblems.
    if(id===142||id===150||id===161)mesh.visible=false
    // The supplied Trunk_Z backing and visible Trunk_XY carrier overlap
    // to within 0.1 mm across the rear door. Bias just the opaque backing
    // draw so the shared paint and trim on the rest of the car stay intact.
    if(id>=61&&id<=67&&!m.transparent){
      mesh.onBeforeRender=()=>{
        m.polygonOffset=true
        m.polygonOffsetFactor=.5
        m.polygonOffsetUnits=4
      }
      mesh.onAfterRender=()=>{
        m.polygonOffset=false
        m.polygonOffsetFactor=m.polygonOffsetUnits=0
      }
    }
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
      if(id===144)root.add(rearSill(m))
      root.add(mesh)
    }
  })
  if(triangles!==125008||hubs.some(w=>w.spin.children.length!==2)||springs.length!==4)
    throw Error('The supplied 1997 Defender did not match its suspension rig.')
  beams(root)
  const support=tyreSupport(root,hubs,heightAt,wheelLight.seat)
  function update({dt,speed,wheelSpeed=speed,wheelTravel=dt*wheelSpeed,steer,offsets,brake:pressure,sink,airborne,bodyRotation}){
    wheelLight.update()
    brake.value=pressure
    reverse.value=speed<-.15&&wheelSpeed<0?1:0
    const tangent=Math.tan(steer)
    hubs.forEach(({hub,spin},i)=>{
      const forward=1-tangent*hub.position.x/axle
      const lateral=i<2?tangent:0
      hub.position.y=radius+offsets[i]
      hub.rotation.y=-Math.atan2(lateral,forward)
      spin.rotation.x=(spin.rotation.x-wheelTravel/radius*Math.hypot(forward,lateral))%(2*Math.PI)
    })
    for(const patch of wheelLight.seat)patch.set(0,0,0,0)
    const travel=heightAt&&sink&&!airborne&&!bodyRotation?support(offsets,sink):offsets
    for(const spring of springs)spring(travel)
  }
  function setPaint(name){
    const finish=validPaint(name)
    bonnetColor.setHex(paints[finish])
    for(const m of prepared)if(m.name==='BodyColour_Mat1'){
      m.color.copy(bonnetColor)
      // A light aluminium-flake base sits under the same clear varnish.
      m.metalness=finish==='Silver'?.33:0
      m.roughness=finish==='Silver'?.34:.295
    }
  }
  return {root,update,setPaint}
}
