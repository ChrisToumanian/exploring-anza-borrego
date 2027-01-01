import {DataTexture,LinearFilter,LinearMipmapLinearFilter,Matrix3,Matrix4,RepeatWrapping,Vector4} from 'three'
import {droop,radius} from './drive.js'

// Tile sizes are powers of two so each interpolation includes its neighbours
// across the seam. Two dust scales and a pair of fine roughness samples fit
// in one shared, mipmapped texture. Nothing is updated while the tyres spin.
function tyreGrain(){
  const n=256,pixels=new Uint8Array(n*n*4)
  let state=48219
  const random=()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return state>>>24
  }
  const noise=(cols,rows)=>{
    const grid=Uint8Array.from({length:cols*rows},random)
    return (x,y)=>{
      const a=x*cols/n,b=y*rows/n
      const i=Math.floor(a),j=Math.floor(b)
      const k=(i+1)%cols,r=j*cols,s=((j+1)%rows)*cols
      const u=(a-i)**2*(3-2*(a-i)),v=(b-j)**2*(3-2*(b-j))
      return (1-v)*((1-u)*grid[r+i]+u*grid[r+k])+v*((1-u)*grid[s+i]+u*grid[s+k])
    }
  }
  const smear=noise(4,8),patch=noise(16,16),speck=noise(32,64)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=(j*n+i)*4
    pixels[k]=Math.round(.72*smear(i,j)+.28*patch(i,j))
    pixels[k+1]=Math.round(.71*speck(i,j)+.29*random())
    pixels[k+2]=random()
    pixels[k+3]=random()
  }
  const texture=new DataTexture(pixels,n,n)
  texture.wrapS=texture.wrapT=RepeatWrapping
  texture.generateMipmaps=true
  texture.minFilter=LinearMipmapLinearFilter
  texture.magFilter=LinearFilter
  texture.anisotropy=4
  texture.needsUpdate=true
  return texture
}

// Stay in the actual wheel frame, before steering and rotation. The atlas
// has many overlapping lug UVs. Use those for the original rubber and
// embossing, and unwrap only the dust around the full tyre circumference.
const treadVaryings=`
  varying vec4 tyrePosition;
  varying vec4 tyreArc;
`
// The rolling radius already fixes the lowest point. Set the adjacent
// tread blocks down onto that plane instead of lowering the hub. Work
// in the wheel frame so the lugs rotate through the patch under steer.
const flexVertex=`
  int corner=int(step(0.,hub.x)+2.*step(0.,hub.z));
  vec4 plane=tyreSeat[corner];
  float support=plane.w;
  float strain=clamp(1.+2.2*(hub.y-${radius}),.68,1.28);
  vec3 upAxis=vec3(0.,1.,0.)*axleFrame*mat3(modelMatrix);
  float r=wheelProfile.y;
  vec3 outward=vec3(0.,position.yz/max(.01,r));
  vec3 rearAxis=vec3(0.,-upAxis.z,upAxis.y);
  vec3 bedAxis=normalize(upAxis-plane.y*rearAxis);
  float floorHeight=plane.z+plane.x*position.x+plane.y*dot(position,rearAxis);
  float arcHeight=max(0.,dot(position,bedAxis)+r);
  float patchWeight=support*(1.-smoothstep(.0055*strain,.024*strain,arcHeight));
  float shoulder=.0019+.0015*smoothstep(.065,.115,abs(position.x));
  float drop=patchWeight*smoothstep(.268,.362,r)*min(arcHeight+shoulder,max(0.,h+${radius}-floorHeight));

  // The cheek is widest at 293 mm radius, between the rigid bead and
  // the shoulder. Apply its slope to the lighting normal as it flexes.
  float q=clamp((r-.293)/.076,-1.,1.);
  float flex=.0054*strain*support*(1.-smoothstep(.004,.065,arcHeight));
  float swell=flex*(1.-q*q)*(1.-q*q);
  vec3 tyreShift=vec3(sign(position.x)*swell,0.,0.)-upAxis*drop;
  float slope=4.*q*(1.-q*q)*flex/.076;
  float flatPad=patchWeight*smoothstep(.381,.389,r)*smoothstep(.63,.94,dot(normal,outward));
  objectNormal=normalize(objectNormal+slope*abs(objectNormal.x)*outward-flatPad*(outward+bedAxis));
  #ifdef USE_TANGENT
    objectTangent-=objectNormal*dot(objectNormal,objectTangent);
  #endif
  wheelProfile.w=loaded*(1.-smoothstep(.004,.098,h+${radius}-drop));
`
const treadVertex=`
  transformed+=tyreShift;
  vec2 radial=normalize(position.yz);
  float pattern=.37*step(0.,hub.x)+.63*step(0.,hub.z);
  tyrePosition=vec4(position.yz,pattern,sign(hub.x));
  tyreArc=vec4(normalMatrix*vec3(0.,radial.y,-radial.x),dot(normal.yz,radial));
`
const treadHelpers=`
  uniform sampler2D rubberGrain;
  // Coverage and cross-sectional slope of a moulded circumferential rib.
  vec2 sidewallRib(float d,float radius,float footprint){
    float width=max(radius,.68*footprint);
    float q=d/width;
    float fade=radius/width*(1.-smoothstep(.06,1.,abs(q)));
    return vec2(fade,q*fade);
  }
`
const treadColour=`
  // The supplied COLOR_0 stores cavity depth in RGB and zero alpha.
  // The GLB base colour and embossed normal maps stay in their original UVs.
  float relief=1.;
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
    relief=vColor.r;
  #endif
  float outside=smoothstep(-.13,.11,wheelProfile.x);
  vec2 ring=tyrePosition.xy;
  float r=length(ring);
  float axial=wheelProfile.x;
  float flank=smoothstep(.09,.131,abs(axial));
  float across=axial+sign(axial)*flank*max(0.,.382-r);
  float phase=atan(ring.x,ring.y)*.159154943;
  // Differentiate the continuous circle instead of the wrapped angle at pi.
  vec2 da=vec2(ring.y,-ring.x)*(.159154943/max(.01,dot(ring,ring)));
  vec2 dx=vec2(dot(da,dFdx(ring)),dFdx(across));
  vec2 dy=vec2(dot(da,dFdy(ring)),dFdy(across));
  vec2 seed=tyrePosition.z*vec2(.71,.47);
  vec2 coords=vec2(phase,across);
  vec2 broad=vec2(2.,1.9),fine=vec2(11.,5.5);
  vec4 film=textureGrad(rubberGrain,coords*broad+seed,dx*broad,dy*broad);
  vec4 grit=textureGrad(rubberGrain,coords*fine-seed,dx*fine,dy*fine);
  float powder=smoothstep(.22,.77,dot(vec3(film.rg,grit.r),vec3(.51,.31,.18)));
  float grain=grit.g-.5;

  // The four supplied tyres measure 300 mm across. The shoulder curves
  // down about 3 mm before the last lug. Distinguish scrubbed lug faces
  // from the lower channels even when they share the same texel.
  float shoulder=smoothstep(.296,.358,r);
  float belt=smoothstep(.358,.382,r);
  float crown=r+.0032*smoothstep(.071,.116,abs(axial));
  float pad=smoothstep(.3854,.3892,crown)*smoothstep(.57,.93,tyreArc.w);
  float recess=belt*(1.-pad);
  float sidewall=(1.-shoulder)*outside;
  // The inward cheek has a nearly uniform 0.21 baked shadow even as
  // the tyre rotates into the light reflected by the wash. Keep half
  // its optical density below the axle, clear of the contact patch.
  // The rounded inner shoulder still faces open ground at 354 mm.
  // Fade into the lug roots instead of leaving a dark ring below them.
  float washSide=(1.-smoothstep(-.130,-.085,axial))*(1.-smoothstep(.354,.384,r))
                *(1.-wheelProfile.z)*(1.-wheelProfile.w);
  diffuseColor.rgb*=mix(1.,inversesqrt(max(.16,relief)),washSide);
  float footprint=fwidth(r);
  vec2 rib=sidewall*(sidewallRib(r-.240,.0021,footprint)
           +.62*sidewallRib(r-.249,.0015,footprint)
           +.82*sidewallRib(r-.306,.0022,footprint));
  // Retain the contrast of the darker, raised lettering in the colour map.
  float embossed=sidewall*(1.-smoothstep(.009,.017,diffuseColor.r));
  // The baked cavity mask already grades from about .29 on the inward
  // tread blocks to .70 outboard. Dirt reaches the raised blocks from
  // below across their full width, even on the sheltered half of a tyre.
  float access=mix(outside,1.,.80*pad);
  // The outboard ends of the lugs turn down at 110–125 mm from
  // the hub plane. Catch a little dust on those rolled edges without
  // treating the steep walls between the blocks as road contact.
  float rolled=smoothstep(.107,.118,axial)*smoothstep(.370,.382,r)
               *smoothstep(.44,.74,tyreArc.w);
  float pickup=max(pad,.42*rolled);
  float coating=mix(.038+.110*powder,.080+.189*powder,shoulder);
  coating=mix(coating,mix(.030+.040*powder,.145+.255*powder,pickup),belt);
  // Sky access falls across the tread but its dusty contact width
  // does not. Retain the original cavity shading below the deposit.
  float retention=mix(.43+.57*relief,.80+.20*relief,.52*pickup);
  float deposit=coating*retention*(.67+.33*access);
  deposit*=max(.1,1.-.73*embossed-.29*rib.x+.57*grain);
  diffuseColor.rgb*=.93+.18*grain+.08*rib.x;
  vec3 earth=mix(vec3(.18,.123,.087),vec3(.25,.173,.115),film.g);
  diffuseColor.rgb=mix(diffuseColor.rgb,earth,deposit);
`
const treadNormal=`
  // Project onto the tangent plane after the atlas normal has been applied.
  // The radial direction becomes axial across the tread and turns inward
  // over the sidewall. This keeps the rib highlights attached to the rim.
  vec3 arc=tyreArc.xyz-normal*dot(normal,tyreArc.xyz);
  arc*=inversesqrt(max(.001,dot(arc,arc)));
  vec3 lateral=cross(arc,normal);
  vec2 tooth=(film.ba-.5)*.083+(grit.ba-.5)*.145;
  tooth.y-=.53*rib.y*tyrePosition.w;
  normal=normalize(normal+arc*tooth.x+lateral*tooth.y);
`

// These materials are shared by all four wheels. Local X follows the axle
// even as the wheel spins. The hub's position in the body frame tells us
// which end faces the road outside and how far the spring has extended.
export function wheelLighting(root){
  const frame={value:new Matrix3()},origin={value:root.position}
  const seat=Array.from({length:4},()=>new Vector4(0,0,0,0))
  const rotation=new Matrix4()
  function update(){
    frame.value.setFromMatrix4(rotation.makeRotationFromQuaternion(root.quaternion)).transpose()
  }
  function prepare(shader){
    shader.uniforms.axleFrame=frame
    shader.uniforms.axleOrigin=origin
    const varying='varying vec4 wheelProfile;\n'
    shader.vertexShader=varying+'uniform mat3 axleFrame; uniform vec3 axleOrigin;\n'+
      shader.vertexShader.replace('#include <beginnormal_vertex>',`
        vec3 hub=axleFrame*(modelMatrix[3].xyz-axleOrigin);
        float h=(axleFrame*(mat3(modelMatrix)*position)).y;
        float well=smoothstep(.37,.75,hub.y+h);
        float loaded=smoothstep(${radius-droop},${radius-droop+.035},hub.y);
        float foot=loaded*(1.-smoothstep(.004,.098,h+${radius}));
        wheelProfile=vec4(position.x*sign(hub.x),length(position.yz),well,foot);
        #include <beginnormal_vertex>
      `)
    shader.fragmentShader=varying+shader.fragmentShader
  }

  function rubber(m){
    const grain=tyreGrain()
    m.roughness=.67
    m.metalness=0
    m.specularIntensity=.76
    if(m.map)m.map.anisotropy=4
    if(m.normalMap)m.normalMap.anisotropy=4
    m.customProgramCacheKey=()=> 'defender-rubber-dust'
    m.onBeforeCompile=shader=>{
      prepare(shader)
      shader.uniforms.rubberGrain={value:grain}
      shader.uniforms.tyreSeat={value:seat}
      shader.vertexShader=treadVaryings+'uniform vec4 tyreSeat[4];\n'+shader.vertexShader
        .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+flexVertex)
        .replace('#include <morphtarget_vertex>',treadVertex+'\n#include <morphtarget_vertex>')
      shader.fragmentShader=treadVaryings+treadHelpers+shader.fragmentShader
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',treadColour)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+treadNormal)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.63*deposit+.12*recess-.094*pad
                            +.072*grain-.05*rib.x,.52,.96);
      `).replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        // Preserve well, channel and contact shadows. Applying the full
        // lateral falloff twice turns even the exposed lug faces black.
        // At 10–24 cm the inner cheek still sees about half a hemisphere
        // of ground. Avoid occluding that return again with the axle mask.
        access=mix(access,1.,washSide);
        float rubberAO=mix(.46,1.,relief)*mix(.58,1.,access)*(1.-.22*recess);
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
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // On the supplied casting, the dish is about 50 mm behind the
        // rolled bead lip. Brake dust stays in the dish and bolt recesses.
        float face=smoothstep(.042,.080,wheelProfile.x);
        float ring=wheelProfile.y;
        float lip=face*smoothstep(.203,.216,ring);
        float dish=face*(1.-smoothstep(.082,.121,wheelProfile.x))
                         *smoothstep(.130,.168,ring)*(1.-smoothstep(.183,.200,ring));
        float bolt=face*(1.-smoothstep(.128,.136,wheelProfile.x))*(1.-smoothstep(.087,.099,ring));
        float oxide=.145*dish+.095*bolt;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.112,.076,.053),oxide);
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor*=1.-oxide;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        // The axle-facing lip at -14 cm sits beneath the vehicle. Only
        // the spokes and outer rim at +11 to +14 cm see the open sky.
        float rimExposure=mix(.15,1.,smoothstep(-.035,.113,wheelProfile.x));
        rimExposure*=1.-mix(.42,.18,rimExposure)*wheelProfile.z;
        rimExposure*=1.-.20*dish-.19*bolt;
        roughnessFactor+=(1.-rimExposure)*.29+.61*oxide-.052*lip;
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=rimExposure;
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(
          saturate(dot(geometryNormal,geometryViewDir)),rimExposure,material.roughness);
      `)
  }
  return {update,rubber,alloy,seat}
}
