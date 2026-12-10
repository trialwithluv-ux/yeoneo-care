/* 연어 케어 기록 — 화면 로직 */
(function () {
  'use strict';
  var C = window.YEO_CONFIG, P = window.YeoParser;
  var $ = function (s) { return document.querySelector(s); };
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var LOCAL = !C.SCRIPT_URL;
  var state = {
    records: [], checks: {}, who: LS.get('yeo_who', C.RECORDERS[0]), pw: LS.get('yeo_pw', ''),
    logDate: null, range: 30, dateOverride: null, lastSync: null, syncing: false
  };
  var queue = LS.get('yeo_queue', []);

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function r0(x) { return Math.round(x); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function dLabel(ds, withYear) {
    var d = new Date(ds + 'T00:00:00Z');
    return (withYear ? d.getUTCFullYear() + '. ' : '') + (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 (' + WD[d.getUTCDay()] + ')';
  }
  function today() { return P.logicalDay(new Date()); }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2200); }

  /* ================= 데이터 ================= */
  function normalize(r) {
    r.items = Array.isArray(r.items) ? r.items : [];
    r.meds = Array.isArray(r.meds) ? r.meds : [];
    r.events = Array.isArray(r.events) ? r.events : [];
    r.weight = r.weight ? parseFloat(r.weight) : null;
    r.items.forEach(function (i) { i.grams = i.grams === '' || i.grams == null ? null : +i.grams; i.kcal = i.kcal === '' || i.kcal == null ? null : +i.kcal; });
    return r;
  }
  function checksFrom(list) {
    var m = {};
    (list || []).forEach(function (c) { m[c.date + '|' + c.key] = String(c.val) === '1' || c.val === true; });
    return m;
  }

  function api(action, data) {
    if (LOCAL) return Promise.resolve(localApi(action, data));
    var body = Object.assign({ action: action, pw: state.pw }, data || {});
    return fetch(C.SCRIPT_URL, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' })
      .then(function (res) { return res.json(); })
      .then(function (j) { if (!j.ok) { var e = new Error(j.error || 'error'); e.code = j.error; throw e; } return j; });
  }
  function localApi(action, d) {
    var db = LS.get('yeo_local', { records: [], checks: [] });
    if (action === 'list') return { ok: true, records: db.records.filter(function (r) { return !r.deleted; }), checks: db.checks };
    if (action === 'add' || action === 'import') {
      var have = {}; db.records.forEach(function (r) { have[r.id] = 1; });
      var list = action === 'add' ? [d.record] : d.records, n = 0;
      list.forEach(function (r) { if (!have[r.id]) { db.records.push(r); n++; } });
      LS.set('yeo_local', db); return { ok: true, added: n };
    }
    if (action === 'delete') { db.records.forEach(function (r) { if (r.id === d.id) r.deleted = 1; }); LS.set('yeo_local', db); return { ok: true }; }
    if (action === 'check') {
      db.checks = db.checks.filter(function (c) { return !(c.date === d.check.date && c.key === d.check.key); });
      db.checks.push({ date: d.check.date, key: d.check.key, val: d.check.val ? '1' : '0', who: d.check.who });
      LS.set('yeo_local', db); return { ok: true };
    }
    return { ok: true };
  }

  function setSync(cls, txt) { var s = $('#sync'); s.className = 'sync ' + (cls || ''); $('#syncTxt').textContent = txt; }

  function flushQueue() {
    if (!queue.length) return Promise.resolve();
    var job = queue[0];
    return api(job.action, job.data).then(function () {
      queue.shift(); LS.set('yeo_queue', queue); return flushQueue();
    });
  }

  function load(silent) {
    if (state.syncing) return;
    if (!LOCAL && !state.pw) { askPassword(); return; }
    state.syncing = true;
    if (!silent) setSync('off', '불러오는 중');
    flushQueue().catch(function () {}).then(function () { return api('list'); }).then(function (j) {
      var pendingIds = {};
      queue.forEach(function (q) { if (q.action === 'add') pendingIds[q.data.record.id] = q.data.record; });
      var recs = j.records.map(normalize);
      Object.keys(pendingIds).forEach(function (id) { if (!recs.some(function (r) { return r.id === id; })) recs.push(normalize(pendingIds[id])); });
      state.records = recs;
      state.checks = checksFrom(j.checks);
      queue.forEach(function (q) { if (q.action === 'check') state.checks[q.data.check.date + '|' + q.data.check.key] = q.data.check.val; });
      state.lastSync = new Date();
      LS.set('yeo_cache', { records: state.records, checks: j.checks, at: Date.now() });
      setSync(queue.length ? 'off' : '', LOCAL ? '연습 모드 (이 기기만)' : (queue.length ? '전송 대기 ' + queue.length : '동기화 ' + hhmm(state.lastSync)));
      renderAll();
    }).catch(function (e) {
      if (e && e.code === 'auth') { state.pw = ''; LS.set('yeo_pw', ''); askPassword('비밀번호가 맞지 않아요.'); setSync('err', '비밀번호 필요'); }
      else setSync('err', '오프라인 · 다시 시도 중');
    }).then(function () { state.syncing = false; });
  }
  function hhmm(d) { var p = P.kstParts(d); return (p.h < 10 ? '0' : '') + p.h + ':' + (p.mi < 10 ? '0' : '') + p.mi; }

  function send(action, data) {
    queue.push({ action: action, data: data }); LS.set('yeo_queue', queue);
    setSync('off', '저장 중');
    return flushQueue().then(function () {
      setSync('', LOCAL ? '연습 모드 (이 기기만)' : '저장됨 ' + hhmm(new Date()));
    }).catch(function (e) {
      if (e && e.code === 'auth') { askPassword('비밀번호가 맞지 않아요.'); }
      setSync('err', '전송 대기 ' + queue.length + ' · 연결되면 자동 전송');
    });
  }

  /* ================= 계산 ================= */
  function recsOf(date) {
    return state.records.filter(function (r) { return r.date === date; })
      .sort(function (a, b) { return P.sortKey(a.time) - P.sortKey(b.time) || String(a.ts).localeCompare(String(b.ts)); });
  }
  var dayCache = null;
  function dayIndex() {
    if (dayCache) return dayCache;
    var m = {};
    state.records.forEach(function (r) {
      var d = m[r.date] || (m[r.date] = { date: r.date, total: 0, presc: 0, snack: 0, unknown: 0, vomit: 0, mistake: 0, weight: null, n: 0, food: 0 });
      d.n++;
      r.items.forEach(function (i) {
        d.food++;
        if (i.kcal == null) { if (i.grams == null) d.unknown++; return; }
        d.total += i.kcal;
        if (i.cat === '처방식') d.presc += i.kcal; else d.snack += i.kcal;
      });
      r.events.forEach(function (e) {
        if (e === '구토') d.vomit++;
        if (/실수/.test(e)) d.mistake++;
      });
      if (r.weight) d.weight = r.weight;
    });
    return (dayCache = m);
  }
  function dayStat(date) { return dayIndex()[date] || { date: date, total: 0, presc: 0, snack: 0, unknown: 0, vomit: 0, mistake: 0, weight: null, n: 0, food: 0 }; }
  function lastWeight(beforeOrOn) {
    var ds = Object.keys(dayIndex()).filter(function (d) { return d <= beforeOrOn && dayIndex()[d].weight; }).sort();
    return ds.length ? { date: ds[ds.length - 1], w: dayIndex()[ds[ds.length - 1]].weight } : null;
  }

  function alertsFor(date) {
    var out = [], s = dayStat(date), td = today(), done = date < td;
    var prev = dayStat(P.addDays(date, -1));
    if (done && s.food && s.total < C.BASE_KCAL) {
      if (prev.food && prev.total < C.BASE_KCAL) out.push(['bad', '⚠️ 이틀 연속 ' + C.BASE_KCAL + 'kcal 미만 → 병원에 알리기']);
      else out.push(['warn', '⚠️ ' + C.BASE_KCAL + 'kcal 미만 (' + r0(s.total) + 'kcal)']);
    }
    if (!done && date === td && prev.food && prev.total < C.BASE_KCAL) {
      out.push(['warn', '어제 ' + r0(prev.total) + 'kcal — 오늘도 ' + C.BASE_KCAL + ' 아래면 병원에 알리기']);
    }
    if (s.vomit) out.push([s.vomit >= 2 ? 'bad' : 'warn', '🤮 구토 ' + s.vomit + '회' + (s.vomit >= 2 ? ' — 반복되면 바로 병원' : '')]);
    if (s.mistake) out.push(['warn', '💧 배변·배뇨 실수 ' + s.mistake + '회']);
    if (s.weight && s.weight < C.WEIGHT_ALERT) out.push(['bad', '⚖️ 체중 ' + s.weight + 'kg — ' + C.WEIGHT_ALERT + 'kg 아래, 병원에 알리기']);
    if (s.unknown) out.push(['warn', '양이 안 적힌 음식 ' + s.unknown + '건 (칼로리 계산에서 빠짐)']);
    return out;
  }

  /* ================= 시계 ================= */
  function fmtTz(date, tz, opt) { return new Intl.DateTimeFormat('ko-KR', Object.assign({ timeZone: tz }, opt)).format(date); }
  function tzOffsetMin(date, tz) {
    var s = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(date);
    var g = {}; s.forEach(function (p) { g[p.type] = p.value; });
    return (Date.UTC(+g.year, +g.month - 1, +g.day, +g.hour % 24, +g.minute) - Math.floor(date.getTime() / 60000) * 60000) / 60000;
  }
  function tickClock() {
    var now = new Date();
    $('#krTime').textContent = fmtTz(now, 'Asia/Seoul', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    $('#krDate').textContent = fmtTz(now, 'Asia/Seoul', { month: 'long', day: 'numeric', weekday: 'short' });
    var seg = null, trip = C.TRIP, t = now.getTime();
    for (var i = 0; i < trip.length; i++) if (t >= Date.parse(trip[i].from) && t < Date.parse(trip[i].to)) { seg = trip[i]; break; }
    var box = $('#clkW'), prog = $('#wProg');
    prog.hidden = true; box.classList.remove('moving');
    if (!seg) {
      var before = t < Date.parse(trip[0].from);
      $('#wLbl').textContent = before ? '🇰🇷 서울 · 출발 전' : '🇰🇷 서울 · 귀국';
      $('#wTime').textContent = fmtTz(now, 'Asia/Seoul', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      if (before) {
        var mins = Math.round((Date.parse(trip[0].from) - t) / 60000);
        $('#wSub').textContent = mins < 24 * 60 ? '출발까지 ' + Math.floor(mins / 60) + '시간 ' + (mins % 60) + '분 (' + trip[0].label + ')' : '여행 일정: 12/6 출발';
      } else $('#wSub').textContent = '보호자 집에 있어요';
      return;
    }
    if (seg.type === 'flight' || seg.type === 'train') {
      box.classList.add('moving');
      var fl = seg.type === 'flight';
      $('#wLbl').textContent = (fl ? '✈️ 비행기' : '🚆 기차') + ' · ' + seg.label;
      $('#wTime').textContent = fl ? '비행 중' : '이동 중';
      var left = Math.max(0, Math.round((Date.parse(seg.to) - t) / 60000));
      $('#wSub').textContent = (seg.code ? seg.code + ' · ' : '') + '도착 ' + seg.arrive + ' (현지) · ' + Math.floor(left / 60) + '시간 ' + (left % 60) + '분 남음';
      prog.hidden = false;
      prog.firstElementChild.style.width = (100 * (t - Date.parse(seg.from)) / (Date.parse(seg.to) - Date.parse(seg.from))) + '%';
      return;
    }
    var diff = (tzOffsetMin(now, 'Asia/Seoul') - tzOffsetMin(now, seg.tz)) / 60;
    $('#wLbl').textContent = seg.flag + ' ' + seg.label;
    $('#wTime').textContent = fmtTz(now, seg.tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    $('#wSub').textContent = fmtTz(now, seg.tz, { month: 'long', day: 'numeric', weekday: 'short' }) + (diff ? ' · 한국보다 ' + diff + '시간 느림' : '');
  }

  /* ================= 입력 ================= */
  var QUICK = [
    ['🥫 캔', '헤파틱 캔 g'], ['🍚 헤파틱', '헤파틱 사료 g'], ['🍚 i/d', 'i/d 사료 g'],
    ['🧀 치즈볼+베가', '고구마 g + 치즈 3g + 베가 1알'], ['🍠 고구마', '고구마 g'],
    ['💊 간약', '간약 먹임'], ['👁 안약', '안약 넣음'], ['👁 안약+연고', '안약 + 안연고'],
    ['💩 응가', '응가 좋음'], ['🚶 산책', '산책 다녀옴'], ['🪥 치카', '치카 함'], ['🪮 빗질', '빗질 함'],
    ['⚖️ 체중', '체중 kg'], ['🤮 토', '토 조금'], ['💧 실수', '쿠션에 쉬 실수'],
    ['🥣 그릇째', '흰 도자기에 g 줬고 g 남음']
  ];
  function renderWho() {
    var b = $('#whoBox');
    b.innerHTML = '<span>기록자</span>' + C.RECORDERS.map(function (w) { return '<button data-w="' + esc(w) + '" class="' + (w === state.who ? 'on' : '') + '">' + esc(w) + '</button>'; }).join('');
  }
  function renderQuick() {
    $('#quick').innerHTML = QUICK.map(function (q, i) { return '<button data-q="' + i + '">' + esc(q[0]) + '</button>'; }).join('');
  }
  function insertQuick(i) {
    var ta = $('#inp'), txt = QUICK[i][1];
    var cur = ta.value.trim();
    var start = cur ? cur.length + 3 : 0;
    ta.value = cur ? cur + ' + ' + txt : txt;
    ta.focus();
    var m = txt.search(/ k?g/); // 숫자를 넣을 자리 앞에 커서
    var pos = m >= 0 ? start + m + 1 : ta.value.length;
    ta.setSelectionRange(pos, pos);
    autoGrow(); renderPreview();
  }
  function autoGrow() { var ta = $('#inp'); ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; }

  function chipsHtml(r) {
    var h = [];
    r.items.forEach(function (i) {
      h.push('<span class="pill food">' + esc(i.label) + ' ' + (i.grams == null ? '<b style="color:#a64a31">양?</b>' : r1(i.grams) + 'g') + (i.kcal != null ? ' · ' + r0(i.kcal) + 'kcal' : '') + '</span>');
    });
    r.meds.forEach(function (m) { h.push('<span class="pill med">💊 ' + esc(m.name) + (m.qty != null ? ' ' + m.qty + '알' : '') + (m.missed ? ' (못 먹임)' : '') + '</span>'); });
    r.events.forEach(function (e) { h.push('<span class="pill ' + (/구토|실수/.test(e) ? 'bad' : 'ev') + '">' + esc(e) + '</span>'); });
    if (r.weight) h.push('<span class="pill ok">⚖️ ' + r.weight + 'kg</span>');
    return h.join('');
  }

  // 여러 줄로 적으면 줄마다 따로 기록. 날짜를 적은 줄 아래로는 같은 날짜를 이어서 사용.
  function currentParse() {
    var lines = $('#inp').value.split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return [];
    var now = new Date(), carry = null;
    return lines.map(function (line) {
      var r = P.parse(line, now);
      if (r.explicitDate) carry = r.date;
      else if (carry) r.date = carry;
      if (state.dateOverride) r.date = state.dateOverride;
      return r;
    });
  }
  function renderPreview() {
    var pv = $('#preview'), rs = currentParse();
    if (!rs.length) { pv.classList.remove('show'); state.dateOverride = null; return; }
    var td = today(), yd = P.addDays(td, -1), d0 = rs[0].date;
    var allSame = rs.every(function (r) { return r.date === d0; });
    var warn = rs.some(function (r) { return r.items.some(function (i) { return i.grams == null; }); }) ? '양(g)을 적으면 칼로리가 계산돼요. 예) 헤파틱 캔 13g' : '';
    var head = '<div class="when">📅 <button data-d="' + td + '" class="' + (allSame && d0 === td ? 'on' : '') + '">오늘 ' + td.slice(5).replace('-', '/') + '</button><button data-d="' + yd + '" class="' + (allSame && d0 === yd ? 'on' : '') + '">어제 ' + yd.slice(5).replace('-', '/') + '</button>' +
      (rs.length > 1 ? ' · <b>' + rs.length + '건</b>' : '') + '</div>';
    var body = rs.map(function (r) {
      var dlab = r.date === td ? '' : (r.date === yd ? '어제 ' : r.date.slice(5).replace('-', '/') + ' ');
      return '<div class="row" style="margin:4px 0"><span class="tiny muted" style="min-width:64px">🕐 ' + dlab + (r.time || '시간 없음') + (r.autoTime ? '<br>(보낸 시간)' : '') + '</span>' + (chipsHtml(r) || '<span class="pill">📝 메모</span>') + '</div>';
    }).join('');
    pv.innerHTML = head + body + (warn ? '<div class="warnline">' + warn + '</div>' : '') + (rs.length > 1 ? '<div class="tiny muted" style="margin-top:6px">한 줄에 하나씩 따로 저장돼요.</div>' : '');
    pv.classList.add('show');
  }
  function submit() {
    var rs = currentParse();
    if (!rs.length) return;
    var ts = new Date().toISOString();
    var recs = rs.map(function (r) {
      return { id: uid(), date: r.date, time: r.time, ts: ts, who: state.who, text: r.text, category: r.category, items: r.items, meds: r.meds, events: r.events, weight: r.weight || '' };
    });
    recs.forEach(function (rec) { state.records.push(normalize(JSON.parse(JSON.stringify(rec)))); });
    dayCache = null;
    $('#inp').value = ''; state.dateOverride = null; autoGrow(); renderPreview();
    renderAll();
    var r = rs[0];
    toast(recs.length > 1 ? recs.length + '건 기록했어요' : '기록했어요 · ' + (r.date === today() ? '오늘' : r.date.slice(5)) + ' ' + (r.time || ''));
    recs.forEach(function (rec) { send('add', { record: rec }); });
  }

  /* ================= 오늘 카드 ================= */
  function summaryHtml(date, compact) {
    var s = dayStat(date), pct = Math.min(130, 100 * s.total / C.TARGET_KCAL);
    var isToday = date === today();
    var w = s.weight ? s.weight + 'kg' : (function () { var lw = lastWeight(date); return lw ? lw.w + 'kg <span class="tiny muted">(' + lw.date.slice(5).replace('-', '/') + ')</span>' : '—'; })();
    var h = '<div class="sum-top"><div><div class="tiny muted">총 칼로리' + (isToday ? ' (지금까지)' : '') + '</div><div class="big">' + r0(s.total) + ' <small>/ ' + C.TARGET_KCAL + 'kcal · ' + r0(100 * s.total / C.TARGET_KCAL) + '%</small></div></div></div>';
    h += '<div class="bar"><i style="width:' + (pct / 1.3) + '%;background:' + (s.total < C.BASE_KCAL ? 'var(--warn)' : 'var(--salmon)') + '"></i><span class="mk" style="left:' + (100 * C.BASE_KCAL / C.TARGET_KCAL / 1.3) + '%"></span><span class="mk" style="left:' + (100 / 1.3) + '%"></span></div>';
    h += '<div class="bar-l"><span>0</span><span style="position:absolute;left:' + (100 * C.BASE_KCAL / C.TARGET_KCAL / 1.3) + '%;transform:translateX(-50%)">기준 ' + C.BASE_KCAL + '</span><span style="position:absolute;left:' + (100 / 1.3) + '%;transform:translateX(-50%)">목표 ' + C.TARGET_KCAL + '</span><span></span></div>';
    h += '<div class="stats"><div class="stat"><b>' + r0(s.presc) + '</b><span>처방식 kcal</span></div><div class="stat"><b>' + r0(s.snack) + '</b><span>간식·기타 kcal</span></div><div class="stat"><b>' + w + '</b><span>체중</span></div></div>';
    var al = alertsFor(date);
    if (al.length) h += '<div class="alerts">' + al.map(function (a) { return '<div class="alert ' + a[0] + '">' + a[1] + '</div>'; }).join('') + '</div>';
    else if (s.n) h += '<div class="alerts"><div class="alert ok">✅ 특이사항 없음</div></div>';
    if (compact) {
      var rs = recsOf(date).slice(-4).reverse();
      h += '<div style="margin-top:12px;border-top:1px solid var(--line);padding-top:8px">' + (rs.length ? rs.map(function (r) {
        return '<div style="display:flex;gap:8px;padding:4px 0;font-size:13.5px"><b style="color:var(--ink2);font-variant-numeric:tabular-nums;min-width:42px">' + esc(r.time || '—') + '</b><span>' + whoBadge(r.who) + esc(r.text) + '</span></div>';
      }).join('') : '<div class="empty" style="padding:8px">아직 오늘 기록이 없어요</div>') + '<button class="btn ghost" id="goLog" style="width:100%;margin-top:8px;padding:9px">오늘 기록 전체 보기 →</button></div>';
    }
    return h;
  }
  function whoBadge(w) { var i = C.RECORDERS.indexOf(w); return w ? '<span class="whob w' + (i < 0 ? 0 : i) + '">' + esc(w) + '</span>' : ''; }

  /* ================= 체크리스트 ================= */
  var SLOTS = ['아침', '점심', '저녁', '오늘 중'];
  function checklistFor(date) {
    var inSched = date >= C.SCHEDULE_FROM && date <= C.SCHEDULE_TO;
    var extra = C.SCHEDULE_EXTRA[date] || {};
    var list = [];
    SLOTS.forEach(function (s) {
      var items = (C.ROUTINE[s] || []).concat(extra[s] || []);
      if (s === '오늘 중' && !inSched && !items.length) items = [{ t: '치카 또는 빗질', key: '' }];
      items.forEach(function (it) { list.push({ slot: s, t: it.t, key: it.key, id: s + '|' + it.t }); });
    });
    var seen = {};
    list.forEach(function (it) { if (it.key) { it.n = seen[it.key] || 0; seen[it.key] = it.n + 1; } });
    return list;
  }
  function keyCount(date, key) {
    var n = 0;
    recsOf(date).forEach(function (r) {
      if (r.items.some(function (i) { return i.food === key && (i.grams == null || i.grams > 0); })) n++;
      else if (r.meds.some(function (m) { return m.name === key && !m.missed; })) n++;
      else if (r.events.indexOf(key) >= 0) n++;
    });
    return n;
  }
  // 그날 체크리스트 항목별 완료 여부 (기록에서 자동 + 직접 체크)
  function checkStatus(date) {
    var list = checklistFor(date), counts = {};
    list.forEach(function (it) {
      var manual = state.checks[date + '|' + it.id];
      if (it.key && counts[it.key] == null) counts[it.key] = keyCount(date, it.key);
      it.auto = it.key ? counts[it.key] > it.n : false;
      it.manual = manual;
      it.done = manual === undefined ? it.auto : manual;
    });
    return list;
  }
  function renderChecks() {
    var date = today();
    $('#ckDate').textContent = dLabel(date) + (date >= C.SCHEDULE_FROM && date <= C.SCHEDULE_TO ? ' · 여행 일정표' : '');
    var list = checkStatus(date);
    $('#checks').innerHTML = SLOTS.map(function (s) {
      var its = list.filter(function (i) { return i.slot === s; });
      return '<div class="slot"><h3>' + s + '</h3>' + (its.length ? its.map(function (it) {
        return '<div class="ck ' + (it.done ? 'done' : '') + '" data-id="' + esc(it.id) + '" data-date="' + date + '" data-done="' + (it.done ? 1 : 0) + '"><span class="box">' + (it.done ? '✓' : '') + '</span><span><span class="txt">' + esc(it.t) + '</span>' + (it.auto && it.manual === undefined ? '<span class="auto">기록에서 자동 체크</span>' : '') + '</span></div>';
      }).join('') : '<div class="none">—</div>') + '</div>';
    }).join('');
  }
  function toggleCheck(id, cur, date) {
    date = date || today();
    var val = !cur;
    state.checks[date + '|' + id] = val;
    renderChecks();
    if (state.tab === 'log') renderLog();
    send('check', { check: { date: date, key: id, val: val, who: state.who } });
  }

  /* ---------- 기록 탭: 그날 체크리스트 + 모아보기 ---------- */
  function ensureLogBoxes() {
    if ($('#logChecks')) return;
    var st = document.createElement('style');
    st.textContent = '.lck{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}.lck .sl{font-size:12px;color:var(--ink2);font-weight:700;margin:6px 0 2px;grid-column:1/-1}.lck .it{display:flex;gap:7px;align-items:flex-start;font-size:13.5px;padding:4px 0;cursor:pointer}.lck .bx{flex:none;width:18px;height:18px;border-radius:5px;border:2px solid #c9c0b8;display:grid;place-items:center;font-size:11px;margin-top:1px}.lck .it.done .bx{background:var(--teal);border-color:var(--teal);color:#fff}.lck .it.miss .tx2{color:var(--bad)}.lck .au{display:block;font-size:10.5px;color:var(--ink3)}' +
      '.ach-top{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap}.ach-row{display:grid;grid-template-columns:62px 1fr 44px;gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #f0ebe6;cursor:pointer}.ach-row:last-child{border-bottom:0}.ach-row .dd{font-size:13px;font-weight:700;font-variant-numeric:tabular-nums}.ach-row .dd small{display:block;font-weight:500;color:var(--ink3);font-size:11px}.ach-bar{height:8px;border-radius:4px;background:#f0e9e3;overflow:hidden}.ach-bar i{display:block;height:100%;border-radius:4px;background:var(--teal)}.ach-row .miss{font-size:11.5px;color:var(--bad);margin-top:3px;line-height:1.35}.ach-row .nn{text-align:right;font-size:13px;font-variant-numeric:tabular-nums;color:var(--ink2)}.ach-row.sel{background:#fbf7f3}.ach-row .ok{font-size:11.5px;color:var(--teal);margin-top:3px}.topmiss{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}';
    document.head.appendChild(st);
    var sum = $('#logSum');
    var h1 = document.createElement('h2'); h1.innerHTML = '체크리스트 <small id="lckN"></small>';
    var c1 = document.createElement('div'); c1.className = 'card'; c1.id = 'logChecks';
    sum.after(h1); h1.after(c1);
    var tlCard = $('#tl').parentNode;
    var h2 = document.createElement('h2'); h2.innerHTML = '체크리스트 모아보기 <small>누르면 그날로</small>';
    var c2 = document.createElement('div'); c2.className = 'card'; c2.id = 'achBox';
    tlCard.after(h2); h2.after(c2);
    c1.addEventListener('click', function (e) { var it = e.target.closest('[data-id]'); if (it) toggleCheck(it.dataset.id, it.dataset.done === '1', it.dataset.date); });
    c2.addEventListener('click', function (e) { var r = e.target.closest('[data-day]'); if (r) { state.logDate = r.dataset.day; renderLog(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  }
  function renderLogChecks(d) {
    var td = today(), box = $('#logChecks');
    if (d < C.SCHEDULE_FROM) { $('#lckN').textContent = ''; box.innerHTML = '<div class="empty" style="padding:6px">체크리스트는 ' + (+C.SCHEDULE_FROM.slice(5, 7)) + '/' + (+C.SCHEDULE_FROM.slice(8)) + '부터 있어요</div>'; return; }
    var list = checkStatus(d), done = list.filter(function (i) { return i.done; }).length;
    $('#lckN').textContent = done + ' / ' + list.length + ' 완료' + (d === td ? ' · 진행 중' : '');
    var past = d < td, h = '<div class="lck">';
    SLOTS.forEach(function (s) {
      var its = list.filter(function (i) { return i.slot === s; });
      if (!its.length) return;
      h += '<div class="sl">' + s + '</div>' + its.map(function (it) {
        return '<div class="it ' + (it.done ? 'done' : past ? 'miss' : '') + '" data-id="' + esc(it.id) + '" data-date="' + d + '" data-done="' + (it.done ? 1 : 0) + '"><span class="bx">' + (it.done ? '✓' : '') + '</span><span><span class="tx2">' + esc(it.t) + '</span>' + (it.auto && it.manual === undefined ? '<span class="au">기록에서 자동 체크</span>' : '') + '</span></div>';
      }).join('');
    });
    box.innerHTML = h + '</div><div class="tiny muted" style="margin-top:8px">지난 날짜도 눌러서 체크/해제할 수 있어요.</div>';
  }
  function renderAchievements(sel) {
    var td = today(), days = [];
    for (var d = C.SCHEDULE_FROM; d <= td; d = P.addDays(d, 1)) days.push(d);
    var box = $('#achBox');
    if (!days.length) { box.innerHTML = '<div class="empty">아직 체크리스트 기간 전이에요</div>'; return; }
    var tot = 0, dn = 0, missCnt = {}, perfect = 0, finished = 0;
    var rows = days.slice().reverse().map(function (d) {
      var list = checkStatus(d), done = list.filter(function (i) { return i.done; });
      var miss = list.filter(function (i) { return !i.done; });
      if (d < td) {
        finished++; tot += list.length; dn += done.length;
        if (!miss.length) perfect++;
        miss.forEach(function (i) { var k = i.t; missCnt[k] = (missCnt[k] || 0) + 1; });
      }
      var pct = list.length ? 100 * done.length / list.length : 0;
      var dt = new Date(d + 'T00:00:00Z');
      return '<div class="ach-row ' + (d === sel ? 'sel' : '') + '" data-day="' + d + '"><div class="dd">' + (dt.getUTCMonth() + 1) + '/' + dt.getUTCDate() + ' ' + WD[dt.getUTCDay()] + '<small>' + (d === td ? '오늘 · 진행 중' : '') + '</small></div><div><div class="ach-bar"><i style="width:' + pct + '%;' + (d === td ? 'opacity:.5' : '') + '"></i></div>' +
        (miss.length ? (d < td ? '<div class="miss">놓침: ' + miss.map(function (i) { return esc(i.slot + ' ' + i.t); }).join(', ') + '</div>' : '<div class="miss" style="color:var(--ink3)">남은 것: ' + miss.map(function (i) { return esc(i.t); }).join(', ') + '</div>') : '<div class="ok">✅ 전부 완료</div>') +
        '</div><div class="nn">' + done.length + '/' + list.length + '</div></div>';
    }).join('');
    var rate = tot ? Math.round(100 * dn / tot) : null;
    var top = Object.keys(missCnt).sort(function (a, b) { return missCnt[b] - missCnt[a]; }).slice(0, 4);
    var head = '<div class="ach-top"><div><div class="tiny muted">지난 ' + finished + '일 달성률</div><div class="big">' + (rate == null ? '—' : rate + '<small>%</small>') + '</div></div><div class="tiny muted" style="text-align:right">전부 완료한 날<br><b style="font-size:17px;color:var(--ink)">' + perfect + '일</b> / ' + finished + '일</div></div>' +
      (top.length ? '<div class="topmiss"><span class="tiny muted" style="width:100%">자주 놓친 항목</span>' + top.map(function (k) { return '<span class="pill bad">' + esc(k) + ' ' + missCnt[k] + '회</span>'; }).join('') + '</div>' : '');
    box.innerHTML = head + '<div style="margin-top:12px;border-top:1px solid var(--line)">' + rows + '</div>';
  }

  /* ================= 가이드 ================= */
  function renderGuides() {
    var box = $('#guides');
    var ng = C.GUIDES.length, nc = ng === 6 ? 3 : Math.min(ng, 5); box.style.gridTemplateColumns = 'repeat(' + nc + ',minmax(0,1fr))'; box.style.gap = nc > 4 ? '6px' : '8px'; box.style.fontSize = nc > 4 ? '12.5px' : '';
    box.innerHTML = C.GUIDES.map(function (g, i) { return '<button class="guide" data-g="' + i + '" style="font-size:inherit;aspect-ratio:auto;min-height:96px"><span class="e">' + g.emoji + '</span>' + esc(g.title) + '</button>'; }).join('');
  }
  function mediaItem(m) { return typeof m === 'string' ? { src: m, caption: '' } : (m || {}); }
  // 슬라이드쇼: 좌우 버튼, 점, 손가락으로 밀기
  function openGuide(i, k) {
    var g = C.GUIDES[i], list = (g.media || []).map(mediaItem);
    k = Math.max(0, Math.min(k || 0, list.length - 1));
    var m = list[k], media;
    if (!m || !m.src) media = '<div class="ph">📷 사진·동영상 준비 중<br><span class="tiny">저장소에 올리고 config.js에 파일 이름을 적으면 여기서 넘겨볼 수 있어요</span></div>';
    else if (/\.(mp4|mov|webm|m4v)$/i.test(m.src)) media = '<video src="' + esc(m.src) + '" controls playsinline preload="metadata"></video>';
    else media = '<img src="' + esc(m.src) + '" alt="' + esc(g.title) + ' ' + (k + 1) + '">';
    var n = list.length;
    var arrows = n > 1 ? '<button class="sl sl-l" data-gk="' + (k - 1) + '" ' + (k ? '' : 'disabled') + ' aria-label="이전">‹</button><button class="sl sl-r" data-gk="' + (k + 1) + '" ' + (k < n - 1 ? '' : 'disabled') + ' aria-label="다음">›</button>' : '';
    var dots = n > 1 ? '<div class="dots">' + list.map(function (_, j) { return '<button data-gk="' + j + '" class="' + (j === k ? 'on' : '') + '" aria-label="' + (j + 1) + '번째"></button>'; }).join('') + '<span class="tiny muted">' + (k + 1) + ' / ' + n + '</span></div>' : '';
    var cap = m && m.caption ? '<div class="cap">' + esc(m.caption).replace(/\n/g, '<br>') + '</div>' : '';
    openModal('<style>.media .sl{position:absolute;top:50%;transform:translateY(-50%);width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.85);font-size:24px;line-height:1;color:#1d2a33;box-shadow:0 1px 4px rgba(0,0,0,.25)}.media .sl:disabled{opacity:0;pointer-events:none}.media .sl-l{left:8px}.media .sl-r{right:8px}.dots{display:flex;gap:6px;justify-content:center;align-items:center;margin:10px 0 4px}.dots button{width:8px;height:8px;border-radius:50%;border:0;background:#d9d1ca;padding:0}.dots button.on{background:var(--navy);width:20px;border-radius:4px}.dots span{margin-left:6px}.cap{background:#f8f4f0;border-radius:12px;padding:10px 12px;margin-top:8px;font-size:14.5px;line-height:1.6}</style>' +
      '<h3>' + g.emoji + ' ' + esc(g.title) + '<button data-close>✕</button></h3><div class="media" id="gMedia">' + media + arrows + '</div>' + dots + cap +
      (g.tips && g.tips.length ? '<ul class="tips">' + g.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : ''), function (sheet) {
      sheet.querySelectorAll('[data-gk]').forEach(function (b) { b.onclick = function () { openGuide(i, +b.dataset.gk); }; });
      var box = sheet.querySelector('#gMedia'), x0 = null;
      box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      box.addEventListener('touchend', function (e) {
        if (x0 == null) return;
        var dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 45) { var nk = k + (dx < 0 ? 1 : -1); if (nk >= 0 && nk < n) openGuide(i, nk); }
      });
    });
  }

  /* ================= 비상 ================= */
  function tel(t) { return 'tel:' + t.replace(/[^\d]/g, ''); }
  function mapUrl(h) { return 'https://map.naver.com/p/search/' + encodeURIComponent(h.name); }
  function renderEmg() {
    var H = {}; C.HOSPITALS.forEach(function (h) { H[h.id] = h; });
    var hd = H.haeden, gr = H.guri, hm = H.haemaru, lv = C.LOCAL_VET;
    var h = '';
    h += '<div class="vethours">🏥 <b>' + esc(lv.hours) + '</b>이면 <b>' + esc(lv.name) + '</b>' + (lv.tel ? ' · <a href="' + tel(lv.tel) + '">' + esc(lv.tel) + '</a>' : '') + '</div>';
    h += '<div class="emg">';
    h += '<div class="ebox red full"><h4>[초응급] 택시 타고 바로 해든</h4>기절 · 발작이 안 멈춤 · 혀가 파랗게, 귀랑 잇몸이 하얗게 · 갑자기 제대로 못 걸음' +
      '<div class="tiny" style="margin-top:6px;opacity:.9">택시로 <b>' + esc(hd.name) + '</b> 이동. 가는 길에 병원에 전화해서 상황 설명하기</div>' +
      '<a class="call" href="' + tel(hd.tel) + '">📞 ' + esc(hd.tel) + ' 전화</a><div class="addr">' + esc(hd.addr) + ' · <a href="' + mapUrl(hd) + '" target="_blank" rel="noopener">지도</a></div></div>';
    h += '<div class="ebox full"><h4>잘 모르겠으면 병원에 전화</h4>' +
      '평일 9~18시: <b>' + esc(hm.name) + '</b><br>그 외: <b>' + esc(gr.name) + '</b> 응급실' +
      '<div class="script">“연어 보호자인데요. 이러이러한 증상이 있는데, 응급으로 내원 필요할까요? 병원까지 (구리 30분 / 해마루 50분) 정도 걸리는데, 그 정도 소요돼도 강아지가 괜찮을까요? 지금 출발할 테니까 진료 대기 부탁드립니다”</div>' +
      '<div class="tiny" style="opacity:.9">→ 컨디션 괜찮아 보이면 해마루 / 의사가 급하다고 하면 구리 / 가까운 데로 빨리 가라고 하면 해든</div></div>';
    h += '<div class="ebox"><h4>[그냥 응급]</h4>병원에서 빨리 오라고 할 때<a class="call" href="' + tel(gr.tel) + '">📞 구리 더 케어</a><div class="addr">' + esc(gr.tel) + '<br>' + esc(gr.addr) + ' · <a href="' + mapUrl(gr) + '" target="_blank" rel="noopener">지도</a></div></div>';
    h += '<div class="ebox"><h4>[그 외]</h4>평일 낮, 급하지 않을 때<a class="call" href="' + tel(hm.tel) + '">📞 해마루</a><div class="addr">' + esc(hm.tel) + '<br>' + esc(hm.addr) + ' · <a href="' + mapUrl(hm) + '" target="_blank" rel="noopener">지도</a></div></div>';
    h += '<details class="ebox full"><summary>해든 동물의료센터 방문 시 (병력 보여주기)</summary><ol style="margin-top:8px">' +
      '<li>2020년 10월 PSS(문맥단락) 수술 후 완치 판정</li><li>2026년 7월 30일 폐엽절제술 후 완전 절제</li>' +
      '<li>9월부터 팔라디아 / MC로 경구항암 시작했으나 방광염 → 현재는 둘 다 중단</li>' +
      '<li>방광 외벽에 폴립, 담낭 슬러지, 간염, 간 안에 살짝 변형 혹은 종괴 소견 있었음</li></ol>' +
      '<div style="margin-top:6px">★ <b>조에티스 회사 종합 백신 맞고 알레르기 생긴 적 있음</b></div>' +
      '<div class="tiny" style="margin-top:6px;opacity:.85">최근 혈액검사 12/2: ALT 393 · ALP 312 (높음), 알부민·빌리루빈·혈당 정상. 쿠싱약은 11/13부터 중단.</div></details>';
    h += '<details class="ebox full"><summary>강직·발작이 있을 때 체크할 3가지</summary><ol style="margin-top:8px"><li>동영상 촬영 (패턴과 지속 시간 확인을 위해)</li><li>발작이 시작할 것 같은 전조 증상이 있었는지</li><li>발작 이후 의식이 돌아오는 데 걸린 시간</li></ol></details>';
    h += '<details class="ebox full"><summary>병원에 연락할 기준</summary><b style="display:block;margin-top:8px">바로 병원 (밤·휴일이면 24시 병원)</b><ul><li>하루 종일 거의 안 먹음, 또는 캔까지 거부</li><li>토를 반복하거나 피·검은 토</li><li>축 처져서 반응이 둔함, 떨림·경련</li><li>소변을 보려는데 안 나옴</li><li>뒷다리를 끌거나 발등으로 걸음, 허리 만지면 비명</li><li>배가 단단하게 부풀고 아파함</li></ul>' +
      '<b style="display:block;margin-top:8px">병원에 알리기</b><ul><li>하루 ' + C.BASE_KCAL + 'kcal 미만이 이틀 이어짐 (앱이 자동으로 알려 줘요)</li><li>체중 ' + C.WEIGHT_ALERT + 'kg 아래</li></ul></details>';
    h += '</div>';
    $('#emgBox').innerHTML = h;
  }

  /* ================= 기록 탭 ================= */
  function renderLog() {
    var d = state.logDate || today();
    var td = today();
    $('#dLbl').innerHTML = dLabel(d) + '<small>' + (d === td ? '오늘' : d === P.addDays(td, -1) ? '어제' : d.slice(0, 4)) + '</small>';
    $('#dNext').disabled = d >= td;
    $('#logSum').innerHTML = summaryHtml(d, false);
    ensureLogBoxes(); renderLogChecks(d); renderAchievements(d);
    var rs = recsOf(d);
    $('#tl').innerHTML = rs.length ? rs.map(function (r) {
      return '<li><span class="tm">' + esc(r.time || '—') + '</span><div><div class="tx">' + whoBadge(r.who) + esc(r.text) + '</div><div class="chips">' + chipsHtml(r) + '</div></div><button class="del" data-del="' + esc(r.id) + '" aria-label="삭제">✕</button></li>';
    }).join('') : '<li style="display:block"><div class="empty">이 날 기록이 없어요</div></li>';
  }
  function delRecord(id) {
    var r = state.records.find(function (x) { return x.id === id; });
    if (!r) return;
    if (!window.confirm('이 기록을 지울까요?\n\n' + r.time + ' ' + r.text)) return;
    state.records = state.records.filter(function (x) { return x.id !== id; });
    queue = queue.filter(function (q) { return !(q.action === 'add' && q.data.record.id === id); });
    LS.set('yeo_queue', queue);
    dayCache = null; renderAll();
    send('delete', { id: id });
  }

  /* ================= 추이 ================= */
  function daysRange() {
    var idx = dayIndex(), all = Object.keys(idx).sort();
    if (!all.length) return [];
    var end = today(), start = state.range ? P.addDays(end, -(state.range - 1)) : all[0];
    var out = [];
    for (var d = start; d <= end; d = P.addDays(d, 1)) out.push(d);
    return out;
  }
  function svgEl(w, h, inner) { return '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img">' + inner + '</svg>'; }
  function attachTip(box, points) {
    var tip = document.createElement('div'); tip.className = 'tip'; box.appendChild(tip);
    var svg = box.querySelector('svg');
    function show(ev) {
      var rect = svg.getBoundingClientRect(), x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
      var vb = svg.viewBox.baseVal, sx = x * vb.width / rect.width, best = null;
      points.forEach(function (p) { if (!best || Math.abs(p.x - sx) < Math.abs(best.x - sx)) best = p; });
      if (!best) return;
      tip.innerHTML = best.html; tip.style.left = (best.x * rect.width / vb.width) + 'px'; tip.style.top = (best.y * rect.height / vb.height) + 'px'; tip.style.opacity = 1;
      var hl = svg.querySelector('.hl'); if (hl) { hl.setAttribute('x1', best.x); hl.setAttribute('x2', best.x); hl.style.opacity = 1; }
    }
    function hide() { tip.style.opacity = 0; var hl = svg.querySelector('.hl'); if (hl) hl.style.opacity = 0; }
    svg.addEventListener('mousemove', show); svg.addEventListener('touchstart', show, { passive: true }); svg.addEventListener('touchmove', show, { passive: true });
    svg.addEventListener('mouseleave', hide); svg.addEventListener('touchend', function () { setTimeout(hide, 1500); });
  }
  function renderTrend() {
    var days = daysRange(), idx = dayIndex();
    var W = 600, H = 230, L = 34, R = 8, T = 10, B = 26, iw = W - L - R, ih = H - T - B;
    var maxK = Math.max(220, Math.max.apply(null, days.map(function (d) { return idx[d] ? idx[d].total : 0; })) * 1.08);
    var n = days.length || 1, bw = iw / n, y = function (v) { return T + ih - ih * v / maxK; };
    var g = '';
    [0, 50, 100, 150, 200, 250, 300].filter(function (v) { return v <= maxK; }).forEach(function (v) {
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#eee7e1"/><text x="' + (L - 5) + '" y="' + (y(v) + 4) + '" font-size="10" text-anchor="end" fill="#93a0a8">' + v + '</text>';
    });
    var pts = [], avgPts = [];
    days.forEach(function (d, i) {
      var s = idx[d], x = L + bw * i + bw / 2;
      if (s && s.food) {
        var bh = ih * s.total / maxK, w = Math.max(2, bw - 2);
        g += '<path d="M' + (x - w / 2) + ',' + (T + ih) + ' v' + (-Math.max(0, bh - 3)) + ' q0,-3 3,-3 h' + (w - 6) + ' q3,0 3,3 v' + Math.max(0, bh - 3) + ' z" fill="var(--series-1)" opacity="' + (d === today() ? .45 : 1) + '"/>';
      }
      // 7일 평균 (기록 있는 날만)
      var win = [];
      for (var k = 0; k < 7; k++) { var dd = P.addDays(d, -k), ss = idx[dd]; if (ss && ss.food && dd < today()) win.push(ss.total); }
      var avg = win.length >= 3 ? win.reduce(function (a, b) { return a + b; }, 0) / win.length : null;
      if (avg != null) avgPts.push([x, y(avg)]);
      pts.push({ x: x, y: s && s.food ? y(s.total) : y(0), html: '<b>' + dLabel(d) + '</b><br>' + (s && s.food ? '총 ' + r0(s.total) + 'kcal · 처방식 ' + r0(s.presc) : '기록 없음') + (avg != null ? '<br>7일 평균 ' + r0(avg) : '') });
    });
    [[C.BASE_KCAL, '110'], [C.TARGET_KCAL, '170']].forEach(function (b) {
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(b[0]) + '" y2="' + y(b[0]) + '" stroke="#5d6b75" stroke-dasharray="4 4" stroke-width="1.2"/>';
    });
    if (avgPts.length > 1) g += '<polyline points="' + avgPts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" fill="none" stroke="var(--series-2)" stroke-width="2" stroke-linejoin="round"/>';
    var every = Math.ceil(n / 7);
    days.forEach(function (d, i) { if (i % every === 0 || i === n - 1) g += '<text x="' + (L + bw * i + bw / 2) + '" y="' + (H - 8) + '" font-size="10" text-anchor="middle" fill="#93a0a8">' + (+d.slice(5, 7)) + '/' + (+d.slice(8)) + '</text>'; });
    g += '<line class="hl" x1="0" x2="0" y1="' + T + '" y2="' + (T + ih) + '" stroke="#1d2a33" stroke-width="1" opacity="0"/>';
    $('#chK').innerHTML = days.length ? svgEl(W, H, g) : '<div class="empty">기록이 없어요</div>';
    if (days.length) attachTip($('#chK'), pts);

    // 체중
    var wd = days.filter(function (d) { return idx[d] && idx[d].weight; });
    if (wd.length < 2) { var allw = Object.keys(idx).filter(function (d) { return idx[d].weight; }).sort(); wd = allw.slice(-12); }
    var Hw = 180, ihw = Hw - T - B;
    if (!wd.length) { $('#chW').innerHTML = '<div class="empty">체중 기록이 없어요</div>'; }
    else {
      var ws = wd.map(function (d) { return idx[d].weight; }), lo = Math.min(1.65, Math.min.apply(null, ws) - .03), hi = Math.max(2.0, Math.max.apply(null, ws) + .03);
      var yw = function (v) { return T + ihw - ihw * (v - lo) / (hi - lo); };
      var x0 = Date.parse(wd[0]), x1 = Date.parse(wd[wd.length - 1]) || x0 + 1, xs = function (d) { return L + (x1 === x0 ? iw / 2 : iw * (Date.parse(d) - x0) / (x1 - x0)); };
      var gw = '';
      for (var v = Math.ceil(lo * 10) / 10; v <= hi; v = r1(v + .1)) gw += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yw(v) + '" y2="' + yw(v) + '" stroke="#eee7e1"/><text x="' + (L - 5) + '" y="' + (yw(v) + 4) + '" font-size="10" text-anchor="end" fill="#93a0a8">' + v.toFixed(1) + '</text>';
      gw += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yw(C.WEIGHT_ALERT) + '" y2="' + yw(C.WEIGHT_ALERT) + '" stroke="#5d6b75" stroke-dasharray="4 4" stroke-width="1.2"/><text x="' + (W - R) + '" y="' + (yw(C.WEIGHT_ALERT) - 4) + '" font-size="10" text-anchor="end" fill="#5d6b75">' + C.WEIGHT_ALERT + 'kg</text>';
      gw += '<polyline points="' + wd.map(function (d) { return xs(d).toFixed(1) + ',' + yw(idx[d].weight).toFixed(1); }).join(' ') + '" fill="none" stroke="var(--series-2)" stroke-width="2"/>';
      var wpts = wd.map(function (d) {
        gw += '<circle cx="' + xs(d) + '" cy="' + yw(idx[d].weight) + '" r="4" fill="var(--series-2)" stroke="#fff" stroke-width="2"/>';
        return { x: xs(d), y: yw(idx[d].weight), html: '<b>' + dLabel(d) + '</b><br>' + idx[d].weight + 'kg' };
      });
      var ev2 = Math.ceil(wd.length / 6);
      wd.forEach(function (d, i) { if (i % ev2 === 0 || i === wd.length - 1) gw += '<text x="' + xs(d) + '" y="' + (Hw - 8) + '" font-size="10" text-anchor="middle" fill="#93a0a8">' + (+d.slice(5, 7)) + '/' + (+d.slice(8)) + '</text>'; });
      gw += '<line class="hl" x1="0" x2="0" y1="' + T + '" y2="' + (T + ihw) + '" stroke="#1d2a33" stroke-width="1" opacity="0"/>';
      $('#chW').innerHTML = svgEl(W, Hw, gw);
      attachTip($('#chW'), wpts);
    }

    // 표
    var rows = days.slice().reverse().filter(function (d) { return idx[d]; });
    $('#dayTbl').innerHTML = '<tr><th>날짜</th><th>총 kcal</th><th>처방식</th><th>체중</th><th>구토</th><th>실수</th></tr>' + rows.map(function (d) {
      var s = idx[d];
      return '<tr data-day="' + d + '"><td>' + (+d.slice(5, 7)) + '/' + (+d.slice(8)) + ' ' + WD[new Date(d + 'T00:00:00Z').getUTCDay()] + '</td><td class="' + (s.food && s.total < C.BASE_KCAL && d < today() ? 'lowk' : '') + '">' + (s.food ? r0(s.total) : '—') + '</td><td>' + (s.food ? r0(s.presc) : '—') + '</td><td>' + (s.weight || '') + '</td><td>' + (s.vomit || '') + '</td><td>' + (s.mistake || '') + '</td></tr>';
    }).join('');
  }

  /* ================= 모달 / 설정 ================= */
  function openModal(html, after) {
    var m = $('#modal'), s = $('#sheet');
    s.innerHTML = html; m.classList.add('show');
    s.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = closeModal; });
    if (after) after(s);
  }
  function closeModal() { $('#modal').classList.remove('show'); }
  function askPassword(msg) {
    openModal('<h3>가족 비밀번호</h3><p class="muted" style="margin:0">처음 한 번만 입력하면 이 휴대폰에 기억돼요.</p>' + (msg ? '<div class="banner">' + esc(msg) + '</div>' : '') +
      '<div class="field"><label>비밀번호</label><input id="pwIn" type="password" autocomplete="current-password"></div>' +
      '<div class="field"><label>나는</label><div class="who" style="margin:0">' + C.RECORDERS.map(function (w) { return '<button data-pw-who="' + esc(w) + '" class="' + (w === state.who ? 'on' : '') + '">' + esc(w) + '</button>'; }).join('') + '</div></div>' +
      '<button class="btn" id="pwOk" style="width:100%">확인</button>', function (s) {
        s.querySelectorAll('[data-pw-who]').forEach(function (b) { b.onclick = function () { state.who = b.dataset.pwWho; LS.set('yeo_who', state.who); s.querySelectorAll('[data-pw-who]').forEach(function (x) { x.classList.toggle('on', x === b); }); renderWho(); }; });
        $('#pwOk').onclick = function () { state.pw = $('#pwIn').value.trim(); LS.set('yeo_pw', state.pw); closeModal(); load(); };
        $('#pwIn').onkeydown = function (e) { if (e.key === 'Enter') $('#pwOk').click(); };
        setTimeout(function () { $('#pwIn').focus(); }, 50);
      });
  }
  function openSettings() {
    openModal('<h3>설정<button data-close>✕</button></h3>' +
      '<div class="field"><label>기록자 (이 휴대폰)</label><div class="who" style="margin:0">' + C.RECORDERS.map(function (w) { return '<button data-s-who="' + esc(w) + '" class="' + (w === state.who ? 'on' : '') + '">' + esc(w) + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label>저장 위치</label><div>' + (LOCAL ? '⚠️ <b>연습 모드</b> — 이 기기에만 저장돼요. config.js에 Apps Script 주소를 넣으면 가족과 공유돼요.' : '구글 시트 (가족 공유)') + '</div>' +
      '<div class="tiny muted" style="margin-top:4px">기록 ' + state.records.length + '건 · 전송 대기 ' + queue.length + '건' + (state.lastSync ? ' · 마지막 동기화 ' + hhmm(state.lastSync) : '') + '</div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" id="sRe">지금 새로고침</button>' + (LOCAL ? '' : '<button class="btn ghost" id="sPw">비밀번호 다시 입력</button>') + '</div>' +
      '<div class="field" style="margin-top:18px"><label>기존 기록 가져오기 (처음 한 번)</label><input type="file" id="sFile" accept=".json,application/json"><div class="tiny muted" style="margin-top:4px">yeoneo_import.json 파일을 고르면 9/10~12/5 기록이 들어가요. 이미 들어간 기록은 다시 넣지 않아요.</div></div>',
      function (s) {
        s.querySelectorAll('[data-s-who]').forEach(function (b) { b.onclick = function () { state.who = b.dataset.sWho; LS.set('yeo_who', state.who); renderWho(); s.querySelectorAll('[data-s-who]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
        $('#sRe').onclick = function () { closeModal(); load(); };
        if ($('#sPw')) $('#sPw').onclick = function () { askPassword(); };
        $('#sFile').onchange = function (e) { var f = e.target.files[0]; if (f) importFile(f); };
      });
  }
  function importFile(f) {
    var rd = new FileReader();
    rd.onload = function () {
      var data;
      try { data = JSON.parse(rd.result); } catch (e) { toast('파일을 읽을 수 없어요'); return; }
      var recs = (data.records || []).map(function (r) { return Object.assign({}, r, { weight: r.weight || '' }); });
      if (!recs.length) { toast('기록이 없는 파일이에요'); return; }
      var chunks = [];
      for (var i = 0; i < recs.length; i += 200) chunks.push(recs.slice(i, i + 200));
      var added = 0, k = 0;
      toast('가져오는 중… 0/' + recs.length);
      (function next() {
        if (k >= chunks.length) { toast('완료! ' + added + '건 추가'); closeModal(); load(); return; }
        api('import', { records: chunks[k] }).then(function (j) { added += j.added || 0; k++; toast('가져오는 중… ' + Math.min(recs.length, k * 200) + '/' + recs.length); next(); })
          .catch(function (e) { toast('가져오기 실패: ' + (e.code === 'auth' ? '비밀번호 확인' : '연결 확인')); });
      })();
    };
    rd.readAsText(f);
  }

  /* ================= 탭 / 이벤트 ================= */
  function showTab(t) {
    if (t === 'sos') { t = 'today'; setTimeout(function () { $('#emergency').scrollIntoView({ behavior: 'smooth', block: 'start' }); window.scrollBy(0, -130); }, 30); }
    document.querySelectorAll('section.tab').forEach(function (s) { s.classList.toggle('on', s.id === 'tab-' + t); });
    document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
    if (t !== 'today') window.scrollTo(0, 0);
    state.tab = t;
    if (t === 'log') renderLog();
    if (t === 'trend') renderTrend();
  }
  function renderAll() {
    dayCache = null;
    var td = today();
    $('#todayLbl').textContent = dLabel(td);
    $('#todayCard').innerHTML = summaryHtml(td, true);
    renderChecks();
    if (state.tab === 'log') renderLog();
    if (state.tab === 'trend') renderTrend();
  }

  function bind() {
    $('#whoBox').addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (!b) return; state.who = b.dataset.w; LS.set('yeo_who', state.who); renderWho(); });
    $('#quick').addEventListener('click', function (e) { var b = e.target.closest('[data-q]'); if (b) insertQuick(+b.dataset.q); });
    $('#inp').addEventListener('input', function () { autoGrow(); renderPreview(); });
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    $('#inp').addEventListener('keydown', function (e) { if (!touch && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
    $('#btnSend').addEventListener('click', submit);
    $('#preview').addEventListener('click', function (e) { var b = e.target.closest('[data-d]'); if (b) { state.dateOverride = b.dataset.d; renderPreview(); } });
    $('#checks').addEventListener('click', function (e) { var c = e.target.closest('.ck'); if (c) toggleCheck(c.dataset.id, c.dataset.done === '1', c.dataset.date); });
    $('#guides').addEventListener('click', function (e) { var b = e.target.closest('[data-g]'); if (b) openGuide(+b.dataset.g); });
    $('#todayCard').addEventListener('click', function (e) { if (e.target.id === 'goLog') { state.logDate = today(); showTab('log'); } });
    $('#tl').addEventListener('click', function (e) { var b = e.target.closest('[data-del]'); if (b) delRecord(b.dataset.del); });
    $('#dPrev').onclick = function () { state.logDate = P.addDays(state.logDate || today(), -1); renderLog(); };
    $('#dNext').onclick = function () { var n = P.addDays(state.logDate || today(), 1); if (n <= today()) { state.logDate = n; renderLog(); } };
    $('#dToday').onclick = function () { state.logDate = today(); renderLog(); };
    $('#range').addEventListener('click', function (e) { var b = e.target.closest('[data-n]'); if (!b) return; state.range = +b.dataset.n; document.querySelectorAll('#range button').forEach(function (x) { x.classList.toggle('on', x === b); }); renderTrend(); });
    $('#dayTbl').addEventListener('click', function (e) { var tr = e.target.closest('[data-day]'); if (tr) { state.logDate = tr.dataset.day; showTab('log'); } });
    document.querySelector('.tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
    $('#btnSettings').onclick = openSettings;
    $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal' && (LOCAL || state.pw)) closeModal(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { tickClock(); load(true); } });
  }

  function init() {
    var cache = LS.get('yeo_cache', null);
    if (cache) { state.records = cache.records.map(normalize); state.checks = checksFrom(cache.checks); }
    renderWho(); renderQuick(); renderGuides(); renderEmg(); bind();
    tickClock(); setInterval(tickClock, 15000);
    renderAll();
    if (LOCAL) setSync('off', '연습 모드 (이 기기만)');
    load();
    setInterval(function () { if (!document.hidden) load(true); }, 60000);
  }
  init();
})();
