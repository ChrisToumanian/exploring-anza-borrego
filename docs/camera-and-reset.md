# Looking around and recovering the Defender

## Camera

Scroll down outside the map or hold the right bumper to pull back. Scroll up or hold the left bumper to come closer. Drag the mouse or use the right stick to orbit. Raising the view brings the lens closer to the vehicle so the roof clears the canyon wall.

The [chase camera](../src/chase.js) starts at 9.15 m in ordinary driving. The opening view at Split Mountain has its own framing. Up to 11.6 m the vertical field of view stays at 54°. Further travel combines a longer camera arm and a wider lens. Full extension on level ground at rest reaches 28 m. A 36 mm wide frame at 15 mm gives about 100.4° horizontally on a 16:9 display. An ultrawide display that already sees more keeps its wider field of view.

The lens and both sides of its near plane are checked against the ground and overhangs. Contact shortens the arm immediately. Once clear, the camera eases back toward its requested position. Zoom survives map travel and a vehicle reset.

## Recovery

Open pause with **Escape** or **Start** and select **Reset vehicle**, press **R** or use the top face button (**Y** on Xbox). If the truck stops on its roof or side, the HUD reminds you where to find this action. A complete roll back onto the tires can resume without a reset.

[The search](../src/recovery.js) starts 4 m from the Defender. It looks for a small elevation change and a short move, ideally retaining the current heading. If necessary it samples nearby tracks and roads in both directions and sweeps staggered rings up to 960 m. Keeping the search inside the active terrain window leaves room for the full vehicle footprint. Long searches yield to the pause screen in small batches.

Each candidate must pass the following checks.

- A maximum fitted grade of 11.5%, four wheel heights within 7.8 cm of the supporting plane and body samples within 14.5 cm.
- Room under overhangs, side clearance, bumper and underbody checks, and ground to roll onto in both directions.
- Clearance from the driving boundary. When relevant, the current height distinguishes the wash from the road deck above it.

Before moving the vehicle, the game prepares the destination pages and rock contacts and checks the footing again. A rejected pose is excluded from the next attempt. Up to six candidates can be tried. If all fail, the drive stays paused. Resume and click a different location on the map. Map travel maintains the clicked location except where solid structures would intersect the vehicle.

See the [vehicle dynamics](drive-recovery.md), [camera tests](../tests/zoom.test.js) and [recovery tests](../tests/recovery.test.js).
