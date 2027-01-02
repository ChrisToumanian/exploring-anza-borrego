import * as T from 'three'
import {site,east,north,turn,columns,rows,along,altitude} from './fold-data.js'

// A second, lateral surface for the vertical beds. Relative coordinates keep
// the centimetre offsets stable even 32 km east of the scene origin.
export function buildFold(data,terrain) {
  if(data.byteLength!==columns*rows*3)throw Error('Incomplete anticline depth grid')
  const grid=new DataView(data)
  const geometry=new T.BufferGeometry()
  const positions=new Float32Array(columns*rows*3)
  const uv=new Float32Array(columns*rows*2)
  const colors=new Float32Array(columns*rows*4)
  const contact=new Float32Array(columns).fill(-30)
  const shoulder=new Float32Array(columns).fill(-30)
  // Trace each vertical section up the bank once. Unsupported edges
  // turn back into the terrain so parallax reveals solid stone.
  for(let i=0;i<columns;i++){
    const station=along(i)
    let bank=3,level=-Infinity
    for(let j=rows-1;j>=0;j--){
      const k=j*columns+i
      let x=grid.getInt16(3*k,true)*.001
      const y=altitude(i,j)
      let mask=grid.getUint8(3*k+2)/255
      // On the upper flanks the packed alpha follows the light/dark
      // pixels in the photograph. Carry geometry to the bank using
      // the footprint instead. Preserve the surveyed centre and toe.
      if(terrain&&y>2.3&&(i<.192*(columns-1)||i>.806*(columns-1))){
        const u=i/(columns-1),v=j/(rows-1)
        // Broad irregularities follow the surviving lip, without the
        // centimetre noise in the alpha mask stretching whole triangles.
        const wear=.047*Math.sin(y*2.6+.78*station)+.038*Math.sin(y*4.7-.21*station)
        // Same 1250 by 675 reference frame as scripts/pack-fold.mjs.
        // Recess the upper corners along broad, dipping joints. A straight
        // return on the outer columns reads as a rectangular slab in profile.
        const crown=T.MathUtils.smoothstep(y,9.5,15.8)
        const dip=y*.72+station*.43
        const retreat=crown*(.19+.091*Math.sin(dip)+.045*Math.sin(.91*y-.6*station))
        const support=Math.min((1250*u-10)/207-retreat,(1238-1250*u)/226-retreat,(675*v-9)/156)+wear
        const side=Math.max(1-T.MathUtils.smoothstep(u,.14,.192),T.MathUtils.smoothstep(u,.806,.86))
        const margin=side*T.MathUtils.smoothstep(y,2.3,3.83)
        mask=T.MathUtils.lerp(mask,T.MathUtils.smoothstep(support,0,1),margin)
      }
      if(terrain&&mask<.68){
        while(bank>-15&&level<Math.max(.42,y)+.19){
          bank-=.08
          level=terrain(site.x+station*north+bank*east,site.z+station*east-bank*north)-site.y
        }
        const weight=T.MathUtils.smoothstep(mask,.12,.68)
        x+=Math.min(0,bank-.31-x)*(1-weight)
      }
      positions[3*k]=x
      positions[3*k+1]=y
      positions[3*k+2]=along(i)
      uv[k*2]=i/(columns-1)
      uv[k*2+1]=1-j/(rows-1)
      const light=.84+.16*T.MathUtils.smoothstep(y,0,1.8)
      colors[4*k]=light
      colors[4*k+1]=colors[4*k+2]=1
      colors[4*k+3]=mask
    }
  }
  // Smooth the return across small gaps in the image mask. Keep all
  // surveyed points fixed, including the projecting lip at vehicle height.
  if(terrain){
    const fringe=[]
    for(let j=1;j<rows-1;j++)for(let i=1;i<columns-1;i++){
      const k=j*columns+i
      const mask=colors[4*k+3]
      const flank=i<.192*(columns-1)||i>.806*(columns-1)
      const threshold=positions[3*k+1]<2.3?.49:flank?.74:.68
      if(mask>.03&&mask<threshold)fringe.push(3*k)
    }
    const stride=3*columns
    for(let pass=0;pass<32;pass++)for(const p of fringe){
      positions[p]=.16*positions[p]+.21*(positions[p-3]+positions[p+3]+positions[p-stride]+positions[p+stride])
    }
  }
  // Opposite horizon samples cancel the tilt of a planar surface.
  // Store open sky in green, separately from the red toe lighting.
  // Limit the effect on the buried edges and retain reflected light
  // even at the bottom of a narrow fissure.
  for(let j=1;j<rows-1;j++)for(let i=1;i<columns-1;i++){
    const k=j*columns+i
    if(colors[4*k+3]<.06)continue
    const x=positions[3*k]
    let loss=0,bend=0,peak=-2
    for(let dir=0;dir<4;dir++){
      const di=dir===1?0:1,dj=dir===0?0:dir===3?-1:1
      const stride=3*(di+dj*columns)
      const spacing=dir<2?.054:.077
      let a=-1,b=-1,local=0
      for(let step=2;step<=32;step*=2){
        const span=step*Math.abs(dj)
        if(i-step*di<0||i+step*di>=columns||j-span<0||j+span>=rows)break
        const u=positions[3*k+stride*step]-x,v=positions[3*k-stride*step]-x
        const run=step*spacing
        const left=u/Math.sqrt(u*u+run*run),right=v/Math.sqrt(v*v+run*run)
        a=Math.max(a,left)
        b=Math.max(b,right)
        // The closest paired samples see 11–22 cm either side of the vertex.
        // Summing opposite inclinations rejects the base tilt.
        if(step===2)local=.8*(left+right)
        if(step===4)local+=.2*(left+right)
      }
      loss+=Math.max(0,a+b-.12)
      bend+=local
      peak=Math.max(peak,local)
    }
    const support=T.MathUtils.smoothstep(colors[4*k+3],.12,.51)
    colors[4*k+1]=1-Math.min(.54,loss*.101)*support
    // Blue preserves narrow recessed contacts independently from the
    // broad sky estimate. Prefer shapes seen along several directions,
    // leaving planar rock unchanged and the rims only slightly lighter.
    const joint=.1875*bend+.25*peak
    const rim=T.MathUtils.smoothstep(-joint,.095,.58)
    const cut=T.MathUtils.smoothstep(joint,.117,.92)
    colors[4*k+2]=1+(.11*rim-.36*cut)*support
  }
  for(let k=0;k<columns*rows;k++){
    const y=positions[3*k+1],mask=colors[4*k+3],i=k%columns
    if(y>0&&y<2.25&&mask>.5){
      shoulder[i]=Math.max(shoulder[i],positions[3*k])
      if(mask>.68)contact[i]=Math.max(contact[i],positions[3*k])
    }
  }
  // A projecting rib at the feathered edge can slip between the spare
  // and the rear bumper probes. Keep only projections anchored in solid
  // rock and extending by a grid spacing. Sweep them across the spare's
  // radius (seven 54 mm columns), tapering 1 cm per column. Read the
  // original profile so new contacts cannot extend the sweep again.
  const core=contact.slice()
  for(let i=0;i<columns;i++){
    if(core[i]===-30||shoulder[i]-core[i]<.05)continue
    for(let j=Math.max(0,i-7);j<=Math.min(columns-1,i+7);j++)
      contact[j]=Math.max(contact[j],shoulder[i]-.01*Math.abs(i-j))
  }
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  geometry.setAttribute('color',new T.BufferAttribute(colors,4))
  function indices(step){
    const core=[],edge=[]
    // Preserve the supported core group for contact regression checks.
    const opaque=k=>colors[4*k+3]>.74&&uv[2*k]<.806
    for(let j=0;j<rows-1;j+=step)for(let i=0;i<columns-1;i+=step){
      const k=j*columns+i,b=k+step*columns
      if(!colors[4*k+3]&&!colors[4*(k+step)+3]&&!colors[4*b+3]&&!colors[4*(b+step)+3])continue
      const target=opaque(k)&&opaque(b)&&opaque(k+step)&&opaque(b+step)?core:edge
      target.push(k,b,k+step,k+step,b,b+step)
    }
    const indices=new T.Uint32BufferAttribute(core.concat(edge),1)
    indices.solidCount=core.length
    return indices
  }
  const near=indices(1),far=indices(4)
  function select(index){
    if(geometry.index===index)return
    geometry.setIndex(index)
    geometry.clearGroups()
    geometry.addGroup(0,index.solidCount,0)
    geometry.addGroup(index.solidCount,index.count-index.solidCount,1)
  }
  select(near)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  // Invert the camera projection in altitude to find the rock at the
  // actual lens height. A steep overhang may stand proud of the toe.
  function wallDistance(x,y,z){
    const dx=x-site.x,dz=z-site.z
    if(Math.abs(dx)>19||Math.abs(dz)>19||y>site.y+18||y<site.y-1)return Infinity
    const u=(.52-(dx*north+dz*east)/30.5)*(columns-1)
    if(u<0||u>=columns-1)return Infinity
    const i=Math.floor(u)
    let lo=0,hi=rows-1
    while(hi-lo>1){
      const j=(hi+lo)>>1
      if(altitude(u,j)>y-site.y)lo=j
      else hi=j
    }
    const a=altitude(u,lo)
    const t=T.MathUtils.clamp((a-(y-site.y))/(a-altitude(u,hi)),0,1)
    const k=i+columns*lo
    const sample=index=>T.MathUtils.lerp(positions[3*index],positions[3*(index+1)],u-i)
    return dx*east-dz*north-T.MathUtils.lerp(sample(k),sample(k+columns),t)
  }
  return {geometry,near,far,select,contact,wallDistance}
}

export function collisionHeight(terrain,contact){
  return (x,z)=>{
    const y=terrain(x,z)
    const dx=x-site.x,dz=z-site.z
    if(Math.abs(dx)>19||Math.abs(dz)>19)return y
    const horizontal=dx*north+dz*east
    const u=(.52-horizontal/30.5)*(columns-1)
    if(u<0||u>=columns-1)return y
    const i=Math.floor(u)
    const distance=dx*east-dz*north
    const envelope=T.MathUtils.lerp(contact[i],contact[i+1],u-i)
    return distance>envelope+.12?y:Math.max(y,site.y+Math.min(4,(envelope+.12-distance)*9))
  }
}

export async function fold(scene,terrain,configure){
  const path=import.meta.env.BASE_URL+'materials/anticline'
  const [map,field]=await Promise.all([new T.TextureLoader().loadAsync(path+'.webp'),
    fetch(path+'.bin').then(r=>r.arrayBuffer())])
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  const {geometry,near,far,select,contact,wallDistance}=buildFold(field,terrain)
  const material=new T.MeshLambertMaterial({
    map,bumpMap:map,bumpScale:.013,vertexColors:true,
    transparent:true,alphaTest:.018,depthWrite:true,dithering:true
  })
  material.onBeforeCompile=configure
  const edge=material.clone()
  edge.depthWrite=true
  edge.onBeforeCompile=configure
  const face=new T.Mesh(geometry,[material,edge])
  face.position.copy(site)
  face.rotation.y=turn
  face.name='Fish Creek • folded sandstone'
  face.renderOrder=-3
  face.receiveShadow=true
  scene.add(face)
  // A conservative collision envelope at bonnet and roof height. Keep
  // the original DEM underneath the wash, beyond the face and on the rim.
  const heightAt=collisionHeight(terrain,contact)
  function update(x,z){
    const d=Math.hypot(x-site.x,z-site.z)
    face.visible=d<210
    select(d<48?near:far)
    edge.opacity=material.opacity=1-T.MathUtils.smoothstep(d,137,210)
  }
  return {heightAt,update,wallDistance}
}
