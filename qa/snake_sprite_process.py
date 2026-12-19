#!/usr/bin/env python3
"""Brotato-style transparent sprite pipeline for the snake-proto squad.

Same method as qa/brotato_cat_process.py:
 1. Outer flood-fill of pure white background ONLY (connected to the image border),
    so white eyes / teeth / highlight inside the character are never punched out.
 2. Anti-aliased edge ring: estimate coverage alpha from darkness against white,
    un-premultiply the white matte to kill the white halo (0% halo).
 3. Split poses by column projection, align by body center + feet baseline,
    crop into equal-canvas transparent PNG frames under assets/brotato/.

Sources : qa/brotato_src/*_raw.png (pure #FFFFFF bg, poses in one row)
Outputs : work/forge-loot-proto/assets/brotato/<char>_<pose>.png + frames.json
"""
import json
import shutil
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path('/workspace')
REPO = ROOT / 'work/forge-loot-proto'
SRC = REPO / 'qa/brotato_src'
OUT = REPO / 'assets/brotato'
OUT.mkdir(parents=True, exist_ok=True)

BG_RAW_MAX = 12      # 255-min(R,G,B): <=12 is pure white background (+noise)
INK_RAW = 225.0      # darkness of the black ink outline (coverage model)
RING_PX = 2          # anti-alias ring width around outer background
PAD = 14

# (raw file, prefix, pose names in left-to-right order,
#  hole_min: enclosed pure-white background holes >= this area (px) are punched out
#            (e.g. gap between arm and body), while small white eyes/teeth stay,
#  keep: bboxes (x0,x1,y0,y1) of enclosed white art that must stay opaque e.g. impact flash)
SHEETS = [
    ('redsword_raw.png', 'redsword', ['idle', 'walk_left', 'walk_right', 'attack'], 1500, []),
    ('mage_raw.png', 'mage', ['idle', 'walk_left', 'walk_right', 'attack'], 800, []),
    ('knight_raw.png', 'knight', ['idle', 'walk_left', 'walk_right', 'attack'], 130, [(1240, 1290, 260, 330)]),
    ('goblin_raw.png', 'goblin', ['idle', 'attack'], 100, []),
    ('skeleton_raw.png', 'skeleton', ['idle', 'attack'], 100, []),
    ('golem_raw.png', 'golem', ['idle', 'attack'], 500, []),
]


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


def components(mask: np.ndarray):
    """8-connected component labelling (pure python BFS). Returns list of stats."""
    H, W = mask.shape
    lab = np.zeros((H, W), np.int32)
    comps = []
    n = 0
    for y0 in range(H):
        row = mask[y0]
        for x0 in np.where(row & (lab[y0] == 0))[0]:
            if lab[y0, x0] != 0:
                continue
            n += 1
            q = deque([(y0, int(x0))])
            lab[y0, x0] = n
            cnt = 0
            sx = 0
            minx = maxx = int(x0)
            miny = maxy = y0
            while q:
                y, x = q.popleft()
                cnt += 1
                sx += x
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
                for dy in (-1, 0, 1):
                    yy = y + dy
                    if yy < 0 or yy >= H:
                        continue
                    for dx in (-1, 0, 1):
                        xx = x + dx
                        if 0 <= xx < W and mask[yy, xx] and lab[yy, xx] == 0:
                            lab[yy, xx] = n
                            q.append((yy, xx))
            comps.append(dict(id=n, size=cnt, cx=sx / cnt, x0=minx, x1=maxx, y0=miny, y1=maxy))
    return lab, comps


def process_sheet(raw_name: str, prefix: str, pose_names: list[str], hole_min: int = 0, keep: list = None):
    keep = keep or []
    src_path = SRC / raw_name
    im = Image.open(src_path).convert('RGB')
    rgb = np.asarray(im).astype(np.float32)
    H, W, _ = rgb.shape
    raw = 255.0 - rgb.min(axis=2)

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

    # ---- 1b. enclosed pure-white background holes --------------------------
    interior = cand & ~outside
    hole = np.zeros((H, W), dtype=bool)
    if hole_min > 0:
        hlab, hcomps = components(interior)
        for hc in hcomps:
            if hc['size'] < hole_min:
                continue
            if any(kx0 <= hc['cx'] <= kx1 and ky0 <= (hc['y0'] + hc['y1']) / 2 <= ky1 for kx0, kx1, ky0, ky1 in keep):
                continue
            hole |= (hlab == hc['id'])
        print(f'[{prefix}] enclosed white holes punched: {int(hole.sum()):,} px')

    # ---- 2. alpha + decontaminate the anti-aliased edge ring ---------------
    cut = outside | hole
    alpha = np.ones((H, W), dtype=np.float32)
    alpha[cut] = 0.0
    ring = dilate(cut, RING_PX) & ~cut
    cov = np.clip((raw - BG_RAW_MAX) / (INK_RAW - BG_RAW_MAX), 0.0, 1.0)
    alpha[ring] = cov[ring]
    alpha[ring & (alpha < 0.04)] = 0.0

    out_rgb = rgb.copy()
    soft = ring & (alpha > 0.0) & (alpha < 0.98)
    a_s = alpha[soft][:, None]
    out_rgb[soft] = np.clip((rgb[soft] - (1.0 - a_s) * 255.0) / a_s, 0.0, 255.0)
    out_rgb[cut] = 0.0
    rgba = np.dstack([out_rgb, alpha * 255.0]).round().astype(np.uint8)

    # ---- 3. split poses by connected components ----------------------------
    # (poses can overlap in column projection, so each big character blob is one pose;
    #  small pieces such as slash arcs / sparks join the nearest character blob)
    lab, comps = components(raw > 20)
    big = sorted(sorted(comps, key=lambda c: -c['size'])[:len(pose_names)], key=lambda c: c['cx'])
    small = [c for c in comps if c not in big and c['size'] >= 20]
    print(f'[{prefix}] {raw_name} {W}x{H} comps={len(comps)} main={len(big)} '
          f'-> {[(c["x0"], c["x1"], c["size"]) for c in big]}')
    assert len(big) == len(pose_names) and big[0]['size'] > 4000, \
        f'{prefix}: expected {len(pose_names)} character blobs, got {len(big)}: {[(c["size"], c["x0"]) for c in big]}'

    groups = [{c['id']} for c in big]
    for c in small:
        best = min(range(len(big)), key=lambda i: abs(big[i]['cx'] - c['cx']))
        groups[best].add(c['id'])

    frames = []
    for gi, (main, pose) in enumerate(zip(big, pose_names)):
        region = dilate(np.isin(lab, list(groups[gi])), 5)
        pose_a = np.where(region, alpha, 0.0)
        ys, xs = np.where(pose_a > 0.25)
        bx0, bx1 = int(xs.min()), int(xs.max())
        by0, by1 = int(ys.min()), int(ys.max())

        solid = pose_a > 0.75
        solid_xs = np.where(solid)[1]
        med_x = float(np.median(solid_xs))

        # feet baseline: bottom-most row holding a meaningful chunk of solid pixels
        row_counts = solid.sum(axis=1)
        row_max = int(row_counts.max())
        thresh = max(10, int(row_max * 0.10))
        rows = np.where(row_counts > thresh)[0]
        base_y = int(rows.max())
        frames.append(dict(pose=pose, x0=bx0, x1=bx1, y0=by0, y1=by1,
                           med_x=med_x, base_y=base_y, row_max=row_max,
                           region=region))

    max_w = max(f['x1'] - f['x0'] + 1 for f in frames)
    max_h = max(f['base_y'] - f['y0'] + 1 for f in frames)
    CW, CH = max_w + PAD * 2, max_h + PAD * 2
    print(f'[{prefix}] frame canvas {CW}x{CH} (max content {max_w}x{max_h})')

    meta = []
    for f in frames:
        src = rgba[f['y0']:f['y1'] + 1, f['x0']:f['x1'] + 1].copy()
        reg = f['region'][f['y0']:f['y1'] + 1, f['x0']:f['x1'] + 1]
        src[~reg] = 0
        src[src[..., 3] == 0] = 0
        canvas = np.zeros((CH, CW, 4), dtype=np.uint8)
        dx = int(round(CW / 2 - (f['med_x'] - f['x0'])))
        dy = CH - PAD - (f['base_y'] - f['y0'])
        h, w = src.shape[:2]
        px0, py0 = max(0, dx), max(0, dy)
        px1, py1 = min(CW, dx + w), min(CH, dy + h)
        sx0, sy0 = px0 - dx, py0 - dy
        canvas[py0:py1, px0:px1] = src[sy0:sy0 + (py1 - py0), sx0:sx0 + (px1 - px0)]
        name = f'{prefix}_{f["pose"]}'
        outp = OUT / f'{name}.png'
        Image.fromarray(canvas, 'RGBA').save(outp)
        opaque = int((canvas[..., 3] > 200).sum())
        semi = int(((canvas[..., 3] > 0) & (canvas[..., 3] <= 200)).sum())
        meta.append(dict(name=name, pose=f['pose'], file=f'assets/brotato/{name}.png',
                         canvas=[int(CW), int(CH)], anchor_x=int(CW // 2), base_y=int(CH - PAD),
                         bbox=[int(v) for v in (f['x0'], f['y0'], f['x1'], f['y1'])],
                         opaque=opaque, semi_alpha=semi))
        print(f'  {name:20s} bbox=({f["x0"]},{f["y0"]})-({f["x1"]},{f["y1"]}) '
              f'med_x={f["med_x"]:.0f} base_y={f["base_y"]} opaque={opaque} semi={semi}')
    return prefix, [int(CW), int(CH)], meta


def main():
    catalog = {}
    for raw_name, prefix, poses, hole_min, keep in SHEETS:
        prefix, canvas, meta = process_sheet(raw_name, prefix, poses, hole_min, keep)
        catalog[prefix] = dict(canvas=canvas, anchor_x=canvas[0] // 2, base_y=canvas[1] - PAD, frames=meta)

    # ---- reuse the verified cat frames -------------------------------------
    cat_src = REPO / 'qa/brotato_test'
    cat_meta = json.loads((cat_src / 'cat_frames.json').read_text())
    cat_frames = []
    for m in cat_meta['frames']:
        name = m['name']
        shutil.copyfile(REPO / 'qa/brotato_test' / f'{name}.png', OUT / f'{name}.png')
        pose = name.replace('cat_', '')
        cat_frames.append(dict(name=name, pose=pose, file=f'assets/brotato/{name}.png',
                               canvas=cat_meta['canvas'], anchor_x=m['anchor_x'], base_y=m['base_y'],
                               opaque=m['opaque'], semi_alpha=m['semi_alpha']))
    catalog['cat'] = dict(canvas=cat_meta['canvas'], anchor_x=cat_meta['canvas'][0] // 2,
                          base_y=cat_meta['base_y'], frames=cat_frames)

    (OUT / 'frames.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2))
    print('wrote', OUT / 'frames.json')

    # ---- QA: halo check on all semi-transparent edge pixels ----------------
    for prefix in catalog:
        bad = 0
        tot = 0
        for m in catalog[prefix]['frames']:
            fr = np.asarray(Image.open(REPO / m['file']).convert('RGBA')).astype(np.int32)
            semi = (fr[..., 3] > 0) & (fr[..., 3] < 250)
            srgb = fr[semi][:, :3]
            tot += int(semi.sum())
            if len(srgb):
                bad += int((srgb.min(axis=1) > 240).sum())
        print(f'[halo] {prefix:10s} semi={tot:6d} near-white(>240)={bad} ({bad / max(tot, 1) * 100:.2f}%)')

    # ---- contact sheet preview (dark bg) -----------------------------------
    order = ['cat', 'redsword', 'mage', 'knight', 'goblin', 'skeleton', 'golem']
    cell_h = 300
    sheet_w = 0
    cells = []
    for prefix in order:
        for m in catalog[prefix]['frames']:
            im = Image.open(REPO / m['file']).convert('RGBA')
            sc = cell_h / im.height
            cells.append(im.resize((int(im.width * sc), cell_h), Image.LANCZOS))
    sheet_w = sum(c.width for c in cells) + 10 * (len(cells) + 1)
    sheet = Image.new('RGBA', (sheet_w, cell_h + 20), (24, 20, 34, 255))
    x = 10
    for c in cells:
        sheet.alpha_composite(c, (x, 10))
        x += c.width + 10
    prev = REPO / 'qa/brotato_src/_contact_dark.png'
    sheet.convert('RGB').save(prev)
    print('preview ->', prev)


if __name__ == '__main__':
    main()
