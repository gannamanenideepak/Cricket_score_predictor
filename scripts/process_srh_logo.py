"""
Extract the SRH eagle symbol from SRH_symbol.jpg, remove the orange background
from the outside via flood-fill, and resize with NEAREST to 24x24 pixel art.
"""

import os
from collections import deque
from PIL import Image
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "SRH_symbol.jpg")
OUT = os.path.join(ROOT, "web", "public", "stadium", "srh-eagle-24.png")
os.makedirs(os.path.dirname(OUT), exist_ok=True)

im = Image.open(SRC).convert("RGBA")
arr = np.array(im)
H, W, _ = arr.shape

# Background is orange/amber outside the dark eagle outline: R > 150, B < 90, and not dark outline
r = arr[:, :, 0].astype(np.int16)
g = arr[:, :, 1].astype(np.int16)
b = arr[:, :, 2].astype(np.int16)
is_bg_color = (r > 155) & (g > 45) & (g < 210) & (b < 85) & ((r - b) > 95)

# Flood fill from all 4 borders so inner sun/eagle colors are preserved
visited = np.zeros((H, W), dtype=bool)
q = deque()
for x in range(W):
    for y in (0, H - 1):
        if is_bg_color[y, x]:
            visited[y, x] = True
            q.append((y, x))
for y in range(H):
    for x in (0, W - 1):
        if is_bg_color[y, x] and not visited[y, x]:
            visited[y, x] = True
            q.append((y, x))

while q:
    cy, cx = q.popleft()
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        ny, nx = cy + dy, cx + dx
        if 0 <= ny < H and 0 <= nx < W and not visited[ny, nx] and is_bg_color[ny, nx]:
            visited[ny, nx] = True
            q.append((ny, nx))

arr[visited, 3] = 0

# Crop to tight bounding box of center eagle region (excluding diagonal edge streaks)
yy, xx = np.ogrid[:H, :W]
center_mask = (yy >= int(H * 0.22)) & (yy <= int(H * 0.77)) & (xx >= int(W * 0.14)) & (xx <= int(W * 0.86))
alpha_mask = (arr[:, :, 3] > 0) & center_mask
ys, xs = np.where(alpha_mask)
cropped = Image.fromarray(arr[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1])

# Pad to square and resize to 24x24 with NEAREST
side = max(cropped.width, cropped.height)
sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
sq.paste(cropped, ((side - cropped.width) // 2, (side - cropped.height) // 2))
pixel_24 = sq.resize((24, 24), Image.Resampling.NEAREST)
pixel_24.save(OUT)
print(f"Saved {OUT} ({pixel_24.size})")
