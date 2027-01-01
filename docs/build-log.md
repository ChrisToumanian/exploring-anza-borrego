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
