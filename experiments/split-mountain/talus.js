import * as T from 'three'
import routes from '../../src/dirt-paths.js'
import {clast} from '../../src/clasts.js'
import {randomFor,stoneGrain} from '../../src/flora.js'
import {roadClearance} from '../../src/road-clearance.js'

// The rocky wedges against the bank in DSC_1817 and DSC_3919. The base
// game already supplies the big fallen blocks. Add much finer broken
// stone below the source bed and pebbles on the rims of the gravel bars.
const {abs,cos,sin,floor,hypot,min,max}=Math
const ease=(lo,hi,x)=>T.MathUtils.smoothstep(x,lo,hi)
const reach=36,step=1.6
const up=new T.Vector3(0,1,0)

// Walk the survey at constant intervals regardless of OSM vertex spacing.
// Smooth the ray directions at sharp turns so consecutive cross sections
// neither leave a bald corner nor converge into a single pile.
function sections(){
  const points=routes.find(r=>r.name==='Fish Creek Wash').points
  const samples=[]
  let t=0
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[a,b]=points[i]
    const length=hypot(a-x,b-z)
    for(;t<length;t+=step)samples.push([x+(a-x)*t/length,z+(b-z)*t/length])
    t-=length
  }
  const rows=[]
  for(let i=3;i<samples.length-3;i++){
    const [x,z]=samples[i]
    if(x<31930||x>33350||z< -4500||z> -100)continue
    const [a,b]=samples[i-3],[c,d]=samples[i+3]
    const span=hypot(a-c,b-d)
    if(span<1)continue
    rows.push({x,z,u:(b-d)/span,v:(c-a)/span,i})
  }
  return rows
}

// Start on the wash and stop at the first distinct break in slope. Estimate
// the local bank direction from the terrain, including when the mapped
// driving line cuts obliquely across a bend.
function toe(x,z,u,v,height){
  const y0=height(x,z)
  let low=y0
  for(let r=4;r<=39;r++){
    const y=height(x+u*r,z+v*r)
    low=min(low,y)
    if(y-low<1.35)continue
    const h=height(x+u*(r-2),z+v*(r-2))
    if(y-h<.94)continue
    if(h>y0+2.1)return
    let a=r-2,b=r
    for(let j=0;j<5;j++){
      const s=(a+b)*.5
      if(height(x+u*s,z+v*s)>h+.19)b=s
      else a=s
    }
    const px=x+u*a,pz=z+v*a
    const dx=height(px-1.5,pz)-height(px+1.5,pz)
    const dz=height(px,pz-1.5)-height(px,pz+1.5)
    const rise=hypot(dx,dz)
    if(rise<1.32||dx*u+dz*v>-.4*rise)return
    return {x:px,z:pz,u:dx/rise,v:dz/rise,rise}
  }
}

// Fit to a footprint rather than just its centre. A small stone on a
// steeply banked triangle needs to turn with the ground or stay buried.
function footing(height,x,z,w,gradeLimit=.47){
  const r=.49*w+.017,y=height(x,z)
  const l=height(x-r,z)-y,b=height(x,z-r)-y
  const a=height(x+r,z)-y,d=height(x,z+r)-y
  const dx=(l-a)/(2*r),dz=(b-d)/(2*r)
  const bend=max(abs(l+a),abs(d+b))*.5
  if(!Number.isFinite(y)||dx*dx+dz*dz>gradeLimit||bend>.14*w+.003)return
  return {y,dx,dz,bend}
}

// Follow the deposit from the first low, convex rise up onto the broader
// shelf (DSC_3921). Let bars reach the foot of the bank where the wash is
// narrow. Stop at a steep cut rather than sampling a terrace behind it.
function crest({x,z,u,v},side,base,height,random){
  const at=r=>height(x+u*r*side,z+v*r*side)-base
  let best=-1,radius,rise,edge
  for(let r=4.25+.61*random();r<17;r+=.75){
    const y=at(r)
    if(y>1.42)break
    if(y<-.18)continue
    const a=at(r-.65),b=at(r+.65)
    if(b-a>.68)break
    if(abs(a-b)>.42)continue
    edge=r
    const weight=ease(-.045,.29,y)+.46*ease(-.07,.09,y-.5*(a+b))
      -.59*ease(.11,.38,abs(a-b))-.07*max(0,r-9)+.55*random()
    if(weight>best){best=weight;radius=r;rise=y}
  }
  if(radius)return {radius,edge,strength:ease(.004,.24,rise)}
}

// Most of the bar is dusted grey or buff. A small fraction of pale broken
// faces and dark volcanic inclusions survive the same fine coating of silt.
function cobbleColour(random,tone){
  const mineral=random()
  const colour=mineral<.12?new T.Color(.134,.113,.091):
    mineral<.28?new T.Color(.298,.208,.142):
    mineral<.61?new T.Color(.229,.211,.183):
    mineral<.91?new T.Color(.322,.28,.232):new T.Color(.421,.386,.341)
  return colour.multiplyScalar(tone*(.77+.39*random()))
}

function shingle(out,row,side,land,blocked){
  const {x,z,u,v,i}=row
  const random=randomFor(i,side,34961)
  const patch=ease(.15,.97,.45+.32*sin(i*.133+5*side)+.27*cos(i*.43+side))
  // Quiet reaches occasionally retain little pockets of pea gravel beside
  // the swept lane. Larger piles require a raised shelf in the survey.
  const fringe=(i+side)%3!==0
  if(random()>(fringe?.135+.28*patch:.38+.79*patch))return
  const base=land.heightAt(x,z)
  const bed=fringe?{radius:3.87+1.61*random(),edge:6,strength:0}:crest(row,side,base,land.heightAt,random)
  if(!bed)return
  const {radius,edge,strength}=bed
  const mounds=fringe?1:floor((.68+.57*patch)*(2.2+5.5*strength))
  const span=fringe?.68:2.1+2.35*random()
  const spread=fringe?.38:min(1.1+.36*(edge-4),1.2+2.9*strength)
  const skew=random()-.5
  const tone=.86+.18*random()
  const start=out.length

  function deposit(px,pz,w,origin){
    if(blocked(px,pz,.24+.84*w))return
    // Preserve a distinct core but allow shoulders of neighbouring stones
    // to overlap where the smaller pieces have lodged in a hollow.
    for(let k=origin;k<out.length;k++){
      const other=out[k]
      if((px-other.x)**2+(pz-other.z)**2<(.217*(w+other.w))**2)return
    }
    const fit=footing(land.heightAt,px,pz,w)
    if(!fit||abs(fit.y-base)>1.47||fit.dx*fit.dx+fit.dz*fit.dz>.145)return
    const length=w*(.43+.54*random()),height=w*(.45+.57*random())
    const yaw=random()*Math.PI,colour=cobbleColour(random,tone)
    const rounded=.08+.58*random(),burial=height*(.038+.138*random()**1.5)
    out.push({...fit,x:px,z:pz,w,length,height,yaw,colour,rounded,burial})
  }

  // Several overlapping lobes spread across the bank. Sort by distance
  // from each head, allowing a few coarse clasts to escape the pile.
  for(let m=0;m<mounds;m++){
    const travel=random()-.4
    const cross=(random()+random()-1+skew*travel)*spread
    const across=side*min(edge+.2,radius+cross)
    const along=travel*span
    const cx=x+across*u-along*v,cz=z+across*v+along*u
    const coarse=strength*(.67+.33*random())
    const limit=.092+.201*coarse
    const run=.23+.44*random()+.28*coarse
    const origin=out.length
    const count=fringe?4:6+floor(9*random()+6*coarse)
    for(let j=0;j<count;j++){
      const a=random()+random()-1,b=random()+random()-1
      const r=run*(.68+.58*random())
      const w=.047+(limit-.047)*random()**.86*(1-.34*(a*a+b*b))
      deposit(cx+r*(a*u-.78*b*v),cz+r*(a*v+.78*b*u),w,start)
    }
    const end=out.length
    if(end===origin)continue
    // Pack mixed-size granules against those larger fragments instead of
    // scattering an independent, equally spaced layer over the wash.
    const fines=fringe?5+floor(11*random()):8+floor(15*random()+7*coarse)
    for(let j=0;j<fines;j++){
      const p=out[origin+floor(random()*(end-origin))]
      const angle=random()*2*Math.PI
      const w=.029+(.036+.05*coarse)*random()**1.65
      const r=p.w*(.39+.51*random()**2)+.43*w+.17*random()**5
      deposit(p.x+r*cos(angle),p.z+r*sin(angle),w,origin)
    }
  }
}

function fragments(out,toe,land,blocked,row,side){
  const {x,z,u,v,rise}=toe
  const random=randomFor(row,side,7793)
  const warm=ease(-3730,-2750,z)*(1-ease(-2230,-1640,z))
  const scree=land.screeAt?.(x,z)??0
  // Long, discontinuous falls beneath the more friable beds. Allow a
  // naked contact wherever flash flooding has swept the foot clean.
  const patch=.5+.28*sin(row*.29+side*13)+.25*sin(row*.078+side*26)+.17*cos(row*.84)
  const load=ease(.13,.92,patch+.09*warm+.12*scree)*(.63+.37*ease(2,9,rise))
  if(load<.065)return
  const span=.36+.76*load+.88*load*random()
  // Leave capacity for water-sorted gravel where both cliffs draw close.
  const density=floor(16+154*load)
  const parent=.91+.21*random()
  const wind=random()-.5
  const strike=Math.atan2(-u,-v)
  const size=.69+.31*random()+.19*warm
  const shade=1-.19*ease(2,12,rise)
  const start=out.length
  candidate: for(let j=0;j<density;j++){
    // A narrow coarse tongue, branching into short streaks of finer
    // gravel. Let some sharp fragments roll beyond the outermost edge.
    const run=random()**1.7
    const along=(random()+random()-1)*(.97+.51*run)+wind*run
    const across=.085+run*span+.14*random()+.12*sin(along*4+row)
    const px=x+u*across-v*along,pz=z+v*across+u*along
    const w=.029+(.218-.134*run)*size*random()**2.9
    const length=w*(.39+.54*random())
    const height=w*(.36+.50*random())
    const yaw=strike+(random()-.5)*3.9
    const luma=shade*parent*(.54+.53*random())
    const iron=warm*.67+random()*.28
    if(blocked(px,pz,.24+.84*w))continue
    // Keep the core of each fragment. Ends can overlap where a flake
    // broke across a coarser one, without stacking their centres.
    for(let i=start;i<out.length;i++){
      const neighbour=out[i]
      if((px-neighbour.x)**2+(pz-neighbour.z)**2<(.23*(w+neighbour.w))**2)continue candidate
    }
    const fit=footing(land.heightAt,px,pz,w)
    if(!fit)continue
    // Cohorts from the same fall share a parent tone, with a few
    // contrasting water-transported inclusions left between them.
    const colour=new T.Color(.42+.025*iron,.382-.089*iron,.335-.13*iron).multiplyScalar(luma)
    out.push({...fit,x:px,z:pz,w,length,height,yaw,colour})
  }
}

// Beyond the half-metre ring, the clipmap resolves each metre square as
// two triangles. Hide a stone early if that coarser surface would leave
// its base in midair, even though the finer survey supports it.
function coarseHeight(x,z,h){
  const a=floor(x),b=floor(z),u=x-a,v=z-b
  if(u+v<1)return (1-u-v)*h(a,b)+u*h(a+1,b)+v*h(a,b+1)
  return (u+v-1)*h(a+1,b+1)+(1-u)*h(a,b+1)+(1-v)*h(a+1,b)
}

// IMG_7194 shows a gravel mantle on the broad slopes. In IMG_0045 the
// larger pieces collect in short rills. The existing scree map locates
// rough, loose ground, including faces much farther from the driving line.
const hillReach=108,tile=16
function hillside(i,j,land,blocked){
  const heightAt=land.heightAt,random=randomFor(i,j,12763),stones=[]
  for(let n=0;n<9;n++){
    const x=(i+random())*tile,z=(j+random())*tile
    if(x<31897||x>33383||z< -4583||z> -25)continue
    const cover=land.screeAt(x,z)
    // The densest falls already have their own larger blocks.
    if(random()>.033+.88*ease(.044,.21,cover)*(1-ease(.23,.39,cover)))continue
    const dx=heightAt(x-3,z)-heightAt(x+3,z)
    const dz=heightAt(x,z-3)-heightAt(x,z+3)
    const rise=hypot(dx,dz)
    if(rise<1.04||rise>4.97)continue
    const u=dx/rise,v=dz/rise,y=heightAt(x,z)
    // Require a sustained ramp down to an open apron. This leaves
    // isolated steep ledges and the tops of most cliffs bare.
    const up=heightAt(x-10*u,z-10*v)-y
    const down=y-heightAt(x+10*u,z+10*v)
    if(max(up,down)>8.45||min(up,down)<.45)continue
    const plain=y-heightAt(x+25*u,z+25*v)
    if(plain<down-.35||plain>14.8)continue

    const coarse=land.screeAt(x,z,1)
    const tone=.64+.32*random()
    const length=1.5+3.9*random()
    const breadth=.4+1.9*random()
    const density=8+floor(14*random()+6*coarse)
    const start=stones.length
    candidate: for(let k=0;k<density;k++){
      const d=random()+random()-1
      const cross=(random()+random()-1)*breadth*(.63+.51*abs(d))
      const px=x+u*d*length-v*cross,pz=z+v*d*length+u*cross
      const w=.119+(.233+.236*coarse)*random()**2.2
      if(blocked(px,pz,.48+w))continue
      for(let a=start;a<stones.length;a++){
        const p=stones[a]
        if((px-p.x)**2+(pz-p.z)**2<(.26*(w+p.w))**2)continue candidate
      }
      const fit=footing(heightAt,px,pz,w,.87)
      if(!fit||fit.dx**2+fit.dz**2<.017)continue
      const height=w*(.54+.44*random()),yaw=random()*Math.PI
      const colour=cobbleColour(random,tone),rounded=.14+.44*random()
      const burial=height*(.041+.1*random())
      let range=Math.round(reach+(hillReach-reach)*ease(.09,.33,w))
      if(range>54&&abs(coarseHeight(px,pz,heightAt)-fit.y)>.16*height)range=54
      stones.push({...fit,x:px,z:pz,w,length:w*(.51+.45*random()),height,yaw,colour,rounded,burial,range})
    }
  }
  return stones
}

function contactTexture(){
  const n=32,data=new Uint8Array(n*n*4).fill(255)
  for(let i=0;i<n*n;i++){
    const dx=(i%n+.5)/n*2-1,dz=(floor(i/n)+.5)/n*2-1
    data[4*i+3]=Math.round(255*max(0,1-dx*dx-dz*dz)**2)
  }
  const texture=new T.DataTexture(data,n,n)
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}

function material(grain,centre){
  const mat=grain?new T.MeshLambertMaterial({map:grain,vertexColors:true}):
    new T.MeshBasicMaterial({map:contactTexture(),color:0x241a14,opacity:.49,transparent:true,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,depthWrite:false,toneMapped:false})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.talusCentre={value:centre}
    shader.vertexShader='uniform vec3 talusCentre;attribute float stoneRange;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 radial=instanceMatrix[3].xyz-talusCentre;
        radial.y*=stoneRange>${reach}. ? 2. : 0.;
        float distanceToWash=length(radial);
        transformed*=1.-smoothstep(stoneRange*.58,stoneRange,distanceToWash);`)
    if(!grain)return
    shader.vertexShader='attribute vec3 otherPosition,otherNormal;attribute float polish;\n'+shader.vertexShader
      .replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vec2 seed=fract(mod(instanceMatrix[3].xz,123.)*mat2(.75,.33,.53,-.89));
        float variant=smoothstep(.05,.95,seed.x);
        vMapUv+=seed;`)
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        // A weathered edge can retain the original fracture and tilted
        // crown. Keep the contact darker where fine silt packs against it.
        vec3 fragment=mix(position,otherPosition,variant);
        vec3 oval=normalize(fragment-vec3(0.,.046,0.));
        objectNormal=normalize(mix(mix(objectNormal,otherNormal,variant),oval,polish*.68));`)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed=mix(fragment,oval*vec3(.49,.445,.49)+vec3(0.,.046,0.),polish*.57);
        vColor.rgb*=mix(.58,1.,smoothstep(.015,.27,transformed.y));`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 bankNormal=inverseTransformDirection(normal,viewMatrix);
      float bounce=max(0.,dot(bankNormal,normalize(vec3(-.63,.54,.54))));
      outgoingLight+=diffuseColor.rgb*(vec3(.11,.114,.13)+vec3(.13,.09,.05)*bounce);
      #include <opaque_fragment>`)
  }
  return mat
}

export function createTalus(scene,land,uniform,signal,grain){
  const blocked=roadClearance(),rows=sections()
  const hills=new Map()
  const centre=new T.Vector3(),group=new T.Group()
  group.name='Split Mountain • bank debris'
  scene.add(group)
  const stone=material(grain??stoneGrain(),centre),dust=material(null,centre)
  function batch(geo,mat,capacity){
    const mesh=new T.InstancedMesh(geo,mat,capacity)
    mesh.frustumCulled=false
    mesh.receiveShadow=mat===stone
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    geo.setAttribute('stoneRange',new T.InstancedBufferAttribute(
      new Uint8Array(capacity),1).setUsage(T.DynamicDrawUsage))
    if(mat===stone){
      geo.setAttribute('polish',new T.InstancedBufferAttribute(
        new Uint8Array(capacity),1,true).setUsage(T.DynamicDrawUsage))
      mesh.setColorAt(0,new T.Color())
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    mesh.count=0
    group.add(mesh)
    return mesh
  }
  const small=batch(clast(5,2,238),stone,9200)
  const slab=batch(clast(8,4,371,true),stone,2800)
  const shade=batch(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),dust,12000)
  const rotation=new T.Quaternion(),twist=new T.Quaternion(),normal=new T.Vector3()
  const pos=new T.Vector3(),scale=new T.Vector3(),matrix=new T.Matrix4()
  function place({x,y,z,dx,dz,bend,w,height,length,yaw,colour,rounded=0,burial=0,range=reach}){
    // The same subpixel chips would waste most of their triangles at
    // hill distances. Reserve the detailed shape for larger pieces.
    const detailed=range>reach ? .39 : .119
    const mesh=w>detailed?slab:small
    if(mesh.count===mesh.instanceMatrix.count)return
    normal.set(dx,1,dz).normalize()
    rotation.setFromUnitVectors(up,normal).multiply(twist.setFromAxisAngle(up,yaw))
    pos.set(x,y-min(.036,max(burial,min(.12*height,.001+.48*bend))),z)
    matrix.compose(pos,rotation,scale.set(w,height,length))
    mesh.setColorAt(mesh.count,colour)
    mesh.geometry.attributes.polish.array[mesh.count]=Math.round(255*rounded)
    mesh.geometry.attributes.stoneRange.array[mesh.count]=range
    shade.geometry.attributes.stoneRange.array[shade.count]=range
    mesh.setMatrixAt(mesh.count++,matrix)
    pos.y=y+.003
    matrix.compose(pos,rotation,scale.set((1.76+.21*rounded)*w,1,(1.86+.14*rounded)*length))
    shade.setMatrixAt(shade.count++,matrix)
  }
  signal?.addEventListener('abort',()=>{
    group.removeFromParent()
    for(const mesh of group.children){
      mesh.geometry.dispose()
      mesh.dispose()
    }
    if(!grain)stone.map.dispose()
    dust.map.dispose()
    stone.dispose()
    dust.dispose()
  },{once:true})
  let lastX=Infinity,lastZ=Infinity
  return (x,z)=>{
    group.visible=!!uniform.value&&x>31872&&x<33408&&z> -4608&&z<0
    if(land.nearChanged){
      for(const row of rows)row.entries=null
      hills.clear()
    }
    if(!group.visible){lastX=Infinity;return}
    centre.set(x,land.heightAt(x,z),z)
    if((x-lastX)**2+(z-lastZ)**2<9&&!land.nearChanged)return
    lastX=x;lastZ=z
    for(const mesh of group.children)mesh.count=0
    for(const row of rows){
      if((x-row.x)**2+(z-row.z)**2>(reach+48)**2){
        row.entries=null
        continue
      }
      if(!row.entries){
        row.entries=[]
        for(const side of [-1,1]){
          const bank=toe(row.x,row.z,row.u*side,row.v*side,land.heightAt)
          if(bank)fragments(row.entries,bank,land,blocked,row.i,side)
          shingle(row.entries,row,side,land,blocked)
        }
      }
      for(const p of row.entries)if((x-p.x)**2+(z-p.z)**2<(reach+3)**2)place(p)
    }
    // Keep the near bank and bars first in the fixed-size batches. Cache
    // the broader hillside by world tile, independent of the driving line.
    if(land.screeAt){
      const eye=centre.y
      const radius=hillReach+10
      const west=floor((x-radius)/tile),east=floor((x+radius)/tile)
      const north=floor((z-radius)/tile),south=floor((z+radius)/tile)
      for(const [key,t] of hills)if(t.i<west||t.i>east||t.j<north||t.j>south)hills.delete(key)
      for(let i=west;i<=east;i++)for(let j=north;j<=south;j++){
        const key=i*1024+j
        if(!hills.has(key))hills.set(key,{i,j,stones:hillside(i,j,land,blocked)})
        for(const p of hills.get(key).stones){
          if((x-p.x)**2+(z-p.z)**2+4*(eye-p.y)**2<(p.range+3)**2)place(p)
        }
      }
    }
    for(const mesh of group.children)for(const attr of [mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.attributes.polish,mesh.geometry.attributes.stoneRange]){
      if(!attr||!mesh.count)continue
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,attr.itemSize*mesh.count)
      attr.needsUpdate=true
    }
  }
}
