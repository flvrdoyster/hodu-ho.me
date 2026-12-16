const MAX_SHEETS = 50;
const MAX_ROWS = 3000;
const MAX_COLS = 60;
const MAX_RULES = 8000;
const MAX_FAILS = 8;
const FAIL_WINDOW = 10 * 60 * 1000;
const MAX_TOKENS = 5;
const MAX_IMAGE = 6 * 1024 * 1024;

function setup() {
  SpreadsheetApp.getActive().getName();
}

function revokeAll() {
  PropertiesService.getScriptProperties().deleteProperty('TOKENS');
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'get';
  if (action === 'get') return out(publicSnapshot());
  return out({ ok: false, error: 'action' });
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return out({ ok: false, error: 'json' });
  }
  try {
    if (body.action === 'get') return out(authed(body.token) ? snapshot(body.sheets) : { ok: false, error: 'auth' });
    if (body.action === 'login') return out(login(body));
    if (body.action === 'check') return out(authed(body.token) ? { ok: true, sheetUrl: SpreadsheetApp.getActive().getUrl() } : { ok: false, error: 'auth' });
    if (body.action === 'logout') return out(logout(body.token));
    if (body.action === 'save') return out(save(body));
    if (body.action === 'rules') return out(saveRules(body));
    if (body.action === 'ocr') return out(ocr(body));
    return out({ ok: false, error: 'action' });
  } catch (err) {
    return out({ ok: false, error: 'server', message: String(err && err.message || err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sha(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)));
}

function props() {
  return PropertiesService.getScriptProperties();
}

function password() {
  return String(props().getProperty('PASSWORD') || '').trim();
}

function passwordFingerprint() {
  const pw = password();
  return pw ? sha('civic:' + pw) : '';
}

function tokenList() {
  try {
    return JSON.parse(props().getProperty('TOKENS')) || [];
  } catch (err) {
    return [];
  }
}

function authed(token) {
  const fp = passwordFingerprint();
  if (!token || !fp) return false;
  const h = sha(token);
  return tokenList().some(t => t.h === h && t.pw === fp);
}

function login(body) {
  const pw = password();
  if (!pw) return { ok: false, error: 'no-password' };
  const now = Date.now();
  let fails = [];
  try {
    fails = (JSON.parse(props().getProperty('FAILS')) || []).filter(t => now - t < FAIL_WINDOW);
  } catch (err) {
    fails = [];
  }
  if (fails.length >= MAX_FAILS) return { ok: false, error: 'locked' };
  if (String(body.password || '').trim() !== pw) {
    fails.push(now);
    props().setProperty('FAILS', JSON.stringify(fails));
    Utilities.sleep(1000);
    return { ok: false, error: 'password' };
  }
  props().deleteProperty('FAILS');
  const token = Utilities.getUuid() + Utilities.getUuid();
  const list = tokenList().filter(t => t.pw === passwordFingerprint());
  list.push({ h: sha(token), pw: passwordFingerprint(), t: now, n: String(body.label || '').slice(0, 60) });
  props().setProperty('TOKENS', JSON.stringify(list.slice(-MAX_TOKENS)));
  return { ok: true, token: token, sheetUrl: SpreadsheetApp.getActive().getUrl() };
}

function logout(token) {
  if (!token) return { ok: true };
  const h = sha(token);
  props().setProperty('TOKENS', JSON.stringify(tokenList().filter(t => t.h !== h)));
  return { ok: true };
}

function ensureSheet(name) {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function isDate(v) {
  return Object.prototype.toString.call(v) === '[object Date]';
}

function fmtDate(d) {
  return Utilities.formatDate(d, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
}

const blank = v => v === '' || v === null;

function gridOf(sh) {
  const lr = sh.getLastRow(), lc = sh.getLastColumn();
  if (lr < 1 || lc < 1) return [];
  return sh.getRange(1, 1, lr, lc).getValues()
    .map(row => row.map(v => isDate(v) ? fmtDate(v) : v))
    .filter((row, i) => i === 0 || !row.every(blank));
}

function sheetNames(list) {
  if (Array.isArray(list) && list.length <= MAX_SHEETS && list.every(n => typeof n === 'string' && n)) return list;
  return SpreadsheetApp.getActive().getSheets().map(sh => sh.getName());
}

function readSheets(names) {
  const ss = SpreadsheetApp.getActive();
  const data = {};
  names.forEach(n => {
    const sh = ss.getSheetByName(n);
    data[n] = sh ? gridOf(sh) : [];
  });
  return data;
}

function revOf(data) {
  return sha(JSON.stringify(data));
}

function snapshot(list) {
  const data = readSheets(sheetNames(list));
  return { ok: true, rev: revOf(data), sheets: data, rules: storedRules() };
}

function storedRules() {
  try {
    return JSON.parse(props().getProperty('RULES')) || null;
  } catch (err) {
    return null;
  }
}

function roundTo(v, d) {
  if (typeof v !== 'number') return v;
  const k = Math.pow(10, d);
  return Math.round(v * k) / k;
}

function publicSheets(data, rules) {
  const pub = {};
  Object.keys(rules).forEach(name => {
    const g = data[name] || [], r = rules[name], round = r.round || {};
    if (r.rows) {
      pub[name] = g.filter((row, i) => i === 0 || r.rows.indexOf(String(row[0])) >= 0)
        .map((row, i) => [row[0], i && round[row[0]] != null ? roundTo(row[1], round[row[0]]) : row[1]]);
      return;
    }
    const head = (g[0] || []).map(String);
    const keep = head.map((h, i) => r.cols.indexOf(h) >= 0 ? i : -1).filter(i => i >= 0);
    pub[name] = g.map((row, ri) => keep.map(i => ri && round[head[i]] != null ? roundTo(row[i], round[head[i]]) : row[i]));
  });
  return pub;
}

function publicSnapshot() {
  const rules = storedRules();
  if (!rules) return { ok: false, error: 'rules' };
  const pub = publicSheets(readSheets(Object.keys(rules)), rules);
  return { ok: true, rev: revOf(pub), sheets: pub };
}

const isStr = v => typeof v === 'string' && v.length > 0 && v.length <= 100;
const isCell = v => v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
const isStrList = (a, max) => Array.isArray(a) && a.length <= max && a.every(isStr);

function validRules(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).length > MAX_SHEETS) return false;
  return Object.keys(r).every(name => {
    const x = r[name];
    if (!isStr(name) || !x || typeof x !== 'object') return false;
    if (x.round && (typeof x.round !== 'object' || !Object.keys(x.round).every(k => [0, 1, 2, 3, 4, 5, 6].indexOf(x.round[k]) >= 0))) return false;
    return x.rows ? isStrList(x.rows, MAX_ROWS) : isStrList(x.cols, MAX_COLS);
  });
}

function saveRules(body) {
  if (!authed(body.token)) return { ok: false, error: 'auth' };
  const s = JSON.stringify(body.rules || null);
  if (s.length > MAX_RULES || !validRules(body.rules)) return { ok: false, error: 'shape' };
  props().setProperty('RULES', s);
  return { ok: true };
}

function validChange(ch) {
  if (!ch || !isStr(ch.sheet) || !Array.isArray(ch.rows) || ch.rows.length > MAX_ROWS) return false;
  if (ch.kv) return isStrList(ch.head, 2) && ch.head.length === 2 && ch.rows.every(r => Array.isArray(r) && r.length === 3 && isStr(r[0]) && isCell(r[1]));
  if (!Array.isArray(ch.cols) || !ch.cols.length || ch.cols.length > MAX_COLS) return false;
  if (!ch.cols.every(c => Array.isArray(c) && isStr(c[0]) && (c[2] == null || isStrList(c[2], 50)))) return false;
  return ch.rows.every(r => Array.isArray(r) && r.length === ch.cols.length && r.every(isCell));
}

function fitRows(sh, n) {
  if (sh.getMaxRows() < n + 1) sh.insertRowsAfter(sh.getMaxRows(), n + 1 - sh.getMaxRows());
}

function writeTable(ch) {
  const sh = ensureSheet(ch.sheet);
  const last = sh.getLastColumn();
  const head = last > 0 ? sh.getRange(1, 1, 1, last).getValues()[0].map(String) : [];
  const pos = ch.cols.map(c => {
    let i = head.indexOf(c[0]);
    if (i < 0) {
      head.push(c[0]);
      i = head.length - 1;
      sh.getRange(1, i + 1).setNumberFormat('@').setValue(c[0]);
    }
    return i + 1;
  });
  sh.getRange(1, 1, 1, head.length).setFontWeight('bold');
  sh.setFrozenRows(1);
  const n = ch.rows.length;
  fitRows(sh, n);
  const all = Math.max(sh.getMaxRows() - 1, 1);
  ch.cols.forEach((c, i) => {
    const r = sh.getRange(2, pos[i], all, 1);
    r.clearContent();
    if (c[1] !== 'n') r.setNumberFormat('@');
    if (c[2]) r.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(c[2], true).setAllowInvalid(true).build());
    if (n) sh.getRange(2, pos[i], n, 1).setValues(ch.rows.map(row => [row[i] === null ? '' : row[i]]));
  });
}

function writeKv(ch) {
  const sh = ensureSheet(ch.sheet);
  const n = ch.rows.length;
  fitRows(sh, n);
  sh.getRange(1, 1, 1, 2).setValues([ch.head]);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 2).clearContent();
  if (n) {
    sh.getRange(2, 1, n, 1).setNumberFormat('@');
    ch.rows.forEach((r, i) => { sh.getRange(i + 2, 2).setNumberFormat(r[2] === 'n' ? 'General' : '@'); });
    sh.getRange(2, 1, n, 2).setValues(ch.rows.map(r => [r[0], r[1] === null ? '' : r[1]]));
  }
  sh.getRange(1, 1, 1, 2).setFontWeight('bold');
  sh.setFrozenRows(1);
}

function save(body) {
  if (!authed(body.token)) return { ok: false, error: 'auth' };
  const changes = body.changes;
  if (!Array.isArray(changes) || changes.length > MAX_SHEETS || !changes.every(validChange)) return { ok: false, error: 'shape' };
  const names = sheetNames(body.sheets);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (revOf(readSheets(names)) !== body.rev) return { ok: false, error: 'conflict' };
    changes.forEach(ch => { if (ch.kv) writeKv(ch); else writeTable(ch); });
    SpreadsheetApp.flush();
    return { ok: true, rev: revOf(readSheets(names)) };
  } finally {
    lock.releaseLock();
  }
}

function ocr(body) {
  if (!authed(body.token)) return { ok: false, error: 'auth' };
  if (typeof Drive === 'undefined' || !Drive.Files) return { ok: false, error: 'no-drive' };
  const bytes = Utilities.base64Decode(String(body.image || ''));
  if (!bytes.length) return { ok: false, error: 'image' };
  if (bytes.length > MAX_IMAGE) return { ok: false, error: 'size' };
  const blob = Utilities.newBlob(bytes, String(body.mime || 'image/jpeg'), 'civic-ocr.jpg');
  const name = 'civic-ocr-' + Date.now();
  const doc = Drive.Files.create
    ? Drive.Files.create({ name: name, mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'ko', fields: 'id' })
    : Drive.Files.insert({ title: name, mimeType: 'application/vnd.google-apps.document' }, blob, { ocr: true, ocrLanguage: 'ko' });
  try {
    return { ok: true, text: DocumentApp.openById(doc.id).getBody().getText() };
  } finally {
    Drive.Files.remove(doc.id);
  }
}
