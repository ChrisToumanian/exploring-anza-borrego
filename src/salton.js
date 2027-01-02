import {ShaderMaterial} from 'three'
import {sunset,sunsetAtlas,sunsetAngle,sunsetAir,terrainSun} from './light.js'

// Same UTM 11N frame as the driving DEM. The July 2025 infrared footprint
// is stored below the minimum land elevation, see scripts/salton.py.
export const horizonSize=1024, horizonStep=192, west=-55296, north=-98304
export const seaLevel=-73.30, earthRadius=6371000
export const shoreGrid={x:36096,z:-60480,w:682,d:721,step:64}

export async function loadShore(base){
  try{
    const r=await fetch(base+'land/shore.bin')
    if(!r.ok)throw Error(r.statusText)
    const stream=r.body.pipeThrough(new DecompressionStream('deflate'))
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
    if(bytes.length!==shoreGrid.w*shoreGrid.d)throw Error('Invalid shoreline grid')
    return bytes
  }catch(error){
    console.warn('Salton Sea using the 192 m shoreline',error)
    return null
  }
}

// The fine grid exactly subdivides the 192 m posts. Reconstruct a coarser
// signed mask from the old infrared footprint if the optional pack is absent.
export function coarseShore(horizon){
  const {x,z,w,d,step}=shoreGrid
  const signed=new Uint8Array(w*d)
  const wet=k=>horizon[k]===-128?1:0
  for(let j=0;j<d;j++){
    const v=(z+j*step-north)/horizonStep,a=v-Math.floor(v)
    for(let i=0;i<w;i++){
      const u=(x+i*step-west)/horizonStep,b=u-Math.floor(u)
      const k=Math.floor(v)*horizonSize+Math.floor(u)
      const f=(1-b)*wet(k)+b*wet(k+1)
      const g=(1-b)*wet(k+horizonSize)+b*wet(k+horizonSize+1)
      signed[j*w+i]=Math.round(128+((1-a)*f+a*g-.5)*240)
    }
  }
  return signed
}

// Share both the vertical datum and the haze at the 128/256 m ring seam.
// Taper curvature away before reaching any driveable or camera contacts.
export const curvature=`
  float planetDrop(float d){
    return smoothstep(1000.,5000.,d)*d*d/(2.*${earthRadius}.);
  }
`
export const valleyAir=`
  vec3 valleyAir(vec3 lit,float d,float glow,float altitude){
    // Above the inversion a shorter section of the sight line crosses
    // dusty air. Integrate a linear falloff in density, keeping optical
    // depth nondecreasing along a level line of sight.
    float relief=altitude+d*d/(2.*${earthRadius}.);
    float high=smoothstep(40.,1150.,relief+.44*max(cameraPosition.y,0.));
    float span=mix(8900.,5650.,smoothstep(520.,1500.,cameraPosition.y));
    float u=clamp(d-3500.,0.,span);
    float layer=min(3500.,d)+u*(1.-.5*u/span);
    float valley=d*(1.-.24*smoothstep(3500.,24500.,d));
    float scatter=(.00013+.000049*glow)*mix(valley,max(.32*d,layer),high);
    float veil=1.-exp(-scatter/(1.+.31*scatter*smoothstep(3000.,19000.,d)));
    // The eastern ridges stay in the cooler, lower part of the air column.
    // Fade their warm surface contribution before they meet the pink sky.
    vec3 dust=mix(vec3(.504,.464,.552),vec3(.571,.519,.586),smoothstep(2500.,14600.,d));
    dust+=glow*vec3(.34,.172,.037);
    return mix(lit,pow(dust,vec3(2.23))*.86,veil);
  }
`

// Both sets of rings now reach open water from the SR 86 side. The
// connected near-infrared mask and radiance must agree across their seam.
export const basinField=`
    bool inBasin(vec2 p){
      return p.x>=${shoreGrid.x}.&&p.x<=${shoreGrid.x+(shoreGrid.w-1)*shoreGrid.step}.
          && p.y>=${shoreGrid.z}.&&p.y<=${shoreGrid.z+(shoreGrid.d-1)*shoreGrid.step}.;
    }
    float shoreMetres(vec2 p){
      vec2 uv=(p-vec2(${shoreGrid.x}.,${shoreGrid.z}.))/${shoreGrid.step}.+.5;
      return textureLod(midDEM,vec3(uv.yx/1025.,9.),0.).r*1020.-512.;
    }
    float lakeHeight(vec2 p,float h){
      // Adjacent 3DEP surveys retain two older water levels. Lower only
      // this basin, with a short exposed apron before the mapped water.
      if(h> -60.||!inBasin(p))return h;
      return mix(h,${seaLevel},smoothstep(-116.,0.,shoreMetres(p)));
    }
`
export const shoreLight=sunsetAir+`
    uniform sampler2D lakeSky;
    uniform float lakeOffset;
    vec3 dusk(float azimuth,float altitude){
      vec2 uv=vec2(azimuth-lakeOffset,altitude*2.)*.159154943+.5;
      return lowSky(textureLod(lakeSky,uv,0.).rgb*vec3(.352,.255,.233),altitude);
    }
    vec3 shoreLight(vec3 color,vec2 p,vec3 v,float d,sampler2D composite){
      if(!inBasin(p))return color;
      float coast=shoreMetres(p);
      float filterWidth=clamp(fwidth(coast)*.61,18.,119.);
      if(coast<= -448.)return color;
      // Use the same 80 m footprint on either side of the mesh seam.
      // Only brighten light-toned exposed playa near the infrared edge.
      vec2 uv=((p+vec2(18432.,61440.))/20.+.5)/5120.;
      vec3 signal=textureLod(composite,uv,2.).rgb;
      float playa=(1.-smoothstep(80.,448.,-coast))*smoothstep(.52,.82,signal.r);
      color+=playa*vec3(.064,.044,.028)*exp(-.000053*d);
      float water=smoothstep(-filterWidth,filterWidth,coast);
      if(water>0.){
        float look=max(.001,-v.y-d/${earthRadius}.);
        float bearing=atan(v.z,v.x);
        // Broaden the reflection lobe at grazing incidence. Saline
        // shallows are warmer and less reflective along the playa.
        vec3 reflection=mix(dusk(bearing,look),dusk(bearing,look+.065),.36);
        float fresnel=pow(1.-clamp(look,0.,1.),5.);
        vec3 silver=reflection*vec3(.625,1.04,1.30)+vec3(.024,.061,.097);
        vec3 lake=mix(vec3(.035,.103,.121),silver,.36+.64*fresnel);
        lake=mix(vec3(.177,.151,.128),lake,smoothstep(.0,.95,water));
        // The 11SNS tile is slightly darker over water than the other
        // three tiles. Match the overlap before picking up water colour.
        float ns=smoothstep(-80.,80.,min(50000.-p.x,p.y+40240.));
        signal.gb+=ns*vec2(6.,10.)/255.;
        float bright=clamp((signal.g-.29)*5.,-.5,.5);
        float green=smoothstep(.015,.08,signal.g-signal.b);
        float amount=(.52+.48*smoothstep(.025,.36,look))*smoothstep(24.,145.,coast);
        lake*=.94+amount*(bright*.46+green*vec3(.08,.055,-.12));
        float transmission=.84*exp(-.000021*max(0.,d-13000.));
        color=mix(color,lake,water*transmission);
      }
      return color;
    }
`
export const lakeUniforms={lakeSky:sunsetAtlas,lakeOffset:{value:sunsetAngle}}
export function horizonMaterial({horizon,ranges,satellite,rangesDusk,center,gridRadius,sunAtlas,midDEM},sunlight){
  const geo='uniform highp sampler2DArray midDEM;\n'+basinField+`
    uniform sampler2D horizon;
    float basin(vec2 p){
      vec2 uv=(p-vec2(${west}.,${north}.))/${horizonStep}.+.5;
      return textureLod(horizon,uv/${horizonSize}.,0.).r;
    }
    centroid varying vec3 point, slope;
    vec2 localUV(vec2 p){return ((p+vec2(18432.,61440.))/20.+.5)/5120.;}
    float regional(vec2 p){
      vec2 uv=abs(localUV(p)-.5);
      return smoothstep(.467,.50,max(uv.x,uv.y));
    }
  `
  return new ShaderMaterial({
    name:'Salton basin and distant ranges',
    uniforms:{horizon,ranges,satellite,rangesDusk,center,gridRadius,sunAtlas,midDEM,...lakeUniforms,
      skySun:{value:sunset},terrainSun:{value:terrainSun}},
    vertexShader:geo+curvature+`
      uniform sampler2D ranges;
      uniform vec2 center;
      uniform float gridRadius;
      float heightAt(vec2 q){
        // Keep the entire square inner seam on exactly the same DEM as
        // the finest 128 m ring, including its much more distant corners.
        vec2 delta=abs(q-center);
        float farWeight=smoothstep(14720.,20700.,max(delta.x,delta.y));
        float local=textureLod(ranges,localUV(q),0.).r;
        return lakeHeight(q,mix(local,max(${seaLevel},basin(q)),farWeight));
      }
      void main(){
        float stepSize=modelMatrix[0][0];
        vec2 p=modelMatrix[3].xz+position.xz*stepSize;
        vec2 phase=abs(p-center)/stepSize;
        float edge=smoothstep(gridRadius*(82./112.),gridRadius-3.,max(phase.x,phase.y));
        vec2 q=p-mod(position.xz,2.)*edge*stepSize;
        point=vec3(q.x,heightAt(q)-planetDrop(distance(q,center)),q.y);
        vec2 e=vec2(stepSize*(.82+.82*edge),0.);
        slope=normalize(vec3(heightAt(q-e)-heightAt(q+e),2.*e.x,heightAt(q-e.yx)-heightAt(q+e.yx)));

        // Preserve angular size and depth ordering in both 44 and 48 km
        // frusta. Begin compressing only beyond the highest detail rings.
        vec3 ray=point-cameraPosition;
        float d=length(ray);
        float extra=max(0.,d-21000.);
        ray*=min(1.,(21000.+20200.*extra/(20200.+extra))/d);
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
      }
    `,
    fragmentShader:geo+valleyAir+sunlight+shoreLight+`
      uniform sampler2D satellite,rangesDusk;
      uniform vec2 center;
      uniform vec3 skySun;
      void main(){
        vec3 ray=point-cameraPosition;
        float d=length(ray);
        vec3 v=ray/d;
        float facing=max(0.,dot(v,normalize(skySun)));
        float glow=pow(facing,5.);
        float azimuth=atan(v.z,v.x);
        vec3 sky=dusk(azimuth,asin(clamp(v.y,.001,1.)))+
                  pow(facing,20.)*vec3(.68,.133,.036)+pow(facing,700.)*vec3(1.1,.36,.08);
        vec2 p=point.xz;
        vec3 n=normalize(slope);
        float away=regional(p);
        vec3 rgb=texture2D(satellite,localUV(p)).rgb;
        // Preserve the ortho grade, diffuse sky bounce and surveyed
        // shadows as each ridge crosses the outermost local ring.
        float lum=dot(rgb,vec3(.30,.57,.13));
        rgb=mix(rgb,vec3(.60,.51,.44)+rgb*.12,.85*(1.-smoothstep(.18,.67,lum)));
        rgb=mix(vec3(lum),rgb,1.07);
        vec3 land=mix(rgb,vec3(.665,.59,.51),.19+.81*away)*vec3(.805,.773,.76);
        float direct=max(dot(n,normalize(skySun)),0.)*(.018+.982*hillSun(p));
        float bounce=max(0.,dot(n,normalize(vec3(-.63,.54,.54))));
        vec3 ambient=vec3(.44,.495,.67)+vec3(.192,.149,.106)*bounce;
        vec3 lit=pow(max(land,vec3(.075)),vec3(2.3))*(ambient+terrainSun*(direct*.31831));
        vec2 field=((p+vec2(23552.,79872.))/64.+.5)/vec2(2048.,1920.);
        vec2 margin=min(field,1.-field);
        float cover=smoothstep(0.,.055,min(margin.x,margin.y));
        vec3 detail=textureLod(rangesDusk,field,0.).rgb;
        // Pre-lit in linear space then encoded with sqrt. Blend on a
        // square so corners use the same light on both sides of the join.
        vec2 delta=abs(p-center);
        float blend=smoothstep(14720.,20200.,max(delta.x,delta.y));
        lit=mix(lit,detail*detail,cover*blend);
        vec3 color=valleyAir(lit,d,glow,point.y);
        color=mix(color,sky,smoothstep(41000.,102000.,d));
        color=shoreLight(color,p,v,d,satellite);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}
