export const tileSize=2048

// Keep small reversals across a page boundary from repeatedly replacing
// large textures. The closest edge stays 1012 m away on a 2 km tile and
// 244 m away on a 512 m survey strip, beyond both shader sample windows.
export function drivingWindow(position,step,previous){
  if(Math.abs(position-(previous+1)*step)<step/2+12)return previous
  return Math.round(position/step)-1
}

// The local slope atlas samples 528 m from its centre and can follow the
// car for another 80 m before shifting. The entire 377 m scree cache and
// the adaptive ground mesh also fit well inside this conservative margin.
// Only an ordinary drive across an overlapping window can reuse them.
export function sameLocalGround(origin,i,j,center,travel){
  if(travel)return false
  const x=i*tileSize,z=j*tileSize,margin=768,span=2*tileSize-margin
  return center.x>=Math.max(origin.x,x)+margin&&center.x<Math.min(origin.x,x)+span
      && center.y>=Math.max(origin.y,z)+margin&&center.y<Math.min(origin.y,z)+span
}
