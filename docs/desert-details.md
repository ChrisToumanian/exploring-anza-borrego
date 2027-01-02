# Scrub stands and loose gravel

The field references are original, unbundled camera images from the Anza Borrego photography archive. They guide the shapes, spacing and palette. The game uses the same [scrub atlas and instanced geometry](desert.md) as before.

| Reference | Visible cues |
| --- | --- |
| November 16, 2024, DSC_1001 and DSC_1061 | A broad pale wash with broken lines of brush along its banks. Dark, stony terraces carry much less continuous foliage than the first line of scrub. |
| April 26, 2025, DSC_3640 and DSC_3675 | Groups of low, rounded straw and silver plants, a few tall canes on the stonier areas and bare gaps between stands. |
| May 17, 2026, DSC_7591 and DSC_7598 | Close silver shrubs alongside dry, arching branches, scattered yellow grass and darker gravel. The road and the open flat are much less cluttered. |

## Placement

For each 16 m tile, [desert.js](../src/desert.js) compares each 4 m aerial colour sample with its eight neighbours. The extra row of samples on each side includes neighbouring tiles. Dark islands in otherwise pale sediment are plausible places for brush. Sharp positive brightness differences leave open channels. A rotated, smoothly interpolated 9 m field breaks up the distribution and links the smaller tufts to the same stands as the shrubs. Root slope, local contrast and shade affect the proportions of leafy, silver, dry and bare plants, their width and height and their dry-season colours.

The imagery also contains rock, terrain shadow and roads. This is a probability model for cover and the species mix is interpretive. Foliage still has to pass the local footing, route, dune and playa checks. A local four-metre gradient biases small gravel groups down the slope. More fine gravel remains exposed on darker stony terrain. The chips use a warmer, darker tint there. Mapped bars, the tower apron and collidable scree retain their separate generators.

## CPU comparison

These counts used the shipped elevation pages with bilinear sampling, 512-square RGB downsampling via Sharp, road, dune and playa masks, and maximum draw range. Counts include the existing fade margin and ground contact meshes. They exclude other scene objects, independently loaded scree and shadow passes.

| Location | Shrubs and canes before / after | Gravel before / after | Scatter triangles before / after |
| --- | ---: | ---: | ---: |
| Pinyon inspection | 1,640 / 1,696 | 1,019 / 759 | 120,818 / 112,894 |
| Canyon Sin Nombre | 1,068 / 925 | 1,028 / 649 | 103,876 / 85,410 |
| Split Mountain Road | 1,171 / 897 | 1,227 / 576 | 96,988 / 76,336 |
| Clark Dry Lake interior | 0 / 0 | 0 / 0 | 0 / 0 |

No additional meshes, shaders or textures are required. The extra lookups happen when a tile enters the ring. These CPU counts do not measure frame rate. Run `node --test tests/desert-details.test.js tests/desert.test.js tests/alluvium.test.js tests/scree.test.js` to check the Sin Nombre survey, tile reloads, bank contact, gravel contrast and physical scree.
