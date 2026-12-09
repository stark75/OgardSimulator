#!/usr/bin/env python3
"""
Ogard Simulator - hand corrections to single territories (the author's list; by territory name).

Each entry may set: duchy (the duchy it belongs to), faith, culture, region (the region of the continent it belongs to), terrain (+ optional tmix, the shares of the
terrains in it) and ruler_of (the kingdom whose nearest duchy holds the territory at the start, so that it starts
under that realm). Runs last in the importer, after the terrain layer, so the corrections stand.

Usage: python territory_fixes.py [<data dir>]
"""
import gzip, json, math, os, sys
import numpy as np

R = {'thallorien': 'og_region_thallorien', 'rheinnor': 'og_region_rheinnor', 'thundoriel': 'og_region_thundoriel',
     'ashen': 'og_region_ashen_peaks'}
FIXES = {
    'Trevos': {'region': R['thallorien'], 'terrain': 'plains'},
    'Fenenetemple': {'region': R['rheinnor']},
    'Ferrogahorn': {'region': R['rheinnor'], 'terrain': 'mountains'},
    'Aliphio': {'region': R['rheinnor'], 'terrain': 'mountains'},
    'Eremar': {'region': R['thundoriel'], 'terrain': 'desert_mountains'},
    'Escthra': {'region': R['rheinnor'], 'terrain': 'mountains'},
    'Rothiphio': {'terrain': 'desert'},
    'Thithra': {'terrain': 'mountains'},
    'Thiraisid': {'terrain': 'desert'},
    'Galiel': {'terrain': 'desert_mountains', 'tmix': {'desert_mountains': 0.5, 'hills': 0.5}},
    'Oronar': {'terrain': 'desert'},
    **{n: {'terrain': 'wetlands'} for n in ('Thearareef', 'Paloburrow', 'Moinagechannel', 'Koreef', 'Iluithreef', 'Kiaea', 'Nacroea',
                                            'Muelleia', 'Coalle', 'Muealalle', 'Nora', 'Coaaea', 'Iluiea', 'Aeuinimor')},
    'Calopur': {'terrain': 'oasis'},
    'Alolar': {'terrain': 'oasis'},
    'Erelos': {'region': R['thallorien'], 'terrain': 'plains', 'duchy': 'd_escuan', 'faith': 'og_lunar_way', 'culture': 'og_tiluani'},
    'Galaspire': {'region': R['ashen'], 'ruler_of': 'k_myndor'},
    'Taphid': {'region': R['ashen'], 'ruler_of': 'k_myndor'},
}


# pieces of a territory that belong to its neighbour: (from, to, rule over the pixels of "from")
PIXEL_MOVES = [
    ('Erelos', 'Escmple', lambda x, y: y >= 912),        # the thin diagonal strip along the ridge
]

# the Trevhapur strip, cut along the border the author drew (tools/pixel_cuts.json: from, to, pixels)
def _load_cuts():
    import json as _j
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pixel_cuts.json')
    if not os.path.exists(f): return
    for cut in _j.load(open(f, encoding='utf-8')):
        S = frozenset((x, y) for x, y in cut['px'])
        PIXEL_MOVES.append((cut['from'], cut['to'], lambda x, y, S=S: (x, y) in S))
_load_cuts()


def apply_pixel_moves(out_dir):
    """moves pieces of land between territories (before rivers and terrain, so their fields follow)"""
    jp = os.path.join(out_dir, 'ogard_data.json'); mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    data = json.load(open(jp, encoding='utf-8'))
    if data.get('pixel_moves'): return 0
    W, H = data['raster']['w'], data['raster']['h']
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W).copy()
    C = data['counties']; num = {c['name']: i for i, c in enumerate(C, 1)}
    scale = data['raster'].get('crop', [0, 0, 1])[2] or 1
    done = []; touched = set()
    for a, b, rule in PIXEL_MOVES:
        if a not in num or b not in num: print(f'pixel moves: {a} / {b} not found'); continue
        ia, ib = num[a], num[b]
        ys, xs = np.nonzero(r == ia)
        sel = np.array([rule(x, y) for x, y in zip(xs.tolist(), ys.tolist())], bool)
        r[ys[sel], xs[sel]] = ib; touched |= {ia, ib}; done.append(f'{a}->{b}:{int(sel.sum())}px')
    land = np.zeros(65536, bool)
    for i, c in enumerate(C, 1):
        if not c.get('sky') and not c.get('under'): land[i] = True
    for i in touched:
        ys, xs = np.nonzero(r == i)
        c = C[i - 1]
        c['x'] = round(float(xs.mean()), 1); c['y'] = round(float(ys.mean()), 1); c['area'] = int(len(xs) / (scale * scale))
        y0, y1, x0, x1 = max(0, ys.min() - 2), min(H, ys.max() + 3), max(0, xs.min() - 2), min(W, xs.max() + 3)
        win = r[y0:y1, x0:x1]; nb = set(); coast = False
        for dy, dx in ((0, 1), (1, 0)):
            u = win[: win.shape[0] - dy, : win.shape[1] - dx]; v = win[dy:, dx:]
            m = (u != v) & ((u == i) | (v == i))
            for p, q in zip(u[m].tolist(), v[m].tolist()):
                o = q if p == i else p
                if o == 0: coast = True
                elif land[o]: nb.add(o)
        c['nb'] = sorted(set(x for x in c.get('nb', []) if not land[x]) | nb)
        c['coast'] = 1 if (coast or c.get('snb')) else 0
    for i in touched:                                            # the neighbours' lists follow
        for j in C[i - 1]['nb']:
            if land[j] and i not in C[j - 1]['nb']: C[j - 1]['nb'] = sorted(set(C[j - 1]['nb']) | {i})
    for j, c in enumerate(C, 1):
        if j in touched or not land[j]: continue
        gone = [i for i in touched if i in c['nb'] and j not in C[i - 1]['nb']]
        if gone: c['nb'] = [x for x in c['nb'] if x not in gone]
    data['pixel_moves'] = done
    with gzip.open(mp, 'wb', compresslevel=9) as f: f.write(r.astype('<u2').tobytes())
    with open(jp, 'w', encoding='utf-8') as f: json.dump(data, f, ensure_ascii=False, indent=1)
    print('pixel moves: ' + ', '.join(done))
    return len(done)


def apply_territory_fixes(out_dir):
    jp = os.path.join(out_dir, 'ogard_data.json')
    data = json.load(open(jp, encoding='utf-8'))
    C = data['counties']; T = {t['k']: t for t in data['titles']}
    by = {}
    for c in C: by.setdefault(c['name'], []).append(c)
    changed = []
    for name, fx in FIXES.items():
        cs = by.get(name, [])
        if len(cs) != 1: print(f'territory fixes: "{name}" matched {len(cs)} territories, skipped'); continue
        c = cs[0]
        if 'region' in fx: c['region'] = fx['region']
        if 'terrain' in fx:
            c['terrain'] = fx['terrain']; c['tmix'] = fx.get('tmix')
        if 'duchy' in fx and fx['duchy'] in T:
            c['d'] = fx['duchy']; T[c['k']]['p'] = fx['duchy']
        if 'faith' in fx: c['faith'] = fx['faith']
        if 'culture' in fx: c['culture'] = fx['culture']
        if 'ruler_of' in fx:
            kingdom = fx['ruler_of']
            duchies = [t for t in data['titles'] if t['t'] == 'd' and t.get('p') == kingdom]
            cx = {x['k']: x for x in C}
            best, bd = None, 1e18
            for dk in duchies:
                for k in (x['k'] for x in C if x.get('d') == dk['k'] and x is not c):
                    o = cx[k]; dd = math.hypot(o['x'] - c['x'], o['y'] - c['y'])
                    if dd < bd: bd, best = dd, dk['k']
            if best:
                c['d'] = best; t = T[c['k']]; t['p'] = best; t.pop('h', None)
        changed.append(name)
    # the Ashen Peaks have no green lands (Lore Bible: blackened ridges, corrupted valleys, dead forests): dead forests are
    # ridged hills, every other green or wet land is dry land
    dead = {'forest': 'hills', 'jungle': 'hills', 'taiga': 'hills'}
    green = {'plains', 'farmlands', 'floodplains', 'steppe', 'wetlands', 'oasis'}
    n_ash = 0
    for c in C:
        if c.get('region') != R['ashen'] or c.get('under') or c.get('sky') or c['terrain'] in ('deep', 'reef', 'kelp'): continue
        def conv(t): return dead.get(t, 'drylands' if t in green else t)
        if conv(c['terrain']) == c['terrain'] and not (c.get('tmix') and any(conv(t) != t for t in c['tmix'])): continue
        if c.get('tmix'):
            m = {}
            for t, v in c['tmix'].items(): m[conv(t)] = round(m.get(conv(t), 0) + v, 3)
            srt = dict(sorted(m.items(), key=lambda x: (-x[1], x[0])))
            c['tmix'] = srt if len(m) > 1 else None
            c['terrain'] = next(iter(srt))
        else:
            c['terrain'] = conv(c['terrain'])
        n_ash += 1
    data['territory_fixes'] = changed
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f'territory fixes: {len(changed)} territories corrected, {n_ash} Ashen Peaks territories without green')
    return len(changed)


if __name__ == '__main__':
    apply_territory_fixes(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data'))
