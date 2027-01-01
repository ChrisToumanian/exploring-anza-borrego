import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { vehicleContact } from '../src/contact.js'
import { rigDefender } from '../src/defender.js'
import { width, axle } from '../src/drive.js'

const bytes = readFileSync(new URL('../public/defender/1997.glb',import.meta.url))
const loader = new GLTFLoader()
loader.register(() => ({name:'StubTextures', loadTexture:async () => new THREE.Texture()}))
const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
const wheelNames = new Set()
scene.traverse(m => {
  if ([6,13,20,27].includes(m.userData.sourceId)) wheelNames.add(m.name)
})
const {root} = rigDefender(scene)
root.updateMatrixWorld(true)
const solids = [], tyres = []
root.traverse(m => {
  if (m.isMesh && m.visible && !m.material.transparent) solids.push(m)
  if (wheelNames.has(m.name)) tyres.push(m.geometry.attributes.position)
})

const sand = new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshLambertMaterial())
sand.name = 'Ground 0.25m'
vehicleContact(sand,root)()
const shader = {...THREE.ShaderLib.lambert,uniforms:{}}
sand.material.onBeforeCompile(shader)
const sections = [...shader.fragmentShader.matchAll(/(\.\d+)\*blockedSky\(tyre,vec2\((\.\d+),(\.\d+)\),(\.\d+)\+gap\)/g)]
  .map(m => m.slice(1).map(Number))
const original = [[.89,.136,.182,.076]]
const { smoothstep } = THREE.MathUtils
const strip = (p,w,h) => .5*((w-p)/Math.hypot(w-p,h)+(w+p)/Math.hypot(w+p,h))

// Match the integrated strips used by vehicleSky at ground y=0. Test
// displacements (dx,dz) relative to the unsteered right rear tyre.
function visible(dx,dz,gap,blocks=sections){
  const body = .77*strip(dx+width*.5,.817,.49)*strip(dz+axle*.5,1.84,.49)
  let tyre = 0
  for (const [f,w,l,h] of blocks) {
    tyre += (1-tyre)*f*strip(dx,w,h+gap)*strip(dz,l,h+gap)
  }
  tyre *= (1-smoothstep(gap,.02,.34))*(1-smoothstep(dx*dx+dz*dz,.16,.43))
  return (1-body)*(1-tyre)
}

// Direct geometry reference. Sample equal-probability directions on
// the cosine-weighted hemisphere 3 mm above dry, level ground.
function sky(dx,dz,n=160) {
  const eye = new THREE.Vector3(dx+width*.5,.003,dz+axle*.5)
  const ray = new THREE.Raycaster(), direction = new THREE.Vector3()
  let clear = n
  for (let i=0; i<n; i++) {
    const t = (i+.5)/n, r = Math.sqrt(t), angle = 2.3999632297*i
    ray.set(eye,direction.set(r*Math.cos(angle),Math.sqrt(1-t),r*Math.sin(angle)))
    if (solids.some(m => ray.intersectObject(m,false).length)) clear--
  }
  return clear/n
}

test('projected sections follow all four loaded GLB tyre profiles',() => {
  assert.equal(tyres.length,4)
  assert.equal(sections.length,2)
  for (const p of tyres) {
    for (const [,w,l,h] of sections) {
      let extentX=0, extentZ=0
      for (let i=0; i<p.count; i++) {
        if (p.getY(i) > h-.392) continue
        extentX = Math.max(extentX,Math.abs(p.getX(i)))
        extentZ = Math.max(extentZ,Math.abs(p.getZ(i)))
      }
      // The contact blocker deliberately excludes the corners of the
      // outermost lugs. Bounds are fit to the inner rounded section.
      assert.ok(Math.abs(w-extentX) < .026 && Math.abs(l-extentZ) < .026)
    }
  }
})

test('the visible sky estimate better matches the actual mesh at the contact patch and shoulders', t => {
  let before=0,after=0,n=0
  for (const dx of [-.19,0,.10,.16,.23]) {
    for (const dz of [0,.08,.23,.31,.43]) {
      const reference = sky(dx,dz)
      before += Math.abs(visible(dx,dz,0,original)-reference)
      after += Math.abs(visible(dx,dz,0)-reference)
      n++
    }
  }
  t.diagnostic('Mean absolute error vs GLB solid angle, previous '+(before/n).toFixed(3)+', trial '+(after/n).toFixed(3))
  assert.ok(after < .78*before)
  // Ambient bounce prevents a black footprint even at full compression.
  assert.ok(visible(0,0,0)>.06 && visible(0,0,0)<.12)
})

test('no extra dimming between axles or when a tyre lifts clear',() => {
  assert.equal(visible(0,-axle*.5,0),visible(0,-axle*.5,0,original))
  for (const dx of [0,.06,.12,.19,.28]) {
    for (const dz of [0,.15,.25,.33]) {
      let previous = 0
      for(let i=0; i<=34; i++) {
        const fraction = visible(dx,dz,i*.01)
        // At the contact patch light must increase monotonically. Just
        // outside it the penumbra widens for the first few cm of lift.
        if (dx<=.12 || i>8) assert.ok(fraction >= previous-1e-6)
        assert.ok(fraction >= visible(dx,dz,0)-.04 && fraction <= 1)
        previous = fraction
      }
      assert.equal(visible(dx,dz,.34),visible(dx,dz,.34,original))
    }
  }
})
