import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { boundary, parkRings, playableRings, contains, constrain } from '../src/boundary.js'

const roads = JSON.parse(readFileSync(new URL('../src/roads.json', import.meta.url), 'utf8'))
const highways = JSON.parse(readFileSync(new URL('../src/highways.json', import.meta.url), 'utf8'))

// Independent check of the distance to every playable edge up to 64 m.
// Group by X so a complete shoulder sweep stays inexpensive.
const bins = new Map()
for (const ring of playableRings) {
  let a = ring.at(-1)
  for (const b of ring) {
    const lo = Math.floor((Math.min(a[0], b[0]) - 64) / 256)
    const hi = Math.floor((Math.max(a[0], b[0]) + 64) / 256)
    for (let i = lo; i <= hi; i++) {
      if (!bins.has(i)) bins.set(i, [])
      bins.get(i).push([a, b])
    }
    a = b
  }
}
function clearance(x, z) {
  let best = 64 ** 2
  for (const [a, b] of bins.get(Math.floor(x / 256)) || []) {
    if (z < Math.min(a[1], b[1]) - 64 || z > Math.max(a[1], b[1]) + 64) continue
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const along = (x - a[0]) * dx + (z - a[1]) * dz
    const length2 = dx * dx + dz * dz
    const distance2 = along <= 0 ? (x - a[0]) ** 2 + (z - a[1]) ** 2
      : along >= length2 ? (x - b[0]) ** 2 + (z - b[1]) ** 2
        : ((x - a[0]) * dz - (z - a[1]) * dx) ** 2 / length2
    best = Math.min(best, distance2)
  }
  return Math.sqrt(best)
}

test('the survey retains its inholdings while the game covers the original perimeter with no holes', () => {
  for (const [rings, parts, holes, area, length] of [
    [parkRings, 48, 255, 2532667738.744, 1181937.687],
    [playableRings, 3, 0, 3989654696.432, 499401.731],
    [[boundary], 1, 0, 2762852749.966, 219979.337],
  ]) {
    let sum = 0, perimeter = 0, exteriors = 0
    for (const ring of rings) {
      let a = ring.at(-1), signed = 0
      for (const b of ring) {
        signed += (a[0] * b[1] - b[0] * a[1]) / 2
        const length = Math.hypot(b[0] - a[0], b[1] - a[1])
        assert.ok(length > 0)
        perimeter += length
        assert.ok(contains(...b))
        assert.ok(contains((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
        a = b
      }
      if (signed > 0) exteriors++
      sum += signed
    }
    assert.equal(exteriors, parts)
    assert.equal(rings.length - exteriors, holes)
    assert.ok(Math.abs(sum - area) < 2)
    assert.ok(Math.abs(perimeter - length) < .1)
  }
})

test('new park lands extend beyond the old limits on the north, west and south', () => {
  for (const [x, z] of [[16995, -42300], [16995, -38777], [14537, 2000], [14537, 1800],
    [4600, -6481], [5000, -6481], [27331, 17350], [27331, 16950], [-1100, -12132],
    [-900, -12132], [-10884.7, -57597.7], [25068.5, 39116.8], [-10322.5, -403.4]]) {
    assert.deepEqual(constrain(x, z), { x, z, nx: 0, nz: 0, blocked: false })
  }
})

test('inholdings, narrow cuts and southern arroyos are open to the vehicle', () => {
  for (const p of [
    [-7555.3, -22065.2], [7013.1, -37013.2], [2456.9, -8800.5], [10100, 1190],
    [30857, 24928], [-9694, -58186], [-9293, -1831], [25136, 36909],
  ]) {
    assert.ok(contains(...p))
    assert.equal(constrain(...p).blocked, false)
    assert.ok(clearance(...p) > 6)
  }
  for (let z = 28900; z <= 37800; z += 20) {
    for (const x of [25100, 25600, 26000, 26400]) assert.equal(constrain(x, z).blocked, false)
  }
})

test('exterior valleys and surviving edges leave usable land on the correct side', () => {
  for (const [name, outside, inside] of [
    ['open valley east of the gorge', [28800, 33800], [27000, 33800]],
    ['east of SR 86', [68060, -9650], [68000, -9650]],
    ['Superstition Mountain', [62500, 4800], [59823, 3145]],
    ['southeastern tip', [34100, 21900], [34050, 21700]],
  ]) {
    assert.equal(contains(...outside), false, name)
    assert.equal(contains(...inside), true, name)
    assert.deepEqual(constrain(...inside), {
      x: inside[0], z: inside[1], nx: 0, nz: 0, blocked: false,
    })
    const hit = constrain(...outside)
    assert.ok(hit.blocked && contains(hit.x, hit.z), name)
    assert.ok(clearance(hit.x, hit.z) >= 3 - 1e-7, name)
    assert.ok(Math.abs(Math.hypot(hit.nx, hit.nz) - 1) < 1e-9, name)
    assert.ok(hit.nx * (inside[0] - outside[0]) + hit.nz * (inside[1] - outside[1]) > 0, name)
  }
})

test('the paved network connects at shared coordinates including both lanes of SR 86', () => {
  const withName = name => highways.filter(r => r.name === name).map(r => r.points)
  const [main, split] = withName('State Route 78')
  const [s2] = withName('Great Southern Overland Stage Route')
  const [s22] = withName('Borrego Salton Sea Way')
  const [pass] = withName('Sweeney Pass Road')
  const [imperial] = withName('Imperial Highway')
  const [mountain] = withName('Split Mountain Road')
  const joins = (line, point) => line.some(([x, z]) => x === point[0] && z === point[1])
  assert.deepEqual(main[0], s2[0])
  assert.deepEqual(s2.at(-1), pass[0])
  assert.deepEqual(pass.at(-1), imperial[0])
  assert.ok(joins(main, split[0]) && joins(main, split.at(-1)))
  assert.ok(joins(main, mountain[0]))
  assert.deepEqual(mountain.at(-1), roads.find(r => r.name === 'Fish Creek Wash').points.at(-1))
  assert.deepEqual(mountain.at(-1), roads.find(r => r.name === 'Split Mountain Road').points[0])
  const divided = withName('State Route 86')
  assert.equal(divided.length, 2)
  for (const side of divided) {
    assert.ok(side.some(p => joins(main, p)))
    assert.ok(side.some(p => joins(s22, p)))
    assert.ok(side.some(([x]) => x > 67000))
  }
})

test('every highway leaves room for the shoulder and 30 m beyond the pavement', () => {
  for (const { name, points } of highways) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1]
      const dx = points[i][0] - x, dz = points[i][1] - z
      const length = Math.hypot(dx, dz)
      assert.ok(length > 0, name)
      const count = Math.ceil(length / 50)
      for (let j = 0; j <= count; j++) {
        const u = x + dx * j / count, v = z + dz * j / count
        assert.ok(clearance(u, v) >= 43.5, name)
        for (const sign of [-1, 1]) {
          const offset = sign * 38 / length
          assert.equal(constrain(u - offset * dz, v + offset * dx).blocked, false, name)
        }
      }
    }
  }
})

test('major washes and destinations are reachable by mapped connections from pavement', () => {
  const connected = new Set(highways.flatMap(r => r.points.map(String)))
  const remaining = new Set(roads)
  let previous
  do {
    previous = remaining.size
    for (const road of remaining) {
      if (!road.points.some(p => connected.has(String(p)))) continue
      remaining.delete(road)
      for (const p of road.points) connected.add(String(p))
    }
  } while (remaining.size !== previous)
  for (const name of ['Fish Creek Wash', 'Rockhouse Canyon Road', 'Clark Dry Lake Road',
    'Fonts Point Wash', 'Shell Reef Expressway', 'Blow Sand Hill', 'Tectonic Gorge Trail',
    'Tule Wash', 'Pumpkin Patch Trail']) {
    assert.ok(roads.some(r => r.name === name), name)
    assert.ok(![...remaining].some(r => r.name === name), name)
  }
})

test('every corner and edge resolves in one step, including the original perimeter', () => {
  for (const ring of [...playableRings, boundary]) {
    let a = ring.at(-1)
    for (const b of ring) {
      checkEdge(a, b, ring === boundary)
      a = b
    }
  }
  function checkEdge(a, b, legacy) {
    assert.ok(contains(...b))
    assert.equal(constrain(...b, 0).blocked, false)
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const scale = 0.25 / Math.hypot(dx, dz)
    const outside = [(a[0] + b[0]) / 2 + dz * scale, (a[1] + b[1]) / 2 - dx * scale]
    for (const pos of [b, outside]) {
      const hit = constrain(...pos)
      if (legacy && !hit.blocked) continue // the park extends past this edge
      assert.ok(hit.blocked)
      assert.ok(clearance(hit.x, hit.z) >= 3 - 1e-7)
      assert.ok(contains(hit.x, hit.z))
      assert.equal(constrain(hit.x, hit.z).blocked, false)
      assert.ok(Math.abs(Math.hypot(hit.nx, hit.nz) - 1) < 1e-9)
      assert.ok(Math.hypot(hit.x - pos[0], hit.z - pos[1]) < (legacy ? 10 : 24))
    }
  }
})

test('wheelbase-sized margins remain independent and road points are playable', () => {
  for (const margin of [1, 5, 3]) {
    const hit = constrain(68060, -9650, margin)
    assert.ok(Math.abs(clearance(hit.x, hit.z) - margin) < 1e-6)
  }
  for (const name of ['Fish Creek Wash', 'Split Mountain Road', 'Sandstone Canyon',
    'Arroyo Seco del Diablo', 'Arroyo Tapiado']) {
    assert.ok(roads.some(road => road.name === name))
  }
  for (const { name, points } of roads) {
    assert.ok(points.length >= 2, name)
    for (const [x, z] of points) assert.equal(constrain(x, z).blocked, false, name)
  }
})
