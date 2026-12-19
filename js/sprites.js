/* ═══════════════════════════════════════════════════════════════
   도트 스프라이트 생성 — 모든 그래픽은 픽셀 매트릭스 (외부 이미지 0)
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
  w = w || 16;
  return rows.map(r => (r.length < w ? r + '.'.repeat(w - r.length) : r.slice(0, w)));
}
function makeSprite(rows, pal, w) {
  w = w || 16;
  const rr = _pad(rows, w);
  const h = rr.length;
  const c = _cv(w, h), x = c.getContext('2d');
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const ch = rr[j][i];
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
function tintSprite(c, col, alpha) {
  const n = _cv(c.width, c.height), x = n.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(c, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  x.globalAlpha = alpha == null ? 1 : alpha;
  x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  return n;
}
function whiteOf(c) { return tintSprite(c, '#ffffff', 1); }
function scaleSprite(c, k) {
  const n = _cv(c.width * k, c.height * k), x = n.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(c, 0, 0, c.width * k, c.height * k);
  return n;
}
function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
function outlineOf(c, col) {
  const n = _cv(c.width + 2, c.height + 2), x = n.getContext('2d');
  const sil = tintSprite(c, col || '#07060c', 1);
  for (const [dx, dy] of [[1, 1], [0, 1], [2, 1], [1, 0], [1, 2], [0, 0], [2, 2], [2, 0], [0, 2]]) x.drawImage(sil, dx, dy);
  x.drawImage(c, 1, 1);
  return n;
}
function hexMix(hex, to, t) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return '#' + [r, g, bl].map(v => v.toString(16).padStart(2, '0')).join('');
}
const lighten = (h, t) => hexMix(h, '#ffffff', t);
const darken = (h, t) => hexMix(h, '#0a0810', t);

/* ══════════ 캐릭터 본체 (16×16) ══════════ */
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
/* 로브(법사/사제)용 하단 */
const ROBE_ROWS = {
  down: [
    '................',
    '.....kkkkkk.....',
    '....kBBBBBBk....',
    '...kHBBBBBBHk...',
    '..kHHHHHHHHHHk..',
    '..kHhHHHHHHhHk..',
    '..kHFFEFFEFFHk..',
    '..kHFFFFFFFFHk..',
    '...kHHffffHHk...',
    '..kMMBBBBBBMMk..',
    '..kMBBBBBBBBMk..',
    '..kBBlBBBBllBk..',
    '..kBBlBBBBllBk..',
    '..kBBbBBBBbBBk..',
    '..kBBbBBBBbBBk..',
    '...kkkkkkkkkk...'
  ],
  up: [
    '................',
    '.....kkkkkk.....',
    '....kBBBBBBk....',
    '...kBBBBBBBBk...',
    '..kHHHHHHHHHHk..',
    '..kHhHHHHHHhHk..',
    '..kHHHHhhHHHHk..',
    '..kHHHHHHHHHHk..',
    '...kHhhhhhhHk...',
    '..kMMBBBBBBMMk..',
    '..kMBBBBBBBBMk..',
    '..kBBlBBBBllBk..',
    '..kBBlBBBBllBk..',
    '..kBBbBBBBbBBk..',
    '..kBBbBBBBbBBk..',
    '...kkkkkkkkkk...'
  ],
  side: [
    '................',
    '.....kkkkkk.....',
    '....kBBHHHHk....',
    '...kBBHHHHHHk...',
    '..kBBHHHHHHHHk..',
    '..kBHhHHHHHHHk..',
    '..kBHFFEFFHHHk..',
    '..kBHFFFFFFHHk..',
    '...kHFFffffHk...',
    '...kMBBBBBBMk...',
    '...kMBBBBBBMk...',
    '...kBBlBBBBllBk.',
    '...kBBlBBBBllBk.',
    '...kBBbBBBBbBBk.',
    '...kBBbBBBBbBBk.',
    '...kkkkkkkkkkk..'
  ]
};

/* ══════════ 액세서리 조합 (30종 캐릭터 개성) ══════════ */
function applyCharStyle(c, dir, st, pal) {
  const x = c.getContext('2d');
  const back = dir === 'up';
  const side = dir === 'side';
  const FEET = 16;
  // ── 등 뒤 ──
  if (st.cape && !back) {
    const col = st.cape;
    if (side) { px(x, 2, 9, 3, 6, col); px(x, 1, 10, 2, 5, darken(col, 0.3)); }
    else { px(x, 4, 9, 8, 6, col); px(x, 5, 14, 6, 1, darken(col, 0.3)); }
  }
  if (st.cape && back) { px(x, 4, 8, 8, 7, st.cape); px(x, 5, 9, 6, 5, lighten(st.cape, 0.12)); }
  if (st.wings) {
    const col = st.wings;
    if (side) { px(x, 1, 6, 4, 2, col); px(x, 0, 8, 3, 2, col); px(x, 2, 10, 3, 2, col); }
    else {
      px(x, 1, 7, 4, 2, col); px(x, 0, 9, 3, 2, col);
      px(x, 11, 7, 4, 2, col); px(x, 13, 9, 3, 2, col);
    }
  }
  if (st.tail) {
    const col = st.tail;
    if (side) { px(x, 1, 11, 4, 2, col); px(x, 0, 9, 2, 2, col); px(x, 2, 13, 3, 1, lighten(col, 0.3)); }
    else if (back) { px(x, 11, 11, 4, 2, col); px(x, 13, 9, 2, 2, col); }
    else { px(x, 12, 11, 3, 2, col); px(x, 14, 12, 1, 2, lighten(col, 0.3)); }
  }
  if (st.foxTails) {
    const cols = ['#ffd9a0', '#ffb86a', '#ff9a4a'];
    for (let i = 0; i < 3; i++) {
      const col = i === 2 ? '#fff3e0' : cols[i];
      px(x, 0 + i, 8 + i, 3, 5 - i * 1, col);
      px(x, 1 + i, 11 + i * 0, 2, 1, lighten(col, 0.35));
    }
    px(x, 10, 9, 2, 4, cols[0]);
  }
  if (st.backpack) {
    if (back) { px(x, 4, 9, 8, 5, st.backpack); px(x, 5, 9, 6, 1, lighten(st.backpack, 0.3)); px(x, 6, 11, 4, 1, darken(st.backpack, 0.4)); }
    else if (side) { px(x, 10, 9, 4, 5, st.backpack); px(x, 11, 9, 2, 1, lighten(st.backpack, 0.3)); }
  }
  if (st.shell) { // 거북/골렘 등 등딱지
    px(x, 4, 8, 8, 6, st.shell); px(x, 5, 9, 6, 4, lighten(st.shell, 0.18));
  }
  if (st.halo) { // 뒤통수 빛
    if (!side) px(x, 5, 0, 6, 1, st.halo), px(x, 4, 1, 1, 1, st.halo), px(x, 11, 1, 1, 1, st.halo);
  }
  // ── 머리 ──
  if (st.plume) {
    const col = st.plume;
    if (side) { px(x, 7, 0, 3, 2, col); px(x, 6, 0, 2, 1, lighten(col, 0.3)); }
    else { px(x, 6, 0, 4, 2, col); px(x, 7, 0, 2, 1, lighten(col, 0.3)); }
  }
  if (st.helm) {
    const col = st.helm, lite = lighten(col, 0.35);
    if (side) { px(x, 6, 1, 7, 3, col); px(x, 7, 1, 5, 1, lite); px(x, 8, 4, 5, 1, darken(col, 0.3)); }
    else { px(x, 5, 1, 6, 3, col); px(x, 6, 1, 4, 1, lite); px(x, 5, 4, 6, 1, darken(col, 0.3)); }
  }
  if (st.hornHelm) {
    const col = st.hornHelm;
    px(x, 5, 1, 6, 3, st.helm || '#3c4358');
    px(x, 6, 1, 4, 1, lighten(st.helm || '#3c4358', 0.3));
    px(x, 1, 2, 2, 1, col); px(x, 0, 0, 1, 2, col);
    px(x, 13, 2, 2, 1, col); px(x, 15, 0, 1, 2, col);
  }
  if (st.crown) {
    const col = st.crown;
    px(x, 5, 0, 6, 2, col);
    px(x, 5, 0, 1, 1, lighten(col, 0.35)); px(x, 8, 0, 2, 1, lighten(col, 0.35)); px(x, 11, 0, 1, 1, lighten(col, 0.35));
    px(x, 7, 0, 1, 1, '#e8434a');
  }
  if (st.tiara) {
    px(x, 5, 0, 6, 1, st.tiara);
    px(x, 6, 0, 1, 1, '#ffffff'); px(x, 9, 0, 1, 1, '#ffffff');
  }
  if (st.iceCrown) {
    const col = st.iceCrown;
    px(x, 5, 0, 6, 2, col); px(x, 4, 0, 1, 1, col); px(x, 11, 0, 1, 1, col);
    px(x, 6, 0, 1, 1, '#ffffff'); px(x, 9, 0, 1, 1, '#ffffff');
    px(x, 8, 0, 1, 1, '#9fe8ff');
  }
  if (st.hood) {
    const col = st.hood;
    if (side) { px(x, 5, 0, 7, 2, col); px(x, 11, 0, 3, 1, col); px(x, 12, 1, 2, 2, col); }
    else { px(x, 4, 0, 8, 2, col); px(x, 5, 2, 6, 1, darken(col, 0.25)); }
  }
  if (st.witch) {
    const col = st.witch;
    px(x, 6, 0, 4, 1, col);
    px(x, 5, 1, 6, 1, col);
    px(x, 4, 2, 8, 2, col);
    px(x, 4, 2, 8, 1, lighten(col, 0.25));
    px(x, 5, 2, 6, 1, '#e8b64c');
  }
  if (st.pirate) {
    const col = st.pirate;
    px(x, 3, 1, 10, 1, col); px(x, 4, 0, 3, 1, col); px(x, 9, 0, 3, 1, col);
    px(x, 4, 2, 8, 2, col); px(x, 5, 2, 6, 1, '#e8b64c');
    px(x, 7, 3, 2, 1, '#e8b64c');
  }
  if (st.goggles) {
    px(x, 4, 3, 3, 2, '#3a3a4a'); px(x, 9, 3, 3, 2, '#3a3a4a');
    px(x, 5, 3, 1, 1, '#8ff7ff'); px(x, 10, 3, 1, 1, '#8ff7ff');
    px(x, 7, 3, 2, 1, '#6a5a4a');
  }
  if (st.mask) {
    const col = st.mask;
    if (side) { px(x, 7, 3, 4, 3, col); }
    else { px(x, 5, 3, 6, 3, col); }
    px(x, 6, 4, 1, 1, '#ffffff'); px(x, 9, 4, 1, 1, '#ffffff');
  }
  if (st.veil) {
    const col = st.veil;
    px(x, 4, 2, 8, 1, col);
    if (side) px(x, 4, 3, 2, 7, col); else { px(x, 3, 3, 1, 6, col); px(x, 12, 3, 1, 6, col); }
  }
  if (st.turban) {
    const col = st.turban;
    px(x, 4, 0, 8, 3, col); px(x, 5, 0, 6, 1, lighten(col, 0.3));
    px(x, 11, 2, 2, 2, darken(col, 0.2));
    px(x, 7, 2, 2, 1, '#e8b64c');
  }
  if (st.feather) {
    px(x, 5, 1, 4, 1, '#2a2030');
    px(x, 10, 0, 1, 3, '#e8434a'); px(x, 11, 1, 2, 1, '#ff8a8a');
  }
  if (st.catEars) {
    const col = st.catEars;
    px(x, 3, 0, 2, 3, col); px(x, 11, 0, 2, 3, col);
    px(x, 3, 1, 1, 1, '#ffb0c0'); px(x, 12, 1, 1, 1, '#ffb0c0');
  }
  if (st.foxEars) {
    const col = st.foxEars;
    px(x, 3, 0, 2, 4, col); px(x, 11, 0, 2, 4, col);
    px(x, 3, 1, 1, 2, '#fff0e0'); px(x, 12, 1, 1, 2, '#fff0e0');
  }
  if (st.bunnyEars) {
    const col = st.bunnyEars;
    px(x, 4, -1 + 0, 2, 4, col); px(x, 10, -1 + 0, 2, 4, col);
    px(x, 5, 0, 1, 3, '#ffd0e0'); px(x, 11, 0, 1, 3, '#ffd0e0');
  }
  if (st.longEars) {
    const col = st.longEars;
    px(x, 2, 2, 3, 1, col); px(x, 0, 1, 2, 1, col);
    px(x, 11, 2, 3, 1, col); px(x, 14, 1, 2, 1, col);
  }
  if (st.antlers) {
    const col = st.antlers;
    px(x, 5, -1 + 0, 1, 3, col); px(x, 4, -1 + 0, 1, 1, col);
    px(x, 10, -1 + 0, 1, 3, col); px(x, 11, -1 + 0, 1, 1, col);
  }
  if (st.dragonHorns) {
    const col = st.dragonHorns;
    px(x, 4, 0, 2, 2, col); px(x, 3, -1 + 0, 1, 1, col);
    px(x, 10, 0, 2, 2, col); px(x, 12, -1 + 0, 1, 1, col);
  }
  if (st.mechAnt) {
    px(x, 7, -1 + 0, 1, 2, '#9fe8ff');
    px(x, 7, -1 + 0, 1, 1, '#ffffff');
    px(x, 6, 1, 4, 1, '#5a6a8a');
  }
  if (st.robotHead) {
    px(x, 5, 1, 6, 4, st.robotHead);
    px(x, 6, 2, 4, 2, '#1a2030');
    px(x, 7, 2, 1, 1, '#8ff7ff'); px(x, 9, 2, 1, 1, '#ff8a8a');
  }
  if (st.pumpkin) {
    px(x, 4, 0, 8, 3, '#ff9a2a');
    px(x, 5, 0, 6, 1, '#ffc04a');
    px(x, 6, 1, 1, 1, '#2a1a10'); px(x, 9, 1, 1, 1, '#2a1a10');
    px(x, 7, 3, 2, 1, '#5a8a3a');
  }
  if (st.flameHair) {
    const cols = ['#ff5a2a', '#ff9a3a', '#ffd35a'];
    for (let i = 0; i < 3; i++) px(x, 4 + i, 0, 3, 2, cols[i]);
    px(x, 6, -1 + 0, 3, 1, cols[2]);
  }
  if (st.skullHead) {
    px(x, 5, 1, 6, 4, '#e8e2cf');
    px(x, 6, 2, 1, 2, '#1a1420'); px(x, 9, 2, 1, 2, '#1a1420');
    px(x, 7, 4, 2, 1, '#a39c85');
  }
  if (st.eyeGlow && !st.mask && !st.robotHead && !st.skullHead) {
    px(x, 6, 6, 1, 1, st.eyeGlow); px(x, 9, 6, 1, 1, st.eyeGlow);
  }
  // ── 몸/어깨 ──
  if (st.shoulders) {
    const col = st.shoulders;
    px(x, 2, 9, 3, 2, col); px(x, 11, 9, 3, 2, col);
    px(x, 2, 9, 3, 1, lighten(col, 0.3)); px(x, 11, 9, 3, 1, lighten(col, 0.3));
  }
  if (st.apron) {
    if (!back) { px(x, 5, 10, 6, 5, st.apron); px(x, 6, 10, 4, 1, lighten(st.apron, 0.25)); }
  }
  if (st.skirt) {
    const col = st.skirt;
    px(x, 4, 11, 8, 4, col); px(x, 5, 11, 6, 1, lighten(col, 0.25));
    if (side) px(x, 10, 11, 3, 4, col);
  }
  if (st.scarf) {
    const col = st.scarf;
    px(x, 4, 8, 8, 1, col);
    if (side) px(x, 2, 8, 3, 1, col); else px(x, 11, 9, 3, 2, col);
  }
  if (st.armorTrim) {
    px(x, 5, 9, 6, 1, st.armorTrim);
    px(x, 6, 12, 4, 1, st.armorTrim);
  }
  // ── 손 ──
  if (st.shield) {
    const col = st.shield;
    if (side) { px(x, 2, 9, 4, 5, col); px(x, 3, 9, 2, 1, lighten(col, 0.45)); px(x, 3, 13, 2, 1, darken(col, 0.45)); }
    else if (!back) { px(x, 11, 9, 4, 6, col); px(x, 12, 9, 2, 1, lighten(col, 0.45)); px(x, 11, 14, 4, 1, darken(col, 0.45)); px(x, 12, 11, 2, 2, lighten(col, 0.2)); }
    else { px(x, 2, 9, 4, 6, col); }
  }
  if (st.staff) {
    if (!back) {
      px(x, 14, 1, 1, 14, '#6b4326');
      px(x, 12, 0, 4, 2, st.staff);
      px(x, 13, 0, 1, 1, lighten(st.staff, 0.55));
    }
  }
  if (st.orb) {
    if (!back) {
      px(x, 13, 4, 3, 3, st.orb);
      px(x, 14, 4, 1, 1, lighten(st.orb, 0.6));
    }
  }
  if (st.bow) {
    if (!back) {
      px(x, 14, 3, 1, 9, '#8a5a2c');
      px(x, 15, 4, 1, 7, '#c8a05a');
      px(x, 13, 7, 1, 1, '#e8e0d0');
    }
  }
  if (st.gun) {
    if (!back) {
      px(x, 12, 7, 4, 1, '#5a5a6a');
      px(x, 11, 8, 2, 2, '#3a3a48');
      px(x, 15, 7, 1, 1, '#ffd35a');
    }
  }
  if (st.book) {
    if (!back) { px(x, 12, 8, 4, 4, st.book); px(x, 13, 8, 1, 4, '#e8e0d0'); px(x, 12, 9, 4, 1, lighten(st.book, 0.3)); }
  }
  if (st.twin) {
    if (!back) { px(x, 12, 5, 1, 6, '#c8d2e2'); px(x, 11, 10, 3, 1, '#e8b64c'); px(x, 3, 6, 1, 5, '#c8d2e2'); }
  }
  if (st.bigAxe) {
    if (!back) {
      px(x, 13, 2, 1, 13, '#6b4326');
      px(x, 11, 2, 3, 3, '#c3c9d6');
      px(x, 10, 3, 1, 1, '#e8eef8');
    }
  }
  if (st.scythe) {
    if (!back) {
      px(x, 14, 2, 1, 13, '#4a3a2a');
      px(x, 11, 2, 4, 1, '#c8d2e2'); px(x, 10, 3, 1, 1, '#e8eef8');
    }
  }
  if (st.fan) {
    if (!back) { px(x, 12, 3, 4, 3, st.fan); px(x, 13, 6, 1, 2, '#8a5a2c'); }
  }
  return c;
}

function buildCharSet(def, opt) {
  const pal = Object.assign({}, def.pal, (opt && opt.pal) || {});
  const st = Object.assign({}, def.style, (opt && opt.style) || {});
  const base = st.robe ? ROBE_ROWS : CHAR_ROWS;
  const out = { down: [], up: [], side: [] };
  for (const dir of ['down', 'up', 'side']) {
    const rowsIdle = base[dir].slice();
    const rowsWalk = base[dir].slice();
    if (st.robe) {
      // 로브는 걷기 프레임에서 밑단이 흔들림
      rowsWalk[14] = rowsIdle[14].replace('BBbBBBBbBB', 'BbBBBBBBbB');
      rowsWalk[15] = rowsIdle[15];
    } else {
      const wkey = dir + 'W';
      if (CHAR_ROWS[wkey]) { rowsWalk[14] = CHAR_ROWS[wkey][0]; rowsWalk[15] = CHAR_ROWS[wkey][1]; }
    }
    for (const rows of [rowsIdle, rowsWalk]) {
      const c = makeSprite(rows, pal, 16);
      applyCharStyle(c, dir, st, pal);
      out[dir].push(c);
    }
  }
  out.downR = out.down.map(flipH);
  out.sideR = out.side.map(flipH);
  return out;
}
function cacheCharSet(key, def, opt) {
  const set = buildCharSet(def, opt);
  set.out = {
    down: set.down.map(c => outlineOf(c)), up: set.up.map(c => outlineOf(c)),
    side: set.side.map(c => outlineOf(c)), sideR: set.sideR.map(c => outlineOf(c))
  };
  set.white = { down: set.down.map(whiteOf), up: set.up.map(whiteOf), side: set.side.map(whiteOf) };
  CHAR_SPR[key] = set;
  return set;
}

/* ══════════ 몬스터 ══════════ */
SPR.slime = makeSprite([
  '................', '................', '......kkkk......', '....kkkaaakk....',
  '...kaaahhaaak...', '..kaaaahhaaaak..', '..kaahhaaaaaak..', '..kaahaaaaaaak..',
  '..kaaaaaaaaaak..', '..kaakkaaakkaak.', '..kaaaaaaaaaak..', '..kaaaakkkkaaak.',
  '..kaaaaaaaaaak..', '...kkkaaaakkk...', '....kkkkkkkk....', '................'
], { k: '#12201a', a: '#5cc95c', A: '#2f8a3d', h: '#b9f08a', q: '#1e5a2c', w: '#f4ffe8' }, 16);

SPR.goblin = makeSprite([
  '................', '................', '....kkkkkkkk....', '...kjjjjjjjjk...',
  '..kkjjjjjjjjkk..', '..kjjjyjjyjjjk..', '..kJjjjjjjjjjk..', '...kjjjkkjjjk...',
  '....kJjjjjk.....', '..kkjjjjjjjjkk..', '..kJjjjjjjjJjk..', '..kJjjvvbbjJjk..',
  '...kjjvvbbjjk...', '...kkjjjjjjkk...', '...kJjk..kJjk...', '...kbbk..kbbk...'
], { k: '#14201a', j: '#7fbf4d', J: '#4d7f2c', y: '#ffe14a', v: '#8a5a34', b: '#5a3320', w: '#f4f4e8' }, 16);

SPR.skeleton = makeSprite([
  '................', '....kkkkkkkk....', '...kddddddddk...', '..kddddddddddk..',
  '..kddDDDDDDddk..', '..knnnnnnnnnnk..', '..knkknnnnkknk..', '..knnnnnnnnnnk..',
  '..knnnnkknnnnk..', '...kknnnnnnkk...', '..kddnnnnnnddk..', '..kNknnnnnnkNk..',
  '...kNnnnnnnNk...', '...kNNkkkkNNk...', '....kNNkkNNk....', '....kNNkkNNk....'
], { k: '#141220', n: '#e8e2cf', N: '#a39c85', d: '#6b7488', D: '#454c5e', r: '#e0453a' }, 16);

SPR.imp = makeSprite([
  '................', '.......k........', '......kyk.......', '.....kyYyk......',
  '....kkrrrkk.....', '...krrrrrrrk....', '...krwkrrkwk....', '...krrrrrrrk....',
  '....krkkkrk.....', '..kkRrrrrrRkk...', '..kRkrrrrrkRk...', '...kkrrrrrkk....',
  '....krrrrrk.....', '....kRrkrRk.....', '...kkRk.kRkk....', '....kk...kk.....'
], { k: '#1c1014', r: '#e8543a', R: '#a63222', y: '#ffd35a', Y: '#ff9a2a', w: '#fff3c4' }, 16);

SPR.wolf = makeSprite([
  '................', '................', '..kk........kk..', '.kddk......kddk.',
  '.kdddddddddddkk.', 'kddddddddddddddk', 'kddwddddddddwddk', 'kddddddddddddddk',
  '.kddddkkkkddddk.', '..kddddddddddk..', '...kkddddddkk...', '...kdk.dd.kdk...',
  '...kkk.kk.kkk...', '................', '................', '................'
], { k: '#14121c', d: '#4a4a5e', w: '#ff5a4a' }, 16);

SPR.bat = makeSprite([
  '................', '................', '..k...........k.', '.kdk.........kdk',
  'kddk...kk...kddk', 'kdddk.kddk.kdddk', '.kdddkddddkdddk.', '..kdddddddddk...',
  '...kddwddwdddk..', '....kddddddk....', '.....kddddk.....', '......kkkk......',
  '................', '................', '................', '................'
], { k: '#141220', d: '#5a4a6a', w: '#ffd35a' }, 16);

/* ══════════ 보스 (32×32) ══════════ */
function buildKingSlime() {
  const c = _cv(32, 32), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(scaleSprite(SPR.slime, 2), 0, 2);
  const g = '#ffd34d', G = '#b8862c', L = '#fff3b0', red = '#e8434a';
  px(x, 9, 9, 14, 5, G); px(x, 9, 8, 14, 4, g); px(x, 10, 8, 12, 1, L);
  px(x, 9, 4, 2, 4, g); px(x, 10, 3, 2, 1, L); px(x, 9, 3, 1, 2, G);
  px(x, 15, 2, 2, 6, g); px(x, 15, 1, 2, 1, L); px(x, 14, 2, 1, 3, G); px(x, 17, 2, 1, 3, G);
  px(x, 21, 4, 2, 4, g); px(x, 20, 3, 2, 1, L); px(x, 22, 3, 1, 2, G);
  px(x, 13, 10, 3, 2, red); px(x, 16, 9, 2, 1, L); px(x, 17, 10, 3, 2, red); px(x, 20, 10, 2, 2, '#5fd36a');
  px(x, 10, 11, 2, 1, '#5fd36a'); px(x, 13, 13, 3, 1, G); px(x, 23, 12, 1, 2, G);
  px(x, 8, 18, 2, 2, '#eafff0'); px(x, 23, 18, 2, 2, '#eafff0');
  px(x, 14, 25, 2, 2, '#ffffff'); px(x, 18, 25, 2, 2, '#ffffff');
  return c;
}
function buildSkelCap() {
  const c = _cv(32, 32), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  px(x, 4, 12, 24, 18, '#7a1f22');
  px(x, 2, 16, 3, 14, '#5c1618'); px(x, 27, 16, 3, 14, '#5c1618');
  px(x, 3, 18, 2, 12, '#a52a2c'); px(x, 27, 18, 2, 12, '#a52a2c');
  x.drawImage(scaleSprite(SPR.skeleton, 2), 0, 0);
  const d = '#3c4358', D = '#232838', L = '#76809a', gold = '#e0b04a';
  px(x, 8, 2, 16, 3, d); px(x, 8, 2, 16, 1, L); px(x, 9, 5, 14, 2, D);
  px(x, 4, 2, 4, 2, gold); px(x, 2, 0, 2, 4, gold); px(x, 24, 2, 4, 2, gold); px(x, 28, 0, 2, 4, gold);
  px(x, 11, 13, 3, 2, '#8ff7ff'); px(x, 18, 13, 3, 2, '#8ff7ff'); px(x, 12, 12, 1, 1, '#ffffff'); px(x, 19, 12, 1, 1, '#ffffff');
  px(x, 10, 21, 12, 6, d); px(x, 11, 21, 10, 1, L); px(x, 15, 23, 2, 3, gold);
  px(x, 27, 4, 3, 17, '#dfe6f2'); px(x, 26, 4, 1, 15, '#98a4ba'); px(x, 30, 6, 1, 13, '#98a4ba');
  px(x, 24, 21, 9, 2, gold); px(x, 27, 23, 3, 7, '#6b4326'); px(x, 26, 29, 5, 2, gold);
  return c;
}
function buildLavaLord() {
  const c = _cv(32, 32), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) / 0x7fffff; };
  const rock = '#3a201a', rockL = '#5a3427', lava = '#ff7a2a', lavaD = '#c2401a', core = '#ffe27a';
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
        if (rnd() < 0.11 && Math.abs(dx) < half - 3) col = lavaD;
        x.fillStyle = col; x.fillRect(i, y, 1, 1);
      }
    }
  }
  const cracks = [[6, 12], [7, 13], [8, 13], [9, 14], [10, 14], [21, 11], [20, 12], [19, 12], [18, 13], [17, 14], [13, 22], [14, 23], [15, 24], [16, 25], [17, 26], [12, 16], [12, 17], [13, 18],
    [8, 19], [9, 20], [10, 21], [20, 19], [21, 20], [22, 21], [6, 17], [7, 18], [24, 17], [23, 18], [15, 12], [14, 11], [16, 13], [11, 25], [20, 25]];
  cracks.forEach(([cx, cy]) => { px(x, cx, cy, 2, 1, lava); px(x, cx, cy, 1, 1, core); });
  px(x, 4, 8, 4, 3, rockL); px(x, 2, 3, 3, 6, rockL); px(x, 1, 2, 2, 2, '#6a3a2a');
  px(x, 24, 8, 4, 3, rockL); px(x, 27, 3, 3, 6, rockL); px(x, 29, 2, 2, 2, '#6a3a2a');
  px(x, 9, 15, 4, 3, '#ffd34d'); px(x, 10, 16, 2, 1, '#fffbe0');
  px(x, 19, 15, 4, 3, '#ffd34d'); px(x, 20, 16, 2, 1, '#fffbe0');
  px(x, 8, 14, 6, 1, '#7a2a12'); px(x, 18, 14, 6, 1, '#7a2a12');
  px(x, 11, 21, 10, 4, '#190d0a'); px(x, 12, 22, 8, 2, lava); px(x, 13, 23, 6, 1, core);
  px(x, 12, 21, 1, 2, '#e8e2cf'); px(x, 15, 21, 1, 2, '#e8e2cf'); px(x, 17, 21, 1, 2, '#e8e2cf'); px(x, 19, 21, 1, 2, '#e8e2cf');
  px(x, 1, 19, 5, 6, rock); px(x, 2, 19, 3, 1, rockL);
  px(x, 26, 19, 5, 6, rock); px(x, 27, 19, 3, 1, rockL);
  return c;
}
SPR.kingSlime = buildKingSlime();
SPR.skelCap = buildSkelCap();
SPR.lavaLord = buildLavaLord();

/* ══════════ 무기 (16×16) ══════════ */
const WEAPON_ROWS = {
  dagger: ['................', '.......1........', '......121.......', '......121.......', '......121.......', '......121.......', '......121.......', '.....3443.......', '......55........', '......55........', '......66........', '................', '................', '................', '................', '................'],
  sword: ['.......1........', '......121.......', '......121.......', '......121.......', '......121.......', '......121.......', '......121.......', '......121.......', '......121.......', '....334433......', '......55........', '......55........', '......55........', '.....6556.......', '......66........', '................'],
  great: ['.....1111.......', '....122221......', '....122321......', '....122221......', '....122321......', '....122221......', '....122321......', '....122221......', '....122321......', '...33444433.....', '.....4554.......', '......55........', '......55........', '......55........', '.....6556.......', '......66........'],
  axe: ['................', '....1111........', '...122221.......', '..12222221......', '..12222221......', '..12222221......', '...1222211......', '....1221........', '.....551........', '.....55.........', '.....55.........', '.....55.........', '.....55.........', '....6556........', '.....66.........', '................'],
  spear: ['.......1........', '......121.......', '.....12221......', '.....12221......', '......121.......', '.......5........', '.......5........', '.......5........', '.......5........', '.......5........', '.......5........', '.......5........', '.......5........', '.......5........', '......6556......', '.......66.......'],
  hammer: ['..1111111.......', '.122222221......', '.122222221......', '.123222321......', '..1111111.......', '.....55.........', '.....55.........', '.....55.........', '.....55.........', '.....55.........', '.....55.........', '.....55.........', '.....55.........', '....6556........', '.....66.........', '................'],
  bow: ['................', '....111.........', '...1...1........', '..1.....1.......', '..1......1......', '..1.......1.....', '..1........1....', '..1.......1.....', '..1......1......', '..1.....1.......', '...1...1........', '....111.........', '................', '................', '................', '................'],
  gun: ['................', '................', '................', '....111111......', '...1222221......', '...1223221......', '...1222111......', '....155.........', '.....56.........', '................', '................', '................', '................', '................', '................', '................'],
  orb: ['................', '................', '................', '......111.......', '.....12221......', '....1223221.....', '....1222221.....', '....1222221.....', '.....12221......', '......111.......', '................', '................', '................', '................', '................', '................'],
  staff: ['.....111........', '....12221.......', '....12221.......', '.....111........', '......5.........', '......5.........', '......5.........', '......5.........', '......5.........', '......5.........', '......5.........', '......5.........', '......5.........', '......5.........', '.....6556.......', '......66........']
};
const RAR_COLS = ['#c3c9d6', '#5fd36a', '#4f9dff', '#b26bf0', '#ffc63f', '#ff6a3d'];
const WEAPON_SPR = {};
function weaponSprite(type, rarity, awaken) {
  let col = RAR_COLS[rarity];
  if (awaken && rarity >= 3) col = lighten(col, 0.12);
  const pal = {
    '1': lighten(col, 0.62), '2': col, '3': darken(col, 0.38),
    '4': rarity >= 4 ? '#ffe27a' : '#e0b04a', '5': '#6b4326', '6': rarity >= 3 ? lighten(col, 0.35) : '#c9a15a'
  };
  return makeSprite(WEAPON_ROWS[type] || ITEM_ROWS[type] || WEAPON_ROWS.sword, pal, 16);
}
function getWeaponSprite(type, rarity, awaken) {
  const key = type + '_' + rarity + '_' + (awaken ? 1 : 0);
  if (!WEAPON_SPR[key]) WEAPON_SPR[key] = weaponSprite(type, rarity, awaken);
  return WEAPON_SPR[key];
}
function getWeaponSpriteO(type, rarity, awaken) {
  const key = 'o_' + type + '_' + rarity + '_' + (awaken ? 1 : 0);
  if (!WEAPON_SPR[key]) WEAPON_SPR[key] = outlineOf(getWeaponSprite(type, rarity, awaken), '#0a0812');
  return WEAPON_SPR[key];
}


/* ══════════ 방어구 · 장신구 아이콘 (16×16, 슬롯별 확장) ══════════ */
const ITEM_ROWS = {
  armor: ['................', '...1111111111...', '..122222222221..', '..123222222321..', '..122222222221..', '..122222222221..', '..122233332221..', '..122222222221..', '...1222222221...', '...1222222221...', '....12222221....', '....12222221....', '....12222221....', '.....122221.....', '......1111......', '................'],
  ring: ['................', '......3333......', '.....322223.....', '.....321123.....', '......1331......', '.......11.......', '......1111......', '.....11..11.....', '....11....11....', '....11....11....', '....11....11....', '.....11..11.....', '......1111......', '................', '................', '................'],
  amulet: ['................', '...11......11...', '..1..1....1..1..', '..1...1..1...1..', '.1.....11.....1.', '.1....1111....1.', '......1221......', '.....122221.....', '.....123321.....', '.....123321.....', '.....122221.....', '......1221......', '.......11.......', '................', '................', '................'],
  charm: ['................', '.....111111.....', '.....122221.....', '.....123321.....', '.....122221.....', '.....123321.....', '.....122221.....', '.....123321.....', '.....122221.....', '.....111111.....', '......1111......', '.......11.......', '.......11.......', '.......11.......', '................', '................'],
  idol: ['................', '......3333......', '.....322223.....', '....32211223....', '...3221122223...', '...3211222223...', '...3222222233...', '....32222223....', '.....322223.....', '......3223......', '......1111......', '.....122221.....', '.....111111.....', '................', '................', '................'],
  gem: ['................', '.......11.......', '......1221......', '.....122221.....', '....12233221....', '...1223333221...', '..122333332221..', '..122333332221..', '...1223333221...', '....12233221....', '.....122221.....', '......1221......', '.......11.......', '................', '................', '................'],
  sigil: ['................', '....11111111....', '...1222222221...', '...1233333321...', '...1221111221...', '...1221331221...', '...1223131221...', '...1221331221...', '...1221111221...', '...1233333321...', '...1222222221...', '....11111111....', '................', '................', '................', '................'],
  core: ['................', '......1111......', '.....122221.....', '....12233221....', '...1223333221...', '...1233333321...', '...1233333321...', '...1223333221...', '....12233221....', '.....122221.....', '......1221......', '.......11.......', '................', '................', '................', '................'],
  grail: ['................', '....11111111....', '...1222222221...', '...1233333321...', '....12222221....', '.....122221.....', '......1221......', '.......11.......', '......1221......', '......1221......', '.....122221.....', '....12222221....', '....11111111....', '................', '................', '................'],
  crown: ['................', '...1...11...1...', '..121.1221.121..', '..1221122211221.', '..1233333333321.', '..1222222222221.', '..1233333333321.', '..1222222222221.', '..1111111111111.', '................', '................', '................', '................', '................', '................', '................'],
  feather: ['................', '...........111..', '..........1221..', '.........12221..', '........122221..', '.......122221...', '......122221....', '.....122221.....', '....122221......', '...122221.......', '..12221.........', '..1221..........', '..121...........', '..11............', '................', '................'],
  heart: ['................', '..1111....1111..', '.122221..122221.', '1222222112222221', '1223332222333221', '1223333223333221', '.122333333333221', '..1223333333221.', '...12233333221..', '....122333221...', '.....1223221....', '......12221.....', '.......121......', '........1.......', '................', '................']
};
function slotItemIconType(it) {
  const slot = itemSlotOf(it);
  if (slot === 'weapon') return it.type;
  if (slot === 'armor') return 'armor';
  return it.type || 'ring';
}
function getItemSprite(it) { return getWeaponSprite(slotItemIconType(it), it.rarity, it.awaken); }
function getItemSpriteO(it) { return getWeaponSpriteO(slotItemIconType(it), it.rarity, it.awaken); }

/* ══════════ 아이템 픽업/소품 ══════════ */
SPR.coin = makeSprite(['..1111..', '.122221.', '12232221', '12232221', '12222221', '.122221.', '..1111..', '........'],
  { '1': '#a86a12', '2': '#ffd34d', '3': '#fff3b0' }, 8);
SPR.chest = makeSprite([
  '................', '................', '..kkkkkkkkkkkk..', '.kWWWWWWWWWWWWk.', '.kwggggggggggwk.',
  '.kwwwwwwwwwwwwk.', '.kkkkkkkkkkkkkk.', '.kwggggggggggwk.', '.kwwwwwwwwwwwwk.',
  '.kwwwwggggwwwwk.', '.kwwwwgGGgwwwwk.', '.kwwwwwwwwwwwwk.', '.kwwwwwwwwwwwwk.',
  '.kkkkkkkkkkkkkk.', '................', '................'
], { k: '#22160e', w: '#8a5a2c', W: '#b07a3c', d: '#5a3b1c', g: '#e8b64c', G: '#a6782a' }, 16);
SPR.chestOpen = makeSprite([
  '................', '.kkkkkkkkkkkkkk.', '.kWWWWWWWWWWWWk.', '.kwggggggggggwk.',
  '.kwwwwwwwwwwwwk.', '.kkkkkkkkkkkkkk.', '.kddddddddddddk.', '.kdgygddddddydk.',
  '.kddddddddddddk.', '.kwggggggggggwk.', '.kwwwwwwwwwwwwk.', '.kwggggggggggwk.',
  '.kwggggggggggwk.', '.kkkkkkkkkkkkkk.', '................', '................'
], { k: '#22160e', w: '#8a5a2c', W: '#b07a3c', d: '#2a1a10', g: '#e8b64c', G: '#a6782a', y: '#ffe27a' }, 16);
SPR.torch = makeSprite([
  '................', '................', '.....kkkkkk.....', '.....kiiiiik....', '....kiiIiiiik...',
  '....kkkkkkkkk...', '......kwwwk.....', '......kwwwk.....', '......kkkkk.....',
  '................', '................', '................', '................', '................', '................', '................'
], { k: '#15111c', i: '#4a4f63', I: '#8b93ad', w: '#7a4a2b' }, 16);
SPR.banner = makeSprite([
  '................', '.kkkkkkkkkkkkkk.', '.kRRRRRRRRRRRRk.', '.kRwwRRRRRRwwRk.', '.kRwRRRRRRRRwRk.',
  '.kRRRRRRRRRRRRk.', '.kRRRRggggRRRRk.', '.kRRRRgGGgRRRRk.', '.kRRRRRRRRRRRRk.',
  '.kRRRRRRRRRRRRk.', '.kkRRRRRRRRRRkk.', '..kRRRRRRRRRRk..', '...kRRRRRRRRk...', '....kkkkkkkk....', '................', '................'
], { k: '#1c1218', R: '#a82a2a', w: '#ffd76a', g: '#e8b64c', G: '#a6782a' }, 16);

/* ══════════ 불꽃 / 이펙트 ══════════ */
function makeFlames(colOuter, colMid, colCore) {
  const frames = [];
  for (let f = 0; f < 3; f++) {
    const c = _cv(8, 10), x = c.getContext('2d');
    const sway = [0, 1, -1][f];
    for (let y = 0; y < 10; y++) {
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
SPR.flameHoly = makeFlames('#d0a020', '#ffe27a', '#fffbe0');

/* ══════════ 도트 비트맵 폰트 (3×5) ══════════ */
const BMP_FONT = {
  '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000'], '-': ['000', '000', '111', '000', '000'],
  '!': ['010', '010', '010', '000', '010'], 'x': ['000', '101', '010', '101', '000'],
  '%': ['101', '001', '010', '100', '101'], '/': ['001', '001', '010', '100', '100'],
  'A': ['010', '101', '111', '101', '101'], 'B': ['111', '101', '111', '101', '111'],
  'C': ['111', '100', '100', '100', '111'], 'D': ['111', '101', '101', '101', '111'],
  'E': ['111', '100', '111', '100', '111'], 'F': ['111', '100', '111', '100', '100'],
  'G': ['111', '100', '101', '101', '111'], 'H': ['101', '101', '111', '101', '101'],
  'I': ['111', '010', '010', '010', '111'], 'J': ['001', '001', '001', '101', '111'],
  'K': ['101', '101', '110', '101', '101'], 'L': ['100', '100', '100', '100', '111'],
  'M': ['101', '111', '111', '101', '101'], 'N': ['101', '111', '111', '111', '101'],
  'O': ['111', '101', '101', '101', '111'], 'P': ['111', '101', '111', '100', '100'],
  'Q': ['111', '101', '101', '111', '001'], 'R': ['111', '101', '111', '110', '101'],
  'S': ['111', '100', '111', '001', '111'], 'T': ['111', '010', '010', '010', '010'],
  'U': ['101', '101', '101', '101', '111'], 'V': ['101', '101', '101', '101', '010'],
  'W': ['101', '101', '111', '111', '101'], 'X': ['101', '101', '010', '101', '101'],
  'Y': ['101', '101', '010', '010', '010'], 'Z': ['111', '001', '010', '100', '111'],
  ' ': ['000', '000', '000', '000', '000']
};
function bmpWidth(text, scale) { return text.length * 4 * scale - scale; }
function drawBmp(c2, text, x, y, scale, color, outline) {
  text = String(text);
  const w = bmpWidth(text, scale);
  const ox = Math.round(x - w / 2), oy = Math.round(y);
  for (let pass = outline ? 0 : 1; pass < 2; pass++) {
    c2.fillStyle = pass === 0 ? outline : color;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const g = BMP_FONT[ch] || BMP_FONT[ch.toUpperCase()] || BMP_FONT[' '];
      for (let r = 0; r < 5; r++) for (let cc = 0; cc < 3; cc++) {
        if (g[r][cc] === '1') {
          const bx = ox + i * 4 * scale + cc * scale, by = oy + r * scale;
          if (pass === 0) {
            c2.fillRect(bx - scale, by, scale, scale); c2.fillRect(bx + scale, by, scale, scale);
            c2.fillRect(bx, by - scale, scale, scale); c2.fillRect(bx, by + scale, scale, scale);
          } else c2.fillRect(bx, by, scale, scale);
        }
      }
    }
  }
}


/* ══════════ 전장 바닥 타일 ══════════ */
function hash2(x, y, s) {
  let h = x * 374761393 + y * 668265263 + s * 2147483647;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
const TILE_SET = (() => {
  const floors = [];
  const base = ['#2a2f3d', '#252a37', '#303646', '#1f232e'];
  const grout = '#151a23', top = '#3b4254';
  for (let v = 0; v < 4; v++) {
    const c = _cv(16, 16), x = c.getContext('2d');
    x.fillStyle = base[v % base.length];
    x.fillRect(0, 0, 16, 16);
    x.fillStyle = grout;
    x.fillRect(0, 0, 16, 1); x.fillRect(0, 8, 16, 1);
    x.fillRect(0, 0, 1, 16); x.fillRect(8, 0, 1, 8); x.fillRect(4, 8, 1, 8);
    for (let i = 0; i < 20; i++) {
      const px0 = Math.floor(hash2(i, v, 3) * 16), py0 = Math.floor(hash2(i, v, 9) * 16);
      const sh = hash2(i, v, 7);
      x.fillStyle = sh > 0.6 ? top : grout;
      x.globalAlpha = 0.25 + sh * 0.3;
      x.fillRect(px0, py0, 1, 1);
    }
    x.globalAlpha = 1;
    if (v === 3) { x.fillStyle = grout; x.fillRect(10, 2, 1, 4); x.fillRect(11, 6, 1, 3); x.fillRect(3, 11, 3, 1); }
    floors.push(c);
  }
  return { floors };
})();
