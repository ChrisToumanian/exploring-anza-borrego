import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createDesert } from '../src/desert.js'
import { clastBlend } from '../src/clasts.js'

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

test('each stone stays closed and grounded through its full shape range', async t => {
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const scene = new THREE.Scene()
  const desert = await createDesert(scene, () => 10, () => ({ r: 176, g: 154, b: 123 }))
  t.after(() => desert.dispose())
  const blending = new Set()
  for (let i = 0; i < 50; ++i) {
    const x = 32690 + .47*i, z = -1210 - .38*i
    const fraction = clastBlend(x,z)
    assert.equal(fraction,clastBlend(Math.fround(x),Math.fround(z)))
    blending.add(Math.round(10*fraction))
  }
  assert.ok(blending.size >= 9)
  for (const name of ['Shale','Sandstone','Wash cobbles','Gravel']) {
    const mesh = scene.getObjectByName(name)
    const { position, otherPosition, normal, otherNormal } = mesh.geometry.attributes
    assert.notDeepEqual(position.array,otherPosition.array)
    assert.equal(normal.count,otherNormal.count)
    assert.ok(position.count / 3 <= (name === 'Gravel' || name === 'Wash cobbles' ? 24 : 96))
    for (const blend of [0,.25,.5,.75,1]) {
      const points = Array.from({ length: position.count }, (_,i) =>
        new THREE.Vector3().fromBufferAttribute(position,i)
          .lerp(new THREE.Vector3().fromBufferAttribute(otherPosition,i),blend))
      const edges = new Map()
      const keys = points.map(p => p.toArray().join(','))
      for (let i = 0; i < points.length; i += 3) {
        const tri = new THREE.Triangle(points[i],points[i+1],points[i+2])
        assert.ok(tri.getArea() > .0001, 'collapsed face on ' + name)
        for (let k = 0; k < 3; ++k) {
          const a = keys[i+k], b = keys[i+(k+1)%3]
          const key = a < b ? a+' '+b : b+' '+a
          edges.set(key,(edges.get(key) ?? 0) + (a < b ? 1 : -1))
        }
      }
      assert.ok([...edges.values()].every(sum => sum === 0), 'open seam on ' + name)
      assert.ok(points.some(p => p.y < -.3) && points.some(p => p.y > .3))
    }
    if (!mesh.castShadow) continue
    const lit = { ...THREE.ShaderLib.lambert, uniforms: {} }
    const depth = { ...THREE.ShaderLib.depth, uniforms: {} }
    mesh.material.onBeforeCompile(lit)
    mesh.customDepthMaterial.onBeforeCompile(depth)
    assert.equal(lit.uniforms.uCenter.value,depth.uniforms.uCenter.value)
    assert.equal(lit.uniforms.uRange.value,depth.uniforms.uRange.value)
    for (const { vertexShader } of [lit,depth]) {
      assert.match(vertexShader,/transformed = mix\(transformed,otherPosition,form\)/)
    }
  }
})
