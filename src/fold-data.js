// Coordinates in metres from the toe of the western outcrop. Image columns
// run toward the north. Rows descend with a small perspective correction.
export const site={x:32572.7,y:131.3,z:-1422.8}
export const turn=.652
export const east=Math.cos(turn),north=Math.sin(turn)
export const startAtFold={x:32573.32,z:-1431.27,heading:2.38,anticline:true}
export const columns=561,rows=305
export const along=i=>(.52-i/(columns-1))*30.5
export function altitude(i,j){
  const u=i/(columns-1),v=j/(rows-1)
  const base=.027*along(i)
  const toe=652+Math.min(7,(u-.52)*84)
  const height=(toe-675*v)*.0244
  return base+height*(1+.084*(1-v))+.07
}
