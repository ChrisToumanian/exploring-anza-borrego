import * as THREE from 'three'

// Steel animal studies, in metres. Profiles run from the tail to the nose.
// Coordinates on the drawings are [right, height, forward, half width, depth].
// The upturned trunk, flared plates, sloth fringe and equine streamers refer
// to the Foundation's Sky Art map and Bruce Herwig's field photographs.
const rust=0x985538,oxide=0x84462f,edge=0xab6946,umber=0x703827,weld=0x502c21,cut=0x39241d
const {sin,cos,PI,hypot}=Math
const tau=2*PI,sides=[-1,1]
const point=([x,y,f])=>new THREE.Vector3(x,y,-f)

// One indexed buffer per patina. Carry the transverse axis around each
// bend so that coiled horns and the taper of a tail never twist inside out.
export function foundry(){
  const batches=new Map()
  function sweep(path,n,color=rust,axis){
    if(!batches.has(color))batches.set(color,{p:[],ix:[]})
    const {p,ix}=batches.get(color),start=p.length/3
    const pts=path.map(point),a=new THREE.Vector3(1,0,0)
    const t=new THREE.Vector3(),b=new THREE.Vector3()
    for(let i=0;i<pts.length;i++){
      if(axis)t.copy(axis)
      else t.subVectors(pts[Math.min(i+1,pts.length-1)],pts[Math.max(0,i-1)]).normalize()
      if(Math.abs(a.dot(t))>.997)a.set(0,Math.abs(t.y)>.8?0:1,Math.abs(t.y)>.8?1:0)
      b.crossVectors(t,a).normalize()
      a.crossVectors(b,t).normalize()
      const [,,,w,h=w]=path[i]
      for(let j=0;j<n;j++){
        const r=cos(tau*j/n)*w,d=sin(tau*j/n)*h,o=pts[i]
        p.push(o.x+a.x*r+b.x*d,o.y+a.y*r+b.y*d,o.z+a.z*r+b.z*d)
        if(i){
          const u=start+i*n+j,v=start+i*n+(j+1)%n
          ix.push(u-n,v-n,u,v-n,v,u)
        }
      }
    }
    const last=start+n*(pts.length-1)
    for(let j=1;j<n-1;j++)ix.push(start,start+j+1,start+j,last,last+j,last+j+1)
  }
  // Vertical cross sections keep high withers, hips and humps in silhouette.
  function hull(profile,n=12,color=rust){
    sweep(profile.map(([f,y,w,h])=>[0,y,f,w,h]),n,color,new THREE.Vector3(0,0,-1))
  }
  function lens(x,y,f,w,h,d,color=oxide,n=7){
    sweep([[-.95,.31],[-.43,.9],[.39,.92],[.95,.31]].map(([o,r])=>
      [x,y,f+d*o,w*r,h*r]),n,color)
  }
  function eye(s,x,y,f,r){
    lens(s*x,y,f,.72*r,r,1.21*r,cut,6)
    sweep([[s*x,y+r*.45,f-r*1.62,r*.24],[s*(x+r*.42),y+r*1.12,f,r*.36],
      [s*x,y+r*.65,f+r*1.24,r*.16]],5,edge)
  }
  function ear(s,x,y,f,len,w,spread,back){
    sweep([[s*x,y,f,w*.54,.033],[s*(x+spread*.64),y+len*.58,f-back*.6,w,.047],
      [s*(x+spread),y+len,f-back,w*.16,.016]],7,oxide)
    sweep([[s*(x+spread*.21),y+len*.22,f-back*.25+.03,w*.16,.011],
      [s*(x+spread*.62),y+len*.57,f-back*.58+.041,w*.61,.013],
      [s*(x+spread*.91),y+len*.93,f-back*.9+.018,w*.04,.005]],5,weld)
  }
  // Overlapping pointed strips suggest cut and hammered sheet at fringes.
  function fringe(a,b,dx,dy,df,count,width){
    for(let i=0;i<count;i++){
      const t=i/(count-1),k=.9+.17*sin(31*i+.61),j=.018*sin(2*i)
      const x=a[0]*(1-t)+b[0]*t,y=a[1]*(1-t)+b[1]*t,f=a[2]*(1-t)+b[2]*t
      sweep([[x,y,f,width,.018],[x+dx*.56+j,y+dy*.42,f+df*.6,width*.86,.014],
        [x+dx*k+j,y+dy*k,f+df*k,width*.056,.004]],4,[oxide,umber,rust,edge][i%4])
    }
  }
  function finish(){
    const g=new THREE.Group()
    for(const [color,{p,ix}] of batches){
      const geo=new THREE.BufferGeometry()
      geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3))
      geo.setIndex(ix)
      geo.computeVertexNormals()
      g.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color})))
    }
    return g
  }
  return {sweep,hull,lens,eye,ear,fringe,finish}
}

export function mammal(tag,id,index=0){
  const a=foundry()
  let scale=1
  switch(tag){
    case 'tortoise':tortoise(a,index);scale=id===6?[1,.84,.5,.39][index]??1:index?.843:1;break
    case 'sloth':sloth(a,id,index);scale=id===19?.721:1;break
    case 'sabertooth':cat(a,id,index);break
    case 'horse':horse(a,id,index);if(id===38&&index)scale=.623;break
    case 'elephant':case 'mammoth':case 'gomphothere':
      elephant(a,tag,index)
      scale=(tag==='gomphothere'?.824:1)*(index===2?.489:1)
      break
    case 'llama':case 'camel':
      camelid(a,tag,id,index)
      scale=tag==='llama'?[.664,.612,.415][index]??.664:index?.514:1
      break
    case 'bighorn':sheep(a,index);scale=index<5?1:index<9?.83:.583;break
    case 'peccary':case 'tapir':
      tusked(a,tag,index)
      scale=tag==='tapir'?(index<4?1:.596):(index<2?.634:.382)
      break
  }
  const g=a.finish()
  g.name=tag+' '+id+' / '+index
  g.scale.setScalar(scale)
  return g
}

// A lifted or folded leg follows its own elbow, carpus and pastern.
// The dark flared hoof and boot stay in the leg's final direction.
function leg(a,s,x,path,r,split=false){
  const {sweep}=a
  sweep(path.map(([y,f,w,d=w])=>[s*x,y,f,r*w,r*d]),7,oxide)
  const [y,f]=path.at(-1)
  for(const toe of split?sides:[0]){
    const u=s*x+toe*r*.213,w=r*(split?.22:.413)
    sweep([[u,y+.22*r,f,w*.77,r*.35],[u,y-.13*r,f+.066*r,w,r*.54],
      [u,y-.33*r,f+.1*r,w*1.03,r*.55]],6,weld,new THREE.Vector3(0,-1,0))
  }
}

// Horses have individually bent plate manes and tails. Rotating the pelvis
// and defining the feet in world vertical keeps a rear or kick planted.
function horse(a,id,index){
  const {hull,sweep,lens,eye,ear,fringe}=a
  const rear=id===36||id===40&&!index,kick=id===37||id===40&&index
  const graze=id===39,leap=[29,31,33,34].includes(id)
  const mule=id===2,tack=mule||id===27
  const angle=rear?(index?.76:.96):kick?-.53:id===31?.18:0
  const rise=rear?.31:kick?.26:id===31?.07:0
  const pose=(y,f)=>[1.08+rise+(y-1.08)*cos(angle)+f*sin(angle),f*cos(angle)-(y-1.08)*sin(angle)]
  sweep([[-.944,1.18,.084,.117],[-.861,1.15,.296,.294],[-.65,1.132,.381,.39],
    [-.424,1.13,.354,.374],[-.19,1.06,.36,.41],[.06,1.04,.39,.42],[.285,1.07,.38,.43],
    [.482,1.09,.374,.474],[.652,1.05,.327,.38],[.785,1.05,.238,.268],[.836,1.08,.084,.182]]
    .map(([f,y,w,h])=>[0,...pose(y,f),w,h]),14,rust,new THREE.Vector3(0,sin(angle),-cos(angle)))
  const neck=graze?[[1.22,.48,.265,.32],[1.19,.79,.221,.31],[.957,1.08,.18,.274],
    [.738,1.28,.139,.191],[.566,1.44,.125,.152]]:
    [[1.174,.476,.307,.345],[1.369,.65,.265,.32],[1.581,.818,.203,.255],
      [1.786,.95,.172,.207],[1.869,1.093,.128,.171]]
  sweep(neck.map(([y,f,w,h])=>[0,...pose(y,f),w,h]),11)
  const [hy,hf]=graze?[.662,1.42]:[1.868,1.087]
  const tilt=(graze?-.54:kick?-.15:rear?.36:0)+(mule?-.046:0)
  const head=(y,f)=>pose(hy+y*cos(tilt)+f*sin(tilt),hf+f*cos(tilt)-y*sin(tilt))
  sweep([[.003,-.124,.103,.118],[.006,.036,.159,.18],[-.06,.162,.146,.143],
    [-.158,.257,.106,.134],[-.302,.41,.111,.098],[-.356,.46,.131,.104],
    [-.399,.505,.099,.061]].map(([y,f,w,h])=>[0,...head(y,f),w,h]),10)
  sweep([[0,...head(-.155,.07),.114,.12],[0,...head(-.304,.269),.087,.066],
    [0,...head(-.435,.439),.096,.052]],8,oxide)
  for(const s of sides){
    eye(s,.136,...head(.029,.135),.033)
    lens(.112*s,...head(-.312,.438),.023,.026,.037,cut,5)
    const [v,u]=head(.132,-.013)
    ear(s,.079,v,u,mule?.324:.182,.05,.062,rear?.113:.034)
    if(tack){
      sweep([[.12*s,1.541,1.507,.019],[.132*s,1.744,1.274,.019],
        [.152*s,1.875,1.11,.018],[.103*s,2.02,1.021,.019]],5,weld)
      sweep([[.128*s,1.501,1.49,.023],[.122*s,1.588,1.527,.019],[0,1.662,1.547,.02]],5,umber)
    }
    for(const front of [false,true]){
      const [y,f]=pose(1.11,front?.517:-.62),out=s>0?1:-1
      let path
      if(rear&&front){
        const reach=out>0?.28:-.125
        path=[[y,f,.87,1.23],[y-.137,f+.31,.69],[y-.18+reach,f+.661,.384],
          [y-.422+reach,f+.655,.268],[y-.536+reach,f+.551,.307]]
      }else if(kick&&!front){
        path=[[y,f,1,1.19],[y-.16,f-.294,.74],[y-.067,f-.703,.442],
          [y+.122+.12*out,f-.966,.29],[y+.22+.14*out,f-1.15,.324]]
      }else if(front){
        const step=leap?.411*out:.101*out
        const lift=leap&&s>0?.167:0
        path=[[y,f,.911,1.21],[.764,f-.026,.57],[.46+lift,f+step*.48,.32],
          [.166+lift,f+step*.82,.223],[.074+lift,f+step,.306]]
      }else{
        const step=rear?.26:leap?.456*s:.129*s
        path=[[y,f,1.09,1.21],[y-.224,f+.11,.863],[.527,f-.023+step*.26,.467],
          [.378,f-.133+step*.5,.346],[.158,f-.115+step,.233],[.074,f-.08+step,.31]]
      }
      leg(a,s,front?.212:.216,path,.222)
    }
  }
  const [my,mf]=pose(graze?1.505:1.55,.462),[ny,nf]=pose(hy+.126,hf-.06)
  fringe([0,my,mf],[0,ny,nf],.046,graze?.123:.166,rear?-.19:-.16,15,.064)
  const [ty,tf]=pose(1.37,-.814)
  const trail=rear?.2:leap||kick?.805:.316
  sweep([[0,ty,tf,.085],[.026,ty-.128,tf-.19,.09],[.048,ty-.36,tf-.22-trail*.28,.075]],7,umber)
  fringe([-.056,ty-.145,tf-.162],[.082,ty-.28,tf-.204],.116,kick?.09:leap?-.49:rear?-.54:-.88,-trail,12,.038)
}

// The broad African ears fold outwards like sails. The mammoth has a
// vaulted skull, sloping back and long tusks crossing high at the tip.
function elephant(a,tag,index){
  const {hull,sweep,lens,eye,fringe}=a
  const african=tag==='elephant',gom=tag==='gomphothere'
  const up=african?index===0:!gom&&index===1
  hull([[-1.94,1.76,.21,.31],[-1.76,1.793,.61,.714],[-1.415,1.865,.88,.97],
    [-.919,1.892,1.007,1.11],[-.26,1.963,1.079,1.24],[.31,2.01,1.041,1.24],
    [.81,2.09,.984,african?1.078:1.365],[1.257,2.071,.89,1.105],[1.58,2.101,.55,.63]],16)
  hull([[1.008,2.452,.393,.537],[1.441,2.598,.725,.878],
    [1.837,2.584,.787,african?.889:1.059],[2.162,2.555,.664,.853],
    [2.44,2.309,.517,.561],[2.637,2.232,.298,.294]],14)
  for(const s of sides){
    for(const front of [false,true]){
      const f=front?1.034:-1.252,step=(front?.223:-.315)*s*(index%2?1:-1)
      const x=s*(front?.502:.534)
      sweep([[x,2.1,f,.411,.561],[x,1.49,f,.421,.474],[x,1.037,f+step*.28,.334,.35],
        [x,.869,f+step*.53,.36,.322],[x,.52,f+step*.8,.28,.287],[x,.268,f+step,.267,.307],
        [x,.073,f+step+.061,.329,.38],[x,0,f+step+.061,.315,.37]],9,oxide)
      for(const toe of [-1,0,1])lens(x+toe*.161,.116,f+step+.402-toe*toe*.049,.082,.084,.041,edge,5)
    }
    // A narrow transverse section through the ear sheet and rolled lower edge.
    const wing=african?1.276:gom?.795:.544
    const flap=[[.555,2.944,1.758,.187,.074],[.734,2.696,1.645,.561,.109],
      [.652+wing*.47,2.477,1.431,.81,.141],[.68+wing*.73,2.39,1.263,.791,.104],
      [.72+wing*.91,2.636,1.052,.514,.122],[.72+wing,2.788,1.047,.201,.049]]
    sweep(flap.map(([x,y,f,w,h])=>[s*x,y,f,w,h]),9,oxide,new THREE.Vector3(s,0,0))
    sweep(flap.map(([x,y,f,w])=>[s*x,y-w,f,.034]),5,edge)
    eye(s,.625,2.522,2.264,.069)
    const ivory=gom?[[.368,2.012,2.24,.153],[.436,1.848,2.59,.13],
      [.482,1.715,3.09,.094],[.558,1.604,3.724,.017]]:
      african?[[.364,2.027,2.286,.166],[.456,1.811,2.612,.143],
        [.535,1.689,2.97,.107],[.576,1.763,3.39,.062],[.543,1.939,3.695,.012]]:
      [[.377,1.991,2.215,.215],[.579,1.437,2.6,.197],[.805,1.037,3.114,.166],
        [.947,.962,3.582,.136],[.909,1.038,3.978,.113],[.666,1.262,4.313,.08],
        [.249,1.594,4.489,.045],[-.091,1.982,4.417+s*.11,.009]]
    sweep(ivory.map(([x,y,f,r])=>[x*s,y,f,r]),9,edge)
    if(gom)sweep([[s*.171,1.859,2.235,.1],[s*.21,1.501,2.783,.084],[s*.222,1.297,3.33,.021]],7,oxide)
    if(!african&&!gom)fringe([s*.695,1.066,.593],[s*.671,1.141,-1.37],s*.042,-.284,-.168,12,.065)
  }
  const tube=up?[[0,2.365,2.383,.392],[0,2.214,2.751,.344],[.02,2.261,3.103,.268],
    [.053,2.536,3.378,.215],[.116,2.953,3.469,.176],[.174,3.389,3.376,.156],
    [.235,3.735,3.128,.14],[.252,3.953,2.892,.149],[.24,4.078,2.645,.125]]:
    [[0,2.39,2.401,.365],[0,2.062,2.602,.314],[.005,1.701,2.738,.254],
      [.031,1.201,2.808,.199],[.093,.745,2.879,.16],[.133,.42,3.034,.127],
      [.136,.31,3.272,.119],[.083,.409,3.498,.119],[.04,.627,3.577,.101]]
  sweep(tube,12)
  // The ridges follow the trunk bend and thin toward the nostrils.
  for(let i=1;i<tube.length-1;i++){
    const p=tube[i],prev=tube[i-1],next=tube[i+1]
    sweep([prev,next].map(o=>p.map((v,j)=>j===3?v*1.05:v+.045*(o[j]-v))),10,umber)
  }
  sweep([[0,2.303,-1.588,.118],[.053,1.877,-1.996,.081],[.195,1.001,-2.14,.048],
    [.203,.671,-2.11,.089],[.181,.483,-2.03,.019]],7,umber)
}

function camelid(a,tag,id,index){
  const {hull,sweep,lens,ear,eye,fringe}=a
  const llama=tag==='llama',down=id===15,h=down?-.95:0
  const hump=llama?.024:.281
  hull([[-1.133,1.572,.125,.193],[-.959,1.582,.326,.31],[-.69,1.582,.391,.382],
    [-.431,1.534+hump*.25,.395,.433+hump*.25],[-.136,1.532+hump*.5,.431,.448+hump*.5],
    [.097,1.515+hump*.476,.467,.454+hump*.476],[.449,1.517,.426,.443],
    [.659,1.518,.372,.372],[.911,1.505,.188,.291]].map(([f,y,w,r])=>[f,y+h,w,r]),13)
  const tilt=index%2?.165:0
  sweep([[0,1.554+h,.564,.344,.369],[0,1.526+h,.902,.261,.303],
    [0,1.693+h,1.161,.211,.226],[0,1.994+h,1.218,.175,.209],
    [0,2.339+h,1.242+tilt,.147,.178],[0,2.557+h,1.362+tilt,.132,.143]],11)
  hull([[1.233,2.601,.08,.091],[1.324,2.616,.149,.161],[1.463,2.635,.171,.185],
    [1.552,2.562,.156,.145],[1.709,2.498,.113,.116],[1.852,2.482,.128,.099],
    [1.925,2.469,.079,.069]].map(([f,y,w,r])=>[f+tilt,y+h,w,r]),10)
  sweep([[0,2.518+h,1.457+tilt,.13,.087],[0,2.389+h,1.713+tilt,.104,.061],
    [0,2.383+h,1.889+tilt,.075,.04]],7,oxide)
  for(const s of sides){
    eye(s,.149,2.651+h,1.532+tilt,.039)
    ear(s,.101,2.712+h,1.338+tilt,llama?.277:.123,.057,.054,.056)
    lens(.109*s,2.497+h,1.856+tilt,.018,.02,.035,cut,5)
    for(const front of [false,true]){
      const f=front?.631:-.776,k=(index%2?1:-1)*s*(front?.112:-.187)
      const path=down?[[.621,f,1,1.32],[.377,f+(front?.032:.18),.75],
        [.166,f+(front?.326:-.183),.451],[.106,f+(front?-.281:.209),.305],
        [.063,f+(front?-.459:.524),.323]]:
        [[1.531,f,1.032,1.263],[1.126,f+(front?-.021:.144),.746],
          [.873,f+(front?-.06:.086),.433],[.564,f+k*.451+(front?0:-.098),.372],
          [.21,f+k-.064,.224],[.063,f+k,.296]]
      leg(a,s,.235,path,.194,true)
    }
  }
  sweep([[0,1.777+h,-.909,.073],[.021,1.548+h,-1.193,.071],
    [.082,1.161+h,-1.301,.046],[.096,1.009+h,-1.282,.083],[.12,.971+h,-1.311,.029]],7,umber)
  fringe([0,2.671+h,1.242+tilt],[0,2.104+h,1.075+tilt],0,.044,-.192,11,.057)
  if(llama)for(const s of sides)fringe([s*.211,1.209,.526],[s*.219,1.22,-.647],s*.043,-.24,-.097,12,.066)
}

function sheep(a,index){
  const {hull,sweep,eye,ear,lens}=a
  const ewe=index>=5
  hull([[-.747,.833,.076,.124],[-.63,.829,.221,.253],[-.439,.812,.268,.29],
    [-.068,.771,.291,.319],[.219,.811,.266,.308],[.472,.836,.229,.268],[.579,.76,.101,.167]],12)
  sweep([[0,.84,.309,.243,.27],[0,1.052,.507,.19,.256],[0,1.241,.658,.153,.17]],10)
  sweep([[0,1.258,.576,.103],[0,1.273,.743,.152,.139],[0,1.197,.864,.134,.147],
    [0,1.088,.972,.094,.11],[0,1.026,1.061,.081,.064]],10)
  lens(0,1.04,1.068,.085,.059,.054,weld)
  for(const s of sides){
    eye(s,.132,1.254,.804,.027)
    ear(s,.101,1.245,.66,.06,.037,.129,.117)
    if(ewe){
      sweep([[.08*s,1.343,.712,.054],[.119*s,1.435,.656,.042],[.139*s,1.497,.533,.012]],7,umber)
    }else{
      const horn=[]
      for(let j=0;j<=29;j++){
        const t=j/29,r=.29-.159*t,a=.093+5.56*t
        const w=(.087-.07*t)*(j%2?.921:1.037)
        horn.push([s*(.107+.173*t),1.265+sin(a)*r,.567+cos(a)*r,w,.93*w])
      }
      sweep(horn,8,edge)
    }
    for(const front of [false,true]){
      const f=front?.384:-.493,step=s*(front?.093:-.105)*cos(index*2)
      leg(a,s,.155,[[.834,f,1,1.37],[.559,f+(front?-.021:.082),.753],
        [.354,f+(front?0:-.054)+step*.21,.381],[.127,f+step*.73,.241],[.048,f+step,.315]],.144,true)
    }
  }
  sweep([[0,.929,-.624,.06],[0,.825,-.784,.071],[0,.687,-.726,.024]],6,edge)
}

function tusked(a,tag,index){
  const {hull,sweep,lens,eye,ear,fringe}=a
  const tapir=tag==='tapir'
  hull([[-.922,.656,.107,.124],[-.807,.713,.282,.347],[-.524,.747,.346,.426],
    [-.232,.752,.383,.433],[.191,.703,.33,.384],[.444,.716,.29,.323],[.649,.749,.21,.253]],12)
  sweep([[0,.809,.376,.264],[0,.811,.614,.209,.234],[0,.763,.818,.188,.212],
    [0,.691,.997,.137,.145],[0,.629,1.163,.102,.091]],10)
  sweep([[0,.608,.782,.132,.131],[0,.549,1.004,.096,.071],[0,.546,1.138,.084,.043]],8,oxide)
  if(tapir)sweep([[0,.791,.907,.136],[0,.728,1.141,.104],[0,.609,1.249,.076],
    [.031,.448,1.279,.064],[.037,.376,1.34,.066]],8,umber)
  else lens(0,.64,1.168,.115,.083,.057,weld)
  for(const s of sides){
    eye(s,.168,.831,.848,.032)
    ear(s,.12,.932,.679,.141,.071,.099,.072)
    if(!tapir)sweep([[s*.092,.537,1.014,.032],[s*.138,.606,1.064,.024],[s*.152,.692,1.103,.006]],6,edge)
    for(const front of [false,true]){
      const f=front?.476:-.601,k=(front?.132:-.158)*s*cos(index*.73)
      leg(a,s,.192,[[.698,f,1,1.24],[.483,f+(front?0:.128),.81],[.291,f+k*.56-.046,.463],
        [.126,f+k*.894-.036,.32],[.057,f+k,.41]],.17,true)
    }
    if(!tapir)fringe([s*.179,.856,.647],[s*.286,.586,.302],-.03*s,-.058,-.146,8,.047)
  }
  fringe([0,.976,.612],[0,1.147,-.502],0,.089,-.154,15,.051)
  sweep([[0,.846,-.798,.052],[0,.665,-.946,.036],[.051,.518,-.965,.023]],6,umber)
}

function tortoise(a,index){
  const {sweep,eye,hull}=a
  // Each carapace plate is pressed out from its neighbours. The radiating
  // ridges follow the crown rather than a flat grid on a rounded shell.
  const dome=(angle,r,h=0)=>[.856*r*cos(angle),.627+.694*Math.sqrt(1-r*r)+h,1.163*r*sin(angle)]
  const up=new THREE.Vector3(0,1,0)
  sweep([[0,.327,0,.559,.893],[0,.495,0,.792,1.071],[0,.592,0,.903,1.203],
    [0,.625,0,.9,1.215],[0,.676,0,.853,1.162],[0,.972,0,.729,.99],
    [0,1.204,0,.465,.628],[0,1.321,0,.113,.164]],18,rust,up)
  for(const [r,n] of [[.43,7],[.803,12],[.976,18]]){
    const seam=[]
    for(let j=0;j<=n*2;j++){
      const angle=tau*j/(n*2)+r
      seam.push([...dome(angle,r+(j%2?.009:-.014),.015),.016])
      if(!(j%2)&&j<2*n){
        const q=r<.5?.19:r<.9?.444:.817
        sweep([[...dome(angle,q,.012),.014],[...dome(angle+.067,(r+q)/2,.033),.018],
          [...dome(angle,r,.021),.013]],4,umber)
      }
    }
    sweep(seam,4,weld)
  }
  const y=.81-.144*(index%2)
  sweep([[0,.603,.702,.247],[0,.581,1.075,.189],[0,y,1.319,.141],
    [0,y+.115,1.49,.158]],9,umber)
  hull([[1.305,y+.097,.078,.069],[1.464,y+.155,.195,.163],[1.617,y+.138,.168,.127],
    [1.745,y+.091,.129,.089],[1.783,y+.064,.069,.042]],10)
  for(const s of sides){
    eye(s,.143,y+.197,1.614,.034)
    sweep([[.16*s,y+.102,1.554,.012],[.131*s,y+.069,1.701,.012],[.026*s,y+.047,1.777,.008]],4,weld)
    for(const front of [true,false]){
      const f=front?.647:-.668,step=front?.199:-.172
      sweep([[s*.375,.611,f,.214],[s*.611,.466,f+step*.69,.2],
        [s*.692,.294,f+step,.176],[s*.671,.089,f+step*1.35,.169],
        [s*.671,0,f+step*1.35,.151]],8,oxide)
      for(let i=-1;i<=1;i++){
        const x=.674*s+i*.083
        sweep([[x,.112,f+step*1.4+.086,.045],[x,.046,f+step*1.44+.197,.011]],5,edge)
      }
    }
  }
}

function sloth(a,id,index){
  const {sweep,lens,eye,ear,fringe}=a
  const down=id===13,low=id===14||id===19&&index
  const y=down?.529:low?1.347:2.345,f=down?1.23:low?1.092:.349
  const hip=down?.538:low?1.122:.905
  sweep([[0,hip-.197,-.814,.226,.262],[0,hip,-.542,.589,.621],
    [0,hip+.146,-.177,.635,.619],[0,y*.658+hip*.342,f*.52,.535,.516],
    [0,y,f,.436,.482],[0,y+.178,f+.234,.312,.346],
    [0,y+.315,f+.459,.237,.237]],13)
  sweep([[0,hip,-.616,.316],[0,hip*.557,-1.037,.278],[.099,.204,-1.541,.206],
    [.235,.109,-2.022,.095],[.36,.046,-2.353,.033]],9,umber)
  sweep([[0,y+.297,f+.278,.178,.192],[0,y+.373,f+.49,.285,.282],
    [0,y+.389,f+.728,.251,.239],[0,y+.311,f+.996,.189,.169],
    [0,y+.293,f+1.103,.096,.133]],10)
  lens(0,y+.354,f+1.063,.162,.105,.084,weld)
  for(const s of sides){
    ear(s,.137,y+.547,f+.448,.116,.071,.109,.077)
    eye(s,.231,y+.438,f+.749,.041)
    const toe=down?-.03:-.274+s*.133
    sweep([[s*.284,hip,-.55,.347],[s*.475,hip*.654,-.385,.289],
      [s*.444,.303,toe-.07,.194],[s*.428,.139,toe+.158,.147],
      [s*.425,.112,toe+.39,.128,.096]],9,oxide)
    const v=down||low?.154:y+.413*s
    const u=f+(down?.57:low?.623:1.31)
    sweep([[s*.247,y,f-.044,.328],[s*.532,y-.154,f+.128,.263],
      [s*.638,(v+y)*.5-.185,f+.372,.222],[s*.579,v,u-.266,.151],
      [s*.539,v,u,.144,.12]],9,oxide)
    for(let k=-1;k<=1;k++){
      const x=s*.539+k*.085
      sweep([[x,v,u-.098,.049],[x,v+.028,u+.123,.041],
        [x,Math.max(.063,v-.084),u+.229,.028],[x,Math.max(.022,v-.213),u+.202,.007]],6,edge)
      sweep([[s*.426+k*.081,.116,toe+.336,.052],[s*.426+k*.08,.046,toe+.547,.014]],5,edge)
    }
    fringe([s*.51,hip+.129,-.661],[s*.421,y+.054,f],s*.104,-.316,-.119,16,.092)
    fringe([s*.479,y+.111,f+.084],[s*.584,v+.065,u-.157],s*.061,low||down?-.183:-.276,-.09,10,.068)
  }
  fringe([0,y+.413,f+.774],[0,y+.25,f+.91],.021,-.378,-.133,7,.092)
  if(id===14){
    lens(0,1.891,-.006,.318,.309,.653)
    lens(0,2.11,.523,.189,.176,.205,rust)
    lens(0,2.108,.712,.121,.088,.108,umber)
    for(const s of sides){
      eye(s,.156,2.168,.559,.027)
      for(const k of sides)sweep([[s*.116,1.975,k*.31,.104],[s*.35,1.865,k*.339,.081],
        [s*.437,1.597,k*.313,.072]],7,umber)
    }
  }
}

function cat(a,id,index){
  const {sweep,hull,lens,eye,ear,fringe}=a
  const perch=id===30,attack=id===31,ride=id===34,low=id===32,fight=id===35
  if(ride||attack)horse(a,id,index)
  if(perch){
    const axis=new THREE.Vector3(0,1,0)
    sweep([[0,0,-.115,.822,1.39],[.09,.246,-.074,.791,1.24],[-.046,.52,0,.58,1.091],
      [-.126,.599,-.014,.422,.973]],8,umber,axis)
  }
  const base=ride?1.427:perch?.57:0
  const hip=(low?.422:ride?.334:.734)+base
  const shoulder=(fight?1.525:attack?1.461:low?.332:ride?.517:.769)+base
  const offset=attack?-1.373:0
  const x=attack?.323:0
  const angle=Math.atan2(shoulder-hip,1.111)
  const profile=[[-.796,.16,.13],[-.661,.258,.241],[-.476,.299,.288],
    [-.262,.254,.234],[-.036,.236,.233],[.176,.289,.313],[.425,.304,.328],
    [.612,.25,.281],[.699,.178,.203]]
  sweep(profile.map(([f,w,r])=>[x,hip+(f+.541)*sin(angle),f*cos(angle)+offset,w,r]),
    12,rust,new THREE.Vector3(0,sin(angle),-cos(angle)))
  const f=offset+.476*cos(angle),y=shoulder
  const hy=y+(fight?.284:ride?-.074:low?.107:.221)
  const hf=f+(fight?.206:.398)
  sweep([[x,hip+.79*sin(angle),offset+.138,.196],[x,y,f,.24,.284],
    [x,hy,hf-.127,.175,.201],[x,hy+.047,hf,.182,.174],
    [x,hy+.024,hf+.117,.171,.143],[x,hy-.052,hf+.219,.138,.097]],11)
  lens(x,hy-.031,hf+.253,.088,.048,.063,cut)
  sweep([[x,hy-.07,hf-.038,.113,.111],[x,hy-.198,hf+.049,.107,.054],
    [x,hy-.235,hf+.181,.084,.043]],8,oxide)
  for(const s of sides){
    const u=x+.139*s
    sweep([[u,hy+.091,hf-.119,.081,.049],[u+s*.03,hy+.211,hf-.166,.068,.051],
      [u+s*.041,hy+.258,hf-.152,.029,.025]],7,umber)
    lens(u,hy+.074,hf+.143,.029,.029,.034,cut)
    sweep([[u+s*.012,hy+.123,hf+.021,.028],[u,hy+.103,hf+.142,.021],
      [u-s*.034,hy+.074,hf+.182,.017]],5,edge)
    lens(x+s*.074,hy-.074,hf+.215,.084,.079,.078,oxide)
    sweep([[x+s*.089,hy-.092,hf+.218,.032],[x+s*.096,hy-.187,hf+.224,.027],
      [x+s*.098,hy-.295,hf+.212,.012],[x+s*.099,hy-.33,hf+.199,.004]],7,edge)
    fringe([u,hy+.06,hf-.002],[u,hy-.076,hf+.069],s*.066,-.11,-.109,5,.039)
    for(const front of [true,false]){
      const r=x+s*(front?.193:.184)
      const h=front?y:hip,d=front?f:offset-.519*cos(angle)
      const swipe=front&&(fight||attack)
      const v=swipe?y+s*.174:ride?(front?1.13:1.17):base+.082
      const u=swipe?f+.812:front?f+.153+s*.132+(low?.344:0):d-.025-s*.104
      const foot=r+(ride?s*.166:0)
      sweep([[r,h,d,.173,.219],[r,h-.154,d+(front?-.06:.114),.137,.147],
        [r,(h+v)/2-.077,d+(swipe?.397:front?-.06:-.084),.089],
        [foot,v+.081,u-.083,.07],[foot,v,u+.042,.074,.063]],8,oxide)
      lens(foot,v-.005,u+.113,.103,.086,.157,rust)
      for(const k of [-1,0,1])lens(foot+.054*k,v-.032,u+.228,.041,.046,.052,edge,5)
    }
  }
  sweep([[x,hip+.075,offset-.549,.077],[x-.091,hip-.026,offset-.882,.061],
    [x-.201,hip-.184,offset-1.118,.047],[x-.29,hip-.256,offset-1.353,.039],
    [x-.288,hip-.16,offset-1.531,.053],[x-.263,hip-.026,offset-1.54,.018]],8,umber)
}
