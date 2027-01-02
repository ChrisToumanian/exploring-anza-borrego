import {gorgeSide} from '../../src/gorge.js'
import {terrainForm} from '../terrain-relief/landform.js'

// This adapter is specific to the three contiguous Fish Creek surveys.
// Keep their shared boundary rows out of the regular two-metre grid.
export function writeBankField(dem,{width,height,data}){
  const stride=width*height*4
  const w=768,h=2304
  if(width<h||height<w||data.length<10*stride)throw Error('Insufficient rock texture storage')
  const heights=new Float32Array(w*h)
  for(let row=0;row<h;row++){
    const strip=Math.floor(row/w)
    const k=strip*gorgeSide*gorgeSide+(4*(row%w)+2)*gorgeSide
    for(let i=0;i<w;i++)heights[row*w+i]=dem[k+4*i+2]
  }
  // Pack into spare alpha channels. Transpose X and Z so the 2,304
  // north-south samples fit along the 3,072-pixel texture width.
  terrainForm(heights,w,h,2,(x,z,dx,dz,floor,continuity,hollow)=>{
    const k=4*stride+4*(x*width+z)+3
    // This survey falls between 0 and 512 m. Bilinear filtering is
    // linear in both height bytes. Other regions can use another datum.
    const h128=Math.max(0,Math.min(65535,Math.round(floor*128)))
    data[k]=128+Math.round(127*dx)
    data[k+stride]=128+Math.round(127*dz)
    data[k+2*stride]=h128>>8
    data[k+3*stride]=h128&255
    data[k+4*stride]=Math.round(255*continuity)
    data[k+5*stride]=128+Math.round(127*hollow)
  })
}
