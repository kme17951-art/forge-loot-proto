/* ═══════════════════════════════════════════════════════════════
   도트 스프라이트 — 모든 그래픽은 픽셀 매트릭스에서 직접 생성
   (외부 이미지 0개, imageSmoothingEnabled = false)
   ═══════════════════════════════════════════════════════════════ */
const SPR = {};
const CHAR_SPR = {};

function _cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return c;
}
function _pad(rows, w) {
  return rows.map(r => (r.length < w ? r + '.'.repeat(w - r.length) : r.slice(0, w)));
}
function makeSprite(rows, pal, w) {
  w = w || 16;
  const rr = _pad(rows, w);
  const h = rr.length;
  const c = _cv(w, h), x = c.getContext('2d');
  for (let j = 0; j < h; j++) {
    const row = rr[j];
    for (let i = 0; i < w; i++) {
      const ch = row[i];
      if (ch === '.' || ch === ' ') continue;
      const col = pal[ch];
      if (!col) continue;
      x.fillStyle = col;
      x.fillRect(i, j, 1, 1);
    }
  }
  return c;
}
function flipH(c) {
  const n = _cv(c.width, c.height), x = n.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0);
  return n;
}
function whiteOf(c) {
  const n = _cv(c.width, c.height), x = n.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(c, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  return n;
}
function scaleSprite(c, k) {
  const n = _cv(c.width * k, c.height * k), x = n.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(c, 0, 0, c.width * k, c.height * k);
  return n;
}
function tintSprite(c, col, alpha) {
  const n = _cv(c.width, c.height), x = n.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(c, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  x.globalAlpha = alpha == null ? 1 : alpha;
  x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  return n;
}
function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
function outlineOf(c, col) {
  const n = _cv(c.width + 2, c.height + 2), x = n.getContext('2d');
  const sil = tintSprite(c, col || '#07060c', 1);
  for (const [dx, dy] of [[1, 0], [0, 1], [2, 1], [1, 2], [0, 2], [2, 0], [0, 0], [2, 2]]) x.drawImage(sil, dx, dy);
  x.drawImage(c, 1, 1);
  return n;
}

/* ───────────── 플레이어 캐릭터 4종 (선택/교체 가능) ───────────── */
const CHAR_DEFS = [
  {
    id: 'smith', name: '강철 대장장이 기사',
    desc: '모루 앞치마 + 철 투구 + 붉은 벼슬. 대장간의 주인공.',
    pal: {
      k: '#15111c', H: '#cfd8e6', h: '#8f9db4', f: '#c98f68', F: '#f2c49b', E: '#1c2030',
      P: '#d93b3b', p: '#a8262c', C: '#c23a3a', c: '#8a2528',
      M: '#5d6f90', m: '#3f4d68', B: '#7b4a2c', b: '#5a3320', l: '#a3673c',
      G: '#f2c14e', O: '#3a2a24'
    },
    style: { cape: null, horns: null, hood: false, backpack: false, eyeGlow: null, plume: true },
    trait: { name: '달인의 모루', desc: '합성 대성공 확률 +10% · 공격 넉백·범위 +15%' },
    asc: {
      passive: { name: '대장군의 위엄', desc: '공격력 +15% · 합성 대성공 확률 +10% 추가' },
      cond: { text: '모루에서 합성 2회 성공', hint: '모루 앞에서 두 번 두드려라' },
      name: '신화 대장군',
      desc: '모루의 불꽃을 이긴 자. 황금 투구와 진홍 갑주, 대장군의 뿔이 솟는다.',
      pal: { H: '#ffd35a', h: '#b8862c', P: '#ffdd66', p: '#c2902a', M: '#b23a2a', m: '#7a2220', B: '#5a3a20', l: '#c08a44', G: '#fff0a0', C: '#d93b3b', c: '#8a2528', E: '#2a0f10' },
      style: { cape: '#d93b3b', horns: '#ffe27a', hood: false, backpack: false, eyeGlow: '#ffec9a', plume: true },
      aura: '#ffc63f'
    }
  },
  {
    id: 'wanderer', name: '붉은 망토 방랑 검사',
    desc: '펄럭이는 붉은 망토 + 짙은 후드 + 가죽 조끼. 한손검의 달인.',
    pal: {
      k: '#15111c', H: '#6f2a2a', h: '#4a1b1e', f: '#c98f68', F: '#f2c49b', E: '#1c2030',
      P: '#8c3131', p: '#5c1f22', C: '#d33b3b', c: '#992626',
      M: '#3a3348', m: '#262033', B: '#6b4326', b: '#49301d', l: '#8a5a34',
      G: '#d9a441', O: '#2c2020'
    },
    style: { cape: '#d33b3b', horns: null, hood: true, backpack: false, eyeGlow: null, plume: false },
    trait: { name: '질풍 베기', desc: '이동속도·공격속도 +20% · 대시 재사용 대기시간 -30%' },
    asc: {
      passive: { name: '섬광', desc: '치명타 +10% · 공격속도 +15% 추가' },
      cond: { text: '보스전 무피격 클리어', hint: '단 한 대도 맞지 않고 보스를 베어라' },
      name: '섬광의 검성',
      desc: '한 대도 맞지 않고 보스를 베어낸 검. 망토가 섬광처럼 타오른다.',
      pal: { H: '#4a1a1e', h: '#2c0f12', P: '#ff4a4a', p: '#c22a2a', M: '#2b2a44', m: '#18182e', C: '#ff6a5a', c: '#c23030', G: '#ffe27a', E: '#fff7c0', O: '#1c1418' },
      style: { cape: '#ff6a5a', horns: null, hood: true, backpack: false, eyeGlow: '#fff7c0', plume: false },
      aura: '#ff7a6a'
    }
  },
  {
    id: 'paladin', name: '황금 성기사',
    desc: '황금 뿔 투구 + 묵직한 대검 + 흰 망토. 정면 돌파형.',
    pal: {
      k: '#17121c', H: '#f2c14e', h: '#b0812c', f: '#c98f68', F: '#f2c49b', E: '#2a2030',
      P: '#f4f0e2', p: '#c8c2b0', C: '#e9e2cf', c: '#b6ad97',
      M: '#e4dfd0', m: '#a9a390', B: '#8a6428', b: '#5e4319', l: '#c09040',
      G: '#ffe07a', O: '#3a2c22'
    },
    style: { cape: '#e9e2cf', horns: '#ffe27a', hood: false, backpack: false, eyeGlow: null, plume: false },
    trait: { name: '황금의 가호', desc: '최대 체력 +30% · 피격 시 30% 확률로 성스러운 반격 충격파' },
    asc: {
      passive: { name: '성역의 심판', desc: '받는 피해 -15% · 2.5초마다 주변 적에게 성광 피해' },
      cond: { text: '전설(금색) 이상 무기 장착 후 보스 격파', hint: '전설의 빛을 두르고 보스를 심판하라' },
      name: '성역의 심판관',
      desc: '전설의 검을 들고 보스를 심판한 성기사. 온몸이 성광으로 빛난다.',
      pal: { H: '#fff0b0', h: '#d9a441', P: '#ffffff', p: '#d9d2be', M: '#ffffff', m: '#cfc9b6', C: '#fff8e0', c: '#d9cfa8', G: '#fff7c0', B: '#b08a34', b: '#7a5c20', l: '#ffe08a' },
      style: { cape: '#fff8e0', horns: '#fff7c0', hood: false, backpack: false, eyeGlow: '#fff7c0', plume: false },
      aura: '#fff2a0', halo: true
    }
  },
  {
    id: 'hunter', name: '어둠의 파밍 헌터',
    desc: '어두운 코트 + 빛나는 눈 + 배낭. 쌍수 단검의 잠행자.',
    pal: {
      k: '#0c0d16', H: '#2b2f4a', h: '#1a1c30', f: '#9c8a96', F: '#d8d0d8', E: '#8ff7ff',
      P: '#3f4568', p: '#262a45', C: '#23263d', c: '#15172a',
      M: '#313552', m: '#1e2038', B: '#4a3a3a', b: '#2f2424', l: '#6a5555',
      G: '#5fd0e0', O: '#141522'
    },
    style: { cape: null, horns: null, hood: true, backpack: '#7a5a34', eyeGlow: '#8ff7ff', plume: false },
    trait: { name: '보물 사냥꾼', desc: '희귀 이상 드롭률 +25% · 상점 판매 골드 +15%' },
    asc: {
      passive: { name: '심연의 약탈자', desc: '이동속도 +10% · 자석 반경 2배 · 골드 획득 +20%' },
      cond: { text: '한 원정에서 보물상자 2개 열기', hint: '보물상자를 연달아 터뜨려라' },
      name: '심연의 약탈자',
      desc: '상자를 연달아 털어낸 자. 코트가 심연 보랏빛으로 물들고 눈이 타오른다.',
      pal: { H: '#3b2a6e', h: '#241a4a', P: '#5a3f9e', p: '#38246a', E: '#e0a0ff', M: '#3a2a5e', m: '#211838', C: '#2a1f4a', c: '#150f2a', G: '#d38bff', B: '#3a2a4a', b: '#241a30', l: '#6a4a9a', O: '#0e0b1c' },
      style: { cape: null, horns: null, hood: true, backpack: '#5a3a8a', eyeGlow: '#e0a0ff', plume: false },
      aura: '#b26bf0'
    }
  }
];

/* 공통 16×16 본체 매트릭스 (실루엣) */
const CHAR_ROWS = {
  down: [
    '................',
    '.....kkkkkk.....',
    '....kPPPPPPk....',
    '...kHPPPPPpHk...',
    '..kHHHHHHHHHHk..',
    '..kHhHHHHHHhHk..',
    '..kHFFEFFEFFHk..',
    '..kHFFFFFFFFHk..',
    '...kHHffffHHk...',
    '..kMMHHHHHHMMk..',
    '..kMMBllllBMMk..',
    '..kMFBllllBFMk..',
    '...kBbGGGGbBk...',
    '....kBbllbbk....',
    '.....kMkkMk.....',
    '....kOOkOOk.....'
  ],
  downW: ['....kMk..kMk....', '...kOOk..kOOk...'],
  up: [
    '................',
    '.....kkkkkk.....',
    '....kPPPPPPk....',
    '...kPPPPPPPPk...',
    '..kHHHHHHHHHHk..',
    '..kHhHHHHHHhHk..',
    '..kHHHHhhHHHHk..',
    '..kHHHHHHHHHHk..',
    '...kHhhhhhhHk...',
    '..kMMCCCCCCMMk..',
    '..kMMcCCCCccMk..',
    '..kMCcCCCCcCMk..',
    '...kCcGGGGcCk...',
    '....kCcCCcCk....',
    '.....kMkkMk.....',
    '....kOOkOOk.....'
  ],
  upW: ['....kMk..kMk....', '...kOOk..kOOk...'],
  side: [
    '................',
    '.....kkkkkk.....',
    '....kPPHHHHk....',
    '...kPPHHHHHHk...',
    '..kPPHHHHHHHHk..',
    '..kPHhHHHHHHHk..',
    '..kPHFFEFFHHHk..',
    '..kPHFFFFFFHHk..',
    '...kHFFffffHk...',
    '...kMMHHHHMMk...',
    '...kMMBllllBk...',
    '...kMFBllllBk...',
    '...kBbGGGGbBk...',
    '....kBbllbbk....',
    '.....kMkMk......',
    '.....kOOOk......'
  ],
  sideW: ['....kMk.kMk.....', '....kOOk.kOOk...']
};

/* 스타일 오버레이(뿔, 후드끝, 배낭)를 캔버스에 추가로 그림 */
function applyCharStyle(c, dir, style, pal) {
  const x = c.getContext('2d');
  if (style.hood) {
    // 후드 뾰족한 끝
    if (dir === 'down') { px(x, 6, 1, 4, 1, pal.H); px(x, 7, 0, 2, 1, pal.h); }
    if (dir === 'up') { px(x, 6, 1, 4, 1, pal.H); px(x, 7, 0, 2, 1, pal.h); }
    if (dir === 'side') { px(x, 10, 1, 4, 1, pal.H); px(x, 12, 0, 2, 1, pal.h); px(x, 13, 2, 1, 1, pal.h); }
  }
  if (style.horns) {
    const col = style.horns;
    if (dir === 'down') {
      px(x, 1, 3, 2, 1, col); px(x, 0, 1, 1, 2, col); px(x, 13, 3, 2, 1, col); px(x, 15, 1, 1, 2, col);
    } else if (dir === 'up') {
      px(x, 1, 3, 2, 1, col); px(x, 0, 1, 1, 2, col); px(x, 13, 3, 2, 1, col); px(x, 15, 1, 1, 2, col);
    } else {
      px(x, 2, 2, 1, 2, col); px(x, 1, 1, 1, 1, col); px(x, 3, 3, 1, 1, col);
    }
  }
  if (style.backpack) {
    if (dir === 'up') { px(x, 4, 9, 8, 5, style.backpack); px(x, 5, 9, 6, 1, '#a67a48'); px(x, 6, 11, 4, 1, '#4a3320'); px(x, 4, 13, 8, 1, '#4a3320'); }
    if (dir === 'side') { px(x, 10, 9, 4, 5, style.backpack); px(x, 11, 9, 2, 1, '#a67a48'); px(x, 11, 12, 2, 1, '#4a3320'); }
  }
  if (style.plume && dir === 'side') { // 뒤로 살짝 날리는 벼슬
    px(x, 8, 2, 2, 1, pal.p); px(x, 9, 3, 1, 1, pal.p);
  }
  return c;
}

function buildCharSprites(def) {
  const out = { down: [], up: [], side: [] };
  for (const dir of ['down', 'up', 'side']) {
    const rows0 = CHAR_ROWS[dir].slice();
    const rowsW = rows0.slice();
    rowsW[14] = CHAR_ROWS[dir + 'W'][0];
    rowsW[15] = CHAR_ROWS[dir + 'W'][1];
    for (const rows of [rows0, rowsW]) {
      const c = makeSprite(rows, def.pal, 16);
      applyCharStyle(c, dir, def.style, def.pal);
      out[dir].push(c);
    }
  }
  out.downR = out.down.map(flipH);
  out.sideR = out.side.map(flipH);
  out.white = { down: out.down.map(whiteOf), side: out.side.map(whiteOf), up: out.up.map(whiteOf) };
  return out;
}
function buildAscCharSprites(def) {
  const merged = { pal: Object.assign({}, def.pal, def.asc.pal), style: Object.assign({}, def.style, def.asc.style) };
  return buildCharSprites(merged);
}
CHAR_DEFS.forEach(def => {
  CHAR_SPR[def.id] = buildCharSprites(def);
  CHAR_SPR[def.id + '_asc'] = buildAscCharSprites(def);
});

/* ───────────── 무기 도트 (16×16, 위쪽이 칼끝 / 회전해서 사용) ───────────── */
const WEAPON_ROWS = {
  dagger: [
    '................',
    '.......1........',
    '......121.......',
    '......121.......',
    '......121.......',
    '......121.......',
    '......121.......',
    '.....3443.......',
    '......55........',
    '......55........',
    '......66........',
    '................',
    '................',
    '................',
    '................',
    '................'
  ],
  sword: [
    '.......1........',
    '......121.......',
    '......121.......',
    '......121.......',
    '......121.......',
    '......121.......',
    '......121.......',
    '......121.......',
    '......121.......',
    '....334433......',
    '......55........',
    '......55........',
    '......55........',
    '.....6556.......',
    '......66........',
    '................'
  ],
  great: [
    '.....1111.......',
    '....122221......',
    '....122321......',
    '....122221......',
    '....122321......',
    '....122221......',
    '....122321......',
    '....122221......',
    '....122321......',
    '...33444433.....',
    '.....4554.......',
    '......55........',
    '......55........',
    '......55........',
    '.....6556.......',
    '......66........'
  ],
  axe: [
    '................',
    '....1111........',
    '...122221.......',
    '..12222221......',
    '..12222221......',
    '..12222221......',
    '...1222211......',
    '....1221........',
    '.....551........',
    '.....55.........',
    '.....55.........',
    '.....55.........',
    '.....55.........',
    '....6556........',
    '.....66.........',
    '................'
  ],
  spear: [
    '.......1........',
    '......121.......',
    '.....12221......',
    '.....12221......',
    '......121.......',
    '.......5........',
    '.......5........',
    '.......5........',
    '.......5........',
    '.......5........',
    '.......5........',
    '.......5........',
    '.......5........',
    '.......5........',
    '......6556......',
    '.......66.......'
  ],
  hammer: [
    '..1111111.......',
    '.122222221......',
    '.122222221......',
    '.123222321......',
    '..1111111.......',
    '.....55.........',
    '.....55.........',
    '.....55.........',
    '.....55.........',
    '.....55.........',
    '.....55.........',
    '.....55.........',
    '.....55.........',
    '....6556........',
    '.....66.........',
    '................'
  ]
};
function hexMix(hex, to, t) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return '#' + [r, g, bl].map(v => v.toString(16).padStart(2, '0')).join('');
}
function lighten(hex, t) { return hexMix(hex, '#ffffff', t); }
function darken(hex, t) { return hexMix(hex, '#0a0810', t); }

const RAR_COLS = ['#c3c9d6', '#5fd36a', '#4f9dff', '#b26bf0', '#ffc63f', '#ff6a3d'];
function weaponSprite(type, rarity, awaken) {
  let col = RAR_COLS[rarity];
  if (awaken && rarity >= 3) col = lighten(col, 0.12);
  const pal = {
    '1': lighten(col, 0.62), '2': col, '3': darken(col, 0.38),
    '4': rarity >= 4 ? '#ffe27a' : '#e0b04a', '5': '#6b4326', '6': rarity >= 3 ? lighten(col, 0.35) : '#c9a15a'
  };
  return makeSprite(WEAPON_ROWS[type], pal, 16);
}
const WEAPON_SPR = {}; // key `${type}_${rarity}_${awaken?1:0}`
function getWeaponSprite(type, rarity, awaken) {
  const key = type + '_' + rarity + '_' + (awaken ? 1 : 0);
  if (!WEAPON_SPR[key]) WEAPON_SPR[key] = weaponSprite(type, rarity, awaken);
  return WEAPON_SPR[key];
}

/* ───────────── 몬스터 ───────────── */
const SLIME_PAL = { k: '#12201a', a: '#5cc95c', A: '#2f8a3d', h: '#b9f08a', q: '#1e5a2c', w: '#f4ffe8' };
const SLIME_ROWS = [
  '................',
  '................',
  '......kkkk......',
  '....kkkaaakk....',
  '...kaaahhaaak...',
  '..kaaaahhaaaak..',
  '..kaahhaaaaaak..',
  '..kaahaaaaaaak..',
  '..kaaaaaaaaaak..',
  '..kaakkaaakkaak.',
  '..kaaaaaaaaaak..',
  '..kaaaakkkkaaak.',
  '..kaaaaaaaaaak..',
  '...kkkaaaakkk...',
  '....kkkkkkkk....',
  '................'
];
SPR.slime = makeSprite(SLIME_ROWS, SLIME_PAL, 16);

const GOBLIN_PAL = { k: '#14201a', j: '#7fbf4d', J: '#4d7f2c', y: '#ffe14a', v: '#8a5a34', b: '#5a3320', w: '#f4f4e8' };
const GOBLIN_ROWS = [
  '................',
  '................',
  '....kkkkkkkk....',
  '...kjjjjjjjjk...',
  '..kkjjjjjjjjkk..',
  '..kjjjyjjyjjjk..',
  '..kJjjjjjjjjjk..',
  '...kjjjkkjjjk...',
  '....kJjjjjk.....',
  '..kkjjjjjjjjkk..',
  '..kJjjjjjjjJjk..',
  '..kJjjvvbbjJjk..',
  '...kjjvvbbjjk...',
  '...kkjjjjjjkk...',
  '...kJjk..kJjk...',
  '...kbbk..kbbk...'
];
SPR.goblin = makeSprite(GOBLIN_ROWS, GOBLIN_PAL, 16);

const SKEL_PAL = { k: '#141220', n: '#e8e2cf', N: '#a39c85', d: '#6b7488', D: '#454c5e', r: '#e0453a' };
const SKEL_ROWS = [
  '................',
  '....kkkkkkkk....',
  '...kddddddddk...',
  '..kddddddddddk..',
  '..kddDDDDDDddk..',
  '..knnnnnnnnnnk..',
  '..knkknnnnkknk..',
  '..knnnnnnnnnnk..',
  '..knnnnkknnnnk..',
  '...kknnnnnnkk...',
  '..kddnnnnnnddk..',
  '..kNknnnnnnkNk..',
  '...kNnnnnnnNk...',
  '...kNNkkkkNNk...',
  '....kNNkkNNk....',
  '....kNNkkNNk....'
];
SPR.skeleton = makeSprite(SKEL_ROWS, SKEL_PAL, 16);

const IMP_PAL = { k: '#1c1014', r: '#e8543a', R: '#a63222', y: '#ffd35a', Y: '#ff9a2a', w: '#fff3c4' };
const IMP_ROWS = [
  '................',
  '.......k........',
  '......kyk.......',
  '.....kyYyk......',
  '....kkrrrkk.....',
  '...krrrrrrrk....',
  '...krwkrrkwk....',
  '...krrrrrrrk....',
  '....krkkkrk.....',
  '..kkRrrrrrRkk...',
  '..kRkrrrrrkRk...',
  '...kkrrrrrkk....',
  '....krrrrrk.....',
  '....kRrkrRk.....',
  '...kkRk.kRkk....',
  '....kk...kk.....'
];
SPR.imp = makeSprite(IMP_ROWS, IMP_PAL, 16);

/* ───────────── 픽업 아이템 (8×8) ───────────── */
SPR.coin = makeSprite([
  '..1111..',
  '.122221.',
  '12232221',
  '12232221',
  '12222221',
  '.122221.',
  '..1111..',
  '........'
], { '1': '#a86a12', '2': '#ffd34d', '3': '#fff3b0' }, 8);
SPR.stone = makeSprite([
  '...11...',
  '..1221..',
  '.122221.',
  '12232221',
  '12222221',
  '.122221.',
  '..1221..',
  '...11...'
], { '1': '#2b4a8a', '2': '#4fb7ff', '3': '#d6f4ff' }, 8);
SPR.stone['2'] = null;
SPR.heart = makeSprite([
  '.11..11.',
  '12211221',
  '12222221',
  '12222221',
  '.122221.',
  '..1221..',
  '...11...',
  '........'
], { '1': '#6a1418', '2': '#e8434a' }, 8);
SPR.heartShine = makeSprite([
  '.11..11.',
  '12311221',
  '12322221',
  '12222221',
  '.122221.',
  '..1221..',
  '...11...',
  '........'
], { '1': '#6a1418', '2': '#e8434a', '3': '#ffb0b0' }, 8);
SPR.shard = makeSprite([
  '...1....',
  '..121...',
  '.12221..',
  '.122221.',
  '..1221..',
  '...21...',
  '..12....',
  '........'
], { '1': '#8a2bd0', '2': '#d38bff' }, 8);

/* ───────────── 소품 ───────────── */
SPR.chest = makeSprite([
  '................',
  '................',
  '..kkkkkkkkkkkk..',
  '.kWWWWWWWWWWWWk.',
  '.kwggggggggggwk.',
  '.kwwwwwwwwwwwwk.',
  '.kkkkkkkkkkkkkk.',
  '.kwggggggggggwk.',
  '.kwwwwwwwwwwwwk.',
  '.kwwwwggggwwwwk.',
  '.kwwwwgGGgwwwwk.',
  '.kwwwwwwwwwwwwk.',
  '.kwwwwwwwwwwwwk.',
  '.kkkkkkkkkkkkkk.',
  '................',
  '................'
], { k: '#22160e', w: '#8a5a2c', W: '#b07a3c', d: '#5a3b1c', g: '#e8b64c', G: '#a6782a' }, 16);
SPR.chestOpen = makeSprite([
  '................',
  '.kkkkkkkkkkkkkk.',
  '.kWWWWWWWWWWWWk.',
  '.kwggggggggggwk.',
  '.kwwwwwwwwwwwwk.',
  '.kkkkkkkkkkkkkk.',
  '.kddddddddddddk.',
  '.kdgygddddddydk.',
  '.kddddddddddddk.',
  '.kwggggggggggwk.',
  '.kwwwwwwwwwwwwk.',
  '.kwggggggggggwk.',
  '.kwggggggggggwk.',
  '.kkkkkkkkkkkkkk.',
  '................',
  '................'
], { k: '#22160e', w: '#8a5a2c', W: '#b07a3c', d: '#2a1a10', g: '#e8b64c', G: '#a6782a', y: '#ffe27a' }, 16);
SPR.anvil = makeSprite([
  '................',
  '................',
  '..kkkkkkkkkkkk..',
  '..kIIIIIIIIIIk..',
  '..kkiiiiiiiikk..',
  '...kiiiiiiiik...',
  '....kiiiiik.....',
  '.....kiiik......',
  '....kkiiikk.....',
  '...kWWWWWWk.....',
  '...kwWWWWwk.....',
  '...kwWWWWwk.....',
  '...kwWWWWwk.....',
  '...kkkkkkkk.....',
  '................',
  '................'
], { k: '#15111c', i: '#4a4f63', I: '#8b93ad', w: '#7a4a2b', W: '#a06a3c' }, 16);
SPR.torch = makeSprite([
  '................',
  '................',
  '.....kkkkkk.....',
  '.....kiiiiik....',
  '....kiiIiiiik...',
  '....kkkkkkkkk...',
  '......kwwwk.....',
  '......kwwwk.....',
  '......kkkkk.....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................'
], { k: '#15111c', i: '#4a4f63', I: '#8b93ad', w: '#7a4a2b' }, 16);
SPR.pillar = makeSprite([
  '.kkkkkkkkkkkkkk.',
  '.kIIIIIIIIIIIIk.',
  '.kiiiiiiiiiiiik.',
  '.kkkkkkkkkkkkkk.',
  '.kIDddddddddDIk.',
  '.kIddddddddddIk.',
  '.kIddidddddiDIk.',
  '.kIddddddddddIk.',
  '.kIddddddddddIk.',
  '.kIddddddddddIk.',
  '.kIddidddddiDIk.',
  '.kIddddddddddIk.',
  '.kkkkkkkkkkkkkk.',
  '.kiiiiiiiiiiiik.',
  '.kIIIIIIIIIIIIk.',
  '.kkkkkkkkkkkkkk.'
], { k: '#15111c', i: '#39404f', I: '#6a7488', d: '#2c303c', D: '#454c5e' }, 16);
SPR.brazier = makeSprite([
  '................',
  '................',
  '................',
  '.....kkkkkk.....',
  '....kIIIIIIk....',
  '....kiiiiiik....',
  '.....kkkkkk.....',
  '......kiik......',
  '......kiik......',
  '.....kkiikk.....',
  '....kkiiiiik....',
  '....kiiiiiik....',
  '....kkkkkkkk....',
  '................',
  '................',
  '................'
], { k: '#15111c', i: '#4a4f63', I: '#8b93ad' }, 16);
SPR.sign = makeSprite([
  '................',
  '..kkkkkkkkkkkk..',
  '..kWWWWWWWWWWk..',
  '..kwddwwddwwdk..',
  '..kWWWWWWWWWWk..',
  '..kwdddddddwdk..',
  '..kWWWWWWWWWWk..',
  '..kwddwwddwwdk..',
  '..kkkkkkkkkkkk..',
  '......kwwk......',
  '......kwwk......',
  '......kwwk......',
  '......kkkk......',
  '................',
  '................',
  '................'
], { k: '#22160e', w: '#8a5a2c', W: '#b07a3c', d: '#4a2c14' }, 16);

/* ───────────── 불꽃 프레임 (절차 생성 8×10, 3프레임) ───────────── */
function makeFlames(colOuter, colMid, colCore) {
  const frames = [];
  for (let f = 0; f < 3; f++) {
    const c = _cv(8, 10), x = c.getContext('2d');
    const sway = [0, 1, -1][f];
    for (let y = 0; y < 10; y++) {
      // 위로 갈수록 좁아지는 물방울
      const t = y / 9;
      const half = Math.max(0.6, 3.2 * Math.sin(Math.min(1, t * 1.25 + 0.1) * Math.PI) + 0.4);
      const cx = 3.5 + sway * (1 - t) * 1.1 + Math.sin((y + f * 2) * 1.1) * 0.45;
      for (let i = 0; i < 8; i++) {
        const d = Math.abs(i - cx);
        if (d <= half) {
          let col = colOuter;
          if (d <= half * 0.62 && y > 2 && y < 9) col = colMid;
          if (d <= half * 0.3 && y > 4 && y < 9) col = colCore;
          x.fillStyle = col; x.fillRect(i, y, 1, 1);
        }
      }
    }
    frames.push(c);
  }
  return frames;
}
SPR.flameTorch = makeFlames('#ff7a1a', '#ffb23a', '#fff2a0');
SPR.flameBlue = makeFlames('#2a6aff', '#4fb7ff', '#d6f4ff');
SPR.flameLava = makeFlames('#e83a1a', '#ff7a2a', '#ffe27a');

/* ───────────── 보스 도트 (32×32, 조합 생성) ───────────── */
function buildKingSlime() {
  const c = _cv(32, 32), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(scaleSprite(SPR.slime, 2), 0, 2);
  // 왕관 (금색 + 빨간 보석)
  const g = '#ffd34d', G = '#b8862c', L = '#fff3b0', red = '#e8434a';
  px(x, 9, 9, 14, 5, G); px(x, 9, 8, 14, 4, g); px(x, 10, 8, 12, 1, L);
  // 뿔 3개
  px(x, 9, 4, 2, 4, g); px(x, 10, 3, 2, 1, L); px(x, 9, 3, 1, 2, G);
  px(x, 15, 2, 2, 6, g); px(x, 15, 1, 2, 1, L); px(x, 14, 2, 1, 3, G); px(x, 17, 2, 1, 3, G);
  px(x, 21, 4, 2, 4, g); px(x, 20, 3, 2, 1, L); px(x, 22, 3, 1, 2, G);
  // 보석
  px(x, 13, 10, 3, 2, red); px(x, 16, 9, 2, 1, L);
  px(x, 17, 10, 3, 2, red); px(x, 20, 10, 2, 2, '#5fd36a');
  px(x, 10, 11, 2, 1, '#5fd36a');
  // 왕관 테두리
  px(x, 13, 13, 3, 1, G); px(x, 23, 12, 1, 2, G);
  // 큰 눈(흰 하이라이트)
  px(x, 8, 18, 2, 2, '#eafff0'); px(x, 23, 18, 2, 2, '#eafff0');
  // 이빨
  px(x, 14, 25, 2, 2, '#ffffff'); px(x, 18, 25, 2, 2, '#ffffff');
  return c;
}
function buildSkelCap() {
  const c = _cv(32, 32), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  // 붉은 망토 (뒤)
  px(x, 4, 12, 24, 18, '#7a1f22');
  px(x, 2, 16, 3, 14, '#5c1618'); px(x, 27, 16, 3, 14, '#5c1618');
  px(x, 3, 18, 2, 12, '#a52a2c'); px(x, 27, 18, 2, 12, '#a52a2c');
  // 본체 2배
  x.drawImage(scaleSprite(SPR.skeleton, 2), 0, 0);
  // 뿔 달린 철 투구
  const d = '#3c4358', D = '#232838', L = '#76809a', gold = '#e0b04a';
  px(x, 8, 2, 16, 3, d); px(x, 8, 2, 16, 1, L); px(x, 9, 5, 14, 2, D);
  // 뿔
  px(x, 4, 2, 4, 2, gold); px(x, 2, 0, 2, 4, gold); px(x, 24, 2, 4, 2, gold); px(x, 28, 0, 2, 4, gold);
  // 눈 불꽃
  px(x, 11, 13, 3, 2, '#8ff7ff'); px(x, 18, 13, 3, 2, '#8ff7ff'); px(x, 12, 12, 1, 1, '#ffffff'); px(x, 19, 12, 1, 1, '#ffffff');
  // 흉갑
  px(x, 10, 21, 12, 6, d); px(x, 11, 21, 10, 1, L); px(x, 15, 23, 2, 3, gold);
  // 대검 (손에 든 큰 검)
  px(x, 27, 4, 3, 17, '#dfe6f2'); px(x, 26, 4, 1, 15, '#98a4ba'); px(x, 30, 6, 1, 13, '#98a4ba');
  px(x, 24, 21, 9, 2, gold); px(x, 27, 23, 3, 7, '#6b4326'); px(x, 26, 29, 5, 2, gold);
  return c;
}
function buildLavaLord() {
  const c = _cv(32, 32), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  // 랜덤 없는 결정적 패턴
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) / 0x7fffff; };
  const rock = '#2c1712', rockL = '#4a2a1e', lava = '#ff7a2a', lavaD = '#c2401a', core = '#ffe27a';
  // 몸체 (타원형 거암)
  for (let y = 6; y < 30; y++) {
    const t = (y - 6) / 24;
    const half = 12 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) + 2;
    for (let i = 0; i < 32; i++) {
      const dx = i - 15.5;
      if (Math.abs(dx) <= half) {
        let col = rock;
        if (Math.abs(dx) > half - 2.2) col = '#190d0a';
        else if (y < 10) col = rockL;
        else if (dx < -3 && y < 20) col = rockL;
        if (rnd() < 0.10 && Math.abs(dx) < half - 3) col = lavaD;
        x.fillStyle = col; x.fillRect(i, y, 1, 1);
      }
    }
  }
  // 용암 균열
  const cracks = [[6, 12], [7, 13], [8, 13], [9, 14], [10, 14], [21, 11], [20, 12], [19, 12], [18, 13], [17, 14], [13, 22], [14, 23], [15, 24], [16, 25], [17, 26], [12, 16], [12, 17], [13, 18],
    [8, 19], [9, 20], [10, 21], [20, 19], [21, 20], [22, 21], [6, 17], [7, 18], [24, 17], [23, 18], [15, 12], [14, 11], [16, 13], [11, 25], [20, 25]];
  cracks.forEach(([cx, cy]) => { px(x, cx, cy, 2, 1, lava); px(x, cx, cy, 1, 1, core); });
  // 뿔
  px(x, 4, 8, 4, 3, rockL); px(x, 2, 3, 3, 6, rockL); px(x, 1, 2, 2, 2, '#6a3a2a');
  px(x, 24, 8, 4, 3, rockL); px(x, 27, 3, 3, 6, rockL); px(x, 29, 2, 2, 2, '#6a3a2a');
  // 눈 (노란 불꽃)
  px(x, 9, 15, 4, 3, '#ffd34d'); px(x, 10, 16, 2, 1, '#fffbe0');
  px(x, 19, 15, 4, 3, '#ffd34d'); px(x, 20, 16, 2, 1, '#fffbe0');
  px(x, 8, 14, 6, 1, '#7a2a12'); px(x, 18, 14, 6, 1, '#7a2a12');
  // 아가리 (용암)
  px(x, 11, 21, 10, 4, '#190d0a'); px(x, 12, 22, 8, 2, lava); px(x, 13, 23, 6, 1, core);
  // 이빨
  px(x, 12, 21, 1, 2, '#e8e2cf'); px(x, 15, 21, 1, 2, '#e8e2cf'); px(x, 17, 21, 1, 2, '#e8e2cf'); px(x, 19, 21, 1, 2, '#e8e2cf');
  // 어깨 바위
  px(x, 1, 19, 5, 6, rock); px(x, 2, 19, 3, 1, rockL);
  px(x, 26, 19, 5, 6, rock); px(x, 27, 19, 3, 1, rockL);
  return c;
}
SPR.kingSlime = buildKingSlime();
SPR.skelCap = buildSkelCap();
SPR.lavaLord = buildLavaLord();
SPR.kingSlimeW = whiteOf(SPR.kingSlime);
SPR.skelCapW = whiteOf(SPR.skelCap);
SPR.lavaLordW = whiteOf(SPR.lavaLord);
SPR.slimeW = whiteOf(SPR.slime);
SPR.goblinW = whiteOf(SPR.goblin);
SPR.skeletonW = whiteOf(SPR.skeleton);
SPR.impW = whiteOf(SPR.imp);

/* ───────────── 도트 숫자/문자 폰트 (3×5) — 데미지 숫자, 골드 드롭 ───────────── */
const BMP_FONT = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000'],
  '-': ['000', '000', '111', '000', '000'],
  '!': ['010', '010', '010', '000', '010'],
  'x': ['000', '101', '010', '101', '000'],
  '%': ['101', '001', '010', '100', '101'],
  'G': ['111', '100', '101', '101', '111'],
  'C': ['111', '100', '100', '100', '111'],
  'R': ['111', '101', '111', '110', '101'],
  'I': ['111', '010', '010', '010', '111'],
  'T': ['111', '010', '010', '010', '010'],
  'U': ['101', '101', '101', '101', '111'],
  'P': ['111', '101', '111', '100', '100'],
  'A': ['010', '101', '111', '101', '101'],
  'B': ['111', '101', '111', '101', '111'],
  'D': ['111', '101', '101', '101', '111'],
  'E': ['111', '100', '111', '100', '111'],
  'F': ['111', '100', '111', '100', '100'],
  'H': ['101', '101', '111', '101', '101'],
  'J': ['001', '001', '001', '101', '111'],
  'K': ['101', '101', '110', '101', '101'],
  'L': ['100', '100', '100', '100', '111'],
  'M': ['101', '111', '111', '101', '101'],
  'N': ['101', '111', '111', '111', '101'],
  'O': ['111', '101', '101', '101', '111'],
  'Q': ['111', '101', '101', '111', '001'],
  'S': ['111', '100', '111', '001', '111'],
  'V': ['101', '101', '101', '101', '010'],
  'W': ['101', '101', '111', '111', '101'],
  'X': ['101', '101', '010', '101', '101'],
  'Y': ['101', '101', '010', '010', '010'],
  'Z': ['111', '001', '010', '100', '111'],
  'Lv': ['000', '000', '000', '000', '000'],
  ' ': ['000', '000', '000', '000', '000']
};
function bmpWidth(text, scale) { return text.length * 4 * scale - scale; }
function drawBmp(ctx, text, x, y, scale, color, outline) {
  text = String(text);
  const w = bmpWidth(text, scale);
  const ox = Math.round(x - w / 2), oy = Math.round(y);
  for (let pass = outline ? 0 : 1; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? outline : color;
    for (let i = 0; i < text.length; i++) {
      const g = BMP_FONT[text[i]] || BMP_FONT[' '];
      for (let r = 0; r < 5; r++) for (let cc = 0; cc < 3; cc++) {
        if (g[r][cc] === '1') {
          const bx = ox + i * 4 * scale + cc * scale, by = oy + r * scale;
          if (pass === 0) { ctx.fillRect(bx - scale, by, scale, scale); ctx.fillRect(bx + scale, by, scale, scale); ctx.fillRect(bx, by - scale, scale, scale); ctx.fillRect(bx, by + scale, scale, scale); }
          else ctx.fillRect(bx, by, scale, scale);
        }
      }
    }
  }
}


/* ── 바닥 장식 (8×8) ── */
SPR.bones = makeSprite([
 '........',
 '..11....',
 '.1221...',
 '.1221...',
 '..112...',
 '...121..',
 '..1221..',
 '........'
], { '1': '#8a8478', '2': '#c8c2b4' }, 8);
SPR.skull = makeSprite([
 '........',
 '.111111.',
 '12222221',
 '12111211',
 '12222221',
 '.122221.',
 '..1111..',
 '........'
], { '1': '#6f6a60', '2': '#bdb7a8' }, 8);
SPR.pebble = makeSprite([
 '........',
 '........',
 '..11....',
 '.1221...',
 '.1221...',
 '..11....',
 '........',
 '........'
], { '1': '#2f3442', '2': '#454c5e' }, 8);
SPR.crack = makeSprite([
 '.1....1.',
 '.1...1..',
 '..1..1..',
 '..1.1...',
 '...11...',
 '...1.1..',
 '..1...1.',
 '..1....1'
], { '1': '#151a24' }, 8);
SPR.moss = makeSprite([
 '........',
 '..111...',
 '.11111..',
 '.1111...',
 '..11.1..',
 '....1...',
 '........',
 '........'
], { '1': '#2c4a2e' }, 8);
SPR.rubble = makeSprite([
 '........',
 '...1....',
 '..121...',
 '.1221...',
 '..121...',
 '...1....',
 '........',
 '........'
], { '1': '#232833', '2': '#3a4152' }, 8);
SPR.grass = makeSprite([
 '........',
 '..1..1..',
 '.1.1.1..',
 '..1.1..1',
 '.1..1.1.',
 '........',
 '........',
 '........'
], { '1': '#2f4a34' }, 8);

/* ── 외곽선 캐시 ── */
(function () {
  const ids = ['slime', 'goblin', 'skeleton', 'imp'];
  for (const id of ids) SPR[id + 'O'] = outlineOf(SPR[id]);
  for (const id of ['kingSlime', 'skelCap', 'lavaLord']) SPR[id + 'O'] = outlineOf(SPR[id]);
  SPR.coinO = outlineOf(SPR.coin);
  for (const def of CHAR_DEFS) {
    for (const key of [def.id, def.id + '_asc']) {
      const set = CHAR_SPR[key];
      if (!set) continue;
      set.out = { down: set.down.map(c => outlineOf(c)), up: set.up.map(c => outlineOf(c)), side: set.side.map(c => outlineOf(c)), sideR: set.sideR.map(c => outlineOf(c)) };
    }
  }
})();
function getWeaponSpriteO(type, rarity, awaken) {
  const key = 'o_' + type + '_' + rarity + '_' + (awaken ? 1 : 0);
  if (!WEAPON_SPR[key]) {
    const c = getWeaponSprite(type, rarity, awaken);
    WEAPON_SPR[key] = outlineOf(c, '#0a0812');
  }
  return WEAPON_SPR[key];
}
