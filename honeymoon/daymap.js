(function () {
  'use strict';

  var BASE = new URL('./', document.currentScript ? document.currentScript.src : location.href);
  var BOX = {
    barcelona: [[2.128, 41.361], [2.217, 41.433]],
    granada: [[-3.634, 37.158], [-3.563, 37.2]],
    madrid: [[-3.735, 40.387], [-3.655, 40.439]]
  };
  var R = 15;
  var RS = 9;
  var libsP = null;
  var H = null;

  function loadScript(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = new URL(src, BASE).href;
      s.onload = ok;
      s.onerror = function () { no(new Error(src)); };
      document.head.appendChild(s);
    });
  }

  function libs() {
    if (!libsP) {
      libsP = loadScript('vendor/maplibre-gl.js')
        .then(function () { return loadScript('vendor/pmtiles.js'); })
        .then(function () { return loadScript('map/map.js'); })
        .catch(function (e) { libsP = null; throw e; });
    }
    return libsP;
  }

  function rectOf(p, r) {
    return { x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r };
  }

  function mount(spec, helpers) {
    H = helpers;
    var el = document.createElement('div');
    el.className = 'mvm';
    var ent = {
      el: el,
      key: spec.key,
      spec: spec,
      ok: false,
      failed: false,
      dead: false,
      map: null,
      pins: [],
      names: [],
      fars: [],
      sel: null,
      onState: null,
      onSelect: null
    };

    function fail(err) {
      if (ent.failed || ent.ok) return;
      ent.failed = true;
      if (ent.map) try { ent.map.remove(); } catch (e) {}
      ent.map = null;
      el.innerHTML = '';
      if (ent.onState) ent.onState(ent);
    }

    function project(it) {
      return ent.map.project([it.lng, it.lat]);
    }

    function lineSegs() {
      var out = [];
      ent.spec.legs.forEach(function (lg) {
        var pts = lg.coords ? lg.coords : [[ent.spec.items[lg.a].lng, ent.spec.items[lg.a].lat], [ent.spec.items[lg.b].lng, ent.spec.items[lg.b].lat]];
        for (var i = 1; i < pts.length; i++) {
          var a = ent.map.project(pts[i - 1]), b = ent.map.project(pts[i]);
          out.push([a.x, a.y, b.x, b.y]);
        }
      });
      return out;
    }

    function fixedRects(W, Hh) {
      return [
        { x: W - 56, y: 0, w: 56, h: 104 },
        { x: W - 40, y: Hh - 40, w: 40, h: 40 },
        { x: 0, y: Hh - 36, w: 120, h: 36 }
      ];
    }

    function lockZoom() {
      var bb = BOX[ent.spec.city], W = el.clientWidth, Hh = el.clientHeight;
      if (!ent.map || !W || !Hh) return;
      function mx(lng) { return (lng + 180) / 360; }
      function my(lat) { var q = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI); }
      var z = Math.max(Math.log(W / (512 * (mx(bb[1][0]) - mx(bb[0][0])))), Math.log(Hh / (512 * (my(bb[0][1]) - my(bb[1][1]))))) / Math.LN2;
      ent.map.setMinZoom(Math.max(11, z + 0.02));
    }

    function relax(pts, items, W, Hh) {
      var bp = pts.map(function (p) { return { x: p.x, y: p.y }; }), it, i, j, gap = 8, pull = 0.02;
      for (it = 0; it < 200; it++) {
        for (i = 0; i < bp.length; i++) for (j = i + 1; j < bp.length; j++) {
          var a = bp[i], b = bp[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
          var min = (items[i].start ? RS : R) + (items[j].start ? RS : R) + gap;
          if (d < min) {
            if (d < 0.01) { dx = 1; dy = 0.3; d = 1.04; }
            var push = (min - d) / 2;
            a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
          }
        }
        bp.forEach(function (b, k) {
          var rad = items[k].start ? RS : R;
          b.x += (pts[k].x - b.x) * pull; b.y += (pts[k].y - b.y) * pull;
          b.x = Math.max(rad + 4, Math.min(W - rad - 4, b.x));
          b.y = Math.max(rad + 4, Math.min(Hh - rad - 4, b.y));
        });
      }
      return bp;
    }

    function place() {
      if (!ent.map) return;
      var W = el.clientWidth, Hh = el.clientHeight;
      if (!W || !Hh) return;
      var items = ent.spec.items, pts = items.map(project), bp = relax(pts, items, W, Hh);
      var circ = bp.map(function (p, i) { return rectOf(p, items[i].start ? RS : R); });
      items.forEach(function (it, i) {
        var face = ent.pins[i].lastChild, dot = ent.pins[i].firstChild, ld = dot.nextSibling;
        var ox = bp[i].x - pts[i].x, oy = bp[i].y - pts[i].y, rad = it.start ? RS : R, dist = Math.sqrt(ox * ox + oy * oy);
        face.style.left = (ox - (it.start ? 10 : R)) + 'px';
        face.style.top = (oy - (it.start ? 10 : R)) + 'px';
        ld.style.display = dist > rad * 0.7 ? 'block' : 'none';
        ld.style.width = dist.toFixed(1) + 'px';
        ld.style.transform = 'rotate(' + (Math.atan2(oy, ox) * 180 / Math.PI).toFixed(1) + 'deg)';
      });
      var lines = lineSegs(), fixed = fixedRects(W, Hh), placed = [], i;

      ent.fars.forEach(function (f) {
        var fx = ent.spec.fars[f.i], lw = H.textW(fx.text) + 20, lh = 28, m = 8;
        var cx = W / 2, cy = Hh / 2, ux = fx.ux, uy = fx.uy, t = 1e9, tt;
        if (ux > 0) t = Math.min(t, (W - m - lw / 2 - cx) / ux); else if (ux < 0) t = Math.min(t, (m + lw / 2 - cx) / ux);
        if (uy > 0) t = Math.min(t, (Hh - m - lh / 2 - cy) / uy); else if (uy < 0) t = Math.min(t, (m + lh / 2 - cy) / uy);
        var ix = cx + ux * t, iy = cy + uy * t, cands = [], offs = [0, 40, -40, 80, -80, 120, -120, 160, -160];
        var horizontal = Math.abs(iy - Hh / 2) > Math.abs(ix - W / 2) * (Hh / W);
        offs.forEach(function (o) {
          var px = ix, py = iy;
          if (horizontal) px += o; else py += o;
          cands.push({ x: px, y: py, pen: Math.abs(o) * 0.3 });
        });
        [[m + lw / 2, m + lh / 2], [W / 2, m + lh / 2], [W - m - lw / 2, m + lh / 2], [W - m - lw / 2, Hh / 2], [W - m - lw / 2, Hh - m - lh / 2], [W / 2, Hh - m - lh / 2], [m + lw / 2, Hh - m - lh / 2], [m + lw / 2, Hh / 2]].forEach(function (c) {
          cands.push({ x: c[0], y: c[1], pen: Math.hypot(c[0] - ix, c[1] - iy) * 0.3 + 6 });
        });
        var best = null, bs = 1e18;
        cands.forEach(function (c) {
          var rect = { x: Math.max(m, Math.min(W - m - lw, c.x - lw / 2)), y: Math.max(m, Math.min(Hh - m - lh, c.y - lh / 2)), w: lw, h: lh };
          var sc = c.pen;
          circ.forEach(function (r) { sc += H.overlap(rect, { x: r.x - 8, y: r.y - 8, w: r.w + 16, h: r.h + 16 }) * 3 + H.overlap(rect, { x: r.x - 70, y: r.y - 30, w: r.w + 140, h: r.h + 60 }) * 0.5; });
          fixed.forEach(function (r) { sc += H.overlap(rect, r) * 5; });
          placed.forEach(function (r) { sc += H.overlap(rect, r) * 5; });
          lines.forEach(function (l) { sc += H.segHits(l[0], l[1], l[2], l[3], rect) * 60; });
          if (sc < bs) { bs = sc; best = rect; }
        });
        f.el.style.left = best.x.toFixed(1) + 'px';
        f.el.style.top = best.y.toFixed(1) + 'px';
        f.el.style.width = best.w.toFixed(1) + 'px';
        placed.push(best);
      });

      var all = fixed.concat(placed);
      items.forEach(function (it, ni) {
        var nm = ent.names[ni], p = bp[ni], rad = it.start ? RS : R;
        var pre = it.pre || '', pw = H.textW(pre);
        var core = it.name ? H.shortName(it.name, 999) : '';
        if (!core && !pre) { nm.el.style.display = 'none'; return; }
        var full = pre + core, mid = pre + H.shortName(it.name || '', 136 - pw), compact = pre + H.shortName(it.name || '', 76 - pw);
        if (!core) full = mid = compact = pre.replace(/\s+$/, '');
        var variants = [full];
        if (mid !== full) variants.push(mid);
        if (compact !== mid) variants.push(compact);
        var th = 22, gap = 5, best = null, bs = 1e18;
        variants.forEach(function (text, vi) {
          var tw = H.textW(text) + 4;
          [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (dv, di) {
            var ux = dv[0], uy = dv[1], d = ux && uy ? (rad + gap) / 1.4142 : rad + gap;
            var x = p.x + ux * d - (ux < 0 ? tw : ux > 0 ? 0 : tw / 2);
            var y = p.y + uy * d - (uy < 0 ? th : uy > 0 ? 0 : th / 2);
            var rect = { x: x, y: y, w: tw, h: th }, sc = di * 1.5 + vi * 150;
            if (/…$/.test(text)) sc += 900;
            if (rect.x < 3) sc += (3 - rect.x) * 150;
            if (rect.x + rect.w > W - 3) sc += (rect.x + rect.w - W + 3) * 150;
            if (rect.y < 3 || rect.y + rect.h > Hh - 3) sc += 3000;
            circ.forEach(function (r, oi) {
              if (oi === ni) return;
              sc += H.overlap(rect, r) * 6 + H.overlap(rect, { x: r.x - 12, y: r.y - 12, w: r.w + 24, h: r.h + 24 }) * 0.6;
            });
            all.forEach(function (r) { sc += H.overlap(rect, r) * 6; });
            lines.forEach(function (l) { sc += H.segHits(l[0], l[1], l[2], l[3], rect) * 24; });
            if (sc < bs) { bs = sc; best = { x: x, y: y, w: tw, h: th, text: text }; }
          });
        });
        nm.el.style.display = '';
        nm.el.firstChild.textContent = best.text;
        nm.marker.setOffset([best.x - pts[ni].x, best.y - pts[ni].y]);
        all.push(best);
      });
    }

    function setState(pin, it) {
      pin.className = 'hm-pin st-' + it.state + (it.start ? ' start' : '') + (ent.sel !== null && (ent.sel === it.n || (ent.sel === 0 && it.sh)) ? ' on' : '');
    }

    function build() {
      var map = ent.map, spec = ent.spec;
      map.addControl(new maplibregl.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-left');
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      var at = el.querySelector('.maplibregl-ctrl-attrib');
      if (at) { at.classList.remove('maplibregl-compact-show'); at.removeAttribute('open'); }
      var feats = spec.legs.map(function (lg) {
        var c = lg.coords || [[spec.items[lg.a].lng, spec.items[lg.a].lat], [spec.items[lg.b].lng, spec.items[lg.b].lat]];
        return { type: 'Feature', properties: { ap: lg.coords ? 0 : 1 }, geometry: { type: 'LineString', coordinates: c } };
      });
      var lay = { 'line-join': 'round', 'line-cap': 'round' };
      map.addSource('dayroute', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
      map.addLayer({ id: 'dayroute-c', type: 'line', source: 'dayroute', layout: lay, paint: { 'line-color': '#FFFFFF', 'line-width': 5, 'line-opacity': 0.85 } });
      map.addLayer({ id: 'dayroute', type: 'line', source: 'dayroute', filter: ['==', ['get', 'ap'], 0], layout: lay, paint: { 'line-color': '#171717', 'line-width': 2 } });
      map.addLayer({ id: 'dayroute-ap', type: 'line', source: 'dayroute', filter: ['==', ['get', 'ap'], 1], layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': '#171717', 'line-width': 2, 'line-dasharray': [2.5, 2] } });
      spec.items.forEach(function (it) {
        var pin = document.createElement('div');
        pin.innerHTML = '<u></u><s></s>' + (it.start ? '<i></i>' : '<b></b>');
        var face = pin.lastChild;
        if (!it.start) face.textContent = it.n;
        setState(pin, it);
        face.addEventListener('click', function (e) {
          e.stopPropagation();
          if (ent.onSelect) ent.onSelect(it);
        });
        new maplibregl.Marker({ element: pin, anchor: 'center' }).setLngLat([it.lng, it.lat]).addTo(map);
        var lab = document.createElement('div');
        lab.className = 'hm-nm';
        var inner = document.createElement(it.url ? 'a' : 'span');
        if (it.url) { inner.href = it.url; inner.target = '_blank'; inner.rel = 'noopener'; }
        lab.appendChild(inner);
        var marker = new maplibregl.Marker({ element: lab, anchor: 'top-left', offset: [0, 0] }).setLngLat([it.lng, it.lat]).addTo(map);
        ent.pins.push(pin);
        ent.names.push({ el: lab, marker: marker });
      });
      spec.fars.forEach(function (fx, i) {
        var d = document.createElement('div');
        d.className = 'hm-far';
        d.textContent = fx.text;
        el.appendChild(d);
        ent.fars.push({ i: i, el: d });
      });
      map.on('zoomend', place);
      map.on('resize', function () { lockZoom(); place(); });
    }

    function ready(api) {
      ent.map = api.map;
      build();
      lockZoom();
      place();
      ent.ok = true;
      if (ent.onState) ent.onState(ent);
    }

    ent.update = function (next) {
      ent.spec.items.forEach(function (it, i) {
        if (next.items[i]) it.state = next.items[i].state;
        if (ent.pins[i]) setState(ent.pins[i], it);
      });
    };
    ent.select = function (n) {
      ent.sel = n;
      var target = null;
      ent.spec.items.forEach(function (it, i) {
        if (ent.pins[i]) setState(ent.pins[i], it);
        if (n !== null && (it.n === n || (n === 0 && it.sh))) target = it;
      });
      if (target && ent.map) {
        var p = project(target), W = el.clientWidth, Hh = el.clientHeight;
        if (p.x < 20 || p.y < 20 || p.x > W - 20 || p.y > Hh - 20) ent.map.easeTo({ center: [target.lng, target.lat], duration: 300 });
      }
    };
    ent.relayout = function () {
      if (!ent.map) return;
      ent.map.resize();
      place();
    };
    ent.destroy = function () {
      ent.dead = true;
      if (ent.map) try { ent.map.remove(); } catch (e) {}
      ent.map = null;
      if (el.parentNode) el.parentNode.removeChild(el);
    };

    var items = spec.items, opts = { padding: { top: 52, bottom: 58, left: 62, right: 86 }, maxZoom: 16 };
    var mo = {
      cooperativeGestures: true,
      maxBounds: BOX[spec.city],
      locale: {
        'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl을 누른 채 스크롤하면 지도가 움직여요',
        'CooperativeGesturesHandler.MacHelpText': '⌘를 누른 채 스크롤하면 지도가 움직여요',
        'CooperativeGesturesHandler.MobileHelpText': '두 손가락으로 지도를 움직여요'
      }
    };
    if (items.length === 1) { mo.center = [items[0].lng, items[0].lat]; mo.zoom = 15; }
    else {
      var w = 1e9, s = 1e9, e = -1e9, n = -1e9;
      var bb = BOX[spec.city];
      function ext(lng, lat) {
        lng = Math.max(bb[0][0], Math.min(bb[1][0], lng)); lat = Math.max(bb[0][1], Math.min(bb[1][1], lat));
        w = Math.min(w, lng); e = Math.max(e, lng); s = Math.min(s, lat); n = Math.max(n, lat);
      }
      items.forEach(function (it) { ext(it.lng, it.lat); });
      spec.legs.forEach(function (lg) { (lg.coords || []).forEach(function (c) { ext(c[0], c[1]); }); });
      mo.bounds = [[w, s], [e, n]];
      mo.fitBoundsOptions = opts;
    }

    libs().then(function () {
      if (ent.dead) return;
      HoneymoonMap.create(el, { city: spec.city, onFail: fail, onReady: function (api) { if (!ent.dead && !ent.failed) ready(api); }, mapOptions: mo });
    }).catch(fail);

    return ent;
  }

  window.HoneymoonDayMap = { mount: mount, libs: libs };
})();
