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
    if (c && now - c.t < 3 * 3600e3) { if (c.r) a.route = c.r; continue; }
    want.push(a);
  }
  if (want.length) {
    try {
      const r = await fetch('https://api.adsb.lol/api/0/routeset', { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' },
        body: JSON.stringify({ planes: want.slice(0, 150).map(a => ({ callsign: a.flight.trim(), lat: a.lat ?? la, lng: a.lon ?? lo })) }), signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const arr = await r.json();
        for (const x of (Array.isArray(arr) ? arr : [])) {
          const cs = String(x.callsign || '').trim().toUpperCase(); if (!cs) continue;
          const codes = x.airport_codes && x.airport_codes !== 'unknown' && x.plausible !== false && x.plausible !== 0 ? String(x.airport_codes) : '';
          ROUTES.set(cs, { r: codes, t: now });
        }
      } else ROUTES.set('__err', { r: 'adsb.lol HTTP ' + r.status, t: now });
    } catch (e) { ROUTES.set('__err', { r: 'adsb.lol ' + e.message, t: now }); }
    for (const a of want) { const c = ROUTES.get(a.flight.trim().toUpperCase()); if (c && c.r) a.route = c.r; }
  }
  if (ROUTES.size > 5000) ROUTES.clear();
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
  const la = +q.la, lo = +q.lo, d = Math.min(250, Math.max(1, Math.round(+q.d || 250)));
  if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return res.status(404).end();
  const errs = [];
  for (const [name, fn] of [['adsb.fi', adsbfi], ['opensky-network.org', opensky]]) {
    try { const ac = await fn(+la.toFixed(3), +lo.toFixed(3), d); await addRoutes(ac, la, lo); res.setHeader('X-Source', name); const e = ROUTES.get('__err'); return res.status(200).json({ ac, routeErr: e ? e.r : undefined }); }
    catch (e) { errs.push(String(e.message || e)); }
  }
  return res.status(502).json({ ac: [], msg: errs.join('; ') });
};
