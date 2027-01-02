// The lake is outside the driving limit. Shade the surveyed water posts
// directly to preserve the islands, intervening hills and depth precision.
vec3 cuyamacaLight(vec3 color,vec2 p,vec3 v,float d){
    vec2 meadow=(p+vec2(14500.,3600.))*.05;
    vec2 margins=min(meadow,vec2(460.,315.)-meadow);
    float edge=min(margins.x,margins.y);
    if(edge<=1.||d>=12000.)return color;
    vec2 atlas=vec2(3072.,960.);
    float index=textureLod(rockFields,vec3(meadow/atlas,1.),0.).a;
    float blend=smoothstep(1.,32.,edge)*(1.-smoothstep(9550.,12000.,d));
    // Distinguish sunbleached grass, the seasonal marsh and the darker
    // wooded slopes. The spectral index also preserves the road cut.
    float canopy=smoothstep(.41,.83,index);
    vec3 vegetation=mix(vec3(.91,1.02,.71),vec3(.43,.68,.49),canopy);
    // Let groups of trees break up the 20 m vegetation cells. Filter
    // to an increasingly broad footprint on the far side of the valley.
    float footprint=clamp(log2(max(1.,d*.012)),2.,7.);
    vec2 crowns=textureLod(rockFields,vec3(p/vec2(309.,101.),2.),footprint).rg;
    vegetation*=1.+clamp((crowns.x+crowns.y-.94)*.57,-.21,.17)*mix(.26,1.,canopy);
    color*=mix(vec3(1.),vegetation,blend*smoothstep(.08,.36,index));
    vec2 shore=(p+vec2(11700.,500.))*.1;
    if(min(shore.x,shore.y)<1.||max(shore.x,shore.y)>129.)return color;
    float coast=(textureLod(rockFields,vec3(shore/atlas,0.),0.).a*255.-128.)*.1;
    float width=clamp(.0012*d,1.7,9.);
    if(coast<=-width)return color;

    // Reflect the same HDR panorama used by the sky. Approximate the
    // opposite bank's silhouette along the reflected ray in the 20 m DEM.
    float look=max(.001,-v.y-d/6371000.);
    float bearing=atan(v.z,v.x);
    vec3 sky=mix(dusk(bearing,look),dusk(bearing,look+.052),.38);
    float ridge=0.;
    float stepMetres=180.;
    for(int k=0;k<5;k++){
        vec2 q=p+v.xz*stepMetres;
        float height=textureLod(ranges,((q+vec2(18432.,61440.))*.05+.5)/5120.,0.).r;
        ridge=max(ridge,(height-1409.2)/stepMetres);
        stepMetres*=2.12;
    }
    float trees=smoothstep(-.038,.046,ridge-look);
    // An inland lake catches the warm sky in bands through the lee of
    // the peninsula. Keep the bank reflections cooler than the sky.
    vec3 reflection=mix(sky*vec3(.43,.60,.73),vec3(.043,.068,.069),trees*.91);
    vec2 wind=vec2(dot(p,vec2(.85,-.53)),dot(p,vec2(.53,.85)));
    float ripple=textureLod(rockFields,vec3(wind/vec2(791.,98.),2.),footprint+.8).g;
    reflection*=clamp(.85+.29*ripple,.86,1.10);
    float sunlight=max(dot(normalize(skySun),vec3(v.x,look,v.z)),0.);
    float glitter=pow(sunlight,320.)*(1.-trees);
    vec3 water=mix(vec3(.025,.071,.066),reflection,.24+.52*pow(1.-clamp(look,0.,1.),5.));
    water+=glitter*vec3(.47,.25,.09);
    water=mix(vec3(.077,.085,.059),water,smoothstep(-2.,11.,coast));
    return mix(color,water,blend*smoothstep(-width,width,coast));
}
