// Invert the two-dimensional delta applied by scripts/terrain.py.
export function unpack(bytes,n,packed=false) {
  const count=n*n
  if (bytes.length!==2*count)throw Error('Truncated terrain data')
  // Distant terrain keeps both bytes of each post as a linear RG8 pair.
  // Returning the original fixed point codes avoids altitude-dependent
  // rounding when differentiating the texture on high mountain slopes.
  const result=packed?new Uint8Array(2*count):new Float32Array(count)
  const prev=new Uint16Array(n)
  for(let row=0,k=0;row<n;row++) {
    let sum=0
    for(let i=0;i<n;i++,k++) {
      sum+=bytes[k]+(bytes[k+count]<<8)
      prev[i]+=sum
      if(packed){
        result[k*2]=prev[i]>>8
        result[k*2+1]=prev[i]&255
      }else result[k]=prev[i]*.0625-256
    }
  }
  return result
}
