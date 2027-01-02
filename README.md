# Exploring Anza Borrego

[Play on ZIPFX](https://www.zipfx.net/anzaborrego) · [Project and trailer](https://www.zipfx.net/exploringanzaborrego) · [Release notes](docs/releases.md) · [Sources and credits](docs/sources.md) · [New landmark tour](docs/badlands-preview.md)

Drive a green 1997 Land Rover Defender 90 through Fish Creek Wash in a fixed sunset. The game opens beside the folded sandstone on the west wall of Split Mountain Gorge. The camera starts looking at the anticline and settles behind the Defender when you set off. Follow the wash around the bend toward the Wind Caves trailhead.

![Looking out over the Borrego Badlands from Fonts Point](docs/screenshots/fonts-wide.jpg)

Follow the dirt road out of Fish Creek Wash to Split Mountain Road and turn west on SR 78 for the drive to S2. For a shorter trip, try [Fonts Point](https://www.zipfx.net/anzaborrego?start=fonts), [The Squeeze](https://www.zipfx.net/anzaborrego?start=squeeze), [Heart Attack Hill](https://www.zipfx.net/anzaborrego?start=heart) or [Diablo Drop-Off](https://www.zipfx.net/anzaborrego?start=diablo). See the [in-game gallery](docs/gallery.md) for more stops and camera positions.

## Sculpture tour

Start at [the serpent](https://www.zipfx.net/anzaborrego?start=dragon), [the scorpion and grasshopper](https://www.zipfx.net/anzaborrego?start=art20) or [the Columbian mammoths](https://www.zipfx.net/anzaborrego?start=art41). Zoom in on the map for more names. The [field notes](docs/meadows.md) explain the numbering and how the sculptures were placed.

## Run locally

Use a recent version of Chrome with hardware acceleration and WebGL 2. Install Node.js 22.12 or later and run these commands from the repository root.

```powershell
npm ci
npm run dev
```

Open [the drive](http://127.0.0.1:5178/). Local textures, terrain and sounds ship with the project. No account or subscription is needed. The loading screen counts shader programs and reflection faces. After ten seconds of graphics setup, **Restart on Low** reopens the same starting location with lower graphics settings. Chrome may need a click or keypress to start audio. Refresh to start over.

If your system reserves port 5178, run `npx vite --host 127.0.0.1 --port 6178 --strictPort` and use [port 6178](http://127.0.0.1:6178/) for the local links. Keep one game tab open at a time.

| Action | Keyboard and mouse | Standard gamepad |
| --- | --- | --- |
| Drive forward | W or ↑ | Right trigger or D-pad up |
| Brake, then reverse | Hold S or ↓ through a full stop | Hold left trigger or D-pad down |
| Brake without reversing | Space | Lower face button, A on Xbox |
| Steer | A and D or ← and → | Left stick or D-pad |
| Shift down / up in Manual | Q / E or Numpad − / + | X / B |
| Switch high / low range at 5 mph or less | L or click HI / LO on the dial | Y |
| Look around | Drag in the direction you want to look | Right stick |
| Move camera closer or farther | Mouse wheel outside the minimap | Left or right bumper |
| Zoom the minimap | Mouse wheel over the map | — |
| Pan the minimap | Click and drag on the map | — |
| Teleport | Click any point inside the driving boundary | — |
| Pause, see controls and resume | Escape | Start / Menu |
| Graphics quality while paused | Slider, ← → or Home and End | D-pad or left stick |
| Select Automatic / Manual while paused | Click a choice or press M | X |
| Body color while paused | Select a swatch | LB / RB |
| White or black plate while paused | Select a plate style | B |
| Personalize the plate while paused | Type in the plate field | A to edit or finish, D-pad left/right for position and up/down for character |
| Right or reset vehicle | R while driving or paused, or Reset vehicle in pause | Top face button while paused, Y on Xbox |

**Vehicle appearance** starts with green bodywork and a white California plate reading `BORREGO`. Choose black, silver, white, tan, green or blue. The roof, wheels and trim stay the same. Enter up to seven letters, numbers or spaces and pick white with blue lettering or black with gold lettering. Resume to see the changes. The browser saves each choice separately. See [both plates on the vehicle](docs/gallery.md#california-plates) and [how the plates are rendered](docs/plate.md).

**Shifting** starts in Automatic. The center of the dial shows the physical gear. Use the pause settings to switch to Manual and hold M1 through M5. The browser remembers the selection. The pedals still handle reverse. Both modes support the two-speed transfer case. Choose LO for slow climbs and HI for road speed. A warning appears if a range change is too fast or a downshift would over-rev the engine. The axle symbol indicates permanent four-wheel drive.

The Defender can roll onto its side or roof. Recovery checks locations out to 960 m if necessary. The [camera and reset notes](docs/camera-and-reset.md) explain how to pull back to a 15 mm equivalent and how the search works.

Drag the slider or click Low, Medium, High or Maximum. The resolution previews immediately and the selected preset applies on resume. The browser saves the selection. [Start directly on Low](http://127.0.0.1:5178/?quality=low) to reduce the initial sky download, effects and terrain detail. This link overrides the saved setting on each load. A first shader compilation can take considerably longer than a repeat visit. The reset searches for an open patch near the Defender, checks tyre contact, body clearance and room to move, then resumes at rest. It leaves the game paused if no safe ground is found.

Drive at the [Wind Caves](http://127.0.0.1:5178/?check=caves), look across at [Elephant Knees](http://127.0.0.1:5178/?check=knees), or try the [high ridge facing the Salton Sea](http://127.0.0.1:5178/?check=salton). The original start at the anticline is unchanged. See the [Wind Caves field notes](docs/wind-caves.md), [Elephant Knees survey](docs/knees.md), [fixed sunlight](docs/sunlight.md) and [Salton Sea data](docs/salton.md).

The north-up map starts at 3.5 × 2.16 km. Drag to look around or scroll over it to zoom from close terrain to a whole-region view. The map stays where you leave it while parked and recenters while driving once three seconds have passed since your last drag or scroll. Hover for a pin and straight-line distance, then click to move to that point at rest, facing the same direction. This works off trail too. Shaded land outside the boundary is unavailable. A steep landing can make the Defender slide. Click another spot or pause and choose **Reset vehicle** to find nearby flat ground.

The trail under the vehicle appears in gold. Panning the map leaves that highlight with the truck. The needle indicates engine speed in thousands of RPM. The digits show MPH over the ground even when the wheels spin.

The optional inspection links work on the development server. Try the [entrance](http://127.0.0.1:5178/?check=entrance), [gorge](http://127.0.0.1:5178/?check=gorge), [Wind Caves trailhead](http://127.0.0.1:5178/?check=wind), [Carrizo Badlands Overlook](http://127.0.0.1:5178/?check=overlook), [steep bank](http://127.0.0.1:5178/?check=climb) or [bank jump](http://127.0.0.1:5178/?check=jump). From the bank jump start, accelerate straight ahead.

The [close-up rock study](docs/cliff-detail.md) includes five camera positions along the gorge and a matched screenshot comparison. Try the [middle gorge](http://127.0.0.1:5178/?check=wall3) and [southern sandstone](http://127.0.0.1:5178/?check=wall5).

## World and limits

The [park expansion](docs/park-expansion.md) covers [3,989.65 km²](docs/boundary.md). It adds the mapped park parcels and highway connections while keeping the earlier driving area, including Borrego Springs, Ocotillo Wells and Truckhaven. Visit the [Lake Cuyamaca overlook](https://www.zipfx.net/anzaborrego?start=cuyamaca), the [sunset overlook](https://www.zipfx.net/anzaborrego?start=sunset), the [Goat Canyon Trestle](https://www.zipfx.net/anzaborrego?start=goat) or the [overturned boxcars](https://www.zipfx.net/anzaborrego?start=boxcars).

The Fish Creek corridor has a half-metre survey, [3D cliff measurements](docs/point-cloud.md), [sand deposits](docs/sand-physics.md) and a separate [3D reconstruction of the anticline](docs/anticline.md). Landmark placement, rock detail, vegetation and cave shapes are approximations. Actual driving access and current trail conditions differ from the game.

The game loads a regional surface, then streams finer pages around the vehicle. A drive near Fonts Point uses about 15 MB of the intermediate terrain at High or Maximum. See the [streaming notes](docs/midrange.md), [northern survey](docs/northern-land.md) and [Salton Sea horizon](docs/salton.md).

- [Clark Dry Lake](docs/clark.md), [Ocotillo Wells Main Street](docs/main-street.md) and [Arroyo Tapiado mud caves](docs/mud-caves.md)
- [Highway grades and bridge clearances](docs/grades.md), [rollovers and recovery](docs/drive-recovery.md) and [Defender gearing](docs/powertrain.md)
- [SR 78](https://www.zipfx.net/anzaborrego?start=sr78), [road visibility and vegetation](docs/roadside.md) and [unpaved bends](docs/dirt-paths.md)
- [Start at Blowsand Hill](https://www.zipfx.net/anzaborrego?start=blowsand) and head straight uphill for about 70 m to try a [deep sand pocket](docs/sand-physics.md#climbing-in-low-first). Press **L** below 5 mph to use low range. [Dune survey and traction](docs/dunes.md)
- [Build log](docs/build-log.md), [terrain sources](docs/terrain.md) and [coverage measurements](docs/terrain-audit.md)
- [Bank at the west bend](docs/nose.md), [approach the overhang](http://127.0.0.1:5178/?check=nose) or [see the laser comparison](docs/west-bend.md)
- [Two more exposures](docs/outcrops.md) at [Elephant Trees north](http://127.0.0.1:5178/?check=elephantNorth) and [the west bank](http://127.0.0.1:5178/?check=west)
- [Reflections on the paint and tinted windows](docs/reflection-depth.md)
- [Tilted sandstone and gravel bank](docs/slab-survey.md), [drive beside the slab](http://127.0.0.1:5178/?check=slab)
- [East tower opposite the fold](docs/tower.md), [play the approach](http://127.0.0.1:5178/?check=tower) or [look up from below](http://127.0.0.1:5178/?check=closeTower)
- [Where the rock meets the wash](docs/wash-contact.md), [wall profiles](docs/toe-profile.md) and [the view from the Defender](docs/screenshots/low-wash-drive.jpg)
- [North narrows and bend](docs/north.md), [before](docs/screenshots/west-narrows-grid.jpg) and [after](docs/screenshots/west-narrows-rock.jpg)
- [Elephant Trees east bank](docs/elephant.md), [before](docs/screenshots/elephant-before.jpg) and [after](docs/screenshots/elephant-after.jpg)
- [Reconstructing projecting rock layers](docs/side-fit.md), [field photo comparisons](docs/shelf-photos.md) and [the view below the shelf](docs/screenshots/survey-beds.jpg)
- [Defender credits and preparation](docs/defender-design.md), [handling](docs/physics.md) and [engine audio](docs/sound.md)
- [Plants and rockfall](docs/desert.md), [clouds](docs/clouds.md) and [earlier Skybox work](docs/jeep.md)

## Test and package

```powershell
npm test
npm run build:zipfx
npm run preview -- --base=/anzaborrego/ --port 4188
```

Open the [local production preview](http://127.0.0.1:4188/anzaborrego/). The build writes `dist/`. The ZIPFX website repository publishes these files separately through its manual **Publish Exploring Anza Borrego** workflow. See the [release record](docs/build-log.md#january-1-2027--zipfx-release) and [vehicle credits and noncommercial share-alike terms](docs/defender-design.md). The OpenStreetMap route data is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL. Contains modified Copernicus Sentinel data 2025.
