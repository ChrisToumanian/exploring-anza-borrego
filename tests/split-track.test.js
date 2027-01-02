import test from 'node:test'
import assert from 'node:assert/strict'
import paths from '../src/dirt-paths.js'
import {writeTrackField} from '../experiments/split-mountain/track.js'

const width=3072,height=960,stride=4*width*height

test('Fish Creek track field requires room for four layers and the lake offset',()=>{
  const data={length:4*stride}
  assert.throws(()=>writeTrackField({data,width:2943,height}),/storage/)
  assert.throws(()=>writeTrackField({data,width,height:767}),/storage/)
  assert.throws(()=>writeTrackField({data:{length:4*stride-1},width,height}),/storage/)
})

// Simulate a level-zero bilinear read. Filtering the two bytes separately
// then taking their dot product is linear, even across a low-byte rollover.
function sample(data,x,z){
  const u=(x-31873)/2,v=(z+4607)/2,row=Math.floor(u),col=Math.floor(v)
  const du=u-row,dv=v-col,k=4*(row*width+640+col)+3
  const value=i=>256*data[i]+data[i+stride]
  const pair=i=>(1-dv)*value(i)+dv*value(i+4)
  const blend=i=>(1-du)*pair(i)+du*pair(i+4*width)
  return [(blend(k)-32768)/1024,blend(k+2*stride)/10]
}

test('bilinear Fish Creek UVs keep their width and advance continuously around bends',()=>{
  const data=new Uint8Array(4*stride).fill(255)
  const lake=4*(690*width+33)+3,rock=4*(690*width+640+8)
  data[lake]=71
  data[lake+stride]=84
  data.set([68,80,85],rock)
  writeTrackField({data,width,height})
  assert.deepEqual([data[lake],data[lake+stride]],[71,84])
  assert.deepEqual([...data.subarray(rock,rock+3)],[68,80,85])
  assert.deepEqual(sample(data,31873,-4607),[32767/1024,6553.5])

  const route=paths.find(path=>path.name==='Fish Creek Wash').points.slice().reverse()
  let distance=0,origin,previous,count=0,error=0
  for(let i=1;i<route.length;i++){
    const [ax,az]=route[i-1],[bx,bz]=route[i]
    const length=Math.hypot(bx-ax,bz-az)
    const tx=(bx-ax)/length,tz=(bz-az)/length
    for(let d=0;d<length;d+=.5){
      const x=ax+tx*d,z=az+tz*d
      if(Math.min(x-31872,33408-x,z+4608,-z)<13)continue
      const at=(side,ahead=0)=>sample(data,x-tz*side+tx*ahead,z+tx*side+tz*ahead)
      const [t,s]=at(0)
      if(origin===undefined){
        assert.ok(s>13&&s<200,'station zero lies just north of the survey')
        origin=distance+d-s
      }
      assert.ok(Math.abs(s-(distance+d-origin))<.2,'distance along the real route')
      if(previous!==undefined)assert.ok(s>previous,'continuous progression through each vertex')
      previous=s
      assert.ok(Math.abs(t)<.55,'tight bend stays close to the road')
      error+=Math.abs(t)
      count++

      const width=at(6)[0]-at(-6)[0]
      assert.ok(width>11.2&&width<12.2,'preserve width across the bend')
      for(const side of [-10,-6,6,10]){
        const [cross,along]=at(side)
        assert.ok(Math.abs(cross-side)<1.5,'positive on the right with halo for filtering')
        const speed=2*(at(side,.5)[1]-along)
        assert.ok(speed>.45&&speed<2.4,'no pinched or flipped stations inside bends')
      }
    }
    distance+=length
  }
  assert.ok(count>11000&&previous<6000,'traversed the full gorge without saturation')
  assert.ok(error/count<.025,'mean lateral drift under 2.5 cm')
})
