import {parallaxGLSL,reflectionUniforms,probeSafety} from './reflection.js'

// The material atlas holds normal XY in RG and relative brightness in B.
// Keep a single sampler for the two finishes and for the unpacked test scan.
function finishScan(scan){
  if(!scan)return ''
  return `
    #define PAINT_SCAN
    uniform mat3 normalMatrix;
    ${scan.isDataArrayTexture?`uniform highp sampler2DArray paintDetail;
    vec3 sandGrain(vec2 uv,float bias){return texture(paintDetail,vec3(uv,2.),bias).rgb;}`:
    `uniform sampler2D paintDetail;
    vec3 sandGrain(vec2 uv,float bias){return texture2D(paintDetail,uv,bias).rgb;}`}
  `
}

// The roof's warm white comes directly from the GLB. A single dielectric
// interface gives the satin moulding a broader highlight than the enamel.
export function finishRoof(material,gravellySand){
  const scan=gravellySand?.value??gravellySand
  material.metalness=0
  material.ior=1.48
  material.specularIntensity=.96
  material.roughness=.395
  const probe=material.userData.probe={value:null}
  material.customProgramCacheKey=()=>scan?.isDataArrayTexture?'roof-array':scan?'roof-scan':'roof'
  material.onBeforeCompile=shader=>{
    shader.uniforms.surroundings=probe
    if(scan)shader.uniforms.paintDetail={value:scan}
    const varying='varying vec4 roofPoint;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      roofPoint=vec4(position,max(0.,normal.y));
    `)
    shader.fragmentShader=varying+probeSafety+'uniform samplerCube surroundings;\n'+finishScan(scan)+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // In the supplied mesh both gutters rise about 9 mm per metre.
        // The side lights have rounded ends and follow a steeper line.
        vec3 roofP=roofPoint.xyz;
        float roofSide=smoothstep(.61,.69,abs(roofP.x));
        float lip=roofP.y-(1.791+.0094*roofP.z);
        float rim=roofSide*(1.-smoothstep(.006,.039,abs(lip-.016)));
        vec2 lightEdge=vec2(max(abs(roofP.z-1.12)-.36,0.),roofP.y-1.875-.018*roofP.z);
        float reveal=roofSide*(1.-smoothstep(.004,.031,abs(length(lightEdge)-.065)));
        float moulding=0.;
        #ifdef PAINT_SCAN
          vec2 roofUV=roofP.xz+roofP.y*vec2(.34,-.51);
          vec3 roofGrain=sandGrain(roofUV*.29+.17,.95);
          float film=sandGrain(roofUV*.051+.63,2.35).b;
          moulding=clamp((film-.488)*8.+(roofGrain.b-.488)*2.,-1.,1.);
        #endif
        float roofDust=(.016+.043*roofPoint.w+.069*rim+.025*reveal)*(1.+.63*moulding);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.262,.183,.119),roofDust);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor+=.034*moulding+.52*roofDust;
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        #ifdef PAINT_SCAN
          vec2 relief=(roofGrain.rg-vec2(.505,.498))*.066;
          vec3 grainNormal=normalMatrix*vec3(relief.x,dot(relief,vec2(.34,-.51)),relief.y);
          normal=normalize(normal+grainNormal-normal*dot(normal,grainNormal));
        #endif
      `)
      .replace('#include <lights_fragment_end>',`
        vec3 roofN=inverseTransformDirection(geometryNormal,viewMatrix);
        vec3 roofBounce=textureLod(surroundings,roofN,5.8).rgb;
        irradiance=mix(irradiance,PI*min(probeOr(roofBounce,irradiance/PI),vec3(.88)),.23);
        vec3 roofRay=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
        float roofMip=clamp(log2(96.*material.roughness*material.roughness),2.,6.);
        radiance=mix(radiance,probeOr(textureLod(surroundings,roofRay,roofMip).rgb,radiance),.54);
        #include <lights_fragment_end>
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        float roofAccess=1.-.19*rim-.14*reveal;
        reflectedLight.indirectDiffuse*=roofAccess;
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(
          saturate(dot(geometryNormal,geometryViewDir)),roofAccess,material.roughness);
      `)
  }
  return material
}

// BodyColour_Mat1 is the supplied physical material with KHR_materials_specular.
// Keep a weaker, broader lobe in the pigment under the varnish. Stacking
// two full dielectric reflections leaves a milky band on the door roll.
export function finishPaint(material, gravellySand) {
  material.color.set(0x456554)
  // Solid enamel over metal. The pigment is opaque and the clear film
  // supplies the narrow, neutral reflection above its broader highlight.
  material.metalness=0
  material.specularIntensity=.39
  material.roughness=.295
  material.clearcoat=.86
  material.clearcoatRoughness=.128
  const field=material.userData.reflectionField=reflectionUniforms()
  material.userData.probe=field.surroundings
  const scan=gravellySand?.value??gravellySand
  const packed=scan?.isDataArrayTexture
  material.customProgramCacheKey=()=>packed?'defender-enamel-array':scan?'defender-enamel-scan':'defender-enamel'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,field)
    if(scan)shader.uniforms.paintDetail={value:scan}
    shader.vertexShader='varying vec3 bodyPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nbodyPoint=position;')
    shader.fragmentShader=`
      varying vec3 bodyPoint;
      ${parallaxGLSL}
      ${finishScan(scan)}
    `+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // Coordinates are metres in the baked vehicle frame. Oblique planar
        // projection stays continuous over panel seams and around corners.
        float variation=0.;
        #ifdef PAINT_SCAN
          vec3 axisU=vec3(.64,0.,.768);
          vec3 axisV=vec3(-.384,.866,.32);
          vec2 uvCoat=vec2(dot(bodyPoint,axisU),dot(bodyPoint,axisV));
          vec2 uvFilm=vec2(bodyPoint.z-.72*bodyPoint.x,
                           bodyPoint.y*1.34-.21*bodyPoint.z+.28*bodyPoint.x);
          // The scan holds normal XY in RG and relative brightness in B.
          // Positive mip biases keep both layers filtered at chase distance.
          vec3 grain=sandGrain(uvCoat*.235,.85);
          vec3 film=sandGrain(uvFilm*.046+.42,2.1);
          variation=clamp(8.*(film.b-.488)+3.2*(grain.b-.488),-1.,1.);
        #endif
        float height=bodyPoint.y+.077*variation;
        float side=smoothstep(.54,.80,abs(bodyPoint.x));
        float radius=length(vec2(abs(bodyPoint.z)-1.189,height-.392));
        float arch=side*(1.-smoothstep(.68,.91,radius));
        float sill=(1.-smoothstep(.56,.91,height))*(.56+.44*side);
        float rear=smoothstep(1.60,1.79,bodyPoint.z)*(1.-smoothstep(.77,1.37,height));
        float dust=clamp((.012+.34*sill+.23*arch+.084*rear)*(1.+.56*variation),0.,.64);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.262,.183,.119),dust);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor+.018*variation,.87,dust);
      `)
      .replace('#include <clearcoat_normal_fragment_maps>',`
        #include <clearcoat_normal_fragment_maps>
        #if defined(USE_CLEARCOAT) && defined(PAINT_SCAN)
          // Only perturb the varnish. Project the scan's slight slope into
          // the tangent plane of the actual panel, keeping its normals intact.
          vec2 peel=(grain.rg-vec2(.505,.498))*.046;
          // Broader variation in the film bends reflected lines slightly.
          // Project through the same two axes used by uvFilm above.
          vec2 wave=(film.rg-vec2(.505,.498))*.029;
          vec3 ripple=vec3(-.72*wave.x+.28*wave.y,1.34*wave.y,wave.x-.21*wave.y);
          vec3 slope=normalMatrix*(axisU*peel.x+axisV*peel.y+ripple);
          slope-=clearcoatNormal*dot(slope,clearcoatNormal);
          clearcoatNormal=normalize(clearcoatNormal+slope*(1.-dust));
        #endif
      `)
      .replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat*=1.-smoothstep(.02,.59,dust);
          // The same filtered film variation affects highlight width without
          // adding high-frequency sparkle or tinting the reflected sky.
          float filmRoughness=clamp(material.clearcoatRoughness+.013*variation,.10,1.);
          material.clearcoatRoughness=mix(filmRoughness,.73,dust);
        #endif
      `)
      .replace('#include <lights_fragment_maps>',`
        #include <lights_fragment_maps>
        #if defined(USE_CLEARCOAT) && defined(RE_IndirectSpecular)
          // The steep shoulder already selects a broad cubemap footprint
          // via textureGrad. Keep Three's curvature term in its BRDF but
          // do not count it again when choosing the local sky vs PMREM.
          // Dust and very thin edges still defer to the filtered panorama.
          vec3 ray=inverseTransformDirection(
            reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
          float blur=max(.10,material.clearcoatRoughness-min(.18,geometryRoughness)*(1.-dust));
          float spread=min(.022,.42*blur*blur);
          vec3 dx=dFdx(ray),dy=dFdy(ray);
          vec3 direction=nearReflection(ray,vViewPosition);
          vec3 coatShift=direction-ray;
          vec3 localSky=.25*(
            textureGrad(surroundings,direction+spread*vec3( 1., 1., 1.),dx,dy).rgb+
            textureGrad(surroundings,direction+spread*vec3(-1.,-1., 1.),dx,dy).rgb+
            textureGrad(surroundings,direction+spread*vec3(-1., 1.,-1.),dx,dy).rgb+
            textureGrad(surroundings,direction+spread*vec3( 1.,-1.,-1.),dx,dy).rgb);
          float localWeight=.90*(1.-smoothstep(.15,.33,blur));
          clearcoatRadiance=mix(clearcoatRadiance,probeOr(localSky,clearcoatRadiance),localWeight);
        #endif
      `)
  }
  return material
}
