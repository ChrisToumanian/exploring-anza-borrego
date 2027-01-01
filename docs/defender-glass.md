# Defender glazing and upper body

## Baseline

In the broadside frame the two main windows are almost indistinguishable. The mid-door and pillar also change little across their width. The original shader used one rectangular side profile and one rear profile, leaving the rear quarter and high roof panes at the minimum 19% cabin contribution. The slanted door edge was missed. The sliding window has a second layer in the supplied mesh, but the opaque outer face hid it.

The table uses Rec. 709 weights on 8-bit display RGB, with a 1.2 px Gaussian filter to reduce JPEG noise. Each coordinate tuple gives the left, top, right and bottom of a sampled rectangle, excluding the right and bottom boundaries. These baseline frames include earlier tyre and paint improvements.

| Capture | Sample | Bounds | Median luma | 5th–95th |
| --- | --- | --- | ---: | ---: |
| defender-broadside | Door glass | 411,432,573,565 | 22.1 | 16.2–24.4 |
| defender-broadside | Cargo glass | 699,438,968,555 | 22.4 | 15.2–28.2 |
| defender-broadside | Alpine light | 727,381,935,404 | 12.1 | 11.5–35.8 |
| defender-broadside | Painted pillar | 624,434,665,556 | 55.8 | 55.3–57.2 |
| defender-broadside | Lower door | 361,645,511,744 | 50.8 | 49.1–53.3 |
| east-blocks | Door glass | 901,793,934,838 | 28.8 | 24.8–34.3 |
| east-blocks | Cargo glass | 764,778,860,837 | 22.2 | 15.8–30.5 |
| east-blocks | Lower door | 915,897,966,918 | 63.4 | 61.7–64.5 |

## Optical assumptions

The exterior stays opaque and writes depth. The existing forward tint and index 1.52 are unchanged. The second reflection now assumes that most absorption is toward the cabin face, with one quarter of the tint optical depth along each inner reflection leg. This is a visual approximation. The green-channel normal-incidence return rises from 5.44% to 7.16%, below an untinted two-interface return of 8.17%. The original front reflection remains across the overlap. A CPU transfer-curve check in a synthetic neutral field of 0.14 linear predicts that the centre of a fully exposed pane would move from about 22.5 to 25.7 on the display scale. The estimated lower and upper values are 22.9 and 28.6 before the perimeter shadow.

Seven opening profiles follow the original GLB. The door, cargo, windscreen, rear, rear quarter, roof side and roof hatch each have their own edge response. The inner strip at local Z 1.099–1.124 m filters only the cabin term. Pixel coverage softens that strip at distance. The existing broad cubemap sample gives the upper glass a different sky contribution from the lower glass. No extra samples or geometry are required.

The body reuses the same side openings to attenuate indirect light at the gasket and under the sloped eave. The original green, physical upper panel normals and cast-shadow settings are unchanged. The rubber seals have a dielectric return of about 2.8%. An invalid depth now rejects local parallax correction. Both reflection colour terms still use finite-value fallbacks.

## High-mounted rear stop lamp

The centre lamp was invisible even under full braking. The supplied GLB puts source 87 at local Z 1.816706 m, about 2.1 to 2.3 mm behind the outer rear pane of source 81. That glass now writes opaque depth to preserve a dark cabin without an interior. The depth test discarded the lamp.

The Defender renderer retains the six original vertices, trapezoidal outline, UVs, lens maps and brake input. For this lens alone the vertex shader projects its face 3.2 mm rearward. This leaves about 1 mm clearance above the glass. Front-face additive blending introduces only the attenuated red emission. The alpha channel scales with brake input, so release restores the existing dark tint and window reflection. Foreground objects still occlude the light. The cabin, body, other lamps, supplied file and draw count are unchanged.

### Verification

A CPU ray check through 119 points at nine angles found the original lamp entirely behind the opaque cabin glass. With the offset in place all 1,071 rays reached the lamp first. [The Chrome capture](screenshots/defender-stop.jpg) shows the simulation's brake signal set to full pressure in a parked development view. Switching it off returned the window to black with the outer lights at their running brightness. The test switch is excluded from the game. Use Space in [the chase view](http://127.0.0.1:5178/?check=wall4) to inspect it manually.

```sh
node --test tests/defender-glass.test.js tests/defender-stop.test.js
```
