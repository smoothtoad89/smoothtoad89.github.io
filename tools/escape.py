#!/usr/bin/env python3
"""Add the OFP depressurisation escape procedures to a flight spec.

    python3 tools/escape.py <spec.json> <ofp.txt>

Reads every "*** DEPRESSURISATION DIVERSION ***" block (and "### DRIFTDOWN DIVERSION ###" blocks into cfg.ddps; the drift-down TOW validity into cfg.ddv = [valid t, ETOW t]) in the OFP text, matches it to
spec cfg.dps by position, and adds to each DP:
  esc: {"b": proc, "a": proc}   (before / after the DP)
  proc = {"txt": OFP wording, "kind": "back"|"fwd"|"pts", "apt": ICAO,
          "pts": [[lat, lon, name, on_route(0/1)], ...], "miss": [names not found]}
"back" = turn back along the route to origin, "fwd" = continue along the route
(the app builds those from the current position); "pts" = the listed fixes in order.
Fixes are taken from the spec waypoints (OFP coordinates), airports from spec apts,
then the small table below. Where two listed fixes are both on the filed route,
the route waypoints between them are kept, so the line follows the airway.
"""
import json, re, sys, math

APT = {  # fallback airport positions (deg) when the field is not in the spec's ladder
    'LGAV': (37.936, 23.944), 'LTCG': (40.995, 39.790), 'LBSF': (42.695, 23.406),
    'OMDB': (25.253, 55.364), 'LTFM': (41.262, 28.742), 'LTAI': (36.899, 30.800),
    'LTBA': (40.976, 28.814), 'LCLK': (34.875, 33.625), 'OJAI': (31.723, 35.993),
}
AWY = re.compile(r'^(DCT|[A-Z]{1,2}\d{1,4}[A-Z]?)$')


def gc(a, b, c, d):
    r = math.radians
    x = math.sin(r(c - a) / 2) ** 2 + math.cos(r(a)) * math.cos(r(c)) * math.sin(r(d - b) / 2) ** 2
    return 3440.065 * 2 * math.asin(math.sqrt(x))


def ll(s):  # N3829.9 E03516.0
    m = re.match(r'([NS])(\d\d)(\d\d\.\d)\s+([EW])(\d{3})(\d\d\.\d)', s)
    la = int(m[2]) + float(m[3]) / 60; lo = int(m[5]) + float(m[6]) / 60
    return (-la if m[1] == 'S' else la, -lo if m[4] == 'W' else lo)


def blocks(txt, dd=False):
    L = txt.splitlines(); out = []
    for i, l in enumerate(L):
        if dd and 'DRIFTDOWN DIVERSION' not in l:
            continue
        if not dd and 'DEPRESSURISATION DIVERSION' not in l and 'DEPRESSURIZATION DIVERSION' not in l:
            continue
        m = re.match(r'\s*DP\s+([NS]\d{4}\.\d\s+[EW]\d{5}\.\d)\s*-\s*(.*)', L[i + 1])
        if not m:
            continue
        proc = {}; key = None
        for l2 in L[i + 2:i + 12]:
            s = l2.rstrip()
            if not s.strip():
                break
            k = re.match(r'\s*(BEFORE|AFTER) DP\s*-\s*(.*)', s)
            if k:
                key = 'b' if k[1] == 'BEFORE' else 'a'; proc[key] = k[2].strip(); continue
            if key and not re.match(r'^[A-Z0-9]+\s+\d', s.strip()):
                proc[key] += s.strip()  # OFP wraps mid-word: join without a space
            else:
                break
        out.append({'pos': ll(m[1]), 'name': m[2].strip(), **proc})
    return out


def back_along(prof, dp_t, nm):  # point on the route nm before the DP (for "TUKTU PLUS 013 NM" when TUKTU has no coordinates)
    P = [p for p in prof if p['t'] <= dp_t][::-1]; acc = 0
    for a, b in zip(P, P[1:]):
        acc += gc(a['la'], a['lo'], b['la'], b['lo'])
        if acc >= nm:
            return b['la'], b['lo']
    return None


def parse(txt, dp_t, wp, apts, ref=None):
    t = txt.upper()
    m = re.search(r'TO (?:ORIGIN|DEPARTURE)\s+([A-Z]{4})', t)
    if 'TURN BACK ALONG' in t and m:
        return {'txt': txt, 'kind': 'back', 'apt': m[1], 'pts': [], 'miss': []}
    m = re.search(r'TO DESTINATION\s+([A-Z]{4})', t)
    if 'CONTINUE ALONG' in t and m:
        return {'txt': txt, 'kind': 'fwd', 'apt': m[1], 'pts': [], 'miss': []}
    t = re.sub(r'\([\d.]+\)', '', t)
    m = re.search(r'DIRECT TO\s+(\S+)', t) or re.search(r'RETURN DIRECT TO\s+(\S+)', t)
    toks = [re.sub(r'\(.*?\)', '', x) for x in (m[1] if m else '').split('.') if x]
    names = [x for x in toks if x and not AWY.match(x)]
    pts, miss, prev_i = [], [], None
    def wpi(n):  # route index of a fix, nearest in time to the DP
        c = [i for i, w in enumerate(wp) if w['n'] == n]
        return min(c, key=lambda i: abs(wp[i]['t'] - dp_t)) if c else None
    for n in names:
        i = wpi(n)
        if i is not None:
            if prev_i is not None and abs(i - prev_i) > 1:  # follow the route between two on-route fixes
                step = 1 if i > prev_i else -1
                for j in range(prev_i + step, i, step):
                    pts.append([wp[j]['la'], wp[j]['lo'], wp[j]['n'], 1])
            pts.append([wp[i]['la'], wp[i]['lo'], n, 1]); prev_i = i; continue
        prev_i = None
        a = apts.get(n)
        if a:
            pts.append([a['la'], a['lo'], n, 0]); continue
        if ref and n == ref[0] and ref[1]:
            pts.append([ref[1][0], ref[1][1], n, 1]); continue
        if n in APT:
            pts.append([APT[n][0], APT[n][1], n, 0]); continue
        miss.append(n)
    apt = names[-1] if names and re.match(r'^[A-Z]{4}$', names[-1]) else ''
    return {'txt': txt, 'kind': 'pts', 'apt': apt, 'pts': pts, 'miss': miss}


def main(spec_p, ofp_p):
    S = json.load(open(spec_p)); D = S['data']; cfg = S.setdefault('cfg', {})
    wp = [w for w in D['wp'] if 'la' in w]; apts = {a['c']: a for a in D['apts']}
    B = blocks(open(ofp_p, errors='replace').read())
    dps = cfg.get('dps') or []
    if not dps:
        print('spec has no cfg.dps')
    for d in dps:
        b = min(B, key=lambda x: gc(d['la'], d['lo'], *x['pos'])) if B else None
        if not b or gc(d['la'], d['lo'], *b['pos']) > 15:
            print('no OFP block for', d['n']); continue
        m = re.match(r'(\w+) PLUS (\d+) NM', b['name'])
        ref = (m[1], back_along(D.get('prof', []), d['t'], int(m[2]))) if m else None
        d['esc'] = {k: parse(b[k], d['t'], wp, apts, ref) for k in ('b', 'a') if k in b}
        for k, v in d['esc'].items():
            print(d['n'], k, v['kind'], v['apt'], [p[2] for p in v['pts']], ('MISSING ' + ','.join(v['miss'])) if v['miss'] else '')
    # drift-down (engine failure) DPs: a separate sequence, RAIG H1.2.2.4
    txt = open(ofp_p, errors='replace').read(); prof = D.get('prof', [])
    dd = []
    for b in blocks(txt, dd=True):
        p = min(prof, key=lambda x: gc(x['la'], x['lo'], *b['pos'])) if prof else None
        d = {'la': b['pos'][0], 'lo': b['pos'][1], 'n': b['name'].replace(' PLUS ', ' + '), 't': p['t'] if p else None, 'k': 'dd'}
        m = re.match(r'(\w+) PLUS (\d+) NM', b['name'])
        ref = (m[1], back_along(prof, d['t'], int(m[2]))) if m and d['t'] is not None else None
        d['esc'] = {k: parse(b[k], d['t'] or 0, wp, apts, ref) for k in ('b', 'a') if k in b}
        dd.append(d); print('DRIFTDOWN', d['n'], {k: (v['kind'], v['apt'], v['miss']) for k, v in d['esc'].items()})
    if dd: cfg['ddps'] = dd
    else: cfg.pop('ddps', None)
    mv = re.search(r'VALID FOR TAKEOFF WEIGHT UP TO\s+(\d+)\s*KG', txt); me = re.search(r'^ETOW\s+(\d+)', txt, re.M)
    if mv and me: cfg['ddv'] = [int(mv.group(1)) / 1000, int(me.group(1)) / 1000]
    try:  # Reference link to RAIG H1/H2 (encrypted ref; file id only)
        r = json.load(open('/home/claude/flightmaps_plain/refs.json')).get('raigh')
        if r: cfg['raig'] = {'file': r['file'], 'title': r['title'], 'tabs': r.get('tabs', '')}
        r = json.load(open('/home/claude/flightmaps_plain/refs.json')).get('fcomlim')
        if r: cfg['fcom'] = {'file': r['file'], 'title': r['title'], 'tabs': r.get('tabs', '')}
    except Exception: pass
    json.dump(S, open(spec_p, 'w'), ensure_ascii=False)


if __name__ == '__main__':
    main(*sys.argv[1:3])
