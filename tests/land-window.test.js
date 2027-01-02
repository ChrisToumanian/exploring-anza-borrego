import test from 'node:test'
import assert from 'node:assert/strict'
import {tileSize as size,sameLocalGround,drivingWindow} from '../src/land-window.js'

const center=(x,z)=>({x,y:z})

test('short reversals reuse the current pages without losing near shader coverage',()=>{
  for(const [step,radius] of [[size,992],[512,230]]){
    for(const start of [-12,0,25]){
      const at=(start+1.5)*step
      let page=start,swaps=0
      for(const delta of [-50,2,-3,9,-9,11,13,-1,5,-10,2,-13]){
        const position=at+delta,next=drivingWindow(position,step,page)
        if(next!==page)swaps++
        page=next
        assert.ok(position-page*step>radius&&(page+2)*step-position>radius)
      }
      assert.equal(swaps,2)
      assert.equal(drivingWindow(at+2,step,undefined),start+1)
      assert.equal(drivingWindow(at-2,step,NaN),start)
      assert.equal(drivingWindow(at+step*4,step,page),start+5)
    }
  }
})

test('routine straight and diagonal page swaps retain the entire local survey footprint',()=>{
  const i=15,j=-3,origin=center(i*size,j*size)
  for(const dx of [-1,0,1])for(const dz of [-1,0,1]){
    const car=center((i+1+dx/2)*size+dx*120,(j+1+dz/2)*size+dz*120)
    assert.ok(sameLocalGround(origin,i+dx,j+dz,car,false))
    for(const marginX of [-640,640])for(const marginZ of [-640,640]){
      // Both 2 × 2 windows must use the exact same terrain files.
      const pageX=Math.floor((car.x+marginX)/size)
      const pageZ=Math.floor((car.y+marginZ)/size)
      assert.ok([i,i+1].includes(pageX)&&[i+dx,i+dx+1].includes(pageX))
      assert.ok([j,j+1].includes(pageZ)&&[j+dz,j+dz+1].includes(pageZ))
    }
  }
})

test('a delayed tile, a discontinuous jump and map travel all force local rebuilding',()=>{
  const origin=center(15*size,-3*size)
  assert.equal(sameLocalGround(origin,16,-3,center(17*size-500,-2*size),false),false)
  assert.equal(sameLocalGround(origin,3,1,center(4*size,2*size),false),false)
  assert.equal(sameLocalGround(origin,16,-3,center(16.5*size,-2*size),true),false)
  assert.equal(sameLocalGround(origin,15,-3,center(16*size,-2*size),true),false)
})
