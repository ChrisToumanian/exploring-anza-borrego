// Rebuild with Node 22.2+ from any working directory. No input images required.
import { deflateSync, crc32 } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const SIZE = 512
const width = 4 * SIZE, height = 2 * SIZE
const pixels = Buffer.alloc(width * height * 4)
let seed = 6493, cell = 0
const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32
const jitter = (n = 1) => (2 * rand() - 1) * n
const wood = [104, 92, 82]

// Each line is a chain of antialiased discs. Work in a single atlas cell.
function stroke(x0, y0, x1, y1, radius, color, light) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) || 1
  const ox = cell % 4 * SIZE, oy = Math.floor(cell / 4) * SIZE
  for (let i = 0; i <= n; ++i) {
    const x = x0 + (x1 - x0) * i / n
    const y = y0 + (y1 - y0) * i / n
    if (x < 9 || x > 503 || y < 9 || y > 503) continue
    const edge = Math.min(1, (x - 9) / 22, (503 - x) / 22, (y - 9) / 24)
    for (let b = Math.floor(y - radius); b <= Math.ceil(y + radius); ++b) {
      for (let a = Math.floor(x - radius); a <= Math.ceil(x + radius); ++a) {
        const coverage = Math.min(1, radius + .5 - Math.sqrt((a-x)**2 + (b-y)**2)) * edge
        if (coverage <= 0) continue
        const p = ((oy + b) * width + ox + a) * 4
        const amount = (1 - coverage) * pixels[p+3] / 255
        const alpha = coverage + amount
        for (let k = 0; k < 3; ++k) {
          pixels[p+k] = Math.min(255, (color[k] * light * coverage + pixels[p+k] * amount) / alpha)
        }
        pixels[p+3] = Math.round(alpha * 255)
      }
    }
  }
}

// Stems split at unequal positions, with a stronger upright leader and
// twisting secondary branches. Leave low wood and some branch tips bare.
function scrub(color, count, leaves, crooked) {
  function grow(x, y, angle, len, depth, energy) {
    const r = [3.3, 2.1, 1.2, .76, .52][depth]
    const vigor = energy * (.99 + jitter(.12))
    const leaf = depth > 1 && rand() < leaves
    const segments = depth > 2 ? 4 : 6
    for (let i = 1; i <= segments; ++i) {
      const oldX = x, oldY = y
      angle += jitter(crooked) - .035 * angle
      x += Math.sin(angle) * len / segments * .88
      y -= Math.cos(angle) * len / segments * 1.44
      const exposure = vigor * Math.min(1.28, .55 + (492-y) / 485)
      stroke(oldX, oldY, x, y, r * (1.2 - .52 * i/segments), wood, exposure * (1 + jitter(.18)))
      if (leaf && i >= 2) {
        const lit = exposure * (.93 + jitter(.21))
        for (let j = -2; j <= 2; ++j) {
          const dir = angle + j * .42 + jitter(.3)
          const l = 2 + 6 * rand()
          const u = x + jitter(3), v = y + jitter(3)
          stroke(u, v, u + l * Math.sin(dir), v - l * Math.cos(dir), .55 + .9 * rand(), color, lit * (1 + jitter(.42)))
        }
      }
      if (depth === 4 || i <= segments - 3 || (i < segments && rand() < .16)) continue
      const side = i === segments ? jitter(.35) : (i % 2 === 0 ? -.9 : .9) * (.8 + jitter(.4))
      const size = len * (.59 + jitter(.16)) * (i === segments ? 1.12 : 1)
      grow(x, y, angle + side, size, depth + 1, vigor)
    }
  }
  for (let i = 0; i < count; ++i) {
    const dir = jitter(1.48)
    const height = (96 + jitter(22)) * (.94 + .08 * Math.cos(dir))
    grow(253 + jitter(18), 493 - rand() * 20, dir, height, 0, .97 + jitter(.25))
  }
}

function grass() {
  for (let i = 0; i < 172; ++i) {
    let x = 255 + jitter(49), y = 496
    const bend = jitter(1.3), length = (12 + 31 * rand()) * (1 - .2 * Math.abs(bend))
    const straw = [199, 169, 120], lit = 1 + jitter(.28)
    for (let j = 1; j <= 11; ++j) {
      const dir = bend * (.6 + j/10) + jitter(.15)
      let u = x + .68 * length * Math.sin(dir), v = y - length * Math.cos(dir)
      stroke(x, y, u, v, 2.7 - .19 * j, straw, lit * (.4 + j * .073))
      if (j > 8 && i % 7 === 0) {
        for (let t = 0; t < 6; ++t) {
          const f = t / 6, a = x + f * (u-x), b = y + f * (v-y)
          stroke(a, b, a + 14 * Math.sin(dir + jitter(.42)), b - 11, 1.8, straw, lit * (1.12 + jitter(.23)))
        }
      }
      x = u; y = v
    }
  }
}

scrub([143, 139, 98], 13, .7, .19)
cell++
scrub([120, 119, 78], 16, .89, .16)
cell++
scrub([151, 148, 129], 18, .96, .2)
cell++
scrub([157, 151, 129], 19, .86, .2)
cell++
scrub([163, 140, 102], 14, .84, .22)
cell++
scrub([180, 157, 112], 12, .73, .19)
cell++
scrub([123, 109, 91], 13, .055, .32)
cell++
grass()

// Repeat visible color into the transparent gutter to avoid dark mip fringes.
for (let pass = 0; pass < 5; ++pass) {
  const prev = Buffer.from(pixels)
  for (let p = width*4 + 4; p < pixels.length - width*4 - 4; p += 4) {
    if (prev[p]) continue
    for (const d of [4, -4, 4*width, -4*width]) {
      if (!prev[p+d]) continue
      prev.copy(pixels, p, p+d, p+d+3)
      break
    }
  }
}

function u32(n) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function chunk(type, data) {
  const b = Buffer.concat([Buffer.from(type), data])
  return Buffer.concat([u32(data.length), b, u32(crc32(b))])
}
const rows = Buffer.alloc((width * 4 + 1) * height)
for (let i = 0; i < height; ++i) {
  pixels.copy(rows, (width * 4 + 1) * i + 1, i * width * 4, (i + 1) * width * 4)
}
const output = new URL('../public/desert/', import.meta.url)
mkdirSync(output, { recursive: true })
writeFileSync(new URL('scrub.png', output), Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 6, 0, 0, 0])])),
  chunk('IDAT', deflateSync(rows, { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
]))
