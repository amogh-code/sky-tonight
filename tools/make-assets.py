"""Builds the small fixed files in assets/ from public star, place and Earth data.

usage: python3 -I tools/make-assets.py D3_CELESTIAL_DATA_DIR CITY_JSON EARTH_DAY.jpg EARTH_NIGHT.jpg OUT_DIR
"""
import json, math, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

stars_dir, city_json, day, night, out = map(Path, sys.argv[1:6])
out.mkdir(exist_ok=True)

# Stars: right ascension, declination (J2000), magnitude, colour. 6 bytes each.
feats = json.load(open(stars_dir / 'stars.8.json'))['features']
rows = []
for f in feats:
    ra, dec = f['geometry']['coordinates'][:2]
    mag = float(f['properties']['mag'])
    try: bv = float(f['properties']['bv'])
    except (TypeError, ValueError): bv = 0.6
    if mag <= 6.6: rows.append((mag, ra % 360, dec, bv, f['id']))
rows.sort()
with open(out / 'stars.bin', 'wb') as fh:
    for mag, ra, dec, bv, _ in rows:
        fh.write(struct.pack('<HhBB', round(ra / 360 * 65536) % 65536, round(dec / 90 * 32767),
                             round((mag + 2) * 25), max(0, min(255, round((bv + .5) * 85)))))
print(len(rows), 'stars')

names = json.load(open(stars_dir / 'starnames.json'))
bright = []
for mag, ra, dec, bv, hip in rows[:120]:
    n = names.get(str(hip), {}).get('name')
    if n and mag < 2.1: bright.append([n, round(ra, 3), round(dec, 3), mag])
lines = []
for f in json.load(open(stars_dir / 'constellations.lines.json'))['features']:
    for part in f['geometry']['coordinates']:
        lines.append([round(v, 2) for p in part for v in (p[0] % 360, p[1])])
cons = []
for f in json.load(open(stars_dir / 'constellations.json'))['features']:
    p = f['properties']
    if str(p.get('rank')) in ('1', '2'):
        c = f['geometry']['coordinates']
        cons.append([p['name'], round(c[0] % 360, 1), round(c[1], 1)])
json.dump({'names': bright, 'lines': lines, 'cons': cons}, open(out / 'sky.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(bright), 'named stars', len(lines), 'lines', len(cons), 'constellations')

# The Milky Way is made by milky-way.py from NASA's Deep Star Maps.

# Earth by day and by night (NASA Blue Marble and Black Marble).
for src, name in ((day, 'earth-day'), (night, 'earth-night')):
    im = Image.open(src).convert('RGB')
    im.save(out / f'{name}-4k.jpg', quality=80)
    im.resize((2048, 1024), Image.LANCZOS).save(out / f'{name}.jpg', quality=80)

# Places: name|country|lat|lon|zone|population in thousands, biggest first.
cities = json.load(open(city_json)); zones = sorted({c['timezone'] for c in cities if c.get('timezone')})
fix = {'Bangalore': 'Bengaluru', 'Mysore': 'Mysuru', 'Mangalore': 'Mangaluru'}
seen, txt = set(), [','.join(zones)]
for c in sorted(cities, key=lambda c: -(c.get('pop') or 0)):
    n = fix.get(c['city'], c['city']); k = (n, c['iso2'], round(c['lat']))
    if not c.get('timezone') or k in seen: continue
    seen.add(k)
    txt.append(f"{n}|{c['iso2']}|{c['lat']:.2f}|{c['lng']:.2f}|{zones.index(c['timezone'])}|{round((c.get('pop') or 0) / 1000)}")
(out / 'places.txt').write_text('\n'.join(txt), encoding='utf-8')
print(len(txt) - 1, 'places')
