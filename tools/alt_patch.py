"""Patch the importer (build_data.py / import_ck3_mod.py): altitude per county from the heightmap, and the
floating islands as forests high in the sky (Fersturm only forest; Aetherea forests among its hills and peaks)."""
import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()
if "'alt':" in s:
    print('already patched', p); sys.exit(0)

def rep(a, b):
    global s
    assert s.count(a) == 1, a[:80]
    s = s.replace(a, b)

rep("""    # relief from heightmap
    try:""", """    # relief from heightmap (and the altitude of each county)
    ALT = None
    try:""")
rep("""        h = np.asarray(hm).astype(np.float32)
        gy, gx = np.gradient(h)""", """        h = np.asarray(hm).astype(np.float32)
        # altitude of each county: mean height above the sea, 0 (coast) .. 1 (highest peaks)
        rid = raster.astype(np.int64).ravel()
        cnt = np.bincount(rid, minlength=nC + 3).astype(np.float64)
        sm = np.bincount(rid, weights=h.ravel(), minlength=nC + 3)
        mean = sm / np.maximum(cnt, 1)
        landm = mean[1:nC + 1][cnt[1:nC + 1] > 0]
        lo = float(np.percentile(landm, 1)) if landm.size else 0.0          # the lowest lands ~ sea level
        top = float(np.percentile(landm, 99.5)) if landm.size else 255.0
        ALT = np.clip((mean - lo) / max(1.0, top - lo), 0, 1)
        gy, gx = np.gradient(h)""")
rep("""            'tmix': tmix,
            'culture':""", """            'tmix': tmix,
            'alt': round(float(ALT[cidx[c]]), 3) if ALT is not None else None,
            'culture':""")
# Fersturm: a forest high in the sky
rep("""'nprov': 18, 'terrain': 'mountains', 'culture': None, 'faith': None,""", """'nprov': 18, 'terrain': 'forest', 'culture': None, 'faith': None,""")
rep("""    for c in data['counties']:
        if c.get('region') == 'og_region_floating_archipelagos':
            c['sky'] = 1""", """    for c in data['counties']:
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
                c['terrain'] = next(iter(new))""")
open(p, 'w', encoding='utf-8').write(s)
print('ok', p)
