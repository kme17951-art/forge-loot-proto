'use strict';
/* ═══════════════════════════════════════════════════════════════
   코어 · 8:8 오토배틀 · 스테이지 방치 파밍 · 투기장
   ═══════════════════════════════════════════════════════════════ */
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

const V = { w: 360, h: 240, scale: 3, cssW: 0, cssH: 0, dpr: 1, res: 1 };  // res = 캔버스 백킹 스토어 고해상도 배율(고해상도 DPR 스케일링)
const LAYOUT = { hud: 40, field: { x: 0, y: 40, w: 360, h: 150 }, bench: { x: 0, y: 190, w: 360, h: 50 }, portrait: true };

function resize() {
  const cssW = Math.max(240, Math.floor(window.innerWidth));
  const cssH = Math.max(240, Math.floor(window.innerHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  V.cssW = cssW; V.cssH = cssH; V.dpr = dpr;
  // 픽셀 배율: 넓은 전장(가상 480×300 내외)이 나오도록 배율을 낮춤 (정수배)
  const portraitPhone = cssW < Math.min(600, cssH * 0.9);
  let s;
  if (portraitPhone) s = 2;                                   // 세로 모바일: 기존 픽셀 밀도 유지
  else s = Math.round(Math.min(cssW / 460, cssH / 280));
  s = Math.max(2, Math.min(5, s));
  V.scale = s;
  V.w = Math.floor(cssW / s);
  V.h = Math.floor(cssH / s);
  // 고해상도 DPR 스케일링: 백킹 스토어를 CSS px × devicePixelRatio × 슈퍼샘플(최소 1.5배)로 잡아
  // 저해상도 가상 픽셀 그리드의 뭉개짐 없이 HD 스탠딩 일러스트를 선명하게 그린다.
  const hd = Math.max(dpr, 1.5);
  V.res = hd;
  cv.width = Math.max(1, Math.floor(cssW * hd));
  cv.height = Math.max(1, Math.floor(cssH * hd));
  cv.style.width = cssW + 'px';
  cv.style.height = cssH + 'px';
  ctx.setTransform(hd * s, 0, 0, hd * s, 0, 0);
  ctx.imageSmoothingEnabled = true;          // 고화질 SD 일러스트 선명 렌더링(스무딩 ON)
  ctx.imageSmoothingQuality = 'high';
  computeLayout();
  rescaleBattle();
}
function computeLayout() {
  const W = V.w, H = V.h;
  const hud = 26;                                             // 슬림 상단 HUD (궁극기 스트립 제거 — 게이지는 하단 덱 카드에 통합)
  const portrait = W < H * 1.2;
  LAYOUT.portrait = portrait;
  LAYOUT.hud = hud;
  if (portrait) {
    const benchH = Math.min(96, Math.max(84, Math.round(H * 0.215)));
    LAYOUT.field = { x: 0, y: hud, w: W, h: H - hud - benchH };
    LAYOUT.bench = { x: 0, y: H - benchH, w: W, h: benchH };
  } else {
    const benchH = 46;                                        // 하단 덱 바 (이름표 + 궁극기 게이지 통합)
    LAYOUT.field = { x: 0, y: hud, w: W, h: H - hud - benchH };
    LAYOUT.bench = { x: 0, y: H - benchH, w: W, h: benchH };
  }
  // 전장 캐릭터 배율: 전장 폭이 넓을수록 1.0(44px 도트), 좁으면 살짝 축소해 16명이 겹치지 않게
  const f = LAYOUT.field;
  LAYOUT.battleScale = portrait ? clamp(f.w / 260, 0.62, 0.86) : clamp(f.w / 520, 0.74, 1.0);
  LAYOUT.rowYs = [0.2, 0.4, 0.6, 0.81];
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

/* ───────── 저장 ───────── */
const SAVE_KEY = 'forge-loot-autobattle-v1';
const defaultSave = () => ({
  gold: 120, inv: [], equip: {},
  roster: { smith: 2, guardian: 1, wanderer: 1, moonElf: 0, saintess: 0, pyromancer: 0 },
  team: ['smith', 'guardian', 'wanderer', 'moonElf', 'saintess', 'pyromancer'],
  stage: 1, best: 1, asc: {}, rank: 0, wins: 0, losses: 0,
  fusions: 0, muted: false, lastSeen: Date.now(), totalGold: 0, bossKills: 0,
  arenaWins: 0, essence: 0, recruits: 0,
  tickets: 0, buffs: { atk: 0, hp: 0, spd: 0, crit: 0 }, autoReward: false, tacticalCount: 0,
  autoEquip: true, autoDeploy: true, autoUlt: true, newChars: {}, stars: {}, blessing: 0, seenChars: {}, summons: 0,
  shards: 0, training: { atk: 0, hp: 0, crit: 0, drop: 0 }, sigSeen: {}, rows: {},
  prepTimer: true, cells: {}, traits: {}
});
let SAVE = defaultSave();
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d && typeof d === 'object') {
      SAVE = Object.assign(defaultSave(), d);
      if (!Array.isArray(SAVE.team)) SAVE.team = defaultSave().team;
      if (!SAVE.roster || typeof SAVE.roster !== 'object') SAVE.roster = defaultSave().roster;
      SAVE.team = SAVE.team.filter(id => SAVE.roster[id] != null);
      if (!Array.isArray(SAVE.inv)) SAVE.inv = [];
      if (!SAVE.equip) SAVE.equip = {};
      if (!SAVE.buffs || typeof SAVE.buffs !== 'object') SAVE.buffs = { atk: 0, hp: 0, spd: 0, crit: 0 };
      SAVE.buffs = Object.assign({ atk: 0, hp: 0, spd: 0, crit: 0 }, SAVE.buffs);
      SAVE.tickets = SAVE.tickets || 0;
      if (SAVE.autoEquip == null) SAVE.autoEquip = true;
      if (SAVE.autoDeploy == null) SAVE.autoDeploy = true;
      if (SAVE.autoUlt == null) SAVE.autoUlt = true;
      if (!SAVE.newChars || typeof SAVE.newChars !== 'object') SAVE.newChars = {};
      if (!SAVE.stars || typeof SAVE.stars !== 'object') SAVE.stars = {};
      if (!SAVE.seenChars || typeof SAVE.seenChars !== 'object') SAVE.seenChars = {};
      if (SAVE.blessing == null) SAVE.blessing = 0;
      if (SAVE.shards == null) SAVE.shards = 0;
      if (!SAVE.training || typeof SAVE.training !== 'object') SAVE.training = { atk: 0, hp: 0, crit: 0, drop: 0 };
      SAVE.training = Object.assign({ atk: 0, hp: 0, crit: 0, drop: 0 }, SAVE.training);
      if (!SAVE.sigSeen || typeof SAVE.sigSeen !== 'object') SAVE.sigSeen = {};
      if (!SAVE.rows || typeof SAVE.rows !== 'object') SAVE.rows = {};
      if (SAVE.prepTimer == null) SAVE.prepTimer = true;
      if (!SAVE.cells || typeof SAVE.cells !== 'object') SAVE.cells = {};
      if (!SAVE.traits || typeof SAVE.traits !== 'object') SAVE.traits = {};
      // 이미 보유 중인 캐릭터는 도감 해금 상태로
      for (const id in SAVE.roster) if (CH_BY_ID[id]) SAVE.seenChars[id] = 1;
      ensureTraits();                     // R9 호환: 성격·특성이 없는 기존 영웅에 자동 부여
      // 구버전 저장 마이그레이션: 단일 무기 슬롯(SAVE.equip[cid] = uid) → { weapon: uid }
      for (const cid in SAVE.equip) {
        const v = SAVE.equip[cid];
        if (v == null) { delete SAVE.equip[cid]; continue; }
        if (typeof v !== 'object') SAVE.equip[cid] = { weapon: parseInt(v) };
      }
      // 구버전 장비: slot 없으면 weapon 으로 보정
      for (const it of SAVE.inv) {
        if (!it.slot) it.slot = 'weapon';
        if (it.plus == null) it.plus = 0;
        if (it.slot === 'weapon' && it.crit == null) it.crit = 0;
        if (it.slot === 'armor' && it.hp == null) it.hp = 30 + (it.rarity || 0) * 20;
        if (it.slot === 'accessory' && it.val == null) { it.stat = it.stat || 'crit'; it.val = 0.02 + (it.rarity || 0) * 0.01; }
      }
    }
  } catch (e) { }
}
function writeSave() {
  SAVE.lastSeen = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { }
}
loadSave();
UID = Math.max(1, SAVE.inv.reduce((m, i) => Math.max(m, i.uid || 0), 0) + 1);

/* ───────── 상태 ───────── */
const G = {
  screen: 'battle',      // battle | roster | forge | arena
  modal: null,           // equip | item | help | result | reset
  speed: 1, auto: true,
  t: 0, msg: null, msgT: 0,
  battle: null, stage: 1, mode: 'stage', vs: null,
  drops: [], toast: [], shake: 0,
  teamOpen: false, selectedChar: null, forgeSel: [], forgeResult: null,
  arenaOpp: 0, arenaResult: null, introT: 0, lastWinner: null,
  awayGold: 0, bossFlash: 0,
  paused: false, stageBackup: null, charFromRoster: false,
  hitstop: 0, ultBanner: null, ultQueue: [], dim: 0, whiteFlash: 0,
  rewardQueue: [], clearPopup: null, tactical: null, rewardFlash: 0,
  loot: [], zoomPulse: 0, zoom: 1,
  dungeonRun: null, dungeonResult: null, replay: false, farmSel: null,
  prepDrag: null, prepSel: null
};
function msg(text, col, sub) { G.msg = { text, col: col || '#ffd76a', sub: sub || '' }; G.msgT = 2.8; if (typeof UI !== 'undefined' && UI) UI.modalMsg = { text, col: col || '#ffd76a', sub: sub || '', t: 2.6 }; }

/* ───────── 입력 ───────── */
const IN = { x: 0, y: 0, down: false, hot: [], hotPrev: [], hover: null, touch: false, overlayHotFrom: -1, downOnHot: false, lastY: 0, dragY: 0 };
function toLogical(cx, cy) {
  const r = cv.getBoundingClientRect();
  return { x: (cx - r.left) / V.scale, y: (cy - r.top) / V.scale };
}
function hitUI(x, y) {
  const from = IN.overlayHotFrom >= 0 ? IN.overlayHotFrom : 0;
  for (let i = IN.hotPrev.length - 1; i >= from; i--) {
    const b = IN.hotPrev[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}
cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (typeof SFX !== 'undefined') SFX.init();
  IN.touch = e.pointerType === 'touch';
  const p = toLogical(e.clientX, e.clientY);
  IN.down = true; IN.lastY = p.y; IN.dragY = p.y;
  const b = hitUI(p.x, p.y);
  IN.downOnHot = !!b;
  if (b) { onUIClick(b); return; }
  if (handleOverlayClick(p)) return;       // 창이 열려 있으면 배경 클릭은 닫기(또는 무시)
  onFieldClick(p);
});
cv.addEventListener('pointermove', e => {
  const p = toLogical(e.clientX, e.clientY);
  IN.x = p.x; IN.y = p.y;
  if (IN.down && typeof prepPointerMove === 'function') prepPointerMove(p);   // 준비 단계 드래그
  // 캐릭터 상세창 스크롤: 내용 영역을 위아래로 드래그(터치 포함)
  if (IN.down && !IN.downOnHot && isScrollOverlay()) {
    if (Math.abs(p.y - IN.dragY) > 2.5) {
      UI.charScroll = clamp(UI.charScroll - (p.y - IN.lastY), 0, UI.charScrollMax || 0);
    }
  }
  IN.lastY = p.y;
  const b = hitUI(p.x, p.y);
  IN.hover = b ? b.id : null;
  if (b && b.id === 'charSlot') IN.hoverChar = b.data;
});
cv.addEventListener('pointerup', e => { IN.down = false; IN.downOnHot = false; if (typeof prepPointerUp === 'function') prepPointerUp(toLogical(e.clientX, e.clientY), false); });
cv.addEventListener('pointercancel', e => { IN.down = false; IN.downOnHot = false; if (typeof prepPointerUp === 'function') prepPointerUp(toLogical(e.clientX, e.clientY), true); });
// 캔버스 밖에서 버튼을 놓아도 준비 단계 드래그가 끊기지 않게
window.addEventListener('pointerup', e => { if (IN.down || G.prepDrag) { IN.down = false; if (G.prepDrag && typeof prepPointerUp === 'function') prepPointerUp({ x: -9999, y: -9999 }, true); } });
window.addEventListener('pointercancel', () => { if (IN.down || G.prepDrag) { IN.down = false; if (G.prepDrag && typeof prepPointerUp === 'function') prepPointerUp({ x: -9999, y: -9999 }, true); } });
cv.addEventListener('wheel', e => {
  if (isScrollOverlay()) {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : 1;
    UI.charScroll = clamp(UI.charScroll + (e.deltaY * k) / V.scale, 0, UI.charScrollMax || 0);
  }
}, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); toggleSpeed(); }
  if (k === 'escape') {
    if (G.recruitChar) G.recruitChar = null;
    else if (G.rosterOpen || G.screen !== 'battle' || G.modal) closeCurrentOverlay();
  }
  if (k === 'm') { const m = SFX.toggle(); SAVE.muted = m; writeSave(); msg(m ? '소리 꺼짐' : '소리 켜짐', '#9fd0ff'); }
  if (SFX) SFX.init();
});

/* ───────── 유틸 ───────── */
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const hexA = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
};

/* ═════════ 시너지 ═════════ */
function teamTags(team) {
  const counts = {};
  for (const id of team) {
    const c = CH_BY_ID[id];
    if (!c) continue;
    counts[c.tag] = (counts[c.tag] || 0) + 1;
  }
  return counts;
}
function synergyBonus(team) {
  const counts = teamTags(team);
  const out = {
    dmgTaken: 1, atk: 1, atkSpeed: 1, magic: 1, ranged: 1, heal: 1, crit: 0, maxHp: 1, gear: 1, active: [],
    goldMul: 1, lifesteal: 0, roleSyn: [], speciesSyn: [], roleCounts: {}, speciesCounts: {},
    hasBard: team.includes('bard'), hasSmith: team.includes('smith'), hasPaladin: team.includes('paladin'), hasHunter: team.includes('hunter')
  };
  for (const tag in counts) {
    const n = counts[tag], def = TAGS[tag];
    if (!def) continue;
    const t2 = n >= def.tiers[0];
    const t4 = def.tiers[1] && n >= def.tiers[1];
    if (t2) out.active.push({ tag, tier: 1, n });
    if (t4) out.active.push({ tag, tier: 2, n });
    switch (tag) {
      case '수호': if (t4) { out.dmgTaken *= 0.84; out.maxHp *= 1.1; } else if (t2) out.dmgTaken *= 0.92; break;
      case '검사': if (t4) { out.atkSpeed *= 1.22; out.atk *= 1.1; } else if (t2) out.atkSpeed *= 1.1; break;
      case '마법': if (t4) out.magic = 1.45; else if (t2) out.magic = 1.2; break;
      case '궁수': if (t4) out.ranged = 1.35; else if (t2) out.ranged = 1.15; break;
      case '성역': if (t2) { out.dmgTaken *= 0.94; out.heal *= 1.2; } break;
      case '그림자': if (t2) out.crit += 0.12; break;
      case '사제': if (t2) out.heal *= 1.3; break;
      case '단련': if (t2) out.gear *= 1.12; break;
    }
  }
  // ── 직업 시너지 (같은 역할 2/3명+) ──
  const rc = {}, sc = {};
  for (const id of team) {
    const c = CH_BY_ID[id]; if (!c) continue;
    rc[c.role] = (rc[c.role] || 0) + 1;
    const spk = c.species || 'human'; sc[spk] = (sc[spk] || 0) + 1;
  }
  out.roleCounts = rc; out.speciesCounts = sc;
  for (const role in rc) {
    const def = ROLE_SYNERGY[role]; if (!def) continue;
    const n = rc[role];
    const t1 = n >= def.tiers[0], t2 = def.tiers[1] && n >= def.tiers[1];
    if (t1) out.roleSyn.push({ role, tier: 1, n });
    if (t2) out.roleSyn.push({ role, tier: 2, n });
    switch (role) {
      case '전사': if (t2) { out.atk *= 1.16; out.atkSpeed *= 1.06; } else if (t1) out.atk *= 1.07; break;
      case '탱커': if (t2) { out.dmgTaken *= 0.85; out.maxHp *= 1.08; } else if (t1) out.dmgTaken *= 0.93; break;
      case '암살자': if (t2) { out.crit += 0.20; out.atkSpeed *= 1.06; } else if (t1) out.crit += 0.09; break;
      case '궁수': if (t2) out.ranged *= 1.24; else if (t1) out.ranged *= 1.10; break;
      case '마법사': if (t2) out.magic *= 1.32; else if (t1) out.magic *= 1.14; break;
      case '사제': if (t2) { out.heal *= 1.55; out.dmgTaken *= 0.95; } else if (t1) out.heal *= 1.25; break;
      case '성기사': if (t2) { out.dmgTaken *= 0.90; out.heal *= 1.28; } else if (t1) { out.dmgTaken *= 0.95; out.heal *= 1.12; } break;
    }
  }
  // ── 종족 시너지 ──
  for (const spk in sc) {
    const def = SPECIES[spk]; if (!def) continue;
    const n = sc[spk];
    const t1 = n >= def.tiers[0], t2 = def.tiers[1] && n >= def.tiers[1];
    if (t1) out.speciesSyn.push({ species: spk, tier: 1, n });
    if (t2) out.speciesSyn.push({ species: spk, tier: 2, n });
    switch (spk) {
      case 'human': if (t2) { out.goldMul *= 1.30; out.atk *= 1.06; } else if (t1) out.goldMul *= 1.12; break;
      case 'elf': if (t2) { out.crit += 0.22; out.atkSpeed *= 1.08; } else if (t1) out.crit += 0.10; break;
      case 'dragon': if (t2) { out.maxHp *= 1.28; out.atk *= 1.10; } else if (t1) out.maxHp *= 1.12; break;
      case 'beast': if (t2) out.atkSpeed *= 1.22; else if (t1) out.atkSpeed *= 1.10; break;
      case 'undead': if (t2) { out.lifesteal += 0.12; out.atk *= 1.08; } else if (t1) out.lifesteal += 0.05; break;
      case 'spirit': if (t2) out.magic *= 1.40; else if (t1) out.magic *= 1.18; break;
      case 'construct': if (t1) out.dmgTaken *= 0.92; break;
      case 'angel': if (t1) { out.heal *= 1.25; out.dmgTaken *= 0.95; } break;
    }
  }
  return out;
}
/* ═════════ 진형 · 훈련소 · 수집 보너스 ═════════ */
function rowOf(charId) {
  const c = CH_BY_ID[charId]; if (!c) return 'front';
  const r = SAVE.rows && SAVE.rows[charId];
  if (r && ROWS[r]) return r;
  return c.row === 'back' ? 'back' : 'front';
}
function cycleRow(charId) {
  if (!CH_BY_ID[charId] || gradeOf(charId) == null) return null;
  const cur = rowOf(charId);
  const next = ROW_ORDER[(ROW_ORDER.indexOf(cur) + 1) % ROW_ORDER.length];
  if (!SAVE.rows) SAVE.rows = {};
  SAVE.rows[charId] = next;
  writeSave();
  return next;
}
function trainingBonus() {
  const t = SAVE.training || {};
  return { atk: 1 + 0.015 * (t.atk || 0), hp: 1 + 0.015 * (t.hp || 0), crit: 0.004 * (t.crit || 0), drop: 0.01 * (t.drop || 0) };
}
function collectionBonus() {
  const owned = Object.keys(SAVE.roster || {}).filter(id => CH_BY_ID[id]).length;
  const sig = Object.keys(SAVE.sigSeen || {}).filter(id => CH_BY_ID[id]).length;
  const seen = Object.keys(SAVE.seenChars || {}).filter(id => CH_BY_ID[id]).length;
  return {
    owned, seen, sig,
    atk: 1 + owned * 0.01 + sig * 0.025, hp: 1 + owned * 0.01 + sig * 0.025,
    crit: owned * 0.002 + sig * 0.004, drop: sig * 0.015 + seen * 0.004
  };
}
function charLevel(charId) {
  const g = gradeOf(charId);
  const st = Math.min(20, SAVE.stars[charId] || 0);
  return 1 + (g == null ? 0 : g) * 5 + st * 2 + (SAVE.asc[charId] ? 10 : 0);
}

/* ═════════ 영혼 공명석 · 영입/방출 ═════════ */
function gradeOf(charId) {
  const g = SAVE.roster[charId];
  return g == null ? null : clamp(g, 0, GRADES.length - 1);
}
function gradeMul(charId) {
  const g = gradeOf(charId);
  return g == null ? 1 : GRADES[g].mul;
}
function recruitCost() {
  const n = Object.keys(SAVE.roster).length;
  return Math.round(260 + n * 55 + SAVE.stage * 12);
}
/* ───────── ✨ 영혼 소환 (원클릭 랜덤 가챠) ───────── */
const SUMMON_POOL = () => CHARS.filter(c => CH_BY_ID[c.id]);
function summonCost(n) {
  const base = recruitCost();
  return n >= 10 ? Math.round(base * 8.4) : base;
}
function canSummon(n) { return SAVE.gold >= summonCost(n); }
function rollSummonOne() {
  const pool = SUMMON_POOL();
  const c = pool[Math.floor(Math.random() * pool.length)];
  const g = rollGrade();
  const prev = gradeOf(c.id);
  const res = { charId: c.id, grade: g, prev, dup: prev != null, upgraded: false, essence: 0, star: 0 };
  SAVE.seenChars[c.id] = 1;
  if (prev == null) {
    SAVE.roster[c.id] = g;
    ensureTrait(c.id);                              // R9: 새 영웅 성격·특성 부여
    SAVE.newChars[c.id] = 1;
    res.star = 0;
  } else if (g > prev) {
    SAVE.roster[c.id] = g;
    SAVE.newChars[c.id] = 1;                    // 등급 갱신도 NEW 유지
    res.upgraded = true;
    res.essence = 2 + Math.floor((g - prev) * 2);
    SAVE.essence += res.essence;
  } else {
    // 중복 보상: 돌파(★) + 공명 정수
    const st = Math.min(20, (SAVE.stars[c.id] || 0) + 1 + (prev >= 5 ? 1 : 0));
    SAVE.stars[c.id] = st;
    SAVE.newChars[c.id] = 1;                    // 돌파도 NEW 유지
    res.star = st;
    res.essence = 3 + Math.floor(prev * 1.5);
    SAVE.essence += res.essence;
  }
  return res;
}
function doSummon(n) {
  const cnt = n >= 10 ? 10 : 1;
  const cost = summonCost(cnt);
  if (!canSummon(cnt)) { msg('골드 부족', '#ff9a9a', '필요 ' + cost + 'G'); SFX.deny(); return null; }
  SAVE.gold -= cost;
  SAVE.summons = (SAVE.summons || 0) + cnt;
  const results = [];
  for (let i = 0; i < cnt; i++) results.push(rollSummonOne());
  // 자동 편성: 더 강한 캐릭터가 나오면 빈칸/최약체와 교체
  for (const r of results) autoDeployChar(r.charId);
  if (SAVE.autoEquip) autoEquipAll();              // 새 영웅·새 편성에 5슬롯 장비 재배치
  writeSave();
  if (typeof refreshBattleTeam === 'function') refreshBattleTeam();
  G.gacha = { results, t: 0, cost, n: cnt, sayPending: true };   // R9: 결과창을 닫을 때 용병 머리 위 말풍선
  SFX.recruitReveal(results.some(r => r.grade >= 4));
  return results;
}
function canRecruit() {
  return SAVE.gold >= recruitCost();
}
function startRecruit(charId, useTicket) {
  if (SAVE.roster[charId] != null) { msg('이미 영입한 캐릭터', '#ff9a9a', '방출 후 다시 측정할 수 있습니다'); SFX.deny(); return false; }
  const cost = recruitCost();
  if (useTicket) {
    if ((SAVE.tickets || 0) <= 0) { msg('영입권 없음', '#ff9a9a'); SFX.deny(); return false; }
    SAVE.tickets--;
  } else {
    if (SAVE.gold < cost) { msg('골드 부족', '#ff9a9a', '필요 ' + cost + 'G'); SFX.deny(); return false; }
    SAVE.gold -= cost;
  }
  SAVE.recruits++;
  writeSave();
  G.measure = { charId, t: 0, phase: 'charge', grade: -1, cost: useTicket ? 0 : cost, done: false, ticket: !!useTicket };
  G.screen = 'battle';
  SFX.recruitCharge && SFX.recruitCharge();
  return true;
}
function finishMeasure() {
  const m = G.measure;
  if (!m) return;
  const g = rollGrade();
  m.grade = g;
  m.phase = 'reveal';
  m.t = 0;
  SAVE.roster[m.charId] = g;
  ensureTrait(m.charId);                            // R9: 영입 영웅 성격·특성 부여
  SAVE.newChars[m.charId] = 1;                     // NEW 배지 (상세창 열면 해제)
  const dep = autoDeployChar(m.charId);            // 자동 편성: 빈칸 또는 최약체 교체
  m.deployed = dep || null;
  if (SAVE.autoEquip) autoEquipAll();
  writeSave();
  if (typeof refreshBattleTeam === 'function') refreshBattleTeam();
  SFX.recruitReveal && SFX.recruitReveal(g >= 4);
}
function releaseChar(charId) {
  const g = gradeOf(charId);
  if (g == null) return 0;
  const essence = 6 + g * 5 + (SAVE.asc[charId] ? 6 : 0);
  SAVE.essence += essence;
  const gold = Math.round(itemPrice({ rarity: g, awaken: false }) * 0.4);
  SAVE.gold += gold;
  delete SAVE.roster[charId];
  const i = SAVE.team.indexOf(charId);
  if (i >= 0) SAVE.team.splice(i, 1);
  delete SAVE.equip[charId];
  delete SAVE.newChars[charId];
  if (SAVE.traits) delete SAVE.traits[charId];
  writeSave();
  SFX.release && SFX.release();
  msg('방출 완료', '#d38bff', '공명 정수 +' + essence + ' · ' + gold + 'G');
  return essence;
}
function gradeUp(charId, steps) {
  const g = gradeOf(charId);
  if (g == null) return;
  SAVE.roster[charId] = clamp(g + steps, 0, GRADES.length - 1);
}

/* ═════════ R9 성격 · 특성 (SAVE.traits[charId]) ═════════ */
function traitOf(charId) {
  if (!SAVE.traits) SAVE.traits = {};
  const id = SAVE.traits[charId];
  if (traitDef(id)) return TRAITS[id];
  return traitDef(traitDefaultFor(charId));
}
function ensureTrait(charId) {
  if (!SAVE.traits) SAVE.traits = {};
  if (!traitDef(SAVE.traits[charId])) SAVE.traits[charId] = traitDefaultFor(charId);
  return SAVE.traits[charId];
}
function ensureTraits() {
  if (!SAVE.traits || typeof SAVE.traits !== 'object') SAVE.traits = {};
  let changed = false;
  for (const id in SAVE.roster) {
    if (!CH_BY_ID[id]) continue;
    if (!traitDef(SAVE.traits[id])) { SAVE.traits[id] = traitDefaultFor(id); changed = true; }
  }
  return changed;
}
/* 특성 실수치 배율(1=보정 없음). makeAllyUnit · charStatSummary · charPower 가 공용 사용 */
function traitBonusOf(charId) { const t = traitOf(charId); return traitMods(t ? t.id : null); }

/* ═════════ 유닛 생성 ═════════ */
function equipSlotsOf(charId) {
  let v = SAVE.equip[charId];
  if (v == null) { v = {}; SAVE.equip[charId] = v; return v; }
  if (typeof v !== 'object') { v = { weapon: parseInt(v) }; SAVE.equip[charId] = v; }
  return v;
}
function equippedItem(charId, slot) {
  const e = SAVE.equip[charId];
  if (e == null) return null;
  let uid;
  if (typeof e === 'object') uid = e[slot || 'weapon'];
  else uid = (slot && slot !== 'weapon') ? null : e;
  if (uid == null) return null;
  return SAVE.inv.find(i => i.uid === parseInt(uid)) || null;
}
function equipWeaponFor(charId) { return effAtkFor(equippedItem(charId, 'weapon'), charId); }
function equipBonus(charId) {
  const out = { atk: 0, hp: 0, def: 0, crit: 0, spd: 0, mana: 0, drop: 0, sig: false, hpPct: 0, atkPct: 0 };
  const w = equippedItem(charId, 'weapon');
  if (w) {
    out.atk = effAtkFor(w, charId);
    out.crit += w.crit || 0;
    if (w.starFor === charId) { out.sig = true; out.crit += 0.08; out.hpPct += 0.05; }
  }
  const ar = equippedItem(charId, 'armor');
  if (ar) { out.hp += itemHp(ar); out.def += ar.def || 0; out.crit += ar.crit || 0; }
  const ac = equippedItem(charId, 'accessory');
  if (ac) {
    out.crit += ac.crit || 0;
    const v = itemVal(ac);
    if (ac.stat === 'spd') out.spd += v;
    else if (ac.stat === 'mana') out.mana += v;
    else if (ac.stat === 'crit') out.crit += v;
    else if (ac.stat === 'drop') out.drop += v;
  }
  const rs = equippedItem(charId, 'resonance');
  if (rs) {
    out.crit += rs.crit || 0;
    const v = itemVal(rs);
    if (rs.stat === 'spd') out.spd += v;
    else if (rs.stat === 'mana') out.mana += v;
    else if (rs.stat === 'crit') out.crit += v;
  }
  const rl = equippedItem(charId, 'relic');
  if (rl) {
    out.atkPct += itemAtkPct(rl); out.hpPct += itemHpPct(rl);
    out.crit += rl.crit || 0; out.drop += itemVal(rl);
  }
  return out;
}
function charPower(charId) {
  const c = CH_BY_ID[charId]; if (!c) return 0;
  const g = gradeOf(charId);
  const gm = g == null ? 0 : GRADES[g].mul;
  const eb = equipBonus(charId);
  const tb = trainingBonus(), cb = collectionBonus();
  const tb2 = traitBonusOf(charId);
  return Math.round((c.hp * tb2.hpMul * 0.35 * (1 + eb.hpPct) + c.atk * tb2.atkMul * 1.7 * (1 + eb.atkPct) + eb.atk * 0.9 + eb.hp * 0.35) * gm * (isHealerChar(c) ? 1.08 : 1) * (SAVE.asc[charId] ? 1.15 : 1) * tb.atk * cb.atk);
}
/* 자동 편성: 더 높은 등급/전투력 캐릭터 영입 시 빈칸 또는 최약체 교체 (힐러·탱커 균형 보호) */
function autoDeployChar(charId) {
  if (!SAVE.autoDeploy) return null;
  const c = CH_BY_ID[charId]; if (!c) return null;
  SAVE.team = (SAVE.team || []).filter(id => CH_BY_ID[id]);
  if (SAVE.team.includes(charId)) return null;
  if (SAVE.team.length < 8) { SAVE.team.push(charId); return 'fill'; }
  const healerN = SAVE.team.filter(id => isHealerChar(CH_BY_ID[id])).length;
  const tankN = SAVE.team.filter(id => CH_BY_ID[id] && CH_BY_ID[id].role === '탱커').length;
  const newP = charPower(charId);
  const newHeal = isHealerChar(c), newTank = c.role === '탱커';
  let worstId = null, worstScore = 1e9;
  for (const id of SAVE.team) {
    const cd = CH_BY_ID[id]; if (!cd) continue;
    let sc = charPower(id);
    if (isHealerChar(cd) && healerN <= 1) sc *= 1.6;
    if (cd.role === '탱커' && tankN <= 1) sc *= 1.5;
    if (sc < worstScore) { worstScore = sc; worstId = id; }
  }
  if (!worstId) return null;
  let swap = false;
  if (newHeal && healerN === 0) swap = true;
  else if (newTank && tankN === 0) swap = true;
  else if (newP > worstScore) swap = true;
  if (!swap) return null;
  const i = SAVE.team.indexOf(worstId);
  if (i >= 0) SAVE.team.splice(i, 1);
  SAVE.team.push(charId);
  return 'replace:' + worstId;
}
function autoDeployBest() {
  if (!SAVE.autoDeploy) return 0;
  let n = 0;
  const owned = Object.keys(SAVE.roster).filter(id => CH_BY_ID[id]);
  for (let pass = 0; pass < 10; pass++) {
    const bench = owned.filter(id => !SAVE.team.includes(id)).sort((a, b2) => charPower(b2) - charPower(a));
    if (!bench.length) break;
    if (SAVE.team.length < 8) { SAVE.team.push(bench[0]); n++; continue; }
    const weakest = SAVE.team.slice().sort((a, b2) => charPower(a) - charPower(b2))[0];
    const lackHealer = !SAVE.team.some(id => isHealerChar(CH_BY_ID[id]));
    if (charPower(bench[0]) > charPower(weakest) * 1.02 || (isHealerChar(CH_BY_ID[bench[0]]) && lackHealer)) {
      const i = SAVE.team.indexOf(weakest);
      SAVE.team.splice(i, 1); SAVE.team.push(bench[0]); n++;
    } else break;
  }
  if (n) writeSave();
  return n;
}
function isEquippedUid(uid) {
  for (const cid in SAVE.equip) {
    const e = SAVE.equip[cid];
    if (e && typeof e === 'object') { for (const k in e) if (parseInt(e[k]) === uid) return true; }
    else if (parseInt(e) === uid) return true;
  }
  return false;
}
/* 자동 장착: 5슬롯(무기·방어구·장신구·공명석·유물) 전체 재배치.
   실성능 = 전용 무기(+25%/★+35%)·강화 +N·공격·체력·치명·공속·드롭 환산 점수(effPowerFor/itemPower).
   출전 영웅(SAVE.team) 우선으로 슬롯별 최고 장비를 빠짐없이 장착하고, 남는 장비는 대기 영웅에게 배분한다. */
/* 출전 영웅 × 슬롯 장비 최고 배정 (그리디 + 교환/미배정 개선) → chars[i]가 장착할 items 인덱스(-1 없음) */
function matchAutoEquip(chars, items, slot, curUid) {
  const ci = chars.length, ii = items.length;
  const val = (cIdx, iIdx) => iIdx < 0 ? 0 : effPowerFor(items[iIdx], chars[cIdx]);
  const keep = (cIdx, iIdx) => (curUid && curUid[chars[cIdx]] === items[iIdx].uid) ? 1 : 0;
  const pairs = [];
  for (let c = 0; c < ci; c++) for (let i = 0; i < ii; i++) pairs.push([c, i, val(c, i), keep(c, i)]);
  // 성능 내림차순 · 동률이면 이미 그 영웅이 장착 중인 장비 우선(불필요한 교체 방지)
  pairs.sort((a, b2) => (b2[2] - a[2]) || (b2[3] - a[3]));
  const pickC = new Array(ci).fill(-1), pickI = new Array(ii).fill(-1);
  for (const p of pairs) {
    if (p[2] <= 0 || pickC[p[0]] !== -1 || pickI[p[1]] !== -1) continue;
    pickC[p[0]] = p[1]; pickI[p[1]] = p[0];
  }
  for (let pass = 0; pass < 12; pass++) {
    let improved = false;
    // 두 영웅의 장비를 맞바꿔 총 실성능이 오르면 교환
    for (let a = 0; a < ci; a++) for (let b2 = a + 1; b2 < ci; b2++) {
      const ia = pickC[a], ib = pickC[b2];
      if (val(a, ib) + val(b2, ia) > val(a, ia) + val(b2, ib) + 0.5) {
        pickC[a] = ib; pickC[b2] = ia;
        if (ia >= 0) pickI[ia] = b2;
        if (ib >= 0) pickI[ib] = a;
        improved = true;
      }
    }
    // 아직 안 쓰인 더 좋은 장비가 있으면 교체
    for (let a = 0; a < ci; a++) {
      let bestI = -1, bestV = val(a, pickC[a]);
      for (let i = 0; i < ii; i++) {
        if (pickI[i] !== -1) continue;
        const v = val(a, i);
        if (v > bestV + 0.5) { bestV = v; bestI = i; }
      }
      if (bestI >= 0) {
        if (pickC[a] >= 0) pickI[pickC[a]] = -1;
        pickC[a] = bestI; pickI[bestI] = a; improved = true;
      }
    }
    if (!improved) break;
  }
  return pickC;
}
function autoEquipAll() {
  if (!SAVE.autoEquip) return [];
  const owned = Object.keys(SAVE.roster).filter(id => CH_BY_ID[id]);
  const team = (SAVE.team || []).filter(id => CH_BY_ID[id] && SAVE.roster[id] != null).slice(0, 8);
  const teamSet = {};
  team.forEach(id => { teamSet[id] = 1; });
  const bench = owned.filter(id => !teamSet[id]);
  const changes = [];
  for (const slot of SLOT_ORDER) {
    const items = SAVE.inv.filter(x => itemSlotOf(x) === slot);
    const before = {};
    for (const cid of owned) { const cur = equippedItem(cid, slot); before[cid] = cur ? cur.uid : null; }
    const want = {};
    const used = {};
    const pick = matchAutoEquip(team, items, slot, before);
    team.forEach((cid, i) => {
      const it = pick[i] >= 0 ? items[pick[i]] : null;
      want[cid] = it ? it.uid : null;
      if (it) used[it.uid] = 1;
    });
    // 대기 영웅: 남은 장비 중 최고 실성능 하나씩 (없으면 슬롯을 비운다)
    for (const cid of bench) {
      let bestUid = null, bestV = 0;
      for (const it of items) {
        if (used[it.uid]) continue;
        const v = effPowerFor(it, cid);
        if (v > bestV) { bestV = v; bestUid = it.uid; }
      }
      want[cid] = bestUid;
      if (bestUid != null) used[bestUid] = 1;
    }
    for (const cid of owned) {
      const w = want[cid] == null ? null : want[cid];
      if (w === before[cid]) continue;
      const slots = equipSlotsOf(cid);
      if (w == null) delete slots[slot];
      else slots[slot] = w;
      const it = w == null ? null : (items.find(x => x.uid === w) || null);
      changes.push({ charId: cid, slot, item: it, prev: before[cid], team: !!teamSet[cid] });
    }
  }
  if (changes.length) writeSave();
  return changes;
}
/* 하위 호환: 변경된 슬롯 개수 */
function autoEquipBestAll() {
  return autoEquipAll().length;
}
/* 새로 얻은 장비(it)가 자동 장착됐는지 확인해 {charId, slot} 반환 (드롭 메시지용) */
function autoEquipItem(it) {
  if (!SAVE.autoEquip || !it) return null;
  if (isEquippedUid(it.uid)) return null;
  const changes = autoEquipAll();
  const hit = changes.find(c => c.item && c.item.uid === it.uid);
  return hit ? { charId: hit.charId, slot: hit.slot } : null;
}

function makeAllyUnit(charId, slotIndex, syn, ghost) {
  const c = CH_BY_ID[charId];
  if (!c) return null;
  const asc = !ghost && !!SAVE.asc[charId];
  const gm = ghost ? 1 : gradeMul(charId);
  const buffs = ghost ? {} : (SAVE.buffs || {});
  const eb = ghost ? { atk: 0, hp: 0, def: 0, crit: 0, spd: 0, mana: 0, drop: 0, sig: false, hpPct: 0, atkPct: 0 } : equipBonus(charId);
  const starN = ghost ? 0 : Math.min(20, SAVE.stars[charId] || 0);
  const starMul = 1 + 0.03 * starN;
  const tb = ghost ? { atk: 1, hp: 1, crit: 0, drop: 0 } : trainingBonus();
  const cb = ghost ? { atk: 1, hp: 1, crit: 0, drop: 0 } : collectionBonus();
  const trId = ghost ? null : ensureTrait(charId);
  const trm = traitMods(trId);                         // R9 성격·특성 소폭 보정
  const gear = eb.atk * syn.gear * gm * (syn.hasSmith ? 1.08 : 1);
  const magicMul = c.range > 40 ? syn.magic : 1;
  const rangedMul = c.range > 40 ? (syn.ranged || 1) : 1;
  let maxHp = (c.hp * syn.maxHp * gm * (asc ? 1.08 : 1) * (1 + 0.10 * (buffs.hp || 0)) + eb.hp) * (1 + (eb.hpPct || 0)) * starMul * tb.hp * cb.hp * trm.hpMul;
  let atk = (c.atk * gm + gear) * syn.atk * magicMul * rangedMul * (asc ? 1.1 : 1) * (1 + 0.08 * (buffs.atk || 0)) * (syn.hasBard ? 1.08 : 1) * (eb.sig ? 1.05 : 1) * (1 + (eb.atkPct || 0)) * starMul * tb.atk * cb.atk * trm.atkMul;
  let cdMul = 1 / (syn.atkSpeed * (1 + eb.spd) * (asc && charId === 'hunter' ? 1.25 : 1) * trm.haste);
  let crit = 0.06 + syn.crit + 0.04 * (buffs.crit || 0) + eb.crit + tb.crit + cb.crit + trm.critAdd;
  let dmgTakenMul = (charId === 'guardian' ? 0.8 : 1) * (asc && charId === 'paladin' ? 0.88 : 1) * syn.dmgTaken * (syn.hasPaladin ? 0.95 : 1) * (1 - Math.min(0.5, eb.def)) * trm.dmgTakenMul;
  let speed = c.speed * (c.range > 40 ? 0.8 : 1) * trm.speedMul;
  let range = c.range;
  let lifesteal = syn.lifesteal || 0;
  const rowKey = ghost ? (c.row === 'back' ? 'back' : 'front') : rowOf(charId);
  // ── 캐릭터 고유 패시브 ──
  switch (charId) {
    case 'wanderer': cdMul *= 1 / 1.2; break;
    case 'dragonKnight': dmgTakenMul *= 0.88; break;
    case 'desertAssassin': crit += 0.18; break;
    case 'stoneGolem': maxHp *= 1.4; break;
    case 'moonElf': crit += 0.15; range *= 1.12; break;
    case 'catRogue': speed *= 1.25; dmgTakenMul *= 0.9; break;
    case 'shadowNinja': speed *= 1.2; break;
    case 'steampunkGunner': cdMul *= 1 / 1.35; break;
    case 'bloodAssassin': lifesteal += 0.25; break;
    case 'vampireCount': lifesteal += 0.2; dmgTakenMul *= 0.9; break;
    case 'blossomDancer': cdMul *= 1 / 1.12; break;
  }
  if (asc) {
    switch (charId) {
      case 'gumiho': crit += 0.1; atk *= 1.1; break;
      case 'necromancer': atk *= 1.15; break;
      case 'vampireCount': lifesteal += 0.15; atk *= 1.2; break;
      case 'smith': atk *= 1.2; break;
    }
  }
  cdMul /= (1 + 0.06 * (buffs.spd || 0));
  // ── 진형 보정: 전열(탱킹) / 중열(균형) / 후열(화력) ──
  if (rowKey === 'front') { maxHp *= 1.15; dmgTakenMul *= 0.95; }
  else if (rowKey === 'mid') { atk *= 1.05; cdMul /= 1.05; }
  else if (rowKey === 'back') { atk *= 1.12; crit += 0.05; dmgTakenMul *= 1.05; }
  maxHp = Math.round(maxHp); atk = Math.round(atk);
  return {
    side: 'ally', charId, key: charId + (asc ? '_asc' : ''),
    name: (asc && c.hidden) ? c.hidden.name : c.name, baseName: c.name, tag: c.tag, role: c.role,
    slot: slotIndex, rowKey,
    x: 0, y: 0, tx: 0, ty: 0,
    hp: maxHp, maxHp, atk, range,
    cd: c.cd * cdMul,
    atkCd: rand(0, 0.5), speed,
    row: c.row, ranged: c.range > 40,
    hitFlash: 0, dead: false, deadT: 0, dir: 1, t: rand(0, 3), bob: rand(0, 6),
    cell: ghost ? null : allyCellOf(charId), walk: 0,
    slowT: 0, stunT: 0, castT: 0, atkAnim: 0, hurtT: 0,
    mana: rand(0, 34), manaMax: 100, manaRate: rand(0.86, 1.14) * (1 + eb.mana) * trm.manaMul, skillCd: rand(1.0, 2.4), passiveT: rand(0.5, 2.5), hasteT: 0, guardT: 0, atkUpT: 0,
    crit, dmgTakenMul, lifesteal, dropBonus: (eb.drop || 0) + tb.drop + cb.drop + trm.dropAdd, sigTag: eb.sig, trait: trId, healMul: trm.healMul,
    asc, size: 18, isBoss: false, syn
  };
}
function makeEnemyUnit(key, kind, info, slotIndex, isBoss) {
  if (isBoss) {
    const b = info.boss;
    return {
      side: 'enemy', key: b.sprite, name: b.name, isBoss: true,
      x: 0, y: 0, hp: Math.round(b.hp * (1 + (info.stage - 5) * 0.12)), maxHp: Math.round(b.hp * (1 + (info.stage - 5) * 0.12)),
      atk: Math.round(b.atk * (1 + (info.stage - 5) * 0.1)), range: b.range, cd: b.cd, atkCd: 1.2,
      speed: b.speed, row: 'front', ranged: false, hitFlash: 0, dead: false, deadT: 0,
      dir: -1, t: rand(0, 3), bob: rand(0, 6), slowT: 0, stunT: 0, ultT: 0, ultMax: 999,
      crit: 0.05, dmgTakenMul: 1, size: 42, slot: slotIndex, color: b.color, bossCd: 4.5, castT: 0, atkAnim: 0, hurtT: 0
    };
  }
  const d = ENEMY_DEF[key] || ENEMY_DEF.slime;
  const hp = Math.round(d.hp * info.scale);
  return {
    side: 'enemy', key: d.sprite, name: d.name, isBoss: false,
    x: 0, y: 0, hp, maxHp: hp, atk: Math.round(d.atk * info.scale * 0.85),
    range: d.range, cd: d.cd, atkCd: rand(0.3, 1.2), speed: d.speed,
    row: d.row, ranged: !!d.ranged, hitFlash: 0, dead: false, deadT: 0,
    dir: -1, t: rand(0, 3), bob: rand(0, 6), slowT: 0, stunT: 0, ultT: 0, ultMax: 999,
    crit: 0.05, dmgTakenMul: 1, size: 17, slot: slotIndex, castT: 0, atkAnim: 0, hurtT: 0
  };
}

/* ═════════ 전투 생성 ═════════ */
function startBattle(mode, opts) {
  opts = opts || {};
  const syn = synergyBonus(SAVE.team.filter(id => CH_BY_ID[id]));
  const b = {
    mode, t: 0, over: false, result: null, units: [], projectiles: [], fx: [], texts: [], gained: 0, itemsGained: 0,
    stage: G.stage, syn, info: null, spawnT: 0, wave: 0, introT: 0, vsName: '', phase: 'battle', prepT: 0,
    bubbles: [], focus: null, focusT: 0
  };
  G.battle = b;
  G.prepDrag = null; G.prepSel = null;
  const field = LAYOUT.field;
  if (mode === 'dungeon') {
    return startDungeon(opts.type || 'goblin');
  }
  if (mode === 'stage') {
    const info = stageInfo(G.stage);
    b.info = info;
    b.replay = !!(G.replay && G.stage < SAVE.best);
    // 아군 8
    const team = SAVE.team.filter(id => CH_BY_ID[id]).slice(0, 8);
    team.forEach((id, i) => {
      const u = makeAllyUnit(id, i, syn);
      if (u) { b.units.push(u); placeUnit(u, i, field); }
    });
    // 적
    let idx = 0;
    if (info.boss) {
      const boss = makeEnemyUnit(null, 'boss', info, 0, true);
      b.units.push(boss); placeUnit(boss, 0, field, true);
      idx = 1;
    }
    info.list.forEach((t, i) => {
      const e = makeEnemyUnit(t, 'enemy', info, idx + i, false);
      b.units.push(e); placeUnit(e, idx + i, field);
    });
  } else {
    // 투기장: 고스트 덱
    const opp = GHOST_DECKS[G.arenaOpp % GHOST_DECKS.length];
    b.vsName = opp.name;
    const team = SAVE.team.filter(id => CH_BY_ID[id]).slice(0, 8);
    team.forEach((id, i) => {
      const u = makeAllyUnit(id, i, syn);
      if (u) { b.units.push(u); placeUnit(u, i, field); }
    });
    const syn2 = synergyBonus(opp.deck);
    opp.deck.slice(0, 8).forEach((id, i) => {
      const u = makeAllyUnit(id, i, syn2, true);
      if (u) {
        u.side = 'enemy'; u.dir = -1;
        const pw = opp.power;
        u.maxHp = Math.round(u.maxHp * pw); u.hp = u.maxHp;
        u.atk = Math.round(u.atk * pw);
        b.units.push(u); placeUnit(u, i, field);
      }
    });
  }
  // 준비(prep) 단계: 스테이지·투기장은 전투 전 셀 배치 + 카운트다운 (타이머 OFF면 즉시 전투 시작)
  const wantPrep = (mode === 'stage' || mode === 'arena') && !opts.noPrep && SAVE.prepTimer !== false;
  layoutUnits();
  if (wantPrep) { b.phase = 'prep'; b.prepT = PREP_TIME; b.introT = 0; applyCellsToBattle(); }
  else { b.phase = 'battle'; b.prepT = 0; b.introT = opts.instant ? 0.35 : 0.6; sayOnBattleStart(b, 0.75); }   // R9: 준비 타이머 OFF·던전도 전투 시작 말풍선
  return b;
}
/* ═════════ 특수 파밍 던전 3종 ═════════ */
function startDungeon(type) {
  const def = DUNGEONS[type]; if (!def) return null;
  const syn = synergyBonus(SAVE.team.filter(id => CH_BY_ID[id]));
  const best = Math.max(1, SAVE.best || 1);
  const b = {
    mode: 'dungeon', t: 0, over: false, result: null, units: [], projectiles: [], fx: [], texts: [], gained: 0, itemsGained: 0,
    stage: best, syn, info: null, spawnT: 0, wave: 0, introT: 1.1, vsName: def.name, phase: 'battle', prepT: 0,
    bubbles: [], focus: null, focusT: 0,
    dungeon: { type, def, time: def.time, kills: 0, wave: 0, waves: def.waves, spawnT: 0.8, tier: best, clearT: null }
  };
  G.battle = b; G.mode = 'dungeon'; G.dungeonRun = type; G.dungeonResult = null;
  G.prepDrag = null; G.prepSel = null;
  const field = LAYOUT.field;
  const team = SAVE.team.filter(id => CH_BY_ID[id]).slice(0, 8);
  team.forEach((id, i) => { const u = makeAllyUnit(id, i, syn); if (u) { b.units.push(u); placeUnit(u, i, field); } });
  b.info = {
    stage: best, isBoss: false, name: def.name, list: [], dropChance: 0.1,
    scale: Math.pow(1.15, Math.min(18, best - 1)) * 0.85,
    gold: Math.round((10 + best * 3) * (type === 'goblin' ? 1.7 : 0.75))
  };
  spawnDungeonWave(b);
  layoutUnits();
  sayOnBattleStart(b, 1.25);
  return b;
}
function spawnDungeonWave(b) {
  const d = b.dungeon; if (!d) return;
  const field = LAYOUT.field, best = d.tier;
  const push = (e, slot, isBoss) => { if (!e) return; b.units.push(e); placeUnit(e, slot, field, isBoss); };
  if (d.type === 'goblin') {
    for (let i = 0; i < 6; i++) {
      const e = makeEnemyUnit('goblin', 'enemy', b.info, i, false);
      e.hp = e.maxHp = Math.round(e.maxHp * (0.55 + d.wave * 0.28));
      e.atk = Math.round(e.atk * 0.7);
      e.speed = e.speed * 1.25; e.name = '황금 고블린'; e.goldGoblin = true;
      push(e, i, false);
    }
  } else if (d.type === 'mine') {
    for (let i = 0; i < 6; i++) {
      const key = i % 2 ? 'skeleton' : 'wolf';
      const e = makeEnemyUnit(key, 'enemy', b.info, i, false);
      e.hp = e.maxHp = Math.round(e.maxHp * (1.5 + d.wave * 0.3));
      e.atk = Math.round(e.atk * 0.75);
      e.name = i % 2 ? '수정 골렘' : '광석 늑대';
      push(e, i, false);
    }
  } else {
    const bossDef = BOSSES[(Math.max(0, best - 1)) % BOSSES.length];
    const info = { stage: 5 + best, boss: bossDef, scale: b.info.scale, gold: b.info.gold };
    const boss = makeEnemyUnit(null, 'boss', info, 0, true);
    boss.hp = boss.maxHp = Math.round(boss.maxHp * 1.15);
    boss.name = bossDef.name + ' · 시련';
    push(boss, 0, true);
    for (let i = 0; i < 4; i++) { push(makeEnemyUnit('skeleton', 'enemy', b.info, 1 + i, false), 1 + i, false); }
  }
  d.wave++;
  d.clearT = null;
  d.spawnT = 0.9;
}
function slotPos(side, slotIndex, field, isBoss, rowKey) {
  const rowIdx = slotIndex % 4;
  const rk = rowKey || (slotIndex < 4 ? 'front' : 'back');
  const depth = rk === 'front' ? 0 : rk === 'mid' ? 1 : 2;
  let fx, fy;
  if (side === 'ally') fx = 0.34 - depth * 0.09;
  else fx = 0.66 + depth * 0.09;
  if (isBoss) { fx = 0.74; fy = 0.5; }
  else { fx += (rowIdx - 1.5) * 0.012 * (depth + 1); fy = (LAYOUT.rowYs || [0.2, 0.4, 0.6, 0.81])[rowIdx]; }
  return { x: field.x + field.w * fx, y: field.y + field.h * fy };
}

/* ═════════ 롤체식 셀 격자 배치 · 준비 타이머 ═════════ */
const PREP_TIME = 10;
const GRID_COLS = 4, GRID_ROWS = 4;
/* 아군 진영(전장 왼쪽 절반)의 4행×4열 셀 격자 기하 */
function prepGrid(field) {
  const f = field || LAYOUT.field;
  const g = { x: f.x + f.w * 0.015, y: f.y + f.h * 0.045, w: f.w * 0.468, h: f.h * 0.84, cols: GRID_COLS, rows: GRID_ROWS };
  g.cw = g.w / g.cols; g.ch = g.h / g.rows;
  return g;
}
/* 셀 (r,c) → 유닛 발 기준 좌표 (r=0 위쪽 후방, c=3 중앙에 가장 가까운 전방 열) */
function cellBasePos(r, c, field) {
  const g = prepGrid(field);
  return { x: g.x + (c + 0.5) * g.cw, y: g.y + (r + 0.5) * g.ch + g.ch * 0.14 };
}
function cellAtPoint(p) {
  const g = prepGrid();
  if (p.x < g.x || p.x > g.x + g.w || p.y < g.y || p.y > g.y + g.h) return null;
  return { r: clamp(Math.floor((p.y - g.y) / g.ch), 0, g.rows - 1), c: clamp(Math.floor((p.x - g.x) / g.cw), 0, g.cols - 1) };
}
function defaultCellCol(charId) {
  const rk = rowOf(charId);
  if (rk === 'front') return GRID_COLS - 1;       // 전열 = 중앙에 가장 가까운 열
  if (rk === 'mid') return GRID_COLS - 2;
  return 1;                                        // 후열 = 뒤쪽 열 (0열은 번호 여유칸)
}
/* 현재 출전 팀의 셀 배치 확정: 저장된 좌표(유효·중복 없음) 우선, 없으면 진형에 맞는 기본 칸 → 저장 */
function resolveTeamCells(team, persist) {
  const ids = (team || SAVE.team).filter(id => CH_BY_ID[id]).slice(0, 8);
  const out = {}, used = {};
  if (!SAVE.cells || typeof SAVE.cells !== 'object') SAVE.cells = {};
  for (const id of ids) {
    const c = SAVE.cells[id];
    if (c && (c.r | 0) >= 0 && (c.r | 0) < GRID_ROWS && (c.c | 0) >= 0 && (c.c | 0) < GRID_COLS) {
      const k = (c.r | 0) + ',' + (c.c | 0);
      if (!used[k]) { used[k] = id; out[id] = { r: c.r | 0, c: c.c | 0 }; }
    }
  }
  for (const id of ids) {
    if (out[id]) continue;
    const pref = defaultCellCol(id);
    const colsOrder = [pref, pref - 1, pref + 1, GRID_COLS - 1, GRID_COLS - 2, 0, 1, 2, 3].filter((v, i, a) => v >= 0 && v < GRID_COLS && a.indexOf(v) === i);
    let placed = null;
    for (const cv of colsOrder) {
      for (let rv = 0; rv < GRID_ROWS && !placed; rv++) if (!used[rv + ',' + cv]) placed = { r: rv, c: cv };
      if (placed) break;
    }
    if (!placed) placed = { r: 0, c: 0 };
    used[placed.r + ',' + placed.c] = id; out[id] = placed;
  }
  if (persist !== false) {
    let dirty = false;
    for (const id of ids) {
      const o = SAVE.cells[id];
      if (!o || (o.r | 0) !== out[id].r || (o.c | 0) !== out[id].c) { SAVE.cells[id] = { r: out[id].r, c: out[id].c }; dirty = true; }
    }
    if (dirty) writeSave();
  }
  return out;
}
function allyCellOf(charId) {
  const m = resolveTeamCells(SAVE.team);
  return m[charId] || { r: 0, c: 0 };
}
function cellOccupant(cells, r, c, exceptId) {
  for (const id in cells) if (id !== exceptId && cells[id].r === r && cells[id].c === c) return id;
  return null;
}
/* 셀 배치 변경: 빈 칸이면 이동, 다른 영웅이 있으면 자리 교환 → 저장 + 전장(준비 단계) 즉시 반영 */
function setAllyCell(charId, r, c) {
  if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) return false;
  const cells = resolveTeamCells(SAVE.team);
  const cur = cells[charId];
  if (!cur || (cur.r === r && cur.c === c)) return false;
  const occ = cellOccupant(cells, r, c, charId);
  SAVE.cells[charId] = { r, c };
  if (occ) SAVE.cells[occ] = { r: cur.r, c: cur.c };
  writeSave();
  applyCellsToBattle();
  return true;
}
function applyCellsToBattle() {
  const b = G.battle; if (!b) return;
  const field = LAYOUT.field, cells = resolveTeamCells(SAVE.team);
  for (const u of b.units) {
    if (u.side !== 'ally' || !u.charId || u.isBoss) continue;
    const c = cells[u.charId]; if (!c) continue;
    u.cell = { r: c.r, c: c.c };
    const p = cellBasePos(c.r, c.c, field);
    u.homeX = p.x; u.homeY = p.y;
    if (b.phase === 'prep') { u.x = p.x; u.y = p.y; }
  }
}
/* 유닛의 진영 시작 위치: 아군은 배치된 셀, 그 외(적·보스·소환체)는 기존 진형 슬롯 */
function unitHomePos(u, field) {
  if (u.side === 'ally' && u.cell && !u.isBoss) return cellBasePos(u.cell.r, u.cell.c, field);
  return slotPos(u.side, u.slot, field, u.isBoss, u.rowKey);
}
function beginBattlePhase(b) {
  if (!b || b.phase !== 'prep') return;
  b.phase = 'battle'; b.prepT = 0; b.introT = 0.5;
  G.prepDrag = null; G.prepSel = null;
  sayOnBattleStart(b, 0.3);              // R9: 전투 시작 — 일부 아군 머리 위 짧은 말풍선
}
function startPrepNow() {
  const b = G.battle;
  if (b && b.phase === 'prep') beginBattlePhase(b);
}
function placeUnit(u, slotIndex, field, isBoss) {
  const p = unitHomePos(u, field);
  u.x = p.x; u.y = p.y;
  u.homeX = p.x; u.homeY = p.y;
}
function layoutUnits() {
  if (!G.battle) return;
  const field = LAYOUT.field;
  for (const u of G.battle.units) {
    const p = unitHomePos(u, field);
    if (u.dead) { u.x = p.x; u.y = p.y; continue; }
    if (u.homeX == null) { u.x = p.x; u.y = p.y; }
    u.homeX = p.x; u.homeY = p.y;
  }
}
function rescaleBattle() {
  if (!G.battle) return;
  const field = LAYOUT.field;
  for (const u of G.battle.units) {
    const p = unitHomePos(u, field);
    if (u.homeX == null) { u.x = p.x; u.y = p.y; }
    else {
      const dx = u.x - u.homeX, dy = u.y - u.homeY;
      u.homeX = p.x; u.homeY = p.y;
      u.x = p.x + dx; u.y = p.y + dy;
    }
  }
}

/* ═════════ 전투 업데이트 ═════════ */
/* ═════════ 전투 업데이트 ═════════ */
function aliveOf(b, side) { return b.units.filter(u => u.side === side && !u.dead); }
function chooseTarget(b, u) {
  const foes = aliveOf(b, u.side === 'ally' ? 'enemy' : 'ally');
  if (!foes.length) return null;
  // R9 수동 개입: 아군은 🎯 집중 대상이 살아 있으면 그 적을 최우선으로 노린다
  if (u.side === 'ally') {
    const ft = focusTargetOf(b);
    if (ft) return ft;
  }
  // 탱커 도발: 적은 수호 태그 아군을 우선
  if (u.side === 'enemy') {
    const tank = foes.find(f => f.tag === '수호' || f.charId === 'guardian');
    if (tank && Math.random() < 0.55) return tank;
  }
  if (u.isBoss) return foes[Math.floor(Math.random() * foes.length)];
  let best = null, bd = 1e9;
  for (const f of foes) {
    const dx = f.x - u.x, dy = (f.y - u.y) * 1.6;
    const d = Math.hypot(dx, dy);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}
/* ───────── R9 수동 개입: 적 클릭 집중 공격 (+10% 집중 피해) ───────── */
const FOCUS_DMG_MUL = 1.10;
function focusTargetOf(b) {
  const f = b && b.focus;
  return (f && f.side === 'enemy' && !f.dead && f.hp > 0) ? f : null;
}
function setFocusTarget(b, target) {
  if (!b || !target || target.side !== 'enemy' || target.dead) return false;
  if (b.focus === target) {                     // 같은 적을 다시 누르면 집중 해제
    b.focus = null;
    if (typeof SFX !== 'undefined' && SFX.tap) SFX.tap();
    return false;
  }
  b.focus = target; b.focusT = 0;
  // 아군 캐시 타겟을 비워 다음 프레임부터 집중 대상으로 재지정
  for (const u of b.units) if (u.side === 'ally' && !u.dead && u.target !== target) u.target = null;
  fxRing(b, target.x, target.y - 8, '#ffd76a', 4, 24, 0.42, 2);
  if (typeof SFX !== 'undefined' && SFX.tap) SFX.tap();
  return true;
}
function hitstop(sec) { G.hitstop = Math.min(0.11, Math.max(G.hitstop || 0, sec)); }
function shake(v) { G.shake = Math.min(11, Math.max(G.shake || 0, v)); }
function gainMana(u, amt) { if (u && u.charId && !u.dead) u.mana = Math.min(u.manaMax || 100, (u.mana || 0) + amt); }
function distOf(a, b2) { return Math.hypot(a.x - b2.x, a.y - b2.y); }
function oppSide(side) { return side === 'ally' ? 'enemy' : 'ally'; }
function foesOf(b, u) { return aliveOf(b, oppSide(u.side)); }
function sortByDist(u, arr) { return arr.slice().sort((a, c2) => distOf(u, a) - distOf(u, c2)); }

/* FX 생성 헬퍼 */
function fxRing(b, x, y, col, r0, r1, life, w, delay) { addFx(b, { kind: 'ring', x, y, col, r0: r0 || 4, r1: r1 || 40, life: life || 0.45, w: w || 2, delay: delay || 0, t: 0 }); }
function fxBoom(b, x, y, col, r, life, delay) { addFx(b, { kind: 'boom', x, y, col, r: r || 24, life: life || 0.45, delay: delay || 0, t: 0 }); }
function fxBeam(b, x, y, col, w, life, delay) { addFx(b, { kind: 'beam', x, y, col, w: w || 12, life: life || 0.5, delay: delay || 0, t: 0 }); }
function fxPillar(b, x, y, col, w, h, life, delay) { addFx(b, { kind: 'pillar', x, y, col, w: w || 14, h: h || 90, life: life || 0.6, delay: delay || 0, t: 0 }); }
function fxBigSlash(b, x, y, ang, len, col, thick, life, delay, curve) { addFx(b, { kind: 'bigSlash', x, y, ang, len: len || 120, col, thick: thick || 1, life: life || 0.5, delay: delay || 0, t: 0, curve: curve || 0 }); }
function fxSpark(b, x, y, col, n, speed, life) { addFx(b, { kind: 'spark', x, y, col, n: n || 10, speed: speed || 90, life: life || 0.35, t: 0, seed: Math.random() * 10 }); }
function fxSlash(b, x, y, ang, r, col, life) { addFx(b, { kind: 'slash', x, y, ang, r: r || 15, col: col || '#ffffff', life: life || 0.17, t: 0 }); }
function fxBurst(b, x, y, col, r, delay) { addFx(b, { kind: 'burst', x, y, col, r: r || 18, life: 0.55, delay: delay || 0, t: 0, seed: Math.random() * 10 }); }
function fxFall(b, shape, x, y, col, delay, r) { addFx(b, { kind: 'falling', shape, x, y, col, r: r || 9, life: 0.8, delay: delay || 0, t: 0 }); }
function fxDome(b, x, y, col, r, life, delay) { addFx(b, { kind: 'dome', x, y, col, r: r || 60, life: life || 0.8, delay: delay || 0, t: 0 }); }

function healUnit(b, src, tgt, amount, col) {
  if (!tgt || tgt.dead) return 0;
  if (tgt.hp >= tgt.maxHp - 0.5) return 0;          // 만피 아군에는 숫자·이펙트 남발하지 않음
  if (src && src.side === 'ally' && src.healMul > 1) amount *= src.healMul;   // R9 '다정함' 특성 회복량 보정
  const h = Math.max(1, Math.round(amount));
  const before = tgt.hp;
  tgt.hp = Math.min(tgt.maxHp, tgt.hp + h);
  const gained = Math.max(1, Math.round(tgt.hp - before));
  const c = col || '#7cf07c';
  addText(b, tgt.x + rand(-2, 2), tgt.y - (tgt.size || 18) - 9, '+' + gained, c, 2);
  addFx(b, { kind: 'heal', x: tgt.x, y: tgt.y - 8, t: 0, life: 0.6, col: c });
  addFx(b, { kind: 'healPlus', x: tgt.x, y: tgt.y - 4, t: 0, life: 0.85, col: c, seed: Math.random() * 10 });
  addFx(b, { kind: 'healPillar', x: tgt.x, y: tgt.y, t: 0, life: 0.6, col: c });
  fxRing(b, tgt.x, tgt.y - 2, c, 3, 22, 0.45, 1.8);
  return h;
}
function summonUnit(b, side, key, x, y, atk, hp, dur) {
  const d = ENEMY_DEF[key] || ENEMY_DEF.skeleton;
  const su = {
    side, charId: null, key: d.sprite, name: d.name, tag: null, role: null, slot: 5,
    x, y, homeX: x, homeY: y, hp, maxHp: hp, atk, range: d.range, cd: d.cd, atkCd: 0.6,
    speed: d.speed * 1.15, row: 'front', ranged: !!d.ranged, hitFlash: 0, dead: false, deadT: 0,
    dir: side === 'ally' ? 1 : -1, t: rand(0, 3), bob: rand(0, 6), slowT: 0, stunT: 0,
    crit: 0.05, dmgTakenMul: 1, size: 16, isBoss: false, summon: true, tempT: dur, mana: 0, manaMax: 0
  };
  b.units.push(su);
  fxRing(b, x, y - 6, '#8fdc6a', 4, 24, 0.45, 2);
  addText(b, x, y - 30, '소환!', '#8fdc6a', 1);
  return su;
}

function updateBattle(dt) {
  const b = G.battle;
  if (!b) return;
  if (b.phase === 'prep') {
    // 준비 단계: 전투 시간·스킬은 흐르지 않고 유닛은 호흡/대기 애니메이션만 재생
    b.prepT = Math.max(0, b.prepT - dt);
    for (const u of b.units) { if (u.dead) continue; u.t += dt; u.bob += dt * 4; }
    if (b.prepT <= 0) beginBattlePhase(b);
    return;
  }
  b.t += dt;
  if (b.introT > 0) { b.introT -= dt; for (const u of b.units) { if (u.dead) continue; u.t += dt; u.bob += dt * 4; } return; }
  const MANA_RATE = 5.2;
  // 유닛
  for (const u of b.units) {
    if (u.dead) { u.deadT += dt; continue; }
    u.t += dt; u.bob += dt * 4;
    u.hitFlash = Math.max(0, u.hitFlash - dt);
    u.hurtT = Math.max(0, (u.hurtT || 0) - dt);
    u.slowT = Math.max(0, u.slowT - dt);
    u.stunT = Math.max(0, u.stunT - dt);
    if (u.castT > 0) u.castT = Math.max(0, u.castT - dt);
    if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt);
    if (u.hasteT > 0) u.hasteT = Math.max(0, u.hasteT - dt);
    if (u.guardT > 0) u.guardT = Math.max(0, u.guardT - dt);
    if (u.atkUpT > 0) u.atkUpT = Math.max(0, u.atkUpT - dt);
    if (u.tempT != null) { u.tempT -= dt; if (u.tempT <= 0) u.hp = 0; }
    u.atkCd = Math.max(0, u.atkCd - dt * (u.slowT > 0 ? 0.7 : 1) * (u.hasteT > 0 ? 1.8 : 1));

    // ── 마나 · 궁극기(마나 100%) · 고유 스킬 · 주기 패시브 ──
    const chdef = u.charId ? CH_BY_ID[u.charId] : null;
    if (chdef) {
      const foesNow = foesOf(b, u);
      if (foesNow.length) {
        u.mana = Math.min(u.manaMax, (u.mana || 0) + dt * MANA_RATE * (u.manaRate || 1));
        u.skillCd -= dt;
        if (u.mana >= u.manaMax) {
          // 궁극기 게이지 100% — 자동 ON이면 자동 발동, OFF면 플레이어 클릭 대기
          if (SAVE.autoUlt && u.stunT <= 0) {
            u.mana = 0;
            castUlt(b, u);
          } else if (u.ultWaitT == null) u.ultWaitT = 0;
        } else if (u.skillCd <= 0 && u.stunT <= 0) {
          u.skillCd = chdef.skill.cd + rand(0, 0.8);
          castSkill(b, u);
        }
      }
      passiveTick(b, u, dt);
    }
    if (u.isBoss) {
      u.bossCd = (u.bossCd == null ? 4.5 : u.bossCd) - dt;
      if (u.bossCd <= 0) { u.bossCd = 5.5 + rand(0, 1.5); bossSkill(b, u); }
    }

    if (u.stunT > 0) continue;
    const target = u.target && !u.target.dead ? u.target : (u.target = chooseTarget(b, u));
    if (!target) { u.state = 'idle'; continue; }
    const dx = target.x - u.x, dy = target.y - u.y;
    const dist = Math.hypot(dx, dy);
    u.dir = dx >= 0 ? 1 : -1;
    const reach = u.range + (target.size || 18) * 0.45;
    if (dist > reach) {
      // 이동
      const sp = u.speed * (u.slowT > 0 ? 0.65 : 1);
      const nx = dx / (dist || 1), ny = dy / (dist || 1);
      u.x += nx * sp * dt;
      u.y += ny * sp * dt * 0.9;
      u.state = 'move';
      u.walk = (u.walk || 0) + dt * 6;
    } else {
      u.state = 'attack';
      if (u.atkCd <= 0) {
        u.atkCd = u.cd;
        u.swing = 0.24;
        u.atkAnim = 0.24;
        if (u.ranged) {
          shoot(b, u, target);
        } else {
          let atkMul = 1;
          if (u.charId === 'fallenAngel' && u.hp < u.maxHp * 0.5) atkMul *= 1.4;
          if (u.atkUpT > 0) atkMul *= 1.35;
          const isCrit = Math.random() < (u.crit || 0.05);
          const dmg = Math.round(u.atk * atkMul * (isCrit ? 2 : 1) * rand(0.92, 1.08));
          dealDamage(b, u, target, dmg, isCrit, 'melee');
          SFX.slash(u.side === 'ally' ? 1.05 : 0.85);
          onBasicHit(b, u, target, dmg);
          if (u.charId === 'valkyrie') {
            for (const f of foesOf(b, u)) if (f !== target && !f.dead && distOf(f, target) < 26 && distOf(f, u) < reach + 22) dealDamage(b, u, f, Math.round(dmg * 0.7), false, 'melee');
          }
        }
      }
    }
    u.swing = Math.max(0, (u.swing || 0) - dt);
    // 이동 범위: 전장 전체 — 중앙선·진영 경계 없이 반대편 원거리까지 자유롭게 파고든다
    const f = LAYOUT.field;
    if (u.isBoss) {
      u.x = clamp(u.x, f.x + 16, f.x + f.w - 16);
      u.y = clamp(u.y, f.y + 14, f.y + f.h - 14);
    } else {
      u.x = clamp(u.x, f.x + 10, f.x + f.w - 10);
      u.y = clamp(u.y, f.y + 12, f.y + f.h - 10);
    }
  }
  // 아군/적군 서로 밀어내기 (뭉침 방지)
  const live = b.units.filter(u => !u.dead);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], c2 = live[j];
      if (a.side !== c2.side) continue;
      const dx = c2.x - a.x, dy = c2.y - a.y;
      const min = (a.size + c2.size) * 0.42;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < min) {
        const push = (min - d) * 0.45;
        a.x -= dx / d * push; a.y -= dy / d * push * 0.8;
        c2.x += dx / d * push; c2.y += dy / d * push * 0.8;
      }
    }
  }
  // 투사체 (+ 잔상 트레일)
  for (const p of b.projectiles) {
    p.t += dt;
    const px0 = p.x, py0 = p.y;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (!p.trail) p.trail = [];
    p.trail.push({ x: px0, y: py0, t: 0 });
    if (p.trail.length > 7) p.trail.shift();
    for (const q of p.trail) q.t += dt;
    const tgt = p.target;
    if (tgt && !tgt.dead) {
      const d = Math.hypot(tgt.x - p.x, tgt.y - p.y);
      if (d < 6 + (tgt.size || 16) * 0.35) {
        p.done = true;
        onProjectileHit(b, p);
      }
    }
    if (p.t > 2.4) p.done = true;
  }
  b.projectiles = b.projectiles.filter(p => !p.done);
  // 이펙트/텍스트
  for (const f of b.fx) f.t += dt;
  b.fx = b.fx.filter(f => f.t < f.life);
  for (const t of b.texts) { t.t += dt; t.y += t.vy * dt; t.vy *= 0.92; }
  b.texts = b.texts.filter(t => t.t < t.life);
  // 사망 정리
  for (const u of b.units) {
    if (!u.dead && u.hp <= 0) { u.dead = true; u.deadT = 0; onUnitDeath(b, u); }
  }
  // 집중 대상이 쓰러지면 집중 해제
  if (b.focus && (b.focus.dead || b.focus.hp <= 0 || b.focus.side !== 'enemy')) b.focus = null;
  if (b.focus) b.focusT = (b.focusT || 0) + dt;
  // 던전: 웨이브 진행 / 제한시간 종료 처리
  if (b.mode === 'dungeon' && b.dungeon && !b.over) {
    const d = b.dungeon;
    if (aliveOf(b, 'ally').length > 0 && aliveOf(b, 'enemy').length === 0) {
      if (d.wave < d.waves) {
        d.spawnT -= dt;
        if (d.spawnT <= 0) spawnDungeonWave(b);
      } else {
        if (d.clearT == null) d.clearT = 0.75;
        d.clearT -= dt;
        if (d.clearT <= 0) { endBattle(b, true); return; }
      }
    }
    if (b.t >= d.time) { endBattle(b, true); return; }
  }
  // 무승부 방지: 45초 경과 시 잔존 체력 비율로 판정
  if (!b.over && b.mode !== 'dungeon' && b.t > 45) {
    const hpA = b.units.filter(u => u.side === 'ally' && !u.dead).reduce((a, u) => a + u.hp / u.maxHp, 0);
    const hpE = b.units.filter(u => u.side === 'enemy' && !u.dead).reduce((a, u) => a + u.hp / u.maxHp, 0);
    endBattle(b, hpA >= hpE);
    return;
  }
  // 승패
  if (!b.over) {
    const a = aliveOf(b, 'ally').length, e = aliveOf(b, 'enemy').length;
    if (b.mode === 'dungeon') { if (a === 0) endBattle(b, false); }
    else if (e === 0) endBattle(b, true);
    else if (a === 0) endBattle(b, false);
  }
}
function shoot(b, u, target) {
  const ang = Math.atan2(target.y - u.y, target.x - u.x);
  let kind = 'arrow';
  if (u.charId === 'pyromancer' || u.charId === 'babyDragon' || u.key === 'imp' || u.key === 'bat') kind = 'fire';
  else if (u.charId === 'frostQueen') kind = 'ice';
  else if (u.charId === 'saintess' || u.charId === 'bard') kind = 'holy';
  else if (u.charId === 'steampunkGunner') kind = 'gun';
  else if (u.charId === 'moonElf') kind = 'moon';
  else if (u.charId === 'pumpkinFairy') kind = 'pumpkin';
  else if (u.charId === 'gumiho' || u.charId === 'siren' || u.charId === 'necromancer' || u.charId === 'vampireCount') kind = 'dark';
  const speed = (kind === 'arrow' || kind === 'moon') ? 250 : kind === 'gun' ? 310 : 190;
  const splash = u.charId === 'pyromancer' ? (u.asc ? 0.45 : 0.3) : u.charId === 'babyDragon' ? 0.25 : 0;
  b.projectiles.push({
    x: u.x + Math.cos(ang) * 6, y: u.y - u.size * 0.55 + Math.sin(ang) * 4,
    vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
    target, owner: u, kind, t: 0, dmg: u.atk, crit: Math.random() < (u.crit || 0.05),
    splash, ang, trail: [], spin: rand(0, 6),
    col: kind === 'fire' ? '#ff8a3a' : kind === 'ice' ? '#8fe4ff' : kind === 'holy' ? '#ffe9a0' : kind === 'moon' ? '#cfe8ff' : kind === 'pumpkin' ? '#ff9a2a' : kind === 'dark' ? '#c07af0' : kind === 'gun' ? '#ffe27a' : '#e8dcc0'
  });
  SFX.shoot(kind);
}
function onProjectileHit(b, p) {
  const tgt = p.target;
  if (!tgt || tgt.dead) return;
  const dmg = Math.round(p.dmg * (p.crit ? 2 : 1) * rand(0.92, 1.08));
  dealDamage(b, p.owner, tgt, dmg, p.crit, 'ranged');
  onBasicHit(b, p.owner, tgt, dmg);
  // 명중 스파크 · 파편
  const col = p.col || '#ffe9a0';
  addFx(b, { kind: 'hitSpark', x: tgt.x, y: tgt.y - 8, col, life: 0.3, t: 0, seed: Math.random() * 10, r: p.crit ? 16 : 11 });
  if (p.kind === 'arrow' || p.kind === 'moon') SFX.arrowHit();
  if (p.kind === 'fire') {
    addFx(b, { kind: 'boom', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.42, r: 26, col: '#ff7a2a' });
    SFX.boom(0.55);
    if (p.owner && p.owner.charId === 'pyromancer') shake(1.4);
    for (const e of aliveOf(b, oppSide(tgt.side))) {
      if (e !== tgt && Math.hypot(e.x - tgt.x, e.y - tgt.y) < 34 && p.splash) {
        dealDamage(b, p.owner, e, Math.round(dmg * p.splash), false, 'magic');
      }
    }
  } else if (p.kind === 'ice') {
    tgt.slowT = 1.6;
    addFx(b, { kind: 'ice', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.5 });
    addFx(b, { kind: 'sigil', x: tgt.x, y: tgt.y + 2, col: '#8fe4ff', life: 0.55, t: 0, r: 20 });
    addFx(b, { kind: 'burst', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.4, r: 15, col: '#d6f4ff', seed: Math.random() * 10 });
    SFX.freeze();
  } else if (p.kind === 'holy') {
    addFx(b, { kind: 'holy', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.45, col: '#ffe9a0' });
    addFx(b, { kind: 'sigil', x: tgt.x, y: tgt.y + 2, col: '#ffe9a0', life: 0.5, t: 0, r: 18 });
  } else if (p.kind === 'dark') {
    addFx(b, { kind: 'burst', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.4, r: 15, col: '#b26bf0', seed: Math.random() * 10 });
    addFx(b, { kind: 'sigil', x: tgt.x, y: tgt.y + 2, col: '#b26bf0', life: 0.5, t: 0, r: 18, rune: true });
  } else if (p.kind === 'pumpkin') {
    addFx(b, { kind: 'boom', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.36, r: 18, col: '#ff9a2a' });
    SFX.boom(0.4);
  }
}
function onBasicHit(b, u, target, dmg) {
  if (!target || target.dead || !u || !u.charId) return;
  const c = u.charId;
  if (c === 'wanderer' && Math.random() < 0.25) dealDamage(b, u, target, Math.round(dmg * 0.7), false, 'melee');
  else if (c === 'twinBlade' && Math.random() < 0.35) dealDamage(b, u, target, Math.round(dmg * 0.6), false, 'melee');
  else if (c === 'shadowNinja' && Math.random() < 0.25) dealDamage(b, u, target, Math.round(dmg * 0.65), false, 'melee');
  if (c === 'frostQueen') target.slowT = Math.max(target.slowT || 0, 1.8);
  if (c === 'blossomDancer') target.slowT = Math.max(target.slowT || 0, 1.4);
  if (c === 'gumiho' && !target.isBoss) {
    const chance = (u.asc && u.side === 'ally') ? 0.35 : 0.2;
    if (Math.random() < chance) { target.stunT = Math.max(target.stunT || 0, 1.2); addText(b, target.x, target.y - target.size - 4, '홀림', '#ffb86a', 1); }
  }
}
const HEAL_KIT = {
  saintess: { cd: 3.0, mul: 2.2, col: '#7cf07c' },
  bard: { cd: 3.4, mul: 1.6, col: '#ffe9a0' },
  valkyrie: { cd: 3.8, mul: 1.7, col: '#ffe27a' },
  paladin: { cd: 4.2, mul: 1.5, col: '#ffe27a' }
};
function passiveTick(b, u, dt) {
  const c = u.charId; if (!c) return;
  u.passiveT = (u.passiveT || 0) + dt;
  const foes = foesOf(b, u);
  if (!foes.length) return;
  const allies = aliveOf(b, u.side);
  // 사제 · 힐러 계열: 주기적으로 체력 비율이 가장 낮은 아군 우선 회복
  const kit = HEAL_KIT[c];
  if (kit) {
    if (u.passiveT >= kit.cd) {
      u.passiveT = 0;
      const hurt2 = allies.filter(a => a.hp < a.maxHp).sort((a, a2) => a.hp / a.maxHp - a2.hp / a2.maxHp)[0];
      if (hurt2) { healUnit(b, u, hurt2, u.atk * kit.mul + hurt2.maxHp * 0.03, kit.col); SFX.heal(); }
    }
    return;
  }
  if (c === 'clockwork' && u.passiveT >= 6) {
    u.passiveT = 0;
    if (u.hp < u.maxHp) { healUnit(b, u, u, u.maxHp * 0.08, '#8ff7ff'); SFX.heal(); }
  } else if (c === 'siren' && u.passiveT >= 4) {
    u.passiveT = 0;
    const f = pick(foes);
    if (f && !f.isBoss) { f.stunT = Math.max(f.stunT || 0, 1.2); addFx(b, { kind: 'ice', x: f.x, y: f.y - 6, t: 0, life: 0.5 }); addText(b, f.x, f.y - f.size - 4, '매혹', '#8ff7ff', 1); SFX.skill('magic'); }
  } else if (c === 'pumpkinFairy' && u.passiveT >= 3) {
    u.passiveT = 0;
    const f = pick(foes);
    if (f) { dealDamage(b, u, f, Math.round(u.atk * 1.2), false, 'magic'); fxBoom(b, f.x, f.y - 8, '#ff9a2a', 18, 0.4); }
  } else if (c === 'dragonborn' && u.passiveT >= 5) {
    u.passiveT = 0;
    const near = sortByDist(u, foes).slice(0, 2);
    for (const f of near) dealDamage(b, u, f, Math.round(u.atk * 0.8), false, 'magic');
    const ang = Math.atan2(near[0].y - u.y, near[0].x - u.x);
    addFx(b, { kind: 'dragonBreath', x: u.x, y: u.y - 12, ang, len: 56, col: '#ff9a3a', life: 0.4, t: 0, small: true });
    SFX.shoot('fire');
  }
}
function dealDamage(b, src, tgt, dmg, crit, kind) {
  let val = dmg;
  // R9 집중 공격: 아군 → 🎯 집중 대상 피해 +10%
  if (src && src.side === 'ally' && dstIsFocus(b, tgt)) val = Math.round(val * FOCUS_DMG_MUL);
  if (tgt.dmgTakenMul) val = Math.round(val * tgt.dmgTakenMul);
  if (tgt.charId === 'abyssWarden' && tgt.hp / tgt.maxHp < 0.3) val = Math.round(val * (tgt.asc ? 0.6 : 0.7));
  if (tgt.guardT > 0) val = Math.round(val * 0.6);
  val = Math.max(1, val);
  tgt.hp -= val;
  tgt.hitFlash = 0.15;
  tgt.hurtT = 0.18;
  const isMagic = kind === 'magic' || kind === 'ult' || kind === 'skill';
  addText(b, tgt.x + rand(-3, 3), tgt.y - (tgt.size || 18) * 1.1, val, crit ? '#ffe27a' : (tgt.side === 'ally' ? '#ff8a8a' : '#ffffff'), crit ? 2 : 1);
  addFx(b, { kind: 'impact', x: tgt.x, y: tgt.y - (tgt.size || 18) * 0.55, col: isMagic ? '#ffd6a8' : '#fff6e8', r: crit ? 15 : 10, life: crit ? 0.24 : 0.17, t: 0 });
  addFx(b, { kind: 'spark', x: tgt.x, y: tgt.y - (tgt.size || 18) * 0.55, col: crit ? '#ffe27a' : '#ffd9a0', n: crit ? 12 : 7, speed: crit ? 145 : 105, life: 0.3, t: 0, seed: Math.random() * 10 });
  if (crit) {
    SFX.crit(); shake(1.5);
    addFx(b, { kind: 'critRing', x: tgt.x, y: tgt.y - 8, col: '#ffe27a', life: 0.34, t: 0, r: 22 });
  } else SFX.hit(kind === 'boss' || kind === 'ult', isMagic);
  hitstop(crit ? 0.03 : 0.012);
  if (src && src.lifesteal && src.side === 'ally') src.hp = Math.min(src.maxHp, src.hp + Math.round(val * src.lifesteal));
  gainMana(src, 2.2);
  if (tgt.hp <= 0) gainMana(src, 5);
  if (tgt.side === 'ally') gainMana(tgt, 2.2);
  if (tgt.isBoss) shake(1);
}
function dstIsFocus(b, tgt) { return !!(b && b.focus && b.focus === tgt && !tgt.dead); }

/* ═════════ 고유 스킬 (쿨다운마다 1회) ═════════ */
function castSkill(b, u) {
  const c = CH_BY_ID[u.charId]; if (!c || !c.skill) return;
  const foes = foesOf(b, u);
  if (!foes.length) return;
  const allies = aliveOf(b, u.side);
  const col = (c.ult && c.ult.col) || '#ffe27a';
  u.castT = 0.34; u.castDur = 0.34; u.castKind = 'skill'; u.swing = 0.22; u.atkAnim = 0.22;
  addText(b, u.x, u.y - (u.size || 18) - 18, '「' + c.skill.name + '」', lighten(col, 0.32), 1);
  const near = sortByDist(u, foes);
  const hit = (f, mul, crit, kind) => { if (!f || f.dead) return; dealDamage(b, u, f, Math.round(u.atk * mul * rand(0.94, 1.06)), crit || Math.random() < (u.crit || 0.05), kind || 'skill'); };
  const splash = (cx, cy, rad, mul, skip) => { for (const f of foesOf(b, u)) { if (f === skip || f.dead) continue; if (Math.hypot(f.x - cx, f.y - cy) < rad) hit(f, mul, false, 'skill'); } };
  const lowest = allies.filter(a => a.hp < a.maxHp).sort((a, a2) => a.hp / a.maxHp - a2.hp / a2.maxHp)[0] || allies[0];
  switch (u.charId) {
    case 'wanderer':
      for (let i = 0; i < 3; i++) { const f = near[i % near.length]; hit(f, 0.85, false, 'melee'); if (f) fxSlash(b, f.x, f.y - 8, rand(-1, 1), 17, '#ffd0c0', 0.18 + i * 0.03); }
      SFX.slash(1.25); SFX.skill('slash'); shake(1.8); break;
    case 'dragonKnight': {
      const t0 = near[0]; hit(t0, 1.55, false, 'melee'); splash(t0.x, t0.y, 30, 0.6, t0);
      const ang = Math.atan2(t0.y - u.y, t0.x - u.x);
      fxBigSlash(b, t0.x, t0.y - 8, ang, 44, col, 0.7, 0.32, 0, 0);
      SFX.slash(0.8); SFX.skill('slash'); shake(2); break;
    }
    case 'twinBlade':
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; hit(f, 1.35, false, 'melee'); if (f) fxSlash(b, f.x, f.y - 8, i ? 0.8 : -0.8, 18, '#ffffff'); }
      fxRing(b, u.x, u.y - 8, col, 3, 24, 0.3, 2);
      SFX.slash(1.1); SFX.skill('slash'); shake(1.8); break;
    case 'desertAssassin':
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; if (!f || f.isBoss) { hit(f, 1.15, false, 'melee'); } else { hit(f, 1.15, false, 'melee'); f.slowT = Math.max(f.slowT || 0, 1.5); } if (f) fxSlash(b, f.x, f.y - 8, rand(-1, 1), 16, '#ffd98a'); }
      SFX.shoot('arrow'); SFX.skill('slash'); break;
    case 'bard':
      for (const a of allies) if (!a.dead) { healUnit(b, u, a, u.atk * 1.8, '#ffe9a0'); a.atkUpT = Math.max(a.atkUpT || 0, 4); }
      fxRing(b, u.x, u.y - 8, col, 4, 46, 0.5, 2);
      addFx(b, { kind: 'notes', x: u.x, y: u.y - 20, col, life: 0.7, t: 0 });
      SFX.heal(); break;
    case 'dragonborn':
      for (let i = 0; i < Math.min(3, near.length); i++) { const f = near[i]; hit(f, 0.95, false, 'magic'); fxBoom(b, f.x, f.y - 8, '#ff9a3a', 18, 0.4, i * 0.04); }
      SFX.boom(0.5); shake(1.6); break;
    case 'pirateCaptain': {
      const t0 = near[0]; hit(t0, 1.9, false, 'skill'); splash(t0.x, t0.y, 28, 0.7, t0);
      fxBoom(b, t0.x, t0.y - 8, '#ffb84a', 26, 0.5); fxFall(b, 'meteor', t0.x, t0.y - 6, '#ffb84a', 0, 7);
      SFX.boom(0.9); shake(2.6); break;
    }
    case 'guardian': {
      let any = false;
      for (const f of foes) if (Math.hypot(f.x - u.x, f.y - u.y) < 40) { hit(f, 1.2, false, 'melee'); f.stunT = Math.max(f.stunT || 0, 1.0); any = true; }
      if (!any) { hit(near[0], 1.2, false, 'melee'); near[0].stunT = Math.max(near[0].stunT || 0, 0.8); }
      fxRing(b, u.x, u.y - 8, col, 6, 40, 0.4, 2.5);
      SFX.shield(); shake(3); break;
    }
    case 'paladin':
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; hit(f, 1.35, false, 'magic'); if (f) fxPillar(b, f.x, f.y - 8, col, 8, 50, 0.4, i * 0.04); }
      if (lowest) healUnit(b, u, lowest, u.atk * 1.3 + lowest.maxHp * 0.04, '#ffe27a');
      SFX.skill('heal'); SFX.heal(); break;
    case 'smith': {
      let any = false;
      for (const f of foes) if (Math.hypot(f.x - u.x, f.y - u.y) < 38) { hit(f, 1.3, false, 'melee'); any = true; }
      if (!any) hit(near[0], 1.3, false, 'melee');
      fxRing(b, u.x, u.y - 8, col, 6, 38, 0.4, 2.5);
      fxBoom(b, u.x + (near[0].x - u.x) * 0.5, u.y - 8, col, 22, 0.4);
      SFX.boom(0.8); shake(3.4); break;
    }
    case 'stoneGolem':
      for (let i = 0; i < Math.min(3, near.length); i++) { const f = near[i]; hit(f, 1.05, false, 'melee'); fxBoom(b, f.x, f.y - 6, '#ffd35a', 18, 0.4, i * 0.05); }
      fxRing(b, near[0].x, near[0].y - 4, '#ffd35a', 4, 34, 0.4, 2.5);
      SFX.boom(0.8); shake(3); break;
    case 'abyssWarden': {
      const t0 = near[0]; hit(t0, 1.5, false, 'magic'); t0.stunT = Math.max(t0.stunT || 0, 1.3);
      addFx(b, { kind: 'vortex', x: t0.x, y: t0.y - 8, r: 22, col, col2: '#e0b0ff', life: 0.5, t: 0 });
      t0.x += (u.x - t0.x) * 0.25; t0.y += (u.y - t0.y) * 0.2;
      SFX.skill('dark'); break;
    }
    case 'clockwork': {
      u.hasteT = 4;
      let any = false;
      for (const f of foes) if (Math.hypot(f.x - u.x, f.y - u.y) < 36) { hit(f, 0.8, false, 'magic'); any = true; }
      fxRing(b, u.x, u.y - 8, col, 4, 36, 0.4, 2);
      fxBoom(b, u.x, u.y - 10, col, 18, 0.35);
      SFX.skill('magic'); break;
    }
    case 'moonElf': {
      const t0 = near[0]; hit(t0, 1.35, false, 'ranged'); splash(t0.x, t0.y, 34, 0.5, t0);
      if (t0 && !t0.isBoss) t0.slowT = Math.max(t0.slowT || 0, 1.0);
      const ang = Math.atan2(t0.y - u.y, t0.x - u.x);
      // 부채꼴 멀티샷 3발 + 관통 달빛 화살
      for (let k = -1; k <= 1; k++) {
        const a2 = ang + k * 0.24;
        addFx(b, { kind: 'moonArrow', x0: u.x, y0: u.y - 10, x1: u.x + Math.cos(a2) * 96, y1: u.y - 10 + Math.sin(a2) * 96, col: '#bfe8ff', life: 0.36, t: 0, delay: 0.03 * (k + 1) });
      }
      addFx(b, { kind: 'pierce', x0: u.x, y0: u.y - 10, x1: t0.x + Math.cos(ang) * 24, y1: t0.y - 10 + Math.sin(ang) * 24, col: '#e8f6ff', life: 0.38, t: 0 });
      fxBigSlash(b, t0.x, t0.y - 8, ang, 34, '#bfe8ff', 0.45, 0.3, 0, 0);
      SFX.shoot('moon'); SFX.skill('magic'); break;
    }
    case 'saintess':
      if (lowest) { healUnit(b, u, lowest, u.atk * 3.2, '#7cf07c'); fxRing(b, lowest.x, lowest.y - 6, '#7cf07c', 4, 24, 0.4, 2); }
      SFX.heal(); break;
    case 'blossomDancer':
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; hit(f, 1.25, false, 'melee'); if (f) { f.slowT = Math.max(f.slowT || 0, 1.6); fxSlash(b, f.x, f.y - 8, rand(-2, 2), 17, '#ffd0e4'); } }
      SFX.slash(1.3); SFX.skill('slash'); break;
    case 'valkyrie': {
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; hit(f, 1.3, false, 'melee'); if (f) fxBigSlash(b, f.x, f.y - 8, Math.atan2(f.y - u.y, f.x - u.x), 26, '#e8f0ff', 0.5, 0.3, 0, 0); }
      if (lowest) healUnit(b, u, lowest, u.atk * 1.25 + lowest.maxHp * 0.04, '#ffe27a');
      SFX.slash(0.85); SFX.skill('slash'); SFX.heal(); break;
    }
    case 'siren': {
      const t0 = near[0]; hit(t0, 0.9, false, 'magic'); t0.stunT = Math.max(t0.stunT || 0, 1.6);
      fxRing(b, t0.x, t0.y - 6, '#8ff7ff', 3, 26, 0.4, 2);
      addText(b, t0.x, t0.y - t0.size - 4, '매혹', '#8ff7ff', 1);
      SFX.skill('magic'); break;
    }
    case 'catRogue':
      for (let i = 0; i < 3; i++) { const f = near[0]; hit(f, 0.62, false, 'melee'); if (f) fxSlash(b, f.x + rand(-3, 3), f.y - 8, -0.9 + i * 0.35, 16, i === 1 ? '#ffffff' : col, 0.16 + i * 0.03); }
      SFX.slash(1.4); SFX.skill('slash'); break;
    case 'babyDragon': {
      const t0 = near[0]; hit(t0, 1.35, false, 'magic'); splash(t0.x, t0.y, 26, 0.45, t0);
      fxBoom(b, t0.x, t0.y - 8, '#ff8a3a', 20, 0.4);
      SFX.boom(0.5); break;
    }
    case 'pumpkinFairy':
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; hit(f, 1.15, false, 'magic'); if (f) fxBoom(b, f.x, f.y - 8, '#ff9a2a', 18, 0.4, i * 0.05); }
      SFX.shoot('pumpkin'); break;
    case 'gumiho': {
      const t0 = near[0]; hit(t0, 1.05, false, 'magic'); t0.stunT = Math.max(t0.stunT || 0, 1.7);
      addFx(b, { kind: 'foxfire', x: u.x, y: u.y - 12, tx: t0.x, ty: t0.y - 8, r: 22, col, life: 0.5, t: 0 });
      addText(b, t0.x, t0.y - t0.size - 4, '홀림', col, 1);
      SFX.skill('magic'); break;
    }
    case 'shadowNinja': {
      const wk = foes.slice().sort((a, a2) => a.hp - a2.hp)[0];
      hit(wk, 2.6, true, 'melee');
      if (wk) fxSlash(b, wk.x, wk.y - 8, rand(-1, 1), 20, '#ffffff', 0.26);
      SFX.crit(); shake(2.4); break;
    }
    case 'bloodAssassin': {
      const t0 = near[0]; hit(t0, 1.6, false, 'melee');
      u.hp = Math.min(u.maxHp, u.hp + Math.round(u.atk * 0.6));
      if (t0) fxSlash(b, t0.x, t0.y - 8, rand(-1, 1), 18, '#ff6a6a', 0.22);
      SFX.skill('dark'); break;
    }
    case 'steampunkGunner':
      for (let i = 0; i < 5; i++) { const f = pick(foes); hit(f, 0.55, false, 'ranged'); if (f) fxSlash(b, f.x + rand(-3, 3), f.y - 8, rand(-0.3, 0.3), 12, '#ffe27a', 0.14 + i * 0.03); }
      SFX.shoot('gun'); SFX.skill('slash'); break;
    case 'pyromancer':
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; hit(f, 1.3, false, 'magic'); splash(f.x, f.y, 24, 0.45, f); fxBoom(b, f.x, f.y - 8, '#ff7a2a', 22, 0.42, i * 0.05); }
      SFX.boom(0.7); shake(1.8); break;
    case 'frostQueen':
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; hit(f, 1.05, false, 'magic'); if (f) { f.stunT = Math.max(f.stunT || 0, 1.4); addFx(b, { kind: 'ice', x: f.x, y: f.y - 6, t: 0, life: 0.5 }); } }
      SFX.freeze(); break;
    case 'necromancer': {
      const dir = u.side === 'ally' ? -1 : 1;
      summonUnit(b, u.side, 'skeleton', clamp(u.x + dir * 14, LAYOUT.field.x + 14, LAYOUT.field.x + LAYOUT.field.w - 14), u.y + rand(-10, 10), Math.round(u.atk * 0.65), Math.round(60 + u.atk * 5), 14);
      SFX.spawn(); break;
    }
    case 'vampireCount': {
      const t0 = near[0]; hit(t0, 1.65, false, 'melee');
      u.hp = Math.min(u.maxHp, u.hp + Math.round(u.atk * 0.8));
      if (t0) fxSlash(b, t0.x, t0.y - 8, rand(-1, 1), 18, '#ff5a7a', 0.22);
      SFX.skill('dark'); break;
    }
    case 'fallenAngel':
      for (let i = 0; i < 2; i++) { const f = near[i % near.length]; hit(f, 1.35, false, 'magic'); if (f) fxSlash(b, f.x, f.y - 8, rand(-1, 1), 18, '#c8a0ff'); }
      SFX.skill('dark'); break;
  }
  gainMana(u, 5);
}

/* ═════════ 플레이어 직접 발동 궁극기 ═════════ */
function fireUlt(charId) {
  const b = G.battle;
  if (!b || b.over) return false;
  const u = b.units.find(x => x.side === 'ally' && x.charId === charId && !x.dead);
  if (!u) return false;
  if ((u.mana || 0) < (u.manaMax || 100)) { msg('게이지 충전 중', '#9fd0ff', Math.round((u.mana || 0)) + '% — 공격·피격으로 차오릅니다'); SFX.deny(); return false; }
  if (u.stunT > 0) { SFX.deny(); return false; }
  u.mana = 0;
  castUlt(b, u);
  return true;
}

/* ═════════ 궁극기 (마나 100% 발동) ═════════ */
function showUltBanner(u, c, col) {
  const role = (typeof cutinRoleOf === 'function') ? cutinRoleOf(c) : 'warrior';
  const bn = { charId: u.charId, charName: u.baseName || c.name, skill: c.ult.name, col, side: u.side, asc: !!u.asc, role, t: 0, dur: 1.35 };
  if (G.ultBanner && G.ultBanner.t < 0.45) { G.ultQueue.push(bn); if (G.ultQueue.length > 3) G.ultQueue.shift(); }
  else G.ultBanner = bn;
}
/* 역할별 궁극기 전장 연출: 회오리 검기 · X 참격 · 화살 세례 · 운석/번개 · 성광 힐 */
function spawnUltRoleFx(b, u, c, col) {
  const role = (typeof cutinRoleOf === 'function') ? cutinRoleOf(c) : 'warrior';
  const foes = foesOf(b, u);
  const cxE = foes.length ? foes.reduce((s2, f) => s2 + f.x, 0) / foes.length : u.x + 60;
  const cyE = foes.length ? foes.reduce((s2, f) => s2 + f.y, 0) / foes.length : u.y;
  if (role === 'mage') {
    // 5각 마법진 + 운석 + 번개 기둥
    addFx(b, { kind: 'sigil', x: cxE, y: cyE + 6, col, life: 1.0, t: 0, r: 62, big: true });
    for (let i = 0; i < 5; i++) {
      const a2 = i * Math.PI * 2 / 5 + rand(-0.2, 0.2);
      const tx = cxE + Math.cos(a2) * rand(18, 54), ty = cyE + Math.sin(a2) * rand(10, 34);
      addFx(b, { kind: 'falling', shape: 'meteor', x: tx, y: ty, col, r: 11, life: 0.7, delay: 0.06 * i, t: 0 });
      addFx(b, { kind: 'bolt', x: tx, y: ty, col, life: 0.34, delay: 0.1 + 0.05 * i, t: 0 });
    }
  } else if (role === 'archer') {
    // 화면을 가로지르는 관통 화살 세례
    for (let i = 0; i < 7; i++) {
      const y0 = LAYOUT.field.y + LAYOUT.field.h * (0.18 + i * 0.1);
      addFx(b, { kind: 'pierce', x0: LAYOUT.field.x + LAYOUT.field.w * 0.98, y0, x1: LAYOUT.field.x + 6, y1: y0 + rand(-10, 10), col, life: 0.3, delay: 0.04 * i, t: 0 });
    }
  } else if (role === 'assassin') {
    // 좌우 엇갈린 X자 참격
    addFx(b, { kind: 'xcross', x: cxE, y: cyE - 8, col, life: 0.55, t: 0, r: 70 });
  } else if (role === 'healer') {
    for (const a2 of aliveOf(b, u.side)) {
      addFx(b, { kind: 'healPillar', x: a2.x, y: a2.y, col, life: 0.9, t: 0 });
      addFx(b, { kind: 'dome', x: a2.x, y: a2.y - 6, r: 22, col, life: 0.9, t: 0 });
    }
  } else {
    // 근접/탱커: 거대 회오리 검기 + 대지 균열
    addFx(b, { kind: 'whirl', x: u.x + (cxE - u.x) * 0.55, y: (u.y + cyE) / 2 - 6, col, life: 0.85, t: 0, r: 62 });
    addFx(b, { kind: 'quake', x: u.x + (cxE - u.x) * 0.5, y: u.y + 6, col, life: 0.6, t: 0, r: 46 });
  }
}
function bossSkill(b, u) {
  const col = u.color || '#ff7a5a';
  u.castT = 0.45; u.castDur = 0.45; u.castKind = 'boss'; u.atkAnim = 0.3; u.swing = 0.24;
  addText(b, u.x, u.y - u.size - 20, '「' + u.name + '의 분노」', col, 1);
  shake(4.5); SFX.boom(1.1);
  fxRing(b, u.x, u.y - 8, col, 8, 54, 0.5, 3);
  fxBoom(b, u.x, u.y - 10, col, 40, 0.5);
  for (const a of aliveOf(b, oppSide(u.side))) {
    if (Math.hypot(a.x - u.x, a.y - u.y) < 54) dealDamage(b, u, a, Math.round(u.atk * 0.9 * rand(0.9, 1.1)), false, 'boss');
  }
}
function castUlt(b, u) {
  const c = CH_BY_ID[u.charId]; if (!c || !c.ult) return;
  const foes = foesOf(b, u);
  if (!foes.length) return;
  const col = c.ult.col || '#ffe27a';
  const fxk = c.ult.fx || 'swordwave';
  const asc = !!u.asc;
  const ultMul = 1 + (asc && u.charId === 'paladin' ? 0.4 : 0);
  // 연출: 화면을 가리는 컷인 없이 전장 자체의 스킬 이펙트 + 쉐이크 + 히트스톱 (암전은 최소화)
  showUltBanner(u, c, col);
  G.dim = Math.max(G.dim || 0, 0.16);
  G.whiteFlash = Math.max(G.whiteFlash || 0, 0.30);
  G.zoomPulse = 1; G.ultFocus = { x: u.x, y: u.y, col, t: 0 };
  hitstop(0.085); shake(8.5);
  addFx(b, { kind: 'ultAura', x: u.x, y: u.y, col, life: 1.15, t: 0 });
  spawnUltRoleFx(b, u, c, col);
  u.castT = 0.55; u.castDur = 0.55; u.castKind = 'ult'; u.atkAnim = 0.3; u.swing = 0.26;
  SFX.ultCharge(); SFX.ultImpact(fxk);
  const cxE = foes.reduce((s, f) => s + f.x, 0) / foes.length;
  const cyE = foes.reduce((s, f) => s + f.y, 0) / foes.length;
  const angE = Math.atan2(cyE - u.y, cxE - u.x);
  const hitAll = (mul, kind) => { for (const f of foes) if (!f.dead) dealDamage(b, u, f, Math.round(u.atk * mul * ultMul * rand(0.95, 1.05)), Math.random() < (u.crit || 0.05) + 0.15, kind || 'ult'); };
  const healFrac = (frac, col2) => { for (const a of aliveOf(b, u.side)) if (!a.dead) healUnit(b, u, a, a.maxHp * frac, col2); };
  const eachFoeFx = (fn) => { foes.forEach((f, i) => fn(f, i)); };
  switch (fxk) {
    case 'swordwave':
      hitAll(1.95, 'ult');
      fxBigSlash(b, u.x + Math.cos(angE) * 26, u.y - 10 + Math.sin(angE) * 8, angE, 150, col, 1.4, 0.62, 0, -14);
      fxBigSlash(b, u.x + Math.cos(angE) * 20, u.y - 6 + Math.sin(angE) * 6, angE + 0.08, 130, '#ffffff', 0.7, 0.55, 0.05, -10);
      fxRing(b, u.x, u.y - 6, col, 6, 46, 0.4, 2);
      eachFoeFx((f) => fxSlash(b, f.x, f.y - 8, angE, 20, '#fff0e8', 0.22));
      break;
    case 'crossSlash':
      hitAll(1.85, 'ult');
      fxBigSlash(b, cxE, cyE - 8, -0.75, 88, col, 1.35, 0.55, 0, -12);
      fxBigSlash(b, cxE, cyE - 8, 0.75, 88, col, 1.35, 0.55, 0.07, -12);
      fxBigSlash(b, cxE, cyE - 8, -0.75, 74, '#ffffff', 0.6, 0.5, 0.02, -8);
      fxBigSlash(b, cxE, cyE - 8, 0.75, 74, '#ffffff', 0.6, 0.5, 0.09, -8);
      eachFoeFx((f) => fxSlash(b, f.x, f.y - 8, rand(-1, 1), 18, '#ffffff', 0.22));
      break;
    case 'dragon':
      hitAll(1.95, 'ult');
      eachFoeFx((f, i) => { fxBoom(b, f.x, f.y - 8, col, 24, 0.45, i * 0.05); if (!f.isBoss) f.slowT = Math.max(f.slowT || 0, 1.5); });
      addFx(b, { kind: 'dragonBreath', x: u.x, y: u.y - 16, ang: angE, len: 150, col, life: 0.7, t: 0 });
      fxRing(b, u.x, u.y - 8, col, 8, 54, 0.45, 2.5);
      break;
    case 'sandstorm':
      hitAll(1.75, 'ult');
      eachFoeFx(f => { if (!f.isBoss) f.slowT = Math.max(f.slowT || 0, 2.4); });
      addFx(b, { kind: 'sandstorm', x: cxE, y: cyE - 8, r: 62, col, life: 1.0, t: 0 });
      eachFoeFx((f, i) => fxSlash(b, f.x, f.y - 8, rand(-2, 2), 16, '#fff2c8', 0.24 + i * 0.03));
      break;
    case 'aria':
      healFrac(0.28, '#ffe9a0'); hitAll(1.25, 'ult');
      for (const a of aliveOf(b, u.side)) if (!a.dead) { a.atkUpT = Math.max(a.atkUpT || 0, 5); fxRing(b, a.x, a.y - 6, col, 4, 26, 0.5, 2); }
      addFx(b, { kind: 'dome', x: u.x, y: u.y - 8, r: 70, col, life: 0.9, t: 0 });
      addFx(b, { kind: 'notes', x: u.x, y: u.y - 20, col, life: 1.0, t: 0 });
      eachFoeFx((f) => fxSlash(b, f.x, f.y - 8, rand(-2, 2), 14, '#ffe9a0', 0.22));
      break;
    case 'fireBreath':
      hitAll(1.9, 'ult');
      addFx(b, { kind: 'dragonBreath', x: u.x, y: u.y - 16, ang: angE, len: 150, col, life: 0.7, t: 0, flame: true });
      eachFoeFx((f, i) => fxBoom(b, f.x, f.y - 8, col, 26, 0.5, 0.08 + i * 0.04));
      fxRing(b, u.x, u.y - 8, col, 8, 58, 0.5, 2.5);
      break;
    case 'cannon': {
      hitAll(1.8, 'ult');
      if (u.side === 'ally') {
        const bonus = Math.round(30 + SAVE.stage * 12);
        SAVE.gold += bonus; SAVE.totalGold += bonus; b.gained += bonus;
        addText(b, u.x, u.y - 34, '+' + bonus + 'G', '#ffd76a', 1);
      }
      eachFoeFx((f, i) => { fxFall(b, 'meteor', f.x, f.y - 6, col, i * 0.06, 8); fxBoom(b, f.x, f.y - 8, col, 28, 0.5, 0.18 + i * 0.06); });
      fxRing(b, u.x, u.y - 8, col, 8, 50, 0.4, 2.5);
      break;
    }
    case 'aegis':
      healFrac(0.22, '#8fd0ff'); hitAll(1.2, 'ult');
      for (const a of aliveOf(b, u.side)) if (!a.dead) { a.guardT = Math.max(a.guardT || 0, 6); fxRing(b, a.x, a.y - 6, col, 4, 22, 0.5, 2); }
      eachFoeFx(f => { if (!f.isBoss) f.stunT = Math.max(f.stunT || 0, 1.3); });
      addFx(b, { kind: 'dome', x: u.x, y: u.y - 8, r: 74, col, life: 1.0, t: 0 });
      fxRing(b, u.x, u.y - 8, '#ffffff', 8, 70, 0.5, 3);
      break;
    case 'holyBeams':
      hitAll(1.95, 'ult');
      eachFoeFx((f, i) => { fxPillar(b, f.x, f.y - 8, col, 13, 96, 0.65, i * 0.05); fxBoom(b, f.x, f.y - 8, col, 22, 0.45, 0.08 + i * 0.05); });
      fxRing(b, u.x, u.y - 8, '#fff7c0', 8, 66, 0.5, 3);
      fxRing(b, cxE, cyE - 8, col, 8, 80, 0.65, 2.5);
      break;
    case 'hammer':
      hitAll(1.85, 'ult');
      eachFoeFx((f, i) => { if (!f.isBoss) f.stunT = Math.max(f.stunT || 0, 1.0); fxBoom(b, f.x, f.y - 8, col, 24, 0.45, 0.1); });
      addFx(b, { kind: 'quake', x: cxE, y: cyE - 4, r: 58, col, life: 0.7, t: 0 });
      fxBigSlash(b, cxE - 22, cyE - 40, 0.9, 86, col, 2.0, 0.5, 0, 0);
      fxRing(b, cxE, cyE - 8, '#fff0c0', 8, 66, 0.5, 3);
      break;
    case 'quake':
      hitAll(1.65, 'ult');
      eachFoeFx(f => { if (!f.isBoss) f.stunT = Math.max(f.stunT || 0, 1.5); });
      addFx(b, { kind: 'quake', x: cxE, y: cyE - 4, r: 64, col, life: 0.85, t: 0 });
      eachFoeFx((f, i) => fxBoom(b, f.x, f.y - 6, '#ffd35a', 20, 0.45, 0.12 + i * 0.05));
      fxRing(b, u.x, u.y - 6, col, 8, 50, 0.45, 2.5);
      break;
    case 'vortex':
      hitAll(1.85, 'ult');
      eachFoeFx(f => { if (!f.isBoss) f.slowT = Math.max(f.slowT || 0, 2); f.x += (cxE - f.x) * 0.25; f.y += (cyE - f.y) * 0.25; });
      addFx(b, { kind: 'vortex', x: cxE, y: cyE - 8, r: 56, col, col2: '#e0b0ff', life: 1.0, t: 0 });
      fxRing(b, cxE, cyE - 8, col, 8, 70, 0.6, 3);
      break;
    case 'overload':
      hitAll(1.75, 'ult'); u.hasteT = 5;
      eachFoeFx((f, i) => { addFx(b, { kind: 'bolt', x: f.x, y: f.y - 8, col, life: 0.35, delay: i * 0.05, t: 0 }); fxBoom(b, f.x, f.y - 8, col, 20, 0.4, 0.05 + i * 0.05); });
      addFx(b, { kind: 'dome', x: u.x, y: u.y - 8, r: 46, col, life: 0.7, t: 0 });
      break;
    case 'moonArrows':
      hitAll(1.85, 'ult');
      eachFoeFx((f, i) => { fxFall(b, 'arrow', f.x, f.y - 6, col, i * 0.05, 8); fxSlash(b, f.x, f.y - 8, 1.2, 16, '#ffffff', 0.24 + i * 0.04); });
      addFx(b, { kind: 'moon', x: cxE, y: cyE - 30, col, r: 22, life: 0.8, t: 0 });
      fxRing(b, cxE, cyE - 8, col, 8, 70, 0.6, 2.5);
      break;
    case 'holySanct':
      healFrac(0.55, '#fff2a0'); hitAll(0.95, 'ult');
      addFx(b, { kind: 'dome', x: u.x, y: u.y - 8, r: 84, col, life: 1.2, t: 0 });
      fxRing(b, u.x, u.y - 8, '#ffffff', 8, 86, 0.6, 3.5);
      fxRing(b, u.x, u.y - 8, col, 8, 70, 0.6, 2.5, 0.15);
      fxRing(b, u.x, u.y - 8, col, 8, 56, 0.6, 2.5, 0.3);
      for (const a of aliveOf(b, u.side)) if (!a.dead) addFx(b, { kind: 'holy', x: a.x, y: a.y - 10, col, life: 0.7, t: 0 });
      break;
    case 'petals':
      hitAll(1.75, 'ult');
      eachFoeFx(f => { if (!f.isBoss) f.slowT = Math.max(f.slowT || 0, 2.2); });
      addFx(b, { kind: 'petals', x: cxE, y: cyE - 8, r: 60, col, col2: '#ffe0ec', life: 1.1, t: 0 });
      eachFoeFx((f, i) => fxSlash(b, f.x, f.y - 8, rand(-2.4, 2.4), 16, '#ffd0e4', 0.22 + i * 0.03));
      break;
    case 'starfall':
      hitAll(1.9, 'ult');
      eachFoeFx((f, i) => { fxFall(b, 'spear', f.x, f.y - 6, col, i * 0.06, 9); fxBoom(b, f.x, f.y - 8, col, 20, 0.45, 0.14 + i * 0.06); });
      addFx(b, { kind: 'notes', x: cxE, y: cyE - 26, col, life: 0.9, t: 0, stars: true });
      fxRing(b, cxE, cyE - 8, '#ffffff', 8, 72, 0.6, 2.5);
      break;
    case 'tidal':
      hitAll(1.7, 'ult');
      eachFoeFx(f => { if (!f.isBoss) f.stunT = Math.max(f.stunT || 0, 1.5); });
      healFrac(0.15, '#8fe8ff');
      addFx(b, { kind: 'tidal', x: u.x, y: u.y - 8, ang: angE, len: 160, col, life: 0.85, t: 0 });
      fxRing(b, cxE, cyE - 8, col, 8, 70, 0.6, 2.5);
      break;
    case 'claws':
      hitAll(1.9, 'ult');
      eachFoeFx((f, i) => { for (let k = 0; k < 3; k++) fxSlash(b, f.x + rand(-4, 4), f.y - 6, -0.9 + k * 0.35 + (i % 2 ? 0.4 : 0), 17, k === 1 ? '#ffffff' : col, 0.2 + k * 0.035 + i * 0.025); });
      fxBigSlash(b, cxE, cyE - 8, -0.9, 66, col, 0.9, 0.45, 0, -8);
      fxBigSlash(b, cxE, cyE - 8, 0.55, 66, col, 0.9, 0.45, 0.05, -8);
      break;
    case 'pumpkins':
      hitAll(1.8, 'ult');
      eachFoeFx((f, i) => { fxFall(b, 'pumpkin', f.x, f.y - 6, col, i * 0.07, 11); fxBoom(b, f.x, f.y - 8, col, 26, 0.5, 0.22 + i * 0.07); });
      fxRing(b, cxE, cyE - 8, col, 8, 68, 0.6, 2.5);
      break;
    case 'foxfire':
      hitAll(1.8, 'ult');
      eachFoeFx(f => { if (!f.isBoss) f.stunT = Math.max(f.stunT || 0, asc ? 1.7 : 1.2); });
      addFx(b, { kind: 'foxfire', x: u.x, y: u.y - 12, tx: cxE, ty: cyE - 8, r: 56, col, life: 1.0, t: 0 });
      eachFoeFx((f, i) => fxBoom(b, f.x, f.y - 8, col, 20, 0.45, 0.25 + i * 0.04));
      break;
    case 'clones':
      hitAll(2.0, 'ult');
      eachFoeFx((f, i) => { addFx(b, { kind: 'cloneDash', charId: 'shadowNinja', x: f.x, y: f.y, dir: (i % 2 ? 1 : -1), col, life: 0.5, delay: 0.05 + i * 0.09, t: 0 }); fxSlash(b, f.x, f.y - 8, rand(-1, 1), 20, '#ffffff', 0.22 + i * 0.05); });
      addFx(b, { kind: 'dome', x: u.x, y: u.y - 8, r: 40, col: '#3a2a5a', life: 0.5, t: 0 });
      break;
    case 'bloodGrasp':
      hitAll(1.85, 'ult');
      if (u.side === 'ally') u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.18));
      eachFoeFx((f, i) => fxBurst(b, f.x, f.y - 6, col, 16, i * 0.04));
      addFx(b, { kind: 'hands', x: cxE, y: cyE - 4, r: 60, col, life: 0.85, t: 0 });
      fxRing(b, cxE, cyE - 8, col, 8, 66, 0.6, 2.5);
      break;
    case 'gatling':
      hitAll(1.9, 'ult');
      eachFoeFx((f, i) => addFx(b, { kind: 'gatling', x: u.x, y: u.y - 14, tx: f.x, ty: f.y - 10, col, life: 0.5, delay: i * 0.05, t: 0 }));
      eachFoeFx((f, i) => fxBoom(b, f.x, f.y - 8, col, 22, 0.45, 0.22 + i * 0.05));
      addFx(b, { kind: 'dome', x: cxE, y: cyE - 8, r: 50, col: '#c8c8a0', life: 0.6, t: 0 });
      break;
    case 'meteor':
      hitAll(2.0, 'ult');
      eachFoeFx((f, i) => { fxFall(b, 'meteor', f.x + rand(-8, 8), f.y - 4, col, i * 0.07, 12); fxBoom(b, f.x, f.y - 8, col, 30, 0.55, 0.3 + i * 0.07); });
      addFx(b, { kind: 'dome', x: cxE, y: cyE - 8, r: 64, col: '#ff7a2a', life: 0.8, t: 0 });
      break;
    case 'frostStorm':
      hitAll(1.8, 'ult');
      eachFoeFx(f => { if (!f.isBoss) f.stunT = Math.max(f.stunT || 0, 1.8); });
      addFx(b, { kind: 'frostStorm', x: cxE, y: cyE - 8, r: 60, col, col2: '#ffffff', life: 1.15, t: 0 });
      eachFoeFx((f, i) => fxBurst(b, f.x, f.y - 6, col, 16, i * 0.05));
      fxRing(b, cxE, cyE - 8, '#ffffff', 8, 74, 0.6, 2.5);
      break;
    case 'necro':
      hitAll(1.65, 'ult'); healFrac(0.15, '#8fdc6a');
      addFx(b, { kind: 'necro', x: cxE, y: cyE - 8, r: 58, col, col2: '#d0ffb0', life: 1.05, t: 0 });
      eachFoeFx((f, i) => fxBurst(b, f.x, f.y - 6, col, 15, i * 0.05));
      break;
    case 'bloodMoon':
      hitAll(1.9, 'ult');
      if (u.side === 'ally') u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.3));
      addFx(b, { kind: 'bloodMoon', x: cxE, y: cyE - 26, r: 64, col, life: 1.1, t: 0 });
      eachFoeFx((f, i) => { fxSlash(b, f.x, f.y - 8, rand(-1, 1), 18, '#ff7a8a', 0.22 + i * 0.04); });
      break;
    case 'darkJudgement':
      hitAll(1.9, 'ult');
      eachFoeFx((f, i) => { fxPillar(b, f.x, f.y - 8, col, 15, 100, 0.7, i * 0.05); fxBoom(b, f.x, f.y - 8, col, 24, 0.5, 0.1 + i * 0.05); });
      addFx(b, { kind: 'darkWings', x: u.x, y: u.y - 22, col, life: 0.9, t: 0 });
      fxRing(b, cxE, cyE - 8, '#2a1a3a', 8, 78, 0.65, 2.5);
      break;
    default:
      hitAll(1.8, 'ult'); fxRing(b, cxE, cyE - 8, col, 8, 66, 0.6, 2.5);
  }
}
function onUnitDeath(b, u) {
  SFX.death(u.isBoss);
  addFx(b, { kind: 'die', x: u.x, y: u.y - 6, t: 0, life: 0.6, col: u.side === 'ally' ? '#ff8a8a' : '#ffd0a0' });
  addFx(b, { kind: 'ring', x: u.x, y: u.y - 6, col: u.side === 'ally' ? '#ff8a8a' : '#ffd0a0', r0: 3, r1: 24, life: 0.35, w: 2, delay: 0, t: 0 });
  if (u.isBoss) { shake(8); G.whiteFlash = Math.max(G.whiteFlash || 0, 0.7); fxBoom(b, u.x, u.y - 12, '#ffd76a', 60, 0.8); }
  if (u.side === 'enemy') {
    // 골드 드랍
    const info = b.info || { gold: 6, stage: 1 };
    const teamGold = ((b.mode === 'stage' && SAVE.team.includes('pirateCaptain')) ? 1.5 : 1) * (b.syn && b.syn.goldMul ? b.syn.goldMul : 1);
    let gold = Math.round((info.gold || 6) * (u.isBoss ? 6 : 1) * rand(0.8, 1.2) * teamGold);
    if (u.goldGoblin) gold = Math.round(gold * 1.8);
    SAVE.gold += gold; SAVE.totalGold += gold; b.gained += gold;
    G.drops.push({ kind: 'gold', x: u.x, y: u.y - 8, tx: V.w - 60, ty: 12, t: 0, val: gold, done: false });
    if (b.mode === 'dungeon' && b.dungeon) b.dungeon.kills++;
    // 네크로맨서 패시브: 처치 시 아군 전체 회복
    if (b.mode === 'stage' && SAVE.team.includes('necromancer')) {
      const pct = SAVE.asc.necromancer ? 0.12 : 0.06;
      for (const a of aliveOf(b, 'ally')) if (!a.dead) a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * pct));
    }
    // 아이템 드랍 (던전은 보스 탑만 상시 드랍)
    const dropChance = u.isBoss ? 1 : 0.06;
    if ((b.mode !== 'dungeon' || (b.dungeon && b.dungeon.type === 'tower')) && Math.random() < dropChance) {
      let rar = 0;
      const r = Math.random() + (u.isBoss ? 0.5 : 0) + (b.stage * 0.006);
      if (r > 1.42) rar = 5; else if (r > 1.2) rar = 4; else if (r > 0.98) rar = 3; else if (r > 0.72) rar = 2; else if (r > 0.4) rar = 1;
      const it = makeItem(Math.min(5, rar));
      SAVE.inv.push(it);
      b.itemsGained++;
      G.drops.push({ kind: 'item', x: u.x, y: u.y - 10, tx: V.w - 30, ty: 12, t: 0, item: it, done: false });
      SFX.weapon(it.rarity);
      if (it.rarity >= 3) msg('득템! ' + it.name, RAR[it.rarity].col, RAR[it.rarity].name + ' · 공격력 +' + it.atk);
      if (u.isBoss && b.itemsGained < 3) {
        for (let k = 0; k < 2; k++) {
          const it2 = makeItem(Math.max(2, Math.min(5, rar + 1)));
          SAVE.inv.push(it2); b.itemsGained++;
          G.drops.push({ kind: 'item', x: u.x + rand(-8, 8), y: u.y - 10, tx: V.w - 30, ty: 12, t: 0, item: it2, done: false });
        }
      }
    }
  }
}

function addText(b, x, y, val, col, sc) {
  b.texts.push({ x, y, val: String(val), col, t: 0, life: sc > 1 ? 0.9 : 0.65, vy: sc > 1 ? -34 : -26, sc: sc || 1 });
}
/* ───────── R9 말풍선: 아군 머리 위에 짧게 뜨고 사라지는 픽셀 말풍선 (최대 2개 · 겹침 방지) ───────── */
const MAX_BUBBLES = 2;
function addBubble(b, u, text, dur, delay) {
  if (!b || !u || !text || u.dead || u.side !== 'ally' || !u.charId) return null;
  if (!b.bubbles) b.bubbles = [];
  // 이미 활성(또는 곧 뜰 예정)인 말풍선 목록 (t < dur 이면 대기·표시 중)
  const live = b.bubbles.filter(x => x.t < x.dur);
  for (const x of live) {
    if (x.u === u) return null;                                     // 같은 영웅 중복 금지
    if (Math.abs(x.u.x - u.x) < 46 && Math.abs(x.u.y - u.y) < 30) return null;   // 화면상 겹치는 위치 금지
  }
  if (live.length >= MAX_BUBBLES) {                                 // 최대 2개: 가장 오래된 것을 내린다
    const old = live.slice().sort((a, c) => a.t - c.t)[0];
    if (old) old.t = old.dur;
  }
  const bt = { u, text: String(text), t: -(delay || 0), dur: dur || 1.7 };
  b.bubbles.push(bt);
  if (b.bubbles.length > 8) b.bubbles = b.bubbles.filter(x => x.t < x.dur);
  return bt;
}
function sayOnBattleStart(b, delay) {
  if (!b) return;
  delay = delay || 0;
  const allies = b.units.filter(u => u.side === 'ally' && !u.dead && u.charId);
  if (!allies.length) return;
  const first = allies[Math.floor(Math.random() * allies.length)];
  const tr = traitOf(first.charId);
  const l1 = (tr && tr.line && Math.random() < 0.55) ? tr.line : TRAIT_SAYS[Math.floor(Math.random() * TRAIT_SAYS.length)];
  addBubble(b, first, l1, 1.8, delay);
  const rest = allies.filter(u => u !== first && Math.abs(u.x - first.x) > 44);
  if (rest.length) {
    const second = rest[Math.floor(Math.random() * rest.length)];
    addBubble(b, second, TRAIT_SAYS[Math.floor(Math.random() * TRAIT_SAYS.length)], 1.6, delay + 0.4);
  }
}
function sayOnSummon(results) {
  const b = G.battle;
  if (!b || !results || !results.length) return null;
  const r = results.find(x => x.dup === false || x.upgraded) || results[0];
  const id = r && r.charId;
  if (!id) return null;
  const tr = traitOf(id);
  const u = (b.units || []).find(x => x.side === 'ally' && x.charId === id && !x.dead);
  if (u) return addBubble(b, u, (tr && tr.line) || TRAIT_SAYS[0], 1.9, 0);
  // 출전 중이 아니면 아무 아군이나 축하 말풍선
  const allies = (b.units || []).filter(x => x.side === 'ally' && !x.dead && x.charId);
  if (!allies.length) return null;
  const a = allies[Math.floor(Math.random() * allies.length)];
  return addBubble(b, a, '새 동료가 합류했어요!', 1.9, 0);
}
function sayOnVictory(b) {
  if (!b) return;
  const allies = b.units.filter(u => u.side === 'ally' && !u.dead && u.charId);
  if (!allies.length) return;
  const boss = !!(b.info && b.info.isBoss);
  const lines = boss ? ['한 방 더!', '보스 격파! 단장님, 해냈어요!', '이게 우리 용병단이다!'] : ['승리다!', '한 방 더!', '단장님, 이겼어요!'];
  const first = allies[Math.floor(Math.random() * allies.length)];
  addBubble(b, first, lines[Math.floor(Math.random() * lines.length)], 2.0, 0);
  const rest = allies.filter(u => u !== first && Math.abs(u.x - first.x) > 44);
  if (rest.length) {
    const second = rest[Math.floor(Math.random() * rest.length)];
    addBubble(b, second, lines[Math.floor(Math.random() * lines.length)], 1.8, 0.28);
  }
}
function addFx(b, f) { if (f.t == null) f.t = 0; if (f.delay == null) f.delay = 0; b.fx.push(f); }

function endBattle(b, win) {
  b.over = true;
  b.result = win ? 'win' : 'lose';
  if (win) sayOnVictory(b);              // R9 승리·보스 격파 말풍선
  if (b.mode === 'dungeon') {
    endDungeon(b, win);
    return;
  }
  if (b.mode === 'stage') {
    if (win) {
      const beforeLeague = leagueOf(SAVE.best);
      if (!b.replay) {
        G.stage++;
        SAVE.best = Math.max(SAVE.best, G.stage);
        SAVE.stage = G.stage;
      } else {
        msg('반복 파밍 클리어!', '#8fdc6a', '스테이지 ' + G.stage + ' — 다시 도전합니다');
      }
      G.lastWinner = 'win';
      // 스테이지 클리어 보상: 장비 상자·영웅 영입권·공명 정수 + 3~5스테이지마다 전술 보상 선택
      grantStageRewards(b.info, !!b.replay);
      if (SAVE.best >= 20) checkAscend('necromancer', 'stage');
      if (b.info.isBoss) {
        SAVE.bossKills++;
        checkAscend('paladin', 'boss');
        checkAscend('vampireCount', 'boss');
        SFX.victory();
        msg('보스 격파!', '#ffd76a', b.info.boss.name + ' 처치 · 스테이지 ' + G.stage + ' 돌입');
      } else {
        SFX.win();
      }
      G.whiteFlash = Math.max(G.whiteFlash || 0, 0.35);
      if (b.gained > 0) G.toast.push({ text: '+' + b.gained + 'G', col: '#ffd76a', t: 0 });
      // R9 용병단 리그 승격 알림
      const afterLeague = leagueOf(SAVE.best);
      if (afterLeague.index > beforeLeague.index) {
        G.toast.push({ text: '🏆 ' + afterLeague.name + ' 승격!', col: afterLeague.col, t: 0 });
        G.leagueUp = { name: afterLeague.name, col: afterLeague.col, t: 0 };
      }
    } else {
      SFX.lose();
      G.lastWinner = 'lose';
      msg('패배 — 덱을 강화해 다시 도전', '#ff8a8a', '스테이지 ' + G.stage + ' 재도전');
    }
  } else {
    // 투기장
    if (win) {
      SAVE.wins++; SAVE.arenaWins++;
      checkAscend('gumiho', 'arena');
      SAVE.rank = Math.max(0, SAVE.rank + 18);
      const gold = 80 + SAVE.rank;
      SAVE.gold += gold; SAVE.totalGold += gold;
      G.arenaResult = { win: true, rank: SAVE.rank, gold };
      SFX.victory();
    } else {
      SAVE.losses++;
      SAVE.rank = Math.max(0, SAVE.rank - 10);
      G.arenaResult = { win: false, rank: SAVE.rank, gold: 0 };
      SFX.lose();
    }
    G.modal = 'arenaResult';
    G.screen = 'arena';
  }
  writeSave();
}
/* ═════════ 던전 보상 정산 ═════════ */
function endDungeon(b, win) {
  const d = b.dungeon; if (!d) return;
  const tier = d.tier;
  const f = LAYOUT.field;
  const rx = () => f.x + f.w * rand(0.55, 0.86);
  const ry = () => f.y + f.h * rand(0.2, 0.86);
  const res = { type: d.type, win: !!win, kills: d.kills, gold: 0, essence: 0, tickets: 0, shards: 0, items: [], sig: null };
  if (win) {
    if (d.type === 'goblin') {
      const bonus = Math.round((60 + tier * 14 + d.kills * (8 + tier * 2)) * (b.syn && b.syn.goldMul ? b.syn.goldMul : 1));
      res.gold = bonus; SAVE.gold += bonus; SAVE.totalGold += bonus; b.gained += bonus;
      spawnLoot('gold', { amount: bonus }, rx(), ry(), { hold: 0.6 });
      if (d.kills >= 8) { const sh = 1 + Math.floor(tier / 4); res.shards = sh; spawnLoot('shard', { amount: sh }, rx(), ry(), { hold: 0.85 }); }
    } else if (d.type === 'mine') {
      const ess = 6 + Math.floor(tier * 0.8) + d.kills;
      res.essence = ess; spawnLoot('essence', { amount: ess }, rx(), ry(), { hold: 0.6 });
      const tk = 1 + (d.kills >= 8 ? 1 : 0) + (Math.random() < 0.35 ? 1 : 0);
      res.tickets = tk; spawnLoot('ticket', { amount: tk }, rx(), ry(), { hold: 0.8 });
      const sh = 3 + Math.floor(tier / 3) + Math.floor(d.kills / 3);
      res.shards = sh; spawnLoot('shard', { amount: sh }, rx(), ry(), { hold: 0.7 });
      for (let i = 0; i < 2; i++) { const it = makeItem(randi(1, 3)); res.items.push(it); spawnLoot('item', { item: it }, rx(), ry(), { hold: 0.95 + i * 0.2 }); }
    } else {
      for (let i = 0; i < 3; i++) {
        let it = null;
        const sigChance = i === 0 ? 0.4 : 0.18;
        if (Math.random() < sigChance) {
          const owned = Object.keys(SAVE.roster).filter(id => CH_BY_ID[id]);
          const cid = owned.length ? owned[Math.floor(Math.random() * owned.length)] : 'wanderer';
          it = makeSigWeapon(cid, randi(4, 5));
          if (it && !res.sig) res.sig = it;
        }
        if (!it) it = makeItem(randi(3, 5), {});
        res.items.push(it);
        spawnLoot('item', { item: it }, rx(), ry(), { hold: 0.9 + i * 0.25 });
      }
      const sh = 4 + Math.floor(tier / 2); res.shards = sh; spawnLoot('shard', { amount: sh }, rx(), ry(), { hold: 0.75 });
      const ess = 4 + Math.floor(tier / 3); res.essence = ess; spawnLoot('essence', { amount: ess }, rx(), ry(), { hold: 0.95 });
    }
    SFX.victory && SFX.victory();
  } else {
    SFX.lose && SFX.lose();
  }
  G.dungeonResult = Object.assign({ t: 0 }, res);
  writeSave();
}
function leaveDungeon() {
  G.dungeonResult = null; G.dungeonRun = null; G.mode = 'stage'; G.screen = 'battle';
  startBattle('stage');
}
/* ═════════ 장비 강화 · 마법부여 · 훈련소 ═════════ */
function doEnhance(uid) {
  const it = SAVE.inv.find(i => i.uid === uid);
  if (!it) return null;
  if ((it.plus || 0) >= MAX_PLUS) { msg('최대 강화 단계', '#ffd76a', '+' + MAX_PLUS + ' 달성'); SFX.deny && SFX.deny(); return null; }
  const cost = enhanceCost(it);
  if (SAVE.gold < cost.gold || (SAVE.shards || 0) < cost.shard) {
    msg('재화 부족', '#ff9a9a', '필요 ' + cost.gold + 'G · 연성 파편 ' + cost.shard); SFX.deny && SFX.deny(); return null;
  }
  SAVE.gold -= cost.gold; SAVE.shards = (SAVE.shards || 0) - cost.shard;
  const rate = enhanceRate(it);
  const ok = Math.random() < rate;
  if (ok) it.plus = (it.plus || 0) + 1;
  writeSave();
  if (typeof refreshBattleTeam === 'function') refreshBattleTeam();
  if (ok) { SFX.enhance && SFX.enhance(true, it.plus); msg('강화 성공! +' + it.plus, '#8fdc6a', itemStatText(it, G.selectedChar)); }
  else { SFX.enhance && SFX.enhance(false, it.plus); msg('강화 실패… +' + (it.plus || 0) + ' 유지', '#ff9a9a', '다시 도전! (' + Math.round(rate * 100) + '% 성공)'); }
  return { ok, plus: it.plus, cost, rate };
}
function doReroll(uid) {
  const it = SAVE.inv.find(i => i.uid === uid);
  if (!it) return null;
  const cost = rerollCost(it);
  if (SAVE.gold < cost.gold || (SAVE.shards || 0) < cost.shard) {
    msg('재화 부족', '#ff9a9a', '필요 ' + cost.gold + 'G · 연성 파편 ' + cost.shard); SFX.deny && SFX.deny(); return null;
  }
  SAVE.gold -= cost.gold; SAVE.shards = (SAVE.shards || 0) - cost.shard;
  const r = rerollItemStats(it);
  writeSave();
  if (typeof refreshBattleTeam === 'function') refreshBattleTeam();
  SFX.enchant && SFX.enchant();
  msg('마법부여 완료', '#b26bf0', '→ ' + r.after);
  return r;
}
function trainingUp(key) {
  const def = TRAINING[key]; if (!def) return null;
  if (!SAVE.training) SAVE.training = { atk: 0, hp: 0, crit: 0, drop: 0 };
  const lv = SAVE.training[key] || 0;
  if (lv >= def.max) { SFX.deny && SFX.deny(); msg('최대 레벨', '#ffd76a'); return null; }
  const cost = trainingCost(key, lv);
  if (SAVE.gold < cost) { msg('골드 부족', '#ff9a9a', '필요 ' + cost + 'G'); SFX.deny && SFX.deny(); return null; }
  SAVE.gold -= cost; SAVE.training[key] = lv + 1;
  writeSave();
  if (typeof refreshBattleTeam === 'function') refreshBattleTeam();
  SFX.enhance && SFX.enhance(true, lv + 1);
  return lv + 1;
}
function startFarmStage(stage) {
  const best = Math.max(1, SAVE.best || 1);
  const s = Math.max(1, Math.min(best, stage | 0 || best));
  G.stage = s; G.replay = s < best; G.mode = 'stage';
  G.screen = 'battle'; G.rosterOpen = false; G.selectedChar = null; G.dungeonResult = null;
  startBattle('stage');
  return s;
}

/* ═════════ 캐릭터 각성 ═════════ */
function checkAscend(charId, trigger) {
  const c = CH_BY_ID[charId];
  if (!c || !c.hidden || SAVE.asc[charId]) return;
  let ok = false;
  if (charId === 'hunter' && trigger === 'items') ok = true;
  if (charId === 'gumiho' && trigger === 'arena' && SAVE.arenaWins >= 3) ok = true;
  if (charId === 'necromancer' && trigger === 'stage' && SAVE.best >= 20) ok = true;
  if (charId === 'vampireCount' && trigger === 'boss' && SAVE.bossKills >= 5) ok = true;
  if (charId === 'gumiho' && trigger === 'arena' && SAVE.arenaWins >= 3) ok = true;
  if (charId === 'smith' && trigger === 'fuse' && SAVE.fusions >= 2) ok = true;
  if (charId === 'paladin' && trigger === 'boss') {
    const it = equippedItem('paladin');
    if (it && it.rarity >= 4) ok = true;
  }
  if (!ok) return;
  SAVE.asc[charId] = true;
  const before = gradeOf(charId);
  const jump = 2 + (Math.random() < 0.5 ? 1 : 0);
  gradeUp(charId, jump);
  const after = gradeOf(charId);
  writeSave();
  if (typeof refreshBattleTeam === 'function') refreshBattleTeam();
  G.banner = { t: 0, name: c.hidden.name, charName: c.name, desc: c.hidden.desc, color: c.hidden.aura || '#ffd76a', gradeFrom: before, gradeTo: after };
  SFX.ascend();
  msg('히든 전직! ' + c.hidden.name, c.hidden.aura, c.name + ' 각성');
}

/* ═════════ 장비 조작 ═════════ */
function equipTo(charId, uid, slot) {
  const slots = equipSlotsOf(charId);
  const it = uid == null ? null : SAVE.inv.find(i => i.uid === parseInt(uid));
  const sl = slot || (it ? itemSlotOf(it) : 'weapon');
  if (uid == null) delete slots[sl];
  else { slots[sl] = parseInt(uid); if (it) it.isNew = false; }
  writeSave();
}
function sellItem(uid) {
  const idx = SAVE.inv.findIndex(i => i.uid === uid);
  if (idx < 0) return 0;
  const it = SAVE.inv[idx];
  const price = itemPrice(it);
  SAVE.gold += price;
  SAVE.inv.splice(idx, 1);
  for (const cid in SAVE.equip) {
    const e = SAVE.equip[cid];
    if (e && typeof e === 'object') { for (const k in e) if (parseInt(e[k]) === uid) delete e[k]; }
    else if (parseInt(e) === uid) delete SAVE.equip[cid];
  }
  writeSave();
  return price;
}
/* 등급별 합성 성공 확률 (일반→고급 90% … 전설→신화 18%) + 연성 축복(+5%/스택) */
const FUSE_RATE = [0.90, 0.75, 0.55, 0.35, 0.18];
function fuseRate(rar) {
  let p = FUSE_RATE[clamp(rar, 0, 4)];
  p += 0.05 * (SAVE.blessing || 0);
  if (SAVE.asc.smith) p += 0.04;
  if (SAVE.team.includes('smith')) p += 0.03;
  return Math.min(0.97, p);
}
function fuseGreatChance() {
  let p = 0.12 + (SAVE.asc.smith ? 0.06 : 0);
  if (SAVE.team.includes('smith')) p += 0.03;
  return Math.min(0.4, p);
}
function doFuse(uidA, uidB) {
  const a = SAVE.inv.find(i => i.uid === uidA), b2 = SAVE.inv.find(i => i.uid === uidB);
  if (!a || !b2 || a.uid === b2.uid || a.rarity !== b2.rarity || a.rarity >= 5) return null;
  const rar = a.rarity;
  const rate = fuseRate(rar);
  const greatP = fuseGreatChance();
  const roll = Math.random();
  const src = a.atk != null && (b2.atk == null || a.atk >= b2.atk) ? a : b2;
  const eaten = src === a ? b2 : a;
  const removeUid = (uid) => {
    SAVE.inv = SAVE.inv.filter(i => i.uid !== uid);
    for (const cid in SAVE.equip) {
      const e = SAVE.equip[cid];
      if (e && typeof e === 'object') { for (const k in e) if (parseInt(e[k]) === uid) delete e[k]; }
      else if (parseInt(e) === uid) delete SAVE.equip[cid];
    }
  };
  if (roll < greatP) {
    // ── 대성공: 2단계 점프 + 전용 무기 변환 기회 ──
    removeUid(a.uid); removeUid(b2.uid);
    const newRar = Math.min(5, rar + 2);
    let it;
    if (Math.random() < 0.45) {
      const owners = Object.keys(SAVE.roster).filter(id => CH_BY_ID[id] && CH_BY_ID[id].weapon === src.type);
      const poolIds = owners.length ? owners : Object.keys(SAVE.roster).filter(id => CH_BY_ID[id]);
      const pickId = poolIds.length ? poolIds[Math.floor(Math.random() * poolIds.length)] : CHARS[0].id;
      it = makeSigWeapon(pickId, Math.max(4, newRar));
    } else {
      it = makeItem(newRar, { type: src.type, slot: itemSlotOf(src) });
      if (it.atk != null) it.atk = Math.round(src.atk * 1.6 + newRar * 5);
      if (it.hp != null) it.hp = Math.round((src.hp || 40) * 1.55 + newRar * 8);
      if (it.val != null) it.val = Math.round((src.val || 0.04) * 1.5 * 100) / 100;
    }
    SAVE.inv.push(it);
    SAVE.fusions++; SAVE.blessing = 0;
    writeSave();
    SFX.fuse(true); SFX.sigDrop();
    checkAscend('smith', 'fuse');
    return { item: it, great: true, fail: false };
  }
  if (roll < greatP + (rate - greatP)) {
    // ── 성공: 한 단계 상승 ──
    removeUid(a.uid); removeUid(b2.uid);
    const newRar = Math.min(5, rar + 1);
    const it = makeItem(newRar, { type: src.type, slot: itemSlotOf(src) });
    if (it.atk != null) it.atk = Math.round(src.atk * 1.45 + newRar * 4);
    if (it.hp != null) it.hp = Math.round((src.hp || 40) * 1.42 + newRar * 7);
    if (it.val != null) it.val = Math.round((src.val || 0.04) * 1.35 * 100) / 100;
    SAVE.inv.push(it);
    SAVE.fusions++; SAVE.blessing = 0;
    writeSave();
    SFX.fuse(false);
    checkAscend('smith', 'fuse');
    return { item: it, great: false, fail: false };
  }
  // ── 실패: 재료 1개만 소실 + 연성 축복 +1 (다음 합성 +5%) ──
  removeUid(eaten.uid);
  SAVE.blessing = Math.min(10, (SAVE.blessing || 0) + 1);
  writeSave();
  SFX.deny(); SFX.fuseFail && SFX.fuseFail();
  return { item: null, great: false, fail: true, keep: src, blessing: SAVE.blessing };
}

/* ═════════ 방치 보상 ═════════ */
function applyOffline() {
  const now = Date.now();
  const away = Math.min(8 * 3600 * 1000, Math.max(0, now - (SAVE.lastSeen || now)));
  if (away < 120000) return;
  const mins = away / 60000;
  const perMin = Math.max(2, Math.round((6 + SAVE.stage * 1.6) * 0.55));
  const gold = Math.round(mins * perMin);
  if (gold <= 0) return;
  SAVE.gold += gold; SAVE.totalGold += gold;
  G.awayGold = gold;
  G.toast.push({ text: '방치 보상 +' + gold + 'G', col: '#ffd76a', t: 0 });
  writeSave();
}


/* ═════════ 바닥 드롭 파밍 연출 (디아블로식) ═════════ */
function lootTargetPos(kind) {
  if (kind === 'gold') return { x: V.w - 52, y: 6 };
  if (kind === 'essence') return { x: V.w - 78, y: 6 };
  if (kind === 'ticket') return { x: V.w - 104, y: 6 };
  if (kind === 'shard') return { x: V.w - 126, y: 6 };
  return { x: V.w - 150, y: 6 };
}
function spawnLoot(kind, data, x, y, opt) {
  opt = opt || {};
  const f = LAYOUT.field;
  const it = data && data.item;
  const rarity = it ? it.rarity : (opt.rarity || 0);
  const col = kind === 'gold' ? '#ffd76a' : kind === 'essence' ? '#b26bf0' : kind === 'ticket' ? '#ffe27a' : kind === 'shard' ? '#7fe8ff' : (it ? RAR[it.rarity].col : '#ffffff');
  G.loot.push({
    kind, data: data || {}, item: it || null,
    x: clamp(x, f.x + 12, f.x + f.w - 12), y: clamp(y, f.y + 16, f.y + f.h - 6),
    t: 0, hold: opt.hold == null ? 1.05 + Math.random() * 0.55 : opt.hold,
    col, rarity, beam: rarity >= 2 || !!opt.beam, sig: !!(it && it.starFor),
    seed: Math.random() * 10, spin: rand(-1.6, 1.6), vx: rand(-7, 7), done: false, absorbed: false
  });
  if (G.loot.length > 26) G.loot.shift();
}
function updateLoot(dt) {
  for (const l of G.loot) {
    l.t += dt;
    if (l.t < 0.42) { l.x += l.vx * dt * (1 - l.t / 0.5); }        // 통통 튀는 초기 이동
    if (!l.absorbed && l.t > l.hold) {
      l.absorbed = true; l.absorbT = 0; l.sx = l.x; l.sy = l.y;
      const tp = lootTargetPos(l.kind); l.tx = tp.x; l.ty = tp.y;
      // 흡수되는 순간 실제 지급
      if (l.kind === 'gold') { SAVE.gold += l.data.amount || 0; G.toast.push({ text: '+' + (l.data.amount || 0) + 'G', col: '#ffd76a', t: 0 }); SFX.coin && SFX.coin(); }
      else if (l.kind === 'essence') { SAVE.essence = (SAVE.essence || 0) + (l.data.amount || 0); G.toast.push({ text: '공명 정수 +' + (l.data.amount || 0), col: '#d38bff', t: 0 }); SFX.essence && SFX.essence(); }
      else if (l.kind === 'ticket') { SAVE.tickets = (SAVE.tickets || 0) + (l.data.amount || 0); G.toast.push({ text: '영입권 +' + (l.data.amount || 0), col: '#ffd76a', t: 0 }); SFX.ticket && SFX.ticket(); }
      else if (l.kind === 'shard') { SAVE.shards = (SAVE.shards || 0) + (l.data.amount || 0); G.toast.push({ text: '연성 파편 +' + (l.data.amount || 0), col: '#7fe8ff', t: 0 }); SFX.shard && SFX.shard(); }
      else if (l.kind === 'item' && l.item) {
        SAVE.inv.push(l.item);
        if (SAVE.inv.length > 44) {
          let worst = 0;
          for (let i = 1; i < SAVE.inv.length; i++) if (itemPower(SAVE.inv[i]) < itemPower(SAVE.inv[worst])) worst = i;
          if (SAVE.inv[worst] !== l.item) { const sold = SAVE.inv.splice(worst, 1)[0]; SAVE.gold += itemPrice(sold); }
        }
        const eq = autoEquipItem(l.item);
        if (eq && typeof refreshBattleTeam === 'function') refreshBattleTeam();
        const nm = (l.item.starFor ? '★' : '') + l.item.name;
        msg('획득! ' + nm, RAR[l.item.rarity].col, eq ? ('자동 장착 · ' + (CH_BY_ID[eq.charId] ? CH_BY_ID[eq.charId].name : '')) : itemStatText(l.item));
        if (l.sig) SFX.sigDrop(); else SFX.weapon(l.item.rarity);
      }
      writeSave();
    }
    if (l.absorbed) {
      l.absorbT += dt;
      const k = Math.min(1, l.absorbT / 0.34);
      const e = k * k;
      l.x = lerp(l.sx, l.tx, e);
      l.y = lerp(l.sy, l.ty, e) - Math.sin(k * Math.PI) * 16;
      if (k >= 1) l.done = true;
    }
  }
  G.loot = G.loot.filter(l => !l.done);
  if (L.inLoot !== true) L.inLoot = true;
}
const L = { inLoot: false };

/* ═════════ 스테이지 클리어 보상 (전부 바닥 드롭으로) ═════════ */
function rollChestItem(stage, isBoss, minRar) {
  let r = Math.random() + stage * 0.008 + (isBoss ? 0.45 : 0);
  let rar = 0;
  if (r > 1.42) rar = 5; else if (r > 1.2) rar = 4; else if (r > 0.98) rar = 3; else if (r > 0.72) rar = 2; else if (r > 0.42) rar = 1;
  if (minRar != null && rar < minRar) rar = minRar;
  rar = Math.min(5, rar);
  return makeItem(rar);
}
function addItemToBag(it) {
  SAVE.inv.push(it);
  if (SAVE.inv.length > 28) {
    let worst = 0;
    for (let i = 1; i < SAVE.inv.length; i++) if (itemPower(SAVE.inv[i]) < itemPower(SAVE.inv[worst])) worst = i;
    const sold = SAVE.inv.splice(worst, 1)[0];
    SAVE.gold += itemPrice(sold);
  }
  return it;
}
function rollChestItem(stage, isBoss, minRar) {
  let r = Math.random() + stage * 0.008 + (isBoss ? 0.45 : 0);
  let rar = 0;
  if (r > 1.42) rar = 5; else if (r > 1.2) rar = 4; else if (r > 0.98) rar = 3; else if (r > 0.72) rar = 2; else if (r > 0.42) rar = 1;
  if (minRar != null && rar < minRar) rar = minRar;
  rar = Math.min(5, rar);
  // ★전용 무기: 낮은 확률 (보스 8% / 일반 4%)
  const sigChance = isBoss ? 0.08 : SIG_CHANCE;
  if (Math.random() < sigChance) {
    const owned = Object.keys(SAVE.roster).filter(id => CH_BY_ID[id]);
    const pool = owned.length ? owned : SIG_WEAPONS ? Object.keys(SIG_WEAPONS) : [];
    const cid = pool[Math.floor(Math.random() * pool.length)];
    const it = makeSigWeapon(cid, Math.max(4, rar));
    if (it) return it;
  }
  return makeItem(rar);
}
function grantStageRewards(info, replayBoost) {
  if (!info) return;
  const stage = info.stage, isBoss = !!info.isBoss;
  const f = LAYOUT.field;
  const rx = () => f.x + f.w * rand(0.55, 0.86);
  const ry = () => f.y + f.h * rand(0.2, 0.86);
  const boost = replayBoost ? 1.25 : 1;
  // 1) 클리어 골드
  const gold = Math.round(((info.gold || 6) * 2.4 + stage * 4) * boost);
  spawnLoot('gold', { amount: gold }, rx(), ry(), { hold: 0.75 });
  // 2) 장비 (보스 2개 / 일반 1개 / 반복 파밍 시 1개 추가)
  const n = (isBoss ? 2 : 1) + (replayBoost && !isBoss && Math.random() < 0.35 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const it = rollChestItem(stage, isBoss);
    spawnLoot('item', { item: it }, rx(), ry(), { hold: 0.95 + i * 0.25 });
  }
  // 3) 영웅 영입권 (보스·3스테이지마다 확정 + 일반 22%)
  if (isBoss || stage % 3 === 0 || Math.random() < (replayBoost ? 0.34 : 0.22)) spawnLoot('ticket', { amount: 1 }, rx(), ry(), { hold: 1.0 });
  // 4) 공명 정수 (보스 확정 / 일반 65% / 반복 100%)
  if (isBoss || replayBoost || Math.random() < 0.65) spawnLoot('essence', { amount: 2 + Math.floor(stage / 4) + randi(0, 2) }, rx(), ry(), { hold: 0.85 });
  // 5) 연성 파편 (보스 확정 / 일반 45%)
  if (isBoss || Math.random() < 0.45) spawnLoot('shard', { amount: 1 + Math.floor(stage / 5) + (isBoss ? 1 : 0) }, rx(), ry(), { hold: 0.9 });
  writeSave();
}
function updateRewards(dt) {
  updateLoot(dt);
}
