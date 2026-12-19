#!/usr/bin/env python3
"""1-character transparent sprite pipeline test.

Input : downloads/brotato-cat-poses-raw.png  (4-pose sheet, pure #FFFFFF bg)
Output: work/forge-loot-proto/qa/brotato_test/cat_*.png  (4 aligned transparent frames)

Steps
 1. Outer flood-fill of pure white background ONLY (connected to image border),
    so white eyes / teeth / belly inside the character are never punched out.
 2. Anti-aliased edge ring: estimate coverage alpha from darkness against white
    (ink outline model), un-premultiply the white matte to kill white halo.
 3. Split the 4 poses by column projection, align by body center + feet baseline,
    crop into equal-canvas transparent PNG frames.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path('/workspace')
SRC = ROOT / 'downloads/brotato-cat-poses-raw.png'
OUT = ROOT / 'work/forge-loot-proto/qa/brotato_test'
OUT.mkdir(parents=True, exist_ok=True)

BG_RAW_MAX = 10      # 255-min(R,G,B): <=10 is pure white background (+noise)
INK_RAW = 225.0      # darkness of the black ink outline (coverage model)
RING_PX = 2          # anti-alias ring width around outer background


def dilate(mask: np.ndarray, steps: int = 1) -> np.ndarray:
    m = mask
    for _ in range(steps):
        n = m.copy()
        n[1:, :] |= m[:-1, :]
        n[:-1, :] |= m[1:, :]
        n[:, 1:] |= m[:, :-1]
        n[:, :-1] |= m[:, 1:]
        m = n
    return m


def main() -> None:
    im = Image.open(SRC).convert('RGB')
    rgb = np.asarray(im).astype(np.float32)
    H, W, _ = rgb.shape
    raw = 255.0 - rgb.min(axis=2)             # 0 at pure white
    print(f'source {W}x{H}  pure-white pixels: {(raw <= BG_RAW_MAX).mean() * 100:.2f}%')

    # ---- 1. outer background flood-fill (border-connected only) ------------
    cand = raw <= BG_RAW_MAX
    outside = np.zeros((H, W), dtype=bool)
    outside[0, :] = cand[0, :]
    outside[-1, :] = cand[-1, :]
    outside[:, 0] |= cand[:, 0]
    outside[:, -1] |= cand[:, -1]
    while True:
        grow = dilate(outside) & cand
        if np.array_equal(grow, outside):
            break
        outside = grow

    interior_white = (cand & ~outside)
    print(f'outer background cells : {outside.sum():,}')
    print(f'interior white kept    : {interior_white.sum():,} cells (eyes / teeth / belly remain opaque)')

    # ---- 2. alpha + decontaminate the anti-aliased edge ring ---------------
    alpha = np.ones((H, W), dtype=np.float32)
    alpha[outside] = 0.0

    ring = dilate(outside, RING_PX) & ~outside
    cov = np.clip((raw - BG_RAW_MAX) / (INK_RAW - BG_RAW_MAX), 0.0, 1.0)
    alpha[ring] = cov[ring]
    alpha[ring & (alpha < 0.04)] = 0.0

    out_rgb = rgb.copy()
    soft = ring & (alpha > 0.0) & (alpha < 0.98)
    a_s = alpha[soft][:, None]
    # observed C = a*F + (1-a)*255  ->  F = (C - (1-a)*255) / a
    out_rgb[soft] = np.clip((rgb[soft] - (1.0 - a_s) * 255.0) / a_s, 0.0, 255.0)
    # white halo guard: never let a decontaminated edge get brighter than its neighbors
    out_rgb[outside] = 0.0

    rgba = np.dstack([out_rgb, alpha * 255.0]).round().astype(np.uint8)

    # ---- 3. split 4 poses by column projection -----------------------------
    fg_cols = (alpha > 0.25).any(axis=0)
    runs, s = [], None
    for x, v in enumerate(fg_cols):
        if v and s is None:
            s = x
        elif not v and s is not None:
            runs.append((s, x - 1))
            s = None
    if s is not None:
        runs.append((s, W - 1))
    # merge runs separated by tiny gaps (same pose pieces, e.g. whiskers)
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] - 1 < 14:
            merged[-1] = (merged[-1][0], r[1])
        else:
            merged.append(r)
    print('pose column runs:', [(a, b, b - a + 1) for a, b in merged])
    assert len(merged) == 4, f'expected 4 poses, got {len(merged)}'

    names = ['cat_idle', 'cat_walk_left', 'cat_walk_right', 'cat_attack']
    labels = ['idle', 'walk_left', 'walk_right', 'attack']

    frames = []
    for (x0, x1), name in zip(merged, names):
        sub_a = alpha[:, x0:x1 + 1]
        ys, xs = np.where(sub_a > 0.25)
        bx0, bx1 = xs.min() + x0, xs.max() + x0
        by0, by1 = ys.min(), ys.max()
        # body center: median x of solid pixels (robust to daggers / slash lines)
        solid = np.where(sub_a > 0.75)
        med_x = float(np.median(solid[1])) + x0
        # feet baseline: bottom-most row holding a chunk of solid pixels
        row_counts = (sub_a > 0.75).sum(axis=1)
        base_y = int(np.where(row_counts > 12)[0].max())
        frames.append(dict(name=name, x0=bx0, x1=bx1, y0=by0, y1=by1, med_x=med_x, base_y=base_y))

    # common canvas
    max_w = max(f['x1'] - f['x0'] + 1 for f in frames)
    max_h = max(f['base_y'] - f['y0'] + 1 for f in frames)
    PAD = 14
    CW, CH = max_w + PAD * 2, max_h + PAD * 2
    print(f'frame canvas {CW}x{CH} (max content {max_w}x{max_h})')

    meta = []
    for f in frames:
        src = rgba[f['y0']:f['y1'] + 1, f['x0']:f['x1'] + 1].copy()
        # re-apply: zero alpha fully transparent pixels (clean)
        src[src[..., 3] == 0] = 0
        canvas = np.zeros((CH, CW, 4), dtype=np.uint8)
        dx = int(round(CW / 2 - (f['med_x'] - f['x0'])))
        dy = CH - PAD - (f['base_y'] - f['y0'])
        # paste with clipping
        h, w = src.shape[:2]
        px0, py0 = max(0, dx), max(0, dy)
        px1, py1 = min(CW, dx + w), min(CH, dy + h)
        sx0, sy0 = px0 - dx, py0 - dy
        canvas[py0:py1, px0:px1] = src[sy0:sy0 + (py1 - py0), sx0:sx0 + (px1 - px0)]
        outp = OUT / f"{f['name']}.png"
        Image.fromarray(canvas, 'RGBA').save(outp)
        opaque = int((canvas[..., 3] > 200).sum())
        semi = int(((canvas[..., 3] > 0) & (canvas[..., 3] <= 200)).sum())
        meta.append(dict(name=f['name'], file=str(outp.relative_to(ROOT)), bbox=[int(v) for v in (f['x0'], f['y0'], f['x1'], f['y1'])],
                         anchor_x=int(round(CW / 2)), base_y=int(CH - PAD), opaque=opaque, semi_alpha=semi))
        print(f"  {f['name']:15s} bbox=({f['x0']},{f['y0']})-({f['x1']},{f['y1']}) "
              f"med_x={f['med_x']:.0f} base_y={f['base_y']} opaque={opaque} semi={semi}")

    # combined transparent sheet (for preview / contact sheet)
    sheet = np.zeros((CH, CW * 4, 4), dtype=np.uint8)
    for i, m in enumerate(meta):
        fr = np.asarray(Image.open(ROOT / m['file']).convert('RGBA'))
        sheet[:, i * CW:(i + 1) * CW] = fr
    Image.fromarray(sheet, 'RGBA').save(OUT / 'cat_sheet_transparent.png')

    (OUT / 'cat_frames.json').write_text(json.dumps(
        dict(canvas=[int(CW), int(CH)], base_y=int(CH - PAD), frames=meta), ensure_ascii=False, indent=2))

    # sanity check: fully transparent ratio & remaining near-white opaque halo check
    allfr = np.asarray(Image.open(OUT / 'cat_sheet_transparent.png').convert('RGBA')).astype(np.int32)
    semi = (allfr[..., 3] > 0) & (allfr[..., 3] < 250)
    srgb = allfr[semi][:, :3]
    print(f'semi-transparent edge pixels: {semi.sum():,}  mean rgb={srgb.mean(axis=0).round(1)}  '
          f'bright(>235) share={(srgb.min(axis=1) > 235).mean() * 100:.2f}%')
    print('saved ->', OUT)


if __name__ == '__main__':
    main()
