"""Fetch worldwide METAR/TAF (NOAA Aviation Weather Center bulk cache files) and US D-ATIS, write <out>/latest.json.
Public data only; nothing here identifies a flight."""
import sys,os,io,gzip,csv,json,time,urllib.request,xml.etree.ElementTree as ET,datetime
out=sys.argv[1];os.makedirs(out,exist_ok=True)
UA={'User-Agent':'FlightMaps/1.0 (personal flight briefing app; github.com/smoothtoad89)'}
def get(u,tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60) as r:return r.read()
        except Exception as e:
            err=e;time.sleep(5*(i+1))
    raise err
res={"updated":datetime.datetime.now(datetime.UTC).strftime('%Y-%m-%dT%H:%MZ'),"metar":{},"taf":{},"datis":{},"sigmet":[],"errors":[]}
try:
    raw=gzip.decompress(get('https://aviationweather.gov/data/cache/metars.cache.csv.gz')).decode('utf-8','replace')
    lines=[l for l in raw.splitlines() if l.startswith('raw_text') or (l and not l.startswith(('No errors','No warnings','ms','data source','results','errors','warnings')) and ',' in l)]
    i=next(n for n,l in enumerate(lines) if l.startswith('raw_text'))
    for row in csv.DictReader(io.StringIO('\n'.join(lines[i:]))):
        s=(row.get('station_id') or '').strip();t=(row.get('raw_text') or '').strip()
        if len(s)==4 and t:res["metar"][s]={"raw":t}
except Exception as e:res['errors'].append('metar: %s'%e)
try:
    root=ET.fromstring(gzip.decompress(get('https://aviationweather.gov/data/cache/tafs.cache.xml.gz')))
    for t in root.iter('TAF'):
        s=(t.findtext('station_id') or '').strip();r=' '.join((t.findtext('raw_text') or '').split())
        if len(s)==4 and r:res["taf"][s]={"raw":r}
except Exception as e:res['errors'].append('taf: %s'%e)
try:
    for d in json.loads(get('https://datis.clowd.io/api/all')):
        a=(d.get('airport') or '').strip();x=(d.get('datis') or '').strip()
        if a and x:res['datis'].setdefault(a,[]).append({"type":d.get('type',''),"text":x})
except Exception as e:res['errors'].append('datis: %s'%e)
try:
    sg=json.loads(get('https://aviationweather.gov/api/data/isigmet?format=json'))
    res['sigmet']=[x for x in sg if isinstance(x,dict)]
except Exception as e:res['errors'].append('isigmet: %s'%e)
# ---- Satellite IR (cloud-top coldness) from EUMETSAT EUMETView WMS ----
def wms(layer,bbox,w,h,transparent=False):
    u=('https://view.eumetsat.int/geoserver/ows?service=WMS&version=1.3.0&request=GetMap&layers=%s&styles=&crs=CRS:84&bbox=%s&width=%d&height=%d&format=image/png%s'
       %(layer,','.join(str(v) for v in bbox),w,h,'&transparent=true' if transparent else ''))
    return get(u)
def ltime(layer):
    try:
        ws,name=layer.split(':');x=get('https://view.eumetsat.int/geoserver/%s/%s/ows?service=WMS&version=1.3.0&request=GetCapabilities'%(ws,name)).decode('utf-8','replace')
        import re as _re;m=_re.search(r'<Dimension[^>]*name="time"[^>]*default="([^"]+)"',x)
        return m.group(1) if m else None
    except Exception:return None
try:
    from PIL import Image
    import io as _io
    B=[-180,-45,180,72];R=0.125;W=int((B[2]-B[0])/R);H=int((B[3]-B[1])/R)
    base=Image.open(_io.BytesIO(wms('mumi:worldcloudmap_ir108',B,W,H))).convert('LA')
    times={'global':ltime('mumi:worldcloudmap_ir108')}
    for key,layer,bb in [('meteosat_0','mtg_fd:ir105_hrfi',[-75,-45,75,72]),('meteosat_iodc','msg_iodc:ir108',[-5,-45,125,72])]:
        try:
            w=int((bb[2]-bb[0])/R);h=int((bb[3]-bb[1])/R)
            im=Image.open(_io.BytesIO(wms(layer,bb,w,h,True))).convert('LA')
            base.paste(im,(int((bb[0]-B[0])/R),int((B[3]-bb[3])/R)),im.split()[1]);times[key]=ltime(layer)
        except Exception as e:res['errors'].append('sat %s: %s'%(layer,e))
    g=base.split()[0];a=base.split()[1]
    # brighter = colder cloud top. Colour only the cold end; everything warmer is transparent.
    lut=[]
    for v in range(256):
        if v>=232:lut.append((200,20,30,215))
        elif v>=218:lut.append((240,110,0,200))
        elif v>=204:lut.append((250,200,0,175))
        elif v>=188:lut.append((120,200,235,110))
        else:lut.append((0,0,0,0))
    from PIL import ImageChops
    bands=[g.point([c[k] for c in lut]) for k in range(4)]
    bands[3]=ImageChops.multiply(bands[3],a.point(lambda v:255 if v>0 else 0))
    Image.merge('RGBA',bands).save(os.path.join(sys.argv[1],'sat.png'),optimize=True)
    res['sat']={'file':'sat.png','bbox':B,'times':times,'fetched':res['updated'],'source':'EUMETSAT EUMETView (Meteosat, multi-mission world cloud map)'}
except Exception as e:res['errors'].append('sat: %s'%e)
json.dump(res,open(os.path.join(out,'latest.json'),'w'),separators=(',',':'))
print('sigmet',len(res['sigmet']),'metar',len(res['metar']),'taf',len(res['taf']),'datis',len(res['datis']),'errors',res['errors'])
if not res['metar'] and not res['taf']:sys.exit(1)
