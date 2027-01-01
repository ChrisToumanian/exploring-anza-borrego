import {DataTexture,FloatType,RGBAFormat,LinearFilter,Vector2} from 'three'
import {maskRoutes} from './route-clearance.js'

const {floor,min,max,abs}=Math
const ramp=(a,b,x)=>{
  const w=max(0,min(1,(x-a)/(b-a)))
  return w*w*(3-2*w)
}
// Estimate deposits in terrain without site photography. Use a 4 m
// lattice fixed in world space. Gravity favours the concave apron below
// a free face. Flat channels, upper ridges and cliffs are poor traps.
export function rampDeposit(samples,k,n){
  const y=samples[k]
  const l=samples[k-1],r=samples[k+1],a=samples[k-n],b=samples[k+n]
  const xx=(l-r)*.125,zz=(a-b)*.125
  const grade=xx*xx+zz*zz
  if(grade<=.026||grade>=1.14)return 0
  const slope=ramp(.026,.21,grade)*(1-ramp(.62,1.14,grade))
  const lip=max(l,r,a,b)
  const curvature=.25*(l+r+a+b)-y
  const source=max(samples[k-4],samples[k+4],samples[k-4*n],samples[k+4*n],
    samples[k+3*n+3],samples[k-3*n+3],samples[k+3*n-3],samples[k-3*n-3])-y
  const wall=ramp(7,22,source)
  const concave=ramp(-.37,.76,curvature)
  const rough=ramp(.18,1.4,abs(l+r-2*y)+abs(a+b-2*y))
  return slope*(.12+.62*wall+.23*rough)*(.18+.82*concave)*ramp(.44,1.33,lip-y)
}

// A 1,024 m moving window serves both the vertex shader and the stone
// generator. Shift by whole samples and reuse the overlapping survey.
// The nearest edge stays outside the draw radius and the tile margin.
export function regionalRock(heightAt,datum,hasSurvey=true){
  const n=256,w=n+8
  const base=datum.image,channels=base.data.length/(base.width*base.height)
  const origin=new Vector2(Infinity,Infinity)
  const heights=new Float32Array(w*w)
  const field=new Float32Array(4*n*n)
  const texture=new DataTexture(field,n,n,RGBAFormat,FloatType)
  texture.minFilter=texture.magFilter=LinearFilter
  let last
  function update(x,z,revision=0){
    if(last===revision&&abs(x-origin.x-512)<80&&abs(z-origin.y-512)<80)return
    const x0=64*Math.round(x/64)-512,z0=64*Math.round(z/64)-512
    const dx=(x0-origin.x)/4,dz=(z0-origin.y)/4
    const shift=dx+dz*w
    const same=last===revision&&abs(dx)<w&&abs(dz)<w
    if(same)heights.copyWithin(max(0,-shift),max(0,shift))
    for(let j=0;j<w;j++){
      const overlap=same&&j+dz>=0&&j+dz<w
      const start=overlap&&dx>=0?w-dx:0
      const stop=overlap&&dx<0?-dx:w
      for(let i=start;i<stop;i++)heights[j*w+i]=heightAt(x0+4*i-14,z0+4*j-14)
    }
    last=revision
    origin.set(x0,z0)
    const west=(x0-31872)/4,north=(z0+4608)/4
    field.fill(0)
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const v=j+north,u=i+west,t=4*(i+n*j)
      const border=min(u+.5,v+.5,base.width-u-.5,base.height-v-.5)
      const survey=hasSurvey?ramp(2,22,border):0
      if(border>0){
        const k=(v*base.width+u)*channels
        field[t]=base.data[k]
        field[t+1]=base.data[k+1]
        if(hasSurvey){
          field[t+2]=base.data[k+2]*survey
          field[t+3]=base.data[k+3]*survey
        }
      }
      if(survey<1){
        const density=rampDeposit(heights,(j+4)*w+i+4,w)
        field[t+2]+=density*(1-survey)
        field[t+3]+=ramp(.06,.65,density)*(1-survey)
      }
    }
    maskRoutes(field,x0,z0,n)
    texture.needsUpdate=true
  }
  function screeAt(x,z,channel=0){
    const u=(x-origin.x)*.25-.5,v=(z-origin.y)*.25-.5
    if(u<0||v<0||u>=n-1||v>=n-1)return 0
    const i=floor(u),j=floor(v),s=u-i,t=v-j
    const a=4*(i+n*j)+2+channel,b=a+4*n
    return ((1-s)*field[a]+s*field[a+4])*(1-t)+((1-s)*field[b]+s*field[b+4])*t
  }
  return {screeAt,update,texture,origin}
}
