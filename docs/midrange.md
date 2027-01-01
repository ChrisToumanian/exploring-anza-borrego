# Four- and eight-metre terrain for intermediate views

The road pages preserve metre-scale detail near the vehicle. The distant mountain grid has one elevation every 20 m. From [Fonts Point](http://127.0.0.1:5178/?start=fonts), many of the ravines and intervening ridges are narrower than a cell on that distant grid. The intermediate layer retains a measured elevation every 4 m through the same badlands.

## Coverage

The [builder](../scripts/midrange.py) reads the 804 existing [survey pages](../public/land/index.json) and the continuous 20 m horizon. The source layers and their survey credits are described in [the northern expansion](northern-land.md) and [terrain notes](terrain.md). No additional survey download is needed.

Each [manifest entry](../src/mid-manifest.json) is a pair of signed integers `[i,j]`. The corresponding file `public/land/mid/i_j.bin` starts at scene X = 4,096 × i and Z = 4,096 × j. A row runs east, subsequent rows run south. The 1,025 × 1,025 posts include the last row and column shared with the next pages. The storage uses the existing terrain delta format and a height increment of 1/16 m.

The 215 intermediate pages occupy 158,893,938 bytes in total. The nine pages around Fonts Point (i = 4…6, j = −9…−7) occupy 7,232,945 bytes. The central page `5_-8.bin` contains the rim.

## Shared posts and boundaries

Each intermediate page combines four 2,048 m quadrants. The builder takes every fourth post from a 1 m source, every second post from a 2 m source and every post from a 4 m source. This preserves the elevations at coincident survey posts. The bake uses the distributed bare-earth grids, before local cave meshes and runtime road grading.

The 56 quadrants without a survey page use bilinear interpolation from `ranges.bin`. That grid starts at X −18,432 and Z −61,440. Its 20 m cells span exactly five intermediate intervals. Interpolation uses integer weights before converting back to metres. Existing survey quadrants blend to the horizon over the 160 m nearest missing coverage. At each post the weight of the survey is `t²(3 − 2t)`, with `t` equal to the distance from the nearest missing rectangle divided by 160 m and clamped to 0…1. Diagonal neighbours count, so an inside corner has a rounded transition on both sides of its shared edge.

## Rebuild and checks

Run the following from the project root in the terrain Python environment.

```powershell
python -B scripts/midrange.py
```

The optional `--fonts` flag processes the nine preview pages and preserves any existing full manifest. Use `--workers 1` to reduce peak memory. The script verifies the internal quadrant joins, reads back each output and compares all 394 neighbouring page borders. All matched exactly in the first complete bake.

An independent check evaluated the decoded quadrants against the original survey grids and double-precision bilinear interpolation of the horizon. The counts below include shared borders each time they occur in a quadrant.

| Post category | Count | Result |
| --- | ---: | --- |
| Survey outside the transition | 208,693,330 | Exact source match |
| Transition | 2,821,704 | Matches the blend within height quantization |
| Survey edge on missing coverage | 72,842 | Matches the quantized horizon |
| Missing quadrant | 14,737,464 | Matches the quantized horizon |

Across the 1,536 m square at X 20,736…22,272 and Z −30,720…−29,184, 148,225 intermediate posts were compared with the interpolated horizon. The median absolute difference was 1.63 m and the 95th percentile was 5.89 m. The largest difference was 21.54 m at X 21,256 and Z −30,244. The survey there reads 342.75 m while the coarse grid interpolates to 364.29 m. These numbers describe the detail lost in the coarse representation. They do not measure absolute survey accuracy.

## Eight-metre outer layer

To extend the view beyond the 4 m pages, run the following after the complete intermediate bake.

```powershell
python -B scripts/midrange.py --outer
```

The outer pass reads the shipped 4 m files without modifying them. Every [outer manifest entry](../src/outer-manifest.json) identifies a file `public/land/outer/i_j.bin`. It starts at X = 8,192 × i and Z = 8,192 × j. Each 8,192 m square still has 1,025 × 1,025 posts in the same delta format. Its four quadrants take alternate rows and columns from the corresponding intermediate pages, preserving the original 160 m transition exactly once. A missing quadrant uses the bilinear 20 m horizon, rounded to the same 1/16 m precision.

The 65 files occupy 51,861,625 bytes. The nine around Fonts Point (i = 1…3, j = −5…−3) occupy 7,744,503 bytes. All 111 shared outer page borders matched exactly after decoding. The builder also checks each intermediate edge next to missing coverage against the horizon. An independent double-precision check verified every post, counting shared borders in both quadrants. All 56,581,335 posts in the 215 supplied quadrants matched their intermediate source exactly. All 11,842,605 posts in the 45 remaining quadrants matched the quantized horizon.
