import source from './roads.json' with {type:'json'}
import highways from './highways.json' with {type:'json'}

const {abs,atan2,cos,floor,hypot,max,min,PI,sin,tan}=Math
const degree=PI/180,threshold=34*degree,minimum=tan(threshold),cell=32,pad=5
const bucket=(i,j)=>i*65536+j

// The outside front corner reaches the east bank 179 m into Arroyo
// Tapiado (survey page 10_0). Move two controls up to 60 cm towards
// the channel floor before constructing the tangent arcs.
// Match the pair together so a remap cannot move an unrelated bend.
const roads=source.map(route=>{
  if(route.name!=='Arroyo Tapiado')return route
  const points=route.points.slice()
  const i=points.findIndex(([x,z],j)=>x===21489.07&&z===1284.83&&
    points[j+1]?.[0]===21489.4&&points[j+1][1]===1292.24)
  if(i<=0||i+2>=points.length)return route
  points[i]=[21488.47,1284.83]
  points[i+1]=[21488.81,1292.34]
  return {...route,points}
})

// Survey pins at bends whose proposed arc samples differed by over
// 35 cm vertically from their nearest points on the old centreline.
// Keep the original turn at these rims and in tight rock channels.
const rims=new Set([
  '58490.36,2337.92','60383.66,2593.61','58557.59,2380.97','59904.9,2459.1',
  '21801.53,-28694.33','21712.06,-28423.57','60189.52,2373.44','58341.46,1998.58',
  '58522.32,2360.46','21873.97,687.72','40456.14,-34776.73','58932.98,2001.27',
  '60522.65,2924.94','38566.69,-31755.69','60079.37,2781.18','33180.17,-27747.43',
  '60659.3,2567.93','59277.97,2181.14','58363.19,1937.29','60531.45,2915.49',
  '59874.75,2543.78','59030.98,1790.22','59986,2851.1','21952.73,-301.45',
  '56237.47,1566.9'
])

// Only hard bends merit extra vertices in the 25 cm track mask. For a
// tangent arc, the distance from the old corner to the midpoint is
// setback * tan(deflection / 4). Leave part of each straight intact even
// if the next corner turns the other way.
function bends(){
  const grid=new Map(),cuts=new Map()
  for(const {name,points} of roads){
    const cut=/wash|arroyo|creek|canyon|gorge|diablo|pinyon|mountain|pass|drop|trail/i.test(name)?.33:.58
    for(let i=1;i<points.length-1;i++){
      const [x,z]=points[i]
      const a=x-points[i-1][0],b=z-points[i-1][1]
      const c=points[i+1][0]-x,d=points[i+1][1]-z
      const dot=a*c+b*d,cross=a*d-b*c
      if(dot>=0&&abs(cross)<dot*minimum)continue
      if(rims.has(String(points[i])))continue
      const angle=atan2(cross,dot),turn=abs(angle)
      if(turn>112*degree||turn<threshold)continue
      const len=hypot(a,b)
      const setback=min(cut/tan(turn/4),.41*min(len,hypot(c,d)))
      if(setback*tan(turn/4)<.14)continue
      const bend={point:points[i],angle,setback,u:a/len,v:b/len}
      const key=bucket(floor(x/cell),floor(z/cell))
      if(!grid.has(key))grid.set(key,[])
      grid.get(key).push(bend)
      cuts.set(points[i],bend)
    }
  }
  // Protect even a T junction falling inside a segment with no shared
  // vertex, and crossings with paved roads. Distinct JSON point objects
  // can have the same coordinates. Skip only the two incident segments.
  for(const {points} of [...roads,...highways]){
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      const dx=b[0]-a[0],dz=b[1]-a[1],square=dx*dx+dz*dz
      const i0=floor((min(a[0],b[0])-pad)/cell),i1=floor((max(a[0],b[0])+pad)/cell)
      const j0=floor((min(a[1],b[1])-pad)/cell),j1=floor((max(a[1],b[1])+pad)/cell)
      for(let j=j0;j<=j1;j++)for(let k=i0;k<=i1;k++){
        const nearby=grid.get(bucket(k,j))
        if(!nearby)continue
        for(const {point,setback} of nearby){
          if(a===point||b===point)continue
          const x=point[0]-a[0],z=point[1]-a[1]
          const t=max(0,min(1,(x*dx+z*dz)/(square||1)))
          if((x-t*dx)**2+(z-t*dz)**2<=(setback+.8)**2)cuts.delete(point)
        }
      }
    }
  }
  return cuts
}

function smoothRoutes(){
  const cuts=bends()
  return roads.map(route=>{
    const points=[]
    for(const p of route.points){
      const bend=cuts.get(p)
      if(!bend){points.push(p);continue}
      const {u,v,angle,setback}=bend
      const radius=setback/tan(angle/2)
      const x=p[0]-setback*u,z=p[1]-setback*v
      // Emit the exact midpoint. Joining chords then stay within the
      // same corner-cut bound as the arc, even on the shortest bends.
      const n=2*Math.ceil(abs(angle)/(40*degree))
      for(let j=0;j<=n;j++){
        const turn=angle*j/n
        const along=radius*sin(turn),side=radius*(1-cos(turn))
        points.push([x+u*along-v*side,z+v*along+u*side])
      }
    }
    return {...route,points}
  })
}

export default smoothRoutes()
