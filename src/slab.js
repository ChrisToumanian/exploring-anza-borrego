import * as THREE from 'three'

// Local frame from three D24 flight lines and the sight line of DSC_3917.
// u runs across the thin beds. d increases toward the photographer.
export const origin=[32601,132,-1427.5]
const {abs,min,max,sin,cos}=Math
const ramp=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b)
const soft=(a,b,k)=>min(a,b)-.25*k*max(0,1-abs(a-b)/k)**2
export function profile(u,d){
  // The chipped left flank, break of slope along the ridge, and the much
  // steeper back of the block are outside the half-metre ground model.
  const top=1.858+.399*u+.216*d
  const back=2.037+.439*u+.532*d
  const near=2.194+.207*u-.51*d
  const shoulder=soft(top,back,.125)
  const crest=soft(shoulder,near,.14)
  let y=soft(crest,2.79+.047*u-.881*d,.19)
  y=soft(y,1.953+.06*u-.067*d,.17)
  // The resistant bed projects above the sandstone and dips away from
  // the broken shoulder. Keep the lip narrow against the softer flank.
  const seam=u+.69*(y-2.01)
  let cap=soft(2.58-.28*(d-.68)**2,2.627-.85*(u-.7)**2,.21)
  cap=soft(cap,4.29-1.67*d,.19)
  cap=soft(cap,1.28+.35*u+.41*(d+2.35),.27)
  cap=soft(cap,3.93-1.3*u+.103*d,.21)
  cap=soft(cap,.74+.36*u+.68*(d+3),.22)
  const weight=ramp(.011,.198,seam+.11*max(0,-d))
  y+=weight*max(0,cap-y)
  y=soft(y,4.2-1.78*u+.07*d,.22)
  y=soft(y,1.072+.411*u+1.04*(d+2.5),.16)
  y=soft(y,1.85+.55*(u+1)-.12*(d+.21)**2,.21)
  y=soft(y,1.13*(u+3.75)-.93*d,.2)
  y=soft(y,.81+.98*(u+2.72)+1.03*d,.16)
  // Terminate both sides against the gravel. The lower faces at the foot
  // of the bed are concealed in the photograph. Burial is an estimate.
  y=soft(y,3.41-.083*u-1.18*d+.27*ramp(.05,.69,u)*(1-ramp(1,1.6,d)),.24)
  y=soft(y,4.31-2.06*u+.27*max(0,d-.22)+.026*abs(d),.17)
  y=soft(y,4.25*(2.19-u)+.34*d,.15)
  y=soft(y,4.9*(d+3.17)+.71*u-3.7*max(0,u-.85),.18)
  y=soft(y,2.61*(3.12-d),.16)
  y=soft(y,3.8*(u+3.08),.14)
  const s=u+.694*(y-2.01)+.014*sin(7*d+u)+.006*sin(18*d-5*u)
  const notch=(at,w)=>max(0,1-abs(s-at)/w)**2
  y-=.093*notch(.071,.074)+.031*notch(-2.72,.042)+.044*notch(-2.05,.053)
  y-=.024*notch(-.39,.042)+.032*notch(-.89,.065)+.024*notch(-1.09,.055)
  y+=.008*sin(31*s)*sin(8*s)+.011*sin(5*u-2*d)*cos(10*d)+.004*cos(26*d+8*u)
  // Lower companion immediately west, gently rounded on top but with
  // a short near-vertical riser on the back. Distinct in all three strips.
  const ln=u+3.59
  let ledge=soft(.704+.19*ln-.17*d,.716-.29*ln-.116*d,.235)
  ledge=soft(ledge,4.1*(d+.19-.37*ln)+.09*sin(9*u),.16)
  ledge=soft(ledge,.43+1.44*(ln+2.8)-.23*d,.32)
  ledge=soft(ledge,3.2*(u+6.71)+.34*d-.62*d*d,.28)
  ledge-=.085*Math.exp(-((ln+1.79-.17*d)**2)/.072)*cos(1.72*d)
  ledge-=.045*Math.exp(-((d-1.03-.41*ln)**2)/.031)
  ledge=soft(ledge,1.34-1.0*ln+.14*d,.12)
  ledge=soft(ledge,1.38-.49*d,.21)
  ledge=soft(ledge,2.4*(3.33-d),.13)
  ledge+=.02*sin(u*5+.42*d)*sin(d*2.5)+.005*sin(d*12-u*6)+.004*cos(u*17-d*9)
  return max(-1.05,y,ledge)
}

const u0=-7.2,d0=-3.6,du=.04,cols=251,rows=186
// Exact same diagonal and spacing used by the rendered triangles,
// wheels, bumper clearance and the camera, including reverse approaches.
export function slabSurface(){
  const xyz=[],uv=[],faces=[]
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const u=u0+du*i,d=d0+du*j,y=profile(u,d)
    xyz.push(.96*u+.28*d,y,-.28*u+.96*d)
    uv.push((738+231*u)/1240,1-(838-231*y)/888)
    if(!i||!j)continue
    const e=j*cols+i,a=e-cols-1,b=e-cols,c=e-1
    if(max(xyz[3*a+1],xyz[3*b+1],xyz[3*c+1],y)>-.88)faces.push(a,c,b,b,c,e)
  }
  const geo=new THREE.BufferGeometry()
  const pos=new THREE.Float32BufferAttribute(xyz,3)
  geo.setAttribute('position',pos)
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  function heightAt(x,z){
    const dx=x-origin[0],dz=z-origin[2]
    if(abs(dx)>9||abs(dz)>7)return -Infinity
    const u=(.96*dx-.28*dz-u0)/du,d=(.28*dx+.96*dz-d0)/du
    if(u<0||d<0||u>=cols-1||d>=rows-1)return -Infinity
    const i=Math.floor(u),j=Math.floor(d),s=u-i,t=d-j,k=j*cols+i
    const a=pos.getY(k),b=pos.getY(k+1),c=pos.getY(k+cols),e=pos.getY(k+cols+1)
    return origin[1]+(s+t<=1?a*(1-s-t)+s*b+t*c:e*(s+t-1)+(1-s)*c+(1-t)*b)
  }
  return {geo,heightAt}
}

export function tiltedSlab(scene,fields){
  const {geo,heightAt}=slabSurface()
  const map=new THREE.TextureLoader().load(import.meta.env.BASE_URL+'materials/tilt.webp')
  map.anisotropy=8
  const material=new THREE.MeshLambertMaterial({map})
  material.onBeforeCompile=shader=>{
    shader.uniforms.aggregates={value:fields}
    const varying='varying vec3 vBlock;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vBlock=vec3(.96*position.x-.28*position.z,position.y,.28*position.x+.96*position.z);
    `)
    shader.fragmentShader=varying+'uniform highp sampler2DArray aggregates;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float mainSlab=smoothstep(-3.01,-2.37,vBlock.x);
        float face=smoothstep(.24,.89,vBlock.z)*mainSlab;
        vec2 uv=vec2(vBlock.x+.31*vBlock.z, vBlock.y-.46*vBlock.z);
        vec3 grain=texture(aggregates,vec3(uv*.33,1.)).rgb;
        vec3 fine=texture(aggregates,vec3(uv*.94,2.)).rgb;
        float seam=vBlock.x+.694*(vBlock.y-2.01);
        float line=seam+.021*(grain.b-.49);
        float edge=smoothstep(.036,.31,seam);
        float split=1.-smoothstep(.0,.088,abs(line-.071));
        float field=texture2D(map,vMapUv).r-.502;
        float grainHeight=grain.b-.49+.48*(fine.b-.49);
        vec2 st=vec2(vBlock.x+.24*vBlock.y,vBlock.z-.89*vBlock.y);
        float coarse=texture(aggregates,vec3(st*.134,0.)).b-.49;
        grainHeight+=.81*coarse;
        float relief=field*face+(.36-.18*face)*grainHeight;
        vec3 albedo=mix(vec3(.289,.223,.149),vec3(.341,.278,.201),edge);
        float bands=sin(63.*line)+.6*sin(91.*line)+.8*sin(13.*line);
        albedo*=1.+.036*bands*(1.-.88*edge)*(1.-face*.69)*mainSlab;
        float streak=vBlock.z-1.03-.41*(vBlock.x+3.59)+.157*coarse;
        albedo*=1.-.19*(1.-smoothstep(0.,.14,abs(streak)))*(1.-mainSlab);
        float patina=texture(aggregates,vec3(st*.071+.24,1.)).b-.49;
        albedo*=1.+.48*patina-.13*coarse;
        float dust=1.-smoothstep(-.24,.37,vBlock.y+.15*grainHeight);
        albedo*=mix(1.,.77,dust);
        diffuseColor.rgb=albedo*clamp(exp2(3.6*relief),.22,1.74)*(1.-.56*split);
      `)
      .replace('#include <normal_fragment_maps>',`
        // Surface gradient in view metres. The relief and the illumination
        // rotate together, also when the headlights sweep across the beds.
        vec3 px=-dFdx(vViewPosition),py=-dFdy(vViewPosition);
        vec3 bx=cross(py,normal),by=cross(normal,px);
        float det=dot(px,bx);
        vec3 gradient=(dFdx(relief)*bx+dFdy(relief)*by)*sign(det)/max(abs(det),1.e-9);
        normal=normalize(normal-.012*gradient*inversesqrt(1.+.0012*dot(gradient,gradient)));
      `)
      .replace('#include <opaque_fragment>',`
        float facing=dot(inverseTransformDirection(normal,viewMatrix),normalize(vec3(-.38,.65,.57)));
        outgoingLight+=diffuseColor.rgb*vec3(.162,.112,.067)*(.73+.51*facing);
        #include <opaque_fragment>
      `)
  }
  const mesh=new THREE.Mesh(geo,material)
  mesh.name='Fish Creek • tilted sandstone and companion'
  mesh.position.set(...origin)
  mesh.receiveShadow=mesh.castShadow=true
  scene.add(mesh)
  return heightAt
}
