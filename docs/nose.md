# West bend above Fish Creek Wash

The block on the left in the [tower approach](screenshots/tower-approach.jpg) overhangs the wash. A single elevation at each position preserves the driving surface and loses the projecting rock above. The [generator](../scripts/nose.py) adds that rock in a separate 56 m lighting volume centered at (32566, 141, −1459). The game file `public/land/cliffs/nose.bin` contains one v6 block, 33,203 vertices and 65,793 triangles with 2 mm coordinate steps. The packed size is 888,674 bytes. There are no edits to the wash floor.

[Park beside the overhang](http://127.0.0.1:5178/?check=nose) or [approach the bend](http://127.0.0.1:5178/?check=tower). Both faces of the bend share one sky texture so looking from one side to the other keeps the same illumination.

![New rock at the bend and the original track below](screenshots/fish-creek-bend.jpg)

## Shape and evidence

The [west bend survey](../scripts/west-bend.py) identifies 147 single returns past column 211 of the 1726 × 1121 approach view. In plan, station increases toward the anticline along (0.6, 0.8) and the exposed side faces (0.8, −0.6). Measure projection from (32566, −1459). The tip projects about 2.07 m near elevation 139 m. Below it the lip narrows to about 1 m at elevations 134–136. Above it, the front steps back to the reference plane near 147 m.

The fit uses 1,094 nearby returns and the existing terrain to reconstruct the side at 24 samples per metre. The bank rises, drops away into a hollow and rises again. Stop inside the first ridge to avoid connecting the nose to the far wall. Dense measurements retain their shape. Between them, the angular fractures and ledges follow the large blocks and dark seam visible in the archive image DSC_3921. Their unseen sides and the underside above the sand are inferred.

## Checks

| Measure | Result |
| --- | ---: |
| Median / 90th percentile horizontal error on 147 returns, original grid | 1.260 / 1.992 m |
| Same rays, grid and packed nose | 0.021 / 0.080 m |
| Upper rays reaching the nose first | 147 of 147 |
| Median / 90th percentile with each strip withheld | 0.216 / 0.960 m |
| Same check on 56 points repeated across strips | 0.111 / 0.258 m |
| Minimum burial on 625 boundary edges | 1.808 m |
| Minimum separation bound from a 2.5 m radius, 2.35 m tall envelope along the road | 1.003 m |
| Lowest vertical gap above the terrain at 72 supported low samples | 3.245 m |

The checks decode the final mesh before shader displacement. Every boundary interval is buried. There are no overused edges and no reversed triangles with exposed centroids. At 82 of the upper samples, four nearby low returns support a flatter surface underneath. At 72 of those the median low return agrees with the grid within 20 cm. The minimum gap above uses those 72 locations.

Strip 165 supplies 133 of the 147 visible returns. The holdout results reflect incomplete overlap and a shared terrain grid. They flag uncertainty in the underside and where the front turns sharply away.

At row 640 of the approach, the projected edge moves from column 203 to 242.6. The most exposed nearby return is at 244.4. The [three archive camera estimates](next-faces.md) give average absolute edge errors of 5.98, 5.91 and 4.81 pixels in DSC_3918, 3921 and 3922 at 600 × 400, down from 16.76, 14.55 and 12.87 pixels. The remaining shortfall includes camera and manual tracing uncertainty. The geometry follows the laser points.

## Reproduction

Use [USGS D24 tile 11SNS582651](point-cloud.md), the packed gorge grids, the mapped Fish Creek route and the [shelf dependencies](rim-audit.md). The first command builds a local candidate. The next two only read it.

```powershell
python -B scripts/nose.py
python -B scripts/nose.py --verify --holdouts
python -B scripts/west-bend.py .cache/nose.bin
```

Pass `--output public/land/cliffs/nose.bin` together with `--verify` to check a packaged copy.
