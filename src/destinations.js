import {meadows} from './meadows-data.js'
import {supplemental} from './meadows-additions.js'
import {shackStart} from './clark-shack.js'
import {railStops,railLooks} from './carrizo-data.js'

// The marker identifies the feature. The arrival is deliberately back from
// the rim or approach, with the camera looking in the direction of travel.
export const destinations=[
  shackStart,
  ...railStops,
  ...[...meadows,...supplemental].map(({id,name,x,z,heading})=>{
    if(id===11)return ['dragon','Galleta Meadows Serpent',x,z,7996,-33599,1.072,.115,8]
    const angle=heading+2.29
    return ['art'+id,name,x,z,x-13*Math.sin(angle),z+13*Math.cos(angle),angle+.174,.175,7.4]
  }),
  ['fonts','Fonts Point',21428.8,-30007,21426.5,-30024.5,2.711,.39],
  ['malpais','Vista del Malpaís',24849.2,-30482,24848.9,-30484.1,2.88,.39,12.5],
  ['theslot','The Slot Trailhead',23270.1,-21748.3,23266.4,-21729.2,.096,.18,8.8],
  ['hawk','Hawk Canyon',24083.8,-21736.6,24108.3,-21656.1,-1.51,.12,8.3],
  ['drop','Borrego Mountain Drop-Off',22335.8,-22153.7,22334.9,-22152.4,.907,.43,9.5],
  ['calcite','Calcite Mine',32805.6,-34775.7,32848.3,-34774.1,-2.07,.145,8.4],
  ['palms','Seventeen Palms Oasis',32845.1,-29879.1,32872,-29869,-1.34,.11],
  ['five','Five Palms Oasis',33231.69,-29278.06,33215.2,-29266.2,.818,.20],
  ['una','Una Palma',32704,-28998,32722.6,-28995.4,-1.57,.28],
  ['well','Artesian Well',48444.8,-20258.7,48447.6,-20247.2,-.56,.21],
  ['gas','Gas Domes',47900,-21538,47900,-21524.2,0,.33,6.6],
  ['hollywood','Hollywood & Vine',24386.3,8682.58,24389.35,8681.2,-.75,.44,6.85],
  ['discovery','Discovery Center',27582,-18726.1,27589.1,-18746,-2.81,.13,8.5],
  ['truckhaven','Truckhaven 4×4 Training Area',41763.4,-30430.4,41779,-30413,-.49,.13,8.4],
  ['shellreef','Shell Reef',36874.2,-22681.2,36868.2,-22588.2,.07,-.02,8.85],
  ['box','Box Canyon Monument',2036.84,-3102.04,2044.3,-3103,-2.14,.31,6.1],
  ['ghost','Ghost Mountain Trailhead',6993.5,-1828.4,6996.5,-1834.6,-2.69,.31,7],
  ['yaquitepec','Yaquitepec',7336,-1571,7334,-1562,.219,.33,7],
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

// Preserve ordinary map-click coordinates. Close to a railway overlook,
// offer the same opening sightline as its direct link until the player moves.
export function railView(x,z){
  for(const [key,,,,px,pz] of railStops){
    if((x-px)**2+(z-pz)**2<=36)return arrival(key).view
  }
}

export function arrival(key){
  // Panorama from the ridge south of Heart Attack Hill. Let the ordinary
  // chase camera ease back into place when the driver leaves the overlook.
  if(key==='sunset')return {x:15401,z:-6546,heading:-.20,view:{look:1.15,pitch:.247,distance:9.65},anticline:false}
  // View the reservoir from the ridge inside the western park edge.
  if(key==='cuyamaca')return {x:-10392,z:-768,heading:-2.85,view:{pitch:.239,distance:10.9},anticline:false}
  // Direct starts on surveyed routes with existing road labels.
  if(key==='sunrise')return {x:-4504.786,z:2287.263,heading:-.307,view:{pitch:.21,distance:10.2},anticline:false}
  if(key==='coyote')return {x:-11901.09,z:-55480.79,heading:2.288,view:{pitch:.23,distance:10.8},anticline:false}
  if(key==='jasper')return {x:-3254.66,z:-21935.75,heading:.236,view:{pitch:.23,distance:9.6},anticline:false}
  if(key==='sheep')return {x:-1564.38,z:-41904.47,heading:1.532,view:{pitch:.22,distance:9.6},anticline:false}
  // A close look at the register before pulling away. The truck stays
  // outside the grove, clear of the two trunks and the bottle-cap post.
  if(key==='register')return {x:32855,z:-29852,heading:-.12,anticline:false,
    view:{detail:[32848.61,125.74,-29854.69,32847.59,125.526,-29854.085,48]}}
  // Road test on the westbound side of 78, without a fictitious map POI.
  if(key==='sr78')return {x:45743.764,z:-15699.130,heading:-1.58457,view:{pitch:.20,distance:10.2},anticline:false}
  const stop=destinations.find(([id])=>id===key)
  if(!stop)return
  const [,,,,x,z,heading,pitch,distance]=stop
  if(Object.hasOwn(railLooks,key))return {x,z,heading,view:{pitch,distance,detail:railLooks[key]},anticline:false}
  return {x,z,heading,view:distance?{pitch,distance}:{pitch},anticline:false}
}
