import {Matrix3,Vector3} from 'three'

// DSC_3918. Fixed sight line fitted against the far skyline, with
// the same small laser-based eye correction used for the cap.
export const eye=new Vector3(32611.8079,133.8558,-1391.5413)
const [a,r,t]=[353.150101,.999592,14.370198].map(x=>x*Math.PI/180)
const {sin,cos}=Math
const forward=new Vector3(sin(a)*cos(t),sin(t),-cos(a)*cos(t))
const right=new Vector3(cos(a),0,sin(a))
const up=new Vector3().crossVectors(right,forward)
const horizontal=right.clone().multiplyScalar(cos(r)).addScaledVector(up,sin(r))
const vertical=up.clone().multiplyScalar(cos(r)).addScaledVector(right,-sin(r))
// Homogeneous photograph coordinates on a 600 x 400 reference canvas.
export const projector=new Matrix3().set(
  ...horizontal.multiplyScalar(495.05884).addScaledVector(forward,300).toArray(),
  ...vertical.multiplyScalar(-495.05884).addScaledVector(forward,200).toArray(),
  ...forward.toArray()
)
