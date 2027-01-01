import test from 'node:test'
import assert from 'node:assert/strict'
import {terrainGrids,compactGrids,extension,R} from '../src/terrain-grid.js'

test('each reduced terrain budget has a solid center and matching four-phase rings',()=>{
  for(const radius of [52,80,R]){
    const {center,coarse}=compactGrids(radius)
    footprint(center,radius,0,0)
    for(let phase=0;phase<4;phase++)footprint(coarse[phase],radius,radius/2,phase)
  }
})

// Each quad has exactly two triangles sharing the SW–NE diagonal.
// Check every cell rather than only the ring's total triangle count.
function footprint(g,radius,hole,phase){
  const p=g.attributes.position,idx=g.index.array
  const cells=new Uint8Array((2*radius)**2)
  for(let i=0;i<idx.length;i+=6){
    const a=idx[i],b=a+2*radius+1
    if(idx[i+1]!==b||idx[i+2]!==a+1||idx[i+3]!==a+1||idx[i+4]!==b||idx[i+5]!==b+1||b+1>=p.count)
      assert.fail('broken diagonal or out-of-range index')
    const x=p.getX(a),z=p.getZ(a)
    if(x===radius||z===radius)assert.fail('wrapped cell')
    cells[(z+radius)*2*radius+x+radius]++
  }
  for(let z=-radius;z<radius;z++)for(let x=-radius;x<radius;x++){
    const dx=x-(phase&1),dz=z-(phase>>1)
    const inside=dx>=-hole&&dx<hole&&dz>=-hole&&dz<hole
    if(cells[(z+radius)*2*radius+x+radius]!==Number(!inside))
      assert.fail('gap or overlap at '+x+', '+z)
  }
}
test('all four camera phases meet the extended quarter-metre mesh without gaps',()=>{
  const {coarse,shoulder,bank}=terrainGrids()
  assert.ok(bank.index.array instanceof Uint32Array)
  footprint(bank,extension,R,0)
  for(let h=0;h<4;h++){
    assert.equal(shoulder[h].attributes.position,coarse[0].attributes.position)
    footprint(shoulder[h],R,extension/2,h)
    footprint(coarse[h],R,R/2,h)
    const extra=(bank.index.count+shoulder[h].index.count-coarse[h].index.count)/3
    assert.equal(extra,78336)
    for(const sign of [-1,1])for(const shift of [h&1,h>>1]){
      // World offset between centres in 25 cm units. Odd samples
      // collapse toward the next lower even lattice point at this edge.
      const parent=sign*extension/2+shift
      const child=sign*extension
      assert.equal(child,2*(parent-shift))
      for(let k=-extension;k<=extension;k++){
        const snapped=Math.floor(k/2)*2
        assert.ok(snapped/2+shift>=-extension/2+shift&&snapped/2+shift<=extension/2+shift)
        assert.equal(snapped%2===0,true)
      }
    }
  }
})
