import {ShaderChunk} from 'three'
import stone from './bedrock.glsl?raw'

// The photograph and DEM meet at a ragged edge. Transfer the larger changes
// in color first, carry the smaller cracks across the overlap, then fade
// coverage. The support in the depth grid and the physical collision surface
// are deliberately independent of the lighting.
export function foldMaterial(fields){
  return shader=>{
    shader.uniforms.rockFields=fields
    shader.vertexShader='varying vec3 vStone;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vStone=modelMatrix[3].xyz-vec3(32768.,128.,-2048.)+mat3(modelMatrix)*position;
      `)
    shader.fragmentShader=stone+'\nuniform highp sampler2DArray rockFields;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // Keep the sun-bleached outer cliff in the shared rock material.
        // Fade across a swath with an irregular outline, well above the
        // surveyed contact of the vehicle and the photographed arch.
        float fringe=vMapUv.x+.018*warpRock(vStone.zy*.9).x;
        float margin=smoothstep(.746,.903,fringe)*smoothstep(.13,.38,vMapUv.y);
        // Confidence selects the stone finish. The returning shoulder
        // occludes the hillside all the way to the buried intersection.
        diffuseColor.a=opacity*step(.065,vColor.a);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 rockN=inverseTransformDirection(normal,viewMatrix);
        vec3 W=vec3(.255,.62,.125);
        // Separate high-frequency grain, local bedding and the broad
        // photographic illumination. Mips 5 and 8 span roughly 20 cm and
        // 1.6 m. The original exposure clips the midday sun on the upper lip.
        vec3 local=textureLod(map,vMapUv,5.).rgb;
        vec3 wide=textureLod(map,vMapUv,8.).rgb;
        float broad=max(.04,dot(W,wide));
        float middle=max(.03,dot(W,local));
        float lum=max(.006,dot(W,diffuseColor.rgb));
        float micro=clamp(lum/middle,.11,2.15);
        float relief=clamp(middle/broad,.24,1.67);
        float daylight=smoothstep(.28,.58,middle);
        float contact=smoothstep(.50,.90,vColor.a)*(1.-margin);
        float grain=pow(micro,.94)*pow(relief,.86-.57*daylight);
        float tone=pow(clamp(broad/.245,.55,1.25),.45)*(1.-.13*daylight);
        vec3 ratio=diffuseColor.rgb/lum;
        vec3 chroma=mix(vec3(1.25,.972,.718),ratio,.54);
        chroma=mix(chroma,vec3(1.184,.984,.781),daylight*.69);
        vec3 albedo=chroma*grain*tone*.281;
        // The surrounding procedural field is sampled at the same world
        // coordinates as the terrain. Avoid fading the photographed arch.
        float blend=1.-smoothstep(.21,.82,contact+.31*warpRock(vStone.zy*2.4).y);
        vec4 uvStone=shelfUV(vStone);
        float axis=smoothstep(.22,.78,abs(rockN.z));
        float level=clamp(log2(max(1.,length(vViewPosition)*.24)),0.,6.);
        float ledge=bench(rockFields,uvStone,axis,shelfWeights(vStone),level);
        vec3 exterior=vec3(.331,.297,.256)*(1.+vec3(.06,.002,-.052)*nearFold(vStone));
        float shade=clamp(1.+1.27*ledge,.39,1.61);
        diffuseColor.rgb=mix(albedo,exterior*shade*pow(micro,.16),blend);
      `)
      // Only this west wall faces away from the low sun. Headlights and
      // skylight remain active under the overhang.
      .replace('#include <lights_fragment_begin>',ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=.018;'
      ))
      .replace('#include <lights_fragment_maps>','')
      .replace('#include <opaque_fragment>',`
        float sky=dot(rockN,normalize(vec3(.31,.83,.43)));
        vec3 bounced=rockBounce(rockN,1.,outgoingLight,diffuseColor.rgb);
        outgoingLight=bounced*mix(.88,.98+.135*sky,contact);
        #include <opaque_fragment>
      `)
  }
}
