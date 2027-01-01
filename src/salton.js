import {ShaderMaterial} from 'three'
import {sunset,sunsetAtlas,sunsetAngle,terrainSun} from './light.js'

// Same UTM 11N frame as the driving DEM. The July 2025 infrared footprint
// is stored below the minimum land elevation, see scripts/salton.py.
export const horizonSize=1024, horizonStep=192, west=-55296, north=-98304
export const seaLevel=-73.30, earthRadius=6371000

// Share both the vertical datum and the haze at the 128/256 m ring seam.
// Taper curvature away before reaching any driveable or camera contacts.
export const curvature=`
  float planetDrop(float d){
    return smoothstep(1000.,5000.,d)*d*d/(2.*${earthRadius}.);
  }
`
export const valleyAir=`
  vec3 valleyAir(vec3 lit,float d,float glow){
    // The warm valley haze levels off above the basin. Preserve some
    // distant contrast at sunset, especially looking away from the sun.
    float scatter=(.00013+.000049*glow)*d;
    float veil=1.-exp(-scatter/(1.+.31*scatter*smoothstep(3000.,19000.,d)));
    vec3 dust=mix(vec3(.504,.464,.552),vec3(.599,.525,.573),smoothstep(2500.,14600.,d));
    dust+=glow*vec3(.34,.172,.037);
    return mix(lit,pow(dust,vec3(2.23))*.86,veil);
  }
`

// Lightweight outer rings share the standard grid phases. No extra texture
// units or water lookups are required in the close terrain fragment shader.
export function horizonMaterial({horizon,ranges,satellite,center,gridRadius,sunAtlas},sunlight){
  const geo=`
    uniform sampler2D horizon;
    varying vec3 point, slope;
    float basin(vec2 p){
      vec2 uv=(p-vec2(${west}.,${north}.))/${horizonStep}.+.5;
      return textureLod(horizon,uv/${horizonSize}.,0.).r;
    }
    vec2 localUV(vec2 p){return ((p+vec2(18432.,61440.))/20.+.5)/5120.;}
    float regional(vec2 p,float d){
      vec2 uv=abs(localUV(p)-.5);
      return max(smoothstep(.467,.50,max(uv.x,uv.y)),smoothstep(16200.,23000.,d));
    }
  `
  return new ShaderMaterial({
    name:'Salton basin and distant ranges',
    uniforms:{horizon,ranges,satellite,center,gridRadius,sunAtlas,atlas:sunsetAtlas,
      offset:{value:sunsetAngle},skySun:{value:sunset},terrainSun:{value:terrainSun}},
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
        return mix(local,max(${seaLevel},basin(q)),farWeight);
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
    fragmentShader:geo+valleyAir+sunlight+`
      uniform sampler2D satellite,atlas;
      uniform float offset;
      uniform vec3 skySun;
      vec3 dusk(float azimuth,float altitude){
        vec2 uv=vec2(azimuth-offset,altitude*2.)*.159154943+.5;
        return textureLod(atlas,uv,0.).rgb*vec3(.352,.255,.233);
      }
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
        float away=regional(p,d);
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
        vec3 air=valleyAir(lit,d,glow);
        // Let high backlit ranges retain some shape above the inversion.
        float high=smoothstep(20.,1280.,point.y+dot(ray.xz,ray.xz)/(2.*${earthRadius}.));
        vec3 bank=air*(.83+.17*n.y-.27*high)+vec3(.16,.084,.046)*direct;
        vec3 color=mix(air,bank,smoothstep(14000.,27000.,d));
        color=mix(color,sky,smoothstep(34000.,106000.,d));

        // Only the connected infrared footprint reflects the sky. A tilted
        // local horizontal accounts for the curvature of the lake surface.
        float water=1.-smoothstep(-115.,-86.,basin(p));
        if(water>0.){
          float look=max(.001,-v.y-d/${earthRadius}.);
          vec3 reflection=dusk(azimuth,look);
          vec3 silver=reflection*vec3(.625,1.04,1.30)+vec3(.024,.061,.097);
          float transmission=.74*exp(-.000025*max(0.,d-26000.));
          color=mix(color,silver,water*transmission);
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
}
