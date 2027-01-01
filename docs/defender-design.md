# 1997 Land Rover Defender 90

The game uses the supplied [1997 Land Rover Defender 90 by Ddiaz Design](https://sketchfab.com/3d-models/1997-land-rover-defender-90-8896fdfcb98542d290c04f198766e61c). The model is credited under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The adapted exterior is distributed under the same license. The listing identifies Forza Customs as the source. Review those underlying rights and the noncommercial restriction before public use.

## Geometry

The original GLB contains 156 meshes and 147,960 triangles. [pack-defender.mjs](../scripts/pack-defender.mjs) checks the SHA-256 of the original file before using fixed face ranges. It removes the cabin, seat and cargo components, snorkel, external roof cage, side rails and mounting hardware. The remaining 110 meshes have 125,008 triangles. The packer keeps the source vertex attributes, 28 embedded images, node transforms, credit metadata and original IDs. It performs no polygon decimation. The standalone [Skybox driver](jeep.md) is absent.

To rebuild the adapted GLB from the supplied download, run

```powershell
node scripts/pack-defender.mjs "$HOME/Downloads/1997_land_rover_defender_90.glb"
node --test tests/defender.test.js
```

The input SHA-256 is `5b702eedf0fbb8ea14ad02a2e13be55962092409f0ca6382de3294efdc63f3cd`. The Khronos validator reported zero errors and warnings on the trimmed file.

## Rendering and motion

The base finish is green. [Pause settings](../src/customization.js) also offer black, silver, white, tan and blue. Only the body enamel and its return in the wing plates follow this choice. Silver has a more metallic base under the clearcoat. The roof, wheel faces and mouldings retain their own materials.

The driving model hides the grille, rear and wing badges on source meshes 142, 150 and 161. The locks and bumper fittings on the shared atlas remain visible. The spare cover shader replaces both the ink and embossed normal inside the original circular seam with plain black fabric. The [California rear plate](plate.md) attaches to the panel beneath the left lamp hood. The source model and credits remain available for reproducibility.

[defender.js](../src/defender.js) bakes the original transforms into metres with the midpoint of the axles at the origin. The measured wheelbase is 2.378 m and track is 1.482 m. The four wheel hubs follow the [suspension](physics.md). Calipers steer with the hubs, and the original axle meshes flex with their endpoints. Two spotlights shine from the original round lenses. Running lights, brake lamps and reverse lights follow the vehicle state.

[paint.js](../src/paint.js) keeps the original body material and changes its base color to forest green `#456554`. It retains the light roof. A clearcoat with a slight orange-peel texture reflects the terrain. Dust makes the lower panels, sills and wheel openings rougher. Filtered reflections fade into the prefiltered sky on rough surfaces. [reflection.js](../src/reflection.js) captures the local environment around the moving vehicle over successive frames and applies it to both the clearcoat and opaque black glass. This is an approximation of local reflections. Two 192 px HDR cubemaps alternate. A completed set of six faces becomes visible together, including mipmaps used by the wheels and paint. The headlamps use dielectric covers. The dark, opaque glass approximates the two reflecting surfaces of a tinted pane with a refractive index of 1.52, following the [thin dielectric treatment in PBRT](https://pbr-book.org/4ed/Reflection_Models/Dielectric_BSDF). Side mirrors share the vehicle's capture position. Their parallax is approximate.

## Shaded panels

The [southern recess view](screenshots/recess-drive.jpg) showed little separation between the doors and fenders in shade. In both GLBs, the green panels have surface normals and UVs but no baked occlusion texture or vertex colors. Rays through the supplied model locate approximately 7 mm gaps beside the doors. The front gap tilts back above 1.32 m. [The material adjustment](../src/defender.js) follows these edges in vehicle coordinates and reduces indirect light near the gaps, roof gutter, spare carrier and sills. The narrow detail fades with its projected size. Direct sun and headlamp lighting remain independent.

Two filtered samples of the existing cubemap bring nearby cliff color into the broad paint reflection and diffuse illumination. This is an approximation of reflected light from the canyon. The clear finish retains finer reflections. The outer plastic arch lips pick up a small amount of the same dust color used on the tyres.

Run `node --test tests/defender-shade.test.js` to check the fitted door joints against both sides of the GLB and exercise the shader setup with and without the terrain texture. Inspect `?check=lip` in Chrome for the appearance in motion. The [side view at the shelf](screenshots/survey-beds.jpg) shows the updated arch, glazing and paint in shade.

## Wheels and rear lights

The inner and outer rim lips both sit about 14 cm from the centre plane of each wheel. [Wheel lighting](../src/tyres.js) uses the signed distance along the axle to separate the sheltered barrel from the exposed spokes. It transforms tread positions into the chassis frame each draw, keeping the darker contact area at the bottom as the tread rotates. That shading fades when the suspension reaches full droop. The supplied rubber vertex colours control how much dust reaches recessed grooves.

The hubs follow fifteen samples per tyre and nearby stone vertices, including the same shape interpolation used to draw each stone. These small corrections affect visible hub and spring travel within the existing 165 mm droop and 130 mm compression limits. The four driving contacts and vehicle handling remain independent.

The original lens texture places the red pair about 755 mm either side of the centre line and the amber pair about 649 mm either side. The running and brake glow follows the red pair. A single clear lens on the left lights in reverse. The brake lamp above the door still responds separately.

Run `node --test tests/defender-light.test.js tests/tyre-contact.test.js` to sample the actual lens atlas and check wheel rotation, steering, sand and cobble contact. In Chrome, open `?check=recess`, orbit to a low rear three-quarter view, roll forward slowly, brake and reverse. Watch the far inner rim, the bottom of the nearer tyre, the two red brake lights and the single reversing lens.

## Front wing plates

The thin bright line above the front wheel at the [original start](screenshots/split-mountain-start.jpg) came from the aluminium tread plates on part 163 of the GLB. They reflected the sunset panorama even where the bonnet obscured the sky. The material now uses the completed local cubemap for the surrounding canyon and an approximation of the sloping bonnet edge. Blocked rays pick up light from green enamel. This keeps the original plate texture, metalness, roughness and normal map. See the [side view](screenshots/fold-shoulders.jpg) and [view above the bonnet](screenshots/defender-bonnet.jpg).

Run `node --test tests/defender-wing.test.js`. Across five camera positions on each side, the approximation agreed with 1,347 of 1,390 reflection rays tested against bonnet part 120 and vent 127. This uses the mesh normals and omits the smaller diamond pattern. The approximation cannot reproduce an exact reflection of the whole vehicle.

## Bonnet clearcoat

The four reflection samples on top of the bonnet now overlap on flat parts of the pressing. A sample near the centre previously covered only 0.22 cubemap texels, leaving a gap of up to 2.33 texels to its nearest neighbour. The revised width there is 2.37 texels before fine paint variation. This is a subtle change to thin reflected streaks in the [previous](screenshots/defender-bonnet.jpg) and [revised](screenshots/bonnet-clearcoat.jpg) frames. The larger trapezoid is a real depression in the supplied bonnet. The [test](../tests/defender-bonnet.test.js) also checks that large gradients and other panels keep their existing footprint.

## Inside the rear wheel

With the original GLB at rest on level ground, the inward sidewall has the same baked shadow value of 0.208 above and below the hub. Only 6% of the upper sample's cosine-weighted rays reach the ground, against 56% lower down. The [ray check](../tests/defender-inner.test.js) uses 64 directions per sample and tests intersections with the assembled model.

At the exposed lower cheek the material keeps half the baked optical density and removes the second approximation of axle shading. It tapers at the tread, wheel arch and contact patch. Look through the back axle to the [far tyre on the left](screenshots/west-angles.jpg). The earlier whole-body black flash could not be reproduced. This fix concerns a separate persistent dark patch on the tyre.

## Wheel liners and tyre shoulders

Only the inside plastic liners, parts 153 and 164, pick up a thin layer of pale wash dust on faces toward the tread. The [liner test](../tests/defender-liners.test.js) checks the mesh IDs, surface orientation and clearance of the spray calculation. In the [side view](screenshots/west-shelves.jpg), median display luminance in the two liners rose from 2–3 to about 8 out of 255. The inner rubber correction now continues around the shoulder, rolling off between 354 and 384 mm from the axle. The grooves next to the tread stay dark.

Compare the same original model in [shade](screenshots/sandstone-shelves.jpg) and [sunlight](screenshots/defender-sunset.jpg). The glass, exposed trim, roof and painted panels kept their previous finishes. The [powertrain checks](powertrain.md) still give a 14.18 s sprint to 60 mph and 87.4 mph on level pavement. These are simulated results using the period 300Tdi comparison.
