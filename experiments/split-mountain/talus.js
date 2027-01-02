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
function footing(height,x,z,w){
  const r=.49*w+.017,y=height(x,z)
  const l=height(x-r,z)-y,b=height(x,z-r)-y
  const a=height(x+r,z)-y,d=height(x,z+r)-y
  const dx=(l-a)/(2*r),dz=(b-d)/(2*r)
  const bend=max(abs(l+a),abs(d+b))*.5
  if(!Number.isFinite(y)||dx*dx+dz*dz>.47||bend>.14*w+.003)return
  return {y,dx,dz,bend}
}

// Shallow, discontinuous ribbons of small rounded stones like the one
// under the front bumper in DSC_1793. The narrow head of a deposit sits
// on higher gravel. Finer pieces trail away in the direction of flow.
function shingle(out,{x,z,u,v,i},side,land,blocked){
  const random=randomFor(i,side,34961)
  const patch=ease(.27,.94,.39+.36*sin(i*.133+5*side)+.26*cos(i*.43+side))
  if(patch<.04)return
  const r=side*(5.76+1.28*sin(i*.077+side)+.76*cos(i*.28+side)+.47*random())
  const a=x+r*u,b=z+r*v,base=land.heightAt(x,z),rise=land.heightAt(a,b)-base
  if(rise<-.25||rise>.64)return
  const amount=patch*(.28+.72*ease(-.06,.24,rise))
  const count=floor(amount*65)
  for(let j=0;j<count;j++){
    const trail=random(),across=(random()+random()-1)*(.39+trail*.73)
    const along=2.86*trail-.74
    const px=a+across*u-along*v,pz=b+across*v+along*u
    const w=.029+(.081-.045*trail)*random()**1.65
    const length=w*(.62+.34*random()),height=w*(.38+.32*random())
    const yaw=random()*Math.PI,luma=.46+.56*random(),rust=random()
    if(blocked(px,pz,.24+.84*w))continue
    const fit=footing(land.heightAt,px,pz,w)
    if(!fit||abs(fit.y-base)>.6||fit.dx*fit.dx+fit.dz*fit.dz>.069)continue
    const colour=new T.Color(.348+.042*rust,.322-.031*rust,.311-.097*rust).multiplyScalar(luma)
    out.push({...fit,x:px,z:pz,w,length,height,yaw,colour})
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
  const density=floor(18+215*load)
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
    shader.vertexShader='uniform vec2 talusCentre;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float distanceToWash=distance(instanceMatrix[3].xz,talusCentre);
        transformed*=1.-smoothstep(20.,${reach}.,distanceToWash);`)
    if(!grain)return
    shader.vertexShader='attribute vec3 otherPosition,otherNormal;\n'+shader.vertexShader
      .replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vec2 seed=fract(mod(instanceMatrix[3].xz,123.)*mat2(.75,.33,.53,-.89));
        float variant=smoothstep(.05,.95,seed.x);
        vMapUv+=seed;`)
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        objectNormal=normalize(mix(objectNormal,otherNormal,variant));`)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed=mix(transformed,otherPosition,variant);`)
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
  const centre=new T.Vector2(),group=new T.Group()
  group.name='Split Mountain • bank debris'
  scene.add(group)
  const stone=material(grain??stoneGrain(),centre),dust=material(null,centre)
  function batch(geo,mat,capacity){
    const mesh=new T.InstancedMesh(geo,mat,capacity)
    mesh.frustumCulled=false
    mesh.receiveShadow=mat===stone
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    if(mat===stone){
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
  function place({x,y,z,dx,dz,bend,w,height,length,yaw,colour}){
    const mesh=w>.119?slab:small
    if(mesh.count===mesh.instanceMatrix.count)return
    normal.set(dx,1,dz).normalize()
    rotation.setFromUnitVectors(up,normal).multiply(twist.setFromAxisAngle(up,yaw))
    pos.set(x,y-min(.12*height,.001+.48*bend),z)
    matrix.compose(pos,rotation,scale.set(w,height,length))
    mesh.setColorAt(mesh.count,colour)
    mesh.setMatrixAt(mesh.count++,matrix)
    pos.y=y+.003
    matrix.compose(pos,rotation,scale.set(1.76*w,1,1.86*length))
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
    if(land.nearChanged)for(const row of rows)row.entries=null
    if(!group.visible){lastX=Infinity;return}
    centre.set(x,z)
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
    for(const mesh of group.children)for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      if(!attr||!mesh.count)continue
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,attr.itemSize*mesh.count)
      attr.needsUpdate=true
    }
  }
}
