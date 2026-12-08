"""Build tools/runways.json from OurAirports (public domain): runways (>= 6000 ft) and elevation for every airport
in the OM-C 12.2.5 table. Usage: python3 runways.py <ourairports-data dir> <omc.xlsx>
Output: {ICAO: {"e": elevation_ft, "r": [[le_ident, le_hdg_true, le_lat, le_lon, he_ident, he_hdg_true, he_lat, he_lon, length_ft, closed], ...]}}"""
import csv, json, math, os, sys
import openpyxl
D, X = sys.argv[1], sys.argv[2]
ws = openpyxl.load_workbook(X, data_only=True)['Aerodrome Authorisation']
WANT = {r[0] for r in ws.iter_rows(min_row=3, values_only=True) if r[0] and len(str(r[0])) == 4}
ap = {}
for r in csv.DictReader(open(os.path.join(D, 'airports.csv'), encoding='utf-8')):
    i = r['icao_code'] or r['ident']
    if i in WANT: ap[r['id']] = (i, int(float(r['elevation_ft'] or 0)))
def brg(a, b, c, d):
    y = math.sin(math.radians(d-b))*math.cos(math.radians(c)); x = math.cos(math.radians(a))*math.sin(math.radians(c))-math.sin(math.radians(a))*math.cos(math.radians(c))*math.cos(math.radians(d-b))
    return (math.degrees(math.atan2(y, x))+360) % 360
out = {}
f = lambda v: float(v) if v not in ('', None) else None
for r in csv.DictReader(open(os.path.join(D, 'runways.csv'), encoding='utf-8')):
    if r['airport_ref'] not in ap: continue
    L = int(float(r['length_ft'] or 0))
    if L < 6000 or not r['le_ident'] or not r['he_ident'] or r['le_ident'].startswith('H'): continue
    la1, lo1, la2, lo2 = f(r['le_latitude_deg']), f(r['le_longitude_deg']), f(r['he_latitude_deg']), f(r['he_longitude_deg'])
    h1, h2 = f(r['le_heading_degT']), f(r['he_heading_degT'])
    if h1 is None and None not in (la1, lo1, la2, lo2): h1 = brg(la1, lo1, la2, lo2)
    if h1 is None:
        try: h1 = int(''.join(c for c in r['le_ident'] if c.isdigit()))*10
        except ValueError: continue
    if h2 is None: h2 = (h1+180) % 360
    i, e = ap[r['airport_ref']]
    o = out.setdefault(i, {'e': e, 'r': []})
    rd = lambda v: round(v, 4) if v is not None else None
    o['r'].append([r['le_ident'], round(h1), rd(la1), rd(lo1), r['he_ident'], round(h2), rd(la2), rd(lo2), L, int(r['closed'] or 0)])
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'runways.json'), 'w'), separators=(',', ':'))
print(len(WANT), 'table airports;', len(out), 'with runways;', os.path.getsize(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'runways.json')), 'bytes')
