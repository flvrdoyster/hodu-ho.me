(function () {
  'use strict';

  var TABS = [['today', '오늘'], ['plan', '일정'], ['book', '예약'], ['pack', '짐']];
  var WD = '일월화수목금토';
  var KST = 480;
  var FAR_KM = 8;
  var MAX_CITY_KM = 60;
  var R = 15;
  var RS = 9;
  var GEOKEY = { '바르셀로나': 'barcelona', '그라나다': 'granada', '마드리드': 'madrid' };
  var KIND = { flight: '항공', train: '열차', hotel: '호텔', ticket: '티켓', tour: '투어' };
  var CITIES = [
    { name: '바르셀로나', lat: 41.3874, lng: 2.17 },
    { name: '그라나다', lat: 37.1765, lng: -3.5979 },
    { name: '마드리드', lat: 40.4168, lng: -3.7038 }
  ];
  var PIN = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';

  var app = document.getElementById('app');
  var nav = document.getElementById('nav');
  var D = null;
  var state = { tab: 'today', day: '', offline: false, focus: '', cache: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clean(s) {
    return String(s == null ? '' : s)
      .replace(/➡️|➡/g, '→')
      .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '')
      .replace(/\s+/g, ' ')
      .replace(/^\s+|\s+$/g, '');
  }
  function T(s) {
    return esc(clean(s));
  }
  function dnum(d) {
    var p = d.split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5;
  }
  function md(d) {
    var p = d.split('-');
    return +p[1] + '/' + +p[2];
  }
  function wd(d) {
    return WD.charAt(new Date(dnum(d) * 864e5).getUTCDay());
  }
  function dlabel(d) {
    return md(d) + ' (' + wd(d) + ')';
  }
  function tmin(t) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
    return m ? +m[1] * 60 + +m[2] : null;
  }
  function hm(m) {
    return (m < 600 ? '0' : '') + Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2);
  }
  function addDay(d, n) {
    return new Date((dnum(d) + n) * 864e5).toISOString().slice(0, 10);
  }
  function safeUrl(u) {
    return /^https?:\/\//i.test(u || '') ? u : '';
  }
  function mapUrl(q) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  }
  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : null;
  }
  function point(o) {
    var la = num(o.lat), ln = num(o.lng);
    return la === null || ln === null ? null : { lat: la, lng: ln };
  }

  function nowInfo() {
    var q = new URLSearchParams(location.search).get('now');
    var m = q && /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(q);
    if (m) return { date: m[1], min: +m[2] * 60 + +m[3] };
    var o = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    return { date: o.year + '-' + o.month + '-' + o.day, min: +o.hour * 60 + +o.minute };
  }
  function nowAbs(n) {
    return dnum(n.date) * 1440 + n.min;
  }

  function hav(a, b) {
    var r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r;
    var x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }
  function cityOf(pt) {
    var best = null, bd = 1e9;
    CITIES.forEach(function (c) {
      var d = hav(pt, c);
      if (d < bd) { bd = d; best = c; }
    });
    return bd < MAX_CITY_KM ? best : null;
  }
  function bookingById(id) {
    for (var i = 0; i < D.bookings.length; i++) if (D.bookings[i].id === id) return D.bookings[i];
    return null;
  }
  function dayOf(date) {
    for (var i = 0; i < D.days.length; i++) if (D.days[i].date === date) return D.days[i];
    return null;
  }

  function schedKst(s) {
    return /Incheon/.test(s.mapQuery || '');
  }
  function sStart(s) {
    var t = tmin(s.time);
    return t === null ? null : dnum(s.date) * 1440 + t - (schedKst(s) ? KST : 0);
  }
  function sEnd(s) {
    var t = tmin(s.endTime);
    return t === null ? null : dnum(s.date) * 1440 + t;
  }

  function splitTitle(raw) {
    var t = clean(raw), label = '';
    var m = /^([^|]{1,12}) \| (.*)$/.exec(t);
    if (m) { label = m[1]; t = m[2]; }
    var head = t, tail = '', at = -1, skip = 0;
    [' → ', ' > ', ' ('].forEach(function (c) {
      var i = t.indexOf(c);
      if (i > 0 && t.slice(0, i).indexOf(' ') > 0 && (at < 0 || i < at)) { at = i; skip = c.length; }
    });
    if (at > 0) {
      head = t.slice(0, at);
      tail = t.slice(at + skip);
      if (t.substr(at, 2) === ' (') tail = tail.replace(/\)$/, '');
    }
    return { label: label, head: head, tail: tail };
  }

  function nightStay(date) {
    var prev = addDay(date, -1), h = null;
    D.bookings.forEach(function (b) {
      if (b.type === 'hotel' && b.date <= prev && prev < b.endDate && point(b)) h = b;
    });
    return h;
  }

  function build(date) {
    var info = dayOf(date);
    var rows = D.schedule.filter(function (s) { return s.date === date; }).map(function (s) {
      var pt = point(s);
      if (pt && !cityOf(pt)) pt = null;
      return { s: s, id: s.id, p: splitTitle(s.title), pt: pt, place: clean(s.place), start: sStart(s), end: sEnd(s), booking: s.bookingId ? bookingById(s.bookingId) : null, stop: null, seg: 0, transit: false, state: 'fut', fromCity: '' };
    });
    var prev = null, nxt = null, i;
    rows.forEach(function (r) {
      r.city = r.pt ? cityOf(r.pt) : prev;
      if (r.city) prev = r.city;
    });
    for (i = rows.length - 1; i >= 0; i--) {
      if (rows[i].city) nxt = rows[i].city; else rows[i].city = nxt;
    }
    var fallback = { name: info.city, lat: 0, lng: 0 };
    var segs = [], cur = null, n = 0;
    rows.forEach(function (r) {
      var c = r.city || fallback;
      if (!cur || (r.city && cur.city !== r.city && cur.cityKnown)) {
        r.fromCity = cur ? cur.city.name : '';
        cur = { index: segs.length, city: c, cityKnown: !!r.city, rows: [], stops: [], start: null };
        if (segs.length) r.transit = true;
        segs.push(cur);
      } else if (!cur.cityKnown && r.city) {
        cur.city = c;
        cur.cityKnown = true;
      }
      r.seg = cur.index;
      cur.rows.push(r);
      if (r.pt) {
        var last = cur.stops[cur.stops.length - 1];
        if (last && hav(last.pt, r.pt) < 0.02) { r.stop = last; last.rows.push(r); }
        else {
          var st = { n: ++n, pt: r.pt, rows: [r], seg: cur.index, far: hav(r.pt, cur.city) > FAR_KM, name: r.place, state: 'fut' };
          cur.stops.push(st);
          r.stop = st;
        }
      }
    });
    var day = { date: date, info: info, title: clean(info.title), rows: rows, segs: segs };
    var h = nightStay(date);
    if (h && segs.length && segs[0].cityKnown) {
      var hp = point(h), first = segs[0].stops[0];
      if (first && hav(first.pt, hp) < 0.02) first.origin = true;
      else segs[0].start = { n: 0, pt: hp, far: false, name: pname(h.place || h.title), booking: h, state: 'fut', rows: [] };
    }
    applyState(day);
    return day;
  }

  function applyState(day) {
    var n = nowInfo(), rows = day.rows;
    rows.forEach(function (r) { r.state = 'fut'; });
    if (n.date > day.date) rows.forEach(function (r) { r.state = 'past'; });
    else if (n.date === day.date) {
      var a = nowAbs(n), found = false;
      rows.forEach(function (r, i) {
        var later = rows.slice(i + 1).some(function (x) { return x.start !== null && x.start <= a; });
        if (r.start !== null && r.start <= a && r.end !== null && a < r.end) r.state = 'cur';
        else if (later || (r.end !== null && r.end <= a)) r.state = 'past';
        else if (!found && r.start !== null && r.start > a) { r.state = 'next'; found = true; }
      });
    }
    var order = { cur: 4, next: 3, fut: 2, past: 1 };
    day.segs.forEach(function (sg) {
      sg.stops.forEach(function (st) {
        var best = 'past';
        st.rows.forEach(function (r) { if (order[r.state] > order[best]) best = r.state; });
        st.state = best;
      });
    });
  }

  function trip() {
    var dep = null, last = null;
    D.bookings.forEach(function (b) {
      var t = tmin(b.time);
      if (b.type === 'flight' && b.from === '인천' && t !== null) {
        var a = dnum(b.date) * 1440 + t - KST;
        if (dep === null || a < dep) dep = a;
      }
    });
    D.schedule.forEach(function (s) {
      var a = sStart(s);
      if (a !== null && (last === null || a > last)) last = a;
    });
    if (dep === null) dep = dnum(D.settings.start) * 1440;
    if (last === null) last = (dnum(D.settings.end) + 1) * 1440;
    return { dep: dep, end: last };
  }
  function phase(n) {
    var t = trip(), a = nowAbs(n);
    return a < t.dep ? 'before' : a >= t.end ? 'after' : 'during';
  }
  function defaultDay() {
    var q = new URLSearchParams(location.search).get('day');
    if (q && dayOf(q)) return q;
    var n = nowInfo();
    return phase(n) === 'during' && dayOf(n.date) ? n.date : D.days[0].date;
  }

  function arrowOf(dx, dy) {
    var a = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    return '↑↗→↘↓↙←↖'.charAt(Math.round(a / 45) % 8);
  }
  function fmtKm(k) {
    return k >= 10 ? Math.round(k) + 'km' : k >= 0.995 ? Math.round(k * 10) / 10 + 'km' : Math.round(k * 100) * 10 + 'm';
  }
  function niceKm(km) {
    var c = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10], b = c[0];
    c.forEach(function (v) { if (v <= km) b = v; });
    return b;
  }
  function farName(st) {
    var m = /\((\w{3})\)/.exec(st.name || '');
    return m && /공항/.test(st.name) ? m[1] + ' 공항' : st.name;
  }
  function textW(s) {
    var w = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      w += c > 255 ? 14.6 : c === 32 ? 4.5 : 8.4;
    }
    return w;
  }
  function pname(s) {
    return clean(s).replace(/\s*\([^)]*\)/g, '').split(',')[0].replace(/^\s+|\s+$/g, '');
  }
  function shortName(s, max) {
    var t = pname(s);
    CITIES.forEach(function (c) {
      if (t.indexOf(c.name + ' ') === 0 && t.length > c.name.length + 2) t = t.slice(c.name.length + 1);
    });
    var w = 0, out = '';
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i), cw = c > 255 ? 14.6 : c === 32 ? 4.5 : 8.4;
      if (w + cw > max) return out + '…';
      w += cw;
      out += t.charAt(i);
    }
    return out;
  }

  function overlap(a, b) {
    var x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    var y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return x > 0 && y > 0 ? x * y : 0;
  }
  function segHits(ax, ay, bx, by, r) {
    var n = 0;
    for (var i = 0; i <= 14; i++) {
      var x = ax + (bx - ax) * i / 14, y = ay + (by - ay) * i / 14;
      if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) n++;
    }
    return n;
  }

  var ATTW = textW('© OpenStreetMap') + 4;

  function layout(seg, W) {
    var gaps = [8, 16, 26, 36], pads = [44, 62, 80, 98], best = null, cur = null, g, p, st;
    for (g = 0; g < gaps.length; g++) for (p = 0; p < pads.length; p++) {
      st = layoutP(seg, W, pads[p], gaps[g]);
      if (!st) return false;
      cur = [pads[p], gaps[g]];
      var sc = st.ell * 100 + st.clip * 5 + st.ov * 200 + st.ln * 30;
      if (!best || sc < best.sc) best = { sc: sc, a: cur };
      if (sc === 0) return true;
    }
    layoutP(seg, W, best.a[0], best.a[1]);
    return true;
  }

  function layoutP(seg, W, padX, gapX) {
    var nodes = (seg.start ? [seg.start] : []).concat(seg.stops);
    seg.stops.forEach(function (t) { t.sh = !!t.origin; });
    if (seg.start) {
      seg.start.alias = null;
      seg.stops.forEach(function (t) { if (!seg.start.alias && hav(t.pt, seg.start.pt) < 0.02) { seg.start.alias = t; t.sh = true; } });
    }
    var near = nodes.filter(function (n) { return !n.far && !n.alias; });
    if (!near.length) return null;
    var lat0 = 0, lon0 = 0;
    near.forEach(function (s) { lat0 += s.pt.lat; lon0 += s.pt.lng; });
    lat0 /= near.length; lon0 /= near.length;
    var cs = Math.cos(lat0 * Math.PI / 180);
    nodes.forEach(function (s) {
      s.kx = (s.pt.lng - lon0) * cs * 111.32;
      s.ky = (lat0 - s.pt.lat) * 110.574;
      s.fl = null;
      s.nm = null;
    });
    var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    near.forEach(function (s) {
      minx = Math.min(minx, s.kx); maxx = Math.max(maxx, s.kx);
      miny = Math.min(miny, s.ky); maxy = Math.max(maxy, s.ky);
    });
    var bw = Math.max(maxx - minx, 0.5), bh = Math.max(maxy - miny, 0.35);
    var padT = 46, padB = 58;
    var H = Math.max(300, Math.min(400, Math.round((W - 2 * padX) * bh / bw + padT + padB)));
    var scale = Math.min((W - 2 * padX) / bw, (H - padT - padB) / bh);
    var cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, oy = padT + (H - padT - padB) / 2;
    seg.P = { lat0: lat0, lon0: lon0, cs: cs, cx: cx, cy: cy, oy: oy, scale: scale };
    nodes.forEach(function (s) {
      s.x = W / 2 + (s.kx - cx) * scale;
      s.y = oy + (s.ky - cy) * scale;
      s.rad = s.n === 0 ? RS : R;
    });
    near.forEach(function (s) { s.bx = s.x; s.by = s.y; });
    var it, i, j, pull = 0.02 * Math.pow(8 / gapX, 2);
    for (it = 0; it < 220; it++) {
      for (i = 0; i < near.length; i++) for (j = i + 1; j < near.length; j++) {
        var a = near[i], b = near[j], dx = b.bx - a.bx, dy = b.by - a.by, d = Math.sqrt(dx * dx + dy * dy), min = a.rad + b.rad + gapX;
        if (d < min) {
          if (d < 0.01) { dx = 1; dy = 0.3; d = 1; }
          var push = (min - d) / 2;
          a.bx -= dx / d * push; a.by -= dy / d * push; b.bx += dx / d * push; b.by += dy / d * push;
        }
      }
      near.forEach(function (s) {
        s.bx += (s.x - s.bx) * pull; s.by += (s.y - s.by) * pull;
        s.bx = Math.max(s.rad + 4, Math.min(W - s.rad - 4, s.bx));
        s.by = Math.max(s.rad + 30, Math.min(H - s.rad - 36, s.by));
      });
    }
    if (seg.start && seg.start.alias) {
      var al = seg.start.alias;
      seg.start.x = al.x; seg.start.y = al.y; seg.start.bx = al.bx; seg.start.by = al.by;
    }
    var obst = [];
    near.forEach(function (s) { obst.push({ x: s.bx - s.rad, y: s.by - s.rad, w: 2 * s.rad, h: 2 * s.rad }); });
    var barKm = niceKm((W * 0.3) / scale);
    var barPx = barKm * scale;
    var fixed = [{ x: 6, y: H - 34, w: barPx + 64, h: 30 }, { x: W - 44, y: 6, w: 40, h: 50 }, { x: W - 8 - ATTW, y: H - 28, w: ATTW + 4, h: 24 }];
    seg.fixed = fixed;
    seg.W = W; seg.H = H; seg.scale = scale; seg.barKm = barKm; seg.barPx = barPx;
    var m = R + 6, nearLines = [];
    for (i = 1; i < nodes.length; i++) {
      if (!nodes[i - 1].far && !nodes[i].far) nearLines.push([nodes[i - 1].x, nodes[i - 1].y, nodes[i].x, nodes[i].y]);
    }
    nodes.forEach(function (s, idx) {
      if (!s.far) return;
      var nb = null, k;
      for (k = idx - 1; k >= 0; k--) if (!nodes[k].far) { nb = nodes[k]; break; }
      if (!nb) for (k = idx + 1; k < nodes.length; k++) if (!nodes[k].far) { nb = nodes[k]; break; }
      var dx = s.kx - nb.kx, dy = s.ky - nb.ky, len = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / len, uy = dy / len, t = 1e9, wall = 'x', tt;
      var x0 = nb.bx, y0 = nb.by;
      if (ux > 0) { tt = (W - m - x0) / ux; if (tt < t) { t = tt; wall = 'x'; } } else if (ux < 0) { tt = (m - x0) / ux; if (tt < t) { t = tt; wall = 'x'; } }
      if (uy > 0) { tt = (H - m - 40 - y0) / uy; if (tt < t) { t = tt; wall = 'y'; } } else if (uy < 0) { tt = (m + 26 - y0) / uy; if (tt < t) { t = tt; wall = 'y'; } }
      var label = farName(s) + ' ' + arrowOf(dx, dy) + ' ' + fmtKm(hav(s.pt, nb.pt));
      var lw = textW(label) + 20, lh = 28;
      var bestScore = 1e18, bestX = x0 + ux * t, bestY = y0 + uy * t, bestLab = null;
      var offs = [0, 26, -26, 52, -52, 78, -78, 104, -104, 130, -130, 160, -160, 190, -190];
      var ix = x0 + ux * t, iy = y0 + uy * t, cands = [];
      offs.forEach(function (o) {
        var px = ix, py = iy;
        if (wall === 'x') py = Math.max(m + 26, Math.min(H - m - 40, py + o));
        else px = Math.max(m, Math.min(W - m, px + o));
        cands.push({ px: px, py: py, pen: Math.abs(o) * 0.3 });
      });
      [[m, m + 26], [W / 2, m + 26], [W - m, m + 26], [W - m, H / 2], [W - m, H - m - 40], [W / 2, H - m - 40], [m, H - m - 40], [m, H / 2]].forEach(function (c) {
        cands.push({ px: c[0], py: c[1], pen: Math.hypot(c[0] - ix, c[1] - iy) * 0.3 });
      });
      var nbs = [nodes[idx - 1], nodes[idx + 1]].filter(function (q) { return q && !q.far; });
      cands.forEach(function (c) {
        [1, -1].forEach(function (side) {
          var lx = Math.max(4, Math.min(W - lw - 4, c.px - lw / 2));
          var ly = side > 0 ? c.py + R + 4 : c.py - R - 4 - lh;
          var rect = { x: lx, y: ly, w: lw, h: lh };
          var bad = { x: c.px - R, y: c.py - R, w: 2 * R, h: 2 * R };
          var sc = 0;
          obst.concat(fixed).forEach(function (r) {
            var inf = { x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12 };
            sc += overlap(rect, inf) * 2 + overlap(bad, inf) * 2;
          });
          nearLines.forEach(function (l) { sc += (segHits(l[0], l[1], l[2], l[3], rect) + segHits(l[0], l[1], l[2], l[3], bad)) * 60; });
          nbs.forEach(function (q) { sc += segHits(c.px, c.py, q.x, q.y, rect) * 60; });
          if (ly < 4 || ly + lh > H - 4) sc += 5000;
          sc += c.pen;
          if (sc < bestScore) { bestScore = sc; bestX = c.px; bestY = c.py; bestLab = rect; }
        });
      });
      s.bx = bestX; s.by = bestY; s.nb = nb;
      s.fl = { x: bestLab.x, y: bestLab.y, w: bestLab.w, h: bestLab.h, text: label };
      obst.push({ x: bestX - R, y: bestY - R, w: 2 * R, h: 2 * R });
      obst.push(bestLab);
    });
    var lines = [];
    for (i = 1; i < nodes.length; i++) {
      var p = nodes[i - 1], q = nodes[i];
      lines.push([p.far ? p.bx : p.x, p.far ? p.by : p.y, q.far ? q.bx : q.x, q.far ? q.by : q.y]);
    }
    var placed = [], stat = { ell: 0, clip: 0, ov: 0, ln: 0 };
    near.forEach(function (s, ni) {
      var pre = s.sh ? '출발·' + s.n + ' ' : '', pw = textW(pre);
      var full = pre + shortName(s.name, 999), mid = pre + shortName(s.name, 136 - pw), compact = pre + shortName(s.name, 76 - pw);
      if (!shortName(s.name, 999)) { if (!pre) return; full = mid = compact = pre.replace(/\s+$/, ''); }
      var variants = [full];
      if (mid !== full) variants.push(mid);
      if (compact !== mid) variants.push(compact);
      var th = 22, gap = 5, best = null, bs = 1e18;
      var pdx = s.bx - s.x, pdy = s.by - s.y, pl = Math.sqrt(pdx * pdx + pdy * pdy);
      variants.forEach(function (text, vi) {
        var tw = textW(text) + 4;
        var dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
        dirs.forEach(function (dv, di) {
          var ux = dv[0], uy = dv[1], d = ux && uy ? (s.rad + gap) / 1.4142 : s.rad + gap;
          var x = s.bx + ux * d - (ux < 0 ? tw : ux > 0 ? 0 : tw / 2);
          var y = s.by + uy * d - (uy < 0 ? th : uy > 0 ? 0 : th / 2);
          var rect = { x: x, y: y, w: tw, h: th }, sc = di * 1.5 + vi * 150;
          if (/…$/.test(text)) sc += 900;
          if (pl > s.rad * 0.7) sc -= (ux * pdx + uy * pdy) / pl * 6;
          if (rect.x < 3) sc += (3 - rect.x) * 40;
          if (rect.x + rect.w > W - 3) sc += (rect.x + rect.w - W + 3) * 40;
          if (rect.y < 3 || rect.y + rect.h > H - 3) sc += 3000;
          obst.forEach(function (r, oi) {
            if (oi === ni) return;
            sc += overlap(rect, r) * 6 + overlap(rect, { x: r.x - 12, y: r.y - 12, w: r.w + 24, h: r.h + 24 }) * 0.6;
          });
          fixed.concat(placed).forEach(function (r) { sc += overlap(rect, r) * 6; });
          lines.forEach(function (l) { sc += segHits(l[0], l[1], l[2], l[3], rect) * 24; });
          if (sc < bs) { bs = sc; best = { x: Math.max(3, Math.min(W - 3 - tw, x)), y: y, w: tw, h: th, text: text, clip: x < 3 || x + tw > W - 3 }; }
        });
      });
      var ovl = 0;
      obst.forEach(function (r, oi) { if (oi !== ni) ovl += overlap(best, r); });
      fixed.concat(placed).forEach(function (r) { ovl += overlap(best, r); });
      if (ovl > 4) stat.ov++;
      var lh2 = 0;
      lines.forEach(function (l) { lh2 += segHits(l[0], l[1], l[2], l[3], best); });
      if (lh2 > 3) stat.ln++;
      s.nm = best;
      placed.push(best);
      if (/…$/.test(best.text)) stat.ell++;
      if (best.clip) stat.clip++;
    });
    return stat;
  }

  function geoSVG(seg, W, H) {
    var G = window.HONEYMOON_GEO, key = GEOKEY[seg.city.name], c = G && key && G[key], P = seg.P;
    if (!c || !P) return '';
    function pr(p) {
      return [W / 2 + ((p[1] - P.lon0) * P.cs * 111.32 - P.cx) * P.scale, P.oy + ((P.lat0 - p[0]) * 110.574 - P.cy) * P.scale];
    }
    function path(pts, close) {
      var xs = [], ys = [], d = '';
      pts.forEach(function (p, i) {
        var q = pr(p);
        xs.push(q[0]); ys.push(q[1]);
        d += (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1);
      });
      return { d: d + (close ? 'Z' : ''), x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
    }
    function seen(o) { return o.x1 > -10 && o.x0 < W + 10 && o.y1 > -10 && o.y0 < H + 10; }
    function polys(list) {
      var d = '';
      (list || []).forEach(function (poly) {
        var outer = path(poly[0], true);
        if (!seen(outer)) return;
        d += outer.d;
        poly.slice(1).forEach(function (r) { d += path(r, true).d; });
      });
      return d;
    }
    function lines(list) {
      var d = '';
      (list || []).forEach(function (l) {
        var o = path(l.line, false);
        if (seen(o)) d += o.d;
      });
      return d;
    }
    var rw = Math.max(6, Math.min(14, P.scale * 0.045)).toFixed(1);
    var out = '<g class="geo"><path class="gs" fill-rule="evenodd" d="' + polys(c.sea) + '"/><path class="gg" fill-rule="evenodd" d="' + polys(c.green) + '"/><path class="gs" fill-rule="evenodd" d="' + polys(c.water) + '"/><path class="gro" style="stroke-width:' + rw + 'px" d="' + lines(c.roads) + '"/><path class="gri" d="' + lines(c.rivers) + '"/></g>';
    return out + '<text class="att" x="' + (W - 8) + '" y="' + (H - 10) + '" text-anchor="end">© OpenStreetMap</text>';
  }

  function mapSVG(seg, sel) {
    var W = Math.min(480, window.innerWidth || 375);
    if (!layout(seg, W)) return '';
    var H = seg.H, out = '<svg class="map" viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" role="img" aria-label="' + esc(seg.city.name) + ' 약도">';
    out += geoSVG(seg, W, H);
    var nodes = (seg.start ? [seg.start] : []).concat(seg.stops), i, lines = '', heads = '';
    var P = seg.P;
    function prj(c) {
      return [W / 2 + ((c[0] - P.lon0) * P.cs * 111.32 - P.cx) * P.scale, P.oy + ((P.lat0 - c[1]) * 110.574 - P.cy) * P.scale];
    }
    for (i = 1; i < nodes.length; i++) {
      var a = nodes[i - 1], b = nodes[i];
      var ax = a.far ? a.bx : a.x, ay = a.far ? a.by : a.y, bx = b.far ? b.bx : b.x, by = b.far ? b.by : b.y;
      var li = a.far || b.far ? null : legInfo(a, b);
      if (li && li.coords) {
        lines += '<polyline class="rt" fill="none" points="' + li.coords.map(function (c) { var q = prj(c); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '"/>';
      } else {
        lines += '<line class="rt' + (a.far || b.far ? ' dsh' : ' ap') + '" x1="' + ax.toFixed(1) + '" y1="' + ay.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y2="' + by.toFixed(1) + '"/>';
      }
      if (Math.hypot(bx - ax, by - ay) > 52) {
        var ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
        heads += '<path class="hd" d="M-5 -5L5 0L-5 5" transform="translate(' + ((ax + bx) / 2).toFixed(1) + ',' + ((ay + by) / 2).toFixed(1) + ') rotate(' + ang.toFixed(1) + ')"/>';
      }
    }
    out += lines + heads;
    nodes.forEach(function (s) {
      if (!s.far && !s.alias) {
        out += '<circle class="pt st-' + s.state + '" cx="' + s.x.toFixed(1) + '" cy="' + s.y.toFixed(1) + '" r="3.5"/>';
        if (Math.hypot(s.bx - s.x, s.by - s.y) > s.rad * 0.7) out += '<line class="ld" x1="' + s.x.toFixed(1) + '" y1="' + s.y.toFixed(1) + '" x2="' + s.bx.toFixed(1) + '" y2="' + s.by.toFixed(1) + '"/>';
      }
    });
    nodes.forEach(function (s) {
      if (s.alias) return;
      var cls = 'bd st-' + s.state + ((sel === s.n || (sel === 0 && s.sh)) ? ' sel' : '') + (s.n === 0 ? ' start' : '');
      var pos = 'translate(' + s.bx.toFixed(1) + ',' + s.by.toFixed(1) + ')';
      if (s.n === 0) out += '<g class="' + cls + '" data-stop="0" transform="' + pos + '"><rect x="-' + RS + '" y="-' + RS + '" width="' + 2 * RS + '" height="' + 2 * RS + '"/></g>';
      else out += '<g class="' + cls + '" data-stop="' + s.n + '" transform="' + pos + '"><circle r="' + R + '"/><text y="5.5">' + s.n + '</text></g>';
      if (s.fl) out += '<g class="fl"><rect x="' + s.fl.x.toFixed(1) + '" y="' + s.fl.y.toFixed(1) + '" width="' + s.fl.w.toFixed(1) + '" height="' + s.fl.h + '"/><text x="' + (s.fl.x + 10).toFixed(1) + '" y="' + (s.fl.y + 19).toFixed(1) + '">' + esc(s.fl.text) + '</text></g>';
      if (s.nm) out += '<text class="nm" x="' + s.nm.x.toFixed(1) + '" y="' + (s.nm.y + 16).toFixed(1) + '">' + esc(s.nm.text) + '</text>';
    });
    var by0 = H - 14;
    out += '<g class="sc"><path d="M12 ' + by0 + 'h' + seg.barPx.toFixed(1) + 'M12 ' + (by0 - 6) + 'v12M' + (12 + seg.barPx).toFixed(1) + ' ' + (by0 - 6) + 'v12"/><text x="' + (12 + seg.barPx + 8).toFixed(1) + '" y="' + (by0 + 5) + '">' + fmtKm(seg.barKm) + '</text></g>';
    out += '<g class="nth" transform="translate(' + (W - 22) + ',24)"><path d="M0 -14L6 4L0 0L-6 4Z"/><text y="22" text-anchor="middle">N</text></g>';
    return out + '</svg>';
  }

  var segSpecs = {};
  var maps = {};
  var mapStat = '';

  function mapSpec(seg, date) {
    var city = GEOKEY[seg.city.name];
    if (!city) return null;
    var nodes = (seg.start ? [seg.start] : []).concat(seg.stops), items = [], index = new Map(), legs = [], fars = [];
    function urlOf(s) {
      var q = '';
      if (s.n === 0) q = s.booking && s.booking.mapQuery;
      else (s.rows || []).forEach(function (r) { if (!q && r.s.mapQuery) q = r.s.mapQuery; });
      return q ? mapUrl(q) : '';
    }
    nodes.forEach(function (s) {
      if (s.far || s.alias) return;
      index.set(s, items.length);
      items.push({ n: s.n, lat: s.pt.lat, lng: s.pt.lng, name: s.name, state: s.state, start: s.n === 0, sh: !!s.sh, pre: s.sh ? '출발·' + s.n + ' ' : '', url: urlOf(s) });
    });
    if (!items.length) return null;
    nodes.forEach(function (s, idx) {
      if (s.far) {
        var nb = null, k;
        for (k = idx - 1; k >= 0; k--) if (!nodes[k].far) { nb = nodes[k]; break; }
        if (!nb) for (k = idx + 1; k < nodes.length; k++) if (!nodes[k].far) { nb = nodes[k]; break; }
        if (!nb) return;
        var dx = s.kx - nb.kx, dy = s.ky - nb.ky, len = Math.sqrt(dx * dx + dy * dy) || 1;
        fars.push({ text: farName(s) + ' ' + arrowOf(dx, dy) + ' ' + fmtKm(hav(s.pt, nb.pt)), ux: dx / len, uy: dy / len });
        return;
      }
      if (idx === 0) return;
      var p = nodes[idx - 1];
      if (p.far) return;
      var ia = index.get(p.alias || p), ib = index.get(s.alias || s);
      if (ia === ib) return;
      var li = legInfo(p, s);
      legs.push({ a: ia, b: ib, coords: li.coords });
    });
    return { key: date + '|' + seg.index, city: city, items: items, legs: legs, fars: fars };
  }

  function mapBlock(seg, date) {
    var svg = mapSVG(seg, null);
    if (!svg) return '';
    var spec = window.HoneymoonDayMap ? mapSpec(seg, date) : null;
    if (!spec) return svg;
    segSpecs[spec.key] = spec;
    return '<div class="mv" data-key="' + esc(spec.key) + '">' + svg + '</div>';
  }

  function specSig(sp) {
    return JSON.stringify([sp.city, sp.items.map(function (i) { return [i.n, i.lat, i.lng, i.name, i.pre, i.url]; }), sp.legs, sp.fars]);
  }

  function selectRow(ent, it) {
    var sec = ent.host && ent.host.closest('section');
    var row = sec && sec.querySelector('.row[data-stop="' + it.n + '"]');
    if (row) toRow(row);
  }

  function mountMaps() {
    var DM = window.HoneymoonDayMap, used = {};
    if (!DM) return;
    [].forEach.call(app.querySelectorAll('.mv'), function (host) {
      var key = host.dataset.key, spec = segSpecs[key], ent = maps[key];
      if (!spec) return;
      if (ent && ent.sig !== specSig(spec)) { ent.destroy(); ent = null; }
      if (!ent) {
        ent = DM.mount(spec, { textW: textW, shortName: shortName, overlap: overlap, segHits: segHits });
        ent.sig = specSig(spec);
        ent.onState = function (e) { if (e.host) e.host.classList.toggle('ok', e.ok && !e.failed); };
        ent.onSelect = function (it) { selectRow(ent, it); };
        maps[key] = ent;
      } else ent.update(spec);
      used[key] = 1;
      ent.host = host;
      if (ent.failed) return;
      host.appendChild(ent.el);
      host.classList.toggle('ok', ent.ok);
      if (ent.ok) ent.relayout();
    });
    Object.keys(maps).forEach(function (k) {
      if (!used[k]) { maps[k].destroy(); delete maps[k]; }
    });
  }

  function statLine() {
    return '<p class="mst">' + esc(mapStat) + '</p>' + wxSource();
  }

  function wxSource() {
    return window.HoneymoonWeather ? '<p class="wsrc"><a href="https://open-meteo.com/" target="_blank" rel="noopener">날씨 Open-Meteo · CC BY 4.0</a></p>' : '';
  }

  function wxNow(city, date, named) {
    var W = window.HoneymoonWeather;
    return W && W.has(city) ? '<div class="wx-now" data-wx="now" data-city="' + esc(city) + '" data-date="' + esc(date) + '"' + (named ? ' data-named="1"' : '') + '></div>' : '';
  }

  function cityNow(day, a) {
    var city = day.rows.length ? day.rows[0].city : null;
    day.rows.forEach(function (r) { if (r.start !== null && r.start <= a && r.city) city = r.city; });
    return city ? city.name : clean(day.info.city);
  }

  function mapLink(label, q) {
    return '<a class="lk map" href="' + esc(mapUrl(q)) + '" target="_blank" rel="noopener">' + PIN + esc(label) + ' ↗</a>';
  }
  function jumpLink(id) {
    return '<button type="button" class="lk jump" data-book="' + esc(id) + '">예약 ›</button>';
  }

  function badge(r) {
    return r.stop ? '<span class="nb st-' + r.state + '" data-stop="' + r.stop.n + '">' + r.stop.n + '</span>' : '';
  }

  function rowHTML(r) {
    var s = r.s, p = r.p, tr = '';
    if (r.transit) {
      var b = r.booking;
      tr = '<div class="tr">' + esc(r.fromCity) + ' → ' + esc(r.city.name) + (b ? ' · ' + (b.type === 'train' ? '열차' : '항공') + ' ' + esc(b.time) + ' → ' + esc(b.endTime) : '') + '</div>';
    }
    var tc = s.time ? '<b>' + esc(s.time) + '</b>' + (s.endTime ? '<span>' + esc(s.endTime) + '</span>' : '') : '';
    if (s.time && schedKst(s)) tc += '<span class="kt">한국 시각</span>';
    var lk = '';
    if (s.mapQuery) lk += mapLink(r.place || p.head, s.mapQuery);
    if (r.booking) lk += jumpLink(r.booking.id);
    return '<li class="row st-' + r.state + (r.transit ? ' transit' : '') + '" data-id="' + esc(r.id) + '"' + (r.stop ? ' data-stop="' + r.stop.n + '"' : '') + ' data-seg="' + r.seg + '"><div class="tc">' + tc + '</div><div class="nc">' + badge(r) + '</div><div class="cc">' + tr + (p.label ? '<span class="lb">' + esc(p.label) + '</span> ' : '') + '<h3>' + esc(p.head) + '</h3>' + (p.tail ? '<p>' + esc(p.tail) + '</p>' : '') + (s.note ? '<p>' + T(s.note) + '</p>' : '') + (r.state === 'cur' ? '<p class="now">지금 진행 중</p>' : '') + (lk ? '<div class="lks">' + lk + '</div>' : '') + '</div></li>';
  }

  function startRowHTML(st) {
    var h = st.booking;
    return '<li class="row start" data-stop="0" data-seg="0"><div class="tc"><b class="sm">출발</b></div><div class="nc"><span class="sq"></span></div><div class="cc"><h3>' + T(st.name) + '</h3><p>전날 밤 숙소</p><div class="lks">' + (h.mapQuery ? mapLink(pname(h.place || h.title), h.mapQuery) : '') + '</div></div></li>';
  }

  var ICONS = {
    walk: '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0"/><path d="M16 17h4"/><path d="M4 13h4"/>',
    taxi: '<path d="M10 2h4"/><path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8"/><path d="M7 14h.01"/><path d="M17 14h.01"/><rect width="18" height="8" x="3" y="10" rx="2"/><path d="M5 18v2"/><path d="M19 18v2"/>',
    train: '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>',
    flight: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2"/>',
    '': '<path d="m18 8 4 4-4 4"/><path d="M2 12h20"/>'
  };
  var MODE_NAME = { walk: '도보', taxi: '택시', train: '기차', flight: '비행기' };
  var routeIdx = null;

  function pict(mode) {
    return '<svg class="ic" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[mode] || ICONS['']) + '</svg>';
  }
  function nk(p) {
    return (+p.lat).toFixed(5) + ',' + (+p.lng).toFixed(5);
  }
  function routeFor(pa, pb, kind) {
    if (!routeIdx) {
      routeIdx = {};
      var all = window.HONEYMOON_ROUTES || {};
      Object.keys(all).forEach(function (k) {
        var m = k.split('|');
        if (m.length !== 2) return;
        var q = m.map(function (x) { var c = x.split(','); return nk({ lat: c[0], lng: c[1] }); });
        routeIdx[q[0] + '|' + q[1]] = all[k];
      });
    }
    var f = routeIdx[nk(pa) + '|' + nk(pb)];
    if (f && f[kind] && f[kind].length > 1) return f[kind];
    var r = routeIdx[nk(pb) + '|' + nk(pa)];
    if (r && r[kind] && r[kind].length > 1) return r[kind].slice().reverse();
    return null;
  }
  function pathKm(c) {
    var k = 0, i;
    for (i = 1; i < c.length; i++) k += hav({ lat: c[i - 1][1], lng: c[i - 1][0] }, { lat: c[i][1], lng: c[i][0] });
    return k;
  }
  function legInfo(a, b) {
    var row = b.rows && b.rows[0], mode = row && row.s.mode ? String(row.s.mode) : '';
    var kind = mode === 'walk' ? 'walk' : mode === 'taxi' ? 'car' : '';
    var coords = kind ? routeFor(a.pt, b.pt, kind) : null;
    if (coords) coords = [[a.pt.lng, a.pt.lat]].concat(coords, [[b.pt.lng, b.pt.lat]]);
    var cs = Math.cos(((a.pt.lat + b.pt.lat) / 2) * Math.PI / 180);
    var dx = (b.pt.lng - a.pt.lng) * cs * 111.32, dy = (a.pt.lat - b.pt.lat) * 110.574;
    return { mode: mode, coords: coords, drawn: !a.far && !b.far, km: coords ? pathKm(coords) : Math.hypot(dx, dy), dx: dx, dy: dy };
  }

  function legHTML(a, b) {
    var li = legInfo(a, b);
    var dist = li.coords ? (MODE_NAME[li.mode] || '경로') + ' ' + fmtKm(li.km) : '직선 ' + fmtKm(li.km) + ' ' + arrowOf(li.dx, li.dy);
    var sample = li.drawn ? ' <i class="ls' + (li.coords ? '' : ' ap') + '"></i>' : '';
    return '<li class="leg' + (li.drawn ? '' : ' out') + '" data-mode="' + li.mode + '">' + pict(li.mode) + '<div class="lt"><b>' + (a.n === 0 ? '출발' : a.n) + ' → ' + b.n + '</b> · ' + dist + (li.drawn ? '' : ' · 지도 밖') + sample + '</div></li>';
  }

  function topHTML(day) {
    var i = D.days.indexOf(day.info);
    return '<div class="top"><button type="button" class="arr" data-d="-1" aria-label="전날"' + (i <= 0 ? ' disabled' : '') + '>‹</button><div class="t"><b>' + esc(day.info.label) + '</b>' + esc(dlabel(day.date)) + ' · ' + esc(day.title) + '</div><button type="button" class="arr" data-d="1" aria-label="다음날"' + (i >= D.days.length - 1 ? ' disabled' : '') + '>›</button></div>';
  }
  function stripHTML(day) {
    var n = nowInfo();
    return '<div class="strip">' + D.days.map(function (d) {
      return '<button type="button" class="dc' + (d.date === day.date ? ' on' : '') + (d.date === n.date ? ' now' : '') + '" data-day="' + esc(d.date) + '"><b>' + +d.date.slice(8) + '</b><span>' + wd(d.date) + '</span>' + (window.HoneymoonWeather ? '<i class="wx-day" data-wx="day" data-city="' + esc(clean(d.city)) + '" data-date="' + esc(d.date) + '"><span>–</span></i>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function planHTML(day) {
    var out = topHTML(day) + stripHTML(day);
    day.segs.forEach(function (sg) {
      if (sg.index > 0) {
        var tr = sg.rows[0], b = tr.booking;
        out += '<div class="band">' + esc(tr.fromCity) + ' → ' + esc(sg.city.name) + (b ? '<small>' + (b.type === 'train' ? '열차' : '항공') + ' ' + esc(b.time) + ' → ' + esc(b.endTime) + '</small>' : '') + '</div>';
      }
      var last = sg.start || null, li = '';
      if (sg.start) li += startRowHTML(sg.start);
      sg.rows.forEach(function (r) {
        if (r.stop) {
          if (last && last !== r.stop) li += legHTML(last, r.stop);
          last = r.stop;
        }
        li += rowHTML(r);
      });
      var svg = sg.stops.length ? mapBlock(sg, day.date) : '';
      out += '<section class="seg" data-seg="' + sg.index + '"><h2 class="city">' + esc(sg.city.name) + '<small>' + sg.rows.length + '건</small></h2>' + (svg ? '<div class="mb">' + svg + '</div>' : '<div class="nomap">약도에 표시할 장소가 없어요</div>') + '<ol>' + li + '</ol></section>';
    });
    return out + statLine() + '<div class="end"></div>';
  }

  function actRow(day) {
    var a = null;
    day.rows.forEach(function (r) { if (r.state === 'cur') a = r; });
    if (!a) day.rows.forEach(function (r) { if (!a && r.state === 'next') a = r; });
    return a;
  }

  function untilText(delta, sameDay, date) {
    if (delta < 60) return delta + '분 뒤';
    if (delta < 1440 && sameDay) {
      var h = Math.floor(delta / 60), m = delta % 60;
      return h + '시간' + (m ? ' ' + m + '분' : '') + ' 뒤';
    }
    return sameDay ? '오늘' : dlabel(date);
  }

  function stayCard(date, head) {
    var h = null;
    D.bookings.forEach(function (b) { if (b.type === 'hotel' && b.date <= date && date < b.endDate) h = b; });
    if (!h) return '';
    return '<div class="sec">' + head + '</div><div class="ln"><b>' + T(h.place || h.title) + '</b><span>' + md(h.date) + ' ~ ' + md(h.endDate) + ' · ' + (dnum(h.endDate) - dnum(h.date)) + '박</span><div class="lks">' + (h.mapQuery ? mapLink(pname(h.place || h.title), h.mapQuery) : '') + jumpLink(h.id) + '</div></div>';
  }

  function todayHTML() {
    var n = nowInfo(), ph = phase(n);
    var out = '<div class="pg">';
    if (ph === 'before') {
      var diff = Math.max(dnum(D.settings.start) - dnum(n.date), 0);
      var fl = null;
      D.bookings.forEach(function (b) { if (!fl && b.type === 'flight' && b.from === '인천') fl = b; });
      out += '<div class="kick">출발까지</div><div class="now">D-' + diff + '</div>';
      out += wxNow(CITIES[0].name, n.date, true);
      if (fl) {
        out += '<div class="nx"><div class="nl">첫 일정 · 출국</div><div class="nt"><b>' + esc(fl.time) + '</b><span>' + esc(dlabel(fl.date)) + '</span></div><h2>' + esc(clean(fl.title).replace(/>/g, ' → ')) + '</h2><p>' + esc(fl.time) + ' 출발(한국 시각) → ' + esc(fl.endTime) + ' 도착(현지 시각)</p><div class="lks">' + (safeUrl(fl.vendorUrl) ? '<a class="lk bkg" href="' + esc(fl.vendorUrl) + '" target="_blank" rel="noopener">예약 · ' + T(fl.vendor) + ' ↗</a>' : '') + jumpLink(fl.id) + '</div></div>';
      }
      out += stayCard(D.settings.start, '처음 묵는 곳');
      var first = D.schedule.filter(function (s) { return s.date === D.settings.start; });
      out += '<div class="sec">첫날 일정</div><ul class="mini">' + first.map(function (s) {
        var p = splitTitle(s.title);
        return '<li><b>' + esc(s.time || p.label || '·') + '</b><span>' + esc(p.head) + '</span></li>';
      }).join('') + '</ul><div class="lks"><button type="button" class="lk jump" data-plan="' + esc(D.settings.start) + '">전체 일정 보기 ›</button></div>' + wxSource() + '</div>';
      return out;
    }
    if (ph === 'after') {
      return out + '<div class="kick">여행 끝</div><div class="now">수고했어요</div><p class="mu">' + T(D.settings.title) + ' · ' + D.days.length + '일</p><div class="lks"><button type="button" class="lk jump" data-plan="' + esc(D.days[0].date) + '">일정 다시 보기 ›</button></div></div>';
    }
    var day = build(dayOf(n.date) ? n.date : D.days[0].date);
    var a = nowAbs(n), cur = null, nxt = null, i;
    day.rows.forEach(function (r) { if (r.state === 'cur') cur = r; });
    for (i = 0; i < D.schedule.length; i++) {
      var st = sStart(D.schedule[i]);
      if (st !== null && st > a) { nxt = D.schedule[i]; break; }
    }
    var nrow = null;
    if (nxt) day.rows.forEach(function (r) { if (r.s === nxt) nrow = r; });
    var ns = nxt ? splitTitle(nxt.title) : null;
    out += '<div class="kick">' + esc(dlabel(n.date)) + ' · ' + esc(day.info.label) + ' · ' + esc(day.info.city) + '</div><div class="now">지금 ' + hm(n.min) + '</div>';
    out += wxNow(cityNow(day, a), n.date, false);
    if (nxt) {
      var sameDay = nxt.date === n.date;
      out += '<div class="nx"><div class="nl">다음</div><div class="nt"><b>' + esc(nxt.time) + '</b><span>' + esc(untilText(sStart(nxt) - a, sameDay, nxt.date)) + '</span></div><h2>' + esc(ns.head) + '</h2>' + (ns.tail ? '<p>' + esc(ns.tail) + '</p>' : '') + (!sameDay ? '<p>' + esc(dlabel(nxt.date)) + (schedKst(nxt) ? ' · 한국 시각' : '') + '</p>' : '') + '<div class="lks">' + (nxt.mapQuery ? mapLink(clean(nxt.place) || ns.head, nxt.mapQuery) : '') + (nxt.bookingId ? jumpLink(nxt.bookingId) : '') + '</div></div>';
    }
    if (cur) out += '<div class="cr">진행 중 · ' + esc(cur.s.time) + ' ' + esc(cur.p.head) + '</div>';
    var seg = day.segs[(nrow || cur || day.rows[0]).seg];
    var svg = seg.stops.length ? mapBlock(seg, day.date) : '';
    if (svg) out += '<div class="mapbox">' + svg + '</div>';
    out += stayCard(n.date, '오늘 묵는 곳');
    var rest = day.rows.filter(function (r) { return r.state === 'fut' && r.s !== nxt; });
    out += '<div class="sec">오늘 남은 일정</div>' + (rest.length ? '<ul class="mini">' + rest.slice(0, 6).map(function (r) {
      return '<li><b>' + esc(r.s.time || r.p.label || '·') + '</b><span>' + esc(r.p.head) + '</span></li>';
    }).join('') + '</ul>' : '<p class="mu">남은 일정이 없어요</p>') + '<div class="lks"><button type="button" class="lk jump" data-plan="' + esc(n.date) + '">전체 일정 보기 ›</button></div>' + statLine() + '</div>';
    return out;
  }

  function bookKey(b) {
    var t = tmin(b.time);
    return b.date + ' ' + (t === null ? '99:99' : hm(t));
  }

  function bookHTML() {
    var list = D.bookings.slice().sort(function (x, y) { return bookKey(x) < bookKey(y) ? -1 : bookKey(x) > bookKey(y) ? 1 : 0; });
    return '<div class="pg"><div class="kick">예약 ' + list.length + '건</div><h1>예약</h1><ul class="bk">' + list.map(function (b) {
      var when, nt = [];
      if (b.type === 'hotel') when = dlabel(b.date) + ' → ' + dlabel(b.endDate) + ' · ' + (dnum(b.endDate) - dnum(b.date)) + '박';
      else if (b.type === 'flight' || b.type === 'train') {
        when = dlabel(b.date) + (b.endDate && b.endDate !== b.date ? ' → ' + dlabel(b.endDate) : '') + ' ' + b.time + ' → ' + b.endTime;
        if (b.type === 'flight' && b.from === '인천') nt.push('출발은 한국 시각, 도착은 현지 시각');
        if (b.type === 'flight' && b.to === '인천') nt.push('출발은 현지 시각, 도착은 한국 시각');
      } else when = dlabel(b.date) + (b.time ? ' ' + b.time : '');
      if (b.note) nt.push(clean(b.note));
      var lk = '';
      if (b.mapQuery) lk += mapLink(pname(b.place || b.title), b.mapQuery);
      if (safeUrl(b.vendorUrl)) lk += '<a class="lk bkg" href="' + esc(b.vendorUrl) + '" target="_blank" rel="noopener">예약 · ' + T(b.vendor) + ' ↗</a>';
      return '<li data-id="' + esc(b.id) + '"><div class="bt">' + esc(KIND[b.type] || '기타') + '</div><h3>' + esc(clean(b.title).replace(/>/g, ' → ')) + '</h3><div class="bw">' + esc(when) + '</div>' + (nt.length ? '<p>' + esc(nt.join(' · ')) + '</p>' : '') + (lk ? '<div class="lks">' + lk + '</div>' : '') + '</li>';
    }).join('') + '</ul></div>';
  }

  function packHTML() {
    var groups = [], map = {};
    D.places.forEach(function (p) {
      var g = clean(p.group) || '장소';
      if (!map[g]) { map[g] = []; groups.push(g); }
      map[g].push(p);
    });
    var out = '<div class="pg"><h1>짐 · 체크리스트</h1>';
    groups.forEach(function (g) {
      out += '<div class="kick">' + esc(g) + '</div><ul class="bk">' + map[g].map(function (p) {
        return '<li><h3>' + T(p.name) + '</h3>' + (p.address ? '<div class="bw">' + T(p.address) + '</div>' : '') + (p.note ? '<p>' + T(p.note) + '</p>' : '') + (p.mapQuery ? '<div class="lks">' + mapLink(clean(p.name).replace(/\s*\(.*$/, ''), p.mapQuery) + '</div>' : '') + '</li>';
      }).join('') + '</ul>';
    });
    var done = D.checklist.filter(function (c) { return c.done; }).length;
    out += '<div class="kick" style="margin-top:28px">체크리스트 · 완료 ' + done + ' / ' + D.checklist.length + '</div><p class="mu">체크는 구글 시트에서 바꿔요</p><ul class="ckl">' + D.checklist.map(function (c) {
      return '<li class="' + (c.done ? 'on' : '') + '"><span class="bx">' + (c.done ? '✓' : '') + '</span><span>' + T(c.text) + '</span></li>';
    }).join('') + '</ul></div>';
    return out;
  }

  function tabFromHash() {
    var h = location.hash.slice(1);
    return TABS.some(function (t) { return t[0] === h; }) ? h : 'today';
  }

  function setActive(row) {
    if (!row) return;
    [].forEach.call(document.querySelectorAll('.row.on'), function (r) { r.classList.remove('on'); });
    row.classList.add('on');
    [].forEach.call(document.querySelectorAll('g.bd.sel'), function (g) { g.classList.remove('sel'); });
    var sec = row.closest('section'), host = sec && sec.querySelector('.mv');
    if (row.dataset.stop !== undefined) {
      var g = sec && sec.querySelector('g.bd[data-stop="' + row.dataset.stop + '"]');
      if (g) g.classList.add('sel');
    }
    Object.keys(maps).forEach(function (k) {
      var on = host && host.dataset.key === k && row.dataset.stop !== undefined;
      maps[k].select(on ? +row.dataset.stop : null);
    });
  }
  function onScroll() {
    var a = null;
    [].forEach.call(document.querySelectorAll('.row'), function (r) { if (r.getBoundingClientRect().top <= 140) a = r; });
    if (a) setActive(a);
  }
  function toRow(row) {
    window.scrollTo(0, row.getBoundingClientRect().top + window.scrollY - 100);
    setActive(row);
  }

  function draw(keep) {
    if (!D) return;
    var y = window.scrollY, tab = state.tab, html;
    if (tab === 'plan') {
      if (!dayOf(state.day)) state.day = defaultDay();
      state.cache = build(state.day);
      html = planHTML(state.cache);
    } else html = { today: todayHTML, book: bookHTML, pack: packHTML }[tab]();
    app.innerHTML = (state.offline ? '<div class="off">오프라인 — 마지막으로 받은 일정</div>' : '') + html;
    nav.innerHTML = '<div>' + TABS.map(function (t) {
      return '<a href="#' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</a>';
    }).join('') + '<button type="button" id="hola">Hola</button></div>';
    mountMaps();
    if (window.HoneymoonWeather) window.HoneymoonWeather.fill();
    if (state.focus) {
      var el = app.querySelector('[data-id="' + state.focus.replace(/"/g, '') + '"]');
      state.focus = '';
      if (el) {
        window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 24);
        el.classList.add('flash');
        return;
      }
    }
    if (keep) {
      window.scrollTo(0, y);
      if (tab === 'plan') onScroll();
      return;
    }
    if (tab === 'plan') {
      var act = actRow(state.cache);
      if (act) {
        var sec = document.querySelector('section[data-seg="' + act.seg + '"]');
        var prev = sec.previousElementSibling;
        var anchor = prev && prev.className === 'band' ? prev : sec;
        window.scrollTo(0, anchor.getBoundingClientRect().top + window.scrollY - 48);
        setActive(document.querySelector('[data-id="' + act.id + '"]'));
      } else {
        window.scrollTo(0, 0);
        setActive(document.querySelector('.row'));
      }
    } else window.scrollTo(0, 0);
  }

  function go(tab) {
    if (location.hash.slice(1) === tab) {
      state.tab = tab;
      draw(false);
    } else location.hash = '#' + tab;
  }

  window.addEventListener('hashchange', function () {
    state.tab = tabFromHash();
    draw(false);
  });

  app.addEventListener('click', function (e) {
    var arr = e.target.closest('.arr');
    if (arr) {
      var i = D.days.indexOf(dayOf(state.day)) + +arr.dataset.d;
      state.day = D.days[Math.max(0, Math.min(D.days.length - 1, i))].date;
      draw(false);
      return;
    }
    var dc = e.target.closest('[data-day]');
    if (dc) { state.day = dc.dataset.day; draw(false); return; }
    var bk = e.target.closest('[data-book]');
    if (bk) { state.focus = bk.dataset.book; go('book'); return; }
    var pl = e.target.closest('[data-plan]');
    if (pl) { state.day = pl.dataset.plan; go('plan'); return; }
    var bd = e.target.closest('g.bd');
    if (bd) {
      var sec = bd.closest('section'), row = sec && sec.querySelector('.row[data-stop="' + bd.dataset.stop + '"]');
      if (row) toRow(row);
      return;
    }
    if (e.target.closest('a')) return;
    var r = e.target.closest('.row');
    if (r) setActive(r);
  });

  window.addEventListener('scroll', function () {
    if (state.tab === 'plan' && state.cache) onScroll();
  }, { passive: true });

  function render(data, opts) {
    var first = !D;
    D = data;
    state.offline = !!(opts && opts.offline);
    state.tab = tabFromHash();
    if (!dayOf(state.day)) state.day = defaultDay();
    draw(!first);
  }

  setInterval(function () {
    if (state.tab === 'today' && D) draw(true);
  }, 60000);

  var PH = window.HONEYMOON_PHRASES || [];
  var spEl, bigEl, lv = 0, playing = null, playTimer = 0;

  function phHTML() {
    var out = '', g = '', i;
    for (i = 0; i < PH.length; i++) {
      var p = PH[i];
      if (p.group !== g) { g = p.group; out += '<h3 class="sp-g">' + esc(g) + '</h3>'; }
      out += '<div class="sp-r" data-i="' + i + '"><button type="button" class="sp-s" data-say="' + i + '"><span class="es">' + esc(p.es) + '</span><span class="sp-now">재생 중</span><span class="ko">' + esc(p.ko) + '</span><span class="mn">' + esc(p.meaning) + '</span></button><button type="button" class="sp-b" data-big="' + i + '" aria-label="크게 보기">크게</button></div>';
    }
    return out;
  }

  function mark(i) {
    playing = i;
    var rows = spEl.querySelectorAll('.sp-r');
    Array.prototype.forEach.call(rows, function (r) { r.classList.toggle('pl', i !== null && +r.dataset.i === i); });
  }

  function stopSay() {
    clearTimeout(playTimer);
    if (window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch (e) {}
    mark(null);
  }

  function say(i) {
    var ss = window.speechSynthesis, p = PH[i];
    if (!ss || !p || !window.SpeechSynthesisUtterance) return;
    if (playing === i) { stopSay(); return; }
    stopSay();
    var lang = p.lang || 'es-ES', u = new window.SpeechSynthesisUtterance(p.es);
    u.lang = lang;
    var vs = ss.getVoices ? ss.getVoices() : [], v = null, base = lang.slice(0, 2).toLowerCase();
    vs.forEach(function (x) {
      var l = String(x.lang).replace('_', '-').toLowerCase();
      if (!v && l === lang.toLowerCase()) v = x;
    });
    if (!v && lang !== 'es-ES') {
      vs.forEach(function (x) { if (!v && String(x.lang).slice(0, 2).toLowerCase() === base) v = x; });
      if (!v) {
        u.lang = 'es-ES';
        vs.forEach(function (x) { if (!v && String(x.lang).replace('_', '-').toLowerCase() === 'es-es') v = x; });
      }
    }
    if (v) try { u.voice = v; } catch (e) {}
    var done = function () { if (playing === i) mark(null); clearTimeout(playTimer); };
    u.onend = done;
    u.onerror = done;
    mark(i);
    playTimer = setTimeout(done, 9000);
    try { ss.speak(u); } catch (e) { done(); }
  }

  function applyLv(n) {
    lv = n;
    spEl.classList.toggle('on', n >= 1);
    bigEl.classList.toggle('on', n >= 2);
    document.body.classList.toggle('lock', n >= 1);
    spEl.setAttribute('aria-hidden', n >= 1 ? 'false' : 'true');
    bigEl.setAttribute('aria-hidden', n >= 2 ? 'false' : 'true');
    if (n === 0) stopSay();
  }
  function openSp() {
    if (lv) return;
    history.pushState({ sp: 1 }, '');
    applyLv(1);
    spEl.querySelector('.sp-l').scrollTop = 0;
    spEl.querySelector('.sp-x').focus();
  }
  function openBig(i) {
    var p = PH[i];
    if (!p || lv !== 1) return;
    stopSay();
    bigEl.querySelector('.big-es').textContent = p.es;
    bigEl.querySelector('.big-ko').textContent = p.meaning;
    history.pushState({ sp: 2 }, '');
    applyLv(2);
    bigEl.focus();
  }
  function closeSp() {
    if (lv) history.back();
  }

  function initSp() {
    if (!PH.length) return;
    if (history.state && history.state.sp) history.replaceState(null, '');
    spEl = document.createElement('div');
    spEl.id = 'sp';
    spEl.setAttribute('aria-hidden', 'true');
    spEl.innerHTML = '<div class="sp-bg" data-close="1"></div><div class="sp-pn" role="dialog" aria-modal="true" aria-label="바로 쓰는 스페인어"><div class="sp-h"><h2>바로 쓰는 스페인어</h2><button type="button" class="sp-x" data-close="1">닫기</button></div><div class="sp-l">' + phHTML() + '</div></div>';
    bigEl = document.createElement('button');
    bigEl.type = 'button';
    bigEl.id = 'big';
    bigEl.setAttribute('aria-hidden', 'true');
    bigEl.innerHTML = '<span class="big-es"></span><span class="big-ko"></span><span class="big-hint">화면을 누르면 닫혀요</span>';
    document.body.appendChild(spEl);
    document.body.appendChild(bigEl);
    nav.addEventListener('click', function (e) {
      if (e.target.closest('#hola')) openSp();
    });
    spEl.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { closeSp(); return; }
      var b = e.target.closest('[data-big]');
      if (b) { openBig(+b.dataset.big); return; }
      var s = e.target.closest('[data-say]');
      if (s) say(+s.dataset.say);
    });
    bigEl.addEventListener('click', closeSp);
    window.addEventListener('popstate', function () {
      applyLv(history.state && history.state.sp ? history.state.sp : 0);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lv) closeSp();
    });
    if (window.speechSynthesis && window.speechSynthesis.getVoices) window.speechSynthesis.getVoices();
  }

  initSp();

  function inMap(t) {
    return !!(t && t.closest && t.closest('.maplibregl-map'));
  }
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (!inMap(e.target)) e.preventDefault(); });
  });
  document.addEventListener('touchmove', function (e) {
    if (e.touches.length > 1 && !inMap(e.target)) e.preventDefault();
  }, { passive: false });

  function setStat(t) {
    mapStat = t;
    [].forEach.call(document.querySelectorAll('.mst'), function (p) { p.textContent = t; });
  }
  function refreshStat() {
    var O = window.HoneymoonOffline;
    if (!O) return Promise.resolve();
    var pg = O.progress();
    if (pg.running) { setStat('지도 저장 중 ' + pg.done + '/' + pg.total); return Promise.resolve(); }
    return O.status().then(function (st) {
      var all = O.cities.every(function (c) { return st[c]; });
      setStat(all ? '지도 저장됨' : '지도 저장 안 됨');
      return all;
    });
  }
  function initOffline() {
    var O = window.HoneymoonOffline;
    if (!O) return;
    O.onProgress(refreshStat);
    O.register().then(refreshStat).then(function (all) {
      if (all === false) O.prefetch();
    });
  }
  initOffline();

  if (window.HoneymoonLoad) window.HoneymoonLoad(render);
  else if (window.HONEYMOON_DATA) render(window.HONEYMOON_DATA);
})();
