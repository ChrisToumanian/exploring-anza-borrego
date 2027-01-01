import * as THREE from 'three'
import {axle,width} from './drive.js'

// Two strips under the rear tyres, sampled against the same ground as suspension.
function tracks(scene,heightAt,pavement) {
  const limit=1800
  const geo=new THREE.BufferGeometry()
  const pos=new THREE.BufferAttribute(new Float32Array(limit*6*3),3)
  pos.setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('position',pos)
  const mask=document.createElement('canvas')
  mask.width=128;mask.height=128
  const ctx=mask.getContext('2d')
  const fade=ctx.createLinearGradient(0,0,128,0)
  for(const [x,a] of [[0,0],[.19,.7],[.32,.36],[.5,.62],[.68,.36],[.81,.7],[1,0]])fade.addColorStop(x,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=fade;ctx.fillRect(0,0,128,128)
  ctx.fillStyle='#ffffff75'
  for(let j=0;j<4;j++)for(let a=0;a<2;a++){
    ctx.save();ctx.translate(a?68:60,j*32+10);ctx.scale(a?1:-1,1)
    ctx.rotate(-.38); ctx.fillRect(0,0,41,11); ctx.restore()
  }
  const uv=[]
  for(let i=0;i<limit;i++)uv.push(0,0,0,1,1,0,1,0,0,1,1,1)
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  const mat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(mask),color:0x644432,transparent:true,opacity:.24,
    side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  mat.forceSinglePass=true
  geo.setDrawRange(0,0)
  const marks=new THREE.Mesh(geo,mat)
  marks.name='Tire impressions'
  marks.frustumCulled=false
  scene.add(marks)
  let last, index=0, count=0
  return (s)=>{
    if(s.airborne){last=undefined;return}
    const sin=Math.sin(s.heading),cos=Math.cos(s.heading)
    const x=s.x-sin*axle*.5,z=s.z+cos*axle*.5
    if(last&&Math.hypot(x-last.x,z-last.z)<.38)return
    const edges=[-width/2-.145,-width/2+.145,width/2-.145,width/2+.145].map(w=>{
      const u=x+w*cos,v=z+w*sin
      return pavement(u,v)>.08?null:[u,heightAt(u,v)+.018,v]
    })
    if(last){
      // Keep each strip independent so the outside tyre can leave a print
      // on the shoulder while the inside tyre is still on asphalt.
      pos.clearUpdateRanges()
      for(const i of [0,2]){
        const a=last.edges[i],b=edges[i],c=last.edges[i+1],d=edges[i+1]
        if(!a||!b||!c||!d)continue
        let k=index*6
        for(const p of [a,b,c,c,b,d])pos.setXYZ(k++,...p)
        pos.addUpdateRange(index*18,18)
        pos.needsUpdate=true
        count=Math.min(count+1,limit)
        index=(index+1)%limit
        geo.setDrawRange(0,count*6)
      }
    }
    last={x,z,edges}
  }
}

// A small periodic field breaks up the edges of advected dust. Each point
// samples a different patch and unfolds at its own pace as the air mixes.
function turbulence(){
  const n=128, field=new Float32Array(n*n)
  let seed=51477
  for(let f=4;f<=64;f*=2){
    const values=Float32Array.from({length:f*f},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      return seed/4294967296-.5
    })
    const gain=.8*Math.pow(4/f,.68)
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=i*f/n,v=j*f/n,x=Math.floor(u),y=Math.floor(v)
      const r=(x+1)%f,b=(y+1)%f
      const a=THREE.MathUtils.smoothstep(u-x,0,1)
      const top=THREE.MathUtils.lerp(values[x+y*f],values[r+y*f],a)
      const base=THREE.MathUtils.lerp(values[x+b*f],values[r+b*f],a)
      field[i+j*n]+=gain*THREE.MathUtils.lerp(top,base,THREE.MathUtils.smoothstep(v-y,0,1))
    }
  }
  const data=Uint8Array.from(field,t=>255*THREE.MathUtils.clamp(t+.5,0,1))
  const map=new THREE.DataTexture(data,n,n,THREE.RedFormat)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.minFilter=map.magFilter=THREE.LinearFilter
  map.needsUpdate=true
  return map
}

export function wake(scene,heightAt,pavement=()=>0) {
  const tracksAt=tracks(scene,heightAt,pavement)
  const count=144
  const seeds=Array.from({length:count},()=>({life:-1}))
  const geometry=new THREE.BufferGeometry()
  const pos=new THREE.BufferAttribute(new Float32Array(count*3),3)
  const size=new THREE.BufferAttribute(new Float32Array(count),1)
  const opacity=new THREE.BufferAttribute(new Float32Array(count),1)
  const eddy=new THREE.BufferAttribute(new Float32Array(count*3),3)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('amount',opacity)
  geometry.setAttribute('radius',size)
  geometry.setAttribute('eddy',eddy)
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{screen:{value:1},field:{value:turbulence()}},
    vertexShader:`attribute float amount,radius;uniform float screen;varying float alpha;
      attribute vec3 eddy;varying vec3 motion;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);
        motion=eddy;
        alpha=amount*smoothstep(1.4,4.2,-p.z);
        if(alpha<.0007){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
        gl_Position=projectionMatrix*p;gl_PointSize=clamp(screen*radius/max(.2,-p.z),1.,490.);}`,
    fragmentShader:`varying float alpha;
      varying vec3 motion;
      uniform sampler2D field;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float envelope=max(0.,1.-dot(p,p));
        vec2 flow=motion.xy+vec2(.21,-.14)*motion.z;
        float curl=texture2D(field,p*.39+flow).r;
        float grain=texture2D(field,p*.87-flow.yx+.2*curl).r;
        p.x+=(curl-.5)*.58;
        p.y=p.y*(1.06+.32*motion.z)+.23*p.x*(motion.y-.5)+(grain-.5)*.36;
        float body=clamp(1.-dot(p,p),0.,1.);
        float density=envelope*body*(.38+.92*curl+.4*grain);
        gl_FragColor=vec4(mix(vec3(.355,.25,.18),vec3(.69,.526,.384),grain),alpha*density);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const cloud=new THREE.Points(geometry,material)
  cloud.name='Wheel dust'
  cloud.frustumCulled=false
  cloud.renderOrder=3
  // Keep the same physical plume size in the chase view and cube reflections.
  const viewport=new THREE.Vector4()
  cloud.onBeforeRender=(renderer,scene,camera)=>{
    renderer.getCurrentViewport(viewport)
    material.uniforms.screen.value=.5*viewport.w*camera.projectionMatrix.elements[5]
  }
  scene.add(cloud)
  let cursor=0, amount=0, side=1, time=0
  return (dt,s)=>{
    tracksAt(s)
    time+=dt
    const gust=.92+.43*Math.sin(time*1.34)+.32*Math.sin(time*2.23)
    const crosswind=-.34+.29*Math.sin(time*.79)
    const drag=1-Math.exp(-dt*2.2)
    const speed=Math.abs(s.speed)
    if(!s.airborne)amount+=(Math.min(52,speed*3.5)+110*(s.landing??0))*dt
    while(amount>=1){
      amount--
      // Alternate contact patches even when a paved tyre emits nothing.
      side=-side
      const f=s.speed<0?axle*.5:-axle*.5
      const cs=Math.cos(s.heading),sn=Math.sin(s.heading)
      const x=s.x+cs*side*width*.5+sn*f,z=s.z+sn*side*width*.5-cs*f
      const dirt=1-pavement(x,z)
      if(dirt<=0)continue
      const slip=side*(.43+Math.random()*.95)
      const lift=Math.min(1,speed/14)
      Object.assign(seeds[cursor],{
        x,z,y:heightAt(x,z)+.13,life:1,duration:1.1+Math.random()*1.16,
        intensity:dirt*Math.min(1,speed/10)*(.087+.059*Math.random()+(s.brake??0)*.045+.116*(s.landing??0)),
        vx:gust*.2+cs*slip-sn*s.speed*.11,vz:crosswind*.2+sn*slip+cs*s.speed*.11,
        vy:.35+Math.random()*.58+.55*lift,scale:1.6+Math.random()*.96,
        u:Math.random(),v:Math.random()
      })
      cursor=(cursor+1)%count
    }
    let visible=false
    for(let i=0;i<count;i++){
      const p=seeds[i]
      if(p.life<=0)continue
      visible=true
      p.life=Math.max(0,p.life-dt/p.duration)
      // Loose sand initially follows the wheel wake. As that impulse dies
      // away, a shared crosswind carries the suspended fines downwind.
      const age=1-p.life
      const curl=Math.sin(5.4*age+p.u*6.28)
      p.vx+=(gust+.54*curl-p.vx)*drag
      p.vz+=(crosswind+.39*curl-p.vz)*drag
      p.vy+=(.14+.21*curl-p.vy)*drag
      p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt
      pos.setXYZ(i,p.x,p.y,p.z)
      eddy.setXYZ(i,p.u,p.v,age)
      size.setX(i,.58+age*(2.-age)*p.scale*1.84)
      opacity.setX(i,p.life*p.life*p.intensity*Math.min(1,age*23))
    }
    cloud.visible=visible
    pos.needsUpdate=size.needsUpdate=opacity.needsUpdate=eddy.needsUpdate=true
  }
}
