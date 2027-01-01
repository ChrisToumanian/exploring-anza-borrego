import * as THREE from 'three'
import { axle as wheelbase, width as track } from './drive.js'
const { clamp } = THREE.MathUtils

// A small, ground-following patch adds diffuse occlusion below the chassis
// and four tyre contact patches. Directional light shadows remain separate.
export function addContactShadow(root, heightAt) {
  const width = 3.6, length = 5.8
  const size = 128
  const data = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = Math.abs(((i + .5) / size - .5) * width)
      const z = Math.abs(((j + .5) / size - .5) * length)
      const chassis = .54 * Math.exp(-((x / .99) ** 4 + (z / 1.98) ** 4))
      const patch = Math.exp(-(((x - track / 2) / .185) ** 2 + ((z - wheelbase / 2) / .29) ** 2))
      data[(j * size + i) * 4 + 3] = Math.min(255,Math.round(255 * (chassis + .58 * patch)))
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const geo = new THREE.PlaneGeometry(width, length, 8, 14).rotateX(-Math.PI / 2)
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  const shadow = new THREE.Mesh(geo, material)
  shadow.name = 'Contact'
  shadow.renderOrder = -1
  root.add(shadow)

  const pos = geo.getAttribute('position').setUsage(THREE.DynamicDrawUsage)
  const flat = pos.clone()
  const point = new THREE.Vector3()
  const inverse = new THREE.Matrix4()
  return (offsets) => {
    if (heightAt) {
      material.opacity = clamp(1.1 - 1.55 * (root.position.y - heightAt(root.position.x, root.position.z)), 0, 1)
      shadow.visible = material.opacity > 0
      if (!shadow.visible) return
      root.updateMatrix()
      inverse.copy(root.matrix).invert()
    }
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(flat, i)
      if (heightAt) {
        point.applyMatrix4(root.matrix)
        point.y = heightAt(point.x, point.z) + .019
        point.applyMatrix4(inverse)
      } else {
        const u = clamp(.5 + point.x / track, 0, 1)
        const v = clamp(.5 + point.z / wheelbase, 0, 1)
        const front = offsets[0] * (1 - u) + offsets[1] * u
        const rear = offsets[2] * (1 - u) + offsets[3] * u
        point.y = front * (1 - v) + rear * v + .019
      }
      pos.setXYZ(i, point.x, point.y, point.z)
    }
    pos.needsUpdate = true
  }
}
