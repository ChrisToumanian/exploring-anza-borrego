# Rendering while parked

[The main loop](../src/main.js) still polls input, runs the 120 Hz simulation, streams terrain, updates instruments and feeds audio on the normal schedule. [The redraw check](../src/redraw.js) lets the 3D view settle for 350 ms after movement, then presents a frame every 250 ms. Camera timers continue even on skipped frames. The camera clearance sweep, wheel seating, lighting and WebGL submission run on each presented frame with the usual quality settings.

Driving, spinning wheels, drifting dust, camera input, suspension travel and terrain changes wake the view. A completed cliff survey, a new shelf or a terrain page change starts a new reflection capture. A final capture after dust clears keeps the plume from getting stuck in the parked reflection. The renderer finishes all six faces before it can settle. The development `?check=…&still` path always presents its full sequence.

Run the focused checks from the project root.

```sh
node --test tests/redraw.test.js tests/chase.test.js tests/drive-loop.test.js tests/reflection-depth.test.js tests/wake.test.js
```

In a CPU simulation with a mock renderer, ten seconds parked at 60 callbacks per second produced 39 scene draws, 600 input and audio updates, and 1,200 physics steps. This measures work submitted. GPU time, browser compositing and actual frame rate require a browser check.

In Chrome with `?check=ledges` the camera zoomed immediately and Escape paused and resumed the scene at the same view. A four-second interval after resuming reported 79 input polls and 30 scene draws, including the transition. Use the development console counters to compare draws with polls over successive four-second intervals. A pause can span part of the reporting period.
