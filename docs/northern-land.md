# Fonts Point, Clark Dry Lake and Ocotillo Wells

The streamed landscape now has 804 square tiles, each 2,048 m across. The expansion adds 533 tiles and upgrades the two existing tiles at Blow Sand Hill. They meet at X 28,672, less than two metres from the dune marker. All other southern tiles retain their original files.

| Grid spacing | Number of tiles | Use |
| --- | ---: | --- |
| 1 m | 256 | Fonts Point and its approach from S22, Clark Dry Lake, Shell Reef, Pumpkin Patch, Blow Sand Hill, the new highway corridors and earlier southern routes |
| 2 m | 403 | Connecting roads, buffer around landmarks, outer boundary and much of the open desert |
| 4 m | 145 | Areas away from the mapped roads and landmark corridors |

## Survey and imagery

The elevation build uses public-domain USGS 3DEP data. It reads the [San Diego County D24](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_SanDiegoCo_D24/0_file_download_links.txt) survey in preference to the [Salton Sea EarthMRI 2021](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_SaltonSea_EarthMRI_2021_D21/0_file_download_links.txt) and [Eastern San Diego County 2016](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_Eastern_SanDiegoCo_2016/0_file_download_links.txt) surveys where they overlap. A few files in the official project buckets are absent from the corresponding bulk lists. The fetch script includes those extra cells explicitly. The remaining gaps, about 1% of the new and upgraded area, use [one-third arc-second terrain](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) sampled on an 8 m lattice. Tile spacing describes the delivered grid. The original survey detail varies.

At Fonts Point, six [original-product 50 cm survey tiles](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/OPR/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_1_D24/TIFF/USGS_OPR_CA_SanDiegoCo_D24_11SNS571680.tif) cover a 1,536 m square across the rim. The build averages adjoining source pixel centres into a continuous grid of 3,073 × 3,073 posts beginning at X 20,736, Z −30,720. All posts have valid measured elevations. The 1 m page samples alternate posts and transitions into the county DEM over 40 m at the edge. Along X 21,429 the crest at Z −30,020 reaches about 393 m and the eroded ground 140 m farther south is about 322 m. These are bare-earth heights. Individual overhangs and the undersides of rocks are beyond what a height grid can describe.

The new pages use 94 USDA Farm Service Agency NAIP aerial quadrangles from May 1, 3 and 19, 2024 via the [Microsoft Planetary Computer catalogue](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip). The build uses cached 60 cm originals where available and 1.2 m overviews for additional quads. Pixels missing from the NAIP mosaic use the regional colour map. Contains modified Copernicus Sentinel data 2025. [Regional processing and credits](terrain.md).

## Rebuild and check

Run the following commands from the repository root with the terrain Python environment. Preserve the original southern tiles and the first 271 entries of the manifest. The source cache must include the four regional USGS one-third arc-second DEMs described in [the terrain notes](terrain.md).

```sh
python scripts/wide-region.py
python scripts/northern-sources.py
python scripts/northern-tiles.py --infill
python scripts/northern-seams.py --install
node --test tests/coverage.test.js tests/terrain.test.js
```

The staged output is in `.cache/northern-land/land`. If reusing a cache after changing sources, pass `--rebuild` to the tile builder. The seam pass preserves original boundaries, reconciles corners and fits fine edge posts to each coarser neighbour before quantizing to 1/16 m. It verifies the resulting edges before copying the new tiles and installing `public/land/index.json` last. The runtime downloads pages near the vehicle as it moves.

The coverage test checks the entire driving polygon, the 992 m near field, every mapped road and the named landmark elevations. It also decodes all imagery and terrain, checks shared heights and detects blank imagery or sudden colour changes at tile edges.
