import {BufferGeometry,BufferAttribute} from 'three'

// Widths in cells. All four phases share positions. Only the hole moves.
export const R=112, extension=160

function lattice(radius){
  const side=2*radius+1
  const positions=new Float32Array(3*side*side)
  let i=0
  for(let z=-radius;z<=radius;z++)for(let x=-radius;x<=radius;x++){
    positions[i]=x
    positions[i+2]=z
    i+=3
  }
  return new BufferAttribute(positions,3)
}

// The finer grid centre can lie one parent cell east or south.
// Keep the outer rim exact so its odd vertices can collapse into the parent.
function grid(position,radius,inside,phase) {
  const side=2*radius+1
  const Index=position.count>=65536?Uint32Array:Uint16Array
  const indices=new Index(24*(radius*radius-inside*inside))
  let i=0
  for(let z=-radius;z<radius;z++)for(let x=-radius;x<radius;x++){
    const dx=x-(phase&1),dz=z-(phase>>1)
    if(dx>=-inside&&dx<inside&&dz>=-inside&&dz<inside)continue
    const a=(z+radius)*side+radius+x
    indices[i++]=a
    indices[i++]=a+side
    indices[i++]=a+1
    indices[i++]=a+1
    indices[i++]=a+side
    indices[i++]=a+side+1
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',position)
  geo.setIndex(new BufferAttribute(indices,1))
  return geo
}

export function terrainGrids(){
  const common=lattice(R)
  const phases=inside=>[0,1,2,3].map(h=>grid(common,R,inside,h))
  return {
    coarse:phases(R/2), shoulder:phases(extension/2),
    bank:grid(lattice(extension),extension,R,0)
  }
}

// Lower settings start on the native half-metre DEM. The first square is
// solid and all larger rings continue to join it at a 2:1 resolution ratio.
export function compactGrids(radius){
  const common=lattice(radius)
  return {
    center:grid(common,radius,0,0),
    coarse:[0,1,2,3].map(phase=>grid(common,radius,radius/2,phase))
  }
}
