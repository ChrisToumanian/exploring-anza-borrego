// Offline bridge to the Skybox procedural traveler. Link only forms.cpp.
// The intermediate vertex records go to the GLB packer, never to the browser.
#include "client/forms.hpp"
#include "client/wardrobe.hpp"
#include <fstream>
#include <iostream>

using namespace skybox;

// The portrait uses Skybox's deterministic freckle pattern (world.cpp).
uint32_t skybox::hash32(uint32_t x) {
    x = (x ^ (x >> 16)) * 0x7feb352dU;
    x = (x ^ (x >> 15)) * 0x846ca68bU;
    return x ^ (x >> 16);
}

// forms.cpp uses the same small triangle helper as the terrain mesher.
void Mesh::triangle(Vec a, Vec b, Vec c, Vec material) {
    const Vec normal = unit(cross(b - a, c - a));
    for (Vec p : {a, b, c}) {
        indices.push_back(uint32_t(vertices.size()));
        vertices.push_back({p, normal, material, {}});
    }
}

int main(int argc, char** argv) {
    if (argc != 2) return 1;
    Visitor driver{};
    driver.look = {1, 2, 1};
    driver.outfit = (1 << cloth::Hat) | (1 << cloth::Shirt) |
                    (1 << cloth::Pants) | (1 << cloth::Shoes);
    for (int slot : {cloth::Hat, cloth::Shirt, cloth::Pants, cloth::Shoes}) {
        driver.wardrobe = withWardrobeColor(driver.wardrobe, slot, 1);
    }
    driver.sitOn({1, {-.4, .79, .0975}, {0, 0, -1}, {0, 1, 0}});
    driver.foot = {0, 1, 0};
    driver.forward = driver.seatFront;
    driver.movement = 0;
    driver.driving = true;
    driver.posture = 1;
    driver.restAmount = driver.vehicleScale = 1;

    std::ofstream file(argv[1], std::ios::binary);
    auto write = [&](const void* data, size_t bytes) {
        file.write(static_cast<const char*>(data), bytes);
    };
    // Skybox uses positive steering lock for left. Bake three poses on
    // each side of centre to keep the hands close to the inclined rim.
    for (int step : {0, 1, 2, 3, -1, -2, -3}) {
        Mesh m;
        traveler(m, {{}, driver.foot}, driver, true, nullptr, -step * 1.12 / (3. * 2.18));
        const uint32_t counts[] = {uint32_t(m.vertices.size()), uint32_t(m.indices.size())};
        static_assert(sizeof(Vertex) == 52);
        write(counts, sizeof(counts));
        write(m.vertices.data(), counts[0] * sizeof(Vertex));
        write(m.indices.data(), counts[1] * sizeof(uint32_t));
        if (step == 0) std::cout << counts[0] << " vertices, " << counts[1] / 3 << " triangles\n";
    }
    return file ? 0 : 1;
}
