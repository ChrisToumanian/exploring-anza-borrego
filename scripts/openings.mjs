import {readFileSync,writeFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {unpack} from '../src/decode.js'
import {gradeHighways} from '../src/grades.js'
import spans from '../src/bridges.json' with {type:'json'}
import paved from '../src/highways.json' with {type:'json'}
import washes from '../src/roads.json' with {type:'json'}

// FHWA NBI California 2025. Store the count and reference length of the
// continuous slab spans. Endpoints and direction use our highway geometry.
const metadata=[
  [104803514,'58 0060R','Silver Sands Drive',3,24.7],
  [104803495,'58 0060L','Silver Sands Drive',3,26.2],
  [178722247,'58 0048R','Grave Wash',4,42.4],
  [178722272,'58 0048L','Grave Wash',4,42.1],
  [178722269,'58 0046R','Palm Wash',8,83.2],
  [178722249,'58 0046L','Palm Wash',8,82.9],
  [178722279,'58 0013R','Arroyo Salado',8,69.5],
  [178722261,'58 0013L','Arroyo Salado',8,69.2]
]
const get=file=>readFileSync('public/land/'+file)
const map=new Map(JSON.parse(get('index.json')).map(([i,j,k])=>[i+'_'+j,k]))
let last,raw,upper
const {hypot,min,max,floor,ceil,round}=Math
function height(x,z,deck=false){
  const i=floor(x/2048),j=floor(z/2048),id=i+'_'+j
  if(last!==id){
    if(map.get(id)!==1)throw Error('Expected a one-metre tile at '+id)
    last=id
    raw=unpack(inflateSync(get(id+'.bin')),2049)
    upper=raw.slice()
    gradeHighways(id,upper,2049)
  }
  const h=deck?upper:raw
  x-=i*2048;z-=j*2048
  const a=floor(x),b=floor(z),u=x-a,v=z-b,q=a+2049*b
  return (1-v)*((1-u)*h[q]+u*h[q+1])+v*((1-u)*h[q+2049]+u*h[q+2050])
}
function deck([way,structure,trail,bays,extent]){
  const {route,segment,a:[x,z],b:[u,v]}=spans.find(b=>b.way===way)
  for(const [a,b] of [[x,u],[z,v]]){
    if(floor((min(a,b)-15)/2048)!==floor((max(a,b)+15)/2048))throw Error('Deck reaches a tile edge '+way)
  }
  const length=hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
  const sample=(s,d,top=false)=>height(x+s*dx-d*dz,z+s*dz+d*dx,top)
  function crossing(){
    for(const r of washes){
      if(r.name!==trail)continue
      let previous
      for(const [a,b] of r.points){
        const s=(a-x)*dx+(b-z)*dz,d=(b-z)*dx-(a-x)*dz
        if(previous&&previous.d*d<=0&&previous.d!==d){
          const skew=(s-previous.s)/(d-previous.d)
          const at=s-skew*d
          if(at>0&&at<length)return {at,skew}
        }
        previous={s,d}
      }
    }
    throw Error('Missing crossing for '+trail)
  }
  const {at,skew}=crossing()
  const road=paved[route].points
  let phase=0
  for(let i=0;i<segment;i++)phase+=hypot(road[i+1][0]-road[i][0],road[i+1][1]-road[i][1])
  const samples=ceil(length/1.5)
  const levels=Array.from({length:samples+1},(_,j)=>
    [-5.7,-1.5,0,1.5,5.7].map(d=>round(1000*sample(j/samples*length,d,true))))
  const mid=sample(at,0,true),floorAt=sample(at,0)
  let lo=Infinity,hi=-Infinity
  for(let d=-6;d<=6;d++)for(let s=-3;s<=3;s++){
    const station=at+skew*d+s
    const gap=sample(station,d,true)-sample(station,d)
    lo=min(lo,gap);hi=max(hi,gap)
  }
  console.log(structure,trail,way,locationString(length,at,skew,mid,floorAt,lo,hi))
  if(process.argv.includes('--detail')){
    const line=(d,level)=>Array.from({length:ceil(length/2)},(_,i)=>sample(2*i,d,level).toFixed(1)).join(' ')
    console.log('top',line(0,true))
    for(const d of [-5,0,5])console.log('bed',line(d,false))
  }
  return {way,structure,trail,bays,extent,at:+at.toFixed(3),skew:+skew.toFixed(5),phase:+phase.toFixed(3),levels}
}
function locationString(...args){return args.map(x=>x.toFixed(2)).join(' ')}
const output=metadata.map(deck)
const file=new URL('../src/openings.json',import.meta.url)
const generated=JSON.stringify(output)+'\n'
if(process.argv.includes('--check')){
  if(readFileSync(file,'utf8')!==generated)throw Error('Rebuild openings.json after highway changes')
}else if(!process.argv.includes('--detail'))writeFileSync(file,generated)
