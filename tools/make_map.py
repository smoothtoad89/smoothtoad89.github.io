"""Fill tools/map_template.html with one flight's data -> a map page ready for build_app.py add.
Usage: python3 make_map.py spec.json out.html
spec.json: {"title","h1","sub",
  "verdicts":[{"label":"Departure","verdict":"NO|POSSIBLE|YES","text":"..."}],
  "data":{D object: TO, apts[], prof[], wp[] (each wp may carry "m": OFP MORA in hundreds of ft) - see SKILL.md} or "data_file":"path",
  "notams":[{"g","p","id","w","x"}], "areas":[{"id","label","pts":[[lat,lon],...]}],
  "firs":[["FIR",eet_min],...],
  "cfg":{"risk":[eet_from,eet_to] or null,"riskLabel":"","dp":[lat,lon,"label"] or null,"wpl":["WPT",...],"xw":{"ICAO":[eet_from,eet_to]},
         "xf":extra_fuel_t_or_null,"dps":[{"la","lo","n":"SULAK + 202 NM","b":"before-DP action","a":"after-DP action","t":eet_min}],"pkgLabel":"Package (LIDO 0959Z)","liveLabel":"Live, fetched ~1000Z"},
  "footer":"sources, exclusions and caveats (plain text)"}"""
import json,sys,html,os
spec=json.load(open(sys.argv[1]));t=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'map_template.html'),encoding='utf-8').read()
D=spec.get('data') or json.load(open(spec['data_file']))
C={'ok':'var(--ok)','warn':'var(--warn)','bad':'var(--bad)'}
V={'NO':'ok','POSSIBLE':'warn','YES':'bad'}
verd='\n'.join(f'<div class="vc" style="--c:{C[V.get(v["verdict"].upper(),"warn")]}"><b>{html.escape(v["label"])} · {html.escape(v["verdict"].upper())}</b>{html.escape(v["text"])}</div>' for v in spec.get('verdicts',[]))
cfg={'risk':None,'riskLabel':'','dp':None,'wpl':[w['n'] for w in D.get('wp',[])],'xw':{}};cfg.update(spec.get('cfg',{}))
js=lambda o:json.dumps(o,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
for k,v in {'{{TITLE}}':html.escape(spec['title']),'{{H1}}':html.escape(spec['h1']),'{{SUB}}':html.escape(spec.get('sub','')),'{{VERDICTS}}':verd,'{{STATIC}}':'',
            '{{DATA}}':js(D),'{{NOTAMS}}':js(spec.get('notams',[])),'{{AREAS}}':js(spec.get('areas',[])),'{{CFG}}':js(cfg),'{{FIRS}}':js(spec.get('firs',[])),'{{FOOTER}}':html.escape(spec.get('footer','Built from the OFP package. Distances are great-circle estimates (±5 NM) for situational awareness, not for navigation. Coastlines: Natural Earth.'))}.items():
    assert k in t,k;t=t.replace(k,v)
open(sys.argv[2],'w',encoding='utf-8').write(t);print('wrote',sys.argv[2],len(t))
