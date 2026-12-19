'use strict';
/* ═══════════════════════════════════════════════════════════════
   UI · 8:8 전장 렌더 · 덱 편성 · 모루 · 투기장
   ═══════════════════════════════════════════════════════════════ */
const FONT_STACK = '"Galmuri11","DungGeunMo","NeoDunggeunmo","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const UI = { charPage: 0, forgePage: 0, charScroll: 0, charScrollMax: 0, overlayRect: null };
const TXT_ALIGNS = { left: 1, center: 1, right: 1, start: 1, end: 1 };
function txt(s, x, y, size, col, align, weight) {
  // 예전 호출부가 굵기('600' 등)를 align 자리에 넘겨 ctx.textAlign이 깨지던 문제 방지
  if (align !== undefined && !TXT_ALIGNS[align]) { weight = align; align = 'left'; }
  ctx.font = (weight || 'bold') + ' ' + size + 'px ' + FONT_STACK;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0,0,0,0.9)';
  ctx.fillText(s, Math.round(x) + 1, Math.round(y) + 1);
  ctx.fillStyle = col || '#e8e8f0';
  ctx.fillText(s, Math.round(x), Math.round(y));
}
function txtC(s, cx, y, size, col, weight) { txt(s, cx, y, size, col, 'center', weight); }
function measure(s, size, weight) {
  ctx.font = (weight || 'bold') + ' ' + size + 'px ' + FONT_STACK;
  return ctx.measureText(s).width;
}
function wrapLines(s, maxW, size) {
  ctx.font = '600 ' + size + 'px ' + FONT_STACK;
  const words = String(s).split(' ');
  const out = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; }
    else line = test;
  }
  if (line) out.push(line);
  return out;
}
function wrapText(s, x, y, maxW, size, col, lineH) {
  lineH = lineH || size + 2;
  wrapLines(s, maxW, size).forEach((line, i) => txt(line, x, y + i * lineH, size, col, 'left', '600'));
}
function fitText(s, maxW, size, weight) {
  s = String(s);
  if (maxW <= 0) return '';
  if (measure(s, size, weight) <= maxW) return s;
  let out = s;
  while (out.length > 1 && measure(out + '…', size, weight) > maxW) out = out.slice(0, -1);
  return out + '…';
}
function panel(x, y, w, h, opt) {
  opt = opt || {};
  ctx.fillStyle = opt.bg || 'rgba(12,10,20,0.94)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = opt.border || '#4a4460';
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  if (opt.inner !== false) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x + 1, y + 1, w - 2, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x + 1, y + h - 2, w - 2, 1);
  }
}
function btn(id, x, y, w, h, label, opt) {
  opt = opt || {};
  const dis = !!opt.disabled;
  const hov = IN.hover === id;
  ctx.fillStyle = dis ? 'rgba(28,24,38,0.92)' : (hov ? (opt.hotCol || '#463564') : (opt.bg || '#241d36'));
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = dis ? '#3a3448' : (opt.border || '#7c6aa8');
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  if (!dis) { ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(x + 1, y + 1, w - 2, 1); }
  if (label) {
    const size = opt.size || 7;
    txtC(label, x + w / 2, y + Math.round((h - size) / 2), size, dis ? '#615a76' : (opt.col || '#f0eaff'));
  }
  IN.hot.push({ id, x, y, w, h, data: opt.data, disabled: dis });
  return { x, y, w, h };
}
function drawCharIcon(charId, x, y, size, opt) {
  opt = opt || {};
  const c = CH_BY_ID[charId];
  if (!c) return;
  const asc = !!SAVE.asc[charId];
  const bob = opt.bob ? Math.sin(G.t * 2.5 + (opt.seed || 0)) * 0.5 : 0;
  const s = size * 0.98 / 40;
  ART.drawFighter(ctx, c, {
    x: x + size / 2, y: y + size * 0.96 + bob, s, facing: 1, t: G.t + (opt.seed || 0), anim: 'idle',
    asc, sil: !!opt.silhouette, flash: 0,
    aura: (asc && c.hidden && c.hidden.aura) || opt.aura || null,
    noShadow: !!opt.silhouette
  });
}
/* ═════════ 화면: 전장 ═════════ */
function drawFieldBg() {
  const f = LAYOUT.field;
  ctx.fillStyle = '#0b0912';
  ctx.fillRect(f.x, f.y, f.w, f.h);
  // 바닥 타일 (HD-2D 도트 톤)
  const tile = 16;
  for (let y = f.y; y < f.y + f.h; y += tile) {
    for (let x = f.x; x < f.x + f.w; x += tile) {
      const h = hash2(x, y, 7);
      const v = Math.floor(h * 4);
      ctx.globalAlpha = 0.56;
      ctx.drawImage(TILE_SET.floors[v], x, y);
      ctx.globalAlpha = 1;
    }
  }
  // 중앙 통로: 도트 디더 밴드 + 점선 중앙선
  const cx = Math.round(f.x + f.w / 2);
  for (let y = f.y + 3; y < f.y + f.h; y += 2) {
    for (let x = cx - 12; x < cx + 12; x += 2) {
      if (((x + y) >> 1) % 2 === 0) continue;
      ctx.fillStyle = 'rgba(255,236,196,' + (0.022 + (12 - Math.abs(x - cx)) * 0.0022) + ')';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = 'rgba(255,232,180,0.20)';
  for (let y = f.y + 6; y < f.y + f.h - 4; y += 6) ctx.fillRect(cx, y, 1, 2);
  // 아군/적군 진영 틴트
  const g1 = ctx.createLinearGradient(f.x, 0, f.x + f.w * 0.5, 0);
  g1.addColorStop(0, 'rgba(60,110,190,0.18)');
  g1.addColorStop(1, 'rgba(60,110,190,0)');
  ctx.fillStyle = g1; ctx.fillRect(f.x, f.y, f.w * 0.5, f.h);
  const g2 = ctx.createLinearGradient(f.x + f.w, 0, f.x + f.w * 0.5, 0);
  g2.addColorStop(0, 'rgba(190,60,60,0.18)');
  g2.addColorStop(1, 'rgba(190,60,60,0)');
  ctx.fillStyle = g2; ctx.fillRect(f.x + f.w * 0.5, f.y, f.w * 0.5, f.h);
  // 전장 외곽 비네트 (도트 캐릭터가 뜨도록)
  const vt = ctx.createLinearGradient(0, f.y, 0, f.y + 18);
  vt.addColorStop(0, 'rgba(4,3,10,0.55)'); vt.addColorStop(1, 'rgba(4,3,10,0)');
  ctx.fillStyle = vt; ctx.fillRect(f.x, f.y, f.w, 18);
  const vb = ctx.createLinearGradient(0, f.y + f.h - 20, 0, f.y + f.h);
  vb.addColorStop(0, 'rgba(4,3,10,0)'); vb.addColorStop(1, 'rgba(4,3,10,0.52)');
  ctx.fillStyle = vb; ctx.fillRect(f.x, f.y + f.h - 20, f.w, 20);
  const vl = ctx.createLinearGradient(f.x, 0, f.x + 14, 0);
  vl.addColorStop(0, 'rgba(4,3,10,0.45)'); vl.addColorStop(1, 'rgba(4,3,10,0)');
  ctx.fillStyle = vl; ctx.fillRect(f.x, f.y, 14, f.h);
  const vr = ctx.createLinearGradient(f.x + f.w, 0, f.x + f.w - 14, 0);
  vr.addColorStop(0, 'rgba(4,3,10,0.45)'); vr.addColorStop(1, 'rgba(4,3,10,0)');
  ctx.fillStyle = vr; ctx.fillRect(f.x + f.w - 14, f.y, 14, f.h);
  // 상단 테두리
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(f.x, f.y, f.w, 2);
  // 진영 깃발
  const by = f.y + 2;
  ctx.drawImage(SPR.banner, f.x + 4, by, 12, 16);
  ctx.globalAlpha = 0.6;
  ctx.drawImage(tintSprite(SPR.banner, '#3a6aa0', 1), f.x + 4, by, 12, 16);
  ctx.globalAlpha = 1;
  ctx.drawImage(tintSprite(SPR.banner, '#c03a3a', 1), f.x + f.w - 16, by, 12, 16);
  // 양쪽 화로 (필드 안쪽 벽): 도트 불꽃 + 일렁이는 횃불 빛
  for (let i = 0; i < 2; i++) {
    const bx2 = i ? f.x + f.w - 14 : f.x + 6;
    const by2 = f.y + f.h - 26;
    const fl = 0.5 + 0.5 * Math.sin(G.t * 7.9 + i * 2.1) * Math.sin(G.t * 3.3 + i * 1.3);
    const r = 24 + fl * 4;
    const gg = ctx.createRadialGradient(bx2 + 5, by2 + 4, 1, bx2 + 5, by2 + 4, r);
    gg.addColorStop(0, 'rgba(255,180,80,' + (0.22 + fl * 0.07).toFixed(3) + ')');
    gg.addColorStop(0.55, 'rgba(255,140,60,0.08)');
    gg.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = gg; ctx.fillRect(bx2 + 5 - r, by2 + 4 - r, r * 2, r * 2);
    ctx.drawImage(SPR.torch, bx2, by2 + 6, 10, 10);
    const fr = SPR.flameTorch[Math.floor((G.t * 9 + i * 2) % 3)];
    ctx.drawImage(fr, bx2 + 2, by2, 7, 9);
    // 화로 주변 불티(도트)
    for (let k = 0; k < 5; k++) {
      const a = G.t * 1.6 + k * 1.15 + i;
      const sx = Math.round(bx2 + 5 + Math.cos(a) * (7 + (k % 3) * 3));
      const sy = Math.round(by2 + 3 + Math.sin(a * 1.3) * 5 - ((G.t * 6 + k * 3) % 7));
      ctx.fillStyle = 'rgba(255,204,120,' + (0.30 + 0.25 * Math.sin(a * 2.7)).toFixed(2) + ')';
      ctx.fillRect(sx, sy, 1, 1);
    }
  }
}
function drawUnit(u) {
  if (u.dead && u.deadT > 0.7) return;
  ctx.save();
  if (u.dead) ctx.globalAlpha = Math.max(0, 1 - u.deadT / 0.7);
  const flashing = u.hitFlash > 0 ? Math.min(1, u.hitFlash / 0.15) : 0;
  const anim = u.state === 'move' ? 'walk' : 'idle';
  const atkP = u.atkAnim > 0 ? 1 - u.atkAnim / 0.24 : null;
  const hurtP = u.hurtT > 0 ? Math.min(1, u.hurtT / 0.16) : 0;
  const cast = u.castT > 0;
  if (u.side === 'ally') {
    const c = CH_BY_ID[u.charId];
    if (c) {
      const asc = !!u.asc;
      const aura = (asc && c.hidden) ? (c.hidden.aura || '#ffd76a') : null;
      ART.drawFighter(ctx, c, {
        x: u.x, y: u.y + 5, s: asc ? 0.96 : 0.88, facing: u.dir, t: u.t, anim,
        atk: atkP, cast, hurt: hurtP, flash: flashing, asc, aura
      });
    }
  } else {
    const key = u.key || 'slime';
    ART.drawEnemy(ctx, key, {
      x: u.x, y: u.y + 5, s: u.isBoss ? 1.1 : 0.92, facing: u.dir || -1, t: u.t, anim,
      atk: atkP, cast, hurt: hurtP, flash: flashing
    });
  }
  ctx.restore();
  // 상태 아이콘 (기절)
  if (u.stunT > 0 && !u.dead) {
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < 3; i++) {
      const a = G.t * 4 + i * 2.1;
      ctx.fillStyle = '#ffe27a';
      ctx.fillRect(u.x + Math.cos(a) * 8 - 1, u.y - (u.isBoss ? 54 : 40) + Math.sin(a) * 1.5, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // HP 바 · 마나 바
  const barW = u.isBoss ? 42 : (u.summon ? 12 : 15);
  const barH = u.isBoss ? 3 : 2;
  const by = u.y - (u.isBoss ? 52 : 35);
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(u.x - barW / 2 - 0.6, by - 0.6, barW + 1.2, barH + 1.2);
  const ratio = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = u.side === 'ally' ? (u.guardT > 0 ? '#8fd0ff' : '#4fcf6a') : (u.isBoss ? '#ff6a3a' : '#e8434a');
  ctx.fillRect(u.x - barW / 2, by, Math.round(barW * ratio), barH);
  if (u.side === 'ally') { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(u.x - barW / 2, by, Math.round(barW * ratio), 0.6); }
  if (u.charId && !u.dead) {
    const mw = barW, my = by + barH + 0.9;
    const mp = clamp((u.mana || 0) / (u.manaMax || 100), 0, 1);
    const full = mp >= 1;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(u.x - mw / 2, my, mw, 1.5);
    ctx.fillStyle = full ? '#ffe27a' : '#5fb7ff';
    ctx.fillRect(u.x - mw / 2, my, Math.round(mw * mp), 1.5);
    if (full) { ctx.fillStyle = 'rgba(255,240,160,0.5)'; ctx.fillRect(u.x - mw / 2 - 1, my - 0.6, mw + 2, 0.7); }
  }
  if (u.isBoss) {
    const bw2 = 42, bx = u.x - bw2 / 2, byy = by - 2.2;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx, byy, bw2, 1.6);
    ctx.fillStyle = u.color || '#ffb84a'; ctx.fillRect(bx, byy, Math.round(bw2 * clamp(1 - (u.bossCd == null ? 4 : u.bossCd) / 5.5, 0, 1)), 1.6);
  }
}
const _outlineCache = {};
function outlineOfCached(key) {
  if (!_outlineCache[key]) _outlineCache[key] = outlineOf(SPR[key]);
  return _outlineCache[key];
}
function drawProjectiles() {
  const b = G.battle; if (!b) return;
  for (const p of b.projectiles) {
    const ang = Math.atan2(p.vy, p.vx);
    const col = p.kind === 'fire' ? '#ff7a2a' : p.kind === 'ice' ? '#7fd8ff' : p.kind === 'holy' ? '#ffe27a' : p.kind === 'moon' ? '#bfe8ff' : p.kind === 'pumpkin' ? '#ff9a2a' : p.kind === 'dark' ? '#b26bf0' : p.kind === 'gun' ? '#ffe27a' : '#e8dcc0';
    // 잔상 트레일
    ctx.save(); ctx.globalAlpha = 0.5;
    const g = ctx.createLinearGradient(p.x, p.y, p.x - p.vx * 0.06, p.y - p.vy * 0.06);
    g.addColorStop(0, hexA(col, 0.9)); g.addColorStop(1, hexA(col, 0));
    ctx.strokeStyle = g; ctx.lineWidth = p.kind === 'fire' ? 4 : 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.055, p.y - p.vy * 0.055); ctx.stroke();
    ctx.restore();
    if (p.kind === 'arrow' || p.kind === 'moon') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
      ctx.strokeStyle = '#d8c8a0'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(5, 0); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(3, -1.8); ctx.lineTo(3, 1.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-8.6, -1.9); ctx.lineTo(-4.8, 0); ctx.lineTo(-8.6, 1.9); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (p.kind === 'gun') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang); ctx.fillStyle = '#fff2a0'; ctx.fillRect(-4, -0.8, 8, 1.6); ctx.restore();
    } else {
      const rr = p.kind === 'fire' ? 5.2 : p.kind === 'ice' ? 4 : 4.5;
      const gg = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, rr * 1.8);
      gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.45, hexA(col, 0.95)); gg.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = gg; ctx.fillRect(p.x - rr * 2, p.y - rr * 2, rr * 4, rr * 4);
      if (p.kind === 'ice') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * 8);
        ctx.fillStyle = '#e8f8ff'; ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.lineTo(2, 0); ctx.lineTo(0, 3.4); ctx.lineTo(-2, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'pumpkin') {
        ctx.fillStyle = '#ff9a2a'; ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2a1408'; ctx.fillRect(p.x - 1.7, p.y - 1.1, 1, 1); ctx.fillRect(p.x + 0.8, p.y - 1.1, 1, 1);
      } else {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}
function drawFx() {
  const b = G.battle; if (!b) return;
  const hash = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
  const lp2 = (a2, b2, t) => a2 + (b2 - a2) * t;
  for (const f of b.fx) {
    if (f.delay && f.t < f.delay) continue;
    const lt = f.t - (f.delay || 0);
    const k = clamp(lt / f.life, 0, 1);
    const a = 1 - k;
    if (f.kind === 'impact') {
      ctx.save(); ctx.globalAlpha = a;
      const r = (f.r || 8) * (0.5 + k * 0.95);
      ctx.strokeStyle = f.col || '#fff6e8'; ctx.lineWidth = 1.7 * a + 0.4;
      ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(f.x, f.y, Math.max(0.4, (f.r || 8) * 0.4 * a), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (f.kind === 'spark') {
      ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = f.col || '#ffd9a0';
      const n = f.n || 6, sp = f.speed || 90, seed = f.seed || 0;
      for (let i = 0; i < n; i++) {
        const ang = seed + i * (Math.PI * 2 / n) + hash(i, seed) * 0.6;
        const d0 = sp * lt * (0.6 + hash(i + 5, seed) * 0.6);
        const x = f.x + Math.cos(ang) * d0, y = f.y + Math.sin(ang) * d0 * 0.8 + 40 * lt * lt;
        ctx.fillRect(x - 0.8, y - 0.8, 1.5 + a, 1.5 + a);
      }
      ctx.restore();
    } else if (f.kind === 'slash') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang || 0);
      const rr = f.r || 15;
      ctx.globalAlpha = a;
      ctx.strokeStyle = f.col || '#ffffff'; ctx.lineWidth = 3.6 * a + 0.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-rr * 0.25, 0, rr, -0.95 + k * 0.5, 0.95 + k * 0.5); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2 * a + 0.3;
      ctx.beginPath(); ctx.arc(-rr * 0.25, 0, rr, -0.8 + k * 0.5, 0.8 + k * 0.5); ctx.stroke();
      ctx.restore();
    } else if (f.kind === 'ring') {
      const r = lp2(f.r0 || 4, f.r1 || 40, 1 - (1 - k) * (1 - k));
      ctx.save(); ctx.globalAlpha = a * 0.95;
      ctx.strokeStyle = f.col || '#ffffff'; ctx.lineWidth = (f.w || 2) * (0.4 + a * 0.8);
      ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = a * 0.22; ctx.fillStyle = f.col || '#ffffff';
      ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (f.kind === 'boom') {
      const r = (f.r || 24) * (0.35 + k * 0.85);
      const col = f.col || '#ff7a2a';
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      const g = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, hexA(col, 0.9)); g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g; ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
      ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 1.6 * a + 0.4;
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.9, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (f.kind === 'burst') {
      const r = (f.r || 18) * (0.4 + k);
      ctx.save(); ctx.globalAlpha = a;
      ctx.strokeStyle = f.col || '#ffffff'; ctx.lineWidth = 2 * a + 0.5; ctx.lineCap = 'round';
      const seed = f.seed || 0;
      for (let i = 0; i < 8; i++) {
        const ang = seed + i * Math.PI / 4;
        const r0 = r * (0.3 + hash(i, seed) * 0.25), r1 = r * (0.75 + hash(i + 3, seed) * 0.4);
        ctx.beginPath(); ctx.moveTo(f.x + Math.cos(ang) * r0, f.y + Math.sin(ang) * r0); ctx.lineTo(f.x + Math.cos(ang) * r1, f.y + Math.sin(ang) * r1); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = a * 0.9;
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.22 * a + 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (f.kind === 'beam' || f.kind === 'pillar') {
      const h = f.h || 88, w = f.w || 12;
      const fade = k < 0.15 ? k / 0.15 : a;
      const ww = w * (1 - k * 0.55);
      ctx.save();
      ctx.globalAlpha = clamp(fade, 0, 1);
      const g = ctx.createLinearGradient(f.x - ww, 0, f.x + ww, 0);
      g.addColorStop(0, hexA(f.col || '#ffe27a', 0)); g.addColorStop(0.35, hexA(f.col || '#ffe27a', 0.75)); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(0.65, hexA(f.col || '#ffe27a', 0.75)); g.addColorStop(1, hexA(f.col || '#ffe27a', 0));
      ctx.fillStyle = g;
      ctx.fillRect(f.x - ww, f.y - h, ww * 2, h);
      ctx.globalAlpha = clamp(fade, 0, 1) * 0.5;
      ctx.fillStyle = hexA(f.col || '#ffe27a', 0.7);
      ctx.beginPath(); ctx.ellipse(f.x, f.y, ww * 1.5, ww * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (f.kind === 'bigSlash') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang || 0);
      const len = f.len || 120, th = (f.thick || 1) * 15;
      const grow = Math.min(1, k / 0.3);
      const fade = k < 0.3 ? 1 : Math.max(0, 1 - (k - 0.3) / 0.7);
      ctx.globalAlpha = fade;
      ctx.strokeStyle = hexA(f.col || '#ffffff', 0.32); ctx.lineWidth = th * 1.55; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-len * 0.2, f.curve || 0, len, -0.62 * grow, 0.62 * grow); ctx.stroke();
      ctx.strokeStyle = f.col || '#ffffff'; ctx.lineWidth = th;
      ctx.beginPath(); ctx.arc(-len * 0.2, f.curve || 0, len, -0.58 * grow, 0.58 * grow); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2, th * 0.3);
      ctx.beginPath(); ctx.arc(-len * 0.2, f.curve || 0, len, -0.5 * grow, 0.5 * grow); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 6; i++) {
        const aa2 = -0.5 + i * 0.2;
        const rr = len * (0.8 + hash(i, len) * 0.2);
        ctx.globalAlpha = fade * 0.7;
        ctx.fillRect(-len * 0.2 + Math.cos(aa2) * rr - 1, (f.curve || 0) + Math.sin(aa2) * rr - 1, 2.2, 2.2);
      }
      ctx.restore();
    } else if (f.kind === 'falling') {
      const p = clamp(lt / (f.life * 0.62), 0, 1);
      const startX = f.x - 44, startY = f.y - 140;
      const pe = p * p;
      const cx = lp2(startX, f.x, pe), cy = lp2(startY, f.y, pe);
      const col = f.col || '#ff7a2a';
      ctx.save();
      if (p < 1) {
        ctx.strokeStyle = hexA(col, 0.5); ctx.lineWidth = f.shape === 'pumpkin' ? 7 : 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - 14, cy - 30); ctx.lineTo(cx, cy); ctx.stroke();
        if (f.shape === 'meteor') {
          const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, (f.r || 12) * 1.8);
          g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, hexA(col, 0.95)); g.addColorStop(1, hexA(col, 0));
          ctx.fillStyle = g; ctx.fillRect(cx - 26, cy - 26, 52, 52);
          ctx.fillStyle = '#4a2a1a'; ctx.beginPath(); ctx.arc(cx, cy, (f.r || 12) * 0.55, 0, Math.PI * 2); ctx.fill();
        } else if (f.shape === 'pumpkin') {
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, f.r || 11, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#b06a12'; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.ellipse(cx, cy, (f.r || 11) * 0.5, f.r || 11, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#2a1408'; ctx.fillRect(cx - 4, cy - 2, 2.4, 2.4); ctx.fillRect(cx + 2, cy - 2, 2.4, 2.4);
          ctx.fillStyle = '#4e7a2a'; ctx.fillRect(cx - 1, cy - (f.r || 11) - 4, 2, 5);
        } else {
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(f.y - startY, f.x - startX));
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -3.2); ctx.lineTo(-3, 0); ctx.lineTo(-6, 3.2); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = hexA(col, 0.7); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-22, 0); ctx.stroke();
          ctx.restore();
        }
      } else {
        ctx.globalAlpha = a * 0.85; ctx.fillStyle = hexA(col, 0.65);
        ctx.beginPath(); ctx.ellipse(f.x, f.y, 10 * a + 3, 4 * a + 1.5, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (f.kind === 'vortex' || f.kind === 'necro') {
      const r = f.r || 56;
      const dark = f.kind === 'vortex';
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 5) * a;
      ctx.translate(f.x, f.y);
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
      g.addColorStop(0, hexA(f.col2 || '#e0b0ff', 0.5)); g.addColorStop(0.55, hexA(f.col || '#b26bf0', 0.38)); g.addColorStop(1, 'rgba(10,4,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.9, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 5; i++) {
        const s0 = k * 5 + i * 1.25;
        ctx.strokeStyle = hexA(i % 2 ? (f.col2 || '#e0b0ff') : (f.col || '#b26bf0'), 0.85);
        ctx.lineWidth = 3.4 * (1 - k * 0.4); ctx.lineCap = 'round';
        ctx.beginPath();
        for (let j = 0; j <= 10; j++) {
          const jj = j / 10;
          const rr = r * (0.15 + jj * 0.85);
          const ang = s0 + jj * (dark ? 2.6 : 2.2);
          const px2 = Math.cos(ang) * rr, py2 = Math.sin(ang) * rr * 0.55 - (dark ? 0 : jj * 10);
          if (j === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
        }
        ctx.stroke();
      }
      ctx.globalAlpha *= 0.6; ctx.fillStyle = hexA(f.col2 || '#e0b0ff', 0.5);
      ctx.fillRect(-3, -r * 0.9, 6, r * 0.9);
      if (!dark) {
        for (let i = 0; i < 4; i++) {
          const bx = (i - 1.5) * 20, by = -8 - k * 24 - (i % 2) * 8;
          ctx.globalAlpha = Math.min(1, k * 5) * a;
          ctx.fillStyle = '#e8f0d8'; ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#1a2a1a'; ctx.fillRect(bx - 2.4, by - 1.4, 1.7, 2); ctx.fillRect(bx + 0.8, by - 1.4, 1.7, 2);
        }
      }
      ctx.restore();
    } else if (f.kind === 'frostStorm') {
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 5) * a; ctx.translate(f.x, f.y);
      const r = f.r || 60, col = f.col || '#9fe8ff';
      const g = ctx.createRadialGradient(0, -10, 2, 0, -10, r);
      g.addColorStop(0, 'rgba(255,255,255,0.6)'); g.addColorStop(0.5, hexA(col, 0.4)); g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -8, r, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 26; i++) {
        const ang = k * 6 + i * 0.9 + hash(i, 5) * 2;
        const rr = r * (0.15 + hash(i, 9) * 0.85) * (0.6 + k * 0.4);
        const sx = Math.cos(ang) * rr, sy = Math.sin(ang) * rr * 0.6 - 10 * Math.sin(k * Math.PI);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang + k * 3);
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : hexA(col, 0.9);
        ctx.fillRect(-3.4, -0.8, 6.8, 1.6); ctx.fillRect(-0.8, -3.4, 1.6, 6.8);
        ctx.restore();
      }
      ctx.restore();
    } else if (f.kind === 'dome') {
      const r = (f.r || 60) * (0.55 + 0.45 * (1 - (1 - k) * (1 - k)));
      const col = f.col || '#ffe27a';
      ctx.save(); ctx.globalAlpha = a * 0.85;
      const g = ctx.createRadialGradient(f.x, f.y - 6, r * 0.3, f.x, f.y - 6, r);
      g.addColorStop(0, hexA(col, 0.05)); g.addColorStop(0.8, hexA(col, 0.24)); g.addColorStop(1, hexA(col, 0.02));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(f.x, f.y - 6, r, r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2.2 * a + 0.4;
      ctx.beginPath(); ctx.ellipse(f.x, f.y - 6, r, r * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (f.kind === 'notes') {
      ctx.save();
      for (let i = 0; i < 8; i++) {
        const bx = f.x + (i - 3.5) * 9 * (1 + k * 0.3), by = f.y - k * 26 - (i % 3) * 6 + Math.sin(i + k * 6) * 2;
        ctx.globalAlpha = a;
        if (f.stars) {
          ctx.fillStyle = f.col || '#ffe27a';
          ctx.beginPath(); ctx.arc(bx, by, 2.6 * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(bx - 0.6, by - 5, 1.2, 5);
        } else {
          ctx.fillStyle = f.col || '#ffd76a';
          ctx.beginPath(); ctx.ellipse(bx, by, 2.2, 1.6, -0.4, 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(bx + 1.4, by - 5.5, 1, 5.5);
        }
      }
      ctx.restore();
    } else if (f.kind === 'petals') {
      ctx.save(); ctx.translate(f.x, f.y);
      for (let i = 0; i < 30; i++) {
        const ang = k * 5.5 + i * 0.55 + hash(i, 3) * 1.5;
        const rr = (f.r || 60) * (0.2 + hash(i, 8) * 0.9) * (0.5 + k * 0.6);
        const px2 = Math.cos(ang) * rr, py2 = Math.sin(ang) * rr * 0.62 - k * 14;
        ctx.save(); ctx.translate(px2, py2); ctx.rotate(ang + k * 4);
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = i % 2 ? (f.col || '#ff9ac0') : (f.col2 || '#ffe0ec');
        ctx.beginPath(); ctx.ellipse(0, 0, 3.4, 1.7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (f.kind === 'quake') {
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 6) * a;
      const r = f.r || 60;
      for (let i = 0; i < 9; i++) {
        const sx = f.x + (hash(i, 2) - 0.5) * r * 1.7;
        const sy = f.y + (hash(i, 6) - 0.5) * r * 0.5;
        const hh = (34 + hash(i, 4) * 34) * Math.min(1, k * 3) * a;
        const ww = 7 + hash(i, 7) * 5;
        ctx.fillStyle = i % 2 ? '#8a7a5a' : '#a8986a';
        ctx.beginPath(); ctx.moveTo(sx - ww, sy); ctx.lineTo(sx - ww * 0.3, sy - hh); ctx.lineTo(sx + ww * 0.35, sy - hh * 0.86); ctx.lineTo(sx + ww, sy); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#3a2e1e'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = hexA(f.col || '#ffd35a', 0.7);
        ctx.beginPath(); ctx.moveTo(sx - ww * 0.2, sy - hh * 0.5); ctx.lineTo(sx, sy - hh); ctx.lineTo(sx + ww * 0.25, sy - hh * 0.5); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    } else if (f.kind === 'bolt') {
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 8) * a;
      const topY = f.y - 130;
      const drawBolt = (lw, colr) => {
        ctx.strokeStyle = colr; ctx.lineWidth = lw; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(f.x + 18, topY);
        for (let i = 1; i <= 6; i++) {
          const lx = f.x + (i % 2 ? 1 : -1) * (6 + hash(i, f.x) * 8) * (1 - i / 8);
          ctx.lineTo(lx, lp2(topY, f.y, i / 6));
        }
        ctx.stroke();
      };
      drawBolt(7, hexA(f.col || '#8ff7ff', 0.45));
      drawBolt(3.2, f.col || '#8ff7ff');
      drawBolt(1.3, '#ffffff');
      ctx.restore();
    } else if (f.kind === 'moon') {
      const r = f.r || 22;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(f.x + k * 8, f.y - k * 10);
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.9);
      g.addColorStop(0, 'rgba(220,240,255,0.6)'); g.addColorStop(1, 'rgba(160,210,255,0)');
      ctx.fillStyle = g; ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
      ctx.fillStyle = f.col || '#bfe8ff';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0.7, Math.PI * 2 - 0.7, false);
      ctx.arc(8, 0, r * 0.86, Math.PI * 2 - 1.05, 1.05, true);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (f.kind === 'dragonBreath') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang || 0);
      const len = f.len || 140, small = !!f.small;
      const grow = Math.min(1, k / 0.3);
      const fade = k < 0.3 ? 1 : Math.max(0, 1 - (k - 0.3) / 0.7);
      const col = f.col || '#ff9a3a';
      ctx.globalAlpha = fade;
      const hh = small ? 8 : 22;
      const g = ctx.createLinearGradient(0, 0, len * grow, 0);
      g.addColorStop(0, hexA(col, 0.85)); g.addColorStop(0.6, hexA('#ffe27a', 0.75)); g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, -hh * 0.35); ctx.quadraticCurveTo(len * 0.5 * grow, -hh * 1.5, len * grow, 0); ctx.quadraticCurveTo(len * 0.5 * grow, hh * 1.5, 0, hh * 0.35); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,250,220,0.85)';
      ctx.beginPath(); ctx.moveTo(0, -hh * 0.14); ctx.quadraticCurveTo(len * 0.4 * grow, -hh * 0.6, len * 0.75 * grow, 0); ctx.quadraticCurveTo(len * 0.4 * grow, hh * 0.6, 0, hh * 0.14); ctx.closePath(); ctx.fill();
      if (!small) {
        ctx.fillStyle = col; ctx.strokeStyle = '#3a1a0a'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-4, -hh * 0.7); ctx.lineTo(10, -hh * 1.25); ctx.lineTo(14, -hh * 0.6); ctx.lineTo(28, -hh * 0.5);
        ctx.lineTo(30, hh * 0.05); ctx.lineTo(16, hh * 0.22); ctx.lineTo(12, hh * 0.7); ctx.lineTo(-4, hh * 0.6); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.ellipse(13, -hh * 0.25, 3.2, 2.2, -0.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(14, -hh * 0.3, 1, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffe6b0'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(4, -hh * 1.0); ctx.lineTo(-6, -hh * 1.75); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(10, -hh * 1.2); ctx.lineTo(4, -hh * 1.9); ctx.stroke();
        for (let i = 0; i < 12; i++) {
          const t2 = hash(i, 4) * len * grow, ox = 16 + t2, oy = (hash(i, 9) - 0.5) * hh * 1.9 * (0.3 + t2 / len);
          ctx.fillStyle = i % 2 ? '#ffe27a' : col;
          ctx.globalAlpha = fade * 0.8;
          ctx.fillRect(ox, oy, 2.4 + hash(i, 2) * 2, 2.4 + hash(i, 6) * 2);
        }
      }
      ctx.restore();
    } else if (f.kind === 'tidal') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang || 0);
      const len = f.len || 150;
      const fade = 1 - Math.max(0, (k - 0.7) / 0.3);
      const wx = len * (k - 0.1);
      const col = f.col || '#5fd0ff';
      ctx.globalAlpha = fade;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i === 0 ? hexA(col, 0.55) : i === 1 ? hexA(col, 0.4) : 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        const base = wx - i * 22;
        ctx.moveTo(base - 54, 26); ctx.quadraticCurveTo(base - 24, 26, base - 8 + i * 4, -10 + i * 6);
        ctx.quadraticCurveTo(base + 16, -34 + i * 8, base + 34, -8 + i * 4);
        ctx.quadraticCurveTo(base + 46, 12, base + 66, 26); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 12; i++) { const ox = wx - 30 + hash(i, 7) * 80, oy = -20 + hash(i, 3) * 38 - k * 8; ctx.beginPath(); ctx.arc(ox, oy, 1.6 + hash(i, 5) * 1.6, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    } else if (f.kind === 'cloneDash') {
      const cdef = CH_BY_ID[f.charId] || CH_BY_ID.shadowNinja;
      const dir = f.dir || 1;
      const p = clamp(lt / f.life, 0, 1);
      const sx = f.x - dir * (26 - p * 26);
      ctx.save(); ctx.globalAlpha = (1 - p * 0.6) * 0.92;
      ctx.strokeStyle = hexA(f.col || '#c8b8ff', 0.8); ctx.lineWidth = 3 * (1 - p * 0.6); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx - dir * 10, f.y - 6); ctx.lineTo(sx + dir * 22, f.y - 20); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(sx - dir * 6, f.y - 8); ctx.lineTo(sx + dir * 18, f.y - 20); ctx.stroke();
      ART.drawFighter(ctx, cdef, { x: sx, y: f.y + 4, s: 1.0, facing: dir, t: lt * 6, anim: 'idle', atk: 0.45, sil: true, noShadow: true });
      ctx.restore();
    } else if (f.kind === 'hands') {
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 5) * a;
      const r = f.r || 60, col = f.col || '#ff4a5a';
      for (let i = 0; i < 5; i++) {
        const hx = f.x + (hash(i, 2) - 0.5) * r * 1.5;
        const hh = (30 + hash(i, 5) * 26) * Math.min(1, k * 2.5);
        ctx.strokeStyle = '#3a0812'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(hx, f.y + 4); ctx.quadraticCurveTo(hx - 8 + i * 3, f.y - hh * 0.6, hx + (i % 2 ? 10 : -10), f.y - hh); ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = 3.6;
        ctx.beginPath(); ctx.moveTo(hx, f.y + 4); ctx.quadraticCurveTo(hx - 8 + i * 3, f.y - hh * 0.6, hx + (i % 2 ? 10 : -10), f.y - hh); ctx.stroke();
        ctx.strokeStyle = '#ffd0d0'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(hx + (i % 2 ? 10 : -10), f.y - hh); ctx.lineTo(hx + (i % 2 ? 16 : -16), f.y - hh - 7); ctx.stroke();
      }
      ctx.restore();
    } else if (f.kind === 'gatling') {
      ctx.save();
      const p = clamp(lt / f.life, 0, 1);
      ctx.globalAlpha = a;
      for (let i = 0; i < 4; i++) {
        const off = (i - 1.5) * 4;
        const ex = lp2(f.x, f.tx, Math.min(1, p * 1.6)), ey = lp2(f.y, f.ty, Math.min(1, p * 1.6)) + off * 0.4;
        ctx.strokeStyle = hexA('#fff2a0', 0.9); ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(lp2(f.x, ex, 0.5), lp2(f.y, ey, 0.5)); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,230,140,0.9)'; ctx.beginPath(); ctx.arc(f.x, f.y, 5 * a + 1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (f.kind === 'bloodMoon') {
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 5) * a;
      const r = f.r || 64, col = f.col || '#ff3a5a';
      const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, r * 1.3);
      g.addColorStop(0, 'rgba(255,90,110,0.55)'); g.addColorStop(0.5, 'rgba(180,20,50,0.3)'); g.addColorStop(1, 'rgba(120,0,30,0)');
      ctx.fillStyle = g; ctx.fillRect(f.x - r * 1.4, f.y - r * 1.4, r * 2.8, r * 2.8);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(f.x, f.y - 10, r * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8a9a'; ctx.beginPath(); ctx.arc(f.x - r * 0.14, f.y - 22, r * 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a0810';
      for (let i = 0; i < 10; i++) {
        const ang = i * 0.63 + k * 5;
        const rr = r * (0.3 + hash(i, 4) * 0.8);
        const bx = f.x + Math.cos(ang) * rr, by = f.y + Math.sin(ang) * rr * 0.55 - k * 12;
        const fl = Math.sin(k * 30 + i) * 2.4;
        ctx.beginPath(); ctx.moveTo(bx - 5, by - fl); ctx.lineTo(bx, by); ctx.lineTo(bx + 5, by - fl); ctx.lineTo(bx + 2, by + 2); ctx.lineTo(bx - 2, by + 2); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    } else if (f.kind === 'darkWings') {
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 6) * a;
      ctx.translate(f.x, f.y);
      const sp = 0.5 + k * 0.9;
      for (const sgn of [-1, 1]) {
        ctx.save(); ctx.scale(sgn * sp, sp);
        ctx.fillStyle = hexA(f.col || '#b26bf0', 0.75); ctx.strokeStyle = '#1a1024'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(10, -22, 34, -30); ctx.lineTo(28, -16); ctx.lineTo(38, -12);
        ctx.quadraticCurveTo(22, -6, 26, 4); ctx.quadraticCurveTo(12, 2, 0, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } else if (f.kind === 'overload') {
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 5) * a;
      for (let i = 0; i < 3; i++) {
        const ang = k * (i % 2 ? -4 : 4) + i * 2;
        ctx.save(); ctx.translate(f.x + (i - 1) * 16, f.y - 10 - k * 8 + (i % 2) * 10); ctx.rotate(ang);
        ctx.strokeStyle = f.col || '#8ff7ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 7 - i, 0, Math.PI * 2); ctx.stroke();
        for (let j = 0; j < 6; j++) { const aa = j * Math.PI / 3; ctx.beginPath(); ctx.moveTo(Math.cos(aa) * (7 - i), Math.sin(aa) * (7 - i)); ctx.lineTo(Math.cos(aa) * (10 - i), Math.sin(aa) * (10 - i)); ctx.stroke(); }
        ctx.restore();
      }
      ctx.restore();
    } else if (f.kind === 'sandstorm') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.globalAlpha = Math.min(1, k * 4) * a;
      const r = f.r || 60, col = f.col || '#ffd98a';
      for (let i = 0; i < 26; i++) {
        const ang = k * 7 + i * 0.5 + hash(i, 2) * 2;
        const rr = r * (0.2 + hash(i, 8) * 0.85);
        ctx.strokeStyle = i % 2 ? hexA(col, 0.8) : 'rgba(255,246,220,0.7)';
        ctx.lineWidth = 1.2 + hash(i, 4) * 1.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(Math.cos(ang) * rr * 0.5, Math.sin(ang) * rr * 0.32, rr * 0.42, ang, ang + 1.1); ctx.stroke();
      }
      ctx.restore();
    } else if (f.kind === 'foxfire') {
      ctx.save();
      const p = clamp(lt / f.life, 0, 1), col = f.col || '#ffb86a';
      for (let i = 0; i < 5; i++) {
        const q = clamp(p * 1.25 - i * 0.05, 0, 1);
        const sx = lp2(f.x, f.tx || f.x, q * q), sy = lp2(f.y, f.ty || f.y, q * q) - Math.sin(q * Math.PI) * (f.r || 40) * 0.45;
        const ang = i * 1.25;
        const ox = sx + Math.cos(ang) * 12 * Math.sin(q * Math.PI), oy = sy + Math.sin(ang) * 8 * Math.sin(q * Math.PI);
        ctx.save(); ctx.globalAlpha = (1 - p * 0.3);
        const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, 11);
        g.addColorStop(0, '#fff3e0'); g.addColorStop(0.45, hexA(col, 0.9)); g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g; ctx.fillRect(ox - 12, oy - 12, 24, 24);
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ox, oy, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (f.kind === 'heal' || f.kind === 'holy') {
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = f.kind === 'heal' ? '#7cf07c' : (f.col || '#ffe9a0');
      for (let i = 0; i < 6; i++) {
        const xx = f.x - 8 + i * 3.2, yy = f.y - k * 16 - (i % 3) * 3;
        ctx.fillRect(xx, yy, 1.6, 1.6);
        if (i % 2 === 0) ctx.fillRect(xx - 1.2, yy + 1.2, 4, 1.2);
      }
      ctx.restore();
    } else if (f.kind === 'ice') {
      ctx.save(); ctx.globalAlpha = a;
      ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(f.x, f.y, 4 + k * 10, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#e0f6ff';
      for (let i = 0; i < 4; i++) { const aa = i * Math.PI / 2 + k * 2; ctx.fillRect(f.x + Math.cos(aa) * (5 + k * 7) - 1, f.y + Math.sin(aa) * (4 + k * 5) - 1, 2, 2); }
      ctx.restore();
    } else if (f.kind === 'die') {
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = f.col || '#ffb0a0';
      for (let i = 0; i < 8; i++) {
        const ang = i / 8 * Math.PI * 2;
        ctx.fillRect(f.x + Math.cos(ang) * k * 16, f.y + Math.sin(ang) * k * 12 - k * 8, 2.2, 2.2);
      }
      ctx.restore();
    } else if (f.kind === 'ult') {
      const r = 10 + k * 46;
      ctx.save(); ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = f.col || '#ffe27a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 6, r, r * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }
}
function drawTexts() {
  const b = G.battle; if (!b) return;
  for (const t of b.texts) {
    const a = Math.min(1, (t.life - t.t) * 3);
    ctx.globalAlpha = Math.max(0, a);
    if (typeof t.val === 'string' && isNaN(parseInt(t.val))) {
      const isName = t.val.indexOf('「') === 0;
      txtC(t.val, t.x, t.y, isName ? 6.4 : 6, t.col);
    } else {
      drawBmp(ctx, t.val, t.x, t.y, t.sc || 1, t.col, '#0b0810');
    }
    ctx.globalAlpha = 1;
  }
}
function drawDrops() {
  for (const d of G.drops) {
    if (d.done) continue;
    const k = Math.min(1, d.t / 0.85);
    const e = k * k;
    const x = lerp(d.x, d.tx, e), y = lerp(d.y, d.ty, e) - Math.sin(k * Math.PI) * 14;
    if (d.kind === 'gold') {
      ctx.drawImage(SPR.coin, x - 4, y - 4, 8, 8);
    } else {
      const col = RAR[d.item.rarity].col;
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, 9);
      g.addColorStop(0, hexA(col, 0.9)); g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 9, y - 9, 18, 18);
      ctx.drawImage(getWeaponSpriteO(d.item.type, d.item.rarity, d.item.awaken), x - 7, y - 8, 14, 14);
    }
  }
}

/* ═════════ HUD ═════════ */
function drawHUD() {
  const W = V.w;
  const hudH = LAYOUT.hud;
  panel(0, 0, W, hudH, { bg: 'rgba(10,8,16,0.95)', border: '#2e2842', inner: false });
  // 스테이지
  const info = G.mode === 'arena' ? null : stageInfo(G.stage);
  txt('S' + G.stage, 6, 4, 11, '#ffd76a');
  txt('최고 ' + SAVE.best, 6, 17, 5.5, '#9a90b8', 'left', '600');
  // 진행 바 (스테이지 진행감: 현재 웨이브 처치 비율)
  if (G.battle && G.battle.info) {
    const alive = G.battle.units.filter(u => u.side === 'enemy' && !u.dead).length;
    const total = G.battle.units.filter(u => u.side === 'enemy').length || 1;
    const k = 1 - alive / total;
    const bw = Math.min(58, W * 0.3);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(6, 26, bw, 3);
    ctx.fillStyle = G.battle.info.isBoss ? '#ff7a3a' : '#5fd36a';
    ctx.fillRect(6, 26, Math.round(bw * k), 3);
    if (G.battle.info.isBoss) txt('BOSS', 6 + bw + 3, 24, 5, '#ff9a5a');
  }
  // 골드
  const goldStr = SAVE.gold.toLocaleString();
  ctx.drawImage(SPR.coin, W - measure(goldStr, 8) - 14, 4, 8, 8);
  txt(goldStr, W - 5, 4, 8, '#ffd76a', 'right');
  // 시너지 표시
  const syn = (G.battle && G.battle.syn) ? G.battle.syn : synergyBonus(SAVE.team);
  let sx = W - 5;
  const active = [];
  const counts = teamTags(SAVE.team);
  for (const tag in counts) {
    const def = TAGS[tag];
    if (!def) continue;
    const n = counts[tag];
    if (n >= def.tiers[0]) active.push({ tag, n, tier: (def.tiers[1] && n >= def.tiers[1]) ? 2 : 1 });
  }
  const shown = active.slice(0, 4);
  for (let i = shown.length - 1; i >= 0; i--) {
    const a = shown[i];
    const label = a.tag + a.n;
    const w = measure(label, 5.5) + 5;
    sx -= w;
    ctx.fillStyle = hexA(TAGS[a.tag].col, a.tier === 2 ? 0.32 : 0.16);
    ctx.fillRect(sx, 19, w, 9);
    ctx.strokeStyle = hexA(TAGS[a.tag].col, 0.85); ctx.lineWidth = 0.6;
    ctx.strokeRect(sx + 0.3, 19.3, w - 0.6, 8.4);
    txtC(label, sx + w / 2, 21, 5.5, TAGS[a.tag].col);
    sx -= 2;
  }
  // 보스 체력바
  const bossU = G.battle ? G.battle.units.find(u => u.isBoss && !u.dead) : null;
  if (bossU) {
    const bw = Math.min(W - 40, 170), bx = (W - bw) / 2, by = LAYOUT.hud - 9;
    ctx.fillStyle = 'rgba(6,4,10,0.94)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
    ctx.fillStyle = '#2a0d10'; ctx.fillRect(bx, by, bw, 5);
    const k = clamp(bossU.hp / bossU.maxHp, 0, 1);
    ctx.fillStyle = '#ff6a3a'; ctx.fillRect(bx, by, Math.round(bw * k), 5);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(bx, by, Math.round(bw * k), 1.2);
    txtC(bossU.name + ' ' + Math.ceil(bossU.hp) + '/' + bossU.maxHp, W / 2, by + 6, 4.6, '#ffd0c0', '600');
  }
  // 모드 표시
  if (G.mode === 'arena') {
    txtC('투기장 · ' + (G.battle ? G.battle.vsName : ''), W / 2, 4, 7, '#b26bf0');
    txtC(RANKS[Math.min(RANKS.length - 1, Math.floor(SAVE.rank / 100))] + ' ' + SAVE.rank + '점', W / 2, 14, 5.5, '#d8c8f0', '600');
  } else {
    txtC(info.name, W / 2, 3, G.battle && G.battle.info && G.battle.info.isBoss ? 8 : 7, G.battle && G.battle.info && G.battle.info.isBoss ? '#ff9a5a' : '#e8e0f4');
    if (!bossU) txtC('자동 전투 ' + (G.auto ? 'ON' : 'OFF'), W / 2, 15, 5.5, G.auto ? '#8fdc6a' : '#8a80a8', '600');
  }
}

/* ═════════ 덱(벤치) 패널 ═════════ */
function gradeBadge(x, y, charId, size) {
  const g = gradeOf(charId);
  if (g == null) return;
  const G0 = GRADES[g];
  const h = (size || 9) * 0.85;
  const w = h + Math.max(0, G0.l.length - 1) * h * 0.55;
  ctx.fillStyle = 'rgba(8,6,14,0.9)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = G0.col;
  ctx.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const fs = G0.l.length > 2 ? h * 0.52 : h * 0.66;
  txtC(G0.l, x + w / 2, y + (h - fs) / 2, fs, '#0d0a16');
}
function gradeBadgeW(charId, size) {
  const g = gradeOf(charId);
  if (g == null) return 0;
  const h = (size || 9) * 0.85;
  return h + Math.max(0, GRADES[g].l.length - 1) * h * 0.55;
}
function drawBench() {
  const b = LAYOUT.bench;
  panel(b.x, b.y, b.w, b.h, { bg: 'rgba(10,8,16,0.96)', border: '#2e2842', inner: false });
  const headH = 14;
  if (LAYOUT.portrait) {
    txt(fitText('덱 ' + SAVE.team.length + '/8' + ((SAVE.tickets || 0) ? ' · 권' + SAVE.tickets : ''), b.w - 122, 6), b.x + 5, b.y + 4, 6, '#e8e0f4');
    const bw = 26, bh = 10;
    let x = b.x + b.w - 5 - bw * 4 - 6;
    btn('roster', x, b.y + 2, bw, bh, '로스터', { size: 5 });
    x += bw + 2;
    btn('forge', x, b.y + 2, bw, bh, '합성', { size: 5 });
    x += bw + 2;
    btn('arena', x, b.y + 2, bw, bh, '투기장', { size: 5 });
    x += bw + 2;
    btn('speed', x, b.y + 2, 20, bh, 'x' + G.speed, { size: 6, bg: '#2a2240' });
  } else {
    txt(fitText('덱 ' + SAVE.team.length + '/8 · 정수 ' + (SAVE.essence || 0) + ' · 권 ' + (SAVE.tickets || 0), b.w - 10, 5.5), b.x + 5, b.y + 4, 5.5, '#e8e0f4');
    const halfW = (b.w - 12) / 2;
    btn('roster', b.x + 4, b.y + b.h - 39, halfW, 11, '로스터/영입', { size: 5 });
    btn('forge', b.x + 8 + halfW, b.y + b.h - 39, halfW, 11, '합성', { size: 5 });
    btn('arena', b.x + 4, b.y + b.h - 26, halfW, 11, '투기장', { size: 5 });
    btn('speed', b.x + 8 + halfW, b.y + b.h - 26, halfW, 11, 'x' + G.speed, { size: 5.5, bg: '#2a2240' });
  }
  const cols = LAYOUT.portrait ? 4 : 2;
  const rows = LAYOUT.portrait ? 2 : 4;
  const gx = b.x + 4, gy = b.y + headH + 1;
  const cw = (b.w - 8) / cols;
  const ch = (b.h - headH - (LAYOUT.portrait ? 4 : 42)) / rows;
  const slots = [];
  for (let i = 0; i < 8; i++) slots.push(SAVE.team[i] || null);
  for (let i = 0; i < 8; i++) {
    const cx = gx + (i % cols) * cw, cy = gy + Math.floor(i / cols) * ch;
    const id = slots[i];
    const asc = id && SAVE.asc[id];
    ctx.fillStyle = id ? 'rgba(46,38,70,0.95)' : 'rgba(18,15,26,0.85)';
    ctx.fillRect(cx + 0.5, cy + 0.5, cw - 2, ch - 2);
    ctx.strokeStyle = id ? (asc ? '#ffe27a' : '#8c7ab8') : '#2a2438';
    ctx.lineWidth = id ? 1 : 0.6;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 2, ch - 2);
    const sz = Math.min(ch - 5, cw - 10);
    if (id) {
      const it = equippedItem(id);
      drawCharIcon(id, cx + cw / 2 - sz / 2 - (it ? 2 : 0), cy + 1, sz, { bob: true, seed: i });
      gradeBadge(cx + cw - 2 - gradeBadgeW(id, 8), cy + 1.5, id, 8);
      if (it) drawBossWeaponBadge(it, cx + cw - 9, cy + 1);
      if (asc) txt('★', cx + cw - 7, cy + ch - 9, 5, '#ffe27a');
      IN.hot.push({ id: 'charSlot', x: cx, y: cy, w: cw - 2, h: ch - 2, data: id });
    } else {
      txtC('+', cx + cw / 2, cy + ch / 2 - 5, 9, '#3f3654');
      IN.hot.push({ id: 'roster', x: cx, y: cy, w: cw - 2, h: ch - 2 });
    }
  }
}

/* ═════════ 로스터 (30종) ═════════ */
function drawRoster() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.88)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 6, 380), ph = Math.min(H - 6, 330);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph);
  txt('로스터 · 30종', px + 8, py + 5, 8, '#ffd76a');
  txt('보유 ' + Object.keys(SAVE.roster).length + '/30   정수 ' + (SAVE.essence || 0), px + 8, py + 16, 5.5, '#a89cc8', 'left', '600');
  txt('영입 ' + recruitCost() + 'G', px + pw - 24, py + 16, 6, canRecruit() ? '#ffd76a' : '#8a6a5a', 'right');
  btn('close', px + pw - 18, py + 4, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  const cols = pw < 280 ? 5 : 6;
  const rowsN = Math.ceil(CHARS.length / cols);
  const gx = px + 5, gy = py + 26;
  const cw = (pw - 10) / cols;
  const chh = Math.min((ph - 26 - 17) / rowsN, cw * 1.35);
  CHARS.forEach((c, i) => {
    const cx = gx + (i % cols) * cw, cy = gy + Math.floor(i / cols) * chh;
    const g = gradeOf(c.id);
    const owned = g != null;
    const asc = !!SAVE.asc[c.id];
    ctx.fillStyle = owned ? 'rgba(34,28,50,0.95)' : 'rgba(14,12,22,0.9)';
    ctx.fillRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    ctx.strokeStyle = owned ? (asc ? '#ffe27a' : GRADES[g].col) : '#241f34';
    ctx.lineWidth = owned ? 1 : 0.6;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    const sz = Math.min(chh - 12, cw - 12);
    if (!owned) {
      ctx.globalAlpha = 0.55;
      drawCharIcon(c.id, cx + cw / 2 - sz / 2, cy + 1, sz, { silhouette: true });
      ctx.globalAlpha = 1;
      txtC('?', cx + cw / 2, cy + chh - 9, 6, '#5a5078');
    } else {
      drawCharIcon(c.id, cx + cw / 2 - sz / 2, cy + 1, sz, {});
      gradeBadge(cx + cw - 2 - gradeBadgeW(c.id, 8), cy + 1, c.id, 8);
      if (asc) txt('★', cx + 1.5, cy + 1.5, 5, '#ffe27a');
    }
    IN.hot.push({ id: owned ? 'charSlot' : 'recruitChar', x: cx, y: cy, w: cw - 2, h: chh - 2, data: c.id, fromRoster: true });
  });
  txtC('빈 칸을 누르면 영혼 공명으로 영입합니다', px + pw / 2, py + ph - 11, 5, '#7a7098', '600');
}

/* ═════════ 영입 확인 ═════════ */
function drawRecruitConfirm() {
  const c = CH_BY_ID[G.recruitChar];
  if (!c) return;
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(4,3,8,0.86)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 20, 250), ph = Math.min(H - 30, 158);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph, { border: '#5a4a8a' });
  txtC('영혼 공명', W / 2, py + 6, 9, '#b26bf0');
  const sz = 50;
  ctx.globalAlpha = 0.6;
  drawCharIcon(c.id, W / 2 - sz / 2, py + 18, sz, { silhouette: true });
  ctx.globalAlpha = 1;
  txtC('??? — 정체 불명', W / 2, py + 18 + sz + 1, 6, '#8a7ab0');
  txtC(fitText(c.role + ' · ' + c.tag + ' · ' + WTYPE[c.weapon].name, pw - 10, 5), W / 2, py + 18 + sz + 10, 5, '#9a90b8', '600');
  const cost = recruitCost();
  txtC(fitText('비용 ' + cost + 'G  (보유 ' + SAVE.gold.toLocaleString() + 'G) · 영입권 ' + (SAVE.tickets || 0) + '장', pw - 10, 5.2), W / 2, py + 18 + sz + 18, 5.2, canRecruit() ? '#ffd76a' : '#ff8a8a');
  const hasT = (SAVE.tickets || 0) > 0;
  if (hasT) {
    const bw2 = Math.floor((pw - 16 - 8) / 3);
    const bx = px + 8, by = py + ph - 34;
    btn('recruitGo', bx, by, bw2, 15, '골드 측정', { size: 5.5, disabled: !canRecruit(), bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff' });
    btn('recruitTicket', bx + bw2 + 4, by, bw2, 15, '영입권 사용', { size: 5.5, bg: '#3a3012', border: '#ffd76a', col: '#fff0b0' });
    btn('recruitNo', bx + (bw2 + 4) * 2, by, bw2, 15, '취소', { size: 5.5 });
  } else {
    btn('recruitGo', px + pw / 2 - 62, py + ph - 34, 60, 15, '측정 시작', { size: 6.5, disabled: !canRecruit(), bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff' });
    btn('recruitNo', px + pw / 2 + 2, py + ph - 34, 60, 15, '취소', { size: 6.5 });
  }
  txtC('E ~ SSS+ 등급은 운명입니다', W / 2, py + ph - 16, 5, '#6f6488', '600');
}

/* ═════════ 영혼 공명 연출 ═════════ */
function drawMeasure() {
  const m = G.measure;
  if (!m) return;
  const W = V.w, H = V.h;
  const cx = W / 2, cy = H * 0.42;
  ctx.fillStyle = 'rgba(3,2,6,0.94)'; ctx.fillRect(0, 0, W, H);
  const c = CH_BY_ID[m.charId];
  if (m.phase === 'charge') {
    const k = Math.min(1, m.t / 1.6);
    // 수정구
    const r = 26 + Math.sin(m.t * 8) * 1.5;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 1.6);
    const glow = k;
    g.addColorStop(0, 'rgba(255,255,255,' + (0.5 + glow * 0.5) + ')');
    g.addColorStop(0.4, 'rgba(140,110,255,' + (0.25 + glow * 0.45) + ')');
    g.addColorStop(1, 'rgba(80,50,160,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r * 1.7, cy - r * 1.7, r * 3.4, r * 3.4);
    // 수정 본체
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(m.t * 0.6);
    ctx.fillStyle = 'rgba(200,220,255,0.30)';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const rr = r * (0.75 + (i % 2) * 0.25);
      i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(220,230,255,0.8)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
    // 파티클
    for (let i = 0; i < 10; i++) {
      const a = m.t * 2 + i * 0.7;
      const rr = 30 + (i * 7 + m.t * 40) % 46;
      ctx.fillStyle = 'rgba(210,190,255,' + (0.35 + 0.4 * Math.sin(m.t * 6 + i)) + ')';
      ctx.fillRect(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.7, 2, 2);
    }
    txtC('공명을 측정하는 중...', W / 2, cy + r + 18, 7, '#d8c8ff');
    txtC('E · D · C · B · A · S', W / 2, cy + r + 30, 5.5, '#8a7ab0', '600');
  } else {
    const g = GRADES[m.grade];
    const k = Math.min(1, m.t / 0.5);
    const r = 30 + k * 8;
    const gg = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 2.2);
    gg.addColorStop(0, 'rgba(255,255,255,0.9)');
    gg.addColorStop(0.35, hexA(g.col, 0.75));
    gg.addColorStop(1, hexA(g.col, 0));
    ctx.fillStyle = gg;
    ctx.fillRect(cx - r * 2.3, cy - r * 2.3, r * 4.6, r * 4.6);
    // 방사 광선
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = hexA(g.col, 0.16 * (1 - k * 0.4));
      ctx.fillRect(0, -1.5, r * 2.6, 3);
    }
    ctx.restore();
    // 등급 문자
    ctx.globalAlpha = k;
    txtC(g.l, cx, cy - 16, g.l.length > 2 ? 22 : g.l.length > 1 ? 20 : 26, g.col);
    ctx.globalAlpha = 1;
    drawCharIcon(m.charId, cx - 21, cy + 8, 42, {});
    txtC(c.name, cx, cy + 50, 8, '#f0eaff');
    txtC('등급 ' + g.l + '  ·  능력치 x' + g.mul.toFixed(2), cx, cy + 61, 6, g.col);
    if (m.grade >= 4) txtC(m.grade >= 6 ? '전설을 넘어선 공명!!' : '대성공!', cx, cy + 71, 6, '#ffe27a');
    if (m.t > 0.4) btn('measureOk', cx - 42, H - 30, 84, 17, '확인', { size: 8, bg: '#2a2040', border: g.col, col: '#ffffff' });
  }
}

function drawBossWeaponBadge(it, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(x - 1, y - 1, 9, 9);
  ctx.strokeStyle = RAR[it.rarity].col; ctx.lineWidth = 0.6;
  ctx.strokeRect(x - 0.6, y - 0.6, 8.2, 8.2);
  ctx.drawImage(getWeaponSprite(it.type, it.rarity, it.awaken), x, y, 7, 7);
}
function allRoster() {
  return CHARS.map(c => (c.secret && !SAVE.secretUnlocked) ? Object.assign({}, c) : c);
}

/* ═════════ 모달: 캐릭터 상세 (장비/출전) ═════════ */
function drawCharModal(charId) {
  const W = V.w, H = V.h;
  const c = CH_BY_ID[charId] || CHARS[0];
  ctx.fillStyle = 'rgba(6,4,12,0.78)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 8, 350), ph = Math.min(H - 8, 300);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph);
  const asc = !!SAVE.asc[c.id];
  const gidx = gradeOf(c.id);
  const gcol = gidx == null ? '#6a6088' : GRADES[gidx].col;
  const narrow = pw < 260;

  // 헤더: 등급 배지 + 이름 + X
  let nameX = px + 8;
  if (gidx != null) {
    const gl = GRADES[gidx].l;
    const bh = 11;
    const bw = bh * 0.85 + Math.max(0, gl.length - 1) * bh * 0.85 * 0.55;
    ctx.fillStyle = gcol; ctx.fillRect(px + 7, py + 5, bw, bh);
    const fs = gl.length > 2 ? 5.2 : gl.length > 1 ? 6.4 : 8;
    txtC(gl, px + 7 + bw / 2, py + 5 + (bh - fs) / 2, fs, '#0d0a16');
    nameX = px + 7 + bw + 4;
  }
  txt(fitText(c.name + (asc ? '  ★' : ''), px + pw - 24 - nameX, 9), nameX, py + 6, 9, asc ? '#ffe9a0' : '#f0eaff');
  btn('close', px + pw - 18, py + 4, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  txt(fitText(c.role + ' · ' + c.tag, pw - 16, 6), px + 8, py + 18, 6, TAGS[c.tag] ? TAGS[c.tag].col : '#8ff7ff');

  const headH = 27, footH = 18;
  const viewX = px + 2, viewY = py + headH, viewW = pw - 4, viewH = Math.max(20, ph - headH - footH);

  // 스탯 (makeAllyUnit과 같은 계산식 — 등급 배율·시너지·장비 반영)
  const syn = synergyBonus(SAVE.team.filter(id => CH_BY_ID[id]));
  const gm = gradeMul(c.id);
  const gear = equipWeaponFor(c.id) * syn.gear * gm;
  const magicMul = c.range > 40 ? syn.magic : 1;
  const hp = Math.round(c.hp * syn.maxHp * gm * (asc ? 1.08 : 1));
  const atk = Math.round((c.atk * gm + gear) * syn.atk * magicMul * (asc ? 1.1 : 1));

  const big = narrow ? 42 : 54;
  const boxW = big + 8;
  const statsX = px + 8 + boxW + 6;
  const wideBtn = !narrow;
  const statsRight = wideBtn ? px + pw - 66 : px + pw - 8;
  const statsW = Math.max(30, statsRight - statsX);
  const statLines = [
    ['체력 ' + hp, '#ffb0b0', 6.5],
    ['공격력 ' + atk, '#ffd76a', 6.5],
    ['사거리 ' + c.range + ' · 공속 ' + c.cd.toFixed(2) + 's', '#c0b8d4', 5.5],
    ['공명 ' + (gidx != null ? GRADES[gidx].l + ' (x' + GRADES[gidx].mul.toFixed(2) + ')' : '-'), gcol, 5.5],
    ['특성 · ' + c.passive.name, '#8ff7ff', 5.5],
    ['스킬 · ' + (c.skill ? c.skill.name : '-'), '#ffd76a', 5.5],
    ['궁극기 · ' + (c.ult ? c.ult.name : '-'), '#ff9a7a', 5.5]
  ];
  const descLines = wrapLines(c.passive.desc, statsW, 5);
  const statsH = 52 + descLines.length * 6.5;
  const secAH = Math.max(boxW, statsH);

  // 세로 레이아웃 (스크롤 영역 기준 상대 좌표)
  let y = 3;
  const A = { y };
  y += secAH;
  if (narrow) y += 4 + 15;             // 좁은 화면: 버튼 줄
  const B = { y: y + 6, h: 34 };
  y = B.y + B.h;
  const C = { y: y + 6, h: 26 };
  y = C.y + C.h;
  const D = { y: y + 6 };
  D.gridY = D.y + 10;
  const rowsN = LAYOUT.portrait ? 3 : 2;
  const cols = narrow ? 4 : 5;
  y = D.gridY + rowsN * 20 + 2;
  const contentH = y;
  UI.charScrollMax = Math.max(0, contentH - viewH);
  UI.charScroll = clamp(UI.charScroll || 0, 0, UI.charScrollMax);
  const oy = viewY - UI.charScroll;

  // 출전/방출/영입 버튼
  const deployed = SAVE.team.includes(c.id);
  const defs = [];
  if (gidx != null) {
    defs.push({ id: 'deploy_' + c.id, label: deployed ? '출전 해제' : '출전', h: 14,
      opt: { size: 6, bg: deployed ? '#3a2030' : '#1e2c40', border: deployed ? '#c06a7a' : '#6aa8ff', col: deployed ? '#ffd0d0' : '#cfe6ff', disabled: !deployed && SAVE.team.length >= 8 } });
    defs.push({ id: 'release_' + c.id, label: '방출', h: 12,
      opt: { size: 5.5, bg: '#2a1018', border: '#8a3a48', col: '#ffb0b0' } });
  } else {
    defs.push({ id: 'recruitHere', label: '영입 ' + recruitCost() + 'G', h: 14,
      opt: { size: 5.5, bg: '#2a1a40', border: '#8a6ab8', col: '#e0d0ff', disabled: !canRecruit() } });
  }
  const scrollHotFrom = IN.hot.length;

  // ── 스크롤 영역 시작 ──
  ctx.save();
  ctx.beginPath(); ctx.rect(viewX, viewY, viewW, viewH); ctx.clip();

  // 출전/방출/영입 버튼 (내용과 함께 스크롤)
  if (wideBtn) {
    let by = oy + A.y;
    for (const d of defs) {
      btn(d.id, px + pw - 60, by, 52, d.h, d.label, d.opt);
      by += d.h + 3;
    }
  } else {
    const bw2 = Math.floor((pw - 16 - 4) / 2);
    let bx = px + 8;
    const by = oy + A.y + secAH + 4;
    for (const d of defs) {
      btn(d.id, bx, by, bw2, 15, d.label, Object.assign({ size: 6.5 }, d.opt));
      bx += bw2 + 4;
    }
  }

  // A. 초상화 + 스탯
  const ax = px + 8, ay = oy + A.y;
  panel(ax, ay, boxW, boxW, { bg: 'rgba(24,20,36,0.9)', border: asc ? '#ffd76a' : '#3a3450', inner: false });
  drawCharIcon(c.id, ax + 4, ay + 4, big, {});
  txt(fitText(statLines[0][0], statsW, 6.5), statsX, ay, 6.5, statLines[0][1]);
  txt(fitText(statLines[1][0], statsW, 6.5), statsX, ay + 10, 6.5, statLines[1][1]);
  txt(fitText(statLines[2][0], statsW, 5.5, '600'), statsX, ay + 20, 5.5, statLines[2][1], 'left', '600');
  txt(fitText(statLines[3][0], statsW, 5.5), statsX, ay + 28, 5.5, statLines[3][1]);
  txt(fitText(statLines[4][0], statsW, 5.5), statsX, ay + 36, 5.5, statLines[4][1]);
  txt(fitText(statLines[5][0], statsW, 5.5), statsX, ay + 44, 5.5, statLines[5][1]);
  txt(fitText(statLines[6][0] + ' (마나 100%)', statsW, 5.5), statsX, ay + 52, 5.5, statLines[6][1]);
  descLines.forEach((ln, i) => txt(ln, statsX, ay + 60 + i * 6.5, 5, '#b9afd0', 'left', '600'));

  // B. 히든 전직 카드
  const hx = px + 6, hy = oy + B.y, hw = pw - 12;
  panel(hx, hy, hw, B.h, { bg: asc ? 'rgba(50,38,14,0.9)' : 'rgba(16,14,24,0.92)', border: asc ? '#ffd76a' : '#2e2842', inner: false });
  if (c.hidden) {
    if (asc) {
      drawCharIcon(c.id, hx + 3, hy + 4, 26, {});
      txt(fitText('히든 전직 달성 · ' + c.hidden.name, hw - 38, 6.5), hx + 34, hy + 4, 6.5, c.hidden.aura || '#ffd76a');
      wrapLines(c.hidden.desc, hw - 40, 5).slice(0, 3).forEach((ln, i) => txt(ln, hx + 34, hy + 13 + i * 6, 5, '#e0d8c0', 'left', '600'));
    } else {
      ctx.globalAlpha = 0.55;
      drawCharIcon(c.id, hx + 6, hy + 5, 24, { silhouette: true });
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#4a3a6a'; ctx.lineWidth = 0.8;
      ctx.strokeRect(hx + 5.5, hy + 4.5, 25, 25);
      txt(fitText('??? 히든 전직', hw - 40, 6.5), hx + 36, hy + 4, 6.5, '#8a7ab0');
      txt(fitText('“' + c.hint + '”', hw - 40, 5, '600'), hx + 36, hy + 14, 5, '#a89cc8', 'left', '600');
      txt(fitText('조건을 만족하면 각성합니다', hw - 40, 4.5, '600'), hx + 36, hy + 24, 4.5, '#6f6488', 'left', '600');
    }
  } else {
    txt(fitText('히든 전직 없음 — 대신 뛰어난 기본 성능', hw - 16, 5.5, '600'), hx + 8, hy + 13, 5.5, '#8a80a8', 'left', '600');
  }

  // C. 무기 슬롯
  const wx = px + 6, wy = oy + C.y, ww = pw - 12;
  const it = equippedItem(c.id);
  panel(wx, wy, ww, C.h, { bg: 'rgba(24,20,36,0.9)', border: it ? RAR[it.rarity].col : '#3a3450', inner: false });
  txt('무기', wx + 4, wy + 3, 5, '#9a90b8', 'left', '600');
  if (it) {
    ctx.drawImage(getWeaponSpriteO(it.type, it.rarity, it.awaken), wx + 2, wy + 8, 16, 16);
    const tw = ww - 24 - 44;
    txt(fitText(it.name, tw, 6), wx + 22, wy + 4, 6, RAR[it.rarity].col);
    txt(fitText('공격력 +' + it.atk + (it.type === c.weapon ? '  (전용 +25%)' : ''), tw, 5, '600'), wx + 22, wy + 13, 5, '#c0b8d4', 'left', '600');
    btn('unequip_' + c.id, wx + ww - 42, wy + 6, 38, 13, '해제', { size: 5.5, bg: '#2a1a20', border: '#8a5a6a', col: '#ffd0d0' });
  } else {
    txt(fitText('장비 없음 — 아래에서 장착', ww - 28, 5.5, '600'), wx + 20, wy + 11, 5.5, '#8a80a8', 'left', '600');
  }

  // D. 가방
  const bx0 = px + 6;
  const cellW = (pw - 12) / cols;
  const perPage = cols * rowsN;
  const pages = Math.max(1, Math.ceil(SAVE.inv.length / perPage));
  UI.charPage = clamp(UI.charPage || 0, 0, pages - 1);
  const start = UI.charPage * perPage;
  txt(fitText('가방 ' + SAVE.inv.length + '개', pw - 16, 5.5), px + 8, oy + D.y, 5.5, '#9a90b8');
  if (!SAVE.inv.length) {
    txt(fitText('비어 있음 — 적을 처치하면 장비가 드롭됩니다', pw - 16, 5, '600'), px + 8, oy + D.gridY + 4, 5, '#6f6488', 'left', '600');
  }
  for (let i = 0; i < perPage; i++) {
    const idx = start + i;
    const item = SAVE.inv[idx];
    if (!item) continue;
    const cx = bx0 + (i % cols) * cellW;
    const cy2 = oy + D.gridY + Math.floor(i / cols) * 20;
    const isEq = it && it.uid === item.uid;
    ctx.fillStyle = isEq ? hexA(RAR[item.rarity].col, 0.2) : 'rgba(20,18,30,0.92)';
    ctx.fillRect(cx, cy2, cellW - 2, 18);
    ctx.strokeStyle = isEq ? RAR[item.rarity].col : '#332c48';
    ctx.lineWidth = isEq ? 1 : 0.6;
    ctx.strokeRect(cx + 0.3, cy2 + 0.3, cellW - 2.6, 17.4);
    ctx.drawImage(getWeaponSprite(item.type, item.rarity, item.awaken), cx + 1, cy2 + 2, 14, 14);
    txt(fitText('+' + item.atk, cellW - 18, 5), cx + 16, cy2 + 3, 5, '#e8e0f4');
    txt(fitText(WTYPE[item.type].name, cellW - 18, 4, '600'), cx + 16, cy2 + 10, 4, RAR[item.rarity].col, 'left', '600');
    // 스크롤로 가려진 부분은 클릭 영역에서 제외
    const vy0 = Math.max(cy2, viewY), vy1 = Math.min(cy2 + 18, viewY + viewH);
    if (vy1 - vy0 >= 4) IN.hot.push({ id: 'equipItem', x: cx, y: vy0, w: cellW - 2, h: vy1 - vy0, data: item.uid });
  }
  ctx.restore();
  // ── 스크롤 영역 끝 ──
  // 스크롤로 가려진 버튼은 클릭되지 않게 정리 (보이는 부분에만 반응)
  for (let i = IN.hot.length - 1; i >= scrollHotFrom; i--) {
    const hb = IN.hot[i];
    if (hb.y < viewY - 0.5 || hb.y + hb.h > viewY + viewH + 0.5) IN.hot.splice(i, 1);
  }

  // 스크롤 막대
  if (UI.charScrollMax > 0) {
    const trackH = viewH - 2, tx = px + pw - 4;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(tx, viewY + 1, 2, trackH);
    const thumbH = Math.max(8, trackH * viewH / contentH);
    const thumbY = viewY + 1 + (trackH - thumbH) * (UI.charScroll / UI.charScrollMax);
    ctx.fillStyle = 'rgba(200,180,255,0.55)';
    ctx.fillRect(tx, thumbY, 2, thumbH);
  }

  // 푸터: 페이지 이동 + 안내
  const fy = py + ph - 15;
  btn('iprev', px + 6, fy, 20, 12, '<', { size: 6, disabled: UI.charPage <= 0 });
  txtC((UI.charPage + 1) + '/' + pages, px + 38, fy + 2, 5.5, '#a89cc8', '600');
  btn('inext', px + 52, fy, 20, 12, '>', { size: 6, disabled: UI.charPage >= pages - 1 });
  const hint = UI.charScrollMax > 0 ? '휠·드래그로 스크롤' : '아이템을 누르면 장착';
  txtC(hint, px + pw / 2 + 16, fy + 2, 5, '#7a7098', '600');
}

/* ═════════ 모루 ═════════ */
function drawForge() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.86)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 8, 360), ph = Math.min(H - 8, 310);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph);
  const narrow = pw < 280;
  txt('장비 합성', px + 8, py + 5, 9, '#ffd76a');
  btn('close', px + pw - 18, py + 4, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  txt(fitText('같은 등급 장비 2개를 합성하면 상위 등급!', pw - 80, 5.5, '600'), px + 8, py + 17, 5.5, '#c0b8d4', 'left', '600');
  txt('대성공 ' + Math.round(fuseGreatChance() * 100) + '%', px + pw - 8, py + 17, 5.5, '#ffd76a', 'right');
  // 선택 슬롯 2개
  const sy = py + 25;
  const sw = narrow ? Math.floor((pw - 16 - 4) / 2) : 54;
  for (let i = 0; i < 2; i++) {
    const sx = px + 8 + i * (sw + 4);
    panel(sx, sy, sw, 26, { bg: 'rgba(24,20,36,0.9)', border: '#3a3450', inner: false });
    const sel = G.forgeSel[i] ? SAVE.inv.find(x => x.uid === G.forgeSel[i]) : null;
    if (sel) {
      ctx.drawImage(getWeaponSpriteO(sel.type, sel.rarity, sel.awaken), sx + 2, sy + 4, 16, 16);
      txt(fitText(sel.name, sw - 22, 5), sx + 20, sy + 4, 5, RAR[sel.rarity].col);
      txt('+' + sel.atk, sx + 20, sy + 12, 5, '#e8e0f4');
    } else {
      txtC('비어있음', sx + sw / 2, sy + 9, 5, '#6f6488', '600');
    }
  }
  const canFuse = G.forgeSel.length === 2 && (() => {
    const a = SAVE.inv.find(x => x.uid === G.forgeSel[0]), b = SAVE.inv.find(x => x.uid === G.forgeSel[1]);
    return a && b && a.rarity === b.rarity && a.rarity < 5;
  })();
  let listY;
  if (narrow) {
    const by = sy + 30;
    btn('fuse', px + 8, by, 60, 15, '합성', { size: 6.5, disabled: !canFuse, bg: '#3a2a12', border: canFuse ? '#ffb84a' : '#5a4a30', col: '#ffe0a0' });
    btn('clear', px + 72, by, 44, 15, '비우기', { size: 5.5 });
    listY = by + 21;
  } else {
    btn('fuse', px + 132, sy + 6, 60, 15, '합성', { size: 6.5, disabled: !canFuse, bg: '#3a2a12', border: canFuse ? '#ffb84a' : '#5a4a30', col: '#ffe0a0' });
    btn('clear', px + 196, sy + 6, 40, 15, '비우기', { size: 5.5 });
    listY = sy + 32;
  }
  // 인벤토리
  const cols = narrow ? 4 : 6;
  const rowsN = Math.max(1, Math.floor((py + ph - 16 - 2 - listY) / 22));
  const cellW = (pw - 12) / cols;
  const perPage = cols * rowsN;
  const pages = Math.max(1, Math.ceil(SAVE.inv.length / perPage));
  UI.forgePage = clamp(UI.forgePage || 0, 0, pages - 1);
  const start = UI.forgePage * perPage;
  for (let i = 0; i < perPage; i++) {
    const it = SAVE.inv[start + i];
    if (!it) continue;
    const cx = px + 6 + (i % cols) * cellW;
    const cy = listY + Math.floor(i / cols) * 22;
    const sel = G.forgeSel.includes(it.uid);
    ctx.fillStyle = sel ? hexA(RAR[it.rarity].col, 0.22) : 'rgba(20,18,30,0.92)';
    ctx.fillRect(cx, cy, cellW - 3, 20);
    ctx.strokeStyle = sel ? RAR[it.rarity].col : '#332c48';
    ctx.lineWidth = sel ? 1 : 0.6;
    ctx.strokeRect(cx + 0.3, cy + 0.3, cellW - 3.6, 19.4);
    ctx.drawImage(getWeaponSprite(it.type, it.rarity, it.awaken), cx + 2, cy + 3, 14, 14);
    txt('+' + it.atk, cx + 17, cy + 3, 5.5, RAR[it.rarity].col);
    txt(fitText(WTYPE[it.type].name, cellW - 20, 4.5, '600'), cx + 17, cy + 11, 4.5, '#a89cc8', 'left', '600');
    IN.hot.push({ id: 'forgeItem', x: cx, y: cy, w: cellW - 3, h: 20, data: it.uid });
  }
  btn('fprev', px + 6, py + ph - 16, 20, 12, '<', { size: 6, disabled: UI.forgePage <= 0 });
  txtC((UI.forgePage + 1) + '/' + pages + ' · ' + SAVE.inv.length + '개', px + 52, py + ph - 14, 5.5, '#a89cc8', '600');
  btn('fnext', px + 74, py + ph - 16, 20, 12, '>', { size: 6, disabled: UI.forgePage >= pages - 1 });
  btn('selldup', px + pw - 84, py + ph - 16, 78, 12, '같은 등급 자동선택', { size: 4.8 });
  if (G.forgeResult) {
    const r = G.forgeResult;
    const rx = (W - 150) / 2, ry = H * 0.5 - 26;
    ctx.globalAlpha = Math.min(1, r.t * 4);
    panel(rx, ry, 150, 52, { bg: 'rgba(14,10,22,0.98)', border: RAR[r.item.rarity].col });
    txtC(r.great ? '대성공!' : '합성 성공', W / 2, ry + 5, 8, r.great ? '#ffe27a' : '#a8e0ff');
    ctx.drawImage(getWeaponSprite(r.item.type, r.item.rarity, r.item.awaken), W / 2 - 8, ry + 16, 16, 16);
    txtC(r.item.name, W / 2, ry + 34, 6, RAR[r.item.rarity].col);
    ctx.globalAlpha = 1;
  }
}

/* ═════════ 투기장 ═════════ */
function drawArena() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.86)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 10, 330), ph = Math.min(H - 10, 280);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph, { border: '#6a4a9a' });
  txt('투기장 — 8:8 대전', px + 8, py + 5, 9, '#b26bf0');
  btn('close', px + pw - 18, py + 4, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  txt('랭크 ' + RANKS[Math.min(RANKS.length - 1, Math.floor(SAVE.rank / 100))] + ' · ' + SAVE.rank + '점', px + 8, py + 18, 6, '#e0d0ff');
  txt('전적 ' + SAVE.wins + '승 ' + SAVE.losses + '패', px + pw - 8, py + 18, 6, '#a89cc8', 'right', '600');
  const opp = GHOST_DECKS[G.arenaOpp % GHOST_DECKS.length];
  const oy = py + 30;
  panel(px + 6, oy, pw - 12, ph - 52, { bg: 'rgba(24,18,36,0.9)', border: '#4a3a6a', inner: false });
  txt(fitText(opp.name, pw - 24, 7.5), px + 12, oy + 5, 7.5, '#e0c8ff');
  txt(fitText('상대 랭크 · ' + opp.rank + '   전력 x' + opp.power.toFixed(2), pw - 24, 5.5, '600'), px + 12, oy + 15, 5.5, '#a89cc8', 'left', '600');
  // 상대 덱 미리보기
  const n = opp.deck.length;
  const cw = Math.min(22, (pw - 24) / n);
  opp.deck.forEach((id, i) => {
    const cx = px + 12 + i * cw;
    drawCharIcon(id, cx, oy + 26, cw - 2, { silhouette: CH_BY_ID[id] === undefined });
    ctx.strokeStyle = '#3a3450'; ctx.lineWidth = 0.5;
    ctx.strokeRect(cx - 1, oy + 25, cw - 2, cw - 2);
  });
  // 내 덱
  txt('내 덱 ' + SAVE.team.length + '/8', px + 12, oy + 26 + cw + 6, 5.5, '#8ff7ff');
  SAVE.team.forEach((id, i) => {
    const cx = px + 12 + i * cw;
    drawCharIcon(id, cx, oy + 34 + cw + 6, cw - 2, {});
  });
  btn('oppNext', px + 12, py + ph - 18, 54, 13, '상대 바꾸기', { size: 5.5 });
  btn('fight', px + pw - 96, py + ph - 18, 88, 13, '대전 시작', {
    size: 7, bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff', disabled: SAVE.team.length === 0
  });
  if (G.arenaResult) {
    const r = G.arenaResult;
    const rw = Math.min(160, pw - 8), rh = 62;
    const rx = (W - rw) / 2, ry = H / 2 - rh / 2;
    panel(rx, ry, rw, rh, { bg: 'rgba(14,10,22,0.98)', border: r.win ? '#ffd76a' : '#8a5a6a' });
    txtC(r.win ? '승리!' : '패배', W / 2, ry + 6, 11, r.win ? '#ffe27a' : '#ff8a8a');
    txtC('랭크 ' + r.rank + '점', W / 2, ry + 22, 7, '#e0d0ff');
    if (r.win) txtC('보상 +' + r.gold + 'G', W / 2, ry + 33, 6.5, '#ffd76a');
    btn('resultOk', W / 2 - 30, ry + 44, 60, 13, '확인', { size: 6.5 });
  }
}

/* ═════════ 토스트/배너 ═════════ */
function drawToast() {
  const W = V.w;
  let y = LAYOUT.hud + 4;
  for (let i = G.toast.length - 1; i >= 0; i--) {
    const t = G.toast[i];
    const a = Math.min(1, (1.8 - t.t) * 2);
    if (a <= 0) continue;
    ctx.globalAlpha = Math.max(0, a);
    const w = measure(t.text, 6) + 10;
    panel(W - w - 4, y, w, 11, { bg: 'rgba(10,8,18,0.85)', border: hexA(t.col, 0.5), inner: false });
    txtC(t.text, W - 4 - w / 2, y + 2, 6, t.col);
    ctx.globalAlpha = 1;
    y += 12;
  }
  if (G.msgT > 0 && G.msg) {
    const a = Math.min(1, G.msgT * 2);
    ctx.globalAlpha = a;
    const size = 7;
    const w = Math.min(W - 12, Math.max(measure(G.msg.text, size) + 14, 86));
    const yy = LAYOUT.hud + 18;
    panel((W - w) / 2, yy, w, G.msg.sub ? 22 : 14, { bg: 'rgba(10,8,18,0.88)', border: hexA(G.msg.col, 0.6), inner: false });
    txtC(G.msg.text, W / 2, yy + 3, size, G.msg.col);
    if (G.msg.sub) txtC(G.msg.sub, W / 2, yy + 12, 5, '#d8d0e8', '600');
    ctx.globalAlpha = 1;
  }
}
function drawBanner() {
  const b = G.banner;
  if (!b) return;
  const W = V.w, H = V.h;
  const a = b.t < 0.3 ? b.t / 0.3 : Math.max(0, Math.min(1, (3.2 - b.t) / 0.6));
  ctx.globalAlpha = a;
  const hgt = 56, y = H * 0.3;
  ctx.fillStyle = 'rgba(8,6,14,0.92)';
  ctx.fillRect(0, y, W, hgt);
  ctx.fillStyle = b.color; ctx.fillRect(0, y, W, 1); ctx.fillRect(0, y + hgt - 1, W, 1);
  const g = ctx.createLinearGradient(0, y, W, y + hgt);
  g.addColorStop(0, hexA(b.color, 0)); g.addColorStop(0.5, hexA(b.color, 0.22)); g.addColorStop(1, hexA(b.color, 0));
  ctx.fillStyle = g; ctx.fillRect(0, y + 1, W, hgt - 2);
  txtC('히든 전직 각성', W / 2, y + 4, 5.5, '#c8c0d8', '600');
  txtC(b.name, W / 2, y + 12, 12, b.color);
  txtC(b.charName + ' · ' + b.desc, W / 2, y + 34, 5, '#e8e0f0', '600');
  if (b.gradeTo != null) {
    const from = b.gradeFrom != null ? GRADES[b.gradeFrom].l : '-';
    const to = GRADES[b.gradeTo].l;
    txtC('공명 등급 ' + from + ' → ' + to + '  상승!', W / 2, y + 43, 6, GRADES[b.gradeTo].col);
  }
  ctx.globalAlpha = 1;
}

/* ═════════ 궁극기 배너 · 스테이지 클리어 보상 · 전술 선택 카드 ═════════ */
function drawUltBanner() {
  const b = G.ultBanner; if (!b) return;
  const W = V.w;
  const t = b.t, dur = b.dur || 1.35;
  const a = t < 0.1 ? t / 0.1 : Math.max(0, Math.min(1, (dur - t) / 0.32));
  const k = clamp(t / 0.16, 0, 1);
  const cy = LAYOUT.field.y + LAYOUT.field.h * 0.42;
  const bandH = b.side === 'ally' ? 34 : 24;
  ctx.save();
  ctx.globalAlpha = Math.max(0, a);
  const g = ctx.createLinearGradient(0, cy - bandH / 2, W, cy + bandH / 2);
  g.addColorStop(0, hexA(b.col, 0)); g.addColorStop(0.5, hexA(b.col, 0.28)); g.addColorStop(1, hexA(b.col, 0));
  ctx.fillStyle = g; ctx.fillRect(-20, cy - bandH / 2, W + 40, bandH);
  ctx.fillStyle = hexA(b.col, 0.85); ctx.fillRect(0, cy - bandH / 2, W, 0.9); ctx.fillRect(0, cy + bandH / 2, W, 0.9);
  ctx.globalAlpha = Math.max(0, a) * (1 - k * 0.5) * 0.6;
  ctx.strokeStyle = b.col; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-10, cy + 12); ctx.lineTo(W + 10, cy - 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, cy - 8); ctx.lineTo(W + 10, cy + 8); ctx.stroke();
  ctx.globalAlpha = Math.max(0, a);
  const nameSize = W < 240 ? 5.5 : 6.5;
  txtC('『' + b.charName + '』', W / 2, cy - 16, nameSize, lighten(b.col, 0.55));
  const big = W < 240 ? 13 : 16;
  const sc = 1 + (1 - k) * 0.85;
  ctx.save();
  ctx.translate(W / 2, cy - 5);
  ctx.scale(sc, sc);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.font = '900 ' + big + 'px ' + FONT_STACK;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(10,6,20,0.95)';
  ctx.strokeText(b.skill, 0, 0);
  const grad = ctx.createLinearGradient(0, 0, 0, big);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.5, lighten(b.col, 0.45)); grad.addColorStop(1, b.col);
  ctx.fillStyle = grad; ctx.fillText(b.skill, 0, 0);
  ctx.restore();
  txtC(b.side === 'ally' ? '궁극기 발동!' : '적 궁극기!', W / 2, cy + 12, 5.5, b.side === 'ally' ? '#ffe27a' : '#ff9a9a');
  ctx.restore();
}
function drawChestMini(cx, cy, col) {
  const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 22);
  g.addColorStop(0, hexA(col || '#4f9dff', 0.4)); g.addColorStop(1, hexA(col || '#4f9dff', 0));
  ctx.fillStyle = g; ctx.fillRect(cx - 22, cy - 22, 44, 44);
  ctx.fillStyle = '#3a2414'; ctx.fillRect(cx - 11, cy - 8, 22, 16);
  ctx.fillStyle = '#8a5a2c'; ctx.fillRect(cx - 9.5, cy - 6.5, 19, 13);
  ctx.fillStyle = '#e8b64c'; ctx.fillRect(cx - 11, cy - 1.5, 22, 3); ctx.fillRect(cx - 3, cy - 4, 6, 8);
  ctx.fillStyle = '#fff3b0'; ctx.fillRect(cx - 1.2, cy - 1.6, 2.4, 3.2);
}
function drawTicketMini(cx, cy) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.18);
  ctx.fillStyle = '#ffd76a'; ctx.fillRect(-13, -7, 26, 14);
  ctx.fillStyle = '#b8862a'; ctx.fillRect(-13, -7, 26, 2); ctx.fillRect(-13, 5, 26, 2);
  ctx.fillStyle = '#fff3b0'; for (let i = 0; i < 4; i++) ctx.fillRect(-11 + i * 5.4, -4, 2.6, 8);
  ctx.fillStyle = '#3a2a10'; ctx.fillRect(-1, -7, 2, 14);
  ctx.restore();
}
function drawBuffMini(cx, cy, col) {
  const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 20);
  g.addColorStop(0, hexA(col || '#ff8a6a', 0.5)); g.addColorStop(1, hexA(col || '#ff8a6a', 0));
  ctx.fillStyle = g; ctx.fillRect(cx - 20, cy - 20, 40, 40);
  for (let i = -1; i <= 1; i++) {
    const bx = cx + i * 7, bh = i === 0 ? 17 : 12;
    ctx.fillStyle = i === 0 ? '#ffffff' : (col || '#ff8a6a');
    ctx.beginPath();
    ctx.moveTo(bx, cy - bh * 0.6); ctx.lineTo(bx + 3.4, cy - bh * 0.16); ctx.lineTo(bx + 1.4, cy - bh * 0.16);
    ctx.lineTo(bx + 1.4, cy + 5); ctx.lineTo(bx - 1.4, cy + 5); ctx.lineTo(bx - 1.4, cy - bh * 0.16); ctx.lineTo(bx - 3.4, cy - bh * 0.16);
    ctx.closePath(); ctx.fill();
  }
}
function drawClearPopup() {
  const p = G.clearPopup; if (!p) return;
  const W = V.w;
  const a = Math.min(1, p.t * 5) * Math.min(1, (p.life - p.t) * 3.5);
  ctx.save(); ctx.globalAlpha = Math.max(0, a);
  const fld = LAYOUT.field;
  const pw = Math.min(fld.w - 8, 236), ph = 86;
  const px = Math.round(fld.x + (fld.w - pw) / 2), py = Math.round(fld.y + fld.h * 0.5 - ph / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph, { bg: 'rgba(14,10,24,0.97)', border: p.isBoss ? '#ffb84a' : '#7c6aa8' });
  txtC((p.isBoss ? 'BOSS 클리어!' : '스테이지 ' + p.stage + ' 클리어!'), px + pw / 2, py + 5, 9, p.isBoss ? '#ffcf5a' : '#ffe27a');
  const rws = p.rewards || [];
  const colW = (pw - 16 - 4) / 2;
  rws.forEach((r, i) => {
    const rx = px + 8 + (i % 2) * (colW + 4);
    const ry = py + 21 + Math.floor(i / 2) * 17;
    let col = '#5a4a80';
    if (r.kind === 'chest') col = RAR[r.item.rarity].col;
    else if (r.kind === 'gold') col = '#c8a040';
    else if (r.kind === 'ticket') col = '#ffd76a';
    else if (r.kind === 'essence') col = '#b26bf0';
    ctx.fillStyle = 'rgba(30,24,48,0.92)'; ctx.fillRect(rx, ry, colW, 15);
    ctx.strokeStyle = col; ctx.lineWidth = 0.7; ctx.strokeRect(rx + 0.4, ry + 0.4, colW - 0.8, 14.2);
    let label = '', tcol = '#f0eaff';
    if (r.kind === 'gold') { ctx.drawImage(SPR.coin, rx + 3, ry + 4, 7, 7); label = '+' + r.amount + 'G'; tcol = '#ffd76a'; }
    else if (r.kind === 'chest') { ctx.drawImage(getWeaponSprite(r.item.type, r.item.rarity, r.item.awaken), rx + 1.5, ry + 1, 13, 13); label = r.item.name; tcol = RAR[r.item.rarity].col; }
    else if (r.kind === 'ticket') { ctx.fillStyle = '#ffd76a'; ctx.fillRect(rx + 3, ry + 4.5, 9, 6); ctx.fillStyle = '#b8862a'; ctx.fillRect(rx + 7, ry + 4.5, 1.4, 6); label = '영웅 영입권 +' + r.amount; tcol = '#ffd76a'; }
    else if (r.kind === 'essence') { ctx.fillStyle = '#d38bff'; ctx.beginPath(); ctx.arc(rx + 7.5, ry + 7.5, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(rx + 6.5, ry + 6.4, 1.2, 0, Math.PI * 2); ctx.fill(); label = '공명 정수 +' + r.amount; tcol = '#d38bff'; }
    txt(fitText(label, colW - 19, 5.2), rx + 15, ry + 4.6, 5.2, tcol);
  });
  btn('clearOk', px + pw / 2 - 26, py + ph - 15, 52, 11, '확인', { size: 6 });
  ctx.restore();
}
function drawTacticalPopup() {
  const tc = G.tactical; if (!tc) return;
  const W = V.w, H = V.h;
  ctx.save();
  ctx.globalAlpha = Math.min(1, tc.t * 5 + 0.25);
  const pw = Math.min(W - 10, 252), ph = Math.min(H - 40, 178);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph, { bg: 'rgba(12,9,22,0.98)', border: '#ffb84a' });
  txtC('전술 보상 선택', px + pw / 2, py + 5, 9, '#ffd76a');
  txt(fitText('스테이지 ' + tc.stage + ' 돌파 — 1개 선택', pw - 60, 5.2, '600'), px + 7, py + 17, 5.2, '#b8acd8', 'left', '600');
  btn('autoRewardToggle', px + pw - 52, py + 14, 46, 11, SAVE.autoReward ? '자동 ON' : '자동 OFF', { size: 5, bg: SAVE.autoReward ? '#2a4a2a' : '#2a2240', border: SAVE.autoReward ? '#7cf07c' : '#5a4a80', col: SAVE.autoReward ? '#c8ffc8' : '#c0b8d4' });
  const cards = tc.choices;
  const cw = (pw - 16 - 8) / 3;
  const cy = py + 30, chh = ph - 30 - 16;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const cx = px + 8 + i * (cw + 4);
    ctx.fillStyle = 'rgba(28,22,46,0.96)';
    ctx.fillRect(cx, cy, cw, chh);
    ctx.strokeStyle = c.col; ctx.lineWidth = 1.2; ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, chh - 1);
    ctx.fillStyle = hexA(c.col, 0.26); ctx.fillRect(cx + 1, cy + 1, cw - 2, 18);
    if (c.kind === 'chest') drawChestMini(cx + cw / 2, cy + 25, c.col);
    else if (c.kind === 'ticket') drawTicketMini(cx + cw / 2, cy + 24);
    else drawBuffMini(cx + cw / 2, cy + 24, c.col);
    wrapLines(c.name, cw - 8, 5.5).slice(0, 2).forEach((ln, li) => txtC(ln, cx + cw / 2, cy + 41 + li * 7, 5.5, c.col));
    wrapLines(c.desc, cw - 8, 4.5).slice(0, 4).forEach((ln, li) => txtC(ln, cx + cw / 2, cy + 60 + li * 5.8, 4.5, '#c8c0dc', '600'));
    txtC(c.tag, cx + cw / 2, cy + chh - 10, 4.5, c.col, '600');
    IN.hot.push({ id: 'tacticalPick', x: cx, y: cy, w: cw, h: chh, data: i });
  }
  if (SAVE.autoReward) {
    const k = clamp(tc.t / 1.15, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(px + 8, py + ph - 12, pw - 16, 3);
    ctx.fillStyle = '#ffd76a'; ctx.fillRect(px + 8, py + ph - 12, Math.round((pw - 16) * k), 3);
    txtC('자동 선택 중…', px + pw / 2, py + ph - 9.5, 4.5, '#ffe9a0', '600');
  } else {
    txtC('카드를 눌러 선택 (전투는 계속 진행)', px + pw / 2, py + ph - 9.5, 4.5, '#8a80a8', '600');
  }
  ctx.restore();
}

/* ═════════ 화면 그리기 ═════════ */
function drawBattleScene() {
  drawFieldBg();
  const b = G.battle;
  if (!b) return;
  // 유닛 정렬
  const units = b.units.slice().sort((a, c2) => a.y - c2.y);
  for (const u of units) if (!u.dead) drawUnit(u);
  for (const u of units) if (u.dead) drawUnit(u);
  drawProjectiles();
  drawFx();
  drawTexts();
  drawDrops();
  // 인트로
  if (b.introT > 0) {
    const k = 1 - b.introT / 1.1;
    ctx.globalAlpha = Math.min(1, b.introT * 2);
    txtC(b.mode === 'arena' ? 'VS ' + b.vsName : (b.info && b.info.isBoss ? 'BOSS · ' + b.info.boss.name : '스테이지 ' + b.stage), V.w / 2, LAYOUT.field.y + LAYOUT.field.h * 0.42, 10, b.info && b.info.isBoss ? '#ff7a5a' : '#ffe27a');
    ctx.globalAlpha = 1;
  }
  // 승패 표시
  if (b.over && G.msgT <= 0) {
    const win = b.result === 'win';
    ctx.globalAlpha = Math.min(0.9, b.overT || 0);
    txtC(win ? '승리' : '패배', V.w / 2, LAYOUT.field.y + LAYOUT.field.h * 0.5, 11, win ? '#ffe27a' : '#ff7a7a');
    ctx.globalAlpha = 1;
  }
}

/* ═════════ 클릭 처리 ═════════ */
function isOverlayOpen() {
  return !!(G.measure || G.recruitChar || G.rosterOpen || G.screen === 'roster' || G.screen === 'forge' || G.screen === 'arena');
}
function isScrollOverlay() {
  return !!(G.screen === 'roster' && G.selectedChar && !G.rosterOpen && !G.recruitChar && !G.measure);
}
function handleOverlayClick(p) {
  if (G.measure) return true;                 // 공명 연출 중에는 배경 클릭 무시
  if (!isOverlayOpen()) {
    if (G.tactical) return true;              // 전술 보상 카드는 카드를 눌러야 선택됨
    if (G.clearPopup) { G.clearPopup = null; SFX.tap(); return true; }
  }
  if (G.recruitChar) {                        // 영입 확인창: 바깥 클릭 = 취소
    const r = UI.overlayRect;
    if (r && (p.x < r.x || p.x > r.x + r.w || p.y < r.y || p.y > r.y + r.h)) { G.recruitChar = null; SFX.tap(); }
    return true;
  }
  if (!isOverlayOpen()) return false;
  const r = UI.overlayRect;
  const inside = r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  if (!inside) closeCurrentOverlay();          // 창 바깥(어두운 배경) 클릭 = 닫기
  return true;                                 // 창 안쪽 빈 곳 클릭은 전장/벤치로 통과시키지 않는다
}
function closeCurrentOverlay() {
  if (G.recruitChar) { G.recruitChar = null; SFX.tap(); return; }
  if (G.rosterOpen) { G.rosterOpen = false; G.screen = 'battle'; G.selectedChar = null; G.charFromRoster = false; SFX.tap(); return; }
  if (G.screen === 'roster') {
    // 캐릭터 상세 닫기 — 로스터에서 열었으면 로스터로, 벤치/전장에서 열었으면 전장으로
    G.selectedChar = null;
    if (G.charFromRoster) { G.charFromRoster = false; G.rosterOpen = true; G.screen = 'battle'; }
    else G.screen = 'battle';
    SFX.tap();
    return;
  }
  if (G.screen === 'forge') { G.screen = 'battle'; SFX.tap(); return; }
  if (G.screen === 'arena') {
    if (G.mode === 'arena') leaveArena(); else G.screen = 'battle';
    SFX.tap();
    return;
  }
  G.screen = 'battle'; G.modal = null; G.selectedChar = null; G.rosterOpen = false;
}
function leaveArena() {
  G.arenaResult = null; G.modal = null; G.mode = 'stage';
  if (G.stageBackup && !G.stageBackup.over) {
    G.battle = G.stageBackup; G.stageBackup = null;
    rescaleBattle();
  } else {
    G.stageBackup = null;
    startBattle('stage');
  }
  G.screen = 'battle';
}
function toggleSpeed() { G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 3 : 1; SFX.tap(); }
function onFieldClick(p) {
  if (isOverlayOpen() || G.modal) return;
  const b = G.battle;
  if (!b) return;
  // 유닛을 누르면 그 캐릭터 상세
  for (const u of b.units) {
    if (u.side !== 'ally' || u.dead || !u.charId) continue;
    if (Math.abs(p.x - u.x) < 13 && p.y > u.y - 44 && p.y < u.y + 6) {
      openChar(u.charId, false);
      return;
    }
  }
}
function openChar(charId, fromRoster) {
  G.screen = 'roster';
  G.selectedChar = charId;
  G.rosterOpen = false;
  G.charFromRoster = !!fromRoster;
  UI.charPage = 0;
  UI.charScroll = 0;
  SFX.tap();
}
/* 전투를 끊지 않고 출전 명단·장비 변화를 진행 중인 스테이지 전투에 바로 반영 */
function refreshBattleTeam() {
  const b = G.battle;
  if (!b || b.mode !== 'stage' || b.over) return;
  const field = LAYOUT.field;
  const team = SAVE.team.filter(id => CH_BY_ID[id]).slice(0, 8);
  const syn = synergyBonus(team);
  const kept = {};
  team.forEach(id => { kept[id] = true; });
  const old = {};
  for (const u of b.units) if (u.side === 'ally') old[u.charId] = u;
  const units = [];
  for (const u of b.units) {
    if (u.side !== 'ally') { units.push(u); continue; }
    if (!kept[u.charId]) continue;
    const idx = team.indexOf(u.charId);
    const fresh = makeAllyUnit(u.charId, idx, syn);
    if (!fresh) continue;
    const ratio = u.maxHp > 0 ? u.hp / u.maxHp : 1;
    u.slot = idx; u.key = fresh.key; u.name = fresh.name; u.tag = fresh.tag; u.role = fresh.role;
    u.atk = fresh.atk; u.range = fresh.range; u.cd = fresh.cd; u.speed = fresh.speed; u.ranged = fresh.ranged;
    u.asc = fresh.asc; u.crit = fresh.crit; u.dmgTakenMul = fresh.dmgTakenMul; u.syn = syn; u.baseName = fresh.baseName; u.lifesteal = fresh.lifesteal;
    u.maxHp = fresh.maxHp;
    if (!u.dead) u.hp = Math.max(1, Math.min(fresh.maxHp, Math.round(fresh.maxHp * ratio)));
    units.push(u);
  }
  team.forEach((id, i) => {
    if (old[id]) return;
    const nu = makeAllyUnit(id, i, syn);
    if (nu) { placeUnit(nu, i, field); units.push(nu); }
  });
  for (const u of units) {
    if (u.target && u.target.side === 'ally' && !kept[u.target.charId]) u.target = null;
  }
  for (const u of units) {
    if (u.side === 'ally' && !u.dead) {
      const p = slotPos('ally', u.slot, field);
      u.homeX = p.x; u.homeY = p.y;
    }
  }
  b.units = units;
  b.syn = syn;
  b.projectiles = b.projectiles.filter(p => !(p.owner && p.owner.side === 'ally' && !kept[p.owner.charId]));
}
function onUIClick(b) {
  if (!b) return;
  if (b.disabled) { SFX.deny(); return; }
  const id = b.id, d = b.data;
  // 캐릭터별 동적 버튼 id (deploy_<id>, release_<id>, unequip_<id>)
  if (id.indexOf('deploy_') === 0) { toggleDeploy(id.slice(7)); return; }
  if (id.indexOf('release_') === 0) {
    const cid = id.slice(8);
    releaseChar(cid);
    refreshBattleTeam();
    if (G.selectedChar === cid) closeCurrentOverlay();
    return;
  }
  if (id.indexOf('unequip_') === 0) {
    equipTo(id.slice(8), null);
    SFX.tap();
    refreshBattleTeam();
    return;
  }
  switch (id) {
    case 'forge': G.screen = 'forge'; G.rosterOpen = false; G.selectedChar = null; G.charFromRoster = false; UI.forgePage = 0; break;
    case 'roster': G.rosterOpen = true; G.screen = 'battle'; G.selectedChar = null; G.charFromRoster = false; break;
    case 'recruitChar': G.recruitChar = d; break;
    case 'recruitNo': G.recruitChar = null; break;
    case 'recruitHere': G.recruitChar = G.selectedChar; break;
    case 'recruitGo': {
      const cid = G.recruitChar;
      G.recruitChar = null;
      if (cid) { G.rosterOpen = false; G.selectedChar = null; G.screen = 'battle'; startRecruit(cid); }
      break;
    }
    case 'measureOk': {
      const cid = G.measure ? G.measure.charId : null;
      const grade = G.measure ? G.measure.grade : null;
      G.measure = null;
      if (cid && grade != null) {
        msg(CH_BY_ID[cid].name + ' 영입!', GRADES[grade].col, '공명 등급 ' + GRADES[grade].l);
        if (!G.battle || G.battle.mode !== 'stage') startBattle('stage');
        else refreshBattleTeam();
      }
      break;
    }
    case 'arena': G.screen = 'arena'; G.rosterOpen = false; G.selectedChar = null; break;
    case 'speed': toggleSpeed(); break;
    case 'close': closeCurrentOverlay(); break;
    case 'charSlot': openChar(d, !!b.fromRoster); break;
    case 'equipItem': equipTo(G.selectedChar, d); SFX.equip(); msg('장착 완료', '#8fdc6a'); refreshBattleTeam(); break;
    case 'iprev': UI.charPage = Math.max(0, UI.charPage - 1); UI.charScroll = 0; SFX.tap(); break;
    case 'inext': UI.charPage++; UI.charScroll = 0; SFX.tap(); break;
    case 'forgeItem': {
      const i = G.forgeSel.indexOf(d);
      if (i >= 0) G.forgeSel.splice(i, 1);
      else { G.forgeSel.push(d); if (G.forgeSel.length > 2) G.forgeSel.shift(); }
      SFX.tap();
      break;
    }
    case 'clear': G.forgeSel = []; SFX.tap(); break;
    case 'fuse': {
      const r = doFuse(G.forgeSel[0], G.forgeSel[1]);
      if (r) { G.forgeSel = []; G.forgeResult = Object.assign({ t: 0 }, r); refreshBattleTeam(); }
      else SFX.deny();
      break;
    }
    case 'selldup': {
      const counts = {};
      for (const it of SAVE.inv) counts[it.rarity] = (counts[it.rarity] || 0) + 1;
      for (let r = 0; r < 5; r++) {
        if ((counts[r] || 0) >= 2) {
          const two = SAVE.inv.filter(i => i.rarity === r).slice(0, 2);
          G.forgeSel = two.map(i => i.uid);
          break;
        }
      }
      SFX.tap();
      break;
    }
    case 'fprev': UI.forgePage = Math.max(0, UI.forgePage - 1); SFX.tap(); break;
    case 'fnext': UI.forgePage++; SFX.tap(); break;
    case 'oppNext': G.arenaOpp++; SFX.tap(); break;
    case 'fight': {
      if (G.mode === 'stage') G.stageBackup = (G.battle && !G.battle.over) ? G.battle : null;
      G.modal = null;
      G.mode = 'arena';
      G.screen = 'battle';
      startBattle('arena');
      SFX.tap();
      break;
    }
    case 'resultOk': leaveArena(); SFX.tap(); break;
    case 'clearOk': G.clearPopup = null; SFX.tap(); break;
    case 'tacticalPick': {
      if (!G.tactical) break;
      const tc = G.tactical;
      const idx = (typeof d === 'number') ? d : 0;
      applyTacticalChoice(tc.choices[idx], false);
      if (SFX.cardPick) SFX.cardPick();
      G.tactical = null;
      break;
    }
    case 'autoRewardToggle':
      SAVE.autoReward = !SAVE.autoReward; writeSave(); SFX.tap();
      msg(SAVE.autoReward ? '전술 보상 자동 선택 ON' : '전술 보상 수동 선택', SAVE.autoReward ? '#8fdc6a' : '#9fd0ff', SAVE.autoReward ? '1.2초 뒤 가장 좋은 카드 자동 선택' : '카드를 직접 눌러 선택');
      break;
    case 'recruitTicket': {
      const cid2 = G.recruitChar;
      G.recruitChar = null;
      if (cid2) { G.rosterOpen = false; G.selectedChar = null; G.screen = 'battle'; startRecruit(cid2, true); }
      break;
    }
  }
}
function toggleDeploy(charId) {
  if (!CH_BY_ID[charId] || gradeOf(charId) == null) { SFX.deny(); return; }
  const i = SAVE.team.indexOf(charId);
  if (i >= 0) { SAVE.team.splice(i, 1); }
  else if (SAVE.team.length < 8) { SAVE.team.push(charId); }
  else { SFX.deny(); msg('덱은 8명까지', '#ff9a9a'); return; }
  writeSave();
  SFX.tap();
  refreshBattleTeam();     // 전투를 끊지 않고 출전 명단만 바로 반영
}

/* ═════════ 루프 ═════════ */
let lastT = 0;
function update(dt) {
  G.t += dt;
  if (G.msgT > 0) G.msgT -= dt;
  for (const t of G.toast) t.t += dt;
  G.toast = G.toast.filter(t => t.t < 1.8);
  if (G.banner) { G.banner.t += dt; if (G.banner.t > 3.4) G.banner = null; }
  if (G.measure) {
    G.measure.t += dt;
    if (G.measure.phase === 'charge' && G.measure.t > 1.7) finishMeasure();
  }
  if (G.forgeResult) { G.forgeResult.t += dt; if (G.forgeResult.t > 2.2) G.forgeResult = null; }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 12);
  if (G.dim > 0) G.dim = Math.max(0, G.dim - dt * 1.55);
  if (G.whiteFlash > 0) G.whiteFlash = Math.max(0, G.whiteFlash - dt * 3.4);
  if (G.rewardFlash > 0) G.rewardFlash = Math.max(0, G.rewardFlash - dt * 2);
  if (G.ultBanner) {
    G.ultBanner.t += dt;
    if (G.ultBanner.t > G.ultBanner.dur) {
      G.ultBanner = G.ultQueue.length ? G.ultQueue.shift() : null;
      if (G.ultBanner) G.ultBanner.t = 0;
    }
  }
  updateRewards(dt);
  // 드롭 연출
  for (const d of G.drops) { d.t += dt; if (d.t > 0.85) d.done = true; }
  G.drops = G.drops.filter(d => !d.done);
  // 전투 진행 — 어떤 창(상세·로스터·합성·투기장·영입)을 열어도 배경의 방치 전투는 멈추지 않는다.
  if (G.battle) {
    if (!G.battle.over) {
      if (G.hitstop > 0) G.hitstop = Math.max(0, G.hitstop - dt);   // 히트스톱(짧은 정지 프레임)
      else for (let i = 0; i < G.speed; i++) updateBattle(dt);
    } else {
      G.battle.overT = (G.battle.overT || 0) + dt;
      if (G.auto && G.battle.overT > 1.5 && G.battle.mode === 'stage') startBattle('stage');
    }
  }
}
function draw() {
  IN.hot = [];
  const W = V.w, H = V.h;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#08060e';
  ctx.fillRect(0, 0, W, H);
  UI.overlayRect = null;
  const sh = G.shake;
  ctx.save();
  if (sh > 0.2) ctx.translate(rand(-sh, sh), rand(-sh, sh));
  drawBattleScene();
  ctx.restore();
  // 궁극기 연출: 화면이 살짝 어두워진 채로 이름·스킬명이 번쩍
  if (G.dim > 0.01) { ctx.fillStyle = 'rgba(8,5,18,' + Math.min(0.6, G.dim * 0.55) + ')'; ctx.fillRect(0, 0, W, H); }
  drawHUD();
  drawBench();
  if (G.whiteFlash > 0.01) { ctx.fillStyle = 'rgba(255,250,235,' + Math.min(0.5, G.whiteFlash * 0.6) + ')'; ctx.fillRect(0, 0, W, H); }
  drawUltBanner();
  const preOverlayHot = IN.hot.length;
  let baseOverlay = false;
  if (G.rosterOpen) { drawRoster(); baseOverlay = true; }
  else if (G.screen === 'roster' && G.selectedChar) { drawCharModal(G.selectedChar); baseOverlay = true; }
  else if (G.screen === 'forge') { drawForge(); baseOverlay = true; }
  else if (G.screen === 'arena') { drawArena(); baseOverlay = true; }
  let overlayFrom = baseOverlay ? preOverlayHot : -1;
  if (G.recruitChar && !G.measure) {
    overlayFrom = baseOverlay ? IN.hot.length : preOverlayHot;
    UI.overlayRect = null;
    drawRecruitConfirm();
    baseOverlay = true;
  }
  if (G.measure) {
    overlayFrom = IN.hot.length;
    UI.overlayRect = null;
    drawMeasure();
    baseOverlay = true;
  }
  if (!baseOverlay) {
    // 보상 팝업은 벤치 버튼을 막지 않는다 (팝업 버튼이 나중에 등록되어 위에서 우선 처리)
    if (G.tactical) { UI.overlayRect = null; drawTacticalPopup(); }
    else if (G.clearPopup) { UI.overlayRect = null; drawClearPopup(); }
  }
  IN.overlayHotFrom = baseOverlay ? overlayFrom : -1;
  drawToast();
  drawBanner();
  IN.hotPrev = IN.hot;
}
function loop(ts) {
  if (!lastT) lastT = ts;
  let dt = (ts - lastT) / 1000;
  lastT = ts;
  dt = Math.min(0.05, Math.max(0, dt));
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

/* ═════════ 부트 ═════════ */
function boot() {
  resize();
  applyOffline();
  G.stage = SAVE.stage || 1;
  startBattle('stage');
  requestAnimationFrame(loop);
}
window.addEventListener('load', boot);
if (document.readyState === 'complete') boot();
