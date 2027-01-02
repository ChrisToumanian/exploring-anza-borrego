// A tile of elevations in metres, sampled at regular intervals in world
// space. This stage knows nothing about the material, route or player.
// Supply a halo on all sides of a streaming page, then discard the halo.
// All baselines are in metres so the same rules work at other post sizes.
export function reliefMargin(pitch){
  return Math.max(1,Math.round(8/pitch),6+Math.max(1,Math.round(5/pitch)))
}

// Emit (column,row, downhill X and Z, low elevation, continuity, hollow).
// The length of the downhill vector encodes support for a steep bank.
// Hollow is signed, with positive values in depressions and negative on
// projecting spurs. These are shape cues, independent of rock type.
export function terrainForm(heights,width,height,pitch,emit){
  if(!Number.isFinite(pitch)||pitch<=0||heights.length!==width*height)
    throw Error('Invalid elevation grid')
  const margin=reliefMargin(pitch)
  if(width<=margin*2||height<=margin*2)throw Error('Missing terrain halo')
  const n=width*height
  const a=new Float32Array(heights),b=new Float32Array(n)
  // Five separable passes. Limit the smoothing radius to five posts.
  // At 2 m pitch the effective standard deviation is about 3.2 m.
  const tap=Math.min(.25,.25*(2/pitch)**2)
  for(let pass=1;pass<=5;pass++){
    for(let z=pass-1;z<=height-pass;z++){
      const end=(z+1)*width-pass
      for(let i=z*width+pass;i<end;i++)b[i]=a[i]+tap*(a[i-1]+a[i+1]-2*a[i])
    }
    for(let z=pass;z<height-pass;z++){
      const end=(z+1)*width-pass
      for(let i=z*width+pass;i<end;i++)a[i]=b[i]+tap*(b[i-width]+b[i+width]-2*b[i])
    }
  }
  const r=Math.max(1,Math.round(5/pitch)),s=Math.max(1,Math.round(8/pitch))
  const neighbours=[-r,r,-r*width,r*width]
  const lowRows=[-s*width,0,s*width]
  const scale=.5/pitch
  for(let z=margin;z<height-margin;z++)for(let x=margin;x<width-margin;x++){
    const i=x+z*width
    const gx=(a[i-1]-a[i+1])*scale,gz=(a[i-width]-a[i+width])*scale
    const slope=Math.sqrt(gx*gx+gz*gz)
    const t=Math.max(0,Math.min(1,(slope-.46)/.99))
    const magnitude=t*t*(3-2*t)/Math.max(.001,slope)
    // Compare the direction of fall over the surrounding faces. A cliff
    // can steepen without changing its strike. A gully cannot.
    let agreement=0,curve=0
    for(const d of neighbours){
      const j=i+d
      curve+=a[j]-a[i]
      if(!t)continue
      const u=(a[j-1]-a[j+1])*scale,v=(a[j-width]-a[j+width])*scale
      agreement+=(u*gx+v*gz)/Math.sqrt(u*u+v*v+.01)
    }
    const continuity=t?Math.max(0,Math.min(1,agreement/(4*slope))):0
    const hollow=curve/Math.sqrt(curve*curve+(r*pitch)**2*(.065+.52*slope*slope))
    let floor=heights[i]
    for(const d of lowRows)floor=Math.min(floor,heights[i+d-s],heights[i+d],heights[i+d+s])
    emit(x,z,gx*magnitude,gz*magnitude,floor,continuity,hollow)
  }
}
