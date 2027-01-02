import assert from 'node:assert/strict'
import test from 'node:test'
import {contains} from '../src/boundary.js'
import {roadFurniture} from '../src/roadside.js'
import dirt from '../src/dirt-paths.js'
import paved from '../src/highways.json' with {type:'json'}

// Flood the actual junction coordinates, honouring the mapped direction of
// the roundabout, slip lanes and divided highway. No proximity snapping.
function network(lines, start){
  const next=new Map(),seen=new Set([String(start)])
  function link(a,b){
    if(!next.has(a))next.set(a,[])
    next.get(a).push(b)
  }
  for(const {points,oneway,circle,name} of lines){
    for(let i=1;i<points.length;i++){
      const a=String(points[i-1]),b=String(points[i])
      link(a,b)
      if(!circle&&!oneway&&name!=='State Route 86')link(b,a)
    }
  }
  for(const node of seen)for(const other of next.get(node)||[])seen.add(other)
  return seen
}

test('S2 through S22, S3 and the town roundabout form a continuous paved loop',()=>{
  const loop=[-13170.67,-25721.35],pass=[7826.32,-16494.6]
  const roads=network(paved,loop)
  for(const p of [[-625.92,-12335.99],pass,[12106.6,-24892.61],[20448.22,-18985.57],
    [5940.33,-29880.86],[15374.2,-33972.97],[8858.66,-37520.54]]){
    assert.ok(contains(...p)&&roads.has(String(p)),String(p))
  }
  const circle=paved.find(r=>r.circle).points
  const links=paved.filter(r=>r.oneway)
  assert.equal(links.length,6)
  for(const {points} of links)for(const p of points)assert.ok(roads.has(String(p)))
  assert.deepEqual(circle[0],circle.at(-1))
  const [[x,z],[a,b],[u,v]]=[circle.at(-2),circle[0],circle[1]]
  const angle=Math.atan2((a-x)*(v-b)-(b-z)*(u-a),(a-x)*(u-a)+(b-z)*(v-b))
  assert.ok(Math.abs(angle)<3.5*Math.PI/180,'smooth wrap at first slip lane')
  const signs=roadFurniture().filter(s=>s.kind==='shield')
  for(const [route,name] of [['S1','Sunrise Highway'],['S3','Yaqui Pass Road']]){
    assert.ok(paved.some(road=>road.name===name))
    for(const label of ['NORTH','SOUTH'])assert.ok(signs.some(s=>s.route===route&&s.label===label))
  }
})

test('Di Giorgio connects to lower Coyote, the bypass and Sheep Canyon without a through road to upper Coyote',()=>{
  const section=dirt.filter(r=>/^(Coyote Canyon|Collins Valley|Sheep Canyon)/.test(r.name))
  const road=paved.find(r=>r.name==='Di Giorgio Road')
  const connected=network(section,road.points.at(-1))
  for(const p of [[3535.26,-42578.78],[2097.39,-42456.26],[-1515.05,-41997.85],[-1348.17,-47960.09]]){
    assert.ok(connected.has(String(p)),String(p))
  }
  assert.ok(!connected.has('-4630.76,-50766.66'))
  assert.ok(section.some(r=>r.points.some(([x,z])=>x===-4630.76&&z===-50766.66)))
})

test('western hills and southern park contain real mapped trail lines inside the playable region',()=>{
  for(const name of ['Grapevine Canyon Road','Jasper Trail','Old Culp Valley Road','Bow Willow Road',
    'Indian Gorge Road','North Indian Canyon Road','South Indian Canyon Road','Dos Cabezas Road',
    'Mortero Wash','Carrizo Gorge Road','Mountain Palm Springs Road','Upper Jojoba Wash']){
    const lines=dirt.filter(r=>r.name===name)
    assert.ok(lines.length,name)
    for(const {points} of lines)for(const p of points)assert.ok(contains(...p),name+' '+p)
  }
})
