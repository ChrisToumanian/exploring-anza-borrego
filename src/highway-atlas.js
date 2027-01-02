import {decks} from './openings.js'

// The first 192 rows of the wide road page are always at least
// 768 - 192 - 68 - 144 = 364 m from the car. Use those rows for a
// world-fixed vector index. Its contents never depend on a page snap.
const {floor,ceil,round,min,max}=Math
const width=2048,records=40*width,slots=6
const bridgeStarts=new Set(decks.map(({x,z})=>x+','+z))

export function highwayAtlas(roads){
  const atlas=new Uint8Array(192*width*2),bins=new Map()
  function word(index,value){
    if(value<0||value>65535)throw Error('Highway coordinate outside atlas')
    atlas[2*index]=value
    atlas[2*index+1]=value>>8
  }
  // Bound the endpoint offsets even on the 6.9 km straight on SR 78.
  // Splitting at 160 m leaves room for 12 m of filtered shoulder in every bin.
  for(const l of roads){
    const count=ceil(l.length/160)
    const kind=bridgeStarts.has(l.x+','+l.z)?3:l.divided?2:l.split?1:0
    for(let i=0;i<count;i++){
      const x=l.x+(l.a-l.x)*i/count,z=l.z+(l.b-l.z)*i/count
      const a=l.x+(l.a-l.x)*(i+1)/count,b=l.z+(l.b-l.z)*(i+1)/count
      const segment={x,z,a,b,kind,s:l.s+l.length*i/count,
        gapA:i?0:l.gapA,gapB:i+1<count?0:l.gapB}
      for(let u=floor((min(x,a)-12)/64);u<=floor((max(x,a)+12)/64);u++){
        for(let v=floor((min(z,b)-12)/64);v<=floor((max(z,b)+12)/64);v++){
          // Cull the two empty corners of a long diagonal's bounding box.
          const across=(64*u+32-x)*(b-z)-(64*v+32-z)*(a-x)
          if(Math.abs(across)>32*(Math.abs(a-x)+Math.abs(b-z))+12*l.length/count)continue
          const key=u+2048*v
          if(!bins.has(key))bins.set(key,{u,v,lines:[]})
          bins.get(key).lines.push(segment)
        }
      }
    }
  }
  // 176 × 128 directory of 512 m squares. Each occupied square has
  // an 8 × 8 secondary directory of 64 m cells. Zero means empty.
  const pages=new Map(),table=176*128
  let next=0
  for(const {u,v,lines} of bins.values()){
    const i=(u>>3)+32,j=(v>>3)+84
    if(i<0||i>=176||j<0||j>=128)throw Error('Highway outside regional bounds')
    const key=i+j*176
    if(!pages.has(key)){
      pages.set(key,pages.size)
      word(key,pages.size)
    }
    if(table+64*pages.size>records||lines.length>255||
       2*(records+slots*(next+lines.length))>atlas.length)throw Error('Highway atlas full')
    word(table+64*pages.get(key)+(u&7)+8*(v&7),next+1)
    for(const l of lines){
      const k=records+slots*next++
      // Endpoints are on the same 1/128 m lattice in every overlapping cell.
      word(k,round((224+l.x-64*u)*128))
      word(k+1,round((224+l.z-64*v)*128))
      word(k+2,round((224+l.a-64*u)*128))
      word(k+3,round((224+l.b-64*v)*128))
      // The tight bends on S3 exceed 63 chords per bin. Use a full byte
      // for count and place road kind beside two 7-bit stripe gaps.
      word(k+4,lines.length+256*round(l.s%14.6304*255/14.6304))
      word(k+5,l.kind+4*round(l.gapA*16)+512*round(l.gapB*16))
    }
  }
  return atlas
}
