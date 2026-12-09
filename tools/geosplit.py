#!/usr/bin/env python3
"""
Ogard Simulator - territories that follow the land (simulator-only, applied by the importer after the territories
are cut to the borders of the world, before the seas and the map of the nations).

Usage: python geosplit.py [<data dir>]

What marks the land:
  rivers         tools/rivers.png, values 2 and 3 (streams do not part lands)
  mountain crests tools/ridges.png (white lines; drawn from the height map, can be painted)
  terrain        tools/terrain.png (woods, open land, high land, swamp)

What it does:
  1. a bit of a territory left on the other side of a river or a crest joins the territory on that side
  2. a territory that a river or a crest cuts in two large halves becomes two territories
  3. a territory half woods and half open land (or high and low land, or swamp and dry land) becomes two
  Splits are made from the most marked down, and never more than MAX_GROWTH more territories (the simulation
  slows down with every territory).
"""
import gzip, json, os, sys, zlib
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MAX_GROWTH = 0.15
PROTECT = {'c_ithath'}              # territories whose shape was fixed by hand: their pixels are never moved or taken
N4 = ((0, 1), (0, -1), (1, 0), (-1, 0))
GROUP = {'plains': 1, 'farmlands': 1, 'floodplains': 1, 'steppe': 1, 'drylands': 1, 'desert': 1, 'oasis': 1,
         'forest': 2, 'jungle': 2, 'taiga': 2, 'hills': 3, 'mountains': 3, 'desert_mountains': 3, 'wetlands': 4}
TERR = ['', 'plains', 'farmlands', 'floodplains', 'hills', 'mountains', 'forest', 'jungle', 'taiga', 'wetlands', 'steppe',
        'drylands', 'desert', 'desert_mountains', 'oasis']


def comps4(mask_local):
    """4-connected components of a small boolean array: list of index arrays (y, x), largest first"""
    H, W = mask_local.shape
    lab = np.zeros(mask_local.shape, np.int32); out = []
    ys0, xs0 = np.nonzero(mask_local)
    for y0, x0 in zip(ys0.tolist(), xs0.tolist()):
        if lab[y0, x0]: continue
        k = len(out) + 1; lab[y0, x0] = k; st = [(y0, x0)]; py, px = [], []
        while st:
            y, x = st.pop(); py.append(y); px.append(x)
            for dy, dx in N4:
                yy, xx = y + dy, x + dx
                if 0 <= yy < H and 0 <= xx < W and mask_local[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = k; st.append((yy, xx))
        out.append((np.array(py), np.array(px)))
    out.sort(key=lambda c: -len(c[0]))
    return out, lab


def boxmean(m, k):
    """mean of a boolean array over a (2k+1) square window"""
    a = np.pad(m.astype(np.float32), k + 1)
    c = a.cumsum(0).cumsum(1)
    n = 2 * k + 1
    s = c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]
    return s[:m.shape[0], :m.shape[1]] / (n * n)


def erode(m, k):
    for _ in range(k):
        e = m.copy()
        e[1:] &= m[:-1]; e[:-1] &= m[1:]; e[:, 1:] &= m[:, :-1]; e[:, :-1] &= m[:, 1:]
        e[0] = e[-1] = False; e[:, 0] = e[:, -1] = False
        m = e
    return m


def solid(m, n):
    """a part worth a territory of its own: big and not a thin strip"""
    a = int(m.sum())
    return a >= n and erode(m, 3).sum() >= 0.3 * a


def layer(path, W, H, conv=None):
    if not os.path.exists(path): return None
    im = Image.open(path)
    if im.size != (W, H): return None
    a = np.asarray(im)
    if a.ndim == 3: a = a[..., 0]
    return conv(a) if conv else a


def apply_geosplit(out_dir):
    jp = os.path.join(out_dir, 'ogard_data.json')
    mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    data = json.load(open(jp, encoding='utf-8'))
    if data.get('geosplit'): return 0
    W, H = data['raster']['w'], data['raster']['h']
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W).copy()
    C = data['counties']; nc = len(C)
    WASTE, LAKE = data['raster']['waste'], data['raster']['lake']
    riv = layer(os.path.join(HERE, 'rivers.png'), W, H)
    rid = layer(os.path.join(HERE, 'ridges.png'), W, H)
    ter = layer(os.path.join(HERE, 'terrain.png'), W, H)
    if riv is None and rid is None and ter is None:
        print('geosplit: no rivers, ridges or terrain layers'); return 0
    barrier = np.zeros((H, W), bool)
    if riv is not None: barrier |= (riv >= 2) & (riv <= 3)
    if rid is not None: barrier |= rid > 0
    grp = None
    if ter is not None:
        lut = np.zeros(256, np.uint8)
        for i, n in enumerate(TERR):
            if n: lut[i] = GROUP[n]
        grp = lut[ter]
    special = np.zeros(nc + 3, bool)
    for i, c in enumerate(C, 1):
        if c.get('sky') or c.get('under'): special[i] = True
    # the line of a river or a crest is the border itself: its pixels go to the nearest land on either side
    landm = (r > 0) & (r <= nc) & ~special[np.minimum(r, nc + 2)]
    lab = np.where(landm & ~barrier, r, 0).astype(np.int32)
    todo = landm & barrier
    for _ in range(12):
        if not todo.any(): break
        got = np.zeros_like(lab)
        for dy, dx in N4:
            sh = np.zeros_like(lab)
            sh[max(dy, 0):H + min(dy, 0), max(dx, 0):W + min(dx, 0)] = lab[max(-dy, 0):H + min(-dy, 0), max(-dx, 0):W + min(-dx, 0)]
            got = np.where((got == 0) & (sh > 0), sh, got)
        new = todo & (got > 0)
        if not new.any(): break
        lab[new] = got[new]; todo &= ~new
    pid = {i for i, c in enumerate(C, 1) if c['k'] in PROTECT}
    prot = np.isin(r, list(pid)) if pid else np.zeros((H, W), bool)
    onbar = landm & barrier & (lab > 0) & ~prot
    onbar &= ~np.isin(lab, list(pid)) if pid else onbar
    r[onbar] = lab[onbar]
    # bounding boxes of every territory
    ids = r.ravel()
    order = np.argsort(ids, kind='stable'); sid = ids[order]
    starts = np.searchsorted(sid, np.arange(nc + 2))
    ys_all, xs_all = np.divmod(order, W)
    moved = 0; cands = []
    for i in range(1, nc + 1):
        if special[i] or i in pid: continue
        a, b = starts[i], starts[i + 1]
        if b - a < 40: continue
        yy, xx = ys_all[a:b], xs_all[a:b]
        y0, y1, x0, x1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
        sub = r[y0:y1, x0:x1] == i
        bar = barrier[y0:y1, x0:x1]
        parts, lab = comps4(sub & ~bar)
        n = int(sub.sum())
        if len(parts) >= 2:
            small = max(30, int(0.25 * n)); big = max(70, int(0.25 * n))
            for py, px in parts[1:]:
                sz = len(py)
                if sz < small:
                    # a bit on the other side: to the neighbour it touches most, not across the mark
                    cnt = {}
                    for dy, dx in N4:
                        qy, qx = py + dy + y0, px + dx + x0
                        ok = (qy >= 0) & (qy < H) & (qx >= 0) & (qx < W)
                        qy, qx = qy[ok], qx[ok]
                        t = r[qy, qx]; nb = ~barrier[qy, qx] & (t != i) & (t > 0) & (t <= nc)
                        for tt in t[nb].tolist():
                            if not special[tt] and tt not in pid: cnt[tt] = cnt.get(tt, 0) + 1
                    if cnt:
                        best = max(sorted(cnt), key=cnt.get)
                        r[py + y0, px + x0] = best; moved += sz
                elif sz >= big:
                    pm = np.zeros_like(sub); pm[py, px] = True
                    if not solid(pm, big) or not solid(sub & ~pm, big): continue
                    w_ = 3 if (riv is not None and (riv[y0:y1, x0:x1][bar] == 3).any()) else 2
                    cands.append((w_ * 10000 + sz, 'mark', i, py + y0, px + x0))
            continue
        if grp is None or n < 160: continue
        g = grp[y0:y1, x0:x1]
        gs = [(int((sub & (g == k)).sum()), k) for k in (1, 2, 3, 4)]
        gs.sort(reverse=True)
        (n1, k1), (n2, k2) = gs[0], gs[1]
        if n2 < 0.35 * n or n1 < 0.35 * n: continue
        # the land of the second kind, smoothed (a wood of a few pixels does not count), as one solid piece
        pad = 6
        Y0, X0, Y1, X1 = max(0, y0 - pad), max(0, x0 - pad), min(H, y1 + pad), min(W, x1 + pad)
        sb = r[Y0:Y1, X0:X1] == i
        fr = boxmean(sb & (grp[Y0:Y1, X0:X1] == k2), 4) / np.maximum(boxmean(sb, 4), 1e-6)
        part = sb & (fr >= 0.5)
        pp, _ = comps4(part)
        if not pp: continue
        part = np.zeros_like(sb); part[pp[0]] = True
        rest = sb & ~part
        rr, _ = comps4(rest)
        if not rr: continue
        # bits of the rest cut off by the part go with the part
        for py, px in rr[1:]: part[py, px] = True
        rest = sb & ~part
        if not solid(part, 0.3 * n) or not solid(rest, 0.3 * n): continue
        py, px = np.nonzero(part)
        cands.append((len(py), 'terrain', i, py + Y0, px + X0))
    # the splits, most marked first, within the limit
    land_n = sum(1 for c in C if not c.get('under') and not c.get('sky'))
    budget = int(MAX_GROWTH * land_n)
    cands.sort(key=lambda c: -c[0])
    done = set(); made = []
    sys.path.insert(0, HERE)
    from territories import make_name
    by_culture = {}
    for c in C:
        if c.get('culture'): by_culture.setdefault(c['culture'], []).append(c['name'])
    used = {c['name'] for c in C}
    tkeys = {t['k'] for t in data['titles']}; tcol = {t['k']: t.get('c') for t in data['titles']}
    tmp = 60000
    for score, kind, i, py, px in cands:
        if len(made) >= budget: break
        if (r[py, px] != i).any(): continue               # a part already given away
        if kind == 'terrain':
            # the part grows over the bits of other terrain it encloses: the nearest of the two halves takes each pixel
            pass
        src = C[i - 1]
        seed = zlib.crc32(f'{src["k"]}:{int(px.mean())}:{int(py.mean())}'.encode())
        pool = by_culture.get(src.get('culture'), []) or [src['name']]
        name = make_name(pool, used, seed) or make_name(pool * 3, used, seed + 1) or (src['name'] + ' Minor')
        used.add(name)
        key = src['k'] + '_' + ''.join(ch for ch in name.lower() if ch.isalnum())[:10]
        while key in tkeys: key += 'x'
        tkeys.add(key)
        r[py, px] = tmp + len(made)
        made.append((name, key, src, py, px, kind))
    # borders that follow the edge of a wood, a range of hills or a swamp: a border pixel of another kind of land
    # than its territory goes over to the neighbour whose land it is (a few steps, so borders move, territories stay)
    hug = 0
    if grp is not None:
        landm = (r > 0) & (r <= nc) & ~special[np.minimum(r, nc + 2)]
        landm |= (r >= tmp) & (r < tmp + len(made))
        def dom_of(rr):
            key = rr.astype(np.int64) * 5 + grp
            bc = np.bincount(key[landm], minlength=65536 * 5).reshape(-1, 5)
            bc[:, 0] = 0
            return bc.argmax(1), bc.sum(1)
        dom, size0 = dom_of(r)
        orig_n = np.bincount(r.ravel(), minlength=65536)
        for _ in range(5):
            moved_now = 0
            cur_n = np.bincount(r.ravel(), minlength=65536)
            keep = cur_n >= 0.75 * orig_n          # a territory that has already lost a quarter gives no more
            for dy, dx in N4:
                sh = np.zeros_like(r); okm = np.zeros_like(landm)
                ys_ = slice(max(dy, 0), H + min(dy, 0)); yd = slice(max(-dy, 0), H + min(-dy, 0))
                xs_ = slice(max(dx, 0), W + min(dx, 0)); xd = slice(max(-dx, 0), W + min(-dx, 0))
                sh[ys_, xs_] = r[yd, xd]; okm[ys_, xs_] = landm[yd, xd]
                m = landm & okm & (sh != r) & ~barrier & (grp > 0) & (grp != dom[r]) & (grp == dom[sh]) & keep[r] & ~prot & ~np.isin(sh, list(pid))
                r[m] = sh[m]; moved_now += int(m.sum())
            hug += moved_now
            if not moved_now: break
        # no territory left in pieces: stray bits go to the neighbour they touch most
        ids2 = r.ravel(); order2 = np.argsort(ids2, kind='stable'); st2 = np.searchsorted(ids2[order2], np.arange(65537))
        yA, xA = np.divmod(order2, W)
        for i in list(range(1, nc + 1)) + [tmp + k for k in range(len(made))]:
            if i <= nc and (special[i] or i in pid): continue
            ys, xs = yA[st2[i]:st2[i + 1]], xA[st2[i]:st2[i + 1]]
            if len(ys) == 0: continue
            y0, y1, x0, x1 = max(0, ys.min() - 8), min(H, ys.max() + 9), max(0, xs.min() - 8), min(W, xs.max() + 9)
            parts, _ = comps4(r[y0:y1, x0:x1] == i)
            for py, px in parts[1:]:
                cnt = {}
                for dy, dx in N4:
                    qy, qx = np.clip(py + dy + y0, 0, H - 1), np.clip(px + dx + x0, 0, W - 1)
                    for tt in r[qy, qx].tolist():
                        if tt != i and tt != 0 and (tt <= nc and not special[tt] and tt not in pid or tt >= tmp): cnt[tt] = cnt.get(tt, 0) + 1
                if cnt: r[py + y0, px + x0] = max(sorted(cnt), key=cnt.get)
    # renumber: the new territories after the old ones, the waste and the lake after them
    n_new = len(made)
    if n_new:
        r2 = r.copy()
        r2[r == WASTE] = 65000; r2[r == LAKE] = 65001
        for k in range(n_new): r2[r == tmp + k] = nc + 1 + k
        WASTE, LAKE = nc + n_new + 1, nc + n_new + 2
        r2[r2 == 65000] = WASTE; r2[r2 == 65001] = LAKE
        r = r2
        data['raster']['waste'], data['raster']['lake'] = WASTE, LAKE
    for name, key, src, py, px, kind in made:
        tm = None; top = src.get('terrain')
        if ter is not None:
            v, cn = np.unique(ter[py, px], return_counts=True)
            mix = {TERR[a]: int(b) for a, b in zip(v.tolist(), cn.tolist()) if 0 < a < len(TERR)}
            if mix:
                tot = sum(mix.values())
                tm = {a: round(b / tot, 3) for a, b in sorted(mix.items(), key=lambda x: (-x[1], x[0])) if b / tot >= 0.05}
                top = next(iter(tm)); tm = tm if len(tm) > 1 else None
        C.append({'k': key, 'name': name, 'd': src.get('d'), 'x': round(float(px.mean()), 1), 'y': round(float(py.mean()), 1),
                  'area': 0, 'nprov': 1, 'terrain': top, 'tmix': tm, 'alt': src.get('alt'),
                  'culture': src.get('culture'), 'faith': src.get('faith'), 'holdings': 1, 'tribal': bool(src.get('tribal')),
                  'nb': [], 'snb': [], 'coast': 0, 'region': src.get('region'), 'split_from': src['k'], 'split_by': kind})
        data['titles'].append({'k': key, 't': 'c', 'n': name, 'p': src.get('d'), 'c': tcol.get(src['k']) or [120, 120, 120]})
    # neighbours, coasts, centres and areas, from the raster
    scale = data['raster'].get('crop', [0, 0, 1])[2] or 1
    tot = len(C)
    landt = np.zeros(65536, bool)
    for i, c in enumerate(C, 1):
        if not c.get('sky') and not c.get('under'): landt[i] = True
    nbs = [set() for _ in range(tot + 1)]
    coast = np.zeros(tot + 1, bool)
    for dy, dx in ((0, 1), (1, 0)):
        a = r[: H - dy, : W - dx]; b = r[dy:, dx:]
        m = a != b
        pa, pb = a[m], b[m]
        ll = landt[pa] & landt[pb]
        for u, v in set(zip(pa[ll].tolist(), pb[ll].tolist())):
            nbs[u].add(v); nbs[v].add(u)
        for A_, B_ in ((pa, pb), (pb, pa)):
            s = landt[A_] & (B_ == 0)
            coast[np.unique(A_[s])] = True
    cnt = np.bincount(r.ravel(), minlength=tot + 3)
    yy_, xx_ = np.indices(r.shape)
    sxv = np.bincount(r.ravel(), weights=xx_.ravel(), minlength=tot + 3)
    syv = np.bincount(r.ravel(), weights=yy_.ravel(), minlength=tot + 3)
    for i, c in enumerate(C, 1):
        if not landt[i] or i > tot or cnt[i] == 0: continue
        c['nb'] = sorted(nbs[i])
        c['snb'] = [x for x in c.get('snb', []) if x not in nbs[i]]
        c['coast'] = 1 if coast[i] or c.get('snb') else 0
        c['x'] = round(float(sxv[i] / cnt[i]), 1); c['y'] = round(float(syv[i] / cnt[i]), 1)
        c['area'] = int(cnt[i] / (scale * scale))
    data['geosplit'] = {'moved_px': int(moved), 'new': [m[0] for m in made], 'by': {k: sum(1 for m in made if m[5] == k) for k in ('mark', 'terrain')}}
    with gzip.open(mp, 'wb', compresslevel=9) as f:
        f.write(r.astype('<u2').tobytes())
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f'geosplit: {moved} px of land moved to the right side of a river or a crest, {hug} px to follow the terrain; {n_new} new territories '
          f'({data["geosplit"]["by"]["mark"]} by rivers and crests, {data["geosplit"]["by"]["terrain"]} by terrain; limit {budget})')
    return n_new


if __name__ == '__main__':
    apply_geosplit(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'data'))
