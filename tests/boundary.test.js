import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { boundary, contains, constrain } from '../src/boundary.js'

const roads = JSON.parse(readFileSync(new URL('../src/roads.json', import.meta.url), 'utf8'))
const highways = JSON.parse(readFileSync(new URL('../src/highways.json', import.meta.url), 'utf8'))

function clearance(x, z) {
  let best = Infinity
  let a = boundary.at(-1)
  for (const b of boundary) {
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const along = (x - a[0]) * dx + (z - a[1]) * dz
    const length2 = dx * dx + dz * dz
    const distance2 = along <= 0 ? (x - a[0]) ** 2 + (z - a[1]) ** 2
      : along >= length2 ? (x - b[0]) ** 2 + (z - b[1]) ** 2
        : ((x - a[0]) * dz - (z - a[1]) * dx) ** 2 / length2
    best = Math.min(best, distance2)
    a = b
  }
  return Math.sqrt(best)
}

test('both sides of SR 78, S2, Sweeny Pass Road and the drawn east edge', () => {
  for (const [name, outside, inside] of [
    ['SR 78', [13978, -16350], [13978, -16200]],
    ['S2 near Agua Caliente', [14537, 2000], [14537, 1800]],
    ['S2 at the LiDAR-corrected bend', [10100, 1140], [10100, 1120]],
    ['S2 near Shelter Valley', [4600, -6481], [5000, -6481]],
    ['Sweeny Pass', [27331, 17350], [27331, 16950]],
    ['eastern limit', [34800, 4415], [34400, 4415]],
    ['western tip', [-1100, -12132], [-900, -12132]],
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

test('visible highways meet at their true junctions and remain beyond the driving edge', () => {
  const [north, stage, pass, imperial] = highways.map(road => road.points)
  assert.ok(north.some(([x, z]) => x === stage[0][0] && z === stage[0][1]))
  assert.deepEqual(stage.at(-1), pass[0])
  assert.deepEqual(pass.at(-1), imperial[0])
  for (const { name, points } of highways) {
    for (const [x, z] of points) {
      assert.equal(contains(x, z), false, name)
      assert.ok(clearance(x, z) >= 5.5, name)
    }
  }
})

test('every corner and edge resolves in one step without projecting through a nearby bend', () => {
  let a = boundary.at(-1)
  for (const b of boundary) {
    assert.ok(contains(...b))
    assert.equal(constrain(...b, 0).blocked, false)
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const scale = 0.25 / Math.hypot(dx, dz)
    const outside = [(a[0] + b[0]) / 2 + dz * scale, (a[1] + b[1]) / 2 - dx * scale]
    for (const pos of [b, outside]) {
      const hit = constrain(...pos)
      assert.ok(hit.blocked)
      assert.ok(clearance(hit.x, hit.z) >= 3 - 1e-7)
      assert.ok(contains(hit.x, hit.z))
      assert.equal(constrain(hit.x, hit.z).blocked, false)
      assert.ok(Math.hypot(hit.x - pos[0], hit.z - pos[1]) < 10)
    }
    a = b
  }
})

test('wheelbase-sized margins remain independent and road points are playable', () => {
  for (const margin of [1, 5, 3]) {
    const hit = constrain(13978, -16350, margin)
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
