import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {
  InstancedMesh,MathUtils,Matrix4,Mesh,MeshBasicMaterial,Raycaster,Scene,
  ShaderLib,Texture,Vector3
} from 'three'
import {clast} from '../src/clasts.js'
import {rigDefender} from '../src/defender.js'
import {droop,radius} from '../src/drive.js'

const bytes=readFileSync('public/defender/1997.glb')
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const idle={dt:0,speed:0,steer:0,brake:0,sink:[0,0,0,0],offsets:[0,0,0,0]}
let calls=0
const bed={dx:0,dz:0,y:0}
const {root,update}=rigDefender(scene,(x,z)=>{calls++;return x*bed.dx+z*bed.dz+bed.y})
const world=new Scene()
const rock=new InstancedMesh(clast(6,2,44),new MeshBasicMaterial(),1)
rock.name='Wash cobbles'
rock.count=0
world.add(root,rock)
const hubs=['FL','FR','RL','RR'].map(name=>root.getObjectByName(name))
function prepare(m){
  const shader={...ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(shader)
  return shader
}
const [rubber,rim]=hubs[0].children[0].children.map(m=>prepare(m.material))
const seats=rubber.uniforms.tyreSeat.value

test('the wheel footprint uses existing terrain calls and follows steering',()=>{
  bed.dx=.017;bed.dz=-.013
  calls=0
  update({...idle,steer:.36})
  assert.equal(calls,4*15)
  assert.equal(rim.uniforms.tyreSeat,undefined)
  for(const [i,hub] of hubs.entries()){
    const c=Math.cos(hub.rotation.y),s=Math.sin(hub.rotation.y)
    assert.ok(Math.abs(seats[i].x-(bed.dx*c-bed.dz*s))<1e-6)
    assert.ok(Math.abs(seats[i].y-(bed.dx*s+bed.dz*c))<1e-6)
    assert.equal(seats[i].w,1)
  }
  bed.dx=bed.dz=0
})

test('only supported tyres flex on cobbles, at full droop and in flight',()=>{
  const p=hubs[0].position
  rock.setMatrixAt(0,new Matrix4().makeScale(.18,.17,.15).setPosition(p.x,0,p.z))
  rock.count=1
  update(idle)
  assert.ok(hubs[0].position.y>radius+.04)
  assert.deepEqual(seats.map(p=>p.w),[0,1,1,1])
  rock.count=0
  bed.y=-droop
  update({...idle,offsets:Array(4).fill(-droop)})
  assert.ok(seats.every(p=>p.w===0))
  bed.y=0
  update(idle)
  assert.ok(seats.every(p=>p.w===1))
  update({...idle,airborne:true,offsets:Array(4).fill(-droop)})
  assert.ok(seats.every(p=>p.w===0))
  update(idle)
  assert.ok(seats.every(p=>p.w===1))
  assert.ok(hubs.every(h=>h.position.y===radius))
})

test('near-ground pads spread without lowering the seated radius or extending the bead',()=>{
  // Mirror the flat, nominal-load branch for the real rotating geometry.
  const smooth=MathUtils.smoothstep
  assert.match(rubber.vertexShader,/transformed\+=tyreShift/)
  assert.match(rubber.vertexShader,/smoothstep\(\.0055\*strain,\.024\*strain,arcHeight\)/)
  for(const hub of hubs){
    const tyre=hub.children[0].children[0]
    const v=tyre.geometry.attributes.position
    for(let j=0;j<24;j++){
      const a=j*Math.PI/12,c=Math.cos(a),s=Math.sin(a)
      let lo=Infinity,hi=-Infinity,depth=0
      for(let i=0;i<v.count;i++){
        const x=v.getX(i),y=v.getY(i),z=v.getZ(i),h=y*c-z*s
        if(h>-.20)continue
        const r=Math.hypot(y,z),arc=Math.max(0,h+r),gap=h+radius
        const pad=1-smooth(arc,.0055,.024)
        const shoulder=.0019+.0015*smooth(Math.abs(x),.065,.115)
        const drop=pad*smooth(r,.268,.362)*Math.min(arc+shoulder,Math.max(0,gap))
        if(r<.225)assert.equal(drop,0)
        depth=Math.max(depth,drop-gap)
        if(gap-drop<.00025){lo=Math.min(lo,z*c+y*s);hi=Math.max(hi,z*c+y*s)}
      }
      assert.ok(depth<.0006)
      assert.ok(hi-lo>.115&&hi-lo<.160)
    }
  }
})

test('the rolled rim lip stands proud of the cast dish on all four wheels',()=>{
  for(const hub of hubs){
    const wheel=hub.children[0].children[1]
    const local=new Mesh(wheel.geometry,wheel.material)
    const side=Math.sign(hub.position.x)
    const face=r=>{
      const ray=new Raycaster(new Vector3(side*.25,r,0),new Vector3(-side,0,0))
      return ray.intersectObject(local,false)[0].point.x*side
    }
    const step=face(.218)-face(.176)
    assert.ok(step>.033&&step<.066)
    assert.match(prepare(wheel.material).fragmentShader,/metalnessFactor\*=1\.-oxide/)
  }
})
