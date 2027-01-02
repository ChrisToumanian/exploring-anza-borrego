# Exploring Anza Borrego release notes

[Play on ZIPFX](https://www.zipfx.net/anzaborrego) · [Driving controls](../README.md#run-locally) · [In-game gallery](gallery.md) · [Sources and credits](sources.md)

## v0.4.1 · January 1, 2027

- Drive and teleport across the dry channels near [Goat Canyon Trestle](https://www.zipfx.net/anzaborrego?start=goat). Closing 126 interior gaps and joining narrow corridors brings the [playable map](boundary.md) to 3,989.65 km². The trestle deck remains scenery.
- Look south-southwest toward [Lake Cuyamaca](https://www.zipfx.net/anzaborrego?start=cuyamaca) and the surrounding valley from a ridge inside the park. The water lies outside the driving boundary.
- Unpaved tracks vary in width and color, with occasional shallow wheel ruts. Their shading leaves suspension and grip unchanged.
- Mountain shading retains the original height precision and filters detail that falls below a pixel. This reduces contour bands on distant hills.
- [Sand and diesel audio](sound.md) are smoother. Deep sand is about 3 dB quieter, and the upper frequencies in the four moving engine loops hold steadier at constant RPM.
- The [57-second trailer](trailer.md) opens with the title, shows the map and instruments on Fish Creek Wash, and closes with data credits.

## v0.4.0 · January 1, 2027

- The [expanded map](park-expansion.md) adds all mapped park parcels, including the land south of S2 and the western hills. Every previously playable area remains. The new total is 3,892 km². Use the map to reach detached areas.
- From [Goat Canyon](https://www.zipfx.net/anzaborrego?start=goat), look across the curved timber trestle. The [second overlook](https://www.zipfx.net/anzaborrego?start=boxcars) faces two overturned freight cars. Driving or looking around returns to the chase camera. The rail line is scenery.
- Try [Jasper Trail](https://www.zipfx.net/anzaborrego?start=jasper), [Coyote Canyon](https://www.zipfx.net/anzaborrego?start=coyote), [Sheep Canyon](https://www.zipfx.net/anzaborrego?start=sheep) or [Sunrise Highway](https://www.zipfx.net/anzaborrego?start=sunrise). The game adds 136 unpaved route sections, new paved connections and 46 place labels.
- The [ridge south of Heart Attack Hill](https://www.zipfx.net/anzaborrego?start=sunset) looks out over the basin. Partly cloudy skies now catch the sunset, with a brighter horizon and matching reflections on the Salton Sea. The draw distance is unchanged.

## v0.3.1 · January 1, 2027

- **Borrego Springs.** Drive among [the 47 numbered Sky Art stops](meadows.md), including the [serpent](https://www.zipfx.net/anzaborrego?start=dragon). Four Candlewood installations and the roadrunner and rattlesnake at Rams Hill complete the sculpture tour.
- **Clark Dry Lake and Fish Creek.** Visit [Peace House](clark-shack.md) on the edge of the playa. At the [Wind Caves](wind-caves.md), smoother sandstone rims preserve the original close-up triangle count.
- **Ocotillo Wells.** The Discovery Center has a new front deck and ramp. The entrance signs clear the roofs, and nine concrete pipes form the rebuilt Cross Over Peak at Truckhaven.

- **Split Mountain.** The folded rock and surrounding wall share a more neutral palette. Shadowed faces keep more detail, and the upper corners of the outcrop tuck back into the bank.
- **Landmarks.** Look for broken shell beds at [Shell Reef](https://www.zipfx.net/anzaborrego?start=shellreef), exposed mineral seams at [Calcite Mine](https://www.zipfx.net/anzaborrego?start=calcite) and worn crossings at [Truckhaven](https://www.zipfx.net/anzaborrego?start=truckhaven). The [oases](oasis.md) have new palm crowns, dead fronds and bark based on photographs from Seventeen Palms.
- **Navigation and recovery.** Panning the map leaves the highlight on the trail under the vehicle. Off-trail driving clears the highlight. Press **R** while driving or paused to right the truck.

## v0.3.0 · January 1, 2027

- **Fifteen new places.** Explore the [new landmarks](badlands-preview.md) from the signed approach at The Slot to the concrete tube climb at Truckhaven. Look for the [Hollywood & Vine sign](https://www.zipfx.net/anzaborrego?start=hollywood) on the rise above Vallecito Wash and the bubbling seeps at Gas Domes.
- **Seventeen Palms.** Open the [barrel register close-up](https://www.zipfx.net/anzaborrego?start=register) to see the hinged hatch, retaining wire and stone supports. Drive or look around to switch back to the chase camera.
- **Arroyo Tapiado.** The marked bend near the start of the trail now follows the clear ground around the bank.
- **Terrain.** Half-metre elevation inserts cover Hawk Canyon, the Slot trailhead, Calcite Mine and Vista del Malpaís. The Borrego Mountain descent now has metre-scale terrain. Runoff channels, broken rock and patchier scrub follow the slopes. The old and new survey groups share one elevation layer.
- **Transmission.** All five forward gears and reverse now use the same RPM and speed calculations in automatic and manual. The tach reads through the 4,500 RPM governor, and the engine sound follows the selected ratio. The automatic checks the grade before shifting up on a climb. See [gearing and test runs](gear-speeds.md).

## [v0.2.0](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/d394d41a4e13e72bba30f308dfce19c186e05843) · January 1, 2027

- **Smoother trail driving.** The Defender rolls over small cobbles more reliably at the Pumpkin Patch. Short bumps are less likely to kick the truck into the air, and gentle steering corrections rock it less at low speed. Fast crests can still launch it, and steep side slopes can still tip it over.
- **Steadier chase camera.** The view follows changes in height, pitch and speed more gradually over rough ground.
- **Pan the minimap.** Drag to explore, scroll to zoom and click to travel. The map holds your view while parked. Once you’re driving, it eases back to the Defender after three seconds without dragging or scrolling.
- **Check your version.** Look in the lower-left corner of the loading screen.

## Earlier unnumbered releases · January 1, 2027

These four updates are listed newest first. They shared the internal package number `0.1.0`. The [ZIPFX release records](https://github.com/ChrisToumanian/exploring-anza-borrego/blob/db5c1f02cfae05b6e0298c90afde8f6d135563d9/docs/build-log.md#L216-L327) also cover changes to the link preview, which left gameplay unchanged.

### [More desert to explore, low range and deeper sand](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/efcd794982be4a871ea42c63a2022edf7a7d40b0)

- Drive out to Clark Dry Lake and SR 86, look over the badlands from Fonts Point or thread the Defender through The Squeeze. Roads follow gentler bends, and selected bridges let you take the wash underneath.
- Try [Blowsand](https://www.zipfx.net/anzaborrego?start=blowsand) to feel the tires sink and lose grip. At 5 mph or less, press **L** or click **HI / LO** for low range. It works in both Automatic and Manual.
- Pause to switch to Manual, pick one of six body colors or personalize a California plate in either of two styles. If you roll over, **Reset vehicle** searches farther for a safe spot.
- If graphics setup takes more than ten seconds, **Restart on Low** keeps your chosen starting point.

### [Minimap travel](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/8be1856e4437f29f60f5f9ab4c036859ff8f5e40)

Zoom in with the mouse wheel, hover to check distance and click anywhere inside the driving boundary to travel there. Off-trail spots can put you on a slope.

### [Wind Caves, graphics settings and recovery](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/55ddb6c9eec6baa5823581ea912cba3cd5661390)

Explore the sandstone window at Wind Caves and look across the valley toward Elephant Knees. Wheels drop over ledges independently. Pause to choose one of four graphics presets or use **Reset vehicle** to find nearby level ground.

### [First public drive](https://github.com/ChrisToumanian/exploring-anza-borrego/commit/ede5f3ff7e80901e2d3ce5be6371a1517811b67e)

Start beside the folded sandstone in Split Mountain Gorge and follow Fish Creek Wash at sunset in a green 1997 Land Rover Defender 90. Drive with a keyboard and mouse or a gamepad, orbit the camera and follow the nearest trail on the north-up minimap.
