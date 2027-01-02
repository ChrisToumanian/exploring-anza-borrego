import * as THREE from 'three'
import { randomFor, shrub, ocotillo, stoneGrain } from './flora.js'
import { ledgeHeight } from './ledge-height.js'
import { clast, clastBlend } from './clasts.js'
import routes from './dirt-paths.js'
import {roadClearance} from './road-clearance.js'
import {habitat,woodland} from './uplands.js'

const TILE = 16
const UP = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2
const { sin, cos, floor, max, min } = Math
const clamp01 = x => max(0, min(1, x))
const ramp = (lo,hi,x) => THREE.MathUtils.smoothstep(x,lo,hi)

// Desert scrub occurs in mixed stands separated by bare ground. Rotate
// the 9 m stand pattern away from both the ortho pixels and scatter tiles.
function stand(x,z) {
  const a=(x+2*z)*.05, b=(z-2*x)*.05
  const i=floor(a), j=floor(b), u=ramp(0,1,a-i), v=ramp(0,1,b-j)
  const top=(1-u)*randomFor(i,j,4283)()+u*randomFor(i+1,j,4283)()
  const bottom=(1-u)*randomFor(i,j+1,4283)()+u*randomFor(i+1,j+1,4283)()
  return (1-v)*top+v*bottom
}

const lightness = s => .4*(s.r ?? 188)+.6*(s.g ?? 168)

// Rounded, dry wash fragments pick up a pale dust coat. Darker rocky
// shoulders retain a stronger varnish. Keep the source rock's variation.
function gravelTone(x,z,surf,color) {
  const dark=ramp(0,60,207-lightness(surf))
  const rust=ramp(24,48,(surf.r ?? 188)-(surf.b ?? 140))
  color.r*=1.02-.24*dark
  color.g*=1.03-.26*dark-.06*rust
  color.b*=1.08-.31*dark-.14*rust
  return rockTone(x,z,color)
}

// The 4 m ortho resolves many of the islands of scrub along wash banks.
// Compare to the eight surrounding pixels so a whole dark slope doesn't
// read as dense brush. The one-pixel apron crosses 16 m tile boundaries.
function scrubCover(i,j,surfaceAt) {
  const x0=i*TILE, z0=j*TILE, n=TILE/4+2
  const light=new Float32Array(n*n), pixel={}
  for(let b=0;b<n;b++)for(let a=0;a<n;a++){
    light[a+b*n]=lightness(surfaceAt(x0+4*a-2,z0+4*b-2,pixel))
  }
  return (x,z) => {
    const k=1+floor((x-x0)/4)+n*(1+floor((z-z0)/4))
    const neighbours=light[k-n-1]+light[k-n]+light[k-n+1]+light[k-1]
      +light[k+1]+light[k+n-1]+light[k+n]+light[k+n+1]
    const contrast=.125*neighbours-light[k]
    const island=ramp(1.5,14,contrast), clear=ramp(1.5,10,-contrast)
    const shade=clamp01((216-light[k])/87)
    const patch=stand(x,z)
    const density=(.047+.35*shade)*(.08+1.76*patch)+.47*island
    return {density:min(.82,density*(1-.88*clear)), patch, shade, island}
  }
}

// Keep the windward face clear while allowing scattered gravel near the
// margins. Use each candidate's existing seed so adjacent tiles stay put.
function buried(surf,seed,amount=1) {
  return surf.dune>0 && seed<amount*ramp(.14,.72,surf.dune)
}

// The raised bar to the right of the driving line in DSC_3918, traced
// by intersecting the foreground camera rays with the half-metre grid.
export function towerApron(x,z) {
  const dx=x-32606.4, dz=z+1404.8
  const a=-.59*dx-.81*dz, r=.81*dx-.59*dz
  if (a < -14 || a > 26 || r < 1.8 || r > 14) return 0
  const bend=.46*sin(.42*a)+.28*cos(.85*a-.63*r)
  const bar=ramp(-12,-5,a)*(1-ramp(16,26,a))*ramp(2.55,3.65,r+bend)
    *(1-ramp(6.4,9.8,r-.85*sin(.41*a)))
  const wing=.54*ramp(-14,-8,a)*(1-ramp(4,11,a))*ramp(5,7.6,r)
    *(1-ramp(10,13,r+.8*sin(.6*a)))
  return max(bar,wing)*ramp(3.3,5.2,Math.hypot(x-32601,z+1427.5))
}

// Alluvium includes light fragments carried in from upstream, interspersed
// with darker minerals and the warmer broken rock from the adjacent wall.
const alluvium=[0xbab4ae,0xbfbab2,0xc3b9ae,0x968a82,0xb6a28e,0xcac5be,0x796c65,0xaaa7a6]
  .map(hex=>new THREE.Color(hex))

// Sample by metres along Fish Creek, independent of the OSM point spacing.
// Index just the heads of short, alternating bars in the high-res gorge.
function washBars(){
  const bars=new Map()
  const points=routes.find(route=>route.name==='Fish Creek Wash').points
  let station=0
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i]
    const length=Math.hypot(bx-ax,bz-az)
    for(;station<length;station+=8){
      const u=(bx-ax)/length,v=(bz-az)/length
      const x=ax+station*u,z=az+station*v
      if(x<31872||x>33408||z< -4608||z>0)continue
      if(Math.hypot(x-32606.4,z+1404.8)<36)continue
      const key=floor(x/TILE)+65536*floor(z/TILE)
      if(!bars.has(key))bars.set(key,[])
      bars.get(key).push({x,z,u,v})
    }
    station-=length
  }
  return bars
}
const bars=washBars()
// Pale broken faces, weathered grey bedding and a few darker inclusions.
const palette = [0x9e9189, 0xada199, 0xab907e, 0x877d7e, 0xc3b4a6, 0xb09b8b, 0x847671, 0x736967]
  .map(hex => new THREE.Color(hex))

// The iron-stained walls by Elephant Trees shed warmer, darker fragments
// than the buff beds south of the bend. Water-worn gravel mixes rock from
// farther upstream. Interpolate in scene metres and linear light.
function rockTone(x, z, color, talus = false) {
  const edge = min(x - 31872, 33600 - x, z + 3680, -1620 - z)
  const iron = THREE.MathUtils.smoothstep(edge, 0, 380) * (talus ? 1 : .64)
  const pale = THREE.MathUtils.smoothstep(min(x-31900, 33400-x, z+1930, -540-z), 0, 330)
  const ash = color.r*.28 + color.g*.50 + color.b*.22
  color.r += pale*(1.13*ash-color.r)*.64
  color.g += pale*(1.07*ash-color.g)*.64
  color.b += pale*(1.04*ash-color.b)*.64
  color.r *= talus ? .60 : .75
  color.g *= (talus ? .55 : .72) * (1 - .29*iron)
  color.b *= (talus ? .51 : .69) * (1 - .41*iron)
  return color
}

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

// The cards represent many small leaves and twigs. Split a softened
// cosine between diffuse reflection and warmer transmission, keeping
// approximately the same total response as Lambert over all directions.
// Three still supplies each lamp's cone, distance falloff and shadows.
const branchLighting = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  /float dotNL[^;]*;\s*vec3 irradiance[^;]*;/, `
    float incidence = dot(geometryNormal, directLight.direction);
    float spread = sqrt(incidence * incidence + .0441);
    float front = .5 * (spread + incidence);
    float back = .5 * (spread - incidence);
    vec3 irradiance = directLight.color * (.74 * front + vec3(.16,.14,.096) * back);
  `)

// Keep normal mapping, shadow receiving, tone mapping and fog in Three's
// standard pipeline. Small props shrink into their roots at the LOD boundary.
function distanceFade(material, center, radius, surface = '') {
  const range=material.userData.range={value:radius,full:radius}
  material.customProgramCacheKey = () => 'desert-fade-' + surface
  material.onBeforeCompile = shader => {
    shader.uniforms.uCenter = { value: center }
    shader.uniforms.uRange = range
    shader.vertexShader = 'uniform vec2 uCenter; uniform float uRange;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float d = length(instanceMatrix[3].xz - uCenter);
        transformed *= 1.0 - smoothstep(uRange * 0.69, uRange, d);
      `)
    if (surface === 'rock') {
      // The same position blend runs in the shadow pass. Use the stable
      // world pivot, never the instance index, since tiles stream in and out.
      shader.vertexShader = 'attribute vec3 otherPosition, otherNormal;\n' + shader.vertexShader
        .replace('#include <uv_vertex>', `
          #include <uv_vertex>
          vec2 cell = mod(instanceMatrix[3].xz,127.);
          vec2 fleck = fract(mat2(.857,.333,.371,-.813)*cell);
          float form = smoothstep(.07,.93,fleck.x);
          #ifdef USE_MAP
            vMapUv += fleck;
          #endif
          #ifdef USE_BUMPMAP
            vBumpMapUv += fleck;
          #endif
        `)
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          objectNormal = normalize(mix(objectNormal,otherNormal,form));
        `)
        .replace('#include <begin_vertex>', `
          #include <begin_vertex>
          transformed = mix(transformed,otherPosition,form);
        `)
    }
    if (surface === 'leaves') {
      // One linear field for the whole crown. Normalize after interpolation
      // so intersecting cards agree at the same point, from either side.
      shader.vertexShader = shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          objectNormal = vec3(position.x, .23 + .38 * position.y, position.z);
        `)
        .replace('#include <normal_vertex>', 'vNormal = transformedNormal;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <lights_lambert_pars_fragment>', branchLighting)
        .replace('#include <normal_fragment_begin>', `
          #include <normal_fragment_begin>
          normal *= faceDirection;
        `)
        // Center the multisample transition on the existing atlas cutoff
        // so fine twigs stay visible when their projected width shrinks.
        .replace('#include <alphatest_fragment>', `
          float edge = clamp(.5 * fwidth(diffuseColor.a), .024, .22);
          diffuseColor.a = smoothstep(alphaTest - edge, alphaTest + edge, diffuseColor.a);
          if (diffuseColor.a == 0.) discard;
        `)
    }
    if (surface && !material.isMeshDepthMaterial) {
      // The terrain already uses hemisphere lighting in place of HDR sky
      // irradiance. Preserve a little blue fill on exposed outer branches.
      const leaves = surface === 'leaves'
      const varyings = 'varying vec4 vHorizon;\n' + (leaves ? 'varying vec3 vCrown;\n' : '')
      shader.vertexShader = 'attribute vec4 bankHorizon;\n' + varyings + shader.vertexShader
        .replace('#include <color_vertex>', `
          #include <color_vertex>
          vHorizon = bankHorizon;
          ${leaves ? 'vCrown = position;' : ''}
        `)
      shader.fragmentShader = varyings + shader.fragmentShader
        .replace('#include <lights_fragment_maps>', `
          #include <lights_fragment_maps>
          float covered = dot(vHorizon, vec4(1.));
          iblIrradiance *= max(0., .58 - .38 * covered);
        `)
        .replace('#include <aomap_fragment>', `
          #include <aomap_fragment>
          vec3 worldN = inverseTransformDirection(normal, viewMatrix);
          vec2 bank = vHorizon.xz - vHorizon.yw;
          float openness = 1. - min(.46, .16 * covered + .11 * dot(bank, worldN.xz));
          ${leaves ? 'openness *= .67 + .33 * smoothstep(.01, .87, vCrown.y + .72 * length(vCrown.xz));' : ''}
          reflectedLight.indirectDiffuse *= openness;
          diffuseColor.rgb *= openness;
        `)
        .replace('#include <opaque_fragment>', `
          float bounce = max(0., dot(worldN, normalize(vec3(-.63, .54, .54))));
          outgoingLight += diffuseColor.rgb * (vec3(.15,.152,.171) + vec3(.152,.103,.059) * bounce);
          #include <opaque_fragment>
        `)
    }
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
    geo.setAttribute('bankHorizon', new THREE.InstancedBufferAttribute(
      new Uint8Array(capacity * 4), 4, true).setUsage(THREE.DynamicDrawUsage))
  }
  mesh.count = 0
  group.add(mesh)
  return mesh
}

// Match relief.glsl's 8 m horizon. Cache the sine of each uphill angle
// in one byte, retaining the direction of shelter for each leaf and facet.
function horizon(rise) {
  return rise <= 0 ? 0 : Math.round(255 * rise / Math.sqrt(64 + rise*rise))
}
function skylines(entries, heightAt) {
  const sky = new Uint8Array(entries.length * 4)
  for (let i = 0; i < entries.length; ++i) {
    if (!entries[i].color) continue
    const e = entries[i].matrix.elements
    const x = e[12], z = e[14], y = e[13] + .36 * e[5]
    sky[4*i]   = horizon(heightAt(x+8,z)-y)
    sky[4*i+1] = horizon(heightAt(x-8,z)-y)
    sky[4*i+2] = horizon(heightAt(x,z+8)-y)
    sky[4*i+3] = horizon(heightAt(x,z-8)-y)
  }
  return sky
}

// Cache transforms by world tile, so reversing course reproduces every rock.
// Only a new border of tiles needs ground samples as the Jeep moves.
function ring(heightAt, radius, generate, spill = 0) {
  const cache = new Map()
  let frame = 0
  return {
    clear() { cache.clear() },
    draw(x, z, nearby, scale=1) {
      const reach = radius*scale + 5
      const nx = Math.ceil((reach + spill) / TILE) + 1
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
            tile = { entries, sky: skylines(entries, heightAt) }
            cache.set(key, tile)
          }
          tile.frame = frame
          for (let n = 0; n < tile.entries.length; ++n) {
            const { mesh, matrix, color } = tile.entries[n]
            const e = matrix.elements
            const distance2 = (e[12] - x) ** 2 + (e[14] - z) ** 2
            const limit=Math.min(mesh.userData.reach ?? reach,mesh.material.userData.range.value+5)
            if (distance2 > limit ** 2) continue
            if (mesh.count >= mesh.instanceMatrix.count) continue
            if (distance2 < 81 && mesh.userData.flex) nearby.push({ mesh, matrix, slot: mesh.count })
            mesh.setMatrixAt(mesh.count, matrix)
            if (color) {
              mesh.setColorAt(mesh.count, color)
              const sky = mesh.geometry.attributes.bankHorizon.array
              for (let k = 0; k < 4; ++k) sky[4*mesh.count+k] = tile.sky[4*n+k]
            }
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

// Enclose both immutable endpoints of the weathered clast blend. Projection
// of this box through an instance matrix also encloses its rotated variants.
const stoneExtents=new WeakMap()
function extents(geometry){
  if(stoneExtents.has(geometry))return stoneExtents.get(geometry)
  const radii=[0,0,0]
  for(const attr of [geometry.attributes.position,geometry.attributes.otherPosition]){
    for(let i=0;i<attr.array.length;i++)radii[i%3]=max(radii[i%3],Math.abs(attr.array[i]))
  }
  stoneExtents.set(geometry,radii)
  return radii
}

// Only project the individual clasts reached by a tyre or camera probe.
// Dense scree can contain hundreds of rocks inside the 23 m support disk.
// Rebuilding every triangle each time the vehicle moved 4 m caused stalls.
export function nearbyStones(meshes,x,z) {
  const cells=new Map()
  const key=(i,j)=>i+65536*j
  for(const mesh of meshes){
    if(!mesh.count)continue
    const a=mesh.instanceMatrix.array,[rx,ry,rz]=extents(mesh.geometry)
    for(let i=0;i<mesh.count;i++){
      const k=i*16,X=a[k+12],Z=a[k+14]
      if((X-x)**2+(Z-z)**2>23**2)continue
      // Include Float32 rounding in the final vehicle-relative vertices.
      const w=rx*Math.abs(a[k])+ry*Math.abs(a[k+4])+rz*Math.abs(a[k+8])+.0001
      const h=rx*Math.abs(a[k+2])+ry*Math.abs(a[k+6])+rz*Math.abs(a[k+10])+.0001
      const stone={X,Z,w,h,attributes:mesh.geometry.attributes,matrix:new THREE.Matrix4().fromArray(a,k)}
      for(let j=floor((Z-h)/2);j<=floor((Z+h)/2);j++){
        for(let i=floor((X-w)/2);i<=floor((X+w)/2);i++){
          const bin=key(i,j)
          if(!cells.has(bin))cells.set(bin,[])
          cells.get(bin).push(stone)
        }
      }
    }
  }
  const p=new THREE.Vector3(),q=new THREE.Vector3()
  function project({X,Z,attributes,matrix}){
    const {position,otherPosition}=attributes,f=clastBlend(X,Z)
    const points=new Float32Array(3*position.count)
    for(let k=0;k<position.count;k++){
      p.fromBufferAttribute(position,k).lerp(q.fromBufferAttribute(otherPosition,k),f).applyMatrix4(matrix)
      points[3*k]=p.x-x
      points[3*k+1]=p.y
      points[3*k+2]=p.z-z
    }
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.BufferAttribute(points,3))
    return ledgeHeight({geo,x,z})
  }
  return (u,v)=>{
    const nearby=cells.get(key(floor(u/2),floor(v/2)))
    if(!nearby)return -Infinity
    let high=-Infinity
    for(const stone of nearby){
      if(Math.abs(u-stone.X)>stone.w||Math.abs(v-stone.Z)>stone.h)continue
      stone.height??=project(stone)
      high=max(high,stone.height(u,v))
    }
    return high
  }
}

export async function createDesert(scene, heightAt, surfaceAt, soilAt = () => 0, screeAt, slabAt, exclude) {
  const group = new THREE.Group()
  group.name = 'Anza • desert scrub and stone'
  scene.add(group)
  const center = new THREE.Vector2()
  const FAR = 184, MID = 68, NEAR = 28
  const blocked=roadClearance()
  const atlas = await new THREE.TextureLoader().loadAsync((import.meta.env?.BASE_URL ?? '/') + 'desert/scrub.png')
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 2
  const contactTexture = penumbra()
  const grain = stoneGrain()
  const leaves = radius => distanceFade(new THREE.MeshLambertMaterial({
    map: atlas, alphaTest: .27, alphaToCoverage: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide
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
  const wood=woodland()
  const canopy=batch(group,'Juniper and oak crowns',wood.canopy,scrub,540)
  const trunks=batch(group,'Upland forks',wood.trunk,cane,540)
  const ocotillos = [ocotillo(1), ocotillo(2)]
  const tall = [
    batch(group, 'Ocotillo', ocotillos[0].canes, cane, 160),
    batch(group, 'Ocotillo • sparse', ocotillos[1].canes, cane, 160)
  ]
  const twig = distanceFade(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), center, FAR, 'wood')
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
    batch(group, 'Shale', clast(12,4,5,true), block, 1400),
    batch(group, 'Sandstone', clast(12,4,21), block, 1400)
  ]
  const shingle = batch(group, 'Wash cobbles', clast(6,2,44), midStone, 3400)
  const chips = batch(group, 'Gravel', clast(5,2,17), stone(NEAR), 3200, false)
  const rockDepth = distanceFade(new THREE.MeshDepthMaterial(), center, MID, 'rock')
  for (const mesh of [...cobble, shingle]) mesh.customDepthMaterial = rockDepth
  chips.userData.reach = NEAR + 5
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
    const matrix = new THREE.Matrix4().compose(pos.set(x, y + .006, z),
      rotation.setFromUnitVectors(UP, up), scale.set(size, 1, size))
    out.push({ mesh, matrix })
  }

  // A central difference alone can mistake the top of a narrow ridge for a
  // level shelf. Also test the largest step from the centre to any corner
  // of this cross. Work in the same ground plane as the driving surface.
  function footing(x, z, e, limit) {
    const y = heightAt(x,z)
    const a = heightAt(x+e,z)-y, b = heightAt(x-e,z)-y
    if (max(Math.abs(a), Math.abs(b)) > e * limit) return
    const c = heightAt(x,z+e)-y, d = heightAt(x,z-e)-y
    if (max(Math.abs(c), Math.abs(d)) > e * limit) return
    const dx = (a-b)/(2*e), dz = (c-d)/(2*e)
    const slope = dx*dx + dz*dz
    if (slope > limit*limit) return
    return { y, dx, dz, slope, bend: max(Math.abs(a+b), Math.abs(c+d)) * .5,
      curve: (a+b+c+d) / (4*e*e) }
  }

  const plants = ring(heightAt, FAR, (i, j, out) => {
    const random = randomFor(i, j, 473)
    const cover = scrubCover(i,j,surfaceAt)
    for (let k = 0; k < 25; ++k) {
      const x = (i + ((k % 5) + random()) / 5) * TILE
      const z = (j + (floor(k / 5) + random()) / 5) * TILE
      const roll = random(), type = random(), size = random(), dir = TAU * random()
      const shape = random(), value = random()
      if (roll > .82) continue
      // Dither the cover boundary over a pixel width. The same random
      // sequence still drives low-desert stands on both sides of a tile.
      let kind=habitat(x+32*(shape-.5),z+32*(value-.5))
      const { density:baseDensity, patch, shade, island } = cover(x,z)
      let density=kind?min(.82,baseDensity+.12+.23*patch):baseDensity
      if (roll > density) continue
      const surf = surfaceAt(x, z)
      if (exclude?.(x,z) || surf.playa > shape || buried(surf,shape,.94)) continue
      const track = surf.track ?? 0
      if (track > .12 || roll > density * (1 - 6 * track)) continue
      const soil = footing(x,z,.45 + .38*size,kind?1.03:.67)
      if (!soil) continue
      const { y, dx, dz } = soil
      // A mixed pinyon/juniper polygon can span both a wooded hollow and
      // open, stony ridges. Thin the lower fringe, especially convex crests.
      // Reuse the footing samples and keep the scatter sequence unchanged.
      if(kind===2){
        const shelter=ramp(-.09,.05,soil.curve)*(.35+.65*shade)
        const stand=ramp(1080,1410,y+165*shelter)
        if(shape>stand){
          kind=0
          density=baseDensity
          if(soil.slope>.67*.67 || roll>density*(1-6*track))continue
        }
      }
      if (roll > density * max(.07,1-soil.slope*(kind ? .97 : 2.65))) continue
      // Canes favour well-drained shoulders. Low silver scrub and straw
      // extend into the pale, drier margins of the same stand.
      const exposed = ramp(.016,.17,soil.slope)
      const vigour = clamp01(.42*shade+.51*island+.4*patch-.32*exposed)
      const warmth = .12-.23*vigour
      const tint = new THREE.Color(1 + warmth, 1, 1 - warmth).multiplyScalar(.64 + value * .44)
      if(kind>=2 && type < (kind===2?.12:.18)*(.55+.45*island) && track<.01){
        const h=(kind===2?3.8:6.2)*(.52+.64*size),w=h*(.73+.55*shape)
        if(blocked(x,z,.64*w)||!clearOfTrail(x,z,.72*w))continue
        tint.multiply(new THREE.Color(kind===4 ? .65 : .59,kind===4 ? .83 : .60,.56))
        place(out,canopy,x,y,z,dir,w,h,w*.92,tint)
        place(out,trunks,x,y,z,dir,w,h,w*.92,new THREE.Color(1,1,1))
        contact(out,farShade,x,y,z,w*1.5,dx,dz)
      } else if (!kind && type < .009+.01*shade+.011*exposed && track < .02 && !(surf.dune > .4)) {
        const h = 1.8 + size * 2.45, w = h * (.71 + .41 * shape)
        if(blocked(x,z,.55*w))continue
        const form = shape > .5 ? 0 : 1
        place(out, tall[form], x, y, z, dir, w, h, w, tint)
        place(out, spines[form], x, y, z, dir, w, h, w, tint)
        contact(out, farShade, x, y, z, .51 * w, dx, dz)
      } else {
        if(kind)tint.multiply(new THREE.Color(.81,.81,.70))
        const family = type < (kind?.58:.09+.39*vigour) ? 0 : type < .45+.28*vigour ? 1
          : type < .81+.12*vigour ? 2 : 3
        const w = (.5 + 1.69*size*size) * (family === 0 ? 1.15 : .93) * (.89+.25*vigour) * (kind?1.38:1)
        if(blocked(x,z,.69*w))continue
        const h = w * (.41 + shape*.42 + (family===0 ? .11 : family===3 ? -.07 : 0)) * (1-.15*exposed)
        place(out, vegetation[family], x, y, z, dir, w, h, w * (.68 + value * .39), tint)
        // A tangent can disappear into a hollow around the stem. Estimate
        // the rise at the half-opacity radius of this patch using the same
        // four footing samples. Keep even a large shrub within 15 mm.
        const footprint = w * 1.51
        const lift = min(.009, max(0, soil.curve) * (.235 * footprint) ** 2)
        contact(out, farShade, x, y + lift, z, footprint, dx, dz)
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
  function deposit(out, x, z, w, axis, origin, random, wall = 0, settled, river = false) {
    const talus = wall > 0
    const surface=surfaceAt(x,z)
    if (surface.track || surface.playa>.25 || surface.dune>.48 || exclude?.(x,z) || blocked(x,z,w*.86)) return
    const bed = footing(x,z,max(.21,.61*w),talus ? .76 : river ? .51 : .38)
    if (!bed || !clearOfTrail(x,z,w)) return
    const { y, dx, dz, slope, bend } = bed
    // Smaller fragments can collect on a steeper apron than large slabs.
    if (talus && random() < THREE.MathUtils.smoothstep(slope,.09,.58-.17*w)) return
    // Keep large debris tight to the wall. As the fan spreads onto the
    // level wash floor its exposed fragments grade down to small cobbles.
    if (talus && w > .28) {
      const back = .55 + .32*w + .5*(1-THREE.MathUtils.smoothstep(wall,2,5))
      const rise = heightAt(x-sin(axis)*back,z-cos(axis)*back) - y
      w = .26 + (w-.26) * THREE.MathUtils.smoothstep(rise,.22,.71)
    }
    // Overlapping fans can reach the same shelf. Leave the exposed core
    // of each solid block intact, filling the intervening gaps with chips.
    if (settled) {
      for (const b of settled) {
        const d2 = (x-b.x)**2 + (z-b.z)**2
        if (d2 < (.33*b.w + .36*w)**2) {
          w = (Math.sqrt(d2) - .33*b.w)/.36
          if (w < .036) return
        }
      }
      if (w > .25) settled.push({ x,z,w })
    }
    const blocky = random() < (talus ? .56 : river ? .43 : .26)
    const h = w * (river ? .27 + .48 * random() : blocky ? .61 + .37 * random() : .34 + .28 * random())
    const length = w * (river ? .39 + .61 * random() : .43 + .49 * random())
    const angle = axis + (random() - .5) * (river ? TAU : talus ? 3.7 : 2.3)
    const geo = w < .092 ? chips : w < (river ? .36 : .32) ? shingle : cobble[blocky ? 1 : 0]
    const colors = river ? alluvium : palette
    const tint = colors[floor(random() * colors.length)].clone()
      .lerp(origin, talus ? .52 : .2).multiplyScalar(.79 + .36 * random())
    // Fade toward a point inside the ground. A raised pivot left the last
    // few centimetres of a shrinking stone suspended above its shadow.
    const seat = y - min(.14*h,.003 + .21*bend)
    up.set(-dx + (random()-.5)*.34, 1, -dz + (random()-.5)*.34).normalize()
    rotation.setFromUnitVectors(UP, up).multiply(spin.setFromAxisAngle(UP, angle))
    const matrix = new THREE.Matrix4().compose(pos.set(x,seat,z), rotation, scale.set(w,h,length))
    out.push({ mesh: geo, matrix, color: river ? tint.multiplyScalar(.84) : rockTone(x,z,tint,talus) })
    if (river ? geo!==chips : w>.115) contact(out,midShade,x,y,z,(river ? 1.86 : 1.49)*w,dx,dz)
  }

  // A short crescent of gravel, with the largest pieces toward its head.
  // Reject shelves above the route, loose sand and the entire trail margin.
  function washBar(out,{x,z,u,v}){
    const random=randomFor(floor(x*4),floor(z*4),8163)
    if(random()>.62||!surfaceAt(x,z).track)return
    const y=heightAt(x,z),sign=random()<.5?-1:1
    const offset=4.9+random()*1.33, length=4.1+random()*4.2
    const axis=Math.atan2(-v,u)
    const parent=alluvium[floor(random()*alluvium.length)]
    const count=17+floor(42*random())
    for(let k=0;k<count;k++){
      const t=random(), along=length*(t-.5)
      const across=sign*(offset+sin(t*Math.PI)*.44+(random()+random()-1)*1.42)
      const px=x+u*along-v*across, pz=z+v*along+u*across
      const w=.054+(.3-.13*t)*random()**1.8
      if(Math.abs(heightAt(px,pz)-y)>1.05 || random()<soilAt(px,pz))continue
      deposit(out,px,pz,w,axis,parent,random,0,null,true)
    }
  }

  // A jittered footprint bounds the density in the photographed apron.
  // Strong, narrow pulses leave seams of bare silt between coarse lobes.
  function towerBar(i,j,out){
    if(Math.abs((i+.5)*TILE-32606.4)>34 || Math.abs((j+.5)*TILE+1404.8)>39)return
    const random=randomFor(i,j,72639), n=54
    for(let k=0;k<n*n;k++){
      const x=(i+(k%n+.05+.9*random())/n)*TILE
      const z=(j+(floor(k/n)+.05+.9*random())/n)*TILE
      let mass=towerApron(x,z)
        // Follow the actual buried outline around both slabs. Pebbles
        // lodge in pockets at the base even on the unphotographed side.
      const sx=x-32601,sz=z+1427.5
      let fringe=0
        if(slabAt&&sx> -8.4&&sx<4&&sz> -5&&sz<7){
          const y=heightAt(x,z)
          if(slabAt(x,z)>y+.025)continue
          for(let a=0;a<8;a++){
            const u=cos(a*TAU/8),v=sin(a*TAU/8)
            const near=slabAt(x+.47*u,z+.47*v)
            const far=slabAt(x+1.11*u,z+1.11*v)
            fringe=max(fringe,ramp(.02,.27,near-y),.63*ramp(.055,.59,far-y))
          }
          mass=max(mass,fringe)
      }
      if(!mass)continue
      const dx=x-32606.4, dz=z+1404.8
      const streak=.70+.23*sin(1.69*dx-1.88*dz+.68*sin(dx))+.20*sin(2.6*dx+.32*dz)
      if(random()>mass*streak || random()<soilAt(x,z))continue
        const w=(.075+.245*random()**1.14+(random()<.035 ? .24*random() : 0))*(1+.12*fringe)
      const parent=alluvium[streak>.74?0:3]
      deposit(out,x,z,w,-.62,parent,random,0,null,true)
    }
  }

  // Cross a wall on irregular transects in both horizontal directions.
  // Find where the wash floor first turns up, then use the local uphill
  // direction to orient a fan. This also catches very narrow wash margins.
  function apron(out, x, z, u, v, random, settled) {
    const y0 = heightAt(x,z), rise = heightAt(x+4*u,z+4*v) - y0
    if (Math.abs(rise) < 1.9) return
    if (rise < 0) {
      x += 4*u
      z += 4*v
      u = -u
      v = -v
    }
    const floorY = y0 + min(0,rise)
    const fall = floorY - heightAt(x-1.5*u,z-1.5*v)
    if (Math.abs(fall) > .64 || Math.abs(rise) - fall*2.67 < 1.7) return
    let low = 0, high = 4
    for (let k = 0; k < 5; k++) {
      const t = (low+high)*.5
      if (heightAt(x+u*t,z+v*t) > floorY + .23 + .48*t*fall) high = t
      else low = t
    }
    x += low*u
    z += low*v
    const dx = heightAt(x-1.35,z)-heightAt(x+1.35,z)
    const dz = heightAt(x,z-1.35)-heightAt(x,z+1.35)
    const wall = Math.hypot(dx,dz)
    if (wall < 1.15) return
    u = dx/wall
    v = dz/wall
    const descent = heightAt(x,z)-heightAt(x+3*u,z+3*v)
    if (descent > 1.32 || descent < -.64) return

    // The largest blocks stop near the source bed. Along the wash, a few
    // long piles alternate with scattered fines and bare sweeps of sand.
    const relief = clamp01((wall-1.15)/5)
    const patch = clamp01(.55+.25*sin(x*.36+z*.21)+.22*cos(z*.41-x*.29)+.22*sin(.83*x-.47*z))
    const mass = (.42+.58*relief)*(.24+.76*patch)
    if (random() > .42+.77*mass) return
    const origin = palette[floor(random()*6)]
    const axis = Math.atan2(u,v)
    const span = 1.35+1.52*random()
    const reach = .88+mass*(.85+1.8*random())
    const coarse = .37+.80*mass
    // Gravel runs down in narrow streaks between the larger blocks.
    // Start two tongues at the wall, spreading and grading them into fines.
    const a = (random()-.5)*span, b = a + (random()-.5)*1.4*span
    const skew = (random()-.5)*1.17
    const n = 12 + floor(41*mass)
    for (let k = 0; k < n; ++k) {
      const t = k ? random() : 0
      const w = k ? .037 + coarse*.74*random()**3.7*(1-.66*t) : coarse*(.78+.2*random())
      const along = (k%3 ? a : b) + skew*t + (random()+random()-1)*span*(.34+.42*t)
      const away = .19 + .50*w + t*t*reach + random()*.32
      deposit(out,x+u*away-v*along,z+v*away+u*along,w,axis,origin,random,wall,settled)
    }
  }

  const deposits = ring(heightAt, MID, (i, j, out) => {
    const settled = []
    for (let k = 0; k < 16; ++k) {
      const random = randomFor(i,j,6149+k)
      const x = i*TILE + 4*(k%4+random())
      const z = j*TILE + 4*(floor(k/4)+random())
      apron(out,x,z,1,0,random,settled)
      apron(out,x,z,0,1,random,settled)
    }
    // Lower, water-sorted bars parallel to the driving line.
    for (let k = 0; k < 2; ++k) {
      const random = randomFor(i,j,2048+k)
      const x = (i + random()) * TILE, z = (j + random()) * TILE
      if (surfaceAt(x,z).track) continue
      let ux = 0, uz = 0
      const phase = random() * TAU
      for (let s = 0; s < 8; ++s) {
        const a = phase + s * TAU/8, u = cos(a), v = sin(a)
        const weight = surfaceAt(x+6*u,z+6*v).track ?? 0
        ux += u * weight
        uz += v * weight
      }
      if (ux*ux + uz*uz < .04) {
        if (random() > .36 || !footing(x,z,4,.15)) continue
        ux = heightAt(x+21,z) - heightAt(x-21,z)
        uz = heightAt(x,z+21) - heightAt(x,z-21)
        if (ux*ux + uz*uz < .2) continue
      }
      const axis = Math.atan2(uz,ux) + Math.PI*.5
      const u = cos(axis), v = sin(axis)
      const origin = palette[floor(random() * palette.length)]
      const length = 5.4 + random()*4.1
      const bend = (random()-.5) * 2.1, n = 18 + floor(16*random())
      for (let m = 0; m < n; ++m) {
        const t = random(), along = (t-.5)*length
        const cross = (random()+random()-1)*(.3+.98*sin(t*Math.PI)) + bend*t*(1-t)*3
        const w = .088 + .30*random()**3*(1-.56*t)
        deposit(out,x+u*along-v*cross,z+v*along+u*cross,w,-axis,origin,random)
      }
    }
    const reaches=bars.get(i+65536*j)
    if(reaches)for(const reach of reaches)washBar(out,reach)
    towerBar(i,j,out)
  }, 9)

  const debris = ring(heightAt, MID, (i, j, out) => {
    const random = randomFor(i, j, 953)
    const cover = scrubCover(i,j,surfaceAt)
    for (let k = 0; k < 90; ++k) {
      const x = (i + random()) * TILE, z = (j + random()) * TILE
      const roll = random(), size = random(), dir = TAU * random()
      const shape = random(), tint = random()
      const straw = roll < .52
      if (straw ? roll > cover(x,z).density*.62 : roll < .917) continue
      const surf = surfaceAt(x, z), track = surf.track ?? 0
      if (track > 0 || exclude?.(x,z) || surf.playa > tint || buried(surf,tint,.985)) continue
      if(blocked(x,z,.36))continue
      const bed = footing(x, z, straw ? .36 : .23, straw ? .53 : .65)
      if (!bed) continue
      const { y, dx, dz } = bed
      if (straw) {
        const w = .14 + .39 * size
        place(out, grass, x, y, z, dir, w, w * (.39 + shape * .55), w*(.64+.43*shape),
          new THREE.Color().setScalar(.31 + .44 * tint))
        contact(out, midShade, x, y, z, w * 1.54, dx, dz)
      } else {
        const w = .09 + .215 * size ** 4, h = w * (.43 + .45 * shape)
        const color = palette[floor(palette.length * tint)].clone().multiplyScalar(.7 + .48 * shape)
        if (!clearOfTrail(x, z, w)) continue
        const seat = y - min(.14*h, .002 + .21*bed.bend)
        place(out, w > .25 ? cobble[shape > .5 ? 1 : 0] : shingle, x, seat, z, dir, w, h, w * .82, gravelTone(x,z,surf,color))
        contact(out, midShade, x, y, z, w * 1.73, dx, dz)
      }
    }
  })

  const gravel = ring(heightAt, NEAR, (i, j, out) => {
    const random = randomFor(i, j, 411)
    const keep = randomFor(i, j, 413)
    for (let k = 0; k < 29; ++k) {
      const cx = (i + random()) * TILE, cz = (j + random()) * TILE
      const count = 1 + floor(random() ** 2 * 10)
      // Follow short runs of drainage down stony slopes. On level ground
      // the direction is less constrained and open silt splits the runs.
      const dx=heightAt(cx+2,cz)-heightAt(cx-2,cz)
      const dz=heightAt(cx,cz+2)-heightAt(cx,cz-2)
      const slope=ramp(.09,.82,Math.hypot(dx,dz))
      const angle = Math.atan2(dz,dx) + (random()-.5)*(Math.PI-2.09*slope)
      const u = cos(angle), v = sin(angle)
      const width = .18 + random()*.39, span = .39 + random()*1.15
      const parent = palette[floor(palette.length * random())]
      // Test the whole group and consume the same seed sequence on rejection.
      const thin = keep()-.38*slope
      for (let m = 0; m < count; ++m) {
        const t = random()+random()-1
        const across = width * (random()+random()-1)
        const x = cx + u*span*t - v*across, z = cz + v*span*t + u*across
        const w = .026 + .116 * random() ** 2 * (1-.55*Math.abs(t))
        const h = w * (.35 + .53 * random()), dir = TAU * random()
        const tint = palette[floor(palette.length * random())]
        const surf=surfaceAt(x,z)
        if (thin>.39+.61*ramp(0,38,211-lightness(surf))) continue
        if (surf.track || surf.playa>.5 || buried(surf,dir/TAU,.985) || blocked(x,z,.12) || exclude?.(x,z)) continue
        const bed = footing(x,z,.2,.66)
        if (!bed || !clearOfTrail(x,z,w)) continue
        const color = gravelTone(x,z,surf,tint.clone().lerp(parent,.34))
        place(out, chips, x, bed.y - min(.003,.06*h), z, dir, w, h, w*.78, color)
      }
    }
  }, 2)

  // On the higher ramps use the same four-metre deposition field as
  // the terrain shader. Each seed stays fixed across changes of detail.
  const screeBatches=[], bands=[]
  let support=()=>-Infinity
  function screeBand(name,range,cap,trials,base,size,seed) {
    const mesh=batch(group,name,clast(7,2,seed),stone(range),cap,false)
    screeBatches.push(mesh)
    const small=base<.4
    bands.push(ring(heightAt,range,(i,j,out)=>{
      const random=randomFor(i,j,seed)
      const parent=palette[floor(random()*palette.length)]
      for(let k=0;k<trials;k++){
        const x=(i+random())*TILE,z=(j+random())*TILE
        const cover=screeAt(x,z)
        if(random()>=cover*cover)continue
        if(surfaceAt(x,z).dune>.45)continue
        const coarse=screeAt(x,z,1)
        const w=base+size*random()**2*(.31+.69*coarse)
        if(blocked(x,z,w))continue
        const bed=footing(x,z,max(.27,.48*w),1.16)
        if(!bed||bed.slope<.0625||bed.slope>.94||bed.bend>.26*w+.048)continue
        const {dx,dz,y,bend}=bed
        const angle=Math.atan2(-dz,dx)+TAU*(random()-.5)
        const h=w*(.51+.69*random()),length=w*(.48+.52*random())
        const seat=y-.06*h-min(.23*h,.48*bend)
        up.set(-dx+(random()-.5)*.39,1,-dz+(random()-.5)*.39).normalize()
        rotation.setFromUnitVectors(UP,up).multiply(spin.setFromAxisAngle(UP,angle))
        const matrix=new THREE.Matrix4().compose(pos.set(x,seat,z),rotation,scale.set(w,h,length))
        const tint=palette[floor(random()*palette.length)].clone()
          .lerp(parent,.18).multiplyScalar(.84+.51*random())
        out.push({mesh,matrix,color:rockTone(x,z,tint,true)})
        if(!small||w>.18)contact(out,midShade,x,y,z,w*1.57,dx,dz)
      }
    }))
  }
  if(screeAt){
    screeBand('Scree blocks',377,5100,17,.46,.93,7019)
    screeBand('Scree splinters',101,3500,143,.096,.327,7031)
    midShade.userData.reach=MID+5
  }

  let lastX = Infinity, lastZ = Infinity
  let drawScale=1,lastHeading=0,lastClearance=0
  const nearby = []
  return {
    setQuality(level) {
      // At the minimum radius even the closer scree band still reaches
      // past the 23 m tyre-support buffer. Never thin individual stones.
      drawScale=[.38,.60,.81,1][level]
      for(const mesh of group.children){
        for(const mat of [mesh.material,mesh.customDepthMaterial]){
          const range=mat?.userData.range
          if(range)range.value=range.full*drawScale
        }
      }
      if(Number.isFinite(lastX)){
        const x=lastX
        lastX=Infinity
        this.update(x,lastZ,lastHeading,lastClearance)
      }
    },
    atlas,grain,rockAt:(x,z)=>support(x,z),
    update(x, z, heading = 0, clearance = 0) {
      center.set(x, z)
      lastHeading=heading
      lastClearance=clearance
      if ((x - lastX)**2 + (z - lastZ)**2 < 16) {
        pressPlants(nearby, x, z, heading, false, clearance)
        return
      }
      lastX = x
      lastZ = z
      for (const mesh of group.children) mesh.count = 0
      nearby.length = 0
      plants.draw(x, z, nearby,drawScale)
      deposits.draw(x, z, nearby,drawScale)
      debris.draw(x, z, nearby,drawScale)
      gravel.draw(x, z, nearby,drawScale)
      if(screeAt){
        for(const band of bands)band.draw(x,z,nearby,drawScale)
        support=nearbyStones(screeBatches,x,z)
      }
      pressPlants(nearby, x, z, heading, true, clearance)
      for (const mesh of group.children) {
        mesh.visible = mesh.count > 0
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor, mesh.geometry.attributes.bankHorizon]) {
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
      for(const band of bands)band.clear()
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
      rockDepth.dispose()
    }
  }
}
