#!/usr/bin/env python3
"""
Ogard Simulator - the terrain of every territory (simulator-only, applied by the importer; idempotent).

Usage: python terrain.py [<data dir with ogard_data.json and ogard_map.bin.gz>]

The terrain is a picture: tools/terrain.png, the size of the simulator map, one value per pixel. It was made from the
drawing of Ogard (woods and drawn mountains), the height map (relief) and the Lore Bible (what each region can be:
oases only by the waters of Eshkabar, swamps in Albrynmire but not on its west coast, Albrynburg or Nacreia, frozen
forests and tundra in Fhuartyr, dead lands in the Ashen Peaks, jungle on Dragon's Tear, grassland in Rheinnor,
farmed lowlands in Thundoriel and Thallorien). It can be painted in any image editor, with these values/colours:
"""
import gzip, json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
TERR = ['', 'plains', 'farmlands', 'floodplains', 'hills', 'mountains', 'forest', 'jungle', 'taiga', 'wetlands', 'steppe',
        'drylands', 'desert', 'desert_mountains', 'oasis']
PAL = [(40, 52, 66), (205, 195, 130), (220, 205, 110), (160, 200, 110), (170, 140, 90), (120, 110, 105), (60, 110, 50),
       (30, 120, 60), (80, 110, 90), (90, 120, 100), (190, 185, 140), (200, 160, 100), (235, 215, 160), (170, 120, 90),
       (70, 190, 170)]
__doc__ += ''.join(f'  {i:2d} {TERR[i]:17s} {PAL[i]}\n' for i in range(1, len(TERR)))


def read_layer(path, W, H):
    im = Image.open(path)
    if im.size != (W, H):
        print(f'terrain: {os.path.basename(path)} is {im.size[0]}x{im.size[1]}, the map is {W}x{H}: skipped'); return None
    if im.mode in ('P', 'L'):
        a = np.asarray(im)
        if a.max() < len(TERR): return a.astype(np.uint8)
    rgb = np.asarray(im.convert('RGB')).astype(np.int32)
    d = np.stack([((rgb - np.array(c)) ** 2).sum(-1) for c in PAL], -1)
    return d.argmin(-1).astype(np.uint8)


def apply_terrain(out_dir, path=None):
    jp = os.path.join(out_dir, 'ogard_data.json')
    mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    path = path or os.path.join(HERE, 'terrain.png')
    if not os.path.exists(path):
        print('terrain: no terrain.png, the terrain of the provinces is kept'); return
    data = json.load(open(jp, encoding='utf-8'))
    W, H = data['raster']['w'], data['raster']['h']
    t = read_layer(path, W, H)
    if t is None: return
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W)
    C = data['counties']; nc = len(C)
    sel = (r > 0) & (r <= nc) & (t > 0)
    key = r[sel].astype(np.int64) * 16 + t[sel]
    k, n = np.unique(key, return_counts=True)
    mix = {}
    for kk, nn in zip(k.tolist(), n.tolist()):
        mix.setdefault(kk // 16, {})[TERR[kk % 16]] = nn
    changed = 0
    for i, c in enumerate(C, 1):
        if c.get('under') or i not in mix: continue
        m = mix[i]; tot = sum(m.values())
        tm = {a: round(b / tot, 3) for a, b in sorted(m.items(), key=lambda x: (-x[1], x[0])) if b / tot >= 0.05}
        s = sum(tm.values()) or 1
        tm = {a: round(b / s, 3) for a, b in tm.items()}
        top = next(iter(tm))
        if c.get('terrain') != top: changed += 1
        c['terrain'] = top
        c['tmix'] = tm if len(tm) > 1 else None
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    from collections import Counter
    cnt = Counter(c['terrain'] for c in C if not c.get('under'))
    print(f'terrain: {changed} territories changed; ' + ', '.join(f'{v} {k}' for k, v in cnt.most_common()))


if __name__ == '__main__':
    apply_terrain(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'data'))
