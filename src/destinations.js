// The marker identifies the feature. The arrival is deliberately back from
// the rim or approach, with the camera looking in the direction of travel.
export const destinations=[
  ['fonts','Fonts Point',21428.8,-30007,21426.5,-30024.5,2.711,.39],
  ['squeeze','The Squeeze',14255.5,-6982.6,14242,-6985,1.746,.21],
  ['heart','Heart Attack Hill',15343,-6943,15339.7,-6946.3,2.28,.46],
  ['diablo','Diablo Drop-Off',25888,3410,25883.17,3409.15,1.73,.36],
  ['clark','Clark Dry Lake',16995.5,-38777.1,16995.5,-38777.1,-1.94,.22],
  ['blowsand','Blowsand Hill',28670.5,-19393.4,28684,-19255,.009,.145],
  ['ocotillo','Main Street Event Center',29166.14,-18294.68,29225,-18299,-Math.PI/2,.16],
  ['mud','Arroyo Tapiado Mud Caves',25261.7,6481,25255,6485.5,.576,.14],
  ['chasm','Chasm Cave',25619.6,6681,25632,6656,3.969,.17],
  ['careys','Carey’s Big Mud Cave',25810,6783,25821,6776,3.785,.18]
]

export function arrival(key){
  // Road test on the westbound side of 78, without a fictitious map POI.
  if(key==='sr78')return {x:45743.764,z:-15699.130,heading:-1.58457,view:{pitch:.20,distance:10.2},anticline:false}
  const stop=destinations.find(([id])=>id===key)
  if(!stop)return
  const [,,,,x,z,heading,pitch]=stop
  return {x,z,heading,view:{pitch},anticline:false}
}
