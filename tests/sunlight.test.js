import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {DirectionalLight,Vector3,MathUtils} from 'three'
import {positionSun,terrainSun,sunset} from '../src/light.js'
import {sunTexture,sunPages,sunSide} from '../src/sunlight.js'
import {boundary} from '../src/boundary-data.js'

const file=name=>readFileSync(new URL('../'+name,import.meta.url))
const source=name=>file('src/'+name).toString()
const atlas=inflateSync(file('public/land/sunlight.bin'))
const span=sunSide-1
const sample=(page,x,z)=>atlas[(page*sunSide+z)*sunSide+x]/255

test('sun visibility shares the same posts on every horizontal and vertical page seam',()=>{
  const texture=sunTexture(atlas)
  assert.equal(texture.image.depth,sunPages)
  assert.equal(texture.unpackAlignment,1)
  assert.equal(texture.generateMipmaps,false)
  assert.throws(()=>sunTexture(atlas.subarray(1)),/Invalid terrain sunlight/)
  for(const [first,cols,rows] of [[0,4,4],[16,1,3],[19,3,3]]){
    for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
      const page=first+j*cols+k
      for(let i=0;i<=span;i++){
        if(k+1<cols)assert.equal(sample(page,span,i),sample(page+1,0,i))
        if(j+1<rows)assert.equal(sample(page,i,span),sample(page+cols,i,0))
      }
    }
  }
})

test('the 16 m field covers the entire driving boundary beyond its edge fade',()=>{
  assert.equal(sunPages,29)
  assert.ok(atlas.length-19*sunSide*sunSide<=25_000_000)
  for(const [x,z] of boundary){
    const u=(x+3072)/16,v=(z+46080)/16
    assert.ok(Math.min(u,v,3*span-u,3*span-v)>=64,`fading at ${x},${z}`)
  }
  const field=source('sunlight.glsl')
  assert.match(field,/sunPage\(wide,19\.,3\.\)/)
  assert.match(field,/sunPage\(f,28\.,1\.\)/)
})

test('the 1 m Fonts Point field resolves a shaded cut beside the sunlit overlook',()=>{
  const fonts=(x,z)=>sample(28,x-20736,z+30720)
  assert.equal(fonts(21430,-30015),1)
  assert.equal(fonts(21424,-30016),1)
  assert.equal(fonts(21424,-30032),0)
  assert.equal(sample(19,(21424+3072)/16,(-30032+46080)/16),1,'regional grid misses this cut')
})

test('the north bend stays shadowed as the moving clipmap changes resolution',()=>{
  // A fixed post on the bank north of wall2. Its former first blocker
  // sample nearly doubled in distance on the short approach from the bend.
  const x=33228,z=-3160
  function oldFirstRay(carZ){
    const phase=Math.abs(carZ-z)/2
    return 2*.82*(1+MathUtils.smoothstep(phase,82,109))*1.4
  }
  assert.ok(oldFirstRay(-2956)>1.75*oldFirstRay(-3000))
  assert.equal(sample(16,x-31872,z+4608),0)
  assert.equal(sample(18,32914-31872,-633+1536),1,'Wind Caves ridge receives sun')
  assert.equal(sample(18,32573-31872,-1431+1536),0,'the fold lies in shade')
  const field=source('sunlight.glsl')
  assert.doesNotMatch(field,/\b(center|gridStep|gridRadius|cameraPosition|stepSize|elevation)\b/)
  assert.doesNotMatch(source('relief.glsl'),/skySun/)
  assert.match(source('clipmap.js'),/directLight\.color\s*=\s*terrainSun.*hillSun\(vGround\.xz\)/)
  assert.match(source('knees.js'),/directLight\.color\s*=\s*terrainSun/)
  assert.equal(terrainSun.r,4.05)
})

test('nearby object shadows move by whole light-space texels at all four quality levels',()=>{
  const sun=new DirectionalLight()
  Object.assign(sun.shadow.camera,{left:-26,right:26,bottom:-16,top:16,near:1,far:150})
  sun.shadow.camera.updateProjectionMatrix()
  const fixed=new Vector3(32574,144,-1430)
  for(const size of [512,1024,1536,2048]){
    sun.shadow.mapSize.set(size,size)
    let ref
    for(let i=0;i<101;i++){
      const car=new Vector3(32572+i*.061,144+.2*Math.sin(i*.14),-1430+i*.029)
      positionSun(sun,car)
      sun.updateMatrixWorld()
      sun.target.updateMatrixWorld()
      sun.shadow.updateMatrices(sun)
      const pixel=fixed.clone().applyMatrix4(sun.shadow.matrix).multiplyScalar(size)
      ref??=pixel
      for(const axis of ['x','y']){
        const move=pixel[axis]-ref[axis]
        assert.ok(Math.abs(move-Math.round(move))<1e-6)
      }
      assert.ok(sun.target.position.distanceTo(car)<.061)
      assert.ok(sun.position.clone().sub(sun.target.position).normalize().distanceTo(sunset.clone().normalize())<1e-10)
    }
  }
})

test('the shared ground program fits the 16-unit texture budget including the dynamic shadow map',()=>{
  const clip=source('clipmap.js')
  const units=new Set()
  const files=[...clip.matchAll(/from '\.\/(.+\.glsl)\?raw'/g)].map(m=>source(m[1]))
  for(const file of [clip,...files]){
    for(const [,names] of file.matchAll(/uniform\s+(?:highp\s+)?[iu]?sampler\w+\s+([\w, ]+);/g))
      for(const name of names.split(','))units.add(name.trim())
  }
  // The shared lake helper from salton.js also samples the fixed sky.
  units.add('lakeSky')
  assert.ok(units.has('sunAtlas')&&units.has('imagery')&&units.has('ranges')&&units.has('midDEM'))
  assert.ok(units.size+1<=16,[...units].join(', '))
})
