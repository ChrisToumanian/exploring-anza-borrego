import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'

const data=inflateSync(readFileSync(new URL('../experiments/split-mountain/passes.bin',import.meta.url)))
const width=512,rows=1920,gutter=64,mm=104/255
const start=(strip,y)=>2*((y+gutter)*2048+strip*width)
const line=(strip,y)=>data.subarray(start(strip,y),start(strip,y)+2*width)

test('all four wash strips carry the next two metres of tread through both gutters',()=>{
  assert.equal(data.length,2048*2048*2)
  for(let strip=0;strip<4;strip++){
    const next=(strip+1)%4
    for(let i=0;i<gutter;i++){
      assert.ok(line(strip,rows+i).equals(line(next,i)),'forward gutter '+strip)
      assert.ok(line(next,i-gutter).equals(line(strip,rows+i-gutter)),'backward gutter '+next)
    }
    // A copied gutter alone would not catch a discontinuous 240 m loop.
    const a=line(strip,rows-1),b=line(next,0)
    for(let i=0;i<a.length;i+=2){
      assert.ok(Math.abs(a[i]-b[i])*mm<12,'height jump over 3.125 cm')
      assert.ok(Math.abs(a[i+1]-b[i+1])<.16*255,'compaction seam')
    }
  }
})

test('wheel marks settle back to undisturbed sand at both shoulders',()=>{
  // Leave the outer 12 cm neutral for filtering into the adjacent strip.
  for(let strip=0;strip<4;strip++)for(let y=0;y<rows;y++){
    const row=line(strip,y)
    for(let x=0;x<7;x++)for(const i of [2*x,2*(width-1-x)]){
      assert.ok(Math.abs(row[i]-127.5)<=.5,'raised shoulder border')
      assert.equal(row[i+1],64,'compacted shoulder border')
    }
  }
})

test('wash relief varies from swept to churned while staying shallow at tyre scale',()=>{
  // One footprint covers 16 × 8 samples (28 × 25 cm). Measure the spread
  // across the central four metres, grouped into two-metre stretches.
  const stretches=[],previous=new Float64Array(width/16)
  const loose={height:0,n:0},packed={height:0,n:0}
  let variance=0
  for(let strip=0;strip<4;strip++)for(let y=0;y<rows;y+=8){
    let sum=0,squares=0
    for(let patch=0;patch<previous.length;patch++){
      let height=0,pressure=0
      for(let dy=0;dy<8;dy++){
        const offset=start(strip,y+dy)+32*patch
        for(let i=offset;i<offset+32;i+=2){
          height+=data[i]
          pressure+=data[i+1]
        }
      }
      const h=(height/128-127.5)*mm
      assert.ok(Math.abs(h)<30,'footprint deeper or higher than 3 cm')
      if(strip||y)assert.ok(Math.abs(h-previous[patch])<12,'step along the trail')
      if(patch)assert.ok(Math.abs(h-previous[patch-1])<35,'step across a rut')
      previous[patch]=h
      if(patch<9||patch>=23)continue
      sum+=h
      squares+=h*h
      const bed=pressure/128>100?packed:loose
      bed.height+=h
      bed.n++
    }
    variance+=squares/14-(sum/14)**2
    if((y+8)%64===0){
      stretches.push(Math.sqrt(variance/8))
      variance=0
    }
  }
  assert.ok(Math.min(packed.n,loose.n)>.05*(packed.n+loose.n),'mixed sediment')
  assert.ok(packed.height/packed.n<loose.height/loose.n-1,'compacted tread lies below loose sediment')
  stretches.sort((a,b)=>a-b)
  assert.ok(stretches[Math.floor(.1*stretches.length)]<2.5,'quiet reaches under 2.5 mm RMS')
  assert.ok(stretches[Math.floor(.9*stretches.length)]>4,'churned reaches over 4 mm RMS')
})
