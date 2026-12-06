"""Underwater lands for the simulator (no CK3 limits): the shallow seas around Ogard's coasts are split into
underwater zones that only amphibious peoples (merfolk, sea elves, Atlanteans) can settle and rule.
Needs only numpy. Deterministic. Idempotent: does nothing if the data already has underwater zones.

Usage: python sea_zones.py <data dir with ogard_data.json and ogard_map.bin.gz>
"""
import gzip, json, os, sys
import numpy as np

SHELF = 30          # how far from the coast (raster px) the shallow seas reach
STRAIT = 75         # seas narrower than twice this (straits, channels, gulfs, the waters between islands) are all underwater lands
ZONE_PX = 2600      # target size of a zone (an average county is ~850 px)
COLD = {'og_region_fhuartyr'}                # kelp forests in the cold north; reefs in the warm seas
N4 = ((0, 1), (0, -1), (1, 0), (-1, 0))
N8 = N4 + ((1, 1), (1, -1), (-1, 1), (-1, -1))
HOLES_DEBUG = []


def shift(a, dy, dx, fill):
    out = np.full_like(a, fill)
    H, W = a.shape
    ys, yd = (slice(0, H - dy), slice(dy, H)) if dy >= 0 else (slice(-dy, H), slice(0, H + dy))
    xs, xd = (slice(0, W - dx), slice(dx, W)) if dx >= 0 else (slice(-dx, W), slice(0, W + dx))
    out[yd, xd] = a[ys, xs]
    return out


def dilate(m, nb=N8):
    o = m.copy()
    for dy, dx in nb:
        o |= shift(m, dy, dx, False)
    return o


def disk_op(m, rad, erode):
    offs = [(dy, dx) for dy in range(-rad, rad + 1) for dx in range(-rad, rad + 1) if dy * dy + dx * dx <= rad * rad]
    o = m.copy()
    for dy, dx in offs:
        s = shift(m, dy, dx, erode)          # outside the map counts as open sea
        o = (o & s) if erode else (o | s)
    return o


def seg_op(m, half, dy, dx, erode):
    """dilation/erosion along a line segment of 2*half+1 pixels in direction (dy, dx), by doubling"""
    if half <= 0:
        return m.copy()
    L = 2 * half + 1; cur = m.copy(); span = 1
    while span * 2 <= L:
        sh = shift(cur, dy * span, dx * span, False)
        cur = (cur & sh) if erode else (cur | sh); span *= 2
    rem = L - span
    if rem > 0:
        sh = shift(cur, dy * rem, dx * rem, False)
        cur = (cur & sh) if erode else (cur | sh)
    return shift(cur, -dy * half, -dx * half, False)


def oct_op(m, rad, erode):
    """dilation/erosion by a regular octagon of in-radius rad (four line segments), outside the map is open sea"""
    a = int(round(rad * 0.586)); b = int(round(rad * 0.414))
    o = m
    for (dy, dx, h) in ((0, 1, a), (1, 0, a), (1, 1, b), (1, -1, b)):
        o = seg_op(o, h, dy, dx, erode)
    return o


def flood(seed, allowed):
    """grow seed through allowed pixels (4-connected) until it stops"""
    cur = seed & allowed
    while True:
        nxt = cur
        for _ in range(16):
            nxt = dilate(nxt, N4) & allowed
        if (nxt == cur).all():
            return cur
        cur = nxt


def apply_sea_zones(out_dir, seed=7):
    jp = os.path.join(out_dir, 'ogard_data.json')
    mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    data = json.load(open(jp, encoding='utf-8'))
    if any(c.get('under') for c in data['counties']):
        return 0
    W, H = data['raster']['w'], data['raster']['h']
    waste, lake = data['raster']['waste'], data['raster']['lake']
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W).copy()
    C = data['counties']
    nc = len(C)
    sky = np.zeros(max(nc, int(r.max())) + 2, bool)
    for i, c in enumerate(C, 1):
        if c.get('sky'):
            sky[i] = True
    land = (r > 0) & (r <= nc) & ~sky[r]
    sea = r == 0
    sea0 = sea.copy()
    # rivers drawn as sea (a few pixels wide) are left out; every wider water is kept, also behind narrow mouths
    opened = disk_op(disk_op(sea, 3, True), 3, False)
    sea = sea & disk_op(opened, 3, False)
    # distance from the coast (octagonal steps)
    dist = np.full((H, W), 255, np.uint8)
    cur = land.copy()
    dist[cur] = 0
    for d in range(1, SHELF + 1):
        nxt = dilate(cur, N8 if d % 2 else N4)
        dist[nxt & ~cur] = d
        cur = nxt
    shelf = sea & (dist <= SHELF)
    # the seas between lands: whatever a closing of the land swallows (straits, channels, the waters of archipelagos)
    inner = oct_op(oct_op(land, STRAIT, False), STRAIT, True) & sea
    far = inner & (dist == 255)
    if far.any():                                   # depth beyond the shelf, for the deep waters between lands
        cur2 = cur.copy(); d = SHELF
        while far.any() and d < 250:
            d += 1; nxt = dilate(cur2, N8 if d % 2 else N4); dist[nxt & ~cur2] = d; cur2 = nxt; far = inner & (dist == 255)
    shelf = shelf | inner
    ys, xs = np.nonzero(shelf)
    pts = np.stack([xs, ys], 1).astype(np.float64)
    k = max(8, int(len(pts) / ZONE_PX))
    rng = np.random.default_rng(seed)
    sub = pts[np.sort(rng.choice(len(pts), min(len(pts), 60000), replace=False))]
    cent = sub[np.sort(rng.choice(len(sub), k, replace=False))].copy()
    for _ in range(20):
        lab = np.empty(len(sub), np.int64)
        for a in range(0, len(sub), 10000):
            d2 = ((sub[a:a + 10000, None, :] - cent[None, :, :]) ** 2).sum(2)
            lab[a:a + 10000] = d2.argmin(1)
        for j in range(k):
            m = lab == j
            if m.any():
                cent[j] = sub[m].mean(0)
    # seeds: the shelf pixel nearest each centroid
    seeds = set()
    for j in range(k):
        x, y = sub[((sub - cent[j]) ** 2).sum(1).argmin()]
        seeds.add((int(y), int(x)))
    zl = np.zeros((H, W), np.int32)
    z = 0
    for (y, x) in sorted(seeds):
        z += 1; zl[y, x] = z

    def grow(zl):
        while True:
            un = shelf & (zl == 0)
            if not un.any():
                return zl
            grown = zl.copy()
            for dy, dx in N4:
                sh = shift(zl, dy, dx, 0)
                m = un & (grown == 0) & (sh > 0)
                grown[m] = sh[m]
            if (grown == zl).all():
                return zl
            zl = grown
    zl = grow(zl)
    # shelf pieces no seed reached (small islands): give each a seed of its own, or drop specks
    while True:
        un = np.argwhere(shelf & (zl == 0))
        if not len(un):
            break
        y, x = (int(v) for v in un[0])
        one = np.zeros_like(shelf); one[y, x] = True
        piece = flood(one, shelf & (zl == 0))
        if piece.sum() < 150:
            shelf[piece] = False
            continue
        z += 1; zl[y, x] = z
        zl = grow(zl)
    # merge tiny zones into a neighbour
    for _ in range(3):
        nzz = int(zl.max())
        sizes = np.bincount(zl.ravel(), minlength=nzz + 1)
        for zz in range(1, nzz + 1):
            if 0 < sizes[zz] < ZONE_PX * 0.2:
                m = zl == zz
                ring = dilate(m, N4) & ~m & (zl > 0)
                if ring.any():
                    zl[m] = np.bincount(zl[ring]).argmax()
    ids = [int(v) for v in np.unique(zl) if v > 0]
    nz = len(ids)
    zid = np.zeros_like(zl)
    for j, zz in enumerate(ids):
        zid[zl == zz] = nc + 1 + j
    # holes: water left between the coast and the zones (behind narrow mouths, between rocks) joins the nearest zone
    rest = sea0 & (zid == 0)
    border = np.zeros_like(rest); border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
    holes = rest & ~flood(border & rest, rest)
    HOLES_DEBUG.append(holes)
    while True:
        un = holes & (zid == 0)
        if not un.any():
            break
        grown = zid.copy()
        for dy, dx in N4:
            sh = shift(zid, dy, dx, 0)
            m = un & (grown == 0) & (sh > nc)
            grown[m] = sh[m]
        if (grown == zid).all():
            break
        zid = grown
    # adjacency: zone-zone and zone-land
    adjz, adjl = [set() for _ in range(nz)], [dict() for _ in range(nz)]
    for dy, dx in ((0, 1), (1, 0)):
        a = zid[: H - dy, : W - dx]; b = zid[dy:, dx:]
        ra = r[: H - dy, : W - dx]; rb = r[dy:, dx:]
        m = (a > 0) & (b > 0) & (a != b)
        for u, v in set(zip(a[m].tolist(), b[m].tolist())):
            adjz[u - nc - 1].add(v); adjz[v - nc - 1].add(u)
        for A, Rb in ((a, rb), (b, ra)):
            m = (A > 0) & (Rb > 0) & (Rb <= nc)
            for u, v in zip(A[m].tolist(), Rb[m].tolist()):
                if not sky[v]:
                    d = adjl[u - nc - 1]; d[v] = d.get(v, 0) + 1
    titles = data['titles']
    have_t = {t['k'] for t in titles}
    new = []
    for j in range(nz):
        m = zid == nc + 1 + j
        yy, xx = np.nonzero(m)
        coast = adjl[j]
        main = max(sorted(coast), key=coast.get) if coast else None      # open-water zones take a neighbour's region below
        new.append(dict(m=(yy, xx), main=main, region=C[main - 1]['region'] if main else None, depth=float(dist[m].mean())))
    for _ in range(5):
        for j, zz in enumerate(new):
            if zz['region'] is None:
                for v in sorted(adjz[j]):
                    o = new[v - nc - 1]
                    if o['region']:
                        zz['region'] = o['region']; zz['main'] = zz['main'] or o['main']; break
    suffix = {'reef': ['Reefs', 'Shoals', 'Coral Gardens'], 'kelp': ['Kelpwood', 'Kelp Forest', 'Weedbanks'], 'deep': ['Deep', 'Trench', 'Abyss']}
    used, region_duchy = set(), {}
    for j, zz in enumerate(new):
        region = zz['region'] or 'og_region_atlantean_isles'
        terr = 'deep' if zz['depth'] > SHELF * 0.55 else ('kelp' if region in COLD else 'reef')
        base = C[zz['main'] - 1]['name'] if zz['main'] else 'Open Sea'
        name = next((f'{base} {sfx}' for sfx in suffix[terr] if f'{base} {sfx}' not in used), None)
        if not name:
            q = 2
            while f'{base} {suffix[terr][0]} {q}' in used:
                q += 1
            name = f'{base} {suffix[terr][0]} {q}'
        used.add(name)
        key = 'c_sea_%d' % (j + 1)
        dk = region_duchy.get(region)
        if not dk:
            dk = 'd_sea_' + region.replace('og_region_', '')
            region_duchy[region] = dk
            rname = (data.get('regions') or {}).get(region) or region.replace('og_region_', '').replace('_', ' ').title()
            parent = 'k_atlantis' if region == 'og_region_atlantean_isles' and 'k_atlantis' in have_t else None
            t = {'k': dk, 't': 'd', 'n': 'Sunken Atlantis' if parent else f'{rname} Deeps', 'c': [40, 90, 140]}
            if parent:
                t['p'] = parent
            titles.append(t)
        yy, xx = zz['m']
        titles.append({'k': key, 't': 'c', 'n': name, 'p': dk, 'c': [50, 110, 160]})
        C.append({
            'k': key, 'name': name, 'd': dk, 'x': round(float(xx.mean()), 1), 'y': round(float(yy.mean()), 1),
            'area': int(len(xx) * 3), 'nprov': max(1, round(len(xx) / 850)), 'terrain': terr, 'tmix': None,
            'culture': None, 'faith': None, 'holdings': 1, 'tribal': False,
            'nb': sorted(adjz[j]) + sorted(adjl[j]), 'snb': [], 'coast': 1, 'region': region, 'under': 1,
        })
    for j in range(nz):
        for v in sorted(adjl[j]):
            C[v - 1].setdefault('wnb', []).append(nc + 1 + j)
    out = r.copy()
    out[r == waste] = nc + nz + 1
    out[r == lake] = nc + nz + 2
    out[zid > 0] = zid[zid > 0]
    data['raster']['waste'] = nc + nz + 1
    data['raster']['lake'] = nc + nz + 2
    with gzip.open(mp, 'wb', compresslevel=9) as f:
        f.write(out.astype('<u2').tobytes())
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    return nz


if __name__ == '__main__':
    n = apply_sea_zones(sys.argv[1])
    print('underwater zones:', n)
