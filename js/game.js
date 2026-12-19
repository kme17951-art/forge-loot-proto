'use strict';
/* ═══════════════════════════════════════════════════════════════
   전설 대장장이 — 도트 2D 액션 파밍·합성·보스 토벌
   코어: 캔버스·상태·입력·저장·던전·연출
   ═══════════════════════════════════════════════════════════════ */
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

const V = { w: 320, h: 200, scale: 3, cssW: 0, cssH: 0, dpr: 1 };

function resize() {
  const cssW = Math.max(240, Math.floor(window.innerWidth));
  const cssH = Math.max(240, Math.floor(window.innerHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  V.cssW = cssW; V.cssH = cssH; V.dpr = dpr;
  let s = Math.round(Math.min(cssW / 330, cssH / 190));
  s = Math.max(2, Math.min(5, s));
  V.scale = s;
  V.w = Math.floor(cssW / s);
  V.h = Math.floor(cssH / s);
  cv.width = Math.floor(cssW * dpr);
  cv.height = Math.floor(cssH * dpr);
  cv.style.width = cssW + 'px';
  cv.style.height = cssH + 'px';
  ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (typeof onResizeUI === 'function') onResizeUI();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

/* ───────── 등급 / 무기 / 접두사 ───────── */
const RAR = [
  { name: '일반', col: '#c3c9d6', dark: '#6b7280' },
  { name: '고급', col: '#5fd36a', dark: '#2f7d3a' },
  { name: '희귀', col: '#4f9dff', dark: '#2a5da8' },
  { name: '영웅', col: '#b26bf0', dark: '#6a3a9a' },
  { name: '전설', col: '#ffc63f', dark: '#a87716' },
  { name: '신화', col: '#ff6a3d', dark: '#a83a18' }
];
const WEAPONS = [
  { id: 'dagger', name: '단검', atk: 5, reach: 17, arc: 0.95, cd: 0.24, swing: 0.13 },
  { id: 'sword', name: '한손검', atk: 8, reach: 21, arc: 1.25, cd: 0.31, swing: 0.16 },
  { id: 'great', name: '대검', atk: 14, reach: 26, arc: 1.5, cd: 0.44, swing: 0.22 },
  { id: 'axe', name: '도끼', atk: 12, reach: 22, arc: 1.35, cd: 0.38, swing: 0.2 },
  { id: 'spear', name: '창', atk: 9, reach: 32, arc: 0.7, cd: 0.34, swing: 0.16 },
  { id: 'hammer', name: '망치', atk: 15, reach: 24, arc: 1.4, cd: 0.46, swing: 0.24 }
];
const WP_BY_ID = {};
WEAPONS.forEach(w => { WP_BY_ID[w.id] = w; });
const PREFIX = ['불타는', '폭풍의', '광기의', '태초의', '심연의', '성스러운', '서릿발', '피의', '용암의', '별빛의'];

/* ───────── 저장 ───────── */
const SAVE_KEY = 'forge-loot-dot-v1';
const defaultSave = () => ({
  gold: 0, up: { hp: 0, atk: 0, spd: 0, crit: 0, magnet: 0 },
  inv: [], equipped: null, char: 'smith',
  asc: {}, best: 1, abyss: 0, potions: 0, discovered: {}, muted: false, runs: 0, bossKills: 0
});
let SAVE = defaultSave();
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d && typeof d === 'object') SAVE = Object.assign(defaultSave(), d, { up: Object.assign(defaultSave().up, d.up || {}) });
  } catch (e) { }
}
function writeSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { }
}
loadSave();
if (typeof SFX !== 'undefined' && SAVE.muted) SFX.muted = true;

/* ───────── 상태 ───────── */
const G = {
  state: 'title',      // title | select | play | dead | clear
  modal: null,         // forge | shop | char | help | pause
  time: 0, dt: 0, frame: 0,
  hitstop: 0, shake: 0, shakeX: 0, shakeY: 0,
  flashWhite: 0, slowmo: 0,
  floor: 1, theme: 0, abyss: 0,
  kills: 0, floorKills: 0, needKills: 10,
  boss: null, bossPending: false, bossDefeated: false, bossBarShow: 0,
  chestsOpened: 0, bossNoHit: true, fusions: 0, fusionChain: 0,
  portal: null, msg: null, msgT: 0,
  enemies: [], pickups: [], parts: [], texts: [], bullets: [], hazards: [], chests: [], torches: [], props: [],
  cam: { x: 0, y: 0 },
  arena: { w: 700, h: 520 },
  runStats: { kills: 0, gold: 0, damage: 0, chests: 0, startFusions: 0 },
  spawnT: 0, waveT: 0,
  tutorial: 0
};

function msg(text, col, sub) { G.msg = { text, sub: sub || '', col: col || '#ffd76a' }; G.msgT = 2.6; }

/* ───────── 입력 ───────── */
const K = {};
const IN = {
  mx: 0, my: 0, moving: false,
  pointer: { x: 0, y: 0, down: false, id: null },
  joy: { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, dx: 0, dy: 0 },
  btn: { attack: false, dash: false, attackT: 0, dashT: 0 },
  touchMode: false,
  hoverId: null
};
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  K[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift'].includes(e.key.toLowerCase()) || e.code === 'Space') e.preventDefault();
  if (k === 'escape') handleEscape();
  if (k === ' ') { IN.btn.attackT = 0.12; }
  if (k === 'shift') { IN.btn.dashT = 0.12; }
  if (k === 'm') { const m = SFX.toggle(); SAVE.muted = m; writeSave(); msg(m ? '소리 꺼짐' : '소리 켜짐', '#9fd0ff'); }
  if (SFX) SFX.init();
});
window.addEventListener('keyup', e => { K[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in K) K[k] = false; });

let uiHot = [];          // 현재 프레임 UI 히트 영역
let uiHotPrev = [];      // 클릭 판정용 이전 프레임 영역
function toLogical(cx, cy) {
  const r = cv.getBoundingClientRect();
  return { x: (cx - r.left) / V.scale, y: (cy - r.top) / V.scale };
}
function hitUI(x, y) {
  for (let i = uiHotPrev.length - 1; i >= 0; i--) {
    const b = uiHotPrev[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}
function uiClick(b) {
  if (!b || b.disabled) { if (SFX) SFX.deny(); return; }
  if (SFX) SFX.init();
  if (typeof onUIClick === 'function') onUIClick(b);
}

function pointerDown(e) {
  if (SFX) SFX.init();
  const p = toLogical(e.clientX, e.clientY);
  const b = hitUI(p.x, p.y);
  if (b) { uiClick(b); return; }
  if (G.state !== 'play') return;
  if (G.modal) return;
  // 조이스틱 영역: 화면 좌측 절반 + 아래쪽 3/4
  const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
  if (isTouch && p.x < V.w * 0.55 && p.y > V.h * 0.25) {
    IN.joy.active = true; IN.joy.id = e.pointerId; IN.joy.ox = p.x; IN.joy.oy = p.y;
    IN.joy.x = p.x; IN.joy.y = p.y; IN.joy.dx = 0; IN.joy.dy = 0;
    IN.touchMode = true;
    IN.pointer.down = true; IN.pointer.x = p.x; IN.pointer.y = p.y;
  } else {
    // 우측/기타: 공격 방향 조준 + 공격 (마우스 포함)
    IN.mx = p.x; IN.my = p.y; IN.moving = true;
    if (typeof P !== 'undefined' && G.player) {
      const dx = p.x - (P.x - G.cam.x), dy = p.y - (P.y - G.cam.y);
      if (Math.hypot(dx, dy) > 6) {
        P.dirX = dx; P.dirY = dy;
        if (Math.abs(dx) > Math.abs(dy)) P.dir = 'right';
        else P.dir = 'down';
        P.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      }
    }
    IN.btn.attackT = Math.max(IN.btn.attackT, 0.12);
    IN.pointer.down = true; IN.pointer.id = e.pointerId;
  }
}
function pointerMove(e) {
  const p = toLogical(e.clientX, e.clientY);
  IN.pointer.x = p.x; IN.pointer.y = p.y;
  if (IN.joy.active && e.pointerId === IN.joy.id) {
    let dx = p.x - IN.joy.ox, dy = p.y - IN.joy.oy;
    const d = Math.hypot(dx, dy), max = 26;
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    IN.joy.x = IN.joy.ox + dx; IN.joy.y = IN.joy.oy + dy;
    const m = Math.hypot(dx, dy);
    IN.joy.dx = m > 3 ? dx / m * Math.min(1, m / max) : 0;
    IN.joy.dy = m > 3 ? dy / m * Math.min(1, m / max) : 0;
  } else if (IN.pointer.down) {
    IN.mx = p.x; IN.my = p.y; IN.moving = true;
  }
}
function pointerUp(e) {
  if (IN.joy.active && e.pointerId === IN.joy.id) {
    IN.joy.active = false; IN.joy.id = null; IN.joy.dx = 0; IN.joy.dy = 0;
    IN.pointer.down = false;
  } else if (e.pointerId === IN.pointer.id) {
    IN.pointer.down = false; IN.pointer.id = null;
  }
}
cv.addEventListener('pointerdown', e => { e.preventDefault(); pointerDown(e); });
cv.addEventListener('pointermove', e => { pointerMove(e); });
window.addEventListener('pointerup', e => pointerUp(e));
window.addEventListener('pointercancel', e => pointerUp(e));
cv.addEventListener('contextmenu', e => e.preventDefault());

function handleEscape() {
  if (G.modal) { G.modal = null; return; }
  if (G.state === 'play') G.modal = 'pause';
}

/* ───────── 수학/연출 헬퍼 ───────── */
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function angDiff(a, b) { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }

function shake(amount) { G.shake = Math.min(9, G.shake + amount); }
function hitstop(t) { G.hitstop = Math.max(G.hitstop, t); }

function spark(x, y, n, col, spd, life) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), s = rand(spd * 0.4, spd);
    G.parts.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - rand(0, 20),
      life: life || rand(0.2, 0.45), max: life || 0.45, col, size: rand(1, 2.4), grav: 120, kind: 'spark'
    });
  }
}
function ring(x, y, col, r0, r1, life, w) {
  G.parts.push({ x, y, col, r0: r0 || 2, r1: r1 || 24, life: life || 0.3, max: life || 0.3, kind: 'ring', w: w || 1.4 });
}
function dmgText(x, y, val, col, crit) {
  G.texts.push({ x, y, val: String(val), col: col || '#ffffff', life: crit ? 0.85 : 0.65, max: crit ? 0.85 : 0.65, vy: crit ? -46 : -34, crit: !!crit, sc: crit ? 2 : 1 });
}

/* ───────── 던전 타일 생성 ───────── */
const TILE = 16;
let tileSets = [];
const THEMES = [
  { name: '지하 감옥', floor: ['#2a2f3d', '#252a37', '#303646', '#1f232e'], grout: '#161a23', top: '#3b4254', edge: '#4d5568', wall: ['#1a1e28', '#222734', '#2b3140'], torch: 'flameTorch', fog: '#0a0c14', amb: '#1a1d2a' },
  { name: '망자의 성소', floor: ['#232b34', '#1e252d', '#2a3340', '#1a2028'], grout: '#12171d', top: '#2f3a47', edge: '#42505f', wall: ['#141b24', '#1b2430', '#243040'], torch: 'flameBlue', fog: '#070b12', amb: '#121822' },
  { name: '용암 심연', floor: ['#2e1e1a', '#281a17', '#372420', '#221614'], grout: '#170e0c', top: '#432a24', edge: '#5a382e', wall: ['#1c1210', '#251714', '#31201b'], torch: 'flameLava', fog: '#14070a', amb: '#2a1210' }
];
function hash2(x, y, s) {
  let h = x * 374761393 + y * 668265263 + s * 2147483647;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
function buildTiles() {
  tileSets = THEMES.map((th, ti) => {
    const floors = [], walls = [], wallsTop = [];
    for (let v = 0; v < 4; v++) {
      const c = _cv(TILE, TILE), x = c.getContext('2d');
      x.fillStyle = th.floor[v % th.floor.length];
      x.fillRect(0, 0, TILE, TILE);
      // 벽돌 그라우트
      x.fillStyle = th.grout;
      x.fillRect(0, 0, TILE, 1); x.fillRect(0, 8, TILE, 1);
      x.fillRect(0, 0, 1, TILE); x.fillRect(8, 0, 1, 8); x.fillRect(4, 8, 1, 8);
      // 돌 이음새 점
      for (let i = 0; i < 22; i++) {
        const px0 = Math.floor(hash2(i, v, ti + 1) * TILE), py0 = Math.floor(hash2(i, v, ti + 9) * TILE);
        const shade = hash2(i, v, ti + 3);
        x.fillStyle = shade > 0.6 ? th.top : th.grout;
        x.globalAlpha = 0.32 + shade * 0.3;
        x.fillRect(px0, py0, 1, 1);
      }
      x.globalAlpha = 1;
      // 균열
      if (v === 3) { x.fillStyle = th.grout; x.fillRect(10, 2, 1, 4); x.fillRect(11, 6, 1, 3); x.fillRect(3, 11, 3, 1); }
      floors.push(c);
    }
    for (let v = 0; v < 2; v++) {
      const c = _cv(TILE, TILE + 8), x = c.getContext('2d');
      x.fillStyle = th.wall[v];
      x.fillRect(0, 0, TILE, TILE + 8);
      x.fillStyle = th.edge;
      x.fillRect(0, TILE - 2, TILE, 2);
      x.fillStyle = th.top;
      x.fillRect(0, 0, TILE, 2);
      x.fillStyle = th.grout;
      x.fillRect(0, 8, TILE, 1); x.fillRect(8, 0, 1, 8); x.fillRect(4, 8, 1, TILE - 8);
      for (let i = 0; i < 12; i++) {
        const px0 = Math.floor(hash2(i, v, ti + 21) * TILE), py0 = Math.floor(hash2(i, v, ti + 31) * TILE);
        x.globalAlpha = 0.25; x.fillStyle = th.edge; x.fillRect(px0, py0, 1, 1); x.globalAlpha = 1;
      }
      walls.push(c);
    }
    return { floors, walls, theme: th };
  });
}
buildTiles();

/* ───────── 원정(던전) 생성 ───────── */
function arenaLayout(floor) {
  const w = 560 + Math.min(4, floor - 1) * 50;
  const h = 430 + Math.min(4, floor - 1) * 34;
  return { w, h };
}
function buildFloor(floor) {
  G.floor = floor;
  G.theme = ((floor - 1) % 3);
  const al = arenaLayout(floor);
  G.arena = al;
  G.props = [];
  G.torches = [];
  G.chests = [];
  G.pickups = [];
  G.enemies = [];
  G.parts = [];
  G.texts = [];
  G.bullets = [];
  G.hazards = [];
  G.portal = null;
  G.boss = null;
  G.bossDefeated = false;
  G.floorKills = 0;
  G.needKills = 8 + floor * 2;
  G.chestsOpened = 0;
  G.bossNoHit = true;
  G.spawnT = 0.6;
  G.waveT = 0;

  // 바닥 장식 (해골/뼈/자갈/균열/이끼)
  G.decor = [];
  const decorN = 62 + G.floor * 6;
  for (let i = 0; i < decorN; i++) {
    const x = 26 + Math.random() * (al.w - 52), y = 30 + Math.random() * (al.h - 56);
    G.decor.push({ x, y, kind: pick(['bones', 'bones', 'pebble', 'pebble', 'crack', 'crack', 'skull', 'moss', 'rubble']), flip: Math.random() < 0.5, t: Math.random() * 6 });
  }
  // 기둥 배치 (충돌)
  const cols = Math.floor(al.w / 190), rows = Math.floor(al.h / 150);
  for (let i = 1; i <= cols; i++) for (let j = 1; j <= rows; j++) {
    const x = i * (al.w / (cols + 1)), y = j * (al.h / (rows + 1));
    if (Math.hypot(x - al.w / 2, y - al.h / 2) < 90) continue;
    if (Math.random() < 0.9) G.props.push({ x, y, kind: Math.random() < 0.55 ? 'pillar' : 'brazier', r: 7 });
  }
  // 벽 횃불
  const torchN = 8 + floor * 2;
  for (let i = 0; i < torchN; i++) {
    const t = Math.random();
    let x, y;
    if (t < 0.5) { x = 40 + Math.random() * (al.w - 80); y = 12; }
    else if (t < 0.75) { x = 40 + Math.random() * (al.w - 80); y = al.h - 12; }
    else { y = 40 + Math.random() * (al.h - 80); x = (Math.random() < 0.5 ? 10 : al.w - 10); }
    G.torches.push({ x, y, t: Math.random() * 3 });
  }
  // 보물상자 2~3개
  const cn = 3 + (Math.random() < 0.45 ? 1 : 0);
  for (let i = 0; i < cn; i++) {
    let x, y, ok = false, tries = 0;
    while (!ok && tries++ < 40) {
      x = 70 + Math.random() * (al.w - 140); y = 80 + Math.random() * (al.h - 160);
      ok = Math.hypot(x - al.w / 2, y - al.h / 2) > 120 && !G.props.some(p => Math.hypot(p.x - x, p.y - y) < 40);
    }
    G.chests.push({ x, y, open: false, t: 0, glow: Math.random() * 6, bossDrop: false });
  }
  G.player.x = al.w / 2;
  G.player.y = al.h / 2 + 40;
  G.cam.x = G.player.x - V.w / 2;
  G.cam.y = G.player.y - V.h / 2;
  spawnWave(3 + floor);
}
function spawnWave(n) {
  const mix = enemyMix(G.floor);
  for (let i = 0; i < n; i++) {
    const type = pick(mix);
    const side = randi(0, 3);
    let x, y;
    const al = G.arena;
    if (side === 0) { x = rand(50, al.w - 50); y = rand(50, 60); }
    else if (side === 1) { x = rand(50, al.w - 50); y = rand(al.h - 60, al.h - 50); }
    else if (side === 2) { x = rand(40, 50); y = rand(50, al.h - 50); }
    else { x = rand(al.w - 50, al.w - 40); y = rand(50, al.h - 50); }
    if (Math.hypot(x - G.player.x, y - G.player.y) < 90) { x = al.w - x; y = al.h - y; }
    spawnEnemy(type, x, y);
  }
}
function enemyMix(floor) {
  const f = ((floor - 1) % 3) + 1;
  if (f === 1) return ['slime', 'slime', 'goblin', 'goblin', 'skeleton'];
  if (f === 2) return ['skeleton', 'skeleton', 'goblin', 'imp', 'slime'];
  return ['imp', 'imp', 'skeleton', 'goblin', 'imp', 'slime'];
}
function openChestAt() {
  let opened = 0;
  for (const c of G.chests) {
    if (!c.open && Math.hypot(c.x - G.player.x, c.y - G.player.y) < 22) {
      c.open = true; c.t = 0; opened++;
      G.chestsOpened++; G.runStats.chests++;
      SFX.chest();
      ring(c.x, c.y - 4, '#ffd76a', 2, 30, 0.45, 2);
      spark(c.x, c.y - 6, 16, '#ffd76a', 70, 0.5);
      const n = c.bossDrop ? 3 : (1 + (Math.random() < 0.4 ? 1 : 0));
      for (let i = 0; i < n; i++) dropItem(c.x, c.y - 4, { weaponOnly: false });
      for (let i = 0; i < 4; i++) dropLoot(c.x + rand(-8, 8), c.y, 'coin', 1);
      if (Math.random() < 0.4) dropLoot(c.x, c.y, 'heart', 1);
      dmgText(c.x, c.y - 20, '+' + n + ' ITEM', '#ffd76a');
      if (typeof checkAscend === 'function') checkAscend('chest');
    }
  }
  if (opened === 0) { /* 안내 */ }
}

/* ───────── 보스 ───────── */
const BOSSES = {
  kingSlime: {
    name: '킹 슬라임', sprite: 'kingSlime', hp: 340, size: 34, speed: 22, dmg: 14, gold: 90,
    title: '슬라임 군단의 왕', color: '#5cc95c'
  },
  skelCap: {
    name: '해골 대장', sprite: 'skelCap', hp: 520, size: 34, speed: 30, dmg: 18, gold: 140,
    title: '망자의 성소를 지키는 자', color: '#8ff7ff'
  },
  lavaLord: {
    name: '용암 군주', sprite: 'lavaLord', hp: 760, size: 38, speed: 24, dmg: 22, gold: 210,
    title: '심연의 화신', color: '#ff7a2a'
  }
};
const BOSS_ORDER = ['kingSlime', 'skelCap', 'lavaLord'];
function bossForFloor(floor) {
  const id = BOSS_ORDER[(floor - 1) % 3];
  const def = BOSSES[id];
  const loop = Math.floor((floor - 1) / 3);
  const hpMul = Math.pow(1.55, loop) * (1 + (floor - 1) * 0.06);
  return { id, def, hp: Math.round(def.hp * hpMul), dmg: Math.round(def.dmg * Math.pow(1.3, loop)), gold: Math.round(def.gold * Math.pow(1.4, loop)) };
}
function startBoss() {
  if (G.boss || G.bossDefeated) return;
  const bd = bossForFloor(G.floor);
  const al = G.arena;
  G.boss = {
    id: bd.id, def: bd.def, name: bd.def.name, title: bd.def.title,
    x: al.w / 2, y: 110, vx: 0, vy: 0,
    hp: bd.hp, maxHp: bd.hp, dmg: bd.dmg, gold: bd.gold,
    size: bd.def.size, state: 'intro', t: 0, atkCd: 1.6, flash: 0, angle: 0,
    phase: 1, hurtT: 0, dead: false, spawnT: 3
  };
  // 보스가 플레이어 위에 겹치지 않게, 그리고 등장 중엔 안전
  if (Math.hypot(G.boss.x - P.x, G.boss.y - P.y) < 90) {
    G.boss.y = P.y > al.h / 2 ? 90 : al.h - 90;
    G.boss.x = al.w / 2;
  }
  P.inv = Math.max(P.inv, 1.6);
  G.bossPending = true;
  G.bossBarShow = 1;
  G.bossNoHit = true;
  SFX.bossRoar();
  shake(6);
  msg(bd.def.name + ' 등장!', bd.def.color, bd.def.title);
  // 잡몹 정리
  for (const e of G.enemies) { spark(e.x, e.y, 6, '#6a7488', 40); }
  G.enemies = [];
}
function defeatBoss() {
  const b = G.boss;
  if (!b) return;
  G.bossDefeated = true;
  SAVE.bossKills++;
  SFX.victory();
  shake(8);
  hitstop(0.18);
  spark(b.x, b.y, 60, '#ffd76a', 150, 0.9);
  ring(b.x, b.y, '#ffd76a', 4, 90, 0.8, 3);
  // 드롭
  for (let i = 0; i < 3; i++) dropItem(b.x + rand(-20, 20), b.y + rand(-10, 10), { minRar: 2, weaponOnly: true });
  for (let i = 0; i < 14; i++) dropLoot(b.x + rand(-30, 30), b.y, 'coin', 2 + Math.floor(Math.random() * 3));
  dropLoot(b.x, b.y, 'heart', 1);
  for (let i = 0; i < 2; i++) dropLoot(b.x + rand(-24, 24), b.y, 'stone', 1);
  G.portal = { x: b.x, y: b.y, t: 0 };
  if (typeof checkAscend === 'function') checkAscend('boss');
  SAVE.best = Math.max(SAVE.best, G.floor + 1);
  writeSave();
  G.boss = null;
  G.bossPending = false;
  if (G.floor === 3 && !SAVE.abyss) {
    SAVE.abyss = 1; writeSave();
    G.state = 'clear';
    if (typeof onGameClear === 'function') onGameClear();
  } else {
    msg('보스 격파!', '#ffd76a', '빛의 문으로 들어가 다음 층へ');
  }
}

/* ───────── 아이템 ───────── */
let UID = 1;
function rollRarity(base, bonus) {
  let r = Math.random() + (bonus || 0);
  if (r > 1.9) return 5;
  if (r > 1.6) return 4;
  if (r > 1.2) return 3;
  if (r > 0.85) return 2;
  if (r > 0.45) return 1;
  return 0;
}
function makeItem(rarity, opts) {
  opts = opts || {};
  const wdef = opts.type ? WP_BY_ID[opts.type] : pick(WEAPONS);
  const awaken = Math.random() < (0.1 + rarity * 0.05);
  const atkBonus = Math.round(wdef.atk * 0.35 * rarity + rarity * 2 + (awaken ? 4 + rarity : 0));
  const prefix = awaken ? pick(PREFIX) : null;
  const name = (prefix ? prefix + ' ' : '') + (rarity >= 3 ? ['고대의 ', '왕실 ', '용의 ', '별의 ', '심연의 '][rarity - 3] || '' : '') + wdef.name;
  return {
    uid: UID++, type: wdef.id, rarity, awaken: !!awaken, atk: atkBonus,
    name, def: wdef
  };
}
function itemPower(it) { return it.def.atk + it.atk; }
function itemPrice(it) { return Math.round((8 + it.rarity * it.rarity * 12 + it.rarity * 14) * (it.awaken ? 1.6 : 1)); }
function dropItem(x, y, opts) {
  opts = opts || {};
  let rarity = opts.minRar != null ? Math.max(opts.minRar, rollRarity(0, rarityBonus())) : rollRarity(0, rarityBonus());
  rarity = Math.min(5, rarity);
  const it = makeItem(rarity, opts);
  G.pickups.push({
    x, y, vx: rand(-45, 45), vy: rand(-60, -20), z: 8, vz: rand(40, 90),
    kind: 'weapon', item: it, rarity, t: 0, magnet: false, landed: false, bob: Math.random() * 6
  });
  return it;
}
function dropLoot(x, y, kind, value) {
  if (kind === 'coin') value = Math.floor(value * (1 + G.floor * 0.25));
  G.pickups.push({
    x, y, vx: rand(-50, 50), vy: rand(-55, -15), z: 6, vz: rand(35, 80),
    kind, value: value || 1, t: 0, magnet: false, landed: false, bob: Math.random() * 6
  });
}
function rarityBonus() {
  let b = 0;
  const c = typeof CH_DEF === 'function' ? CH_DEF() : null;
  if (c && c.id === 'hunter') b += 0.16;
  if (c && c.id === 'hunter' && SAVE.asc.hunter) b += 0.1;
  b += (SAVE.up.magnet || 0) * 0.01;
  return b + Math.min(0.45, G.floor * 0.045);
}
