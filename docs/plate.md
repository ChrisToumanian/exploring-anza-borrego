# Defender rear plate

Choose the white script or black and gold plate and enter up to seven characters. The display accepts A–Z, digits and internal spaces. Clearing the field restores `BORREGO`. The plate is a cosmetic game prop. Both designs use fictional month and year tabs without validation codes.

The two finishes follow the proportions of the supplied before-and-after reference. The white enamel uses a red brush title and dark blue lettering. The black version uses a condensed uppercase heading and gold lettering. Background references include the DMV’s [script plate example](https://www.dmv.ca.gov/portal/uploads/2025/01/REG-580-R1-2022-ASB-WWW.pdf), [historic colours](https://www.dmv.ca.gov/portal/uploads/2020/05/VR-Manual-Appendix-1E.pdf#page=6) and [legacy plate description](https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/special-plates/california-ca-1960s-legacy-license-plates/).

## Mounting and rendering

[The plate module](../src/plate.js) adds one opaque 474-triangle mesh to the body after the GLB has been transformed into metres. Its 304.8 × 152.4 mm sheet sits beneath the left rear lamp hood and above the three circular lights. At nine checked points, the face stands about 9–10 mm off the supplied panel. An 11 mm backing extends into the panel. The tilt follows the slight lean toward the door and roof.

The folded rim and backing use geometry. Original vector strokes generate the 36 registration characters, headings, tabs, legend and fasteners. The colour and emboss textures are each 768 × 384, generated in memory when the label or style changes. A bump map supplies raised lettering under the clear coat. No system fonts, downloaded images or copies of the reference photo are required. The lamp glow and reflective finish are approximations.

```js
const setPlate = mountPlate(rig.root, 'BORREGO', false)
setPlate('ANZA 90', true)
// When retiring the vehicle
setPlate.dispose()
```

Run `node --test tests/plate.test.js` from the project root. The tests trace sightlines through the real vehicle geometry, check lettering orientation, distinguish all the raised characters, switch both finishes and check cleanup.
