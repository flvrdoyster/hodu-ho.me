const DATA_URL = 'https://hodu-ho.me/honeymoon/data.js';
const TYPES = ['flight', 'train', 'hotel', 'ticket', 'tour'];
const TABS = [
  { key: 'days', sheet: '날짜', cols: [['date', '날짜', 'd'], ['label', '표시', 's'], ['title', '제목', 's'], ['city', '도시', 's']] },
  { key: 'schedule', sheet: '일정', cols: [['id', 'id', 's'], ['date', '날짜', 'd'], ['time', '시작', 't'], ['endTime', '종료', 't'], ['title', '제목', 's'], ['place', '장소', 's'], ['mapQuery', '지도 검색어', 's'], ['lat', '위도', 's'], ['lng', '경도', 's'], ['mode', '이동', 'm'], ['bookingId', '예약 id', 's'], ['note', '메모', 's']] },
  { key: 'bookings', sheet: '예약', cols: [['id', 'id', 's'], ['type', '종류', 's'], ['title', '제목', 's'], ['date', '날짜', 'd'], ['endDate', '종료일', 'd'], ['time', '시작', 't'], ['endTime', '종료', 't'], ['from', '출발', 's'], ['to', '도착', 's'], ['place', '장소', 's'], ['mapQuery', '지도 검색어', 's'], ['lat', '위도', 's'], ['lng', '경도', 's'], ['vendor', '업체', 's'], ['vendorUrl', '업체 링크', 's'], ['note', '메모', 's']] },
  { key: 'places', sheet: '장소', cols: [['id', 'id', 's'], ['group', '분류', 's'], ['name', '이름', 's'], ['address', '주소', 's'], ['mapQuery', '지도 검색어', 's'], ['lat', '위도', 's'], ['lng', '경도', 's'], ['note', '메모', 's']] },
  { key: 'checklist', sheet: '체크리스트', cols: [['id', 'id', 's'], ['text', '항목', 's'], ['done', '완료', 'b']] },
];
const SETTINGS = {
  sheet: '설정',
  rows: [['title', '제목', 's'], ['start', '시작일', 'd'], ['end', '종료일', 'd']],
};
const MODES = [['walk', '도보'], ['taxi', '택시'], ['train', '기차'], ['flight', '비행기']];
const CHOICES = { type: TYPES, mode: MODES.map(m => m[1]) };

function setup() {
  TABS.forEach(t => {
    const sh = ensureSheet(t.sheet);
    const pos = tabColumns(sh, t);
    const rows = Math.max(sh.getMaxRows() - 1, 1);
    t.cols.forEach((c, i) => {
      const r = sh.getRange(2, pos[i], rows, 1);
      if (c[2] === 'b') r.insertCheckboxes();
      else r.setNumberFormat('@');
      if (CHOICES[c[0]]) r.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(CHOICES[c[0]], true).setAllowInvalid(true).build());
    });
  });
  const sh = ensureSheet(SETTINGS.sheet);
  sh.getRange(1, 1, 1, 2).setValues([['항목', '값']]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(2, 1, SETTINGS.rows.length, 1).setValues(SETTINGS.rows.map(r => [r[1]]));
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 2).setNumberFormat('@');
}

function seed() {
  const text = UrlFetchApp.fetch(DATA_URL).getContentText();
  const a = text.indexOf('=');
  const b = text.lastIndexOf(';');
  const data = JSON.parse(text.slice(a + 1, b));
  TABS.forEach(t => {
    const sh = ensureSheet(t.sheet);
    if (sh.getLastRow() > 1 || !(data[t.key] || []).length) return;
    writeTab(t, data[t.key]);
  });
  if (!Object.keys(readSettings()).length) writeSettings(data.settings || {});
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'get';
  if (action === 'get') return out(readAll());
  return out({ error: 'action' });
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sha(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)));
}

function ensureSheet(name) {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function tabColumns(sh, t) {
  const last = sh.getLastColumn();
  const head = last > 0 ? sh.getRange(1, 1, 1, last).getValues()[0].map(String) : [];
  const pos = t.cols.map(c => {
    let i = head.indexOf(c[1]);
    if (i < 0) {
      head.push(c[1]);
      i = head.length - 1;
      sh.getRange(1, i + 1).setValue(c[1]);
    }
    return i + 1;
  });
  sh.getRange(1, 1, 1, head.length).setFontWeight('bold');
  sh.setFrozenRows(1);
  return pos;
}

function isDate(v) {
  return Object.prototype.toString.call(v) === '[object Date]';
}

function tz() {
  return SpreadsheetApp.getActive().getSpreadsheetTimeZone();
}

function cast(v, type) {
  if (type === 'm') {
    const s = v === null || v === undefined ? '' : String(v).trim();
    const m = MODES.find(x => x[0] === s || x[1] === s);
    return m ? m[0] : s;
  }
  if (type === 'b') return v === true || String(v).trim().toUpperCase() === 'TRUE';
  if (isDate(v)) return Utilities.formatDate(v, tz(), type === 't' ? 'HH:mm' : 'yyyy-MM-dd');
  const s = v === null || v === undefined ? '' : String(v).trim();
  if (type === 't') {
    const m = /^(\d{1,2}):(\d{2})(:\d{2})?$/.exec(s);
    if (m) return ('0' + m[1]).slice(-2) + ':' + m[2];
  }
  return s;
}

function toCell(v, type) {
  if (type === 'm') {
    const m = MODES.find(x => x[0] === v);
    return m ? m[1] : v === null || v === undefined ? '' : String(v);
  }
  if (type === 'b') return v === true;
  return v === null || v === undefined ? '' : String(v);
}

function readTab(t) {
  const sh = SpreadsheetApp.getActive().getSheetByName(t.sheet);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const head = vals[0].map(String);
  const idx = t.cols.map(c => head.indexOf(c[1]));
  const hasId = t.cols.some(c => c[0] === 'id');
  const items = [];
  vals.slice(1).forEach(row => {
    const filled = t.cols.some((c, i) => {
      const v = idx[i] < 0 ? '' : row[idx[i]];
      return c[2] !== 'b' && v !== '' && v !== null;
    });
    if (!filled) return;
    const o = {};
    t.cols.forEach((c, i) => {
      o[c[0]] = cast(idx[i] < 0 ? '' : row[idx[i]], c[2]);
    });
    if (hasId && !o.id) o.id = t.key + '-' + sha(JSON.stringify(row)).replace(/[^A-Za-z0-9]/g, '').slice(0, 8);
    items.push(o);
  });
  return items;
}

function readSettings() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SETTINGS.sheet);
  const s = {};
  if (!sh || sh.getLastRow() < 2) return s;
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
  SETTINGS.rows.forEach(r => {
    const row = vals.find(v => String(v[0]).trim() === r[1]);
    if (!row || row[1] === '' || row[1] === null) return;
    s[r[0]] = cast(row[1], r[2]);
  });
  return s;
}

function readAll() {
  const data = { settings: readSettings() };
  TABS.forEach(t => { data[t.key] = readTab(t); });
  return data;
}

function writeTab(t, items) {
  const sh = ensureSheet(t.sheet);
  const pos = tabColumns(sh, t);
  if (sh.getMaxRows() < items.length + 1) sh.insertRowsAfter(sh.getMaxRows(), items.length + 1 - sh.getMaxRows());
  t.cols.forEach((c, i) => {
    const r = sh.getRange(2, pos[i], items.length, 1);
    if (c[2] === 'b') r.insertCheckboxes();
    else r.setNumberFormat('@');
    r.setValues(items.map(it => [toCell(it[c[0]], c[2])]));
  });
}

function writeSettings(s) {
  const sh = ensureSheet(SETTINGS.sheet);
  sh.getRange(1, 1, 1, 2).setValues([['항목', '값']]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(2, 1, SETTINGS.rows.length, 2).setNumberFormat('@');
  sh.getRange(2, 1, SETTINGS.rows.length, 2).setValues(SETTINGS.rows.map(r => [r[1], toCell(s[r[0]], r[2])]));
}
