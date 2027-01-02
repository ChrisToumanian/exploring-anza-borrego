import * as THREE from 'three'
import {axle,width} from './drive.js'

// One bounded ring for firm prints, shallow sand ruts and wheelspin scuffs.
// Each firm strip uses one quad. In soft sand five narrower quads lift the
// loose shoulders without changing the terrain mesh or its texture budget.
function tracks(scene,heightAt,pavement,field) {
  const limit=3200
  const geo=new THREE.BufferGeometry()
  function stream(name,n){
    const attr=new THREE.BufferAttribute(new Float32Array(limit*4*n),n)
    attr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute(name,attr)
    return attr
  }
  const pos=stream('position',3),uv=stream('uv',2),rut=stream('rut',4)
  const indices=[]
  for(let i=0;i<limit*4;i+=4)indices.push(i,i+1,i+2,i+2,i+1,i+3)
  geo.setIndex(indices)
  // Blend against the actual ground radiance so the shaded foot of a
  // canyon and a sunlit wash do not get identical painted-on stripes.
  const mat=new THREE.ShaderMaterial({
    uniforms:{field:{value:field}},transparent:true,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    blending:THREE.CustomBlending,blendSrc:THREE.DstColorFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
    vertexShader:`attribute vec4 rut;
      varying vec2 at;
      varying vec4 stamp;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        at=uv;
        stamp=rut;
        stamp.y*=1.-smoothstep(19.,35.,length(p.xyz));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`uniform sampler2D field;
      varying vec2 at;
      varying vec4 stamp;
      void main(){
        float sand=stamp.x;
        float grain=texture2D(field,vec2(at.x*.19,at.y*.74)).r-.5;
        float r=abs(at.x)+grain*.095*sand;
        // The outer footprint widens while the tread remains tyre width.
        float tread=r*(1.+.38*sand);
        float phase=10.5*at.y-.55*tread;
        float rib=abs(fract(phase)-.5);
        float lug=(1.-smoothstep(.12,.22,rib))*smoothstep(.02,.16,tread)
          *(1.-smoothstep(.12,.48,fwidth(phase)));
        float shoulder=smoothstep(.23,.64,tread);
        float printMask=(1.-smoothstep(.64,1.,tread))*(.107+.044*shoulder+.07*lug);
        float crease=1.-smoothstep(.01,.18,abs(r-.61));
        float crest=1.-smoothstep(.00,.17,abs(r-.79));
        float sun=stamp.z*sign(at.x);
        float disturbed=sand*(1.+grain*.64);
        float dark=printMask*(1.+.34*sand)+disturbed*crease*(.10+.036*sun);
        float lip=disturbed*crest*(.125+.052*sun);
        // Destination receives its own colour times 1 - dark + lip.
        // Feather the two ends of isolated scuffs left by spinning tyres.
        float w=stamp.y*(1.-smoothstep(.47,1.,abs(stamp.w)+.18*r*r+grain*.15));
        gl_FragColor=vec4(vec3(1.,.90,.75)*lip*w,dark*w);
      }`
  })
  geo.setDrawRange(0,0)
  const marks=new THREE.Mesh(geo,mat)
  marks.name='Tire impressions'
  marks.frustumCulled=false
  scene.add(marks)
  let index=0,count=0
  const flat=[-1,1],shaped=[-1,-.79,-.61,.61,.79,1]
  function edge(x,z,cs,sn,depth,strength,phase){
    const half=.145+.055*depth
    if(pavement(x,z)>.08||pavement(x-cs*half,z-sn*half)>.08||pavement(x+cs*half,z+sn*half)>.08)return null
    return {x,z,cs,sn,half,depth,strength,phase}
  }
  function section(row,columns){
    return columns.map(u=>{
      const x=row.x+row.cs*u*row.half,z=row.z+row.sn*u*row.half
      const ridge=.016*row.depth+.025*Math.max(0,row.depth-1)
      const lip=Math.abs(u)===.79 ? ridge*(.81+.19*Math.sin(23*row.phase+u*7)) : 0
      return [x,heightAt(x,z)+.007+lip,z,u,row.phase,row.depth,row.strength,-.88*row.cs+.475*row.sn,row.cap??0]
    })
  }
  function strip(a,b){
    if(!a||!b||!(a.strength+b.strength))return
    const columns=Math.max(a.depth,b.depth)>.055 ? shaped : flat
    const l=section(a,columns),r=section(b,columns)
    for(let i=1;i<columns.length;i++){
      let k=index*4
      for(const v of [l[i-1],r[i-1],l[i],r[i]]){
        pos.setXYZ(k,v[0],v[1],v[2])
        uv.setXY(k,v[3],v[4])
        rut.setXYZW(k,v[5],v[6],v[7],v[8])
        k++
      }
      count=Math.min(limit,count+1)
      index=(index+1)%limit
    }
  }
  function imprint(a,b){
    if(!a||!b)return
    a.cap=-1
    b.cap=1
    strip(a,b)
  }
  function scuff(p,travel){
    // Limit an unmoving contact to a footprint and two wheelspin scuffs.
    if(!p.print || Math.hypot(p.x-p.print.x,p.z-p.print.z)>.36){
      p.print={x:p.x,z:p.z,travel:0,stages:0}
    }
    const print=p.print
    if(!travel){
      if(print.pressed||print.stages)return
      const half=.11+.095*p.depth
      const rest=f=>edge(p.x+p.sn*f,p.z-p.cs*f,p.cs,p.sn,p.depth,.48,f)
      imprint(rest(-half),rest(half))
      print.pressed=true
      return
    }
    print.travel+=travel
    if(print.stages>=2||print.travel<(print.stages?1.6:.19))return
    const end=print.stages ? .67 : .4
    const cross=f=>edge(p.x+p.dx*f,p.z+p.dz*f,p.cs,p.sn,p.depth,1-.32*p.depth,f)
    imprint(cross(-.18),cross(end))
    print.stages++
  }
  return (s,patches,travel)=>{
    const first=index
    for(const p of patches){
      if(s.airborne||s.bodyRotation||p.dirt<.92){p.last=p.print=null;continue}
      if(travel>0||(p.depth>.20&&Math.abs(s.speed)<.2))scuff(p,travel)
      // Only the rear tyres normally leave a visible tread on firm gravel.
      // A front tyre pushes up its own shallow lip when it finds soft sand.
      const pressure=p.front ? .50*THREE.MathUtils.smoothstep(p.depth,.025,.29) : 1-.24*p.depth
      const prev=p.last
      const distance=prev?Math.hypot(p.x-prev.x,p.z-prev.z):0
      if(prev&&distance<.30)continue
      const phase=prev&&distance<3.6 ? prev.phase+distance*(s.speed<0?-1:1) : 0
      const next=edge(p.x,p.z,p.cs,p.sn,p.depth,prev&&distance<3.6?pressure:0,phase)
      if(prev&&next&&distance<3.6&&(pressure||prev.strength)){
        // Bound spans on slow frames so a footprint cannot bridge a dip or
        // cut straight through a paved shoulder during a fast turn.
        const steps=Math.ceil(distance/.40)
        let a=prev
        for(let j=1;j<=steps;j++){
          const mix=k=>THREE.MathUtils.lerp(prev[k],next[k],j/steps)
          const b=j===steps?next:edge(mix('x'),mix('z'),mix('cs'),mix('sn'),mix('depth'),mix('strength'),mix('phase'))
          strip(a,b)
          a=b
        }
      }
      p.last=next
    }
    if(first===index)return
    for(const attr of [pos,uv,rut]){
      attr.clearUpdateRanges()
      const stride=4*attr.itemSize
      if(index<first)attr.addUpdateRange(first*stride,(limit-first)*stride)
      const start=index<first?0:first
      if(index>start)attr.addUpdateRange(start*stride,(index-start)*stride)
      attr.needsUpdate=true
    }
    geo.setDrawRange(0,count*6)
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
  const field=turbulence()
  const tracksAt=tracks(scene,heightAt,pavement,field)
  const dustCount=196, count=dustCount+112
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
    transparent:true,depthWrite:false,uniforms:{screen:{value:1},field:{value:field}},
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
        if(motion.z<0.){
          // Flying grit is small, opaque and angular, unlike suspended fines.
          float stone=1.-smoothstep(.52,1.,dot(p,p)+.31*abs(p.x+p.y));
          vec3 tint=mix(vec3(.067,.047,.037),vec3(.309,.227,.164),motion.x);
          gl_FragColor=vec4(tint*(.89-.3*p.y),alpha*stone);
        }else{
          vec2 flow=motion.xy+vec2(.21,-.14)*motion.z;
          float curl=texture2D(field,p*.39+flow).r;
          float grain=texture2D(field,p*.87-flow.yx+.2*curl).r;
          p.x+=(curl-.5)*.58;
          p.y=p.y*(1.06+.32*motion.z)+.23*p.x*(motion.y-.5)+(grain-.5)*.36;
          float body=clamp(1.-dot(p,p),0.,1.);
          float density=envelope*body*(.38+.92*curl+.4*grain);
          gl_FragColor=vec4(mix(vec3(.355,.25,.18),vec3(.69,.526,.384),grain),alpha*density);
        }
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
  let cursor=0, grit=dustCount, amount=0, side=1, time=0
  const patches=Array.from({length:4},(_,i)=>({budget:i*.25,side:i%2?1:-1,front:i<2}))
  function contacts(dt,s,slip,excess){
    const sn=Math.sin(s.heading),cs=Math.cos(s.heading)
    const tangent=Math.tan(s.steer??0), direction=Math.sign(slip?excess:s.speed)
    const kick=Math.min(1,Math.abs(excess)/10)
    const speed=Math.abs(s.speed)
    for(let i=0;i<4;i++){
      const p=patches[i]
      const right=p.side*width*.5, forward=(i<2?.5:-.5)*axle
      p.x=s.x+sn*forward+cs*right
      p.z=s.z-cs*forward+sn*right
      p.dirt=1-pavement(p.x,p.z)
      // Sink is in metres, from the same four contacts as the suspension.
      // Softness only influences spray where that particular tyre has sunk.
      // Past the ordinary 55 mm print, sand banks up along each side.
      // Widen the rut without growing the tread or the particle budget.
      const sink=s.sink?.[i]??0
      const deep=THREE.MathUtils.smoothstep(sink,.055,.161)
      p.depth=(THREE.MathUtils.clamp(sink/.055,0,1)+.68*deep)*p.dirt
      p.churn=Math.min(1,p.depth)*(.74+.26*(s.softness??0))
      if(p.dirt<=0)continue
      // Use the same Ackermann angle as the wheel rig. A tread running
      // faster than the centre of mass throws material opposite its travel.
      const yaw=s.heading+(i<2?Math.atan2(tangent,1-tangent*right/axle):0)
      p.cs=Math.cos(yaw)
      p.sn=Math.sin(yaw)
      p.dx=-direction*p.sn
      p.dz=direction*p.cs
      // Loose grains spill sideways from the shoulder, even without spin.
      // They stay lower and settle sooner than material thrown by slip.
      const roll=p.churn*Math.min(1,speed/6)
      const load=p.dirt*slip
      p.budget+=dt*(load*(8+9*kick)+roll*8)
      while(p.budget>=1){
        p.budget--
        const shoulder=p.side*.14*p.churn
        const x=p.x+.13*p.dx+shoulder*p.cs, z=p.z+.13*p.dz+shoulder*p.sn
        if(pavement(x,z)>.08)continue
        const y=heightAt(x,z)
        const spray=(1.2+3.7*kick)*(.74+Math.random()*.48)
        const scatter=p.side*(.42+Math.random()*1.14)
        const vx=p.dx*spray+cs*scatter, vz=p.dz*spray+sn*scatter
        Object.assign(seeds[cursor],{
          x,z,y:y+.095-.04*p.churn,life:1,duration:(1.06+Math.random()*.92)*(1-.25*p.churn),
          intensity:(load*(1+.19*p.churn)+.36*roll)*(.069+Math.random()*.054),vx,vz,
          vy:(.52+Math.random()*.74+kick*.48)*(1-.32*p.churn),scale:1.28+Math.random()*1.02,
          u:Math.random(),v:Math.random()
        })
        cursor=(cursor+1)%dustCount
        // Heavy grains leave with the same impulse and follow a short arc.
        // They use the same draw call but have their own bounded pool.
        for(let k=0;k<(kick>.55?2:1);k++){
          Object.assign(seeds[grit],{
            x,z,y:y+.072,life:1,duration:.62+Math.random()*.28,
            vx:vx*(.72+Math.random()*.65),vz:vz*(.72+Math.random()*.65),
            vy:(.76+Math.random()*1.62)*(1-.43*p.churn),
            scale:(.014+Math.random()*.031)*(1-.51*p.churn),
            intensity:.93*Math.sqrt(Math.min(1,load+.46*roll)),u:Math.random()
          })
          if(++grit===count)grit=dustCount
        }
      }
    }
  }
  return (dt,s)=>{
    const excess=(s.wheelSpeed??s.speed)-s.speed
    const slip=s.airborne?0:(s.slip??0)*Math.min(1,Math.abs(excess)/.75)
    if(!s.airborne&&!s.bodyRotation)contacts(dt,s,slip,excess)
    tracksAt(s,patches,Math.abs(excess)*slip*dt)
    time+=dt
    const gust=.92+.43*Math.sin(time*1.34)+.32*Math.sin(time*2.23)
    const crosswind=-.34+.29*Math.sin(time*.79)
    const drag=1-Math.exp(-dt*2.2)
    const speed=Math.abs(s.speed)
    if(!s.airborne&&!s.bodyRotation)amount+=(Math.min(52,speed*3.5)+110*(s.landing??0))*dt
    while(amount>=1){
      amount--
      // Alternate contact patches even when a paved tyre emits nothing.
      side=-side
      const {x,z,dirt,churn}=patches[(s.speed<0?0:2)+(side>0?1:0)]
      const cs=Math.cos(s.heading),sn=Math.sin(s.heading)
      if(dirt<=0)continue
      const spread=side*(.43+Math.random()*.95)*(1+.31*churn)
      const lift=Math.min(1,speed/14)
      Object.assign(seeds[cursor],{
        x,z,y:heightAt(x,z)+.13,life:1,duration:1.1+Math.random()*1.16,
        intensity:dirt*(1+.20*churn)*Math.min(1,speed/10)*(.087+.059*Math.random()+(s.brake??0)*.045+.116*(s.landing??0)),
        vx:gust*.2+cs*spread-sn*s.speed*.11,vz:crosswind*.2+sn*spread+cs*s.speed*.11,
        vy:(.35+Math.random()*.58+.55*lift)*(1-.18*churn),scale:1.6+Math.random()*.96,
        u:Math.random(),v:Math.random()
      })
      cursor=(cursor+1)%dustCount
    }
    let visible=false
    for(let i=0;i<count;i++){
      const p=seeds[i]
      if(p.life<=0)continue
      visible=true
      p.life=Math.max(0,p.life-dt/p.duration)
      if(i>=dustCount){
        p.x+=p.vx*dt
        p.z+=p.vz*dt
        p.y+=dt*(p.vy-4.905*dt)
        p.vy-=9.81*dt
        if(p.y<=heightAt(p.x,p.z))p.life=0
        pos.setXYZ(i,p.x,p.y,p.z)
        eddy.setXYZ(i,p.u,0,-1)
        size.setX(i,p.scale)
        opacity.setX(i,Math.min(1,p.life*4)*p.intensity)
        continue
      }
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
    if(visible)pos.needsUpdate=size.needsUpdate=opacity.needsUpdate=eddy.needsUpdate=true
    return visible
  }
}
