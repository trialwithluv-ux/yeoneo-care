/* ================================================================
 * 연어 케어 기록 — 설정 파일
 * 여기만 고치면 일정·병원·가이드가 바뀌어요.
 * ================================================================ */
window.YEO_CONFIG = {
  // Apps Script 웹앱 주소 (배포 후 붙여넣기). 비워 두면 이 기기에만 저장되는 '연습 모드'.
SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbzjESnEYWgE__6ERaxHEzy6avEWoKFAB48875sfaSU1IM_FSfCjjM-ub12iIBRG5TL-/exec',
  
  RECORDERS: ['나', '동생', '아빠'],

  TARGET_KCAL: 170, // 하루 목표
  BASE_KCAL: 110,   // 기초 필요량: 이 아래가 이틀 이어지면 병원에 알리기
  WEIGHT_ALERT: 1.75,

  /* ---------- 여행 일정 (세계 시간) ----------
   * from/to 는 UTC 시각. type: stay(머무는 곳) / flight(비행) / train(기차)
   * 항공편 PDF 기준. 귀국편이 바뀌면 마지막 두 줄만 고치면 돼요. */
  TRIP: [
    { from: '2026-12-06T04:10:00Z', to: '2026-12-06T06:20:00Z', type: 'flight', label: '인천 → 베이징', code: 'CA124', tz: 'Asia/Shanghai', arrive: '14:20' },
    { from: '2026-12-06T06:20:00Z', to: '2026-12-07T04:55:00Z', type: 'stay', label: '베이징', flag: '🇨🇳', tz: 'Asia/Shanghai' },
    { from: '2026-12-07T04:55:00Z', to: '2026-12-07T15:00:00Z', type: 'flight', label: '베이징 → 코펜하겐', code: 'CA877', tz: 'Europe/Copenhagen', arrive: '16:00' },
    { from: '2026-12-07T15:00:00Z', to: '2026-12-10T17:10:00Z', type: 'stay', label: '코펜하겐', flag: '🇩🇰', tz: 'Europe/Copenhagen' },
    { from: '2026-12-10T17:10:00Z', to: '2026-12-10T18:45:00Z', type: 'flight', label: '코펜하겐 → 뮌헨', code: 'SK2657', tz: 'Europe/Berlin', arrive: '19:45' },
    { from: '2026-12-10T18:45:00Z', to: '2026-12-13T13:29:00Z', type: 'stay', label: '뮌헨', flag: '🇩🇪', tz: 'Europe/Berlin' },
    { from: '2026-12-13T13:29:00Z', to: '2026-12-13T17:15:00Z', type: 'train', label: '뮌헨 → 스트라스부르', code: 'TGV', tz: 'Europe/Paris', arrive: '18:15' },
    { from: '2026-12-13T17:15:00Z', to: '2026-12-15T05:31:00Z', type: 'stay', label: '스트라스부르', flag: '🇫🇷', tz: 'Europe/Paris' },
    { from: '2026-12-15T05:31:00Z', to: '2026-12-15T07:21:00Z', type: 'train', label: '스트라스부르 → 파리', code: 'TGV', tz: 'Europe/Paris', arrive: '08:21' },
    { from: '2026-12-15T07:21:00Z', to: '2026-12-18T10:30:00Z', type: 'stay', label: '파리', flag: '🇫🇷', tz: 'Europe/Paris' },
    { from: '2026-12-18T10:30:00Z', to: '2026-12-18T20:25:00Z', type: 'flight', label: '파리 → 베이징', code: 'CA876', tz: 'Asia/Shanghai', arrive: '04:25' },
    { from: '2026-12-18T20:25:00Z', to: '2026-12-19T01:55:00Z', type: 'stay', label: '베이징 (경유)', flag: '🇨🇳', tz: 'Asia/Shanghai' },
    { from: '2026-12-19T01:55:00Z', to: '2026-12-19T04:05:00Z', type: 'flight', label: '베이징 → 김포', code: 'CA137', tz: 'Asia/Seoul', arrive: '13:05' }
  ],

  /* ---------- 체크리스트 (PPT 2번 슬라이드 '여행 기간 일정표') ----------
   * key: 이 단어가 들어간 기록이 저장되면 자동으로 체크돼요 (같은 key가 두 번이면 두 번째 기록부터). */
  ROUTINE: {
    '아침': [{ t: '캔밥', key: 'can' }, { t: '안약 넣기', key: '안약' }],
    '점심': [{ t: '산책 (아점)', key: '산책' }, { t: '간약 먹이기', key: '간약' }],
    '저녁': [{ t: '산책', key: '산책' }, { t: '고구마 치즈볼 + 베가', key: '베가' }, { t: '자기 전 안약 + 안연고', key: '안연고' }],
    '오늘 중': []
  },
  // 날짜별 추가/다른 항목
  SCHEDULE_EXTRA: {
    '2026-12-06': { '오늘 중': [{ t: '치카', key: '치카' }] },
    '2026-12-07': { '오늘 중': [{ t: '빗질', key: '빗질' }] },
    '2026-12-08': { '오늘 중': [{ t: '치카', key: '치카' }] },
    '2026-12-09': { '오늘 중': [{ t: '빗질', key: '빗질' }] },
    '2026-12-10': { '오늘 중': [{ t: '치카', key: '치카' }] },
    '2026-12-11': { '오늘 중': [{ t: '빗질', key: '빗질' }, { t: '녹양동물병원 처방약 추가로 받기', key: '' }] },
    '2026-12-12': { '오늘 중': [{ t: '치카', key: '치카' }] },
    '2026-12-13': { '오늘 중': [{ t: '빗질', key: '빗질' }], '저녁': [{ t: '자기 전 간약 먹이기', key: '간약' }] },
    '2026-12-14': { '오늘 중': [{ t: '치카', key: '치카' }] },
    '2026-12-15': { '오늘 중': [{ t: '빗질', key: '빗질' }] },
    '2026-12-16': { '오늘 중': [] }
  },
  SCHEDULE_FROM: '2026-12-06',
  SCHEDULE_TO: '2026-12-16',

  /* ---------- 가이드 (클릭 시 사진 넘겨보기 / 동영상) ----------
   * 사진·영상은 media 폴더에 올리고 파일 이름을 적어 주세요. 예: ['media/feed-1.jpg', 'media/feed.mp4'] */
  GUIDES: [
    { id: 'feed', title: '밥 주기', emoji: '🥣', media: [], tips: ['아침은 헤파틱 캔을 데워서 (물은 조금만)', '먹은 양은 g로 적기 — 그릇째 재면 그릇 이름도 같이', '밥그릇은 높인 것 사용'] },
    { id: 'cheeseball', title: '치즈볼 만들기', emoji: '🧀', media: [], tips: ['찐 고구마 15~20g + 아기치즈 3g', '베가 1알을 가운데 넣고 동그랗게'] },
    { id: 'teeth', title: '치카하기', emoji: '🪥', media: [], tips: [] },
    { id: 'clothes', title: '산책 옷 입히기', emoji: '🧥', media: [], tips: [] }
  ],

  // 그릇 무게 (g) — 입력할 때 자동 계산에 사용 (parser.js에도 같은 값)
  BOWLS: [
    { name: '흰 도자기', g: 310 }, { name: '플라스틱 밥통', g: 30 },
    { name: '꽃 도자기', g: 505 }, { name: '새 밥그릇', g: 200 }
  ],

  /* ---------- 비상 시 대처 매뉴얼 (PPT 1·3번 슬라이드) ---------- */
  LOCAL_VET: { name: '녹양동물병원', hours: '평일 10~18:30 / 토 10~16', tel: '' },
  HOSPITALS: [
    { id: 'haeden', tag: '초응급', name: '24시 해든동물의료센터 의정부점', addr: '경기 의정부시 의정부동 378', tel: '031-951-9499' },
    { id: 'guri', tag: '그냥 응급', name: '구리 더 케어 동물의료센터', addr: '경기 구리시 경춘로 294 1-3층 (수택동, 대신타워)', tel: '031-516-8585' },
    { id: 'haemaru', tag: '그 외', name: '해마루 동물병원 (분당)', addr: '경기 성남시 분당구 서현동 272-5', tel: '031-781-2992' }
  ]
};
