(function () {
  var KEY = 'honeymoon:data';

  function store(fn) {
    try {
      return fn(window.localStorage);
    } catch (err) {
      return null;
    }
  }

  function valid(d) {
    return d && typeof d === 'object' && Array.isArray(d.days) && Array.isArray(d.schedule) && Array.isArray(d.bookings) && Array.isArray(d.places) && Array.isArray(d.checklist) && d.settings && typeof d.settings === 'object';
  }

  function cached() {
    var raw = store(function (ls) { return ls.getItem(KEY); });
    if (!raw) return null;
    try {
      var d = JSON.parse(raw);
      return valid(d) ? d : null;
    } catch (err) {
      return null;
    }
  }

  window.HoneymoonLoad = function (render) {
    var cfg = window.HONEYMOON_CONFIG || {};
    var data = cached() || window.HONEYMOON_DATA;
    render(data);
    if (!cfg.api) return;
    var url = cfg.api + (cfg.api.indexOf('?') < 0 ? '?' : '&') + 'action=get';
    fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('http');
        return res.json();
      })
      .then(function (next) {
        if (!valid(next)) throw new Error('shape');
        if (JSON.stringify(next) === JSON.stringify(data)) return;
        data = next;
        store(function (ls) { ls.setItem(KEY, JSON.stringify(next)); });
        render(next, { fresh: true });
      })
      .catch(function () {
        render(data, { offline: true });
      });
  };
})();
