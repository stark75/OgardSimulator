"""Ogard Simulator - territories that fit the borders of the world.

The CK3 counties do not follow the borders of Ogard's nations: many straddle a border. This step (run by the
importer, simulator-only, numpy only) cuts every territory along the borders of world_borders.png (the dotted
borders of the Lore Bible's height map, isolated by tools/extract_borders.py):
  - the largest part of a territory keeps its name, people and history;
  - slivers (small parts across a border) join the neighbouring territory of the nation they lie in;
  - larger parts become new territories of that nation: a name in the style of its people's place names, its
    people, its faith, and the terrain and altitude of the land they cover.
Where the map draws no border (inside the Ashen Peaks) nothing is cut.
"""
import gzip, json, os, zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
NEW_MIN = 200          # raster px: a part this large becomes a territory of its own (a median county is ~790 px)
KEEP_MIN = 60          # a part with no neighbour of its nation to join stays a territory if at least this large
# small hand trims of the cut: (territory, territory that takes the pixels, box x0, y0, x1, y1 in map pixels)
TRIM = [('c_moinagechannel', 'c_paloburrow', 895, 1309, 914, 1316),    # the thin strip left of Moinagechannel and the thin spike
        ('c_moinagechannel', 'c_paloburrow', 915, 1296, 923, 1302)]    # at its top go to Paloburrow (both Nacreia)
SPLIT_ALWAYS = {'c_moinagechannel': 'silmor'}
# territories that go whole to one nation: their bits on the other side of the border join the neighbours there
# (Tilonorest lay across the river between Tiluan and Rhydervenn and left a thin V of land along the river)
WHOLE_TO = {'c_tilonorest': 'tiluan'}   # territory -> nation whose part always becomes a territory of its own (the author's splits)

# the people of each nation (for new territories); nations without one keep the people of the land
NATION_CULTURE = {
    'open_west': 'og_grianuan', 'open_east': 'og_grianuan',   # the free lands south of Grianua: their people are Grianuan
    'lwyvenaer': 'og_lwyvenaeran', 'esperlanze': 'og_esperlanzi', 'nordhaven': 'og_fhuarven', 'hagelburg': 'og_hagelburger',
    'gweiheim': 'og_gweiheimer', 'drogathar': 'og_drogathari', 'orkish': 'og_fhuartyrian_orc', 'arinthia': 'og_arinthian',
    'ritanhros': 'og_ritanhros', 'rendal': 'og_rendalian', 'morphicca': 'og_morphiccan', 'glasmor': 'og_glasmorian',
    'werdmag': 'og_werdmagi', 'tiluan': 'og_tiluani', 'rhydervenn': 'og_rhydervenni', 'ardalla': 'og_ardallan',
    'rixlan': 'og_rixlani', 'grianua': 'og_grianuan', 'tahlbai': 'og_tahlbaic', 'nyrin': 'og_nyrinian', 'wildlands': 'og_wildlander',
    'salthor': 'og_salthoran', 'liomnart': 'og_liomnartan', 'shalendra': 'og_shalendran', 'korallea': 'og_korallean',
    'silmor': 'og_silmoric', 'nacreia': 'og_nacrean', 'fensorn': 'og_fensorni', 'albrynburg': 'og_albryn', 'tanglewood': 'og_tanglefolk',
    'blackwater': 'og_blackwater', 'mistmarsh': 'og_mistmarsher', 'mirefang': 'og_mirefang', 'bogwraith': 'og_bogwraith',
    'faerindale': 'og_faerindish', 'pyllin': 'og_pyllindrian', 'sylv': 'og_sylvan', 'tinkers_haven': 'og_gnomish', 'atlantis': 'og_atlantean',
    'alarid': 'og_alaridi', 'althalos': 'og_althalosi', 'melinys': 'og_melinysian', 'meriridio': 'og_meriridian', 'odeppo': 'og_odeppan',
    'trevhapur': 'og_trevhapuri', 'bone_island': 'og_bone_islander', 'dragons_tear': 'og_tearfolk',
}
VOW = set('aeiouyáéíóúàèìòùâêîôûäëïöüæøœ')
N4 = ((0, 1), (0, -1), (1, 0), (-1, 0))


def load_borders():
    meta = json.load(open(os.path.join(HERE, 'world_borders.json'), encoding='utf-8'))
    from PIL import Image
    img = np.asarray(Image.open(os.path.join(HERE, 'world_borders.png')))
    return img, meta


def nation_raster(H, W, x0, y0, scale, img, meta):
    """nation index of every raster pixel (0 = no nation)"""
    A = np.linalg.inv(np.array(meta['A_to_mod'], float))          # mod px -> border map px
    ys, xs = np.mgrid[0:H, 0:W]
    mx = (xs + 0.5) / scale + x0
    my = (ys + 0.5) / scale + y0
    ax = A[0, 0] * mx + A[0, 1] * my + A[0, 2]
    ay = A[1, 0] * mx + A[1, 1] * my + A[1, 2]
    ax = np.clip(np.round(ax).astype(int), 0, img.shape[1] - 1)
    ay = np.clip(np.round(ay).astype(int), 0, img.shape[0] - 1)
    return img[ay, ax].astype(np.int32)


def shift(a, dy, dx, fill):
    out = np.full_like(a, fill)
    H, W = a.shape
    ys, yd = (slice(0, H - dy), slice(dy, H)) if dy >= 0 else (slice(-dy, H), slice(0, H + dy))
    xs, xd = (slice(0, W - dx), slice(dx, W)) if dx >= 0 else (slice(-dx, W), slice(0, W + dx))
    out[yd, xd] = a[ys, xs]
    return out


def fill_nearest(N, where):
    """give pixels of `where` with N == 0 the value of a neighbour, growing until done"""
    N = N.copy()
    for _ in range(400):
        un = where & (N == 0)
        if not un.any():
            break
        g = N.copy()
        for dy, dx in N4:
            sh = shift(N, dy, dx, 0)
            m = un & (g == 0) & (sh > 0)
            g[m] = sh[m]
        if (g == N).all():
            break
        N = g
    return N


def components(mask):
    """4-connected components of a small boolean mask -> list of (ys, xs)"""
    seen = np.zeros_like(mask)
    H, W = mask.shape
    out = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        st = [(y0, x0)]; seen[y0, x0] = True; ys = []; xs = []
        while st:
            y, x = st.pop(); ys.append(y); xs.append(x)
            for dy, dx in N4:
                yy, xx = y + dy, x + dx
                if 0 <= yy < H and 0 <= xx < W and mask[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True; st.append((yy, xx))
        out.append((np.array(ys), np.array(xs)))
    return out


def split_name(n):
    """a place name in two halves cut after a vowel group, the way these names are built"""
    low = n.lower(); L = len(n)
    cuts = [i for i in range(2, L - 2) if low[i - 1] in VOW and low[i] not in VOW]
    if not cuts:
        cuts = [L // 2]
    mid = min(cuts, key=lambda i: abs(i - L / 2))
    return n[:mid], n[mid:]


def make_name(culture_names, used, seed):
    parts = [split_name(n) for n in culture_names if len(n) >= 5 and ' ' not in n]
    if not parts:
        return None
    rng = np.random.default_rng(seed)
    for _ in range(600):
        a = parts[rng.integers(len(parts))][0]; b = parts[rng.integers(len(parts))][1]
        name = (a + b)
        if not (4 <= len(name) <= 13) or name in used:
            continue
        low = name.lower()
        if any(low[i] == low[i + 1] == low[i + 2] for i in range(len(low) - 2)):
            continue
        if sum(1 for ch in low if ch in VOW) < 2:
            continue
        used.add(name)
        return name[0].upper() + name[1:]
    return None


def apply_territories(out_dir, prov_small, prov_terrain, crop, height=None, alt_norm=None):
    """cut the territories of out_dir along the borders of the world. Idempotent (marks data['territories'])."""
    jp = os.path.join(out_dir, 'ogard_data.json'); mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    data = json.load(open(jp, encoding='utf-8'))
    if data.get('territories'):
        return 0
    if not os.path.exists(os.path.join(HERE, 'world_borders.png')):
        print('territories: world_borders.png not found, territories left as in the mod'); return 0
    img, meta = load_borders()
    names = meta['names']
    W, H = data['raster']['w'], data['raster']['h']
    waste, lake = data['raster']['waste'], data['raster']['lake']
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W).copy()
    C = data['counties']; nc = len(C)
    # waste and lake out of the way of the new territories' numbers (the waste index is nc + 1, the first new one)
    r[r == waste] = 65000; r[r == lake] = 65001
    x0, y0, scale = crop
    land_t = np.zeros(65536, bool)
    for i, c in enumerate(C, 1):
        if not c.get('sky') and not c.get('under'):
            land_t[i] = True
    land = land_t[r]
    N = nation_raster(H, W, x0, y0, scale, img, meta)
    N[~land] = 0
    N = fill_nearest(N, land)
    # the nation each territory mostly lies in
    owner = {}
    for i in range(1, nc + 1):
        if not land_t[i]:
            continue
        v = N[r == i]; v = v[v > 0]
        if len(v):
            owner[i] = int(np.bincount(v).argmax())
    new_parts = []                     # (pixels ys, xs, nation, from territory)
    absorbed = kept_across = 0
    for pass_ in range(4):
        changed = 0
        ys_all, xs_all = np.nonzero(land_t[r])
        ids = r[ys_all, xs_all]
        order = np.argsort(ids, kind='stable')
        ids_s = ids[order]; ys_s = ys_all[order]; xs_s = xs_all[order]
        top = int(ids_s.max()) + 2 if len(ids_s) else 2
        starts = np.searchsorted(ids_s, np.arange(top + 1))
        cut_now = []
        for i in range(1, top):
            if not land_t[i] or i not in owner:
                continue
            a, b = starts[i], starts[i + 1]
            if b <= a:
                continue
            yy, xx = ys_s[a:b], xs_s[a:b]
            nv = N[yy, xx]
            vals = np.unique(nv)
            if len(vals) <= 1:
                continue
            by0, by1, bx0, bx1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
            parts = []
            for v in vals:
                m = np.zeros((by1 - by0, bx1 - bx0), bool)
                sel = nv == v
                m[yy[sel] - by0, xx[sel] - bx0] = True
                for cy, cx in components(m):
                    parts.append((len(cy), int(v), cy + by0, cx + bx0))
            parts.sort(key=lambda p: -p[0])
            main_nation = parts[0][1]
            forced = WHOLE_TO.get(C[i - 1]['k'])
            if forced in names and (names.index(forced) + 1) in [p_[1] for p_ in parts]:
                main_nation = names.index(forced) + 1
            owner[i] = main_nation
            for size, v, py, px in parts:
                if v == main_nation:
                    continue                                  # a detached bit of the same nation stays
                cont = {}
                for dy, dx in N4:
                    qy, qx = py + dy, px + dx
                    ok = (qy >= 0) & (qy < H) & (qx >= 0) & (qx < W)
                    qy, qx = qy[ok], qx[ok]
                    t = r[qy, qx]; nn = N[qy, qx]
                    sel = (t != i) & land_t[t] & (nn == v)
                    for tt in t[sel].tolist():
                        if owner.get(tt) == v:
                            cont[tt] = cont.get(tt, 0) + 1
                if forced and cont:
                    # each pixel to the nearest neighbouring territory of its nation (grown in from the edges)
                    todo = {(int(a_), int(b_)) for a_, b_ in zip(py.tolist(), px.tolist())}
                    front = []
                    for (a_, b_) in todo:
                        for dy, dx in N4:
                            qy, qx = a_ + dy, b_ + dx
                            if 0 <= qy < H and 0 <= qx < W and (qy, qx) not in todo and owner.get(int(r[qy, qx])) == v and r[qy, qx] != i:
                                front.append((a_, b_, int(r[qy, qx]))); break
                    got = {}
                    while front:
                        nxt = []
                        for a_, b_, t_ in front:
                            if (a_, b_) in got: continue
                            got[(a_, b_)] = t_
                        for a_, b_, t_ in front:
                            for dy, dx in N4:
                                q = (a_ + dy, b_ + dx)
                                if q in todo and q not in got: nxt.append((q[0], q[1], got[(a_, b_)]))
                        front = nxt
                    for (a_, b_), t_ in got.items(): r[a_, b_] = t_
                    absorbed += 1; changed += 1
                elif size >= NEW_MIN or (not cont and size >= KEEP_MIN) or (SPLIT_ALWAYS.get(C[i - 1]['k']) == names[v - 1] and size >= KEEP_MIN):
                    cut_now.append((py, px, v, i))
                elif cont:
                    best = max(sorted(cont), key=cont.get)
                    r[py, px] = best; absorbed += 1; changed += 1
                elif pass_ == 3:
                    kept_across += 1
        for py, px, v, i in cut_now:
            idx = nc + 1 + len(new_parts)
            r[py, px] = idx; land_t[idx] = True; owner[idx] = v
            new_parts.append((py, px, v, i)); changed += 1
        if not changed:
            break
    # create the new territories
    by_culture = {}
    for c in C:
        if c.get('culture') and not c.get('under'):
            by_culture.setdefault(c['culture'], []).append(c['name'])
    faith_of = {}
    for c in C:
        if c.get('culture') and c.get('faith'):
            faith_of.setdefault(c['culture'], {}).setdefault(c['faith'], 0)
            faith_of[c['culture']][c['faith']] += 1
    used = {c['name'] for c in C}
    # names already given keep being used when the borders change elsewhere (tools/territory_names.json)
    pins = []
    pp = os.path.join(HERE, 'territory_names.json')
    if os.path.exists(pp):
        pins = json.load(open(pp, encoding='utf-8'))['pins']
        used |= {p['name'] for p in pins}
    pinned = set()
    def pin_for(src_k, cx, cy):
        best, bd = None, 18.0
        for j, p in enumerate(pins):
            if j in pinned or p['from'] != src_k:
                continue
            dd = ((p['x'] - cx) ** 2 + (p['y'] - cy) ** 2) ** 0.5
            if dd < bd:
                best, bd = j, dd
        return best
    titles = data['titles']; tkeys = {t['k'] for t in titles}
    tcol = {t['k']: t.get('c') for t in titles}
    made = []
    for k, (py, px, v, i) in enumerate(new_parts):
        src = C[i - 1]
        nation = names[v - 1] if 0 < v <= len(names) else None
        cul = NATION_CULTURE.get(nation) or src.get('culture')
        seed = zlib.crc32((src['k'] + str(k)).encode())
        pool = by_culture.get(cul, [])
        if len(pool) < 6:                     # a small people: their names and those of the land around
            pool = pool + [C[j - 1]['name'] for j in src.get('nb', []) if 0 < j <= nc]
        pj = pin_for(src['k'], float(px.mean()), float(py.mean()))
        if pj is not None:
            pinned.add(pj); name = pins[pj]['name']
        else:
            name = make_name(pool or [src['name']], used, seed) or make_name(pool + [src['name']] * 3, used, seed + 1) or (src['name'] + ' Minor')
        fa = faith_of.get(cul)
        faith = max(sorted(fa), key=fa.get) if fa else src.get('faith')
        # duchy and region of the neighbour of the same nation it touches most (else of the land it was cut from)
        cont = {}
        for dy, dx in N4:
            qy, qx = py + dy, px + dx
            ok = (qy >= 0) & (qy < H) & (qx >= 0) & (qx < W)
            t = r[qy[ok], qx[ok]]; nn = N[qy[ok], qx[ok]]
            for tt in t[(t != i) & land_t[t] & (nn == v)].tolist():
                if owner.get(tt) == v and tt <= len(C):
                    cont[tt] = cont.get(tt, 0) + 1
        nbr = C[max(sorted(cont), key=cont.get) - 1] if cont else src
        idx = nc + 1 + k
        key = pins[pj]['k'] if pj is not None else src['k'] + '_' + ''.join(ch for ch in name.lower() if ch.isalnum())[:10]
        while key in tkeys:
            key += 'x'
        tkeys.add(key)
        # terrain of the provinces it covers
        pv = prov_small[py, px]
        tc = {}
        for p_, n_ in zip(*np.unique(pv, return_counts=True)):
            tname = prov_terrain.get(int(p_), 'plains')
            tc[tname] = tc.get(tname, 0) + int(n_)
        tot = sum(tc.values()) or 1
        tmix = {t: round(n / tot, 3) for t, n in sorted(tc.items(), key=lambda x: -x[1])}
        alt = src.get('alt')
        if height is not None and alt_norm is not None:
            lo, top = alt_norm
            alt = round(float(np.clip((height[py, px].mean() - lo) / max(1.0, top - lo), 0, 1)), 3)
        C.append({
            'k': key, 'name': name, 'd': nbr.get('d'), 'x': round(float(px.mean()), 1), 'y': round(float(py.mean()), 1),
            'area': int(len(px) / (scale * scale)), 'nprov': max(1, len(np.unique(pv))),
            'terrain': next(iter(tmix)), 'tmix': tmix if len(tmix) > 1 else None, 'alt': alt,
            'culture': cul, 'faith': faith, 'holdings': 1, 'tribal': bool(src.get('tribal')),
            'nb': [], 'snb': [], 'coast': 0, 'region': nbr.get('region') or src.get('region'),
            'cut_from': src['k'],
        })
        titles.append({'k': key, 't': 'c', 'n': name, 'p': nbr.get('d'), 'c': tcol.get(nbr['k']) or tcol.get(src['k']) or [120, 120, 120]})
        made.append(name)
    nn_ = len(new_parts)
    # the lands that lost a part: terrain and altitude of what is left
    def land_of(idx, c):
        py, px = np.nonzero(r == idx)
        if not len(py):
            return
        pv = prov_small[py, px]
        tc = {}
        for p_, n_ in zip(*np.unique(pv, return_counts=True)):
            tname = prov_terrain.get(int(p_), 'plains'); tc[tname] = tc.get(tname, 0) + int(n_)
        tot_ = sum(tc.values()) or 1
        tmix = {t: round(n / tot_, 3) for t, n in sorted(tc.items(), key=lambda x: -x[1]) if n / tot_ >= 0.02}
        c['terrain'] = next(iter(tmix)); c['tmix'] = tmix if len(tmix) > 1 else None
        c['nprov'] = max(1, len(np.unique(pv)))
        if height is not None and alt_norm is not None:
            lo, top = alt_norm
            c['alt'] = round(float(np.clip((height[py, px].mean() - lo) / max(1.0, top - lo), 0, 1)), 3)
    for i in sorted({src for _, _, _, src in new_parts}):
        if not C[i - 1].get('sky'):
            land_of(i, C[i - 1])
    # waste and lake after the new territories
    data['raster']['waste'] = nc + nn_ + 1; data['raster']['lake'] = nc + nn_ + 2
    r[r == 65000] = nc + nn_ + 1; r[r == 65001] = nc + nn_ + 2
    kidx = {c['k']: i for i, c in enumerate(C, 1)}
    for src_k, dst_k, bx0, by0, bx1, by1 in TRIM:
        if src_k in kidx and dst_k in kidx:
            box = r[by0:by1 + 1, bx0:bx1 + 1]
            box[box == kidx[src_k]] = kidx[dst_k]
    # neighbours, coasts, areas and centres of every land territory, from the raster
    tot = len(C)
    landt = np.zeros(65536, bool)
    for i, c in enumerate(C, 1):
        if not c.get('sky') and not c.get('under'):
            landt[i] = True
    nbs = [set() for _ in range(tot + 1)]
    coast = np.zeros(tot + 1, bool)
    for dy, dx in ((0, 1), (1, 0)):
        a = r[: H - dy, : W - dx]; b = r[dy:, dx:]
        m = (a != b)
        pa, pb = a[m], b[m]
        ll = landt[pa] & landt[pb]
        for u, w_ in set(zip(pa[ll].tolist(), pb[ll].tolist())):
            nbs[u].add(w_); nbs[w_].add(u)
        for A_, B_ in ((pa, pb), (pb, pa)):
            s = landt[A_] & (B_ == 0)
            coast[np.unique(A_[s])] = True
    cnt = np.bincount(r.ravel(), minlength=tot + 3)
    yy_, xx_ = np.indices(r.shape)
    sxv = np.bincount(r.ravel(), weights=xx_.ravel(), minlength=tot + 3)
    syv = np.bincount(r.ravel(), weights=yy_.ravel(), minlength=tot + 3)
    for i, c in enumerate(C, 1):
        if not landt[i] or cnt[i] == 0:
            continue
        c['nb'] = sorted(nbs[i])
        c['snb'] = [x for x in c.get('snb', []) if x not in nbs[i]]
        c['coast'] = 1 if coast[i] or c.get('snb') else 0
        c['x'] = round(float(sxv[i] / cnt[i]), 1); c['y'] = round(float(syv[i] / cnt[i]), 1)
        c['area'] = int(cnt[i] / (scale * scale))
    data['raster']['crop'] = [float(x0), float(y0), float(scale)]
    data['territories'] = {'source': meta.get('source'), 'new': nn_, 'absorbed': absorbed, 'kept_across': kept_across}
    with gzip.open(mp, 'wb', compresslevel=9) as f:
        f.write(r.astype('<u2').tobytes())
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print('territories: %d new, %d slivers joined their nation, %d tiny bits left' % (nn_, absorbed, kept_across))
    return nn_
