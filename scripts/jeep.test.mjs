import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const driver = new URL('../public/jeep/driver.glb', import.meta.url)
const trail = new URL('../public/jeep/trail.glb', import.meta.url)

function asset(url) {
  const file = readFileSync(url)
  const doc = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
  assert.equal(file.toString('ascii', 0, 4), 'glTF')
  assert.equal(file.readUInt32LE(8), file.length)
  assert.ok([...doc.images, ...doc.buffers].every(asset => !asset.uri))
  return { file, doc }
}

if (existsSync(driver)) test('the standalone Skybox asset contains only the seated driver', () => {
  const { doc } = asset(driver)
  assert.deepEqual(doc.nodes.map(p => p.name), ['Driver'])
  assert.equal(doc.meshes.length, 1)
  assert.equal(doc.materials.length, 1)
  assert.equal(doc.images.length, 1)
  assert.ok(doc.images[0].bufferView !== undefined)
})

if (existsSync(driver)) test('Three.js loads the driver and six steering poses without a vehicle mesh', async () => {
  const { file } = asset(driver)
  const loader = new GLTFLoader()
  // Node has no DOM image decoder. Parse the real GLB geometry, material
  // and sparse targets, substituting only the 2x2 lookup texture.
  loader.register(() => ({name: 'NodeTexture', loadTexture: async () => new Texture()}))
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.length)
  const { scene } = await loader.parseAsync(buffer, '')
  const mesh = scene.getObjectByName('Driver')
  assert.equal(mesh.geometry.index.count / 3, 11280)
  assert.deepEqual(mesh.morphTargetInfluences, [0, 0, 0, 0, 0, 0])
  for (const key of ['position', 'normal']) {
    for (const pose of mesh.geometry.morphAttributes[key]) {
      assert.equal(pose.count, mesh.geometry.getAttribute(key).count)
      assert.ok(pose.array.every(Number.isFinite))
      assert.ok(pose.array.some(value => Math.abs(value) > .01))
    }
  }
})

if (existsSync(trail)) test('optional legacy Trail preserves its original geometry and wheel pivots', () => {
  const { doc } = asset(trail)
  const node = name => doc.nodes.find(part => part.name === name)
  const primitive = name => doc.meshes[node(name).mesh].primitives[0]
  const wheelbase = 2.583, track = 1.78, radius = .407
  let triangles = 0
  for (const { name } of doc.nodes) {
    if (name !== 'Driver') triangles += doc.accessors[primitive(name).indices].count / 3
  }
  assert.equal(triangles, 45083)
  for (const part of ['Enamel', 'Glass', 'Steering', 'Brakes', 'Reverse']) assert.ok(node(part))
  assert.equal(primitive('Driver').targets.length, 6)
  for (const [end, z] of [['F', -wheelbase / 2], ['R', wheelbase / 2]]) {
    assert.equal(primitive('Axle' + end).targets.length, 2)
    for (const [side, x] of [['L', -track / 2], ['R', track / 2]]) {
      const name = 'Wheel' + end + side
      assert.deepEqual(node(name).translation, [x, radius, z])
      const tire = doc.accessors[primitive(name).attributes.POSITION]
      assert.ok(Math.abs(tire.min[1] + radius) < .001)
    }
  }
})
