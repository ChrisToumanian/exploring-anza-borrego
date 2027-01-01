import {RGBAFormat} from 'three'

// Expand the existing two-channel dry-wash reference in place. The GPU
// and local stone generator use the same texel centres and linear filter.
export function addScree(texture,data){
  const {width,height,data:datum}=texture.image
  const n=width*height
  if(data.length!==2*n||datum.length!==2*n)throw Error('Invalid scree map')
  const combined=new Float32Array(4*n)
  for(let i=0;i<n;i++){
    combined[4*i]=datum[2*i]
    combined[4*i+1]=datum[2*i+1]
    combined[4*i+2]=data[i]/63
    combined[4*i+3]=data[i+n]/63
  }
  texture.image.data=combined
  texture.format=RGBAFormat
  texture.needsUpdate=true
  return (x,z,channel=0)=>{
    const u=(x-31872)*.25-.5,v=(z+4608)*.25-.5
    if(u<0||v<0||u>=width-1||v>=height-1)return 0
    const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j
    const a=i+width*j+n*channel,b=a+width
    return ((data[a]*(1-s)+data[a+1]*s)*(1-t)+(data[b]*(1-s)+data[b+1]*s)*t)/63
  }
}

export async function screeData(base){
  const response=await fetch(base+'land/scree.bin')
  if(!response.ok)throw Error('Missing scree map')
  const stream=response.body.pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
