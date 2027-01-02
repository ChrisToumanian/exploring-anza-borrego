import * as THREE from 'three'
import {mammal} from './meadows-mammals.js'

// Human and mechanical studies from Galleta Meadows. Stop numbers follow
// the Under the Sun Foundation 2026 Sky Art map. Reference photographs:
// https://bruceherwig.wordpress.com/2022/10/26/borrego-springs-metal-scupltures/
// https://www.neverendingvoyage.com/borrego-springs-sculptures/
// Dimensions below are estimates. Local coordinates are [right, up,
// forward] in metres. Forward becomes -Z on assembly.
const {sin,cos,PI}=Math
const tau=2*PI,both=[-1,1]
const rust=0x965237,oxide=0x80442e,dark=0x603425,cut=0x39221a,rim=0xad6949
const V=([x,y,f])=>new THREE.Vector3(x,y,-f)
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)
const plus=(a,b)=>a.map((v,i)=>v+b[i])
const scale=(p,k)=>p.map(v=>v*k)
const polar=(p,r,a)=>plus(p,[r*cos(a),r*sin(a),0])

// One indexed surface for each steel tone. Closed folds let the back of
// an insect wing, a cuff or the brim of a hat read from either direction.
function shop(){
  const bins=new Map()
  function form(path,color=rust,n=7,axis,phase=0){
    if(!bins.has(color))bins.set(color,{position:[],index:[]})
    const {position,index}=bins.get(color),start=position.length/3
    const centres=path.map(V)
    const A=new THREE.Vector3(1,0,0),B=new THREE.Vector3(),T=new THREE.Vector3()
    for(let i=0;i<path.length;i++){
      const [,,,r,d=r]=path[i],p=centres[i]
      if(axis)T.copy(axis)
      else T.subVectors(centres[i+1]||p,centres[i-1]||p).normalize()
      if(Math.abs(A.dot(T))>.985)A.set(0,Math.abs(T.y)<.8?1:0,Math.abs(T.y)<.8?0:1)
      B.crossVectors(T,A).normalize()
      A.crossVectors(B,T).normalize()
      for(let j=0;j<n;j++){
        const t=phase+j*tau/n,u=cos(t)*r,v=sin(t)*d
        position.push(p.x+A.x*u+B.x*v,p.y+A.y*u+B.y*v,p.z+A.z*u+B.z*v)
        if(i){
          const a=start+i*n+j,b=start+i*n+(j+1)%n
          index.push(a-n,b-n,b,a-n,b,a)
        }
      }
    }
    const end=start+n*(path.length-1)
    for(let i=1;i<n-1;i++)index.push(start,start+i+1,start+i,end,end+i,end+i+1)
  }
  const y=new THREE.Vector3(0,1,0),f=new THREE.Vector3(0,0,-1)
  const post=(path,color=rust,n=9)=>form(path,color,n,y)
  const hull=(path,color=rust,n=9)=>form(path,color,n,f)
  const body=(profile,color,n)=>hull(profile.map(([f,y,w,d])=>[0,y,f,w,d]),color,n)
  function box([x,h,z],w,H,d,color=rust){
    const e=w/Math.SQRT2,l=d/Math.SQRT2
    form([[x,h-H/2,z,e,l],[x,h+H/2,z,e,l]],color,4,y,PI/4)
  }
  function oval([x,h,z],w,H,d,color=oxide,n=7){
    post([[-1,.32],[-.38,.92],[.34,1],[1,.31]].map(([i,j])=>[x,h+i*H,z,w*j,d*j]),color,n)
  }
  const wire=(path,r=.012,color=dark,n=5)=>form(path.map(p=>[...p,r]),color,n)
  const rod=(a,b,r=.012,color=dark,n=5)=>wire([a,b],r,color,n)
  function finish(){
    const root=new THREE.Group()
    for(const [color,{position,index}] of bins){
      const g=new THREE.BufferGeometry()
      g.setAttribute('position',new THREE.Float32BufferAttribute(position,3))
      g.setIndex(index)
      g.computeVertexNormals()
      root.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({color})))
    }
    return root
  }
  return {form,post,hull,body,box,oval,wire,rod,finish}
}

// Model the relief of the brow, nose, cheeks, lips and chin as separate
// hammered sheets. The same construction scales up for the freestanding
// head at stop 5, with larger weld seams and pierced ear ornaments.
function portrait(m,center,size=1,large=false){
  const P=(x,y,f)=>plus(center,scale([x,y,f],size))
  const bead=(x,y,f,w,h,d,c,n)=>m.oval(P(x,y,f),w*size,h*size,d*size,c,n)
  const rib=(path,c,n=6)=>m.form(path.map(([x,y,f,w,h=w])=>[...P(x,y,f),w*size,h*size]),c,n)
  m.post([[-.124,.047,.043,.051],[-.092,.031,.078,.083],[-.027,.005,.1,.108],
    [.04,0,.104,.113],[.097,-.006,.091,.093],[.13,-.013,.045,.055]].map(
      ([h,f,w,d])=>[...P(0,h,f),w*size,d*size]),rust,large?16:9)
  rib([[0,-.05,.113,.021,.023],[0,-.031,.133,.025,.019],[0,.033,.102,.014,.012]],rim)
  for(const s of both){
    bead(.096*s,-.016,-.011,.017,.041,.023,oxide,5)
    rib([[s*.012,.026,.109,.014],[s*.049,.034,.102,.012],[s*.082,.024,.075,.007]],oxide)
    bead(s*.046,.012,.101,.024,.007,.009,cut,5)
    if(large){
      bead(s*.061,-.026,.087,.036,.021,.018,rust,9)
      bead(s*.021,-.043,.126,.008,.004,.009,cut)
      rib([[s*.023,-.043,.126,.003],[s*.051,-.065,.088,.003],[s*.052,-.088,.072,.002]],dark)
      rib([[s*.02,.006,.108,.005],[s*.044,.004,.104,.005],[s*.074,.013,.084,.004]],rim)
      rib([[s*.078,.014,.075,.003],[s*.096,.003,.048,.002],[s*.102,-.03,.014,.002]],dark)
    }
  }
  rib([[-.04,-.071,.1,.004],[0,-.069,.117,.007],[.04,-.071,.1,.004]],dark)
  if(large)bead(0,-.081,.103,.038,.009,.011,rim)
}

function hat(m,[x,y,f],wide){
  const w=wide?.225:.13,r=wide?.199:.141
  m.post([[x,y+.062,f,w,r],[x,y+.079,f,w,r],[x,y+.087,f,.114,.134],
    [x,y+.173,f-.01,.1,.111],[x,y+.183,f-.01,.084,.101]],oxide,12)
  m.post([[x,y+.092,f,.115,.134],[x,y+.116,f,.113,.13]],dark,10)
  if(!wide)m.oval([x,y+.064,f+.126],.102,.009,.077,rim)
}

// Explicit joint positions keep each load between its carrier's hands.
function jacket(m,hip,neck){
  m.oval(hip,.198,.096,.137,oxide)
  m.form([[...hip,.172,.136],[...mix(hip,neck,.19),.18,.135],
    [...mix(hip,neck,.24),.154,.119],[...mix(hip,neck,.67),.207,.145],
    [...mix(hip,neck,.89),.227,.128],[...neck,.093,.088]],rust,10)
  m.form([[...mix(hip,neck,.19),.181,.141],[...mix(hip,neck,.24),.177,.139]],dark,9)
  m.wire([plus(hip,[0,0,.128]),plus(mix(hip,neck,.55),[0,0,.15]),plus(neck,[0,0,.078])],.009,dark)
  for(const s of both)m.wire([plus(neck,[s*.083,.012,.047]),
    plus(neck,[s*.115,-.092,.123]),plus(neck,[0,-.151,.143])],.016,rim)
}
function arm(m,shoulder,elbow,hand,robe=false){
  const cuff=mix(elbow,hand,.78)
  m.form([[...shoulder,.081],[...mix(shoulder,elbow,.47),robe?.119:.078],
    [...elbow,robe?.116:.067],[...mix(elbow,hand,.45),robe?.121:.073],
    [...cuff,robe?.133:.056]],oxide,8)
  m.form([[...cuff,.041],[...hand,.054,.043],[...mix(cuff,hand,1.33),.033,.024]],rim,7)
  m.oval(plus(hand,[.028,0,.023]),.023,.032,.021,rust,5)
}
function leg(m,seat,knee,foot){
  const ankle=plus(foot,[0,.092,0])
  m.form([[...seat,.109],[...mix(seat,knee,.55),.103],[...knee,.084],
    [...mix(knee,ankle,.4),.086],[...ankle,.063]],oxide,8)
  m.hull([[-.08,.069,.064,.056],[.03,.078,.075,.077],[.15,.061,.078,.049],
    [.218,.051,.054,.034]].map(([f,y,w,d])=>[...plus(foot,[0,y,f]),w,d]),dark,7)
  m.box(plus(foot,[0,.014,.062]),.133,.028,.265,cut)
}

function padre(m){
  // Wind lifts the long robe away from the leading sandal.
  for(const s of both)leg(m,[s*.1,.9,0],[s*.115,.46,s*.123],[s*.128,0,s*.173])
  m.post([[0,.115,0,.337,.302],[.008,.189,-.018,.324,.278],[.015,.61,-.037,.253,.215],
    [0,.972,0,.193,.164],[0,1.25,.013,.228,.183],[0,1.451,0,.259,.136],[0,1.54,0,.129,.097]],rust,14)
  for(let j=0;j<12;j++){
    const a=j*tau/12,c=cos(a),s=sin(a)
    m.form([[.337*c,.122,.302*s,.025],[.251*c,.58,.218*s-.04,.017],[.185*c,.982,.158*s,.008]],j%3?oxide:rim,5)
  }
  const waist=Array.from({length:17},(_,j)=>[.205*cos(j*PI/8),.982+.021*sin(.78*j),.174*sin(j*PI/8)])
  m.wire(waist,.019,dark)
  m.wire([[.11,.98,.131],[.135,.76,.179],[.152,.51,.203]],.015,rim)
  m.post([[0,1.38,-.081,.23,.18],[0,1.57,-.061,.163,.166],
    [0,1.756,-.051,.127,.123],[0,1.833,-.075,.065,.066]],oxide,11)
  portrait(m,[0,1.621,.112])
  m.form([[0,1.56,.192,.081,.039],[0,1.477,.197,.062,.034],[0,1.417,.206,.012]],dark)
  arm(m,[-.2,1.413,.01],[-.36,1.255,.221],[-.415,1.586,.36],true)
  arm(m,[.2,1.413,.01],[.283,1.127,.12],[.059,1.177,.389],true)
  m.box([-.418,1.204,.363],.061,2.408,.06,dark)
  m.box([-.418,2.042,.363],.576,.066,.06,oxide)
  const beads=Array.from({length:17},(_,j)=>[.064+.031*sin(j*.25),1.172-j*.024,.395+.029*sin(j*.485)])
  m.wire(beads,.006,dark,4)
  beads.forEach(p=>m.oval(p,.014,.014,.014,rim,4))
  m.box([.064,.721,.417],.021,.143,.021,dark)
  m.box([.064,.75,.417],.093,.018,.021,dark)
}

function dog(m){
  m.body([[-.41,.557,.071,.125],[-.315,.557,.13,.153],[-.111,.558,.118,.134],
    [.145,.52,.139,.197],[.32,.54,.129,.179],[.419,.64,.104,.109]],rust,10)
  m.form([[0,.536,.293,.126],[0,.711,.365,.113],[0,.771,.471,.108],[0,.743,.59,.07],[0,.735,.684,.053]],oxide,9)
  m.oval([0,.743,.688],.055,.046,.037,cut)
  m.oval([0,.661,.592],.057,.026,.092,rust)
  for(const s of both){
    m.form([[s*.083,.826,.448,.058],[s*.122,.762,.42,.061],[s*.134,.653,.394,.031],[s*.119,.608,.409,.012]],dark)
    m.oval([s*.076,.796,.531],.024,.019,.016,cut)
    const f=.301+s*.152,h=-.291-s*.119
    m.form([[s*.087,.606,.289,.082],[s*.094,.323,.259,.041],[s*.088,.102,f,.031],[s*.088,.049,f,.03]],rust)
    m.form([[s*.087,.595,-.288,.091],[s*.103,.381,-.233,.074],[s*.093,.198,h-.056,.034],[s*.09,.055,h,.032]],oxide)
    for(const z of [f,h])m.oval([s*.09,.041,z+.027],.042,.041,.071,dark)
  }
  m.form([[0,.607,-.354,.048],[.03,.562,-.491,.041],[.083,.413,-.639,.036],[.14,.445,-.723,.013]],oxide)
}

// One boot forward, the other tucked back under the kneeling prospector.
function miner(m){
  const hip=[0,.475,-.025],neck=[0,1.021,.253],head=[0,1.132,.345]
  jacket(m,hip,neck)
  leg(m,[-.11,.51,0],[-.21,.551,.39],[-.233,0,.357])
  leg(m,[.122,.467,0],[.17,.098,.247],[.175,0,-.187])
  portrait(m,head)
  hat(m,head,true)
  for(const s of both)arm(m,[s*.193,.96,.258],[s*.288,.704,.38],[s*.226,.566,.678])
  m.form([[0,1.079,.431,.077,.049],[0,.98,.43,.058,.048],[0,.923,.405,.016]],dark)
  // A rolled lip, dark inside and scattered nuggets in the pan.
  m.post([[0,.44,.678,.156],[0,.544,.678,.256],[0,.563,.678,.265],
    [0,.568,.678,.247],[0,.461,.678,.148]],oxide,14)
  for(let j=0;j<10;j++){
    const a=j*2.4,r=.122*Math.sqrt((j+1)/10)
    m.oval([r*cos(a),.478,.678+r*sin(a)],.029,.027,.022,j%4?dark:rim,4)
  }
  m.rod([.42,.023,-.3],[.42,.026,.689],.023,rim)
  m.form([[.195,.044,.69,.009],[.362,.073,.69,.032],[.42,.078,.69,.043],[.62,.023,.69,.022]],dark)
}

function fruit(m,p,scale=.039){
  for(let j=0;j<3;j++)for(let k=0;k<3-j;k++)
    m.oval(plus(p,[(k-1+j*.5)*scale*1.7,-j*1.46*scale,scale*(j%2)*.4]),scale,scale,scale,oxide,4)
}
function crate(m,p){
  m.box(p,.584,.185,.397,oxide)
  for(const s of both){
    for(const h of [-.056,.049])m.box(plus(p,[0,h,s*.204]),.623,.079,.021,rim)
    for(const d of both)m.box(plus(p,[d*.292,0,s*.204]),.041,.217,.035,dark)
  }
  for(let j=0;j<4;j++)fruit(m,plus(p,[j*.125-.189,.16,.05*cos(j*4)]),.043)
}
function farmworker(m,index){
  const picking=index%3===1,stoop=index%3===2
  const y=picking?.46:0
  const hip=[0,y+(stoop?.518:.889),0],neck=[0,hip[1]+(stoop?.495:.577),stoop?.295:.107]
  const head=plus(neck,[0,.105,.046])
  jacket(m,hip,neck)
  portrait(m,head)
  hat(m,head,picking)
  for(const s of both){
    const d=stoop?(s<0?-.044:.162):0
    leg(m,plus(hip,[s*.096,0,0]),[s*.156,hip[1]-.378+d,stoop?.262:.131],
      [s*.142,y+(picking&&s<0?.231:0),picking?.015-.05*s:stoop&&s<0?-.119:.078*s])
  }
  if(picking){
    // A lean-to ladder, gnarled vine and bunches hanging below the trellis.
    for(const s of both)m.rod([s*.323,0,-.23],[s*.323,1.55,.452],.028,oxide)
    for(let j=1;j<=6;j++){
      const f=-.22+j*.101
      m.rod([-.323,.23*j,f],[.323,.23*j,f],.024,rim)
    }
    m.form([[0,0,.875,.079],[.046,.636,.834,.063],[-.082,1.36,.794,.082],[0,1.91,.806,.043]],oxide)
    for(const s of both){
      m.wire([[0,1.51,.795],[.29*s,1.78,.71],[.59*s,1.67,.744],[.84*s,1.829,.786]],.039,dark)
      arm(m,[s*.198,1.843,.093],[s*.27,1.633,.29],[s*.251,1.734,.636])
      for(let j=0;j<3;j++){
        const u=(.18+.229*j)*s,h=j===1?1.712:1.785
        m.rod([u,h-.06,.739],[u,h+.122,.686],.013,dark,4)
        m.form([[u,h,.726,.025],[u+.056,h+.082,.668,.089,.029],[u+.097,h+.17,.61,.008]],rust,5)
        fruit(m,[u,h-.082,.699],.033)
      }
    }
  }else if(stoop){
    for(const s of both)arm(m,[.186*s,.931,.285],[s*.311,.698,.424],[s*.298,.478,.624])
    crate(m,[0,.467,.632])
    crate(m,[-.726,.107,.435])
    crate(m,[-.726,.332,.435])
  }else{
    arm(m,[-.192,1.386,.116],[-.31,1.101,.072],[-.361,.847,.211])
    arm(m,[.192,1.386,.116],[.31,1.123,.163],[.089,1.108,.379])
    m.post([[-.368,.246,.206,.151],[-.368,.613,.206,.183],[-.368,.63,.206,.194],
      [-.368,.641,.206,.177],[-.368,.33,.206,.142]],rust,11)
    m.wire(Array.from({length:11},(_,i)=>[-.365+.185*cos(i*PI/10),.614+.24*sin(i*PI/10),.215]),.011,dark)
    for(let j=0;j<3;j++)fruit(m,[-.463+j*.092,.65,.211],.034)
  }
}

function tack(m,ride){
  m.body([[-.41,1.385,.272,.102],[-.304,1.438,.311,.163],
    [.207,1.439,.286,.136],[.345,1.502,.21,.133]],dark)
  for(const s of both){
    m.box([s*.322,1.218,.01],.074,.423,.677,oxide)
    m.wire([[s*.236,1.563,.156],[s*.364,1.293,.147],[s*.391,1.052,.118],[s*.311,.882,.056]],.027,cut)
    if(!ride){
      m.box([s*.445,1.179,.024],.297,.481,.737,rust)
      for(const d of both){
        m.box([s*.447,1.427,d*.217],.31,.036,.067,cut)
        m.box([s*.599,1.176,d*.217],.017,.474,.064,dark)
      }
      const w=s*.405
      m.form([[w,1.498,-.416,.111],[w,1.513,-.286,.156],[w,1.51,.303,.149],[w,1.499,.43,.122]],oxide)
      m.wire([[s*.126,1.54,1.51],[s*.181,1.19,1.121],[s*.322,1.075,.553],[s*.446,1.396,.362]],.012,dark)
    }
  }
  if(!ride){
    m.rod([-.568,1.592,0],[.588,1.592,0],.154,rust,9)
    for(const s of both)m.rod([s*.341,1.589,0],[s*.401,1.589,0],.163,dark,9)
    return
  }
  const hip=[0,1.566,0],neck=[0,2.122,-.037],head=[0,2.238,-.016]
  jacket(m,hip,neck)
  portrait(m,head)
  hat(m,head,true)
  for(const s of both){
    leg(m,[s*.177,1.563,0],[s*.395,1.292,.262],[s*.412,.891,.226])
    m.wire([[s*.321,1.471,.16],[s*.459,1.021,.229],[s*.479,.891,.286],[s*.34,.867,.304],[s*.344,1.073,.253]],.018,rim)
    m.wire([[s*.125,1.54,1.51],[s*.204,1.416,1.24],[s*.157,1.459,.814],[-.119,1.826,.389]],.011,dark)
  }
  arm(m,[-.201,2.044,-.018],[-.272,1.841,.146],[-.119,1.826,.389])
  arm(m,[.201,2.044,-.018],[.323,1.856,.081],[.428,2.109,.279])
  m.rod([.428,1.1,.279],[.428,3.628,.279],.026,rust)
  m.oval([.428,3.692,.279],.059,.103,.058,rim)
  const fly=Array.from({length:14},(_,j)=>[.428+.11*sin(j*.71),
    3.226+.006*j+.037*sin(.44*j),.281-.092*j,.019,.383-.002*j])
  m.form(fly,oxide,4,new THREE.Vector3(0,0,1),PI/4)
  for(const s of both)m.wire(fly.map(([x,y,f,,h])=>[x,y+s*h/Math.SQRT2,f]),.01,rim,4)
}

// Overlapping abdominal shields, paired articulated chelae and a raised
// five-section tail. The opening between the claws survives at a distance.
function scorpion(m){
  m.body([[-1.526,1.101,.302,.259],[-1.021,1.128,.646,.347],
    [.104,1.221,.784,.412],[.772,1.246,.676,.382],[1.212,1.215,.427,.255]],dark,10)
  for(let i=0;i<8;i++){
    const v=i/7,f=-1.518+v*2.193,y=1.09+.144*v,w=.42+.372*sin(v*2.35),h=.25+.196*sin(v*2.28)
    m.body([[f,y,w*.82,h*.83],[f+.049,y,w,h],[f+.209,y+.013,w*1.05,h*1.042],
      [f+.291,y,w*.89,h*.78]],i%2?oxide:rust,10)
  }
  m.body([[.826,1.25,.633,.422],[1.169,1.217,.545,.337],[1.335,1.192,.319,.206]],oxide)
  for(const s of both){
    m.oval([s*.269,1.467,1.102],.116,.115,.149,dark)
    m.form([[s*.118,1.138,1.186,.126],[s*.141,1.088,1.372,.107],[s*.07,1.148,1.482,.019]],rim)
    // Four pairs of legs. Each knee bends outside the body and each
    // foot plants independently instead of sharing a radial spoke.
    for(let j=0;j<4;j++){
      const f=-1.165+j*.542,reach=1.061+.49*sin(j*.95),d=(j-1.53)*.46+s*.07
      const t=reach+.429,q=f+d
      m.form([[s*.38,1.041,f,.139],[s*(reach-.278),1.023,f+d*.26,.118],
        [s*reach,1.498,q,.146],[s*(reach+.145),1.316,q+.084*d,.094],
        [s*t,.591,q+.218*d,.066],[s*(t+.168),.109,q+.268*d,.048],
        [s*(t+.302),.026,q+.39*d,.025]],j%2?rust:oxide,6)
      m.oval([s*reach,1.484,q],.156,.158,.128,dark,5)
    }
    const y=1.29+.24*s
    m.form([[s*.476,1.257,.655,.204],[s*.991,1.067,.748,.196],[s*1.418,.952,1.155,.135],
      [s*1.588,y+.016,1.927,.192],[s*1.514,y+.178,2.099,.142]],rust,8)
    m.form([[s*1.551,y+.126,1.918,.145],[s*1.494,y+.209,2.164,.286,.334],
      [s*1.41,y+.212,2.49,.335,.381],[s*1.302,y+.164,2.624,.203]],oxide,9)
    for(const d of both){
      m.form([[s*1.37,y+.206+d*.163,2.403,.151],[s*(1.239+d*.117),y+.224+d*.299,2.709,.131],
        [s*(1.067+d*.188),y+.214+d*.307,3.023,.104],[s*(.891+d*.152),y+.195+d*.149,3.187,.023]],rust,7)
      for(let k=0;k<3;k++){
        const f=2.734+.113*k,x=1.233-.073*k+d*.153
        m.form([[s*x,y+.222+d*.214,f,.046],[s*x,y+.222+d*.113,f+.022,.009]],dark,4)
      }
    }
  }
  const joints=[[0,1.122,-1.353],[.021,1.296,-2.233],[.044,2.189,-2.821],
    [.103,3.262,-2.801],[.135,4.039,-2.146],[.175,4.133,-1.139]]
  for(let i=0;i<5;i++){
    const a=joints[i],b=joints[i+1],r=.302-i*.018
    m.form([[...a,r*.65],[...mix(a,b,.207),r],[...mix(a,b,.726),r*.917],
      [...mix(a,b,.975),r*.72],[...mix(a,b,1.027),r*.552]],i%2?oxide:rust,9)
    m.form([[...mix(a,b,.04),r*.857],[...mix(a,b,.105),r*.896]],dark,9)
  }
  m.form([[.175,4.133,-1.139,.128],[.15,4.076,-.885,.263],[.102,3.87,-.647,.292],
    [.062,3.625,-.558,.171],[.024,3.353,-.613,.082],[0,3.039,-.823,.008]],dark,10)
}

function grasshopper(m){
  m.body([[-1.938,1.097,.062,.121],[-1.247,1.168,.285,.272],[-.261,1.334,.462,.377],
    [.426,1.469,.471,.48],[.941,1.549,.365,.405]],oxide,11)
  for(let i=0;i<7;i++){
    const f=-1.831+i*.26,y=1.127+i*.048,w=.112+i*.047
    m.body([[f,y,w,.17+i*.032],[f+.149,y+.012,w+.054,.2+i*.032],
      [f+.181,y+.016,w+.046,.173+i*.032]],i%2?rust:dark,8)
  }
  m.body([[.378,1.571,.531,.495],[.562,1.598,.543,.521],[.95,1.581,.414,.491]],rust,11)
  m.post([[0,1.134,1.259,.139,.184],[0,1.45,1.212,.419,.362],
    [0,1.898,1.118,.386,.359],[0,2.051,1.066,.2,.212]],rust,10)
  for(const s of both){
    m.oval([s*.335,1.79,1.284],.169,.223,.154,dark,8)
    m.oval([s*.374,1.793,1.314],.142,.184,.14,rim,7)
    m.form([[s*.188,1.923,1.359,.043],[s*.38,2.448,1.906,.034],
      [s*.72,2.937,2.59,.025],[s*1.058,3.076,3.126,.009]],dark,6)
    m.form([[s*.144,1.301,1.479,.078],[s*.174,1.211,1.655,.053],[s*.078,1.209,1.794,.018]],dark)
    // Two folded wing covers and a branching pattern of raised veins.
    m.hull([[s*.121,1.114,-2.046,.048,.053],[s*.273,1.35,-1.25,.088,.173],
      [s*.446,1.544,-.22,.115,.265],[s*.406,1.685,.564,.133,.316]],oxide,8)
    m.wire([[s*.156,1.13,-2.016],[s*.359,1.346,-1.25],[s*.546,1.583,-.193],[s*.499,1.702,.554]],.019,rim)
    for(let i=0;i<6;i++){
      const f=-1.287+i*.292,y=1.353+i*.058,x=.351+.18*sin(i*.402)
      m.rod([s*x,y,f],[s*(x-.062),y+.106,f-.292],.013,dark,4)
    }
    for(let j=0;j<2;j++){
      const f=.923-j*.56,reach=1.721-j*1.665+.08*s
      m.form([[s*.224,1.329,f,.127],[s*.684,1.377,f+.091,.097],
        [s*.799,.97,reach-.205,.07],[s*.961,.105,reach,.048],
        [s*1.034,.037,reach+.224,.031]],rust,6)
    }
    // Broad folded femur and spiny paired hind shins.
    m.form([[s*.416,1.223,.229,.113],[s*.588,1.508,-.109,.222,.154],
      [s*.708,2.05,-.819,.258,.153],[s*.831,2.507,-1.367,.152,.116],
      [s*.856,2.526,-1.469,.089]],rust,9)
    m.rod([s*.689,1.563,-.119],[s*.969,2.514,-1.438],.029,rim)
    const top=[s*.856,2.526,-1.469],ankle=[s*1.267,.119,-1.114]
    m.form([[...top,.127],[...mix(top,ankle,.26),.088],[...ankle,.059],[s*1.331,.053,-.668,.047]],oxide)
    for(let j=0;j<11;j++){
      const q=mix(top,ankle,.142+j*.066)
      m.form([[...q,.037],[...plus(q,[s*.091,.072,-.099]),.006]],dark,4)
    }
  }
}

// The freestanding face at stop 5 has a low base and a radial crown of
// individually folded vanes. Their backing bends away from the cheeks.
function headdress(m){
  m.post([[0,0,0,.557,.478],[0,.224,.053,.683,.561],[0,.558,.008,.731,.661]],dark,13)
  portrait(m,[0,.974,.054],7.42,true)
  m.post([[0,1.309,0,.793,.848],[0,1.474,0,.778,.796],[0,1.593,-.011,.728,.714]],oxide,18)
  for(let j=-8;j<=8;j++){
    const a=PI/2-j*.144
    const P=(r,t,b)=>[r*cos(a)-t*sin(a),1.153+r*sin(a)+t*cos(a),b]
    const h=1.76+.093*cos(j*2.14)-.0048*j*j
    const color=j%3?oxide:rust
    const base=P(.69,0,-.137),tip=P(h,.093,-.687+.059*cos(j*1.42))
    // A narrowing outline gives an asymmetric, pointed outer silhouette.
    m.form([[...base,.044,.053],[...P(.946,-.041,-.228),.104,.065],
      [...P(h*.79,-.024,-.415),.127,.055],[...P(h*.94,.042,-.566),.082,.041],
      [...tip,.008,.009]],color,6)
    m.wire([P(.789,0,-.111),P(h*.79,-.011,-.356),tip],.014,rim,4)
    const k=j*.172
    m.oval([.771*sin(k),1.429,.829*cos(k)],.054,.057,.042,j%2?rim:dark,5)
  }
  for(const s of both){
    m.form([[s*.604,1.461,.305,.155],[s*.782,1.379,.175,.233],
      [s*.819,.917,-.192,.151],[s*.738,.343,-.309,.182],[s*.663,.053,-.201,.131]],dark,8)
    for(let j=0;j<4;j++){
      const r=.638+.073*j
      m.wire([[s*r,1.463,.231],[s*(r+.161),1.078,.221-j*.103],
        [s*(r+.044),.53,.17-j*.147],[s*(r-.024),.107,-.109-j*.086]],.032,oxide)
    }
    const center=[s*.812,.612,.207]
    m.rod([s*.749,.908,.042],[s*.823,.866,.229],.038,rim)
    m.wire(Array.from({length:17},(_,j)=>plus(center,[.098*cos(tau*j/16),.256*sin(tau*j/16),0])),.022,rim,5)
  }
}

// A separate static welded-steel study of the lifted 1946 vehicle.
// The rock pile, wheel discs, grille slots, windshield and figures are
// built directly here. The driveable vehicle is unrelated.
function willys(){
  const rock=shop(),m=shop(),pitch=.463,axle=1.071
  const roof=f=>axle+Math.tan(pitch)*f-.389
  for(let j=0;j<5;j++)for(let i=0;i<3;i++){
    const f=(j-2)*.574+.084*sin(3*i+j)
    const x=(i-1)*.568+.057*cos(i+3*j),r=.486+.102*sin(1.6*i+2.3*j)
    const h=roof(f)+.028*cos(i*4+j)
    rock.post([[x,-.054,f,r*1.28,r*1.019],[x+.059,h*.56,f-.055,r,r*.911],
      [x-.08,h*.924,f-.037,.77*r,.791*r],[x,h,f,.454*r,.56*r]],
      [0x806751,0x79624a,0x947862,0x82614e][(i+j*2)%4],6)
  }
  m.box([0,.134,0],1.133,.192,2.866,dark)
  m.box([0,.272,-.573],1.354,.119,1.798,oxide)
  m.box([0,.423,-1.349],1.507,.545,.108)
  m.box([0,.389,1.314],1.243,.612,.167,oxide)
  m.box([0,.598,.81],1.177,.219,1.183)
  m.box([0,.205,1.513],1.712,.115,.124,dark)
  m.box([0,.103,-1.458],1.736,.115,.124,dark)
  for(let j=-3;j<=3;j++)m.box([j*.095,.421,1.402],.056,.427,.021,cut)
  for(const s of both){
    m.hull([[s*.474,.524,1.376,.141],[s*.474,.524,1.468,.126]],rim,11)
    m.hull([[s*.474,.524,1.466,.102],[s*.474,.524,1.48,.091]],dark,10)
    m.box([s*.702,.451,-.948],.081,.518,.84)
    m.box([s*.683,.36,.208],.077,.401,.384)
    m.box([s*.726,.457,.972],.336,.088,.978)
    m.box([s*.699,.176,-.026],.39,.058,.873,oxide)
    m.rod([s*.662,.649,.232],[s*.662,1.39,.116],.036,dark)
    for(const f of [-1.011,1.011]){
      const X=x=>[s*x,0,f]
      m.form([[...X(.515),.332],[...X(.546),.403],[...X(.774),.403],
        [...X(.814),.362]],dark,14)
      m.form([[...X(.803),.261],[...X(.842),.233]],oxide,12)
      m.rod(X(.838),X(.887),.102,rim,8)
      for(let i=0;i<14;i++){
        const a=i*tau/14,P=(x,b)=>[s*x,.399*cos(a+b),f+.399*sin(a+b)]
        m.rod(P(.559,0),P(.759,.072),.033,i%2?oxide:dark,4)
      }
    }
    // Passenger and driver silhouettes, sitting behind the windscreen.
    const x=s*.294
    m.box([x,.543,-.524],.532,.632,.104,dark)
    m.post([[x,.489,-.381,.184,.14],[x,.849,-.391,.221,.159],[x,1.004,-.373,.18,.114],
      [x,1.092,-.351,.073,.065]],oxide,7)
    m.oval([x,1.186,-.336],.115,.147,.133,rust)
    m.oval([x,1.302,-.341],.156,.05,.169,dark)
    m.rod([x,1.192,-.228],[x,1.151,-.168],.033,rim)
    for(const d of both)m.form([[x+.176*d,.964,-.394,.075],[x+.234*d,.795,-.196,.062],
      [x+.156*d,s<0?.908:.752,-.025,.044]],rust,6)
  }
  m.box([0,1.407,.114],1.401,.055,.057,oxide)
  m.box([0,.69,.224],1.401,.075,.069,oxide)
  m.rod([0,.699,.21],[0,1.394,.119],.019,dark)
  m.wire(Array.from({length:15},(_,j)=>polar([-.296,.886,-.028],.174,j*tau/14)),.019,dark)
  const group=rock.finish(),body=m.finish()
  body.rotation.x=pitch
  body.position.y=axle
  group.add(body)
  return group
}

export function figure(tag,id,index=0){
  if(tag==='jeep')return willys()
  const m=shop()
  if(tag==='padre')padre(m)
  else if(tag==='dog')dog(m)
  else if(tag==='miner')miner(m)
  else if(tag==='farmworker')farmworker(m,index)
  else if(tag==='scorpion')scorpion(m)
  else if(tag==='grasshopper')grasshopper(m)
  else if(tag==='head')headdress(m)
  else if(tag==='rider'||tag==='mule')tack(m,tag==='rider')
  else throw new RangeError('Unknown Meadows figure '+tag)
  const root=m.finish()
  if(tag==='rider'||tag==='mule')root.add(mammal('horse',id,index))
  return root
}
