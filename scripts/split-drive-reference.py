"""Find local Garmin dashcam footage near game locations, without uploading media.

    python scripts/split-drive-reference.py FOLDER --check sculpt vault --before 3 --frame
    python scripts/split-drive-reference.py FOLDER --at X Z --heading 150 --radius 30

Requires PyAV (17 tested), plus the project's Node for named stops and Pillow
only for --frame. The optional JPEGs stay in the ignored .cache/split-drive.
"""
import argparse
import json
import math
from pathlib import Path
import re
import struct
import subprocess
import sys

import av

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache/split-drive'


def scene(lat, lon):
    """WGS84 to UTM 11N near the park, matching scripts/boundary.py."""
    p = math.radians(lat)
    e = .00669437999014
    ep = e / (1-e)
    a = math.cos(p)*math.radians(lon+117)
    n = 6378137 / math.sqrt(1-e*math.sin(p)**2)
    t, c = math.tan(p)**2, ep*math.cos(p)**2
    m = 6378137 * ((1-e/4-3*e**2/64-5*e**3/256)*p
                   - (3*e/8+3*e**2/32+45*e**3/1024)*math.sin(2*p)
                   + (15*e**2/256+45*e**3/1024)*math.sin(4*p)
                   - 35*e**3/3072*math.sin(6*p))
    east = 500000 + .9996*n*(a+(1-t+c)*a**3/6+(5-18*t+t*t+72*c-58*ep)*a**5/120)
    north = .9996*(m+n*math.tan(p)*(a*a/2+(5-t+9*c+4*c*c)*a**4/24
                                    +(61-58*t+t*t+600*c-330*ep)*a**6/720))
    return east-550000, 3650000-north


def media(path):
    return av.open(str(path), format='mov', options={'protocol_whitelist': 'file'})


def telemetry(path):
    # Read the 22-byte packets by index. Walking all of the video and
    # audio packets would read tens of gigabytes for a single drive.
    with media(path) as clip, path.open('rb') as source:
        for stream in clip.streams.subtitles:
            for entry in stream.index_entries:
                if entry.size != 22 or entry.pos < 0:
                    continue
                source.seek(entry.pos)
                data = source.read(22)
                if len(data) != 22 or data[:6] != b'\x00\x14PNDM':
                    continue
                lat, lon = struct.unpack_from('>ii', data, 14)
                if -2147483648 in (lat, lon):  # missing fix on cold start
                    continue
                x, z = scene(lat*180/2**31, lon*180/2**31)
                yield float(entry.timestamp*stream.time_base), x, z


def candidates(path):
    points = list(telemetry(path))
    for i, (time, x, z) in enumerate(points):
        t0, x0, z0 = points[max(0, i-1)]
        t1, x1, z1 = points[min(len(points)-1, i+1)]
        distance = math.hypot(x1-x0, z1-z0)
        heading = None
        if 0 < t1-t0 <= 2.5 and 3 < distance < 40*(t1-t0):
            heading = math.degrees(math.atan2(x1-x0, z0-z1)) % 360
        yield time, x, z, heading


def extract(path, seconds):
    with media(path) as clip:
        video = clip.streams.video[0]
        clip.seek(int(seconds/video.time_base), stream=video, backward=True)
        for frame in clip.decode(video):
            if frame.time is not None and frame.time >= seconds:
                CACHE.mkdir(parents=True, exist_ok=True)
                dest = CACHE / f'{path.stem}-{round(frame.time*1000):06d}ms.jpg'
                frame.to_image().save(dest, quality=96)
                return dest.relative_to(ROOT)
    raise ValueError('No video frame at requested time')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('folder', type=Path, help='local folder of GRMN*.MP4 originals')
    location = parser.add_mutually_exclusive_group(required=True)
    location.add_argument('--check', nargs='+', help='inspection stop names')
    location.add_argument('--at', type=float, nargs=2, metavar=('X', 'Z'), help='scene metres')
    parser.add_argument('--clips', nargs=2, type=int, metavar=('FIRST', 'LAST'), help='inclusive file numbers')
    parser.add_argument('--heading', type=float, help='require travel within 45 degrees of this grid bearing')
    parser.add_argument('--radius', type=float, default=40, help='maximum fix distance in metres (40)')
    parser.add_argument('--before', type=float, default=0, help='seconds before closest fix, within that clip')
    parser.add_argument('--frame', action='store_true', help='decode a JPEG for each match')
    args = parser.parse_args()
    if not args.folder.is_dir() or args.radius <= 0 or args.before < 0:
        parser.error('Specify a local folder, positive radius and nonnegative lookback.')
    targets = {'position': args.at}
    if args.check:
        # Use the game’s own stop table, including quoted names and decimals.
        js = """import {inspectionStart} from './src/inspection.js'
            console.log(JSON.stringify(process.argv.slice(1).map(inspectionStart)))"""
        stops = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '-e', js, '--', *args.check], cwd=ROOT))
        targets = {}
        for name, stop in zip(args.check, stops):
            if not stop:
                parser.error(f'Unknown inspection stop {name}')
            targets[name] = stop['x'], stop['z']

    best = {}
    for path in sorted(args.folder.iterdir()):
        match = re.fullmatch(r'GRMN(\d+)\.mp4', path.name, re.I)
        if not match or not path.is_file():
            continue
        if args.clips and not args.clips[0] <= int(match[1]) <= args.clips[1]:
            continue
        try:
            for seconds, x, z, heading in candidates(path):
                if args.heading is not None and (heading is None or abs(math.remainder(heading-args.heading, 360)) > 45):
                    continue
                for name, (sx, sz) in targets.items():
                    dist = math.hypot(x-sx, z-sz)
                    if dist <= args.radius and (name not in best or dist < best[name][0]):
                        best[name] = dist, path, seconds, heading
        except (av.FFmpegError, OSError) as error:
            print(f'Skipping {path.name}: {error}', file=sys.stderr)

    for name in targets:
        if name not in best:
            print(f'{name}: no matching Garmin fix within {args.radius:g} m', file=sys.stderr)
            continue
        dist, path, seconds, heading = best[name]
        bearing = 'unknown' if heading is None else f'{heading:.0f} deg'
        at = max(0., seconds-args.before)
        print(f'{name}: {path.name} at {at:.3f}s | nearest fix {seconds:.3f}s, {dist:.1f} m, course {bearing}')
        if args.frame:
            print(extract(path, at))
    return int(len(best) != len(targets))


if __name__ == '__main__':
    sys.exit(main())
