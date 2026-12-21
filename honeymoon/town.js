(function () {
  'use strict';

  var NIGHT = '#1F1F1D';
  var PIN_D = 28;
  var GAP = 31;
  var RINGS = [500, 1000, 1500];
  var RING_ANG = [0.58, 0.45, 0.32, 0.7, 0.2, 0.85, 1.0, 1.2, 1.4, 1.6, 1.8, 0.05];

  var FIX_AGE = 600000;
  var fix = null;
  var LOCATE_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#171717" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5" fill="#171717"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>';

  function here(box) {
    if (!fix || Date.now() - fix.t > FIX_AGE) return null;
    if (box && !(fix.lng >= box[0][0] && fix.lng <= box[1][0] && fix.lat >= box[0][1] && fix.lat <= box[1][1])) return null;
    return fix;
  }

  function mapUrl(q) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  }

  function dist(m) {
    return m < 1000 ? Math.round(m / 10) * 10 + 'm' : (m / 1000).toFixed(1) + 'km';
  }

  function circle(lng, lat, r) {
    var pts = [], k = Math.cos(lat * Math.PI / 180) * 111320, i, a;
    for (i = 0; i <= 90; i++) {
      a = i / 90 * 2 * Math.PI;
      pts.push([lng + Math.cos(a) * r / k, lat + Math.sin(a) * r / 110574]);
    }
    return pts;
  }

  function tone(map) {
    map.getStyle().layers.forEach(function (l) {
      var id = l.id;
      function set(p, c) { map.setPaintProperty(id, p, c); }
      if (l.type === 'background') set('background-color', NIGHT);
      else if (l.type === 'fill') {
        if (id === 'water') set('fill-color', '#262C30');
        else if (/park|green|landcover|zoo|beach/.test(id)) set('fill-color', '#252A22');
        else if (id === 'buildings') set('fill-color', '#2A2A27');
        else set('fill-color', NIGHT);
      } else if (l.type === 'line' && /^roads_/.test(id)) {
        if (/casing/.test(id)) set('line-color', NIGHT);
        else if (/major|highway/.test(id)) set('line-color', '#55544C');
        else if (!/rail/.test(id)) set('line-color', '#3B3A36');
      } else if (l.type === 'line' && /water/.test(id)) set('line-color', '#262C30');
      else if (l.type === 'symbol') {
        set('text-color', '#A5A39A');
        set('text-halo-color', NIGHT);
      }
    });
  }

  function mount(spec, libs) {
    var el = document.createElement('div');
    el.className = 'tw-mm';
    var ent = { el: el, ok: false, failed: false, dead: false, map: null, sel: null, mode: spec.ref || 'hotel', onSelect: null, onState: null, onLocate: null };
    var ov, pinHost, svg, bar, hotelEl, labEl, meEl, meLab, toast, toastTimer = 0, locBtn, locating = false, pins = [], rings = [], raf = 0, W = 0, Hh = 0;

    function fail() {
      if (ent.failed || ent.ok) return;
      ent.failed = true;
      if (ent.map) try { ent.map.remove(); } catch (e) {}
      ent.map = null;
      el.innerHTML = '';
      if (ent.onState) ent.onState(ent);
    }

    function relax(P, hp, lab) {
      var it, i, j, a, b, dx, dy, d, k, hr = 12 + PIN_D / 2 + 6;
      for (it = 0; it < 120; it++) {
        for (i = 0; i < P.length; i++) for (j = i + 1; j < P.length; j++) {
          a = P[i]; b = P[j]; dx = b.dx - a.dx; dy = b.dy - a.dy; d = Math.sqrt(dx * dx + dy * dy);
          if (d < GAP) {
            if (d < 0.01) { dx = 1; dy = 0.3; d = 1.04; }
            k = (GAP - d) / 2 / d;
            a.dx -= dx * k; a.dy -= dy * k; b.dx += dx * k; b.dy += dy * k;
          }
        }
        for (i = 0; i < P.length; i++) {
          a = P[i]; dx = a.dx - hp.x; dy = a.dy - hp.y; d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          if (d < hr) { a.dx += dx / d * (hr - d); a.dy += dy / d * (hr - d); }
          if (lab) {
            var cx = Math.max(lab.x, Math.min(lab.x + lab.w, a.dx)), cy = Math.max(lab.y, Math.min(lab.y + lab.h, a.dy));
            dx = a.dx - cx; dy = a.dy - cy; d = Math.sqrt(dx * dx + dy * dy);
            var need = PIN_D / 2 + 3;
            if (d < need) {
              if (d < 0.01) { dx = 0; dy = -1; d = 1; }
              a.dx += dx / d * (need - d); a.dy += dy / d * (need - d);
            }
          }
        }
      }
    }

    function labelRects(hp, w) {
      var h = 22;
      return [
        { x: hp.x + 17, y: hp.y - h / 2, w: w, h: h },
        { x: hp.x - 17 - w, y: hp.y - h / 2, w: w, h: h },
        { x: hp.x - w / 2, y: hp.y - 17 - h, w: w, h: h },
        { x: hp.x - w / 2, y: hp.y + 17, w: w, h: h }
      ];
    }

    function overlapPins(r, P) {
      var s = 0;
      P.forEach(function (p) {
        var cx = Math.max(r.x, Math.min(r.x + r.w, p.dx)), cy = Math.max(r.y, Math.min(r.y + r.h, p.dy));
        var d = Math.sqrt((p.dx - cx) * (p.dx - cx) + (p.dy - cy) * (p.dy - cy));
        if (d < PIN_D / 2 + 3) s += PIN_D / 2 + 3 - d;
      });
      return s;
    }

    function layout() {
      raf = 0;
      var map = ent.map;
      if (!map) return;
      W = el.clientWidth; Hh = el.clientHeight;
      if (!W || !Hh) return;
      var hot = spec.hotel, hp = map.project([hot.lng, hot.lat]);
      var P = spec.spots.map(function (s, i) {
        var p = map.project([s.lng, s.lat]);
        return { s: s, i: i, x: p.x, y: p.y, dx: p.x, dy: p.y };
      });
      relax(P, hp, null);
      var tw = labEl.offsetWidth || 32, rects = labelRects(hp, tw), best = rects[0], bs = 1e9;
      rects.forEach(function (r, ri) {
        var sc = overlapPins(r, P) * 10 + ri * 0.5;
        if (r.x < 4 || r.x + r.w > W - 4 || r.y < 4 || r.y + r.h > Hh - 4) sc += 40;
        if (sc < bs) { bs = sc; best = r; }
      });
      P.forEach(function (p) { p.dx = p.x; p.dy = p.y; });
      relax(P, hp, best);
      hotelEl.style.left = hp.x + 'px'; hotelEl.style.top = hp.y + 'px';
      labEl.style.left = best.x + 'px'; labEl.style.top = best.y + 'px';
      var lines = '';
      P.forEach(function (p) {
        var b = pins[p.i], d = Math.sqrt((p.dx - p.x) * (p.dx - p.x) + (p.dy - p.y) * (p.dy - p.y));
        b.style.left = (p.dx - PIN_D / 2) + 'px';
        b.style.top = (p.dy - PIN_D / 2) + 'px';
        if (d > 14) {
          var sx = p.dx + (p.x - p.dx) / d * (PIN_D / 2 - 1), sy = p.dy + (p.y - p.dy) / d * (PIN_D / 2 - 1);
          lines += '<line class="u" x1="' + sx.toFixed(1) + '" y1="' + sy.toFixed(1) + '" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '"/>' +
            '<line class="k" x1="' + sx.toFixed(1) + '" y1="' + sy.toFixed(1) + '" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '"/>' +
            '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="2.5"/>';
        }
      });
      svg.setAttribute('width', W); svg.setAttribute('height', Hh);
      svg.innerHTML = lines;
      if (fix && meEl) {
        var mp = map.project([fix.lng, fix.lat]), mw = meLab.offsetWidth || 50;
        meEl.style.display = ''; meLab.style.display = '';
        meEl.style.left = mp.x + 'px'; meEl.style.top = mp.y + 'px';
        meLab.style.left = (mp.x + 15 + mw > W - 4 ? mp.x - 15 - mw : mp.x + 15) + 'px';
        meLab.style.top = (mp.y - 11) + 'px';
      }
      var cc = spec.center || hot, k = Math.cos(cc.lat * Math.PI / 180) * 111320;
      rings.forEach(function (rg, ri) {
        var bestA = RING_ANG[0], bd = -1;
        RING_ANG.forEach(function (an) {
          var a = Math.PI * an, q = map.project([cc.lng + Math.cos(a) * rg.r / k, cc.lat + Math.sin(a) * rg.r / 110574]);
          if (q.x < 50 || q.x > W - 50 || q.y < 20 || q.y > Hh - 40) return;
          var m = 1e9;
          P.forEach(function (p) { m = Math.min(m, Math.hypot(p.dx - q.x, p.dy - q.y)); });
          if (m > bd) { bd = m; bestA = an; }
        });
        var a2 = Math.PI * bestA, q2 = map.project([cc.lng + Math.cos(a2) * rg.r / k, cc.lat + Math.sin(a2) * rg.r / 110574]);
        rg.el.style.left = q2.x + 'px'; rg.el.style.top = q2.y + 'px';
        rg.el.style.display = q2.x < 40 || q2.x > W - 40 || q2.y < 14 || q2.y > Hh - 14 ? 'none' : '';
      });
    }

    function schedule() {
      if (!raf) raf = requestAnimationFrame(layout);
    }

    function lockZoom() {
      var bb = spec.box;
      if (!ent.map || !el.clientWidth || !el.clientHeight) return;
      function mx(lng) { return (lng + 180) / 360; }
      function my(lat) { var q = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI); }
      var z = Math.max(Math.log(el.clientWidth / (512 * (mx(bb[1][0]) - mx(bb[0][0])))), Math.log(el.clientHeight / (512 * (my(bb[0][1]) - my(bb[1][1]))))) / Math.LN2;
      ent.map.setMinZoom(Math.max(11, z + 0.02));
    }

    function paintSel() {
      spec.spots.forEach(function (s, i) {
        if (pins[i]) pins[i].classList.toggle('on', s.n === ent.sel);
        if (pins[i]) pins[i].style.zIndex = s.n === ent.sel ? 5 : 2;
      });
      var s = ent.sel === null ? null : spec.spots.filter(function (x) { return x.n === ent.sel; })[0];
      if (!s) { bar.style.display = 'none'; return; }
      bar.href = mapUrl(s.q);
      bar.firstChild.textContent = s.name;
      bar.lastChild.textContent = s.approx ? '걸어서 약 ' + Math.round(s.min) + '분 · 약 ' + dist(s.m) + ' · 구글 지도 ↗' : '걸어서 ' + Math.round(s.min) + '분 · ' + dist(s.m) + ' · 구글 지도 ↗';
      bar.style.display = 'block';
    }

    function say(msg, ms) {
      toast.textContent = msg;
      toast.style.display = 'block';
      clearTimeout(toastTimer);
      if (ms) toastTimer = setTimeout(function () { toast.style.display = 'none'; }, ms);
    }

    function inBox(lat, lng) {
      var b = spec.box;
      return lng >= b[0][0] && lng <= b[1][0] && lat >= b[0][1] && lat <= b[1][1];
    }

    function showFix(center) {
      if (!ent.map || !fix || !inBox(fix.lat, fix.lng)) return;
      meEl.style.display = ''; meLab.style.display = '';
      layout();
      if (center) ent.map.easeTo({ center: [fix.lng, fix.lat], zoom: Math.max(ent.map.getZoom(), 15), duration: 500 });
    }

    function locate() {
      if (locating || !ent.map) return;
      if (!navigator.geolocation) { say('이 기기에서는 내 위치를 쓸 수 없어요', 5000); return; }
      locating = true;
      locBtn.setAttribute('aria-busy', 'true');
      say('내 위치를 찾는 중이에요', 0);
      navigator.geolocation.getCurrentPosition(function (pos) {
        locating = false;
        locBtn.removeAttribute('aria-busy');
        if (ent.dead || !ent.map) return;
        var lat = pos.coords.latitude, lng = pos.coords.longitude;
        if (!inBox(lat, lng)) {
          say('지금 위치는 이 도시 지도 밖이에요. 숙소 기준 화면을 그대로 보여 드려요', 5000);
          return;
        }
        fix = { lat: lat, lng: lng, t: Date.now() };
        toast.style.display = 'none';
        showFix(true);
        if (ent.onLocate) ent.onLocate(fix);
      }, function (err) {
        locating = false;
        locBtn.removeAttribute('aria-busy');
        if (ent.dead) return;
        say(err && err.code === 1 ? '위치 권한이 꺼져 있어요. 설정에서 허용하면 내 위치를 볼 수 있어요' : '지금은 내 위치를 가져오지 못했어요', 5000);
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
    }

    function makePins() {
      pins.forEach(function (b) { if (b.parentNode) b.parentNode.removeChild(b); });
      pins = [];
      spec.spots.forEach(function (s) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tn g' + s.g;
        b.textContent = s.n;
        b.setAttribute('aria-label', s.name + (s.approx ? ' 약 ' : ' ') + Math.round(s.min) + '분');
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var next = ent.sel === s.n ? null : s.n;
          ent.select(next);
          if (ent.onSelect) ent.onSelect(next);
        });
        pinHost.appendChild(b);
        pins.push(b);
      });
    }

    function build() {
      var map = ent.map, hot = spec.hotel;
      tone(map);
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.addControl({
        onAdd: function () {
          var c = document.createElement('div');
          c.className = 'maplibregl-ctrl maplibregl-ctrl-group';
          locBtn = document.createElement('button');
          locBtn.type = 'button';
          locBtn.setAttribute('aria-label', '내 위치로 보기');
          locBtn.innerHTML = LOCATE_SVG;
          locBtn.addEventListener('click', locate);
          c.appendChild(locBtn);
          return c;
        },
        onRemove: function () {}
      }, 'top-right');
      var at = el.querySelector('.maplibregl-ctrl-attrib');
      if (at) { at.classList.remove('maplibregl-compact-show'); at.removeAttribute('open'); }
      map.addSource('tw-rings', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: RINGS.map(function (r) { return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: circle((spec.center || hot).lng, (spec.center || hot).lat, r) } }; }) }
      });
      map.addLayer({ id: 'tw-rings', type: 'line', source: 'tw-rings', paint: { 'line-color': '#66665F', 'line-width': 1, 'line-dasharray': [3, 3] } });

      ov = document.createElement('div');
      ov.className = 'tw-ov';
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'tw-lead');
      ov.appendChild(svg);
      RINGS.forEach(function (r) {
        var d = document.createElement('div');
        d.className = 'tw-ring';
        d.textContent = '직선 ' + (r < 1000 ? r + 'm' : r / 1000 + 'km');
        ov.appendChild(d);
        rings.push({ r: r, el: d });
      });
      meEl = document.createElement('i');
      meEl.className = 'tw-me';
      meEl.style.display = 'none';
      ov.appendChild(meEl);
      meLab = document.createElement('b');
      meLab.className = 'tw-hl';
      meLab.textContent = '내 위치';
      meLab.style.display = 'none';
      ov.appendChild(meLab);
      hotelEl = document.createElement('i');
      hotelEl.className = 'tw-home';
      ov.appendChild(hotelEl);
      labEl = document.createElement('b');
      labEl.className = 'tw-hl';
      labEl.textContent = '숙소';
      ov.appendChild(labEl);
      pinHost = ov;
      makePins();
      bar = document.createElement('a');
      bar.className = 'tw-bar';
      bar.target = '_blank';
      bar.rel = 'noopener';
      bar.style.display = 'none';
      bar.innerHTML = '<b></b><span></span>';
      toast = document.createElement('div');
      toast.className = 'tw-toast';
      toast.setAttribute('role', 'status');
      toast.style.display = 'none';
      el.appendChild(ov);
      el.appendChild(bar);
      el.appendChild(toast);
      map.on('move', schedule);
      map.on('resize', function () { lockZoom(); schedule(); });
      map.on('click', function () {
        if (ent.sel === null) return;
        ent.select(null);
        if (ent.onSelect) ent.onSelect(null);
      });
    }

    ent.select = function (n) {
      ent.sel = n;
      if (!ent.ok) return;
      paintSel();
      if (n === null || !ent.map) return;
      var s = spec.spots.filter(function (x) { return x.n === n; })[0];
      var p = ent.map.project([s.lng, s.lat]);
      if (p.x < 24 || p.y < 70 || p.x > el.clientWidth - 24 || p.y > el.clientHeight - 24) ent.map.easeTo({ center: [s.lng, s.lat], duration: 300 });
    };
    ent.locate = locate;
    ent.update = function (next) {
      var changed = (next.ref || 'hotel') !== ent.mode;
      spec = next;
      ent.mode = next.ref || 'hotel';
      if (!ent.ok || !ent.map) return;
      var cc = spec.center || spec.hotel, src = ent.map.getSource('tw-rings');
      if (src) src.setData({ type: 'FeatureCollection', features: RINGS.map(function (r) { return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: circle(cc.lng, cc.lat, r) } }; }) });
      makePins();
      paintSel();
      if (changed) {
        if (ent.mode === 'here' && fix) ent.map.easeTo({ center: [fix.lng, fix.lat], zoom: Math.max(ent.map.getZoom(), 15), duration: 500 });
        else ent.map.fitBounds(ent.bounds, { padding: ent.pad, duration: 500, maxZoom: 15 });
      }
      layout();
    };
    ent.relayout = function () {
      if (!ent.map) return;
      ent.map.resize();
      lockZoom();
      layout();
    };
    ent.destroy = function () {
      ent.dead = true;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(toastTimer);
      if (ent.map) try { ent.map.remove(); } catch (e) {}
      ent.map = null;
      if (el.parentNode) el.parentNode.removeChild(el);
    };

    libs().then(function () {
      if (ent.dead) return;
      var all = spec.spots.map(function (s) { return [s.lng, s.lat]; }).concat([[spec.hotel.lng, spec.hotel.lat]]);
      var w = 1e9, s0 = 1e9, e = -1e9, n = -1e9;
      all.forEach(function (c) { w = Math.min(w, c[0]); e = Math.max(e, c[0]); s0 = Math.min(s0, c[1]); n = Math.max(n, c[1]); });
      HoneymoonMap.create(el, {
        city: spec.city,
        onFail: fail,
        onReady: function (api) {
          if (ent.dead || ent.failed) return;
          ent.map = api.map;
          build();
          lockZoom();
          ent.bounds = [[w, s0], [e, n]];
          ent.pad = { top: 76, bottom: 40, left: 36, right: 36 };
          ent.map.fitBounds(ent.bounds, { padding: ent.pad, duration: 0, maxZoom: 15 });
          if (ent.mode === 'here' && here()) ent.map.jumpTo({ center: [fix.lng, fix.lat], zoom: Math.max(ent.map.getZoom(), 15) });
          if (fix && Date.now() - fix.t > FIX_AGE) fix = null;
          layout();
          ent.ok = true;
          paintSel();
          if (ent.onState) ent.onState(ent);
        },
        mapOptions: {
          cooperativeGestures: true,
          maxBounds: spec.box,
          locale: {
            'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl을 누른 채 스크롤하면 지도가 움직여요',
            'CooperativeGesturesHandler.MacHelpText': '⌘를 누른 채 스크롤하면 지도가 움직여요',
            'CooperativeGesturesHandler.MobileHelpText': '두 손가락으로 지도를 움직여요'
          }
        }
      });
    }).catch(fail);

    return ent;
  }

  window.HoneymoonTown = { mount: mount, here: here };
})();
