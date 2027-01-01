# Pebble-rich rock references

**Start with the two square samples from DSC_1717 and DSC_1710.** Both show clear, unobstructed foreground exposures with embedded grey, buff and pinkish stones. DSC_1717 captures the change in grain size across a short bed. DSC_1710 has larger blocks projecting from an irregular sandy face. They make a useful pair for the coarse eastern wall at [the Elephant Trees bend](elephant-photos.md).

The files are in the local photography archive under `2026/2026-11-13 Anza Borrego Geocaching Campout/raw/`. The capture date in both files is November 15, 2026. These are close telephoto views made during an encounter with bighorn sheep. The frames lack GPS coordinates. The sequence places the encounter before the overhang and fold photographs that morning. Its location and stratigraphic unit remain unconfirmed. Use these as local visual analogues. The [mapped samples and field photographs](lithology.md) provide the geological basis for the coarse material at wall3.

## Sample windows

All coordinates are pixels from the top left of the camera's **6048 × 4032** embedded JPEG, before any rotation or resizing. Each rectangle gives left, top, width and height. Colors are median encoded RGB values across the rectangle. Brightness gives the 10th, 50th and 90th percentiles of encoded greyscale.

| Source | Rectangle | RGB | Brightness | Use |
| --- | --- | --- | --- | --- |
| **DSC_1717.NEF**, 400 mm | **32, 2060, 1840, 1840** | 177, 162, 149 | 67, 165, 204 | First choice for smaller pebbles in a sandy matrix, thinning and thickening gravel lenses |
| **DSC_1710.NEF**, 330 mm | **800, 1260, 1540, 1540** | 167, 156, 145 | 49, 158, 198 | Second square for isolated larger cobbles, weathered sockets and broken edges |
| DSC_1717.NEF | 100, 2660, 3200, 1320 | 175, 161, 149 | 53, 164, 207 | Wider view of the same bed for lateral continuity |
| DSC_1718.NEF, 240 mm | 2260, 3050, 2080, 930 | 170, 158, 148 | 47, 161, 203 | Coarse foreground and finer seam in one frame |
| DSC_1718.NEF | 3160, 1630, 1120, 700 | 164, 133, 114 | 86, 140, 178 | Softer reddish background, useful for the palette and bed direction only |

DSC_1717 is especially useful just below the ridge crest. The broad finer seam gives the eye a rest between two rougher bands. Use larger protrusions in clusters with smooth gaps. Suppress strong baked sunlight and the dark undersides of individual rocks before adding dynamic shadows. The rear ledge in DSC_1718 shows the warmer end of the color range. The [geolocated IMG_7193 exposure](elephant-photos.md) provides an independent local color check.

## Size and uncertainty

In DSC_1717 the side-on ram spans roughly 730–760 full-resolution pixels from head to rump. Assuming a projected length around 1.3–1.7 m gives a rough scale of 1.7–2.3 mm per pixel on its plane. This is an art-direction estimate. Animal size, pose, the slope and the nearer foreground all affect it. Start with a width of **3–4 m for each square** and adjust in the driving view. At that scale, 15–75 pixel marks in DSC_1717 correspond to roughly 3–15 cm, with fewer 100–300 pixel forms around 20–60 cm. The largest blocks in DSC_1710 can be wider still. A visible mark may include multiple clasts and their shadows.

DSC_1710 and DSC_1717 cover different rock. Several nearby frames overlap them. Matching SIFT features in the 1620 × 1080 camera previews gives 1,236 inliers on the same foreground gravel in DSC_1717 and DSC_1718 at a scale ratio of 0.632. DSC_1719 also repeats that gravel at 1.002 with 2,438 inliers. DSC_1712 repeats DSC_1710 at 1.166 with 3,195 inliers. Reusing those overlapping areas side by side would repeat distinctive stones.

## Reading the local files

The preferred embedded JPEGs can be read directly with a byte slice of the NEF. The first offset is inclusive and the end is exclusive. These offsets apply to this archive copy.

| NEF | Start | End | JPEG bytes |
| --- | ---: | ---: | ---: |
| DSC_1717 | 1206272 | 4448706 | 3242434 |
| DSC_1710 | 1323008 | 4893232 | 3570224 |
| DSC_1718 | 1320960 | 4480208 | 3159248 |

For these particular files, the first 8,000,000 bytes cover every preview. Scan for JPEG starts `FF D8 FF`, identify the corresponding `FF D9` ends, include both end bytes, and verify the dimensions with a JPEG decoder. The largest image is 6048 × 4032 and its baseline frame marker `FF C0` is at byte 556 within each listed JPEG. Smaller 160 × 120, 640 × 424 and 1620 × 1080 previews also appear in each file. The separate edited wildlife JPGs have different framing. No image files were created for this reference.
