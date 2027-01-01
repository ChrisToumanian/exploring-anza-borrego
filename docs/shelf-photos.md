# Photo reference for the recessed walls

The archive shows broad inclined shelves that break into angular slabs above smoother, deeply worn pockets. Use these shapes where the [airborne survey](rim-audit.md) leaves a recess hidden. The measured upper lip and wash floor remain the anchors.

## What matches

The embedded previews of DSC_1916 and DSC_1923 show the same broken ledge from different directions. A dark joint beneath a thin cap, a stepped corner to its right, small chips on the overlying bed and the vehicle all correspond. The two views support a relative stereo fit. Frames 1913–1918 largely change zoom. Frames 1919–1924 provide the second viewpoint. DSC_1911 and DSC_1956 also show inclined beds with scoop-shaped erosion at the foot of the wall. They were used for visual comparison only.

The two fitted frames have no GPS coordinates. No surveyed control point fixes this outcrop to a specific location in the game. Its resemblance to the southern shelves is useful for shaping similar rock. It does not identify a particular stretch of Fish Creek or establish a compass direction for the bedding.

## Shape and scale

Use **H** for the estimated height from the ground at the near rear wheel to the roof above it. In the 1100-pixel-wide side view, DSC_1923, this spans about 207 pixels. Rock and vehicle lie at different depths. Projected sizes are approximate visual proportions.

| Visible feature | Observation | Application to inferred geometry |
| --- | --- | --- |
| Bedding | Five traced edges descend 11–15° to the right in the side view. Thin seams continue through several blocks. | Carry a common incline across adjacent pieces. Follow the slope of the local outcrop for placement. |
| Broad slabs | The main front faces span roughly 55–95 pixels vertically. The long central block spans about 440 pixels along the bed. Shorter faces break after 150–250 pixels. | Vary exposed length from about two to six times face thickness. Let several fine 4–16 pixel seams die out against the heavier beds. |
| Breaks | Six traced breaks meet the median bedding direction at about 55°, 62°, 75°, 75°, 81° and 89° in projection. | Mix near-transverse splits with occasional diagonal cuts. Keep some joints continuous across two or more beds. |
| Corners | Oblique end cuts near image X 612 and 944 run sideways about 25–30 pixels over drops of 40–55 pixels. Other corners retain nearly square edges. | Clip selected corners by roughly a quarter to two-fifths of the slab thickness. Use a second smaller chip occasionally. The bevel radius remains uncertain. |
| Lower face | DSC_1911 shows several separate smooth hollows, thin projecting tongues and intervening supports. DSC_1916 shows the narrowing of a dark recess towards the exposed lower beds. | Interrupt the undercut with buttresses. Keep sharp angular fronts on the high blocks and soften the scalloped rock where it meets the wash. |

## Relative stereo measurements

Three groups of matched details compare a projecting patch with a lower recessed patch. The first two columns show the horizontal distance along the wall and the vertical drop between the patch centres. Recess is the horizontal setback perpendicular to the estimated wall direction.

| Patch in DSC_1923 | Along wall | Drop | Recess | Recess / drop | Lean from vertical |
| --- | ---: | ---: | ---: | ---: | ---: |
| Left | 0.96 H | 2.19 H | 1.19 H | 0.54 | 28° |
| Centre | 0.64 H | 1.65 H | 1.38 H | 0.84 | 40° |
| Right | 0.46 H | 0.81 H | 0.64 H | 0.79 | 38° |

For a strong local undercut, a setback of roughly half to four-fifths of the drop is plausible over a few beds. The patch centres differ along the wall, so local bends also contribute to these estimates. Applying this ratio to the entire surveyed cliff would greatly overstate the inferred depth. The underside between observations remains unknown.

## Repeat the fit

Run `python -B scripts/shelf-photos.py` with NumPy, SciPy and OpenCV. The [script](../scripts/shelf-photos.py) includes 36 matched rock details and nine approximate vehicle landmarks in image coordinates. It reads no archive files. The two pinhole cameras use centred principal points and 36 mm and 34 mm equivalent focal lengths. The fit triangulates corresponding points, adjusts the relative camera pose with a robust loss and uses the wheel-to-roof direction for vertical. A line through the outer upper patch centres defines the horizontal wall direction.

The median norm of the two-view pixel residuals is 0.27 pixels on rock and 1.11 pixels on the vehicle at the working image width. These are fit residuals on the selected points. In 120 trials perturbing rock ties by 0.75 pixels and vehicle ties by 3 pixels standard deviation, with focal lengths varied independently by up to 2%, the middle 90% of lean estimates span 26–31°, 37–43° and 35–41° respectively. This sensitivity check excludes lens distortion, the choice of vertical, wall curvature and landmark selection. It cannot establish absolute dimensions or geographic placement.
