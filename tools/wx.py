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
json.dump(res,open(os.path.join(out,'latest.json'),'w'),separators=(',',':'))
print('sigmet',len(res['sigmet']),'metar',len(res['metar']),'taf',len(res['taf']),'datis',len(res['datis']),'errors',res['errors'])
if not res['metar'] and not res['taf']:sys.exit(1)
