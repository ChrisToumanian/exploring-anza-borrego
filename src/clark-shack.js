import * as THREE from 'three'

const {sin,cos,abs,min,max,PI}=Math
// May 2024 NAIP. Local +X is the door side, +Z is the south window.
const X=15153.4,Z=-38897.6,angle=.194,C=cos(angle),S=sin(angle)
const world=(u,v)=>[X+C*u-S*v,Z+S*u+C*v]
const local=(x,z)=>[(x-X)*C+(z-Z)*S,(z-Z)*C-(x-X)*S]
export const shackStart=['shack','Peace House',X,Z,15160.6,-38891.5,-.318,.21,6.72]

const posts=[[1.75,2.91],[1.75,0],[1.75,-2.42],[1.75,-3.37],[-1.75,-3.37],[-1.75,0]]
const roof=z=>2.805-.124*abs(z)
// Solid cabin and individual supports. Keep the shaded side open. Eaves
// count in the chase camera sweep but do not project down onto the sand.
const footprint=[[0,0,2.17,3.8]]
const solids=[[-.39,1.85,1.48,1.37,2.36],...posts.map(([x,z])=>[x,z,.1,.1,roof(z)]),
  [1.96,.13,.29,.34,.51],[-1.97,3.32,.044,.044,3.33]]
function room(u,v,heading){
  const c=cos(heading-angle),s=sin(heading-angle),a=abs(c),b=abs(s)
  for(const [x,z,w,d] of footprint){
    const dx=u-x,dz=v-z
    if(abs(dx)>w+1.08*a+2.39*b||abs(dz)>d+2.39*a+1.08*b)continue
    if(abs(c*dx+s*dz)<=1.08+w*a+d*b&&abs(c*dz-s*dx)<=2.39+w*b+d*a)return false
  }
  return true
}

// Four local draw batches, including the transparent contact wash. The
// photo sheet has eight texels of guard at the edges of each rectified crop.
function batch(alpha=false){
  const p=[],uv=[],colors=[],ix=[]
  const tint=new THREE.Color()
  function panel(a,b,c,d,color,tile=-1){
    const base=p.length/3
    let u=max(0,min(3,tile))*.25+8/2048,U=u+495/2048
    let v=tile===3?.508:.008,V=tile===4?.492:.992
    if(tile===0){
      const w=min(1,Math.hypot(b[0]-a[0],b[2]-a[2])/1.01)
      const h=min(1,Math.hypot(d[1]-a[1],d[2]-a[2])/2.28)
      u+=.24*(1-w)*abs(sin(23*a[0]+5*a[1]+a[2]))
      v+=.98*(1-h)*abs(sin(3*a[2]+13*a[1]))
      U=u+w*.24;V=v+h*.98
    }
    uv.push(u,v,U,v,U,V,u,V)
    p.push(...a,...b,...c,...d)
    tint.set(color)
    for(let i=0;i<4;i++){
      if(alpha)colors.push(.026,.017,.012,1-tint.r)
      else colors.push(tint.r,tint.g,tint.b)
    }
    ix.push(base,base+1,base+2,base,base+2,base+3)
  }
  // Corners a,b,c,d are bottom ring, counterclockwise seen from above.
  function block(x,y,z,w,h,d,color,tile=-1,slope=0){
    const l=x-w/2,r=x+w/2,f=z+d/2,k=z-d/2
    const lo=y-h/2,hi=y+h/2,t=d*slope/2
    const a=[l,lo+t,f],b=[r,lo+t,f],c=[r,lo-t,k],e=[l,lo-t,k]
    const A=[l,hi+t,f],B=[r,hi+t,f],D=[r,hi-t,k],E=[l,hi-t,k]
    panel(a,b,B,A,color,tile);panel(b,c,D,B,color,tile)
    panel(c,e,E,D,color,tile);panel(e,a,A,E,color,tile)
    panel(A,B,D,E,color,tile);panel(e,c,b,a,color,tile)
  }
  function mount(group,name,material){
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,alpha?4:3))
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    g.setIndex(ix)
    g.computeVertexNormals()
    const mesh=new THREE.Mesh(g,material)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name=name
    group.add(mesh)
    return mesh
  }
  return {block,panel,mount}
}

function house(scene,heightAt){
  const ground=heightAt(X,Z),group=new THREE.Group()
  group.name='Peace House'
  group.position.set(X,ground,Z)
  group.rotation.y=-angle
  const floor=(x,z)=>heightAt(...world(x,z))-ground
  const solid=batch(),photo=batch(),metal=batch(),{block,panel}=solid
  const wood=0x6a4d38,iron=0x70685d
  let seed=7593
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const vary=(color,amount=.35)=>new THREE.Color(color).multiplyScalar(1+amount*(rand()-.5))
  // Unequal, slightly pitched split stones. Deep corners interrupt the
  // photographic wall outline and catch low-angle sunlight.
  function lump(x,y,z,w,h,d,color,n=7){
    const a=[],b=[],c=[]
    const face=n===7?photo.panel:panel,tile=n===7?0:-1
    const tint=n===7?vary(0xf0e8df,.61):color
    const tip=rand()*.16-.08
    for(let i=0;i<n;i++){
      const t=2*PI*(i+.21*rand())/n,k=.4+.17*rand(),r=k*(.61+.21*rand())
      a.push([x+w*r*cos(t),y-h*(.33+rand()*.17),z+d*r*sin(t)])
      c.push([x+w*k*cos(t),y+h*(tip+.17*rand()),z+d*k*sin(t)])
      b.push([x+w*r*cos(t),y+(.27+.33*rand())*h,z+d*r*sin(t)])
    }
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      face(a[j],a[i],c[i],c[j],tint,tile)
      face(c[j],c[i],b[i],b[j],tint,tile)
      const mid=b[j].map((v,k)=>(v+b[i][k])/2)
      face([x,y+.57*h,z],b[j],mid,b[i],tint,tile)
    }
  }

  // Recessed window, one east-facing door in timber jambs, no entrance.
  block(-.39,1.04,1.85,2.77,2.51,2.51,0x3b2f27)
  for(const x of [-1.751,1.013])
    panel([x,2.22,3.13],[x,2.22,.52],[x,roof(.52)-.054,.52],[x,roof(3.13)-.054,3.13],0x624c3e)
  block(-.39,2.47,.571,2.78,.443,.094,0x473328)
  const wall=(x,y,z,w,h,d,tint=0xffffff)=>photo.block(x,y,z,w,h,d,tint,0)
  for(const side of [-1,1]){
    wall(-.39+side*1.02,1.04,3.096,.82,2.5,.204)
    wall(-.39+side*.705,1.04,.61,1.41,2.50,.21,0xdedbd4)
    for(const v of [.777,2.927])wall(-.39+side*1.31,1.04,v,.242,2.5,.506)
  }
  for(const x of [-.695,-.085])wall(x,.286,3.096,.61,.994,.208,0xe5ddd0)
  wall(-.39,2.16,3.096,1.22,.246,.208,0xaca59b)
  for(let i=0;i<3;i++)wall(-1.706,1.04,1.286+i*.57,.242,2.5,.57,0xf8f7f4)
  for(const x of [-1.71,.936])for(const z of [.625,3.08]){
    for(let y=.054;y<2.25;){
      const h=.07+.1*rand()
      lump(x+rand()*.046-.023,y,z+rand()*.046-.023,.33+rand()*.08,h+.04,.38+rand()*.1,0x928576)
      y+=h
    }
  }
  photo.block(-.39,1.41,3.131,1.221,1.26,.022,0xfdf4e8,3)
  block(-.39,.81,3.171,1.28,.058,.202,wood)
  block(-.39,1.39,3.148,.024,1.17,.024,0x655649)
  for(const x of [-.976,.194])block(x,1.408,3.159,.044,1.227,.046,wood)
  photo.block(1.016,1.057,1.448,.06,2.088,.875,0xffffff,1)
  photo.block(1.001,1.08,2.296,.076,2.26,.822,0xfef5ee,2)
  photo.block(1.064,1.034,1.903,.084,2.266,.103,0xf4e5d4,4)
  block(1.081,1.066,1.126,.067,.041,.128,iron)
  block(1.098,1.032,1.108,.034,.074,.034,0x524532)
  block(1.044,2.164,1.854,.105,.112,1.719,wood)
  block(1.054,.043,1.459,.118,.11,.884,wood)
  block(-1.97,1.53,3.32,.035,3.61,.035,iron)

  // Framing, ridge, six supports, sawn brace triangles and long purlins.
  for(const [x,z] of posts){
    const top=roof(z)-.13
    photo.block(x,top*.5-.105,z,.112,top+.21,.112,z===0&&x>0?0xff9987:0xf3e0c3,4)
    block(x,top-.102,z,.142,.197,.142,wood)
    const d=z>1?-1:1
    for(const f of [-1,1]){
      const a=x+f*.061
      panel([a,top-.51,z],[a,top-.428,z+d*.094],[a,top-.035,z+d*.397],[a,top-.035,z],0xafaa92)
    }
  }
  for(const x of [-1.754,-.83,0,.92,1.754]){
    for(const s of [-1,1])
      photo.block(x,roof(1.84)-.101,1.84*s,.098,.14,3.68,0xb6a690,4,-s*.124)
  }
  for(const z of [-3.528,-2.41,-1.24,0,1.12,2.415,3.51])
    block(0,roof(z)-.178,z,z===-3.528?4.65:4.29,.129,.121,vary(wood))
  // Corrugations run downhill. Individual lengths, oxidation and bent lips
  // survive in silhouette even where the original sun hid the roof finish.
  for(const side of [-1,1])for(let k=0;k<6;k++){
    const start=-2.13+k*.71,end=3.694+rand()*.11
    const rust=side===1&&(k===1||k===2||k===3)
    const color=vary(rust?0x704331:0xb5b9b6,.28)
    const edge=(j,z)=>{
      const ripple=[0,.011,.018,.011][j%4]
      const kink=z===end?.049*rand()-.028:0
      return [start+j*.71/36,roof(z)+ripple+kink,z*side]
    }
    let line=[edge(0,0),edge(0,end-.27),edge(0,end)]
    for(let i=1;i<=36;i++){
      const next=[edge(i,0),edge(i,end-.27),edge(i,end)]
      metal.panel(line[1],next[1],next[0],line[0],color)
      metal.panel(line[2],next[2],next[1],line[1],rust?0xaaa8a2:color)
      line=next
    }
  }
  metal.block(0,2.838,0,4.315,.039,.178,0x9f9d92)

  // Two work boots hang toe-up below the pink pier. DSC_7592 also shows a
  // can in the top boot, looped laces, and the pale worn edge on each sole.
  function boot(x,y,z,dir,c,scale=1,can=false){
    const s=scale
    // Sole, leather vamp, open collar and dark cavity
    block(x,y,z,.118*s,.29*s,.036*s,0x85796a)
    block(x,y,z+.017*dir,.102*s,.274*s,.016*s,c)
    lump(x,y+.034*s,z+dir*.066*s,.129*s,.229*s,.105*s,c,6)
    block(x,y-.078*s,z+dir*.127*s,.109*s,.102*s,.128*s,c)
    block(x,y-.078*s,z+dir*.194*s,.091*s,.083*s,.012*s,0x211e1c)
    for(let i=0;i<4;i++)block(x,y+(.041-.021*i)*s,z+.109*s*dir,.078*s,.007*s,.014*s,0x4a4035)
    if(can)metal.block(x,y-.069*s,z+dir*.216*s,.058,.061,.055,0x8aabaa)
  }
  for(let i=0;i<2;i++)boot(1.756,2.455-.314*i,.083,1,0x53483c,1,!i)
  for(let i=0;i<8;i++)boot(1.756,2.165-.214*i,-2.42+(i%2?.086:-.086),i%2?1:-1,
    [0x433d33,0x313736,0x5f4034,0x756a55][i%4],.92)
  for(const d of [-1,1])boot(1.753,1.99+.16*d,-3.37+d*.084,d,0x342f2c,.92)
  // Worn chair, woodpile, remnants of a green board and loose footing rocks
  const seat=floor(1.96,.13)
  block(2.05,seat+.077,.13,.448,.126,.482,0x695341)
  block(1.819,seat+.242,.13,.112,.48,.491,0x725b40)
  for(const z of [-.115,.375]){
    block(1.98,seat+.3,z,.352,.026,.026,0x403a32)
    block(2.154,seat+.174,z,.026,.256,.026,0x403a32)
  }
  for(let i=0;i<9;i++){
    const x=-1.945+rand()*.443,z=-.386+rand()*.387
    block(x,floor(x,z)+.012+i*.014,z,.35,.083,.123,vary(0x826246))
  }
  for(let i=0;i<4;i++){
    const x=.716+i*.136
    block(x,floor(x,4.12)+.01,4.12,.115,.044,1.19-i*.055,vary(0x597461))
  }
  for(let i=0;i<46;i++){
    const x=-2.6+rand()*4.36,z=i<33?3.29+rand()*.456:.62+rand()*2.61
    if(x> -1.89&&z<3.25)continue
    const r=.064+.296*rand()**2
    lump(x,floor(x,z)+r*.077,z,r,r*.53,r*.87,vary(0x938779,.84),6)
  }
  const base={vertexColors:true,side:THREE.DoubleSide,roughness:.91}
  const map=typeof document==='undefined'?null:
    new THREE.TextureLoader().load((import.meta.env?.BASE_URL??'/')+'materials/peace-house.webp')
  if(map){
    map.colorSpace=THREE.SRGBColorSpace
    map.anisotropy=4
  }
  solid.mount(group,'Peace House stone edges and porch',new THREE.MeshStandardMaterial(base))
  photo.mount(group,'Peace House masonry, door and painted timber',new THREE.MeshStandardMaterial({
    ...base,map,bumpMap:map,bumpScale:.008
  }))
  metal.mount(group,'Corrugated tin',new THREE.MeshStandardMaterial({...base,roughness:.66,metalness:.32}))

  // Ambient contact follows the same bare-earth queries as the feet. Direct
  // shadows are separate and move with the sun.
  const shade=batch(true)
  function contact(x,z,w,d,b){
    const corner=(k,i,j)=>{
      const u=x+i*(w+b*k),v=z+j*(d+b*k)
      return [u,floor(u,v)+.019,v]
    }
    const ring=k=>[corner(k,-1,1),corner(k,1,1),corner(k,1,-1),corner(k,-1,-1)]
    shade.panel(...ring(0),0x383838)
    for(let k=0;k<5;k++){
      const a=ring(k/5),b=ring((k+1)/5)
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        shade.panel(a[i],b[i],b[j],a[j],new THREE.Color().setScalar(.08+.91*(k+.5)/5))
      }
    }
  }
  contact(-.39,1.85,1.46,1.35,.51)
  for(const [x,z] of posts)contact(x,z,.076,.076,.246)
  const wash=shade.mount(group,'Masonry contact',new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,opacity:.32,side:THREE.DoubleSide,forceSinglePass:true
  }))
  wash.castShadow=wash.receiveShadow=false
  scene.add(group)
  return {
    ground,
    remove(){
      scene.remove(group)
      for(const m of group.children){m.geometry.dispose();m.material.dispose()}
      map?.dispose()
    }
  }
}

export function clarkShack(scene,heightAt){
  let current
  function update(x,z,changed=false){
    const r2=(x-X)**2+(z-Z)**2
    if(current&&(r2>680**2||changed&&abs(current.ground-heightAt(X,Z))>.015)){
      current.remove()
      current=null
    }
    if(!current&&r2<630**2)current=house(scene,heightAt)
  }
  update.exclude=(x,z)=>abs(x-X)<6.7&&abs(z-Z)<7
  update.heightAt=(x,z)=>{
    if(!current||abs(x-X)>5||abs(z-Z)>5)return -Infinity
    const [u,v]=local(x,z)
    let y=-Infinity
    for(const [a,b,w,d,h] of solids)if(abs(u-a)<=w&&abs(v-b)<=d)y=max(y,h)
    return current.ground+y
  }
  update.distance=(x,y,z)=>{
    if(!current||abs(x-X)>8||abs(z-Z)>8)return Infinity
    const [u,v]=local(x,z),h=y-current.ground,r=roof(v)
    let dist=max(abs(u)-2.31,abs(v)-3.805,h-r-.087,r-h-.285)
    for(const [a,b,w,d,t] of solids)dist=min(dist,max(abs(u-a)-w,abs(v-b)-d,h-t,-.18-h))
    return dist
  }
  update.arrival=(x,z,heading=0)=>{
    if(!current||abs(x-X)>7||abs(z-Z)>8)return [x,z]
    const [u,v]=local(x,z)
    if(room(u,v,heading))return [x,z]
    for(let r=.25;r<=10;r+=.25)for(let n=0;n<32;n++){
      const a=u+r*cos(n*PI/16),b=v+r*sin(n*PI/16)
      if(room(a,b,heading))return world(a,b)
    }
    return shackStart.slice(4,6)
  }
  return update
}
