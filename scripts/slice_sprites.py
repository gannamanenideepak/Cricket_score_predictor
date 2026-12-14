"""
Slice sprites.png into a transparent, baseline-aligned sprite atlas
and copy stadium-night.png / stadium-day.png into web/public/stadium/.
"""

import json
import os
import shutil
from PIL import Image
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "web", "public", "stadium")
os.makedirs(OUT_DIR, exist_ok=True)

for bg_name in ("stadium-night.png", "stadium-day.png"):
    shutil.copy2(os.path.join(ROOT, bg_name), os.path.join(OUT_DIR, bg_name))

im = Image.open(os.path.join(ROOT, "sprites.png")).convert("RGBA")
arr = np.array(im)
H, W, _ = arr.shape

# Bands detected from sprites.png
BANDS = [
    (132, 294, [
        ("batsman_idle", 2),
        ("batsman_backlift", 2),
        ("batsman_drive", 4),
        ("batsman_pull", 4),
        ("batsman_six", 4),
        ("batsman_out", 4),
    ]),
    (431, 554, [
        ("bowler_walkback", 3),
        ("bowler_runup", 4),
        ("bowler_delivery", 4),
        ("bowler_follow", 3),
        ("bowler_celebrate", 4),
    ]),
    (686, 798, [
        ("keeper_crouch", 3),
        ("keeper_catch", 4),
        ("keeper_celebrate", 4),
    ]),
    (924, 1050, [
        ("nonstriker_idle", 2),
        ("nonstriker_backup", 3),
        ("nonstriker_run", 4),
    ]),
    (1175, 1291, [
        ("umpire_standing", 2),
        ("umpire_out", 3),
        ("umpire_four", 3),
        ("umpire_six", 3),
    ]),
    (1419, 1529, [
        ("fielder_idle", 2),
        ("fielder_run", 4),
        ("fielder_throw", 3),
        ("fielder_dive", 3),
        ("fielder_celebrate", 3),
    ]),
    (1662, 1711, [
        ("ball", 5),
        ("bat", 5),
    ]),
]


def extract_band_cells(y0: int, y1: int):
    band = arr[y0:y1, :]
    bg = (band[:, :, 1] > 165) & (band[:, :, 0] < 125) & (band[:, :, 2] < 125)
    col_non_green = (~bg).sum(axis=0)
    in_box = col_non_green > 5
    cells = []
    s = None
    for x in range(W):
        if in_box[x] and s is None:
            s = x
        elif not in_box[x] and s is not None:
            if x - s > 20:
                cells.append((s, x))
            s = None
    return cells


def clean_cell(y0: int, y1: int, x0: int, x1: int) -> Image.Image:
    # Inset 7px to strip the dark grid-box border completely
    sub = arr[y0 + 7 : y1 - 7, x0 + 7 : x1 - 7].copy()
    r = sub[:, :, 0].astype(np.int16)
    g = sub[:, :, 1].astype(np.int16)
    b = sub[:, :, 2].astype(np.int16)

    # Remove green chroma background (and green fringe)
    is_bg = (g > 150) & (g > r + 45) & (g > b + 45)
    sub[is_bg, 3] = 0

    # Despill subtle green edges
    fringe = (~is_bg) & (g > r + 25) & (g > b + 25)
    sub[fringe, 1] = ((r[fringe] + b[fringe]) // 2).astype(np.uint8)

    # Trim transparent margins
    alpha = sub[:, :, 3] > 0
    ys, xs = np.where(alpha)
    if len(ys) == 0:
        return Image.new("RGBA", (1, 1), (0, 0, 0, 0))
    return Image.fromarray(sub[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1])


all_anims = {}
for y0, y1, groups in BANDS:
    raw_cells = extract_band_cells(y0, y1)
    idx = 0
    # Compute shared baseline height across the entire character row (except items)
    row_imgs = [clean_cell(y0, y1, cx0, cx1) for cx0, cx1 in raw_cells]
    max_h = max(img.height for img in row_imgs)

    for anim_name, count in groups:
        frames = []
        for _ in range(count):
            if idx < len(row_imgs):
                img = row_imgs[idx]
                # Align to shared baseline (feet at bottom)
                aligned = Image.new("RGBA", (img.width, max_h), (0, 0, 0, 0))
                aligned.paste(img, (0, max_h - img.height))
                frames.append(aligned)
                idx += 1
        all_anims[anim_name] = frames

# Pack into a clean sprite atlas
pad = 2
atlas_w = 1400
cur_x, cur_y, row_h = pad, pad, 0
placements = {}

for anim_name, frames in all_anims.items():
    placements[anim_name] = []
    for frame in frames:
        if cur_x + frame.width + pad > atlas_w:
            cur_x = pad
            cur_y += row_h + pad
            row_h = 0
        placements[anim_name].append((cur_x, cur_y, frame))
        cur_x += frame.width + pad
        row_h = max(row_h, frame.height)

atlas_h = cur_y + row_h + pad
atlas_img = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
atlas_meta = {}

for anim_name, items in placements.items():
    atlas_meta[anim_name] = []
    for px, py, frame in items:
        atlas_img.paste(frame, (px, py))
        atlas_meta[anim_name].append({
            "x": px,
            "y": py,
            "w": frame.width,
            "h": frame.height,
        })

atlas_img.save(os.path.join(OUT_DIR, "atlas.png"))
with open(os.path.join(OUT_DIR, "atlas.json"), "w") as f:
    json.dump({"width": atlas_w, "height": atlas_h, "animations": atlas_meta}, f, indent=2)

print(f"Saved atlas.png ({atlas_w}x{atlas_h}) with {len(atlas_meta)} animations.")
for k, v in atlas_meta.items():
    print(f"  {k}: {len(v)} frames, size={v[0]['w']}x{v[0]['h']}")
