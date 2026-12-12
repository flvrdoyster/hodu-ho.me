import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = process.env.GEO_CACHE || join(tmpdir(), 'honeymoon-geo-cache');
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const GREEN_MIN_M2 = 120000;
const GREEN_MAX = 5;
const WATER_MIN_M2 = 150000;
const RIVER_MIN_M = 800;
const TOL_M = { sea: 40, green: 40, water: 40, roads: 50 };
const GAP_M = 250;
const HOOK_M = 100;
const BIN_M = 30;
const ALIAS = { 'Rambla de Canaletes': 'La Rambla', 'Rambla dels Estudis': 'La Rambla', 'Rambla de Sant Josep': 'La Rambla', 'Rambla dels Caputxins': 'La Rambla', 'Rambla de Santa Mònica': 'La Rambla', 'Calle Gran Vía de Colón': 'Gran Vía de Colón' };
const ROAD_CLASSES = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)$/;

const CITIES = {
  barcelona: {
    test: (lat) => lat > 41,
    sea: true,
    keyRoads: ['Gran Via de les Corts Catalanes', 'Avinguda Diagonal', 'Passeig de Gràcia', 'La Rambla', 'Rambla de Canaletes', 'Rambla dels Estudis', 'Rambla de Sant Josep', 'Rambla dels Caputxins', 'Rambla de Santa Mònica'],
    labels: [
      ['el Gòtic', '고딕 지구'],
      ['la Ribera', '엘 보른', 'El Born'],
      ["l'Eixample", '에이샴플레'],
      ['la Barceloneta', '바르셀로네타'],
      ['Gràcia', '그라시아'],
    ],
  },
  granada: {
    test: (lat) => lat > 36 && lat < 38,
    keyRoads: ['Gran Vía de Colón', 'Calle Gran Vía de Colón', 'Calle Reyes Católicos', 'Calle Recogidas'],
    labels: [
      ['Albaicín', '알바이신'],
      ['Sacromonte', '사크로몬테'],
      ['Realejo', '레알레호'],
    ],
  },
  madrid: {
    test: (lat) => lat > 39 && lat < 41 && lat < 41.0,
    keyRoads: ['Gran Vía', 'Paseo del Prado', 'Paseo de Recoletos', 'Paseo de la Castellana', 'Calle de Alcalá'],
    labels: [
      ['Sol', '솔'],
      ['Barrio de la Latina', '라 라티나', 'La Latina'],
      ['Retiro', '레티로'],
      ['Chueca', '추에카'],
    ],
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(key, query) {
  mkdirSync(CACHE, { recursive: true });
  const file = join(CACHE, key + '.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  let lastErr;
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'hodu-honeymoon-geo/1.0' },
        body: 'data=' + encodeURIComponent(query),
      });
      if (!res.ok) throw new Error(url + ' ' + res.status);
      const text = await res.text();
      const json = JSON.parse(text);
      writeFileSync(file, text);
      return json;
    } catch (e) {
      lastErr = e;
      console.error(key, 'retry', attempt + 1, String(e.message || e).slice(0, 120));
      await sleep(5000 * (attempt + 1));
    }
  }
  throw lastErr;
}

function loadPoints() {
  const sandbox = { window: {} };
  new Function('window', readFileSync(join(ROOT, 'honeymoon/data.js'), 'utf8'))(sandbox.window);
  const D = sandbox.window.HONEYMOON_DATA;
  const pts = [];
  for (const k of ['schedule', 'bookings', 'places'])
    for (const r of D[k] || [])
      if (r.lat && r.lng && !/airport|incheon/i.test(r.mapQuery || ''))
        pts.push({ lat: +r.lat, lng: +r.lng, id: r.id });
  return pts;
}

function makeBbox(pts) {
  const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
  let s = Math.min(...lats), n = Math.max(...lats), w = Math.min(...lngs), e = Math.max(...lngs);
  const midLat = (s + n) / 2;
  const kx = 111320 * Math.cos((midLat * Math.PI) / 180), ky = 110574;
  const hM = (n - s) * ky, wM = (e - w) * kx;
  const margin = Math.max(600, 0.25 * Math.min(hM, wM));
  s -= margin / ky; n += margin / ky; w -= margin / kx; e += margin / kx;
  return [s, w, n, e].map((v) => +v.toFixed(5));
}

const r5 = (v) => Math.round(v * 1e5) / 1e5;

function project(bbox) {
  const midLat = (bbox[0] + bbox[2]) / 2;
  return { kx: 111320 * Math.cos((midLat * Math.PI) / 180), ky: 110574 };
}

function dp(points, tolM, pr) {
  if (points.length < 3) return points;
  const P = points.map((p) => [p[1] * pr.kx, p[0] * pr.ky]);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = 0, idx = -1;
    const [ax, ay] = P[a], [bx, by] = P[b];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      let d;
      if (len2 === 0) d = Math.hypot(P[i][0] - ax, P[i][1] - ay);
      else {
        let t = ((P[i][0] - ax) * dx + (P[i][1] - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        d = Math.hypot(P[i][0] - (ax + t * dx), P[i][1] - (ay + t * dy));
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tolM) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

function ringArea(ring, pr) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [y1, x1] = ring[i], [y2, x2] = ring[(i + 1) % ring.length];
    a += x1 * pr.kx * (y2 * pr.ky) - x2 * pr.kx * (y1 * pr.ky);
  }
  return Math.abs(a) / 2;
}

function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if (yi > pt[0] !== yj > pt[0] && pt[1] < ((xj - xi) * (pt[0] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function clipRing(ring, bbox) {
  const [s, w, n, e] = bbox;
  const edges = [
    [(p) => p[0] >= s, (a, b) => { const t = (s - a[0]) / (b[0] - a[0]); return [s, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[0] <= n, (a, b) => { const t = (n - a[0]) / (b[0] - a[0]); return [n, a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[1] >= w, (a, b) => { const t = (w - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), w]; }],
    [(p) => p[1] <= e, (a, b) => { const t = (e - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), e]; }],
  ];
  let out = ring;
  for (const [inside, inter] of edges) {
    const inp = out;
    out = [];
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(inter(prev, cur));
        out.push(cur);
      } else if (inside(prev)) out.push(inter(prev, cur));
    }
    if (!out.length) return [];
  }
  return out;
}

function clipLine(line, bbox) {
  const [s, w, n, e] = bbox;
  const pieces = [];
  let cur = null;
  for (let i = 0; i < line.length - 1; i++) {
    let [y0, x0] = line[i], [y1, x1] = line[i + 1];
    let t0 = 0, t1 = 1;
    const dy = y1 - y0, dx = x1 - x0;
    const p = [-dx, dx, -dy, dy], q = [x0 - w, e - x0, y0 - s, n - y0];
    let ok = true;
    for (let k = 0; k < 4; k++) {
      if (p[k] === 0) { if (q[k] < 0) { ok = false; break; } }
      else {
        const t = q[k] / p[k];
        if (p[k] < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; }
        else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; }
      }
    }
    if (!ok) { if (cur) { pieces.push(cur); cur = null; } continue; }
    const a = [y0 + t0 * dy, x0 + t0 * dx], b = [y0 + t1 * dy, x0 + t1 * dx];
    if (!cur) cur = [a];
    else if (t0 > 0) { pieces.push(cur); cur = [a]; }
    cur.push(b);
    if (t1 < 1) { pieces.push(cur); cur = null; }
  }
  if (cur) pieces.push(cur);
  return pieces.filter((pc) => pc.length >= 2);
}

const key = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);

function joinChains(lines) {
  const chains = lines.map((l) => l.slice());
  let merged = true;
  while (merged) {
    merged = false;
    const byStart = new Map();
    chains.forEach((c, i) => { if (c) byStart.set(key(c[0]), i); });
    for (let i = 0; i < chains.length; i++) {
      const c = chains[i];
      if (!c) continue;
      const j = byStart.get(key(c[c.length - 1]));
      if (j !== undefined && j !== i && chains[j]) {
        chains[i] = c.concat(chains[j].slice(1));
        chains[j] = null;
        merged = true;
        break;
      }
    }
  }
  return chains.filter(Boolean);
}

function joinUndirected(lines) {
  const items = lines.map((l) => l.slice());
  let changed = true;
  while (changed) {
    changed = false;
    const ends = new Map();
    items.forEach((c, i) => {
      if (!c) return;
      for (const k of [key(c[0]), key(c[c.length - 1])]) {
        if (!ends.has(k)) ends.set(k, []);
        ends.get(k).push(i);
      }
    });
    for (let i = 0; i < items.length && !changed; i++) {
      const c = items[i];
      if (!c) continue;
      const tail = key(c[c.length - 1]);
      const cand = (ends.get(tail) || []).find((j) => j !== i && items[j]);
      if (cand !== undefined) {
        const d = items[cand];
        const next = key(d[0]) === tail ? d : d.slice().reverse();
        items[i] = c.concat(next.slice(1));
        items[cand] = null;
        changed = true;
      }
    }
  }
  return items.filter(Boolean);
}

function assembleRings(ways) {
  const chains = joinUndirected(ways);
  return chains.filter((c) => c.length >= 4 && key(c[0]) === key(c[c.length - 1])).map((c) => c.slice(0, -1));
}

const toLL = (geom) => geom.map((g) => [g.lat, g.lon]);

function polygonsOf(el) {
  if (el.type === 'way') {
    const g = toLL(el.geometry || []);
    if (g.length < 4 || key(g[0]) !== key(g[g.length - 1])) return [];
    return [{ outer: g.slice(0, -1), inners: [] }];
  }
  if (el.type === 'relation') {
    const outerW = [], innerW = [];
    for (const m of el.members || []) {
      if (m.type !== 'way' || !m.geometry) continue;
      (m.role === 'inner' ? innerW : outerW).push(toLL(m.geometry));
    }
    const outers = assembleRings(outerW), inners = assembleRings(innerW);
    return outers.map((o) => ({ outer: o, inners: inners.filter((r) => inRing(r[0], o)) }));
  }
  return [];
}

function simplifyRing(ring, tol, pr) {
  const closed = ring.concat([ring[0]]);
  const s = dp(closed, tol, pr);
  s.pop();
  return s;
}

function finishPolys(polys, bbox, tol, pr, minM2) {
  const out = [];
  for (const poly of polys) {
    if (minM2 && ringArea(poly.outer, pr) < minM2) continue;
    const rings = [poly.outer, ...poly.inners].map((r) => {
      const c = clipRing(r, bbox);
      return c.length >= 3 ? simplifyRing(c, tol, pr) : [];
    });
    const [outer, ...holes] = rings;
    if (!outer || outer.length < 3) continue;
    const kept = [outer, ...holes.filter((h) => h.length >= 3 && ringArea(h, pr) > 400)];
    out.push(kept.map((r) => r.map(([a, b]) => [r5(a), r5(b)])));
  }
  return out;
}

function perim(p, bbox) {
  const [s, w, n, e] = bbox;
  const eps = 1e-9;
  if (Math.abs(p[1] - w) < eps) return p[0] - s;
  if (Math.abs(p[0] - n) < eps) return (n - s) + (p[1] - w);
  if (Math.abs(p[1] - e) < eps) return (n - s) + (e - w) + (n - p[0]);
  return (n - s) + (e - w) + (n - s) + (e - p[1]);
}

function cornersBetween(from, to, bbox) {
  const [s, w, n, e] = bbox;
  const H = n - s, W = e - w, total = 2 * (H + W);
  const corners = [[s, w, 0], [n, w, H], [n, e, H + W], [s, e, H + W + H]];
  let a = from, b = to;
  if (b <= a) b += total;
  const out = [];
  for (let lap = 0; lap < 2; lap++)
    for (const [y, x, t] of corners) {
      const tt = t + lap * total;
      if (tt > a + 1e-12 && tt < b - 1e-12) out.push([y, x]);
    }
  return out;
}

function seaPolygons(coast, bbox) {
  const pieces = [];
  for (const line of joinChains(coast)) for (const pc of clipLine(line, bbox)) pieces.push(pc);
  const merged = joinChains(pieces);
  const polys = [];
  const used = new Set();
  const [s, w, n, e] = bbox;
  const onEdge = (p) => Math.abs(p[0] - s) < 1e-9 || Math.abs(p[0] - n) < 1e-9 || Math.abs(p[1] - w) < 1e-9 || Math.abs(p[1] - e) < 1e-9;
  const open = merged.filter((m) => onEdge(m[0]) && onEdge(m[m.length - 1]));
  const total = 2 * ((n - s) + (e - w));
  open.forEach((m, i) => {
    if (used.has(i)) return;
    let ring = m.slice();
    used.add(i);
    for (let guard = 0; guard < 10; guard++) {
      const endT = perim(ring[ring.length - 1], bbox);
      const startT = perim(ring[0], bbox);
      let best = -1, bestD = Infinity;
      open.forEach((o, j) => {
        if (used.has(j)) return;
        let d = perim(o[0], bbox) - endT;
        if (d < 0) d += total;
        if (d < bestD) { bestD = d; best = j; }
      });
      let ownD = startT - endT;
      if (ownD < 0) ownD += total;
      if (best >= 0 && bestD < ownD) {
        ring = ring.concat(cornersBetween(endT, perim(open[best][0], bbox), bbox), open[best]);
        used.add(best);
      } else {
        ring = ring.concat(cornersBetween(endT, startT, bbox));
        break;
      }
    }
    polys.push({ outer: ring, inners: [] });
  });
  return polys;
}

async function build(name, cfg, pr0) {
  const pts = loadPoints().filter((p) => cfg.test(p.lat));
  const bbox = makeBbox(pts);
  const bb = bbox.join(',');
  const pr = project(bbox);
  const rx = cfg.keyRoads.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const q = `[out:json][timeout:120];(
${cfg.sea ? `way["natural"="coastline"](${bb});` : ''}
way["leisure"="park"](${bb});relation["leisure"="park"](${bb});
way["landuse"~"^(forest|grass|recreation_ground)$"](${bb});relation["landuse"~"^(forest|grass|recreation_ground)$"](${bb});
way["natural"="wood"](${bb});relation["natural"="wood"](${bb});
way["waterway"~"^(river|stream)$"]["name"](${bb});
way["natural"="water"](${bb});relation["natural"="water"](${bb});
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)$"]["name"~"^(${rx})$"](${bb});
);out geom;`;
  const qLabels = `[out:json][timeout:60];(nwr["place"~"^(neighbourhood|quarter|suburb)$"](${bb}););out center;`;
  const data = await overpass(name + '-geo', q);
  await sleep(3000);
  const lab = await overpass(name + '-labels', qLabels);

  const els = data.elements;
  const coast = els.filter((e) => e.tags?.natural === 'coastline').map((e) => toLL(e.geometry));
  const sea = cfg.sea ? finishPolys(seaPolygons(coast, bbox), bbox, TOL_M.sea, pr, 0) : [];

  const greenEls = els.filter((e) => e.tags && (e.tags.leisure === 'park' || ['forest', 'grass', 'recreation_ground'].includes(e.tags.landuse) || e.tags.natural === 'wood') && e.type !== 'node');
  const greenPolys = greenEls.flatMap(polygonsOf);
  const green = finishPolys(greenPolys.map((g) => ({ ...g, area: ringArea(g.outer, pr) })).sort((a, b) => b.area - a.area).slice(0, GREEN_MAX), bbox, TOL_M.green, pr, GREEN_MIN_M2);

  const waterPolys = els.filter((e) => e.tags?.natural === 'water').flatMap(polygonsOf);
  const waterAreas = finishPolys(waterPolys, bbox, TOL_M.water, pr, WATER_MIN_M2);
  const riverLines = els.filter((e) => e.tags?.waterway && e.type === 'way').map((e) => ({ name: e.tags.name, line: toLL(e.geometry) }));
  const rivers = [];
  const byName = new Map();
  for (const r of riverLines) { if (!byName.has(r.name)) byName.set(r.name, []); byName.get(r.name).push(r.line); }
  for (const [nm, lines] of byName)
    for (const chain of joinUndirected(lines))
      for (const pc of clipLine(chain, bbox)) {
        const sp = dp(pc, TOL_M.water, pr);
        let len = 0;
        for (let i = 1; i < sp.length; i++) len += Math.hypot((sp[i][0] - sp[i - 1][0]) * pr.ky, (sp[i][1] - sp[i - 1][1]) * pr.kx);
        if (len >= RIVER_MIN_M) rivers.push({ name: nm, line: sp.map(([y, x]) => [r5(y), r5(x)]) });
      }

  const keyRx = new RegExp('^(' + rx + ')$');
  const groups = new Map();
  for (const e of els) {
    if (e.type !== 'way' || !(ROAD_CLASSES.test(e.tags?.highway || '') || (e.tags?.highway === 'footway' && /Rambla/.test(e.tags.name || ''))) || !keyRx.test(e.tags.name || '')) continue;
    const nm = ALIAS[e.tags.name] || e.tags.name;
    if (!groups.has(nm)) groups.set(nm, { name: nm, ways: [] });
    let pts = toLL(e.geometry);
    const ow = e.tags.oneway;
    if (ow === '-1') pts = pts.reverse();
    groups.get(nm).ways.push({ pts, oneway: ow === 'yes' || ow === '1' || ow === '-1' });
  }
  const lenOf = (l) => {
    let len = 0;
    for (let i = 1; i < l.length; i++) len += Math.hypot((l[i][0] - l[i - 1][0]) * pr.ky, (l[i][1] - l[i - 1][1]) * pr.kx);
    return len;
  };
  const vec = (l) => [(l[l.length - 1][0] - l[0][0]) * pr.ky, (l[l.length - 1][1] - l[0][1]) * pr.kx];
  const dist = (p, q) => Math.hypot((p[0] - q[0]) * pr.ky, (p[1] - q[1]) * pr.kx);
  const distToLine = (pt, l) => {
    let best = Infinity;
    for (let i = 0; i < l.length - 1; i++) {
      const ax = l[i][1] * pr.kx, ay = l[i][0] * pr.ky, bx = l[i + 1][1] * pr.kx, by = l[i + 1][0] * pr.ky;
      const px = pt[1] * pr.kx, py = pt[0] * pr.ky;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
      best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
    }
    return best;
  };
  const trimHooks = (l) => {
    let out = l.slice();
    for (const fromEnd of [true, false]) {
      if (!fromEnd) out.reverse();
      let guard = 0;
      while (out.length > 3 && guard++ < 50) {
        const n = out.length;
        const back = out.slice(Math.max(0, n - 12));
        let tail = 0, i = back.length - 1;
        while (i > 0 && tail < HOOK_M) { tail += dist(back[i], back[i - 1]); i--; }
        const base = out[Math.max(0, n - 1 - (back.length - 1 - i))];
        const prevIdx = Math.max(0, n - 1 - (back.length - 1 - i) - 1);
        const dirMain = [(base[0] - out[Math.max(0, prevIdx - 3)][0]) * pr.ky, (base[1] - out[Math.max(0, prevIdx - 3)][1]) * pr.kx];
        const dirTail = [(out[n - 1][0] - base[0]) * pr.ky, (out[n - 1][1] - base[1]) * pr.kx];
        const dot = dirMain[0] * dirTail[0] + dirMain[1] * dirTail[1];
        if (tail <= HOOK_M && dot < 0 && out.length > 4) out = out.slice(0, out.length - (back.length - 1 - i));
        else break;
      }
      if (!fromEnd) out.reverse();
    }
    return out;
  };
  const roads = [];
  for (const g of groups.values()) {
    const pts = [];
    const ends = [];
    for (const w of g.ways) {
      const l = w.pts;
      ends.push(l[0], l[l.length - 1]);
      for (let i = 0; i < l.length - 1; i++) {
        const n = Math.max(1, Math.ceil(dist(l[i], l[i + 1]) / 10));
        for (let k = 0; k < n; k++) pts.push([l[i][0] + ((l[i + 1][0] - l[i][0]) * k) / n, l[i][1] + ((l[i + 1][1] - l[i][1]) * k) / n]);
      }
      pts.push(l[l.length - 1]);
    }
    let axis = [0, 0], far = -1;
    for (const p1 of ends) for (const p2 of ends) {
      const d = dist(p1, p2);
      if (d > far) { far = d; axis = [(p2[0] - p1[0]) * pr.ky, (p2[1] - p1[1]) * pr.kx]; }
    }
    const am = Math.hypot(axis[0], axis[1]) || 1;
    const ua = [axis[0] / am, axis[1] / am], un = [-ua[1], ua[0]];
    const tr = pts.map((pt) => { const y = pt[0] * pr.ky, x = pt[1] * pr.kx; return [y * ua[0] + x * ua[1], y * un[0] + x * un[1]]; });
    const bins = new Map();
    for (const [t, o] of tr) {
      const k = Math.floor(t / BIN_M);
      if (!bins.has(k)) bins.set(k, { t: [], o: [] });
      bins.get(k).t.push(t);
      bins.get(k).o.push(o);
    }
    const center = [...bins.entries()].sort((x, y) => x[0] - y[0]).map(([, v]) => {
      const os = v.o.slice().sort((x, y) => x - y);
      const mid = os.slice(Math.floor(os.length / 4), Math.max(Math.floor(os.length / 4) + 1, Math.ceil((os.length * 3) / 4)));
      const o = mid.reduce((x, y) => x + y, 0) / mid.length;
      const t = v.t.reduce((x, y) => x + y, 0) / v.t.length;
      return [(t * ua[0] + o * un[0]) / pr.ky, (t * ua[1] + o * un[1]) / pr.kx];
    });
    const chains = [];
    for (const pt of center) {
      const run = chains[chains.length - 1];
      if (run && dist(run[run.length - 1], pt) < GAP_M) run.push(pt);
      else chains.push([pt]);
    }
    let top = null;
    for (const chain of chains)
      for (const pc of clipLine(chain, bbox)) if (!top || lenOf(pc) > lenOf(top)) top = pc;
    if (!top) continue;
    top = trimHooks(top);
    const sp = dp(top, TOL_M.roads, pr);
    if (sp.length < 2 || lenOf(sp) < 300) continue;
    roads.push({ name: g.name, rank: 1, line: sp.map(([y, x]) => [r5(y), r5(x)]) });
  }
  roads.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

  const cands = lab.elements.map((e) => ({
    name: e.tags?.name || '',
    ko: e.tags?.['name:ko'] || '',
    lat: e.lat ?? e.center?.lat,
    lng: e.lon ?? e.center?.lon,
    kind: e.tags?.place,
    type: e.type,
  })).filter((c) => c.lat != null && c.name);
  const labels = [];
  const guessed = [];
  const missing = [];
  for (const [rx2, ko, nm2] of cfg.labels) {
    const re = new RegExp('^(' + rx2 + ')$', 'i');
    const hits = cands.filter((c) => re.test(c.name));
    if (!hits.length) { missing.push(ko); continue; }
    const rank = { suburb: 1, quarter: 2, neighbourhood: 3 };
    hits.sort((a, b) => (rank[b.kind] || 0) - (rank[a.kind] || 0));
    const h = hits[0];
    const osmKo = h.ko;
    if (!osmKo) guessed.push(ko);
    labels.push({ name: nm2 || h.name, ko: osmKo || ko, lat: r5(h.lat), lng: r5(h.lng) });
  }
  if (process.argv.includes('--candidates')) console.error(name, 'label candidates:', cands.map((c) => `${c.name}[${c.kind}${c.ko ? ',' + c.ko : ''}]`).join(' | '));
  console.error(name, { bbox, sea: sea.length, green: green.length, water: waterAreas.length, rivers: rivers.length, roads: roads.length, labels: labels.length, guessedKo: guessed, missing });
  return { bbox, sea, green, water: waterAreas, rivers, roads, labels };
}

const out = {};
for (const [name, cfg] of Object.entries(CITIES)) {
  const r = await build(name, cfg);
  out[name] = { bbox: r.bbox, sea: r.sea, green: r.green, water: r.water, rivers: r.rivers, roads: r.roads, labels: r.labels };
  await sleep(3000);
}
out.attribution = '© OpenStreetMap contributors';
const body = 'window.HONEYMOON_GEO = ' + JSON.stringify(out) + ';\n';
writeFileSync(join(ROOT, 'honeymoon/geo.js'), body);
console.error('geo.js bytes', Buffer.byteLength(body));
