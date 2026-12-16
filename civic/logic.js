(function (root) {
  const DAY = 86400000;

  function pd(s) {
    const a = String(s).split('-').map(Number);
    return new Date(Date.UTC(a[0], a[1] - 1, a[2]));
  }
  function ymd(d) {
    return d.toISOString().slice(0, 10);
  }
  function addMonths(s, n) {
    const d = pd(s);
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(d.getUTCDate(), last));
    return t;
  }
  function daysBetween(a, b) {
    return Math.round((b - a) / DAY);
  }

  function calcPart(p, km, today) {
    const out = { kmLeft: null, daysLeft: null, ratio: 0, status: 'none', due: null };
    const r = [];
    if (p.intervalKm > 0 && p.lastKm != null && p.lastKm !== '') {
      out.kmLeft = p.lastKm + p.intervalKm - km;
      r.push((km - p.lastKm) / p.intervalKm);
    }
    if (p.intervalMonths > 0 && p.lastDate) {
      const due = addMonths(p.lastDate, p.intervalMonths);
      out.due = ymd(due);
      out.daysLeft = daysBetween(today, due);
      const tot = daysBetween(pd(p.lastDate), due);
      r.push(tot > 0 ? (tot - out.daysLeft) / tot : 0);
    }
    out.ratio = r.length ? Math.max.apply(null, r) : 0;
    out.status = !r.length ? 'none' : out.ratio >= 1 ? 'over' : out.ratio >= 0.85 ? 'soon' : 'ok';
    return out;
  }

  function inspectionWindow(nextDate) {
    const t = pd(nextDate).getTime();
    return { start: ymd(new Date(t - 90 * DAY)), end: ymd(new Date(t + 31 * DAY)) };
  }

  const TIP = {
    winter: ['겨울', '워셔액·배터리', '영하에서는 겨울용 워셔액인지, 아침 시동이 약하지 않은지 봐요.'],
    fog: ['겨울', '김서림', '에어컨을 켜고 외기 유입으로 두면 유리 김이 빨리 걷혀요.'],
    tax: ['기한', '자동차세 연납 신청', '1월에 신청하면 할인이 가장 커요.'],
    salt: ['봄', '하부 세차', '겨울 동안 묻은 염화칼슘을 씻어 내요.'],
    dust: ['봄', '황사·미세먼지', '먼지가 심한 날은 내기 순환으로 달리고, 맑은 날 환기해요.'],
    washer: ['봄', '워셔액 바꾸기', '꽃가루·송진 철이에요. 겨울용 워셔액을 사계절용으로 바꾸고 유리를 자주 닦아요.'],
    aircon: ['여름 준비', '에어컨 작동 확인', '더워지기 전에 찬바람이 제대로 나오는지 봐요.'],
    wiper: ['장마', '와이퍼·타이어 홈', '장마 전에 와이퍼가 줄무늬 없이 닦이는지, 타이어 홈이 충분한지 봐요.'],
    smell: ['장마', '에어컨 냄새 막기', '도착 몇 분 전에 에어컨을 끄고 송풍으로 말리면 에바 곰팡이 냄새가 덜해요.'],
    flood: ['장마', '침수 피하기', '물이 바퀴 절반 넘게 찬 길은 들어가지 않아요. 큰비 예보 때는 지하·하천변 주차를 피해요.'],
    heat: ['여름', '과열 주의', '막히는 길에서 수온계가 평소보다 오르면 에어컨을 끄고 안전한 곳에 세워요. 냉각수 수위도 봐요.'],
    cabin: ['여름', '실내 고온', '라이터·스프레이·보조배터리는 차에 두지 않고, 주차할 때 햇빛가리개를 써요.'],
    tire: ['여름', '타이어 공기압', '고속도로 타기 전 식은 상태에서 맞춰요. 공기압이 모자라면 뜨거운 노면에서 타이어가 상하기 쉬워요.'],
    dashcam: ['여름', '블랙박스 발열', '한낮 주차 중에는 블랙박스가 꺼지거나 녹화가 끊기기 쉬워요. 가끔 영상이 남았는지 봐요.'],
    typhoon: ['태풍', '주차 위치', '태풍 예보 때는 간판·가로수 아래와 저지대를 피해 세워요.'],
    sdcard: ['가을', '블랙박스 녹화 확인', '메모리카드는 1~2년이면 수명이 다해요. 최근 영상이 남는지 봐요.'],
    prep: ['겨울 준비', '배터리·워셔액·냉각수', '추워지기 전에 배터리 상태, 겨울용 워셔액, 냉각수 양을 챙겨요.'],
    leaves: ['가을', '낙엽 배수구', '앞유리 아래 카울 배수구에 쌓인 낙엽을 치워요. 쌓이면 실내로 물이 샐 수 있어요.'],
    lamp: ['가을', '전조등 점검', '해가 짧아져요. 전구가 나간 곳은 없는지, 렌즈가 누렇게 바래 어둡지 않은지 봐요.'],
  };
  const SEASON = {
    1: ['winter', 'fog', 'tax'], 2: ['winter', 'fog'], 3: ['salt', 'dust'], 4: ['dust', 'washer'],
    5: ['aircon', 'dust'], 6: ['wiper', 'smell', 'flood'], 7: ['heat', 'cabin', 'smell', 'flood'],
    8: ['heat', 'tire', 'dashcam', 'typhoon'], 9: ['sdcard', 'typhoon'], 10: ['prep', 'leaves', 'lamp'],
    11: ['prep', 'leaves'], 12: ['winter', 'fog'],
  };
  const HOLIDAYS = [['2027-02-07', '설'], ['2027-09-15', '추석'], ['2028-01-27', '설']];

  function weatherTips(days) {
    const out = [];
    if (!days || !days.length) return out;
    const md = s => Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10));
    const most = (k, sign) => days.reduce((a, b) => (sign * (b[k] - a[k]) > 0 ? b : a));
    const snow = days.find(x => x.snow > 0), cold = most('tmin', -1), wet = most('rain', 1), hot = most('tmax', 1);
    let d;
    if ((d = snow)) out.push({ lv: 'over', tag: '날씨', t: md(d.date) + ' 눈 예보', d: '전날 밤 와이퍼를 세워 두고, 아침에 유리 성에를 다 녹인 뒤 출발해요.' });
    d = cold;
    if (d.tmin <= -5) out.push({ lv: 'over', tag: '날씨', t: md(d.date) + ' 최저 ' + Math.round(d.tmin) + '°', d: '혹한에는 배터리가 약해져요. 시동이 무거우면 바로 점검받아요.' });
    else if (d.tmin <= 0) out.push({ lv: 'soon', tag: '날씨', t: md(d.date) + ' 영하 예보', d: '워셔액이 얼 수 있어요. 겨울용인지 확인해요.' });
    else if (d.tmin <= 5) out.push({ lv: 'ok', tag: '날씨', t: md(d.date) + ' 최저 ' + Math.round(d.tmin) + '°', d: '기온이 내려가면 타이어 공기압도 떨어져요. 아침에 한 번 봐요.' });
    if ((d = wet).rain >= 20) out.push({ lv: 'soon', tag: '날씨', t: md(d.date) + ' 비 ' + Math.round(d.rain) + 'mm', d: '와이퍼가 깨끗이 닦이는지 보고, 물이 고인 길은 피해요.' });
    if ((d = hot).tmax >= 33) out.push({ lv: 'soon', tag: '날씨', t: md(d.date) + ' 최고 ' + Math.round(d.tmax) + '°', d: '실내가 매우 뜨거워져요. 냉각수 수위를 보고 인화성 물건은 빼 둬요.' });
    return out;
  }

  function careTips(o) {
    const out = [], today = o.today;
    const add = (lv, tag, t, d) => out.push({ lv, tag, t, d });
    if (o.kmDate) {
      const ago = daysBetween(pd(o.kmDate), today);
      if (ago > 30) add('soon', '기록', '주행거리 갱신', `기준일이 ${ago}일 전이에요. 교체 시기가 실제보다 늦게 보여요.`);
    }
    if (o.policyEnd) {
      const dd = daysBetween(today, pd(o.policyEnd));
      if (dd >= 0 && dd <= 45) add('soon', '기한', '보험 갱신 준비', `만기 D-${dd}. 마일리지 정산용 계기판 사진을 등록하고 갱신 견적을 비교해요.`);
    }
    if (o.inspNext) {
      const w = inspectionWindow(o.inspNext), t = ymd(today);
      if (t >= w.start && t <= w.end) add('over', '기한', '종합검사 기간', `${w.start} ~ ${w.end} 안에 검사를 받아요.`);
      else if (t < w.start && daysBetween(today, pd(w.start)) <= 180 && o.inspAdvice) add('soon', '기한', '검사 전 정비', o.inspAdvice);
    }
    weatherTips(o.weather).forEach(x => out.push(x));
    HOLIDAYS.forEach(([date, name]) => {
      const dd = daysBetween(today, pd(date));
      if (dd >= 0 && dd <= 14) add('soon', '명절', `${name} 장거리 전 점검 (D-${dd})`, '출발 전에 타이어 공기압·엔진오일·냉각수·와이퍼를 보고, 세워 둔 자리 바닥에 오일 자국이 없는지 봐요.');
    });
    (SEASON[today.getUTCMonth() + 1] || []).forEach(k => add('ok', TIP[k][0], TIP[k][1], TIP[k][2]));
    if (o.routine) add('ok', '매달', '엔진오일 양·타이어 공기압', o.routine);
    return out;
  }

  const FUEL_WIN = 1000, FUEL_MIN = 1000;
  function fuelStats(list) {
    const kmKey = f => (f.km > 0 ? f.km : Infinity);
    const all = list.filter(f => f.liters > 0).sort((a, b) => (a.date || '').localeCompare(b.date || '')
      || (kmKey(a) === kmKey(b) ? 0 : kmKey(a) - kmKey(b)));
    const cum = [0];
    all.forEach((f, i) => cum.push(cum[i] + f.liters));
    const at = all.map((f, i) => i).filter(i => all[i].km > 0);
    const used = (p, q) => cum[q + 1] - cum[p] - (all[p].liters + all[q].liters) / 2;
    const eco = {};
    let recent = null, recentDist = null;
    for (let k = 1; k < at.length; k++) {
      const q = at[k];
      let i = k - 1;
      while (i >= 0 && all[q].km - all[at[i]].km < FUEL_WIN) i--;
      if (i < 0) continue;
      recentDist = all[q].km - all[at[i]].km;
      recent = recentDist / used(at[i], q);
      eco[all[q].id] = recent;
    }
    const first = at[0], last = at[at.length - 1];
    const dist = at.length > 1 ? all[last].km - all[first].km : 0;
    const priced = list.filter(f => f.amount > 0 && f.liters > 0);
    const money = priced.reduce((a, f) => a + f.amount, 0), liters = priced.reduce((a, f) => a + f.liters, 0);
    return {
      eco, recent, recentDist, dist,
      avg: dist >= FUEL_MIN ? dist / used(first, last) : null,
      avgPrice: liters > 0 ? money / liters : null,
    };
  }

  function stationChoices(fuel, favorites) {
    const m = new Map();
    fuel.forEach(f => {
      const n = String(f.station || '').trim();
      if (!n) return;
      const e = m.get(n) || { n, c: 0, last: '', fav: false };
      e.c++;
      if ((f.date || '') > e.last) e.last = f.date || '';
      m.set(n, e);
    });
    (favorites || []).forEach(s => {
      const n = String(s || '').trim();
      if (!n) return;
      if (!m.has(n)) m.set(n, { n, c: 0, last: '', fav: true });
      else m.get(n).fav = true;
    });
    return [...m.values()].filter(e => e.c >= 2 || e.fav)
      .sort((a, b) => b.c - a.c || b.last.localeCompare(a.last) || a.n.localeCompare(b.n, 'ko'))
      .map(e => e.n);
  }

  function parseReceipt(text, stations) {
    const raw = String(text || '');
    const lines = raw.split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const flat = lines.join('\n');
    const num = s => Number(String(s).replace(/[,\s]/g, ''));
    const out = {};
    const d = flat.match(/(20\d{2})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/);
    if (d) out.date = d[1] + '-' + d[2].padStart(2, '0') + '-' + d[3].padStart(2, '0');
    const lit = [];
    lines.forEach(s => {
      let m;
      const re = /(\d{1,3}[.,]\d{1,3})\s*(?:L|ℓ|ㅣ|리터)(?![a-z])/gi;
      while ((m = re.exec(s))) lit.push(num(m[1].replace(',', '.')));
      if (/수량|주유량|리터/.test(s)) {
        const k = s.match(/(?:수량|주유량|리터)[^\d]*(\d{1,3}[.,]\d{1,3})/);
        if (k) lit.unshift(num(k[1].replace(',', '.')));
      }
    });
    const table = {};
    lines.forEach((s, i) => {
      const cols = [['unitPrice', /단\s*가/], ['liters', /수\s*량|주유량/], ['amount', /금\s*액/]]
        .map(c => ({ k: c[0], at: s.search(c[1]) })).filter(c => c.at >= 0).sort((a, b) => a.at - b.at);
      if (cols.length < 2) return;
      const nums = [];
      for (let j = i + 1; j < lines.length && j <= i + 5 && nums.length < cols.length; j++) {
        if (/부가세|과세|합\s*계/.test(lines[j])) break;
        (lines[j].match(/\d[\d,]*(?:\.\d+)?/g) || []).forEach(x => {
          if (/[.,]/.test(x) || x.replace(/\D/g, '').length >= 4) nums.push(Number(x.replace(/,/g, '')));
        });
      }
      if (nums.length < cols.length) return;
      nums.slice(-cols.length).forEach((v, j) => { if (table[cols[j].k] == null) table[cols[j].k] = v; });
    });
    if (table.liters) lit.unshift(table.liters);
    const liters = lit.find(v => v >= 1 && v <= 120);
    if (liters) out.liters = liters;
    const unit = flat.match(/단\s*가[^\d\n]*([\d,]{4,6})/);
    if (unit && num(unit[1]) >= 800 && num(unit[1]) <= 4000) out.unitPrice = num(unit[1]);
    else if (table.unitPrice >= 800 && table.unitPrice <= 4000) out.unitPrice = table.unitPrice;
    const money = [];
    lines.forEach((s, i) => {
      if (/할인|적립|포인트|잔액|부가세|세액|과세|공급가/.test(s)) return;
      const key = /(결제|승인|주유|판매|받을|합계|총|금)\s*액|합\s*계|결제\s*금액|금\s*액/.test(s);
      const re = /([\d]{1,3}(?:,\d{3})+|\d{4,6})\s*원?/g;
      let m;
      while ((m = re.exec(s))) {
        const v = num(m[1]);
        if (v < 1000 || v > 500000 || (out.unitPrice && v === out.unitPrice)) continue;
        if (/^20\d{2}$/.test(m[1])) continue;
        money.push({ v, key, won: /원/.test(m[0]), i });
      }
      if (key && !re.test(s) && lines[i + 1]) {
        const n = lines[i + 1].match(/^([\d]{1,3}(?:,\d{3})+|\d{4,6})\s*원?$/);
        if (n && num(n[1]) >= 1000) money.push({ v: num(n[1]), key: true, won: true, i: i + 1 });
      }
    });
    const pick = money.filter(x => x.key)[0] || money.filter(x => x.won).sort((a, b) => b.v - a.v)[0];
    if (pick) out.amount = pick.v;
    else if (table.amount >= 1000) out.amount = table.amount;
    if (!out.liters || !out.unitPrice || !out.amount) {
      const toks = flat.split(/[\s()]+/).map(x => x.replace(/원$/, ''));
      const ls = toks.filter(x => /^\d{1,3}\.\d{1,3}$/.test(x)).map(Number).filter(v => v >= 1 && v <= 120);
      const ps = toks.filter(x => /^(\d{1,3},\d{3}|\d{4})$/.test(x)).map(num).filter(v => v >= 800 && v <= 4000);
      const as = toks.filter(x => /^(\d{1,3}(,\d{3})+|\d{4,6})$/.test(x)).map(num).filter(v => v >= 1000 && v <= 500000);
      let hit = null;
      ls.forEach(l => ps.forEach(p => as.forEach(a => { if (!hit && Math.abs(l * p - a) <= 20) hit = { l, p, a }; })));
      if (hit) {
        if (!out.liters) out.liters = hit.l;
        if (!out.unitPrice) out.unitPrice = hit.p;
        if (!out.amount) out.amount = hit.a;
      }
    }
    if (!out.liters && out.amount && out.unitPrice) out.liters = Math.round(out.amount / out.unitPrice * 1000) / 1000;
    if (/고급\s*휘발유|고급유|프리미엄/.test(flat)) out.fuelType = '고급휘발유';
    else if (/휘발유|가솔린/.test(flat)) out.fuelType = '휘발유';
    const known = (stations || []).find(s => s && flat.replace(/\s/g, '').includes(String(s).replace(/\s/g, '')));
    if (known) out.station = known;
    else {
      const st = lines.find(s => /주유소|셀프|오일뱅크|칼텍스|에너지|S-?OIL|SK/i.test(s) && s.length <= 40);
      if (st) out.station = st.replace(/^[^\s:：]{2,6}\s*[:：]\s*/, '').replace(/\(\s*주\s*\)|㈜|주식회사/g, ' ').replace(/\s+/g, ' ').trim();
    }
    return out;
  }

  const SCHEMA = [
    { key: 'records', sheet: '정비이력', cols: [['id', 'id', 's'], ['date', '날짜', 's'], ['km', '주행거리', 'n'], ['shop', '정비소', 's'], ['shopType', '정비소유형', 's'], ['kind', '구분', 's'], ['title', '제목', 's'], ['items', '내역', 'l'], ['amount', '금액', 'n'], ['note', '메모', 's']] },
    { key: 'parts', sheet: '교체주기', cols: [['id', 'id', 's'], ['name', '항목', 's'], ['intervalKm', '주기(km)', 'n'], ['intervalMonths', '주기(개월)', 'n'], ['lastDate', '마지막 교체일', 's'], ['lastKm', '마지막 교체 주행거리', 'n'], ['note', '메모', 's']] },
    { key: 'inspections', sheet: '종합검사', cols: [['id', 'id', 's'], ['date', '검사일', 's'], ['km', '주행거리', 'n'], ['result', '결과', 's'], ['nextDate', '다음 검사일', 's'], ['note', '메모', 's']] },
    { key: 'issues', sheet: '이슈', cols: [['id', 'id', 's'], ['text', '내용', 's'], ['status', '상태', 's'], ['since', '발견일', 's'], ['doneDate', '완료일', 's']] },
    { key: 'fuel', sheet: '주유기록', cols: [['id', 'id', 's'], ['date', '날짜', 's'], ['km', '주행거리', 'n'], ['liters', '주유량(L)', 'n'], ['amount', '금액', 'n'], ['station', '주유소', 's'], ['fuelType', '유종', 's'], ['note', '메모', 's']] },
    { key: 'policies', sheet: '자동차보험', cols: [['id', 'id', 's'], ['insurer', '보험사', 's'], ['start', '시작일', 's'], ['end', '만기일', 's'], ['premium', '보험료', 'n', 'p'], ['payMethod', '납입방법', 's', 'p'], ['coverage', '가입담보', 'l', 'p'], ['terms', '특별약관', 'l', 'p'], ['mileageStartKm', '마일리지 최초 주행거리', 'n'], ['mileageStartDate', '최초 주행거리 확인일', 's'], ['mileageLimitKm', '마일리지 약정 상한', 'n'], ['note', '메모', 's', 'p']] },
    { key: 'taxes', sheet: '자동차세', cols: [['id', 'id', 's'], ['year', '연도', 'n'], ['period', '기분', 's'], ['paidDate', '납부일', 's'], ['amount', '금액', 'n'], ['note', '메모', 's']] },
  ];
  const SETTINGS = {
    sheet: '설정', head: ['항목', '값'],
    rows: [['plate', '차량번호', 's'], ['model', '차종 표시', 's'], ['vin', '차대번호', 's', 'p'], ['currentKm', '현재 주행거리', 'n'], ['kmDate', '주행거리 기준일', 's'], ['area.name', '날씨 지역', 's'], ['area.lat', '날씨 위도', 'n', 1], ['area.lon', '날씨 경도', 'n', 1], ['stations', '자주 가는 주유소', 'l']],
  };
  const CHOICES = { kind: ['repair', 'insurance', 'estimate'], shopType: ['honda', 'general'], status: ['open', 'done'], fuelType: ['휘발유', '고급휘발유'], period: ['1기', '2기', '연납'] };
  const SHEETS = SCHEMA.map(t => t.sheet).concat(SETTINGS.sheet);
  const blank = v => v === '' || v == null;

  function castCell(v, type) {
    if (type === 'n') {
      if (blank(v) || typeof v === 'boolean' || (typeof v === 'string' && !v.trim())) return null;
      const n = Number(v);
      return isNaN(n) ? null : n;
    }
    const s = v == null ? '' : String(v);
    if (type === 'l') return s.split('|').map(x => x.trim()).filter(Boolean);
    return s;
  }
  function toCell(v, type) {
    if (type === 'n') return blank(v) || isNaN(Number(v)) ? null : Number(v);
    if (type === 'l') return Array.isArray(v) ? v.join(' | ') : String(v || '');
    return v == null ? '' : String(v);
  }
  function hashId(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function fromSheets(sheets) {
    const d = {};
    SCHEMA.forEach(t => {
      const g = sheets[t.sheet] || [];
      const head = (g[0] || []).map(String);
      const idx = t.cols.map(c => head.indexOf(c[1]));
      d[t.key] = g.slice(1).filter(row => !row.every(blank)).map(row => {
        const o = {};
        t.cols.forEach((c, i) => { o[c[0]] = castCell(idx[i] < 0 ? '' : row[idx[i]], c[2]); });
        if (!o.id) o.id = t.key + '-' + hashId(JSON.stringify(row));
        return o;
      });
    });
    const s = {};
    (sheets[SETTINGS.sheet] || []).slice(1).forEach(row => {
      const r = SETTINGS.rows.find(x => x[1] === String(row[0]));
      if (!r || blank(row[1])) return;
      const v = castCell(row[1], r[2]);
      if (v === null) return;
      const path = r[0].split('.');
      if (path.length === 1) s[path[0]] = v;
      else (s[path[0]] = s[path[0]] || {})[path[1]] = v;
    });
    d.settings = s;
    return d;
  }
  function toSheet(key, v) {
    if (key === 'settings') {
      return { sheet: SETTINGS.sheet, kv: true, head: SETTINGS.head, rows: SETTINGS.rows.map(r => {
        const path = r[0].split('.');
        return [r[1], toCell(path.length === 1 ? v[path[0]] : (v[path[0]] || {})[path[1]], r[2]), r[2]];
      }) };
    }
    const t = SCHEMA.find(x => x.key === key);
    return { sheet: t.sheet, cols: t.cols.map(c => [c[1], c[2], CHOICES[c[0]] || null]), rows: v.map(it => t.cols.map(c => toCell(it[c[0]], c[2]))) };
  }
  function publicRules() {
    const r = {};
    const round = list => list.filter(c => typeof c[3] === 'number').reduce((o, c) => Object.assign(o, { [c[1]]: c[3] }), {});
    SCHEMA.forEach(t => {
      r[t.sheet] = { cols: t.cols.filter(c => c[3] !== 'p').map(c => c[1]) };
      if (Object.keys(round(t.cols)).length) r[t.sheet].round = round(t.cols);
    });
    r[SETTINGS.sheet] = { rows: SETTINGS.rows.filter(x => x[3] !== 'p').map(x => x[1]), round: round(SETTINGS.rows) };
    return r;
  }
  function isEmpty(d) {
    return SCHEMA.every(t => !(d[t.key] || []).length) && !Object.keys(d.settings || {}).length;
  }

  const api = {
    DAY, pd, ymd, addMonths, daysBetween, calcPart, inspectionWindow, careTips, weatherTips, fuelStats, FUEL_WIN, FUEL_MIN, stationChoices, parseReceipt,
    SCHEMA, SHEETS, fromSheets, toSheet, publicRules, isEmpty,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CivicLogic = api;
})(typeof window !== 'undefined' ? window : this);
