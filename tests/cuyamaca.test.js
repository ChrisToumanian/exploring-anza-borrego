import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {arrival} from '../src/destinations.js'
import {contains} from '../src/boundary.js'
import {loadCuyamaca,writeCuyamaca} from '../src/cuyamaca.js'
import outline from '../src/cuyamaca-map.json' with {type:'json'}
import {unpack} from '../src/decode.js'

const read=file=>readFileSync(new URL('../public/land/'+file,import.meta.url))
const bytes=read('cuyamaca.bin')
const field=inflateSync(bytes)
const water=[]
for(let k=0;k<130*130;k++){
  if(field[k]>128)water.push([-11695+10*(k%130),-495+10*Math.floor(k/130)])
}

test('western reservoir, seasonal meadow and all shore vertices remain beyond the driving limit',()=>{
  assert.ok(water.length>3300&&water.length<3800)
  for(const [x,z] of water.concat(outline))assert.equal(contains(x,z),false)
  assert.ok(water.every(([x])=>x< -10425))
  let area=0
  for(let k=0;k<outline.length;k++){
    const [x,z]=outline[k],[a,b]=outline.at(k-1)
    area+=x*b-z*a
  }
  assert.ok(Math.abs(Math.abs(area)/2-water.length*100)<1.5e4)
})

test('lake and valley occupy only unused alpha lanes, with a dry fallback',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(bytes))
  const data=await loadCuyamaca('/')
  assert.deepEqual(Buffer.from(data),field)
  const image={width:512,height:320,data:new Uint8Array(512*320*4*2).fill(201)}
  writeCuyamaca(image,data)
  const cell=(x,z,layer)=>4*(x+(z+layer*image.height)*image.width)
  assert.ok(image.data[cell(90,35,0)+3]>128)
  assert.ok(image.data[cell(125,35,0)+3]<128)
  assert.ok(image.data[cell(130,140,1)+3]>100)
  for(let k=0;k<image.data.length;k++)if(k%4!==3)assert.equal(image.data[k],201)
  t.mock.method(console,'warn',()=>{})
  fetch.mock.mockImplementation(async()=>new Response('missing',{status:404}))
  writeCuyamaca(image,await loadCuyamaca('/'))
  assert.equal(image.data[cell(90,35,0)+3],0)
  assert.equal(image.data[cell(130,140,1)+3],0)
})

test('the in-park Cuyamaca start overlooks the water across the installed driving DEM',()=>{
  const {x,z,heading}=arrival('cuyamaca')
  assert.ok(contains(x,z))
  const pages=new Map(),tiles=JSON.parse(read('index.json'))
  function height(a,b){
    const i=Math.floor(a/2048),j=Math.floor(b/2048),id=i+'_'+j
    if(!pages.has(id)){
      const [,,step]=tiles.find(([u,v])=>u===i&&v===j)
      const n=2048/step+1
      pages.set(id,{step,n,posts:unpack(inflateSync(read(id+'.bin')),n)})
    }
    const {step,n,posts}=pages.get(id)
    return posts[Math.round((b-j*2048)/step)*n+Math.round((a-i*2048)/step)]
  }
  const eye=height(x,z)+2.7
  let visible=0
  for(let k=0;k<water.length;k+=31){
    const [a,b]=water[k],dx=a-x,dz=b-z
    const distance=Math.hypot(dx,dz)
    if((dx*Math.sin(heading)-dz*Math.cos(heading))/distance<.85)continue
    let clear=true
    for(let d=2;d<distance;d+=2){
      const w=d/distance
      const ray=eye*(1-w)+1409.1875*w-d*(distance-d)/12742000
      if(height(x+w*dx,z+w*dz)>ray){clear=false;break}
    }
    if(clear)visible++
  }
  assert.ok(visible>27,'visible samples '+visible)
})
