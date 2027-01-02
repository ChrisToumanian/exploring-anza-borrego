import {coverRuns} from './upland-data.js'
import {shrub} from './flora.js'
import {BufferGeometry, Float32BufferAttribute, Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// CDFW ds165 in UTM zone 11N, 48 m cells. Translate only mapped woody
// cover. Rock, dune, dry lake and open desert retain their existing rules.
const pixels=new Uint8Array(1024*2176)
{
  const raw=atob(coverRuns)
  let start=0
  for(let k=0;k<raw.length;k+=3){
    const stop=start+raw.charCodeAt(k+1)*256+raw.charCodeAt(k+2)
    pixels.fill(raw.charCodeAt(k),start,stop)
    start=stop
  }
  if(start!==pixels.length)throw Error('Incomplete upland cover')
}
export function habitat(x,z){
  const i=Math.floor((x+16896)/48),j=Math.floor((z+62208)/48)
  return i>=0&&i<1024&&j>=0&&j<2176?pixels[j*1024+i]:0
}

// A low fork with five separate sprays of photographed foliage. Share the
// topology for all stands. Tree height, spread, azimuth and tint vary locally.
export function woodland(){
  const pos=[],colors=[],indices=[]
  function stem(from,to,low,high){
    const axis=to.clone().sub(from).normalize()
    const right=axis.clone().cross(new Vector3(0,0,1)).normalize()
    const up=right.clone().cross(axis),base=pos.length/3
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5
      for(const [p,r] of [[from,low],[to,high]]){
        const q=p.clone().addScaledVector(right,r*Math.cos(a)).addScaledVector(up,r*Math.sin(a))
        pos.push(q.x,q.y,q.z)
        const light=(p===from ? .68 : 1)*(.88+.12*Math.sin(a*2+base))
        colors.push(.108*light,.083*light,.064*light)
      }
      const n=base+i*2,m=base+((i+1)%5)*2
      indices.push(n,n+1,m,m,n+1,m+1)
    }
  }
  const crotch=new Vector3(.035,.22,.012),leaves=[]
  const bend=new Vector3(-.012,.074,.017)
  stem(new Vector3(0,-.11,0),bend,.041,.029)
  stem(bend,crotch,.029,.021)
  for(let i=0;i<5;i++){
    const a=2.4*i,r=i===0?.04:.21+.055*Math.sin(8*i)
    const root=new Vector3(Math.cos(a)*r,i===0?.42:.24+.067*Math.sin(5*i),Math.sin(a)*r)
    const joint=root.clone().lerp(crotch,.48)
    joint.y-=.045
    stem(crotch,joint,.021,.014)
    stem(joint,root.clone().add(new Vector3(0,.16,0)),.014,.006)
    leaves.push(shrub([0,1,0]).scale(.58,i===0?.59:.46,.54).rotateY(a).translate(root.x,root.y,root.z))
  }
  const trunk=new BufferGeometry()
  trunk.setAttribute('position',new Float32BufferAttribute(pos,3))
  trunk.setAttribute('color',new Float32BufferAttribute(colors,3))
  trunk.setIndex(indices)
  trunk.computeVertexNormals()
  return {trunk,canopy:mergeGeometries(leaves)}
}
