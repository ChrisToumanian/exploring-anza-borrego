import {gorgeSide as n} from '../../src/gorge.js'

export const columns=1537,rows=4609

// One signed byte per metre, 32 counts per metre vertically. Both faces
// of a tile boundary read exactly the same row. Use the same dense grid
// for tyres, foliage, stone placement, normal probes and the actual mesh.
// Base elevations are multiples of 1/16 m. These dyadic increments are
// exactly reversible in Float32 and save a second 108 MiB survey for V.
export function shiftSurvey(heights,delta,sign){
  if(heights.length!==3*n*n||delta.length!==columns*rows||Math.abs(sign)!==1)
    throw Error('Invalid hill relief')
  const scale=sign/128
  for(let tile=0;tile<3;tile++)for(let z=0;z<n;z++){
    const row=(tile*1536+(z>>1))*columns,next=row+(z&1)*columns
    let k=(tile*n+z)*n
    for(let i=0;i<columns-1;i++,k+=2){
      const a=delta[row+i]+delta[next+i],b=delta[row+i+1]+delta[next+i+1]
      heights[k]+=a*2*scale
      heights[k+1]+=(a+b)*scale
    }
  }
}

// Two overlapping pages of the displacement on the otherwise unused
// clay alpha plane. Origin at the first post, two metres per sample.
// The overlap lets both sides of the page join filter the same values.
export function writeHillField(delta,{width,height,data}){
  if(width!==2048||height!==2048||data.length<16*width*height||delta.length!==columns*rows)
    throw Error('Invalid clay storage')
  for(let page=0;page<2;page++)for(let row=0;row<=1152;row++){
    const base=(3*height+row)*width+page*1024
    const source=(page*2304+row*2)*columns
    for(let x=0;x<=768;x++)data[4*(base+x)+3]=128+delta[source+2*x]
  }
}
