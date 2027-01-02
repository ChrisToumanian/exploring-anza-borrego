import {foundry} from './meadows-mammals.js'

// Separate buried ends leave the full width of Borrego Springs Road open.
// [east, south, span, crown height, girth radius] measured from the head.
export const coils=[[17.9,-4,9.4,3.98,1.21],[33.5,-7.1,8.7,3.51,1.05],
  [77,-16.2,7.9,2.97,.85],[93,-19.2,0,2.68,.65]]
const {sin,cos,PI}=Math
const oxide=0x9a432d,light=0xb25e39,brown=0x73331e,dark=0x471d18,black=0x291714

// Steel ribbon sections in [right, up, forward, radius, optional thickness].
export function serpent(){
  const {sweep,hull,lens,finish}=foundry()
  const neck=[[0,-.55,0,1.17],[0,.5,0,1.12],[0,1.7,-.07,1.02],
    [0,2.4,-.18,1.04],[0,3.41,-.12,1.1],[0,4,.15,1.04],[0,4.33,.43,.78]]
  sweep(neck,24,oxide)
  for(let i=0;i<12;i++){
    const y=.22+.269*i,r=1.141-.12*sin(y*1.03),f=-.16*Math.min(y/2,1)
    const seam=[]
    for(let j=-10;j<=10;j++){
      const a=j*.218
      seam.push([r*sin(a),y+.064*cos(4*a+i*.41),f+r*cos(a),.026])
    }
    sweep(seam,5,i%3?brown:light)
  }
  // Dark recessed throat framed by lip rolls. The jaws are open in profile.
  lens(0,3.74,.87,.845,1.01,.25,black,18)
  hull([[-.38,4.1,.74,.67],[.37,4.27,1.04,.8],[1.16,4.52,.94,.5],
    [1.84,4.52,.82,.35],[2.15,4.49,.63,.27],[2.27,4.38,.46,.13]],18,oxide)
  hull([[.24,3.29,.82,.64],[.98,3.03,.84,.32],[1.49,2.95,.7,.18],[1.98,3.08,.47,.13]],14,brown)
  for(const s of [-1,1]){
    const arc=(arr,n,color)=>sweep(arr.map(([x,...v])=>[s*x,...v]),n,color)
    arc([[.54,4.14,2.12,.073],[.81,4.19,1.84,.083],[.88,4.03,1.21,.107],
      [.85,3.81,.86,.14],[.78,3.35,.95,.112],[.69,3.09,1.52,.083],[.41,3.15,1.97,.061]],7,light)
    for(let j=0;j<8;j++){
      const a=j/7,f=1.08+1.1*a,x=.78-.47*a**4,h=4.14+.16*a,l=j===5?.61:.33+.093*cos(j*2)
      arc([[x,h,f,.076],[x*.98,h-l*.52,f+.022,.049],[x*.94,h-l,f-.05,.005]],6,0xa57650)
      arc([[x*.85,3.05,f*.86,.065],[x*.81,3.34+.14*sin(j),f*.86-.08,.006]],6,0x99623e)
    }
    lens(s*.9,4.57,1.12,.176,.22,.34,dark)
    lens(s*1.015,4.58,1.21,.073,.099,.15,0xd28544)
    lens(s*1.065,4.58,1.22,.047,.089,.061,black)
    lens(s*.43,4.61,2.18,.118,.11,.078,black)
    arc([[.72,4.52,1.69,.104],[.98,4.89,1.05,.148],[1.13,5.04,.39,.089],[1.34,5.4,-.29,.004]],8,light)
    arc([[.57,4.72,.78,.18],[.8,5.09,.34,.13],[1.01,5.56,-.05,.055],[1.29,5.95,-.5,.005]],9,brown)
    arc([[.65,4.4,1.95,.057],[1.28,4.81,1.55,.041],[1.56,4.99,1.83,.033],
         [1.63,4.83,2.1,.029],[1.36,4.69,2.31,.005]],6,brown)
    // Overlapping torch-cut cheek plates with flared, bent tips.
    for(let i=0;i<10;i++){
      const a=i*.295-.99,x=cos(a),u=sin(a),y=3.95
      arc([[.72,y+u*.79,.84,.27,.06],[.82+.63*x,y+u*1.27,.23,.32,.08],
        [.8+1.09*x,y+u*1.56,-.37,.23,.054],[.7+1.59*x,y+u*1.87,-1.01,.03,.01]],6,[brown,light,oxide][i%3])
      arc([[.7,y+u*.71,1.1,.083],[.83+x*.67,y+u*1.32,.73,.095],
        [1+x*1.06,y+u*1.68,.59,.051],[.88+x*1.29,y+u*1.86+.18,.69,.003]],6,brown)
    }
    arc([[0,3.69,2.3,.18,.037],[.16,3.85,2.63,.174,.033],[.38,4,2.71,.1,.03],[.53,4.05,2.7,.008]],7,oxide)
  }
  sweep([[0,3.4,.96,.32,.08],[0,3.35,1.66,.27,.064],[0,3.48,2.23,.23,.05],[0,3.79,2.56,.22,.041]],10,oxide)
  sweep([[0,4.75,.29,.16],[0,5.42,.03,.086],[0,6.13,-.35,.007]],9,light)
  return finish()
}

export function hump([,,span,height,r]){
  const {sweep,lens,finish}=foundry()
  if(!span){
    sweep([[0,-.45,0,r],[0,1,-.4,.49],[0,1.68,-.9,.32],[0,2,-1.46,.23],[0,2.42,-1.78,.14]],14,brown)
    for(let j=0;j<6;j++)lens(0,2.35+j*.14,-1.77-j*.026,.224-j*.025,.137,.19-j*.018,j%2?light:oxide)
    return finish()
  }
  const center=t=>[0,(height+.62)*sin(t)-.62,span*.5*cos(t),r*(.81+.11*cos(t)+.12*sin(t))]
  sweep(Array.from({length:31},(_,i)=>center(i*PI/30)),18,brown)
  // Staggered courses of small hammered scales along each flank.
  for(let i=0;i<34;i++){
    for(let j=0;j<16;j++){
      const t=(i+.56+.48*(j%2))*PI/35,a=j*PI/8
      const [,y,f,w]=center(t),d=w*cos(a),p=.19
      const scale=e=>[w*sin(a),y+d*sin(t)+e*cos(t),f+d*cos(t)-e*sin(t)]
      sweep([[...scale(-p),.085],[...scale(0),.162],[...scale(p),.04]],4,[oxide,0x873921,0x963f2b,0x883822][(i*3+j*7+i*j)%4])
    }
    if(i%3===1){
      const [,y,f,w]=center(i*PI/34)
      sweep([[0,y+w*sin(i*PI/34)-.1,f+w*cos(i*PI/34),.14],[0,y+w*sin(i*PI/34)+.55,f+w*cos(i*PI/34)-.26,.004]],6,oxide)
    }
  }
  return finish()
}
