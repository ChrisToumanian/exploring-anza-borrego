import {terrainGrids,compactGrids,R} from './terrain-grid.js'
import * as THREE from 'three'
import {shelves} from './shelves.js'
import {elephantKnees} from './knees.js'
import kneesMask from './knees.glsl?raw'
import {escarpment} from './escarpment.js'
import strata from './strata.glsl?raw'
import clasts from './clasts.glsl?raw'
import stone from './bedrock.glsl?raw'
import {sunset,terrainSun} from './light.js'
import {curvature,horizonMaterial,valleyAir,basinField,shoreLight,lakeUniforms,shoreGrid} from './salton.js'
import sunlight from './sunlight.glsl?raw'
import cuyamaca from './cuyamaca.glsl?raw'
import heights from './relief.glsl?raw'
import middle from './midrange.glsl?raw'
import soil from './soil.glsl?raw'
import soilCell from './soil-cell.glsl?raw'
import {duneLookup} from './dunes.js'
import cloud from './cliff-volume.glsl?raw'
import highway from './highway.glsl?raw'
import surface from './surface.glsl?raw'
import splitMountain from '../experiments/split-mountain/surface.glsl?raw'
import splitSculpt from '../experiments/split-mountain/sculpt.glsl?raw'
import splitPlates from '../experiments/split-mountain/plates.glsl?raw'
import splitWash from '../experiments/split-mountain/wash.glsl?raw'
import splitHills from '../experiments/split-mountain/hills.glsl?raw'
const cliffVaryings=middle+soilCell+'centroid varying float vExposed,vRise,vAxis,vPlaya,vSunAccess;\n'

export function clipmap(scene,uniforms,heightAt,restoreFloor,material=new THREE.MeshLambertMaterial({dithering:true})) {
  const inner=escarpment(heightAt,R)
  const {coarse,shoulder,bank}=terrainGrids()
  const gridRadius=uniforms.gridRadius={value:R}
  // A grid without normals defaults to FLAT_SHADED in Three. Use the same
  // program for normal-bearing shelves too. Both paths already compute
  // their own vSlope and fragment roughNormal, independent of vNormal.
  material.flatShading=true
  const split=import.meta.env.DEV&&uniforms.splitDetail?splitPlates+splitWash+splitHills+splitMountain:''
  material.customProgramCacheKey=()=>split?'fish-creek-land-split':'fish-creek-land'
  material.onBeforeCompile=shader=>{
    shader.uniforms.skySun={value:sunset}
    shader.uniforms.terrainSun={value:terrainSun}
    Object.assign(shader.uniforms,uniforms,lakeUniforms)
    shader.vertexShader=cliffVaryings+curvature+basinField+`
      attribute vec3 cavity;
      uniform float gridRadius;
      uniform highp sampler2D washDatum;
      uniform vec3 chaseEye;
      uniform vec2 rockCorner;
      varying vec2 vChannel, vScree;
      uniform highp sampler3D shelfShade;
      uniform vec3 shelfOrigin[4];
      uniform vec4 shelfZone;
      uniform float shelfStrength;
      centroid varying float skylight;
      float shelter(vec3 point,vec3 face){
        vec2 delta=abs(point.xz-shelfZone.xy);
        if(shelfStrength<=0. || max(delta.x,delta.y)>136.)return 1.;
        float openSky=1.;
        for(int i=0;i<4;i++){
          if(float(i)>=shelfZone.w)break;
          vec3 q=(point-shelfOrigin[i])/shelfZone.z+.5;
          if(any(lessThanEqual(q,vec3(0.)))||any(greaterThanEqual(q,vec3(1.))))continue;
          q.z=(q.z+float(i))/shelfZone.w;
          vec3 signal=textureLod(shelfShade,q,0.).rgb*255.;
          vec2 blocked=(signal.gb-128.)/384.;
          // Exclude the sky hidden behind the face from its lighting.
          float fraction=signal.r/127.+1.68*dot(blocked,face.xz);
          openSky*=1.-clamp(fraction*.92,0.,.70);
        }
        return mix(1.,max(.28,openSky),shelfStrength);
      }
    `+cloud+stone+strata+clasts+heights+kneesMask+'\nvarying float vSand;\n'+soil+'\n'
      +(import.meta.env.DEV&&split?splitPlates+splitSculpt:'')+shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        float gridStep = modelMatrix[0][0];
        vec2 p = modelMatrix[3].xz + position.xz*gridStep;
        vec2 phase = abs(p-center)/gridStep;
        float edge = smoothstep(gridRadius*(82./112.),gridRadius-3.,max(phase.x,phase.y));
        if(gridStep<.26)edge=smoothstep(130.,157.,max(phase.x,phase.y));
        // Morph odd vertices onto the neighbouring even lattice. At the rim
        // every remaining sample is an exact vertex of the parent grid.
        vec2 q = p - mod(position.xz,2.) * edge * gridStep;
        if(gridStep<.26){
          // Collapse toward NE. A fan then keeps the same SW–NE diagonal
          // as an ordinary quad when the CPU removes the finer intervals.
          // Vertices meeting at one 25 cm post must share its radius or a
          // later morph can pull them apart again.
          const vec2 toward=vec2(-1.,1.);
          vec2 f=position.xz*toward;
          vec2 delta=abs((modelMatrix[3].xz-center)+floor(f)*toward*gridStep);
          float radius=max(delta.x,delta.y);
          f-=mod(f,.125)*smoothstep(8.8,10.75,radius);
          f-=mod(f,.25)*smoothstep(11.,13.75,radius);
          // Leave the last half-metre clear before the CPU can
          // remove a level. The bands below are in metres.
          f-=mod(f,.50)*smoothstep(14.,15.75,radius);
          f-=mod(f,1.)*smoothstep(18.5,24.5,radius);
          q+=(f*toward-position.xz)*gridStep;
        }
        // Local shelf meshes and the DEM share one shader. The former
        // supply absolute surveyed heights instead of a zero-height grid.
        bool upper=position.y>0.;
        if(upper)q=p;
        float dist=distance(q,center);
        float reference=elevation(q);
        float altitude=reference-planetDrop(dist);
        if(upper)altitude=mix(position.y,min(position.y,altitude-4.),smoothstep(380.,600.,dist));
        // The neighbours sampled by relief() are still in survey space.
        // Earth curvature alone would imply a dark, 16 m hollow at 14 km.
        vec3 objectNormal=vec3(0.,1.,0.);
        if(!upper)objectNormal=relief(q,reference,gridStep,edge);
        altitude-=kneesDrop(q);
        vGround = vec3(q.x,altitude,q.y);
        vPlaya=0.;
        if(q.x>14336.&&q.x<20468.&&q.y> -40960.&&q.y< -36868.){
          vec2 lake=(q-vec2(14336.,-40960.))/12.;
          vPlaya=textureLod(midDEM,vec3((lake+vec2(.5,${shoreGrid.w}.5))/1025.,9.),0.).r;
        }
        vSunAccess=1.;
        if(upper){
          objectNormal=normalize(normal);
          // Baked visibility reaches inside narrow joints below the
          // resolution of the broader sky visibility volume.
          vAmbient=clamp(.92+.20*objectNormal.y,.68,1.06)*max(.44,1.-1.34*cavity.x);
          if(cavity.y>=1.){
            // Arroyo Tapiado has a separate sky integral inside the
            // undercut. Let its sunlit skin share the adjoining hill.
            float sky=cavity.y-1.;
            float inside=1.-smoothstep(.045,.53,sky);
            vAmbient*=mix(1.,.062+.65*sky,inside);
            vSunAccess=mix(1.,cavity.z,inside);
          }
        }
        vStone=vGround-wallOrigin;
        vExposed=0.;
        vChannel=vec2(0.);
        vScree=vec2(0.);
        if(dist<485.){
          vec2 local=q-vec2(31872.,-4608.);
          vec2 border=min(local,vec2(1536.,4608.)-local);
          vec4 rockData=textureLod(washDatum,(q-rockCorner)/vec2(1024.,1536.),0.);
          if(!upper)vScree=rockData.ba*(1.-smoothstep(336.,416.,dist));
          if(min(border.x,border.y)>0.){
            vec2 datum=rockData.rg;
            float support=smoothstep(.25,4.,datum.y)*smoothstep(0.,36.,min(border.x,border.y));
            vChannel=vec2(datum.x/max(.001,datum.y)-wallOrigin.y,support);
          }
        }
        vRise=3.;
        vAxis=smoothstep(.22,.78,abs(objectNormal.z));
        vSlope=objectNormal;
        vSand=upper?0.:deposit(q,altitude,objectNormal);
        vec3 offset=vec3(0.);
        #ifndef LOW_TERRAIN
        if(objectNormal.y<.942&&dist<112.){
          float outcrop=smoothstep(10.,19.,distance(vGround,vec3(32572.7,137.,-1422.8)));
          float rise=upper?3.:altitude-nearElevation(q+normalize(objectNormal.xz)*3.5);
          // The 51 cm DEM stencil sometimes reaches a cliff from level
          // ground. A vertical projection on those vertices smears the
          // lowest row of the cliff across the wash. Estimate a second
          // tangent entirely within the toe, leaving soil physics alone.
          if(!upper&&rise<1.35&&dist<58.){
            float radius=mix(.102,.202,smoothstep(12.,36.,dist));
            vec2 gradient=nearGradient(q,radius);
            vec3 fineN=normalize(vec3(gradient.x,2.*radius,gradient.y));
            float floorWeight=(1.-smoothstep(.21,1.35,rise))*(1.-smoothstep(28.,58.,dist));
            floorWeight*=smoothstep(.05,.39,fineN.y-objectNormal.y)*smoothstep(.47,.94,fineN.y);
            objectNormal=normalize(mix(objectNormal,fineN,floorWeight));
            vSlope=objectNormal;
            // Keep sky occlusion and lose the spurious second cavity.
            vAmbient=mix(vAmbient,max(vAmbient,.824),floorWeight);
          }
          float slopeWeight=1.-smoothstep(.61,.94,objectNormal.y);
          vRise=upper?3.:mix(3.,clamp(rise,0.,3.),(1.-smoothstep(70.,103.,dist))*slopeWeight);
          vec2 strike=nearGradient(q,1.43);
          if(!upper&&objectNormal.y<.64&&dist<85.){
            float weight=(1.-smoothstep(.34,.64,objectNormal.y))*(1.-smoothstep(38.,85.,dist));
            altitude=smoothCliff(q,altitude,objectNormal,weight*outcrop*smoothstep(.10,.40,vRise),strike);
            // The heightfield's four immediate neighbours look like a
            // deep cavity at the foot of a near-vertical bank. Use the
            // broader sky estimate under the projecting rock instead.
            float sheer=(1.-smoothstep(.14,.46,objectNormal.y))*smoothstep(.50,1.31,vRise);
            vAmbient=mix(vAmbient,.91+.17*objectNormal.y,sheer*weight*outcrop*.80);
            vSlope=objectNormal;
            vGround.y=altitude;
            vStone.y=altitude-wallOrigin.y;
          }
          // Choose photographic projections from the strike over several
          // metres. Small facets keep their own lighting normals, but can
          // no longer switch between unrelated photos every half metre.
          float span=length(strike);
          float blend=(1.-smoothstep(56.,108.,dist))*smoothstep(.24,.83,1.-objectNormal.y);
          float axis=smoothstep(.32,.85,abs(strike.y)/max(span,.01));
          // The floor below an overhang has no bearing on its orientation.
          float agrees=abs(dot(strike,objectNormal.xz))/max(span,.01);
          float stable=upper?0.:.81*blend*smoothstep(1.,4.,span)*smoothstep(.56,.89,agrees);
          vAxis=mix(smoothstep(.22,.78,abs(objectNormal.z)),axis,stable);
          vec4 survey=surveyAt(vGround,dist);
          float confidence=length(survey.xyz);
          // A near-vertical grid facet can be turned sharply relative to
          // both of its neighbours. Keep the fitted rise and roll the
          // lighting direction toward the longer baseline over low beds.
          float height=vStone.y-vChannel.x;
          if(!upper&&vChannel.y>0.&&height<6.){
            float low=smoothstep(.2,1.,height)*(1.-smoothstep(2.7,6.,height));
            float blind=low*stable*vChannel.y*outcrop*(1.-smoothstep(.12,.68,confidence));
            vec2 broad=strike*(length(objectNormal.xz)/max(span,.01));
            vSlope=normalize(mix(objectNormal,vec3(broad.x,objectNormal.y,broad.y),.66*blind));
          }
          // Keep the previous contour correction on regional terrain.
          float gap=0.;
          vec2 border=min(q-vec2(31872.,-4608.),vec2(33408.,0.)-q);
          float regional=1.-smoothstep(0.,36.,min(border.x,border.y));
          if(regional>0.&&!upper&&objectNormal.y<.42&&confidence<.70&&span>1.){
            vec2 tangent=vec2(strike.y,-strike.x)/span;
            vec4 samples=nearPairs(q,.29*tangent,.51*tangent);
            float midpoint=.25*(samples.x+samples.y+samples.z+samples.w);
            float residual=(midpoint-altitude)*objectNormal.y;
            float w=(1.-smoothstep(.13,.42,objectNormal.y))*(1.-smoothstep(.10,.70,confidence));
            w*=smoothstep(1.,4.,span)*smoothstep(.64,.95,agrees)*(1.-smoothstep(24.,54.,dist));
            gap=regional*w*clamp(.69*residual,-.10,.10);
          }
          vec3 r=vStone;
          vec3 grit;
          vec4 cut=outcropField(rockFields,r,.07,grit);
          // Cap the geometric bandwidth along very steep slopes. The
          // fragment shader supplies the smaller breaks continuously.
          float resolved=smoothstep(.07,.46,objectNormal.y);
          axis=vAxis;
          vec3 weights=shelfWeights(r);
          float stoneFace=bench(rockFields,shelfUV(r),axis,weights,5.8);
          // A near-vertical face can rise metres over a few vertices.
          // Let pixel shading handle features below the local mesh spacing.
          // Use the older, broader support for filtering only. On a narrow
          // rectangular cell an adjacent row can still be much coarser.
          float radial=max(abs(q.x-center.x),abs(q.y-center.y));
          float spacing=.03125*(1.+smoothstep(5.,7.9,radial)+2.*smoothstep(10.,15.75,radial)
                    +4.*smoothstep(18.5,24.5,radial)+8.*smoothstep(32.5,39.25,radial)+16.*smoothstep(42.,54.,radial));
          float fineWeight=upper?1.:1.-smoothstep(.12,.58,spacing/max(.025,objectNormal.y));
          float signal=clamp(cut.x*(.40+.61*fineWeight)+stoneFace*(1.1+3.22*fineWeight)+resolved*fineWeight*dot(grit,vec3(.36,.61,.47)),-2.1,2.1);
          float sigma=min(.045,.055*length(objectNormal.xz));
          float fine=signal*sigma*(1.-.30*confidence)*(1.-smoothstep(24.,56.,dist));
          // Continue resistant shelves above the wash into less certain
          // banks. Use the same bed and joint field as the shaded surface.
          vec2 scoreUV=(q-rockCorner+vec2(-256.,768.))/vec2(1024.,1536.);
          float score=textureLod(washDatum,scoreUV,0.).r;
          // A four-metre sample may straddle a narrow face and level
          // ground. Recover broken rock when the shorter baseline also
          // finds a strong drop. Flat ramps and zero-score cells stay bare.
          float scarp=smoothstep(.06,.18,score)*smoothstep(2.95,3.9,span);
          score=max(score,.55*scarp*smoothstep(1.9,3.2,rise));
          // A coarse lattice cell may contain both a vertical wall and
          // the track. Check the undisturbed local face before adding rock.
          float exposed=smoothstep(.14,.84,score)*(1.-smoothstep(.41,.77,objectNormal.y));
          exposed*=smoothstep(1.3,3.7,span)*smoothstep(.46,2.18,rise);
          exposed*=mix(1.,smoothstep(1.1,3.7,r.y-vChannel.x),vChannel.y);
          if(upper)exposed=1.-smoothstep(.38,.89,objectNormal.y);
          exposed*=1.-smoothstep(74.,109.,dist);
          // The depth protection around the surveyed fold applies to
          // moving vertices only. Keep the resistant beds visible at
          // the contact on either side of the reconstructed exposure.
          vExposed=exposed;
          exposed*=outcrop;
          vec3 blockOffset=vec3(0.);
          if(!upper&&exposed>.001){
            // Follow the 2.86 m baseline for coherent blocks. A short
            // stencil can rotate abruptly in tight joints along the wall.
            vec3 outward=normalize(vec3(strike.x,2.86,strike.y));
            float regular=smoothstep(.29,.81,dot(outward,objectNormal));
            // Where the face is steep, let resistant beds slide out
            // along the local dip. Avoid lifting a joint through the
            // bed above it when the normal of the scarp turns upward.
            float toSouth=r.z-17264.;
            float tilt=.708*sinNombreBank(r.xz)*pow(1.+.000121*toSouth*toSouth,-1.5);
            float riseAlong=dot(outward.xz,vec2(.151,.026+tilt));
            outward.y=mix(outward.y,riseAlong,.87*(1.-smoothstep(.36,.71,objectNormal.y)));
            // Filter as if both axes were as coarse as a square cell.
            // A face can have 32 subdivisions on one axis while its
            // neighbours still need a much wider sampling footprint.
            float grade=.5*max(abs(objectNormal.x),abs(objectNormal.z))/max(.02,objectNormal.y);
            float pitch=.25-.125*smoothstep(.32,.52,grade)-.0625*smoothstep(1.1,1.48,grade)
                         -.03125*smoothstep(3.,3.6,grade);
            float span3d=max(spacing,pitch)/max(.06,objectNormal.y);
            float support=1.-smoothstep(.38,2.14,span3d);
            // A return inside a metre-scale survey cell anchors the
            // broad plane. There is still room for a shallow worn edge
            // within it. Preserve the detached overhangs themselves.
            float strength=exposed*regular*(.44+.56*support)
                 *(1.-.65*smoothstep(.16,.81,confidence))*(1.-smoothstep(42.,76.,dist));
            // Leave the clearance envelope of the original rock intact
            // around the driver and the lens. Never displace scan meshes.
            float room=smoothstep(2.45,4.75,dist)*smoothstep(.44,1.58,distance(chaseEye,vGround));
            float relief=shelfHeight(r,span3d)+.061*stoneFace*support;
            // A dark fissure in the calibrated east view can guide a
            // shallow recess. Confidence and sampling pitch limit what
            // a single sight line can contribute to the surveyed plane.
            vec3 towerQ=r-vec3(-163.,20.,603.);
            if(dot(towerQ,towerQ)<4624.&&support>.01){
              vec3 sampleRock=towerSample(r,objectNormal,max(.075,span3d*1.13),0.);
              float trust=sampleRock.z*support*smoothstep(-16.,-12.,towerQ.y);
              trust*=smoothstep(-30.,-10.,towerQ.x+.17*towerQ.z);
              float recess=clamp((sampleRock.x-.5)*.65,-.18,.11)
                         -.074*(1.-smoothstep(.24,.45,sampleRock.x));
              relief=mix(relief,relief*.33+recess,trust);
              // Move into a photographed recess along its source ray.
              // It then occludes in profile without bending the trace
              // into a sawtooth along the adaptive mesh diagonals.
              vec3 toEye=normalize(towerEye-r);
              outward=normalize(mix(outward,toEye,trust*smoothstep(.36,.76,dot(outward,toEye))));
            }
            blockOffset=outward*strength*room*clamp(relief,-.39,.43);
          }
          float laser=clamp(.82*survey.w,-.24,.24);
          // A single grid interval can cross both sides of an undercut.
          // Filter the signed offsets through its height only on coarse
          // low banks. Use the original downhill rise before vRise caps it.
          if(!upper&&rise<4.&&dist<64.&&confidence>.18&&objectNormal.y<.64){
            float toe=(1.-smoothstep(2.5,4.,rise))*(1.-smoothstep(48.,64.,dist));
            toe*=smoothstep(.45,1.05,spacing/max(.05,objectNormal.y));
            toe*=smoothstep(.18,.60,confidence)*(1.-smoothstep(.38,.64,objectNormal.y));
            if(toe>.001){
              vec3 vertical=vec3(0.,.68,0.);
              vec4 below=surveyAt(vGround-vertical,dist);
              vec4 above=surveyAt(vGround+vertical,dist);
              // Retain the measured offset at the end of a scan.
              toe*=smoothstep(.12,.44,min(length(below.xyz),length(above.xyz)));
              vec2 neighbours=clamp(.82*vec2(below.w,above.w),-.24,.24);
              laser=mix(laser,(laser+neighbours.x+neighbours.y)/3.,toe);
            }
          }
          laser*=1.-smoothstep(65.,112.,dist);
          offset=(objectNormal*(laser+fine+gap)+blockOffset)*slopeWeight*outcrop*smoothstep(.08,.66,vRise);
          if(upper)offset=objectNormal*(fine*.37);
          // Extend the low bed into the blind strip above the sand,
          // leaving the tyre surface and scanned projections in place.
          float above=r.y-vChannel.x;
          if(!upper&&vChannel.y>0.&&above>0.&&above<4.&&dist<54.){
            vec4 joint=channelBed(r,above,.09);
            float weight=vChannel.y*joint.z*outcrop*slopeWeight*(1.-smoothstep(.07,.69,confidence));
            float opacity=weight*(1.-smoothstep(22.,54.,dist))*(1.-.52*facies(r).x);
            offset+=objectNormal*clamp(joint.x,-.082,.055)*opacity;
          }
          // Let the actual rock silhouette catch the sunset. Irregular
          // high-frequency fragments stay in the fragment shader. Limit
          // the coarser relief to the spatial support of the triangles.
          vec3 unit=bankMixture(r,objectNormal,vScree.x,dist);
          float close=(1.-smoothstep(18.,48.,dist))*outcrop*slopeWeight;
          float amount=close*(upper?1.:fineWeight*smoothstep(.31,1.14,vRise));
          if(amount>.001){
            float lens=unit.x+.71*unit.y;
            if(lens>.01){
              vec3 matrix=warpRock(vec2(dot(r.xz,vec2(.306,.277)),r.y*.64));
              float cobbles=smoothstep(-.36,.28,matrix.x+.31*matrix.z+.18*grit.g);
              float stone=conglomerate(r,axis,matrix,4.36).b;
              offset+=objectNormal*amount*lens*(.061+.078*cobbles)*stone;
            }
            float pale=unit.z*smoothstep(31.,67.,distance(vGround,vec3(32602.,145.,-1449.)));
            if(pale>.01){
              vec3 bed=brokenSandstone(r,.074).rgb;
              float chisel=dot(bed,vec3(.113,-.063,-.061));
              offset+=objectNormal*amount*pale*clamp(chisel,-.058,.043);
            }
          }
        }
        #endif
        #ifdef SPLIT_MOUNTAIN
        // Parameterize the fitted surface, after the cliff spline adjusts
        // the vertical positions of vertices on steep faces.
        vec3 carved=splitOffset(dist);
        float washHeight=splitTraffic(dist);
        if(!upper)offset.y+=washHeight;
        offset=offset*(1.-.68*(vPlateA.z+vPlateB.z+vPlateC.z+vPlateD.z+vPlateE.z+vPlateF.z))+carved;
        #endif
        vGround+=offset;
        vStone+=offset;
        skylight=mix(shelter(vGround+vSlope*.43,vSlope),1.,smoothstep(195.,295.,dist));
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed=(vGround-modelMatrix[3].xyz)/gridStep;')
    shader.fragmentShader=cliffVaryings+'varying vec2 vChannel, vScree;\ncentroid varying float skylight;\n'+duneLookup+cloud+stone+strata+clasts+sunlight+highway+split+surface+'\n'+shader.fragmentShader
      .replace('#include <map_fragment>', 'vec3 roughNormal,ledgeSky; diffuseColor.rgb=sediment(roughNormal,ledgeSky,-vViewPosition);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(mat3(viewMatrix)*roughNormal);')
      // A broad sky gradient provides irradiance for matte ground without
      // spending a seventeenth texture unit on prefiltered environment maps.
      .replace('#include <lights_fragment_maps>','')
      // Adjust only the sun. The two headlights must keep the same output
      // even when the vehicle crosses into the shadow of a cliff.
      .replace('#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        `getDirectionalLightInfo( directionalLight, directLight );
        // A bright facet in the normal map cannot reach the sun through
        // the wall. Keep a soft transition on the edge of the silhouette.
        float exposure=dot(vSlope,skySun);
        float access=mix(1.,smoothstep(-.15,.29,exposure),1.-smoothstep(.43,.82,vSlope.y));
        directLight.color = terrainSun*(.018+.982*hillSun(vGround.xz)*access)*vSunAccess;`
      ).replace('directionalLightShadow.shadowIntensity,',
                'directionalLightShadow.shadowIntensity * shadowBorder(vDirectionalShadowCoord[ i ]),'))
      .replace('#include <opaque_fragment>',`
        float wall=1.-smoothstep(.22,.88,surfaceUnit(vSlope,roughNormal).y);
        vec3 ambient=rockBounce(roughNormal,wall,reflectedLight.indirectDiffuse,diffuseColor.rgb);
        // Resident overhangs can shade the same crevice as the DEM. Limit
        // double darkening by returning diffuse wash light to the lower wall.
        float accessSky=vAmbient*skylight;
        vec3 bend=(vStone-vec3(-202.,13.,589.))/vec3(40.,31.,46.);
        float localWall=wall*(1.-smoothstep(.22,1.,dot(bend,bend)));
        accessSky+=localWall*.56*max(0.,.83-accessSky);
        outgoingLight=ambient*accessSky*ledgeSky+reflectedLight.directDiffuse+totalEmissiveRadiance;
        #ifdef SPLIT_MOUNTAIN
        outgoingLight+=splitSandLight(roughNormal,diffuseColor.rgb,accessSky,ledgeSky,vSlope.y,length(vViewPosition));
        #endif
        #include <opaque_fragment>
      `)
      .replace('#include <fog_fragment>','')
      .replace('#include <common>',basinField+shoreLight+valleyAir+cuyamaca+'\n#include <common>')
      .replace('#include <tonemapping_fragment>',`
        vec3 ray=vGround-cameraPosition;
        float range=length(ray);
        float forwardGlow=pow(max(dot(normalize(ray),normalize(skySun)),0.),5.);
        // A degenerate footprint at a grazing angle must not poison the
        // reflection mip chain. Use the base desert tone under the same
        // atmospheric scattering when a fragment has invalid radiance.
        if(any(greaterThanEqual(floatBitsToUint(abs(gl_FragColor.rgb)),uvec3(0x7f800000u))))
          gl_FragColor.rgb=vec3(.18,.135,.11);
        vec3 landscape=cuyamacaLight(gl_FragColor.rgb,vGround.xz,ray/range,range);
        vec3 air=valleyAir(landscape,range,forwardGlow,vGround.y);
        gl_FragColor.rgb=shoreLight(air,vGround.xz,ray/range,range,satellite);
        #include <tonemapping_fragment>
      `)
  }
  const rings=[],distant=horizonMaterial(uniforms,sunlight)
  for(let s=.25;s<=2048;s*=2) {
    const mesh=new THREE.Mesh(coarse[0],s>=256?distant:material)
    mesh.name='Ground '+s+'m'
    mesh.scale.setScalar(s)
    mesh.frustumCulled=false
    mesh.visible=s<=1024
    mesh.receiveShadow=true
    mesh.renderOrder=rings.length
    scene.add(mesh)
    rings.push(mesh)
  }
  const ledges=shelves(scene,material,restoreFloor,uniforms)
  const knees=elephantKnees(scene,uniforms)
  // Extend the quarter-metre mesh to the far side of a typical wash.
  // Keep this part static. The adaptive centre never has to stream the
  // extra 104,448 triangles when following the vehicle.
  const extensionMesh=new THREE.Mesh(bank,material)
  extensionMesh.name='Ground far bank'
  extensionMesh.scale.setScalar(.25)
  extensionMesh.frustumCulled=false
  extensionMesh.receiveShadow=true
  scene.add(extensionMesh)
  const budgets=new Map()
  let compact,last
  function setQuality(level){
    // Compile only the selected shader on startup. Low still uses the same
    // DEM, surveyed overhangs, roads and lighting as the detail pass.
    if((level===0)!==!!material.defines?.LOW_TERRAIN){
      material.defines??={}
      if(level===0)material.defines.LOW_TERRAIN=1
      else delete material.defines.LOW_TERRAIN
      material.needsUpdate=true
    }
    const radius=[52,80,R,R][level]
    if(level<3&&!budgets.has(radius))budgets.set(radius,compactGrids(radius))
    compact=level<3?budgets.get(radius):null
    gridRadius.value=radius
    extensionMesh.visible=rings[0].visible=!compact
    rings.at(-1).visible=level<2
    if(last)place(...last)
  }
  function place(x,z,revision){
    for(let i=0;i<rings.length;i++){
      const mesh=rings[i],s=mesh.scale.x
      if(!mesh.visible)continue
      const ix=Math.floor(x/s),iz=Math.floor(z/s)
      mesh.position.set((ix&~1)*s,0,(iz&~1)*s)
      const phase=(ix&1)+2*(iz&1)
      if(compact)mesh.geometry=i===1?compact.center:compact.coarse[phase]
      else mesh.geometry=i===1?shoulder[phase]:i?coarse[phase]:inner(mesh.position.x,mesh.position.z,revision)
    }
    extensionMesh.position.copy(rings[0].position)
  }
  function update(x,z,revision){
    ledges.update(x,z)
    knees(x,z)
    last=[x,z,revision]
    place(x,z,revision)
  }
  return {update,setQuality,prepareTravel:ledges.prepareTravel,wallDistance:ledges.distance,ledgeAt:ledges.ledgeAt}
}
