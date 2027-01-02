"""Offline relative-depth inference. Inputs stay on disk, outputs are float grids."""
from pathlib import Path
import sys

import torch
from PIL import Image
from transformers import DepthAnythingForDepthEstimation

device = "cuda" if torch.cuda.is_available() else "cpu"
model = DepthAnythingForDepthEstimation.from_pretrained(
    "depth-anything/Depth-Anything-V2-small-hf", local_files_only=True
).to(device).eval()
root = Path(".cache/split-mountain")

# Only use the rock above the roofs. These are the same rectangles used by
# the material packer. The network takes multiples of fourteen on both axes.
with torch.inference_mode():
    for name in sys.argv[1:]:
        photo = Image.open(root / (name + ".input.jpg"))
        samples = []
        for h in [378, 588]:
            w = 3 * h
            rgb = photo.convert("RGB").resize((w, h), Image.Resampling.BICUBIC)
            values = torch.frombuffer(bytearray(rgb.tobytes()), dtype=torch.uint8)
            x = values.view(h, w, 3).float().div(255)
            x = (x - torch.tensor([.485, .456, .406])) / torch.tensor([.229, .224, .225])
            x = x.permute(2, 0, 1)[None].to(device)
            for flip in [False, True]:
                y = model(x.flip(-1) if flip else x).predicted_depth
                if flip:
                    y = y.flip(-1)
                y = torch.nn.functional.interpolate(y[:, None], (512, 1536), mode="bicubic",
                                                    align_corners=False)
                samples.append((y - y.mean()) / y.std().clamp_min(1.e-6))
        field = torch.stack(samples).mean(0).cpu().numpy()
        field.tofile(root / (name + ".f32"))
        print(name, field.shape, field.min(), field.max(), flush=True)
