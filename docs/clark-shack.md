# Peace House at Clark Dry Lake

Open [the local approach](http://127.0.0.1:5178/?start=shack) to see the timber door and the porch from the southeast. Circle the building to see the recessed window, the patched metal roof, the boots fastened to the posts and the open side facing the dry lake. The door stays shut. This is a driving landmark.

## Location

The door plaque in the photographer’s May 17, 2026 series names the house. The [Anza-Borrego Foundation](https://theabf.org/events/guided-driving-tour-anza-borregos-brand-new-additions/) also uses Peace House. This is the small building beside the quarry track, distinct from other stone ruins in the region.

The camera files lack usable GPS coordinates. In the [May 1, 2024 NAIP image](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ca_m_3311646_ne_11_060_20240501), the bright roof appears near column 1171 and row 3678 of the 1.2 m overview. Its long axis points roughly eleven degrees east of north. The striking white patch, gravel clearing, edge of the playa and position relative to the road agree with the supplied photographs. I used game X 15153.4, Z −38897.6, approximately 17 m from the mapped quarry track. The [boundary notes](boundary.md) explain the metre grid. Treat this as an image fit with a few metres of uncertainty.

## Reconstruction

The [material sheet](../public/materials/peace-house.webp) contains only selected surfaces from the supplied JPEGs. DSC_7593 provides the stacked granite, blue lightning panel, painted timber and door with its small plaque. DSC_7603 supplies the dusty divided window. The quadrilateral crops were straightened into padded rectangles, with local exposure and colour compensation for shade. The same sheet adds fine bump shading. No surrounding scenery or vehicles appear on it.

DSC_7592 shows the tied boots and can. DSC_7593 and the sequence DSC_7603–7609 establish the relationship of the short stone room, the posts, the roof and the lake. The corrugations, chipped masonry corners, footwear, chair, boards and loose stones are original geometry. The 4.3 × 7.5 m roof, 2.8 m ridge height, unseen elevations, weathering and position of small objects are estimates. Window glass and the sign are fixed photo details. The interior is omitted.

[The module](../src/clark-shack.js) streams in at 630 m and out at 680 m. The wheel probes see the cabin, chair, supports and pole. The roof gets separate camera clearance. Map arrivals avoid parking under the low canopy. Four batches contain 8,992 triangles.

Run `node --test tests/clark-shack.test.js` to check the actual elevation page and quarry approach, roof ray hits, arrival correction, disposal on streaming, and absence of camera metadata in the texture.
