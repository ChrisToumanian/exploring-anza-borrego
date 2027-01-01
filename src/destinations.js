// The marker identifies the feature. The arrival is deliberately back from
// the rim or approach, with the camera looking in the direction of travel.
export const destinations=[
  ['fonts','Fonts Point',21428.8,-30007,21430,-30016,Math.PI,.39],
  ['squeeze','The Squeeze',14255.5,-6982.6,14242,-6985,1.74,.21],
  ['heart','Heart Attack Hill',15343,-6943,15339.7,-6946.3,2.28,.46],
  ['diablo','Diablo Drop-Off',25888,3410,25883.17,3409.15,1.73,.36]
]

export function arrival(key){
  const stop=destinations.find(([id])=>id===key)
  if(!stop)return
  const [,,,,x,z,heading,pitch]=stop
  return {x,z,heading,view:{pitch},anticline:false}
}
