"""Milky Way: NASA SVS Deep Star Maps 2020 (Gaia, celestial coordinates, RA grows to the left, 0h in the middle)."""
import sys, numpy as np, OpenEXR
from PIL import Image, ImageFilter
src, out = sys.argv[1:3]
f = OpenEXR.File(src); ch = f.channels()
a = ch['RGB'].pixels if 'RGB' in ch else np.stack([ch[c].pixels for c in 'RGB'], -1)
a = np.nan_to_num(np.asarray(a, np.float32)); print(a.shape, a.min(), np.percentile(a, [50, 90, 99, 99.9]), a.max())
a = a[:2048, :4096].reshape(1024, 2, 2048, 2, 3).mean((1, 3))
a = a[:, ::-1]; a = np.roll(a, 1024, axis=1)          # column 0 is now RA 0h, growing to the right
lo = np.percentile(a, 30); hi = np.percentile(a, 99.7); a = np.clip((a - lo) / (hi - lo), 0, 1) ** .5
im = Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.9)); im.save(out, quality=80); print(len(open(out, 'rb').read()))
