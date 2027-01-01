import {parallaxGLSL,reflectionUniforms} from './reflection.js'

// BodyColour_Mat1 is the supplied physical material with KHR_materials_specular.
// Keep its specular tint and strength beneath a clear dielectric top layer.
export function finishPaint(material, gravellySand) {
  material.color.set(0x456554)
  // Solid enamel over metal. The pigment is opaque and the clear film
  // supplies the narrow, neutral reflection above its broader highlight.
  material.metalness=0
  material.roughness=.32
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
      ${scan?'#define PAINT_SCAN':''}
      #ifdef PAINT_SCAN
        ${packed?`uniform highp sampler2DArray paintDetail;
        vec3 sandGrain(vec2 uv,float bias){return texture(paintDetail,vec3(uv,2.),bias).rgb;}`:
        `uniform sampler2D paintDetail;
        vec3 sandGrain(vec2 uv,float bias){return texture2D(paintDetail,uv,bias).rgb;}`}
        uniform mat3 normalMatrix;
      #endif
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
          float broad=sandGrain(uvFilm*.046+.42,2.1).b;
          variation=clamp(8.*(broad-.488)+3.2*(grain.b-.488),-1.,1.);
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
          vec2 peel=(grain.rg-vec2(.505,.498))*.052;
          vec3 slope=normalMatrix*(axisU*peel.x+axisV*peel.y);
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
          // Four taps on the mip-filtered local cubemap
          // soften the clean reflection. Dust and curved edges progressively
          // defer to the scene's prefiltered HDR environment. Three applies
          // its BRDF and Fresnel to the result once, with direct sun separate.
          vec3 ray=inverseTransformDirection(
            reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
          float blur=material.clearcoatRoughness;
          float spread=min(.022,.42*blur*blur);
          vec3 dx=dFdx(ray),dy=dFdy(ray);
          vec3 direction=nearReflection(ray,vViewPosition);
          vec3 localSky=.25*(
            textureGrad(surroundings,direction+spread*vec3( 1., 1., 1.),dx,dy).rgb+
            textureGrad(surroundings,direction+spread*vec3(-1.,-1., 1.),dx,dy).rgb+
            textureGrad(surroundings,direction+spread*vec3(-1., 1.,-1.),dx,dy).rgb+
            textureGrad(surroundings,direction+spread*vec3( 1.,-1.,-1.),dx,dy).rgb);
          float localWeight=.90*(1.-smoothstep(.15,.33,blur));
          clearcoatRadiance=mix(clearcoatRadiance,localSky,localWeight);
        #endif
      `)
  }
  return material
}
