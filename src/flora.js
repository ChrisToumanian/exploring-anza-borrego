import * as THREE from 'three'

export function randomFor(x, z, salt = 0) {
  let seed = Math.imul(x, 0x85ebca6b) ^ Math.imul(z, 0xc2b2ae35) ^ salt
  return () => {
    seed = seed + 0x6d2b79f5 | 0
    let n = Math.imul(seed ^ seed >>> 15, 1 | seed)
    n ^= n + Math.imul(n ^ n >>> 7, 61 | n)
    return ((n ^ n >>> 14) >>> 0) / 4294967296
  }
}

const TAU = Math.PI * 2
const { sin, cos } = Math
const vec = () => new THREE.Vector3()
const attribute = data => new THREE.Float32BufferAttribute(data, 3)

// Branches rise out of a common base, each leaning in a different direction.
// Outward normals across the leaf volume keep the individual cards unobtrusive.
export function shrub(cells) {
  const positions = [], normals = [], uv = [], indices = []
  for (let i = 0; i < cells.length; ++i) {
    const index = cells[i]
    const angle = i * 2.4
    const lift = i === 0 ? 1.12 : i === 1 ? 1.01 : .87
    const spread = i === 0 ? .07 : i === 1 ? .14 : .28
    const base = positions.length / 3
    for (let row = 0; row <= 1; ++row) {
      for (let column = 0; column <= 2; ++column) {
        const u = (column - 1) * .58
        const v = row * spread * (column === 1 ? 1.2 : .64)
        const x = cos(angle) * u + sin(angle) * v
        const z = sin(angle) * u - cos(angle) * v
        positions.push(x, row * lift - .115, z)
        // A shallow outward tilt lets side-lit twig tips catch the low sun.
        normals.push(x + sin(angle)*.078, row * .37 + .18, z - cos(angle)*.078)
        const s = i % 2 ? 1 - column * .5 : column * .5
        uv.push((index % 4 + s) / 4, (1 - Math.floor(index / 4) + row) / 2)
      }
    }
    for (let k = base; k < base + 2; ++k) indices.push(k, k+1, k+3, k+1, k+4, k+3)
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', attribute(positions))
  g.setAttribute('normal', attribute(normals))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.normalizeNormals()
  return g
}

// Drought-season ocotillo. Model the canes in 3D to keep the negative space
// between them and let the setting sun cast their long thin shadows.
export function ocotillo(seed) {
  const random = randomFor(seed, 27)
  const fine = randomFor(seed, 73)
  const positions = [], colors = [], indices = [], grain = []
  const twigs = [], tips = []
  const cane = new THREE.Color(0x8a8475)
  const tip = new THREE.Color(0x993e29)
  const axis = vec(), right = vec(), out = vec()

  // Small protruding spines use an independent batch that is only present
  // near the driver. Shade the lower part of each cane from its neighbors.
  function spines(points, start, end, color) {
    const flower = color === tip
    const count = flower ? 14 : 140
    for (let n = 0; n < count; ++n) {
      const t = (n + fine()) / count
      const at = t * (points.length - 1), i = Math.floor(at)
      const base = points[i].clone().lerp(points[i+1], at - i)
      axis.subVectors(points[i+1], points[i]).normalize()
      const radius = start + (end - start) * t
      const a = n * 2.399 + fine()
      right.set(cos(a), 0, sin(a))
      const b = base.clone().addScaledVector(right, radius * .64)
      const c = b.clone().addScaledVector(axis, .0025 + fine() * .0014)
      const d = b.clone().addScaledVector(axis, flower ? .011 : fine() * .012 - .004)
        .addScaledVector(right, .004 + fine() * .005)
      twigs.push(...b.toArray(), ...c.toArray(), ...d.toArray())
      const light = (flower ? 1.6 : .78 + .53 * t) * (.56 + 1.39 * fine())
      for (const f of [.62, .85, 1.38]) {
        tips.push(color.r * light * f, color.g * light * f, color.b * light * f)
      }
    }
  }

  function stem(points, start, end, color) {
    const sides = 4
    const base = positions.length / 3
    for (let i = 0; i < points.length; ++i) {
      const t = i / (points.length - 1)
      const radius = start + (end - start) * t
      const p = points[i]
      axis.subVectors(points[Math.min(points.length - 1, i+1)], points[Math.max(0, i-1)]).normalize()
      right.set(-axis.y, axis.x, 0).normalize()
      out.crossVectors(axis, right)
      const light = (.54 + .54 * t) * (.7 + .55 * random())
      for (let s = 0; s < sides; ++s) {
        const a = s / sides * TAU
        const q = p.clone().addScaledVector(right, cos(a) * radius).addScaledVector(out, sin(a) * radius)
        positions.push(q.x, q.y, q.z)
        colors.push(color.r * light, color.g * light, color.b * light)
        grain.push(s * .037, t * 3.7)
        if (i === 0) continue
        const k = base + i * sides + s
        const next = base + i * sides + (s + 1) % sides
        indices.push(k - sides, next - sides, k, next - sides, next, k)
      }
    }
  }
  const count = seed === 1 ? 21 : 13
  const lean = .05 + random() * .1
  for (let n = 0; n < count; ++n) {
    const angle = TAU * n / count + .28 * random()
    const height = .48 + .52 * random()
    const spread = .08 + .32 * random()
    const points = []
    for (let j = 0; j <= 7; ++j) {
      const t = j / 7
      const r = spread * (.07 + 1.22 * t - .29 * t*t)
      const fuzz = .014 + t*t * .018
      points.push(new THREE.Vector3(
        cos(angle) * r + fuzz * (random() - .5) + t * lean,
        t * height - .041,
        sin(angle) * r + fuzz * (random() - .5)
      ))
    }
    const radius = .006 + .005 * random()
    stem(points, radius, .0017, cane)
    spines(points, radius, .0017, cane)
    if (random() < .62) {
      const a = angle + random() * 3
      const delta = new THREE.Vector3(.065 * cos(a), .083, .065 * sin(a))
      const fork = points[5].clone().add(delta)
      const end = fork.clone().addScaledVector(delta, .6)
      end.y += .03
      stem([points[5], fork, end], .0033, .001, cane)
    }
    if (random() < .29) {
      const base = points[7]
      const d = base.clone().sub(points[6]).setLength(.021)
      const middle = base.clone().add(d)
      const flower = [base, middle, middle.clone().add(d)]
      stem(flower, .003, .001, tip)
      spines(flower, .003, .001, tip)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', attribute(positions))
  g.setAttribute('color', attribute(colors))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(grain, 2))
  g.computeVertexNormals()
  const detail = new THREE.BufferGeometry()
  detail.setAttribute('position', attribute(twigs))
  detail.setAttribute('color', attribute(tips))
  detail.computeVertexNormals()
  return { canes: g, detail }
}

// Angular weathered fragments with some flat bedding planes. Evaluate the
// same displacement at triangle seams and blend smooth and faceted normals.
export function rock(seed, detail) {
  const g = new THREE.IcosahedronGeometry(.5, detail)
  const p = g.attributes.position
  const colors = [], radial = [], v = vec()
  for (let i = 0; i < p.count; ++i) {
    v.fromBufferAttribute(p, i)
    const { x, y, z } = v
    const fracture = 1 + .135 * sin(seed + x*17 - y*11 + z*6) + .092 * cos(z*29 + y*13 + seed)
    v.multiplyScalar(fracture)
    if (detail) {
      // Cut the larger stones along intersecting planes. The shallower
      // specimen breaks as thin shale flakes, the deeper one as sandstone.
      const slab = seed === 5
      v.x = Math.min(v.x, .4 + .17*z + .18*y)
      v.z = Math.max(v.z, -.37 + .19*y - .16*x)
      v.y = Math.min(v.y, (slab ? .29 : .42) + .14*x - .13*z, .45 - .62*x)
    }
    v.x += y * .19
    p.setXYZ(i, v.x, v.y, v.z)
    const ao = (.42 + .72 * (y + .45)) * (.99 + .098 * cos(seed + y*36 + z*5))
    const ochre = .077 * sin(seed + y*19 + .94*z)
    colors.push(ao*(1 + ochre), ao, ao*(1 - ochre))
    radial.push(v.clone().normalize())
  }
  g.setAttribute('color', attribute(colors))
  g.computeVertexNormals()
  const normal = g.attributes.normal
  for (let i = 0; i < normal.count; ++i) {
    v.fromBufferAttribute(normal, i).lerp(radial[i], detail ? .24 : .55).normalize()
    normal.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

export function stoneGrain() {
  const random = randomFor(12, 9)
  const n = 256
  const data = new Uint8Array(n * n * 4)
  // Coarse to fine variations in mineral color. The source polyhedron's
  // spherical UVs wrap horizontally, including the U=1 seam.
  const layers = [8, 16, 32, 64, 128, 256].map(f => ({
    f, values: Float32Array.from({ length: f * f }, () => random() - .5)
  }))
  for (let j = 0; j < n; ++j) {
    for (let i = 0; i < n; ++i) {
      let val = 226
      for (const {f, values} of layers) {
        const u = i * f / n, v = j * f / n
        const x = Math.floor(u), y = Math.floor(v)
        const a = (x + 1) % f, b = (y + 1) % f
        const p = values[x+y*f] * (1-u+x) + values[a+y*f] * (u-x)
        const q = values[x+b*f] * (1-u+x) + values[a+b*f] * (u-x)
        val += (p * (1-v+y) + q * (v-y)) * (f < 64 ? 32 : 58)
      }
      // Small pits, veins and darker broken bedding lines. Keep longitude
      // periodic at the UV seam so the bump gradient stays continuous.
      const u = i * TAU / n
      const line = sin(.385*j + 1.4*sin(u*2) + .53*sin(7*u) + .202*sin(17*u))
      val -= 37 * Math.max(0, 1 - Math.abs(line)*4.2) + (random()<.027 ? 44 : 0)
      const index = (i + j*n) * 4
      data[index] = data[index+1] = data[index+2] = Math.max(0, Math.min(255, val))
      data[index+3] = 255
    }
  }
  const map = new THREE.DataTexture(data, n, n)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(2, 1)
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}
