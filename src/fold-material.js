import {ShaderChunk} from 'three'
import stone from './bedrock.glsl?raw'
import strata from './strata.glsl?raw'
import clasts from './clasts.glsl?raw'

// The photograph and DEM meet at a ragged edge. Transfer the larger changes
// in color first, carry the smaller cracks across the overlap, then fade
// coverage. The support in the depth grid and the physical collision surface
// are deliberately independent of the lighting.
export function foldMaterial(fields,omitPhoto=false){
  return shader=>{
    shader.uniforms.rockFields=fields
    shader.uniforms.foldPhoto={value:omitPhoto?0:1}
    shader.vertexShader='varying vec3 vStone;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vStone=modelMatrix[3].xyz-vec3(32768.,128.,-2048.)+mat3(modelMatrix)*position;
      `)
    shader.fragmentShader=stone+strata+clasts+`
      uniform float foldPhoto;
      // Cross joints follow the tangent to the fold. Each compressed
      // layer has its own offset and rake. Both sides recess to the
      // same channel where a fracture crosses the edge of a bed.
      vec3 foldJoint(float arc,float rise,vec3 chips,float width){
        float layer=rise*1.16+.51+.105*chips.z;
        float k=floor(layer);
        k-=float(layer<k+.187+.626*stoneHash(k+59.).x);
        vec3 a=stoneHash(k+59.),b=stoneHash(k+60.);
        float low=(layer-k-.187-.626*a.x)/1.16;
        float high=(k+1.187+.626*b.x-layer)/1.16;
        float edge=min(low,high);
        float along=(arc+(.76*a.y-.31)*rise+.16*chips.x)/(1.85+1.65*a.z)+18.*a.y;
        float j=floor(along),base=51.*k+71.;
        j-=float(along<j+.22+.56*stoneHash(j+base).y);
        vec3 left=stoneHash(j+base),right=stoneHash(j+1.+base);
        float u=along-j-.22-.56*left.y,v=j+1.22+.56*right.y-along;
        float joint=min(u,v)*(1.85+1.65*a.z);
        float w=min(.12,width);
        vec3 scar=warpRock(vec2(arc*.66,rise*1.41));
        float strength=smoothstep(-.18,.39,scar.x+.61*chips.y+.32*chips.z);
        float seam=(1.-smoothstep(.0,.031+.021*strength+w,edge))*(.12+.81*strength);
        float split=(1.-smoothstep(.0,.035+w,joint))*smoothstep(-.29,.22,scar.z+.93*chips.y);
        float cap=smoothstep(0.,.16+w,edge);
        float bevel=min(min(edge,joint),.61*edge+.57*joint-.04-.18*max(0.,scar.r));
        float corner=clamp(bevel/(.09+.13*left.b+w),0.,1.);
        float recess=seam+.86*cap*split;
        float plane=(.26*(a.z-.34)+.19*(left.r-.5)+.093*(u-v)*(left.b-.33));
        float lip=(1.-smoothstep(.01,.27,low))*strength;
        float under=(1.-smoothstep(.01,.23,high))*strength;
        float height=plane*corner-.037*recess+.075*(lip-under)*cap;
        float cavity=.49*recess+.36*under*smoothstep(.0,.045,edge)+.07*(1.-corner);
        return vec3(height,cavity,corner);
      }
    `+shader.fragmentShader
      .replace('#include <color_fragment>',`
        diffuseColor.rgb*=vColor.r;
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
        float contact=smoothstep(.50,.90,vColor.a)*(1.-margin)*foldPhoto;
        float grain=pow(micro,.94)*pow(relief,.86-.57*daylight);
        float tone=pow(clamp(broad/.245,.55,1.25),.45)*(1.-.13*daylight);
        vec3 ratio=diffuseColor.rgb/lum;
        vec3 chroma=mix(vec3(1.25,.972,.718),ratio,.54);
        chroma=mix(chroma,vec3(1.184,.984,.781),daylight*.69);
        vec3 albedo=chroma*grain*tone*.281;
        // The surrounding procedural field is sampled at the same world
        // coordinates as the terrain. Avoid fading the photographed arch.
        float blend=1.-smoothstep(.21,.82,contact+.31*warpRock(vStone.zy*2.4).y);
        // Use a local bedding coordinate over the arch. The sampled
        // shape is always the original reconstruction. Only the dip
        // of weathering on its surface follows this inferred curve.
        vec3 stonePos=vStone;
        vec3 offset=vStone-vec3(-195.3,3.3,625.2);
        float h=offset.y;
        float run=dot(offset.xz,vec2(.6068,.7949))+.52+.17*h;
        float wrap=1.-smoothstep(4.5,10.5,length(vec2(.92*run,h)));
        float bent=length(vec2(run*.84,h+.58))-.58;
        float arc=atan(.84*run,max(.32,h+.58))*(3.18+.34*bent);
        vec3 split=warpRock(vec2(arc*.67,bent*.31));
        float shear=.178*split.z+.34*split.x+.117*abs(split.y);
        stonePos.y+=wrap*(1.71*bent-h-4.24+.151*offset.x+.026*offset.z+shear);
        // Keep a horizontal distance along a turned bed, even near
        // the steep limbs where a planar projection would compress it.
        vec3 grainPos=stonePos;
        grainPos.xz+=vec2(.89,1.01)*wrap*(arc-run);
        vec4 uvStone=shelfUV(grainPos);
        vec3 mainFace=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
        float axis=smoothstep(.22,.78,abs(mainFace.z));
        float level=clamp(log2(max(1.,length(vViewPosition)*.24)),0.,6.);
        float ledge=bench(rockFields,uvStone,axis,shelfWeights(vStone),level);
        vec3 exterior=vec3(.331,.297,.256)*(1.+vec3(.06,.002,-.052)*nearFold(vStone));
        // Continue the surrounding block faces across the return where
        // the photographs no longer supply reliable surface detail.
        vec3 dx=dFdx(vStone),dy=dFdy(vStone);
        float pixelSize=max(.0001,min(length(dx),length(dy)));
        float footprint=max(length(dx),length(dy));
        float weight=blend*(1.-smoothstep(.068,.25,footprint));
        // Skip the expensive procedural field over the intact photograph.
        // Evaluate throughout the transition so adjacent pixel derivatives
        // are available before their weight becomes visible.
        vec4 beds=vec4(0.);
        vec2 flakes=vec2(0.);
        if(blend>0.){
          vec4 joints;
          beds=strataField(stonePos,min(.28,footprint),0.,joints);
          if(wrap>0.){
            vec3 across=warpRock(vec2(arc,bent)*vec2(1.82,1.53));
            vec3 limb=foldJoint(arc,bent+.73*shear+.078*across.r,across,footprint);
            beds.xyw=mix(beds.xyw,limb,.88*wrap);
          }
          float mip=clamp(log2(max(.1,54.*sqrt(footprint*pixelSize))),-2.,4.2);
          if(weight>.001)flakes=fractureSignal(grainPos,axis,mip,joints);
        }
        float scar=smoothstep(.056,.22,abs(flakes.x));
        float fleck=clamp(flakes.x,-.39,.3)*(1.-beds.w*(.62-.34*scar));
        float shade=clamp(1.+ledge*(.76-.43*beds.w)+(2.11-1.46*wrap)*fleck,.31,1.71);
        // Weathering breaks cleanly across the weaker stone. Preserve
        // fine grain in a fixed tangent frame across the longest cuts.
        vec2 uvGrain=vec2(run,h)*vec2(.206,.344)+.064*offset.xz;
        vec3 chips=texture(rockFields,vec3(uvGrain,0.)).rgb-grainMean;
        float grit=dot(chips,vec3(.628,.82,.614));
        shade*=clamp(1.+grit*.48,.81,1.23);
        exterior*=1.+vec3(.22,.13,.07)*wrap;
        exterior*=1.+vec3(.28,-.15,-.37)*flakes.y*weight;
        exterior*=1.+vec3(.056,-.023,-.083)*beds.z*weight;
        exterior*=mix(1.,clamp(1.-.76*beds.y+.62*beds.x,.26,1.22),weight);
        vec3 surface=cross(dx,dy);
        vec3 S=cross(dy,surface),T=cross(surface,dx);
        float cut=beds.x+(.066-.05*wrap)*fleck+.006*grit;
        vec3 slope=(dFdx(cut)*S+dFdy(cut)*T)/max(1.e-14,dot(surface,surface));
        slope*=weight*(1.-.41*beds.w)*inversesqrt(1.+1.27*dot(slope,slope));
        vec3 rockBase=normalize(mix(rockN,mainFace,mix(1.,.83*blend,foldPhoto)));
        rockN=normalize(rockBase-(slope-rockBase*dot(rockBase,slope)));
        normal=mat3(viewMatrix)*rockN;
        diffuseColor.rgb=mix(albedo,exterior*shade*pow(micro,.16*foldPhoto),blend);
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
        outgoingLight=bounced*mix(.91,.98+.135*sky,contact)*mix(1.,vColor.g,.79-.58*contact);
        #include <opaque_fragment>
      `)
  }
}
