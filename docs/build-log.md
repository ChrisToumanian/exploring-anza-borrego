# Anza Borrego build log

## 2027-01-01 · Geography and assets

- Cloned ChrisToumanian/exploring-anza-borrego at bf97cfe in the requested anza-borrego folder. Keep ZIPFX publication on hold for review.
- Examined the local Skybox vehicle, Polar Bare Run sky, orbit and control work, and SceneAnything's landscape pipeline. Reuse the actual Trail 4x4 rig and the controls conventions. Adapt SceneAnything's separation of appearance and surface geometry to projected aerial imagery over registered bare earth. No office footage or model weights belong in this repo.
- Use metres in UTM 11N with a horizontal origin of 550000 E, 3650000 N. World +X is east, +Y is up, -Z is north. Fit the outline to the submitted map and enforce SR 78 and S2 even where the red line extends past the road.
- Retrieved the 2024 San Diego County 3DEP one-metre project and a July 2025 Sentinel-2 scene. Build a coarser continuous mountain backdrop from regional USGS elevation. Keep full GIS downloads out of Git.
- Reviewed [Codetaur's comparison](https://x.com/codetaur/status/2138866052029411706) and [the engine and graphics library roundup](https://x.com/JamesDa55049936/status/2138417351460864376). The first calls out terrain popping. Use nested moving grids with edge morphing and prefetch. The second recommends existing rendering, physics and world-building tools. Use Three.js, photographic environment lighting and tone mapping, with just the driving simulation needed here.
- Local Anza Borrego photos are reference for scale, plant forms, pale sands and reddish eroded rock. Keep the photo archive outside the game.

## 2027-01-01 · Driving review

- Built the full road-bounded landscape with 271 elevation and photo pairs. The [coverage audit](terrain-audit.md) includes shared edges, aerial coverage and the drive between the entrance and Wind Caves. The regional DEM and Sentinel scene continue beyond the driving limit.
- Replaced the initial Skybox prototype with the supplied [Defender](defender-design.md). Retained its exterior and wheel details, removed the interior and accessories, and set up the green paint, reflective glass, working lights, axle travel and steering.
- Locked sunset lighting and blended two photographic sky panoramas without thresholding the clouds. Added shadow fill for the gorge, near-field contact shading, headlight scatter and a depth reconstruction pass using integer texel positions to address the moving vertical stripe.
- Corrected camera direction and upward viewing, made braking progressive, added ballistic launches over crests and tightened the low-speed turning circle. The [desert driving reference](https://x.com/threejs/status/2138790594264899984) informed wheel effects. Dry washes now retain tire marks and wind carries the dust. Paved surfaces suppress both per wheel.
- Removed repeated cliff patterns by blending irregularly placed photographic samples. Acquired the original half-metre San Diego County elevation product. Added three high-resolution blocks covering 7.08 km² around Fish Creek. The worker and rendering code use texture arrays to keep sampler use within the Chrome WebGL budget.
- Moved the default start to the west-wall anticline. The entrance remains available for development checks. Compared the launch view with the supplied closeup and local archive frames.
- Integrated five processed loops from a real TDI recording. Lowered the top pitch, held gears longer and reduced periodic rumble on the two high-rev takes. Fixed the local server's asset watcher so newly installed data and audio are discoverable on reload.
- Tested the local Chrome build under the intended ZIPFX path. Public deployment remains pending approval.


## January 1, 2027 · Fish Creek field detail

- Registered photographs from two visits with airborne laser measurements for the [fold at the start](anticline.md). Added [sparse 3D laser measurements](point-cloud.md) in nine sections along the wash. Checked each adjacent pair for identical samples at shared edges.
- Added a trail map, tachometer, MPH readout and [pause controls](screenshots/controls.jpg). Escape and Start freeze the simulation and silence the engine.
- Added progressive wheel slip, body clearance probes and a swept chase camera. Tested reversing against the reconstructed rock face. The transmission holds gears longer and the highest-speed engine takes have less periodic rumble.
- Added [shallow sand](sand-physics.md) in low areas between opposing banks. Individual wheels settle into the sand, leave broader grooves and kick up grains. Roads and loose hillsides are excluded.
- Refined the dark glass, paint and local reflections. Updated the probe to publish only complete sets of six views. The browser tests use the local development and production preview servers. No ZIPFX publication.


## January 1, 2027 · Close canyon walls

- Analyzed 16,267,616 retained laser returns. [871 steep windows](fractures.md) had enough support for a directional estimate. Compared [published geology and sample sites](lithology.md) with five repeatable camera locations.
- Added [adaptive terrain triangles and procedural rock](cliff-detail.md). A measured comparison found shorter edges on every steep cell tested. Refined the wash contact, corrected screen-space shadow streaks and changed the scattered rocks to match the local sediment.
- Restored missing survey sections on transient network failures. Smoothed the outer cutoffs of the 3D survey. Added regression checks for stale responses, failed requests and corrupt payloads.
- Ran 86 tests and built the local ZIPFX preview. Drove away from the fold and checked Escape pause and resume in Chrome. The browser showed occasional one-second gaps between animation callbacks during unattended checks. A [live view of the redder reach](screenshots/elephant-trees.jpg) is available.


## January 1, 2027 · Southern ledges and the wash below them

- Compared the spires in the [earlier south-facing screenshot](screenshots/fish-creek-south.jpg) against three laser flight lines. Built [four 3D ledges and corrected the wash below three of them](rim-audit.md). Across one 9.5 m strip the packed rim's median vertical difference from the source points fell from 2.94 m to 3.7 cm. The inferred undersides still need comparison with ground photos.
- Baked directional skylight in the rock volumes. Repacked the aggregate and quarry textures into an array to keep the total within 16 texture units. Rechecked Chrome after the earlier graphics warnings. [Driving by the shelf](screenshots/shelf-drive.jpg) shows a remaining issue with the unnaturally straight, regularly spaced grooves at the base of the neighboring wall. Measure those against the raw cloud before adding more surface detail.
- Updated [the anticline](anticline.md) with softer exposure, shared stone colors and color-only outer triangles. The Defender's suspended wheels, chassis and nearby cobbles now share a contact shadow that follows the hubs. The projecting rib near the rear spare also has better collision coverage.
- Verified the local production build and development server in Chrome, including the default view, the southern approach, moving camera, MPH readout and Escape pause and resume. All 99 tests passed. No ZIPFX publication.

## January 1, 2027 · Lower walls and wheel contact

- Located grid-related fluting below the southern shelf. Compared six cubic settings at five sites in the [local survey audit](wall-profile.md). Changed [the rock detail](cliff-detail.md) to follow layered breaks with chipped corners, narrow cracks and shaded undersides. The lookup uses the existing D24 heights and local photographs.
- Checked rock color, shading and geometry separately in local Chrome. Repaired overly sharp joints in direct sun and reduced the stretched dark grooves on the lower walls. [Earlier view](screenshots/recess-before.jpg), [same position after](screenshots/recess-after.jpg) and [driving alongside the shelf](screenshots/recess-drive.jpg). Some vertical streaks remain. Compare the lower contour and the shape of the overhang against DSC_1916 before extending inferred geometry.
- Updated [gravel placement, chipped blocks and tire contact](desert.md). Verified acceleration, camera orbit and wheel contact beside the shelf and the local production preview at the anticline, including Escape pause and resume. Engine audio and shift timing are unchanged.
- All 102 tests passed. The local ZIPFX build succeeded with the existing JavaScript chunk-size warning. No publication.

## January 1, 2027 · Rock between the surveyed lip and wash

- [Rebuilt four Fish Creek shelves](side-fit.md) with 881 candidate side returns, variable beds and short fractures. The [two-view study](shelf-photos.md) supplied proportions for missing rock. Those frames have no GPS tags. The original anticline and the 1,026 floor corrections remain in place.
- Compared the packed geometry with the same 881 points. The median distance fell from 0.926 to 0.132 m. Withholding 1.5 m strips from the side fit in four separate reconstructions gave a median of 0.291 m. The largest remaining uncertainty is on the high tier.
- Cast short rays for shading inside the joints, welded edges after packing, and checked that every open edge stays inside the terrain. The [Chrome capture](screenshots/survey-beds.jpg) shows the reconstructed lip above the [updated Defender paint](defender-design.md). There are still some vertical streaks on the lower bank.
- Checked camera orbit, tyre contact and acceleration in local Chrome at the ledge. Verified the anticline spawn, Escape controls and acceleration in the local production preview. All 107 tests passed. The local build succeeded with the existing JavaScript chunk-size warning. ZIPFX remains unpublished.
- The [next survey target](outcrop-sites.md) is the east wall by Elephant Trees. It has 1,745 repeated upper hits and a clear gap between outcrops. Keep that gap and preserve the floor height where it already agrees with the lower points.

## January 1, 2027 · Elephant Trees east bank

- Added [two side reconstructions](elephant.md) with measured projections and an irregular undercut. The same road-level camera shows the [former grid](screenshots/elephant-before.jpg) and [new profile](screenshots/elephant-after.jpg). The wash floor, driving controls and folded sandstone are unchanged.
- Matched an [archive skyline](elephant-photos.md) at the eastern bend. Its bluff is about 630 m away and has similar measured roughness. Used it to guide the short seams, stones and fine matrix. Changed the projection of the wall textures underneath ledges. Some fine streaks remain.
- [Withheld each laser strip](elephant-audit.md) and refit the surfaces. Across 1,541 repeated upper observations, the median horizontal discrepancy was 5.9 cm, with 97% within 25 cm. All 1,413 boundary edges were buried before shader displacement. No obstruction below 2.35 m was found in 12,077 samples on the verified wash shoulder.
- Refined [wheel and axle shading](defender-design.md) and corrected the red running and brake lamp positions. Checked the [Defender at the new wall](screenshots/east-ledge.jpg), tyre contact and camera in Chrome. Verified the packaged game at the anticline, including pause, resume, reverse gear and the white reversing lamp. All 113 tests passed and the local build completed with the existing chunk-size warning. No ZIPFX publication.
- Next survey priority is the [north bend](outcrop-sites.md) and the gap below the separate cap. Use raw returns around the 102 m wash where the normal cache is incomplete. Also check rectangular shadows and stretched surfaces at the base of the next exposures before extending the appearance farther.

## January 1, 2027 · North narrows and first bend

- Reconstructed [three upper faces](north.md) from the original D24 laser tile. Kept the half-metre wash and the original spawn. Compare the [old vertical strips](screenshots/west-narrows-grid.jpg) with the [new ledges](screenshots/west-narrows-rock.jpg) at the same camera. The [field study](narrows-reference.md) separates the changing orientation of the buttress from the unique fold farther south.
- Recovered a missed projection on the high cap by retaining the full depth correction from the nearer laser cluster. Closed the sections into the bank and used procedural fill to cover sparse vertical strips near the wash. Tried a lower toe and kept the version with more clearance. [All 1,583 edges](north-audit.md) end under the original ground before shader offsets. Rebuilding the chosen pack produced identical bytes.
- Withheld each of four flight strips in turn at each of three sites. Median error was 19.8 cm across 3,106 withheld observations and 11.5 cm where two strips saw the rock. The west wall is sensitive to a single flight. Undersides remain inferred.
- Integrated [directional shade for plants and stones](desert.md) and ground contact in hollows. Checked the west wall, Elephant Trees, gravel bank, southern recess, and the packaged start in local Chrome. A fetch failed in the isolated preview during one navigation. The playable server loaded both sectors successfully. Verified the pause controls and forward acceleration. All 118 tests passed and the local build completed with the existing bundle size warning. ZIPFX remains unpublished.
- Next, check the remaining vertical facets low on the west wall, particularly the overlap with the half-metre grid. The headlight-lit brush near Elephant Trees has a sharp dark edge. Investigate the common transition between projected detail and the native grid across other sections before changing the measured rock.

## January 1, 2027 · The lowest three metres of the wall

- Isolated geometry, shading, photo projection and survey support at the foot of the west wall. The [profile test](toe-profile.md) shows a rise of 16.75 m over one 50 cm interval in the underlying elevation grid. Replaced an extra sideways offset with a directional cubic interpolation along the bank. In the worst height jump section, the 90th percentile of grid-row turns fell from 13.9° to 6.8° at 6.25 cm spacing. [The matching view](screenshots/west-wash-contact.jpg) still shows a few upright creases.
- Fitted the [dry channel](wash-contact.md) across all three high-resolution grids from the mapped trail and local floor elevations. Added procedural wear beneath the shelves using the same contacts on both surfaces. The extra displacement only affects rendering, fades near the sand and protects the fold. [Driving under the southern ledges](screenshots/low-wash-drive.jpg) shows the result.
- Improved [the low shrubs and their lighting](screenshots/elephant-shrubs.jpg). Combined three existing ground scans into one array shared with the Defender after the first shader exceeded the texture limit. All 122 tests passed. Built the local package with the existing chunk-size warning. Verified the fold, paint, lights, wheel contact, camera orbit, pause controls, resume and acceleration to 8 MPH across the local Chrome checks. No shader warnings in the final checks. No ZIPFX publication.
- [Located a missing tower](next-faces.md) on the bank opposite the fold in the April 2025 photographs. The high laser return projects within three pixels of the tip in DSC_3918 at 600 × 400. Next restore that outline from USGS 11SNS582651, using the fitted camera and DSC_3921 for the other view and DSC_3922 to check it. Keep the low wash continuous and preserve the separate starting fold. The north end of Elephant Trees and the west bank near Z −2112 are the next two survey targets.

## January 1, 2027 · East tower across from the starting fold

- Built the [tower](tower.md) with 7,006 filtered returns from USGS 11SNS582651. The 109,047-triangle mesh retains the upper rock and leaves the wash floor alone. Compared the [original grid](screenshots/tower-grid.jpg) and [reconstructed face](screenshots/tower-field-view.jpg) using a temporary field camera in Chrome. The second image uses the adjusted eye. Kept the original anticline and normal spawn.
- Traced [13 sandstone ledges](tower-beds.md) with the April 2025 archive and the laser data. Used DSC_3918 to correct the camera and limit unsupported projections into the sky. In DSC_3921 and 3922 the 90th percentile [outline distances](tower-check.md) at 600 × 400 fell from 20.67 and 16.51 pixels to 2.02 and 1.61. The notch to the right of the tip remains slightly too full.
- Reprojected field detail onto the actual mesh with depth rejection and carried its inclination into procedural layers. Widened the registered area and removed speckled cracks traced to lossy depth compression. The lossless material shares the existing rock texture array. Repeat builds of geometry and texture matched byte for byte.
- Verified the [playable approach](screenshots/tower-approach.jpg), [wheel contact and reflected sunset](screenshots/tower-foot.jpg), camera turn from the fold, pause controls, resume and acceleration in Chrome. Adjusted the optional closeTower opening to match the final side-on view. All 129 tests passed, the local build succeeded with the existing size warning and the new assets are in dist. No ZIPFX publication.
- Next compare the lower wall, the sharp western edge and the gravel apron seen in DSC_3918 against the two developer views. The photographed apron has many more broken rocks and a large tilted slab. Check survey support before adding them. Preserve the wheel path, test collisions and avoid hard shade boundaries. Also use the [survey candidates](next-faces.md) at Elephant Trees north and the west bank at Z −2112 to extend close-up geometry. Improve the general shader where projected photographs are absent, especially pale smooth ridge faces. No need to retune the diesel or change the normal spawn.

## January 1, 2027 · Tilted sandstone at the tower

- Recovered the [tilted slab and its lower companion](slab-survey.md) from the unclassified USGS returns at the bend. Triangulation with the April archive agreed on the visible width but differed on elevation. Kept the three-strip laser height. The 70 mm close-up contributes a separate 89 kB relief field. Rebuilt the stepped cap, narrow seams and low ledge, then rounded the western end after the first Chrome comparison.
- Added the mapped gravel apron and smaller seeded [deposits](desert.md) elsewhere along Fish Creek. The east face of the bar has coarser grain. The larger fragments sit clear of the approach lane and the soft sand attenuates the scatter. Checked the [result in Chrome](screenshots/tilted-slab.jpg) at rest and drove forward and in reverse. Tests check the exact triangle contacts, all boundary edges and lens clearance while approaching both sides and turning back.
- The local production build passed with the existing chunk warning. All 135 tests passed. No deployment. Normal start remains the anticline.

## January 1, 2027 · Three more walls and close vehicle reflections

- Restored the [rock around the west bend](nose.md) opposite the starting fold and two [undercut banks](outcrops.md) farther up Fish Creek. Compared with [three April photographs](west-bend.md). The silhouette error fell by more than half in all three. The first east mesh showed a near-straight end. Extended the reconstruction south by about 19 m to the place where the returns recede into the bank. [West bend](screenshots/fish-creek-bend.jpg) and [northern exposure](screenshots/elephant-north.jpg) in Chrome.
- The paired walls can load separately and share a lighting volume once both are available. Kept the lower elevation unchanged at all three sites. Added tests for buried boundaries, camera clearance at full extension, driving below the lip and lighting as the files arrive in either order.
- Added [depth-aware reflections](reflection-depth.md). Close cliff details can now move across the glass and clearcoat, and the capture refreshes after the initial shadow map and local shelf changes. An early packaged drive exposed black marks on the moving Defender and alloy rims. Traced them to non-finite normals in terrain captures. Guarded the shader and rechecked 42 reflection faces with no remaining invalid colors. Removed the temporary readback. Rebuilt and drove from the fold in Chrome again. The paint, rims, headlights, shadows and wheel contact were intact. Also verified pause and resume. All 146 tests passed with the usual Vite size warning. ZIPFX remains unpublished.
- Next improve the more uniform parts of the gorge. Prioritize procedural detail between measured faces. Compare the bank material on the new Elephant Trees ledges and the higher pale ridge behind the bend with the field photographs. The first still looks soft for gravel-rich conglomerate and the latter has a stretched mineral pattern. Check the route to the Wind Caves and the general scene from a moving vehicle. Preserve the fold, the new gravel and the survey contacts. Keep the local demo available. No need to alter engine tuning or the spawn.

## January 1, 2027 · Two banks and the approach to Wind Caves

- Restored detail from the photograph on the darker western shoulder, reconstructed [87 groups of rocks on the distant fan](talus.md), and added seeded stones driven by [the survey and two rock samples](field-layers.md). Checked the [two banks together](screenshots/two-banks.jpg) and reviewed the same [near view](screenshots/west-fractures.jpg) as the previous pass. Removed a repeating dark chip by varying the sampled centre on each cell. Filtered distant gravel more gently.
- A new [sandstone projection by Wind Caves](lower-reach.md) extends the original terrain. The [first version](screenshots/wind-caves-bank.jpg) exposed a straight edge. Widened it and verified the [expanded shoulder](screenshots/lower-wall.jpg) from the same position. Of 670 western laser samples, 645 now fall within a quarter metre.
- Improved [contact at full suspension compression](lower-drive.md). The worst sampled tread overlap on the right shoulder fell from 128.7 to 10.1 mm. Drove the rough ridge and inspected the camera and glass from multiple angles in local Chrome. All 164 tests passed and the local build succeeded with the existing size warning. ZIPFX remains unpublished.

## January 1, 2027 · Regional cliffs and the fold boundary

- Extended the shared rock material and moving deposit field to [regional trails](regional-stops.md). Changed the [fold edge](screenshots/fold-return.jpg) into a solid return traced into the bank. The right edge still shows a material transition from some views. Preserved the contact profile after smoothing changed the reverse test.
- Adjusted paint, rough and smooth plastic and depth ordering of the overlapping rear carrier. In packaged Chrome checked the rear, side, Escape twice and driving to 27 mph. No browser errors. All 171 tests passed and the package built with the existing size warning.
- Subsequently increased geometric displacement by up to 15 cm for poorly sampled shelves above the channel, with related normal and crevice shading. This remains inferred relief. The screenshots predate this last adjustment. No deployment.

## January 1, 2027 · Exploring Anza Borrego opening

- [Opening view in Chrome](screenshots/carrizo-start.jpg). Five bands of mountains follow the local elevation grid looking west from the Carrizo Badlands Overlook. The title, CSS and SVG arrive with the small initial page, before Three.js.
- The native progress bar counts completed tasks within weighted phases. It covers the initial terrain and photo layers, decoded panoramas, fold, Defender, scrub and first visible frame. A delayed background tile cannot reopen it. Reduced motion skips the fade and a startup error replaces the bar with a message.
- Verified the local production build at the intended subpath. Observed the progress value change in Chrome and the overlay clear, then paused, resumed and drove with the keyboard. All eight loading and pause checks passed. ZIPFX remains unpublished.

## January 1, 2027 · Regional rock exposure and Defender finishes

- Compared [six terrain patches](relief-sites.md), then used changes in grade at 4, 8 and 16 m to separate broken walls from smooth banks. Matched shelf detail to the existing rock colour in a single opaque pass. Preserved the measured fold. See [the east wall](screenshots/east-shelves.jpg), [Sandstone Canyon](screenshots/sandstone-break.jpg) and [Canyon Sin Nombre](screenshots/sin-shelves.jpg). The sharpness difference on the right side of the photographed wall remains visible. [Field reference notes](ground-reference.md) record the next comparisons.
- The Defender keeps its supplied body, rims, lettering and wheel geometry. The roof uses a satin finish with a refractive index of 1.48 and local shading around its gutters and openings. The green paint and roof share filtered fine texture. The four tyres share a 256 px wear texture moving with the rubber. The pattern follows the tread depth of the original mesh. These finishes are inferred.
- Verified the three views in Chrome with no WebGL errors. All 183 tests passed. The local subpath build succeeded with the existing JavaScript size warning. No public deployment.

## January 1, 2027 · Tyre contact, sand, clock and drivetrain

- Replaced the previous launch force with a [five-speed 300Tdi model](powertrain.md). The original GLB remains the vehicle. The three audio bands retain their earlier pitch tuning. Audible shifts can differ from the tachometer. Installed a recessed painted lip inside the 14 mm open shell under the spare. Tuned the spare retaining ring, rear reflector and tinted windows in Chrome.
- Finer gradients keep the [previous wall projection](screenshots/toe-before.jpg) off the [flat floor](screenshots/toe-gravel.jpg). At X 32658.125 and Z −1867 the half-metre stencil gave an upward normal component of 0.377 on flat gravel. A 10 cm stencil resolves the floor. The soil contact model still uses its original stencil. Older wheel passes fan out and fade among irregular strips of grit. Fresh tyre marks remain dynamic.
- [Pavement study](../scripts/pavement-paint.mjs) verified two markings at 1,940 positions after accounting for the unsigned distance field. The local [paved preview](http://127.0.0.1:5178/?check=pavement) uses Split Mountain Road. The start, park boundary and deployment state are unchanged.
- All 200 tests passed including three lower canyon routes and a 1.4 km road run. The local production build succeeded with the existing JavaScript chunk size warning. Verified the correction to callback delays and the pause controls in Chrome.

## January 1, 2027 · Paired wall comparison

- Keep the registered photo visible in the [east bank view](http://127.0.0.1:5178/?check=ledges). In the previous [Chrome frame](screenshots/east-shelves.jpg), the right bank was about 27% brighter than the centre and had about half its relative contrast. Both this frame and the [Pinyon drive](screenshots/pinyon-drive.jpg) predate this change.
- Extended the quarter-metre grid to 40 m along each axis. The four half-metre phases use the same vertex buffer with an opening sized to the extended rim. The net addition is 78,336 triangles. Regional exposed cliffs use the same signed height for modelled beds, short cross joints, mineral colour and shading. The additional offset follows a broad normal and tapers near the car, lens, smooth slopes and measured surfaces. Corrected the direction and local dip of the source samples. The prominent beds are estimates from local photos, not individual survey returns.
- Added per-material fallbacks for non-finite reflection colours. These preserve true black and cannot diagnose the reported intermittent flash. The shader check uses offline glslang with a validator-only rename of Three's unused average function. See [setup](../scripts/check-shaders.mjs).
- A display failure interrupted Chrome review. The new wall needs a visual check beside the photograph, including the return viewed in motion. The separate CPU review also identified a possible diagonal flip in collapsing adaptive cells. Test a common coarse destination and independent neighbour promotion before changing the inner grid. No website publication.

## January 1, 2027 · Chrome review of the east wall, secondary plates and trim

- Compare [earlier bank](screenshots/east-shelves.jpg), [wider geometric relief](screenshots/east-beds.jpg) and [thin plates with the updated foreground slab](screenshots/east-plates.jpg) in normal gameplay lighting. The photo stays on. Use `?check=ledges&still` on the local development server for a brief fixed-step render that stops after 32 settling frames. This mode is omitted from production.
- Run `node scripts/bank-compare.mjs east-shelves east-beds east-plates` for the fixed vertical field of view. The generated shoulder's mean luma changed from 137 to 116 to 113, with relative contrast 13.7%, 21.5% and 22.2%. The central tower averaged 105 and about 25% contrast. These are visual diagnostics on the JPEGs. The transition remains visible in some places.
- Broken fine partings develop inside weak beds, taper at joints and fade when unresolved. [Canyon Sin Nombre](screenshots/sin-plates.jpg) shows this outside the tower. The nearby tilted block now picks up light across three faces, has broken return edges, and collects individual stones along its buried outline. The two high points and reverse clearance checks pass. See the [mesh motion checks](terrain-morph.md) for the fix to half-metre grid transitions.
- The Defender's wheel cover, satin crossmember and tyre tread retain more detail in shade. The clearcoat on the rolled door shoulder retains more local reflection. [Shade check](screenshots/wall4-canvas.jpg). The green door still looks too flat. No change to the vehicle file or suspension.
- Checked four Chrome views individually. The local production build passed with the existing size warning. All 209 tests passed. The offline check links 26 program pairs including the slab, with the previously documented validator alias. No public deployment.

## January 1, 2027 · Individual plates and shaded bodywork

- The [latest east bank in Chrome](screenshots/east-blocks.jpg) shows the tower and the generated shoulder in one exposure. Run `node scripts/bank-compare.mjs east-shelves east-plates east-blocks`. In the latest frame, mean luma and relative contrast were 104.8 and 24.5% on the tower, 110.5 and 23.8% on the right return. The first return measured 137.3 and 13.7%. These comparisons measure tone only. The return still has a softer centre, and steep banks can show regular steps on oblique layers.
- Coherent sandstone blocks now share recessed edges. Each has a fixed depth, lean, cut corners and tint, with an approximate diffuse shadow from adjacent higher faces. The design takes inspiration from the fracture networks and individual rock shapes in [Paris et al., Modeling Rocky Scenery using Implicit Blocks](https://perso.liris.cnrs.fr/apeytavi/website/publication/hal-04360946/). Here one displacement field and common surface shading work across the height grid. The implementation does not perform a full volumetric reconstruction.
- At the photographed tower a depth-tested dark trace can guide a shallow recess. This is an artistic estimate. Projecting these recesses along the calibrated sight line reduced the sawtooth pattern on broad sandstone seams. Smooth slopes, clearance around the car, and detached survey meshes keep their own constraints. See the [new mesh spacing and CPU checks](terrain-morph.md) and [estimated tilt at Canyon Sin Nombre](sin-nombre-beds.md).
- The original 1997 Defender gets a subtle pressed skin, shading around the handles and mouldings, and filtered canyon light across its satin roof. [The side view](screenshots/defender-broadside.jpg) shows a [loaded tread and dusty wheel recesses](tyre-contact.md). The tire changes are visual. The previous suspension, speed, shift points and engine sound remain in place. The side glass can still appear unusually dark from square on.
- [Parked rendering](parked-rendering.md) now skips repeated scene draws while continuing to poll the controls. The local still presets ignore controller and wheel input, then redraw on resize or return to the tab. Visual checks included the two sides of the tower, the unregistered northern wall, Sin Nombre, the broadside view and a live zoom, pause and resume. All 223 tests passed, all 26 shader pairs linked offline, and the local production build passed with the usual chunk size warning. No public deployment.

## January 1, 2027 · The bend below the narrows and the rear window

- [Original turn](screenshots/turn-original.jpg) and [new laser fit](screenshots/turn-lidar.jpg) use the same camera. A 923,542-byte surface restores a ledge with about 1.77 m of additional reach at station zero, elevation 116 m. Median horizontal error on 339 supported upper returns went from 1.112 m on the grid to 0.079 m when omitting each contributing flight in turn. [Fit procedure and limitations](turn.md). The ground underneath is unchanged.
- The strongest close-up stripes at wall2 came from differentiating a bilinear sample of a magnified crack. Use a four-fetch cubic B-spline at magnification, tapering back to ordinary mipmapped sampling. [GPU Gems 2, chapter 20](https://developer.nvidia.com/gpugems/gpugems2/part-iii-high-quality-rendering/chapter-20-fast-third-order-texture-filtering) describes the paired taps. Grit is applied after mixing the rock faces. Smooth broad relief on the coarsest triangles while preserving the small breaks in pixel shading. [Canyon Sin Nombre](screenshots/sin-dip.jpg) shows the dipping layers. Some grazing angles still show broken highlights and soft patches.
- [Dark glass, rubber seals and stop lens](defender-glass.md). Seven pane profiles include the actual window slider position and rear corner apertures. The opaque rear pane previously hid the original centre brake lamp. In Chrome, changing brake pressure from zero to one and back changed all three lamps together.
- 235 tests passed, 26 offline shader pairs linked, and the local production build included the new surface. The main chunk is still over Vite's warning threshold. No public deployment.

## January 1, 2027 · Stepped rock and the ground under the tyres

- Compare [the matched tower](screenshots/tower-registered.jpg), [the earlier procedural version](screenshots/tower-unprojected.jpg), [a softer trial](screenshots/tower-slab-test.jpg), [the revised procedural wall](screenshots/tower-cut.jpg) and [the combined result](screenshots/tower-final.jpg). The local development view `?check=ledges&still&noProjection` removes the two fixed camera projections in both shader stages. It retains survey geometry, photo-derived rock samples and estimated layer orientations. The earlier images and the trial predate the final mesh continuity corrections.
- Preserve the inside of durable slabs. Suppress unrelated cracks and large changes in normal direction between their broken edges. A filtered difference between two scales of the same sandstone sample brings back grit. The reference, first procedural, softer trial and revised procedural versions measured 8.74, 7.50, 6.49 and 7.79 in the middle patch's finest luma band. Central tower mean luma rose from 97.4 to 104.8 against 104.9 with the projection. Run `node scripts/rock-compare.mjs` and `node scripts/bank-compare.mjs tower-registered tower-unprojected tower-cut tower-final`. These JPEG statistics help identify excessive darkness and smoothing. The generated surface still differs in block scale and location.
- [Directional refinement](terrain-morph.md) spends vertices along the steep axis of the elevation grid. The two outer edge regressions cover the buttress and the ledges. A separate audit of over 25 million half-metre anchors in the gorge interior checked the allocation. The fallback remains available for extreme terrain elsewhere. The [rear view at Canyon Sin Nombre](screenshots/sin-blocks.jpg) shows the tilted rock and updated [tread contact shading](tyre-contact.md).
- All 242 tests passed. The 26 offline program pairs linked with the validator alias. The production build completed locally with the existing Vite bundle size warning. No public deployment.

## January 1, 2027 · Calibrated joints, thinner partings and sunset reflections

- [Revised east wall](screenshots/tower-joints.jpg) and [oblique view](screenshots/red-plates.jpg), both with camera-matched projections disabled. The stereo fit now controls the resistant layers and three prominent cross joints in the red slab. The [offline check](tower-fit.md) puts the two modeled gaps at 2.11 and 1.84 m against photographic estimates near 1.8 m. Across 25 points on four hand traces, median residual fell from 20 to 10.5 cm. These traces guided the fit. The measured tower outline and fold remain separate. A [filter at the foot of the wall](lower-edge.md) reduces the abrupt crease on a genuine low undercut.
- The broad faces of the other steep walls can now lose an oblique flake where a joint meets a bed. In [Sandstone Canyon](screenshots/sandstone-breaks.jpg), thin layers vary in angle and persistence. In the sample, regular groups of three or more lines dropped from 15 of 21 windows to zero. [Method and scope](sandstone-lines.md). Sand, talus and flat ground retain their own rules.
- The [close-up](screenshots/defender-canyon.jpg) shows the revised sill dust, tread and sidewalls. The [rear in canyon shade](screenshots/defender-shade.jpg) and [side in open light](screenshots/defender-ridge.jpg) use the same source model. [Lighting and material checks](tyre-contact.md) include an estimate of a transient specular glint in reverse. The reported whole rear blackout was not reproduced.
- All 249 tests passed, plus 26 offline shader pairs, the tower fit and the image comparison. The production build passed locally with the existing Vite bundle size warning. No public deployment.

## January 1, 2027 · Oblique walls at Wind Caves and shallow banks

- [Normal start at Split Mountain](screenshots/split-mountain-start.jpg) with the photo-guided fold. [The corner below Wind Caves](screenshots/wind-caves-corner.jpg) shows sunset light across the projected shelves. The [revised diagonal](diagonal.md) follows the contour on oblique faces while preserving the coarser 25 cm mesh. At the bend, the proportion of visible steep near-wall samples on triangles spanning over 25 cm vertically dropped from 72.3% to 27.8%. Some sunlit edges still show small stair steps.
- The [low shelf before](screenshots/low-bank-before.jpg) and [after](screenshots/low-bank-updated.jpg) is on Fish Creek Wash at `?check=bank&still`. Its lower rock was partly missing because the four-metre exposure grid averages across sand. At five measured points, the finer elevation differences now recover rock on a steep drop where the regional survey also shows some breaks. Regression checks retain the gentle grade, low foot of a wall and steep unbroken ramp. The [second angle before](screenshots/climb-before.jpg) and [after](screenshots/climb-revised.jpg) shows a smaller change. These comparison pairs predate the diagonal change.
- The [upper red and pale planes](screenshots/tower-planes.jpg) retain less secondary grit on their interiors. The fitted layers still have the same shape. [Rear cover](screenshots/defender-cover.jpg) uses the original 13.5 mm lip, a satin metal retaining band and light inferred wear. The printed oval is inside a protected 174 mm radius.
- All 256 tests passed, plus the full gorge budget check, 26 offline shader pairs and a local production build with the existing Vite chunk warning. The live Chrome checks included the default fold, the bank, the climb, the unprojected tower, rear and side views and two Wind Caves approach views. No public deployment.

## January 1, 2027 · Split Mountain shoulders and curved bedding

- Chrome comparison of the [photo-assisted fold](screenshots/fold-shoulders.jpg) and [the same mesh without the registered color or bump](screenshots/fold-stone.jpg). The generated finish follows the bend of the beds. The lower centre still looks softer and there are fewer sharp chipped edges than in the field photographs. Reusable photo samples, stereo depth and LiDAR remain in both views. [Details and tests](anticline.md).
- The old mask could pull a vertex more than two metres away from its neighbour. The largest jump in the right-hand test strip is now 7.2 cm. The new horizon check adds contact shade along the cracks. The contact profile and all 79,845 protected centre samples stayed fixed.
- [Wind Caves](terrain-morph.md) uses gentler lighting on a thin joint across the lower corner. A separate CPU check of 48,701 stone placements at 48 viewpoints found eight possible gaps over 5 mm after the laser correction. These were small, hidden gravel in these views. Both suspect large rocks met the terrain. The check omitted final procedural offsets, so small gaps elsewhere are possible. No global change to stone positions.
- The [Defender's aluminium wing plates](defender-design.md) reflect the local terrain and adjacent green enamel. [Sunlit bonnet in Chrome](screenshots/defender-bonnet.jpg). This pass retains the original maps and geometry.
- 262 tests passed, 30 shader pairs linked offline, 4,295 tower continuity checks passed, and the local production build completed with the existing chunk size warning. Verified both fold views on port 5178 after final shader cleanup. The screenshots show the test build before a minor adjustment to light at the narrowest seam. No public deployment.

## January 1, 2027 · Fractures seen from the wash

- [Fifty joint traces](anticline.md) on the reconstructed arch guide the chipped rock finish. Compare [projection off](screenshots/fold-joints.jpg) to [photo-assisted](screenshots/fold-registered.jpg) and [projection off from a second direction](screenshots/fold-side-stone.jpg) to [the regular game](screenshots/fold-side-photo.jpg). The lower arch still has longer continuous lines and less fine contrast than the source-guided finish. The unique fold stays at Split Mountain.
- The [bonnet](screenshots/bonnet-clearcoat.jpg) blends adjacent reflections more smoothly on the flat pressing. No change to the shape, color, or physics. The white roof highlights retained detail in this sunlit test.
- All 268 tests passed, 30 offline shader pairs linked and the local production bundle built with the existing chunk size warning. Chrome checks used one still game view at a time. No public deployment.
- A useful next comparison is the exposed wall left of the fold in the oblique view. It has more continuous horizontal bands and fewer angled short fractures. Apply the lessons on narrow contacts and broken edges to the regional shader, keeping the measured lines confined to the anticline.

## January 1, 2027 · Irregular ledges and interior tyre shade

- Compared [the west side of the fold](screenshots/west-angles.jpg) and [Sandstone Canyon](screenshots/sandstone-angles.jpg) in local Chrome. Stone away from the fold now separates more across short joints and less along continuous parallel bands. The measured eastern ledges kept their established positions in the control chart. The adjacent rock still looks grainier and flatter in shade. [Method and limitations](tower-beds.md).
- Relaxed duplicate occlusion [inside the tyres](defender-design.md) below the axle. The original 1997 model and handling are unchanged.
- All 270 tests, 5,438 regional field continuity checks and 30 offline shader links passed. Local production build passed with the existing chunk warning. No deployment.

## January 1, 2027 · Final local Chrome review

- Compared the [opening view](screenshots/split-mountain-game.jpg) with [the registered photo projection switched off](screenshots/split-stone.jpg) at the identical camera. Both keep LiDAR, inferred relief, stereo reconstruction, traced joints and reusable rock textures. In the lower arch, the median relative dip across cracks measured 39.7% without projection and 37.8% with it. Narrow linked samples were 22.57 and 27.45 per 10,000 pixels. Some differences in edge sharpness and the flow of the bedding remain visible.
- [The west wall](screenshots/west-shelves.jpg) and [Sandstone Canyon](screenshots/sandstone-shelves.jpg) now have smaller chips separating from coherent tilted planes. [Methods and results](tower-beds.md) cover the changes to indirect light, colour, slope and repeated marks. The [Defender](screenshots/defender-sunset.jpg) keeps its original model with a subtler transition between its black liners and rubber. The earlier intermittent whole-rear flash did not occur during these checks. Its cause remains unconfirmed.
- All 271 tests passed. Offline shader checks linked 30 pairs. All 5,438 regional and 4,295 tower continuity checks passed. The production build passed with the existing Vite warning about the main chunk. On the normal local Chrome page, Escape paused and resumed, the controls table appeared, and keyboard acceleration took the HUD from 0 to 17 mph with no logged browser errors. No physical controller test in this pass. One game preview at a time. No ZIPFX deployment.

## January 1, 2027 · ZIPFX release

Published [Exploring Anza Borrego](https://www.zipfx.net/anzaborrego) from game revision `ede5f3ff7e80901e2d3ce5be6371a1517811b67e` after approval. The package contains 594 production files totalling 582,310,239 bytes. The site deployment excludes the game from its general sync so later updates to the portfolio preserve the independent release.

- [ZIPFX workflow run](https://github.com/ChrisToumanian/zipfx-website/actions/runs/53185424586) validated all 593 asset sizes, uploaded the HTML at `anzaborrego`, `anzaborrego/` and `anzaborrego/index.html`, then refreshed the game paths on CloudFront. The [website change](https://github.com/ChrisToumanian/zipfx-website/commit/7a3e870aaa7ad36d1018ca5103c74cd9ca941dc3) is confined to the two deployment workflows.
- All 43 website tests passed locally. Checked all three public entry URLs, CSS, modules and the worker against the packaged bytes. Verified samples of terrain, vehicle, sky, audio and photographic data. In Chrome at the public URL, the game rendered the anticline and green Defender, accelerated to 14 mph, displayed the controls on Escape and reloaded at the spawn without console errors.
- For a future approved release, use `npm run build:zipfx`. Stage only the contents of `dist` at the root of a temporary branch in the private website repository, with binary and line endings preserved. Run **Publish Exploring Anza Borrego** from the website's main branch with the full static commit SHA. Verify the game before removing the temporary staging reference. To restore a prior version, repeat with its game revision and lockfile.

## January 1, 2027 · Game link preview

[Exploring Anza Borrego](https://www.zipfx.net/anzaborrego) uses a [1200 × 630 JPEG](../public/assets/anza-borrego-drive.jpg) for Open Graph and X large-image cards. The background is one [2400 × 1260 frame from the game](screenshots/sunset-drive.jpg) captured in Chrome. The sunset, mountains, Defender and light on the sand were all in that frame. The [stacked title](anza-wordmark.png) uses the original loading screen lettering. This replaces the earlier generated banner.

I compared ten views and picked the one where the headlights fall below the title. For the shot, the Defender was parked at scene coordinates x = 28513 m and z = 989 m in Fish Creek Wash. The temporary still camera sat 14 m away and 1.22 m above the vehicle's ground reference, with a 19.5° vertical field of view. The capture used the WebGL canvas after suspension and reflections settled, without the HUD. The game camera, spawn and lighting remain unchanged.

Run `node scripts/social-preview.mjs` to rebuild the card from the saved frame and lettering. The script grades the sunset, diffuses bright highlights, darkens the area under the title and downsamples the frame before compositing the title. None of this runs in the browser. For the replacement deployment, I also copied the JPEG to the old `assets/anza-borrego-sunset.jpg` path in the release bundle so older links can fetch the new image.

All 271 tests passed. The [ZIPFX release](https://github.com/ChrisToumanian/zipfx-website/actions/runs/53190972260) changed only the social image URLs, alt text and two JPEGs. Public requests using Facebook, X, LinkedIn, Slack and Discord crawler user agents returned the new tags and identical image bytes. All three game entry paths matched the build. The homepage, software and Polar Bare Run HTML hashes remained unchanged. Third-party services can cache prior previews.

## January 1, 2027 · Wind Caves, terrain lighting and vehicle recovery

- Rebuilt the [Wind Caves](wind-caves.md) with an exposed sandstone window and smaller chambers. Both mesh resolutions retain the opening. Added [Elephant Knees](knees.md) in the [view across the valley](screenshots/elephant-knees.jpg) and separate labels for the outcrop, trailhead and mesa.
- Fixed [hill shadows](sunlight.md) in world space. In Chrome, a stationary lens looking at the previously unstable bank gave consistent shade with the vehicle at either end of a 46 m run. The [eastern horizon](salton.md) now extends across the basin. Compare the [low road](screenshots/split-road.jpg) with the [southern shoreline](screenshots/salton-shore.jpg) from a high ridge with an 11° vertical field of view.
- Let wheels drop off ledges separately under gravity. The guard probes now distinguish uphill entry from a lip receding beneath a bumper. The [measured ledge](http://127.0.0.1:5178/?check=step) and its [reverse approach](http://127.0.0.1:5178/?check=stepBack) exercise a 57 cm difference under one tyre. Twenty-four artificial step cases also pass.
- During pause, click Reset vehicle, press R or use the controller's top face button. The search starts 4 m away and checks positions out to 112 m. It rejects grades over 11.5%, excessive wheel height errors, insufficient overhead clearance and positions near or beyond the boundary. It checks again after nearby stones stream in. A successful reset clears motion, brake, suspension, sink and slip state and resumes the drive.
- The graphics slider previews resolution immediately. Dragging across stops leaves the renderer alone until resume. A status message stays visible while the final preset is prepared. The initial selection is Low on devices reporting up to 4 GiB or four logical processors and Maximum otherwise. Saved choices take precedence unless the URL requests Low.
- Low starts with 1024 × 512 skies, a smaller filtered environment, no offscreen multisampling, no screen-space occlusion or bloom, a smaller shadow map, simpler terrain shading, fewer terrain triangles and reduced prop range. Regenerate both small skies with `python scripts/sky-lod.py`. The first upgrade loads the originals and reuses them until reload. A fresh Low start saves about 33.4 MiB of sky files. The lowest preset still requires WebGL 2 and substantial terrain memory.
- Local Chrome checks covered all four stops, mouse drags, preset label clicks, keyboard recovery, the reset button, saved quality and both startup paths. A Low cave start logged about 5.85 seconds from Vite connection to the first frame. A first Maximum shader compile took roughly 38 seconds on a separate inspection view. These are individual local observations with different cache states. A physical low-end device and controller remain unmeasured.
- `npm test` passed 313 tests. `node scripts/check-shaders.mjs` linked 34 programs and `npm run build:zipfx` produced the local static bundle. No website deployment was made for this revision.

## January 1, 2027 · Wind Caves release on ZIPFX

Published [the game](https://www.zipfx.net/anzaborrego) after approval from [55ddb6c](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/55ddb6c9eec6baa5823581ea912cba3cd5661390). The static build `a755a7eaaf05b5706ca7437e1bf22ac5a34afade` contained 602 files and 591,445,878 bytes including the compatible preview image at its old path. The [game deployment](https://github.com/ChrisToumanian/zipfx-website/actions/runs/53197072205) checked the sizes of 601 assets, activated the three entry paths and completed the CloudFront refresh.

After publication, all three entry pages and 16 selected files matched the local package byte for byte. Chrome rendered the anticline and Defender, showed Maximum in the pause menu on the test computer, and returned to a stationary drive after Reset vehicle with no console errors. The homepage, software page, Polar Bare Run and social preview hashes stayed unchanged. Removed the temporary remote staging branch after verification.

## January 1, 2027 · Local minimap travel

The north-up map stays centered while the wheel changes scale from 0.5 to 400 metres per logical pixel. The initial 3.5 km view is unchanged. Outside the map the wheel controls the camera. A gold pin marks the exact cursor location with its straight-line distance. The shaded region beyond the driving boundary rejects clicks. Drags cancel the click and never pan.

A primary click uses the displayed projection, including CSS scaling and borders. The game waits for the destination terrain and nearby collision data, rebuilds the rock contacts, seats the tyres at the selected coordinates, and resets the camera and drivetrain. Heading is preserved. Off-trail slopes are valid destinations, so the Defender can roll or slide after placement. Reset vehicle in the pause menu remains the way to search for level ground.

Chrome on Low showed an off-trail hillside landing, a blocked click beyond the eastern edge and a 10.6-mile jump toward Hapaha Flat. The normal local demo also loaded in Chrome without console errors. All 321 tests passed, including eight new map checks, and `npm run build:zipfx` succeeded. The website still serves the approved Wind Caves release.

## January 1, 2027 · Minimap release on ZIPFX

Published [8be1856](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/8be1856e4437f29f60f5f9ab4c036859ff8f5e40) after approval. [Workflow 53199201977](https://github.com/ChrisToumanian/zipfx-website/actions/runs/53199201977) deployed static revision `f1e666d62f40bb3ac273e7066cd68e057e620d5a`, including the compatibility preview image. All three entry pages and 12 selected assets matched the local build. Chrome on Low confirmed zoom and off-trail travel at the public URL. The temporary remote staging branch was removed.

The larger road and terrain area is a separate local work in progress. Keep the playable edge beyond the pavement on border roads. The next build should be checked with only one game tab open, starting at Low, after the display is stable.

## January 1, 2027 · Northern expansion and renderer safeguards

The 804-page map reaches beyond Clark Dry Lake and out to SR 86. See [boundary](boundary.md), [terrain](northern-land.md), [fixed sunlight](sunlight.md), [roadside detail](roadside.md) and [Ocotillo Wells](ocotillo.md). Zoom out to 640 m per map pixel. Gold diamonds mark four featured stops. The default still starts at the anticline. Add ?start=fonts, ?start=squeeze, ?start=heart or ?start=diablo to start on an approach.

Run scripts/landmark-survey.py after fetching the USGS San Diego D24 OPR rasters. It packs four 1024-square inserts into a single 1.95 MB download and a 16 MiB layer in the existing height array. The same half-metre measurements feed the landscape and tyres. The Squeeze interpolates to a quarter-metre grid with modeled rock shoulders. Paired grooves on the descents are artistic estimates. The procedural details do not establish actual widths or current trail condition.

On browsers with Web Locks, a second copy on the same origin waits for a manual retry. The local server and production are separate origins. Graphics loss stops the drive with an explicit low-quality restart. Fences limit in-flight work, wheel travel integrates on the fixed physics clock and initial reflection capture is staged. These are precautions. No specific hardware or driver failure is established.

The CPU suite passed 341 tests and offline glslang linked 34 programs. ZIPFX production build passed with the existing bundle size warning. No browser render or hardware stress test was run after the display incident. Further scenery work includes road grades at missing bridge decks.

## January 1, 2027 · Roads, terrain and the vehicle

[In-game gallery](gallery.md) · [Drive locally](../README.md#run-locally)

- Added streamed [4 m and 8 m elevation pages](midrange.md) around the vehicle, [Salton Sea shoreline and distant relief](salton.md), the [Main Street Event Center](main-street.md) and three [mud cave entrances](mud-caves.md). The smaller features at the shelters and inside cave mouths are reconstructions.
- Relit two local photographs for the [Clark Dry Lake crust](clark.md). [Blowsand](dunes.md) and other wind deposits now affect suspension height and wheel slip on slopes. [Driving measurements](sand-physics.md) compare the same line with and without the sand response.
- Fitted [paved bends, grades and bridge approaches](grades.md) and rounded [2,758 unpaved bends](dirt-paths.md). [Distant surfaces and roadside clearance](roadside.md) use the same routes. Vehicles can use the road and the lower wash at four crossings.
- Added [rollover, bank escape and Squeeze checks](drive-recovery.md), [longer recovery searches and 15 mm wide view](camera-and-reset.md), automatic and manual [gearing](powertrain.md), high and low range, and a larger, more open dial. A 2.20 m test envelope cleared the Squeeze through 18 passes. Seven of 540 steep downhill stress placements still needed a different line or recovery.
- Added [six body colors](defender-design.md) and [two personalized rear plate designs](plate.md). The original body, roof, wheels and suspension remain in the rig. Rendered badges and spare-cover lettering are gone.

The source verification passed 434 tests and all 34 offline shader links. Both local and ZIPFX builds completed with the existing large-bundle warning. The local preview returned 26 byte-matched responses, including both JavaScript bundles, the terrain worker, the vehicle and representative terrain data. Chrome screenshots were captured sequentially using software WebGL. These checks do not establish frame rates on a hardware GPU. A separate layout pass checked the map, dial and range hit target at 11 viewport sizes.

The close rear view on Clark Dry Lake exposed a reflection failure. In one 1280 × 720 software render, 60 invalid texels across two cubemap faces preceded 69,760 scene pixels with a channel below −0.1. A guard now substitutes a diffuse desert tone for invalid terrain lighting before haze and mip generation. The vehicle reflection samplers fall back to filtered sky light for invalid values or values outside the scene's expected range. The same view then recorded zero invalid texels and zero scene pixels below −0.1. This reproduces the close-up glare. It does not establish the cause of earlier display-driver incidents.

## January 1, 2027 · Hill climbs, sand depth and graphics startup

At Blowsand, two of 101 simulated approaches hit the edge of a low rock and lost all forward speed in one tick. The wheel solver now checks the previous tyre position against the same terrain page and samples ahead for a continuing face. A low lip can pass under the tyre, while taller rocks and walls still block the vehicle. Rolling resistance now approaches zero speed without pushing the truck back and forth at the limit of grip. Repeating the 101 headings gave zero sudden stops. The two original failures are covered by `tests/tyre-rise.test.js`.

Nearby rock contacts use a spatial index. Only rocks reached by a probe need triangle projection. A Fish Creek CPU comparison over 380 refreshes with 298 queries per refresh measured 9.37 ms before and 0.37 ms after at the 98th percentile for contact work. This excludes rendering. A small buffer at terrain boundaries prevents repeated uploads during short reversals. Overlapping page swaps keep local props when the survey under them is unchanged.

[Deep dune pockets](sand-physics.md#climbing-in-low-first) can bury the tread to 161 mm, leaving about 8 mm to the rim. A loaded start cleared 16 m uphill in 6.13 s in low first and 8.71 s in automatic high. The ordinary wash cap remains 55 mm.

Graphics preparation uses the active scene batches and tracks newly created programs and reflection faces. Close cliff and wash probes skip the distance layers. The shelf and ground share one program. The optimized terrain vertex output in a local glslang comparison fell from 429,004 to 204,828 bytes. Chrome driver time depends on hardware and cache state. The browser console records the shader and first-frame stages separately. A slow start offers a same-tab retry at Low after ten seconds.

All 453 Node tests and 34 offline shader link checks passed. The local and ZIPFX builds completed with Vite's large-chunk warning. Two sequential Chrome SwiftShader captures checked the Blowsand start in high and low range without using the hardware GPU.

### ZIPFX publication

[Workflow 53220305735](https://github.com/ChrisToumanian/zipfx-website/actions/runs/53220305735) published [game revision efcd794](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/efcd794982be4a871ea42c63a2022edf7a7d40b0) to [Exploring Anza Borrego](https://www.zipfx.net/anzaborrego). Static revision `853693cd17f3f5922aa97feaa6c65c948477cc10` contained 1,955 files and 1,265,032,338 bytes including the earlier preview image path. The workflow checked uploaded asset sizes before updating the game entry pages and refreshing CloudFront.

The three public entry URLs, [Blowsand start](https://www.zipfx.net/anzaborrego?start=blowsand) and 32 sampled files matched the release bytes. The samples include the game modules, CSS, decoder worker, both link previews, vehicle, audio and terrain. The temporary remote staging reference was removed after verification. See the [in-game gallery](gallery.md) for the low-range screenshot.

## v0.2.0 · Suspension, camera and map

The old overlap correction could give the chassis nearly 12 m/s of vertical speed when the entire ground sample rose by 15 cm at 20 m/s. This reproduced on a flat synthetic surface without obstacles. The spring now integrates the vertical push, the damper follows the grade between axles, and overlap correction removes penetrating velocity. The same test stays grounded at 4.47, 12, 20 and 30 m/s. Fast crests can still launch the vehicle.

The tread samples the leading and trailing arc of each tyre on low, detached rocks. At the Pumpkin Patch, 98 northbound and southbound sweeps at each target speed used the same surveyed ground and rock meshes before and after the change. Stalled runs fell from 58 to zero at 3.2 m/s and from 54 to zero at 7 m/s. Walls, buildings and large boulders keep their collision checks.

At low speeds, short steering corrections now load the outside suspension more gradually. Steep side slopes can still overturn the vehicle. The two repeatable low-speed rolls at Blowsand occurred on a bank that dropped about 1.60 m across a 1.48 m track. Sampling the site without its rocks produced the same rolls. The exact line in the reported trail screenshot is unknown.

The chase camera filters changes in chassis height, pitch and speed before checking for walls and headroom. On the 0.489 rad Blowsand shoulder replay at 60 Hz, the largest single-frame camera rotation fell from 1.32° to 0.27°. The [minimap](minimap.md) supports drag, scroll and click gestures. The loading screen takes its lower-left version from the package manifest.

### Field checks

The CPU simulation covered 224 straight traversals in both directions at a target of 10 mph, totaling 8.40 km across Hapaha Flat Road, Fonts Point Wash, Quarry Road, Fish Creek Wash, Shell Reef Expressway, Arroyo Tapiado and Buttes Pass Road. All stayed grounded and moving. Run `node --test tests/paved-drive.test.js tests/tyre-rise.test.js tests/chase.test.js tests/map-pointer.test.js` to repeat the main checks.

Separate 1.5 km drives followed bends on each of those routes. The Arroyo Tapiado centerline put the left front corner against a bank at 179 m on both builds. Steering 0.6 m farther right through that bend cleared it. With that line, all seven drives finished without takeoff or overturning.

### ZIPFX publication

[Workflow 53223838213](https://github.com/ChrisToumanian/zipfx-website/actions/runs/53223838213) deployed [d394d41](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/d394d41a4e13e72bba30f308dfce19c186e05843) as [v0.2.0](https://www.zipfx.net/anzaborrego). All 1,955 files matched the static build before upload. The three public entry paths, [Blowsand start](https://www.zipfx.net/anzaborrego?start=blowsand) and 32 sampled assets matched the local release after cache refresh. The temporary staging branch was then removed.

All 466 Node tests and 34 offline shader link checks passed. Local and production builds completed with Vite's existing chunk size warning. Validation used CPU simulation and HTTP checks to avoid adding a WebGL session on the player's GPU.

## January 1, 2027 · v0.3.0

The [field study](site-plan.md) led to [15 new landmarks](badlands-preview.md) and 16 arrival views, including the separate inspection view at Yaquitepec. The [gallery](gallery.md) includes twelve new gameplay captures. See the [release history](releases.md) for earlier builds.

### Comparing the game with the landscape

* At Fonts Point, the photography shows thin runoff cuts joining wider channels below the caprock. New relief follows the underlying slopes and fades out of flat washes. The terrain renderer reuses existing texture channels for this shading. At Hawk Canyon and Vista del Malpaís, larger ledges also change the ground the tires ride on.
* The [Hollywood & Vine comparison](ocotillo-landmarks.md#hollywood--vine) used the supplied photograph and the D24 point cloud. The first view faced the bank from below. The new arrival looks out from the crest, with the full sign clear of the map and the distant mound behind it. The survey supports the ground height. The exact pole location and exposed height remain estimates.
* The [gear measurements](gear-speeds.md) cover all five forward gears, reverse, both transfer ranges and automatic shift points. Fifth gear in high range settles at 87.4 mph in the level-ground simulation.

### Verification

All 505 Node tests passed, including straight runs in both directions over eleven Truckhaven obstacles and a drive past the sign. All 34 offline shader combinations linked. The local production preview matched the built files on 53 HTTP requests, including all destinations. A separate ZIPFX-base build produced 1,956 files. Both builds retain the Vite bundle size warning.

The original Arroyo Tapiado route hit the outside of a bend after 179.26 m in both the previous release and the first preview. Moving two centerline points about 60 cm brought the indicated turn onto clear ground. Repeating the seven 1.5 km drives at a target of 10 mph cleared all seven without needing the previous steering offset. The other six drives retained the earlier results. The 224 shorter traversals also passed.

The [Seventeen Palms register](oasis.md#seventeen-palms-register) uses a separate close model. Opening `?start=register` frames the hinged hatch. Throttle, reverse, steering, mouse look and zoom return control to the chase camera. The standard `?start=palms` approach still frames the grove.

The [trailer](trailer.md) and project page have a separate release path from the playable game.

### ZIPFX publication on January 1, 2027

The [v0.3.0 tag](https://github.com/ChrisToumanian/exploring-anza-borrego/tree/v0.3.0) identifies the game build at [7120d64](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/7120d64a280d02e9434b1c625b33c40d3d3ed32d). The [game](https://www.zipfx.net/anzaborrego) and [project page with release notes](https://www.zipfx.net/exploringanzaborrego#releases) went live in separate deployments. The game package contained 1,956 files totaling 1,271,836,570 bytes. A drive requests a subset of those files as it loads the surrounding terrain.

* After both deployments, 44 live responses matched the local build byte for byte, including entry pages, scripts, vehicle, sounds and survey data. In a separate check, a local proxy fetched the default Fish Creek Wash start from ZIPFX, compared each response with the build and forwarded it to Chrome. All 63 requests matched, and the opening scene rendered with v0.3.0 on the loading screen. The run used software rendering in a single game tab. It does not measure gaming GPU performance.
* All 26 distinct driving links in the README, landmark tour, gallery and release notes resolved to known destinations in the game and served the current ZIPFX entry page. The guide now links directly to the public starts. Inspection cameras that use `?check=` still require the development server.
* The site passed 44 tests. Chrome checked the page at 12 widths from 320 to 1,920 pixels, stepped through the 12 gallery images and switched from silent preview to trailer. The public checks covered 24 paths plus the redirect from the bare domain, including the software listing, sitemap, gallery and both MP4 files.
* Both videos served byte ranges with HTTP 206. Chrome played the [released trailer](https://www.zipfx.net/downloads/exploring-anza-borrego.mp4) to the end from ZIPFX. It runs for 30 seconds at 24 fps, with 720 frames across 14 shots. See the [shot list and audio credits](trailer.md).
