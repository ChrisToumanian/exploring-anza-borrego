# Bedding and block separation at Canyon Sin Nombre

The long creases in the original Sin Nombre view have three contributors. The packed wall has vertical ribs, the strongest layer planes remain nearly level along the road and the pale sandstone pass adds an unrelated set of cuts across the displaced blocks. Increasing contrast on both sets of cuts makes the rock look split along its full height.

## Location and geological evidence

The vehicle at X 29142.72, Z 15226.83 lies at UTM 11N 579142.72 E, 3634773.17 N. Transforming to NAD27 and interpolating the four corners of the Sweeney Pass sheet places it near pixel (5108, 2373) in the 9234 × 11546 scan. The nearest strike symbol has a northward tick marked 42°. Two others to the east read 34° and 36°. A narrow canyon cuts between the Mesa and Palm Spring units here. The map scale, hand tracing and scan registration leave the exact local contact uncertain. [USGS OFR 79-754, plate 1](https://pubs.usgs.gov/of/1979/0754/plate-1.pdf)

The report describes inclined sandstone with discontinuous finer layers in the Carrizo area and coarser deposits on the mesas. This supports a common dip for the sandstone, interrupted finer lenses and a more granular cap. The cap transition from roughly 246 to 269 m is an estimate based on the local profile from the 228 m wash to the 272 m mesa. [USGS Sweeney Pass report, pp. 13–15](https://pubs.usgs.gov/of/1979/0754/report.pdf#page=14)

Archive images DSC_1911, DSC_1916 and DSC_1956 show inclined shelves, interrupted fine contacts and recessed pockets. They guide the shapes only. Their location at this particular wall has never been established.

## What changes

- The geometry and material use the same bed datum. Near X 29137, Z 15216 the southward rise gains 0.708 m/m, so strata descend to the north. This correction saturates at 64.4 m before the radial blend falls from full strength at 125 m to zero at 890 m. The taper can contribute at most 0.127 m/m of extra gradient from the tilt term. These distances describe a smooth interpolation around a mapped observation.
- Fine material follows the actual lower, upper and side clearances from the displaced block. Photographed cracks lose contrast as the modeled edges approach. A weak silt lens crosses the interior of some beds. A separate through-running joint field in the regional sandstone pass gives way to softer, broken pockets. The mesa transition changes the cobble and sand proportions.
- Outside Fish Creek the atlas projection eases gently into the crop margin. At normalized radius 0.56 the previous radial derivative was 0.065, versus 0.378 with the softer mapping. Both remain within the same source crop. The registered Fish Creek material keeps its original projection and pale sandstone pass.

## CPU comparison

The test uses tile 14_7 at 1 m spacing. For each south coordinate from 15188 through 15228 at 7.5 cm intervals, interpolate the western bank from X 29147 westward at elevations 230–250 m in 12.5 cm steps. This gives 85,974 interpolated samples. For the three-dimensional dip, take centered differences at ±1 m on each axis of the principal level before the staggered contact selection, sampling every third point at a 23 mm footprint. The apparent wall dip uses intervals of 1.5 m along the wall and 0.75 m vertically. The figures below are model estimates.

| Measure | Earlier field | Revised field |
| --- | ---: | ---: |
| Median principal 3D dip | 13.5° | 35.4° |
| Middle 80% of principal dip | 3.7–19.5° | 32.8–37.8° |
| Median northward component | −1.0° | 34.3° |
| Apparent northward dip on the wall | −3.3° | 32.2° |
| Median range of bed indices along 40 m at one elevation | 1 | 12 |

The revised median multiplier for the photographic fracture signal is 0.16 within 5 cm of a contact and 0.83 on intact faces more than 30 cm from a contact, before compressing the darkest values. No extra texture samples are required. An offline GLSL ES 3.00 check linked both HDR and screen programs with the new material and shared datum calls.

At each elevation, subtract a 41-sample running mean along the wall from the bare terrain profile. The residual X positions correlate by 0.73 over one vertical metre, 0.45 over two and 0.20 over four. Some vertical seams will survive because the heightfield itself has long ribs. CPU checks cannot establish the final visual balance under sunset lighting.
