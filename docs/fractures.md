# Fish Creek wall detail from lidar

The wall survey supports **subtle directional detail that varies by reach**. Most patches show a mixture of orientations. Use the measurements below to tune the shader on ordinary steep rock, keeping the existing measured cliff normals and reconstructed anticline intact.

## Suggested rendering ranges

- Start with **3–5°** of additional typical normal tilt at close range. For a unit-length perturbation in the wall tangent plane, that corresponds to a coefficient of roughly **0.05–0.09** before renormalization. Start lower where scan data already supplies fine detail. Check the combined result against the observed 1 m normal changes below.
- Try **1.2–1.5 times** as much pattern length along a local line as across it. For example, a 1 m feature could extend 1.3 m along the preferred direction. This is a rendering approximation derived from gradient contrast. The lidar does not measure a texture aspect ratio directly.
- Vary direction locally over a few metres. In the central reach, favor more nearly horizontal lines. Near the anticline give steep lines more weight. Smoothly blend between reaches. The measurements give the magnitude of the inclination and leave the left or right sign open.
- For prominent changes in shape, aim for **roughly one onset per 5 m** of visible profile at a 20° threshold. Irregular clusters and smooth intervening areas fit this statistic. A regular five-metre stripe pattern has no support here. Keep fine cracks and thin beds from the photos. The airborne measurements do not give their individual widths or spacing.

These are proposed starting values. The measurements include geometry already in the game. [The earlier displacement study](calibration.md) addresses the separate question of how much height variation a DEM misses.

## What the laser returns show

The analysis used 16,267,616 XYZ returns retained from eight USGS San Diego County D24 point-cloud tiles. The [sample code](../scripts/fractures.py) tested 7,196 locations. **871** steep, adequately sampled windows passed all checks. The [machine-readable results](fractures.json) include support counts, quartiles and break thresholds.

The median normal changes below compare pairs of local plane fits along the same face. Values in parentheses give the 25th and 75th percentiles across windows. The distances are measured in the local wall plane.

| Separation | Along the contour | Up the wall |
|---|---:|---:|
| 1 m | 14.4° (11.6–17.6°) | 14.8° (12.2–17.6°) |
| 2 m | 20.8° (16.7–26.0°) | 21.3° (17.6–25.4°) |
| 3 m | 24.3° (18.7–31.5°) | 24.4° (20.2–29.9°) |

At the same surface locations, reducing the fitting radius from 0.90 m to 0.55 m changed normals by a median **6.6°** (5.5–8.0°) across 849 windows. This includes measurement noise and differences in sample support. The proposed smaller shader perturbation leaves room for those effects.

The typical fitted directional contrast was **1.40** (1.24–1.62). Choosing the preferred direction on one side of a window and evaluating it on the far side reduced the median contrast to **1.17** (0.87–1.47) in 652 qualifying windows. The two inferred directions differed by a median **32.8°**. An extended, perfectly aligned bedding field would overstate the evidence.

### Local variation

World Z increases southward. Each row covers a range of anchor positions. Tilt is the absolute angle of the slower-varying line from the local contour. The last two columns give the proportions within 22.5° of each reference axis.

| World Z interval (m) | Windows | Median tilt | Near contour | Near vertical |
|---|---:|---:|---:|---:|
| −4608 to −3072 | 215 | 39.0° | 37.7% | 30.2% |
| −3072 to −2048 | 310 | 27.9° | 42.3% | 17.1% |
| −2048 to −1024 | 301 | 55.6° | 29.6% | 38.9% |
| −1024 to 0 | 45 | 63.1° | 13.3% | 42.2% |

The difference between the two central reaches persists after restricting both to slopes of 45–65° and median support of 15–34 points per local fit. Their median tilts then measure 31.5° (136 windows) and 57.9° (260 windows), respectively. This check only partially controls for differences in scan coverage.

Coverage is uneven. No qualifying windows fell north of Z −4096. Only three fell south of Z −512. Keep the end reaches close to a common fallback. The measured pattern includes ledges, erosion, exposed blocks and other changes in shape. The direction of a geological bed cannot be identified from this statistic alone.

### How often stronger changes occur

A break here means a transition from a below-threshold normal change to an at-or-above-threshold change between successive one-metre intervals. The count requires three consecutive valid nodes. A run of strong changes therefore contributes at most one onset. These rates pool 22,607 valid comparisons along contours and 21,500 uphill.

| Threshold | Along contour, m per onset | Uphill, m per onset |
|---|---:|---:|
| 15° | 4.81 | 4.57 |
| 20° | 5.42 | 5.05 |
| 25° | 7.04 | 6.30 |

These are inverse occurrence rates over short windows. They cannot establish a repeating distance, a fracture count or a thickness of strata. Adjacent fits overlap and the 1 m sampling grid misses narrower features.

## Reproduction

From the game repository, use Python with NumPy and SciPy. If the eight `.cache/*.cliff.npy` extracts already exist, only the last command is needed. The two preparation steps also require requests, laspy and lazrs.

```powershell
python scripts/cloud-download.py
python scripts/wash-volume.py --extract-only
python scripts/fractures.py --out docs/fractures.json
```

The [downloader](../scripts/cloud-download.py) uses the [USGS 3DEP San Diego County D24 collection](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/). The [extraction](../scripts/wash-volume.py) retains classes 0–2 near the mapped Fish Creek Wash route within its reconstruction volume, including the 104 m elevation cutoff. Some unclassified points can include vegetation. The XYZ cache omits flight-line identifiers, so this analysis cannot separate scan-direction effects or overlapping flight lines. No meshed geometry or rendered texture enters the calculation.

1. Use one spatial index per 256 m strip with a 6 m border. Randomly sample at most 512 occupied 8 m cubes in each strip with a fixed seed. Select a nearby return within 5 m of each cube center and remove duplicate anchors.
2. Fit a broad plane to returns within a 5.8 m sphere at each anchor. Require at least 250 returns and a well-defined face at least 45° from horizontal. A horizontal tangent follows the contour. Its perpendicular in the face points up the slope.
3. Lay a 7 × 7 grid at one-metre spacing in that plane. At each node fit up to 40 nearby returns within a 0.90 m projected radius. Require a return within 0.4 m, at least eight points after depth trimming, sufficient two-dimensional spread and a well-conditioned fit. Keep windows with at least 30 good nodes, ten pairs per lag and direction, and twelve complete squares. The optional 0.55 m estimate needs six points per fit and fifteen matched nodes per window.
4. For each complete square, average opposite-edge differences of the local unit normals. Form a 2 × 2 structure tensor from the two resulting vectors. Cap each square’s trace at 0.36 before summing to limit isolated corners. The smaller eigenvalue gives the preferred line direction. The square root of the larger-to-smaller eigenvalue ratio gives contrast. The two outer strips use disjoint local fits separated by a gap within the same reference plane.
5. Summarize the patch statistics with equal weight per retained window. Some windows overlap, so the reported quartiles describe the observed sample and carry no claim of statistical independence.
