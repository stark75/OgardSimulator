#!/usr/bin/env python3
"""
Ogard Simulator - assemble the single-file HTML.

Usage:
    python build_html.py [<data-dir> [<output.html>]]

Defaults: ../data  ->  ../Ogard Simulator.html

<data-dir> holds the simulator's own data (ogard_data.json, ogard_map.bin.gz, ogard_relief.jpg, and ogard_lore.json if present). The source files
(template.html, style.css, engine.js, ui.js) are read from ../src next to this script.
"""
import sys, os, base64, json

here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, '..', 'src')


def read(p, mode='r'):
    with open(p, mode, **({} if 'b' in mode else {'encoding': 'utf-8'})) as f:
        return f.read()


def main(build, out):
    html = read(os.path.join(src, 'template.html'))
    obj = json.loads(read(os.path.join(build, 'ogard_data.json')))
    lore_path = os.path.join(build, 'ogard_lore.json')            # the map of the nations at the end of the age (tools/lore_map.py)
    if os.path.exists(lore_path):
        obj['lore'] = json.loads(read(lore_path))
    data = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    mp = base64.b64encode(read(os.path.join(build, 'ogard_map.bin.gz'), 'rb')).decode()
    rel_path = os.path.join(build, 'ogard_relief.jpg')
    rel = base64.b64encode(read(rel_path, 'rb')).decode() if os.path.exists(rel_path) else ''
    parts = {
        '/*__CSS__*/': read(os.path.join(src, 'style.css')),
        '/*__DATA__*/': data,
        '/*__MAP__*/': mp,
        '/*__RELIEF__*/': rel,
        '/*__ENGINE__*/': read(os.path.join(src, 'engine.js')),
        '/*__UI__*/': read(os.path.join(src, 'ui.js')),
    }
    for k, v in parts.items():
        assert k in html, k
        html = html.replace(k, v)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    print('wrote', out, round(len(html) / 1e6, 2), 'MB')


if __name__ == '__main__':
    build = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'data')
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '..', 'Ogard Simulator.html')
    main(build, out)
    if len(sys.argv) <= 2:
        # the same page as index.html, the page GitHub Pages opens at the root of the site
        main(build, os.path.join(here, '..', 'index.html'))
