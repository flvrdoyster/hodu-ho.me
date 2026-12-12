(function () {
  var CITIES = ['barcelona', 'granada', 'madrid'];
  var BASE = new URL('./', document.currentScript ? document.currentScript.src : location.href);
  var SCOPE = new URL('../', BASE).pathname;
  var listeners = [];
  var state = { running: false, done: 0, total: CITIES.length, city: null, error: null };

  function emit() {
    var snap = Object.assign({}, state);
    listeners.forEach(function (fn) { try { fn(snap); } catch (e) {} });
  }

  function supported() {
    return 'serviceWorker' in navigator && 'caches' in window;
  }

  function register() {
    if (!supported()) return Promise.resolve(null);
    return navigator.serviceWorker.register(SCOPE + 'sw.js', { scope: SCOPE }).then(function () {
      return navigator.serviceWorker.ready;
    }).catch(function () { return null; });
  }

  function url(city) {
    return new URL(city + '.pmtiles', BASE).href;
  }

  function status() {
    if (!supported()) return Promise.resolve({ barcelona: false, granada: false, madrid: false });
    return caches.open('honeymoon-map').then(function (cache) {
      return Promise.all(CITIES.map(function (c) {
        return cache.match(url(c)).then(function (r) { return !!r; });
      })).then(function (flags) {
        var out = {};
        CITIES.forEach(function (c, i) { out[c] = flags[i]; });
        return out;
      });
    });
  }

  function prefetch(cities) {
    if (!supported()) return Promise.resolve(false);
    if (state.running) return Promise.resolve(false);
    var list = cities && cities.length ? cities : CITIES;
    state = { running: true, done: 0, total: list.length, city: null, error: null };
    emit();
    return caches.open('honeymoon-map').then(function (cache) {
      var chain = Promise.resolve();
      list.forEach(function (c) {
        chain = chain.then(function () {
          state.city = c;
          emit();
          return cache.match(url(c)).then(function (hit) {
            if (hit) return;
            return fetch(url(c), { cache: 'no-store' }).then(function (res) {
              if (!res.ok) throw new Error(c + ' ' + res.status);
              return cache.put(url(c), res);
            });
          }).then(function () {
            state.done++;
            emit();
          });
        });
      });
      return chain;
    }).then(function () {
      state.running = false;
      state.city = null;
      emit();
      return true;
    }).catch(function (err) {
      state.running = false;
      state.error = String(err && err.message || err);
      emit();
      return false;
    });
  }

  function onProgress(fn) {
    listeners.push(fn);
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  }

  window.HoneymoonOffline = {
    cities: CITIES,
    register: register,
    status: status,
    prefetch: prefetch,
    onProgress: onProgress,
    progress: function () { return Object.assign({}, state); }
  };
})();
