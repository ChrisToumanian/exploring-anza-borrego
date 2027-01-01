# Salton Sea and distant ranges

The light stripe in the January 1 screenshot marks the old terrain cutoff. The game had no water material there. At maximum quality its outer grid extended about 28.7 km along each axis and the regional DEM stopped at scene X 49,136 and Z −36,864. A pale fog colour met a darker sunset at the end of the mesh. The exact vehicle position cannot be recovered from that image alone.

The Salton Sea lies northeast of the eastern driving area. Whether you can see it depends on elevation and the intervening ridges. The shoreline remains outside the driving boundary.

## Checking the view

Run the local development server and open [the ridge](http://127.0.0.1:5178/?check=salton). The position is X 25,248, Z −10,012 at roughly 998 m, facing 62° clockwise from grid north. This is an inspection point on high ground. [The fixed 15° lens](http://127.0.0.1:5178/?check=salton&still=1) makes the distant shoreline easier to inspect. At this bearing the water spans roughly 37 to 58 km from the eye. Its apparent vertical extent is about half a degree, or nine pixels in a 1,000-pixel-tall normal chase view.

At [Split Mountain Road](http://127.0.0.1:5178/?check=pavement), the sampled lines of sight at a 52 m eye elevation encounter higher ground before reaching the lake. A horizontal strip of water across every low valley would be misleading.

These additional sight lines use the expanded driving area. Positions are scene metres, with bearings clockwise from grid north. Eye height is absolute. Visibility estimates use the terrain alone and omit the vehicle, plants and roadside objects.

| Location | X | Y | Z | Bearing | Terrain check |
| --- | ---: | ---: | ---: | ---: | --- |
| Harves Lane | 39,985 | 3 | −40,953 | 19° | The first water is about 4.1 km away in the northwest arm. |
| Borrego Salton Sea Way | 38,613 | 111 | −32,249 | 68° | The first water is about 12.1 km away. |
| Northern ridge | 27,620 | 1,501.9 | −41,720 | 70° | The local 2 m survey gives a ground height of 1,497.875 m. With a 15° vertical lens tilted down 4°, the lake spans about 3° vertically between ridges. |

Run `node --test tests/salton.test.js tests/salton-shore.test.js tests/midrange.test.js` to repeat the shoreline, elevation, light direction and line-of-sight checks. The original ridge and Split Mountain probes use the packed 192 m DEM. The two road probes use the 20 m DEM and the 64 m water field. Run `node scripts/check-shaders.mjs` for offline linking in both rendering modes.

## Data and limits

* The outer elevation field uses four public-domain [USGS 3DEP one-third arc-second tiles](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) covering N33 and N34, W116 and W117. The DEM's flattened water surfaces include different historical levels across survey boundaries. The shoreline therefore comes from a separate satellite observation.
* Contains modified Copernicus Sentinel data (2025). The July 23, 2025 Sentinel-2B Level-2A B08 near-infrared overviews cover tiles [11SNS](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/NS/2025/7/S2B_11SNS_20250723_0_L2A/B08.tif), [11SPS](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/PS/2025/7/S2B_11SPS_20250723_0_L2A/B08.tif), [11SNT](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/NT/2025/7/S2B_11SNT_20250723_0_L2A/B08.tif) and [11SPT](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/PT/2025/7/S2B_11SPT_20250723_0_L2A/B08.tif). Dark pixels in the low basin connected to open water give a 772.7 km² footprint at this resolution. Small islands, wetlands and narrow inlets are simplified. This is a static visual estimate, unsuitable for measuring changes in lake area.
* The [USGS 10254005 daily series for that date](https://api.waterdata.usgs.gov/ogcapi/v0/collections/daily/items?monitoring_location_id=USGS-10254005&parameter_code=62614&datetime=2025-07-23&f=json) reports an estimated −242.60 ft NGVD 29. Applying the [Salton Sea programme's 2.113 ft vertical correction](https://saltonseaprogram.com/documents/Salton_Sea_Air_Quality_Mitigation_Program.pdf#page=29) gives approximately −73.30 m NAVD 88. This is the modelled water elevation.

Run `python scripts/salton.py` in the terrain build environment to regenerate `public/land/salton.bin`. The 1,024-square grid starts at X −55,296 and Z −98,304. It uses the same delta codec as the local DEM, with −128 marking water. The 828 KB compressed file is served locally. No additional GIS requests are made during play.

The outer rings use a dedicated shader at 256 m spacing and coarser. They extend the view beyond 100 km without changing the near camera or driving heights. Perspective depth is compressed past 21 km, preserving angular size. Both land and water follow the same spherical drop with a 6,371 km Earth radius. The reflection samples the existing fixed sunset at the local grazing angle with a cool tint and distance haze. Atmospheric refraction, live weather, bathymetry and changing water levels are omitted. Beyond the four source tiles, uncovered terrain fades into the sky.

## Shoreline and shared mask

Run `python scripts/shore.py` after installing the 20 m `ranges.bin`. The script samples 20 m overviews of the same [Sentinel-2 L2A near-infrared band](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/S2L2A.html) on a 16 m lattice. It selects counts 1–939 below −65 m connected to the lake centre and fills enclosed holes. The result covers 776.92 km² before reduction and 776.86 km² at the shipped spacing. The difference from the coarser 772.7 km² estimate above comes from sampling. The finer footprint includes 57.21 km² west of the old rendering cutoff at X 43,000.

The optional 34,712-byte `shore.bin` contains 682 × 721 posts at 64 m intervals starting at X 36,096 and Z −60,480. Each byte decodes to `4 × (value − 128)` metres after zlib inflation. Positive numbers indicate open water. If the pack fails to load, the original 192 m infrared footprint supplies a fallback at the same coordinates. All grids use UTM zone 11N, with easting `550000 + X` and northing `3650000 − Z`.

Both terrain shaders use this distance field to replace the two legacy survey levels of −70.25 and −72.50 m with −73.30 m at open water. The transition runs 116 m up the exposed shore. The closest wet post is 2,005 m outside the boundary, beyond the 992 m driving grid. The height correction leaves collision and road surfaces unchanged.

Layer 9 of the intermediate survey array stores the transposed shoreline in rows 0–681. Rows 682–1,023 hold the separate 512 × 342 Clark Dry Lake field at 12 m spacing, starting at X 14,336 and Z −40,960. Both lookups address texel centres. They share an existing sampler on all quality levels.

## Clark horizon check

A separate interpolation artefact appeared at the far edge of [Clark Dry Lake](clark.md). At `?check=clark-crust`, the geometric horizon falls at row 232.6 in the 1,440 × 810 view. At a grazing angle a triangle can cover only part of one pixel. With multisampling, centroid interpolation keeps the terrain attributes on the covered portion. This removed a broken line of bright and dark pixels without moving the terrain.

For the SwiftShader comparison, use the original PNG at Maximum quality and count RGB pixels across columns 0–1,439 and rows 200–244 inclusive. The affected frame contained 298 pure black and 393 pure white pixels. The corrected frame contained zero of either. A looser check, all three channels below 45 or all above 220, went from 692 to zero. These counts describe that camera and renderer. They are a diagnostic for this specific line, not a general test of scene exposure.

## Water colour and distant mountain light

The reflection picks up local colour from the July red, green and blue composite at an 80 m footprint. Bright dry pixels just outside the shoreline give the [exposed playa](https://saltonsea.ca.gov/about/) a pale edge. For open water, the green and blue channels on 11SNS were lower by about 6 and 10 display counts at the overlapping edges of 11SNT and 11SPS. The shader compensates for that offset over water before computing the tint. This avoids a rectangular line across the basin. The visible streaks follow satellite colour variation. Their tint and the haze are visual approximations, without any inference about water chemistry.

Run `python scripts/range-detail.py --install` after preparing the 3DEP and satellite inputs with `scripts/wide-region.py`. For every 64 m texel the script shades four 32 m receivers using the fixed 6.15° sun, the same west-southwest direction as the near field, and up to 12.3 km of terrain westward. It averages the light in linear space before square-root encoding. The 2,048 × 1,920 WebP starts at X −23,552 and Z −79,872 and occupies 506,246 bytes. The regression compares sun-facing and opposite slopes against the independent 192 m elevation grid on both sides of the basin. It also checks that shifting the lighting by 192 m along either axis weakens that agreement.

The nearer shader estimates skylight using the original survey elevation and its neighbours before applying Earth curvature to geometry. Comparing a curved centre to uncurved neighbours previously introduced about 15.4 m of false relief at 14 km, darkening flat terrain just before the far rings.

The [northern ridge camera](http://127.0.0.1:5178/?check=salton-north&still=1) looks across a foreground ridge about 6–9 km away. The haze calculation begins thinning earlier for these high views, keeping the first 3.5 km unchanged. The rate is a visual approximation. It does not use measured atmospheric conditions.
