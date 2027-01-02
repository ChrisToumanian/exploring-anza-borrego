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

// Channel deposits need a floor between banks. Windblown sand can cover
// an entire slope, including the crest, where the survey supports it.
export function createSoil(heightAt,roads,playaAt,duneAt){
  function soilAt(x,z){
    if(roads.pavement(x,z)>0)return 0
    const dune=duneAt?.(x,z)??0
    const broad=noise((5*x+3*z)/64+13.5,(5*z-3*x)/64+7.25)
    const fine=noise((4*x-7*z)/32-3.5,(4*z+7*x)/32+33.5)
    const deposit=.76*broad+.24*fine
    const pocket=Math.max(ramp(.51,.855,deposit),.49*ramp(.34,.735,.5*(broad+fine)))
    if(!pocket&&!dune)return 0

    // Same half-metre normal stencil as the fine mesh under the wheels.
    const dx=heightAt(x+.51,z)-heightAt(x-.51,z)
    const dz=heightAt(x,z+.51)-heightAt(x,z-.51)
    const up=1.02/Math.sqrt(dx*dx+dz*dz+1.02*1.02)
    const gentle=ramp(.988,.9968,up)
    const dry=1-(playaAt?.(x,z)??0)
    if(!dry)return 0
    const track=roads.mask(x,z)
    const wind=dune*ramp(.76,.90,up)*(.73+.27*deposit)*(1-.12*track)
    if(!gentle||!pocket)return wind*dry

    // Require higher banks on opposite sides of at least one crossing.
    // Reject benches and ridge tops with a drop on the remaining axes.
    const h=heightAt(x,z)
    const a=Math.min(heightAt(x+47,z),heightAt(x-47,z))-h
    const b=Math.min(heightAt(x,z+47),heightAt(x,z-47))-h
    const c=Math.min(heightAt(x+33,z+33),heightAt(x-33,z-33))-h
    const d=Math.min(heightAt(x+33,z-33),heightAt(x-33,z+33))-h
    const banks=ramp(.42,2.3,Math.max(a,b,c,d))
    const floor=ramp(-2.2,-.9,Math.min(a,b,c,d))
    return Math.max(wind,pocket*gentle*banks*floor*(1-.38*track))*dry
  }
  // Keep firmness and deposit thickness independent. Only the interior of
  // a mapped sand body can hide an unusually deep patch. The rotated cells
  // are 25.6 m across and each feathered ellipse ends inside its own cell.
  if(duneAt)soilAt.pocket=(x,z,soft=soilAt(x,z))=>{
    if(soft<=.34)return 0
    const sand=duneAt(x,z)
    if(sand<=.56)return 0
    const u=(3*x+4*z)/128,v=(4*x-3*z)/128
    const i=Math.floor(u),j=Math.floor(v)
    const amount=ramp(.49,.72,cell(i+16,j))
    if(!amount)return 0
    const dx=(u-i-.5+.37*(cell(i-19,j)-.5))/.305
    const dz=(v-j-.5+.25*(cell(i,j+23)-.5))/.369
    return amount*ramp(.56,.92,sand)*ramp(.34,.61,soft)*(1-ramp(.09,.96,dx*dx+dz*dz))
  }
  return soilAt
}
