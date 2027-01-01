// Match the ?check=ledges&still viewpoint. Compare the same material
// with &noProjection on and off, keeping the 54 degree vertical field.
// Bands are differences between successive Gaussian widths on displayed
// luma. They measure agreed spatial scales, irrespective of crack position.
import sharp from 'sharp'
const names=process.argv.slice(2)
if(!names.length)names.push('tower-registered','tower-unprojected','tower-slab-test','tower-cut','tower-final')
const fmt=n=>+n.toFixed(2)
for(const name of names){
  const {data,info:{width,height}}=await sharp('docs/screenshots/'+name+'.jpg').removeAlpha().raw().toBuffer({resolveWithObject:true})
  const factor=height/1097,n=width*height
  const Y=Buffer.alloc(n)
  for(let i=0;i<n;i++)Y[i]=Math.round(.2126*data[3*i]+.7152*data[3*i+1]+.0722*data[3*i+2])
  const bands=[Y]
  for(const radius of [1.5,4,12,36]){
    bands.push(await sharp(Y,{raw:{width,height,channels:1}}).greyscale().blur(radius*factor).raw().toBuffer())
  }
  function patch(x,y,w,h){
    let sum=0,count=0,dark=0,faces=0,gradSum=0,sides=0
    const power=[0,0,0,0],pixels=Math.round(3*factor)
    const x0=Math.round(width/2+(x-850.5)*factor),y0=Math.round(y*factor)
    if(x0<6||x0+w*factor>width-6)throw Error('Use a wider frame')
    for(let j=y0;j<y0+h*factor;j++)for(let i=x0;i<x0+w*factor;i++){
      const k=i+j*width
      sum+=Y[k];count++
      for(let r=0;r<power.length;r++)power[r]+=(bands[r][k]-bands[r+1][k])**2
      const dx=bands[1][k+pixels]-bands[1][k-pixels]
      const dy=bands[1][k+width*pixels]-bands[1][k-width*pixels]
      const slope=Math.hypot(dx,dy)
      sides+=Math.abs(dx)
      gradSum+=Math.abs(dx)+Math.abs(dy)
      // Estimate occupancy of thin dark partings and broad quiet faces.
      dark+=bands[1][k]<bands[3][k]-26
      faces+=slope<8&&Math.abs(bands[1][k]-bands[2][k])<5
    }
    const [grain,chip,joint,mass]=power.map(p=>fmt(Math.sqrt(p/count)))
    return {mean:fmt(sum/count),grain,chip,joint,mass,crevice:fmt(100*dark/count),calm:fmt(100*faces/count),vertical:fmt(100*sides/gradSum)}
  }
  console.log(name)
  console.table({upper:patch(495,165,380,222),middle:patch(630,408,375,167),
    buff:patch(475,569,413,95),east:patch(1245,401,245,215)})
}
