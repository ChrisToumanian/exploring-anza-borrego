# Sandstone partings

At 1701 × 1097, compare only x 930–1350 and y 490–626. A fixed upper mask follows the underside of the principal ledge and a lower margin avoids edge effects. Both captures use the same framing.

| Measurement | sandstone-lines | sandstone-breaks |
|---|---:|---:|
| Windows with three or more repeating grooves | 15 of 21 | 0 of 21 |
| Windows with four or more repeating grooves | 11 of 21 | 0 of 21 |
| Supported dark groove observations | 102 | 26 |
| Observations in repeating runs | 75 | 0 |
| Fine contrast across rows | 4.478 | 3.621 |
| Fine contrast across columns | 3.817 | 3.841 |
| Broad contrast across rows | 3.982 | 4.047 |

Use the lines detector on matching frames only. It looks for dark troughs near horizontal in 21 overlapping strips 61 pixels wide, spaced 18 pixels apart. Each trough must have at least 70% support across the strip, with normalized response of 0.85 or more. Groups of three or more form a run when spacing stays within 19% of the median gap or 1.25 pixels, whichever is greater. Gaps must be 6–21 pixels. Within-run slopes can differ by at most 0.13 pixels per column. The search allows slopes of −0.18 to 0.18.

The contrast controls are standard deviations of differences of Gaussian profiles at 0.55 and 2 pixels or 5 and 15 pixels. They use the same mask. Fine variation across columns and larger-scale vertical variation are preserved in the revised view. Halving the original contrast numerically left its run counts unchanged.

These overlapping counts are a comparison within one small patch. They do not count distinct geological features, and zero means no matching runs under the particular thresholds. Broken or curved secondary lines are still visible.

```powershell
python scripts/sandstone-lines.py docs/screenshots/sandstone-lines.jpg docs/screenshots/sandstone-breaks.jpg
```
