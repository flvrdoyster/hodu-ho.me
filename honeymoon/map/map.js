(function () {
  var BASE = new URL('./', document.currentScript ? document.currentScript.src : location.href);
  var INK = '#171717';
  var protocolReady = false;
  var styleCache = null;

  function css() {
    if (document.getElementById('hm-map-css')) return;
    var s = document.createElement('style');
    s.id = 'hm-map-css';
    s.textContent =
      '.hm-pin{display:flex;align-items:center;gap:4px;transform:translateY(-50%);pointer-events:none}' +
      '.hm-n{width:22px;height:22px;border-radius:50%;background:#fff;border:1.5px solid ' + INK + ';color:' + INK + ';font:600 12px/19px Pretendard Variable,Pretendard,sans-serif;text-align:center;flex:none}' +
      '.hm-t{font:500 12px/1.2 Pretendard Variable,Pretendard,sans-serif;color:' + INK + ';white-space:nowrap;text-shadow:-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff,1px 1px 0 #fff}' +
      '.hm-pin.on .hm-n{background:#C65A32;border-color:#C65A32;color:#fff}' +
      '.hm-map .maplibregl-ctrl-attrib{font-size:10px}';
    document.head.appendChild(s);
  }

  function protocol() {
    if (protocolReady) return;
    var p = new pmtiles.Protocol();
    maplibregl.addProtocol('pmtiles', p.tile);
    protocolReady = true;
  }

  function loadStyle() {
    if (!styleCache) {
      styleCache = fetch(new URL('style.json', BASE).href).then(function (r) {
        if (!r.ok) throw new Error('style ' + r.status);
        return r.json();
      });
    }
    return styleCache;
  }

  function buildStyle(base, city) {
    var s = JSON.parse(JSON.stringify(base));
    s.glyphs = BASE.href + 'glyphs/{fontstack}/{range}.pbf';
    s.sprite = new URL('sprites/light', BASE).href;
    s.sources.protomaps.url = 'pmtiles://' + new URL(city + '.pmtiles', BASE).href;
    return s;
  }

  function create(el, opts) {
    opts = opts || {};
    css();
    el.classList.add('hm-map');
    var failed = false;
    var map = null;
    var markers = [];
    var pending = null;
    var points = [];
    var ready = false;

    function fail(err) {
      if (failed) return;
      failed = true;
      if (opts.onFail) opts.onFail(err);
    }

    var api = {
      setRoute: function (pts) {
        points = pts || [];
        if (!ready) { pending = pts; return; }
        draw();
      },
      fitTo: function (pts) {
        var list = pts || points;
        if (!ready || !list.length) return;
        var b = new maplibregl.LngLatBounds();
        list.forEach(function (p) { b.extend([p.lng, p.lat]); });
        if (list.length === 1) map.easeTo({ center: [list[0].lng, list[0].lat], zoom: 15 });
        else map.fitBounds(b, { padding: { top: 40, bottom: 40, left: 36, right: 90 }, maxZoom: 15, duration: 0 });
      },
      highlight: function (n) {
        markers.forEach(function (m) { m.el.classList.toggle('on', m.n === n); });
        var hit = markers.filter(function (m) { return m.n === n; })[0];
        if (hit && map) map.easeTo({ center: hit.ll, duration: 300 });
      },
      destroy: function () {
        if (map) map.remove();
        map = null;
      },
      get map() { return map; },
      get failed() { return failed; }
    };

    function draw() {
      markers.forEach(function (m) { m.marker.remove(); });
      markers = [];
      var coords = points.map(function (p) { return [p.lng, p.lat]; });
      var data = { type: 'Feature', geometry: { type: 'LineString', coordinates: coords } };
      if (map.getSource('route')) map.getSource('route').setData(data);
      else {
        map.addSource('route', { type: 'geojson', data: data });
        map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-join': 'round' }, paint: { 'line-color': INK, 'line-width': 2 } });
      }
      points.forEach(function (p, i) {
        var n = p.n != null ? p.n : i + 1;
        var node = document.createElement('div');
        node.className = 'hm-pin';
        node.innerHTML = '<span class="hm-n"></span><span class="hm-t"></span>';
        node.firstChild.textContent = n;
        node.lastChild.textContent = p.name || '';
        var ll = [p.lng, p.lat];
        var marker = new maplibregl.Marker({ element: node, anchor: 'left', offset: [-11, 0] }).setLngLat(ll).addTo(map);
        markers.push({ n: n, el: node, marker: marker, ll: ll });
      });
      api.fitTo(points);
    }

    if (typeof maplibregl === 'undefined' || typeof pmtiles === 'undefined') {
      setTimeout(function () { fail(new Error('lib')); }, 0);
      return api;
    }

    protocol();
    loadStyle().then(function (base) {
      var cfg = {
        container: el,
        style: buildStyle(base, opts.city || 'barcelona'),
        center: opts.center || [2.17, 41.39],
        zoom: opts.zoom || 13,
        minZoom: 11,
        maxZoom: 17,
        attributionControl: { compact: true },
        fadeDuration: 0
      };
      Object.keys(opts.mapOptions || {}).forEach(function (k) { cfg[k] = opts.mapOptions[k]; });
      map = new maplibregl.Map(cfg);
      map.on('error', function (e) {
        var msg = e && e.error && e.error.message || '';
        if (e && e.sourceId === 'protomaps' || /pmtiles|Range|fetch|Failed/i.test(msg)) fail(e.error);
      });
      map.on('load', function () {
        ready = true;
        if (pending) { points = pending; pending = null; }
        if (points.length) draw();
        if (opts.onReady) opts.onReady(api);
      });
    }).catch(fail);

    return api;
  }

  window.HoneymoonMap = { create: create };
})();
