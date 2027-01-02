// Identical to cell() in soil.js, even at large world coordinates.
float soilCell(ivec2 p){
    uint h=(uint(p.x)*1597334677u)^(uint(p.y)*3812015801u);
    h=(h^(h>>16u))*73244475u;
    return float((h^(h>>16u))>>8u)/16777216.;
}
