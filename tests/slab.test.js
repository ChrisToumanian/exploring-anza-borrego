import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {slabSurface,origin} from '../src/slab.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {inspectionStart} from '../src/inspection.js'

const dem=new Float32Array(3*gorgeSide*gorgeSide)
const tile=readFileSync(new URL('../public/land/gorge2.bin',import.meta.url))
dem.set(unpack(inflateSync(tile),gorgeSide),2*gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(dem,x,z,0)
const {geo,heightAt}=slabSurface()
const ground=(x,z)=>Math.max(terrain(x,z),heightAt(x,z))
const start=inspectionStart('slab')

test('the sandstone has two measured high points and an unobstructed driving line',()=>{
  const mesh=new Mesh(geo,new MeshBasicMaterial())
  mesh.position.set(...origin)
  mesh.updateMatrixWorld()
  const down=new Vector3(0,-1,0)
  const ray=new Raycaster()
  for(const [x,y,z] of [[32601.89,134.54,-1426.86],[32597.53,132.69,-1426.32]]){
    assert.ok(Math.abs(heightAt(x,z)-y)<.08)
    for(let i=-5;i<6;i++){
      const x0=x+.071*i,z0=z+.17*Math.cos(i)
      ray.set(new Vector3(x0,136,z0),down)
      const surface=ray.intersectObject(mesh,false)[0]
      assert.ok(Math.abs(surface.point.y-heightAt(x0,z0))<.00001)
    }
  }
  assert.ok(geo.index.count/3<70000)
  for(const [x,z] of [[start.x,start.z],[32589.39,-1418.18],[32606.4,-1404.8]]){
    assert.equal(ground(x,z),terrain(x,z))
  }
})

test('the complete contour enters the local floor, including the western end',()=>{
  const faces=geo.index.array,p=geo.attributes.position
  const edges=new Set()
  for(let i=0;i<faces.length;i+=3)for(let k=0;k<3;k++){
    const a=faces[i+k],b=faces[i+(k+1)%3]
    if(!edges.delete(b*p.count+a))edges.add(a*p.count+b)
  }
  assert.ok(edges.size>100)
  for(const edge of edges){
    const i=Math.floor(edge/p.count)
    const x=p.getX(i)+origin[0],z=p.getZ(i)+origin[2]
    assert.ok(terrain(x,z)>p.getY(i)+origin[1]+.14,'exposed edge '+[x,z])
  }
})

test('the Defender stops on both approaches, can pull away and can orbit backward against the lip',()=>{
  for(const side of [-1,1])for(const reverse of [0,1]){
    const a=side===1?0:Math.PI
    const pose={x:32601,z:-1427.5+side*8,heading:a+reverse*Math.PI}
    const {state:s,step}=driver(pose,ground,()=>({track:1}))
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,s,ground)
    const input={steer:0,throttle:1-reverse,reverse,brake:0,yaw:0,pitch:0,zoom:0,looking:false}
    let closest=Infinity,stop
    for(let j=0;j<636;j++){
      if(j===395){
        assert.ok(Math.abs(s.speed)<.02)
        stop=s.z
        input.throttle=reverse
        input.reverse=1-reverse
      }
      input.looking=j>208&&j<365
      input.yaw=input.looking?.041:0
      step(1/120,input)
      follow(1/120,input)
      const {x,y,z}=camera.position
      closest=Math.min(closest,side*(s.z+1427.5))
      assert.ok(y-ground(x,z)>.56&&!s.airborne)
      assert.ok(Math.abs(s.pitch)<.3&&Math.abs(s.roll)<.3)
    }
    assert.ok(closest>3.8&&closest<5.9)
    assert.ok(side*(s.z-stop)>6)
  }
})
