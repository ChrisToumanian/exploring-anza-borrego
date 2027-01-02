import * as THREE from 'three'
import {gorgeSide} from './gorge.js'
import {ledgeHeight} from './ledge-height.js'
import {clearance} from './shelves.js'
import {terrainSun} from './light.js'

// Local metres in XZ, absolute height in Y, like the surveyed shelves.
// The replacement floor and the pierced rock travel in the same file.
export function decodeCaves(buffer){
  const header=new DataView(buffer)
  const [x,y,z,w,d]=new Int32Array(buffer,4,5)
  if(header.getUint32(0)!==0x57433032||x!==32866||z!==-663||y!==205||
      w!==165||d!==137)throw Error('Invalid Wind Caves header')
  const ground=new Uint16Array(buffer,24,w*d),floor=[]
  let offset=24+2*w*d
  function readShell(maxFaces){
    const n=header.getUint32(offset,true),faces=header.getUint32(offset+4,true)
    offset+=8
    if(n<4||n>65535||faces<4||faces>maxFaces||offset+8*n+6*faces>buffer.byteLength)
      throw Error('Invalid Wind Caves shell')
    const points=new Uint16Array(buffer,offset,3*n)
    const shades=new Uint8Array(buffer,offset+6*n,2*n)
    const index=new Uint16Array(buffer,offset+8*n,3*faces)
    offset+=8*n+6*faces
    const p=new Float32Array(3*n)
    for(let i=0;i<p.length;i+=3){
      if(points[i]>41000||points[i+1]>14500||points[i+2]>34000)throw Error('Bad Wind Caves vertex')
      p[i]=points[i]*.002
      p[i+1]=y+points[i+1]*.002
      p[i+2]=points[i+2]*.002
    }
    for(let i=0;i<index.length;i++)if(index[i]>=n)throw Error('Invalid Wind Caves face')
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.BufferAttribute(p,3))
    geo.setAttribute('exposure',new THREE.BufferAttribute(shades,2,true))
    geo.setIndex(new THREE.BufferAttribute(index,1))
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    return geo
  }
  const geo=readShell(46000),small=readShell(11000)
  if(offset!==buffer.byteLength)throw Error('Unexpected Wind Caves data')
  for(let row=0;row<d;row++){
    const start=(2*gorgeSide+2*(z+1536)+row)*gorgeSide+2*(x-31872)
    for(let col=0;col<w;col++){
      const h=ground[row*w+col]/64
      if(h<180||h>260)throw Error('Invalid Wind Caves datum')
      floor.push({at:start+col,h})
    }
  }
  return {x,z,geo,small,floor}
}

function sandstone(aggregates){
  const material=new THREE.MeshLambertMaterial()
  material.customProgramCacheKey=()=>'wind-caves'
  material.onBeforeCompile=shader=>{
    shader.uniforms.aggregateFields=aggregates
    shader.uniforms.terrainSun={value:terrainSun}
    const varying='varying vec3 vStone; varying vec2 vExposure;\n'
    shader.vertexShader=varying+'attribute vec2 exposure;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vStone=position-vec3(40.,220.,30.);
        vExposure=exposure;
      `)
    const lights=THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      '$& directLight.color=terrainSun*vExposure.y;')
    shader.fragmentShader=varying+`
      uniform highp sampler2DArray aggregateFields;
      uniform vec3 terrainSun;
      float aggregate(vec3 p,vec3 w,float layer){
        return dot(w,vec3(texture(aggregateFields,vec3(p.zy,layer)).b,
                          texture(aggregateFields,vec3(p.xz,layer)).b,
                          texture(aggregateFields,vec3(p.xy,layer)).b))-.49;
      }
    `+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 N=inverseTransformDirection(normalize(vNormal),viewMatrix);
        vec3 w=N*N;
        w*=w;
        w/=dot(w,vec3(1.));
        float sand=aggregate(vStone*1.17,w,2.);
        float pits=aggregate(vStone*vec3(.35,.47,.35),w,0.);
        float stain=aggregate(vStone*vec3(.073,.17,.073),w,1.);
        // Shallow dipping beds continue around the lip into the chamber.
        float bed=vStone.y-.078*vStone.x+.057*vStone.z+.088*stain+.02*pits;
        float phase=bed+.056*sin(bed*4.3)+.027*sin(bed*9.7);
        float edge=1.-smoothstep(.01,.11,abs(fract(phase*3.26)-.5));
        edge*=1.-smoothstep(.019,.14,fwidth(bed));
        float cap=smoothstep(.08,.86,N.y);
        float rough=(1.-cap*.58)*(.53+.47*smoothstep(-.17,.08,stain));
        float streak=aggregate(vStone*vec3(.12,1.6,.12),w,1.);
        float band=aggregate(vStone*vec3(.18,4.9,.18),w,0.);
        float part=mix(streak,band,.47);
        float grain=.54*sand+rough*(pits-.088*edge+part*1.27)+.61*stain;
        vec3 rock=mix(vec3(.267,.209,.156),vec3(.405,.338,.255),
                      clamp(.48+stain*1.45+cap*.32+.09*sin(bed*2.55),0.,1.));
        diffuseColor.rgb=rock*clamp(exp2(2.65*grain),.39,1.55);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 px=-dFdx(vViewPosition),py=-dFdy(vViewPosition);
        vec3 bx=cross(py,normal),by=cross(normal,px);
        float det=dot(px,bx);
        vec3 g=(dFdx(grain)*bx+dFdy(grain)*by)*sign(det)/max(abs(det),1.e-9);
        normal=normalize(normal-.027*g*inversesqrt(1.+.002*dot(g,g)));
      `)
      .replace('#include <lights_fragment_begin>',lights)
      .replace('#include <lights_fragment_maps>','')
      .replace('#include <opaque_fragment>',`
        float facing=dot(inverseTransformDirection(normal,viewMatrix),normalize(vec3(-.63,.54,.54)));
        float sky=.245+.755*pow(vExposure.x,1.17);
        vec3 bounce=vec3(.17,.16,.153)+vec3(.16,.12,.10)*max(0.,facing);
        vec3 ambient=(reflectedLight.indirectDiffuse+diffuseColor.rgb*bounce)*(.85+.22*facing);
        vec3 ochre=vec3(.077,.045,.021)*(1.-vExposure.x)*diffuseColor.rgb;
        outgoingLight=ambient*sky+ochre+reflectedLight.directDiffuse;
        #include <opaque_fragment>
      `)
  }
  return material
}

export function windCaves(scene,aggregateFields,applyFloor){
  let mesh,loading,top,distance,full,small,quality=3,range=Infinity
  function select(){
    if(!mesh)return
    mesh.geometry=quality===0||range>115?small:full
    mesh.castShadow=quality>0&&range<96
  }
  async function load(){
    const response=await fetch(import.meta.env.BASE_URL+'land/wind-caves.bin?rev=rounded')
    if(!response.ok)throw Error('Wind Caves '+response.status)
    const raw=response.body.pipeThrough(new DecompressionStream('deflate'))
    const block=decodeCaves(await new Response(raw).arrayBuffer())
    const object=new THREE.Mesh(block.geo,sandstone(aggregateFields))
    object.name='Wind Caves'
    object.position.set(block.x,0,block.z)
    object.receiveShadow=true
    top=ledgeHeight(block)
    distance=clearance(block)
    full=block.geo
    small=block.small
    applyFloor(block.floor)
    scene.add(object)
    mesh=object
    select()
  }
  return {
    setQuality(level){quality=level;select()},
    update(x,z){
      range=Math.hypot(x-32907,z+629)
      if(!loading&&range<475)loading=load().catch(console.warn)
      select()
      if(range<110)return loading
    },
    heightAt:(x,z)=>mesh?top(x,z):-Infinity,
    wallDistance:(x,y,z)=>mesh?distance(x,y,z):Infinity
  }
}
