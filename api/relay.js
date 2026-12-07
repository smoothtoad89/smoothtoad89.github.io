// Flight Maps relay on Vercel: live traffic (adsb.fi, then OpenSky if OS_ID/OS_SECRET are set)
// and on-demand live weather (NOAA aviationweather.gov). Only answers the Flight Maps site.
const ORIGIN = 'https://smoothtoad89.github.io';
const UA = { 'User-Agent': 'FlightMaps personal non-commercial app (github.com/smoothtoad89)' };
let TOK = null, EXP = 0;

async function osToken() {
  if (TOK && Date.now() < EXP) return TOK;
  const r = await fetch('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.OS_ID, client_secret: process.env.OS_SECRET }),
    signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('OpenSky auth HTTP ' + r.status);
  const j = await r.json(); TOK = j.access_token; EXP = Date.now() + ((j.expires_in || 1800) - 60) * 1000; return TOK;
}

async function adsbfi(la, lo, d) {
  const r = await fetch(`https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/${d}`, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('adsb.fi HTTP ' + r.status);
  const j = await r.json();
  return (j.ac || j.aircraft || []);
}

async function opensky(la, lo, d) {
  if (!process.env.OS_ID) throw new Error('OpenSky not set up');
  const dla = d / 60, dlo = d / (60 * Math.max(.2, Math.cos(la * Math.PI / 180)));
  const q = `lamin=${(la - dla).toFixed(2)}&lamax=${(la + dla).toFixed(2)}&lomin=${(lo - dlo).toFixed(2)}&lomax=${(lo + dlo).toFixed(2)}`;
  const r = await fetch('https://opensky-network.org/api/states/all?' + q, { headers: { Authorization: 'Bearer ' + await osToken() }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('OpenSky HTTP ' + r.status);
  const j = await r.json(), now = j.time || Date.now() / 1000;
  return (j.states || []).filter(s => s[5] != null && s[6] != null).map(s => ({ hex: s[0], flight: (s[1] || '').trim(), lat: s[6], lon: s[5],
    alt_baro: s[8] ? 'ground' : (s[7] != null ? Math.round(s[7] * 3.28084) : null), gs: s[9] != null ? s[9] * 1.94384 : null, track: s[10],
    baro_rate: s[11] != null ? Math.round(s[11] * 196.85) : null, squawk: s[14], seen_pos: s[3] ? now - s[3] : null, r: '', t: '' }));
}

async function wx(q) {
  const ids = String(q.ids || '').toUpperCase().split(',').filter(x => /^[A-Z0-9]{4}$/.test(x)).slice(0, 150).join(',');
  const out = { updated: new Date().toISOString().slice(0, 16) + 'Z', metar: {}, taf: {}, sigmet: [], errors: [], source: 'aviationweather.gov (via relay)' };
  const A = 'https://aviationweather.gov/api/data/', H = { headers: UA, signal: AbortSignal.timeout(9000) };
  const jobs = [];
  if (ids) {
    jobs.push(fetch(A + 'metar?format=json&ids=' + ids, H).then(r => r.json()).then(a => a.forEach(m => { if (m.icaoId && m.rawOb) out.metar[m.icaoId] = { raw: m.rawOb } })).catch(e => out.errors.push('metar ' + e.message)));
    jobs.push(fetch(A + 'taf?format=json&ids=' + ids, H).then(r => r.json()).then(a => a.forEach(t => { if (t.icaoId && t.rawTAF) out.taf[t.icaoId] = { raw: t.rawTAF.replace(/\s+/g, ' ') } })).catch(e => out.errors.push('taf ' + e.message)));
  }
  if (q.sigmet === '1') jobs.push(fetch(A + 'isigmet?format=json', H).then(r => r.json()).then(a => { out.sigmet = a }).catch(e => out.errors.push('sigmet ' + e.message)));
  await Promise.all(jobs);
  return out;
}

const ROUTES = new Map(); // callsign -> {r:'OMDB-EGLL'|'' , t:time}
async function addRoutes(ac, la, lo) {
  const now = Date.now(), want = [];
  for (const a of ac) {
    const cs = (a.flight || '').trim().toUpperCase();
    if (!/^[A-Z]{3}[0-9][0-9A-Z]{0,4}$/.test(cs)) continue;
    const c = ROUTES.get(cs);
    if (c && now - c.t < 3 * 3600e3) { if (c.r) a.route = c.r; if (c.al) a.airline = c.al; if (c.n) a.rnames = c.n; continue; }
    want.push(a);
  }
  // adsbdb.com callsign database: up to 30 new look-ups per refresh, 6 at a time; results cached for 3 h
  const todo = want.slice(0, 30);
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async a => {
      const cs = a.flight.trim().toUpperCase();
      try {
        const r = await fetch('https://api.adsbdb.com/v0/callsign/' + cs, { headers: UA, signal: AbortSignal.timeout(4000) });
        if (r.status === 404) { ROUTES.set(cs, { r: '', t: now }); return; }
        if (!r.ok) return;
        const f = ((await r.json()).response || {}).flightroute;
        const o = f && f.origin && f.origin.icao_code, d = f && f.destination && f.destination.icao_code;
        ROUTES.set(cs, { r: o && d ? o + '-' + d : '', al: f && f.airline && f.airline.name || '', n: o && d ? [f.origin.name || '', f.destination.name || ''] : null, t: now });
      } catch (e) {}
    }));
  }
  for (const a of want) { const c = ROUTES.get(a.flight.trim().toUpperCase()); if (c && c.r) a.route = c.r; if (c && c.al) a.airline = c.al; if (c && c.n) a.rnames = c.n; }
  if (ROUTES.size > 5000) ROUTES.clear();
}

const KEEP = ['hex','flight','r','t','desc','ownOp','alt_baro','alt_geom','baro_rate','geom_rate','squawk','emergency'];
const R1 = (v, n) => v == null ? undefined : Math.round(v * n) / n;
function slim(ac) {
  return ac.filter(a => a.lat != null && a.lon != null && a.alt_baro !== 'ground' && (a.seen_pos == null || a.seen_pos < 60)).map(a => {
    const o = {}; for (const k of KEEP) if (a[k] != null && a[k] !== '' && a[k] !== 'none') o[k] = typeof a[k] === 'string' ? a[k].trim() : a[k];
    o.lat = R1(a.lat, 1e4); o.lon = R1(a.lon, 1e4); o.gs = R1(a.gs, 1); o.track = R1(a.track ?? a.true_heading, 1);
    o.seen_pos = R1(a.seen_pos, 1); return o;
  });
}

async function pirep(q) {
  const bb = String(q.bbox || '').split(',').map(Number);
  if (bb.length !== 4 || bb.some(isNaN)) return { rep: [] };
  const r = await fetch('https://aviationweather.gov/api/data/pirep?format=json&age=3&bbox=' + bb.join(','), { headers: UA, signal: AbortSignal.timeout(9000) });
  if (!r.ok) return { rep: [], err: 'HTTP ' + r.status };
  const a = await r.json(), bad = v => !v || /^(NEG|NONE|SMTH|SMOOTH)/i.test(v);
  const rep = (Array.isArray(a) ? a : []).map(x => {
    const tb = bad(x.tbInt1) ? '' : [x.tbInt1, x.tbType1, x.tbFreq1, x.tbBas1 || x.tbTop1 ? `FL${x.tbBas1 ?? '?'}-${x.tbTop1 ?? '?'}` : ''].filter(Boolean).join(' ');
    const ic = bad(x.icgInt1) ? '' : [x.icgInt1, x.icgType1, x.icgBas1 || x.icgTop1 ? `FL${x.icgBas1 ?? '?'}-${x.icgTop1 ?? '?'}` : ''].filter(Boolean).join(' ');
    const ts = /\bTS|CB\b/.test(x.wxString || '');
    return (tb || ic || ts) && x.lat != null ? { lat: x.lat, lon: x.lon, fl: x.fltLvl, t: x.obsTime, type: x.acType, tb, ic, ts, raw: x.rawOb } : null;
  }).filter(Boolean).slice(0, 400);
  return { rep };
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'X-Source');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(404).end();
  const q = req.query || {};
  if (q.mode === 'wx') return res.status(200).json(await wx(q));
  if (q.mode === 'pirep') { try { return res.status(200).json(await pirep(q)); } catch (e) { return res.status(200).json({ rep: [], err: String(e.message || e) }); } }
  const la = +q.la, lo = +q.lo, d = Math.min(250, Math.max(1, Math.round(+q.d || 250)));
  if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return res.status(404).end();
  const errs = [];
  for (const [name, fn] of [['adsb.fi', adsbfi], ['opensky-network.org', opensky]]) {
    try { const ac = await fn(+la.toFixed(3), +lo.toFixed(3), d); const sl = slim(ac); await addRoutes(sl, la, lo); res.setHeader('X-Source', name); return res.status(200).json({ ac: sl }); }
    catch (e) { errs.push(String(e.message || e)); }
  }
  return res.status(502).json({ ac: [], msg: errs.join('; ') });
};
