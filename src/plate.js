import * as T from 'three'
import {defaultPlate,normalizePlate} from './customization.js'

// Original narrow press alphabet. Coordinates are centre lines in a
// 34 × 88 die. M begins a disconnected line and Q rounds a shoulder.
const glyphs={
  A:'0 88 14 0 20 0 34 88 M6 59 28 59',
  B:'0 43 18 43 Q34 43 34 59 34 72 Q34 88 18 88 0 88 0 0 18 0 Q32 0 32 15 32 28 Q32 43 18 43',
  C:'34 21 34 16 Q34 0 17 0 Q0 0 0 17 0 71 Q0 88 17 88 Q34 88 34 72 34 66',
  D:'0 0 16 0 Q34 0 34 19 34 69 Q34 88 16 88 0 88 0 0',
  E:'34 0 0 0 0 88 34 88 M0 43 29 43',
  F:'34 0 0 0 0 88 M0 43 29 43',
  G:'34 20 34 16 Q34 0 17 0 Q0 0 0 17 0 71 Q0 88 17 88 Q34 88 34 72 34 46 19 46',
  H:'0 0 0 88 M34 0 34 88 M0 42 34 42',
  I:'4 0 30 0 M17 0 17 88 M4 88 30 88',
  J:'9 0 34 0 34 71 Q34 88 17 88 Q0 88 0 71 0 65',
  K:'0 0 0 88 M34 0 0 53 M14 35 34 88',
  L:'0 0 0 88 34 88',
  M:'0 88 0 0 17 53 34 0 34 88',
  N:'0 88 0 0 34 88 34 0',
  O:'17 0 Q0 0 0 18 0 70 Q0 88 17 88 Q34 88 34 70 34 18 Q34 0 17 0',
  P:'0 88 0 0 17 0 Q34 0 34 17 34 30 Q34 47 17 47 0 47',
  Q:'17 0 Q0 0 0 18 0 68 Q0 85 17 85 Q34 85 34 68 34 18 Q34 0 17 0 M18 67 37 90',
  R:'0 88 0 0 17 0 Q34 0 34 17 34 28 Q34 44 17 44 0 44 M15 44 34 88',
  S:'34 20 34 16 Q34 0 17 0 Q0 0 0 16 0 24 Q0 35 17 44 Q34 53 34 64 34 72 Q34 88 17 88 Q0 88 0 72 0 68',
  T:'0 0 34 0 M17 0 17 88',
  U:'0 0 0 70 Q0 88 17 88 Q34 88 34 70 34 0',
  V:'0 0 15 88 19 88 34 0',
  W:'0 0 5 88 17 42 29 88 34 0',
  X:'0 0 34 88 M0 88 34 0',
  Y:'0 0 17 42 34 0 M17 42 17 88',
  Z:'0 0 34 0 0 88 34 88',
  0:'17 0 Q3 0 3 17 3 71 Q3 88 17 88 Q31 88 31 71 31 17 Q31 0 17 0',
  1:'6 15 18 0 18 88',
  2:'0 20 0 16 Q0 0 17 0 Q34 0 34 16 34 24 Q34 33 19 48 Q0 66 0 81 0 88 34 88',
  3:'0 15 Q0 0 17 0 Q33 0 33 15 33 28 Q33 43 18 43 12 43 M18 43 Q34 43 34 60 34 72 Q34 88 17 88 Q0 88 0 70',
  4:'26 88 26 0 0 60 35 60',
  5:'33 0 2 0 1 40 Q8 34 17 34 Q34 34 34 51 34 72 Q34 88 17 88 Q0 88 0 71',
  6:'29 0 Q0 25 0 58 0 71 Q0 88 17 88 Q34 88 34 71 34 55 Q34 38 17 38 Q0 38 0 53',
  7:'0 0 34 0 34 6 Q12 48 10 88',
  8:'17 43 Q1 43 1 28 1 15 Q1 0 17 0 Q33 0 33 15 33 28 Q33 43 17 43 Q0 43 0 59 0 72 Q0 88 17 88 Q34 88 34 72 34 59 Q34 43 17 43',
  9:'5 88 Q34 63 34 30 34 17 Q34 0 17 0 Q0 0 0 17 0 33 Q0 50 17 50 Q34 50 34 35'
}

const W=768,H=384
const red=0xc71d30,blue=0x082957,gold=0xffc32a
// A small CPU stroke rasterizer keeps the lettering independent of system
// fonts and browser antialiasing. One colour and one pressed-depth image
// survive all edits, with no work needed while driving.
function stamp(map,depth,text,legacy){
  function ink(x,y,color,t){
    const k=4*(x+y*W)
    map[k]+=t*((color>>16)-map[k])
    map[k+1]+=t*(((color>>8)&255)-map[k+1])
    map[k+2]+=t*((color&255)-map[k+2])
  }
  for(let j=0;j<depth.length;j++){
    map[4*j]=legacy?14:239
    map[4*j+1]=legacy?16:240
    map[4*j+2]=legacy?19:234
    map[4*j+3]=255
    depth[j]=0
  }
  function line(a,b,c,d,r,color,press=0){
    const dx=c-a,dy=d-b,len=dx*dx+dy*dy||1
    const x0=Math.max(0,Math.floor(Math.min(a,c)-r-2)),x1=Math.min(W,Math.max(a,c)+r+2)
    const y0=Math.max(0,Math.floor(Math.min(b,d)-r-2)),y1=Math.min(H,Math.max(b,d)+r+2)
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const f=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/len))
      const u=x-a-dx*f,v=y-b-dy*f
      const edge=r-Math.sqrt(u*u+v*v)
      if(edge>-.5)ink(x,y,color,Math.min(1,edge+.5))
      if(press&&edge> -2){
        const k=x+y*W
        depth[k]=Math.max(depth[k],press*Math.min(1,(edge+2)*.26))
      }
    }
  }
  function stroke(path,x,y,sx,sy,r,color,press=0){
    const p=path.match(/[MQ]|-?\d+/g)
    let i=0
    const X=()=>x+sx*Number(p[i++]),Y=()=>y+sy*Number(p[i++])
    let a=X(),b=Y()
    while(i<p.length){
      if(p[i]==='M'){i++;a=X();b=Y();continue}
      if(p[i]==='Q'){
        i++
        const cx=X(),cy=Y(),ex=X(),ey=Y(),ax=a,ay=b
        for(let n=1;n<=8;n++){
          const t=n/8,s=1-t,u=ax*s*s+2*cx*s*t+ex*t*t,v=ay*s*s+2*cy*s*t+ey*t*t
          line(a,b,u,v,r,color,press)
          a=u;b=v
        }
      }else{
        const u=X(),v=Y()
        line(a,b,u,v,r,color,press)
        a=u;b=v
      }
    }
  }
  const cell=(letter,cx,y,sx,sy,r,color,press)=>{
    if(glyphs[letter])stroke(glyphs[letter],cx-sx*17,y,sx,sy,r,color,press)
  }
  if(legacy){
    // Redistribute the spare width of both narrow I punches.
    const centers=[216,259,302,332,362,405,448,491,521,551]
    for(const [i,letter] of [...'CALIFORNIA'].entries()){
      if(letter==='I')line(centers[i],48,centers[i],89,5.1,gold,184)
      else cell(letter,centers[i],48,.73,.466,5.1,gold,184)
    }
  }else{
    // Brush script, dots, cross stroke and the small lower legend.
    const script=(p,r=3.3)=>stroke(p,165,26,1.36,1.19,1.24*r,red)
    script('44 28 Q69 5 52 4 Q33 3 13 34 Q-13 79 22 76 Q35 75 50 58',4)
    script('65 43 Q62 33 48 51 Q33 75 50 66 Q57 61 67 43 Q46 86 77 55 Q106 12 95 7 Q86 4 75 40 Q60 88 99 49')
    script('103 38 Q77 90 119 49 M110 23 109 25 M108 38 144 33')
    script('119 57 Q164 5 146 4 Q129 3 116 61 Q109 92 103 84 Q97 75 137 54')
    script('151 37 Q134 42 133 59 Q134 73 150 59 Q164 45 155 39 Q142 32 153 48 Q172 54 183 32 Q176 26 174 38 Q172 46 192 38 Q167 80 211 41')
    script('214 35 201 61 Q250 7 231 44 Q215 78 254 40 M259 33 Q232 84 279 40 M265 19 266 17')
    script('296 35 Q289 25 273 45 Q262 71 284 50 Q291 44 297 33 Q277 66 321 55')
    stroke('16 0 16 26 16 13 Q16 7 10 7 Q1 7 1 17 Q1 26 9 26 Q16 26 16 20 M23 8 23 26 23 14 Q30 0 36 13 36 26 36 14 Q45 1 49 14 49 26 M55 8 63 26 71 8 M76 26 76 26 M100 11 Q86 1 85 17 Q85 31 100 23 M108 9 Q123 4 122 17 122 26 122 17 Q107 13 107 22 Q109 30 122 23 M130 26 130 26 M155 9 155 27 Q154 38 141 32 M155 14 Q150 4 143 10 Q135 21 145 25 Q152 27 155 20 M170 8 Q162 8 162 17 Q162 26 170 26 Q179 26 179 17 Q179 8 170 8 M185 8 193 26 201 8',199,333,1.84,.83,2.69,red)
  }
  for(let i=0;i<text.length;i++){
    const center=(W-1)*.5+96*(i-(text.length-1)*.5)
    cell(text[i],center,158,1.69,1.68,10.2,legacy?gold:blue,246)
  }
  // The tabs are intentionally fictional and carry no serial or seal.
  for(let y=35;y<96;y++)for(let x=31;x<140;x++){
    ink(x,y,0x525557,1)
    if(x>31&&x<139&&y>35&&y<95)ink(x,y,0xe3e6ea,1)
    ink(W-1-x,y,0xedb949,1)
  }
  for(let i=0;i<3;i++)cell('JUN'[i],52+i*34,45,.59,.46,3.95,0x113b8b)
  for(let i=0;i<4;i++)cell('2027'[i],645+i*25,45,.44,.46,2.9,0x232638)
  for(const y of [40,H-41])for(const x of [160,W-161]){
    line(x-9,y,x+9,y,8,0x20232b)
    line(x,y,x,y,10,0x59616a,142)
    line(x,y-1,x,y-1,8,0xbec2bd,202)
    line(x-4,y+3,x+4,y-3,1.7,0x454944)
  }
}

function sheet(){
  // Dimensions in metres. A narrow rubber backing, rolled aluminium edge
  // and recessed enamel share a single draw. The contour runs CCW from
  // the upper-right corner as seen looking forward from behind the rig.
  const xyz=[],uv=[],colors=[],indices=[]
  const w=.1524,h=.0762,steps=6,N=4*(steps+1)
  function ring(margin,z,color){
    const start=xyz.length/3
    for(let k=0;k<4;k++)for(let j=0;j<=steps;j++){
      const theta=(k+j/steps)*Math.PI/2,r=.010-margin
      const x=(k===0||k===3?w-.010:.010-w)+r*Math.cos(theta)
      const y=(k<2?h-.010:.010-h)+r*Math.sin(theta)
      xyz.push(x,y,z)
      colors.push(color,color,color)
      uv.push(.5+x/(2*w),.5-y/(2*h))
      if(start){
        const a=k*(steps+1)+j,b=(a+1)%N
        indices.push(start-N+a,start-N+b,start+a,start+a,start-N+b,start+b)
      }
    }
  }
  ring(.0004,-.011,.018)
  ring(-.0016,-.008,.026)
  ring(-.0016,-.003,.045)
  ring(0,-.0026,.073)
  ring(0,.0002,.42)
  ring(.0015,.0014,.94)
  ring(.0032,.0014,1)
  ring(.005,0,.73)
  ring(.006,0,1)
  const start=xyz.length/3-N
  for(let i=2;i<N;i++)indices.push(start,start+i-1,start+i)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function texture(components,format,space){
  const t=new T.DataTexture(new Uint8Array(W*H*components),W,H,format)
  t.colorSpace=space
  t.generateMipmaps=true
  t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter
  t.anisotropy=4
  return t
}

export function mountPlate(root,text=defaultPlate,legacy=false){
  const map=texture(4,T.RGBAFormat,T.SRGBColorSpace)
  const relief=texture(1,T.RedFormat,T.NoColorSpace)
  const material=new T.MeshPhysicalMaterial({
    map,vertexColors:true,bumpMap:relief,bumpScale:.49,
    roughness:.45,metalness:.09,clearcoat:.29,clearcoatRoughness:.28,
    // A small warm return from the supplied light hood above the panel.
    emissiveMap:map,emissive:0xffe5bb,emissiveIntensity:.074
  })
  const plate=new T.Mesh(sheet(),material)
  plate.name='California rear plate'
  // The bodywork under the left lamp leans in toward the top and the door.
  plate.position.set(-.630,.981,1.837)
  plate.rotation.set(-.016,.011,0)
  plate.receiveShadow=true
  root.add(plate)
  function setPlate(label,black=false){
    const registration=normalizePlate(label)
    if(registration!==plate.userData.registration||black!==plate.userData.legacy){
      stamp(map.image.data,relief.image.data,registration,black)
      plate.userData.legacy=black
      plate.userData.registration=registration
      map.needsUpdate=relief.needsUpdate=true
    }
    return registration
  }
  setPlate.dispose=()=>{
    plate.removeFromParent()
    plate.geometry.dispose()
    material.dispose()
    map.dispose()
    relief.dispose()
  }
  setPlate(text,legacy)
  return setPlate
}
