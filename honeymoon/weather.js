(function () {
  var KEY = 'honeymoon:weather';
  var TTL = 36e5;
  var RETRY = 3e5;
  var CITY = {
    '바르셀로나': [41.3874, 2.17],
    '그라나다': [37.1765, -3.5979],
    '마드리드': [40.4168, -3.7038]
  };
  var NAMES = Object.keys(CITY);
  var ICON = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    partly: '<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9"/>',
    fog: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 17H7"/><path d="M17 21H9"/>',
    drizzle: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v1"/><path d="M8 14v1"/><path d="M16 19v1"/><path d="M16 14v1"/><path d="M12 21v1"/><path d="M12 16v1"/>',
    rain: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>',
    snow: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 15h.01"/><path d="M8 19h.01"/><path d="M12 17h.01"/><path d="M12 21h.01"/><path d="M16 15h.01"/><path d="M16 19h.01"/>',
    storm: '<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/>'
  };
  var LABEL = { sun: '맑음', partly: '구름 조금', cloud: '흐림', fog: '안개', drizzle: '이슬비', rain: '비', snow: '눈', storm: '뇌우' };

  var data = null;
  var busy = false;
  var tried = 0;

  function num(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function kind(c) {
    if (!num(c)) return '';
    if (c <= 1) return 'sun';
    if (c === 2) return 'partly';
    if (c === 3) return 'cloud';
    if (c === 45 || c === 48) return 'fog';
    if (c >= 51 && c <= 57) return 'drizzle';
    if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
    if (c >= 95) return 'storm';
    return '';
  }

  function icon(k, size) {
    if (!ICON[k]) return '';
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="' + LABEL[k] + '">' + ICON[k] + '</svg>';
  }

  function deg(v) {
    var r = Math.round(v);
    return (r === 0 ? 0 : r) + '°';
  }

  function load() {
    try {
      var d = JSON.parse(window.localStorage.getItem(KEY));
      return d && num(d.at) && d.cities ? d : null;
    } catch (e) {
      return null;
    }
  }

  function save() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {}
  }

  function parse(json) {
    var list = Array.isArray(json) ? json : [json];
    if (list.length !== NAMES.length) throw new Error('shape');
    var out = { at: Date.now(), cities: {} };
    NAMES.forEach(function (name, i) {
      var r = list[i], d = r.daily, old = data && data.cities[name], days = {};
      if (old) Object.keys(old.days).forEach(function (k) { days[k] = old.days[k]; });
      d.time.forEach(function (date, j) {
        var v = [d.weather_code[j], d.temperature_2m_max[j], d.temperature_2m_min[j], d.precipitation_probability_max[j]];
        if (num(v[0]) && num(v[1]) && num(v[2])) days[date] = v;
      });
      out.cities[name] = { offset: r.utc_offset_seconds || 0, temp: r.current.temperature_2m, code: r.current.weather_code, days: days };
    });
    return out;
  }

  function url() {
    function col(i) { return NAMES.map(function (n) { return CITY[n][i]; }).join(','); }
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + col(0) + '&longitude=' + col(1) +
      '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16';
  }

  function stale() {
    return !data || Math.abs(Date.now() - data.at) >= TTL;
  }

  function fill() {
    try {
      [].forEach.call(document.querySelectorAll('[data-wx="day"]'), fillDay);
      [].forEach.call(document.querySelectorAll('[data-wx="now"]'), fillNow);
    } catch (e) {}
  }

  function cityData(el) {
    return data && data.cities[el.dataset.city];
  }

  function fillDay(el) {
    var c = cityData(el), v = c && c.days[el.dataset.date];
    el.innerHTML = v ? icon(kind(v[0]), 22) + '<em>' + deg(v[1]) + '</em><span>' + deg(v[2]) + '</span>' : '<span>–</span>';
  }

  function since(c) {
    var t = new Date(data.at + c.offset * 1000), now = new Date(Date.now() + c.offset * 1000);
    var day = t.getUTCDate() === now.getUTCDate() && t.getUTCMonth() === now.getUTCMonth() ? '' : (t.getUTCMonth() + 1) + '/' + t.getUTCDate() + ' ';
    return day + t.getUTCHours() + '시 기준';
  }

  function fillNow(el) {
    var c = cityData(el);
    if (!c || !num(c.temp)) { el.innerHTML = ''; return; }
    var k = kind(c.code), v = c.days[el.dataset.date], rest = [];
    if (el.dataset.named) rest.push(el.dataset.city);
    if (v) {
      rest.push(deg(v[2]) + '/' + deg(v[1]));
      if (num(v[3])) rest.push('비 ' + Math.round(v[3]) + '%');
    }
    if (stale()) rest.push(since(c));
    el.innerHTML = icon(k, 24) + '<b>' + deg(c.temp) + (k ? ' ' + LABEL[k] : '') + '</b>' + (rest.length ? '<span>' + rest.join(' · ') + '</span>' : '');
  }

  function refresh() {
    if (busy || !stale() || !window.fetch || Date.now() - tried < RETRY) return;
    busy = true;
    tried = Date.now();
    var ctl = window.AbortController ? new window.AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 1e4);
    window.fetch(url(), { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (res) {
        if (!res.ok) throw new Error('http');
        return res.json();
      })
      .then(function (json) {
        data = parse(json);
        save();
      })
      .catch(function () {})
      .then(function () {
        clearTimeout(timer);
        busy = false;
        fill();
      });
  }

  data = load();

  function tick() {
    refresh();
    fill();
  }

  window.addEventListener('online', function () { tried = 0; tick(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  setInterval(tick, 6e4);

  window.HoneymoonWeather = {
    has: function (city) { return !!CITY[city]; },
    fill: tick
  };
})();
