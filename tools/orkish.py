#!/usr/bin/env python3
"""
Ogard Simulator - rebuild of the territories of the Orkish Territory (the south-eastern peninsula of Fhuartyr).

The territories there came out of the CK3 provinces as thin, tangled pieces around the lakes and the mountain
spine. Here the same territories (same keys, names, titles and counts) are redrawn as clean, compact cells:
a cost-weighted Voronoi over the land of the nation, relaxed a few times so that the cells are of similar size.
Crossing a river, a mountain crest or a change of terrain costs extra, so the borders settle along them;
lakes are never crossed.

Usage: python orkish.py [<data dir>]   (the importer runs it after lore_map.py; needs numpy and Pillow)
"""
import gzip, heapq, json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
NATION = 'orkish'
RIVER_COST, RIDGE_COST, TERRAIN_COST = 7.0, 9.0, 2.5
ITER = 14
GROUP = {'plains': 1, 'farmlands': 1, 'floodplains': 1, 'steppe': 1, 'drylands': 1, 'desert': 1, 'oasis': 1,
         'forest': 2, 'jungle': 2, 'taiga': 2, 'hills': 3, 'mountains': 3, 'desert_mountains': 3, 'wetlands': 4}
TERR = ['', 'plains', 'farmlands', 'floodplains', 'hills', 'mountains', 'forest', 'jungle', 'taiga', 'wetlands', 'steppe',
        'drylands', 'desert', 'desert_mountains', 'oasis']


def layer(name, W, H):
    p = os.path.join(HERE, name)
    if not os.path.exists(p): return None
    im = Image.open(p)
    if im.size != (W, H): return None
    a = np.asarray(im)
    return a[..., 0] if a.ndim == 3 else a


def dijkstra(seeds, w0, mask, cost):
    """multi-source shortest paths over the 4-connected pixels of mask; returns the label (index+1) of every pixel"""
    H, W = mask.shape
    dist = np.full((H, W), np.inf); lab = np.zeros((H, W), np.int32)
    hp = []
    for k, (sy, sx) in enumerate(seeds):
        dist[sy, sx] = w0[k]; lab[sy, sx] = k + 1; hp.append((w0[k], sy, sx, k + 1))
    heapq.heapify(hp)
    while hp:
        d, y, x, k = heapq.heappop(hp)
        if d > dist[y, x]: continue
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < H and 0 <= xx < W and mask[yy, xx]:
                nd = d + cost[yy, xx] + (cost[y, x] if False else 0)
                if nd < dist[yy, xx]:
                    dist[yy, xx] = nd; lab[yy, xx] = k
                    heapq.heappush(hp, (nd, yy, xx, k))
    return lab


def apply_orkish(out_dir):
    jp = os.path.join(out_dir, 'ogard_data.json')
    data = json.load(open(jp, encoding='utf-8'))
    if data.get('orkish_rebuilt'): return 0
    lore = json.load(open(os.path.join(out_dir, 'ogard_lore.json'), encoding='utf-8'))['map']
    W, H = data['raster']['w'], data['raster']['h']
    mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W).copy()
    C = data['counties']
    ids = [i for i, c in enumerate(C, 1) if lore.get(c['k']) == NATION and not c.get('sky') and not c.get('under')]
    if len(ids) < 3: return 0
    reg = np.isin(r, ids)
    ys, xs = np.nonzero(reg)
    y0, y1, x0, x1 = max(0, ys.min() - 3), min(H, ys.max() + 4), max(0, xs.min() - 3), min(W, xs.max() + 4)
    mask = reg[y0:y1, x0:x1]
    h, w = mask.shape
    riv, rid, ter = layer('rivers.png', W, H), layer('ridges.png', W, H), layer('terrain.png', W, H)
    cost = np.ones((h, w))
    if riv is not None: cost += RIVER_COST * ((riv[y0:y1, x0:x1] >= 2) & (riv[y0:y1, x0:x1] <= 3))
    if rid is not None: cost += RIDGE_COST * (rid[y0:y1, x0:x1] > 0)
    if ter is not None:
        lut = np.zeros(256, np.uint8)
        for i, n in enumerate(TERR):
            if n: lut[i] = GROUP[n]
        g = lut[ter[y0:y1, x0:x1]]
        ch = np.zeros((h, w), bool)
        ch[:, 1:] |= (g[:, 1:] != g[:, :-1]) & (g[:, 1:] > 0) & (g[:, :-1] > 0)
        ch[1:, :] |= (g[1:, :] != g[:-1, :]) & (g[1:, :] > 0) & (g[:-1, :] > 0)
        cost += TERRAIN_COST * ch
    n = len(ids)
    land_y, land_x = np.nonzero(mask)
    def snap(px, py):
        k = np.argmin((land_x - px) ** 2 + (land_y - py) ** 2)
        return int(land_y[k]), int(land_x[k])
    orig = [snap(C[i - 1]['x'] - x0, C[i - 1]['y'] - y0) for i in ids]
    seeds = list(orig); wt = np.zeros(n)
    total = int(mask.sum()); target = total / n
    for it in range(ITER):
        lab = dijkstra(seeds, wt, mask, cost)
        area = np.bincount(lab[mask], minlength=n + 1)[1:].astype(float)
        if it == ITER - 1: break
        wt += 5.0 * (area - target) / target
        wt -= wt.min()
        ns = []
        for k in range(n):
            m = lab == k + 1
            if not m.any(): ns.append(seeds[k]); continue
            cy, cx = np.nonzero(m)
            py, px = 0.5 * cy.mean() + 0.5 * seeds[k][0], 0.5 * cx.mean() + 0.5 * seeds[k][1]
            sy, sx = snap(px, py)
            # a territory stays close to where it was: its duchy keeps its shape
            if np.hypot(sy - orig[k][0], sx - orig[k][1]) > 28: sy, sx = orig[k]
            ns.append((sy, sx))
        seeds = ns
    # every region pixel gets an owner (islands the search could not reach go to the nearest seed)
    miss = mask & (lab == 0)
    if miss.any():
        my, mx = np.nonzero(miss)
        sy = np.array([s[0] for s in seeds]); sx = np.array([s[1] for s in seeds])
        lab[my, mx] = np.argmin((my[:, None] - sy[None]) ** 2 + (mx[:, None] - sx[None]) ** 2, 1) + 1
    sub = r[y0:y1, x0:x1]
    new = np.array(ids)[np.maximum(lab, 1) - 1]
    sub[mask] = new[mask]
    # neighbours, coasts, centres and areas of the redrawn territories and of the territories around them
    scale = data['raster'].get('crop', [0, 0, 1])[2] or 1
    landt = np.zeros(65536, bool)
    for i, c in enumerate(C, 1):
        if not c.get('sky') and not c.get('under'): landt[i] = True
    Y0, Y1, X0, X1 = max(0, y0 - 2), min(H, y1 + 2), max(0, x0 - 2), min(W, x1 + 2)
    win = r[Y0:Y1, X0:X1]
    nbs = {}; coast = set()
    for dy, dx in ((0, 1), (1, 0)):
        a = win[: win.shape[0] - dy, : win.shape[1] - dx]; b = win[dy:, dx:]
        m = a != b
        pa, pb = a[m], b[m]
        ll = landt[pa] & landt[pb]
        for u, v in set(zip(pa[ll].tolist(), pb[ll].tolist())):
            nbs.setdefault(u, set()).add(v); nbs.setdefault(v, set()).add(u)
        for A_, B_ in ((pa, pb), (pb, pa)):
            s = landt[A_] & (B_ == 0)
            coast.update(np.unique(A_[s]).tolist())
    idset = set(ids)
    for i in ids:
        c = C[i - 1]
        old = [x for x in c.get('nb', []) if not landt[x]]                  # underwater / sky neighbours stay
        c['nb'] = sorted(set(old) | nbs.get(i, set()))
        c['snb'] = [x for x in c.get('snb', []) if x not in nbs.get(i, set())]
        c['coast'] = 1 if (i in coast or c['snb']) else 0
        yy, xx = np.nonzero(r == i) if False else np.nonzero(sub == i)
        if len(yy):
            c['x'] = round(float(xx.mean() + x0), 1); c['y'] = round(float(yy.mean() + y0), 1)
            c['area'] = int(len(yy) / (scale * scale))
    outer = set()
    for i in ids: outer |= nbs.get(i, set())
    for j in outer - idset:
        c = C[j - 1]; cur = set(c.get('nb', []))
        cur = {x for x in cur if x not in idset} | (nbs.get(j, set()) & idset)
        c['nb'] = sorted(cur)
    data['orkish_rebuilt'] = {'territories': n, 'px': total}
    with gzip.open(mp, 'wb', compresslevel=9) as f:
        f.write(r.astype('<u2').tobytes())
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    sizes = np.bincount(sub[mask].astype(np.int64), minlength=1)
    s2 = [int((sub == i).sum()) for i in ids]
    print(f'orkish: {n} territories redrawn over {total} px (size {min(s2)}–{max(s2)} px, mean {total // n})')
    return n


if __name__ == '__main__':
    apply_orkish(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'data'))
