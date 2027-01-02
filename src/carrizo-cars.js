import * as THREE from 'three'

// Approximate the faded freight lettering as narrow painted strokes. The
// letters stay attached to the sheet metal in the telephoto look.
const stencil={
  S:'400002424404',O:'0040440400',U:'00044440',T:'0040 2024',H:'0004 4044 0242',
  E:'40000444 0232',R:'0400404202 2244',N:'04004440',P:'0400404202',A:'04103044 1333',
  C:'40000444',I:'0040 2024 0444',F:'400004 0232'
}
function paint(beam,at,z,u,v,text){
  for(const letter of text){
    for(const path of stencil[letter].split(' ')){
      let last
      for(let i=0;i<path.length;i+=2){
        const p=at(u+.058*path[i],v-.084*path[i+1],z)
        if(last)beam(last,p,.038,.038,0xddc3a4,undefined,.4)
        last=p
      }
    }
    u+=.337
  }
}

// Local longitudinal X runs down the slope. Survey endpoints are on the
// highest visible sheet, a chalky zinc roof and the side of a tipped car.
function boxcar(beam,start,finish,bank,tipped){
  const end=new THREE.Vector3(...finish),top=new THREE.Vector3(...start)
  const long=end.clone().sub(top),len=long.length(),half=len*.5
  long.normalize()
  const across=new THREE.Vector3(long.z,0,-long.x).normalize()
  across.applyAxisAngle(long,bank)
  const normal=long.clone().cross(across)
  const y=tipped?3.16:3.54,w=tipped?1.77:1.58
  const p=(u,v,z)=>top.clone().addScaledVector(long,u+half).addScaledVector(across,z).addScaledVector(normal,v)
  const box=(x,h,z,dx,dy,dz,color,v=.18)=>beam(p(x-dx*.5,h,z),p(x+dx*.5,h,z),dz,dy,color,across,v)
  const maroon=0x883a27,oxide=0xab4934,red=0xb24a2f,sill=0x5b352b
  // Recessed sheet metal. The lower car has rolled onto one sliding door
  // and exposes an oxidized flank with a pale patch near the centre.
  box(0,-y*.5,0,len,y-.13,2*w-.08,maroon)
  for(let i=0;i<22;i++){
    const u=len/22*(i-10.5)
    const tint=tipped?(i<3?0xba7f55:i<15?0xad492a:red):i===6?0x94a2a2:0xb0b6b1
    const crease=.042*Math.sin(1.75*i)+.016*Math.cos(i*.53)
    box(u,-.056+crease,0,len/22-.012,.127,w*2,tint,.3)
    box(u-len/44,.012+crease,0,.047,.047,w*2,tipped?maroon:0x858f8f)
  }
  if(tipped){
    box(-.63,.064,.04,3.71,.063,w*1.86,0xb85738)
    box(-.74,.105,.1,1.89,.044,1.58,0xa1a3a0)
    for(const x of [-2.45,1.19])box(x,.145,.04,.15,.17,w*1.93,sill)
    for(let i=0;i<10;i++)box(i*.335-2.13,.122,.04,.042,.041,w*1.84,0x7e3925)
  }
  for(const side of [-1,1]){
    const u=w*side
    for(const r of [-.11,-y+.125])box(0,r,u,len+.044,.124,.113,sill)
    if(tipped&&side<0){
      for(let i=0;i<21;i++){
        const a=len/21*(i-10)
        box(a,-y*.5,u,len/21-.011,y-.24,.079,0x898175)
        box(a+len/42,-y*.5,u-.045,.057,y-.23,.068,0x765f4e)
      }
      continue
    }
    for(let i=0;i<=18;i++){
      const a=(i/18-.5)*(len-.12)
      if(Math.abs(a)<2.1)continue
      box(a,-y*.495,u,.079,y-.12,.076,0x964328,.38)
      if(i%3===1)box(a+.124,-.57,u,.11,.83,.03,0x9c462b)
    }
    box(.106,-y*.52,u,4.16,y-.41,.141,oxide)
    for(let i=0;i<13;i++)box(.106,-y+.345+i*.215,u+side*.076,4.038,.067,.071,maroon)
    for(const a of [-2.006,2.22])box(a,-y*.5,u+side*.068,.101,y-.119,.136,sill)
    box(1.957,-y*.5,u+side*.145,.06,1.674,.045,0x6d5743)
    // Ladder rungs, roof grabs and shallow corrugated ends.
    const a=(half-.411)*side
    for(const q of [-.238,.238])box(a+q,-1.718,u+side*.11,.034,3.24,.077,sill)
    for(let i=0;i<11;i++)box(a,-.25-i*.29,u+side*.155,.53,.042,.049,0x604437)
    for(let i=0;i<12;i++)box(half*side,-.29-i*.237,0,.121,.136,w*1.96,i===10?sill:oxide)
    box((half+.166)*side,-y+.083,0,.567,.219,.285,0x443730)
    if(!tipped&&side===-1){
      paint(beam,p,u-.081,-5.97,-.59,'SOUTHERN')
      paint(beam,p,u-.081,-5.8,-1.083,'PACIFIC')
      for(let i=0;i<3;i++)box(-5.01,-1.76-i*.124,u-.071,1.09-.14*i,.042,.035,0xd1c8af)
    }
  }
  // No bogies on these shells. Only longitudinal sills and cross-members.
  for(const z of [-1.19,0,1.19])box(0,-y-.151,z,len+.12,.373,.258,0x453632)
  for(let i=0;i<=10;i++)box((i-5)*len/10,-y-.082,0,.171,.22,w*2,0x5f4132)
}

// Uneven sun bleaching and oxidized streaks within each panel. No
// photographs or additional downloads are needed at either arrival.
export function weathering(){
  const n=128,rgba=new Uint8Array(n*n*4)
  let state=1947
  const random=()=>((state=Math.imul(1103515245,state)+12345>>>0)/4294967296)
  const wear=new Float32Array(n*n)
  for(let size=8;size<=n;size*=2){
    const grain=Float32Array.from({length:size*size},()=>random()-.5)
    const sample=(x,y)=>grain[(x%size)+size*(y%size)]
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=size*x/n,v=size*y/n,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
      wear[y*n+x]+=(1-a)*((1-b)*sample(i,j)+b*sample(i,j+1))+
        a*((1-b)*sample(i+1,j)+b*sample(i+1,j+1))
    }
  }
  for(let i=0;i<wear.length;i++){
    const v=wear[i],p=Math.min(255,232+37*v),stain=Math.max(0,-v-.45)
    rgba[i*4]=p
    rgba[i*4+1]=Math.max(50,p-28*stain)
    rgba[i*4+2]=Math.max(38,p-55*stain)
    rgba[i*4+3]=255
  }
  const map=new THREE.DataTexture(rgba,n,n)
  map.magFilter=THREE.LinearFilter
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.generateMipmaps=map.needsUpdate=true
  return new THREE.MeshStandardMaterial({map,roughness:.79,metalness:.14})
}

export function freightCars(beam,heightAt){
  boxcar(beam,[25838.32,654.04,26507.55],[25841.88,644.53,26519.42],-.046,false)
  boxcar(beam,[25849.4,650.74,26511.83],[25842.33,640.43,26523.11],-.28,true)
  // Fallen metal lengths point downslope beneath the two shells.
  for(const [x,z,dx,dz] of [[25837.2,26513,1.81,6.7],[25837.6,26514,1.37,6.25],
    [25837.91,26513.84,1.57,6.16],[25839.05,26519.1,1.54,3.11]]){
    const a=new THREE.Vector3(x,heightAt(x,z)+.117,z)
    const b=new THREE.Vector3(x+dx,heightAt(x+dx,z+dz)+.04,z+dz)
    beam(a,b,.143,.156,0x68503a)
  }
}

// From the far rim the terrain grid is coarser than either car. Preserve
// the survey's slope changes beneath them, using an irregular broken toe
// of granite that reaches down into the coarser surface.
export function wreckFooting(group,geometry,material,heightAt){
  const count=154
  const stones=new THREE.InstancedMesh(geometry,material,count)
  stones.name='Boxcar talus'
  stones.castShadow=stones.receiveShadow=true
  const colour=new THREE.Color(),pose=new THREE.Object3D()
  let seed=575623
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  for(let i=0;i<count;i++){
    const v=random(),d=(random()-.5)*(i<36?2.84:5.95)
    const x=(i%2?25837.1+4.34*v:25850.3-7.6*v)+d
    const z=(i%2?26507.2:26511.5)+v*11.98+d*(i%2?-.18:.52)
    const r=i<36?.82+random()*.62:.26+random()**2*.75
    const h=Math.min(heightAt(x,z),649.13-.909*(z-26511.83))
    const edge=Math.min(1,Math.abs(d)*.46)
    pose.position.set(x,h-(i<36?.58:.13)*r,z)
    pose.scale.set(r*(1+random()*.6),r*(i<36?2.3:1.21),r*(1.08+random()))
    pose.rotation.set(-.12+random()*.49,random()*Math.PI,random()*.45-.21)
    pose.updateMatrix()
    stones.setMatrixAt(i,pose.matrix)
    const dark=(.65+.36*edge)*(.74+random()*.59)
    stones.setColorAt(i,colour.setHex(i%4?0xa58b71:0x877267).multiplyScalar(dark))
  }
  group.add(stones)
}
