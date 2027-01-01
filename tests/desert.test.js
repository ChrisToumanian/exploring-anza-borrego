import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createDesert } from '../src/desert.js'

test('talus follows a winding toe without floating, climbing the face or covering the trail', async t => {
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const toe = z => 12 + 1.2 * Math.sin(.23*z)
  const height = (x,z) => 100 + .03*z + 9 * Math.max(0, x - toe(z))
  const shoulder = (x,z) => Math.abs(x - 1.5 * Math.sin(.15*z)) - 2.8
  const surface = (x,z) => ({ r: 187, g: 164, b: 153, track: shoulder(x,z) < 0 ? 1 : 0 })
  const scene = new THREE.Scene()
  const desert = await createDesert(scene, height, surface)
  t.after(() => desert.dispose())
  desert.update(0, 0)
  const meshes = scene.children[0].children.filter(m => m.instanceColor)
  let toeCount = 0, floorCount = 0, blocks = 0
  for (const mesh of meshes) {
    const data = mesh.instanceMatrix.array
    for (let i = 0; i < 16 * mesh.count; i += 16) {
      const x = data[i+12], y = data[i+13], z = data[i+14]
      const distance = toe(z) - x
      assert.ok(distance >= 0, mesh.name + ' on the cliff face')
      if (mesh.userData.flex) continue
      // The vertex shader scales to zero about the instance origin.
      assert.ok(y <= height(x,z) + .002, mesh.name + ' fades above ground')
      const w = Math.hypot(data[i], data[i+1], data[i+2])
      assert.ok(shoulder(x,z) > .5*w, mesh.name + ' crosses the driving line')
      if (w > .5) {
        assert.ok(distance < 1.5, 'large block outside the apron')
        blocks++
      }
      // Equal areas inside the gravel draw radius, both clear of the trail.
      if (Math.abs(z) > 23) continue
      if (distance < 2) toeCount++
      if (distance >= 4 && distance < 6) floorCount++
    }
  }
  assert.ok(blocks > 5 && toeCount > 3*floorCount)
  const snapshot = () => meshes.map(m => [
    m.instanceMatrix.array.slice(0, 16*m.count), m.instanceColor.array.slice(0, 3*m.count)
  ])
  const initial = snapshot()
  desert.update(273, -179)
  desert.invalidate()
  desert.update(0, 0)
  assert.deepEqual(snapshot(), initial)
})
