"""Pack the Skybox driver, optionally with the legacy Trail 4x4. See docs/jeep.md."""
import argparse
import json
from pathlib import Path
from struct import pack, unpack
import zlib

import numpy as np


def surface_lookup():
    """A bilinear 2x2 PNG, green = roughness and blue = metalness.

    Encode the finish in the UV so wheels, upholstery and metal fasteners can
    share a draw call without a custom shader. Texel centres are .25 and .75.
    """
    def chunk(tag, data):
        return pack(">I", len(data)) + tag + data + pack(">I", zlib.crc32(tag + data))

    pixels = bytes([0, 255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 255, 255, 255])
    return (b"\x89PNG\r\n\x1a\n" +
            chunk(b"IHDR", pack(">IIBBBBB", 2, 2, 8, 2, 0, 0, 0)) +
            chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b""))


class Glb:
    def __init__(self):
        self.data = bytearray()
        self.doc = {
            "asset": {"version": "2.0", "generator": "jeep-build.py",
                      "copyright": "2026 Chris Toumanian, Skybox / MIT"},
            "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
            "bufferViews": [], "accessors": [], "materials": [],
            "textures": [{"source": 0, "sampler": 0}],
            "samplers": [{"magFilter": 9729, "minFilter": 9729}],
        }
        self.doc["images"] = [{"bufferView": self.view(surface_lookup()), "mimeType": "image/png"}]

    def view(self, data):
        views = self.doc["bufferViews"]
        views.append({"buffer": 0, "byteOffset": len(self.data), "byteLength": len(data)})
        self.data.extend(data)
        self.data.extend(bytes(-len(self.data) % 4))
        return len(views) - 1

    def accessor(self, array, *, position=False, sparse=False):
        dtype = {np.dtype("float32"): 5126, np.dtype("uint16"): 5123}[array.dtype]
        size = 1 if array.ndim == 1 else array.shape[1]
        acc = {"count": len(array), "componentType": dtype,
               "type": ("", "SCALAR", "VEC2", "VEC3", "VEC4")[size]}
        if dtype == 5123 and size > 1:
            acc["normalized"] = True
        if position:
            acc.update(min=array.min(0).tolist(), max=array.max(0).tolist())
        if sparse:
            idx = np.flatnonzero(np.any(array != 0, axis=1)).astype("<u2")
            acc["sparse"] = {
                "count": len(idx),
                "indices": {"bufferView": self.view(idx.tobytes()), "componentType": 5123},
                "values": {"bufferView": self.view(array[idx].tobytes())},
            }
        else:
            acc["bufferView"] = self.view(array.tobytes())
            self.doc["bufferViews"][acc["bufferView"]]["target"] = 34963 if size == 1 else 34962
        self.doc["accessors"].append(acc)
        return len(self.doc["accessors"]) - 1

    def add(self, name, pos, normal, srgb, rm, faces, pivot=(0, 0, 0), poses=()):
        def quantize(a):
            return np.rint(np.clip(a, 0, 1) * 65535).astype("<u2")

        assert len(pos) <= 65535 and faces.max() < len(pos)
        assert np.isfinite(pos).all() and np.isfinite(normal).all()
        linear = np.where(srgb <= .04045, srgb / 12.92, ((srgb + .055) / 1.055) ** 2.4)
        color = np.column_stack((linear, np.ones(len(pos))))
        surface = {"metallicRoughnessTexture": {"index": 0}}
        material = {"name": name, "pbrMetallicRoughness": surface}
        # Skybox's alloy spokes, tread blocks and brake plates are open
        # shells. The spare is part of the main body batch.
        if name.startswith("Wheel") or name == "Body":
            material["doubleSided"] = True
        if name == "Enamel":
            self.doc["extensionsUsed"] = ["KHR_materials_clearcoat"]
            material["extensions"] = {"KHR_materials_clearcoat": {
                "clearcoatFactor": .85, "clearcoatRoughnessFactor": .17}}
        elif name == "Glass":
            material.update(doubleSided=True, alphaMode="BLEND")
            surface["baseColorFactor"] = [1, 1, 1, .23]
        elif name in ("Brakes", "Reverse"):
            material["emissiveFactor"] = [1, .015, .004] if name == "Brakes" else [1, .88, .7]

        primitive = {"attributes": {
            "POSITION": self.accessor((pos - pivot).astype("<f4"), position=True),
            "NORMAL": self.accessor(normal.astype("<f4")),
            "COLOR_0": self.accessor(quantize(color)),
            "TEXCOORD_0": self.accessor(quantize(.25 + .5 * rm))},
            "indices": self.accessor(faces.ravel().astype("<u2")),
            "material": len(self.doc["materials"])}
        mesh = {"name": name, "primitives": [primitive]}
        if poses:
            targets = []
            for dp, dn in poses:
                target = {"POSITION": self.accessor(dp, position=True, sparse=name == "Driver")}
                if dn is not None:
                    target["NORMAL"] = self.accessor(dn, sparse=True)
                targets.append(target)
            primitive["targets"] = targets
            mesh["weights"] = [0] * len(targets)
        self.doc["materials"].append(material)
        self.doc["scenes"][0]["nodes"].append(len(self.doc["nodes"]))
        self.doc["nodes"].append({"name": name, "mesh": len(self.doc["meshes"]), "translation": pivot})
        self.doc["meshes"].append(mesh)
        print(f"{name:>12}: {len(pos):5} verts, {len(faces):5} triangles")

    def save(self, path):
        self.doc["buffers"] = [{"byteLength": len(self.data)}]
        header = json.dumps(self.doc, separators=(",", ":")).encode()
        header += b" " * (-len(header) % 4)
        with path.open("wb") as f:
            f.write(pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(self.data), len(header), b"JSON"))
            f.write(header)
            f.write(pack("<I4s", len(self.data), b"BIN\0"))
            f.write(self.data)


def vehicle(glb, source):
    with source.open("rb") as f:
        magic, nv, ni = unpack("<4sII", f.read(12))
        assert magic == b"OWM1"
        raw = np.fromfile(f, "<u4", nv * 9).reshape(-1, 9)
        indices = np.fromfile(f, "<u2", ni).reshape(-1, 3)
    vertices = raw.view("<f4")
    tag, axle = vertices[:, 6:8].T
    # Rotate +Z forward to -Z, centre between axles and set tyre contact to y=0.
    pos = vertices[:, :3] * [-1, 1, -1] + [0, .93, .0475]
    normal = vertices[:, 3:6] * [-1, 1, -1]
    x, y, z = pos.T
    word = raw[:, 8]
    finish = word & 255
    color = ((word[:, None] >> [24, 16, 8]) & 255) / 255.
    paint = finish == 70
    shade, dust = color[paint, :2].T[:, :, None]
    color[paint] = ((1 - dust) * [.31, .45, .285] + dust * [.55, .47, .37]) * shade
    # OWM optics store a finish ID only. Their reflectance comes from the
    # renderer. The other trim finishes already include road dust and AO.
    for key, rgb in {0: [.47, .61, .67], 58: [.84, .85, .82], 59: [.55, .026, .014],
                     62: [.81, .84, .85], 66: [.95, .97, .98]}.items():
        color[finish == key] = rgb
    surface = np.zeros((len(pos), 2))
    for key, rm in {0: (.07, .45), 58: (.17, .68), 59: (.21, .11),
                    62: (.15, .97), 66: (.05, 1), 70: (.42, .11),
                    72: (.88, 0), 73: (.72, 0), 74: (.57, 0), 75: (.52, .22),
                    76: (.34, .85), 77: (.25, .06), 78: (.63, 0)}.items():
        surface[finish == key] = rm
    surface[paint, 0] += dust[:, 0] * .4
    assert np.all(surface[:, 0] > 0)

    group = np.full(len(pos), "Body", dtype="U16")
    group[paint] = "Enamel"
    group[finish == 0] = "Glass"
    group[(finish == 59) & (y > .7)] = "Brakes"
    group[(finish == 77) & (z > 1.94) & (y > .68) & (y < .756)] = "Reverse"
    group[tag == 45] = "Steering"
    pivots = {"Steering": (-.4, 1.14, -.3725)}
    for end, dz, axle_mask in [("F", -1.2915, axle > 0), ("R", 1.2915, axle < 0)]:
        group[axle_mask & (tag >= 60)] = "Axle" + end
        for side, dx in [("L", -.89), ("R", .89)]:
            name = "Wheel" + end + side
            group[axle_mask & (tag < -20) & (dx * x > 0)] = name
            pivots[name] = (dx, .407, dz)

    assert np.all(group[indices] == group[indices[:, 0], None])
    for name in np.unique(group):
        faces = indices[group[indices[:, 0]] == name]
        idx, faces = np.unique(faces, return_inverse=True)
        poses = []
        if name.startswith("Axle"):
            # Two orthogonal morphs drive axle tilt and compress each spring
            # between its perch and the body. Inputs are metres of travel.
            right = np.clip(.5 + x[idx] / 1.78, 0, 1)
            # Spring vertices carry a fractional tag. In the Trail bake the
            # top encodes .278/.685 rather than one, so renormalize here.
            weight = np.clip(1 - (tag[idx] - 60.) * .685 / .278, 0, 1)
            for scale in (1 - right, right):
                dp = np.zeros((len(idx), 3), dtype="<f4")
                dp[:, 1] = weight * scale
                poses.append((dp, None))
        glb.add(str(name), pos[idx], normal[idx], color[idx], surface[idx],
                faces.reshape(-1, 3), pivots.get(name, (0, 0, 0)), poses)


def driver(glb, source):
    poses = []
    with source.open("rb") as f:
        for i in range(7):
            nv, ni = unpack("<II", f.read(8))
            v = np.fromfile(f, "<f4", nv * 13).reshape(-1, 13)
            faces = np.fromfile(f, "<u4", ni).reshape(-1, 3)
            # Skybox's universal seated rig has a low floor. Place boot soles
            # on the Trail footwell and taper the correction out at the knee.
            v[:, 1] += .13 * np.clip((.8 - v[:, 1]) / .33, 0, 1)
            if i == 0:
                base, triangles = v, faces
            else:
                assert np.array_equal(faces, triangles)
                poses.append((v[:, :3] - base[:, :3], v[:, 3:6] - base[:, 3:6]))
    color = base[:, 6:9] - [5, 0, 0]
    roughness = np.full(len(base), .84)
    roughness[base[:, 11] == 4] = .59
    eyes = base[:, 11] == 7
    roughness[eyes] = .22
    r = np.linalg.norm(base[:, 9:11], axis=1)
    color[eyes & (r < 1)] *= [.08, .31, .42]
    color[eyes & (r < .52)] *= .18
    surface = np.column_stack((roughness, np.zeros_like(roughness)))
    glb.add("Driver", base[:, :3], base[:, 3:6], color, surface, triangles, poses=poses)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("skybox", type=Path, nargs="?",
                        help="Optional Skybox checkout for the legacy combined trail.glb export")
    parser.add_argument("poses", type=Path, help="Binary steering samples from jeep-driver.cpp")
    args = parser.parse_args()
    glb = Glb()
    if args.skybox:
        vehicle(glb, args.skybox / "tools/trail_4x4/model.owm")
    driver(glb, args.poses)
    filename = "trail.glb" if args.skybox else "driver.glb"
    glb.save(Path(__file__).resolve().parents[1] / "public/jeep" / filename)
