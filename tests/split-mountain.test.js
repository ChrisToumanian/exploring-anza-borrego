import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'

test('Split Mountain materials preserve the base tone and repeat without a high-contrast seam',async()=>{
  const {data,info}=await sharp('experiments/split-mountain/relief.png').raw().toBuffer({resolveWithObject:true})
  const n=info.width
  assert.equal(info.height,n)
  assert.equal(info.channels,3)
  const contrast=[]
  for(let c=0;c<3;c++){
    let sum=0,square=0,h=0,v=0,seamX=0,seamY=0
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const k=3*(y*n+x)+c
      const residual=data[k]-128
      sum+=residual
      square+=residual*residual
      const dx=Math.abs(data[k]-data[x?k-3:k+3*(n-1)])
      const dy=Math.abs(data[k]-data[y?k-3*n:k+3*n*(n-1)])
      if(!x)seamX+=dx
      if(!y)seamY+=dy
      h+=dx
      v+=dy
    }
    assert.ok(Math.abs(sum)/(n*n)<1,'neutral at distant mips')
    assert.ok(seamX*n<1.5*h && seamY*n<1.5*v,'wrap reads like neighbouring texels')
    contrast.push(Math.sqrt(square)/n)
  }
  const [rock,sand,shingle]=contrast
  assert.ok(sand>4 && sand<.8*Math.min(rock,shingle),'travel lane is quieter than walls and bars')
})
