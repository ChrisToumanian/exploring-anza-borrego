import * as T from 'three'
import {site,east,north,turn,columns,rows,along,altitude} from './fold-data.js'

// A second, lateral surface for the vertical beds. Relative coordinates keep
// the centimetre offsets stable even 32 km east of the scene origin.
export function buildFold(data) {
  if(data.byteLength!==columns*rows*3)throw Error('Incomplete anticline depth grid')
  const grid=new DataView(data)
  const geometry=new T.BufferGeometry()
  const positions=new Float32Array(columns*rows*3)
  const uv=new Float32Array(columns*rows*2)
  const colors=new Float32Array(columns*rows*4)
  const contact=new Float32Array(columns).fill(-30)
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const k=j*columns+i
    const x=grid.getInt16(3*k,true)*.001
    const y=altitude(i,j)
    positions[3*k]=x
    positions[3*k+1]=y
    positions[3*k+2]=along(i)
    const mask=grid.getUint8(3*k+2)/255
    if(y>0&&y<2.25&&mask>.68)contact[i]=Math.max(contact[i],x)
    uv[k*2]=i/(columns-1)
    uv[k*2+1]=1-j/(rows-1)
    const light=.84+.16*T.MathUtils.smoothstep(y,0,1.8)
    colors[4*k]=colors[4*k+1]=colors[4*k+2]=light
    colors[4*k+3]=mask
  }
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  geometry.setAttribute('color',new T.BufferAttribute(colors,4))
  function indices(step){
    const idx=[]
    for(let j=0;j<rows-1;j+=step)for(let i=0;i<columns-1;i+=step){
      const k=j*columns+i,b=k+step*columns
      if(!colors[4*k+3]&&!colors[4*(k+step)+3]&&!colors[4*b+3]&&!colors[4*(b+step)+3])continue
      idx.push(k,b,k+step,k+step,b,b+step)
    }
    return new T.Uint32BufferAttribute(idx,1)
  }
  const near=indices(1),far=indices(4)
  geometry.setIndex(near)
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
  return {geometry,near,far,contact,wallDistance}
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

export async function fold(scene,terrain){
  const path=import.meta.env.BASE_URL+'materials/anticline'
  const [map,field]=await Promise.all([new T.TextureLoader().loadAsync(path+'.webp'),
    fetch(path+'.bin').then(r=>r.arrayBuffer())])
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  const {geometry,near,far,contact,wallDistance}=buildFold(field)
  const material=new T.MeshLambertMaterial({
    map,bumpMap:map,bumpScale:.016,color:0xfff8f1,vertexColors:true,
    transparent:true,alphaTest:.018,depthWrite:true,dithering:true
  })
  // Match the indirect light on the DEM. The overhang is in permanent
  // shadow at this sun angle, though headlights must still light the beds.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <lights_fragment_maps>','')
      .replace('#include <opaque_fragment>',`
        vec3 N=inverseTransformDirection(normal,viewMatrix);
        float openSky=dot(N,normalize(vec3(.31,.83,.43)));
        vec3 scatter=vec3(.19,.181,.176)+max(0.,openSky)*vec3(.13,.125,.135);
        outgoingLight=(outgoingLight+diffuseColor.rgb*scatter)*(.96+.19*openSky);
        #include <opaque_fragment>
      `)
  }
  const face=new T.Mesh(geometry,material)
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
    geometry.setIndex(d<48?near:far)
    material.opacity=1-T.MathUtils.smoothstep(d,137,210)
  }
  return {heightAt,update,wallDistance}
}
