"""Build an SVG path (map units of the Flight Maps projection) for all countries from world-atlas countries-110m TopoJSON."""
import json,math,sys,os
t=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'countries-110m.json'))
sx,sy=t['transform']['scale'];tx,ty=t['transform']['translate']
arcs=[]
for a in t['arcs']:
    x=y=0;pts=[]
    for dx,dy in a:x+=dx;y+=dy;pts.append((x*sx+tx,y*sy+ty))
    arcs.append(pts)
def ring(ix):
    out=[]
    for i in ix:
        p=arcs[i] if i>=0 else arcs[~i][::-1]
        out+= p if not out else p[1:]
    return out
K=math.cos(32*math.pi/180)
P=lambda lo,la:((lo-27)*K*10,-la*10)
geoms=t['objects']['countries']['geometries'];d=[]
for g in geoms:
    polys=g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']] if g['type']=='Polygon' else []
    for poly in polys:
        for r in poly:
            pts=ring(r);
            if len(pts)<3 or max(la for lo,la in pts)<-55:continue
            u=[pts[0]]
            for lo,la in pts[1:]:
                pl=u[-1][0]
                while lo-pl>180:lo-=360
                while lo-pl<-180:lo+=360
                u.append((lo,la))
            pts=u
            q=[P(lo,la) for lo,la in pts];s='M'+'L'.join('%.1f %.1f'%xy for xy in q)+'Z';d.append(s)
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'world_path.txt'),'w').write(''.join(d));print(len(d),'rings',len(''.join(d))//1024,'KB')
