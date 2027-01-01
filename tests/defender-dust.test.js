import test from 'node:test'
import assert from 'node:assert/strict'
import {finishPaint} from '../src/paint.js'

// Match canvas Y inversion and approximate linear trilinear filtering for
// the real packed sand layer. These checks do not simulate anisotropy.
import {readFileSync} from 'node:fs'
import * as T from 'three'
import sharp from 'sharp'
const ss=T.MathUtils.smoothstep
const layers=[]
let current=await sharp(readFileSync('public/materials/gravelly_sand.jpg')).flip().raw().toBuffer()
for (let n=2048;n>=64;n/=2) {
 const data=current, next=new Uint8Array(n*n*3/4)
 for(let row=0;row<n;row+=2)for(let col=0;col<n;col+=2)for(let c=0;c<3;c++){
   const i=(row*n+col)*3+c
   next[(row/2*(n/2)+col/2)*3+c]=Math.round((data[i]+data[i+3]+data[i+n*3]+data[i+n*3+3])*.25)
 }
 current=next
 layers.push((u,v,k=2)=>{
  const x=((u%1+1)%1)*n-.5,y=((v%1+1)%1)*n-.5
  const xx=Math.floor(x),yy=Math.floor(y)
  const B=(i,j)=>data[3*(((i+n)%n)+((j+n)%n)*n)+k]/255
  const a=x-xx,b=y-yy
  return ((1-a)*B(xx,yy)+a*B(xx+1,yy))*(1-b)+((1-a)*B(xx,yy+1)+a*B(xx+1,yy+1))*b
 })
}
const vars=(x,y,z,px=116)=>{
 const scan=(u,v,r,b,k=2)=>{
  const mip=T.MathUtils.clamp(Math.log2(2048*r/px)+b,0,4.99),i=Math.floor(mip),w=mip-i
  return (1-w)*layers[i](u,v,k)+w*layers[i+1](u,v,k)
 }
 const film=k=>scan((z-.72*x)*.046+.42,(1.34*y-.21*z+.28*x)*.046+.42,.046,2.1,k)
 const grain=scan((.64*x+.768*z)*.235,(-.384*x+.866*y+.32*z)*.235,.235,.85)
 return [T.MathUtils.clamp(8*(film(2)-.488)+3.2*(grain-.488),-1,1),film(0)-.505,film(1)-.498]
}
function dust(x,y,z,v,s){
 const h=y+.077*v
 const side=ss(Math.abs(x),.54,.80)
 const arch=side*(1-ss(Math.hypot(Math.abs(z)-1.189,h-.392),.68,.91))
 const sill=(1-ss(y+s,.56,.91))*(.56+.44*side)
 const rear=ss(z,1.60,1.79)*(1-ss(h,.77,1.37))
 const fallout=(1-ss(h,.83,1.15))*ss(v,-.34,.58)
 return T.MathUtils.clamp((.012+.34*sill+.23*arch+.084*rear)*(1+.56*v)+.058*fallout,0,.64)
}
const avg=v=>v.reduce((a,b)=>a+b,0)/v.length
const stats=v=> {
 const m=avg(v)
 return [m,Math.sqrt(avg(v.map(i=>(i-m)**2)))].map(i=>+i.toFixed(3))
}

function assemble(scan){
  const m=finishPaint(new T.MeshPhysicalMaterial(),scan)
  assert.equal(m.color.getHex(),0x456554)
  const shader={...T.ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(shader)
  return shader.fragmentShader
}

test('the extra breakup only reuses the two existing filtered samples',()=>{
  for(const scan of [null,new T.Texture(),new T.DataArrayTexture()]){
    const shader=assemble(scan)
    assert.equal(shader.includes('#define PAINT_SCAN'),!!scan)
    assert.equal(shader.match(/=sandGrain\(/g).length,2)
    assert.match(shader,/float sillHeight=height;\s*#ifdef PAINT_SCAN/)
    assert.match(shader,/float drift=dot\(film.rg-vec2\(.505,.498\),vec2\(.315,.135\)\)/)
    assert.match(shader,/sillHeight=bodyPoint.y\+clamp\(.041\*variation-drift,-.077,.077\)/)
    assert.match(shader,/smoothstep\(.56,.91,sillHeight\)/)
  }
})

test('filtered scan varies across both lower doors without shifting the upper green',t=>{
  // A straight cross section of mesh 174. Sample both sides at chase
  // distances, including the more oblique rear-quarter presentation.
  for(const x of [-.819,.819])for(const px of [72,116,165]){
    const old=[],trial=[]
    for(let band=0;band<23;band++){
      const y=.65+band*.025
      const before=[],after=[]
      for(let j=0;j<88;j++){
        const z=-.395+j/120
        const [v,r,g]=vars(x,y,z,px)
        const shift=T.MathUtils.clamp(.041*v-.315*r-.135*g,-.077,.077)
        const base=dust(x,y,z,v,.077*v),next=dust(x,y,z,v,shift)
        if(y>=.987) assert.equal(base,next)
        if(y<=.95){old.push(base);trial.push(next)}
        before.push(base)
        after.push(next)
      }
      if(band===6){
        const baseline=stats(before)[1],delta=stats(after)[1]
        assert.ok(delta>1.5*baseline && delta<.055)
        if(px===116)t.diagnostic('Door x='+x+' m, dust standard deviation at 0.8 m '+baseline+' to '+delta)
      }
    }
    assert.ok(Math.abs(avg(old)-avg(trial))<.015)
    if(px===116)t.diagnostic('Door x='+x+' m, mean lower door coverage '+avg(old).toFixed(3)+' to '+avg(trial).toFixed(3))
  }
})
