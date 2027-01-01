// Invert the two-dimensional delta applied by scripts/terrain.py.
export function unpack(bytes,n) {
  const count=n*n
  if (bytes.length!==2*count)throw Error('Truncated terrain data')
  const result=new Float32Array(count)
  const prev=new Uint16Array(n)
  for(let row=0,k=0;row<n;row++) {
    let sum=0
    for(let i=0;i<n;i++,k++) {
      sum+=bytes[k]+(bytes[k+count]<<8)
      prev[i]+=sum
      result[k]=prev[i]*.0625-256
    }
  }
  return result
}
