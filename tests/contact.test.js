import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createDesert } from '../src/desert.js'
import { vehicleContact } from '../src/contact.js'
import { radius } from '../src/drive.js'

test('ground and stones share the moving suspension without shading direct light', async t => {
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const scene = new THREE.Scene()
  const desert = await createDesert(scene, () => 131, () => ({ r: 164, g: 126, b: 104 }))
  t.after(() => desert.dispose())
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshLambertMaterial())
  ground.name = 'Ground 0.25m'
  const root = new THREE.Group()
  scene.add(ground,root)
  const hubs = ['FL','FR','RL','RR'].map(name => {
    const hub = new THREE.Group()
    hub.name = name
    hub.position.y = radius
    root.add(hub)
    return hub
  })
  const update = vehicleContact(scene,root)
  const prepare = name => {
    const shader = { ...THREE.ShaderLib.lambert, uniforms: {} }
    scene.getObjectByName(name).material.onBeforeCompile(shader)
    return shader
  }
  const { uniforms } = prepare(ground.name)
  for (const name of [ground.name,'Shale','Sandstone','Wash cobbles','Gravel']) {
    const shader = prepare(name)
    assert.equal(shader.uniforms.vehicleBasis,uniforms.vehicleBasis)
    assert.equal(shader.uniforms.tyreBase,uniforms.tyreBase)
    assert.equal(shader.fragmentShader.match(/vehicleSky\(vViewPosition\)/g)?.length,1)
    assert.match(shader.fragmentShader,/reflectedLight\.indirectDiffuse \*= skyFraction/)
    assert.doesNotMatch(shader.fragmentShader,/reflectedLight\.directDiffuse \*=/)
    if (name !== ground.name) assert.ok(shader.uniforms.uRange, 'lost existing stone fade')
  }
  assert.equal(prepare('Creosote').uniforms.vehicleOrigin,undefined)

  root.position.set(32700.496,131,-1226.536)
  root.rotation.set(.146,2.43860,-.115,'YXZ')
  const offsets = [.06,-.1,-.165,.08]
  hubs.forEach((hub,i) => hub.position.y += offsets[i])
  hubs[0].rotation.y = .37
  hubs[1].rotation.y = .45
  update()
  const local = new THREE.Vector3(-.741,.06,-1.189)
  const world = root.localToWorld(local.clone())
  world.sub(uniforms.vehicleOrigin.value).applyMatrix3(uniforms.vehicleBasis.value)
  assert.ok(world.distanceTo(local) < 1e-9)
  uniforms.tyreBase.value.toArray().forEach((v,i) => assert.ok(Math.abs(v-offsets[i]) < 1e-9))
  assert.deepEqual(uniforms.frontAngles.value.toArray(),[Math.cos(.37),Math.sin(.37),Math.cos(.45),Math.sin(.45)])
  root.position.y += 2
  hubs[0].position.y = radius-.165
  update()
  assert.equal(uniforms.vehicleOrigin.value.y,133)
  assert.ok(Math.abs(uniforms.tyreBase.value.x+.165) < 1e-9)
})
