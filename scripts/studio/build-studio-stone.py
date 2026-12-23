#!/usr/bin/env python3
"""The stone behind the shelves of /studio: the blocks of the home page's wall as one grey tile that repeats without a seam.
Grey 128 changes nothing when it is laid on a colour with `background-blend-mode: soft-light`, so one tile serves day and night.

    python3 scripts/studio/build-studio-stone.py        writes stone.webp and slab.webp to public/images/studio/wall/

The tile is 1160 x 720 mm of wall: four courses of 180 mm, the last joint on its lower edge.
"""
import pathlib

import numpy as np
from PIL import Image

W, H, MM = 1392, 864, 1.2  # pixels, pixels to a millimetre
COURSES = ((96, 452, 830), (262, 640, 1010), (40, 330, 700, 978), (204, 566, 904))
rng = np.random.default_rng(1163)


def cloud(low, high, slope):
    """Noise that repeats, from waves between `low` and `high` cycles in the tile."""
    f = np.hypot(np.fft.fftfreq(H)[:, None] * H, np.fft.fftfreq(W)[None, :] * W * H / W)
    band = (f >= low) & (f <= high)
    wave = np.fft.fft2(rng.normal(size=(H, W))) * np.where(band, np.maximum(f, 1) ** -slope, 0)
    out = np.real(np.fft.ifft2(wave))
    return out / out.std()


y, x = np.mgrid[0:H, 0:W] / MM
x, y = x + cloud(2, 26, 1.2) * 0.55, y + cloud(2, 26, 1.2) * 0.45  # no mason draws a perfect line
tall, wide = H / MM / len(COURSES), W / MM
row = np.clip((y % (H / MM) // tall).astype(int), 0, len(COURSES) - 1)
tone = np.zeros((H, W))
from_joint = np.minimum(y % tall, tall - y % tall)
below = y % tall  # how far under a joint, where the block's upper edge catches the light
for k, joints in enumerate(COURSES):
    here = row == k
    j = np.array(joints, float)
    d = (x[..., None] - j + wide / 2) % wide - wide / 2
    near = np.abs(d).min(-1)
    from_joint = np.where(here, np.minimum(from_joint, near), from_joint)
    block = (((x[..., None] - j) % wide).argmin(-1)) + k * 7
    tone += np.where(here, rng.normal(0, 2.6, 40)[block], 0)

grain = 128 + cloud(1, 8, 1.4) * 3.4 + cloud(8, 90, 1.0) * 2.6
stone = grain + tone
stone -= 66 * np.exp(-((from_joint / 1.25) ** 2)) + 7 * np.exp(-from_joint / 7)
stone += 26 * np.exp(-(((below - 3.4) / 1.3) ** 2)) * (from_joint > 1.6)
folder = pathlib.Path(__file__).resolve().parents[2] / "public/images/studio/wall"
for name, grey in (("stone", stone), ("slab", grain)):  # the slab: the ledges, in one piece, because the names are cut into them
    out = folder / f"{name}.webp"
    Image.fromarray(np.clip(grey, 0, 255).astype(np.uint8)).convert("RGB").save(out, quality=52, method=6)
    print(out, out.stat().st_size // 1024, "KB")
