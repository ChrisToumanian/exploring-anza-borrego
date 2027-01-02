// Fish Creek, north to south. These poses use the normal chase camera so
// reloading ?check=wall1 … wall5 reproduces the view without orbit input.
// Coordinates are in scene metres, heading in radians clockwise from north.
const stops={
  sculpt:{x:32700.496,z:-1226.536,heading:-2.43860,
    view:{detail:[32700.45,136.45,-1216.6,32699.15,137.38,-1227.2,30]}},
  vault:{x:32660.3,z:-1872.5,heading:2.9564,
    view:{detail:[32664.8,125.64,-1861,32658.1,127.05,-1873.3,31]}},
  gateway:{x:32606.4,z:-1404.8,heading:2.75,
    view:{detail:[32612,133.03,-1392,32604,135.32,-1406.1,37]}},
  'registration':{x:16995.5,z:-38777.1,heading:-1.94,view:{pitch:.09,distance:4.25,look:.16,framing:.10}},
  'legacy':{x:16995.5,z:-38777.1,heading:-1.2,view:{pitch:.08,distance:4.25,look:.43,framing:.09}},
  'long-78':{x:45743.764,z:-15699.130,heading:-1.58457,view:{pitch:.20,distance:10.2}},
  'high-78':{x:34164.401,z:-16906.622,heading:1.93234,view:{pitch:.18}},
  'slot':{x:14253.5,z:-6982.96,heading:1.746,view:{pitch:.55,distance:7.3,look:-.13,framing:-.07}},
  // Inside the east gate, with the service roof behind the camera.
  'plaza':{x:29176.14,z:-18300.18,heading:-1.39,view:{pitch:.205,distance:10.65,look:-.15,framing:.27}},
  'salton-north':{x:27620,z:-41720,heading:1.22173,view:{pitch:.12}},
  'clark-crust':{x:16995.5,z:-38777.1,heading:-1.94,view:{pitch:.34,look:2.39,distance:6.4,framing:.17}},
  'fonts-wide':{x:21426.5,z:-30024.5,heading:2.711,view:{pitch:.32,look:-.5,distance:20}},
  'palm-wash':{x:44574.02,z:-35601.04,heading:.99481,view:{pitch:.035,look:.19,distance:9.65,framing:.12}},
  'state-route-78':{x:2649.697,z:-14565.457,heading:.809804,view:{pitch:.19,look:.28,distance:10.8,framing:.1}},
  salton:{x:25248,z:-10012,heading:1.08,view:{pitch:.22,distance:10.3}},
  shore:{x:25248,z:-10012,heading:1.336,view:{pitch:.19,distance:10.3}},
  caves:{x:32882.5,z:-654,heading:1.28,view:{look:.85,pitch:-.077,distance:9.3}},
  chamber:{x:32903,z:-630.25,heading:-.085,view:{look:1.27,pitch:-.13,distance:6.4}},
  knees:{x:32913.25,z:-633.25,heading:3.578,view:{look:0,pitch:.04,distance:7.1}},
  step:{x:32521.2,z:-1592.1,heading:Math.PI/2},
  stepBack:{x:32521.2,z:-1592.1,heading:-Math.PI/2},
  pavement:{x:34041.70668,z:-7992.82949,heading:-.175682454}, // north on Split Mountain Road
  wall1:{x:32840.091,z:-3325.680,heading: 3.06589}, // right, north narrows
  narrows:{x:32846.08,z:-3308.3,heading:2.942}, // tall west exposure
  cap:{x:32878.5,z:-3231.2,heading:2.523}, // high step on the inside of the curve
  buttress:{x:32894.60,z:-3215.63,heading:2.208}, // buttress as the wash turns east
  wall2:{x:33158.759,z:-2955.867,heading:-2.52152}, // left, eastern bend
  turn:{x:33154.05,z:-2962,heading:-2.76,view:{look:-1.25,pitch:-.21,distance:8.8}},
  elephantNorth:{x:32881.38,z:-2604,heading:2.94,view:{look:-1.19,pitch:-.17,distance:9.6}},
  elephant:{x:32895.83,z:-2516.1,heading:-2.791}, // left, Elephant Trees east wall
  gravel:{x:32884.75,z:-2473.36,heading:-2.79}, // left, southern exposure
  wall3:{x:32886.960,z:-2476.008,heading:-2.75980}, // left, middle reach
  west:{x:32731.2,z:-2113.4,heading:-2.82,view:{look:1.43,pitch:-.144,distance:10.6}},
  wall4:{x:32659.088,z:-1870.349,heading: 2.95640}, // right, before the fold
  narrowsBank:{x:32662.4,z:-1872,heading:2.9564,view:{look:1.3,pitch:-.18,distance:8.6}},
  slab:{x:32596.84,z:-1421.46,heading:-1.68,view:{look:1.46,pitch:.023,distance:8.35,framing:-.303}},
  westBend:{x:32610.74,z:-1401.76,heading:-.617,view:{look:.289,pitch:-.242,distance:12.36}},
  ridgeRun:{x:32335.24,z:-992.25,heading:3.32,view:{look:-1.31,pitch:.025,distance:7.1}},
  ridge:{x:32334.02,z:-985.39,heading:3.32,view:{look:-1.87,pitch:.17,distance:6.6}},
  camber:{x:32734.98,z:-1311.83,heading:2.71,view:{look:1.18,pitch:-.035,distance:7.9}},
  low:{x:32746.1,z:-1316.7,heading:2.91,view:{look:1.1,pitch:-.085,distance:8.9}},
  lower:{x:32435.76,z:-773.44,heading:-1.93,view:{look:2.58,pitch:-.221,distance:10.1}},
  bonnet:{x:32435.76,z:-773.44,heading:-1.93,view:{look:2.90,pitch:.49,distance:7.35,framing:.045}},
  tip:{x:32443.5,z:-775.4,heading:-1.92,view:{look:1.885,pitch:-.201,distance:10.7}},
  sandstone:{x:22990.37,z:646.76,heading:1.78649,view:{look:.70,pitch:-.22,distance:9.8}},
  shoulder:{x:23061.58,z:631.06,heading:-.94303,view:{look:-.70,framing:.49,pitch:-.145,distance:12.75}},
  sinNombre:{x:29142.72,z:15226.83,heading:.0849,view:{look:-.63,pitch:-.19,distance:9.8}},
  pinyon:{x:14192.39,z:-13827.20,heading:-1.3755,view:{look:.88,pitch:-.17,distance:9.8}},
  nose:{x:32574.3,z:-1454.6,heading:-.25,view:{look:-.83,pitch:-.181,distance:11.72}},
  tower:{x:32606.4,z:-1404.8,heading:-.63,view:{look:.47,pitch:-.17,distance:11.65,framing:-.12}},
  closeTower:{x:32603,z:-1441,heading:-1.01,view:{look:1.23,pitch:-.19,distance:10.7}},
  ledges:{x:32581.4,z:-1429.3,heading:1.80,view:{look:-.69,pitch:-.265,distance:10.6}},
  foldSide:{x:32592.3,z:-1416.7,heading:-1.38,view:{look:-.54,pitch:-.142,distance:8.8}},
  // Two angles on the same outcrop immediately east of the tower.
  platesWest:{x:32609.8,z:-1425.2,heading:1.92,view:{look:-1.08,pitch:-.34,distance:8.45}},
  platesSouth:{x:32619.5,z:-1422.1,heading:1.66,view:{look:-1.55,pitch:-.355,distance:8.6}},
  recess:{x:32694.45,z:-1219.42,heading:-2.43860},
  lip:{x:32690.65,z:-1210.81,heading:-2.50},
  tyre:{x:32690.65,z:-1210.81,heading:-2.50,view:{look:.93,pitch:.032,distance:4.33,framing:-.17}},
  broadside:{x:32690.65,z:-1210.81,heading:-2.50,view:{look:1.52,pitch:.032,distance:4.33,framing:-.32}},
  wall5:{x:32700.496,z:-1226.536,heading:-2.43860}, // right, past the fold
  bank:{x:32616.62,z:-1155.55,heading:.83,view:{look:-1.32,pitch:-.18,distance:6.8}}
}

export function inspectionStart(view){
  if(Object.hasOwn(stops,view))return {...stops[view],anticline:false}
}

// Fixed lenses for side-by-side field checks in the local still renderer.
// Bearings and vertical angles of view are estimates from the photo framing.
export function fieldCamera(camera,view){
  const poses={
    'high-78':[34164.4,152,-16906.62,35650,12,-16356,17],
    'salton-north':[27620,1501.9,-41720,28559.69,1431.97,-42062.02,15],
    salton:[25248,1001.4,-10012,26131,969.4,-10481,15],
    shore:[25248,1001.4,-10012,26221,965.4,-10245,11],
    caves:[32856,220.4,-658,32906,219.05,-635,24],
    chamber:[32901.6,223.32,-649.6,32912,223.56,-646.9,36],
    knees:[32914,226.46,-633,32188,211,864,23],
    rock:[32897.4,220.24,-626.3,32910,221.83,-633,42]
  }
  if(!Object.hasOwn(poses,view))return false
  const [x,y,z,tx,ty,tz,fov]=poses[view]
  camera.position.set(x,y,z)
  camera.lookAt(tx,ty,tz)
  camera.fov=fov
  camera.updateProjectionMatrix()
  return true
}
