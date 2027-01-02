# Diesel engine audio

The five engine loops use fastson’s [TDI engine-bay recording, Freesound 243783](https://freesound.org/people/fastson/sounds/243783/) under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The recordist identifies a TDI but does not specify the engine model. This provides a real diesel recording for the Defender. A 1997 Defender 300Tdi recording would be needed to match its exact engine character.

## Rebuild

Install numpy, scipy and soundfile in Python. From the project root run the following with the 48 kHz MP3 preview saved as `.cache/fastson.mp3`.

```sh
python scripts/diesel.py
```

The script writes the five mono 24 kHz PCM WAVs to `.cache/diesel/`. Move them to `public/audio/` to replace the shipped versions. The input preview has SHA-256 `D52990FB1E214E27D1908B0E576011CC995A13F94B2116A31E0879674FF1D7E1`. Other encodings may shift the cut points.

| Loop | Start (s) | Firing pulses | Approx. native RPM |
|---|---:|---:|---:|
| idle | 8.00 | 76 | 782 |
| crawl | 28.00 | 56 | 990 |
| drive | 43.68 | 52 | 1516 |
| pull | 94.65 | 80 | 2209 |
| rev | 92.28 | 76 | 2424 |

The stereo channels have opposite polarity, so the script uses only the left channel. It removes subsonic rumble, tracks the firing pulse during acceleration and resamples the recorded sound at constant crank speed. Each cut ends on a complete four-stroke cycle with an eight-pulse crossfade at the seam. The files total about 360 KiB.

## Playback

Web Audio starts the decoded loops together. For a four-cylinder four-stroke engine the firing rate in hertz is RPM divided by 30. Each source plays at that rate divided by its recorded pulse frequency. The mixer uses equal-power crossfades and lets throttle and grade bring in the next recording earlier. A low-pass filter opens under load. The [sound adapter](../src/transmission.js) reads the same crank speed and selected gear as the dial. Each upshift, downshift, transfer-range change and reverse selection follows the [actual transmission](gear-speeds.md), including wheelspin and clutch slip. Warm idle is 720 rpm. Playing the 2,424 rpm take near the 4,500 rpm governor requires up to 1.86× its recorded pitch, so upper-register timbre remains an approximation.

The accelerating pull and rev takes had a repeating low thump. The offline processor preserves the firing harmonics, reduces rumble between them and levels ten overlapping frequency bands around the loop.

The four moving takes also had a repeating swell in the background hiss, especially in drive, pull and rev where the recordings last about a second each. A second pass measures power per firing pulse in narrower bands above 135 Hz. It smooths their levels around the loop, including across the seam. This keeps the original timing, overall level and low exhaust note without extra work at playback. Idle is unchanged.

The table shows peak-to-trough variation in the 3–4.2 kHz band in the shipped WAV files. The measurement smooths per-pulse power with a circular Gaussian filter of two pulses standard deviation.

| Loop | Before (dB) | After (dB) |
|---|---:|---:|
| Crawl | 3.14 | 0.45 |
| Drive | 3.00 | 0.85 |
| Pull | 3.09 | 0.47 |
| Rev | 3.22 | 0.73 |

Brake and reverse are distinguished by the actual brake state. The engine holds its launch RPM during flight. Its load falls, and the tires go quiet until landing. The gravel, braking, impact and wind noise layers remain procedural. As the tires enter sand, the mixer follows average softness across all four wheels and gradually reduces rolling and wheelspin noise by up to 3 dB. The mix fades out on lost focus or a hidden tab. Browser autoplay policy may require a click or keypress before gamepad audio begins.

[Audio tests](../tests/sound.test.js) cover pitch, shift timing, hunting, sand response and four-pulse level variation in the full signal and its high-frequency content.
