"""Build tools/fir_path.txt, tools/fir_poly.json (per-FIR outlines) (simplified FIR boundary outlines in map units) and tools/fir_labels.json
from VATSpy Boundaries.geojson (CC BY-SA 4.0, VATSIM community data: approximate, not official).
Usage: python3 fir_lines.py Boundaries.geojson"""
import json, math, sys, os
K = math.cos(math.radians(32)); P = lambda la, lo: ((lo-27)*K*10, -la*10)
def dp(pts, tol):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1e-9
    i, dm = 0, 0
    for k in range(1, len(pts)-1):
        d = abs(dy*pts[k][0]-dx*pts[k][1]+b[0]*a[1]-b[1]*a[0])/L
        if d > dm: i, dm = k, d
    if dm > tol: return dp(pts[:i+1], tol)[:-1] + dp(pts[i:], tol)
    return [a, b]
g = json.load(open(sys.argv[1])); path = []; labels = {}; poly_by = {}
for f in g['features']:
    fid = f['properties'].get('id', '')
    if '-' in fid: continue
    labels[fid] = [round(float(f['properties'].get('label_lat', 0)), 2), round(float(f['properties'].get('label_lon', 0)), 2)]
    for poly in f['geometry']['coordinates']:
        for ring in poly:
            pts = [P(la, lo) for lo, la in ring]
            h = len(pts)//2
            s = dp(pts[:h+1], 0.6)[:-1] + dp(pts[h:], 0.6)
            if len(s) < 3: continue
            ring = 'M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in s) + 'Z'
            path.append(ring); poly_by[fid] = poly_by.get(fid, '') + ring
T = os.path.dirname(os.path.abspath(__file__))
open(os.path.join(T, 'fir_path.txt'), 'w').write(''.join(path))
json.dump(labels, open(os.path.join(T, 'fir_labels.json'), 'w'), separators=(',', ':'))
json.dump(poly_by, open(os.path.join(T, 'fir_poly.json'), 'w'), separators=(',', ':'))  # per-FIR outline, for highlighting one FIR
print(len(path), 'rings', len(''.join(path)), 'chars', len(labels), 'labels')
