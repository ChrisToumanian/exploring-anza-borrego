import * as THREE from 'three'
import { randomFor, shrub, ocotillo, rock, stoneGrain } from './flora.js'

const TILE = 16
const UP = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2
const { sin, cos, floor, max, min } = Math
const clamp01 = x => max(0, min(1, x))
const palette = [0x99897b, 0xac9783, 0xa48770, 0x807271, 0xc4b6a4, 0xac9381, 0x70625a, 0x655e5b]
  .map(hex => new THREE.Color(hex))

function penumbra() {
  const n = 64, pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; ++i) {
    const x = ((i % n) + .5) / n * 2 - 1, y = (floor(i / n) + .5) / n * 2 - 1
    pixels.fill(255, i * 4, i * 4 + 3)
    pixels[i * 4 + 3] = 255 * max(0, 1 - x*x - y*y) ** 2.65
  }
  const texture = new THREE.DataTexture(pixels, n, n)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

// Keep normal mapping, shadow receiving, tone mapping and fog in Three's
// standard pipeline. Small props shrink into their roots at the LOD boundary.
function distanceFade(material, center, radius, surface = '') {
  material.customProgramCacheKey = () => 'desert-fade-' + surface
  material.onBeforeCompile = shader => {
    shader.uniforms.uCenter = { value: center }
    shader.uniforms.uRange = { value: radius }
    shader.vertexShader = 'uniform vec2 uCenter; uniform float uRange;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float d = length(instanceMatrix[3].xz - uCenter);
        transformed *= 1.0 - smoothstep(uRange * 0.69, uRange, d);
      `)
    if (surface === 'leaves') {
      // Card normals describe the whole crown, so its backface should retain
      // the same upward-facing light as its front.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        normal *= faceDirection;
      `)
    }
    // Match the warm reflected light on the adjacent canyon walls, including
    // sections where the direct sunlight has been occluded by an entire ridge.
    if (surface) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 worldN = inverseTransformDirection(normal, viewMatrix);
      float bounce = max(0., dot(worldN, normalize(vec3(-.63, .54, .54))));
      outgoingLight += diffuseColor.rgb * (vec3(.15,.152,.171) + vec3(.152,.103,.059) * bounce);
      #include <opaque_fragment>
    `)
  }
  return material
}

// One draw per plant/rock family, independent of the number of visible tiles.
function batch(group, name, geo, mat, capacity, shadows = true, tinted = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, capacity)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.castShadow = shadows
  mesh.receiveShadow = tinted
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  if (tinted) {
    mesh.setColorAt(0, new THREE.Color())
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  }
  mesh.count = 0
  group.add(mesh)
  return mesh
}

// Cache transforms by world tile, so reversing course reproduces every rock.
// Only a new border of tiles needs ground samples as the Jeep moves.
function ring(radius, generate, spill = 0) {
  const cache = new Map()
  const reach = radius + 5
  const nx = Math.ceil((reach + spill) / TILE) + 1
  let frame = 0
  return {
    clear() { cache.clear() },
    draw(x, z, nearby) {
      ++frame
      const cx = floor(x / TILE), cz = floor(z / TILE)
      for (let j = cz - nx; j <= cz + nx; ++j) {
        for (let i = cx - nx; i <= cx + nx; ++i) {
          const dx = (i + .5) * TILE - x, dz = (j + .5) * TILE - z
          if (dx*dx + dz*dz > (reach + TILE * .71 + spill) ** 2) continue
          const key = i + 65536 * j
          let tile = cache.get(key)
          if (!tile) {
            const entries = []
            generate(i, j, entries)
            tile = { entries }
            cache.set(key, tile)
          }
          tile.frame = frame
          for (const { mesh, matrix, color } of tile.entries) {
            const e = matrix.elements
            const distance2 = (e[12] - x) ** 2 + (e[14] - z) ** 2
            if (distance2 > (mesh.userData.reach ?? reach) ** 2) continue
            if (mesh.count >= mesh.instanceMatrix.count) continue
            if (distance2 < 81 && mesh.userData.flex) nearby.push({ mesh, matrix, slot: mesh.count })
            mesh.setMatrixAt(mesh.count, matrix)
            if (color) mesh.setColorAt(mesh.count, color)
            ++mesh.count
          }
        }
      }
      for (const [key, tile] of cache) if (tile.frame !== frame) cache.delete(key)
    }
  }
}

// Bend stems around the oriented vehicle footprint, springing back as it
// passes. Changing just the local Y column also deforms the shadow caster.
function pressPlants(nearby, x, z, heading, rebuilding, clearance) {
  const c = cos(heading), s = sin(heading)
  for (const { mesh, matrix, slot } of nearby) {
    const e = matrix.elements, dx = e[12] - x, dz = e[14] - z
    const side = Math.abs(dx*c + dz*s) - 1.05
    const end = Math.abs(dx*s - dz*c) - 2.16
    const t = clamp01((max(side, end) + .17) / .87)
    const press = (1 - t*t * (3 - 2*t)) * clamp01(1 - clearance / max(.1, e[5]))
    const attr = mesh.instanceMatrix, index = slot * 16 + 4
    if (!press && attr.array[index] === 0 && attr.array[index+2] === 0 && attr.array[index+1] === Math.fround(e[5])) continue
    const lean = .51 * e[5] * press / Math.sqrt(dx*dx + dz*dz + .48)
    attr.array[index] = lean * dx
    attr.array[index+1] = e[5] * (1 - press * .971)
    attr.array[index+2] = lean * dz
    if (!rebuilding) {
      attr.addUpdateRange(index, 3)
      attr.needsUpdate = true
    }
  }
}

export async function createDesert(scene, heightAt, surfaceAt) {
  const group = new THREE.Group()
  group.name = 'Anza • desert scrub and stone'
  scene.add(group)
  const center = new THREE.Vector2()
  const FAR = 184, MID = 68, NEAR = 28
  const atlas = await new THREE.TextureLoader().loadAsync((import.meta.env?.BASE_URL ?? '/') + 'desert/scrub.png')
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 2
  const contactTexture = penumbra()
  const grain = stoneGrain()
  const leaves = radius => distanceFade(new THREE.MeshLambertMaterial({
    map: atlas, alphaTest: .27, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide
  }), center, radius, 'leaves')
  const stone = radius => distanceFade(new THREE.MeshLambertMaterial({
    vertexColors: true, map: grain
  }), center, radius, 'rock')
  const shade = (range, capacity) => batch(group, 'Ground contact ' + range,
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    distanceFade(new THREE.MeshBasicMaterial({
      map: contactTexture, color: 0x291e1a, opacity: .49, transparent: true,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
      polygonOffsetUnits: -1, fog: false, toneMapped: false
    }), center, range), capacity, false, false)

  const scrub = leaves(FAR)
  const vegetation = [
    batch(group, 'Creosote', shrub([0, 1, 1, 0]), scrub, 3500),
    batch(group, 'Silver scrub', shrub([2, 3, 2, 3]), scrub, 3500),
    batch(group, 'Dry bursage', shrub([4, 5, 4, 5]), scrub, 3500),
    batch(group, 'Dry branches', shrub([6, 6, 6]), scrub, 1800)
  ]
  const cane = distanceFade(new THREE.MeshLambertMaterial({ vertexColors: true, map: grain }), center, FAR, 'wood')
  const ocotillos = [ocotillo(1), ocotillo(2)]
  const tall = [
    batch(group, 'Ocotillo', ocotillos[0].canes, cane, 160),
    batch(group, 'Ocotillo • sparse', ocotillos[1].canes, cane, 160)
  ]
  const twig = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const spines = ocotillos.map(({ detail }) => {
    const mesh = batch(group, 'Ocotillo • spines', detail, twig, 24, false)
    mesh.userData.reach = NEAR
    return mesh
  })
  const grass = batch(group, 'Straw', shrub([7, 7, 7]), leaves(MID), 2400)
  for (const mesh of [...vegetation, ...tall, ...spines, grass]) mesh.userData.flex = true
  const midStone = stone(MID)
  const block = distanceFade(new THREE.MeshLambertMaterial({
    vertexColors: true, map: grain, bumpMap: grain, bumpScale: .004
  }), center, MID, 'rock')
  const cobble = [
    batch(group, 'Shale', rock(5, 1), block, 1400),
    batch(group, 'Sandstone', rock(21, 1), block, 1400)
  ]
  const shingle = batch(group, 'Wash cobbles', rock(44, 0), midStone, 3400)
  const chips = batch(group, 'Gravel', rock(17, 0), stone(NEAR), 3200, false)
  const farShade = shade(FAR, 7800), midShade = shade(MID, 7400)
  const pos = new THREE.Vector3(), scale = new THREE.Vector3()
  const rotation = new THREE.Quaternion(), up = new THREE.Vector3()
  function place(out, mesh, x, y, z, angle, w, h, d, color) {
    const matrix = new THREE.Matrix4().compose(pos.set(x, y, z),
      rotation.setFromAxisAngle(UP, angle), scale.set(w, h, d))
    out.push({ mesh, matrix, color })
  }
  function contact(out, mesh, x, y, z, size, dx, dz) {
    up.set(-dx, 1, -dz).normalize()
    const matrix = new THREE.Matrix4().compose(pos.set(x, y + .018, z),
      rotation.setFromUnitVectors(UP, up), scale.set(size, 1, size))
    out.push({ mesh, matrix })
  }

  // Broad wavy patches break up the distribution without drawing a visible
  // lattice. Pale, open washes carry much less vegetation than dark banks.
  function habitat(x, z, sample) {
    const pattern = sin(x*.087 + sin(z*.29)) + cos(z*.117 + x*.07) + sin((x-z)*.033)
    const shade = clamp01((213 - sample.r * .4 - sample.g * .6) / 85)
    return clamp01(.075 + .41 * shade + pattern * .116)
  }

  const plants = ring(FAR, (i, j, out) => {
    const random = randomFor(i, j, 473)
    for (let k = 0; k < 25; ++k) {
      const x = (i + ((k % 5) + random()) / 5) * TILE
      const z = (j + (floor(k / 5) + random()) / 5) * TILE
      const roll = random(), type = random(), size = random(), dir = TAU * random()
      const shape = random(), value = random()
      if (roll > .84) continue
      const surf = surfaceAt(x, z)
      const track = surf.track ?? 0
      const density = habitat(x, z, surf)
      if (track > .12 || roll > density * (1 - 6 * track)) continue
      const y = heightAt(x, z)
      const dx = (heightAt(x+.4, z) - heightAt(x-.4, z)) / .8
      const dz = (heightAt(x, z+.4) - heightAt(x, z-.4)) / .8
      const slope = dx*dx + dz*dz
      if (slope > .47 || roll > density * max(.07, 1 - slope * 2.65)) continue
      const warmth = sin(.27*x + .19*z) * .065
      const tint = new THREE.Color(1 + warmth, 1, 1 - warmth).multiplyScalar(.57 + value * .49)
      if (type < .017 && track < .02) {
        const h = 1.8 + size * 2.45, w = h * (.71 + .41 * shape)
        const form = shape > .5 ? 0 : 1
        place(out, tall[form], x, y, z, dir, w, h, w, tint)
        place(out, spines[form], x, y, z, dir, w, h, w, tint)
        contact(out, farShade, x, y, z, .51 * w, dx, dz)
      } else {
        const family = type < .3 ? 0 : type < .61 ? 1 : type < .87 ? 2 : 3
        const w = (.5 + 1.69 * size * size) * (family === 0 ? 1.15 : .88)
        const h = w * (.45 + shape * .43)
        place(out, vegetation[family], x, y, z, dir, w, h, w * (.68 + value * .39), tint)
        contact(out, farShade, x, y, z, w * 1.51, dx, dz)
      }
    }
  })

  // Reject the projected footprint as well as the center of a block. The
  // trail mask includes both shoulders and the wider asphalt road margins.
  function clearOfTrail(x, z, w) {
    const r = .83 * w + .16
    return !surfaceAt(x+r, z).track && !surfaceAt(x-r, z).track
      && !surfaceAt(x, z+r).track && !surfaceAt(x, z-r).track
  }

  const spin = new THREE.Quaternion()
  function deposit(out, x, z, w, axis, origin, random, talus) {
    const surf = surfaceAt(x, z)
    if (surf.track || !clearOfTrail(x, z, w)) return
    const y = heightAt(x, z), e = max(.19, .36 * w)
    const dx = (heightAt(x+e, z) - heightAt(x-e, z)) / (2*e)
    const dz = (heightAt(x, z+e) - heightAt(x, z-e)) / (2*e)
    if (dx*dx + dz*dz > (talus ? .78 : .145)) return
    const blocky = random() < (talus ? .71 : .26)
    const h = w * (blocky ? .57 + .41 * random() : .3 + .28 * random())
    const length = w * (.51 + .36 * random())
    const angle = axis + (random() - .5) * (talus ? 4.9 : 2.3)
    const geo = w < .26 ? shingle : cobble[blocky ? 1 : 0]
    const tint = palette[floor(random() * palette.length)].clone()
      .lerp(origin, talus ? .48 : .2).multiplyScalar(.68 + .44 * random())
    // Rest broken slabs on the local slope. The slight cross-slope tilt
    // separates overlapping ledges, while the base remains buried in sand.
    up.set(-dx + (random()-.5)*.34, 1, -dz + (random()-.5)*.34).normalize()
    rotation.setFromUnitVectors(UP, up).multiply(spin.setFromAxisAngle(UP, angle))
    const matrix = new THREE.Matrix4().compose(pos.set(x, y + h*.106, z), rotation, scale.set(w, h, length))
    out.push({ mesh: geo, matrix, color: tint })
    contact(out, midShade, x, y, z, 1.65*w, dx, dz)
  }

  // Sample in eight directions to locate uphill scarps and the nearest
  // stretch of the travel corridor. A fan runs away from a rock face. A
  // wash bar follows the curve of the channel on the other side of its lip.
  const deposits = ring(MID, (i, j, out) => {
    for (let k = 0; k < 5; ++k) {
      const random = randomFor(i, j, 2045 + k)
      const x = (i + random()) * TILE, z = (j + random()) * TILE
      const y = heightAt(x,z), talus = k < 3
      if (surfaceAt(x,z).track) continue
      let rise = 0, fall = 0, ux = 0, uz = 0
      const phase = random() * TAU
      for (let s = 0; s < 8; ++s) {
        const a = phase + s * TAU/8, u = cos(a), v = sin(a)
        const d = heightAt(x + 9*u, z + 9*v) - y
        rise = max(rise, d)
        fall = max(fall, -d)
        const weight = talus ? max(0, d)**2 : (surfaceAt(x + 6*u, z + 6*v).track ?? 0)
        ux += u * weight
        uz += v * weight
      }
      if (talus) {
        // A ridge crest or the middle of a steep plane is no collection basin.
        if (rise < 1.12 || fall > 3.2 || random() > min(1, (rise - .6) / 2.2)) continue
      } else if (ux*ux + uz*uz < .04) {
        if (fall > .69 || random() > .36) continue
        // Secondary bars on the broad wash floor follow the valley, guided
        // by its more distant banks rather than the traveled track alone.
        ux = heightAt(x+21,z) - heightAt(x-21,z)
        uz = heightAt(x,z+21) - heightAt(x,z-21)
        if (ux*ux + uz*uz < .2) continue
      }
      const axis = Math.atan2(uz, ux) + (talus ? Math.PI : Math.PI*.5)
      const u = cos(axis), v = sin(axis)
      const origin = palette[floor(random() * palette.length)]
      const length = talus ? 3.2 + random()*3.7 : 5.4 + random()*4.1
      const bend = (random()-.5) * 2.1, n = 18 + floor(16*random())
      const coarse = talus ? .54 + .66 * clamp01((rise - 1)/4) : .52
      for (let m = 0; m < n; ++m) {
        const t = m === 0 ? 0 : random()
        const along = (talus ? t : t-.5) * length
        const spread = talus ? .42 + t*1.42 : .3 + .98*sin(t*Math.PI)
        const cross = (random() + random() - 1)*spread + bend*t*(1-t)*3
        const size = m === 0 ? .84 + .16*random() : .09 + .77*random()**2.85
        const w = .077 + (coarse - .077) * size * (1 - .59*t)
        deposit(out, x + u*along - v*cross, z + v*along + u*cross, w, -axis, origin, random, talus)
      }
    }
  }, 9)

  const debris = ring(MID, (i, j, out) => {
    const random = randomFor(i, j, 953)
    for (let k = 0; k < 90; ++k) {
      const x = (i + random()) * TILE, z = (j + random()) * TILE
      const roll = random(), size = random(), dir = TAU * random()
      const shape = random(), tint = random()
      const surf = surfaceAt(x, z), track = surf.track ?? 0
      if (track > .23) continue
      const straw = roll < .52
      if (straw ? roll > habitat(x, z, surf) * .62 : roll < .917 || track > 0) continue
      const y = heightAt(x, z)
      const dx = (heightAt(x+.25, z) - y) * 4
      const dz = (heightAt(x, z+.25) - y) * 4
      if (dx*dx + dz*dz > (straw ? .29 : .83)) continue
      if (straw) {
        const w = .14 + .39 * size
        place(out, grass, x, y, z, dir, w, w * (.39 + shape * .55), w,
          new THREE.Color().setScalar(.22 + .4 * tint))
        contact(out, midShade, x, y, z, w * 1.54, dx, dz)
      } else {
        const w = .095 + .29 * size ** 4, h = w * (.43 + .45 * shape)
        const color = palette[floor(palette.length * tint)].clone().multiplyScalar(.7 + .48 * shape)
        if (!clearOfTrail(x, z, w)) continue
        place(out, w > .2 ? cobble[shape > .5 ? 1 : 0] : shingle, x, y, z, dir, w, h, w * .82, color)
        contact(out, midShade, x, y, z, w * 1.73, dx, dz)
      }
    }
  })

  const gravel = ring(NEAR, (i, j, out) => {
    const random = randomFor(i, j, 411)
    for (let k = 0; k < 57; ++k) {
      const cx = (i + random()) * TILE, cz = (j + random()) * TILE
      const count = 1 + floor(random() * 4)
      for (let m = 0; m < count; ++m) {
        const x = cx + random() * 1.2, z = cz + random() * 1.2
        const w = .031 + .126 * random() ** 2, dir = TAU * random()
        const h = w * (.33 + .51 * random())
        const tint = floor(palette.length * random())
        if (!surfaceAt(x, z).track && clearOfTrail(x, z, w)) {
          place(out, chips, x, heightAt(x, z), z, dir, w, h, w*.86, palette[tint])
        }
      }
    }
  })

  let lastX = Infinity, lastZ = Infinity
  const nearby = []
  return {
    update(x, z, heading = 0, clearance = 0) {
      center.set(x, z)
      if ((x - lastX)**2 + (z - lastZ)**2 < 16) {
        pressPlants(nearby, x, z, heading, false, clearance)
        return
      }
      lastX = x
      lastZ = z
      for (const mesh of group.children) mesh.count = 0
      nearby.length = 0
      plants.draw(x, z, nearby)
      deposits.draw(x, z, nearby)
      debris.draw(x, z, nearby)
      gravel.draw(x, z, nearby)
      pressPlants(nearby, x, z, heading, true, clearance)
      for (const mesh of group.children) {
        mesh.visible = mesh.count > 0
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
          if (!attr || !mesh.count) continue
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, attr.itemSize * mesh.count)
          attr.needsUpdate = true
        }
      }
    },
    invalidate() {
      plants.clear()
      deposits.clear()
      debris.clear()
      gravel.clear()
      lastX = Infinity
    },
    dispose() {
      group.removeFromParent()
      const materials = new Set()
      for (const mesh of group.children) {
        mesh.geometry.dispose()
        materials.add(mesh.material)
        mesh.dispose()
      }
      for (const material of materials) material.dispose()
      atlas.dispose()
      contactTexture.dispose()
      grain.dispose()
    }
  }
}
