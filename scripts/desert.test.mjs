import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createDesert } from '../src/desert.js'

test('scenery respects the trail, samples updated elevations, and regenerates stably', async t => {
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const scene = new THREE.Scene()
  let altitude = 14
  const desert = await createDesert(scene, () => altitude, x => ({
    r: 174, g: 148, b: 127, track: Math.abs(x) < 3 ? 1 : 0
  }))
  desert.update(0, 0)
  const objects = scene.children[0].children
  const snapshot = () => objects.map(m => m.instanceMatrix.array.slice(0, 16*m.count))
  const initial = snapshot()
  for (const mesh of objects.filter(m => m.userData.flex)) {
    for (let i = 0; i < mesh.count; ++i) {
      assert.ok(Math.abs(mesh.instanceMatrix.array[16*i+12]) >= 3)
    }
  }
  desert.update(273, -179)
  desert.invalidate()
  desert.update(0, 0)
  assert.deepEqual(snapshot(), initial)

  altitude = 21
  desert.invalidate()
  desert.update(0, 0)
  const ocotillo = scene.getObjectByName('Ocotillo')
  assert.ok(ocotillo.count > 0)
  const data = ocotillo.instanceMatrix.array
  const x = data[12], z = data[14], upright = data[5]
  assert.equal(data[13], altitude)
  desert.update(x, z)
  function height() {
    for (let i = 0; i < ocotillo.count; ++i) {
      if (x === data[16*i+12] && z === data[16*i+14]) return data[16*i+5]
    }
    assert.fail('lost plant while approaching it')
  }
  assert.ok(height() < .14)
  desert.update(x, z, 0, upright + 1)
  assert.equal(height(), upright)
  desert.update(x + 1.99, z, Math.PI / 2)
  assert.ok(height() < .14)
  desert.update(x + 1.99, z, 0)
  assert.equal(height(), upright)
  desert.dispose()
  assert.equal(scene.children.length, 0)
})

test('canyon talus collects below walls and cobble bars leave the driving corridor clear', async t => {
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const scene = new THREE.Scene()
  const height = x => Math.max(0, Math.abs(x) - 18) * 1.45
  const surface = x => ({ r: 191, g: 171, b: 149, track: Math.abs(x) < 3 ? 1 : 0 })
  const desert = await createDesert(scene, height, surface)
  desert.update(0, 0)
  let blocks = 0, bars = 0
  for (const name of ['Shale', 'Sandstone', 'Wash cobbles', 'Gravel']) {
    const mesh = scene.getObjectByName(name)
    const data = mesh.instanceMatrix.array
    for (let i = 0; i < 16 * mesh.count; i += 16) {
      const x = Math.abs(data[i + 12])
      const width = Math.hypot(data[i], data[i+1], data[i+2])
      assert.ok(x > 3 + width / 2, 'trail overlap')
      if (width > .65) {
        assert.ok(x <= 18.25 && width <= 1.201)
        ++blocks
      }
      if (name === 'Wash cobbles' && x < 10) ++bars
    }
  }
  assert.ok(blocks > 2)
  assert.ok(bars > 30)
  desert.dispose()
})
