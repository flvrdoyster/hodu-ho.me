import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAR_KM = 8;
const MAX_CITY_KM = 60;
const SAME_KM = 0.02;
const TOL_M = 10;
const DELAY_MS = 1500;
const BASES = {
  walk: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/',
  car: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
};
const CITIES = [
  { lat: 41.3874, lng: 2.17 },
  { lat: 37.1765, lng: -3.5979 },
  { lat: 40.4168, lng: -3.7038 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const sandbox = {};
new Function('window', readFileSync(join(ROOT, 'honeymoon/data.js'), 'utf8'))(sandbox);
const D = sandbox.HONEYMOON_DATA;

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const pointOf = (o) => {
  const la = num(o.lat), ln = num(o.lng);
  return la === null || ln === null ? null : { lat: la, lng: ln, key: o.lat + ',' + o.lng };
};
const hav = (a, b) => {
  const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};
const cityOf = (pt) => {
  let best = null, bd = 1e9;
  for (const c of CITIES) { const d = hav(pt, c); if (d < bd) { bd = d; best = c; } }
  return bd < MAX_CITY_KM ? best : null;
};
const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

function pairsOfDay(date) {
  const rows = D.schedule.filter((s) => s.date === date).map((s) => {
    let pt = pointOf(s);
    if (pt && !cityOf(pt)) pt = null;
    return { pt };
  });
  let prev = null, nxt = null;
  for (const r of rows) { r.city = r.pt ? cityOf(r.pt) : prev; if (r.city) prev = r.city; }
  for (let i = rows.length - 1; i >= 0; i--) { if (rows[i].city) nxt = rows[i].city; else rows[i].city = nxt; }
  const segs = [];
  let cur = null;
  for (const r of rows) {
    const c = r.city;
    if (!cur || (r.city && cur.city !== r.city && cur.cityKnown)) {
      cur = { city: c, cityKnown: !!r.city, stops: [] };
      segs.push(cur);
    } else if (!cur.cityKnown && r.city) { cur.city = c; cur.cityKnown = true; }
    if (r.pt) {
      const last = cur.stops[cur.stops.length - 1];
      if (!(last && hav(last, r.pt) < SAME_KM)) cur.stops.push({ ...r.pt, far: !!cur.city && hav(r.pt, cur.city) > FAR_KM });
    }
  }
  const prevNight = addDay(date, -1);
  let hotel = null;
  for (const b of D.bookings) if (b.type === 'hotel' && b.date <= prevNight && prevNight < b.endDate && pointOf(b)) hotel = b;
  const out = [];
  segs.forEach((sg, si) => {
    let nodes = sg.stops;
    if (si === 0 && hotel && sg.cityKnown) {
      const hp = pointOf(hotel);
      const first = sg.stops[0];
      if (!(first && hav(first, hp) < SAME_KM)) nodes = [{ ...hp, far: false }, ...sg.stops];
    }
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i];
      if (a.far || b.far) continue;
      if (hav(a, b) < SAME_KM) continue;
      out.push({ a, b, date });
    }
  });
  return out;
}

const pairs = new Map();
for (const day of D.days) for (const p of pairsOfDay(day.date)) {
  const key = p.a.key + '|' + p.b.key;
  if (!pairs.has(key)) pairs.set(key, p);
}

function dp(points, tolM) {
  if (points.length < 3) return points;
  const lat0 = points[0][1];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110574;
  const P = points.map((p) => [p[0] * kx, p[1] * ky]);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = P[a], [bx, by] = P[b];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const t = l2 ? Math.max(0, Math.min(1, ((P[i][0] - ax) * dx + (P[i][1] - ay) * dy) / l2)) : 0;
      const d = Math.hypot(P[i][0] - (ax + t * dx), P[i][1] - (ay + t * dy));
      if (d > md) { md = d; mi = i; }
    }
    if (md > tolM) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

async function route(mode, a, b) {
  const url = `${BASES[mode]}${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`;
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'hodu-honeymoon-routes/1.0' } });
      if (!res.ok) throw new Error(res.status + ' ' + url);
      const j = await res.json();
      if (j.code !== 'Ok' || !j.routes?.length) throw new Error(j.code + ' ' + url);
      return { line: j.routes[0].geometry.coordinates, meters: j.routes[0].distance };
    } catch (e) {
      lastErr = e;
      await sleep(4000 * (attempt + 1));
    }
  }
  throw lastErr;
}

const result = {};
const stats = [];
let n = 0;
for (const [key, p] of pairs) {
  const entry = {};
  const st = { key, date: p.date };
  for (const mode of ['walk', 'car']) {
    const r = await route(mode, p.a, p.b);
    const line = dp(r.line, TOL_M).map(([lng, lat]) => [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5]);
    entry[mode === 'car' ? 'car' : 'walk'] = line;
    st[mode] = Math.round(r.meters);
    await sleep(DELAY_MS);
  }
  result[key] = entry;
  stats.push(st);
  console.error(++n + '/' + pairs.size, key, st.walk, st.car);
}

writeFileSync(join(ROOT, 'honeymoon/routes.js'), 'window.HONEYMOON_ROUTES = ' + JSON.stringify(result) + ';\n');
console.error('pairs', pairs.size);
console.error('top walk', stats.slice().sort((x, y) => y.walk - x.walk).slice(0, 5).map((s) => s.date + ' ' + s.walk + 'm').join(' | '));
console.error('top car', stats.slice().sort((x, y) => y.car - x.car).slice(0, 5).map((s) => s.date + ' ' + s.car + 'm').join(' | '));
