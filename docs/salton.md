# Salton Sea and distant ranges

The light stripe in the January 1 screenshot marks the old terrain cutoff. The game had no water material there. At maximum quality its outer grid extended about 28.7 km along each axis and the regional DEM stopped at scene X 49,136 and Z −36,864. A pale fog colour met a darker sunset at the end of the mesh. The exact vehicle position cannot be recovered from that image alone.

The Salton Sea lies northeast of the eastern driving area. Whether you can see it depends on elevation and the intervening ridges. The shoreline remains outside the driving boundary.

## Checking the view

Run the local development server and open [the ridge](http://127.0.0.1:5178/?check=salton). The position is X 25,248, Z −10,012 at roughly 998 m, facing 62° clockwise from grid north. This is an inspection point on high ground. [The fixed 15° lens](http://127.0.0.1:5178/?check=salton&still=1) makes the distant shoreline easier to inspect. At this bearing the water spans roughly 37 to 58 km from the eye. Its apparent vertical extent is about half a degree, or nine pixels in a 1,000-pixel-tall normal chase view.

At [Split Mountain Road](http://127.0.0.1:5178/?check=pavement), the sampled lines of sight at a 52 m eye elevation encounter higher ground before reaching the lake. A horizontal strip of water across every low valley would be misleading.

Run `node --test tests/salton.test.js` to repeat the shoreline, elevation and line-of-sight checks. They use the packed far DEM, approximate the foreground at 192 m spacing and measure angular visibility independently of the water colour. Run `node scripts/check-shaders.mjs` for offline linking in both rendering modes.

## Data and limits

* The outer elevation field uses four public-domain [USGS 3DEP one-third arc-second tiles](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) covering N33 and N34, W116 and W117. The DEM's flattened water surfaces include different historical levels across survey boundaries. The shoreline therefore comes from a separate satellite observation.
* Contains modified Copernicus Sentinel data (2025). The July 23, 2025 Sentinel-2B Level-2A B08 near-infrared overviews cover tiles [11SNS](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/NS/2025/7/S2B_11SNS_20250723_0_L2A/B08.tif), [11SPS](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/PS/2025/7/S2B_11SPS_20250723_0_L2A/B08.tif), [11SNT](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/NT/2025/7/S2B_11SNT_20250723_0_L2A/B08.tif) and [11SPT](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/PT/2025/7/S2B_11SPT_20250723_0_L2A/B08.tif). Dark pixels in the low basin connected to open water give a 772.7 km² footprint at this resolution. Small islands, wetlands and narrow inlets are simplified. This is a static visual estimate, unsuitable for measuring changes in lake area.
* The [USGS 10254005 daily series for that date](https://waterservices.usgs.gov/nwis/dv/?format=json&sites=10254005&startDT=2025-07-23&endDT=2025-07-23&parameterCd=62614) reports an estimated −242.60 ft NGVD 29. Applying the [Salton Sea programme's 2.113 ft vertical correction](https://saltonseaprogram.com/documents/Salton_Sea_Air_Quality_Mitigation_Program.pdf#page=29) gives approximately −73.30 m NAVD 88. This is the modelled water elevation.

Run `python scripts/salton.py` in the terrain build environment to regenerate `public/land/salton.bin`. The 1,024-square grid starts at X −55,296 and Z −98,304. It uses the same delta codec as the local DEM, with −128 marking water. The 828 KB compressed file is served locally. No additional GIS requests are made during play.

The outer rings use a dedicated shader at 256 m spacing and coarser. They extend the view beyond 100 km without changing the near camera or driving heights. Perspective depth is compressed past 21 km, preserving angular size. Both land and water follow the same spherical drop with a 6,371 km Earth radius. The reflection samples the existing fixed sunset at the local grazing angle with a cool tint and distance haze. Atmospheric refraction, live weather, bathymetry and changing water levels are omitted. Beyond the four source tiles, uncovered terrain fades into the sky.
