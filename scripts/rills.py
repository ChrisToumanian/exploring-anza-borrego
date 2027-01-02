"""Bake a repeatable 96 metre relief tile. Run from the game directory."""
from pathlib import Path
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter

N = 1024
root = Path(__file__).resolve().parents[1]
rng = np.random.default_rng(782611)
def smooth(field, sigma):
    return gaussian_filter(field, sigma, mode='wrap')

def texture(x, y):
    a = smooth(rng.standard_normal((N, N), dtype=np.float32), (y, x))
    return (a-a.mean()) / a.std()

def delta(a, axis):
    return (np.roll(a,-1,axis)-np.roll(a,1,axis))*.5

def runoff(height, resistance):
    # Transport water downslope. Split fractional advection between neighbours
    # so that thin tributaries can join without a staircase on diagonal runs.
    speed = .89*np.tanh(-delta(height,1)*4.6)
    out = np.zeros_like(height)
    flow = np.zeros(N, dtype=np.float32)
    for j in range(N+300,-1,-1):
        i = j%N
        flow = (.055+.034*resistance[i]) + flow*.959
        left = flow*np.maximum(0,-speed[i])
        right = flow*np.maximum(0,speed[i])
        flow = flow-left-right+np.roll(left,-1)+np.roll(right,1)
        flow = flow*.87+.065*(np.roll(flow,-1)+np.roll(flow,1))
        out[i] = flow
    return np.log1p(out)

# Smaller threads drain into longer cuts. A resistant patch can interrupt
# both. Warm up the flow across the wrap before keeping any result.
strength = .5+.5*np.tanh(texture(17,29)+.27*texture(5,7))
shape = 7*texture(33,57)+2*texture(11,23)+.6*texture(4,10)+.11*texture(1.7,3.5)
channels = runoff(shape, strength)
notches = runoff(shape-1.8*smooth(channels,1.35), strength)
height = (.63*shape - (2.55+1.4*strength)*smooth(channels,1.7)
          -1.54*smooth(notches,.68)+.107*texture(.74,1.3))
height *= .74+.26*strength
sx, sy = delta(height,1), delta(height,0)
hollow = .39*(height-smooth(height,1.8))+.23*(height-smooth(height,7))+.095*(height-smooth(height,21))
lift = np.tanh(hollow*.75)
rgb = np.stack([np.tanh(-sx*.9),np.tanh(-sy*.9),lift],axis=-1)
data = np.rint(np.clip(128.+rgb*122,0,255)).astype(np.uint8)
out = root/'public/materials/rills.webp'
# Lossless prevents a chroma subsample from rotating shaded slopes.
assert cv2.imwrite(str(out),data[:,:,::-1],[cv2.IMWRITE_WEBP_QUALITY,101])
print(out.name,out.stat().st_size,np.mean(rgb,axis=(0,1)))
study = (151+66*rgb[:,:,0]+43*rgb[:,:,2]+24*rgb[:,:,1]).clip(0,255).astype(np.uint8)
cv2.imwrite(str(root/'.cache/rill-study.jpg'),study[::-1])
