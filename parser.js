/* 연어 기록 — 입력 문장 자동 분류
 * 기존 기록(yeoneo_entries.csv)과 같은 기준으로 음식 g·kcal, 약, 이벤트를 뽑아낸다.
 * 브라우저(window.YeoParser)와 node(module.exports) 양쪽에서 쓴다. */
(function (root) {
  'use strict';

  var BOWL_G = 13; // 1그릇 ≈ 13g

  // 순서 중요: 구체적인 것부터
  var FOODS = [
    { key: 'cheeseball', label: '고구마 치즈볼', re: /고구마\s*치즈\s*볼|치즈\s*볼/, kcal: 1.2, cat: '간식' },
    { key: 'can', label: '헤파틱 캔', re: /헤파틱\s*캔|캔\s*밥|캔/, kcal: 1.37, cat: '처방식' },
    { key: 'id', label: 'i/d 사료', re: /i\s*\/\s*d|\bid\b|아이디|힐스/i, kcal: 3.61, cat: '처방식' },
    { key: 'pa', label: 'P/a', re: /p\s*\/\s*a|\bpa\b|복약\s*도움|복약\s*보조/i, kcal: 0.5, cat: '복약보조' },
    { key: 'aa', label: 'A/a', re: /a\s*\/\s*a|\baa\b/i, kcal: 0.6, cat: '보조식' },
    { key: 'hepatic', label: '헤파틱 사료', re: /헤파틱(\s*사료)?|건사료|사료|밥(?!\s*그릇|통)/, kcal: 4.04, cat: '처방식' },
    { key: 'sweetpotato', label: '고구마', re: /고구마/, kcal: 0.9, cat: '간식' },
    { key: 'cheese', label: '치즈', re: /치즈/, kcal: 3.3, cat: '간식' }
  ];
  var FOOD_BY_KEY = {};
  FOODS.forEach(function (f) { FOOD_BY_KEY[f.key] = f; });

  var MEDS = [
    { name: '간약', re: /간\s*약|간\s*보호제|우루사|실리마린/ },
    { name: '베가', re: /베가/ },
    { name: '안연고', re: /안\s*연고|눈\s*연고/ },
    { name: '안약', re: /안약/ },
    { name: '식욕촉진제', re: /식욕\s*촉진/ },
    { name: '구토억제제', re: /구토\s*억제|세레니아/ },
    { name: '쿠싱약', re: /쿠싱/ },
    { name: '팔라디아', re: /팔라디아/ },
    { name: '항생제', re: /항생제/ }
  ];

  // 그릇 무게 (PPT 2번 슬라이드)
  var BOWLS = [
    { name: '흰 도자기', re: /흰\s*도자기|흰\s*그릇/, g: 310 },
    { name: '플라스틱 밥통', re: /플라스틱(\s*밥통)?/, g: 30 },
    { name: '꽃 도자기', re: /꽃\s*도자기|꽃\s*그릇/, g: 505 },
    { name: '새 밥그릇', re: /새\s*(밥\s*그릇|그릇|도자기)/, g: 200 }
  ];

  var NOT_EATEN = /안\s*먹|거부|못\s*먹|다\s*남김|전부\s*남김|거의\s*(안|남김|다\s*남)|핥기만|핥다가|핥음|싫다/;

  function round1(x) { return Math.round(x * 10) / 10; }
  function num(s) { return parseFloat(String(s).replace(/^\./, '0.')); }

  // ---------- 시간 ----------
  // 반환 {h, m, raw} 또는 null. h는 24 이상(24:30)도 허용.
  function parseTime(text) {
    var m = text.match(/(^|[^\d.])(\d{1,2})\s*:\s*(\d{2})(?!\d)/);
    if (m) {
      var h = +m[2], mi = +m[3];
      if (h <= 29 && mi < 60) return { h: h, m: mi, raw: m[0].replace(/^[^\d]/, '') };
    }
    m = text.match(/(오전|오후|아침|낮|저녁|밤|새벽)?\s*(\d{1,2})\s*시\s*(?:(\d{1,2})\s*분|(반))?/);
    if (m) {
      var hh = +m[2], mm = m[3] ? +m[3] : (m[4] ? 30 : 0), ap = m[1] || '';
      if (hh > 29 || mm > 59) return null;
      if ((ap === '오후' || ap === '저녁' || ap === '밤') && hh < 12) {
        if (!(ap === '밤' && hh <= 4)) hh += 12; // 밤 1시는 01시
      }
      if (ap === '밤' && hh === 12) hh = 24;
      return { h: hh, m: mm, raw: m[0] };
    }
    return null;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // KST 기준 날짜/시각
  function kstParts(date) {
    var d = new Date(date.getTime() + 9 * 3600 * 1000);
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
  }
  function ymd(p) { return p.y + '-' + pad(p.mo) + '-' + pad(p.d); }
  function addDays(dateStr, n) {
    var t = Date.UTC(+dateStr.slice(0, 4), +dateStr.slice(5, 7) - 1, +dateStr.slice(8, 10)) + n * 86400000;
    var d = new Date(t);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  // 하루의 기준: 새벽 5시 전 기록은 전날. 아침에 어젯밤 시간을 적으면 전날. '어제'라고 쓰면 전날.
  function logicalDay(now) {
    var p = kstParts(now);
    return p.h < 5 ? addDays(ymd(p), -1) : ymd(p);
  }

  function assignDateTime(text, now) {
    var p = kstParts(now);
    var today = ymd(p);
    var nowMin = p.h * 60 + p.mi;
    var t = parseTime(text);
    var date, time, auto = false;
    var ed = explicitDate(text, p);
    if (t) {
      time = pad(t.h) + ':' + pad(t.m);
      var tMin = t.h * 60 + t.m;
      if (t.h >= 24) date = p.h >= 12 ? today : addDays(today, -1); // 저녁에 적은 24:50은 오늘 밤, 새벽·오전에 적으면 어젯밤
      else if (t.h < 5) {
        // 새벽 시간: 지금이 새벽~오전이면 '어젯밤에 이어지는 하루'
        date = addDays(today, -1);
        if (t.h < 5) time = pad(t.h) + ':' + pad(t.m);
      } else if (p.h < 5) {
        date = addDays(today, -1); // 지금이 새벽인데 저녁 시간을 적음 → 어제 저녁
      } else if (tMin > nowMin + 30 && p.h < 12) {
        date = addDays(today, -1); // 오전에 어젯밤 시간을 적음
      } else date = today;
    } else {
      auto = true;
      time = pad(p.h) + ':' + pad(p.mi);
      date = p.h < 5 ? addDays(today, -1) : today;
    }
    if (/어제|어젯밤|어제\s*밤|전날/.test(text)) {
      var base = p.h < 5 ? addDays(today, -1) : today;
      date = addDays(base, -1);
      if (p.h < 5 && /어젯밤|어제\s*밤/.test(text)) date = base;
    }
    if (ed) { date = ed; if (auto) { time = ''; auto = false; } }
    return { date: date, time: time, autoTime: auto, explicitDate: !!ed };
  }

  var DATE_RE = /(^|[^\d.\/a-zA-Z])(1[0-2]|0?[1-9])\s*(?:\/|월\s*)(3[01]|[12]\d|0?[1-9])(?:\s*일)?(?![\d.\/a-zA-Z]|\s*(포|그릇|그룻|알|개|스푼|봉|입|캔|g))/;
  function explicitDate(text, p) {
    var m = text.match(DATE_RE);
    if (!m) return null;
    var mo = +m[2], d = +m[3], y = p.y;
    if (mo > p.mo + 6) y -= 1; // 1월에 12월 날짜를 적으면 작년
    return y + '-' + pad(mo) + '-' + pad(d);
  }

  // 정렬용: 05시 전은 24시 이후로
  function sortKey(time) {
    if (!time) return 99999;
    var h = +time.slice(0, 2), m = +time.slice(3, 5);
    if (h < 5) h += 24;
    return h * 60 + m;
  }

  // ---------- 양 ----------
  function amountIn(seg) {
    var pk = seg.match(/(1\s*\/\s*2|반|한|\d*\.?\d+)\s*포/); // P/a 한 포 ≈ 10g
    if (pk && !/\d\s*(g|그램)/i.test(seg)) {
      var v = /1\s*\/\s*2|반/.test(pk[1]) ? 0.5 : pk[1] === '한' ? 1 : num(pk[1]);
      return { g: round1(v * 10) };
    }
    var m = seg.match(/(\d*\.?\d+)\s*(g|그램|그람)(?![a-z])/i);
    if (m) return { g: num(m[1]) };
    m = seg.match(/(\d*\.?\d+)\s*그[릇룻]/);
    if (m) return { g: round1(num(m[1]) * BOWL_G), bowls: true };
    if (/(한|1)\s*그[릇룻]/.test(seg)) return { g: BOWL_G, bowls: true };
    if (/반\s*그[릇룻]/.test(seg)) return { g: round1(BOWL_G / 2), bowls: true };
    m = seg.match(/(한|두세|두|세|네|\d)\s*입/);
    if (m) {
      var k = { '한': 0.65, '1': 0.65, '두': 1.3, '2': 1.3, '두세': 1.6, '세': 2.0, '3': 2.0, '네': 2.6, '4': 2.6 }[m[1]];
      return { g: k || 1.3 };
    }
    return null;
  }

  function findFood(seg) {
    for (var i = 0; i < FOODS.length; i++) if (FOODS[i].re.test(seg)) return FOODS[i];
    return null;
  }

  function mkItem(food, g, note) {
    var it = { food: food.key, label: food.label, cat: food.cat, grams: g == null ? null : round1(g) };
    it.kcal = g == null ? null : round1(g * food.kcal);
    if (note) it.note = note;
    return it;
  }

  // "캔 20 + 고구마 10 섞어서 11 남김" / "… 18 먹음" / "… 60% 먹음"
  var TOTAL_RE = /(=|→|->|중에?서?|그\s*중)\s*(\d*\.?\d+)\s*(g|%)?\s*(정도\s*)?(먹|남)/;
  function parseMix(text) {
    var mixWord = /섞/.test(text), tot = text.match(TOTAL_RE);
    if (!mixWord && !tot) return null;
    var splitAt = mixWord ? text.indexOf('섞') : tot.index;
    var head = text.slice(0, splitAt);
    var lp = head.lastIndexOf('(');
    if (lp >= 0) head = head.slice(lp + 1);
    var parts = [];
    var re = /([가-힣a-zA-Z\/\s]+?)\s*(\d*\.?\d+)\s*(?:g|그램)?/g, m;
    while ((m = re.exec(head))) {
      var f = findFood(m[1]);
      if (f) parts.push({ food: f, g: num(m[2]) });
    }
    if (parts.length < 2) return null;
    var given = parts.reduce(function (s, p) { return s + p.g; }, 0);
    var tail = text.slice(splitAt);
    var eaten = null, mm;
    if ((mm = tail.match(/(\d*\.?\d+)\s*%\s*(먹|정도)/))) eaten = given * num(mm[1]) / 100;
    else if ((mm = tail.match(/(\d*\.?\d+)\s*g?\s*(남|남김|남음|남았)/))) eaten = given - num(mm[1]);
    else if ((mm = tail.match(/(\d*\.?\d+)\s*g?\s*(먹|먹음|먹었)/))) eaten = num(mm[1]);
    else if (/다\s*먹/.test(tail)) eaten = given;
    else if (NOT_EATEN.test(tail)) eaten = 0;
    if (eaten == null) return null;
    eaten = Math.max(0, Math.min(given, eaten));
    return parts.map(function (p) { return mkItem(p.food, eaten * p.g / given, '혼합 ' + given + 'g 중 비율'); });
  }

  // "흰 도자기에 20g 줬고 318g 남았어" → 12g
  // "캔 18g + 고구마 10g 줬는데 새 도자기째 215g 남음" → 그릇 200g 빼고 남은 15g을 비율대로
  function parseGiven(text) {
    var r = text.match(/(\d*\.?\d+)\s*g?\s*(남|남았|남음|남김)/);
    if (!r) return null;
    var bowl = null;
    for (var i = 0; i < BOWLS.length; i++) if (BOWLS[i].re.test(text)) { bowl = BOWLS[i]; break; }
    var giveAt = text.search(/줬|주고|줌|준\s|준$/);
    if (giveAt < 0 && !bowl) return null;
    var cut = giveAt >= 0 ? giveAt : r.index;
    var head = text.slice(0, cut).replace(r[0], ' ').replace(/밥\s*그릇|밥통|흰\s*도자기|꽃\s*도자기|새\s*도자기|플라스틱/g, ' ');
    var parts = [], re = /([가-힣a-zA-Z\/\s]*?)\s*(\d*\.?\d+)\s*(g|그램)?/g, m, lastFood = null;
    while ((m = re.exec(head))) {
      if (!m[2]) break;
      var f = findFood(m[1]) || lastFood;
      lastFood = f;
      parts.push({ food: f, g: num(m[2]) });
    }
    if (!parts.length) return null;
    var dflt = findFood(head) || FOOD_BY_KEY.hepatic;
    parts.forEach(function (p) { if (!p.food) p.food = dflt; });
    var given = parts.reduce(function (s2, p) { return s2 + p.g; }, 0);
    var remain = num(r[1]), left = remain, note = '';
    if (bowl && remain >= bowl.g) { left = remain - bowl.g; note = bowl.name + ' ' + bowl.g + 'g 빼고 계산'; }
    else if (!bowl && remain > given) {
      var best = null;
      BOWLS.forEach(function (b) { var l = remain - b.g; if (l >= 0 && l <= given && (!best || l < best.l)) best = { b: b, l: l }; });
      if (best) { left = best.l; note = best.b.name + ' ' + best.b.g + 'g로 보고 계산'; } else return null;
    }
    left = Math.min(left, given);
    var eaten = Math.max(0, given - left);
    var desc = given + 'g 주고 ' + round1(left) + 'g 남음' + (note ? ' · ' + note : '');
    return parts.map(function (p) { return mkItem(p.food, eaten * p.g / given, desc); });
  }

  function parseFoods(text) {
    var mix = parseMix(text);
    if (mix) return mix;
    var giv = parseGiven(text);
    if (giv) return giv;
    var items = [];
    // 문장 전체가 '안 먹음'이면 (명시적 'Ng 먹음' 없을 때) 모두 0g
    var allNot = NOT_EATEN.test(text) && !/\d\s*g?\s*(먹음|먹었|먹고)/.test(text.replace(/안\s*먹/g, ''));
    var segs = text.split(/\s*\+\s*|,\s*|\s+그리고\s+|(?<!\d)\s*\/\s*(?![dDaA\d])/);
    segs.forEach(function (seg) {
      var s = seg.replace(/밥\s*그릇|밥통|밥그릇/g, '');
      if (/(\d+)\s*알/.test(s) && /베가|약/.test(s) && !/고구마|치즈|사료|캔/.test(s)) return; // 약 조각
      var food = findFood(s);
      if (!food) return;
      // "고구마 15g + 치즈 3g" 처럼 고구마치즈볼이 아닌 별도 표기면 각각
      var am = amountIn(s);
      if (!am) {
        var bare = s.match(new RegExp('(\\d*\\.?\\d+)(?!\\s*(시|분|:|알|%|kg))'));
        if (bare && !/\d\s*:\s*\d/.test(s)) am = { g: num(bare[1]) };
      }
      if (allNot) { items.push(mkItem(food, 0, '안 먹음')); return; }
      if (NOT_EATEN.test(s) && !(am && /먹음|먹었/.test(s) && !/안\s*먹/.test(s))) {
        items.push(mkItem(food, 0, '안 먹음'));
        return;
      }
      if (/조금|약간/.test(s) && !am) { items.push(mkItem(food, null, '조금(양 미기록)')); return; }
      items.push(mkItem(food, am ? am.g : null, am ? null : '양 미기록'));
    });
    // 시간 숫자가 양으로 잡히지 않도록: 시간만 있는 경우 제외 처리는 bare 정규식에서
    return items;
  }

  function parseMeds(text) {
    var out = [];
    var noGive = /안\s*먹임|못\s*먹임|스킵|보류|패스|터져|뱉/;
    MEDS.forEach(function (md) {
      if (md.name === '안약' && /안\s*연고/.test(text) && !/안약/.test(text)) return;
      if (md.name === '구토억제제' && !md.re.test(text)) return;
      if (!md.re.test(text)) return;
      var q = null;
      var m = text.match(new RegExp(md.re.source + '\\s*(\\d*\\.?\\d+)\\s*알?'));
      if (m) q = num(m[m.length - 1]);
      out.push({ name: md.name, qty: q, missed: noGive.test(text) });
    });
    return out;
  }

  function parseEvents(text) {
    var ev = [];
    var t = text;
    var isVomit = /구토(?!\s*억제)|토했|토함|토\s*(조금|약간|함|했|냄새|$)|웩|웱|토\(|\s토$|노란\s*토|하얀\s*토|흰\s*토|노랑색\s*토|피\s*토|검은\s*토/.test(t);
    if (isVomit) ev.push('구토');
    var poopMistake = /(서\s*있다가|걷다가|오다가|실수).*(응가|똥|대변)|(응가|똥|대변).*(실수)|대변\s*실수/.test(t);
    var peeMistake = /(쿠션|러그|침대|이불|방석|매트|소파).{0,6}(쉬|오줌|소변)|(쉬|오줌|소변).{0,4}실수|배뇨\s*실수/.test(t);
    if (poopMistake) ev.push('대변 실수');
    if (peeMistake) ev.push('소변 실수');
    if (/응가|똥|대변|토기동|변(?!화|경|비)/.test(t) && !poopMistake) {
      if (/물렁|말랑|설사|점액|묽/.test(t)) ev.push('응가(물렁)');
      else if (/굿|좋|레전드|괜찮|예쁜|짱/.test(t)) ev.push('응가(좋음)');
      else ev.push('응가');
    } else if (poopMistake) ev.push('응가');
    if (/(^|\s)쉬|소변|오줌/.test(t) && !peeMistake) ev.push('소변');
    if (/산책/.test(t) && !/싫/.test(t)) ev.push('산책');
    if (/치카|양치/.test(t)) ev.push('치카');
    if (/빗질|빗어/.test(t)) ev.push('빗질');
    if (/떨|(^|[^파스])틱|경련|발작|강직/.test(t)) ev.push('떨림/틱');
    if (/기운|힘\s*(이)?\s*(없|빠|부족)|멍|축\s*처|처져/.test(t)) ev.push('기운 저하');
    if (/복명|꾸룩|꾸륵|꼬르륵|꼬록|가스|빵빵/.test(t)) ev.push('배·소화');
    if (/쩝쩝|낼름|거품|침\s*(흘|뱉|모아)/.test(t)) ev.push('메스꺼움 신호');
    if (/절뚝|뒤뚱|다리|비틀|넘어|부딪/.test(t)) ev.push('보행/부상');
    if (/기침/.test(t)) ev.push('기침');
    return ev;
  }

  function parseWeight(text) {
    var m = text.match(/(\d\.\d{1,3})\s*(kg|키로|킬로)/i) || text.match(/(체중|몸무게)\s*(\d\.\d{1,3})/);
    if (!m) return null;
    var w = num(m[2] && /\d/.test(m[2]) ? m[2] : m[1]);
    return w > 0.8 && w < 4 ? w : null;
  }

  function categoryOf(r) {
    if (r.weight) return '체중';
    if (r.items.some(function (i) { return i.cat === '처방식'; })) return '처방식';
    if (r.items.length) return r.items[0].cat;
    if (r.meds.length) return '약';
    if (r.events.some(function (e) { return /실수/.test(e); })) return '실수';
    if (r.events.indexOf('구토') >= 0) return '구토';
    if (r.events.some(function (e) { return /응가|소변/.test(e); })) return '배변';
    if (r.events.length) return r.events[0] === '산책' || r.events[0] === '치카' || r.events[0] === '빗질' ? '케어' : '증상';
    return '메모';
  }

  function parse(text, now) {
    now = now || new Date();
    var clean = String(text || '').trim();
    var dt = assignDateTime(clean, now);
    // 시간 표기는 양 계산에서 빼기
    var body = clean.replace(/(^|[^\d.])(\d{1,2})\s*:\s*(\d{2})(?!\d)/g, '$1 ')
      .replace(/(오전|오후|아침|낮|저녁|밤|새벽)?\s*\d{1,2}\s*시\s*((\d{1,2})\s*분|반)?/g, ' ');
    body = body.replace(DATE_RE, '$1 ');
    var weight = parseWeight(body);
    var bodyNoW = weight ? body.replace(/\d\.\d{1,3}\s*(kg|키로|킬로)?/i, ' ') : body;
    var r = {
      date: dt.date, time: dt.time, autoTime: dt.autoTime, explicitDate: dt.explicitDate, text: clean,
      items: weight ? [] : parseFoods(bodyNoW),
      meds: parseMeds(bodyNoW),
      events: parseEvents(bodyNoW),
      weight: weight
    };
    r.category = categoryOf(r);
    return r;
  }

  var api = {
    parse: parse, parseTime: parseTime, assignDateTime: assignDateTime, logicalDay: logicalDay,
    addDays: addDays, sortKey: sortKey, kstParts: kstParts, FOODS: FOODS, BOWLS: BOWLS, BOWL_G: BOWL_G
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YeoParser = api;
})(this);
