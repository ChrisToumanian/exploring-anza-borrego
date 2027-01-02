import * as THREE from 'three'
import {randomFor} from './flora.js'
import {oasisRegister} from './register.js'

const {sin,cos,pow,abs,min,max,PI,floor,hypot}=Math
const tau=PI*2
const clamp=t=>min(1,max(0,t))
const unit=n=>Math.round(clamp(n)*255)
const color=hex=>new THREE.Color(hex)

// One linear mask for pleated fans, dry streamers, fissured wood, brush
// and a plain swatch. Ratios in the fan cell are azimuth and radius from
// the petiole. Warping the fan in 3D preserves the radial ribs and splits.
const fan=[2,2,251,251],blade=[258,2,123,251],wood=[386,2,123,123]
const saltgrass=[386,130,59,123],plain=[466,162,8,8]
const registerX=7.28,registerZ=25.86

// Cache just the two source images. Upload a fresh texture on each visit
// and release it on leaving the site, even if a request finishes late.
const foliageURL=new URL('./palm-foliage.webp',import.meta.url).href
const stemURL=new URL('./palm-stem.webp',import.meta.url).href
const sources=new Map()
function source(url){
  if(!sources.has(url)){
    const file={waiting:new Set()}
    sources.set(url,file)
    new THREE.ImageLoader().load(url,image=>{
      file.image=image
      for(const callback of file.waiting)callback(image)
      file.waiting.clear()
    },undefined,()=>{
      sources.delete(url)
      for(const callback of file.waiting)callback(null)
      file.waiting.clear()
    })
  }
  return sources.get(url)
}

function photograph(url,makeFallback,apply){
  if(typeof Image==='undefined')return apply(makeFallback())
  const file=source(url)
  function install(image){
    const photo=new THREE.Texture(image)
    photo.name=url===stemURL?'Seventeen Palms bark':'Seventeen Palms foliage'
    photo.flipY=false
    if(url===stemURL)photo.wrapS=photo.wrapT=THREE.RepeatWrapping
    photo.anisotropy=4
    photo.needsUpdate=true
    apply(photo)
  }
  if(file.image)return install(file.image)
  const temporary=makeFallback()
  apply(temporary)
  const cancel=()=>file.waiting.delete(resolve)
  function resolve(image){
    temporary.removeEventListener('dispose',cancel)
    if(image){install(image);temporary.dispose()}
  }
  temporary.addEventListener('dispose',cancel)
  file.waiting.add(resolve)
}

function fibres(){
  const pixels=new Uint8Array(512*256*4)
  const rng=randomFor(333,94,59346)
  function ink(x,y,shade,alpha){
    const i=(y*512+x)*4
    pixels[i]=pixels[i+1]=pixels[i+2]=unit(shade)
    pixels[i+3]=unit(alpha)
  }
  function split(x,y,w,n,dry){
    const tips=[],splits=[],lights=[]
    for(let i=0;i<=n;i++){
      tips.push(1-rng()**2*(dry?.34:.18))
      splits.push((dry?.1:.38)+rng()*(dry?.43:.34))
      lights.push(.69+.3*rng())
    }
    for(let j=0;j<256;j++)for(let k=0;k<w;k++){
      const v=j/255,u=(k+.5)/w
      const r=u*n+v*v*.24*sin(31*u+v*3)
      const i=min(n-1,max(0,floor(r))),f=clamp(r-i)
      const e=1-abs(f*2-1)
      const cut=1.35*max(0,v-splits[i])**2+.008
      const a=clamp((tips[i]-v)*58+.6)*clamp((e-cut)*6+.72)
      const rib=.66+.29*e+.13*(f>.5)+.065*sin(f*12.57)
      const hue=lights[i]*rib*(.92+.15*rng())*(.91+.15*v)
      ink(x+k,y+j,hue,a)
    }
  }
  split(0,0,256,34,false)
  split(256,0,128,23,true)
  for(let j=0;j<128;j++)for(let k=0;k<128;k++){
    const ridge=j*.101+.15*sin(.103*k)+.065*sin(.324*k)
    const fiber=.45*sin(1.7*k+.3*ridge)+.36*sin(.48*k+.24*ridge)
    const shade=.73+.069*fiber+.21*(rng()-.5)-.26*pow(max(0,cos(tau*ridge)),5)
    ink(384+k,j,shade,1)
    ink(384+k,128+j,.98,k>62)
  }
  for(let i=0;i<86;i++){
    const x=5+54*rng(),rise=28+96*rng(),bend=.65*(rng()-.5)
    const light=.69+.31*rng()
    for(let j=0;j<rise;j++){
      const k=floor(x+bend*j*j/rise)
      if(k<2||k>61)continue
      ink(384+k,128+j,(.55+.45*j/rise)*light,1)
      if(j<.59*rise)ink(385+k,128+j,.53*light,1)
    }
  }
  const map=new THREE.DataTexture(pixels,512,256)
  map.name='Oasis fibres'
  map.generateMipmaps=true
  map.magFilter=THREE.LinearFilter
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.anisotropy=2
  map.needsUpdate=true
  return map
}

// Bare lower stems in the photograph have deep vertical furrows, finer
// fibres between them and short, much less regular transverse checks.
// Draw these as strokes in a wrapping tile. Only the register pair uses it.
function palmBark(){
  const rng=randomFor(93,254,79)
  const pixels=new Uint8Array(512*512*4)
  for(let i=0;i<pixels.length;i+=4){
    const c=unit(.67+.31*rng())
    pixels[i]=pixels[i+1]=pixels[i+2]=c
    pixels[i+3]=255
  }
  function stroke(x,y,light){
    const i=((y&511)*512+(x&511))*4
    // Weathered cracks are cool gray, the high ridges light brown.
    pixels[i]=min(255,pixels[i]*light)
    pixels[i+1]=min(255,pixels[i+1]*(.07+.93*light))
    pixels[i+2]=min(255,pixels[i+2]*(.16+.84*light))
  }
  for(let i=0;i<41;i++){
    const x0=(i+.6*rng())*512/41,p=rng()*tau,q=rng()*tau
    const deep=.26+.33*rng(),width=1+floor(rng()*3)
    for(let j=0;j<512;j++){
      const v=tau*j/512
      const x=floor(x0+3*sin(v+p)+1.3*sin(6*v+q)+.8*cos(17*v+p)+.9*rng())
      const shade=deep+.13*cos(v*4+q)+.18*rng()
      stroke(x-2,j,1.22)
      stroke(x-1,j,.74)
      for(let k=0;k<width;k++)stroke(x+k,j,shade)
      stroke(x+width,j,.8)
      stroke(x+width+1,j,1.15)
    }
  }
  for(let i=0;i<1800;i++){
    const across=i<86
    const n=across?28+130*rng():14+69*rng()
    const u=floor(512*rng()),v=512*rng(),slope=(rng()-.5)*.16
    const depth=across?.22+.19*rng():.55+.41*rng()
    let offset=v
    for(let j=0;j<n;j++){
      offset+=slope+.76*(rng()-.5)
      const a=u+j,b=floor(offset)
      const strength=clamp(min(j,n-j)*.15)
      stroke(across?a:b,across?b:a,1-(1-depth)*strength)
      stroke(across?a:b+1,across?b+1:a,1+.25*strength)
    }
  }
  const map=new THREE.DataTexture(pixels,512,512)
  map.name='Seventeen Palms exposed bark'
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=THREE.LinearFilter
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

function plantBatch(exposed=false){
  const positions=[],colors=[],uv=[],indices=[]
  function vertex(x,y,z,c,brightness=1,cell=plain,u=.5,v=.5){
    const i=positions.length/3
    positions.push(x,y,z)
    colors.push(unit(c.r*brightness),unit(c.g*brightness),unit(c.b*brightness))
    if(exposed)uv.push(u,v)
    else uv.push((cell[0]+cell[2]*u)/512,(cell[1]+cell[3]*v)/256)
    return i
  }
  function tri(a,b,c){indices.push(a,b,c)}
  function quad(a,b,c,d){indices.push(a,b,d,d,b,c)}
  function mesh(map){
    const main=new THREE.BufferGeometry()
    main.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    main.setAttribute('color',new THREE.Uint8BufferAttribute(colors,3,true))
    main.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    main.setIndex(indices)
    main.computeVertexNormals()
    main.computeBoundingSphere()
    const part=new THREE.Mesh(main,new THREE.MeshLambertMaterial({
      map,vertexColors:true,side:THREE.DoubleSide,shadowSide:THREE.DoubleSide,
      alphaTest:exposed?0:.38,alphaToCoverage:!exposed
    }))
    part.name=exposed?'Exposed palm trunks':'Desert palms and rushes'
    part.receiveShadow=part.castShadow=true
    return part
  }
  return {vertex,tri,quad,mesh}
}

// A site uses metre offsets in X/Z and survey elevations in Y. Batch
// plant parts and wetland detail together, with a second terrain-following
// mesh for diffuse contact. No alpha blend sorting on the fronds.
function oasisBed(site,heightAt,near){
  const accents=[],tones=[],patches=[]
  const foliage=plantBatch(),{vertex,tri,quad}=foliage
  function ground(x,z){return heightAt(x+site.x,z+site.z)}

  // Maximum darkening near the collar, then diffuse sky occlusion.
  // A weak, longer extension follows the fixed ENE shadow direction
  // beyond the dynamic shadow map. Let the actual sun draw the hard edge.
  function patch(x,z,rx,rz,angle,tint,opacity,seed=0){
    const fine=near&&max(rx,rz)>.73
    const slices=fine?11:7
    const c=cos(angle),s=sin(angle)
    const rgb=color(tint)
    function corner(u,v,a){
      const dx=x+c*u-s*v,dz=z+s*u+c*v
      accents.push(dx,ground(dx,dz)+.019,dz)
      tones.push(rgb.r,rgb.g,rgb.b,a)
    }
    const center=accents.length/3
    corner(0,0,opacity)
    for(let j=fine?0:1;j<2;j++)for(let i=0;i<slices;i++){
      const t=i*tau/slices,r=(j?.99:.51)*(1+.092*sin(5*t+seed)+.058*cos(3*t+.18*seed))
      const k=accents.length/3,l=i+1===slices?k+1-slices:k+1
      corner(r*rx*cos(t),r*rz*sin(t),j?0:opacity*.63)
      if(!j||!fine)patches.push(center,l,k)
      else patches.push(k-slices,l-slices,k,k,l-slices,l)
    }
  }
  function root(x,z,r){
    patch(x,z,r*1.75,r*1.44,-.48,0x2c2018,.52,x)
    patch(x+1.35*r,z-.72*r,r*2.89,r*.91,-.49,0x271e1b,.24,z)
  }
  // Tufts vary in overall shape and the inclination of individual stems.
  // All bases are sampled per tuft, including along the steep Five Palms lip.
  function tussock(x,z,w,h,c,rng,n=5){
    const y=ground(x,z)
    const first=rng()*tau
    for(let j=0;j<n;j++){
      const a=first+j*2.4,b=w*(.29+.22*rng()),spread=w*.095*j
      const dx=cos(a),dz=sin(a),ux=-b*dz,uz=b*dx
      const top=h*(.82+.36*rng())*(1-.32*j/n)
      const u=dx*spread,v=dz*spread
      const f=.75+.47*rng()
      const k=vertex(x-ux*.55+u*.48,y-.09,z-uz*.55+v*.48,c,f*.55,saltgrass,0,0)
      vertex(x+ux*.55+u*.48,y-.09,z+uz*.55+v*.48,c,f*.55,saltgrass,1,0)
      vertex(x+ux+u,y+top,z+uz+v,c,f,saltgrass,1,1)
      vertex(x-ux+u,y+top,z-uz+v,c,f,saltgrass,0,1)
      quad(k,k+1,k+2,k+3)
    }
    if(w>.55)patch(x,z,w*.73,w*.65,first,0x382f21,.3,x)
  }
  function finish(map){
    const group=new THREE.Group()
    group.name=site.name
    group.position.set(site.x,0,site.z)
    group.add(foliage.mesh(map))
    if(patches.length){
      const g=new THREE.BufferGeometry()
      g.setAttribute('position',new THREE.Float32BufferAttribute(accents,3))
      g.setAttribute('color',new THREE.Float32BufferAttribute(tones,4))
      g.setIndex(patches)
      g.computeBoundingSphere()
      const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({
        vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,
        polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,forceSinglePass:true
      }))
      mesh.name='Salt and contact'
      group.add(mesh)
    }
    return group
  }
  return {ground,near,vertex,tri,quad,patch,root,tussock,finish,wood}
}

// The three oases share their atlas. Each active site keeps just one
// resolution. Hysteresis prevents repeated swaps at the distance thresholds.
export function streamOases(scene,heightAt,sites){
  let map
  const active=new Map()
  function dispose(group){
    scene.remove(group)
    group.traverse(m=>{
      m.geometry?.dispose()
      if(m.material?.map&&m.material.map!==map)m.material.map.dispose()
      m.material?.dispose()
    })
  }
  return (x,z)=>{
    for(const site of sites){
      const d=(x-site.x)**2+(z-site.z)**2
      const last=active.get(site)
      if(d>(last?785:730)**2){
        if(last){dispose(last.group);active.delete(site)}
        continue
      }
      const near=d<(last?.near?182:152)**2
      if(last?.near===near)continue
      if(last)dispose(last.group)
      const bed=oasisBed(site,heightAt,near)
      if(!map){
        photograph(foliageURL,fibres,photo=>{
          for(const {group} of active.values())group.traverse(mesh=>{
            if(mesh.material?.map===map)mesh.material.map=photo
          })
          map=photo
        })
      }
      const group=site.build(bed,site,map)
      scene.add(group)
      active.set(site,{group,near})
    }
    if(!active.size&&map){map.dispose();map=null}
  }
}

// Only the two trunks beside the barrel are visible from arm's length.
// The wiry bases break up the root flare. Small dark pits with torn
// raised rims follow the old scars on the left stem in the photograph.
function exposedStem(bed,x,z,base,side,seed){
  const {vertex,tri,quad}=bed
  const rng=randomFor(48,seed,395)
  const husk=color(0x867262)
  for(let i=0;i<11;i++){
    const a=tau*(i+.5*rng())/11,drift=.36*(rng()-.5)
    const width=.085+.13*rng()
    const h=.15+.17*rng()
    for(const [j,[dy,r,b]] of [[-.46,.62,.4],[.018,.46,.62],[.096,.43,.75],[h,.367,.66]].entries()){
      for(let u=-1;u<=1;u++){
        const t=a+u*width+j*drift*.33,d=r+(u?-.028:j===3?0:.012)
        const k=vertex(x+d*cos(t),base+dy,z+d*sin(t),husk,b*(u?.77:1),wood,(u+1)*.25,j*.25)
        if(u>-1&&j)quad(k-4,k-3,k,k-1)
      }
    }
  }
  const rim=color(0x917865),pit=color(0x554940)
  function scar(a,h,w){
    const point=(u,v,r,c,b)=>vertex(x+r*cos(a)-u*sin(a),base+h+v,z+r*sin(a)+u*cos(a),c,b)
    const hub=point(0,0,.381,pit,.46)
    for(let j=0;j<3;j++)for(let i=0;i<10;i++){
      const t=i*tau/10
      const r=w*(.8+.31*rng())*[.47,.74,1.36][j]
      const k=point(r*cos(t),1.19*r*sin(t),[.383,.385,.364][j],j?rim:pit,.71-.32*sin(t))
      const l=i===9?k-9:k+1
      if(!j)tri(hub,k,l)
      else quad(k-10,l-10,l,k)
    }
  }
  if(side>0){
    scar(-.44,1.15,.014)
    scar(-.431,1.26,.015)
    scar(-1.15,1.32,.011)
  }else scar(.54,.73,.011)
}

// Split tips of old fans sweep down in loose bundles. Keep the
// opening east of the keg clear, including oblique views from the wash.
function registerFronds(bed,base){
  const {vertex,quad}=bed
  const rng=randomFor(728,9,416)
  const shades=[0xb7a186,0x947357,0xcab394,0x947e69].map(color)
  function bundle(x,z,bottom,w,bend,shade){
    const top=2.17+.36*rng()
    // A pleated, split dry fan behind a few independently curled strips.
    for(let j=0;j<8;j++){
      const strand=j>0
      const edge=strand?(j-4)*.28:0
      const span=strand?.004+.012*rng():w
      const dx=strand?.022+.058*rng():0
      const drift=(rng()-.5)*.092
      const tip=bottom+(strand?.29*rng()-.043:0)
      const tint=shades[floor(shades.length*rng())]
      const n=strand?1:4
      for(let k=0;k<=3;k++){
        const f=k/3,dy=(top-tip)*(1-f)
        for(let i=0;i<=n;i++){
          const s=i*2/n-1
          const q=edge*w+s*span*(1-.84*f*f)
          const u=x+dx+.066*sin(3.4*f)-.13*(1-f)**3-.033*(q/w)**2
          const v=z+q+bend*f+drift*f*f
          const lume=shade*(.42+.48*f)*(i%2?.87:1.08)
          const id=vertex(registerX+u,base+tip+dy,registerZ+v,tint,lume,
            blade,strand?.093*j+.031*i:i/n,f)
          if(i&&k)quad(id-n-2,id-n-1,id,id-1)
        }
      }
    }
  }
  bundle(-.58,-.25,.47,.37,.16,.43)
  bundle(-.59,.26,.32,.31,-.18,.38)
  bundle(.28,.94,.51,.22,.11,.68)
  bundle(.36,-.91,.79,.22,-.05,.78)
  bundle(.42,-.69,1.02,.19,.1,1.05)
  bundle(.39,-.5,1.17,.17,.09,.83)
  bundle(.29,-.29,1.44,.2,.13,.87)
  bundle(.33,.24,1.59,.23,-.17,.72)
}

// A California fan palm. Stem scars persist on bare lower trunks. Live
// leaves fold along radial ribs and droop at the divided outer third.
// Older fans hang almost parallel to the stem in overlapping dry layers.
function washingtonia(bed,x,z,top,skirt,radius,seed,dead=false,side=0){
  const {near,ground,vertex,tri,quad,root}=bed
  const rng=randomFor(27,seed,288)
  const det=randomFor(91,seed,3)
  // Two surveyed southern crowns share a much narrower opening below.
  // Keep both lower stems straight through the register, then sweep back
  // to their original crown positions without shifting the aerial heights.
  const habit=randomFor(37,seed,15)
  const baseAngle=habit()*tau
  const offset=dead?0:.12+1.03*habit()**1.55
  const bx=side?registerX:x+offset*cos(baseAngle)
  const bz=side?registerZ+side*.615:z+offset*sin(baseAngle)
  const base=ground(bx,bz)
  top+=ground(x,z)-base
  // Reserve the measured average height of the folded crown above the
  // stalk attachments. Aerial heights include the standing central spears.
  const depth=1.17+.18*habit()
  const trunk=top-(dead?.24:2.34*depth*radius)
  const lean=.037*trunk*rng(),direction=rng()*tau
  const sweep=h=>clamp(side?(h-1.71)/(trunk-1.71):h/trunk)**1.4
  const cx=h=>bx+(x-bx+cos(direction)*lean)*sweep(h)
  const cz=h=>bz+(z-bz+sin(direction)*lean)*sweep(h)
  const stem=color(dead?0x9c8c7b:side?0xbca28b:0x91806e),straw=color(0xaf9270)
  const green=color([0x7d884a,0x8b924c,0x76854c,0x889352][seed%4])
  const petiole=color(0x989057)
  const size=.27+.075*rng()
  const cover=(.68+.17*rng())*(side||dead?1:1.01+.25*clamp((top-5)*.2)+.27*habit())
  const sides=near?(side?48:12):8
  const layers=[[-.48,1.52,.47],[.33,1.24,.75],[trunk*.38,1,.88],
    [trunk*.82,.93,1],[trunk,1.08,.77]]
  function shell(rows,tint,cell){
    const exposed=!cell
    const {vertex,tri,quad}=exposed?bed.pair:bed
    let prev
    for(const [j,[h,r,b]] of rows.entries()){
      let ring
      for(let i=0;i<=sides;i++){
        // Put the duplicate UV seam on the west side of the exposed
        // stems, away from the door, so normals are shared at the front.
        const a=i*tau/sides+(exposed?PI:0)
        const relief=.05*cos(3*a+seed+h*.61)+.037*sin(5*a+seed)+.07*cos(7*a)
        let width=r*(1+relief),u=i/sides,v=clamp((h+.5)/(trunk+.6))
        let brightness=b*(1+.1*cos(3*a+seed)+.06*sin(5*a))
        if(exposed){
          width=r+.026*relief
          // About 1.2 mm per texel. Bend the grain along the stem, with
          // an integer repeat around the circumference at every height.
          u=4*u+side*.21+.046*sin(h*3+seed)+.012*cos(a*7+seed+h*4)
          v=1.64*h+.053*cos(a*3+seed+h)+.034*sin(a*2-h*3)+side*.18
          const recess=max(0,-side*sin(a))
          const collar=clamp((h-1.28)*1.64)
          brightness*=.99+.14*sin(11*a+.57*h+seed)+.084*cos(5*h+3*a)
          brightness*=(1-.58*recess*recess)*(1-.45*collar)
        }
        const k=vertex(cx(h)+cos(a)*width,base+h,cz(h)+sin(a)*width,tint,brightness,cell,u,v)
        if(i===0)ring=k
        else if(prev!==undefined)quad(prev+i-1,prev+i,k,k-1)
      }
      prev=ring
    }
    const cap=vertex(cx(trunk),base+trunk+.025,cz(trunk),tint,.8)
    for(let i=0;i<sides;i++)tri(prev+i,prev+i+1,cap)
  }
  if(side&&near){
    shell([[-.48,.48,.51],[.09,.427,.74],[.42,.375,.87],[.63,.375,.91],
      [.84,.375,.98],[1.07,.375,1],[1.31,.375,.98],[1.56,.375,.91],
      [1.87,.366,.81],[2.28,size,.68],[trunk*.82,.93*size,.68],[trunk,size,.72]],stem)
    exposedStem(bed,bx,bz,base,side,seed)
  }else shell(layers.map(([h,r,f])=>[h,r*size,f]),stem,wood)
  root(bx,bz,skirt<1?max(1.18,cover*1.4):.72)
  if(near&&(skirt<1||side)){
    // Fallen stalks and collapsed fans against the flared roots. Keep
    // most in a single drift, with bare sand around the opposite side.
    const debris=randomFor(3,seed,209)
    for(let j=0;j<6;j++){
      const a=side?PI-side*(debris()-.31)*2.2:seed*2.4+2.5*(debris()-.5)
      const dx=cos(a),dz=sin(a),r=cover*(1.02+debris()*1.13)
      const x=bx+dx*r,z=bz+dz*r,y=ground(x,z)+.036
      const pale=.52+.51*debris()
      const k=vertex(bx+dz*.048,base+.38,bz-dx*.048,straw,.32)
      vertex(bx-dz*.048,base+.38,bz+dx*.048,straw,.32)
      vertex(x-dz*.023,y,z+dx*.023,straw,pale)
      vertex(x+dz*.023,y,z-dx*.023,straw,pale)
      quad(k,k+1,k+2,k+3)
      const next=r+.24+debris()*.42,w=.08+.22*debris()
      for(let i=0;i<2;i++){
        const t=i?1:-1,u=bx+dx*next-dz*t*w,v=bz+dz*next+dx*t*w
        vertex(u,ground(u,v)+.035,v,straw,pale,blade,i,1)
      }
      const hinge=vertex(x,y+.01,z,straw,.56,blade,.5,0)
      tri(hinge,k+4,k+5)
    }
  }
  if(skirt<trunk-.24){
    const extent=trunk-skirt
    const tear=side?0:extent*(.06+.44*habit())
    const direction=habit()*tau
    const shoulder=.45+.28*habit()
    shell([[skirt+.04,size*.97,.24],[skirt+extent*.29,cover*.53,.31],
      [trunk-extent*.28,cover*.76,.42],[trunk+.03,cover*.57,.32]],straw,wood)
    // Successive layers start at different heights and overlap radially.
    const count=near?Math.ceil(extent*9.2)+14:Math.ceil(extent*3.6)+8
    for(let j=0;j<count;j++){
      const a=j*2.4+det()*.65,t=j/count
      // The retained skirt is denser above its midpoint and opens on
      // one side. Lift both attachment and end of the weathered sector.
      const torn=max(0,cos(a-direction))**2
      const hem=skirt+tear*torn*(.85+.15*sin(6*a))
      const h=max(hem+.38,trunk-(trunk-hem-.68)*t+.84*(det()-.39))
      // The front is open under short frayed tips. Dead leaves at the
      // back and outer edges hang down beside the bare trunk.
      const drape=side?clamp((.32-cos(a)+side*.43*sin(a))*1.8)*t*t:0
      const reach=min(1.52+1.71*det(),h-hem+.06+.5*det())+1.56*drape
      const width=(near?.41:.52)*(.66+.7*det())
      const fullness=1-.46*(t-shoulder)**2-.22*torn*t
      const skirtLine=fullness+.13*sin(2*a+seed)*sin(PI*t)+.077*cos(seed+h*1.7+a)
      const flare=cover*(.94+det()*.29)*skirtLine*(1+.17*(1-t)**3)
      const hue=(.81+det()*.42)*(1-.24*t*t)*(1-.24*(1-t)**4)
      const countU=near?2:1
      const drift=(det()-.5)*.59,bend=.71+.27*det()-.13*t+.085*sin(3*a)
      const skew=.18*sin(seed+a*3),flip=j%3===1
      for(let v=0;v<=2;v++){
        const dy=h-reach*(v===2?1:.4*v)
        const r=v===0?size:v===1?flare:flare*bend
        for(let u=0;u<=countU;u++){
          const edge=2*u/countU-1,lateral=(width*edge+drift*v*.5)*(v===0?.32:v===1?1:.71)
          const dist=r*(1-.16*edge*edge)
          const fray=v===2?.14*edge*edge+skew*edge:0
          const end=side&&cos(a)>.35?max(dy+fray,1.79):dy+fray
          const k=vertex(cx(dy)+cos(a)*dist-sin(a)*lateral,base+end,
            cz(dy)+sin(a)*dist+cos(a)*lateral,straw,hue*(v===0?.37:v===1?.87:1.04),
            blade,flip?1-u/countU:u/countU,v*.5)
          if(u&&v)quad(k-countU-2,k-countU-1,k,k-1)
        }
      }
    }
  }
  if(dead)return
  // In the supplied Washingtonia reference the 16 ascending and 19
  // spreading stalks form a rounded green crown over the older leaves.
  // Preserve the wider California fan and local D24 canopy heights.
  const leaves=38+floor(5*rng())
  const start=rng()*tau
  const spread=1.13+.28*clamp((top-5)/6)
  for(let j=0;j<leaves;j++){
    const t=j/(leaves-1),a=start+j*2.4+.24*(rng()-.5),dx=cos(a),dz=sin(a)
    const angle=1.72-2.32*t-.54*t*t+(rng()-.5)*.49
    const length=radius*(.76+.34*rng())*(.73+.27*sin(t*PI))
    const reach=radius*(1.16+.34*rng())
    const split=(.8+.4*rng())*(.63+.36*sin(t*PI))
    const bend=.085+.29*rng()+.47*t
    const curl=(rng()-.5)*.85
    const aged=t>.84
    const lamp=(.98+.29*rng())*(1-.26*t*t)
    const leaf=green.clone().lerp(straw,clamp((t-.66)*2.91))
    const rootX=cx(trunk)+dx*.15,rootZ=cz(trunk)+dz*.15
    const rootY=base+trunk+.17-.66*t
    const mid=length*cos(angle)*spread
    const attachX=rootX+dx*mid,attachZ=rootZ+dz*mid
    const attachY=rootY+length*sin(angle)*depth
    if(!near&&j%3===1)continue
    const stalk=aged?straw:petiole
    const join=vertex(rootX+dz*.069,rootY,rootZ-dx*.069,stalk,.44)
    vertex(rootX-dz*.069,rootY,rootZ+dx*.069,stalk,.44)
    let end=join
    if(near){
      // A petiole arches above its chord before the heavy fan bends
      // downwards. Older stalks retain more of this curvature.
      const camber=length*(.089+.079*t+.026*cos(j*2.31))
      const r=.51*mid+.05*sin(angle)
      const y=rootY+.51*(attachY-rootY)+camber*cos(angle)
      const x=rootX+dx*r,z=rootZ+dz*r
      end=vertex(x+dz*.045,y,z-dx*.045,stalk,.73)
      vertex(x-dz*.045,y,z+dx*.045,stalk,.73)
      quad(join,join+1,end+1,end)
    }
    vertex(attachX+dz*.032,attachY,attachZ-dx*.032,stalk,.86)
    vertex(attachX-dz*.032,attachY,attachZ+dx*.032,stalk,.86)
    quad(end,end+1,end+3,end+2)
    const n=near?(j%2?7:6):4
    const hub=vertex(attachX,attachY,attachZ,leaf,lamp*.6,fan,.5,0)
    // Each clump of leaflets shares its folded inner web, then separates
    // along a radial slit. Vary the length, weight and twist per clump.
    const web=.43+.12*cos(2.41*j+seed)
    function leaflet(u,q,tip,weight,twist){
      const frac=2*u/n-1,w=split*frac
      const lengthwise=reach*q*tip
      const radial=cos(w)*lengthwise
      const span=sin(w)*lengthwise*(near?1:1.08)
      const rib=-.062*cos(PI*u)*q+.16*abs(span)*(1-t)
      const theta=angle-.085-bend*q*q+.18*frac*sin(j*3+seed)+twist
      const fold=(rib+curl*span)*q
      const r=(radial*cos(theta)-fold*sin(theta))*spread
      const y=(radial*sin(theta)+fold*cos(theta))*depth-(.16+.33*t)*span**2-weight
      return vertex(attachX+dx*r-dz*span,attachY+y,attachZ+dz*r+dx*span,
        leaf,lamp*(.79+.33*q+.11*cos(u*PI)),fan,j%3?u/n:1-u/n,q)
    }
    for(let u=0;u<=n;u++){
      const k=leaflet(u,near?web:1,1,0,0)
      if(u)tri(hub,k-1,k)
    }
    if(near)for(let u=0;u<n;u++){
      const phase=seed+j*3.71+u*2.39
      const gap=.036+(.061+.084*t)*(.5+.5*cos(phase))
      const tilt=.18*sin(phase*2.48)*(.36+t)
      const tip=.98+.103*sin(phase)
      const drop=(.042+.29*t)*(.55+.51*cos(phase*3.25))
      const i=leaflet(u+gap,1,tip,drop,tilt)
      leaflet(u+1-gap,1,tip+.037*cos(phase),drop+.037*sin(phase),tilt*.66)
      quad(hub+u+1,hub+u+2,i+1,i)
    }
    // Radial bundles break into finer pendant strips toward the tips.
    if(near&&t>.32){
      const f=.86*sin(seed+j*5.68)
      for(const frac of [f,-.74*f]){
        const w=frac*split,dir=angle-.14-bend*.42-.17*frac
        const advance=reach*spread*cos(w),across=reach*sin(w)
        const tip=1.05+.24*cos(.8*j+seed+frac)**2
        function edge(q,offset,light){
          const d=advance*q*cos(dir)-.17*max(0,q-.8)
          const s=across*q+offset
          const y=reach*q*cos(w)*sin(dir)*depth-(.51+.23*t)*max(0,q-.59)**2
          return vertex(attachX+dx*d-dz*s,attachY+y,attachZ+dz*d+dx*s,
            leaf,lamp*light)
        }
        const base=hub+1+Math.round((frac+1)*.5*n)
        const k=edge(.85,.029,1.15)
        edge(.85,-.029,.85)
        edge(tip,.014*curl,1.39)
        tri(base,k,k+1)
        tri(k+1,k,k+2)
      }
    }
  }
}

// Small salt blooms break up the sand beside the dry seep. The grass is
// clustered at the margins and keeps open patches of bare ground visible.
function seep(bed,x,z,w,d,seed,count){
  if(!bed.near)return
  const rng=randomFor(468,seed,91)
  const shades=[0x938546,0x808047,0xa08c56,0x84784d,0x77723d].map(color)
  for(let j=0;j<count;j++){
    const a=rng()*tau,r=rng()**.58
    const dx=x+cos(a)*w*r,dz=z+sin(a)*d*r
    const scale=.25+rng()**2*.78
    bed.patch(dx,dz,scale*1.3,scale*.76,rng()*tau,0xeee1c6,.15+.30*rng(),j)
    if(j%3===0){
      const c=shades[floor(rng()*shades.length)]
      const n=floor(3+rng()*6)
      for(let i=0;i<n;i++){
        const u=dx+.59*(rng()-.5),v=dz+.7*(rng()-.5)
        bed.tussock(u,v,.28+.36*rng(),.16+.27*rng(),c,rng,3)
      }
    }
  }
}

function brush(bed,x,z,r,h,seed){
  const rng=randomFor(98,seed,13)
  const c=color([0x737344,0x6c6c39,0x77764b,0x7a7840][seed%4])
  const count=bed.near?22:8
  for(let i=0;i<count;i++){
    const a=i*2.4,s=(i/count)**.6,dx=x+cos(a)*s*r,dz=z+sin(a)*s*r
    const t=(.85+rng()*.27)*(1-.53*s*s)
    bed.tussock(dx,dz,r*(bed.near?.6:.96),h*t,c,rng,bed.near?6:4)
  }
  bed.patch(x,z,r,r,seed,0x40351e,.21,seed)
}

// Separate short post with a stippled end of weathered bottle caps.
function capPost(bed,px,pz){
  const {ground,vertex,quad,tri,root}=bed
  const rng=randomFor(482,76)
  function turned(u,v,y,profile,tint,sides,slats=false){
    let prev
    for(const [h,r,q=1] of profile){
      let start
      for(let i=0;i<=sides;i++){
        const t=i*tau/sides
        const k=vertex(u+cos(t)*r,y+h,v+sin(t)*r,tint,
          q*(slats?.91+.24*cos(5*t):1),slats?wood:plain,i/sides,h)
        if(!i)start=k
        else if(prev!==undefined)quad(prev+i-1,prev+i,k,k-1)
      }
      prev=start
    }
    const hub=vertex(u,y+profile.at(-1)[0],v,tint,.6)
    for(let i=0;i<sides;i++)tri(prev+i,prev+i+1,hub)
  }
  const py=ground(px,pz),oak=color(0x916e4d)
  turned(px,pz,py,[[-.19,.15,.58],[.9,.13]],oak,12,true)
  for(let j=0;j<19;j++){
    const a=j*2.4,r=.102*Math.sqrt(j/18)
    const c=color([0x756b52,0x92442a,0x9f8967,0x77776d][floor(4*rng())])
    turned(px+r*cos(a),pz+r*sin(a),py,[[.89,.021],[.908+rng()*.014,.018]],c,6)
  }
  root(px,pz,.22)
}

function fallen(bed){
  const {ground,vertex,tri,quad,patch,near}=bed
  const rng=randomFor(347,716)
  const dx=.565,dz=.825
  const bark=color(0x938171),roots=color(0x6d553e),hay=color(0xb69870)
  // The root plate, scarred trunk and collapsed fans lie on one pitched
  // axis, with a partial burial at the two thick ends.
  const rise=(ground(dx*3,dz*3)-ground(-dx*3,-dz*3))/6
  const y=ground(0,0)+.239
  function point(d,u,v,c,light,cell,s,t){
    return vertex(dx*d-dz*u,y+rise*d+v,dz*d+dx*u,c,light,cell,s,t)
  }
  const rings=[[-3.62,.49],[-3.26,.72],[-2.98,.45],[-2.48,.36],[-.3,.32],[1.67,.35],[2.51,.48],[3.1,.38]]
  const sides=near?17:9
  let first
  for(let j=0;j<rings.length;j++){
    const [d,r]=rings[j]
    for(let i=0;i<=sides;i++){
      const a=tau*i/sides,scale=r*(1+.044*cos(5*a)+.062*sin(3*a+j))
      const k=point(d,scale*cos(a),scale*sin(a),j<2?roots:bark,.9+.24*sin(a),wood,
        (d+3.62)/6.72,i/sides)
      if(!i&&!j)first=k
      if(i&&j)quad(k-sides-2,k-sides-1,k,k-1)
    }
  }
  for(const j of [0,rings.length-1]){
    const hub=point(rings[j][0],0,0,roots,.78)
    const offset=first+j*(sides+1)
    for(let i=0;i<sides;i++)tri(hub,offset+i,offset+i+1)
  }
  for(let i=0;i<(near?158:40);i++){
    const a=i*2.4,r=.28+.28*rng()
    const root=i%2===0,d=root?-3.24:1.86+rng()*.7
    const end=d+(root?-1:1)*(.36+1.12*rng())
    const width=root?.046:.29
    const reach=r*(1.18+.94*rng())
    const tint=root?roots:hay,light=.71+.5*rng()
    const k=point(d,r*cos(a)-width,r*sin(a),tint,.57,blade,0,0)
    point(d,r*cos(a)+width,r*sin(a),tint,.57,blade,1,0)
    const tip=max(-.25,reach*sin(a)-.15)
    point(end,reach*cos(a)+width,tip+.12,tint,light,blade,1,1)
    point(end,reach*cos(a)-width,tip-.12,tint,light,blade,0,1)
    quad(k,k+1,k+2,k+3)
  }
  patch(0,0,4.7,.66,.97,0x352617,.54)
  for(const d of [-3.37,3.26])patch(d*dx,d*dz,1.76,1.43,.97,0x362615,.57)
  seep(bed,2.4,-2.9,7.9,3.1,153,92)
  seep(bed,4.5,1.2,3.1,2.8,249,37)
  brush(bed,-1,-35,4.7,2.7,5)
}

// Local east/south, crown height, lowest attached dry fronds and a
// spread multiplier. Seventeen Palms uses prominent D24 canopy returns,
// above the nearest eight ground returns, checked against NAIP. Individual
// bases and splits in overlapping crowns are estimates. See docs/oasis.md.
const seventeen=[
  [-15.8,-49.4,11.56,3.4,1.03],[-19.8,-48.9,11.32,4.15,.99],
  [-17.8,-46.2,10.50,.35,.94],[-22.1,-46.4,10.33,3.2,1.01],
  [-14.8,-42.4,10.01,.54,.96],[-14.1,-38.1,9.78,.33,.96],
  [-22.6,-37.3,9.67,2.84,.98],[-7.5,-28.3,10.99,3.7,1.11],
  [-2.8,-13.8,10.99,.43,1.14],[-5.1,-13.4,9.65,.17,1.04],
  [-5.5,-8.2,9.04,-.15,1.03],[-4.1,-6.3,7.91,.08,.91],
  [1.7,15.9,8.84,-.14,1.06],[-2.7,17.9,6.87,.16,.93],
  [1.8,20.8,7.16,.06,.97],[4.6,23.6,7.07,-.1,.92],
  [7.7,24.9,8.31,1.96,1.08,-1],[6.2,26.8,7.96,1.96,1.01,1],
  [4.6,29.4,5.84,.04,.84],[3,35,8.09,.08,.97],
  [.4,34.7,7.82,.2,1.05],[5.9,34.6,7.94,-.14,.98],
  [7,41.9,6.12,.03,.91]
]
const five=[
  [-4.9,-1.6,10.3,2.54,1.04],[.2,-3.4,9.6,.75,1.03],
  [-.39,.07,8.1,.11,1.0],[.89,3.49,7.1,-.04,.88]
]
function grove(bed,site,map){
  if(!site.trees)fallen(bed)
  else{
    if(site.trees===seventeen&&bed.near)bed.pair=plantBatch(true)
    site.trees.forEach(([x,z,h,hem,r,side],i)=>washingtonia(bed,x,z,h,hem,r,i+site.x,false,side))
    if(site.trees===seventeen){
      brush(bed,-14,-58,5.8,3.2,8)
      brush(bed,32,-40,2.02,1.74,19)
      brush(bed,49,48,6.5,3.2,21)
      brush(bed,-12,-35,1.2,.78,9)
      brush(bed,-1.2,-10,.91,.58,7)
      brush(bed,6.8,18.7,.87,.73,3)
      brush(bed,3.6,34.4,1.31,.84,18)
      seep(bed,-18,-42,6.56,10,15,42)
      seep(bed,-4,-12,6.11,5.66,67,36)
      seep(bed,2,26,6.13,15.5,58,77)
      if(bed.near){
        capPost(bed,9.21,29.08)
        registerFronds(bed,bed.ground(registerX,registerZ))
      }
    }else{
      washingtonia(bed,-1.5,-4.8,5.43,2.97,.73,65,true)
      washingtonia(bed,-11,-3.9,2.06,2.35,.71,69,true)
      brush(bed,-7.5,20.8,4.9,2.31,13)
      brush(bed,-31,-2,3.4,1.9,16)
      brush(bed,-2.4,2.5,.92,.69,5)
      seep(bed,.5,.4,5.9,7.6,75,98)
    }
  }
  const group=bed.finish(map)
  if(bed.pair){
    const y=bed.ground(registerX,registerZ)+1.04
    group.add(oasisRegister(registerX,registerZ,y))
    const pair=bed.pair.mesh(null)
    group.add(pair)
    photograph(stemURL,palmBark,photo=>{
      pair.material.map=pair.material.bumpMap=photo
      pair.material.bumpScale=.0013
      pair.material.needsUpdate=true
    })
  }
  return group
}

const sites=[
  {name:'Seventeen Palms Oasis',x:32840,z:-29880,trees:seventeen,build:grove},
  {name:'Five Palms Oasis',x:33231,z:-29280,trees:five,build:grove},
  {name:'Una Palma',x:32704,z:-28998,build:grove}
]
export function oasis(scene,heightAt){
  // Start both small crops alongside the vehicle and terrain loading.
  if(typeof Image!=='undefined'){
    source(foliageURL)
    source(stemURL)
  }
  return streamOases(scene,heightAt,sites)
}
