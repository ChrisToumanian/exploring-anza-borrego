// Shared CPU approximation for the tower and Wind Caves checks. Compile only trusted project shaders.
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import assert from 'node:assert/strict'

const {abs,min,max,hypot,floor,sqrt,fround:f}=Math
const clamp=(a,b,c)=>min(c,max(a,b))
const fract=v=>v-floor(v)
const step=(a,b)=>Number(b>=a)
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const vec2=(x,y)=>({x,y})
const dot=(a,b)=>a.x*b.x+a.y*b.y
const centered=a=>vec2(a.x-.5,a.y-.5)
const normalize=a=>{const d=hypot(a.x,a.y);return vec2(a.x/d,a.y/d)}
const mix=(a,b,t)=>typeof a==='number'?a+(b-a)*t:vec2(mix(a.x,b.x,t),mix(a.y,b.y,t))

// bedrock.glsl. Hash arithmetic is sensitive to intermediate precision.
// Round it to float32, then retain double precision for one-sided limits.
const cache=new Map()
function stoneHash(seed){
  if(cache.has(seed))return cache.get(seed)
  let x=fract(f(seed*f(.1031))),y=fract(f(seed*f(.103))),z=fract(f(seed*f(.0973)))
  const m=f(33.33),w=f(f(f(x*f(y+m))+f(y*f(z+m)))+f(z*f(x+m)))
  x=f(x+w);y=f(y+w);z=f(z+w)
  const result={x:fract(f(f(x+y)*z)),y:fract(f(f(x+z)*y)),z:fract(f(f(y+z)*x))}
  cache.set(seed,result)
  return result
}
function warp(x,y,scale=1){
  const u=smoothstep(0,1,fract(x)),v=smoothstep(0,1,fract(y))
  const i=floor(x)+137*floor(y)
  const a=stoneHash(i),b=stoneHash(i+1),c=stoneHash(i+137),d=stoneHash(i+138)
  const ch=k=>(mix(mix(a[k],b[k],u),mix(c[k],d[k],u),v)-.5)*scale
  return {x:ch('x'),y:ch('y'),z:ch('z')}
}

// Evaluate the actual scalar field, including the random contacts and
// the final returned channels. Translate the few vector operations used
// in this section. Only this local shader dialect is supported.
function scalarField(src){
  const start=src.search(/float\s+chipFace\s*=/)
  const end=src.indexOf('\n}',start)
  assert.ok(start>0&&end>start,'missing scalar portion of strataField')
  const shade=src.match(/float stepShade\([^{]+\{([^}]+)\}/)?.[1]
  assert.ok(shade,'missing stepShade')
  const code=src.slice(start,end)
    .replace(/\/\/.*$/gm,'')
    .replace(/\b(float|vec[23])\s+(?=\w+\s*=)/g,'let ')
    .replaceAll('float(','Number(')
    .replace(/\.([rgb])\b/g,(_,c)=>'.'+({r:'x',g:'y',b:'z'})[c])
    .replaceAll('length(q.xz)','hypot(q.x,q.z)')
    .replaceAll('stoneHash(cell+seed).xy-.5','centered(stoneHash(cell+seed))')
    .replaceAll('a.xy-.5','centered(a)').replaceAll('b.xy-.5','centered(b)')
    .replace('return vec4(','return {k,cell,side,bed,channels:vec4(')
    .replace(/\);\s*$/,')}')
  const env={abs,clamp,step,smoothstep,vec2,vec4:(...v)=>v,mix,hypot,normalize,
    dot,centered,min,max,floor,fract,inversesqrt:v=>1/sqrt(v),stoneHash}
  const factory=compileFunction(
    '"use strict"; function stepShade(separation,projection){'+shade.replaceAll('float ','let ')+'}'+
    'return (q,region,y,drift,chip,strike,mass,wear,width,split,broadWeight)=>{let joints,limits;'+code+'}',
    Object.keys(env))
  return factory(...Object.values(env))
}

// Mirror the vector setup of strataField and bedDatum at these Fish Creek
// sites. Neither test enters the separately tilted Sin Nombre formation.
export function strataSampler(path='src/strata.glsl',{omitAperture=false}={}){
  const source=readFileSync(path,'utf8')
  // Run the same field with the subpixel edge correction disabled.
  // The baseline still includes the mesh-scale ledges and erosion.
  const src=omitAperture?source.replace('if(width<.10&&outcrop>0.)','if(false)'):source
  if(omitAperture)assert.notEqual(src,source,'missing aperture profile')
  const scalar=scalarField(src)
  return function column(X,Z,width=.042,blend=0){
    const x=X-32605,z=Z+1445
    const region=smoothstep(16,96,hypot(x,z)),drift=warp(.037*x,.037*z)
    return Y=>{
      const h=Y-148,chip=warp(.23*x+.36*z,.41*h)
      const y=h-.151*x-.026*z+(1.2+4.8*region)*drift.x+.119*chip.y+.044*chip.x
      const strike=vec2(x+.38*z-.18*h,z-.51*x+.22*h)
      const mass=warp(.203*strike.x+.041*y+.48*drift.y,.179*strike.y+.127*y+.48*drift.z)
      const wear=warp(.76*x-.81*z+.81*mass.x,.98*y+.276*z+.81*mass.y)
      const split=warp(.96*x+1.48*z+.76*wear.z,.48*x+2.77*y+.76*wear.x,1-smoothstep(.09,.34,width))
      return scalar({x,y:h,z},region,y,drift,chip,strike,mass,wear,width,split,blend)
    }
  }
}

export function percentile(v,q){
  const ordered=v.slice().sort((a,b)=>a-b),t=q*(v.length-1)
  return mix(ordered[floor(t)],ordered[Math.ceil(t)],fract(t))
}
