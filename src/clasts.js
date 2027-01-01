import * as THREE from 'three'
import { randomFor } from './flora.js'

// Mirror the first component of fleck in the rock and shadow shaders.
export function clastBlend(x,z) {
  const u = THREE.MathUtils.euclideanModulo(Math.fround(x),127)
  const v = THREE.MathUtils.euclideanModulo(Math.fround(z),127)
  const seed = Math.fround(Math.fround(.857)*u + Math.fround(.371)*v)
  return THREE.MathUtils.smoothstep(seed-Math.floor(seed),.07,.93)
}

// Irregular outlines at the buried edge, shoulder and broken upper planes.
// Two compatible shapes let each stone vary without another draw batch.
// The small chips use only an outline and two caps.
export function clast(sides, rings, seed, slab = false) {
  const faces = []
  for (let j = 0; j < sides; ++j) {
    const next = (j+1)%sides
    faces.push([0,1+j,1+next])
    for (let i = 0; i < rings-1; ++i) {
      const a = 1+i*sides+j, b = 1+i*sides+next
      faces.push([a,a+sides,b], [b,a+sides,b+sides])
    }
    const top = 1 + (rings-1)*sides
    faces.push([top+sides,top+next,top+j])
  }

  const geometry = new THREE.BufferGeometry()
  const detailed = rings > 2
  function shape(variant) {
    const rnd = randomFor(seed,variant,13673)
    const points = [new THREE.Vector3(0,-.37,0)]
    const crown = slab ? .32 : .46
    const rake = (variant ? -.23 : .19) * (slab ? 1 : .61)
    const profile = Array.from({ length: sides }, (_,i) => {
      const a = (i+.48+(rnd()-.5)*.48)*Math.PI*2/sides
      const u = Math.cos(a), v = Math.sin(a)
      // The square and circle give limiting shapes for angular fragments
      // and water-worn ends. Clip one end along a diagonal fracture.
      const edge = Math.max(Math.abs(u),Math.abs(v))
      const radial = .46 * (.88 + .21*rnd()) / (1 - (1-edge)*(detailed ? .84 : .42))
      const r = Math.min(radial, .37/Math.max(.1,u*.84+v*.45))
      return { x: u*r, z: v*r, chip: rnd() }
    })
    for (let i = 0; i < rings; ++i) {
      for (const { x,z,chip } of profile) {
        let h = -.07 + .09*rnd(), r = 1
        if (detailed) {
          if (i === 1) { h = .18+.18*rnd(); r = .94 + .09*rnd() }
          if (i === 2) { h = .56+.22*chip; r = .81 + .16*chip }
          if (i === 3) { h = .93+.07*rnd(); r = .47 + .31*chip }
        } else if (i === 1) {
          // A high, uneven shoulder leaves a broken table instead of
          // a cone. Vary the cap width between the two source shapes.
          h = .69+.27*rnd()
          r = (variant ? .55 : .70)+.23*chip
        }
        const y = crown*h + rake*x - .08*z
        points.push(new THREE.Vector3(x*r + .075*h, y, z*r))
      }
    }
    points.push(detailed ? new THREE.Vector3(.02,crown*1.04,-.04)
      : new THREE.Vector3(variant ? -.062 : .106,crown*(variant ? .96 : .86),variant ? .05 : -.07))
    const normals = faces.map(([a,b,c]) =>
      THREE.Triangle.getNormal(points[a],points[b],points[c],new THREE.Vector3()))
    const neighbors = points.map(() => [])
    faces.forEach((face,i) => face.forEach(id => neighbors[id].push(normals[i])))
    const positions = [], shading = [], colors = [], uv = []
    faces.forEach((face,i) => {
      const n = normals[i], up = Math.abs(n.y) > .66
      const plane = .98+.115*n.y+.047*n.x
      for (const id of face) {
        const p = points[id]
        positions.push(p.x,p.y,p.z)
        // Soften adjacent facets, preserving a distinct crease at a break.
        const smooth = n.clone()
        for (const other of neighbors[id]) {
          const align = n.dot(other)
          if (align > (detailed ? .51 : .24)) smooth.addScaledVector(other,align*.8+.3)
        }
        shading.push(...smooth.normalize())
        if (variant) continue
        const ao = plane*(.64+.43*THREE.MathUtils.smoothstep(p.y,-.035,.34))
        const mineral = .055*Math.sin(p.y*28+p.x*5+seed)
        colors.push(ao*(1+mineral),ao,ao*(1-mineral))
        uv.push(.39*(up || Math.abs(n.z) > Math.abs(n.x) ? p.x : p.z),.86*(up ? p.z : p.y))
      }
    })
    const attribute = data => new THREE.Float32BufferAttribute(data,3)
    geometry.setAttribute(variant ? 'otherPosition' : 'position',attribute(positions))
    geometry.setAttribute(variant ? 'otherNormal' : 'normal',attribute(shading))
    if (!variant) {
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
      geometry.setAttribute('color',attribute(colors))
    }
  }
  shape(0)
  shape(1)
  return geometry
}
