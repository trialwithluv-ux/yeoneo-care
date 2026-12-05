/**
 * 연어 케어 기록 — 데이터 저장용 Apps Script
 * 구글 시트 > 확장 프로그램 > Apps Script 에 이 파일 전체를 붙여넣고
 * 아래 PASSWORD만 바꾼 뒤 '배포 > 새 배포 > 웹 앱'으로 배포하세요.
 * (실행: 나 / 액세스 권한: 모든 사용자)
 */
const PASSWORD = '여기에-가족-비밀번호';

const SHEETS = {
  records: ['id', 'date', 'time', 'ts', 'who', 'text', 'category', 'items', 'meds', 'events', 'weight', 'deleted'],
  checks: ['date', 'key', 'val', 'who', 'ts']
};
const JSON_COLS = { items: 1, meds: 1, events: 1 };

function doGet() {
  return out({ ok: true, msg: '연어 기록 서버가 켜져 있어요.' });
}

function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad_request' }); }
  if (String(p.pw || '') !== PASSWORD) return out({ ok: false, error: 'auth' });
  try {
    switch (p.action) {
      case 'list': return out({ ok: true, records: readAll('records'), checks: readAll('checks'), now: new Date().toISOString() });
      case 'add': return withLock(() => { addRecords([p.record]); return out({ ok: true }); });
      case 'import': return withLock(() => out({ ok: true, added: addRecords(p.records || []) }));
      case 'delete': return withLock(() => out({ ok: setDeleted(p.id) }));
      case 'check': return withLock(() => { upsertCheck(p.check); return out({ ok: true }); });
      case 'ping': return out({ ok: true });
      default: return out({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function sheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:E').setNumberFormat('@'); // 날짜·시간을 글자 그대로
  }
  return sh;
}

function readAll(name) {
  const sh = sheet(name);
  const cols = SHEETS[name];
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const vals = sh.getRange(2, 1, n, cols.length).getDisplayValues();
  return vals.map(row => {
    const o = {};
    cols.forEach((c, i) => {
      let v = row[i];
      if (JSON_COLS[c]) { try { v = v ? JSON.parse(v) : []; } catch (e) { v = []; } }
      o[c] = v;
    });
    return o;
  }).filter(o => name !== 'records' || (o.id && o.deleted !== '1'));
}

function addRecords(list) {
  const sh = sheet('records');
  const cols = SHEETS.records;
  const have = new Set();
  const n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 1, n, 1).getDisplayValues().forEach(r => have.add(r[0]));
  const rows = list.filter(r => r && r.id && !have.has(r.id)).map(r => cols.map(c => {
    const v = r[c];
    if (JSON_COLS[c]) return JSON.stringify(v || []);
    if (c === 'deleted') return '';
    return v == null ? '' : String(v);
  }));
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, cols.length).setValues(rows);
  return rows.length;
}

function setDeleted(id) {
  const sh = sheet('records');
  const n = sh.getLastRow() - 1;
  if (n < 1) return false;
  const ids = sh.getRange(2, 1, n, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) { sh.getRange(i + 2, SHEETS.records.indexOf('deleted') + 1).setValue('1'); return true; }
  }
  return false;
}

function upsertCheck(c) {
  const sh = sheet('checks');
  const n = sh.getLastRow() - 1;
  const row = [c.date, c.key, c.val ? '1' : '0', c.who || '', new Date().toISOString()];
  if (n > 0) {
    const vals = sh.getRange(2, 1, n, 2).getDisplayValues();
    for (let i = 0; i < vals.length; i++) {
      if (vals[i][0] === c.date && vals[i][1] === c.key) { sh.getRange(i + 2, 1, 1, 5).setValues([row]); return; }
    }
  }
  sh.appendRow(row);
}

/** 처음 한 번: 편집기에서 이 함수를 실행하면 시트 2개가 만들어지고 권한 승인 창이 떠요. */
function setup() {
  sheet('records'); sheet('checks');
  SpreadsheetApp.getActiveSpreadsheet().toast('준비 완료! 이제 배포하세요.');
}
