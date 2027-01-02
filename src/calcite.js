import * as THREE from 'three'
import {randomFor} from './flora.js'
import {ledgeHeight} from './ledge-height.js'

const {sin,cos,min,max,abs,floor,PI}=Math
const clamp=x=>min(1,max(0,x))

// The two materials have very different highlights. Keep the chips and
// veins opaque and batch each material once, reusing the desert grain.
function batch(group,grain,name,stone){
  const {x,z}=group.position
  const xyz=[],rgb=[],uv=[],indices=[]
  const c=new THREE.Color()
  function point(a,b,d,tint,light,p,q){
    c.set(tint)
    const i=xyz.length/3
    xyz.push(a-x,b,d-z)
    rgb.push(c.r*light,c.g*light,c.b*light)
    if(stone)uv.push(p*.94,q*1.66)
    else uv.push(3.9*(a-x+.47*(d-z)),3.9*(b-342+.52*(d-z)-.19*(a-x)))
    return i
  }
  function quad(a,b,c,d){indices.push(a,b,d,d,b,c)}
  function finish(){
    const geo=new THREE.BufferGeometry()
    geo.setIndex(indices)
    for(const [key,values,stride] of [['position',xyz,3],['color',rgb,3],['uv',uv,2]])
      geo.setAttribute(key,new THREE.Float32BufferAttribute(values,stride))
    geo.computeVertexNormals()
    const material=new THREE.MeshStandardMaterial({
      map:grain??null,bumpMap:grain??null,bumpScale:stone?.012:.00054,
      roughness:stone?.93:.43,vertexColors:true,flatShading:!stone
    })
    const mesh=new THREE.Mesh(geo,material)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name=name
    group.add(mesh)
    return ledgeHeight({geo,x,z})
  }
  return {point,quad,indices,finish}
}

// Each chart follows the long axis of an observed break in the 0.5 m
// ground model. Its second coordinate increases up the exposed bank.
function frame(x,z,dx,dz){
  const s=Math.hypot(dx,dz)
  return (u,v)=>[x+(u*dx+v*dz)/s,z+(u*dz-v*dx)/s]
}

// Use the same quarry and gravel as the surrounding desert. Project
// across all three faces of the steep excavations, even on broken lips.
function weatherCuts(material,aggregate){
  material.onBeforeCompile=shader=>{
    shader.uniforms.mineGrain={value:aggregate}
    const link='varying vec3 vMine;\n'
    shader.vertexShader=link+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vMine=position-vec3(0.,342.,0.);
    `)
    shader.fragmentShader=link+'uniform highp sampler2DArray mineGrain;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 faceN=inverseTransformDirection(normalize(vNormal),viewMatrix);
        vec3 amount=faceN*faceN;
        amount*=amount;
        amount/=max(.01,dot(amount,vec3(1.)));
        vec3 q=vMine*.33;
        vec3 stone=amount.x*texture(mineGrain,vec3(q.zy,1.)).rgb
                  +amount.y*texture(mineGrain,vec3(q.xz,0.)).rgb
                  +amount.z*texture(mineGrain,vec3(q.xy,1.)).rgb;
        vec2 uv=vec2(vMine.x-.72*vMine.z,vMine.y+.49*vMine.z+.19*vMine.x);
        float fines=texture(mineGrain,vec3(uv*1.175,2.)).b-.49;
        float cut=dot(stone,vec3(.22,.42,.36))-.49;
        float strata=vMine.y+.19*vMine.x-.08*vMine.z+.14*cut+.05*fines;
        float breakage=(1.-smoothstep(.01,.12,abs(fract(strata*2.5)-.5)))*smoothstep(.03,.19,.045-cut);
        float depth=cut+.31*fines-.084*breakage;
        // Dust settles on upward-facing ledges. Match the brighter sand
        // around the roadside lenses while keeping the trench walls darker.
        float dust=smoothstep(.27,.91,faceN.y);
        vec3 host=mix(vec3(.67,.74,.77),vec3(1.21,1.13,.98),dust);
        diffuseColor.rgb*=host*clamp(exp2((3.7-1.18*dust)*depth),.29,1.78);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 px=-dFdx(vViewPosition),py=-dFdy(vViewPosition);
        vec3 bx=cross(py,normal),by=cross(normal,px);
        float det=dot(px,bx);
        vec3 grad=(dFdx(depth)*bx+dFdy(depth)*by)*sign(det)/max(abs(det),1.e-9);
        normal=normalize(normal-.048*grad*inversesqrt(1.+.004*dot(grad,grad)));
      `)
  }
}

export function calciteMine(group,ground,grain,aggregate){
  // The mine may arrive before its local survey. A flat placeholder or
  // coarse fallback cannot support the two exposed sides of this cut.
  const rim=min(ground(32806,-34801),ground(32814,-34803))
  if(!(rim-ground(32810,-34802)>1))return {group,top:()=>-Infinity}
  const random=randomFor(32814,-34748,497)
  const stone=batch(group,grain,'Weathered mine cuts',true)
  const mineral=batch(group,grain,'Calcite veins and cleavage fragments',false)
  const bank=frame(32832.96,-34769.4,36.42,-11.69)
  const wall=frame(32795,-34731,-1,-.90)
  const east=frame(32810,-34802,.49,1)
  const west=frame(32810,-34802,-.49,-1)
  // Use the ground model as the excavation itself. A low skin adds
  // sandstone lips, darker abandoned pockets and broken vertical joints.
  // Sink its scalloped perimeter into the survey on all four sides.
  function face(chart,start,length,mid,span,rise,n,m){
    const phase=2*PI*random()
    const holes=Array.from({length:Math.ceil(length*.9)},()=>[
      length*random(),.17+.64*random(),.19+.48*random(),.08+.13*random()
    ])
    for(let i=0;i<=n;i++){
      const u=length*i/n
      const offset=.09*sin(.98*u+phase)+.034*sin(3.46*u)
      const width=.88+.12*sin(1.42*u)+.067*cos(3.2*u+phase)
      for(let j=0;j<=m;j++){
        const t=j/m
        const v=mid+span*(offset+width*(t-.5))
        const [x,z]=chart(start+u,v)
        let hollow=0
        for(const [a,b,w,h] of holes){
          if(abs(u-a)<w)hollow=max(hollow,1-((u-a)/w)**2-((t-b)/h)**2)
        }
        const base=ground(x,z)
        const bedding=(base-340)*6-.44*u+.66*sin(.8*u+phase)+.26*sin(3*u)
        const joint=max(0,1-4*abs(sin(u*2.39-.44*t+1.13*sin(u*1.38+phase))))
        const ledge=.37+.21*sin(bedding)+.117*cos(2*bedding)+.2*sin(u*3+phase)
        const border=clamp(min(i,n-i,j,m-j)*.42)
        // The west face is a large surveyed escarpment. Expose only
        // small lenses along its two fractures, below the skyline.
        const fault=min(abs(start+u+5.31),abs(start+u+13.18))
        const lens=chart===wall?clamp(1.48-.61*fault-.74*abs(v-1.25)):
          chart===bank?clamp(1.12-.43*cos(1.48*u+phase)-.23*cos(4.5*u+6*t)):1
        const high=rise*(ledge-.41*joint-.52*hollow+.29*(random()-.5))
        const y=base+border*high-(1-border)*.78-(1-lens)*(chart===wall?1.63:.39)
        const shade=(.73+.21*random())*(.73+.27*border)*(1-.43*hollow-.24*joint)
        const tint=sin(bedding-.5)>.48?0xc5a68a:cos(.84*u+phase)>.06?0xb99b82:0xba9e87
        // Use the strike and climb of each cut as texture coordinates.
        // The old fixed diagonal projection collapsed on the road bend.
        const k=stone.point(x,y,z,tint,shade,u,v+.72*(base-340))
        if(i&&j)stone.quad(k-m-2,k-1,k,k-m-1)
      }
    }
  }
  face(bank,-3.4,8,5.19,3.84,.29,39,15)
  face(bank,5.1,10.8,5.46,4.49,.43,57,19)
  face(bank,18.6,6.6,4.91,3.28,.24,29,13)
  face(wall,-17.7,20.4,1.44,3.09,.58,74,20)
  face(east,-3.8,10.8,1.59,1.96,.76,57,27)
  face(west,-6.3,9.7,1.43,1.87,.69,54,27)
  const ledge=stone.finish()
  if(aggregate)weatherCuts(group.children[0].material,aggregate)
  const surface=(x,z)=>max(ledge(x,z),ground(x,z))

  // Project short broken veins back onto the actual rendered bank. A
  // fractured middle with occasional missing sections leaves empty pockets
  // between the pale shoulders of each seam.
  function seam(chart,start,lo,hi,drift,thick,steps){
    const phase=random()*6
    for(let i=0;i<=steps;i++){
      const t=i/steps,v=lo+(hi-lo)*t
      const u=start+t*drift+.048*sin(13*t+phase)+.022*sin(t*31)+.02*(random()-.5)
      const edge=clamp(min(i,steps-i)*.5)
      const open=clamp(.72+1.1*sin(t*16+phase)+.59*cos(t*26))
      const w=thick*(.26+1.34*random())*(.34+.66*edge)
      const fracture=clamp(.82+1.17*sin(t*23+phase)+.53*sin(t*53))
      for(let j=0;j<=4;j++){
        const [x,z]=chart(u+(j-2)*w*.5,v)
        const ridge=j===1||j===3
        const depth=ridge?(.033+.093*random())*fracture-.015:j===2?.019-open*.102:-.096
        const y=surface(x,z)+edge*depth-(1-edge)*.089
        const shade=(.57+.38*random())*(ridge?1:.5)
        const tint=j===2&&open>.3?0x625143:ridge&&fracture>.47?0xcfc5ab:0xb39a88
        const k=mineral.point(x,y,z,tint,shade)
        if(i&&j)mineral.quad(k-6,k-5,k,k-1)
      }
    }
  }
  seam(bank,9.4,3.98,7.08,.73,.154,38)
  seam(bank,9.78,5.67,6.84,-.72,.068,17)
  seam(bank,11.85,4.44,5.89,.43,.073,17)
  seam(bank,1.1,4.6,6.12,-.32,.083,16)
  seam(wall,-4.85,.36,2.41,-.96,.177,35)
  seam(wall,-5.39,1.53,2.1,.94,.095,15)
  seam(wall,-12.94,.78,2.1,.49,.127,21)
  seam(east,1.84,.93,2.32,.49,.135,25)
  seam(west,-2.35,.86,1.93,.18,.102,22)

  const light=[0xcac1ad,0xc1bcb2,0xb9ac93,0xc6b69b,0xdad1bf]
  const sand=[0xb2967d,0x92796b,0xa38770,0x918479]
  const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
  function chip(x,z,size,white){
    const palette=white?light:sand,tint=palette[floor(random()*palette.length)]
    const y=surface(x,z)
    const yaw=2*PI*random(),tilt=(random()-.5)*1.5
    const thick=.095+random()*.21,span=.19+.32*random()
    const corners=[]
    // Cleavage fragments have three pairs of inclined, parallel planes.
    // Clip one of the corners on the larger pieces to break the outline.
    for(let j=0;j<8;j++){
      const a=j&1?.5:-.5,b=j&2?thick:-thick,c=j&4?span:-span
      const u=size*(a+.31*b+.23*c),v=size*(b+.29*c-.04),d=size*(c+.09*sin(j*31+yaw))
      const s=d*cos(tilt)-v*sin(tilt)
      corners.push([x+u*cos(yaw)+s*sin(yaw),y+v*cos(tilt)+d*sin(tilt),z+s*cos(yaw)-u*sin(yaw)])
    }
    const cut=size>.085
    if(cut)for(const j of [3,5,6]){
      const amount=.31+.41*random()
      corners[8+j]=corners[7].map((p,k)=>p+amount*(corners[j][k]-p))
    }
    function plane(points){
      const value=.72+.32*random()
      let first
      for(let i=0;i<points.length;i++){
        const p=corners[points[i]]
        const k=mineral.point(...p,tint,value*(.78+.22*clamp(.56+(p[1]-y)/size)))
        if(i===0)first=k
        if(i>1)mineral.indices.push(first,k-1,k)
      }
    }
    for(const f of faces){
      const i=cut?f.indexOf(7):-1
      if(i<0)plane(f)
      else plane([...f.slice(0,i),8+f[(i+3)%4],8+f[(i+1)%4],...f.slice(i+1)])
    }
    if(cut)plane([11,14,13])
  }
  // Aprons of shattered material below the exposed banks. The road's
  // centre and the walkable bottoms of both cuts are left open.
  function apron(chart,a,b,w,d,count){
    for(let i=0;i<count;i++){
      const theta=random()*2*PI,r=random()**.68
      const [x,z]=chart(a+w*r*cos(theta),b+d*r*sin(theta))
      const white=random()<.45
      const size=.021+(white?.105:.152)*random()**3*(1-.47*r)
      chip(x,z,size,white)
    }
  }
  apron(bank,1.4,3.81,4.63,1.02,32)
  apron(bank,9.52,3.76,4.31,1.04,76)
  apron(bank,13.24,4.68,2.57,1.27,30)
  apron(bank,21.46,3.88,3.52,1.12,42)
  apron(wall,-7.6,-.37,9.31,.46,38)
  apron(east,2.3,.86,4.15,.28,34)
  apron(west,-1.1,.79,3.81,.23,31)

  // Dark varnished rubble survives above the pale cuts. A broken stone
  // has an irregular five-sided foot and two offset high points. Most
  // have only a few centimetres exposed. Bury the foot on every side.
  const varnish=[0x392d2b,0x42383a,0x534039,0x62483a,0x56453a,0x735a46]
  function cobble(x,z,r){
    const y=surface(x,z),tint=varnish[floor(random()*varnish.length)]
    const a=random()*PI*2,dx=cos(a),dz=sin(a)
    const aspect=.51+.39*random(),height=min(.215,r*(.6+.42*random()))
    function corner(u,v,rise,shade){
      const px=x+dx*u-dz*v,pz=z+dz*u+dx*v
      const h=surface(px,pz)
      const top=rise>0?min(y+rise,h+.22):min(y,h)+rise
      return mineral.point(px,top,pz,tint,shade)
    }
    const left=corner(-.27*r,.07*r,height*(.63+.37*random()),.89)
    const right=corner(.27*r,-.045*r,height*(.62+.38*random()),1.04)
    const first=right+1
    for(let i=0;i<5;i++){
      const angle=2*PI*(i+.27*(random()-.5))/5,size=r*(.77+.39*random())
      const k=corner(cos(angle)*size,sin(angle)*size*aspect,-.28*r,.42+.24*random())
      mineral.indices.push(i===4?first:k+1,k,i===0||i===4?right:left)
    }
    mineral.indices.push(first+1,right,left,first+4,left,right)
  }

  // Find the transition from steep face to flatter ground at each
  // station. The excavated trench width changes by metres along its run.
  // Place short, uneven remnants just above that break, with some gaps.
  function cap(chart,start,end,from,to,groups,count){
    for(let i=0;i<groups;i++){
      const u=start+(end-start)*(i+random())/groups
      let crest=from,best=-Infinity
      const h=v=>ground(...chart(u,v))
      for(let v=from;v<=to;v+=.25){
        const y=h(v)
        const score=y-h(v-.94)-1.6*abs(h(v+.72)-y)
        if(score>best){best=score;crest=v}
      }
      const spread=.27+.52*random()
      for(let j=0;j<count;j++){
        const a=u+(2*random()-1)*spread,b=crest-.04+1.38*random()**2
        const [x,z]=chart(a,b)
        const r=j?.036+.118*random()**2:.105+.184*random()**2
        if(abs(ground(...chart(a,b+r))-ground(...chart(a,b-r)))>r*1.42)continue
        cobble(x,z,r)
      }
    }
  }
  cap(east,-5.2,8.8,1.65,4.1,27,7)
  cap(west,-6.4,5.8,1.65,4.1,26,7)
  cap(wall,-17,2.2,2,4.15,23,6)
  cap(bank,-3,26,7,12,24,6)
  // Small fragments trail down onto the bench and the two trench toes.
  for(const [chart,u,v,w,d,count] of [[bank,10.1,4.14,4.6,1.14,54],
    [bank,1.23,4.27,3.7,1.25,24],[east,2,.65,4.4,.19,23],[west,-1,.63,4,.18,23]]){
    for(let j=0;j<count;j++){
      const [x,z]=chart(u+w*(2*random()-1),v+d*(2*random()-1))
      cobble(x,z,.024+.105*random()**3)
    }
  }
  const pieces=mineral.finish()
  return {group,top:(x,z)=>max(ledge(x,z),pieces(x,z))}
}
