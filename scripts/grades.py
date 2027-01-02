"""Sample highway elevations and bank angles from the shipped terrain.

Run from the repository root with python scripts/grades.py. See docs/grades.md.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, map_coordinates, maximum_filter1d, minimum_filter1d, median_filter

STEP = 6 # metres between stored stations
ROOT = Path.cwd()


def stations(route):
    line = np.asarray(route['points'])
    chainage = np.r_[0., np.cumsum(np.linalg.norm(np.diff(line,axis=0),axis=1))]
    at = np.linspace(0, chainage[-1], int(np.ceil(chainage[-1]))+1)
    centers = np.column_stack([np.interp(at,chainage,axis) for axis in line.T])
    tangent = np.gradient(centers,axis=0)
    tangent /= np.linalg.norm(tangent,axis=1)[:,None]
    normals = np.column_stack([-tangent[:,1], tangent[:,0]])
    return chainage, at, centers, normals


def sections(crossings, manifest):
    from sunlight import unpack
    # Survey one-metre sections through both shoulders. Group by page so
    # crossings and adjacent carriageways read each elevation file only once.
    centers = np.concatenate([r[2] for r in crossings])
    normals = np.concatenate([r[3] for r in crossings])
    x,z = centers.T[:,:,None] + normals.T[:,:,None]*np.arange(-18,19)
    ids = ((x//2048)*256+z//2048).astype(np.int32)
    order = np.argsort(ids.ravel(),kind='stable')
    keys, first = np.unique(ids.ravel()[order],return_index=True)
    result = np.empty(x.size,dtype='f4')
    touched = set()
    for key, idx in zip(keys,np.split(order,first[1:])):
        i = (key+128)//256
        j = key-256*i
        touched.add((int(i),int(j)))
        k = manifest[i,j]
        tile = unpack(f'{i}_{j}',2048//k+1)
        u = (x.ravel()[idx]-2048*i)/k
        v = (z.ravel()[idx]-2048*j)/k
        result[idx] = map_coordinates(tile,(v,u),order=1)
    stops = np.cumsum([len(r[1]) for r in crossings])
    return np.split(result.reshape(x.shape),stops[:-1]), touched


def smooth(h,sigma):
    return gaussian_filter1d(h,sigma,axis=0,mode='nearest')


def profile(axis, heights, spans):
    chainage, at, _, _ = axis
    # Pick a representative five-metre section. The mapped centre wins
    # unless it climbs onto a bank or falls off a cut. Only the elevation
    # comes from the neighbouring bench. The paved XY path is unchanged.
    left,mid,right = heights[:,:-4],heights[:,2:-2],heights[:,4:]
    tilt = (right-left)*.25
    error = np.abs(mid-(left+right)*.5) + np.maximum(0,np.abs(tilt)-.055)
    cost = smooth(np.minimum(error,.65),8)+.002*np.abs(np.arange(-16,17))
    track = median_filter(np.argmin(cost,axis=1),size=101)
    missed = (smooth(cost[:,16],24)>.10) | (np.abs(track-16)>=7)
    idx = np.arange(len(mid)), np.where(missed,track,16)
    center = mid[idx].astype(float)
    slope = tilt[idx].astype(float)

    # DTM bridge gaps extend slightly past the mapped abutments. Also
    # reject abrupt cuts and abrupt lateral drops, closing short intervening
    # gaps before interpolating across them from the approaches.
    excluded = (np.abs(np.gradient(smooth(center,1.1)))>.14) | (np.abs(slope)>.20)
    excluded |= np.abs(center-smooth(center,8))>.32
    excluded = minimum_filter1d(maximum_filter1d(excluded,49),31)
    for start in spans:
        a,b = chainage[start:start+2]
        excluded |= (at>=a-8)&(at<=b+8)
    good = ~excluded
    level = smooth(np.interp(at,at[good],center[good]),8)
    bank = smooth(np.interp(at,at[good],slope[good]),14)
    bank = np.clip(bank,-.062,.062)
    return level, bank


def bridge_matches(routes, cache):
    # Reuse the source snapshots saved by boundary.py. Match endpoints to
    # road vertices, retaining the OSM way ID for bridge-by-bridge checks.
    from boundary import projected
    ways = {}
    for key in ('main','west','fork'):
        for way in json.loads((cache/(key+'.json')).read_bytes())['elements']:
            if way['tags'].get('bridge') in (None,'no'):
                continue
            ends = way['geometry'][0], way['geometry'][-1]
            coords = [tuple(round(v,2) for v in projected(n['lon'],n['lat'])) for n in ends]
            ways[frozenset(coords)] = way['id']
    matches = []
    for i,route in enumerate(routes):
        points = route['points']
        for j,(a,b) in enumerate(zip(points,points[1:])):
            key = frozenset((tuple(a),tuple(b)))
            if key in ways:
                matches.append(dict(way=ways[key],route=i,segment=j,a=a,b=b))
    return matches


def join(routes, axes, samples, profiles):
    # Fit one shallow plane through each common point and the grades on
    # all arms. The road keeps its own longitudinal slope past the junction.
    nodes = {}
    for i,route in enumerate(routes):
        for j,p in enumerate(route['points']):
            nodes.setdefault(tuple(p),[]).append((i,axes[i][0][j]))
    junctions = [[] for _ in routes]
    for point, occurrences in nodes.items():
        if len(occurrences)<2:
            continue
        values, arms = [], []
        for i,s in occurrences:
            _,at,xy,_ = axes[i]
            values.append(np.interp(s,at,samples[i][:,18]))
            for offset in (-14,14):
                if 0<=s+offset<=at[-1]:
                    j = np.searchsorted(at,s+offset)
                    arms.append([*(xy[j]-point),profiles[i][0][j]])
        level = np.mean(values)
        a = np.array(arms)
        directions = a[:,:2]
        # Ridge regression also covers nearly collinear continuations of S2.
        gradient = np.linalg.solve(directions.T@directions+18*np.eye(2),
                                   directions.T@(a[:,2]-level))
        for i,s in occurrences:
            _,at,xy,normals = axes[i]
            y,bank = profiles[i]
            j = np.flatnonzero(np.abs(at-s)<24)
            t = np.clip((24-np.abs(at[j]-s))/17,0,1)
            w = t*t*(3-2*t)
            y[j] += w*(level+(xy[j]-point)@gradient-y[j])
            bank[j] += w*(normals[j]@gradient-bank[j])
            junctions[i].append(round(float(s),2))
    return junctions


def encode(axis, profile, ties):
    # Delta millimetres avoid introducing 1/16 m steps on smooth pavement.
    _,at,_,_ = axis
    level,bank = profile
    s = np.linspace(0,at[-1],int(np.ceil(at[-1]/STEP))+1)
    value = np.rint(1000*np.interp(s,at,level)).astype(int)
    angle = np.rint(1000*np.interp(s,at,bank)).astype(int)
    return dict(length=round(float(at[-1]),3),ties=ties,
                rise=np.diff(value,prepend=0).tolist(),bank=angle.tolist())


def build(routes, bridges, manifest):
    by_route = [[] for _ in routes]
    for b in bridges:
        i,j = b['route'],b['segment']
        if routes[i]['points'][j:j+2]!=[b['a'],b['b']]:
            raise ValueError('Stale bridges.json. Refresh the bridge matches first.')
        by_route[i].append(j)
    axes = list(map(stations,routes))
    # Limit temporary XY and sort arrays even with the longer park loops.
    samples, touched = [], set()
    for start in range(0,len(axes),2):
        sliced, used = sections(axes[start:start+2],manifest)
        samples.extend(sliced)
        touched.update(used)
    profiles = [profile(*args) for args in zip(axes,samples,by_route)]
    ties = join(routes,axes,samples,profiles)
    roads = [encode(*args) for args in zip(axes,profiles,ties)]
    # Only the finer of two mismatched edges needs interpolation.
    seams = {}
    for i,j in sorted(touched):
        spacing = manifest[i,j]
        neighbors = ((i-1,j),(i+1,j),(i,j-1),(i,j+1))
        ratios = [max(1,manifest.get(p,spacing)//spacing) for p in neighbors]
        if max(ratios)>1:
            seams[f'{i}_{j}'] = ratios
    return dict(roads=roads,seams=seams)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--bridges-from',type=Path,help='Optional source snapshot directory from boundary.py')
    cli.add_argument('--out',type=Path,default=ROOT/'src')
    args = cli.parse_args()
    routes = json.loads((ROOT/'src/highways.json').read_bytes())
    manifest = {(i,j):k for i,j,k in json.loads((ROOT/'public/land/index.json').read_bytes())}
    if args.bridges_from:
        bridges = bridge_matches(routes,args.bridges_from)
        (args.out/'bridges.json').write_text(json.dumps(bridges,separators=(',',':'))+'\n')
    else:
        bridges = json.loads((ROOT/'src/bridges.json').read_bytes())
    data = build(routes,bridges,manifest)
    (args.out/'grades.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
    print(len(bridges),'bridges,',sum(len(r['rise']) for r in data['roads']),
          'grade stations,',len(data['seams']),'tiles bordering coarser grids')


if __name__=='__main__':
    main()
