#!/usr/bin/env python3
"""
Ogard Simulator - OPTIONAL one-off importer from the CK3 mod.

The simulator does not depend on the mod: its data lives in ../data and is the
source of truth. Use this script only if you deliberately want to re-import the
map, titles, characters, cultures, faiths and races from a CK3 mod folder.
It OVERWRITES ../data/ogard_data.json (and the map/relief) - any change made by
hand to those files is lost.

Usage:
    python import_ck3_mod.py <path-to-mod/ogard> [<output-dir>] [--yes]

Outputs (in <output-dir>):
    ogard_data.json   - world data (titles, counties, characters, cultures, ...)
    ogard_map.bin.gz  - county index raster (uint16, gzip)
    ogard_relief.jpg  - hillshade relief for the same raster
"""
import sys, os, re, json, gzip, io, math, colorsys
from collections import defaultdict, Counter

import numpy as np
from PIL import Image

AGT_OFFSET = 4000          # CK3 year 4001 == 1 AGT
TARGET_LONG_SIDE = 1600    # raster resolution of the simulator map

# ---------------------------------------------------------------- parser ---
TOKEN_RE = re.compile(r'"(?:[^"\\]|\\.)*"|[{}]|>=|<=|==|!=|[=<>]|[^\s{}=<>"#]+|#[^\n]*')


def tokenize(text):
    for m in TOKEN_RE.finditer(text):
        t = m.group(0)
        if t.startswith('#'):
            continue
        yield t


def parse(text):
    """Parse Paradox script into nested lists of (key, value) pairs.
    A block that only contains bare values becomes a list of strings."""
    toks = list(tokenize(text.lstrip('﻿')))
    pos = 0

    def unq(t):
        return t[1:-1] if t.startswith('"') else t

    def block():
        nonlocal pos
        items = []
        while pos < len(toks):
            t = toks[pos]
            if t == '}':
                pos += 1
                return items
            if t == '{':  # anonymous block
                pos += 1
                items.append((None, block()))
                continue
            nxt = toks[pos + 1] if pos + 1 < len(toks) else None
            if nxt in ('=', '>=', '<=', '<', '>', '==', '!='):
                key = unq(t)
                pos += 2
                v = toks[pos]
                if v == '{':
                    pos += 1
                    items.append((key, block()))
                elif v in ('hsv', 'rgb', 'hsv360') and pos + 1 < len(toks) and toks[pos + 1] == '{':
                    pos += 2
                    inner = block()
                    items.append((key, (v, [x for _, x in inner] if inner and isinstance(inner[0], tuple) else inner)))
                else:
                    pos += 1
                    items.append((key, unq(v)))
            else:
                pos += 1
                items.append((None, unq(t)))
        return items

    return block()


def get(block, key, default=None):
    for k, v in block:
        if k == key:
            return v
    return default


def get_all(block, key):
    return [v for k, v in block if k == key]


def bare(block):
    return [v for k, v in block if k is None and isinstance(v, str)]


def read(path):
    with open(path, encoding='utf-8-sig', errors='replace') as f:
        return f.read()


def load_loc(path):
    loc = {}
    for line in read(path).splitlines():
        m = re.match(r'\s*([^\s:#]+):\d*\s*"(.*)"\s*$', line)
        if m:
            loc[m.group(1)] = m.group(2)
    return loc


def color_of(v):
    """Return [r,g,b] 0-255 from a CK3 color value."""
    if v is None:
        return None
    if isinstance(v, tuple):
        kind, vals = v
        vals = [float(x) for x in vals if isinstance(x, str)]
        if kind == 'hsv':
            r, g, b = colorsys.hsv_to_rgb(*vals[:3])
            return [round(r * 255), round(g * 255), round(b * 255)]
        if kind == 'hsv360':
            r, g, b = colorsys.hsv_to_rgb(vals[0] / 360, vals[1] / 100, vals[2] / 100)
            return [round(r * 255), round(g * 255), round(b * 255)]
        vals = vals[:3]
    else:
        vals = [float(x) for _, x in v] if v and isinstance(v[0], tuple) else [float(x) for x in v]
        vals = vals[:3]
    if all(x <= 1.0 for x in vals):
        return [round(x * 255) for x in vals]
    return [round(x) for x in vals]


def parse_date(s):
    y, m, d = (int(x) for x in s.split('.'))
    return y, m, d


# ---------------------------------------------------------------- build ----
def main(mod, out):
    os.makedirs(out, exist_ok=True)
    P = lambda *a: os.path.join(mod, *a)

    # --- localisation
    loc = {}
    for fn in os.listdir(P('localization', 'english')):
        if fn.endswith('.yml'):
            loc.update(load_loc(P('localization', 'english', fn)))

    # --- definition.csv
    prov_color = {}
    prov_name = {}
    for line in read(P('map_data', 'definition.csv')).splitlines():
        parts = line.split(';')
        if len(parts) < 5 or not parts[0].strip().isdigit():
            continue
        pid = int(parts[0])
        if pid == 0:
            continue
        prov_color[pid] = (int(parts[1]), int(parts[2]), int(parts[3]))
        prov_name[pid] = parts[4]

    dm = read(P('map_data', 'default.map'))

    def ids_list(name):
        m = re.search(name + r'\s*=\s*LIST\s*\{([^}]*)\}', dm)
        return set(int(x) for x in m.group(1).split()) if m else set()

    def ids_range(name):
        out_ = set()
        for m in re.finditer(name + r'\s*=\s*RANGE\s*\{\s*(\d+)\s+(\d+)\s*\}', dm):
            out_ |= set(range(int(m.group(1)), int(m.group(2)) + 1))
        return out_

    seas = ids_range('sea_zones') | ids_list('sea_zones')
    lakes = ids_list('lakes')
    impassable = ids_list('impassable_mountains')
    impassable_seas = ids_list('impassable_seas')

    # --- terrain
    terrain = {}
    for line in read(P('common', 'province_terrain', '00_province_terrain.txt')).splitlines():
        m = re.match(r'\s*(\d+)\s*=\s*(\w+)', line)
        if m:
            terrain[int(m.group(1))] = m.group(2)

    # --- landed titles
    lt = parse(read(P('common', 'landed_titles', '00_landed_titles.txt')))
    titles = {}        # key -> dict
    county_order = []  # county keys

    def walk(items, parent):
        for k, v in items:
            if not k or not isinstance(v, list) or not re.match(r'^[ekdcb]_', k):
                continue
            tier = k[0]
            t = {'k': k, 'tier': tier, 'parent': parent,
                 'name': loc.get(k, k[2:].replace('_', ' ').title()),
                 'color': color_of(get(v, 'color')) or [128, 128, 128]}
            cap = get(v, 'capital')
            if cap:
                t['capital'] = cap
            if tier == 'b':
                pr = get(v, 'province')
                t['province'] = int(pr) if pr else None
            titles[k] = t
            if tier == 'c':
                county_order.append(k)
            walk(v, k)

    walk(lt, None)

    # county -> provinces
    county_provs = defaultdict(list)
    prov_county = {}
    for k, t in titles.items():
        if t['tier'] == 'b' and t.get('province'):
            c = t['parent']
            county_provs[c].append(t['province'])
            prov_county[t['province']] = c

    cidx = {c: i + 1 for i, c in enumerate(county_order)}   # 0 = water/none

    # --- raster
    img = Image.open(P('map_data', 'provinces.png')).convert('RGB')
    W0, H0 = img.size
    arr = np.asarray(img).astype(np.uint32)
    key = (arr[:, :, 0] << 16) | (arr[:, :, 1] << 8) | arr[:, :, 2]
    col2prov = {(r << 16) | (g << 8) | b: pid for pid, (r, g, b) in prov_color.items()}
    uniq, inv = np.unique(key, return_inverse=True)
    prov_of_uniq = np.array([col2prov.get(int(u), 0) for u in uniq], dtype=np.int32)
    prov_map = prov_of_uniq[inv].reshape(key.shape)
    del arr, key, inv

    land_mask = np.isin(prov_map, np.array(sorted(prov_county.keys())))
    ys, xs = np.nonzero(prov_map > 0)
    # bounding box of everything that is land or wasteland (not sea)
    nonsea = (prov_map > 0) & ~np.isin(prov_map, np.array(sorted(seas | lakes)))
    ys, xs = np.nonzero(nonsea)
    pad = 60
    x0, x1 = max(0, xs.min() - pad), min(W0, xs.max() + pad)
    y0, y1 = max(0, ys.min() - pad), min(H0, ys.max() + pad)
    crop = prov_map[y0:y1, x0:x1]
    ch, cw = crop.shape
    scale = TARGET_LONG_SIDE / max(cw, ch)
    W, H = int(round(cw * scale)), int(round(ch * scale))
    print('crop', (x0, y0, x1, y1), 'raster', W, H)

    # per-province pixel stats on full res (centroid, area)
    prov_ids_full = prov_map.ravel()
    counts = np.bincount(prov_ids_full, minlength=max(prov_color) + 2)
    yy, xx = np.indices(prov_map.shape)
    sx = np.bincount(prov_ids_full, weights=xx.ravel(), minlength=len(counts))
    sy = np.bincount(prov_ids_full, weights=yy.ravel(), minlength=len(counts))
    del yy, xx

    # province adjacency (full res, 4-neighbour)
    adj = defaultdict(set)

    def add_pairs(a, b):
        m = a != b
        pa, pb = a[m], b[m]
        pairs = np.unique(np.stack([np.minimum(pa, pb), np.maximum(pa, pb)], 1), axis=0)
        for p, q in pairs:
            if p and q:
                adj[int(p)].add(int(q))
                adj[int(q)].add(int(p))

    add_pairs(prov_map[:, :-1], prov_map[:, 1:])
    add_pairs(prov_map[:-1, :], prov_map[1:, :])

    # nearest-neighbour downscale to county raster
    sy_idx = (np.arange(H) / scale).astype(int) + y0
    sx_idx = (np.arange(W) / scale).astype(int) + x0
    small = prov_map[np.ix_(np.clip(sy_idx, 0, H0 - 1), np.clip(sx_idx, 0, W0 - 1))]
    lut = np.zeros(max(prov_color) + 2, dtype=np.uint16)
    nC = len(county_order)
    WASTE = nC + 1
    LAKE = nC + 2
    for pid in prov_color:
        if pid in prov_county:
            lut[pid] = cidx[prov_county[pid]]
        elif pid in lakes:
            lut[pid] = LAKE
        elif pid in seas:
            lut[pid] = 0
        else:
            lut[pid] = WASTE
    raster = lut[small]
    with gzip.open(os.path.join(out, 'ogard_map.bin.gz'), 'wb', compresslevel=9) as f:
        f.write(raster.astype('<u2').tobytes())

    # relief from heightmap (and the altitude of each county)
    ALT = None
    HGT = ALT_NORM = None
    try:
        hm = Image.open(P('map_data', 'heightmap.png'))
        hraw = np.asarray(hm).astype(np.float32)
        if hraw.ndim == 3:
            hraw = hraw.mean(axis=2)
        hraw = hraw / max(1.0, float(hraw.max())) * 255.0          # 8- or 16-bit -> 0..255
        hm = Image.fromarray(hraw.astype(np.float32), 'F')
        if hm.size != (W0, H0):
            hm = hm.resize((W0, H0))
        from PIL import ImageFilter
        hm = hm.crop((x0, y0, x1, y1)).resize((W, H), Image.BILINEAR)
        hm = Image.fromarray(np.asarray(hm).clip(0, 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(2.2))
        h = np.asarray(hm).astype(np.float32)
        # altitude of each county: mean height above the sea, 0 (coast) .. 1 (highest peaks)
        rid = raster.astype(np.int64).ravel()
        cnt = np.bincount(rid, minlength=nC + 3).astype(np.float64)
        sm = np.bincount(rid, weights=h.ravel(), minlength=nC + 3)
        mean = sm / np.maximum(cnt, 1)
        landm = mean[1:nC + 1][cnt[1:nC + 1] > 0]
        lo = float(np.percentile(landm, 1)) if landm.size else 0.0          # the lowest lands ~ sea level
        top = float(np.percentile(landm, 99.5)) if landm.size else 255.0
        ALT = np.clip((mean - lo) / max(1.0, top - lo), 0, 1)
        HGT, ALT_NORM = h, (lo, top)
        gy, gx = np.gradient(h)
        light = (-gx - gy) * 0.18                                    # light from the north-west
        relief = np.clip(215 + light * 22, 120, 255)
        relief = (relief - (h / 255.0) * 30).clip(90, 255).astype(np.uint8)
        Image.fromarray(relief, 'L').save(os.path.join(out, 'ogard_relief.jpg'), quality=72)
    except Exception as e:  # relief is optional
        print('relief skipped:', e)

    # --- province history (culture/faith/holding per barony province)
    ph = parse(read(P('history', 'provinces', 'k_generated.txt')))
    prov_hist = {}
    for k, v in ph:
        if k and k.isdigit() and isinstance(v, list):
            prov_hist[int(k)] = {'culture': get(v, 'culture'), 'faith': get(v, 'faith'),
                                 'holding': get(v, 'holding')}

    # --- regions
    regions = {}
    reg_of_duchy = {}
    for k, v in parse(read(P('map_data', 'geographical_regions', 'og_regions.txt'))):
        if k and k.startswith('og_region_'):
            ds = get(v, 'duchies') or []
            name = k.replace('og_region_', '').replace('_', ' ').title()
            regions[k] = name
            for d in bare(ds) if isinstance(ds, list) else []:
                reg_of_duchy.setdefault(d, k)

    # --- sea adjacency between counties (via shared sea zones, excluding impassable seas)
    sea_ok = seas - impassable_seas
    sea_coast = defaultdict(set)   # sea id -> counties touching
    for s in sea_ok:
        for p in adj.get(s, ()):
            if p in prov_county:
                sea_coast[s].add(prov_county[p])
    # sea zones connected to each other let fleets travel further; keep one hop
    county_sea = defaultdict(set)
    for s, cs in sea_coast.items():
        for c in cs:
            county_sea[c].add(s)

    # sea zone -> neighbouring sea zones (fleets cross one extra zone)
    sea_nb = defaultdict(set)
    for s in sea_ok:
        for q in adj.get(s, ()):
            if q in sea_ok:
                sea_nb[s].add(q)

    def centroid(c):
        provs = county_provs.get(c, [])
        a = sum(counts[p] for p in provs) or 1
        return (sum(sx[p] for p in provs) / a, sum(sy[p] for p in provs) / a)

    cent = {c: centroid(c) for c in county_order}
    max_sea_dist = 900  # full-resolution pixels
    sea_neighbours = {}
    for c in county_order:
        zones = set(county_sea.get(c, ()))
        reach = set(zones)
        for z in zones:
            reach |= sea_nb.get(z, set())
        cand = set()
        for z in reach:
            cand |= sea_coast.get(z, set())
        cand.discard(c)
        cx_, cy_ = cent[c]
        res = []
        for o in cand:
            ox, oy = cent[o]
            if math.hypot(ox - cx_, oy - cy_) <= max_sea_dist:
                res.append(cidx[o])
        sea_neighbours[c] = sorted(res)

    # --- counties
    counties = []
    for c in county_order:
        provs = county_provs.get(c, [])
        area = int(sum(counts[p] for p in provs)) or 1
        cx = sum(sx[p] for p in provs) / area if provs else 0
        cy = sum(sy[p] for p in provs) / area if provs else 0
        cap_prov = provs[0] if provs else None
        hist = prov_hist.get(cap_prov, {}) if cap_prov else {}
        cults = Counter(prov_hist.get(p, {}).get('culture') for p in provs)
        faiths = Counter(prov_hist.get(p, {}).get('faith') for p in provs)
        cults.pop(None, None); faiths.pop(None, None)
        holdings = [prov_hist.get(p, {}).get('holding') for p in provs]
        terr_all = Counter(terrain.get(p, 'plains') for p in provs)
        terr = terr_all.most_common(1)
        # a county is not one terrain: keep the mix of its provinces (the simulator has no CK3 limits)
        tmix = {t: round(n / len(provs), 3) for t, n in terr_all.most_common()} if len(terr_all) > 1 else None
        nb = set()
        for p in provs:
            for q in adj.get(p, ()):
                if q in prov_county and prov_county[q] != c:
                    nb.add(cidx[prov_county[q]])
        snb = [x for x in sea_neighbours.get(c, []) if x not in nb]
        coast = 1 if county_sea.get(c) else 0
        duchy = titles[c]['parent']
        counties.append({
            'k': c, 'name': titles[c]['name'], 'd': duchy,
            'x': round((cx - x0) * scale, 1), 'y': round((cy - y0) * scale, 1),
            'area': area, 'nprov': len(provs),
            'terrain': terr[0][0] if terr else 'plains',
            'tmix': tmix,
            'alt': round(float(ALT[cidx[c]]), 3) if ALT is not None else None,
            'culture': cults.most_common(1)[0][0] if cults else None,
            'faith': faiths.most_common(1)[0][0] if faiths else None,
            'holdings': sum(1 for h in holdings if h and h != 'none'),
            'tribal': any(h == 'tribal_holding' for h in holdings),
            'nb': sorted(nb), 'snb': snb, 'coast': coast,
            'region': reg_of_duchy.get(duchy),
        })

    # --- cultures
    cultures = {}
    heritage_names = {}
    for k, v in parse(read(P('common', 'culture', 'cultures', 'og_cultures.txt'))):
        if not k or not isinstance(v, list):
            continue
        trad = get(v, 'traditions')
        cultures[k] = {
            'name': loc.get(k, k.replace('og_', '').title()),
            'color': color_of(get(v, 'color')) or [150, 150, 150],
            'ethos': get(v, 'ethos'), 'heritage': get(v, 'heritage'),
            'language': get(v, 'language'),
            'martial': get(v, 'martial_custom'),
            'traditions': bare(trad) if isinstance(trad, list) else [],
            'names': get(v, 'name_list'),
        }
        h = get(v, 'heritage')
        if h:
            heritage_names[h] = loc.get(h + '_name', loc.get(h, h.replace('og_heritage_', '').replace('_', ' ').title()))

    # name lists
    name_lists = {}
    for k, v in parse(read(P('common', 'culture', 'name_lists', 'og_name_lists.txt'))):
        if not k or not isinstance(v, list):
            continue

        def names_from(b):
            if not isinstance(b, list):
                return []
            res = []
            for kk, vv in b:
                if kk is None and isinstance(vv, str):
                    res.append(loc.get(vv, vv))
                elif isinstance(vv, list):  # weighted groups e.g. 10 = { a b }
                    res += [loc.get(x, x) for x in bare(vv)]
            return res

        name_lists[k] = {'m': names_from(get(v, 'male_names')),
                         'f': names_from(get(v, 'female_names')),
                         'dyn': names_from(get(v, 'dynasty_names'))}
    for c in cultures.values():
        nl = name_lists.get(c.pop('names'), {})
        c['male'] = nl.get('m', [])[:120]
        c['female'] = nl.get('f', [])[:120]
        c['dyn'] = nl.get('dyn', [])[:60]

    # --- religions / faiths
    religions = {}
    for k, v in parse(read(P('common', 'religion', 'religion_types', 'og_religions.txt'))):
        if not k or not isinstance(v, list):
            continue
        docs = get_all(v, 'doctrine')
        religions[k] = {'name': loc.get(k, k), 'doctrines': docs}
    faiths = {}
    for k, v in parse(read(P('common', 'religion', 'faith_types', 'og_faiths.txt'))):
        if not k or not isinstance(v, list):
            continue
        fd = get(v, 'faith_details') or []
        rel = get(fd, 'religion')
        faiths[k] = {'name': loc.get(k, k.replace('og_', '').replace('_', ' ').title()),
                     'religion': rel, 'color': color_of(get(fd, 'color')) or [200, 200, 200],
                     'adj': loc.get(k + '_adj', '')}
    # faiths defined inline in religions
    for k, v in parse(read(P('common', 'religion', 'religion_types', 'og_religions.txt'))):
        if not k or not isinstance(v, list):
            continue
        fb = get(v, 'faiths')
        if isinstance(fb, list):
            for fk, fv in fb:
                if fk and isinstance(fv, list) and fk not in faiths:
                    faiths[fk] = {'name': loc.get(fk, fk.replace('og_', '').replace('_', ' ').title()),
                                  'religion': k, 'color': color_of(get(fv, 'color')) or [200, 200, 200],
                                  'adj': loc.get(fk + '_adj', '')}
    for r in religions.values():
        hostile = next((d for d in r['doctrines'] if d.endswith('hostility_doctrine')), None)
        r['hostility'] = hostile
        r['equal'] = 'doctrine_gender_equal' in r['doctrines']
        r['male'] = 'doctrine_gender_male_dominated' in r['doctrines']
        r['polygamy'] = 'doctrine_polygamy' in r['doctrines']
        del r['doctrines']

    # holy sites -> county
    holy = defaultdict(list)
    for k, v in parse(read(P('common', 'religion', 'holy_site_types', 'og_holy_sites.txt'))):
        if k and isinstance(v, list):
            cty = get(v, 'county')
            if cty:
                holy[k] = cty
    for k, v in parse(read(P('common', 'religion', 'faith_types', 'og_faiths.txt'))):
        if k in faiths and isinstance(v, list):
            hs = get(v, 'holy_sites')
            faiths[k]['holy'] = [holy[h] for h in (bare(hs) if isinstance(hs, list) else []) if h in holy]

    # --- races (traits)
    races = {}
    for k, v in parse(read(P('common', 'traits', 'og_race_traits.txt'))):
        if not k or not k.startswith('og_race_') or not isinstance(v, list):
            continue
        r = {'name': loc.get('trait_' + k, k.replace('og_race_', '').replace('_', ' ').title()),
             'desc': loc.get('trait_' + k + '_desc', '')}
        for stat in ('diplomacy', 'martial', 'stewardship', 'intrigue', 'learning', 'prowess',
                     'fertility', 'health', 'life_expectancy'):
            val = get(v, stat)
            if val is not None:
                r[stat] = float(val)
        races[k.replace('og_race_', '')] = r

    # culture -> race (from og_set_race_from_culture_effect)
    eff = read(P('common', 'scripted_effects', 'og_race_effects.txt'))
    body = eff.split('og_copy_race_from_mother_effect')[0]
    for m in re.finditer(r'culture\s*=\s*culture:(\w+)\s*\}\s*add_trait\s*=\s*og_race_(\w+)', body):
        if m.group(1) in cultures:
            cultures[m.group(1)]['race'] = m.group(2)
    for c in cultures.values():
        c.setdefault('race', 'human')

    # --- dynasties
    dynasties = {}
    for k, v in parse(read(P('common', 'dynasties', 'gen_dynasties.txt'))):
        if k and isinstance(v, list):
            nm = get(v, 'name', k)
            dynasties[k] = {'name': loc.get(nm, nm), 'culture': get(v, 'culture')}

    # --- characters
    chars = {}
    for k, v in parse(read(P('history', 'characters', 'gen_characters.txt'))):
        if not k or not isinstance(v, list):
            continue
        traits = get_all(v, 'trait')
        race = next((t.replace('og_race_', '') for t in traits if t.startswith('og_race_')), None)
        c = {'id': k, 'name': loc.get(get(v, 'name', ''), get(v, 'name', '?')),
             'female': get(v, 'female') == 'yes',
             'dyn': get(v, 'dynasty'), 'culture': get(v, 'culture'), 'faith': get(v, 'faith'),
             'race': race, 'traits': [t for t in traits if not t.startswith('og_')],
             'father': get(v, 'father'), 'mother': get(v, 'mother'), 'spouses': []}
        if 'og_untamed_wilds' in traits:
            c['placeholder'] = 'wilds'
        if 'og_unrisen_isles' in traits:
            c['placeholder'] = 'isles'
        for dk, dv in v:
            if dk and re.match(r'^\d+\.\d+\.\d+$', dk) and isinstance(dv, list):
                y, mth, d = parse_date(dk)
                if get(dv, 'birth') is not None:
                    c['born'] = y - AGT_OFFSET + (mth - 1) / 12 + (d - 1) / 365
                if get(dv, 'death') is not None:
                    c['died'] = y - AGT_OFFSET
                for sp in get_all(dv, 'add_spouse'):
                    c['spouses'].append(sp)
        chars[k] = c
    # mirror spouses
    for k, c in chars.items():
        for s in c['spouses']:
            if s in chars and k not in chars[s]['spouses']:
                chars[s]['spouses'].append(k)

    # --- title history (holders/lieges at start)
    th = parse(read(P('history', 'titles', 'hist_titles.txt')))
    holders = {}
    for k, v in th:
        if not k or k not in titles or not isinstance(v, list):
            continue
        entries = sorted(((parse_date(dk), dv) for dk, dv in v if dk and re.match(r'^\d+\.\d+\.\d+$', dk)),
                         key=lambda x: x[0])
        st = {}
        for (y, m, d), dv in entries:
            if y > AGT_OFFSET + 1:
                continue
            h = get(dv, 'holder')
            if h is not None:
                st['holder'] = None if h == '0' else h
            lg = get(dv, 'liege')
            if lg is not None:
                st['liege'] = None if lg == '0' else lg
        if st:
            holders[k] = st

    # --- assemble
    mod_name = 'Ogard - Age of Reckoning'
    try:
        desc = read(P('descriptor.mod'))
        mn = re.search(r'name\s*=\s*"([^"]+)"', desc); mv = re.search(r'version\s*=\s*"([^"]+)"', desc)
        if mn:
            mod_name = mn.group(1) + (' v' + mv.group(1) if mv else '')
    except OSError:
        pass
    title_list = []
    for k, t in titles.items():
        if t['tier'] == 'b':
            continue
        e = {'k': k, 't': t['tier'], 'n': t['name'], 'p': t['parent'], 'c': t['color']}
        if t.get('capital'):
            e['cap'] = t['capital']
        if k in holders:
            e['h'] = holders[k].get('holder')
            if holders[k].get('liege'):
                e['l'] = holders[k]['liege']
        title_list.append(e)

    data = {
        'version': 1,
        'source': mod_name,
        'raster': {'w': W, 'h': H, 'waste': WASTE, 'lake': LAKE},
        'counties': counties, 'titles': title_list,
        'cultures': cultures, 'heritages': heritage_names,
        'faiths': faiths, 'religions': religions, 'races': races,
        'dynasties': dynasties, 'characters': list(chars.values()),
        'regions': regions,
    }
    with open(os.path.join(out, 'ogard_data.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    apply_world_patches(out)
    from coast import apply_coast
    apply_coast(out)                         # the coast and the lakes of the height map (tools/coast.png)
    from territories import apply_territories
    apply_territories(out, small, terrain, (x0, y0, scale), HGT, ALT_NORM)   # territories that fit the borders of the world
    from geosplit import apply_geosplit
    apply_geosplit(out)                      # territories that follow rivers, crests and terrain
    from sea_zones import apply_sea_zones
    apply_sea_zones(out)                     # underwater lands (simulator-only)
    from lore_map import write_lore_map
    write_lore_map(out)                      # the nations of the Lore Bible at the end of the age
    from orkish import apply_orkish
    apply_orkish(out)                        # clean territories for the Orkish Territory
    # DISABLED (reverted by author request): from redraw import apply_redraw
    # apply_redraw(out)                        # territories of Eshkabar and the Ashen Peaks redrawn to the borders of the map
    from territory_fixes import apply_pixel_moves
    apply_pixel_moves(out)                   # pieces of land the author gave to a neighbour
    from names import apply_names
    apply_names(out)                         # Atlantean names in Ancient Greek
    from rivers import apply_rivers
    apply_rivers(out)                        # rivers (tools/rivers.png): river valleys and river borders
    from terrain import apply_terrain
    apply_terrain(out)                       # terrain of every territory (tools/terrain.png)
    from territory_fixes import apply_territory_fixes
    apply_territory_fixes(out)               # the author's hand corrections to single territories
    print('counties', len(counties), 'titles', len(title_list), 'chars', len(chars),
          'cultures', len(cultures), 'faiths', len(faiths), 'races', len(races))


def apply_world_patches(out_dir):
    """Simulator-side changes on top of the CK3 import (idempotent).
    - Fersturm (impassable in CK3) becomes a real, unowned sky land."""
    jp = os.path.join(out_dir, 'ogard_data.json')
    mp = os.path.join(out_dir, 'ogard_map.bin.gz')
    data = json.load(open(jp, encoding='utf-8'))
    if any(c['k'] == 'c_fersturm' for c in data['counties']):
        return
    W, H = data['raster']['w'], data['raster']['h']
    waste, lake = data['raster']['waste'], data['raster']['lake']
    r = np.frombuffer(gzip.open(mp).read(), dtype='<u2').reshape(H, W).copy()
    nc = len(data['counties'])
    fid = nc + 1
    ys, xs = np.nonzero(r == waste)
    r[r == lake] = nc + 3
    r[r == waste] = fid
    data['raster']['waste'] = nc + 2
    data['raster']['lake'] = nc + 3
    if len(xs):
        scale = W / 4167.0  # approx raster scale (full-res px -> raster px)
        data['counties'].append({
            'k': 'c_fersturm', 'name': 'Fersturm', 'd': 'd_fersturm', 'x': round(float(xs.mean()), 1), 'y': round(float(ys.mean()), 1),
            'area': int(len(xs) / (scale * scale)), 'nprov': 18, 'terrain': 'forest', 'culture': None, 'faith': None,
            'holdings': 1, 'tribal': False, 'nb': [], 'snb': [], 'coast': 0, 'region': 'og_region_floating_archipelagos', 'sky': 1,
        })
        data['titles'].append({'k': 'd_fersturm', 't': 'd', 'n': 'Fersturm', 'p': 'e_floating_archipelagos', 'c': [88, 96, 120], 'cap': 'c_fersturm'})
        data['titles'].append({'k': 'c_fersturm', 't': 'c', 'n': 'Fersturm', 'p': 'd_fersturm', 'c': [88, 96, 120]})
    for c in data['counties']:
        if c.get('region') == 'og_region_floating_archipelagos':
            c['sky'] = 1
            c['alt'] = 1.0           # high in the sky
            # CK3 draws the floating islands as hills and peaks because of their height; they are also forested
            if c['k'] == 'c_fersturm':
                c['terrain'] = 'forest'; c['tmix'] = None
            else:
                mix = dict(c.get('tmix') or {c['terrain']: 1.0})
                new = {}
                for t, f in mix.items():
                    if t in ('hills', 'mountains'):
                        new['forest'] = new.get('forest', 0) + f * 0.55
                        new[t] = new.get(t, 0) + f * 0.45
                    else:
                        new[t] = new.get(t, 0) + f
                new = {t: round(f, 3) for t, f in sorted(new.items(), key=lambda x: -x[1])}
                c['tmix'] = new if len(new) > 1 else None
                c['terrain'] = next(iter(new))
    with gzip.open(mp, 'wb', compresslevel=9) as f:
        f.write(r.astype('<u2').tobytes())
    with open(jp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print(__doc__)
        sys.exit(1)
    mod_dir = args[0]
    out_dir = args[1] if len(args) > 1 else os.path.join(here, '..', 'data')
    if not os.path.isdir(os.path.join(mod_dir, 'map_data')):
        sys.exit('Mod folder not found: ' + os.path.abspath(mod_dir))
    if '--yes' not in sys.argv and os.path.exists(os.path.join(out_dir, 'ogard_data.json')):
        ans = input('This will overwrite ' + os.path.abspath(out_dir) + ' with data from the mod. Continue? [y/N] ')
        if ans.strip().lower() not in ('y', 'yes', 's', 'sim'):
            sys.exit('Cancelled.')
    main(mod_dir, out_dir)
