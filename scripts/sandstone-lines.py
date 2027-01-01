"""Measure repeated thin partings in matched 1701 x 1097 sandstone captures."""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks


def runs(peaks, slopes):
    # Tolerate modest perspective, JPEG phase and weathering. Require at
    # least three parallel dark grooves containing two nearly equal gaps.
    longest = 0
    members = set()
    for i in range(len(peaks)):
        for j in range(i + 3, len(peaks) + 1):
            gap = np.diff(peaks[i:j])
            if min(gap) < 6 or max(gap) > 21 or np.ptp(slopes[i:j]) > .13:
                break
            if np.max(np.abs(gap - np.median(gap))) <= max(1.25, .19 * np.median(gap)):
                longest = max(longest, j - i)
                members.update(peaks[i:j])
    return longest, len(members)


def statistics(lum, detail=False):
    # Measure dark narrow troughs on vertical profiles. Ignore the main
    # shelf itself and the upper/lower margins of the requested window.
    response = gaussian_filter1d(lum, 2, axis=0) - gaussian_filter1d(lum, .55, axis=0)
    x = np.arange(930, 1351)
    top = np.interp(x, [930, 1040, 1090, 1160, 1230, 1300, 1350],
                       [535, 536, 535, 519, 505, 499, 498])
    y = np.arange(490, 627)
    use = (y[:, None] >= top) & (y[:, None] <= 621)
    # Distinguish a loss of horizontal lines from wholesale blur or contrast loss.
    fine_x = gaussian_filter1d(lum, 2, axis=1) - gaussian_filter1d(lum, .55, axis=1)
    broad_y = gaussian_filter1d(lum, 15, axis=0) - gaussian_filter1d(lum, 5, axis=0)
    contrast = [np.std(k[use]) for k in (response, fine_x, broad_y)]
    dx = np.arange(-30, 31)
    angles = np.linspace(-.18, .18, 25)
    rows = y[None, :, None] + angles[:, None, None] * dx
    lo = np.clip(np.floor(rows).astype(int) - 490, 0, len(y) - 2)
    mix = rows - 490 - lo
    measures = []
    for centre in range(960, 1321, 18):
        col = centre - 930 + dx
        patch = response[:, col]
        sigma = max(1., np.std(patch[use[:, col]]))
        sample = (1 - mix) * patch[lo, np.arange(61)] + mix * patch[lo+1, np.arange(61)]
        valid = ((rows >= top[col]) & (rows <= 621)).all(axis=2)
        energy = np.clip(sample / sigma, -3., 3.).mean(axis=2)
        energy[~valid] = 0
        coverage = (sample > .24 * sigma).mean(axis=2)
        winner = np.argmax(energy, axis=0)
        profile = energy.max(axis=0)
        peaks, _ = find_peaks(profile, distance=6, height=.85, prominence=.44)
        peaks = peaks[coverage[winner[peaks], peaks] >= .70]
        longest, repeated = runs(y[peaks], angles[winner[peaks]])
        measures.append((len(peaks), longest, repeated, np.max(profile)))
        if detail:
            print(f"x {centre:4d}  longest {longest}  rows", *y[peaks])
    count, longest, repeated, strength = np.asarray(measures).T
    return contrast, count, longest, repeated, strength


def score(path, detail=False):
    with Image.open(path) as im:
        if im.size != (1701, 1097):
            raise ValueError(f"{path} requires a matching 1701 x 1097 view")
        lum = np.asarray(im)[490:627, 930:1351, :3] @ np.array([.2126, .7152, .0722])
    contrast, count, longest, repeated, strength = statistics(lum, detail)
    print(path.name, f"fine_y={contrast[0]:.3f}  fine_x={contrast[1]:.3f}  broad_y={contrast[2]:.3f}"
          f"  supported={int(count.sum())}"
          f"  in_runs={int(repeated.sum())}  runs3={sum(longest>=3)}/21"
          f"  runs4={sum(longest>=4)}/21  longest={int(max(longest))}"
          f"  median_peak={np.median(strength):.2f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("captures", nargs="*", type=Path, default=[Path("docs/screenshots/sandstone-lines.jpg"),Path("docs/screenshots/sandstone-breaks.jpg")])
    parser.add_argument("--detail", action="store_true")
    args = parser.parse_args()
    for capture in args.captures:
        score(capture, args.detail)
