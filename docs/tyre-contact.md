# Tyre and alloy review

The supplied tyre is 300 mm wide and runs at a 392 mm radius. With 1,746 kg in the drivetrain model, equal static loading gives about 4.28 kN per corner. The prototype aims at a short, slightly rounded footprint in soft off-road trim. The visual estimate does not model air pressure, individual carcass cords, or measured spring forces.

## Contact and shape

The original four hub heights, steering, rotation, contact solver and driver state are unchanged. Nine of each hub's fifteen existing seat samples provide a local slope in the steered frame. The high side of the fitted plane bounds the drop of adjacent tread blocks. Full droop, flight, non-planar ground and an isolated cobble reduce or remove the flex. The lower sidewall broadens between the bead and shoulder while tread normals turn toward the contact plane. The rigid rim and brake stay fixed relative to the hub.

A CPU mirror sampled four real tyre meshes at 96 rotations per wheel. On a flat surface the median length of the band within 2 mm of the ground grew from 49 to 175 mm. Within 0.25 mm, the nominal footprint spans approximately 147 by 192 mm, including the grooves. Maximum lower cheek deflection was 5.39 mm and maximum tread shift was 11.41 mm. The sun shadow pass uses the original rubber silhouette. The nominal tread shift is smaller than a sun shadow texel. No new draws or texture reads are needed.

Across 8.02 m of the corrected south approach heightfield starting at (32682.93, −1211.65), roll reached 0.162 radians and sand settlement reached 27.7 mm. The median signed clearance changed from +0.04 to −0.04 mm. Peak penetration stayed at 3.63 mm. These are mesh-to-terrain measurements from the CPU mirror. Chrome checks at `?check=camber&still` and `?check=turn&still` showed an overly bright strip around the curved shoulders of the tyres.

## Sky light around the tread

The tyre now blocks diffuse light in two stages. A low section at 40 mm covers the footprint. A broader section at 170 mm takes out some of the remaining sky at the shoulder. Both sections follow the sprung wheel and fade out on lift. The direct lights and existing chassis shade stay unchanged. See the [rear three-quarter view](screenshots/sin-blocks.jpg).

Run `node --test tests/tyre-contact.test.js tests/tyre-light.test.js`. On a flat surface, 160 cosine-weighted rays at each of 25 points around an unsteered rear tyre give a reference for the fraction of visible sky. The mean absolute difference from the estimate fell from 0.177 to 0.109. This checks occlusion by the opaque model. Bounced light, the GPU ground mesh and direct lighting all affect final pixel brightness.

## Alloy

The GLB has a single constant alloy base colour. Rays identify a dish near 176 mm radius roughly 50 mm behind the rolled lip at 218 mm. The new shader uses those dimensions and actual spoke depth to collect brake dust in the dish and bolt seats while leaving the lip slightly smoother. The original hubcap and spoke geometry are preserved.

## Inspection

Use the existing lip stop. The left rear wheel occupies about 304 px in a 1701 by 1097 capture with `view:{look:.93,pitch:.032,distance:4.33,framing:-.17}`. Use `look:1.52,framing:-.32` for broadside and `look:2.14,framing:.20` for left front. The same setup works at ridgeRun and platesWest. At camber the broadside view keeps the contact inside the frame.

See the [parked Chrome view](screenshots/defender-broadside.jpg). Run `node --test tests/defender-footprint.test.js tests/defender-panels.test.js` against the bundled model. The local `?check=broadside&still` and `?check=tyre&still` presets reproduce the close-ups.

## Weathering

The [lower doors](screenshots/defender-dust.jpg) now collect dust in patches. Using the same brightness signal for the amount of dust and height of the dust line had almost cancelled the variation over the sills. The filtered slopes of the sand scan now control some of the height. The base green and the paint above 0.987 m remain unchanged. The lower-door mean coverage changed by less than one percentage point on each side at the reference scale of 116 pixels per metre.

The [tyre comparison](screenshots/defender-tread.jpg) includes extra pickup on the rounded ends of the tread blocks and a little more fine dust on the sidewalls. The rubber keeps its existing grain, wheel-space texture, lettering and shadows. This is a dry wash material. Driving over different ground does not change the accumulated dust. Run `node --test tests/defender-dust.test.js tests/defender-road.test.js` for the scan and GLB checks.

Compare the [earlier rear corner](screenshots/sandstone-breaks.jpg) with [direct sunlight blocked by the canyon](screenshots/defender-shade.jpg) and the [open wash](screenshots/defender-ridge.jpg). In Sandstone Canyon the sun ray hits the elevation grid about 7.5 m from the driver. A small direct light previously remained to keep the ground shader's compensating division finite. In a near-mirror alignment the narrow clearcoat highlight amplified the residual light. The minimum fell from 0.038 to 0.0005. The hemisphere and surrounding reflections still contribute in full shade.

Run `node scripts/reverse-glint.mjs` from the game root. The CPU replay samples the original GLB, chase camera and sunset direction at 30 frames per second. At 0.233 s in reverse, the strongest original rear sample showed a direct red term of 2.30 in linear light. With the new minimum the same sample fell to 0.030. These are estimates before tone mapping with mean surface roughness. They exclude scan slopes, local shadows and pixel filtering. The replay explains a localized bright flash followed by darkening. The earlier report of the entire rear turning black remains unconfirmed.
