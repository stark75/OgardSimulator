#!/usr/bin/env python3
"""
Ogard Simulator - rivers (simulator-only, applied by the importer; idempotent).

Usage: python rivers.py [<data dir with ogard_data.json and ogard_map.bin.gz>]

The rivers are a picture: tools/rivers.png, the size of the simulator map (the same pixels as the territories),
one value per pixel, so they can be painted in any image editor:
  0 (transparent)   no river
  1 (light blue)    stream
  2 (blue)          river
  3 (dark blue)     great river
  4 (navy)          sea as drawn: where the drawing has sea and the simulator map still has land, at a mouth or
                    a delta (the map shows the sea there; the land and its territory stay)
The rivers drawn on the maps of Ogard come with every channel of their deltas; the streams were derived from the
height map; the floating islands have streams of their own that fall off their edges. Paint, erase or recolour pixels with these colours: the next import picks it up. (A picture saved in
full colour also works: each pixel is read as the nearest of the four colours.)

What it writes into ogard_data.json:
  data['rivers']        the river pixels, for the map: {"rle": [skip, length, value, ...]} over the map row by row
  county['river']       0-3, the largest river through or along the county (river valleys feed more and trade more)
  county['rx']          neighbours across a river of value 2 or 3 (a crossing slows armies and makes a natural border)
"""
import gzip, json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PALETTE = [(0, 0, 0), (150, 200, 240), (70, 140, 220), (25, 80, 170), (20, 30, 60)]


def read_layer(path, W, H):
    im = Image.open(path)
    if im.size != (W, H):
        print(f'rivers: {os.path.basename(path)} is {im.size[0]}x{im.size[1]}, the map is {W}x{H}: skipped'); return None
    if im.mode == 'P':
        a = np.asarray(im).astype(np.int16)
        if a.max() <= 4: return a.astype(np.uint8)
        im = im.convert('RGBA')
    if im.mode in ('L', 'I'):
        a = np.asarray(im)
        return np.clip(a, 0, 4).astype(np.uint8) if a.max() <= 4 else None
    rgba = np.asarray(im.convert('RGBA')).astype(np.int32)
    rgb, alpha = rgba[..., :3], rgba[..., 3]
    d = np.stack([((rgb - np.array(c)) ** 2).sum(-1) for c in PALETTE], -1)
    out = d.argmin(-1).astype(np.uint8)
    out[alpha < 128] = 0
    return out


def apply_rivers(out_dir, rivers_path=None):
    jp = os.path.join(out_dir, 'ogard_data.json')
    mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    rivers_path = rivers_path or os.path.join(HERE, 'rivers.png')
    if not os.path.exists(rivers_path):
        print('rivers: no rivers.png, skipped'); return
    data = json.load(open(jp, encoding='utf-8'))
    W, H = data['raster']['w'], data['raster']['h']
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W)
    NC = len(data['counties'])
    layer = read_layer(rivers_path, W, H)
    if layer is None: return
    under = np.zeros(65536, bool)
    for i, c in enumerate(data['counties']):
        if c.get('under'): under[i + 1] = True            # the floating islands have rivers too (they fall off the edge)
    land = (r > 0) & (r <= NC) & ~under[r]
    layer = np.where(land, layer, 0).astype(np.uint8)
    shown = layer                                        # what the map draws (rivers and the sea as drawn)
    layer = np.where(layer <= 3, layer, 0).astype(np.uint8)   # what flows

    def sh(a, dy, dx):
        o = np.zeros_like(a)
        ys = slice(max(dy, 0), H + min(dy, 0)); yd = slice(max(-dy, 0), H + min(-dy, 0))
        xs = slice(max(dx, 0), W + min(dx, 0)); xd = slice(max(-dx, 0), W + min(-dx, 0))
        o[yd, xd] = a[ys, xs]
        return o
    near = layer.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            near = np.maximum(near, sh(layer, dy, dx))
    river = np.zeros(NC + 2, np.int32)
    ids = r[near > 0]; ws = near[near > 0]
    sel = (ids > 0) & (ids <= NC)
    np.maximum.at(river, ids[sel], ws[sel])
    cnt = np.bincount(ids[sel], minlength=NC + 2)

    shared, wet, wmax = {}, {}, {}
    for dy, dx in ((0, 1), (1, 0)):
        a = r[:H - dy, :W - dx]; b = r[dy:, dx:]
        nr = np.maximum(near[:H - dy, :W - dx], near[dy:, dx:])
        nr = np.where(nr >= 2, nr, 0)                    # streams are crossed on foot: only rivers make river borders
        m = (a != b) & (a > 0) & (b > 0) & (a <= NC) & (b <= NC)
        lo = np.minimum(a[m], b[m]).astype(np.int64); hi = np.maximum(a[m], b[m]).astype(np.int64)
        key = lo * 65536 + hi
        k1, c1 = np.unique(key, return_counts=True)
        for k, c in zip(k1.tolist(), c1.tolist()): shared[k] = shared.get(k, 0) + c
        wm = nr[m] > 0
        k2, c2 = np.unique(key[wm], return_counts=True)
        for k, c in zip(k2.tolist(), c2.tolist()): wet[k] = wet.get(k, 0) + c
        if wm.any():
            kk = key[wm]; vv = nr[m][wm]
            order = np.lexsort((vv, kk)); kk = kk[order]; vv = vv[order]
            last = np.r_[kk[1:] != kk[:-1], True]
            for k, v in zip(kk[last].tolist(), vv[last].tolist()): wmax[k] = max(wmax.get(k, 0), int(v))
    rx = {}
    for k, s in shared.items():
        wv = wet.get(k, 0)
        if wv >= 3 and wv >= 0.35 * s:
            a, b = k // 65536, k % 65536
            rx.setdefault(a, {})[b] = wmax.get(k, 2); rx.setdefault(b, {})[a] = wmax.get(k, 2)

    n_r = n_x = 0
    for i, c in enumerate(data['counties']):
        ci = i + 1
        c.pop('river', None); c.pop('rx', None)
        v = int(river[ci]) if cnt[ci] >= 4 else 0
        if v and not under[ci]: c['river'] = v; n_r += 1
        if ci in rx:
            nbs = set(c.get('nb', []))
            c['rx'] = sorted(j for j in rx[ci] if j in nbs)
            if not c['rx']: del c['rx']
            else: n_x += len(c['rx'])
    # the pixels, run-length coded: skip from the end of the last run, length, value
    flat = shown.ravel()
    nz = np.flatnonzero(flat)
    rle = []
    if len(nz):
        brk = np.r_[0, np.flatnonzero((np.diff(nz) != 1) | (flat[nz][1:] != flat[nz][:-1])) + 1, len(nz)]
        end = 0
        for a, b in zip(brk[:-1], brk[1:]):
            st = int(nz[a]); rle += [st - end, int(b - a), int(flat[st])]; end = st + int(b - a)
    data['rivers'] = {'rle': rle}
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f'rivers: {int((layer > 0).sum())} river pixels, {int((shown == 4).sum())} of sea as drawn '
          f'({", ".join(f"{int((layer == v).sum())} {n}" for v, n in ((3, "great river"), (2, "river"), (1, "stream")))}), '
          f'{n_r} river counties, {n_x // 2} river borders')


if __name__ == '__main__':
    apply_rivers(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'data'))
