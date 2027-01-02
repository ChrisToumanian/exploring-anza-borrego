# Lake Cuyamaca from the park

[Start on the ridge](https://www.zipfx.net/anzaborrego?start=cuyamaca) and look south-southwest. The lake lies outside the driving boundary. The launch point is inside the western edge of the park at game coordinates (−10,392, −768), on ground about 1,476 m above sea level. A foreground ridge and the peninsula screen parts of the water. The map shows its outline under the same outside-area shading as the rest of the valley.

The [Lake Cuyamaca Recreation and Park District](https://www.lakecuyamaca.org/history) describes the dike between the deeper western basin and the seasonal eastern basin. [Helix Water District’s 2026 master plan, figure 2.11.2](https://www.hwd.com/DocumentCenter/View/3575/CIP-Master-Plan-2026---FINAL-PDF#page=55) provides an aerial comparison for a wetter season. The model follows the date of the game's regional imagery. It keeps the open meadow east of the dike dry.

![Lake Cuyamaca and its valley seen from the ridge in v0.4.1](screenshots/cuyamaca.png)

## Survey and rendering

- The [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) terrain holds the western water surface at about 1,409.2 m. The shoreline is an estimate from 10 m [near-infrared](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/NS/2025/7/S2B_11SNS_20250723_0_L2A/B08.tif) and [red](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/NS/2025/7/S2B_11SNS_20250723_0_L2A/B04.tif) cells. Contains modified Copernicus Sentinel data 2025, tile 11SNS, 23 July.
- The connected dark-water footprint covers about 0.354 km². The map simplifies that outline by 15 m. The nearest mapped water cell centre is about 194 m outside the playable edge. The rest of the 9.2 by 6.3 km scene uses a 20 m vegetation index to distinguish grass, marsh and wooded slopes in the aerial colours.
- The terrain shader samples the HDR sky and checks heights along the reflected ray to approximate the hills on the far bank. The valley and water share the ordinary atmospheric fade. There is no separate water mesh. Two unused alpha channels in the existing rock texture array hold the fields, keeping the same draw count and texture-unit budget. The compressed data adds 140,216 bytes. If unavailable, the aerial imagery still renders.
- A line-of-sight check at the arrival point, with an eye 2.7 m above ground, cleared 291 of 707 sampled water cells on the installed driving elevation tiles. This checks terrain visibility only. Park access, present water levels and vegetation can differ from the game.

## Rebuild and verify

Run `python scripts/cuyamaca.py` with the regional DEM from `scripts/wide-region.py` in `.cache/wide/regional.npy`. The script reads just the valley window of the source bands and caches it. It writes `public/land/cuyamaca.bin` and `src/cuyamaca-map.json`. Run `node --test tests/cuyamaca.test.js tests/map-pointer.test.js` and `node scripts/check-shaders.mjs` to check the boundary, viewshed, loading fallback, map and shader linkage.
