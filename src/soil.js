// Keep the integer lattice, offsets and thresholds in sync with soil.glsl.
// Integer mixing avoids the drift of a sine hash at large UTM offsets.
function cell(x,z){
  let h=Math.imul(x,1597334677)^Math.imul(z,3812015801)
  h=Math.imul(h^(h>>>16),73244475)
  return ((h^(h>>>16))>>>8)/16777216
}
const smooth=t=>t*t*(3-2*t)
const ramp=(a,b,v)=>smooth(Math.max(0,Math.min(1,(v-a)/(b-a))))
function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z)
  const u=smooth(x-i),v=smooth(z-j)
  const a=cell(i,j)*(1-u)+cell(i+1,j)*u
  const b=cell(i,j+1)*(1-u)+cell(i+1,j+1)*u
  return a*(1-v)+b*v
}

// The DEM identifies the floor. Tracks can compact an existing patch but
// cannot create one on a summit, a flat plain or a paved road.
export function createSoil(heightAt,roads){
  return function soilAt(x,z){
    if(roads.pavement(x,z)>0)return 0
    const broad=noise((5*x+3*z)/64+13.5,(5*z-3*x)/64+7.25)
    const fine=noise((4*x-7*z)/32-3.5,(4*z+7*x)/32+33.5)
    const pocket=ramp(.51,.855,.76*broad+.24*fine)
    if(!pocket)return 0

    // Same half-metre normal stencil as the fine mesh under the wheels.
    const dx=heightAt(x+.51,z)-heightAt(x-.51,z)
    const dz=heightAt(x,z+.51)-heightAt(x,z-.51)
    const up=1.02/Math.sqrt(dx*dx+dz*dz+1.02*1.02)
    const gentle=ramp(.988,.9968,up)
    if(!gentle)return 0

    // Require higher banks on opposite sides of at least one crossing.
    // Reject benches and ridge tops with a drop on the remaining axes.
    const h=heightAt(x,z)
    const a=Math.min(heightAt(x+47,z),heightAt(x-47,z))-h
    const b=Math.min(heightAt(x,z+47),heightAt(x,z-47))-h
    const c=Math.min(heightAt(x+33,z+33),heightAt(x-33,z-33))-h
    const d=Math.min(heightAt(x+33,z-33),heightAt(x-33,z+33))-h
    const banks=ramp(.65,2.9,Math.max(a,b,c,d))
    const floor=ramp(-2.2,-.9,Math.min(a,b,c,d))
    return pocket*gentle*banks*floor*(1-.38*roads.mask(x,z))
  }
}
