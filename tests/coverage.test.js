import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { inflateSync } from 'node:zlib'
import sharp from 'sharp'
import { boundary, contains } from '../src/boundary.js'
import { unpack } from '../src/decode.js'
import routes from '../src/roads.json' with { type: 'json' }

const land = new URL('../public/land/', import.meta.url)
const read = name => readFileSync(new URL(name, land))
const tiles = JSON.parse(read('index.json'))
const coverage = new Map(tiles.map(([x, z, k]) => [x + '_' + z, k]))
const span = 2048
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
  const xs = boundary.map(p => tile(p[0])), zs = boundary.map(p => tile(p[1]))
  // Check interior holes separately from tiles crossed by the boundary.
  for (let i = Math.min(...xs); i <= Math.max(...xs); i++) {
    for (let j = Math.min(...zs); j <= Math.max(...zs); j++) {
      if (contains((i + .5) * span, (j + .5) * span)) assert.ok(coverage.has(i + '_' + j))
    }
  }
  checkCorridor([...boundary, boundary[0]], 992, 2)
  for (const { points } of routes) checkCorridor(points, 150, 1)
})

function elevation(id, n) {
  const h = unpack(inflateSync(read(id + '.bin')), n)
  // The region spans the Salton basin and nearby 2 km peaks. Check all
  // samples, including the interior where a bad nodata value can wrap.
  for (let i = 0; i < h.length; i++) {
    if (!(h[i] >= -100 && h[i] <= 2200)) assert.fail(id + ' invalid elevation at ' + i)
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

test('every shared DEM vertex agrees, including 1 m to 2 m transitions', () => {
  elevation('ranges', 4608)
  const borders = new Map()
  for (const [x, z, k] of tiles) {
    const n = span / k + 1, id = x + '_' + z
    borders.set(id, edges(elevation(id, n), n, 1))
  }
  checkSeams(borders, (a, b, label) => {
    const ratio = (b.length - 1) / (a.length - 1)
    for (let i = 0; i < a.length; i++) {
      assert.equal(a[i], b[i * ratio], label)
      if (ratio === 2 && i > 0) {
        const linear = (a[i - 1] + a[i]) / 2
        assert.ok(Math.abs(linear - b[i * 2 - 1]) <= 1 / 16, label)
      }
    }
  })
})

test('decode orthophotos and check for blank tiles or abrupt changes across edges', async () => {
  const borders = new Map()
  const jobs = [['satellite', 4608], ...tiles.map(([x, z, k]) => [x + '_' + z, span / k])]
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
      const q = a.length === b.length ? p : Math.floor(p / 6) * 3
      for (let c = 0; c < 3; c++) difference += Math.abs(a[q + c] - b[p + c])
    }
    assert.ok(difference / b.length < 30, label)
  })
})
