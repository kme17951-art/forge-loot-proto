'use strict';
/* ═══════════════════════════════════════════════════════════════
   코어 · 8:8 오토배틀 · 스테이지 방치 파밍 · 투기장
   ═══════════════════════════════════════════════════════════════ */
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

const V = { w: 360, h: 240, scale: 3, cssW: 0, cssH: 0, dpr: 1 };
const LAYOUT = { hud: 40, field: { x: 0, y: 40, w: 360, h: 150 }, bench: { x: 0, y: 190, w: 360, h: 50 }, portrait: true };

function resize() {
  const cssW = Math.max(240, Math.floor(window.innerWidth));
  const cssH = Math.max(240, Math.floor(window.innerHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  V.cssW = cssW; V.cssH = cssH; V.dpr = dpr;
  // 픽셀 배율: 화면이 작으면 낮게, 크면 높게 (정수배)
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
  computeLayout();
  rescaleBattle();
}
function computeLayout() {
  const W = V.w, H = V.h;
  const hud = W < 260 ? 34 : 40;
  const portrait = W < H * 1.25;
  LAYOUT.portrait = portrait;
  LAYOUT.hud = hud;
  if (portrait) {
    const benchH = Math.min(96, Math.max(64, Math.round(H * 0.24)));
    LAYOUT.field = { x: 0, y: hud, w: W, h: H - hud - benchH };
    LAYOUT.bench = { x: 0, y: H - benchH, w: W, h: benchH };
  } else {
    const benchW = Math.min(132, Math.max(92, Math.round(W * 0.26)));
    LAYOUT.field = { x: 0, y: hud, w: W - benchW, h: H - hud };
    LAYOUT.bench = { x: W - benchW, y: hud, w: benchW, h: H - hud };
  }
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
  arenaWins: 0, essence: 0, recruits: 0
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
  paused: false, stageBackup: null, charFromRoster: false
};
function msg(text, col, sub) { G.msg = { text, col: col || '#ffd76a', sub: sub || '' }; G.msgT = 2.8; }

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
cv.addEventListener('pointerup', e => { IN.down = false; IN.downOnHot = false; });
cv.addEventListener('pointercancel', e => { IN.down = false; IN.downOnHot = false; });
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
    dmgTaken: 1, atk: 1, atkSpeed: 1, magic: 1, ranged: 1, heal: 1, crit: 0, maxHp: 1, gear: 1, active: []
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
      case '대장장이': if (t2) out.gear *= 1.12; break;
    }
  }
  return out;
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
function canRecruit() {
  return SAVE.gold >= recruitCost();
}
function startRecruit(charId) {
  if (SAVE.roster[charId] != null) { msg('이미 영입한 캐릭터', '#ff9a9a', '방출 후 다시 측정할 수 있습니다'); SFX.deny(); return false; }
  const cost = recruitCost();
  if (SAVE.gold < cost) { msg('골드 부족', '#ff9a9a', '필요 ' + cost + 'G'); SFX.deny(); return false; }
  SAVE.gold -= cost;
  SAVE.recruits++;
  writeSave();
  G.measure = { charId, t: 0, phase: 'charge', grade: -1, cost, done: false };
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
  if (SAVE.team.length < 8) SAVE.team.push(m.charId);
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

/* ═════════ 유닛 생성 ═════════ */
function equippedItem(charId) {
  let uid = SAVE.equip[charId];
  if (uid == null) return null;
  const n = parseInt(uid);
  return SAVE.inv.find(i => i.uid === n) || null;
}
function equipWeaponFor(charId) {
  const c = CH_BY_ID[charId];
  const it = equippedItem(charId);
  if (!it || !c) return 0;
  const match = it.type === c.weapon;
  return Math.round(it.atk * (match ? 1.25 : 0.85));
}

function makeAllyUnit(charId, slotIndex, syn) {
  const c = CH_BY_ID[charId];
  if (!c) return null;
  const asc = !!SAVE.asc[charId];
  const gm = gradeMul(charId);
  const gear = equipWeaponFor(charId) * syn.gear * gm;
  const magicMul = c.range > 40 ? syn.magic : 1;
  const rangedMul = c.range > 40 ? syn.ranged : 1;
  let maxHp = Math.round(c.hp * syn.maxHp * gm * (asc ? 1.08 : 1));
  let atk = Math.round((c.atk * gm + gear) * syn.atk * magicMul * (asc ? 1.1 : 1));
  return {
    side: 'ally', charId, key: charId + (asc ? '_asc' : ''),
    name: c.name, tag: c.tag, role: c.role,
    slot: slotIndex,
    x: 0, y: 0, tx: 0, ty: 0,
    hp: maxHp, maxHp, atk,
    range: c.range, cd: c.cd / (syn.atkSpeed * (asc && charId === 'hunter' ? 1.25 : 1) * (charId === 'wanderer' ? 1.2 : 1)),
    atkCd: rand(0, 0.5), speed: c.speed * (c.range > 40 ? 0.8 : 1),
    row: c.row, ranged: c.range > 40,
    hitFlash: 0, dead: false, deadT: 0, dir: 1, t: rand(0, 3), bob: rand(0, 6),
    slowT: 0, stunT: 0, ultT: 0, ultMax: 11,
    crit: 0.06 + (charId === 'hunter' ? 0.19 : 0) + syn.crit,
    asc, dmgTakenMul: (charId === 'guardian' ? 0.8 : 1) * (asc && charId === 'paladin' ? 0.88 : 1) * syn.dmgTaken,
    size: 18, isBoss: false, syn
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
      crit: 0.05, dmgTakenMul: 1, size: 42, slot: slotIndex, color: b.color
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
    crit: 0.05, dmgTakenMul: 1, size: 17, slot: slotIndex
  };
}

/* ═════════ 전투 생성 ═════════ */
function startBattle(mode, opts) {
  opts = opts || {};
  const syn = synergyBonus(SAVE.team.filter(id => CH_BY_ID[id]));
  const b = {
    mode, t: 0, over: false, result: null, units: [], projectiles: [], fx: [], texts: [], gained: 0, itemsGained: 0,
    stage: G.stage, syn, info: null, spawnT: 0, wave: 0, introT: 0, vsName: ''
  };
  G.battle = b;
  const field = LAYOUT.field;
  if (mode === 'stage') {
    const info = stageInfo(G.stage);
    b.info = info;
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
      const u = makeAllyUnit(id, i, syn2);
      if (u) {
        u.side = 'enemy'; u.dir = -1;
        const pw = opp.power;
        u.maxHp = Math.round(u.maxHp * pw); u.hp = u.maxHp;
        u.atk = Math.round(u.atk * pw);
        b.units.push(u); placeUnit(u, i, field);
      }
    });
  }
  b.introT = 1.1;
  layoutUnits();
  return b;
}
function slotPos(side, slotIndex, field, isBoss) {
  const isFront = slotIndex < 4;
  const col = isFront ? 0 : 1;
  const rowIdx = slotIndex % 4;
  let fx, fy;
  if (side === 'ally') fx = col === 0 ? 0.34 : 0.20;
  else fx = col === 0 ? 0.66 : 0.80;
  if (isBoss) { fx = 0.74; fy = 0.5; }
  else fy = [0.20, 0.40, 0.62, 0.82][rowIdx];
  return { x: field.x + field.w * fx, y: field.y + field.h * fy };
}
function placeUnit(u, slotIndex, field, isBoss) {
  const p = slotPos(u.side, slotIndex, field, isBoss);
  u.x = p.x; u.y = p.y;
  u.homeX = p.x; u.homeY = p.y;
}
function layoutUnits() {
  if (!G.battle) return;
  const field = LAYOUT.field;
  for (const u of G.battle.units) {
    const p = slotPos(u.side, u.slot, field, u.isBoss);
    if (u.dead) { u.x = p.x; u.y = p.y; continue; }
    if (u.homeX == null) { u.x = p.x; u.y = p.y; }
    u.homeX = p.x; u.homeY = p.y;
  }
}
function rescaleBattle() {
  if (!G.battle) return;
  const field = LAYOUT.field;
  for (const u of G.battle.units) {
    const p = slotPos(u.side, u.slot, field, u.isBoss);
    if (u.homeX == null) { u.x = p.x; u.y = p.y; }
    else {
      const dx = u.x - u.homeX, dy = u.y - u.homeY;
      u.homeX = p.x; u.homeY = p.y;
      u.x = p.x + dx; u.y = p.y + dy;
    }
  }
}

/* ═════════ 전투 업데이트 ═════════ */
function aliveOf(b, side) { return b.units.filter(u => u.side === side && !u.dead); }
function chooseTarget(b, u) {
  const foes = aliveOf(b, u.side === 'ally' ? 'enemy' : 'ally');
  if (!foes.length) return null;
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
function updateBattle(dt) {
  const b = G.battle;
  if (!b) return;
  b.t += dt;
  if (b.introT > 0) { b.introT -= dt; return; }
  // 유닛
  for (const u of b.units) {
    if (u.dead) { u.deadT += dt; continue; }
    u.t += dt; u.bob += dt * 4;
    u.hitFlash = Math.max(0, u.hitFlash - dt);
    u.slowT = Math.max(0, u.slowT - dt);
    u.stunT = Math.max(0, u.stunT - dt);
    u.ultT = Math.min(u.ultMax, u.ultT + dt * (u.side === 'ally' ? 1 : 0));
    u.atkCd = Math.max(0, u.atkCd - dt * (u.slowT > 0 ? 0.7 : 1));

    // 패시브: 사제 치유
    if (u.charId === 'priest') {
      u.healT = (u.healT || 0) + dt;
      if (u.healT > 3) {
        u.healT = 0;
        const allies = aliveOf(b, 'ally').filter(a => a.hp < a.maxHp);
        if (allies.length) {
          allies.sort((a, c2) => a.hp / a.maxHp - c2.hp / c2.maxHp);
          const tgt = allies[0];
          const heal = Math.round(u.atk * 3.2 * (b.syn.heal || 1));
          tgt.hp = Math.min(tgt.maxHp, tgt.hp + heal);
          addText(b, tgt.x, tgt.y - tgt.size - 6, '+' + heal, '#7cf07c', 1);
          addFx(b, { kind: 'heal', x: tgt.x, y: tgt.y - 8, t: 0, life: 0.5 });
        }
      }
    }
    // 궁극기
    if (u.ultT >= u.ultMax && u.side === 'ally') {
      u.ultT = 0;
      castUlt(b, u);
    }
    // 광전사 분노
    let atkMul = 1;
    if (u.charId === 'berserker' && u.side === 'ally') atkMul = 1 + (1 - u.hp / u.maxHp) * 0.6;
    if (u.buffT > 0) { u.buffT -= dt; atkMul *= 2; }

    if (u.stunT > 0) continue;
    const target = u.target && !u.target.dead ? u.target : (u.target = chooseTarget(b, u));
    if (!target) { u.state = 'idle'; continue; }
    const dx = target.x - u.x, dy = target.y - u.y;
    const dist = Math.hypot(dx, dy);
    u.dir = dx >= 0 ? 1 : -1;
    const reach = u.range + (target.size || 18) * 0.45;
    if (dist > reach) {
      // 이동
      const sp = u.speed * (u.slowT > 0 ? 0.65 : 1) * (u.isBoss ? 1 : 1);
      const nx = dx / (dist || 1), ny = dy / (dist || 1);
      u.x += nx * sp * dt;
      u.y += ny * sp * dt * 0.9;
      u.state = 'move';
      u.walk = (u.walk || 0) + dt * 6;
    } else {
      u.state = 'attack';
      if (u.atkCd <= 0) {
        u.atkCd = u.cd;
        u.swing = 0.22;
        if (u.ranged) {
          shoot(b, u, target);
        } else {
          const isCrit = Math.random() < (u.crit || 0.05);
          const dmg = Math.round(u.atk * atkMul * (isCrit ? 2 : 1) * rand(0.92, 1.08));
          dealDamage(b, u, target, dmg, isCrit, 'melee');
          if (u.charId === 'wanderer' && u.side === 'ally' && Math.random() < 0.25) {
            setTimeout(() => { if (G.battle === b && !target.dead) dealDamage(b, u, target, Math.round(dmg * 0.7), false, 'melee'); }, 110);
          }
        }
      }
    }
    u.swing = Math.max(0, (u.swing || 0) - dt);
    // 진형 유지: 각자 진영에서 일정 거리까지만 전진
    const f = LAYOUT.field;
    const cx0 = f.x + f.w / 2;
    const minX = u.side === 'ally' ? u.homeX - 10 : cx0 + 12;
    const maxX = u.side === 'ally' ? cx0 - 12 : u.homeX + 10;
    u.x = clamp(u.x, Math.max(f.x + 10, minX), Math.min(f.x + f.w - 10, maxX));
    const lane = f.h * 0.13;
    u.y = clamp(u.y, Math.max(f.y + 12, u.homeY - lane), Math.min(f.y + f.h - 10, u.homeY + lane));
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
  // 투사체
  for (const p of b.projectiles) {
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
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
  // 무승부 방지: 45초 경과 시 잔존 체력 비율로 판정
  if (!b.over && b.t > 45) {
    const hpA = b.units.filter(u => u.side === 'ally' && !u.dead).reduce((a, u) => a + u.hp / u.maxHp, 0);
    const hpE = b.units.filter(u => u.side === 'enemy' && !u.dead).reduce((a, u) => a + u.hp / u.maxHp, 0);
    endBattle(b, hpA >= hpE);
    return;
  }
  // 승패
  if (!b.over) {
    const a = aliveOf(b, 'ally').length, e = aliveOf(b, 'enemy').length;
    if (e === 0) endBattle(b, true);
    else if (a === 0) endBattle(b, false);
  }
}
function shoot(b, u, target) {
  const ang = Math.atan2(target.y - u.y, target.x - u.x);
  const speed = u.charId === 'ranger' || u.key === 'bow' ? 260 : 190;
  const kind = u.charId === 'pyromancer' ? 'fire' : u.charId === 'cryomancer' ? 'ice' : u.charId === 'priest' ? 'holy' : 'arrow';
  b.projectiles.push({
    x: u.x + Math.cos(ang) * 6, y: u.y - u.size * 0.5 + Math.sin(ang) * 4,
    vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
    target, owner: u, kind, t: 0, dmg: u.atk, crit: Math.random() < (u.crit || 0.05),
    splash: u.charId === 'pyromancer'
  });
  SFX.shoot(kind);
}
function onProjectileHit(b, p) {
  const tgt = p.target;
  if (!tgt || tgt.dead) return;
  const dmg = Math.round(p.dmg * (p.crit ? 2 : 1) * rand(0.92, 1.08));
  dealDamage(b, p.owner, tgt, dmg, p.crit, 'ranged');
  if (p.kind === 'fire') {
    addFx(b, { kind: 'boom', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.4, r: 26, col: '#ff7a2a' });
    for (const e of aliveOf(b, tgt.side)) {
      if (e !== tgt && Math.hypot(e.x - tgt.x, e.y - tgt.y) < 34 && p.splash) {
        dealDamage(b, p.owner, e, Math.round(dmg * 0.3), false, 'magic');
      }
    }
  } else if (p.kind === 'ice') {
    tgt.slowT = 1.6;
    addFx(b, { kind: 'ice', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.45 });
  } else if (p.kind === 'holy') {
    addFx(b, { kind: 'holy', x: tgt.x, y: tgt.y - 6, t: 0, life: 0.4 });
  }
  if (p.owner && p.owner.charId === 'ranger' && p.owner.side === 'ally' && Math.random() < 0.2) {
    shoot(b, p.owner, tgt);  // 연사
  }
}
function dealDamage(b, src, tgt, dmg, crit, kind) {
  let val = dmg;
  if (tgt.side === 'ally') val = Math.round(val * (tgt.dmgTakenMul || 1));
  if (tgt.side === 'enemy' && tgt.dmgTakenMul) val = Math.round(val * tgt.dmgTakenMul);
  tgt.hp -= val;
  tgt.hitFlash = 0.12;
  addText(b, tgt.x + rand(-3, 3), tgt.y - tgt.size * 0.9, val, crit ? '#ffe27a' : (tgt.side === 'ally' ? '#ff8a8a' : '#ffffff'), crit ? 2 : 1);
  addFx(b, { kind: 'hit', x: tgt.x, y: tgt.y - tgt.size * 0.5, t: 0, life: 0.2, col: kind === 'magic' ? '#ffb06a' : '#fff0d0' });
  if (crit) SFX.crit(); else SFX.hit(kind === 'magic');
  if (tgt.isBoss) G.shake = Math.min(4, G.shake + 0.5);
}
function castUlt(b, u) {
  const foes = aliveOf(b, 'enemy');
  if (!foes.length) return;
  const c = CH_BY_ID[u.charId];
  if (!c) return;
  SFX.ult();
  G.shake = 3;
  const dmgMul = (SAVE.asc[u.charId] && u.charId === 'paladin') ? 1.4 : 1;
  addFx(b, { kind: 'ult', x: u.x, y: u.y - 8, t: 0, life: 0.6, col: c.hidden && SAVE.asc[u.charId] ? c.hidden.aura : '#ffe27a' });
  addText(b, u.x, u.y - u.size - 14, c.ult.name, '#ffe27a', 1);
  switch (u.charId) {
    case 'guardian':
      foes.slice(0, 3).forEach(f => { dealDamage(b, u, f, u.atk * 2, false, 'melee'); f.stunT = 0.8; f.x += (f.x - u.x) * 0.12; });
      break;
    case 'wanderer':
      for (let i = 0; i < 3; i++) setTimeout(() => { if (G.battle === b && !foes[0].dead) dealDamage(b, u, foes[0], u.atk * 0.9, false, 'melee'); }, i * 90);
      break;
    case 'paladin':
      foes.forEach(f => dealDamage(b, u, f, u.atk * 1.5 * dmgMul, false, 'magic'));
      addFx(b, { kind: 'beam', x: u.x, y: u.y - 10, t: 0, life: 0.5, col: '#fff2a0' });
      break;
    case 'hunter': {
      const weak = foes.slice().sort((a, c2) => a.hp - c2.hp)[0];
      u.x = weak.x - 14; u.y = weak.y;
      dealDamage(b, u, weak, u.atk * 3, true, 'melee');
      break;
    }
    case 'pyromancer':
      foes.forEach(f => {
        dealDamage(b, u, f, u.atk * 1.3, false, 'magic');
        addFx(b, { kind: 'boom', x: f.x, y: f.y - 4, t: 0, life: 0.4, r: 18, col: '#ff7a2a' });
      });
      break;
    case 'cryomancer':
      foes.slice(0, 3).forEach(f => { dealDamage(b, u, f, u.atk * 1.1, false, 'magic'); f.stunT = 2; });
      break;
    case 'ranger':
      foes.forEach(f => { dealDamage(b, u, f, u.atk * 1.1, false, 'ranged'); });
      break;
    case 'priest': {
      aliveOf(b, 'ally').forEach(a => {
        a.hp = Math.min(a.maxHp, a.hp + u.atk * 5);
        addText(b, a.x, a.y - a.size, '+', '#7cf07c', 1);
      });
      break;
    }
    case 'berserker':
      u.buffT = 5;
      break;
    case 'smith':
      dealDamage(b, u, foes[0], u.atk * 3.4, false, 'melee');
      addFx(b, { kind: 'boom', x: foes[0].x, y: foes[0].y - 6, t: 0, life: 0.4, r: 22, col: '#ffc63f' });
      break;
  }
}
function onUnitDeath(b, u) {
  SFX.death(u.isBoss);
  addFx(b, { kind: 'die', x: u.x, y: u.y - 6, t: 0, life: 0.6, col: u.side === 'ally' ? '#ff8a8a' : '#ffd0a0' });
  if (u.side === 'enemy') {
    // 골드 드랍
    const info = b.info || { gold: 6, stage: 1 };
    const gold = Math.round((info.gold || 6) * (u.isBoss ? 6 : 1) * rand(0.8, 1.2) * (SAVE.asc.hunter ? 1.25 : 1));
    SAVE.gold += gold; SAVE.totalGold += gold; b.gained += gold;
    G.drops.push({ kind: 'gold', x: u.x, y: u.y - 8, tx: LAYOUT.hud > 0 ? V.w - 60 : V.w - 60, ty: 12, t: 0, val: gold, done: false });
    // 아이템 드랍
    const dropChance = u.isBoss ? 1 : 0.055 * (SAVE.asc.hunter ? 1.25 : 1);
    if (Math.random() < dropChance) {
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
      // 헌터 히든: 전투 중 장비 2개
      if (b.itemsGained >= 2 && SAVE.team.includes('hunter')) checkAscend('hunter', 'items');
    }
  }
}
function addText(b, x, y, val, col, sc) {
  b.texts.push({ x, y, val: String(val), col, t: 0, life: sc > 1 ? 0.9 : 0.65, vy: sc > 1 ? -34 : -26, sc: sc || 1 });
}
function addFx(b, f) { b.fx.push(f); }

function endBattle(b, win) {
  b.over = true;
  b.result = win ? 'win' : 'lose';
  if (b.mode === 'stage') {
    if (win) {
      G.stage++;
      SAVE.best = Math.max(SAVE.best, G.stage);
      SAVE.stage = G.stage;
      G.lastWinner = 'win';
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
      if (b.gained > 0) G.toast.push({ text: '+' + b.gained + 'G', col: '#ffd76a', t: 0 });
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
function equipTo(charId, uid) {
  if (uid == null) { delete SAVE.equip[charId]; writeSave(); return; }
  SAVE.equip[charId] = uid;
  writeSave();
}
function sellItem(uid) {
  const idx = SAVE.inv.findIndex(i => i.uid === uid);
  if (idx < 0) return 0;
  const it = SAVE.inv[idx];
  const price = itemPrice(it);
  SAVE.gold += price;
  SAVE.inv.splice(idx, 1);
  for (const cid in SAVE.equip) if (parseInt(SAVE.equip[cid]) === uid) delete SAVE.equip[cid];
  writeSave();
  return price;
}
function fuseGreatChance() {
  let p = 0.22 + (SAVE.asc.smith ? 0.1 : 0);
  if (SAVE.team.includes('smith')) p += 0.05;
  return Math.min(0.85, p);
}
function doFuse(uidA, uidB) {
  const a = SAVE.inv.find(i => i.uid === uidA), b2 = SAVE.inv.find(i => i.uid === uidB);
  if (!a || !b2 || a.rarity !== b2.rarity || a.rarity >= 5) return null;
  const great = Math.random() < fuseGreatChance();
  const rar = Math.min(5, a.rarity + (great ? 2 : 1));
  const src = a.atk > b2.atk ? a : b2;
  const it = makeItem(rar, { type: src.type });
  it.atk = Math.round(src.atk * 1.45 + rar * 4);
  SAVE.inv = SAVE.inv.filter(i => i.uid !== uidA && i.uid !== uidB);
  for (const cid in SAVE.equip) {
    const v = parseInt(SAVE.equip[cid]);
    if (v === uidA || v === uidB) delete SAVE.equip[cid];
  }
  SAVE.inv.push(it);
  SAVE.fusions++;
  writeSave();
  SFX.fuse(great);
  checkAscend('smith', 'fuse');
  return { item: it, great };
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
