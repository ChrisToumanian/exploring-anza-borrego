import { boundary } from './boundary-data.js'

export { boundary }

// The ring runs clockwise on a north-up map (positive area in X/Z).
// Its left normals in numerical X/Z point into the playable area.
const normals = boundary.map(([x, z], i) => {
  const [x2, z2] = boundary[(i + 1) % boundary.length]
  const length = Math.hypot(x2 - x, z2 - z)
  return [(z - z2) / length, (x2 - x) / length]
})

// Intersect adjacent offset edges. A miter keeps the entire vehicle clear
// of BOTH road limits even at the narrow western and southeastern tips.
const offsets = normals.map(([nx, nz], i) => {
  const [px, pz] = normals[(i + normals.length - 1) % normals.length]
  const scale = 1 / (1 + nx * px + nz * pz)
  return [(nx + px) * scale, (nz + pz) * scale]
})

let lastMargin
let inset

function vehicleLimit(margin) {
  if (margin === 0) return boundary
  if (margin !== lastMargin) {
    inset = boundary.map(([x, z], i) => [
      x + offsets[i][0] * margin, z + offsets[i][1] * margin,
    ])
    lastMargin = margin
  }
  return inset
}

function inside(ring, x, z) {
  let hit = false
  let a = ring[ring.length - 1]
  for (const b of ring) {
    if ((a[1] > z) !== (b[1] > z)) {
      const crossing = a[0] + (z - a[1]) * (b[0] - a[0]) / (b[1] - a[1])
      if (x < crossing) hit = !hit
    }
    a = b
  }
  return hit
}

// Only project onto candidate edges when the Jeep has reached the limit.
function closest(ring, x, z) {
  let d2 = Infinity, bx, bz
  let a = ring[ring.length - 1]
  for (const b of ring) {
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const u = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)
    const t = Math.max(0, Math.min(u, 1))
    const px = a[0] + t * dx, pz = a[1] + t * dz
    const distance2 = (x - px) ** 2 + (z - pz) ** 2
    if (distance2 < d2) {
      d2 = distance2
      bx = px
      bz = pz
    }
    a = b
  }
  return { bx, bz, d2 }
}

/** Inclusive point test on the mapped boundary, before vehicle clearance. */
export function contains(x, z) {
  return inside(boundary, x, z) || closest(boundary, x, z).d2 < 1e-16
}

/** Correct the Jeep centre after a physics step. Margin is a radius in metres. */
export function constrain(x, z, margin = 3) {
  const ring = vehicleLimit(Math.max(0, margin))
  if (!inside(ring, x, z)) {
    const { bx, bz, d2 } = closest(ring, x, z)
    // A previously projected position can differ by a few floating point bits.
    if (d2 > 1e-16) {
      const distance = Math.sqrt(d2)
      return { x: bx, z: bz, nx: (bx - x) / distance, nz: (bz - z) / distance, blocked: true }
    }
  }
  return { x, z, nx: 0, nz: 0, blocked: false }
}
