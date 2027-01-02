import {areaData,parkData} from './park-boundary-data.js'

// Retain the original single perimeter for tools auditing the old land tiles.
// Driving, travel and map shading use the full set of loops below.
export {boundary} from './boundary-data.js'

function decode(line){
  const out=[]
  let i=0,x=0,z=0
  function delta(){
    let n=0,shift=0,c
    do{
      c=line.charCodeAt(i++)-63
      n|=(c&31)<<shift
      shift+=5
    }while(c>=32)
    return (n>>>1)^-(n&1)
  }
  while(i<line.length)out.push([(x+=delta())/10000,(z+=delta())/10000])
  return out
}
export const playableRings=areaData.map(decode)
export const parkRings=parkData.map(decode)

// A row stores every possible ray crossing and every segment within
// vehicle reach of that row. All oriented edges have land on their left.
const stride=128,pad=24,epsilon=1e-8,precision=.0001
const rows=new Map(),edges=[]
for(const ring of playableRings){
  let [x,z]=ring.at(-1)
  for(const [u,v] of ring){
    const dx=u-x,dz=v-z,length=Math.hypot(dx,dz)
    const edge={x,z,u,v,tx:dx/length,tz:dz/length,length,
      left:Math.min(x,u),right:Math.max(x,u),low:Math.min(z,v),high:Math.max(z,v)}
    edges.push(edge)
    for(let k=Math.floor((edge.low-pad)/stride);k<=Math.floor((edge.high+pad)/stride);k++){
      if(!rows.has(k))rows.set(k,[])
      rows.get(k).push(edge)
    }
    x=u;z=v
  }
}
const empty=[]
const band=z=>rows.get(Math.floor(z/stride))||empty
const along=(e,x,z)=>Math.max(0,Math.min(e.length,(x-e.x)*e.tx+(z-e.z)*e.tz))
function distance2(e,x,z){
  const t=along(e,x,z)
  return (x-e.x-t*e.tx)**2+(z-e.z-t*e.tz)**2
}

// Even-odd parity handles inholdings, islands inside holes, and disjoint
// pieces without a fictitious closing edge between neighboring polygons.
function fits(x,z,r){
  let inside=false
  const min2=Math.max(0,r-epsilon)**2
  // Intersections that split an original straight segment are rounded
  // to the 0.1 mm encoding grid. Treat the exact source edge as inclusive.
  const reach=r||precision
  for(const e of r<=pad?band(z):edges){
    if((e.z>z)!==(e.v>z)&&x<e.x+(z-e.z)*(e.u-e.x)/(e.v-e.z))inside=!inside
    if(x<e.left-reach||x>e.right+reach||z<e.low-reach||z>e.high+reach)continue
    const d2=distance2(e,x,z)
    if(d2<min2)return false
    if(!r&&d2<=precision**2)return true
  }
  return inside
}
export function contains(x,z){return fits(x,z,0)}

// Ordinary driving stops in fits(). Only a rejected sample needs a closest
// edge. Usually it is in the current band, which also covers the vehicle.
function nearest(x,z){
  let best,d2=Infinity
  function scan(list){
    for(const e of list){
      if(x<e.left&&(x-e.left)**2>d2||x>e.right&&(x-e.right)**2>d2||
         z<e.low&&(z-e.low)**2>d2||z>e.high&&(z-e.high)**2>d2)continue
      const d=distance2(e,x,z)
      if(d<d2){d2=d;best=e}
    }
  }
  scan(band(z))
  if(d2>pad*pad)scan(edges)
  return best
}

// At a junction of two clearance strips the limiting point is a meeting
// of two parallel-offset lines, a line and a corner arc, or two corner arcs.
// Reject extensions outside actual land or too close to any third edge.
function joints(a,b,r,test){
  const ax=a.x-r*a.tz,az=a.z+r*a.tx
  const bx=b.x-r*b.tz,bz=b.z+r*b.tx
  const cross=a.tx*b.tz-a.tz*b.tx
  if(Math.abs(cross)>1e-11){
    const t=((bx-ax)*b.tz-(bz-az)*b.tx)/cross
    const u=((bx-ax)*a.tz-(bz-az)*a.tx)/cross
    if(t>=-epsilon&&t<=a.length+epsilon&&u>=-epsilon&&u<=b.length+epsilon)
      test(ax+a.tx*t,az+a.tz*t)
  }
  function lineArc(e,u,v,c){
    const dx=c.x-u,dz=c.z-v,t=dx*e.tx+dz*e.tz
    const h2=r*r-(dx*e.tz-dz*e.tx)**2
    if(h2<0)return
    const h=Math.sqrt(h2)
    for(const k of [t-h,t+h])if(k>=0&&k<=e.length)test(u+k*e.tx,v+k*e.tz)
  }
  lineArc(a,ax,az,b)
  lineArc(b,bx,bz,a)
  const dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz
  if(d2>0&&d2<=4*r*r){
    const k=Math.sqrt(r*r/d2-.25)
    test(a.x+.5*dx-k*dz,a.z+.5*dz+k*dx)
    test(a.x+.5*dx+k*dz,a.z+.5*dz-k*dx)
  }
}

/** Clamp a centre to playable ground with the specified radial clearance. */
export function constrain(x,z,margin=3){
  const r=Math.max(0,margin)
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(r))
    return {x,z,nx:0,nz:0,blocked:true}
  if(fits(x,z,r))return {x,z,nx:0,nz:0,blocked:false}
  const near=nearest(x,z),t=along(near,x,z)
  const px=near.x+near.tx*t,pz=near.z+near.tz*t
  function hit(u,v){
    const d=Math.hypot(u-x,v-z)
    return {x:u,z:v,nx:(u-x)/d,nz:(v-z)/d,blocked:true}
  }
  if(!r)return hit(px,pz)
  const sx=px-r*near.tz,sz=pz+r*near.tx
  if(t>0&&t<near.length&&fits(sx,sz,r))return hit(sx,sz)

  // At a bend, compare feasible inward projections. Expand the neighborhood
  // when a surveyed sliver is narrower than the vehicle diameter.
  let best=Infinity,bx,bz
  function test(u,v){
    const d=(u-x)**2+(v-z)**2
    if(d<best&&fits(u,v,r)){best=d;bx=u;bz=v}
  }
  for(let range=Math.max(4*r,1);range<250000;range*=2){
    const candidates=[]
    for(const e of range<=pad?band(pz):edges){
      if(e.right<px-range||e.left>px+range||e.high<pz-range||e.low>pz+range||
         distance2(e,px,pz)>range*range)continue
      const s=along(e,x,z)
      test(e.x+e.tx*s-e.tz*r,e.z+e.tz*s+e.tx*r)
      test(e.x-r*e.tz,e.z+r*e.tx)
      const dx=x-e.x,dz=z-e.z,d=Math.hypot(dx,dz)
      if(d>0)test(e.x+r*dx/d,e.z+r*dz/d)
      for(const a of candidates){
        if(e.left>a.right+2*r||e.right<a.left-2*r||e.low>a.high+2*r||e.high<a.low-2*r)continue
        joints(a,e,r,test)
      }
      candidates.push(e)
    }
    if(best<Infinity)return hit(bx,bz)
  }
  throw new RangeError('No playable location with this clearance')
}
