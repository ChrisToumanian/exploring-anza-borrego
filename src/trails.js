import * as THREE from 'three'
import dirt from './roads.json' with {type:'json'}
import paved from './highways.json' with {type:'json'}

// Store distance to nearby centre lines. A stable world grid lets the shader
// draw soft-edged shoulders and paired worn lanes without coplanar road decals.
export function trails() {
  const n=2048, scale=4, radius=scale*8
  const origin=new THREE.Vector2(Infinity,Infinity)
  const pixels=new Uint8Array(n*n*2)
  const texture=new THREE.DataTexture(pixels,n,n,THREE.RGFormat)
  texture.minFilter=texture.magFilter=THREE.LinearFilter
  const lines=[]
  for(const r of [...dirt,...paved]) {
    let [ax,az]=r.points[0]
    const channel=paved.includes(r)||r.name==='Split Mountain Road'?1:0
    if(r.name==='Carrizo Badlands Overlook') {
      lines.push([28339.33,17815.37,ax,az,0])
    }
    for(const [bx,bz] of r.points.slice(1)) {
      lines.push([ax,az,bx,bz,channel])
      ax=bx;az=bz
    }
  }
  function update(x,z) {
    if(Math.max(Math.abs(x-origin.x-256),Math.abs(z-origin.y-256))<68)return
    origin.set(Math.round(x/16)*16-256,Math.round(z/16)*16-256)
    pixels.fill(255)
    for (const [ax,az,bx,bz,ch] of lines) {
      const x0=(ax-origin.x)*scale-.5, z0=(az-origin.y)*scale-.5
      const x1=(bx-origin.x)*scale-.5, z1=(bz-origin.y)*scale-.5
      const left=Math.max(0,Math.floor(Math.min(x0,x1))-radius)
      const top=Math.max(0,Math.floor(Math.min(z0,z1))-radius)
      const right=Math.min(n,Math.ceil(Math.max(x0,x1))+radius)
      const bottom=Math.min(n,Math.ceil(Math.max(z0,z1))+radius)
      if(left>=right||top>=bottom)continue
      const dx=x1-x0,dz=z1-z0, inv=1/(dx*dx+dz*dz||1)
      for(let j=top;j<bottom;j++)for(let i=left;i<right;i++) {
        const u=Math.min(1,Math.max(0,((i-x0)*dx+(j-z0)*dz)*inv))
        const d=Math.sqrt((i-x0-u*dx)**2+(j-z0-u*dz)**2)
        const offset=(j*n+i)*2+ch
        pixels[offset]=Math.min(pixels[offset],Math.round(d*255/radius))
      }
    }
    texture.needsUpdate=true
  }
  function mask(x,z) {
    const u=Math.floor((x-origin.x)*scale),v=Math.floor((z-origin.y)*scale)
    if(u<0||v<0||u>=n||v>=n)return 0
    const i=(u+v*n)*2
    return Math.min(1,Math.max(0,3.45-pixels[i]*8/255,5.45-pixels[i+1]*8/255))
  }
  // Match the bilinear green-channel lookup and shoulder fade in surface.glsl.
  // This is narrower than the clearance margin used for roadside objects.
  function pavement(x,z) {
    const u=(x-origin.x)*scale-.5, v=(z-origin.y)*scale-.5
    if(u<0||v<0||u>=n-1||v>=n-1)return 0
    const a=Math.floor(u), b=Math.floor(v), i=2*(a+n*b)+1, j=i+2*n
    const top=THREE.MathUtils.lerp(pixels[i],pixels[i+2],u-a)
    const bottom=THREE.MathUtils.lerp(pixels[j],pixels[j+2],u-a)
    const d=THREE.MathUtils.lerp(top,bottom,v-b)*8/255
    return 1-THREE.MathUtils.smoothstep(d,3.65,3.95)
  }
  return {texture,origin,update,mask,pavement}
}
