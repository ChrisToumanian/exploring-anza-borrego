# Sunset and clouds

The sky in [light.js](../src/light.js) combines two Poly Haven HDR panoramas already included in the local game. Qwantani Sunset supplies the horizon, solar disk and environment reflections. Kloofendal 48d Partly Cloudy supplies the cumulus. The sun stays at **6.152° elevation** throughout the drive.

The earlier shader isolated clouds with a red-to-blue threshold and gave their rims a separate glow. On thin cloud edges that changed the color over just a few pixels, leaving a visible line. The current shader grades the full daylight panorama in linear light. Its blend weight depends on view direction, so fine wisps and shaded cloud interiors retain their photographed transitions.

The daylight capture has its own sun near pixel (2437, 479) in the 4096 × 2048 source. The shader compensates for the broad brightness gradient around it and fades into the sunset panorama over that direction. The Qwantani disk at (2457, 954) remains aligned with the directional light. Highlights on the cloud banks warm towards the low sun while the undersides retain the cooler skylight. The sky color passes through ACES once, after blending.

From Heart Attack Hill, look east across the basin. The sky and [Salton Sea reflections](../src/salton.js) share a low-angle correction that lifts the dark eastern horizon above the distant ridges. It tapers to zero by 9° above the horizon and leaves the bright solar disk unchanged. Both sky sizes use the same two texture samples. The terrain draw distance and geometry stay the same.

To inspect the result, face the setting sun from the starting wash and look at the clouds to its left. Check the far side of the sky for a continuous blue gradient and the absence of a second solar disk. The clouds are part of a fixed background. The vehicle's local reflection probe captures these clouds in its windows and paint. The prefiltered ambient light uses the sunset capture alone.
