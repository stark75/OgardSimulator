#!/usr/bin/env python3
"""
Ogard Simulator - the coast (simulator-only, applied by the importer before the territories are cut).

Usage: python coast.py [<data dir with ogard_data.json and ogard_map.bin.gz>]

The coast and the lakes of the simulator map follow the height map of Ogard (black is water), not the coast of the
CK3 provinces. They are a picture: tools/coast.png, the size of the simulator map, one value per pixel:
  0 land, 1 sea, 2 lake
It can be painted in any image editor (a picture saved in full colour works too: each pixel is read as the nearest
of its three colours). The floating islands are left as they are.

What it does to the map, before the territories are cut to the borders of the world:
  land that the picture makes sea or lake      becomes sea or lake
  sea or lake that the picture makes land      joins the territory next to it
  an island that the map did not have          becomes a territory of its own (named like the lands around it)
"""
import gzip, json, os, sys, zlib
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PALETTE = [(196, 186, 150), (40, 60, 90), (60, 110, 160)]
ISLE_MIN = 12
N4 = ((0, 1), (0, -1), (1, 0), (-1, 0))


def read_coast(path, W, H):
    im = Image.open(path)
    if im.size != (W, H):
        print(f'coast: {os.path.basename(path)} is {im.size[0]}x{im.size[1]}, the map is {W}x{H}: skipped'); return None
    if im.mode == 'P':
        a = np.asarray(im)
        if a.max() <= 2: return a.astype(np.uint8)
    if im.mode == 'L':
        a = np.asarray(im)
        if a.max() <= 2: return a.astype(np.uint8)
    rgb = np.asarray(im.convert('RGB')).astype(np.int32)
    d = np.stack([((rgb - np.array(c)) ** 2).sum(-1) for c in PALETTE], -1)
    return d.argmin(-1).astype(np.uint8)


def shift(a, dy, dx, fill):
    o = np.full_like(a, fill)
    H, W = a.shape
    o[max(dy, 0):H + min(dy, 0), max(dx, 0):W + min(dx, 0)] = a[max(-dy, 0):H + min(-dy, 0), max(-dx, 0):W + min(-dx, 0)]
    return o


def components(mask):
    """8-connected components of a boolean mask: list of (ys, xs)"""
    H, W = mask.shape
    lab = np.zeros(mask.shape, np.int32)
    out = []
    ys0, xs0 = np.nonzero(mask)
    for y0, x0 in zip(ys0.tolist(), xs0.tolist()):
        if lab[y0, x0]: continue
        k = len(out) + 1; lab[y0, x0] = k; st = [(y0, x0)]; py, px = [], []
        while st:
            y, x = st.pop(); py.append(y); px.append(x)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < H and 0 <= xx < W and mask[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = k; st.append((yy, xx))
        out.append((np.array(py), np.array(px)))
    return out


def grow_labels(r, target, is_src):
    """give every pixel of target the label of the nearest source pixel (grown in from the edges, 4-connected)"""
    lab = np.where(is_src, r, 0).astype(np.int32)
    todo = target.copy()
    for _ in range(400):
        if not todo.any(): break
        got = np.zeros_like(lab)
        for dy, dx in N4:
            s = shift(lab, dy, dx, 0)
            got = np.where((got == 0) & (s > 0), s, got)
        new = todo & (got > 0)
        if not new.any(): break
        lab[new] = got[new]; todo &= ~new
    return lab


def apply_coast(out_dir, coast_path=None):
    jp = os.path.join(out_dir, 'ogard_data.json')
    mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    coast_path = coast_path or os.path.join(HERE, 'coast.png')
    if not os.path.exists(coast_path):
        print('coast: no coast.png, the coast of the provinces is kept'); return 0
    data = json.load(open(jp, encoding='utf-8'))
    if data.get('coast'):
        return 0                                          # already applied
    W, H = data['raster']['w'], data['raster']['h']
    cst = read_coast(coast_path, W, H)
    if cst is None: return 0
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W).copy()
    C = data['counties']; nc = len(C)
    LAKE, WASTE = data['raster']['lake'], data['raster']['waste']
    sky = np.zeros(65536, bool)
    for i, c in enumerate(C, 1):
        if c.get('sky'): sky[i] = True
    skym = sky[r]
    land = ((r > 0) & (r <= nc) | (r == WASTE)) & ~skym
    water = (r == 0) | (r == LAKE)
    # land that becomes water
    to_sea = land & (cst == 1); to_lake = land & (cst == 2)
    r[to_sea] = 0; r[to_lake] = LAKE
    # water that becomes land: next to land it joins the territory there; apart, it is a new island
    newland = water & (cst == 0) & ~skym
    land = ((r > 0) & (r <= nc) | (r == WASTE)) & ~skym
    isles, joined = [], 0
    near = np.zeros_like(newland)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            near |= shift(land, dy, dx, False)
    for py, px in components(newland):
        if near[py, px].any():
            continue
        if len(py) >= ISLE_MIN: isles.append((py, px))
        newland[py, px] = False                           # tiny specks stay sea
    for py, px in isles: newland[py, px] = False
    if newland.any():
        lab = grow_labels(r, newland, land & (r != WASTE))
        ok = newland & (lab > 0)
        r[ok] = lab[ok]; joined = int(ok.sum())
    # new islands: a territory each, like the land nearest to it
    cx = np.array([c.get('x', 0) for c in C], float); cy = np.array([c.get('y', 0) for c in C], float)
    landc = np.array([not c.get('sky') and not c.get('under') for c in C])
    by_culture = {}
    for c in C:
        if c.get('culture'): by_culture.setdefault(c['culture'], []).append(c['name'])
    used = {c['name'] for c in C}
    tkeys = {t['k'] for t in data['titles']}; tcol = {t['k']: t.get('c') for t in data['titles']}
    sys.path.insert(0, HERE)
    from territories import make_name
    made = []
    for n_, (py, px) in enumerate(sorted(isles, key=lambda p: (int(p[0].mean()), int(p[1].mean())))):
        my, mx = float(py.mean()), float(px.mean())
        d2 = np.where(landc, (cx - mx) ** 2 + (cy - my) ** 2, 1e18)
        src = C[int(np.argmin(d2))]
        seed = zlib.crc32(f'isle{int(mx)}_{int(my)}'.encode())
        pool = by_culture.get(src.get('culture'), []) or [src['name']]
        name = make_name(pool, used, seed) or make_name(pool * 3, used, seed + 1) or (src['name'] + ' Isle')
        used.add(name)
        key = 'c_isle_' + ''.join(ch for ch in name.lower() if ch.isalnum())[:12]
        while key in tkeys: key += 'x'
        tkeys.add(key)
        idx = len(C) + 1
        C.append({'k': key, 'name': name, 'd': src.get('d'), 'x': round(mx, 1), 'y': round(my, 1), 'area': 0, 'nprov': 1,
                  'terrain': src.get('terrain', 'plains'), 'tmix': None, 'alt': min(0.15, src.get('alt') or 0.1),
                  'culture': src.get('culture'), 'faith': src.get('faith'), 'holdings': 1, 'tribal': bool(src.get('tribal')),
                  'nb': [], 'snb': [], 'coast': 1, 'region': src.get('region'), 'isle_of': src['k']})
        data['titles'].append({'k': key, 't': 'c', 'n': name, 'p': src.get('d'), 'c': tcol.get(src['k']) or [120, 120, 120]})
        made.append(name)
        r[py, px] = 60000 + n_
    # renumber: new islands get the indices after the counties; waste and lake move after them
    n_new = len(made)
    if n_new:
        old_w, old_l = WASTE, LAKE
        r2 = r.copy()
        r2[r == old_w] = 65000; r2[r == old_l] = 65001
        for n_ in range(n_new): r2[r == 60000 + n_] = nc + 1 + n_
        WASTE, LAKE = nc + n_new + 1, nc + n_new + 2
        r2[r2 == 65000] = WASTE; r2[r2 == 65001] = LAKE
        r = r2
        data['raster']['waste'], data['raster']['lake'] = WASTE, LAKE
    data['coast'] = {'source': 'tools/coast.png (the height map of Ogard)', 'to_sea': int(to_sea.sum()), 'to_lake': int(to_lake.sum()),
                     'joined': joined, 'islands': made}
    with gzip.open(mp, 'wb', compresslevel=9) as f:
        f.write(r.astype('<u2').tobytes())
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f'coast: {int(to_sea.sum())} px of land became sea, {int(to_lake.sum())} lake, {joined} px of water became land, '
          f'{n_new} new islands ({", ".join(made)})')
    return n_new


if __name__ == '__main__':
    apply_coast(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'data'))
