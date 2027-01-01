import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {readSection,joinSections} from '../src/cliff-volume.js'

function read(id){
  const data=inflateSync(readFileSync(new URL('../public/land/cliffs/section'+id+'.bin',import.meta.url)))
  return readSection(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),id)
}
const plane=176*36
function checkRow(section,page){
  const address=section.directory[page]
  if(!address)return null
  assert.ok(address<=section.count)
  const id=address-1
  const base=(Math.floor(id/784)*252*252+(Math.floor(id/28)%28)*252+id%28)*9*4
  return (x,y,z)=>{
    const k=base+(x+y*252+z*252*252)*4
    return section.data[k]+section.data[k+1]*256+section.data[k+2]*65536+section.data[k+3]*16777216
  }
}

test('survey strip boundaries share normals, confidence and signed offsets',()=>{
  let a=read(0),checks=0
  for(let id=1;id<9;id++){
    const b=read(id)
    for(let k=0;k<plane;k++){
      const lower=checkRow(a,63*plane+k),upper=checkRow(b,k)
      if(!lower&&!upper)continue
      for(let y=0;y<9;y++)for(let x=0;x<9;x++){
        const u=lower?lower(x,y,8):0x80808080,v=upper?upper(x,y,0):0x80808080
        assert.equal(u,v,'strip '+id+' at '+[k,x,y])
        checks++
      }
    }
    a=b
  }
  assert.ok(checks>10000)
})
test('the resident survey volume stays within WebGL 2 minimum dimensions',()=>{
  const a=read(5),b=read(6),joint=joinSections(a,b)
  assert.ok(joint.depth<=256)
  assert.equal(joint.directory.length,128*plane)
  assert.equal(joint.data.length,252*252*joint.depth*4)
  for(let k=0;k<a.directory.length;k++){
    assert.equal(joint.directory[k],a.directory[k])
    assert.equal(joint.directory[k+a.directory.length],b.directory[k]?b.directory[k]+a.layers*784:0)
  }
})
