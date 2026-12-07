// ---- Live weather (Flight Maps app): wx/latest.json is rebuilt every 15 min by the site's GitHub workflow ----
var LW=null,LWC='flightmaps-v4';
function lwIss(s){const m=String(s||'').match(/\b(\d{6})Z?\b/);return m?m[1]:''}
function lwHl(s){return esc(s).replace(/\b(VRB|\d{3})(\d{2,3})G(\d{2,3})KT\b/g,(w,d,v,g)=>+g>=25?'<mark>'+w+'</mark>':w)
 .replace(/(^|\s)([+-]?(?:VC)?(?:TS\w*|FZ\w+|\w*SN|\+\w+|FG|BCFG|SQ|FC|SS|DS)|CB|TCU|(?:FEW|SCT|BKN|OVC)\d{3}(?:CB|TCU)|(?:BKN|OVC|VV)00[0-4]\w*)(?=\s|$)/g,'$1<mark>$2</mark>')}
function lwT(s){const m=String(s||'').match(/\b(\d{2})(\d{2})(\d{2})Z\b/);if(!m)return null;const n=new Date();let d=new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),+m[1],+m[2],+m[3]));if(d-n>2*864e5)d=new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth()-1,+m[1],+m[2],+m[3]));return {hm:m[2]+m[3]+'Z',d}}
function lwOld(t){if(!t)return'';const m=Math.max(0,Math.round((Date.now()-t.d)/60000));return m<60?m+' min old':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min old'}
function lwStamp(lab,raw,lim){const t=lwT(raw);if(!t)return lab;const late=(Date.now()-t.d)>lim*60000;return `${lab} ${t.hm} <span style="color:${late?'var(--warn)':'var(--mute)'}">· ${lwOld(t)}</span>`}
function lwAgo(){if(!LW)return'';const m=Math.round((Date.now()-Date.parse(LW.updated.replace('Z',':00Z')))/60000);return m<1?'just now':m<120?m+' min ago':Math.round(m/60)+' h ago'}
const LWRE=/(^|\s)([+-]?(?:VC)?(?:TS\w*|FZ\w+|\w*SN|\+\w+|FG|BCFG|SQ|FC|SS|DS)|CB|TCU|(?:FEW|SCT|BKN|OVC)\d{3}(?:CB|TCU)|(?:BKN|OVC|VV)00[0-4]\w*)(?=\s|$)/g;
function lwHaz(s){const o=new Set();String(s||'').replace(/\b(?:VRB|\d{3})\d{2,3}G(\d{2,3})KT\b/g,(w,g)=>{if(+g>=25)o.add('G'+g);return w});String(s||'').replace(LWRE,(w,a,b)=>{o.add(b.replace(/^(?:FEW|SCT|BKN|OVC)\d{3}/,''));return w});return o}
function lwNew(a){const t=LW&&LW.taf[a.c];if(!t)return null;const b=lwIss(a.lt||a.pt);if(!b||lwIss(t.raw)===b)return null;
 const old=lwHaz(a.lt||a.pt),add=[...lwHaz(t.raw)].filter(x=>!old.has(x));
 return {add,amd:/\b(AMD|COR)\b/.test(t.raw),iss:lwIss(t.raw),was:b}}
function lwBar(st){let b=$('#lwbar');if(!b){$('#gpsbar').insertAdjacentHTML('beforebegin','<div id="lwbar" class="gpsbar" style="display:flex;justify-content:space-between;align-items:center;gap:8px"></div>');b=$('#lwbar')}
 const old=LW&&(Date.now()-Date.parse(LW.updated.replace('Z',':00Z')))>3*3600e3;
 b.innerHTML=`<span><b>Live weather</b> · ${LW?'issued data '+LW.updated.slice(11,16)+'Z, '+lwAgo()+(LW.via==='relay'?' (direct from NOAA)':''):'none saved yet'}${window.lwChecked?' · last checked '+window.lwChecked:''}${old?' <span style="color:var(--warn)">(old — no connection)</span>':''}${st?' · '+st:''}<br><span style="color:var(--mute);font-size:13px">Latest METAR/TAF (and US D-ATIS) in each field’s view. Verdicts and colours stay as briefed.</span></span><button id="lwr" style="min-height:40px">↻</button>`;
 $('#lwr').onclick=()=>lwLoad(true)}
async function lwLoad(manual){lwBar('updating…');let got=null;
 let net=false;for(const u of ['https://raw.githubusercontent.com/smoothtoad89/smoothtoad89.github.io/wx/latest.json','wx/latest.json']){try{const r=await fetch(u+'?t='+Date.now(),{cache:'no-store'});net=true;if(r.ok){const j=await r.json();if(j&&j.updated&&(!got||j.updated>got.updated))got=j}}catch(e){}}
 if(got){try{(await caches.open(LWC)).put('wx/latest.json',new Response(JSON.stringify(got),{headers:{'Content-Type':'application/json'}}))}catch(e){}}
 try{got=await lwRelay(got)}catch(e){}
 window.lwChecked=new Date().toISOString().slice(11,19)+'Z';
 const fresh=!!got;if(!got){try{const m=await (await caches.open(LWC)).match('wx/latest.json');if(m)got=await m.json()}catch(e){}}
 if(got&&got.updated)LW=got;lwBar(fresh?'':(net?'weather file unavailable, showing last saved':'no connection, showing last saved'));update();if(tab==='field')renderField()}
var _lwRF=renderField;renderField=function(){_lwRF();const a=A[sel];if(!a||!LW)return;const m=LW.metar[a.c],t=LW.taf[a.c],da=LW.datis[a.c];
 let h=`<div class="k" style="margin-top:10px;font-weight:700">Live (fetched ${LW.updated.slice(11,16)}Z, ${lwAgo()})</div>`;
 if(m)h+=`<div class="k">${lwStamp('METAR',m.raw,90)}</div><pre>${lwHl(m.raw)}</pre>`;
 if(t){const n=lwNew(a);if(n)h+=n.add.length?`<div class="k" style="color:var(--warn);font-weight:700">Newer TAF (${n.iss}Z${n.amd?', amended':''}) adds: ${esc(n.add.join(', '))}</div>`:`<div class="k">Newer TAF ${n.iss}Z${n.amd?' (amended)':''} \u2014 no new hazards vs briefed ${n.was}Z</div>`;h+=`<div class="k">${lwStamp('TAF issued',t.raw,9*60)}</div><pre>${lwHl(t.raw)}</pre>`}
 if(da)da.forEach(x=>{h+=`<div class="k">D-ATIS${x.type?' ('+esc(x.type)+')':''}</div><pre>${esc(x.text)}</pre>`});
 if(!m&&!t)h+='<p class="k">No live report for this field.</p>';
 $('#pane').insertAdjacentHTML('beforeend',h)};
var _lwRN=renderNear;renderNear=function(){_lwRN();if(!LW)return;document.querySelectorAll('#pane .row[data-c]').forEach(r=>{const a=A[r.dataset.c],n=a&&lwNew(a),sp=r.children[1];if(!a||!sp||r.querySelector('.lwt'))return;const mm=LW.metar[a.c],tt=LW.taf[a.c],mt=mm&&lwT(mm.raw),ts=tt&&lwT(tt.raw);
 if(mt||ts)sp.insertAdjacentHTML('beforeend',`<small class="lwt">Live: ${mt?'METAR '+mt.hm+' ('+lwOld(mt).replace(' old','')+')':'no METAR'} · ${ts?'TAF '+ts.hm:'no TAF'}</small>`);if(!n)return;
 const sm=sp.querySelector('small'),h=n.add.length?`<span class="lwn tag" style="color:var(--warn);border-color:var(--warn);white-space:nowrap">\u26a0 new TAF: ${esc(n.add.slice(0,3).join(' '))}</span>`:(n.amd?'<span class="lwn tag" style="white-space:nowrap">TAF AMD</span>':'');
 if(h)(sm?sm.insertAdjacentHTML('beforebegin',' '+h):sp.insertAdjacentHTML('beforeend',' '+h))})};
(function(){const s=document.createElement('style');s.textContent='mark{background:#ffd6d6;color:#8a0000;border-radius:3px;padding:0 2px}html,body{overflow-x:hidden}pre{overflow-wrap:anywhere}#lwbar>span{min-width:0}';document.head.appendChild(s)})();
setTimeout(()=>lwLoad(),0);setInterval(()=>lwLoad(),15*60e3);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&LW&&Date.now()-Date.parse(LW.updated.replace('Z',':00Z'))>15*60e3)lwLoad()});addEventListener('online',()=>lwLoad());
// ---- Tap a shaded NOTAM area: open the NOTAMs tab filtered to that NOTAM ----
function areaId(el){const t=(el.getAttribute('data-id')||(el.querySelector('title')||{}).textContent||'');const m=t.match(/\b([A-Z]\d{3,5}(?:\/\d{2})?)\b/);return m?m[1]:''}
svg.addEventListener('pointerup',e=>{if(moved)return;const t=document.elementFromPoint(e.clientX,e.clientY);if(!t||!t.classList||!t.classList.contains('area'))return;
 const id=areaId(t);svg.querySelectorAll('.area').forEach(a=>a.classList.toggle('asel',a===t));setTab('notam');const q=$('#q');if(q&&id){q.value=id;renderNot()}
 const p=$('#pane');p.insertAdjacentHTML('afterbegin',`<p class="k" style="color:var(--bad);font-weight:700;margin:0 0 6px">Shaded area tapped: NOTAM ${esc(id||'(no id)')}. Clear the search box to see all NOTAMs.</p>`);p.scrollTop=0;
 if(innerWidth<=900)p.scrollIntoView({behavior:'smooth',block:'start'})});
(function(){const s=document.createElement('style');s.textContent='.area{cursor:pointer}.area.asel{fill-opacity:.32;stroke-width:2.4}';document.head.appendChild(s)})();
// ---- SIGMETs on the map (from wx/latest.json, refreshed with the weather) ----
var SG=[],gsg=document.createElementNS(NS,'g');ga.parentNode.insertBefore(gsg,ga);
const SGC={TS:'#d6301f',TURB:'#d98200',ICE:'#2a7de1',VA:'#8e44ad',MTW:'#5b6b7a',TC:'#b0006b',DS:'#a0662b',SS:'#a0662b',RDOACT:'#333'};
const FDATE=Date.parse((document.documentElement.dataset.fdate||new Date().toISOString().slice(0,10))+'T00:00:00Z')/1000;
const sgT=m=>FDATE+(D.TO+m)*60;
const zs=s=>new Date(s*1000).toISOString().slice(11,16).replace(':','')+'Z';
function sgRings(x){const c=x.coords;if(!Array.isArray(c)||!c.length)return[];return Array.isArray(c[0])?c:[c]}
function pip(la,lo,r){let i,j,ins=false;for(i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if(((a.lat>la)!==(b.lat>la))&&(lo<(b.lon-a.lon)*(la-a.lat)/(b.lat-a.lat)+a.lon))ins=!ins}return ins}
function sgCross(s){let a=null,b=null;for(const p of D.prof){const t=sgT(p.t);if(t<s.validTimeFrom||t>s.validTimeTo)continue;if(s._r.some(r=>pip(p.la,p.lo,r))){if(a==null)a=p.t;b=p.t}}return a==null?null:[a,b]}
function sgFL(v){return v==null?'SFC':v===0?'SFC':'FL'+String(Math.round(v/100)).padStart(3,'0')}
function sgBuild(){gsg.innerHTML='';SG=[];if(!LW||!Array.isArray(LW.sigmet))return;
 LW.sigmet.forEach(s=>{const r=sgRings(s).filter(r=>r.length>2&&true);if(!r.length)return;
  s._r=r;s._x=sgCross(s);s._i=SG.length;SG.push(s);const col=SGC[s.hazard]||'#5b6b7a';
  r.forEach(rr=>{const el=document.createElementNS(NS,'polygon');el.setAttribute('points',rr.map(p=>P(p.lat,p.lon).join(',')).join(' '));el.setAttribute('class','sig');el.dataset.i=s._i;el.style.setProperty('--c',col);gsg.appendChild(el)})});
 sgStyle()}
function sgStyle(){const t=sgT(T);gsg.querySelectorAll('.sig').forEach(el=>{const s=SG[el.dataset.i];el.classList.toggle('off',!(t>=s.validTimeFrom&&t<=s.validTimeTo))})}
function sgShow(i){const s=SG[i];if(!s)return;tab='sig';document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected','false'));
 const t=sgT(T),on=t>=s.validTimeFrom&&t<=s.validTimeTo,col=SGC[s.hazard]||'#5b6b7a';
 $('#pane').innerHTML=`<h3 style="color:${col}">SIGMET · ${esc((s.qualifier?s.qualifier+' ':'')+s.hazard)}</h3>
 <div>${esc(s.firName||s.firId||'')} · series ${esc(s.seriesId||'')}</div>
 <div class="k" style="margin-top:6px">Levels</div><div class="nm">${sgFL(s.base)} – ${sgFL(s.top)}</div>
 <div class="k">Valid</div><div class="nm">${zs(s.validTimeFrom)} – ${zs(s.validTimeTo)}</div><div style="color:${on?"var(--bad)":"var(--mute)"}">${on?"Valid":"Not valid"} at EET ${fmt(T)} (${zt(T)}) on the slider</div>
 ${s.dir&&s.dir!=='-'?`<div class="k">Movement</div><div>${esc(s.dir)} ${esc(s.spd)} kt · ${esc(s.chng||'')}</div>`:''}
 <p style="margin:8px 0;font-weight:700;color:${s._x?'var(--bad)':'var(--ok)'}">${s._x?`Planned route passes through it at EET ${fmt(s._x[0])}–${fmt(s._x[1])} (${zt(s._x[0])}–${zt(s._x[1])}) while valid`:'Planned route does not pass through it while it is valid'}</p>
 <pre>${esc(s.rawSigmet||'')}</pre><p class="k">Shown from the latest weather update (${LW.updated.slice(11,16)}Z). Levels not checked against your flight level.</p>`;
 gsg.querySelectorAll('.sig').forEach(e=>e.classList.toggle('ssel',e.dataset.i==i));const p=$('#pane');p.scrollTop=0;if(innerWidth<=900)p.scrollIntoView({behavior:'smooth',block:'start'})}
svg.addEventListener('pointerup',e=>{if(moved)return;const el=document.elementFromPoint(e.clientX,e.clientY);if(el&&el.classList&&el.classList.contains('sig'))sgShow(+el.dataset.i)});
var _sgU=update;update=function(){_sgU();sgStyle()};
var _sgL=lwLoad;lwLoad=async function(m){await _sgL(m);sgBuild();const n=SG.filter(s=>s._x).length;const b=$('#lwbar');if(b&&SG.length){const sp=b.querySelector('span');sp.insertAdjacentHTML('beforeend',`<br><span style="font-size:13px"><b>SIGMETs:</b> ${SG.length} on the map${n?`, <b style="color:var(--bad)">${n} on your route while valid</b>`:', none on your route while valid'} · tap one for details</span>`)}};
(function(){const s=document.createElement('style');s.textContent='.sig{fill:var(--c);fill-opacity:.13;stroke:var(--c);stroke-width:1.6;vector-effect:non-scaling-stroke;cursor:pointer}.sig.off{fill-opacity:.04;stroke-opacity:.45;stroke-dasharray:2 3}.sig.ssel{fill-opacity:.3;stroke-width:2.6}';document.head.appendChild(s)})();
sgBuild();
// ---- Satellite IR layer (cold cloud tops), from wx branch sat.png ----
var SAT={on:true,url:null},gsat=document.createElementNS(NS,'g');gsat.setAttribute('id','gsat');gg.parentNode.insertBefore(gsat,gg.nextSibling);
const SATURL='https://raw.githubusercontent.com/smoothtoad89/smoothtoad89.github.io/wx/sat.png';
async function satLoad(){if(!LW||!LW.sat)return;let blob=null;const c=await caches.open(LWC).catch(()=>null);
 try{const r=await fetch(SATURL+'?t='+encodeURIComponent(LW.sat.fetched),{cache:'no-store'});if(r.ok){blob=await r.blob();if(c)c.put('wx/sat.png',new Response(blob));try{localStorage.setItem('fm_sat_meta',JSON.stringify(LW.sat))}catch(e){}}}catch(e){}
 if(!blob&&c){const m=await c.match('wx/sat.png');if(m)blob=await m.blob()}
 if(!blob)return;if(SAT.url)URL.revokeObjectURL(SAT.url);SAT.url=URL.createObjectURL(blob);satDraw()}
function satDraw(){gsat.innerHTML='';if(!SAT.on||!SAT.url||!LW||!LW.sat)return;const b=LW.sat.bbox,[x0,y0]=P(b[3],b[0]),[x1,y1]=P(b[1],b[2]);
 const im=document.createElementNS(NS,'image');im.setAttribute('href',SAT.url);im.setAttribute('x',x0);im.setAttribute('y',y0);im.setAttribute('width',x1-x0);im.setAttribute('height',y1-y0);im.setAttribute('preserveAspectRatio','none');im.setAttribute('opacity','.9');im.style.pointerEvents='none';gsat.appendChild(im)}
function satTimes(){if(!LW||!LW.sat||!LW.sat.times)return'';const t=LW.sat.times,f=v=>v?v.slice(11,16).replace(':','')+'Z':'?';return `Meteosat ${f(t.meteosat_0||t.meteosat_iodc)}${t.global?' · rest of world '+f(t.global):''}`}
(function(){const zb=document.querySelector('.zb');if(!zb)return;const b=document.createElement('button');b.id='satb';b.textContent='SAT';b.title='Satellite: cold cloud tops';b.style.cssText='font-size:11px;font-weight:700';b.className='on';zb.insertBefore(b,$('#zf'));
 b.addEventListener('click',()=>{SAT.on=!SAT.on;b.classList.toggle('on',SAT.on);satDraw()});
 const s=document.createElement('style');s.textContent='#satb.on{background:#0a84ff;color:#fff;border-color:#0a84ff}';document.head.appendChild(s)})();
var _satL=lwLoad;lwLoad=async function(m){await _satL(m);await satLoad();const b=$('#lwbar');if(b&&LW&&LW.sat){const sp=b.querySelector('span');sp.insertAdjacentHTML('beforeend',`<br><span style="font-size:13px"><b>Satellite (SAT):</b> ${satTimes()} · cloud tops colder than −33 °C: <span style="color:#0050ff">■</span> −35 <span style="color:#00ffff">■</span> −45 <span style="color:#ffff00">■</span> −55 <span style="color:#ff2000">■</span> −65 <span style="color:#780000">■</span> −73 °C. Red/dark red: very cold tops, deep convection (CB) likely. Covers 70°W–110°E</span>`)}};
// ---- Traffic (ADS-B) via the Cloudflare relay in config.json ----
var TF={on:false,base:'',ac:[],t:0,src:'',err:'',timer:null},gtf=document.createElementNS(NS,'g');gtf.setAttribute('id','gtf');gac.parentNode.insertBefore(gtf,gac);
async function tfCfg(){if(TF.base)return TF.base;try{let j=null;try{const r=await fetch('flights.json?t='+Date.now(),{cache:'no-store'});if(r.ok)j=await r.json()}catch(e){}
 if(!j&&'caches' in window){const m=await (await caches.open(LWC)).match('flights.json');if(m)j=await m.json()}
 if(j&&j.cfg&&window.FM){const t=await FM.open(await FM.key(),j.cfg);if(t)TF.base=(JSON.parse(t).traffic||'').replace(/\/$/,'')}}catch(e){}return TF.base}
function tfCentre(){if(gOn&&G)return{la:G.la,lo:G.lo};const c=cur();return{la:c.la,lo:c.lo}}
async function tfLoad(){if(!TF.on)return;const b=await tfCfg();if(!b){TF.err='traffic relay not set up yet';tfBar();return}
 const c=tfCentre();try{const r=await fetch(`${b}/v2/lat/${c.la.toFixed(3)}/lon/${c.lo.toFixed(3)}/dist/250`,{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();
  TF.ac=(j.ac||j.aircraft||[]).filter(a=>a.lat!=null&&a.lon!=null&&a.alt_baro!=='ground'&&(a.seen_pos==null||a.seen_pos<60));TF.t=Date.now();TF.src=r.headers.get('X-Source')||'';TF.err=''}
 catch(e){TF.err=navigator.onLine===false?'no connection':'traffic unavailable ('+(e.message||e)+')';if(Date.now()-TF.t>120e3)TF.ac=[]}
 tfDraw();tfBar();tfPop()}
function tfCol(a){const f=typeof a.alt_baro==='number'?a.alt_baro:0;return f>=29000?'#0b3d91':f>=10000?'#1f7ae0':'#7aa7d9'}
function tfDraw(){gtf.innerHTML='';if(!TF.on||!TF.ac.length)return;const k=1/(2*view.s),s=7*k;
 gtf.innerHTML=TF.ac.map((a,i)=>{const[x,y]=P(a.lat,a.lon),tr=a.track||a.true_heading||0,f=typeof a.alt_baro==='number'?a.alt_baro:null,vr=a.baro_rate||a.geom_rate||0;
  const fl=f==null?'':'F'+String(Math.round(f/100)).padStart(3,'0')+(vr>500?'↑':vr<-500?'↓':'');const cs=(a.flight||a.r||'').trim();
  return `<g class="tfc" data-i="${i}" data-hex="${esc(a.hex)}" transform="translate(${x} ${y})"><path d="M0,${-s} L${s*.6},${s*.7} L0,${s*.35} L${-s*.6},${s*.7}Z" transform="rotate(${tr})" fill="${tfCol(a)}" stroke="#fff" stroke-width="${.8*k}"/><text x="${s*1.1}" y="${s*.4}" font-size="${10*k}" class="tft">${esc(cs||a.hex)}</text></g>`}).join('')}
function tfBar(){const b=$('#lwbar');if(!b)return;const sp=b.querySelector('span');if(!sp)return;let e=sp.querySelector('.tfl');if(!e){sp.insertAdjacentHTML('beforeend','<br><span class="tfl" style="font-size:13px"></span>');e=sp.querySelector('.tfl')}
 e.innerHTML=TF.on?`<b>Traffic (TFC):</b> ${TF.err?`<span style="color:var(--warn)">${esc(TF.err)}</span>`:`${TF.ac.length} aircraft within 250 NM of ${gOn&&G?'your GPS position':'the planned position'} · ${new Date(TF.t).toISOString().slice(11,19)}Z`} · data: ${TF.src&&TF.src.includes('opensky')?'The OpenSky Network (opensky-network.org)':TF.src==='adsb.fi'?'adsb.fi community feed (personal, non-commercial use)':esc(TF.src||'ADS-B network')}, awareness only`:'<b>Traffic (TFC):</b> off'}
function tfShow(i){const a=TF.ac[i];if(!a)return;TF.sel=a.hex;tfPop()}
function tfPop(){let p=$('#tfpop');if(!TF.sel||!TF.on){if(p)p.remove();return}
 const a=TF.ac.find(x=>x.hex===TF.sel),g=gtf.querySelector(`.tfc[data-hex="${CSS.escape(TF.sel)}"]`),w=$('#mapw');
 if(!p){p=document.createElement('div');p.id='tfpop';p.style.cssText='position:absolute;z-index:5;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.25);padding:8px 10px;font-size:13px;line-height:1.35;max-width:240px;pointer-events:auto';
  p.addEventListener('pointerdown',e=>e.stopPropagation());p.addEventListener('pointerup',e=>e.stopPropagation());w.appendChild(p)}
 if(!a||!g){p.innerHTML=`<b>${esc(TF.sel)}</b> — no longer received <a href="#" id="tfx" style="float:right;text-decoration:none">✕</a>`}
 else{const f=typeof a.alt_baro==='number'?a.alt_baro:null,vr=a.baro_rate??a.geom_rate,age=Math.round((Date.now()-TF.t)/1000+(a.seen_pos||0));
  p.innerHTML=`<a href="#" id="tfx" style="float:right;text-decoration:none;font-size:15px;margin-left:8px">✕</a><b style="font-size:15px">${esc((a.flight||'').trim()||a.hex)}</b>${a.t?' · '+esc(a.t):''}
  ${a.airline||a.ownOp?`<div>${esc(a.airline||a.ownOp)}</div>`:''}${a.route?(()=>{const[o,d]=a.route.split('-'),n=a.rnames||[];return `<div style="margin:3px 0"><b>${esc(o)}</b> ${esc(n[0]||'')}<br>→ <b>${esc(d)}</b> ${esc(n[1]||'')}</div>`})():''}<div class="k">${esc(a.r||'')}${a.desc?' · '+esc(a.desc):''}</div>
  <div>${f==null?'Level ?':'FL'+String(Math.round(f/100)).padStart(3,'0')}${vr&&Math.abs(vr)>100?` · ${vr>0?'+':''}${vr} fpm`:''}</div>
  <div>GS ${a.gs!=null?Math.round(a.gs)+' kt':'?'} · track ${a.track!=null?Math.round(a.track)+'°':'?'}</div>
  <div>Squawk ${esc(a.squawk||'?')}${a.emergency?` <b style="color:var(--bad)">${esc(a.emergency)}</b>`:''}</div>
  <div class="k" style="font-size:11px;margin-top:3px">Position ${age} s old${a.route?' · route from adsbdb.com, may be wrong':''} · awareness only</div>`;
  const r=g.getBoundingClientRect(),W=w.getBoundingClientRect();let x=r.left-W.left+r.width/2+12,y=r.top-W.top+r.height/2+12;
  if(x+p.offsetWidth>W.width-4)x=Math.max(4,r.left-W.left-p.offsetWidth-8);if(y+p.offsetHeight>W.height-4)y=Math.max(4,r.top-W.top-p.offsetHeight-8);p.style.left=x+'px';p.style.top=y+'px'}
 p.querySelector('#tfx').onclick=e=>{e.preventDefault();TF.sel=null;tfPop()}}
svg.addEventListener('pointerup',e=>{if(moved)return;const el=document.elementFromPoint(e.clientX,e.clientY);const g=el&&el.closest&&el.closest('.tfc');if(g)tfShow(+g.dataset.i);else if(TF.sel){TF.sel=null;tfPop()}});
var _tfA=apply;apply=function(){_tfA();tfDraw();tfPop()};
(function(){const zb=document.querySelector('.zb');if(!zb)return;const b=document.createElement('button');b.id='tfcb';b.textContent='TFC';b.title='Live traffic (ADS-B, needs a connection)';b.style.cssText='font-size:11px;font-weight:700';zb.insertBefore(b,$('#zf'));
 b.addEventListener('click',()=>{TF.on=!TF.on;b.classList.toggle('on',TF.on);clearInterval(TF.timer);if(TF.on){tfLoad();TF.timer=setInterval(()=>{if(!document.hidden)tfLoad()},10000)}else{tfDraw();tfBar();tfPop()}});
 const s=document.createElement('style');s.textContent='#tfcb.on{background:#0a84ff;color:#fff;border-color:#0a84ff}.tfc{cursor:pointer}.tft{font-family:ui-monospace,Menlo,monospace;fill:#0b3d91;paint-order:stroke;stroke:#fff;stroke-width:3px;vector-effect:non-scaling-stroke}';document.head.appendChild(s)})();
var _tfL=lwLoad;lwLoad=async function(m){await _tfL(m);tfBar()};

// ---- Fresh METAR/TAF/SIGMET on demand through the relay (falls back to the GitHub file) ----
async function lwRelay(got){const b=await tfCfg();if(!b||navigator.onLine===false)return got;
 const ids=[...new Set(D.apts.map(a=>a.c))].join(',');
 const r=await fetch(`${b}/wx?ids=${ids}&sigmet=1`,{cache:'no-store'});if(!r.ok)return got;const j=await r.json();
 if(!j||(!Object.keys(j.metar||{}).length&&!Object.keys(j.taf||{}).length))return got;
 const base=got?JSON.parse(JSON.stringify(got)):{metar:{},taf:{},datis:{},sigmet:[]};
 Object.assign(base.metar,j.metar||{});Object.assign(base.taf,j.taf||{});if(Array.isArray(j.sigmet)&&j.sigmet.length)base.sigmet=j.sigmet;
 base.updated=j.updated;base.via='relay';try{(await caches.open(LWC)).put('wx/latest.json',new Response(JSON.stringify(base),{headers:{'Content-Type':'application/json'}}))}catch(e){}
 return base}
