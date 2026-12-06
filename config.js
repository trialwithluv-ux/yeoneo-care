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
    { id: 'feed', title: '밥 주기', emoji: '🥣', media: [
      { src: 'media/IMG_5218.jpeg', caption: '① 냉동실에서 꺼내기 (왼쪽 위부터 차례대로)\n첫 번째 층은 20g, 그 뒤로는 다 18g' },
      { src: 'media/IMG_5219.jpeg', caption: '② 뜨거운 물을 요만큼만 넣고 데굴데굴 고루 묻혀서 20초 데우기\n⚠️ 물이 많으면 절대 안 먹어요! 양 조절 꼭 하기' },
      { src: 'media/IMG_5220.jpeg', caption: '③ 고구마 10g + P/a 한 포 (냉장고 2층 지퍼백 안) 짜서 넣고 10초 더 돌리기' },
      { src: 'media/IMG_5222.jpeg', caption: '④ 잘 식혀서, 펼치지 말고 조금 고봉으로 쌓아서 주기' },
      { src: 'media/IMG_5224.jpeg', caption: '⑤ 밥을 남기면 그릇째 저울에 올려서 이렇게 기록하기 (그릇 무게는 앱이 알아서 빼요)\n예) 캔 18g + 고구마 10g + P/a 10g 줬는데 새 도자기째 210g 남음\n다 먹었으면 → 캔 18g + 고구마 10g + P/a 10g 다 먹음' }
    ], tips: [] },
    { id: 'cheeseball', title: '치즈볼 만들기', emoji: '🧀', media: [
      { src: 'KakaoTalk_20261206_050307642_04.jpg', caption: '베가 부수는 정도' },
      { src: 'KakaoTalk_20261206_050307642_05.jpg', caption: '고구마 15~17g + 치즈 3~4g' },
      { src: 'KakaoTalk_20261206_050307642_06.jpg', caption: '완성본 사이즈 참고' }
    ], tips: ['찐 고구마 15~17g + 아기치즈 3~4g', '베가 1알을 부숴서 가운데 넣고 동그랗게'] },
    { id: 'teeth', title: '치카하기', emoji: '🪥', media: [], tips: [] },
    { id: 'brush', title: '빗질', emoji: '🪮', media: [
      { src: 'KakaoTalk_20261206_050320846.mp4', caption: '' }
    ], tips: [] },
    { id: 'clothes', title: '산책 옷 입히기', emoji: '🧥', media: [
      { src: 'KakaoTalk_20261206_050307642.jpg', caption: '7도 이상: 1번 + 까만 패딩\n3~7도: 2번 + 까만 패딩\n0~3도: 2번 + 노랑 패딩 또는 3번 + 까만 패딩\n-5~0도: 3번 + 노랑 패딩' },
      { src: 'KakaoTalk_20261206_050307642_01.jpg', caption: '다녀와서 입힐 잠옷들' },
      { src: 'KakaoTalk_20261206_050307642_03.jpg', caption: '산책옷 패딩' }
    ], tips: [] },
    { id: 'daily', title: '매일 관리', emoji: '🧴', media: [
      { src: 'IMG_5204.jpeg', caption: '빨간 약: 소독약 — 솜에 묻혀서 눈가 닦기\n흰색 큰 통: 귀 세정제 — 귀가 빨개지고 가려워할 때 솜에 묻혀서 닦아 주기\n안약: 하루 2번 (아침·저녁), 양쪽 한 방울씩\n안연고: 하루 1번, 양쪽\n아래 빗: 1번은 쓰는 빗 / 2번은 쓰지 마세요 / 3번은 얼굴 빗' }
    ], tips: [] }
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
