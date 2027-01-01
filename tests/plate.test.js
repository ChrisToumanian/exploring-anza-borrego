import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,SRGBColorSpace} from 'three'
import {defaultPlate} from '../src/customization.js'
import {mountPlate} from '../src/plate.js'
import {readFileSync} from 'node:fs'
import {Raycaster,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'

const bytes=readFileSync('public/defender/1997.glb')
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const {root}=rigDefender(scene)
root.updateMatrixWorld(true)
const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1))
function hit(x,y){
  ray.ray.origin.set(x,y,3)
  return ray.intersectObject(root,true)[0]
}

test('rear plate seats on the original left panel without covering glass or lights',()=>{
  const before=root.children.length
  const controls=[[-.63,1.14],[-.76,.821],[-.64,.821],[-.52,.821],[.07,1.17]]
  const original=controls.map(([x,y])=>hit(x,y).object)
  const setPlate=mountPlate(root,'Borrego')
  const plate=root.children.at(-1)
  assert.equal(root.children.length,before+1)
  assert.ok(plate.isMesh&&plate.geometry.index.count/3<600)
  assert.ok(plate.receiveShadow&&!plate.material.transparent)
  root.updateMatrixWorld(true)
  for(const [i,[x,y]] of controls.entries())assert.equal(hit(x,y).object,original[i])
  for(const x of [-.78,-.63,-.48])for(const y of [.91,.98,1.05]){
    ray.ray.origin.set(x,y,3)
    const intersections=ray.intersectObject(root,true)
    assert.equal(intersections[0].object,plate)
    const body=intersections.find(i=>i.object!==plate)
    assert.match(body.object.name,/FendersRear.*BodyColour/)
    const clearance=intersections[0].point.z-body.point.z
    assert.ok(clearance>.006&&clearance<.011)
  }
  // Chase camera, close inspection and a rear three-quarter view. The
  // spare and plate light must leave both upper and lower edges visible.
  for(const eye of [new Vector3(0,3.64,8.81),new Vector3(0,1.28,2.86),new Vector3(-3.64,1.54,3.43)]){
    for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++){
      const point=plate.localToWorld(new Vector3(i*.044,j*.0315,0))
      ray.set(eye,point.sub(eye).normalize())
      const seen=ray.intersectObject(root,true)[0]
      assert.equal(seen.object,plate)
      assert.ok(Math.abs(seen.uv.x-(.5+i*.044/.3048))<.001)
      assert.ok(Math.abs(seen.uv.y-(.5-j*.0315/.1524))<.001)
    }
  }
  setPlate.dispose()
  assert.equal(root.children.length,before)
})

test('changing plate style keeps the chosen registration and reuses both textures',()=>{
  const group=new Group()
  const change=mountPlate(group,'a nza123!',true)
  const plate=group.children[0],{map,bumpMap}=plate.material
  const {width:w,height:h,data}=map.image
  assert.equal(w,2*h)
  assert.equal(map.colorSpace,SRGBColorSpace)
  assert.ok(map.generateMipmaps&&plate.material.clearcoat>0)
  const sample=(x,y)=>data.slice(4*(x+y*w),4*(x+y*w)+3)
  const black=([r,g,b])=>r<30&&g<30&&b<30
  const gold=([r,g,b])=>r>190&&g>120&&b<75
  const red=([r,g,b])=>r>155&&g<80&&b<80
  const blue=([r,g,b])=>r<45&&b>60&&b>g
  function count(lo,hi,ink){
    let hits=0
    for(let y=lo;y<hi;y+=2)for(let x=180;x<w-180;x+=2){
      if(ink(sample(x,y)))hits++
    }
    return hits
  }
  assert.equal(plate.userData.registration,'A NZA12')
  assert.ok(black(sample(70,120))&&count(30,105,gold)>500&&count(143,315,gold)>2000)
  assert.equal(count(325,365,red),0)
  const first=map.version
  assert.equal(change('a nza123!',true),'A NZA12')
  assert.equal(map.version,first)
  assert.equal(change('A NZA12',false),'A NZA12')
  assert.ok(map.version>first&&sample(70,120)[0]>215)
  assert.ok(count(24,136,red)>600&&count(325,365,red)>300&&count(143,315,blue)>2000)
  assert.equal(change('  '),defaultPlate)
  assert.equal(group.children.length,1)
  assert.equal(plate.material.map,map)
  assert.equal(plate.material.bumpMap,bumpMap)
  let disposed=0
  for(const object of [plate.geometry,plate.material,map,bumpMap]){
    object.addEventListener('dispose',()=>disposed++)
  }
  change.dispose()
  assert.equal(disposed,4)
  assert.equal(group.children.length,0)
})

test('all 36 alphanumeric dies leave distinct raised shapes with space between cells',()=>{
  const group=new Group()
  const setPlate=mountPlate(group)
  const {data,width:w}=group.children[0].material.bumpMap.image
  const shapes=new Set()
  for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'){
    setPlate(letter)
    let area=0,shape=''
    for(let y=142;y<320;y+=3){
      for(let x=332;x<=436;x+=3){
        const height=data[y*w+x]
        if(height>80){
          area++
          assert.ok(Math.abs(x-w*.5)<47)
          shape+=x+','+y+' '
        }
      }
    }
    assert.ok(area>240,letter+' missing from plate')
    shapes.add(shape)
  }
  assert.equal(shapes.size,36)
  setPlate('A A')
  for(let y=142;y<320;y++)for(let x=337;x<431;x++)assert.equal(data[y*w+x],0)
  setPlate.dispose()
})
