'use strict';
/* ═══════════════════ UI · HUD · 진행 · 렌더 루프 ═══════════════════ */

const FONT_STACK = '"Galmuri11","DungGeunMo","NeoDunggeunmo","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
function txt(s, x, y, size, col, align, weight) {
  ctx.font = (weight || 'bold') + ' ' + size + 'px ' + FONT_STACK;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillText(s, Math.round(x) + 1, Math.round(y) + 1);
  ctx.fillStyle = col || '#e8e8f0';
  ctx.fillText(s, Math.round(x), Math.round(y));
}
function txtC(s, cx, y, size, col, weight) { txt(s, cx, y, size, col, 'center', weight); }
function measure(s, size, weight) {
  ctx.font = (weight || 'bold') + ' ' + size + 'px ' + FONT_STACK;
  return ctx.measureText(s).width;
}
function panel(x, y, w, h, opt) {
  opt = opt || {};
  ctx.fillStyle = opt.bg || 'rgba(12,10,20,0.94)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = opt.border || '#4a4460';
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  if (opt.inner !== false) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 1, y + 1, w - 2, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x + 1, y + h - 2, w - 2, 1);
  }
}
function btnUI(id, x, y, w, h, label, opt) {
  opt = opt || {};
  const dis = !!opt.disabled;
  const hov = opt.hot;
  ctx.fillStyle = dis ? 'rgba(30,26,40,0.9)' : (hov ? (opt.hotCol || '#4a3a68') : (opt.bg || '#231d33'));
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = dis ? '#3a3448' : (opt.border || '#7c6aa8');
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  if (!dis) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 1, y + 1, w - 2, 1);
  }
  if (label) {
    const size = opt.size || 7;
    txtC(label, x + w / 2, y + Math.round((h - size) / 2) - (opt.sub ? 2 : 0), size, dis ? '#655e78' : (opt.col || '#f0eaff'));
    if (opt.sub) txtC(opt.sub, x + w / 2, y + h - Math.round(size * 0.7) - 2, Math.max(4, size - 2), dis ? '#4a4458' : (opt.subCol || '#9a90b8'), '600');
  }
  uiHot.push({ id, x, y, w, h, data: opt.data, disabled: dis });
  return { x, y, w, h };
}
function iconBtn(id, cx, cy, r, label, opt) {
  opt = opt || {};
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = opt.bg || 'rgba(28,22,40,0.82)'; ctx.fill();
  ctx.strokeStyle = opt.border || '#7c6aa8'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2.2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.stroke();
  if (label) txtC(label, cx, cy - 4, opt.size || 8, opt.col || '#f0eaff');
  if (opt.sub) txtC(opt.sub, cx, cy + 4, 5, '#a89cc8', '600');
  uiHot.push({ id, x: cx - r, y: cy - r, w: r * 2, h: r * 2, data: opt.data, round: true, cx, cy, r });
}

/* ───────── 월드 엔티티 그리기 ───────── */
function drawPlayerSprite() {
  const spr = charSprites();
  const it = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
  const w = weaponOf(it);
  let set, frame;
  if (P.dir === 'up') set = spr.up;
  else if (P.dir === 'down') set = spr.down;
  else set = P.dir === 'right' ? spr.side : spr.sideR;
  const walking = P.moving && P.dashT <= 0;
  frame = walking ? (Math.floor(P.animT * 4) % 2) : 0;
  const px = Math.round(P.x - G.cam.x), py = Math.round(P.y - G.cam.y);

  // 그림자
  ctx.fillStyle = 'rgba(0,0,0,0.36)';
  ctx.beginPath(); ctx.ellipse(px, py + 1, 6.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();

  // 각성 오라
  const c = CH_DEF();
  if (SAVE.asc[c.id] && c.asc) {
    const auraCol = c.asc.aura || '#ffd76a';
    const t = G.time * 2;
    const g = ctx.createRadialGradient(px, py - 7, 2, px, py - 7, 22 + Math.sin(t) * 2);
    g.addColorStop(0, hexA(auraCol, 0.0));
    g.addColorStop(0.6, hexA(auraCol, 0.13));
    g.addColorStop(1, hexA(auraCol, 0));
    ctx.fillStyle = g; ctx.fillRect(px - 26, py - 30, 52, 48);
    if (Math.random() < 0.12) G.parts.push({ x: P.x + rand(-7, 7), y: P.y - rand(0, 14), vx: rand(-6, 6), vy: -rand(10, 24), life: 0.7, max: 0.7, col: auraCol, size: 1.2, kind: 'spark', grav: -10 });
    if (c.asc.halo) {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(t * 1.6) * 0.2;
      ctx.strokeStyle = '#fff7c0'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(px, py - 19, 7, 2.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }
  // 대시아프터이미지
  for (const t of P.trail) {
    ctx.globalAlpha = t.t / 0.2 * 0.4;
    const fr = spr.side[0];
    ctx.drawImage(fr, Math.round(t.x - G.cam.x) - 8, Math.round(t.y - G.cam.y) - 15);
    ctx.globalAlpha = 1;
  }

  const bob = walking ? (frame === 1 ? -1 : 0) : (Math.sin(P.animT * 1.6) * 0.4);
  // 피격 플래시
  const flash = P.hurtFlash > 0 && Math.floor(G.time * 30) % 2 === 0;
  if (flash) {
    const wspr = P.dir === 'up' ? spr.white.up[frame] : (P.dir === 'down' ? spr.white.down[frame] : spr.white.side[frame]);
    ctx.drawImage(wspr, px - 8, Math.round(py - 15 + bob));
  } else {
    const ol = spr.out;
    const setO = ol ? (P.dir === 'up' ? ol.up : P.dir === 'down' ? ol.down : P.dir === 'right' ? ol.side : ol.sideR) : null;
    if (setO) ctx.drawImage(setO[frame], px - 9, Math.round(py - 16 + bob));
    else ctx.drawImage(set[frame], px - 8, Math.round(py - 15 + bob));
  }

  // 손에 든 무기 (휘두르기)
  if (it || P.swingT > 0) {
    const wt = P.swingT > 0 ? 1 - P.swingT / w.swing : 0;
    let ang;
    if (P.swingT > 0) {
      const e = 1 - Math.pow(1 - wt, 2.2);
      ang = lerp(P.swingFrom, P.swingTo, e);
    } else {
      ang = Math.atan2(P.dirY, P.dirX) - (P.dir === 'up' ? 2.35 : P.dir === 'down' ? 1.15 : 1.0);
    }
    const sprW = it ? getWeaponSpriteO(it.type, it.rarity, it.awaken) : null;
    if (sprW) {
      ctx.save();
      const hx = px + (P.dir === 'right' ? 4 : P.dir === 'left' ? -4 : 0);
      const hy = py - 6 + bob + (P.dir === 'down' ? 2 : 0);
      ctx.translate(hx, hy);
      ctx.rotate(ang + Math.PI / 2);
      ctx.drawImage(sprW, -9, -16, 18, 18);
      ctx.restore();
      // 칼끝 궤적
      if (P.swingT > 0) {
        ctx.save();
        ctx.translate(px, py - 6);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.55 * (P.swingT / w.swing);
        ctx.fillStyle = P.slashCol;
        const len = w.reach * 0.85;
        for (let i = 0; i < 3; i++) ctx.fillRect(len - i * 2, -1 - i * 0.3, 3, 2 + i * 0.6);
        ctx.restore();
      }
    }
  }
}
function drawEnemy(e) {
  const sx = Math.round(e.x - G.cam.x), sy = Math.round(e.y - G.cam.y);
  if (sx < -40 || sx > V.w + 40 || sy < -50 || sy > V.h + 50) return;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 1, e.r + 1, 2.4, 0, 0, Math.PI * 2); ctx.fill();
  const base = SPR[e.sprite];
  if (!base) return;
  const s = (e.r * 2 + 4) / base.height;
  const sq = e.squash > 0 ? 1 + Math.sin(e.squash * 10) * 0.12 : 1;
  let w = Math.round(16 * s / (e.elite ? 1 : 1) * sq), h = Math.round(16 * s / sq);
  const bob = e.type === 'slime' ? Math.sin(e.anim * 0.7) * 0.8 : 0;
  const halfW = e.sprite === 'kingSlime' || e.sprite === 'skelCap' || e.sprite === 'lavaLord' ? 16 : 8;
  const dx = sx - Math.round(base.width * s / 2);
  const dy = sy - Math.round(base.height * s) + 2 + bob;
  if (e.flash > 0) {
    ctx.drawImage(SPR[e.sprite + 'W'] || base, dx, dy, Math.round(base.width * s), Math.round(base.height * s));
  } else {
    ctx.drawImage(base, dx, dy, Math.round(base.width * s), Math.round(base.height * s));
  }
  if (e.elite) {
    ctx.strokeStyle = 'rgba(255,120,90,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(sx, sy, e.r + 4, (e.r + 4) * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // 체력 바 (맞은 뒤에만)
  if (e.hp < e.maxHp) {
    const bw = Math.max(12, e.r * 2 + 4);
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(sx - bw / 2, sy - e.r * 2 - 8, bw, 2);
    ctx.fillStyle = e.elite ? '#ff8a5a' : '#e8434a';
    ctx.fillRect(sx - bw / 2, sy - e.r * 2 - 8, bw * Math.max(0, e.hp / e.maxHp), 2);
  }
}
function drawBoss() {
  const b = G.boss; if (!b) return;
  const sx = Math.round(b.x - G.cam.x), sy = Math.round(b.y - G.cam.y - (b.hopZ || 0));
  const base = SPR[b.def.sprite];
  const k = (b.size * 1.25) / base.height;
  const w = Math.round(base.width * k), h = Math.round(base.height * k);
  // 그림자 (점프 높이 반영)
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(Math.round(b.x - G.cam.x), Math.round(b.y - G.cam.y) + 2, b.size * 0.5, b.size * 0.18, 0, 0, Math.PI * 2); ctx.fill();
  // 오라
  const g = ctx.createRadialGradient(sx, sy - h * 0.4, 4, sx, sy - h * 0.4, h * 0.9);
  g.addColorStop(0, hexA(b.def.color, 0.22));
  g.addColorStop(1, hexA(b.def.color, 0));
  ctx.fillStyle = g; ctx.fillRect(sx - h, sy - h * 1.4, h * 2, h * 2);
  if (b.flash > 0) ctx.drawImage(SPR[b.def.sprite + 'W'], sx - w / 2, sy - h + 3, w, h);
  else ctx.drawImage(base, sx - w / 2, sy - h + 3, w, h);
  // 예고 표시 (돌진/슬래시)
  if (b.state === 'chargeWind') {
    ctx.save();
    ctx.translate(sx, sy - 4); ctx.rotate(b.chargeAng);
    ctx.fillStyle = 'rgba(255,80,80,0.22)';
    ctx.fillRect(0, -b.size * 0.32, 150, b.size * 0.64);
    ctx.strokeStyle = 'rgba(255,120,120,0.8)'; ctx.lineWidth = 1;
    ctx.strokeRect(0, -b.size * 0.32, 150, b.size * 0.64);
    ctx.restore();
  }
  if (b.state === 'intro') {
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.t * 2);
    txtC(b.name, sx, sy - h - 16, 9, b.def.color);
    txtC(b.title, sx, sy - h - 6, 6, '#c8c0d8', '600');
    ctx.restore();
  }
}
function drawParticles() {
  for (const p of G.parts) {
    const a = Math.max(0, p.life / p.max);
    const sx = p.x - G.cam.x, sy = p.y - G.cam.y;
    if (p.kind === 'spark') {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.col;
      const s = Math.max(1, Math.round(p.size * (0.4 + a * 0.8)));
      ctx.fillRect(Math.round(sx), Math.round(sy), s, s);
    } else if (p.kind === 'ring') {
      const r = lerp(p.r0, p.r1, 1 - a);
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = p.col; ctx.lineWidth = p.w || 1;
      ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (p.kind === 'slash') {
      ctx.globalAlpha = a * 0.55;
      ctx.save();
      ctx.translate(sx, sy); ctx.rotate(p.ang);
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, -p.w * 0.22, p.w * 0.22);
      ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}
function drawTexts() {
  for (const t of G.texts) {
    const a = Math.min(1, t.life / t.max * 2.2);
    ctx.globalAlpha = a;
    const col = t.col;
    drawBmp(ctx, t.val, t.x - G.cam.x, t.y - G.cam.y, t.sc || 1, col, '#0b0810');
    ctx.globalAlpha = 1;
  }
}
function drawPortal() {
  if (!G.portal) return;
  const p = G.portal;
  const sx = p.x - G.cam.x, sy = p.y - G.cam.y;
  const t = p.t;
  const g = ctx.createRadialGradient(sx, sy - 10, 2, sx, sy - 10, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.4, 'rgba(255,214,106,0.5)');
  g.addColorStop(1, 'rgba(255,214,106,0)');
  ctx.fillStyle = g; ctx.fillRect(sx - 32, sy - 44, 64, 64);
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.8 + i / 3) % 1;
    ctx.strokeStyle = 'rgba(255,236,160,' + (1 - k) * 0.85 + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(sx, sy - 8, 6 + k * 18, (6 + k * 18) * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  txtC('다음 층', sx, sy - 40, 7, '#ffe9a0');
}
function drawMotes() {
  const t = G.time;
  const n = V.w < 260 ? 22 : 34;
  for (let i = 0; i < n; i++) {
    const seed = i * 97.13;
    const x = ((seed * 13 + t * (4 + (i % 5))) % (G.arena.w)) - G.cam.x * 0;
    const px0 = ((seed * 37.7 + t * (3 + (i % 3))) % V.w);
    const py0 = ((seed * 53.3 + Math.sin(t * 0.6 + i) * 6 - t * (2 + (i % 4))) % V.h + V.h) % V.h;
    const sx = Math.round(px0), sy = Math.round(py0);
    const a = 0.10 + 0.16 * (0.5 + 0.5 * Math.sin(t * 2 + i));
    ctx.fillStyle = 'rgba(255,225,170,' + a.toFixed(3) + ')';
    ctx.fillRect(sx, sy, 1, 1);
  }
}
function drawDarkness() {
  const px = P.x - G.cam.x, py = P.y - G.cam.y;
  const g = ctx.createRadialGradient(px, py - 6, 40, px, py - 6, Math.max(V.w, V.h) * 0.78);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, V.w, V.h);
}

/* ═════════════ HUD ═════════════ */
function drawHUD() {
  const W = V.w;
  // HP
  const hpW = Math.min(84, W * 0.4), hpX = 14, hpY = 9;
  const st = playerStats();
  // 하트 아이콘
  ctx.drawImage(SPR.heart, 4, hpY - 1);
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fillRect(hpX - 2, hpY - 2, hpW + 4, 11);
  ctx.fillStyle = '#0c0a14';
  ctx.fillRect(hpX - 1, hpY - 1, hpW + 2, 1);
  ctx.fillStyle = '#3b1620';
  ctx.fillRect(hpX, hpY, hpW, 7);
  const ratio = clamp(P.hp / P.maxHp, 0, 1);
  const hpCol = ratio > 0.55 ? '#e8434a' : ratio > 0.25 ? '#ff8a3a' : '#ff3a3a';
  ctx.fillStyle = hpCol;
  ctx.fillRect(hpX, hpY, Math.round(hpW * ratio), 7);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(hpX, hpY, Math.round(hpW * ratio), 2);
  // 세그먼트 눈금
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 1; i < 10; i++) ctx.fillRect(hpX + Math.round(hpW * i / 10), hpY, 1, 7);
  ctx.strokeStyle = '#0c0a14'; ctx.lineWidth = 1;
  ctx.strokeRect(hpX - 0.5, hpY - 0.5, hpW + 1, 8);
  txt(Math.ceil(P.hp) + '/' + P.maxHp, hpX + 1, hpY + 9, 6, '#ffe0e0', 'left', '700');
  // 상태 표시 (특성/각성)
  const cc = CH_DEF();
  if (cc) {
    const tagName = SAVE.asc[cc.id] ? cc.asc.name : cc.trait.name;
    const tw = measure(tagName, 5.5) + 10;
    panel(W - tw - 4, 37, tw, 12, { bg: SAVE.asc[cc.id] ? 'rgba(60,44,10,0.88)' : 'rgba(16,26,34,0.82)', border: SAVE.asc[cc.id] ? '#ffd76a' : '#3f6a7a', inner: false });
    txtC(tagName, W - 4 - tw / 2, 40, 5.5, SAVE.asc[cc.id] ? '#ffe9a0' : '#8ff7ff');
  }

  // 골드
  const goldStr = SAVE.gold.toLocaleString();
  const gw = measure(goldStr, 7) + 12;
  ctx.drawImage(SPR.coin, W - gw - 6, 6);
  txt(goldStr, W - 4, 8, 7, '#ffd76a', 'right');
  // 층 / 진행
  const bossAlive = !!G.boss;
  txt('B' + G.floor + 'F ' + THEMES[G.theme].name, W - 4, 19, 6, '#b8b0d0', 'right', '600');
  if (!G.bossDefeated && !bossAlive) {
    txt('처치 ' + Math.min(G.floorKills, G.needKills) + '/' + G.needKills, W - 4, 28, 6, '#9fd0ff', 'right', '600');
  }
  // 무기 표시
  const it = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
  const bx = 6, by = 24;
  const eqw = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
  panel(bx, by, 76, 17, { bg: 'rgba(10,8,18,0.82)', border: eqw ? RAR[eqw.rarity].col : '#3e3656', inner: false });
  if (it) {
    ctx.drawImage(getWeaponSpriteO(it.type, it.rarity, it.awaken), bx + 0, by + 0, 16, 16);
    txt(it.name.slice(0, 8), bx + 16, by + 2, 5.5, RAR[it.rarity].col);
    txt('ATK ' + playerAtkValue(), bx + 16, by + 9, 5, '#c8c0d8', 'left', '600');
  } else {
    txt('맨손', bx + 8, by + 3, 6, '#9a90b8');
    txt('ATK ' + playerAtkValue(), bx + 8, by + 10, 5, '#c8c0d8', 'left', '600');
  }

  // 보스 체력바 (상단 고정)
  if (G.boss) {
    const b = G.boss;
    const bw = Math.min(W - 30, 250), bx2 = (W - bw) / 2, by2 = 64, bh2 = 10;
    ctx.fillStyle = 'rgba(6,4,10,0.9)';
    ctx.fillRect(bx2 - 2, by2 - 2, bw + 4, bh2 + 4);
    ctx.fillStyle = '#2a0d10'; ctx.fillRect(bx2, by2, bw, bh2);
    const ratio2 = clamp(b.hp / b.maxHp, 0, 1);
    ctx.fillStyle = darken(b.def.color, 0.42);
    ctx.fillRect(bx2, by2, Math.round(bw * ratio2), bh2);
    ctx.fillStyle = 'rgba(255,255,255,0.30)';
    ctx.fillRect(bx2, by2, Math.round(bw * ratio2), 2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let i = 1; i < 10; i++) ctx.fillRect(bx2 + Math.round(bw * i / 10), by2, 1, bh2);
    ctx.strokeStyle = '#0c0a14'; ctx.lineWidth = 1;
    ctx.strokeRect(bx2 - 0.5, by2 - 0.5, bw + 1, bh2 + 1);
    txt(b.name, bx2 + 3, by2 + 3, 6, '#fff0f0');
    txt(Math.ceil(b.hp) + ' / ' + b.maxHp, bx2 + bw - 3, by2 + 3, 6, '#ffffff', 'right');
  }

  // 상단 버튼들
  const pillW = 30, pillH = 11, gap = 3;
  const rowY = 40;
  btnUI('forge', 6, rowY, pillW, pillH, '모루');
  btnUI('shop', 6 + pillW + gap, rowY, pillW, pillH, '강화');
  btnUI('char', 6 + (pillW + gap) * 2, rowY, pillW, pillH, '캐릭');
  btnUI('pause', 6 + (pillW + gap) * 3, rowY, 20, pillH, 'II');

  // 보스 도전 버튼
  if (!G.boss && !G.bossDefeated) {
    const bw2 = 66, bh2 = 15;
    btnUI('boss', (W - bw2) / 2, V.h - 26, bw2, bh2, '보스 도전', {
      bg: G.floorKills >= G.needKills ? '#5a1e28' : '#33202a',
      border: G.floorKills >= G.needKills ? '#ff6a6a' : '#7a4a56',
      col: '#ffd0d0', size: 7
    });
  } else if (G.portal) {
    const bw2 = 80, bh2 = 15;
    btnUI('nextfloor', (W - bw2) / 2, V.h - 26, bw2, bh2, '다음 층へ', { bg: '#2a3a22', border: '#8fdc6a', col: '#e8ffd8' });
  }

  // 모바일 컨트롤
  const showTouch = IN.touchMode || ('ontouchstart' in window);
  if (showTouch) {
    // 조이스틱
    const jx = IN.joy.active ? IN.joy.ox : 44, jy = IN.joy.active ? IN.joy.oy : V.h - 52;
    ctx.globalAlpha = IN.joy.active ? 0.9 : 0.42;
    ctx.beginPath(); ctx.arc(jx, jy, 24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,16,30,0.6)'; ctx.fill();
    ctx.strokeStyle = '#8c7ab8'; ctx.lineWidth = 1; ctx.stroke();
    const kx = IN.joy.active ? jx + IN.joy.dx * 18 : jx, ky = IN.joy.active ? jy + IN.joy.dy * 18 : jy;
    ctx.beginPath(); ctx.arc(kx, ky, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(200,180,255,0.35)'; ctx.fill();
    ctx.strokeStyle = '#b8a8e0'; ctx.stroke();
    ctx.globalAlpha = 1;
    // 공격 버튼
    const ax = W - 32, ay = V.h - 46;
    iconBtn('atk', ax, ay, 20, '', { bg: 'rgba(70,26,36,0.72)', border: '#ff8a8a' });
    const wi = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
    ctx.save();
    ctx.translate(ax, ay + 2);
    ctx.rotate(-Math.PI / 4);
    ctx.drawImage(getWeaponSprite(wi ? wi.type : 'sword', wi ? wi.rarity : 0, wi ? wi.awaken : false), -10, -10, 20, 20);
    ctx.restore();
    // 대시 버튼
    const dx2 = W - 32, dy2 = V.h - 96;
    const dashReady = P.dashCd <= 0;
    iconBtn('dash', dx2, dy2, 13, '>>', { bg: dashReady ? 'rgba(26,40,70,0.78)' : 'rgba(24,24,32,0.7)', border: dashReady ? '#6aa8ff' : '#4a4a5e', size: 7, col: dashReady ? '#cfe6ff' : '#6a6a7e' });
    if (!dashReady) {
      ctx.beginPath();
      ctx.moveTo(dx2, dy2);
      ctx.arc(dx2, dy2, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - P.dashCd / playerStats().dashCd));
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill();
    }
    // 상자 열기 안내는 자동
  }

  // 안내 문구
  if (G.tutorial > 0) {
    const a = Math.min(1, G.tutorial);
    ctx.globalAlpha = a;
    txtC(showTouch ? '왼쪽 드래그: 이동' : 'WASD 이동 · SPACE 공격 · SHIFT 대시', V.w / 2, showTouch ? V.h - 132 : V.h - 44, 6, '#d8d0f0', '600');
    if (showTouch) txtC('오른쪽 버튼: 공격 / 대시', V.w / 2, V.h - 122, 6, '#d8d0f0', '600');
    ctx.globalAlpha = 1;
  }
  // 메시지
  if (G.msgT > 0 && G.msg) {
    const a = Math.min(1, G.msgT * 2);
    const yy = G.boss ? 82 : 53;
    ctx.globalAlpha = a;
    const size = 7;
    const w = Math.min(W - 14, Math.max(measure(G.msg.text, size) + 14, 78));
    const hh = G.msg.sub ? 22 : 15;
    panel((W - w) / 2, yy - 4, w, hh, { bg: 'rgba(10,8,18,0.86)', border: hexA(G.msg.col, 0.6), inner: false });
    txtC(G.msg.text, W / 2, yy, size, G.msg.col);
    if (G.msg.sub) txtC(G.msg.sub, W / 2, yy + 9, 5.5, '#d8d0e8', '600');
    ctx.globalAlpha = 1;
  }
}

/* ═════════════ 모달: 모루/장비 ═════════════ */
const UI = { sel: [], tab: 'forge', page: 0, shopPage: 0, forgeFx: null, result: null, confirmReset: false };

function drawForge() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.82)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 12, 330), ph = Math.min(H - 12, 300);
  const px = (W - pw) / 2, py = (H - ph) / 2;
  panel(px, py, pw, ph);
  // 헤더
  ctx.drawImage(SPR.anvil, px + 6, py + 2);
  txt('모루 — 합성 · 장비 · 판매', px + 24, py + 5, 8, '#ffd76a');
  btnUI('close', px + pw - 18, py + 4, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });

  const st = playerStats();
  const eq = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
  // 장착 카드
  const ey = py + 22;
  panel(px + 6, ey, pw - 12, 30, { bg: 'rgba(30,24,46,0.9)', border: eq ? RAR[eq.rarity].col : '#4a4460', inner: false });
  if (eq) {
    ctx.drawImage(getWeaponSprite(eq.type, eq.rarity, eq.awaken), px + 8, ey + 6, 18, 18);
    txt('장착: ' + eq.name, px + 28, ey + 4, 7, RAR[eq.rarity].col);
    txt('공격력 ' + itemPower(eq) + '  ·  ' + eq.def.name + ' (사거리 ' + eq.def.reach + ')', px + 28, ey + 14, 5, '#c0b8d4', '600');
    txt('치명타 ' + Math.round(st.crit * 100) + '%  ·  이동 ' + Math.round(st.speed), px + pw - 12, ey + 20, 5, '#9a90b8', 'right', '600');
  } else {
    txt('맨손으로 싸우는 중 — 무기를 주워 장착하세요', px + 12, ey + 10, 6, '#9a90b8', '600');
  }
  // 강화석 + 모루 단련
  const stones = SAVE.stones || 0;
  txt('강화석 ' + stones, px + 8, ey + 34, 6, '#d38bff');
  const trainCost = 3;
  btnUI('train', px + 62, ey + 31, 58, 12, '모루 단련 ' + trainCost + '석', { size: 5, disabled: stones < trainCost, bg: '#2a2038', border: '#8a6ab8' });
  txt('대성공 ' + Math.round(fuseGreatChance() * 100) + '%', px + pw - 8, ey + 33, 6, '#ffd76a', 'right');

  // 목록
  const listY = ey + 46;
  const listH = ph - (listY - py) - 34;
  const cols = pw < 260 ? 2 : 3;
  const cell = Math.floor((pw - 16) / cols);
  const rows = Math.max(1, Math.floor(listH / 26));
  const perPage = cols * rows;
  const items = SAVE.inv;
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  UI.page = clamp(UI.page, 0, pages - 1);
  const start = UI.page * perPage;
  for (let i = 0; i < perPage; i++) {
    const idx = start + i;
    const it = items[idx];
    const cx = px + 8 + (i % cols) * cell;
    const cy = listY + Math.floor(i / cols) * 26;
    if (!it) continue;
    const sel = UI.sel.includes(it.uid);
    const col = RAR[it.rarity].col;
    ctx.fillStyle = sel ? hexA(col, 0.22) : 'rgba(24,20,36,0.9)';
    ctx.fillRect(cx, cy, cell - 4, 24);
    ctx.strokeStyle = sel ? col : '#3a3450';
    ctx.lineWidth = sel ? 1.4 : 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cell - 5, 23);
    ctx.drawImage(getWeaponSprite(it.type, it.rarity, it.awaken), cx + 1, cy + 4, 16, 16);
    txt(it.name.slice(0, 12), cx + 18, cy + 3, 5.5, col);
    txt('+' + itemPower(it), cx + 18, cy + 11, 5, '#e8e0f4', 'left', '700');
    if (SAVE.equipped === it.uid) txt('장착중', cx + cell - 6, cy + 17, 4.5, '#8fdc6a', 'right', '700');
    uiHot.push({ id: 'item', x: cx, y: cy, w: cell - 4, h: 24, data: it.uid });
  }
  // 페이지
  btnUI('prevpage', px + 8, listY + rows * 26 + 2, 20, 12, '<', { size: 7, disabled: pages <= 1 });
  txtC((UI.page + 1) + '/' + pages + '  (' + items.length + '개)', px + pw / 2, listY + rows * 26 + 4, 6, '#a89cc8', '600');
  btnUI('nextpage', px + pw - 28, listY + rows * 26 + 2, 20, 12, '>', { size: 7, disabled: pages <= 1 });

  // 액션
  const ay = py + ph - 16;
  const selItems = UI.sel.map(uid => items.find(i => i.uid === uid)).filter(Boolean);
  const canFuse = selItems.length === 2 && selItems[0].rarity === selItems[1].rarity && selItems[0].rarity < 5;
  btnUI('fuse', px + 6, ay, 62, 13, '합성', {
    size: 6, disabled: !canFuse, bg: '#3a2a12', border: canFuse ? '#ffb84a' : '#5a4a30', col: '#ffe0a0',
    sub: canFuse ? '같은 등급 2개' : '2개 선택'
  });
  btnUI('equip', px + 72, ay, 56, 13, '장착', {
    size: 6, disabled: selItems.length !== 1, bg: '#1e2c40', border: '#6aa8ff', col: '#cfe6ff'
  });
  btnUI('sell', px + 132, ay, 56, 13, '판매 ' + (selItems.length === 1 ? itemPrice(selItems[0]) + 'G' : ''), {
    size: 6, disabled: selItems.length !== 1, bg: '#2a2014', border: '#d0a040', col: '#ffd76a'
  });
  btnUI('selclear', px + pw - 48, ay, 42, 13, '선택 해제', { size: 5 });

  if (UI.result) {
    const r = UI.result;
    const rw = Math.min(180, pw - 30), rh = 54;
    const rx = (W - rw) / 2, ry = (H - rh) / 2;
    const a = Math.min(1, r.t * 3);
    ctx.globalAlpha = a;
    panel(rx, ry, rw, rh, { bg: 'rgba(14,10,22,0.97)', border: RAR[r.item.rarity].col });
    txtC(r.great ? '대성공!' : '합성 성공', W / 2, ry + 6, 9, r.great ? '#ffe27a' : '#a8e0ff');
    ctx.drawImage(getWeaponSprite(r.item.type, r.item.rarity, r.item.awaken), W / 2 - 9, ry + 18, 18, 18);
    txtC(r.item.name, W / 2, ry + 38, 7, RAR[r.item.rarity].col);
    ctx.globalAlpha = 1;
  }
}
function fuseGreatChance() {
  const c = CH_DEF();
  const st = playerStats();
  let p = 0.2 + (st.fulFusionBonus || 0) + (SAVE.up.fuse || 0) * 0.05;
  return Math.min(0.85, p);
}
function doFuse() {
  const items = SAVE.inv;
  const sel = UI.sel.map(uid => items.find(i => i.uid === uid)).filter(Boolean);
  if (sel.length !== 2 || sel[0].rarity !== sel[1].rarity) { SFX.deny(); msg('같은 등급 무기 2개를 선택하세요', '#ff9a9a'); return; }
  if (sel[0].rarity >= 5) { SFX.deny(); msg('신화 등급은 더 합성할 수 없습니다', '#ff9a9a'); return; }
  const base = sel[0].rarity;
  const great = Math.random() < fuseGreatChance();
  const newRar = Math.min(5, base + (great ? 2 : 1));
  const stronger = sel[0].def.atk > sel[1].def.atk ? sel[0] : sel[1];
  const it = makeItem(newRar);
  it.type = stronger.type;
  it.def = stronger.def;
  it.atk = Math.round(stronger.atk * 1.35 + newRar * 3);
  it.name = (it.awaken ? pick(PREFIX) + ' ' : '') + ['고대의 ', '왕실 ', '용의 ', '별의 ', '심연의 ', ''][Math.max(0, newRar - 1)] + stronger.def.name;
  SAVE.inv = SAVE.inv.filter(i => i.uid !== sel[0].uid && i.uid !== sel[1].uid);
  SAVE.inv.push(it);
  UI.sel = [it.uid];
  G.fusions++;
  const before = SAVE.equipped;
  if (!before || !SAVE.inv.some(i => i.uid === before) || itemPower(it) > itemPower(SAVE.inv.find(i => i.uid === before) || { atk: 0, def: { atk: 0 } })) SAVE.equipped = it.uid;
  writeSave();
  SFX.fuse();
  if (great) SFX.fuseWin(newRar);
  UI.result = { item: it, great, t: 0 };
  if (typeof checkAscend === 'function') checkAscend('fuse');
}
function checkAscend(trigger) {
  const c = CH_DEF();
  if (SAVE.asc[c.id]) return;
  let ok = false;
  if (c.id === 'smith' && trigger === 'fuse' && G.fusions >= 2) ok = true;
  if (c.id === 'wanderer' && trigger === 'boss' && G.bossNoHit) ok = true;
  if (c.id === 'paladin' && trigger === 'boss') {
    const eq = SAVE.equipped ? SAVE.inv.find(i => i.uid === SAVE.equipped) : null;
    if (eq && eq.rarity >= 4) ok = true;
  }
  if (c.id === 'hunter' && trigger === 'chest' && G.chestsOpened >= 2) ok = true;
  if (!ok) return;
  SAVE.asc[c.id] = true;
  writeSave();
  G.ascBanner = { t: 0, name: c.asc.name, desc: c.asc.desc, color: c.asc.aura || '#ffd76a' };
  SFX.fuseWin(5);
  SFX.victory();
  shake(5);
  msg('히든 전직! ' + c.asc.name, c.asc.aura, c.name + ' → ' + c.asc.name);
  for (let i = 0; i < 40; i++) spark(P.x + rand(-14, 14), P.y - rand(0, 22), 1, c.asc.aura || '#ffd76a', 90, 0.8);
}

/* ═════════════ 모달: 상점/강화 ═════════════ */
const UPGRADES = [
  { key: 'hp', name: '체력 단련', desc: '최대 체력 +20', base: 60, grow: 0.85, val: v => '+' + (v * 20) },
  { key: 'atk', name: '담금질', desc: '공격력 +4', base: 80, grow: 0.9, val: v => '+' + (v * 4) },
  { key: 'spd', name: '경량 갑주', desc: '이동속도 +5', base: 70, grow: 0.9, val: v => '+' + (v * 5) },
  { key: 'crit', name: '급소 노림', desc: '치명타 +3%', base: 90, grow: 1.0, val: v => '+' + (v * 3) + '%' },
  { key: 'magnet', name: '자석 부적', desc: '아이템 흡수 +10', base: 50, grow: 1.0, val: v => '+' + (v * 10) }
];
function upCost(u) { return Math.round(u.base * Math.pow(1 + u.grow, SAVE.up[u.key] || 0)); }
function drawShop() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.82)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 12, 300), ph = Math.min(H - 12, 250);
  const px = (W - pw) / 2, py = (H - ph) / 2;
  panel(px, py, pw, ph);
  ctx.drawImage(SPR.coin, px + 6, py + 4);
  txt('대장간 — 강화 & 물약', px + 18, py + 5, 8, '#ffd76a');
  txt(SAVE.gold.toLocaleString() + 'G', px + pw - 22, py + 6, 7, '#ffd76a', 'right');
  btnUI('close', px + pw - 18, py + 4, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  let y = py + 22;
  for (const u of UPGRADES) {
    const cost = upCost(u);
    const lv = SAVE.up[u.key] || 0;
    panel(px + 6, y, pw - 12, 22, { bg: 'rgba(24,20,36,0.9)', border: '#3a3450', inner: false });
    txt(u.name + ' Lv.' + lv, px + 10, y + 3, 6.5, '#e8e0f4');
    txt(u.desc + '  (현재 ' + u.val(lv) + ')', px + 10, y + 12, 5, '#9a90b8', '600');
    btnUI('buy_' + u.key, px + pw - 62, y + 4, 52, 14, cost + 'G', {
      size: 6, disabled: SAVE.gold < cost, bg: '#2a2014', border: SAVE.gold >= cost ? '#d0a040' : '#4a4030', col: '#ffd76a'
    });
    y += 25;
  }
  // 물약
  panel(px + 6, y, pw - 12, 22, { bg: 'rgba(24,20,36,0.9)', border: '#3a3450', inner: false });
  txt('회복 물약', px + 10, y + 3, 6.5, '#ffb0b0');
  txt('즉시 체력 완전 회복', px + 10, y + 12, 5, '#9a90b8', '600');
  btnUI('potion', px + pw - 62, y + 4, 52, 14, '40G', { size: 6, disabled: SAVE.gold < 40 || P.hp >= P.maxHp, bg: '#2a1a20', border: '#c06a7a', col: '#ffd0d0' });
  y += 26;
  // 강화석
  txt('강화석 ' + (SAVE.stones || 0) + ' · 대성공 확률 ' + Math.round(fuseGreatChance() * 100) + '%', px + pw / 2, y + 2, 5.5, '#d38bff', 'center', '600');
}

/* ═════════════ 모달: 캐릭터 ═════════════ */
function drawCharPanel() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.86)'; ctx.fillRect(0, 0, W, H);
  txtC('캐릭터 · 특성 · 히든 전직', W / 2, 8, 8, '#ffd76a');
  btnUI('close', W - 20, 6, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  const narrow = W < 330;
  const cardW = narrow ? W - 12 : (W - 18) / 2;
  const cardH = narrow ? Math.min(74, (H - 44) / 4 - 4) : Math.min(96, (H - 44) / 2 - 4);
  CHAR_DEFS.forEach((c, i) => {
    const cx = narrow ? 6 : 6 + (i % 2) * (cardW + 6);
    const cy = narrow ? 22 + i * (cardH + 5) : 22 + Math.floor(i / 2) * (cardH + 6);
    const active = SAVE.char === c.id;
    const asc = !!SAVE.asc[c.id];
    panel(cx, cy, cardW, cardH, { bg: active ? 'rgba(40,32,64,0.95)' : 'rgba(20,16,30,0.92)', border: active ? '#ffd76a' : '#3a3450', inner: false });
    // 캐릭터 미리보기
    const spr = CHAR_SPR[c.id + (asc ? '_asc' : '')];
    const bob = Math.sin(G.time * 2 + i) * 1.2;
    const scale = narrow ? 2 : 2;
    const sw = Math.round(16 * scale);
    ctx.drawImage(spr.down[0], cx + 5, Math.round(cy + cardH / 2 - sw / 2 + bob), sw, sw);
    // 무기
    ctx.save();
    ctx.translate(cx + 5 + sw / 2, cy + cardH / 2 + bob);
    ctx.rotate(0.7);
    ctx.drawImage(getWeaponSprite(['sword', 'sword', 'great', 'dagger'][i], asc ? 4 : 1, asc), -8, -12, 16, 16);
    ctx.restore();
    const tx = cx + sw + 8;
    txt((i + 1) + '. ' + c.name, tx, cy + 4, 6.5, active ? '#ffe9a0' : '#e8e0f4');
    txt(c.trait.name, tx, cy + 13, 6, '#8ff7ff');
    // 줄바꿈 처리
    wrapText(c.trait.desc, tx, cy + 21, cardW - (sw + 12), 5, '#c0b8d4');
    if (asc) {
      txt('★ ' + c.asc.name, tx, cy + cardH - 20, 6, c.asc.aura || '#ffd76a');
      txt(c.asc.passive.desc, tx, cy + cardH - 11, 4.5, '#c8b8e8', '600');
    } else {
      txt('?? 히든 전직: ' + c.asc.cond.hint, tx, cy + cardH - 20, 4.8, '#8a7aa8', '600');
      txt('조건: ' + c.asc.cond.text, tx, cy + cardH - 11, 4.5, '#6f6488', '600');
    }
    if (!active && SAVE.asc[c.id]) txt('각성 완료', cx + cardW - 6, cy + 4, 4.5, '#8fdc6a', 'right', '700');
    uiHot.push({ id: 'pickchar', x: cx, y: cy, w: cardW, h: cardH, data: c.id });
  });
}
function wrapText(s, x, y, maxW, size, col, lineH) {
  ctx.font = 'bold ' + size + 'px ' + FONT_STACK;
  const words = s.split(' ');
  let line = '', yy = y;
  lineH = lineH || size + 2;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      txt(line, x, yy, size, col, 'left', '600');
      line = w; yy += lineH;
    } else line = test;
  }
  if (line) txt(line, x, yy, size, col, 'left', '600');
}

/* ═════════════ 화면: 타이틀 ═════════════ */
function drawTitle() {
  const W = V.w, H = V.h;
  ctx.fillStyle = '#0b0912'; ctx.fillRect(0, 0, W, H);
  const ts = tileSets[0];
  for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) {
    ctx.globalAlpha = 0.30;
    ctx.drawImage(ts.floors[Math.floor(hash2(x, y, 3) * 4)], x, y);
    ctx.globalAlpha = 1;
  }
  // 던전 벽 느낌 (상단)
  ctx.globalAlpha = 0.5;
  for (let x = 0; x < W; x += 16) ctx.drawImage(ts.walls[Math.floor(hash2(x, 1, 5) * 2)], x, -6);
  ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(W / 2, H * 0.32, 10, W / 2, H * 0.32, Math.max(W, H) * 0.72);
  g.addColorStop(0, 'rgba(96,56,130,0.38)');
  g.addColorStop(1, 'rgba(6,4,12,0.95)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const cx = W / 2;
  const compact = H < 250;
  const ls = compact ? 4 : 5;
  const top = compact ? 8 : Math.max(10, Math.round(H * 0.055));
  const lineH = 5 * ls;
  // 횃불
  [cx - (compact ? 74 : 86), cx + (compact ? 66 : 78)].forEach((x, i) => {
    ctx.drawImage(SPR.torch, x, top + lineH * 2 - 4);
    const fr = SPR.flameTorch[Math.floor((G.time * 9 + i) % 3)];
    ctx.drawImage(fr, x + 4, top + lineH * 2 - 20);
  });
  drawBmp(ctx, 'FORGE', cx, top + Math.sin(G.time * 1.6) * 1.2, ls, '#ffd76a', '#2a1a08');
  drawBmp(ctx, 'LOOT', cx, top + lineH + 4, ls, '#ff8a3d', '#2a1a08');
  const y1 = top + lineH * 2 + 10;
  txtC('전 설 대 장 장 이', cx, y1, compact ? 9 : 11, '#fff0c8');
  txtC('도트 액션 파밍 · 합성 · 보스 토벌', cx, y1 + (compact ? 12 : 15), compact ? 5.5 : 6.5, '#b8a8d8', '600');

  // 캐릭터 미리보기
  const chY = y1 + (compact ? 24 : 28);
  const spacing = Math.min(compact ? 40 : 48, W / 5);
  CHAR_DEFS.forEach((c, i) => {
    const x = cx + (i - 1.5) * spacing;
    const spr = CHAR_SPR[c.id];
    const bob2 = Math.sin(G.time * 2.2 + i * 1.3) * 2;
    const sc = 2;
    if (spr.out) ctx.drawImage(spr.out.down[0], Math.round(x - 8 * sc), Math.round(chY + bob2), 16 * sc + 2, 16 * sc + 2);
    else ctx.drawImage(spr.down[0], Math.round(x - 8 * sc), Math.round(chY + bob2), 16 * sc, 16 * sc);
    ctx.save();
    ctx.translate(x + 9, chY + bob2 + 22);
    ctx.rotate(-0.5 + Math.sin(G.time + i) * 0.1);
    ctx.drawImage(getWeaponSpriteO(['hammer', 'sword', 'great', 'dagger'][i], 2, false), -9, -9, 18, 18);
    ctx.restore();
  });

  const by = chY + 16 * 2 + (compact ? 8 : 10);
  const bw = Math.min(150, W - 40), bh = compact ? 20 : 24;
  btnUI('start', cx - bw / 2, by, bw, bh, '모험 시작', { size: compact ? 8 : 9, bg: '#3a2410', border: '#ffc63f', col: '#ffe9a0' });
  txtC('최고 기록: ' + Math.max(1, SAVE.best) + '층' + (SAVE.abyss ? '  ·  무한 심연 해금' : ''), cx, by + bh + 5, 6, '#a89cc8', '600');
  txtC(SAVE.bossKills ? '보스 격파 ' + SAVE.bossKills + '회' : '3층의 용암 군주를 쓰러뜨려라', cx, by + bh + 14, 5.5, '#8a80a8', '600');

  btnUI('sound', W - 24, 6, 18, 13, SFX.muted ? 'OFF' : 'ON', { size: 5 });
  txtC(IN.touchMode || ('ontouchstart' in window) ? '좌측 드래그 이동 · 우측 버튼 공격' : 'WASD 이동 · SPACE 공격 · SHIFT 대시', cx, H - 12, 5, '#7a7098', '600');
  if (SAVE.inv.length || SAVE.gold) {
    txt('저장된 모험: ' + SAVE.gold.toLocaleString() + 'G · 장비 ' + SAVE.inv.length + '개', cx, H - 21, 4.8, '#6f6488', 'center', '600');
  }
}

/* ═════════════ 화면: 캐릭터 선택 ═════════════ */
function drawSelect() {
  const W = V.w, H = V.h;
  ctx.fillStyle = '#0a0812'; ctx.fillRect(0, 0, W, H);
  const ts = tileSets[1];
  for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) {
    ctx.globalAlpha = 0.22;
    ctx.drawImage(ts.floors[Math.floor(hash2(x, y, 9) * 4)], x, y);
    ctx.globalAlpha = 1;
  }
  txtC('캐릭터 선택', W / 2, 8, 9, '#ffd76a');
  txtC('각 캐릭터는 고유 특성과 히든 전직을 가진다', W / 2, 20, 5.5, '#a89cc8', '600');
  btnUI('close', W - 20, 6, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });

  const narrow = W < 340;
  const top = narrow ? 28 : 26;
  const cardW = narrow ? W - 10 : (W - 16) / 2;
  const cardH = narrow ? Math.min(84, (H - top - 12) / 4 - 3) : Math.min(92, (H - top - 22) / 2 - 4);
  CHAR_DEFS.forEach((c, i) => {
    const cx = narrow ? 5 : 5 + (i % 2) * (cardW + 6);
    const cy = narrow ? top + i * (cardH + 4) : top + Math.floor(i / 2) * (cardH + 5);
    const asc = !!SAVE.asc[c.id];
    const hov = UI.hoverChar === c.id;
    panel(cx, cy, cardW, cardH, { bg: hov ? 'rgba(46,36,70,0.96)' : 'rgba(20,16,30,0.94)', border: asc ? '#ffd76a' : (hov ? '#8c7ab8' : '#3a3450'), inner: false });
    const spr = CHAR_SPR[c.id + (asc ? '_asc' : '')];
    const sc = 3;
    const bob = Math.sin(G.time * 2.4 + i * 1.7) * 1.6;
    ctx.drawImage(spr.out ? spr.out.down[0] : spr.down[0], cx + 3, Math.round(cy + cardH / 2 - 25 + bob), 16 * sc + 2, 16 * sc + 2);
    ctx.save();
    ctx.translate(cx + 6 + 24, cy + cardH / 2 + 8 + bob);
    ctx.rotate(-0.5 + Math.sin(G.time * 1.6 + i) * 0.12);
    ctx.drawImage(getWeaponSpriteO(['hammer', 'sword', 'great', 'dagger'][i], asc ? 5 : 2, asc), -9, -9, 18, 18);
    ctx.restore();
    const tx = cx + 6 + 16 * sc + 4;
    txt((i + 1) + '. ' + c.name, tx, cy + 4, 6.5, asc ? '#ffe9a0' : '#f0eaff');
    txt('특성 · ' + c.trait.name, tx, cy + 13, 6, '#8ff7ff');
    wrapText(c.trait.desc, tx, cy + 21, cardW - (16 * sc + 14), 5, '#c8c0dc', 7);
    ctx.fillStyle = '#3a3450'; ctx.fillRect(tx, cy + cardH - 27, cardW - (16 * sc + 14), 0.6);
    const hy = cy + cardH - 23;
    if (asc) {
      txt('★ ' + c.asc.name, tx, hy, 6, c.asc.aura || '#ffd76a');
      wrapText(c.asc.passive.desc, tx, hy + 9, cardW - (16 * sc + 14), 4.5, '#c0b0e0', 6);
    } else {
      txt('히든 전직 조건: ' + c.asc.cond.text, tx, hy, 4.8, '#9a8ac0', '600');
      txt('힌트 · ' + c.asc.cond.hint, tx, hy + 8, 4.5, '#6f6488', '600');
    }
    uiHot.push({ id: 'pickchar', x: cx, y: cy, w: cardW, h: cardH, data: c.id });
  });
  if (top + (narrow ? 4 * (cardH + 4) : 2 * (cardH + 5)) < H - 10) txtC('카드를 누르면 이 캐릭터로 시작합니다', W / 2, H - 9, 5, '#7a7098', '600');
}

/* ═════════════ 오버레이: 사망/클리어/일시정지/각성 ═════════════ */
function drawDeath() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(30,4,8,0.62)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 20, 220), ph = 104;
  const px = (W - pw) / 2, py = (H - ph) / 2;
  panel(px, py, pw, ph, { bg: 'rgba(14,8,12,0.96)', border: '#8a2a32' });
  drawBmp(ctx, 'DEAD', W / 2, py + 9, 3, '#ff5a5a', '#200408');
  txtC('마을로 귀환합니다 — 장비와 골드는 그대로', W / 2, py + 32, 5.5, '#d8c8d8', '600');
  txtC('골드 ' + SAVE.gold.toLocaleString() + 'G · 장비 ' + SAVE.inv.length + '개', W / 2, py + 43, 6, '#ffd76a');
  txtC('B' + G.floor + 'F 에서 ' + G.runStats.kills + ' 처치', W / 2, py + 53, 5, '#a89cc8', '600');
  btnUI('respawn', px + pw / 2 - 54, py + 70, 108, 18, '다시 도전', { size: 7, bg: '#3a1018', border: '#ff6a6a', col: '#ffd0d0' });
  btnUI('totitle', px + pw / 2 - 54, py + 90, 108, 12, '타이틀로', { size: 5.5 });
}
function drawClear() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(10,8,20,0.8)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 20, 240), ph = 122;
  const px = (W - pw) / 2, py = (H - ph) / 2;
  panel(px, py, pw, ph, { bg: 'rgba(16,12,24,0.97)', border: '#ffc63f' });
  drawBmp(ctx, 'CLEAR', W / 2, py + 10, 3, '#ffd76a', '#2a1a08');
  txtC('용암 군주 격파 — 3층 정복!', W / 2, py + 36, 7, '#ffe9a0');
  txtC('무한 심연 모드가 해금되었습니다', W / 2, py + 48, 6, '#8ff7ff');
  txtC('층이 올라갈수록 보스는 강해집니다', W / 2, py + 58, 5, '#a89cc8', '600');
  btnUI('abyss', px + pw / 2 - 58, py + 72, 116, 18, '무한 심연 계속', { size: 7, bg: '#20143a', border: '#b26bf0', col: '#e0c8ff' });
  btnUI('totitle', px + pw / 2 - 58, py + 92, 116, 14, '타이틀로', { size: 6 });
  // 축하 파티클
  if (Math.random() < 0.4) {
    G.parts.push({ x: rand(0, G.arena.w), y: rand(0, 80), vx: rand(-20, 20), vy: rand(20, 50), life: 1.2, max: 1.2, col: pick(['#ffd76a', '#8ff7ff', '#ff8a5a', '#b26bf0']), size: 2, kind: 'spark', grav: 20 });
  }
}
function drawPause() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.8)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 24, 210), ph = 152;
  const px = (W - pw) / 2, py = (H - ph) / 2;
  panel(px, py, pw, ph);
  txtC('일시정지', W / 2, py + 8, 9, '#ffd76a');
  const c = CH_DEF();
  txtC(c.name + (SAVE.asc[c.id] ? ' ★' + c.asc.name : ''), W / 2, py + 24, 6, SAVE.asc[c.id] ? '#ffe9a0' : '#e8e0f4');
  txtC('특성 · ' + c.trait.name, W / 2, py + 34, 5.5, '#8ff7ff', '600');
  btnUI('resume', px + 12, py + 48, pw - 24, 16, '계속하기', { size: 7, bg: '#1e2c40', border: '#6aa8ff', col: '#cfe6ff' });
  btnUI('char', px + 12, py + 67, (pw - 28) / 2, 15, '캐릭터 교체', { size: 5.5 });
  btnUI('sound2', px + 12 + (pw - 28) / 2 + 4, py + 67, (pw - 28) / 2, 15, '소리 ' + (SFX.muted ? 'OFF' : 'ON'), { size: 5.5 });
  btnUI('totitle', px + 12, py + 86, pw - 24, 14, '타이틀로 (진행 저장)', { size: 5.5 });
  btnUI('reset', px + 12, py + 112, pw - 24, 14, UI.confirmReset ? '정말 초기화?' : '모험 초기화', { size: 5.5, bg: '#2a1018', border: '#8a3a48', col: '#ffb0b0' });
  txtC('WASD/방향키 · SPACE 공격 · SHIFT 대시 · M 소리', W / 2, py + ph - 14, 4.8, '#7a7098', '600');
}
function drawAscBanner() {
  const b = G.ascBanner;
  if (!b) return;
  const W = V.w, H = V.h;
  const t = b.t;
  const a = t < 0.3 ? t / 0.3 : Math.max(0, Math.min(1, (3.2 - t) / 0.6));
  ctx.globalAlpha = a;
  const hgt = 58;
  const y = H * 0.30;
  ctx.fillStyle = 'rgba(8,6,14,0.9)';
  ctx.fillRect(0, y, W, hgt);
  ctx.fillStyle = b.color; ctx.fillRect(0, y, W, 1); ctx.fillRect(0, y + hgt - 1, W, 1);
  const glow = ctx.createLinearGradient(0, y, W, y + hgt);
  glow.addColorStop(0, hexA(b.color, 0)); glow.addColorStop(0.5, hexA(b.color, 0.22)); glow.addColorStop(1, hexA(b.color, 0));
  ctx.fillStyle = glow; ctx.fillRect(0, y + 1, W, hgt - 2);
  txtC('히든 전직 달성', W / 2, y + 4, 5.5, '#c8c0d8', '600');
  txtC(b.name, W / 2, y + 12, 12, b.color);
  txtC(b.desc, W / 2, y + 34, 5, '#d8d0e8', '600');
  ctx.globalAlpha = 1;
}

/* ═════════════ UI 클릭 처리 ═════════════ */
function onResizeUI() { UI.page = 0; UI.sel = []; }
function onUIClick(b) {
  const id = b.id, d = b.data;
  switch (id) {
    case 'start': G.state = 'select'; break;
    case 'sound': { const m = SFX.toggle(); SAVE.muted = m; writeSave(); break; }
    case 'sound2': { const m = SFX.toggle(); SAVE.muted = m; writeSave(); break; }
    case 'close': G.modal = null; UI.result = null; break;
    case 'pickchar': selectChar(d); break;
    case 'forge': G.modal = 'forge'; UI.sel = []; break;
    case 'shop': G.modal = 'shop'; break;
    case 'char': G.modal = 'char'; break;
    case 'pause': G.modal = 'pause'; break;
    case 'resume': G.modal = null; break;
    case 'boss': startBoss(); break;
    case 'nextfloor': nextFloor(); break;
    case 'item': {
      const i = UI.sel.indexOf(d);
      if (i >= 0) UI.sel.splice(i, 1);
      else { UI.sel.push(d); if (UI.sel.length > 2) UI.sel.shift(); }
      SFX.pickup();
      break;
    }
    case 'selclear': UI.sel = []; break;
    case 'fuse': doFuse(); break;
    case 'equip': {
      const it = SAVE.inv.find(i => i.uid === UI.sel[0]);
      if (it) { SAVE.equipped = it.uid; writeSave(); SFX.equip(); msg('장착: ' + it.name, RAR[it.rarity].col); }
      break;
    }
    case 'sell': {
      const idx = SAVE.inv.findIndex(i => i.uid === UI.sel[0]);
      if (idx >= 0) {
        const it = SAVE.inv[idx];
        let price = itemPrice(it);
        if (CH_DEF().id === 'hunter') price = Math.round(price * 1.15);
        if (SAVE.asc.hunter) price = Math.round(price * 1.05);
        SAVE.gold += price;
        SAVE.inv.splice(idx, 1);
        if (SAVE.equipped === it.uid) {
          const best = SAVE.inv.slice().sort((a, b2) => itemPower(b2) - itemPower(a))[0];
          SAVE.equipped = best ? best.uid : null;
        }
        UI.sel = [];
        writeSave(); SFX.sell();
        msg('판매 +' + price + 'G', '#ffd76a');
      }
      break;
    }
    case 'train': {
      if ((SAVE.stones || 0) >= 3) {
        SAVE.stones -= 3; SAVE.up.fuse = (SAVE.up.fuse || 0) + 1; writeSave();
        SFX.fuse(); msg('모루 단련! 대성공 확률 상승', '#ffd76a', '대성공 ' + Math.round(fuseGreatChance() * 100) + '%');
      }
      break;
    }
    case 'prevpage': UI.page = Math.max(0, UI.page - 1); break;
    case 'nextpage': UI.page++; break;
    case 'buy_hp': case 'buy_atk': case 'buy_spd': case 'buy_crit': case 'buy_magnet': {
      const key = id.slice(4);
      const u = UPGRADES.find(x => x.key === key);
      const cost = upCost(u);
      if (SAVE.gold >= cost) {
        SAVE.gold -= cost; SAVE.up[key] = (SAVE.up[key] || 0) + 1;
        if (key === 'hp') { P.maxHp = Math.round(playerStats().maxHp); P.hp = Math.min(P.maxHp, P.hp + 20); }
        writeSave(); SFX.buy();
        msg(u.name + ' Lv.' + SAVE.up[key], '#ffd76a');
      }
      break;
    }
    case 'potion': {
      if (SAVE.gold >= 40 && P.hp < P.maxHp) {
        SAVE.gold -= 40; P.hp = P.maxHp; writeSave(); SFX.buy();
        msg('체력 완전 회복!', '#8fdc6a');
      }
      break;
    }
    case 'respawn': {
      SAVE.gold = SAVE.gold; // 골드 유지
      G.state = 'play';
      buildFloor(1);
      resetPlayer(true);
      G.runStats = { kills: 0, gold: 0, damage: 0, chests: 0 };
      G.fusions = 0;
      G.tutorial = 8;
      writeSave();
      msg('마을에서 다시 시작합니다', '#ffd76a', '장비·골드 유지');
      break;
    }
    case 'abyss': {
      G.state = 'play';
      buildFloor(G.floor + 1);
      resetPlayer(true);
      writeSave();
      msg('무한 심연 B' + G.floor + 'F', '#b26bf0', '끝없이 강해지는 보스');
      break;
    }
    case 'totitle': {
      writeSave();
      G.state = 'title'; G.modal = null; UI.result = null;
      break;
    }
    case 'reset': {
      if (!UI.confirmReset) { UI.confirmReset = true; break; }
      SAVE = defaultSave(); writeSave();
      G.state = 'title'; G.modal = null;
      UI.confirmReset = false;
      msg('모험을 초기화했습니다', '#9fd0ff');
      break;
    }
    case 'atk': IN.btn.attackT = 0.14; IN.holdAtk = true; break;
    case 'dash': IN.btn.dashT = 0.14; IN.holdDash = true; break;
  }
}
function giveStarterWeapon() {
  if (SAVE.inv.length) return;
  const it = makeItem(0, { type: 'sword' });
  it.name = '낡은 한손검';
  it.atk = 0;
  SAVE.inv.push(it);
  SAVE.equipped = it.uid;
  writeSave();
}
function selectChar(id) {
  SAVE.char = id;
  writeSave();
  const c = CHAR_DEFS.find(x => x.id === id);
  if (G.state === 'select') {
    giveStarterWeapon();
    buildFloor(1);
    G.runStats = { kills: 0, gold: 0, damage: 0, chests: 0 };
    G.fusions = 0;
    resetPlayer(true);
    G.state = 'play';
    G.tutorial = 8;
    msg(c.name + ' 출발!', '#ffd76a', c.trait.name + ' · ' + c.trait.desc);
    SFX.equip();
  } else {
    // 진행 중 교체 (특성 즉시 반영)
    P.maxHp = Math.round(playerStats().maxHp);
    P.hp = Math.min(P.hp, P.maxHp);
    G.modal = null;
    msg(c.name + '로 교체', '#ffd76a', c.trait.name);
  }
}
window.addEventListener('pointerup', () => { IN.holdAtk = false; IN.holdDash = false; });

/* ═════════════ 게임 흐름 ═════════════ */
function onPlayerDeath() {
  writeSave();
}
function onGameClear() {
  writeSave();
}
function update(dt) {
  G.time += dt;
  if (G.ascBanner) { G.ascBanner.t += dt; if (G.ascBanner.t > 3.4) G.ascBanner = null; }
  if (UI.result) { UI.result.t += dt; if (UI.result.t > 2.4) UI.result = null; }
  if (G.state === 'play') {
    if (G.hitstop > 0) { G.hitstop -= dt; return; }
    if (G.modal) { updateFx(dt * 0.25); return; }
    G.tutorial = Math.max(0, G.tutorial - dt);
    if (IN.holdAtk) IN.btn.attackT = 0.1;
    updatePlayer(dt);
    updateEnemies(dt);
    updateBoss(dt);
    updateBullets(dt);
    updatePickups(dt);
    updateFx(dt);
    updateSpawner(dt);
    // 카메라 (보스전엔 보스도 화면에 담기게)
    let fx = P.x, fy = P.y;
    if (G.boss) {
      const bx = G.boss.x, by = G.boss.y;
      const bh = G.boss.size * 1.45 + 10;
      const minX = Math.min(P.x, bx) - 18, maxX = Math.max(P.x, bx) + 18;
      const minY = Math.min(P.y - 14, by - bh), maxY = Math.max(P.y + 12, by + 10);
      fx = (minX + maxX) / 2;
      fy = (minY + maxY) / 2 - 16;
    }
    const tx = clamp(fx - V.w / 2, 0, Math.max(0, G.arena.w - V.w));
    const ty = clamp(fy - V.h / 2, 0, Math.max(0, G.arena.h - V.h));
    G.cam.x = lerp(G.cam.x, tx, Math.min(1, dt * 7));
    G.cam.y = lerp(G.cam.y, ty, Math.min(1, dt * 7));
  } else if (G.state === 'dead') {
    G.deathT = (G.deathT || 0) + dt;
    updateFx(dt * 0.5);
  }
}

function draw() {
  uiHot = [];
  const W = V.w, H = V.h;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);

  if (G.state === 'title') { drawTitle(); uiHotPrev = uiHot; return; }
  if (G.state === 'select') { drawSelect(); uiHotPrev = uiHot; return; }

  // 월드
  ctx.fillStyle = '#080610';
  ctx.fillRect(0, 0, W, H);
  const camX0 = G.cam.x, camY0 = G.cam.y;
  G.cam.x -= G.shakeX; G.cam.y -= G.shakeY;
  drawFloorTiles();
  drawDecor();
  drawHazards();
  drawPickups();
  drawChests();
  drawPortal();
  // 깊이 정렬
  const list = [];
  for (const p of G.props) list.push({ y: p.y, draw: () => drawPropOne(p) });
  for (const e of G.enemies) if (!e.dead) list.push({ y: e.y, draw: () => drawEnemy(e) });
  if (G.boss) list.push({ y: G.boss.y + 2, draw: drawBoss });
  list.push({ y: P.y, draw: drawPlayerSprite });
  list.sort((a, b) => a.y - b.y);
  drawTorches();
  for (const l of list) l.draw();
  drawBullets();
  drawParticles();
  drawTexts();
  G.cam.x = camX0; G.cam.y = camY0;
  drawMotes();
  drawDarkness();
  // 화면 플래시
  if (G.flashWhite > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.5, G.flashWhite * 0.4) + ')'; ctx.fillRect(0, 0, W, H); }

  drawHUD();
  if (G.modal === 'forge') drawForge();
  else if (G.modal === 'shop') drawShop();
  else if (G.modal === 'char') drawCharPanel();
  else if (G.modal === 'pause') drawPause();
  if (G.state === 'dead') drawDeath();
  if (G.state === 'clear') drawClear();
  drawAscBanner();
  uiHotPrev = uiHot;
}

let lastT = 0;
function loop(ts) {
  if (!lastT) lastT = ts;
  let dt = (ts - lastT) / 1000;
  lastT = ts;
  dt = Math.min(0.05, Math.max(0, dt));
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

/* ═════════════ 부트 ═════════════ */
function boot() {
  resize();
  // 저장된 장비와 uid 충돌 방지
  UID = Math.max(1, SAVE.inv.reduce((m, i) => Math.max(m, i.uid || 0), 0) + 1);
  G.state = 'title';
  buildFloor(1);
  resetPlayer(true);
  G.tutorial = 0;
  requestAnimationFrame(loop);
}
window.addEventListener('load', boot);
if (document.readyState === 'complete') boot();
