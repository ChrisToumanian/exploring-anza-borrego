import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { inflateSync } from 'node:zlib'
import sharp from 'sharp'
import { boundary, contains, playableRings } from '../src/boundary.js'
import { unpack } from '../src/decode.js'
import routes from '../src/roads.json' with { type: 'json' }
import highways from '../src/highways.json' with { type: 'json' }

const land = new URL('../public/land/', import.meta.url)
const read = name => readFileSync(new URL(name, land))
const tiles = JSON.parse(read('index.json'))
const coverage = new Map(tiles.map(([x, z, k]) => [x + '_' + z, k]))
const span = 2048
const regionalSize = 5120
const tile = x => Math.floor(x / span)

// Test a continuous corridor. Sampling at most 20 m apart and padding
// each disk by 10 m covers even a line that grazes a missing tile corner.
function checkCorridor(points, radius, maxSpacing) {
  const r = radius + 10
  for (let n = 1; n < points.length; n++) {
    const [u, v] = points[n - 1], [a, b] = points[n]
    const steps = Math.max(1, Math.ceil(Math.hypot(a - u, b - v) / 20))
    for (let s = 0; s <= steps; s++) {
      const x = u + (a - u) * s / steps, z = v + (b - v) * s / steps
      for (let i = tile(x - r); i <= tile(x + r); i++) {
        const dx = Math.max(0, i * span - x, x - (i + 1) * span)
        for (let j = tile(z - r); j <= tile(z + r); j++) {
          const dz = Math.max(0, j * span - z, z - (j + 1) * span)
          if (dx * dx + dz * dz > r * r) continue
          const id = i + '_' + j
          assert.ok(coverage.get(id) <= maxSpacing, id + ' gap near ' + x + ', ' + z)
        }
      }
    }
  }
}

test('entire play area, near-field radius and named routes have tile coverage', () => {
  assert.equal(coverage.size, tiles.length)
  const all=playableRings.flat()
  const xs = all.map(p => tile(p[0])), zs = all.map(p => tile(p[1]))
  // Check interior holes separately from tiles crossed by the boundary.
  for (let i = Math.min(...xs); i <= Math.max(...xs); i++) {
    for (let j = Math.min(...zs); j <= Math.max(...zs); j++) {
      if (contains((i + .5) * span, (j + .5) * span)) assert.ok(coverage.has(i + '_' + j))
    }
  }
  checkCorridor([...boundary, boundary[0]], 992, 2)
  for (const ring of playableRings) checkCorridor([...ring,ring[0]], 1466, 4)
  const fine = new Set(['Fish Creek Wash', 'Fonts Point Wash', 'Blow Sand Hill', 'Clark Dry Lake Road',
    'Pumpkin Patch Trail', 'State Route 86', 'Borrego Salton Sea Way'])
  for (const { name, points } of [...routes, ...highways]) checkCorridor(points, 150, fine.has(name) ? 1 : 2)
  for (const name of fine) assert.ok([...routes, ...highways].some(route => route.name === name), name)
  for (const [, , k] of tiles) assert.ok([1, 2, 4].includes(k))
})

function elevation(id, n) {
  const h = unpack(inflateSync(read(id + '.bin')), n)
  // The new northern apron includes 3DEP mountain cells above 2,200 m.
  // Apply the regional range there while retaining the original desert bound.
  const ceiling = id === 'ranges' || Number(id.split('_')[1]) < -21 ? 2800 : 2200
  for (let i = 0; i < h.length; i++) {
    if (!(h[i] >= -100 && h[i] <= ceiling)) assert.fail(id + ' invalid elevation at ' + i)
  }
  return h
}

function edges(data, n, channels) {
  const sides = Array.from({ length: 4 }, () => new data.constructor(n * channels))
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < channels; c++) {
      const index = i * channels + c
      sides[0][index] = data[index]
      sides[1][index] = data[i * n * channels + c]
      sides[2][index] = data[(n - 1) * n * channels + index]
      sides[3][index] = data[((i + 1) * n - 1) * channels + c]
    }
  }
  return sides
}

function checkSeams(borders, compare) {
  for (const [x, z] of tiles) {
    const id = x + '_' + z
    const adjacent = [x + '_' + (z + 1), (x + 1) + '_' + z]
    adjacent.forEach((other, direction) => {
      if (!borders.has(other)) return
      const a = borders.get(id)[direction + 2], b = borders.get(other)[direction]
      const label = id + ' against ' + other
      if (a.length > b.length) compare(b, a, label)
      else compare(a, b, label)
    })
  }
}

test('every shared DEM vertex agrees across all three terrain resolutions', () => {
  elevation('ranges', regionalSize)
  const borders = new Map()
  for (const [x, z, k] of tiles) {
    const n = span / k + 1, id = x + '_' + z
    borders.set(id, edges(elevation(id, n), n, 1))
  }
  checkSeams(borders, (a, b, label) => {
    const ratio = (b.length - 1) / (a.length - 1)
    for (let i = 0; i < a.length; i++) {
      assert.equal(a[i], b[i * ratio], label)
      for (let j = 1; i > 0 && j < ratio; j++) {
        const linear = a[i - 1] + (a[i] - a[i - 1]) * j / ratio
        assert.ok(Math.abs(linear - b[(i - 1) * ratio + j]) <= 1 / 16, label)
      }
    }
  })
})

test('landmark heights and the Fonts Point rim survive metre sampling', () => {
  // Check the narrow crest and the eroded face below it, including the
  // elevation change south across the source survey's 3,680,000 m line.
  const points = [
    ['Fonts Point parking', 21402, -30135, 381.4],
    ['Fonts Point crest', 21429, -30020, 393.0],
    ['West rib', 21412, -30020, 377.6],
    ['Badlands', 21429, -29880, 321.8],
    ['Clark Dry Lake', 16996, -38777, 168.6],
    ['Blow Sand Hill', 28670, -19393, 144.3],
    ['Shell Reef', 36874, -22681, 90.4],
    ['Pumpkin Patch', 36809, -26350, 51.9]
  ]
  let last, h
  for (const [name, x, z, y] of points) {
    const i = tile(x), j = tile(z), id = i + '_' + j
    assert.equal(coverage.get(id), 1, name)
    if (id !== last) h = unpack(inflateSync(read(id + '.bin')), span + 1)
    last = id
    const post = h[(z - j * span) * (span + 1) + x - i * span]
    assert.ok(Math.abs(post - y) < .4, name + ' ' + post)
  }
})

test('decode orthophotos and check for blank tiles or abrupt changes across edges', async () => {
  const borders = new Map()
  const jobs = [['satellite', regionalSize], ...tiles.map(([x, z, k]) => [x + '_' + z, span / k])]
  async function inspect() {
    while (jobs.length) {
      const [id, n] = jobs.pop()
      const { data, info } = await sharp(read(id + '.webp')).raw().toBuffer({ resolveWithObject: true })
      assert.deepEqual([info.width, info.height, info.channels], [n, n, 3], id)
      let empty = 0
      for (let i = 0; i < data.length; i += 3) {
        if (data[i] < 10 && data[i + 1] < 10 && data[i + 2] < 10) empty++
      }
      assert.ok(empty < n * n / 1000, id + ' has too many near-black pixels')
      if (id !== 'satellite') borders.set(id, edges(new Uint8Array(data.buffer, data.byteOffset, data.length), n, 3))
    }
  }
  await Promise.all([inspect(), inspect()])
  checkSeams(borders, (a, b, label) => {
    // The photo pixels are adjacent samples rather than shared vertices.
    let difference = 0
    for (let p = 0; p < b.length; p += 3) {
      const q = Math.floor(p * a.length / (3 * b.length)) * 3
      for (let c = 0; c < 3; c++) difference += Math.abs(a[q + c] - b[p + c])
    }
    assert.ok(difference / b.length < 30, label)
  })
})
