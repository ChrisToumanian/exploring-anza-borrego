import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'
import {maximum} from './graphics.js'

// Reconstruct view-space positions from the main depth buffer. This keeps
// contact shadows aligned with displaced terrain, moving wheels and plants.
const depth=`
  varying vec2 uv0;
  uniform sampler2D depths;
  uniform vec2 pixel,frustum;
  uniform float nearZ,ratio;
  ivec2 bounded(ivec2 p) {
    return clamp(p,ivec2(0),textureSize(depths,0)-1);
  }
  float rangeAt(ivec2 p) {
    return nearZ/(1.-texelFetch(depths,bounded(p),0).r*ratio);
  }
  vec3 pointAt(ivec2 p){
    vec2 st=(vec2(p)+.5)*pixel;
    return vec3((st*2.-1.)*frustum,-1.)*rangeAt(p);
  }
`
const vertexShader=`
  varying vec2 uv0;
  void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }
`
const occlusion=depth+`
  vec3 delta(vec3 p,ivec2 center,ivec2 v){
    vec3 a=pointAt(center+v)-p,b=p-pointAt(center-v);
    // For a continuous wall use the central slope. Choosing the side
    // nearer the eye at every ridge biases the whole face towards
    // the viewer, especially when looking down a narrow gorge.
    vec3 nearSide=abs(a.z)<abs(b.z)?a:b;
    float limit=max(.016,abs(nearSide.z)*.54+length(nearSide.xy)*.69);
    return mix(.5*(a+b),nearSide,smoothstep(.56*limit,1.5*limit,abs(a.z-b.z)));
  }
  void main(){
    // Sample a definite full-resolution texel. A half-size UV lies on a
    // texel edge and can round either way across an entire screen column.
    ivec2 center=bounded(ivec2(gl_FragCoord.xy)*2);
    vec3 p=pointAt(center);
    float z=-p.z;
    if(z>420.){
      gl_FragColor=vec4(1.,z,0.,1.);
      return;
    }
    // At close range use a wider normal footprint. An individual rock
    // triangle or tread should not cast an entire metre of occlusion.
    int span=int(clamp(22./z,1.,7.));
    vec3 n=normalize(cross(delta(p,center,ivec2(span,0)),delta(p,center,ivec2(0,span))));
    // Use a second footprint for the longer AO rays. A 15 cm chip
    // cannot turn an entire metre of open sky into shadow.
    int broad=max(span,int(clamp(.085/(pixel.y*frustum.y*z),2.,16.)));
    vec3 patchN=normalize(cross(delta(p,center,ivec2(broad,0)),delta(p,center,ivec2(0,broad))));
    float trust=smoothstep(3.5,7.5,z)*smoothstep(.42,.86,dot(patchN,n));
    patchN=mix(n,patchN,.93*trust);
    // Spiral of samples with a short bias, a widening footprint for distant
    // cliffs and a maximum reach to avoid halos beyond the silhouette.
    float spin=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec2 dir=vec2(cos(spin),sin(spin));
    float radius=clamp(.96+.028*z,.8,11.);
    vec2 scale=vec2(radius)/(2.*z*frustum*pixel);
    float sum=0.;
    for(int i=0;i<18;i++) {
      float stepSize=(float(i)+1.)/18.;
      ivec2 tap=bounded(center+ivec2(round(dir*scale*(.035+.965*stepSize*stepSize))));
      vec3 v=pointAt(tap)-p;
      float r2=dot(v,v);
      vec3 normal=mix(n,patchN,smoothstep(.015,.11,r2));
      float cosine=(dot(v,normal)-.001*z)*inversesqrt(r2+.00001);
      sum+=max(cosine-.035,0.)*max(0.,1.-r2/(radius*radius));
      dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
    }
    float ao=max(.49,1.-sum*mix(.049,.135,smoothstep(4.,16.,z))*(1.-smoothstep(190.,420.,z)));
    gl_FragColor=vec4(ao,z,0.,1.);
  }
`
const finish=depth+`
  uniform sampler2D rendered,contact;
  uniform bool useContact,useGlow;
  void main(){
    vec3 c=texture2D(rendered,uv0).rgb;
    ivec2 here=ivec2(gl_FragCoord.xy);
    float z=useContact?rangeAt(here):421.;
    if(useContact&&z<420.){
      // Depth-aware reconstruction prevents the car from darkening the sky.
      float wSum=.05,occ=.05;
      for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
        ivec2 tap=clamp(here/2+ivec2(x,y),ivec2(0),textureSize(contact,0)-1);
        vec2 off=vec2(tap*2-here)*.65;
        vec2 s=texelFetch(contact,tap,0).rg;
        float w=(1.-smoothstep(.003,.034,abs(z-s.g)/z))/(1.+dot(off,off));
        occ+=s.r*w;
        wSum+=w;
      }
      c*=occ/wSum;
    }
    // Short highlight scatter around headlights, bright glass and the sun.
    vec3 glow=vec3(0.);
    vec2 dir=vec2(1.,0.);
    if(useGlow)for(int i=0;i<12;i++){
      vec3 tap=textureLod(rendered,uv0+pixel*dir*(1.65+.8*float(i)),0.).rgb;
      glow+=min(max(tap-vec3(1.45),vec3(0.)),vec3(8.));
      dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
    }
    c+=glow*.011;
    vec2 q=uv0-.5;
    c*=1.06-.37*dot(q,q);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    vec3 rgb=gl_FragColor.rgb;
    rgb+=.14*(rgb-.5)*4.*rgb*(1.-rgb);
    rgb=mix(vec3(dot(rgb,vec3(.24,.68,.08))),rgb,1.07);
    gl_FragColor.rgb=rgb+.0035*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5);
  }
`

export function createFilm(renderer,camera){
  if(!renderer.extensions.has('EXT_color_buffer_float'))return scene=>{
    renderer.render(scene,camera)
    return renderer.info.render
  }
  const frame=new T.WebGLRenderTarget(1,1,{
      type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),samples:maximum.samples
  })
  const ao=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthBuffer:false,format:T.RGFormat,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter
  })
  const size=new T.Vector2(),pixel=new T.Vector2(),frustum=new T.Vector2()
  const uniforms={depths:{value:frame.depthTexture},rendered:{value:frame.texture},
    contact:{value:ao.texture},pixel:{value:pixel},frustum:{value:frustum},
    useContact:{value:true},useGlow:{value:true},
    nearZ:{value:camera.near},ratio:{value:1-camera.near/camera.far}}
  const pass=fragmentShader=>new FullScreenQuad(new T.ShaderMaterial({
    uniforms,fragmentShader,vertexShader,depthTest:false,depthWrite:false
  }))
  const ambient=pass(occlusion),output=pass(finish)
  return (scene,preset=maximum)=>{
    // Keep the HDR colour grade at every level. Dropping multisampling
    // or AO also releases the corresponding attachments while paused.
    if(frame.samples!==preset.samples){
      frame.dispose()
      frame.samples=preset.samples
    }
    uniforms.useContact.value=preset.ao
    uniforms.useGlow.value=preset.glow
    renderer.getDrawingBufferSize(size)
    if(frame.width!==size.x || frame.height!==size.y || !pixel.x) {
      frame.setSize(size.x,size.y)
      pixel.set(1/size.x,1/size.y)
    }
    // Projection changes during optical zoom even at a fixed resolution.
    const y=Math.tan(camera.fov*Math.PI/360)
    frustum.set(y*camera.aspect,y)
    renderer.setRenderTarget(frame)
    renderer.render(scene,camera)
    const {calls,triangles}=renderer.info.render
    if(preset.ao){
      ao.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2))
      uniforms.contact.value=ao.texture
      renderer.setRenderTarget(ao)
      ambient.render(renderer)
    }else if(uniforms.contact.value){
      ao.dispose()
      uniforms.contact.value=null
    }
    renderer.setRenderTarget(null)
    output.render(renderer)
    return {calls,triangles}
  }
}
