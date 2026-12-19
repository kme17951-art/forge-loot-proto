'use strict';
/* ═══════════════════ 플레이어 · 몬스터 · 보스 · 전투 ═══════════════════ */

function CH_DEF() {
  return CHAR_DEFS.find(c => c.id === SAVE.char) || CHAR_DEFS[0];
}
function charSprites() {
  const id = SAVE.char + (SAVE.asc[SAVE.char] ? '_asc' : '');
  return CHAR_SPR[id] || CHAR_SPR.smith;
}

const P = {
  x: 350, y: 300, vx: 0, vy: 0, r: 6, speed: 62,
  hp: 100, maxHp: 100, dir: 'down', dirX: 0, dirY: 1,
  atkCd: 0, atkTimer: 0, swingT: 0, swingFrom: 0, swingTo: 0, swingAng: 0, swingDirSign: 1,
  dashCd: 0, dashT: 0, dashVX: 0, dashVY: 0, inv: 0, knockVX: 0, knockVY: 0,
  animT: 0, moving: false, stepT: 0, alive: true, hurtFlash: 0,
  slashCol: '#ffffff', rangeBonus: 1, novaT: 0, holyT: 0,
  trail: []
};
G.player = P;

function playerStats() {
  const c = CH_DEF();
  const asc = !!SAVE.asc[c.id];
  const st = {
    maxHp: 100 + (SAVE.up.hp || 0) * 20,
    atkBonus: (SAVE.up.atk || 0) * 4,
    speed: 64 + (SAVE.up.spd || 0) * 5,
    crit: 0.06 + (SAVE.up.crit || 0) * 0.03,
    critMul: 2.0,
    magnet: 32 + (SAVE.up.magnet || 0) * 10,
    dashCd: 1.5,
    atkSpeed: 1,
    dmgTaken: 1,
    goldMul: 1,
    knock: 1,
    range: 1
  };
  if (c.id === 'smith') { st.fulFusionBonus = 0.10; st.knock = 1.15; st.range = 1.15; }
  if (c.id === 'wanderer') { st.speed *= 1.2; st.atkSpeed *= 1.25; st.dashCd *= 0.7; }
  if (c.id === 'paladin') { st.maxHp *= 1.3; }
  if (c.id === 'hunter') { st.goldMul *= 1.15; st.magnet += 14; }
  if (asc) {
    if (c.id === 'smith') { st.atkBonus += 6; st.fulFusionBonus = (st.fulFusionBonus || 0) + 0.1; st.range *= 1.1; }
    if (c.id === 'wanderer') { st.crit += 0.10; st.atkSpeed *= 1.15; }
    if (c.id === 'paladin') { st.dmgTaken *= 0.85; }
    if (c.id === 'hunter') { st.speed *= 1.1; st.magnet *= 2; st.goldMul *= 1.2; }
  }
  return st;
}
function weaponOf(it) {
  if (!it) return { id: 'fist', name: '맨손', atk: 1, reach: 14, arc: 1.0, cd: 0.32, swing: 0.14 };
  return it.def;
}
function playerAtkValue() {
  const st = playerStats();
  const it = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
  const w = weaponOf(it);
  let base = 9 + st.atkBonus + (it ? itemPower(it) * 1.2 : 0) + w.atk * 0.6;
  if (st.atkMul) base *= st.atkMul;
  return Math.round(base);
}

function resetPlayer(full) {
  const st = playerStats();
  P.maxHp = Math.round(st.maxHp);
  P.hp = full === false ? Math.min(P.hp, P.maxHp) : P.maxHp;
  P.x = G.arena.w / 2; P.y = G.arena.h / 2 + 40;
  P.vx = P.vy = 0; P.inv = 1.2; P.dashCd = 0; P.atkCd = 0; P.atkTimer = 0; P.alive = true;
  P.dir = 'down'; P.dirX = 0; P.dirY = 1; P.novaT = 0; P.holyT = 0;
}

/* ── 입력 → 이동/공격 ── */
function playerInput() {
  let mx = 0, my = 0;
  if (K['a'] || K['arrowleft']) mx -= 1;
  if (K['d'] || K['arrowright']) mx += 1;
  if (K['w'] || K['arrowup']) my -= 1;
  if (K['s'] || K['arrowdown']) my += 1;
  if (IN.joy.active && (Math.abs(IN.joy.dx) > 0.08 || Math.abs(IN.joy.dy) > 0.08)) {
    mx = IN.joy.dx; my = IN.joy.dy;
  }
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  return { mx, my, m: Math.min(1, m) };
}

function updatePlayer(dt) {
  const st = playerStats();
  P.novaT -= dt; P.holyT -= dt;
  if (IN.btn.attackT > 0) IN.btn.attackT -= dt;
  if (IN.btn.dashT > 0) IN.btn.dashT -= dt;
  P.inv = Math.max(0, P.inv - dt);
  P.atkCd = Math.max(0, P.atkCd - dt);
  P.dashCd = Math.max(0, P.dashCd - dt);
  P.hurtFlash = Math.max(0, P.hurtFlash - dt);
  P.swingT = Math.max(0, P.swingT - dt);

  const inp = playerInput();
  P.moving = inp.m > 0.12;

  // 대시
  if ((K['shift'] || IN.btn.dashT > 0) && P.dashCd <= 0 && !P.dashT) {
    IN.btn.dashT = 0;
    let dx = inp.mx, dy = inp.my;
    if (!P.moving) { dx = P.dirX; dy = P.dirY; }
    const d = Math.hypot(dx, dy) || 1;
    P.dashT = 0.17; P.dashCd = st.dashCd; P.dashVX = dx / d * 300; P.dashVY = dy / d * 300;
    P.inv = Math.max(P.inv, 0.3);
    SFX.dash();
    for (let i = 0; i < 5; i++) G.parts.push({ x: P.x, y: P.y, vx: rand(-20, 20), vy: rand(-10, 10), life: 0.3, max: 0.3, col: '#9fb6ff', size: 2, kind: 'spark', grav: 0 });
  }

  let vx, vy;
  if (P.dashT > 0) {
    P.dashT -= dt;
    if (P.dashT <= 0) { P.dashT = 0; }
    vx = P.dashVX; vy = P.dashVY;
    P.trail.push({ x: P.x, y: P.y, dir: P.dir, t: 0.2 });
  } else {
    const spd = st.speed;
    vx = inp.mx * spd; vy = inp.my * spd;
    if (P.moving) {
      P.dirX = inp.mx; P.dirY = inp.my;
      if (Math.abs(inp.mx) > Math.abs(inp.my)) P.dir = inp.mx > 0 ? 'right' : 'left';
      else P.dir = inp.my > 0 ? 'down' : 'up';
      P.animT += dt * (1 + spd / 42);
    } else P.animT += dt * 1.2;
  }
  P.trail = P.trail.filter(t => (t.t -= dt) > 0);

  P.vx = vx + P.knockVX; P.vy = vy + P.knockVY;
  P.knockVX *= 0.86; P.knockVY *= 0.86;
  if (Math.abs(P.knockVX) < 1) P.knockVX = 0;
  if (Math.abs(P.knockVY) < 1) P.knockVY = 0;

  let nx = P.x + P.vx * dt, ny = P.y + P.vy * dt;
  const b = collisionRects();
  nx = clamp(nx, 24 + P.r, G.arena.w - 24 - P.r);
  ny = clamp(ny, 26 + P.r, G.arena.h - 18 - P.r);
  for (const p of G.props) {
    if (p.kind !== 'pillar') continue;
    const dx = nx - p.x, dy = (ny - p.y) * 0.7, d = Math.hypot(dx, dy);
    if (d < 11) { const a = Math.atan2(dy, dx); nx = p.x + Math.cos(a) * 11; ny = p.y + Math.sin(a) * 11 / 0.7; }
  }
  P.x = nx; P.y = ny;

  // 공격
  const wantAtk = K[' '] || K['j'] || IN.btn.attackT > 0;
  if (wantAtk && P.atkCd <= 0) {
    IN.btn.attackT = 0;
    doAttack(st);
  }
  // 이동 중 상자 자동 개봉
  openChestAt();

  // 마을 포탈
  if (G.portal && Math.hypot(G.portal.x - P.x, G.portal.y - P.y) < 16) {
    SFX.portal();
    nextFloor();
  }
  // 성기사 각성: 주기적 성광
  const c = CH_DEF();
  if (SAVE.asc.paladin && P.holyT <= 0) {
    P.holyT = 2.5;
    holyNova(P.x, P.y - 6, 74, Math.round(playerAtkValue() * 0.9), '#fff2a0');
  }
}
function collisionRects() { return null; }

function doAttack(st) {
  const it = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
  const w = weaponOf(it);
  const baseAng = P.moving ? Math.atan2(P.dirY, P.dirX) : Math.atan2(P.dirY, P.dirX);
  const arc = w.arc * (st.range || 1);
  P.atkTimer = w.swing;
  P.atkCd = w.cd / (st.atkSpeed || 1);
  P.swingT = w.swing;
  P.swingAng = baseAng;
  P.swingFrom = baseAng - arc / 2;
  P.swingTo = baseAng + arc / 2;
  const rar = it ? it.rarity : 0;
  P.slashCol = it ? lighten(RAR[rar].col, 0.3) : '#e6ecf5';
  SFX.slash();
  // 히트 판정
  const reach = w.reach * (st.range || 1) + 4;
  let hits = 0;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - P.x, e.y - P.y) - e.r;
    if (d > reach) continue;
    const a = Math.atan2(e.y - P.y, e.x - P.x);
    if (Math.abs(angDiff(a, baseAng)) > arc / 2 + 0.35) continue;
    damageEnemy(e, playerAtkValue(), baseAng, st);
    hits++;
  }
  const b = G.boss;
  if (b && !b.dead) {
    const d = Math.hypot(b.x - P.x, b.y - P.y) - b.size * 0.42;
    const a = Math.atan2(b.y - P.y, b.x - P.x);
    if (d <= reach + 3 && Math.abs(angDiff(a, baseAng)) < arc / 2 + 0.5) {
      damageBoss(playerAtkValue(), baseAng, st);
      hits++;
    }
  }
  // 휘두름 잔상
  for (let i = 0; i < 3; i++) {
    const t = i / 3;
    G.parts.push({
      x: P.x, y: P.y - 4, kind: 'slash', life: 0.16 + t * 0.05, max: 0.2,
      ang: lerp(P.swingFrom, P.swingTo, 0.35 + t * 0.2), r: reach, col: P.slashCol, w: w.arc * (st.range || 1)
    });
  }
  // 살짝 앞으로 파고들기
  P.knockVX += Math.cos(baseAng) * 42;
  P.knockVY += Math.sin(baseAng) * 42;
  if (hits > 0) { hitstop(0.05); shake(1.4); }
}
function damageEnemy(e, dmg, ang, st) {
  st = st || playerStats();
  const crit = Math.random() < st.crit;
  let val = Math.round(dmg * (crit ? st.critMul : 1) * rand(0.92, 1.08));
  e.hp -= val;
  e.flash = 0.09;
  e.hurtT = 0.12;
  e.state = e.hp <= 0 ? 'die' : 'chase';
  const kb = (crit ? 110 : 70) * (st.knock || 1) * (e.big ? 0.45 : 1);
  e.kx = Math.cos(ang) * kb; e.ky = Math.sin(ang) * kb;
  dmgText(e.x + rand(-3, 3), e.y - e.r * 1.4, val, crit ? '#ffe27a' : '#ffffff', crit);
  spark(e.x, e.y - 2, crit ? 12 : 7, crit ? '#ffe27a' : '#ffd0a0', crit ? 120 : 80, 0.3);
  crit ? SFX.crit() : SFX.hit(false);
}
function damageBoss(dmg, ang, st) {
  const b = G.boss; if (!b) return;
  st = st || playerStats();
  const crit = Math.random() < st.crit;
  const val = Math.round(dmg * (crit ? st.critMul : 1) * rand(0.92, 1.08));
  b.hp -= val;
  b.flash = 0.08;
  dmgText(b.x + rand(-6, 6), b.y - b.size * 0.7, val, crit ? '#ffe27a' : '#ffffff', crit);
  spark(b.x + rand(-8, 8), b.y - 4, crit ? 16 : 9, '#ffd0a0', 120, 0.35);
  crit ? SFX.crit() : SFX.hit(true);
  if (b.hp <= 0) { b.hp = 0; b.dead = true; postBossDeath(b); }
  else if (b.hp < b.maxHp * 0.5 && b.phase === 1) {
    b.phase = 2; b.speed = (b.speed || 24) * 1.25; b.atkCd = Math.min(b.atkCd, 0.8);
    msg(b.name + ' 격노!', '#ff7a5a');
    shake(4); SFX.bossRoar();
  }
}
function postBossDeath(b) {
  spark(b.x, b.y - 4, 40, '#ffd76a', 130, 0.7);
  ring(b.x, b.y, '#ffffff', 4, 70, 0.5, 2);
  defeatBoss();
}
function holyNova(x, y, radius, dmg, col) {
  ring(x, y, col || '#fff2a0', 6, radius, 0.4, 2.5);
  spark(x, y, 14, col || '#fff2a0', 90, 0.4);
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (Math.hypot(e.x - x, e.y - y) < radius) {
      e.hp -= dmg; e.flash = 0.1; e.state = e.hp <= 0 ? 'die' : e.state;
      dmgText(e.x, e.y - e.r, dmg, col || '#fff2a0');
    }
  }
  const b = G.boss;
  if (b && !b.dead && Math.hypot(b.x - x, b.y - y) < radius + b.size * 0.4) {
    b.hp -= dmg; b.flash = 0.1;
    dmgText(b.x, b.y - b.size * 0.7, dmg, col || '#fff2a0');
    if (b.hp <= 0) { b.hp = 0; b.dead = true; postBossDeath(b); }
  }
}
function damagePlayer(amount, srcX, srcY) {
  if (P.inv > 0 || !P.alive) return false;
  const st = playerStats();
  const dmg = Math.max(1, Math.round(amount * st.dmgTaken));
  P.hp -= dmg;
  P.inv = 0.85;
  P.hurtFlash = 0.3;
  G.bossNoHit = false;
  SFX.hurt();
  shake(3.4);
  dmgText(P.x, P.y - 18, dmg, '#ff5a5a');
  spark(P.x, P.y - 6, 10, '#ff5a5a', 90, 0.4);
  if (srcX != null) {
    const a = Math.atan2(P.y - srcY, P.x - srcX);
    P.knockVX = Math.cos(a) * 130; P.knockVY = Math.sin(a) * 130;
  }
  // 성기사 특성: 성스러운 반격
  if (CH_DEF().id === 'paladin' && Math.random() < 0.3) {
    holyNova(P.x, P.y - 6, 56, Math.round(playerAtkValue() * 0.6), '#ffe9a0');
    msg('성스러운 반격!', '#ffe9a0');
  }
  if (P.hp <= 0) { P.hp = 0; playerDie(); }
  return true;
}
function playerDie() {
  P.alive = false;
  G.state = 'dead';
  G.deathT = 0;
  SFX.death();
  shake(6);
  spark(P.x, P.y - 6, 24, '#ff5a5a', 110, 0.7);
  if (typeof onPlayerDeath === 'function') onPlayerDeath();
}

/* ═══════════════ 몬스터 ═══════════════ */
const ENEMY_DEF = {
  slime: { sprite: 'slime', hp: 26, speed: 24, dmg: 6, r: 7, gold: 2, xp: 1, big: false },
  goblin: { sprite: 'goblin', hp: 40, speed: 38, dmg: 8, r: 7, gold: 3, xp: 1 },
  skeleton: { sprite: 'skeleton', hp: 58, speed: 27, dmg: 10, r: 7, gold: 4, xp: 2 },
  imp: { sprite: 'imp', hp: 34, speed: 33, dmg: 7, r: 6, gold: 4, xp: 2 }
};
function spawnEnemy(type, x, y, elite) {
  const d = ENEMY_DEF[type];
  const k = 1 + (G.floor - 1) * 0.32 + Math.floor((G.floor - 1) / 3) * 0.5;
  const maxHp = Math.round(d.hp * k * (elite ? 2.4 : 1));
  G.enemies.push({
    type, sprite: d.sprite, x, y, vx: 0, vy: 0, kx: 0, ky: 0,
    hp: maxHp, maxHp, dmg: Math.round(d.dmg * (1 + (G.floor - 1) * 0.16) * (elite ? 1.4 : 1)),
    r: d.r * (elite ? 1.45 : 1), speed: d.speed * (elite ? 0.95 : 1) * (1 + (G.floor - 1) * 0.05),
    gold: Math.round(d.gold * (1 + G.floor * 0.3) * (elite ? 3 : 1)),
    state: 'chase', t: rand(0, 1), flash: 0, atkCd: rand(0.3, 1.4), hurtT: 0,
    elite: !!elite, big: !!elite, dead: false, anim: rand(0, 6), face: 1, hopT: rand(0.4, 1.6), wind: 0
  });
}
function updateEnemies(dt) {
  const stats = playerStats();
  for (const e of G.enemies) {
    if (e.dead) continue;
    e.t += dt; e.anim += dt * 6;
    if (e.squash > 0) e.squash = Math.max(0, e.squash - dt * 1.6);
    e.flash = Math.max(0, e.flash - dt);
    e.hurtT = Math.max(0, e.hurtT - dt);
    e.atkCd = Math.max(0, e.atkCd - dt);
    e.touchCd = Math.max(0, (e.touchCd || 0) - dt);
    if (e.aggro == null) e.aggro = false;
    const dx = P.x - e.x, dy = P.y - e.y, d = Math.hypot(dx, dy) || 1;
    let spd = e.speed;
    if (e.hurtT > 0) spd *= 0.15;
    // 어그로: 일정 거리 안에 들어와야 추격, 그 전엔 배회
    if (!e.aggro && d < 170) { e.aggro = true; e.wind = Math.max(e.wind, 0.25); }
    if (e.aggro && d > 320) e.aggro = false;
    if (!e.aggro) {
      e.t2 = (e.t2 || 0) + dt;
      if (!e.wander || e.t2 > 2.2) { e.t2 = 0; e.wander = { x: rand(-1, 1), y: rand(-1, 1) }; }
      e.vx = e.wander.x * spd * 0.25; e.vy = e.wander.y * spd * 0.25;
      e.x += (e.vx + e.kx) * dt; e.y += (e.vy + e.ky) * dt;
      e.kx *= 0.85; e.ky *= 0.85;
      e.x = clamp(e.x, 24 + e.r, G.arena.w - 24 - e.r);
      e.y = clamp(e.y, 26 + e.r, G.arena.h - 18 - e.r);
      if (e.hp <= 0 && !e.dead) { e.dead = true; onEnemyDeath(e); }
      continue;
    }

    if (e.type === 'slime') {
      e.hopT -= dt;
      if (e.hopT <= 0 && d < 220) {
        e.hopT = rand(1.0, 1.7);
        e.kx = dx / d * 110; e.ky = dy / d * 110;
        e.squash = 0.3;
      }
    } else if (e.type === 'imp') {
      if (d < 110) spd *= -0.7;           // 거리 유지
      if (e.atkCd <= 0 && d < 190) {
        e.atkCd = rand(1.8, 2.6);
        e.wind = 0.3;
        e.state = 'wind';
        const a = Math.atan2(dy, dx);
        G.bullets.push({ x: e.x, y: e.y - 6, vx: Math.cos(a) * 92, vy: Math.sin(a) * 92, r: 3.4, dmg: e.dmg, life: 3.2, kind: 'fire', spin: 0 });
        SFX.beam();
      }
    } else if (e.type === 'skeleton') {
      if (d < 26 && e.atkCd <= 0) { e.atkCd = 1.5; e.wind = 0.35; }
    } else if (e.type === 'goblin') {
      if (d < 45 && e.atkCd <= 0) { e.atkCd = 1.2; e.kx = dx / d * 150; e.ky = dy / d * 150; }
    }
    e.wind = Math.max(0, e.wind - dt);
    const chaseMul = e.wind > 0 ? 0.15 : 1;
    if (d > (e.type === 'imp' ? 70 : 16)) {
      e.vx = dx / d * spd * chaseMul;
      e.vy = dy / d * spd * chaseMul;
    } else { e.vx *= 0.8; e.vy *= 0.8; }
    e.x += (e.vx + e.kx) * dt;
    e.y += (e.vy + e.ky) * dt;
    e.kx *= 0.85; e.ky *= 0.85;
    e.face = dx >= 0 ? 1 : -1;

    // 충돌
    e.x = clamp(e.x, 24 + e.r, G.arena.w - 24 - e.r);
    e.y = clamp(e.y, 26 + e.r, G.arena.h - 18 - e.r);
    // 접촉 데미지
    if (d < e.r + P.r + 2 && e.touchCd <= 0) {
      if (damagePlayer(e.dmg, e.x, e.y)) {
        e.touchCd = 1.05;
        e.kx = -dx / d * 90; e.ky = -dy / d * 90;
      }
    }
    // 죽음
    if (e.hp <= 0 && !e.dead) {
      e.dead = true;
      onEnemyDeath(e);
    }
  }
  // 서로 겹치지 않게 밀어내기
  const alive = G.enemies.filter(e => !e.dead);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], b = alive[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const min = (a.r + b.r) * 0.9;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < min) {
        const push = (min - d) * 0.5;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
  G.enemies = G.enemies.filter(e => !e.dead || e.deadT > 0);
  for (const e of G.enemies) if (e.dead) e.deadT -= dt;
}
function onEnemyDeath(e) {
  G.kills++; G.floorKills++; G.runStats.kills++;
  spark(e.x, e.y - 4, 14, '#ffb08a', 90, 0.45);
  ring(e.x, e.y, '#ff8a5a', 2, 14, 0.25, 1.2);
  SFX.explode();
  const n = e.elite ? 3 : 1;
  for (let i = 0; i < n; i++) dropLoot(e.x + rand(-5, 5), e.y, 'coin', 1 + Math.floor(Math.random() * 2));
  if (Math.random() < 0.15) dropLoot(e.x, e.y, 'heart', 1);
  if (Math.random() < 0.14) dropLoot(e.x, e.y, 'stone', 1);
  const dropChance = 0.2 + (e.elite ? 0.5 : 0) + (CH_DEF().id === 'hunter' ? 0.08 : 0);
  if (Math.random() < dropChance) dropItem(e.x, e.y, {});
  // 무리 증원
  G.spawnT -= 0;
}

/* ═══════════════ 보스 AI ═══════════════ */
function updateBoss(dt) {
  const b = G.boss;
  if (!b) return;
  b.t += dt;
  b.flash = Math.max(0, b.flash - dt);
  b.atkCd -= dt;
  const al = G.arena;
  if (b.state === 'intro') {
    if (b.t > 1.6) { b.state = 'idle'; b.t = 0; }
    return;
  }
  const dx = P.x - b.x, dy = P.y - b.y, d = Math.hypot(dx, dy) || 1;
  b.face = dx >= 0 ? 1 : -1;
  const spd = (b.speed || 24) * (b.phase === 2 ? 1.25 : 1);

  if (b.id === 'kingSlime') {
    if (b.state === 'idle') {
      b.x += dx / d * spd * 0.5 * dt; b.y += dy / d * spd * 0.5 * dt;
      if (b.atkCd <= 0) {
        b.state = 'hopWind'; b.t = 0;
        b.targetX = clamp(P.x + rand(-30, 30), 60, al.w - 60);
        b.targetY = clamp(P.y + rand(-30, 30), 80, al.h - 60);
      }
    } else if (b.state === 'hopWind') {
      b.hopZ = Math.sin(Math.min(1, b.t / 0.7) * Math.PI) * 44;
      if (b.t >= 0.7) {
        b.state = 'hopAir'; b.t = 0;
        b.startX = b.x; b.startY = b.y;
        G.hazards.push({ kind: 'circle', x: b.targetX, y: b.targetY, r: 40, t: 0.0, delay: 0.32, dmg: b.dmg, hit: false, col: '#ff6a6a', grow: true });
      }
    } else if (b.state === 'hopAir') {
      const k = Math.min(1, b.t / 0.42);
      b.x = lerp(b.startX, b.targetX, k); b.y = lerp(b.startY, b.targetY, k);
      b.hopZ = Math.sin(k * Math.PI) * 48;
      if (k >= 1) {
        b.hopZ = 0; b.state = 'idle'; b.t = 0; b.atkCd = b.phase === 2 ? 1.15 : 1.7;
        SFX.slam(); shake(5);
        ring(b.x, b.y, '#a8ff8a', 6, 54, 0.35, 2.2);
        spark(b.x, b.y, 26, '#8ce87a', 110, 0.5);
        if (Math.hypot(P.x - b.x, P.y - b.y) < 26) damagePlayer(b.dmg, b.x, b.y);
        if (b.phase === 2 || Math.random() < 0.5) {
          const n = b.phase === 2 ? 4 : 3;
          for (let i = 0; i < n; i++) {
            const nx = clamp(b.x + rand(-60, 60), 40, al.w - 40), ny = clamp(b.y + rand(-50, 50), 50, al.h - 40);
            G.hazards.push({ kind: 'goo', x: nx, y: ny, r: 16, t: 0, delay: 0.6, dmg: Math.round(b.dmg * 0.6), hit: false, col: '#5cc95c', life: 5.5 });
          }
        }
      }
    }
  } else if (b.id === 'skelCap') {
    if (b.state === 'idle') {
      b.x += dx / d * spd * 0.6 * dt; b.y += dy / d * spd * 0.6 * dt;
      if (b.atkCd <= 0) {
        if (Math.random() < 0.45) {
          b.state = 'chargeWind'; b.t = 0;
          b.chargeAng = Math.atan2(dy, dx);
        } else if (Math.random() < 0.5) {
          b.state = 'summon'; b.t = 0;
          for (let i = 0; i < 2; i++) {
            const a = rand(0, Math.PI * 2);
            spawnEnemy(Math.random() < 0.6 ? 'skeleton' : 'goblin', clamp(b.x + Math.cos(a) * 60, 40, al.w - 40), clamp(b.y + Math.sin(a) * 60, 50, al.h - 40));
            ring(b.x + Math.cos(a) * 60, b.y + Math.sin(a) * 60, '#8ff7ff', 2, 22, 0.4, 2);
          }
          SFX.beam();
        } else {
          b.state = 'slashWind'; b.t = 0;
        }
      }
    } else if (b.state === 'chargeWind') {
      if (b.t > 0.75) { b.state = 'charge'; b.t = 0; SFX.dash(); }
    } else if (b.state === 'charge') {
      b.x += Math.cos(b.chargeAng) * 300 * dt;
      b.y += Math.sin(b.chargeAng) * 300 * dt;
      G.parts.push({ x: b.x, y: b.y - 4, vx: 0, vy: 0, life: 0.3, max: 0.3, col: '#8ff7ff', size: 3, kind: 'spark', grav: 0 });
      if (b.x < 40 || b.x > al.w - 40 || b.y < 50 || b.y > al.h - 40 || b.t > 0.8) {
        b.x = clamp(b.x, 40, al.w - 40); b.y = clamp(b.y, 50, al.h - 40);
        b.state = 'idle'; b.t = 0; b.atkCd = b.phase === 2 ? 1.0 : 1.5;
        shake(3);
      }
      if (Math.hypot(P.x - b.x, P.y - b.y) < b.size * 0.5 + P.r) damagePlayer(b.dmg, b.x, b.y);
    } else if (b.state === 'slashWind') {
      if (b.t > 0.55) {
        b.state = 'slash'; b.t = 0;
        const ang = Math.atan2(dy, dx);
        for (let i = 0; i < 3; i++) {
          G.hazards.push({ kind: 'arc', x: b.x, y: b.y, r: 62, ang: ang + (i - 1) * 0.55, t: 0, delay: i * 0.09, dmg: b.dmg, hit: false, col: '#ff8a8a', life: 0.22 });
        }
        SFX.slam();
      }
    } else if (b.state === 'slash') {
      if (b.t > 0.7) { b.state = 'idle'; b.t = 0; b.atkCd = b.phase === 2 ? 1.1 : 1.7; }
    } else if (b.state === 'summon') {
      if (b.t > 0.6) { b.state = 'idle'; b.t = 0; b.atkCd = b.phase === 2 ? 1.2 : 1.9; }
    }
  } else if (b.id === 'lavaLord') {
    if (b.state === 'idle') {
      b.x += dx / d * spd * 0.4 * dt; b.y += dy / d * spd * 0.4 * dt;
      if (b.atkCd <= 0) {
        const r = Math.random();
        if (r < 0.4) {
          b.state = 'pool'; b.t = 0; b.atkCd = b.phase === 2 ? 1.3 : 1.9;
          const n = b.phase === 2 ? 4 : 3;
          for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), rr = rand(40, 110);
            G.hazards.push({
              kind: 'lava', x: clamp(P.x + Math.cos(a) * rr, 50, al.w - 50), y: clamp(P.y + Math.sin(a) * rr, 60, al.h - 50),
              r: 22, t: 0, delay: 0.75, dmg: Math.round(b.dmg * 0.7), hit: false, col: '#ff7a2a', life: 6
            });
          }
          SFX.beam();
        } else if (r < 0.75) {
          b.state = 'cast'; b.t = 0; b.atkCd = b.phase === 2 ? 1.2 : 1.8;
          const n = b.phase === 2 ? 10 : 7;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1);
            G.bullets.push({ x: b.x, y: b.y - 8, vx: Math.cos(a) * 78, vy: Math.sin(a) * 78, r: 3.6, dmg: Math.round(b.dmg * 0.65), life: 3.4, kind: 'fire', spin: 0 });
          }
          SFX.explode();
        } else {
          b.state = 'erupt'; b.t = 0; b.atkCd = b.phase === 2 ? 1.3 : 2.0;
          for (let i = 0; i < (b.phase === 2 ? 5 : 4); i++) {
            G.hazards.push({
              kind: 'pillar', x: clamp(P.x + rand(-70, 70), 45, al.w - 45), y: clamp(P.y + rand(-60, 60), 55, al.h - 45),
              r: 14, t: 0, delay: 0.85 + i * 0.1, dmg: Math.round(b.dmg * 0.8), hit: false, col: '#ff9a2a', life: 0.5
            });
          }
          SFX.beam();
        }
      }
    } else if (b.state === 'pool' || b.state === 'cast' || b.state === 'erupt') {
      if (b.t > 0.7) { b.state = 'idle'; b.t = 0; }
    }
  }
  // 접촉 데미지 (등장 연출 중엔 없음)
  if (b.state !== 'intro' && Math.hypot(P.x - b.x, P.y - b.y) < b.size * 0.45 + P.r) damagePlayer(Math.round(b.dmg * 0.55), b.x, b.y);
  b.x = clamp(b.x, 34, al.w - 34);
  b.y = clamp(b.y, 44, al.h - 30);
}

/* ═══════════════ 투사체 / 장판 ═══════════════ */
function updateBullets(dt) {
  for (const p of G.bullets) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    G.parts.push({ x: p.x, y: p.y, vx: rand(-8, 8), vy: rand(-8, 8), life: 0.22, max: 0.22, col: p.kind === 'fire' ? '#ff9a2a' : '#9fd0ff', size: 2, kind: 'spark', grav: 0 });
    if (Math.hypot(P.x - p.x, P.y - p.y) < p.r + P.r) {
      if (damagePlayer(p.dmg, p.x, p.y)) { p.life = 0; }
    }
    if (p.x < 10 || p.x > G.arena.w - 10 || p.y < 10 || p.y > G.arena.h - 10) p.life = 0;
  }
  G.bullets = G.bullets.filter(p => p.life > 0);
  for (const h of G.hazards) {
    h.t += dt;
    if (!h.hit && h.t >= h.delay) {
      h.hit = true;
      if (h.kind === 'circle' || h.kind === 'goo' || h.kind === 'lava') {
        if (Math.hypot(P.x - h.x, P.y - h.y) < h.r) damagePlayer(h.dmg, h.x, h.y);
        if (h.kind !== 'goo' && h.kind !== 'lava') { ring(h.x, h.y, h.col, h.r * 0.5, h.r * 1.5, 0.3, 2); spark(h.x, h.y, 12, h.col, 80, 0.4); }
      } else if (h.kind === 'pillar') {
        if (Math.hypot(P.x - h.x, P.y - h.y) < h.r + 6) damagePlayer(h.dmg, h.x, h.y);
        spark(h.x, h.y, 16, h.col, 90, 0.5);
        shake(2);
      } else if (h.kind === 'arc') {
        const a = Math.atan2(P.y - h.y, P.x - h.x);
        if (Math.abs(angDiff(a, h.ang)) < 0.5 && Math.hypot(P.x - h.x, P.y - h.y) < h.r) damagePlayer(h.dmg, h.x, h.y);
      }
    }
    if (h.life != null) h.life -= dt;
  }
  G.hazards = G.hazards.filter(h => (h.life == null ? h.t < h.delay + 0.6 : h.life > 0));
}

/* ═══════════════ 픽업 ═══════════════ */
function updatePickups(dt) {
  const st = playerStats();
  const magnetR = st.magnet;
  for (const p of G.pickups) {
    p.t += dt; p.bob += dt * 4;
    if (!p.landed) {
      p.z += p.vz * dt; p.vz -= 240 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.985; p.vy *= 0.985;
      if (p.z <= 0) { p.z = 0; p.vz = p.vz < -30 ? -p.vz * 0.4 : 0; if (Math.abs(p.vz) < 12) { p.landed = true; p.vz = 0; } }
    } else {
      const d = Math.hypot(P.x - p.x, P.y - p.y);
      if (d < magnetR || p.magnet) {
        p.magnet = true;
        const a = Math.atan2(P.y - p.y, P.x - p.x);
        const sp = 150 + (magnetR - Math.min(magnetR, d)) * 3;
        p.x += Math.cos(a) * sp * dt; p.y += Math.sin(a) * sp * dt;
      }
      if (Math.hypot(P.x - p.x, P.y - p.y) < 10) collectPickup(p);
    }
  }
  G.pickups = G.pickups.filter(p => !p.done);
}
function collectPickup(p) {
  p.done = true;
  if (p.kind === 'coin') {
    const g = Math.round(p.value * playerStats().goldMul);
    SAVE.gold += g; G.runStats.gold += g;
    SFX.coin();
    G.texts.push({ x: p.x, y: p.y - 10, val: '+' + g + 'G', col: '#ffd76a', life: 0.7, max: 0.7, vy: -30, sc: 1 });
    spark(p.x, p.y, 4, '#ffd76a', 50, 0.3);
  } else if (p.kind === 'heart') {
    const heal = Math.round(P.maxHp * 0.18);
    P.hp = Math.min(P.maxHp, P.hp + heal);
    SFX.pickup();
    G.texts.push({ x: p.x, y: p.y - 10, val: '+' + heal, col: '#ff8a8a', life: 0.7, max: 0.7, vy: -28, sc: 1 });
  } else if (p.kind === 'stone') {
    SAVE.stones = (SAVE.stones || 0) + 1;
    SFX.pickup();
    G.texts.push({ x: p.x, y: p.y - 10, val: 'STONE', col: '#d38bff', life: 0.7, max: 0.7, vy: -26, sc: 1 });
  } else if (p.kind === 'weapon') {
    const it = p.item;
    SAVE.inv.push(it);
    if (SAVE.inv.length > 28) {
      // 가장 약한 것 자동 판매
      let worst = 0;
      for (let i = 1; i < SAVE.inv.length; i++) if (itemPower(SAVE.inv[i]) < itemPower(SAVE.inv[worst])) worst = i;
      const sold = SAVE.inv.splice(worst, 1)[0];
      SAVE.gold += itemPrice(sold);
      if (SAVE.equipped === sold.uid) {
        const best = SAVE.inv.slice().sort((a, b2) => itemPower(b2) - itemPower(a))[0];
        SAVE.equipped = best ? best.uid : null;
      }
      msg('가방 가득 — 약한 장비 자동 판매', '#9fd0ff', '+' + itemPrice(sold) + 'G');
    }
    SFX.weapon(it.rarity);
    const equipped = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
    if (!equipped || itemPower(it) > itemPower(equipped)) {
      SAVE.equipped = it.uid;
      msg('장착! ' + it.name, RAR[it.rarity].col, '공격력 ' + itemPower(it));
      SFX.equip();
    } else {
      msg('획득 ' + it.name, RAR[it.rarity].col, RAR[it.rarity].name);
    }
    ring(p.x, p.y - 4, RAR[it.rarity].col, 3, 22 + it.rarity * 5, 0.5, 2);
    spark(p.x, p.y - 4, 8 + it.rarity * 3, RAR[it.rarity].col, 80, 0.5);
    writeSave();
  }
}

/* ═══════════════ 파티클/텍스트 ═══════════════ */
function updateFx(dt) {
  for (const p of G.parts) {
    p.life -= dt;
    if (p.kind === 'spark') {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav || 0) * dt;
      p.vx *= 0.97; p.vy *= 0.97;
    }
  }
  G.parts = G.parts.filter(p => p.life > 0);
  for (const t of G.texts) { t.life -= dt; t.y += t.vy * dt; t.vy *= 0.94; }
  G.texts = G.texts.filter(t => t.life > 0);
  G.shake *= Math.pow(0.0016, dt);
  if (G.shake < 0.12) G.shake = 0;
  G.shakeX = rand(-G.shake, G.shake); G.shakeY = rand(-G.shake, G.shake);
  if (G.msgT > 0) G.msgT -= dt;
  if (G.flashWhite > 0) G.flashWhite -= dt * 3;
  if (G.portal) G.portal.t += dt;
  for (const c of G.chests) c.t += dt;
  for (const t of G.torches) t.t += dt;
}

/* ═══════════════ 스폰 ═══════════════ */
function updateSpawner(dt) {
  if (G.boss || G.bossDefeated) return;
  G.spawnT -= dt;
  const alive = G.enemies.filter(e => !e.dead).length;
  const cap = 4 + Math.min(7, G.floor) + (G.floorKills < G.needKills ? 2 : 0);
  if (G.spawnT <= 0 && alive < cap) {
    G.spawnT = Math.max(0.75, 2.4 - G.floor * 0.12);
    spawnWave(1 + (Math.random() < 0.4 ? 1 : 0));
  }
}
function nextFloor() {
  buildFloor(G.floor + 1);
  SAVE.best = Math.max(SAVE.best, G.floor);
  writeSave();
  resetPlayer(false);
  msg('B' + G.floor + '층 — ' + THEMES[G.theme].name, '#ffd76a', G.floor === 4 ? '무한 심연 돌입!' : '더 강한 적이 기다린다');
  G.state = 'play';
}

/* ═══════════════ 렌더: 월드 ═══════════════ */
function drawFloorTiles() {
  const ts = tileSets[G.theme];
  const camX = G.cam.x, camY = G.cam.y;
  const x0 = Math.floor(camX / TILE) - 1, y0 = Math.floor(camY / TILE) - 1;
  const x1 = Math.ceil((camX + V.w) / TILE) + 1, y1 = Math.ceil((camY + V.h) / TILE) + 1;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const wx = tx * TILE, wy = ty * TILE;
      const h = hash2(tx, ty, G.floor * 7 + 3);
      const v = Math.floor(h * 4);
      const onWall = (wy < 8) || (wy > G.arena.h - 8) || (wx < 8) || (wx > G.arena.w - 8);
      const sx = Math.round(wx - camX), sy = Math.round(wy - camY);
      if (onWall) {
        const wimg = ts.walls[v % 2];
        ctx.drawImage(wimg, sx, sy - (wy < 8 ? 0 : 0));
      } else {
        ctx.drawImage(ts.floors[v], sx, sy);
      }
    }
  }
  // 바닥 그림자 비네트 느낌의 어둠은 별도 레이어에서
}
function drawTorches() {
  const camX = G.cam.x, camY = G.cam.y;
  for (const t of G.torches) {
    const sx = Math.round(t.x - camX), sy = Math.round(t.y - camY);
    if (sx < -30 || sx > V.w + 30 || sy < -40 || sy > V.h + 40) continue;
    ctx.drawImage(SPR.torch, sx - 8, sy - 8);
    const fr = SPR[THEMES[G.theme].torch][Math.floor(t.t * 9) % 3];
    ctx.drawImage(fr, sx - 4, sy - 16);
    const g = ctx.createRadialGradient(sx, sy - 6, 1, sx, sy - 6, 26);
    g.addColorStop(0, 'rgba(255,190,90,0.20)');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - 26, sy - 32, 52, 52);
  }
}
function drawPropOne(p) {
  const sx = Math.round(p.x - G.cam.x), sy = Math.round(p.y - G.cam.y);
  if (sx < -40 || sx > V.w + 40 || sy < -50 || sy > V.h + 40) return;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 3, 9, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  if (p.kind === 'pillar') {
    ctx.drawImage(SPR.pillar, sx - 8, sy - 20);
  } else {
    ctx.drawImage(SPR.brazier, sx - 8, sy - 14);
    const fr = SPR[THEMES[G.theme].torch][Math.floor((G.time * 9 + p.x) % 3)];
    ctx.drawImage(fr, sx - 4, sy - 24);
    const g = ctx.createRadialGradient(sx, sy - 14, 1, sx, sy - 14, 30);
    g.addColorStop(0, 'rgba(255,170,70,0.22)');
    g.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = g; ctx.fillRect(sx - 30, sy - 44, 60, 60);
  }
}
function drawDecor() {
  const camX = G.cam.x, camY = G.cam.y;
  const MAP = { bones: 'bones', skull: 'skull', pebble: 'pebble', crack: 'crack', moss: 'moss', rubble: 'rubble' };
  for (const d of G.decor) {
    const sx = Math.round(d.x - camX), sy = Math.round(d.y - camY);
    if (sx < -12 || sx > V.w + 12 || sy < -12 || sy > V.h + 12) continue;
    const img = SPR[MAP[d.kind]];
    if (!img) continue;
    ctx.globalAlpha = d.kind === 'crack' ? 0.55 : 0.8;
    if (d.kind === 'crack') { ctx.drawImage(img, sx - 4, sy - 4, 8, 8); }
    else { ctx.drawImage(img, sx - 4, sy - 6 + Math.round(Math.sin(d.t) * 0.3), 8, 8); }
    ctx.globalAlpha = 1;
  }
}
function drawChests() {
  const camX = G.cam.x, camY = G.cam.y;
  for (const c of G.chests) {
    const sx = Math.round(c.x - camX), sy = Math.round(c.y - camY);
    if (sx < -30 || sx > V.w + 30 || sy < -30 || sy > V.h + 30) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 4, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
    if (!c.open) {
      const pulse = 0.4 + Math.sin(c.t * 3) * 0.2;
      const g = ctx.createRadialGradient(sx, sy - 2, 1, sx, sy - 2, 20);
      g.addColorStop(0, 'rgba(255,214,106,' + (0.22 * pulse + 0.08) + ')');
      g.addColorStop(1, 'rgba(255,214,106,0)');
      ctx.fillStyle = g; ctx.fillRect(sx - 20, sy - 22, 40, 40);
      const bob = Math.sin(c.t * 2.4) * 0.6;
      ctx.drawImage(SPR.chest, sx - 8, Math.round(sy - 15 + bob));
    } else {
      ctx.drawImage(SPR.chestOpen, sx - 8, sy - 15);
    }
  }
}
function drawPickups() {
  const camX = G.cam.x, camY = G.cam.y;
  for (const p of G.pickups) {
    const sx = Math.round(p.x - camX), sy = Math.round(p.y - camY - p.z);
    if (sx < -30 || sx > V.w + 30 || sy < -40 || sy > V.h + 40) continue;
    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(Math.round(p.x - camX), Math.round(p.y - camY + 3), 3, 1.5, 0, 0, Math.PI * 2); ctx.fill();
    if (p.kind === 'weapon') {
      const col = RAR[p.rarity].col;
      // 바닥 빛기둥
      const beamH = 24 + p.rarity * 9;
      const pulse = 0.55 + Math.sin(p.t * 5) * 0.2;
      const g = ctx.createLinearGradient(sx, sy - beamH, sx, sy + 5);
      g.addColorStop(0, hexA(col, 0));
      g.addColorStop(0.55, hexA(col, 0.42 * pulse));
      g.addColorStop(1, hexA(col, 0.10));
      ctx.fillStyle = g;
      ctx.fillRect(sx - 5 - p.rarity, sy - beamH, 10 + p.rarity * 2.5, beamH + 5);
      ctx.fillStyle = hexA(col, 0.5 * pulse);
      ctx.fillRect(sx - 1, sy - beamH * 0.75, 2, beamH * 0.75);
      // 바닥 등급 링
      ctx.strokeStyle = hexA(col, 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(sx, sy + 2, 5 + p.rarity, (5 + p.rarity) * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      const bob = Math.sin(p.bob) * 1.2;
      const spr = getWeaponSpriteO(p.item.type, p.rarity, p.item.awaken);
      ctx.save();
      ctx.translate(sx, Math.round(sy - 4 + bob));
      ctx.rotate(-Math.PI / 4);
      ctx.drawImage(spr, -9, -9, 18, 18);
      ctx.restore();
      if (p.rarity >= 3) {
        const glow = ctx.createRadialGradient(sx, sy - 2, 1, sx, sy - 2, 12 + p.rarity * 2);
        glow.addColorStop(0, hexA(col, 0.35));
        glow.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = glow;
        ctx.fillRect(sx - 20, sy - 22, 40, 40);
      }
    } else if (p.kind === 'coin') {
      ctx.drawImage(SPR.coin, sx - 4, sy - 6);
    } else if (p.kind === 'heart') {
      ctx.drawImage(SPR.heart, sx - 4, sy - 6);
    } else if (p.kind === 'stone') {
      ctx.drawImage(SPR.stone, sx - 4, sy - 6);
      const g2 = ctx.createRadialGradient(sx, sy - 3, 1, sx, sy - 3, 9);
      g2.addColorStop(0, 'rgba(211,139,255,0.3)');
      g2.addColorStop(1, 'rgba(211,139,255,0)');
      ctx.fillStyle = g2; ctx.fillRect(sx - 10, sy - 13, 20, 20);
    }
  }
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function drawHazards() {
  const camX = G.cam.x, camY = G.cam.y;
  for (const h of G.hazards) {
    const sx = h.x - camX, sy = h.y - camY;
    const pre = !h.hit;
    if (h.kind === 'circle' || h.kind === 'goo' || h.kind === 'lava') {
      ctx.save();
      ctx.beginPath(); ctx.ellipse(sx, sy, h.r, h.r * 0.62, 0, 0, Math.PI * 2);
      if (pre) {
        const k = Math.min(1, h.t / h.delay);
        ctx.fillStyle = hexA(h.col, 0.12 + 0.12 * Math.abs(Math.sin(h.t * 14)));
        ctx.fill();
        ctx.strokeStyle = hexA(h.col, 0.8);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath(); ctx.ellipse(sx, sy, h.r * k, h.r * 0.62 * k, 0, 0, Math.PI * 2);
        ctx.fillStyle = hexA(h.col, 0.22); ctx.fill();
      } else {
        ctx.fillStyle = hexA(h.col, h.kind === 'circle' ? 0.6 : 0.34);
        ctx.fill();
        ctx.strokeStyle = hexA(h.col, 0.9); ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.restore();
    } else if (h.kind === 'pillar') {
      const k = Math.min(1, h.t / h.delay);
      ctx.save();
      ctx.beginPath(); ctx.ellipse(sx, sy, h.r, h.r * 0.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = hexA(h.col, pre ? 0.16 : 0.5); ctx.fill();
      ctx.strokeStyle = hexA(h.col, 0.9); ctx.lineWidth = 1; ctx.stroke();
      if (!pre) {
        const g = ctx.createLinearGradient(sx, sy - 60, sx, sy);
        g.addColorStop(0, 'rgba(255,220,120,0)');
        g.addColorStop(0.5, hexA(h.col, 0.85));
        g.addColorStop(1, hexA(h.col, 0.2));
        ctx.fillStyle = g; ctx.fillRect(sx - h.r * 0.7, sy - 60, h.r * 1.4, 60);
      }
      ctx.restore();
    } else if (h.kind === 'arc') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(h.ang);
      ctx.beginPath();
      ctx.arc(0, 0, h.r, -0.5, 0.5);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = hexA(h.col, pre ? 0.18 : 0.5);
      ctx.fill();
      ctx.strokeStyle = hexA(h.col, 0.85); ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }
  }
}
function drawBullets() {
  const camX = G.cam.x, camY = G.cam.y;
  for (const p of G.bullets) {
    const sx = Math.round(p.x - camX), sy = Math.round(p.y - camY);
    const g = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, p.r * 3);
    g.addColorStop(0, 'rgba(255,240,180,0.9)');
    g.addColorStop(0.5, hexA(p.kind === 'fire' ? '#ff7a2a' : '#5fb7ff', 0.7));
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - p.r * 3, sy - p.r * 3, p.r * 6, p.r * 6);
    ctx.fillStyle = '#fff2c0';
    ctx.fillRect(sx - 1, sy - 1, 2, 2);
  }
}
