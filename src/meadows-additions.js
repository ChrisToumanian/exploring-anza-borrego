import * as THREE from 'three'
import { foundry } from './meadows-mammals.js'

// Candlewood A–D and the 2025 commission at Rams Hill. Internal ids only.
// Locations and confidence are recorded with the numbered Sky Art in docs/meadows.md.
function site(id,name,x,z,tag,heading) {
  return {id,name,x,z,heading,pieces:[tag],offsets:[[0,0,heading]]}
}
export const supplemental=[
  site(48,'Un Diálogo, Dos Conversaciones',8264.3,-32803,'gate',-1.46),
  site(49,'I Stand Here Looking Back and Now I See the Present',8069.2,-29970,'mural',3.14),
  site(50,'Beneath the Clay',8113.5,-29849.5,'clay',.43),
  site(51,'Artifact of Attraction',10054.1,-24870.2,'gate',1.33),
  {id:52,name:'Battle of the Desert',x:13828.9,z:-23856,heading:1.49,
    pieces:['roadrunner','rattlesnake'],offsets:[[-2.76,.19,1.49],[2.18,-.23,-1.65]]},
]

const {sin,cos,PI}=Math
const sides=[-1,1]
const steel=0x955338,rust=0x7d412d,cut=0x422720,dark=0x592f21,edge=0xaf7048
const up=new THREE.Vector3(0,1,0)

// Straight strokes, in a 4 by 6 design grid. Solder each letter to the
// rails and bend the baseline to the crown without texture transparency.
const type={
  A:'002640 1232',Á:'002640 1232 2738',C:'461606010040',D:'00063645413000',
  E:'46060040 0333',F:'000646 0333',G:'4616060100404323',I:'0020 061626 1610',
  L:'060040',N:'00064046',O:'103041453616050110',R:'00063645443303 2340',
  S:'46160504133342413000',T:'0646 2620',U:'060110304146',V:'062046',
}
function gate(id) {
  const {sweep,finish}=foundry()
  const bar=(p,q,r,c=dark,n=6)=>sweep([[...p,r],[...q,r]],n,c)
  const rise=x=>4.74-.036*x*x
  const title=id===48?'UN DIÁLOGO DOS CONVERSACIONES':'ARTIFACT OF ATTRACTION'
  for (const s of sides) {
    const x=5.15*s
    bar([x,-.51,0],[x,4.66,0],.085,dark,10)
    bar([x,-.31,0],[x,.131,0],.224,0x947967,9)
    bar([x,3.32,0],[x,4.18,0],.107,rust,8)
    bar([x,4.61,0],[x,4.74,0],.103,steel,9)
    for(let j=0;j<4;j++){
      const a=PI*j/4
      bar([x+.093*cos(a),4.738,.093*sin(a)],[x-.093*cos(a),4.738,-.093*sin(a)],.013)
    }
    bar([x,2.82,0],[s*4.22,rise(4.22),0],.035)
  }
  for(const height of [0,.549]){
    const rail=[]
    for(let i=0;i<=26;i++){
      const x=(i/13-1)*5.15
      rail.push([x,rise(x)+height,0,.043])
    }
    sweep(rail,6,dark)
  }
  const pitch=9.47/title.length
  for(let i=0;i<title.length;i++) {
    if(title[i]===' ')continue
    const center=pitch*((title.length-1)/2-i)
    function p(digits,j) {
      // The spectator looks towards +Z. Their right is negative X.
      const v=Number(digits[j+1])*.089
      const x=center+(2-Number(digits[j]))*.171*pitch+.061*(v-.27)*center
      return [x,rise(x)+v,.004]
    }
    for(const row of type[title[i]].split(' '))for(let j=2;j<row.length;j+=2)
      bar(p(row,j-2),p(row,j),.027,cut,4)
  }
  return finish()
}

// A small landscape and portrait cut into bands of colour. The blue
// timbers and masonry have depth even when viewed from the garden side.
function mural() {
  const {sweep,finish}=foundry()
  const blue=0x34658c
  for(const s of sides){
    const x=s*1.46
    sweep([[x,-.23,0,.145],[x,2.76,0,.145]],4,blue,up)
    for(let i=0;i<6;i++)sweep([[x,.131*i,0,.261],[x,.131*i+.127,0,.261]],5,0x90745a,up)
    sweep([[x,2.717,0,.176],[x,2.86,0,.161]],6,blue,up)
  }
  const group=finish()
  function panel(x,y,w,h,d,tint){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:tint}))
    mesh.position.set(x,y,0)
    group.add(mesh)
  }
  panel(0,1.744,2.84,1.609,.093,0x8cbacd)
  for(const y of [.927,2.562])panel(0,y,2.91,.087,.152,blue)
  // Independent silhouette study, in place of reproducing the mural image.
  let depth=.05
  function shape(tint,pts){
    const path=new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(-x,y)))
    const mesh=new THREE.Mesh(new THREE.ShapeGeometry(path),new THREE.MeshBasicMaterial({color:tint,side:THREE.DoubleSide}))
    mesh.position.z=-(depth+=.0014)
    group.add(mesh)
  }
  shape(0x998791,[[-1.401,1.99],[-1.1,1.89],[-.67,2.18],[-.38,2.03],[.63,2.25],[1.402,1.95],[1.402,.97],[-1.401,.97]])
  shape(0xc39170,[[-1.401,1.686],[-.827,1.83],[-.08,1.59],[.589,1.78],[1.402,1.62],[1.402,.97],[-1.401,.97]])
  shape(0x42424c,[[-.64,.975],[-.5,1.38],[-.149,1.644],[.173,1.626],[.548,1.49],[.69,1.236],[.73,.975]])
  shape(0x956245,[[-.155,1.452],[-.246,1.86],[-.51,1.956],[-.462,2.256],[-.109,2.334],[.037,2.147],[.12,1.98],[.056,1.961],[.025,1.759],[-.082,1.737]])
  shape(0x382e2b,[[-.651,1.623],[-.491,1.964],[-.54,2.22],[-.281,2.417],[-.061,2.288],[-.009,2.113],[-.217,2.13],[-.134,1.87],[-.165,1.62],[-.317,1.38]])
  for(let i=0;i<7;i++) {
    const y=.99+.219*i
    shape(0x4e5549,[[-1.158,y],[-1.16,y+.059],[-1.02,y+.038],[-.958,y+.016]])
    shape(0xe0cba4,[[.748,y],[.875,y+.01],[1.29,y+.041],[1.19,y+.007]])
  }
  return group
}

function clay(){
  const {sweep,finish}=foundry()
  const n=17, radius=1.14, apex=3.01
  const panels=[]
  // Narrow open slots between tapering steel fins. Folded ridges run up
  // into the water-coloured oculus in the top of the cone.
  for(let i=0;i<n;i++) {
    const a=2*PI*i/(n+1)
    const path=[[radius,-.21],[radius*.93,.52],[radius*.58,2.03],[radius*.34,apex]]
    // Local axes follow the circle so all slits remain open.
    const sheet=foundry()
    sheet.sweep(path.map(([r,y])=>[r*.03*y,y,r,r*.161,r*.087]),4,i%3?rust:steel,up)
    const fin=sheet.finish()
    fin.rotation.y=a-PI/2
    panels.push(fin)
  }
  sweep([[0,apex-.07,0,.418],[0,apex+.01,0,.418]],n+1,dark,up)
  sweep([[0,apex,0,.38],[0,apex+.16,0,.361],[0,apex+.18,0,.318]],n+1,0x88daca,up)
  const group=finish()
  group.add(...panels)
  return group
}

function roadRunner(){
  const {hull,sweep,eye,finish}=foundry()
  hull([[-1.38,2.77,.143,.144],[-.79,2.454,.44,.377],[-.251,2.279,.543,.519],
    [.49,2.23,.504,.514],[.901,2.351,.317,.378],[1.081,2.54,.223,.254]],12)
  sweep([[0,2.42,.793,.342],[0,2.779,1.051,.266],[0,3.056,1.346,.197],
    [0,3.149,1.655,.319],[0,3.133,1.936,.291,.249]],10)
  sweep([[0,3.18,1.82,.226,.142],[0,3.135,2.244,.131,.087],[0,3.001,2.816,.008]],7,dark)
  sweep([[0,3.05,1.832,.178,.115],[0,2.969,2.27,.122,.073],[0,2.945,2.742,.009]],7,rust)
  for(let i=0;i<13;i++){
    const x=(i-6)*.029
    sweep([[x,3.281,1.746,.087],[x*1.2,3.617,1.586,.074],[x*1.48,3.873-.024*Math.abs(i-6),1.27+.148*sin(i),.008]],
      4,i%3?rust:steel)
  }
  for(let i=-5;i<=5;i++){
    const x=i*.089
    sweep([[x*.54,2.543,-.89,.087,.091],[x,3.148,-2.133,.127,.048],
      [x*1.35,3.446+.06*sin(i),-3.384+.081*Math.abs(i),.08,.028]],5,i%2?steel:rust)
  }
  for(const s of sides){
    eye(s,.293,3.222,1.811,.084)
    for(let j=0;j<12;j++){
      const t=j/11,x=s*(.304+.153*sin(PI*t))
      sweep([[x,2.691-.513*t,.657,.119],[1.17*x,2.782-.621*t,-.233,.147],
        [x*.773,2.8-.462*t,-1.69+.592*t,.033]],5,j%3?rust:edge)
    }
    const f=.614*s
    sweep([[s*.258,2.171,.04,.199],[s*.243,1.742,.176,.165],[s*.244,.921,f-.268,.082],
      [s*.26,.056,f,.051]],8,dark)
    for(let j=-1;j<=1;j++)
      sweep([[s*.26,.048,f,.053],[s*.26+.123*j,.076,f+.217,.045],[s*.26+.245*j,.022,f+.431,.01]],5,cut)
  }
  return finish()
}

function rattler(){
  const {sweep,eye,finish}=foundry()
  const path=[]
  for(let i=0;i<=48;i++){
    const t=i/48,a=t*PI*4.46+.77,r=1.441-.608*t
    path.push([cos(a)*r,.162+.45*t,sin(a)*r,.189+.123*sin(t*PI*.71)])
  }
  path.push([-.432,.964,.518,.24],[.05,1.335,.203,.22],[.202,1.611,-.224,.197],
    [.107,2.008,-.267,.19],[.06,2.317,.09,.197],[0,2.382,.662,.219])
  sweep(path,10,rust)
  for(let i=1;i<path.length-3;i+=2){
    const [x,y,f,w]=path[i],dx=path[i+1][0]-x,dz=path[i+1][2]-f,k=.138/Math.hypot(dx,dz)
    sweep([[x-dx*k,y+w*.935,f-dz*k,.029],[x,y+w*.923,f,.117,.046],
      [x+dx*k,y+w*.935,f+dz*k,.023]],5,dark)
  }
  sweep([[0,2.382,.54,.218],[0,2.409,.886,.408,.249],[0,2.606,1.35,.33,.174],
    [0,2.769,1.694,.231,.111]],9)
  sweep([[0,2.323,.759,.301,.112],[0,2.177,1.24,.302,.118],[0,2.133,1.693,.193,.071]],7,dark)
  for(const s of sides) {
    eye(s,.329,2.593,1.132,.086)
    sweep([[s*.163,2.615,1.552,.058],[s*.171,2.45,1.565,.036],[s*.174,2.313,1.494,.008]],6,edge)
  }
  const [x,y,f]=path[0]
  for(let i=0;i<8;i++){
    const r=.137-i*.011
    sweep([[x+i*.091,y+i*.079,f-i*.071,r],[x+i*.091+.113,y+i*.079+.095,f-i*.071-.09,r*.731]],7,edge)
  }
  return finish()
}

export function additionalFigure(tag,id,index=0) {
  switch(tag){
    case 'gate':return gate(id)
    case 'mural':return mural()
    case 'clay':return clay()
    case 'roadrunner':return roadRunner()
    case 'rattlesnake':return rattler()
    default:throw new RangeError('Unexpected additional work '+tag+' #'+id+'-'+index)
  }
}
