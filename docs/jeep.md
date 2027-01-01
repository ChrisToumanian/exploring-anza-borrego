# Optional Skybox driver and legacy Trail 4x4

The game uses the exterior-only Defender. Neither the original Jeep nor a driver is loaded or packaged. The following notes describe the earlier prototypes and how to regenerate those optional assets locally.

The optional seated driver is a standalone, 434,304-byte asset with 6,443 vertices and 11,280 triangles. The supplied 1997 Defender loads separately. Chris Toumanian's [Skybox MIT license](../public/jeep/LICENSE.txt) accompanies the driver.

## Driver

The [offline exporter](../scripts/jeep-driver.cpp) runs the traveler generator in Skybox's `src/client/forms.cpp` using its lighter mesh variant, charcoal clothing and a brimmed hat. The driver is stylized. The export uses metres, Y up and negative Z forward. Its source seat contact is at `(-0.4, 0.79, 0.0975)`. The vehicle adapter handles final placement.

The GLB contains a single mesh named `Driver`. The neutral pose has both hands at the steering wheel. Six sparse morph targets describe the elbow, wrist and finger positions at three steering angles to the right, followed by three to the left. The [packer](../scripts/jeep-build.py) embeds vertex colours and a two-by-two texture for material roughness and metalness.

## Rebuilding the driver

To regenerate it from the neighboring Skybox sources, run the following from the game repository in an x64 Visual Studio Developer PowerShell with Python and NumPy available. The intermediate files stay inside the ignored build cache.

```powershell
$skybox = (Resolve-Path '../../OpenWorlds/Skybox').Path
$source = (Resolve-Path 'scripts/jeep-driver.cpp').Path
$work = (New-Item -ItemType Directory -Force -Path '.cache/jeep').FullName
Push-Location $work
try {
    cl.exe /nologo /std:c++20 /EHsc /O1 /Gy /I"$skybox/src" "$source" "$skybox/src/client/forms.cpp" /link /OPT:REF
    if ($LASTEXITCODE -ne 0) { throw "Driver compilation failed" }
    & ./jeep-driver.exe charcoal.bin
    if ($LASTEXITCODE -ne 0) { throw "Pose export failed" }
} finally {
    Pop-Location
}
python scripts/jeep-build.py "$work/charcoal.bin"
node --test scripts/jeep.test.mjs
```

The Khronos glTF Validator reported zero errors, warnings, infos and hints for this driver. The Node tests load the geometry in Three.js and check all six morph targets. They substitute a placeholder texture because Node lacks a browser image decoder.

## Optional legacy export

The original Skybox Trail 4x4 is available through the two-argument command below. This writes a separate `public/jeep/trail.glb` with the original 45,083 vehicle triangles and the supplied steering poses. Both legacy exports are optional.

```powershell
python scripts/jeep-build.py "$skybox" "$work/charcoal.bin"
```

The legacy vehicle source is `OpenWorlds/Skybox/tools/trail_4x4/model.owm` from Skybox commit `f32a4c2`. Its SHA-256 is `2a85a0b813bfbacdeb2fc059bc6819d6b32e361b9e9cbda0444ae33d5d4377c6`. When the combined asset is present, the asset tests also verify its original 2.583 m wheelbase, 1.78 m track, 0.407 m tyre radius and axle morphs.
