// Compare the registered tower to the adjacent generated shoulder.
// Use ?check=ledges&still at an aspect close to 1.55. Perspective uses
// vertical FOV, so scale all offsets from the middle by image height.
import sharp from 'sharp'
const files=process.argv.slice(2)
if(!files.length)files.push('east-shelves','east-beds')
for(const file of files){
  const {data,info:{width,height}}=await sharp('docs/screenshots/'+file+'.jpg').removeAlpha().raw().toBuffer({resolveWithObject:true})
  const k=height/1121
  const yAt=y=>Math.round(k*y)
  const xAt=x=>Math.round((x-863)*k+width/2)
  const lum=(x,y)=>{
    const i=3*(x+y*width)
    return .2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
  }
  function sample(x0,y0,x1,y1){
    let sum=0,sum2=0,n=0,dark=0,wr=0,dx=0,dy=0
    for(let y=yAt(y0);y<yAt(y1);y++)for(let x=xAt(x0);x<xAt(x1);x++){
      if(x<1||x>=width-1)throw Error('Use a wider frame')
      const Y=lum(x,y)
      const i=3*(x+y*width)
      sum+=Y
      sum2+=Y*Y
      dark+=Y<80
      wr+=(data[i]-data[i+2])/Math.max(1,Y)
      dx+=Math.abs(lum(x+1,y)-Y)
      dy+=Math.abs(lum(x,y+1)-Y)
      n++
    }
    const mean=sum/n
    return {luma:mean.toFixed(1),contrast:(100*Math.sqrt(sum2/n-mean*mean)/mean).toFixed(1)+'%',
      dark:(100*dark/n).toFixed(1)+'%',warmth:(wr/n).toFixed(2),dx:(dx/n).toFixed(2),dy:(dy/n).toFixed(2)}
  }
  console.log(file)
  console.table({tower:sample(630,416,1030,593),return:sample(1290,499,1580,672),slope:sample(1060,515,1190,610),slab:sample(1220,835,1350,899)})
}
