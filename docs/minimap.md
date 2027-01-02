# Minimap

Drag with the primary mouse button or one finger to browse the map. The terrain follows the pointer, and the center stays inside the driving boundary. Scroll to change scale around that center. Hover over a destination to see its distance from the vehicle. Click or tap a playable point to travel there.

The map stays where you left it while parked. Once the vehicle moves forward or backward and three seconds have passed since the last drag or scroll, the map eases back over 0.95 seconds. A new drag or scroll interrupts the return. Travel and recovery immediately center the map on the landing.

## Input and projection

`src/map-pointer.js` keeps a copy of the last painted world center and scale. Both grabbing and picking use the inside of the canvas border in CSS pixels. The pointer is captured until release or cancellation. Crossing a four-pixel movement threshold latches a drag, even if the pointer later returns to the press location. A cancelled pointer, lost capture, pause, window blur or wheel input also disarms a pending click.

`src/minimap.js` renders a north-up field of 350 by 216 map units with the same scale on both axes. While the map is held, the vehicle marker can move independently over cached terrain. It hides when it would run off the panel. The terrain and road labels use the panned center, with space reserved for the marker at its projected position.

Run `node --test tests/map-pointer.test.js tests/instruments.test.js` to check the gestures, projection, marker, travel and HUD behavior without a graphics context.
