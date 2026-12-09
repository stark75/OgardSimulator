#!/usr/bin/env python3
"""
Ogard Simulator - the map of the nations at the end of the Age of Reckoning (5001 AGT).

Every territory belongs to the nation whose borders hold it (world_borders.png, the borders of the Lore Bible's
map at the start of the Age of Now; the territories were cut to fit them by territories.py). Ogardya does not
exist yet in 5001: its lands belong to the Rendal Empire. The underwater lands along the coasts of the
amphibious nations (Korallea, Silmor, Nacreia, Atlantis) are theirs too.

Usage:
    python lore_map.py [<data-dir>]

Writes <data-dir>/ogard_lore.json ({territory key: nation key}). Needs numpy and Pillow. The importer runs it.
"""
import sys, os, json, gzip
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from territories import load_borders, nation_raster

AT_5001 = {'ogardya': 'rendal'}          # nations of today that do not exist yet in 5001
AMPHI = ('korallea', 'silmor', 'nacreia', 'atlantis')
# territories whose owner at the end of the age is set by hand (the author's corrections; by territory name)
OVERRIDES = {
    'Ithath': 'bluttadya', 'Galaspire': 'bluttadya', 'Taphid': 'bluttadya', 'Ingyss': 'odeppo', 'Erelos': 'grianua', 'Solaispire': 'odeppo', 'Zeyss': 'broken_kingdom', 'Moinopool': 'silmor',
    'Reedofen': 'mistmarsh', 'Mirechannel': 'mistmarsh', 'Murkadwood': 'mistmarsh', 'Bogechannel': 'mistmarsh',
    'Bogehollow': 'mirefang', 'Blakaburrow': 'mirefang',
    'Ithdor': 'nyrin', 'Talerreth': 'nyrin',
    'Oronar': 'alarid', 'Yngyss': 'open_west', 'Scaucrypt': 'liomnart',
}


def write_lore_map(data_dir):
    data = json.load(open(os.path.join(data_dir, 'ogard_data.json'), encoding='utf-8'))
    C = data['counties']; NC = len(C)
    W, H = data['raster']['w'], data['raster']['h']
    crop = data['raster'].get('crop')
    if not crop:
        print('lore map: the data has no territories cut to the borders; run the importer first'); return None
    r = np.frombuffer(gzip.open(os.path.join(data_dir, 'ogard_map.bin.gz')).read(), dtype='<u2').reshape(H, W)
    img, meta = load_borders(); names = meta['names']
    N = nation_raster(H, W, crop[0], crop[1], crop[2], img, meta)
    owner = {}
    flat_r = r.ravel(); flat_n = N.ravel()
    sel = (flat_r >= 1) & (flat_r <= NC) & (flat_n > 0)
    pairs = flat_r[sel].astype(np.int64) * 256 + flat_n[sel]
    u, cnt = np.unique(pairs, return_counts=True)
    best = {}
    for p, n in zip(u.tolist(), cnt.tolist()):
        t, v = divmod(p, 256)
        if n > best.get(t, (0, 0))[0]:
            best[t] = (n, v)
    for t, (n, v) in best.items():
        c = C[t - 1]
        if c.get('sky') or c.get('under'):
            continue
        nat = names[v - 1]
        owner[t] = AT_5001.get(nat, nat)
    byname = {}
    for i, c in enumerate(C, 1):
        byname.setdefault(c['name'], []).append(i)
    for nm, nat in OVERRIDES.items():
        ids = [i for i in byname.get(nm, []) if not C[i - 1].get('under')]
        if len(ids) != 1:
            print('lore map: WARNING territory %r found %d times; override to %s not applied' % (nm, len(ids), nat)); continue
        owner[ids[0]] = nat
    # the seas of the amphibious nations: the underwater lands along their coasts
    for i in range(1, NC + 1):
        c = C[i - 1]
        if not c.get('under'):
            continue
        coast = [owner.get(j) for j in c['nb'] if owner.get(j) in AMPHI]
        if coast:
            owner[i] = max(sorted(set(coast)), key=coast.count)
    out = {C[i - 1]['k']: nat for i, nat in sorted(owner.items())}
    with open(os.path.join(data_dir, 'ogard_lore.json'), 'w', encoding='utf-8') as fo:
        json.dump({'source': 'world_borders.png', 'year': 5001, 'map': out}, fo, ensure_ascii=False, indent=0)
    from collections import Counter
    print('lore map: %d territories in %d nations' % (len(out), len(set(out.values()))))
    return out


if __name__ == '__main__':
    write_lore_map(sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'data'))
