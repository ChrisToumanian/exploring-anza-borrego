import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createDesert } from '../src/desert.js'
import { clastBlend } from '../src/clasts.js'

test('shrubs share a continuous crown and transmit light without brightening the whole plant', async t => {
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const scene = new THREE.Scene()
  const desert = await createDesert(scene, () => 0, () => ({ r: 175, g: 142, b: 119 }))
  t.after(() => desert.dispose())
  for (const name of ['Creosote', 'Silver scrub', 'Dry bursage', 'Dry branches', 'Straw', 'Ocotillo', 'Shale']) {
    const { material } = scene.getObjectByName(name)
    const shader = { ...THREE.ShaderLib.lambert, uniforms: {} }
    material.onBeforeCompile(shader)
    const { vertexShader, fragmentShader } = shader
    if (name === 'Ocotillo' || name === 'Shale') {
      assert.match(fragmentShader, /#include <lights_lambert_pars_fragment>/)
      assert.equal(material.alphaToCoverage, false)
      continue
    }
    assert.equal(material.alphaToCoverage, true)
    assert.equal(material.depthWrite, true)
    assert.match(fragmentShader, /smoothstep\(alphaTest - edge, alphaTest \+ edge/)
    assert.match(vertexShader, /objectNormal = vec3\(position\.x,/)
    assert.match(vertexShader, /vNormal = transformedNormal;/)
    assert.match(fragmentShader, /normal \*= faceDirection;/)
    assert.match(fragmentShader, /#include <lights_fragment_begin>/)
    // Read back the coefficients in the compiled hook. With incidence
    // varying uniformly from -1 to +1, the Lambert mean is 1/4.
    const variance = Number(fragmentShader.match(/incidence \* incidence \+ ([.\d]+)/)[1])
    const [, reflect, transmit] = fragmentShader.match(/directLight\.color \* \(([.\d]+) \* front \+ vec3\(([^)]+)\) \* back/)
    assert.ok(variance > 0)
    for (const tint of transmit.split(',').map(Number)) {
      let mean = 0
      for (let i = 0; i < 100; ++i) {
        const cosine = (i + .5)/50 - 1
        const spread = Math.sqrt(cosine*cosine + variance)
        const light = .5 * (reflect * (spread + cosine) + tint * (spread - cosine))
        assert.ok(light > .04 && light < 1)
        mean += light / 100
      }
      assert.ok(Math.abs(mean - .25) < .025)
    }
  }
})

test('the uphill horizon follows the bank and changes lighting without moving plants', async t => {
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const scene = new THREE.Scene()
  let rise = 12, samples = 0
  const height = x => { ++samples; return x > 4 ? rise : 0 }
  // Leave the elevated shelf itself empty so all roots stay on the floor.
  const desert = await createDesert(scene, height, x => ({ r: 167, g: 155, b: 149, track: x > 4 ? 1 : 0 }))
  t.after(() => desert.dispose())
  const draw = () => desert.update(0, 0, 0, 6)
  draw()
  const bushes = ['Creosote', 'Silver scrub', 'Dry bursage', 'Dry branches']
    .map(name => scene.getObjectByName(name))
  const snapshot = () => bushes.map(m => [
    m.instanceMatrix.array.slice(0, 16*m.count), m.instanceColor.array.slice(0, 3*m.count)
  ])
  const initial = snapshot()
  function verify() {
    let nearPlants = 0, nearRocks = 0, open = 0
    for (const mesh of scene.children[0].children) {
      if (!mesh.instanceColor) continue
      const sky = mesh.geometry.attributes.bankHorizon
      assert.ok(sky.isInstancedBufferAttribute && sky.normalized)
      assert.equal(sky.array.byteLength, 4 * mesh.instanceMatrix.count)
      const data = mesh.instanceMatrix.array
      for (let i = 0; i < mesh.count; ++i) {
        const x = data[16*i+12], y = data[16*i+13], h = data[16*i+5]
        // A single straight step blocks only the easterly sample.
        assert.equal(sky.getY(i) + sky.getZ(i) + sky.getW(i), 0)
        if (x < -4 || x > 4) {
          assert.equal(sky.getX(i), 0)
          ++open
        } else {
          const gap = rise - y - .36*h
          assert.ok(Math.abs(sky.getX(i) - gap / Math.hypot(8, gap)) < .0021)
          if (mesh.userData.flex) ++nearPlants
          else ++nearRocks
        }
      }
    }
    assert.ok(nearPlants > 20 && nearRocks > 20 && open > 200)
  }
  verify()
  samples = 0
  desert.update(.3, .3)
  assert.equal(samples, 0, 'stationary updates sampled the horizon again')
  rise = 24
  desert.invalidate()
  draw()
  verify()
  assert.deepEqual(snapshot(), initial)
  for (const mesh of [bushes[0], scene.getObjectByName('Gravel')]) {
    const shader = { ...THREE.ShaderLib.lambert, uniforms: {} }
    mesh.material.onBeforeCompile(shader)
    assert.match(shader.vertexShader, /vHorizon = bankHorizon/)
    assert.match(shader.fragmentShader, /iblIrradiance \*=/)
    assert.match(shader.fragmentShader, /reflectedLight\.indirectDiffuse \*= openness/)
    assert.doesNotMatch(shader.fragmentShader, /reflectedLight\.directDiffuse \*=/)
    assert.equal(shader.fragmentShader.includes('vCrown'), !!mesh.userData.flex)
  }
})

test('contact patches follow shallow hollows without lifting the roots', async t => {
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const scene = new THREE.Scene()
  const height = x => 20 + .03*x*x
  const desert = await createDesert(scene, height, () => ({ r: 167, g: 155, b: 149 }))
  t.after(() => desert.dispose())
  desert.update(0, 0)
  const roots = new Set()
  for (const name of ['Creosote', 'Silver scrub', 'Dry bursage', 'Dry branches']) {
    const mesh = scene.getObjectByName(name)
    const e = mesh.instanceMatrix.array
    for (let i = 12; i < mesh.count*16; i += 16) {
      assert.ok(Math.abs(e[i+1] - height(e[i])) < .00001)
      roots.add(e[i] + ',' + e[i+2])
    }
  }
  assert.ok(roots.size > 30)
  for (const range of [184, 68]) {
    const mesh = scene.getObjectByName('Ground contact ' + range)
    const e = mesh.instanceMatrix.array
    for (let i = 12; i < mesh.count*16; i += 16) {
      const gap = e[i+1] - height(e[i])
      assert.ok(gap >= .00599 && gap <= .01501)
      if (range === 184 && roots.delete(e[i] + ',' + e[i+2])) assert.ok(gap > .0061)
    }
  }
  assert.equal(roots.size, 0)
})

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
