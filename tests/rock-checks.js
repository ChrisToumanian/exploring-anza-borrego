import assert from 'node:assert/strict'
import {Vector3} from 'three'

export function checkBurial(blocks,terrain,maxLength=Infinity){
  for(const {geo,x,z} of blocks){
    const p=geo.getAttribute('position'),ix=geo.index.array,edges=new Map()
    for(let i=0;i<ix.length;i+=3){
      for(let j=0;j<3;j++){
        const a=ix[i+j],b=ix[i+(j+1)%3]
        const key=Math.min(a,b)*p.count+Math.max(a,b)
        edges.set(key,(edges.get(key)??0)+1)
      }
    }
    const a=new Vector3(),b=new Vector3(),q=new Vector3()
    let boundary=0
    for(const [key,count] of edges){
      a.fromBufferAttribute(p,Math.floor(key/p.count))
      b.fromBufferAttribute(p,key%p.count)
      const length=a.distanceTo(b)
      assert.ok(length>0&&length<=maxLength,'edge of '+length+' m')
      if(count===2)continue
      assert.equal(count,1)
      boundary++
      const steps=Math.ceil(length/.04)
      for(let i=0;i<=steps;i++){
        q.lerpVectors(a,b,i/steps)
        assert.ok(terrain(x+q.x,z+q.z)-q.y>.55,'edge exposed at '+JSON.stringify(q))
      }
    }
    assert.ok(boundary>100)
  }
}
