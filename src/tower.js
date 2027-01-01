import {Matrix3,Vector3} from 'three'

// Homogeneous photograph coordinates on a 600 x 400 reference canvas.
function sightLine(bearing,roll,tilt,focal){
  const [a,r,t]=[bearing,roll,tilt].map(x=>x*Math.PI/180)
  const {sin,cos}=Math
  const forward=new Vector3(sin(a)*cos(t),sin(t),-cos(a)*cos(t))
  const right=new Vector3(cos(a),0,sin(a))
  const up=new Vector3().crossVectors(right,forward)
  const horizontal=right.clone().multiplyScalar(cos(r)).addScaledVector(up,sin(r))
  const vertical=up.clone().multiplyScalar(cos(r)).addScaledVector(right,-sin(r))
  return new Matrix3().set(
    ...horizontal.multiplyScalar(focal).addScaledVector(forward,300).toArray(),
    ...vertical.multiplyScalar(-focal).addScaledVector(forward,200).toArray(),
    ...forward.toArray()
  )
}

// DSC_3918 and DSC_3921. Both fixed sight lines carry the same small
// laser-based correction fitted against the top of the tower.
export const eye=new Vector3(32611.8079,133.8558,-1391.5413)
export const projector=sightLine(353.150101,.999592,14.370198,495.05884)
export const bendEye=new Vector3(32613.874,133.700,-1392.599)
export const bendProjection=sightLine(341.227,1.738,13.880,507.513)
