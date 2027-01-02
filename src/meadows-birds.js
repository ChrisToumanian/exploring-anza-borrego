import * as THREE from 'three'
import { foundry } from './meadows-mammals.js'

// Plated bird and theropod studies. Local x, height, forward (maps to -Z).
// Diagnostic poses and size references are described in docs/meadows.md.
const { PI, sin, cos } = Math
const steel=0x985538, rust=0x83452e, deep=0x623420, lip=0xaf6b45, shadow=0x40251c
const both=[-1,1]
const vertical = new THREE.Vector3(0,1,0)

function nest(a, x, z, r, h, eggs) {
  const { sweep, lens } = a
  sweep([[x,-.06,z,r*.56],[x,h*.54,z,r*.82],[x,h,z,r*.94]],12,deep,vertical)
  // Short skew chords criss-cross around the nest with exposed broken ends.
  for (let j=0;j<23;j++) {
    const y=h*(.42+.57*j/22), p=j*2.4, rad=r*(.74+.28*j/22)
    const pos=(t,dy,w)=>[x+rad*cos(p+t), y+dy, z+rad*sin(p+t), w*r]
    sweep([pos(-.91,-.06,.023),pos(-.14,.07,.054),pos(.76,.04*sin(j),.026)],4,j%2?rust:steel)
  }
  if (eggs) for (let j=0;j<4;j++)
    lens(x+cos(j*1.64)*r*.38,h+.09,z+sin(j*1.64)*r*.43,.136,.142,.21,lip)
}

function windgod(a, diving) {
  const { hull, sweep, lens, eye } = a
  if (diving) {
    // Torsion of the support and an outstretched peccary beneath the talons.
    for (let j=0;j<6;j++) {
      const t=j*PI/3
      sweep([[.63*cos(t),-.07,.47*sin(t),.05],[.28*cos(t+1),.7,.22*sin(t+1),.064],
        [.3*cos(t+2),1.27,.23*sin(t+2),.035]],5,j%2?deep:rust)
    }
    sweep([[-.81,1.39,.06,.1],[-.62,1.4,.08,.24],[-.16,1.31,.1,.33],[.39,1.27,.08,.27],
      [.64,1.23,.11,.21],[.91,1.08,.12,.09]],9,deep)
    for (const s of both) {
      for (const f of [-.12,.28])
        sweep([[s*.42,1.22,f,.085],[s*.52,1.03,f,.068],[s*.75,.89+f*.33,f+.06,.03]],5,rust)
      sweep([[.59,1.31,.1+s*.113,.058],[.48,1.62,.09+s*.159,.01]],5,steel)
    }
  } else {
    nest(a,0,0,1.2,.66,false)
    for (const s of both) {
      const x=s*.53
      sweep([[x,.5,.44,.18],[x,.89,.61,.24],[x,1.24+.08*s,.63,.124]],7,rust)
      lens(x,1.27+.08*s,.64,.18,.16,.19,steel)
      sweep([[x,1.32+.08*s,.76,.095],[s*.44,1.44+.08*s,.94,.015]],6,deep)
    }
  }
  const y=diving?2.66:1.76
  for (const s of both) {
    sweep([[s*.229,y-.185,-.08,.155],[s*.298,y-.594,-.18,.087],[s*.26,y-1.01,.067,.078]],7,deep)
    for (let t=-1;t<=1;t++)
      sweep([[s*.26,y-1,.067,.051],[s*.26+t*.112,y-1.076,.275,.053],[s*.26+t*.107,y-1.237,.296,.008]],5,shadow)
  }
  hull([[-.95,y+.24,.16,.12],[-.62,y+.08,.31,.22],[-.16,y,.408,.364],[.28,y+.061,.36,.39],
    [.56,y+.185,.198,.244],[.74,y+.3,.154,.157]],11)
  const hy=y+(diving?.16:.43)
  sweep([[0,y+.18,.46,.206],[0,y+.32,.63,.223],[0,hy,.831,.177]],8,rust)
  lens(0,hy,.838,.22,.21,.249,steel,9)
  sweep([[0,hy,.956,.123],[0,hy-.014,1.14,.102],[0,hy-.11,1.245,.054],[0,hy-.21,1.222,.012]],7,deep)
  sweep([[0,hy-.095,.969,.081],[0,hy-.172,1.155,.021]],6,lip)
  for (const s of both) eye(s,.183,hy+.059,.92,.044)
  for (let j=-4;j<=4;j++)
    sweep([[j*.045,y+.179,-.696,.071,.051],[j*.089,y+.236,-1.17,.121,.034],
      [j*.125,y+.126,-1.623+.017*j*j,.061,.017]],4,j%2?steel:rust)

  for (const s of both) {
    // Span and rise vary together. The bird over the nest fans its wings up.
    const angle=(diving?.53:1.115)+s*.087
    const wing=(along,up,forward,w,h)=>[
      s*(.2+cos(angle)*along-sin(angle)*up),
      y+.09+sin(angle)*along+cos(angle)*up,forward,w,h,
    ]
    sweep([wing(0,0,.02,.219,.33),wing(.44,.146,-.09,.213,.482),wing(1.12,.224,.061,.145,.454),
      wing(1.62,.13,.195,.102,.355),wing(2.16,.096,.219,.043,.166)],8,steel)
    for (let j=0;j<14;j++) {
      const t=j/13, outer=t>.5, w=outer?.105:.13
      const origin=.19+1.86*t, startF=outer?-.19+.66*(t-.5):-.26
      const length=outer?.41+.32*sin((t-.5)*PI*2):.022
      sweep([wing(origin,.112,startF,.055,.063),
        wing(origin+.173+length*.28,.092,startF-.415,.042,w),
        wing(origin+length+.22,.024,startF-.854+.33*t,.015,w*.14)],4,[rust,deep,steel][j%3])
    }
    for (let j=0;j<10;j++) {
      const k=.278+.162*j
      sweep([wing(k,.227,.108,.044,.089),wing(k+.157,.319,.018,.038,.108),
        wing(k+.393,.118,-.496+.021*j,.012,.034)],4,j%3?steel:lip)
    }
  }
}

function dinosaur(a, tag, id, index) {
  const { sweep,hull,lens,eye }=a
  const sail=tag==='spinosaurus', horns=tag==='carnotaurus', rex=tag==='tyrannosaurus'
  const raptor=id===26||id===45, slim=raptor||sail
  const width=raptor?.65:sail?.87:1
  const y=2.38, angle=sin(2.2*index+id)
  // Tail counterbalances a leaning shoulder, with an offset tip on each pose.
  sweep([[angle*.99,y-.77,-5.48,.033],[angle*.718,y-.84,-4.36,.108],
    [angle*.26,y-.47,-3.1,.181],[0,y-.28,-1.92,.292,.318],[0,y-.1,-.85,.405*width,.486],
    [0,y,-.42,.429*width,.51]],9,rust)
  hull([[-.94,y-.1,.34*width,.429],[-.62,y,.565*width,.602],[-.2,y+.023,.668*width,.67],
    [.39,y-.029,.69*width,.795],[.98,y+.003,.57*width,.731],[1.52,y+.058,.435*width,.535],
    [1.83,y+.12,.327*width,.37]],12)
  if (sail) {
    hull([[-2.69,y-.29,.048,.159],[-1.88,y+.17,.068,.418],[-1.29,y+.52,.1,.719],
      [-.64,y+.9,.124,.872],[.12,y+1.014,.125,.924],[.782,y+.967,.105,.93],
      [1.236,y+.83,.084,.82],[1.74,y+.524,.05,.341]],6,rust)
    for (let i=0;i<12;i++) {
      const f=-2.07+i*.325
      const crest=y+1.948-.289*(f-.2)**2
      sweep([[0,y-.022,f,.108],[0,crest,f-.149,.048]],5,i%3?steel:lip)
    }
  }
  const peak=raptor?.54:horns?.52:rex?1.04:.808
  const rise=peak+angle*(id===44?.01:.26), h=y+rise
  sweep([[0,y+.1,1.312,.417*width,.549],[0,y+.201,1.777,.373*width,.402],
    [0,h-.216,2.067,.344*width,.424],[0,h,2.558,.328*width,.364]],10)
  const jaw=horns?3.29:sail?3.99:3.608
  const spread=(id===44?.54:rex?.8:.316)+.092*angle
  const k=slim?.678:1
  hull([[2.257,h,.242*k,.296*k],[2.51,h+.032,.366*k,.434*k],[2.79,h+.058,.391*k,.473*k],
    [2.993,h+.094,.336*k,.321*k],[jaw-.154,h+.138,.302*k,.266*k],[jaw,h+.108,.169*k,.15*k]],10)
  hull([[2.451,h-.165*k,.226*k,.197*k],[2.844,h-.341*k,.321*k,.19*k],
    [jaw-.23,h-spread,.248*k,.115*k],[jaw-.06,h-spread,.157*k,.089*k]],8,rust)
  for (const s of both) {
    eye(s,.354*k,h+.164*k,2.817,.094*k)
    lens(s*.26*k,h+.21*k,jaw-.194,.052*k,.058*k,.097*k,shadow)
    if (horns||tag==='allosaurus') {
      sweep([[s*.258,h+.28,2.761,.138],[s*.457,h+.516,2.743,.108],
        [s*(horns?.697:.511),h+(horns?.723:.602),2.608,.014]],7,deep)
    }
    for (let i=0;i<7;i++) {
      const t=i/6, f=2.903+(jaw-2.977)*t
      const x=s*k*(.261-.109*t*t)
      const upper=h-.161*k+.077*t, lower=h-.263*k*(1-t)-spread*t
      sweep([[x,upper+.081,f,.051*k],[x*.966,upper-(.13+.047*sin(i))*k,f-.057,.009]],4,lip)
      sweep([[.91*x,lower-.044,f-.041,.044*k],[x,lower+.136*k,f-.119,.01]],4,lip)
    }
    // Planted clawed toes, folded ankle, shin and rounded thigh panels.
    const pace=s*(.65+.31*angle), x=s*.478*width
    sweep([[x*.738,y+.14,-.301,.346*width,.39],[x,y-.191,.088,.452*width,.515],
      [x,y-.66,.409+.23*pace,.276*width,.279],[x,y-1.03,.141+.48*pace,.245*width,.308],
      [x,.833,-.454+.91*pace,.149*width,.155],[x,.204,-.19+pace,.117*width,.152],
      [x,.133,.011+pace,.119*width,.137]],8,rust)
    for (let i=-1;i<=1;i++) {
      const lift=raptor&&i===-s?.318:0, f=pace+.453-.099*Math.abs(i)
      sweep([[x,.135,pace-.113,.1],[x+i*.146,.12+lift*.41,f-.221,.111],
        [x+i*.194,.103+lift,f,.08],[x+i*.226,.022+lift*.42,f+.158,.009]],6,deep)
    }
    const reach=horns?.359:rex?.463:raptor?1.346:.953
    const p=1.417+.78*reach, w=s*(.428+.235*reach), armY=y+.03-.61*reach+.068*s
    sweep([[s*.312*width,y+.19,1.299,.174],[s*.477*width,y-.192,1.237,.139],
      [w,y-.23*reach-.162,1.378,.121],[w,armY,p,.081]],7,rust)
    for (let i=0;i<(rex?2:3);i++)
      sweep([[w,armY,p-.051,.047],[w+s*(i-1)*.083,armY+.012,p+.156,.045],
        [w+s*(i-1)*.107,armY-.185,p+.259,.009]],5,deep)
  }
  // Serrated backs follow the contour, leaving the Spinosaurus sail distinct.
  if (!sail) for (let i=0;i<21;i++) {
    const f=-3.1+i*.231
    const base=y+.762-.052*(f-.24)**2-.016*(f-.24)**4/(1+Math.abs(f-.24))
    const h0=base-(f<-.65?.269:0)-Math.max(f-1,0)*.501
    sweep([[0,h0-.243,f,.128],[0,h0+.129+.051*sin(i),f-.145,.016]],4,i%3?rust:steel)
  }
}

export function bird(tag,id,index=0) {
  const a=foundry()
  if(tag==='windgod')windgod(a,id===42)
  else dinosaur(a,tag,id,index)
  const group=a.finish()
  // D24 top returns above ground measure 4.30 and 3.65 m for the
  // fighting pair and 3.29 m for the adult at the western end.
  const scale=({25:.75,26:.253,43:.286,44:index?1.05:1.18,45:.482,46:.8,47:.343})[id] || 1
  group.scale.setScalar(scale*(index===0?1:.94+.044*sin(index*3.8)))
  if(id===45 && index===0) {
    const eggs=foundry()
    nest(eggs,0,0,.797,.24,true)
    const rig=new THREE.Group(), clutch=eggs.finish()
    clutch.position.set(-1.187,0,-2.499)
    rig.add(group,clutch)
    return rig
  }
  return group
}
