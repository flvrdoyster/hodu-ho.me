var APP_CACHE = 'honeymoon-app';
var MAP_CACHE = 'honeymoon-map';
var SCOPE_PATH = new URL(self.registration.scope).pathname;

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

function isMapAsset(path) {
  var rel = path.slice(SCOPE_PATH.length);
  if (rel === 'map/offline.js' || rel === 'map/map.js') return false;
  return rel.indexOf('map/') === 0 || rel.indexOf('vendor/') === 0;
}

function parseRange(header, size) {
  var m = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!m) return null;
  var start;
  var end;
  if (m[1] === '') {
    var n = parseInt(m[2], 10);
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] === '' ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
  }
  if (start > end || start >= size) return null;
  return { start: start, end: end };
}

function sliceResponse(full, rangeHeader) {
  return full.arrayBuffer().then(function (buf) {
    var r = parseRange(rangeHeader, buf.byteLength);
    if (!r) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + buf.byteLength } });
    var body = buf.slice(r.start, r.end + 1);
    return new Response(body, {
      status: 206,
      headers: {
        'Content-Type': full.headers.get('Content-Type') || 'application/octet-stream',
        'Content-Length': String(body.byteLength),
        'Content-Range': 'bytes ' + r.start + '-' + r.end + '/' + buf.byteLength
      }
    });
  });
}

var inflight = {};

function fetchWhole(cache, key) {
  if (!inflight[key]) {
    inflight[key] = fetch(key, { cache: 'no-store' }).then(function (res) {
      if (!res.ok || res.status !== 200) throw new Error('map ' + res.status);
      return cache.put(key, res.clone()).then(function () { return cache.match(key); });
    }).then(function (r) { delete inflight[key]; return r; }, function (e) { delete inflight[key]; throw e; });
  }
  return inflight[key];
}

function mapRequest(req) {
  var url = new URL(req.url);
  var key = url.origin + url.pathname;
  var range = req.headers.get('Range');
  var whole = /\.pmtiles$/.test(url.pathname);
  return caches.open(MAP_CACHE).then(function (cache) {
    return cache.match(key).then(function (hit) {
      if (!hit && whole && range) return fetchWhole(cache, key);
      return hit;
    }).then(function (hit) {
      if (hit) return range ? sliceResponse(hit, range) : hit;
      return fetch(req).then(function (res) {
        if (res.ok && res.status === 200 && !range) cache.put(key, res.clone());
        return res;
      });
    });
  });
}

function appRequest(req) {
  return fetch(req, { cache: 'no-cache' }).then(function (res) {
    if (res.ok && res.status === 200 && req.method === 'GET') {
      var copy = res.clone();
      caches.open(APP_CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.open(APP_CACHE).then(function (c) {
      return c.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') {
          return c.match(SCOPE_PATH, { ignoreSearch: true }).then(function (idx) {
            return idx || c.match(SCOPE_PATH + 'index.html', { ignoreSearch: true });
          });
        }
        return Response.error();
      });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.indexOf(SCOPE_PATH) !== 0) return;
  e.respondWith(isMapAsset(url.pathname) ? mapRequest(req) : appRequest(req));
});
