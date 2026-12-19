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
    asc, sil: !!opt.silhouette, flash: 0, front: true,
    aura: (asc && c.hidden && c.hidden.aura) || opt.aura || null,
    noShadow: true
  });
}
/* ═════════ NEW 배지 · 궁극기 컷인 이미지 ═════════ */
function drawNewBadge(x, y, size, t) {
  const w = size * 2.15, h = size * 0.92;
  const pulse = 0.72 + 0.28 * Math.sin((t || G.t) * 6.2);
  ctx.save();
  // 반짝이는 금색 테두리
  ctx.globalAlpha = 0.35 * pulse;
  ctx.fillStyle = '#ffe27a';
  ctx.fillRect(x - 1.4, y - 1.4, w + 2.8, h + 2.8);
  ctx.globalAlpha = 1;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#ff4a4a'); g.addColorStop(0.55, '#ff9a2a'); g.addColorStop(1, '#ffd76a');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.35 * pulse) + ')';
  ctx.fillRect(x, y, w, 0.8);
  ctx.fillStyle = '#2a0a10';
  const fs = h * 0.72;
  ctx.font = '900 ' + fs + 'px ' + FONT_STACK;
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText('NEW', x + w / 2, y + (h - fs) / 2 - 0.2);
  // 반짝임
  ctx.fillStyle = '#fffbe0';
  const sx = x + (w * ((G.t * 0.55) % 1)), sy = y + h * 0.2;
  ctx.globalAlpha = 0.85 * pulse;
  ctx.fillRect(sx, sy, 1.2, 1.2);
  ctx.restore();
}
const CUTIN = { img: {}, masked: {} };
function cutinImage(id) {
  let im = CUTIN.img[id];
  if (!im) {
    im = new Image();
    im.src = 'assets/cutins/' + id + '.webp';
    CUTIN.img[id] = im;
  }
  return im;
}
/* 좌우 경계를 부드럽게 지우는 마스크 캔버스 */
function cutinMasked(id, sideKey) {
  const key = id + '|' + sideKey;
  if (CUTIN.masked[key]) return CUTIN.masked[key];
  const im = cutinImage(id);
  if (!im.complete || !im.naturalWidth) return null;
  const cw = 320, ch = 180;
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0, cw, ch);
  x.globalCompositeOperation = 'destination-out';
  const g = x.createLinearGradient(0, 0, cw, 0);
  if (sideKey === 'right') { g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.34, 'rgba(0,0,0,0.15)'); g.addColorStop(0.62, 'rgba(0,0,0,0)'); }
  else if (sideKey === 'left') { g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.38, 'rgba(0,0,0,0.15)'); g.addColorStop(0.66, 'rgba(0,0,0,1)'); }
  else { g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.12, 'rgba(0,0,0,0)'); g.addColorStop(0.88, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); }
  x.fillStyle = g; x.fillRect(0, 0, cw, ch);
  const gv = x.createLinearGradient(0, 0, 0, ch);
  gv.addColorStop(0, 'rgba(0,0,0,1)'); gv.addColorStop(0.1, 'rgba(0,0,0,0)'); gv.addColorStop(0.9, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = gv; x.fillRect(0, 0, cw, ch);
  CUTIN.masked[key] = c;
  return c;
}
/* 직업별 궁극기 컷인 연출 배치 */
const CUTIN_ROLE = {
  warrior: { side: 'right', y: 0.5, scale: 1.12, rot: -0.05, dur: 0.95 },
  tank: { side: 'right', y: 0.55, scale: 1.16, rot: 0.03, dur: 1.0 },
  assassin: { side: 'center', y: 0.42, scale: 1.02, rot: 0.0, dur: 0.8 },
  archer: { side: 'topRight', y: 0.16, scale: 0.9, rot: -0.06, dur: 0.8 },
  mage: { side: 'center', y: 0.38, scale: 1.12, rot: 0, dur: 1.05 },
  healer: { side: 'topCenter', y: 0.14, scale: 1.0, rot: 0, dur: 1.05 }
};
function cutinRoleOf(c) {
  if (!c) return 'warrior';
  if (isHealerChar(c)) return 'healer';
  if (c.role === '탱커') return 'tank';
  if (c.role === '암살자') return 'assassin';
  if (c.role === '궁수') return 'archer';
  if (c.role === '마법사') return 'mage';
  return 'warrior';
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
    const ang = p.ang != null ? p.ang : Math.atan2(p.vy, p.vx);
    const col = p.col || (p.kind === 'fire' ? '#ff7a2a' : p.kind === 'ice' ? '#7fd8ff' : p.kind === 'holy' ? '#ffe27a' : p.kind === 'moon' ? '#bfe8ff' : p.kind === 'pumpkin' ? '#ff9a2a' : p.kind === 'dark' ? '#b26bf0' : p.kind === 'gun' ? '#ffe27a' : '#e8dcc0');
    // ── 잔상 트레일 (lighter) ──
    if (p.trail && p.trail.length > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < p.trail.length; i++) {
        const q = p.trail[i];
        const a2 = (i + 1) / p.trail.length;
        const rr = (1.4 + a2 * (p.kind === 'fire' ? 4.2 : 2.6));
        const g = ctx.createRadialGradient(q.x, q.y, 0.2, q.x, q.y, rr * 2.4);
        g.addColorStop(0, hexA('#ffffff', 0.5 * a2));
        g.addColorStop(0.4, hexA(col, 0.55 * a2));
        g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(q.x - rr * 2.4, q.y - rr * 2.4, rr * 4.8, rr * 4.8);
      }
      ctx.restore();
    }
    if (p.kind === 'arrow' || p.kind === 'moon') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
      // 빛나는 화살
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createLinearGradient(-16, 0, 8, 0);
      gg.addColorStop(0, hexA(col, 0)); gg.addColorStop(0.7, hexA(col, 0.75)); gg.addColorStop(1, '#ffffff');
      ctx.strokeStyle = gg; ctx.lineWidth = p.kind === 'moon' ? 2.6 : 1.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(4, 0); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#f0e4c8'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(5, 0); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(3.5, -2.2); ctx.lineTo(3.5, 2.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-11.5, -2.4); ctx.lineTo(-6.2, 0); ctx.lineTo(-11.5, 2.4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (p.kind === 'gun') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
      ctx.globalCompositeOperation = 'lighter';
      const g2 = ctx.createLinearGradient(-14, 0, 6, 0);
      g2.addColorStop(0, hexA(col, 0)); g2.addColorStop(1, '#fff8c0');
      ctx.strokeStyle = g2; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(2, -0.9, 4, 1.8);
      ctx.restore();
    } else {
      // 마법 코어: 회전 코어 + 꼬리 파티클
      const rr = p.kind === 'fire' ? 5.4 : p.kind === 'ice' ? 4.2 : 4.6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, rr * 2.6);
      gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.4, hexA(col, 0.95)); gg.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = gg; ctx.fillRect(p.x - rr * 2.6, p.y - rr * 2.6, rr * 5.2, rr * 5.2);
      // 회전 코어 링
      const spin = (p.t || 0) * 12 + (p.spin || 0);
      ctx.strokeStyle = hexA('#ffffff', 0.85); ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, rr * 1.5, rr * 0.7, spin, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = hexA(col, 0.9); ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, rr * 1.2, rr * 1.5, -spin * 1.4, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      if (p.kind === 'ice') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(spin);
        ctx.fillStyle = '#e8f8ff'; ctx.beginPath(); ctx.moveTo(0, -3.6); ctx.lineTo(2, 0); ctx.lineTo(0, 3.6); ctx.lineTo(-2, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      if (p.kind === 'pumpkin') {
        ctx.fillStyle = '#ff9a2a'; ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2a1408'; ctx.fillRect(p.x - 1.7, p.y - 1.1, 1, 1); ctx.fillRect(p.x + 0.8, p.y - 1.1, 1, 1);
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
    if (f.kind === 'hitSpark') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const col0 = f.col || '#ffe9a0';
      const rr = (f.r || 11) * (0.5 + k * 1.1);
      const gg = ctx.createRadialGradient(f.x, f.y, 0.5, f.x, f.y, rr * 1.6);
      gg.addColorStop(0, hexA('#ffffff', a)); gg.addColorStop(0.45, hexA(col0, a * 0.8)); gg.addColorStop(1, hexA(col0, 0));
      ctx.fillStyle = gg; ctx.fillRect(f.x - rr * 1.7, f.y - rr * 1.7, rr * 3.4, rr * 3.4);
      for (let i = 0; i < 7; i++) {
        const aa = (f.seed || 0) + i * 0.9;
        const dd = rr * (0.6 + hash(i, f.seed) * 1.5);
        ctx.fillStyle = i % 2 ? '#ffffff' : col0;
        ctx.fillRect(f.x + Math.cos(aa) * dd, f.y + Math.sin(aa) * dd * 0.85, 1.7, 1.7);
      }
      ctx.restore();
    } else if (f.kind === 'critRing') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const rr = (f.r || 22) * (0.5 + k * 1.2);
      ctx.strokeStyle = hexA('#ffe27a', a); ctx.lineWidth = 2.4 * a + 0.6;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, rr, rr * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = hexA('#ffffff', a * 0.8); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, rr * 0.7, rr * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (f.kind === 'sigil') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const rr = (f.r || 20) * (0.5 + k * 0.7) * (f.big ? 2.4 : 1);
      const col0 = f.col || '#b26bf0';
      ctx.strokeStyle = hexA(col0, a * 0.95); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, rr, rr * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = hexA(col0, a * 0.55); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, rr * 0.72, rr * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
      const rot = (f.t * 3) % (Math.PI * 2);
      const n = f.big ? 5 : 6;
      for (let i = 0; i < n; i++) {
        const aa = rot + i * Math.PI * 2 / n;
        ctx.fillStyle = hexA('#ffffff', a * 0.9);
        ctx.fillRect(f.x + Math.cos(aa) * rr - 1, f.y + Math.sin(aa) * rr * 0.42 - 1, 2, 2);
      }
      if (f.big) {
        ctx.strokeStyle = hexA(col0, a * 0.7); ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i <= 5; i++) {
          const aa = rot * 0.6 + (i * 2 % 5) * Math.PI * 2 / 5;
          const px2 = f.x + Math.cos(aa) * rr * 0.9, py2 = f.y + Math.sin(aa) * rr * 0.38;
          i ? ctx.lineTo(px2, py2) : ctx.moveTo(px2, py2);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else if (f.kind === 'healPillar') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const col0 = f.col || '#7cf07c';
      const w = 7 + Math.sin(f.t * 12) * 1.2, hgt = 58;
      const g2 = ctx.createLinearGradient(f.x, f.y, f.x, f.y - hgt);
      g2.addColorStop(0, hexA(col0, 0.55 * a)); g2.addColorStop(0.6, hexA(col0, 0.22 * a)); g2.addColorStop(1, hexA(col0, 0));
      ctx.fillStyle = g2; ctx.fillRect(f.x - w / 2, f.y - hgt, w, hgt);
      ctx.fillStyle = hexA('#ffffff', 0.5 * a); ctx.fillRect(f.x - 1, f.y - hgt, 2, hgt);
      ctx.restore();
    } else if (f.kind === 'healPlus') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const col0 = f.col || '#7cf07c';
      for (let i = 0; i < 6; i++) {
        const aa = (f.seed || 0) + i * 1.05;
        const px2 = f.x + Math.cos(aa) * (5 + k * 9);
        const py2 = f.y - k * (26 + i * 3) + Math.sin(aa) * 2;
        ctx.fillStyle = hexA(i % 2 ? '#ffffff' : col0, a);
        ctx.fillRect(px2 - 1.5, py2, 3, 1.2);
        ctx.fillRect(px2 - 0.6, py2 - 0.9, 1.2, 3);
      }
      ctx.restore();
    } else if (f.kind === 'ultAura') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const col0 = f.col || '#ffd76a';
      const rr = 16 + k * 30;
      for (let i = 0; i < 3; i++) {
        const r2 = rr - i * 7; if (r2 <= 2) continue;
        ctx.strokeStyle = hexA(col0, a * (0.75 - i * 0.18)); ctx.lineWidth = 2 - i * 0.5;
        ctx.beginPath(); ctx.ellipse(f.x, f.y + 2, r2, r2 * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (let i = 0; i < 10; i++) {
        const aa = i * 0.63 + f.t * 2;
        const px2 = f.x + Math.cos(aa) * (12 + k * 16), py2 = f.y - k * 26 - (i % 3) * 5;
        ctx.fillStyle = hexA(i % 2 ? '#ffffff' : col0, a * 0.85);
        ctx.fillRect(px2, py2, 1.6, 1.6);
      }
      ctx.restore();
    } else if (f.kind === 'whirl') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const col0 = f.col || '#ffffff';
      const rr = (f.r || 60), rot = f.t * 9;
      for (let s2 = 0; s2 < 3; s2++) {
        ctx.strokeStyle = hexA(s2 === 1 ? '#ffffff' : col0, a * (0.85 - s2 * 0.2));
        ctx.lineWidth = (3.4 - s2) * a + 0.6;
        ctx.beginPath();
        for (let i = 0; i <= 26; i++) {
          const tt = i / 26;
          const aa = rot + s2 * 2.1 + tt * 2.6;
          const r2 = rr * tt * (1 - k * 0.25);
          const px2 = f.x + Math.cos(aa) * r2, py2 = f.y + Math.sin(aa) * r2 * 0.5;
          i ? ctx.lineTo(px2, py2) : ctx.moveTo(px2, py2);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else if (f.kind === 'xcross') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const col0 = f.col || '#ffffff';
      const rr = (f.r || 70) * (0.35 + k * 0.75);
      for (const sgn of [-1, 1]) {
        ctx.strokeStyle = hexA(col0, a * 0.9); ctx.lineWidth = 4.2 * (1 - k * 0.5);
        ctx.beginPath(); ctx.moveTo(f.x - rr, f.y - sgn * rr * 0.55); ctx.lineTo(f.x + rr, f.y + sgn * rr * 0.55); ctx.stroke();
        ctx.strokeStyle = hexA('#ffffff', a * 0.95); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(f.x - rr, f.y - sgn * rr * 0.53); ctx.lineTo(f.x + rr, f.y + sgn * rr * 0.53); ctx.stroke();
      }
      ctx.restore();
    } else if (f.kind === 'moonArrow' || f.kind === 'pierce') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const col0 = f.col || '#cfe8ff';
      const head = k;
      const x1 = f.x0 + (f.x1 - f.x0) * head, y1 = f.y0 + (f.y1 - f.y0) * head;
      const tail = Math.max(0, head - 0.45);
      const x0 = f.x0 + (f.x1 - f.x0) * tail, y0 = f.y0 + (f.y1 - f.y0) * tail;
      const g2 = ctx.createLinearGradient(x0, y0, x1, y1);
      g2.addColorStop(0, hexA(col0, 0)); g2.addColorStop(0.7, hexA(col0, 0.8 * a)); g2.addColorStop(1, '#ffffff');
      ctx.strokeStyle = g2; ctx.lineWidth = f.kind === 'pierce' ? 3.2 : 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x1, y1, 2.2 * (1 - k * 0.6), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (f.kind === 'impact') {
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
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = f.col || '#ffffff'; ctx.lineWidth = 3.6 * a + 0.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-rr * 0.25, 0, rr, -0.95 + k * 0.5, 0.95 + k * 0.5); ctx.stroke();
      ctx.strokeStyle = hexA(f.col || '#ffffff', 0.3 * a); ctx.lineWidth = 7 * a + 1.5;
      ctx.beginPath(); ctx.arc(-rr * 0.25, 0, rr, -0.95 + k * 0.5, 0.95 + k * 0.5); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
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
          ctx.globalCompositeOperation = 'lighter';
          const rr = (f.r || 12) * 1.9;
          const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rr);
          g.addColorStop(0, '#fffbe0'); g.addColorStop(0.28, '#ffe27a'); g.addColorStop(0.55, hexA(col, 0.95)); g.addColorStop(1, hexA(col, 0));
          ctx.fillStyle = g; ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
          // 꼬리 불티
          for (let i = 0; i < 6; i++) {
            const tt = i / 6;
            ctx.fillStyle = hexA(i % 2 ? '#ffe27a' : col, 0.5 * (1 - tt));
            const tx = cx - 14 - tt * 26 + Math.sin(i * 2 + f.t * 9) * 4, ty = cy - 26 - tt * 26;
            ctx.fillRect(tx, ty, 2.4 - tt * 1.2, 2.4 - tt * 1.2);
          }
          ctx.globalCompositeOperation = 'source-over';
          // 뜨거운 암석 핵
          ctx.fillStyle = '#7a3418'; ctx.beginPath(); ctx.arc(cx, cy, (f.r || 12) * 0.34, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd35a'; ctx.fillRect(cx - 1.4, cy - 1.4, 2, 2);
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

/* ═════════ 바닥 드롭 (디아블로식 파밍 연출) ═════════ */
function drawLoot() {
  if (!G.loot || !G.loot.length) return;
  for (const l of G.loot) {
    const t = l.t;
    const bounce = t < 0.45 ? Math.abs(Math.sin(t * 13)) * (1 - t / 0.45) * 9 : 0;
    const y = l.y - bounce;
    const k = l.absorbed ? 1 - Math.min(1, l.absorbT / 0.34) : 1;
    ctx.save();
    // 등급 컬러 빛기둥 (희귀 이상 · ★전용)
    if (l.beam && !l.absorbed) {
      const hgt = l.sig ? 62 : 30 + l.rarity * 7;
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createLinearGradient(l.x, y, l.x, y - hgt);
      gg.addColorStop(0, hexA(l.col, 0.55 * k));
      gg.addColorStop(0.55, hexA(l.col, 0.22 * k));
      gg.addColorStop(1, hexA(l.col, 0));
      ctx.fillStyle = gg;
      const w = 4 + l.rarity * 1.6 + (l.sig ? 4 : 0);
      ctx.fillRect(l.x - w / 2, y - hgt, w, hgt);
      ctx.fillStyle = hexA(l.col, 0.9 * k);
      ctx.fillRect(l.x - 0.7, y - hgt * 0.9, 1.4, hgt * 0.9);
      // 바닥 링
      const rr = 6 + Math.sin(t * 5 + l.seed) * 1.4;
      ctx.strokeStyle = hexA(l.col, 0.7 * k);
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(l.x, l.y + 1, rr + 3, (rr + 3) * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
    // 아이콘
    ctx.globalAlpha = Math.max(0, k);
    if (l.kind === 'gold') {
      ctx.drawImage(SPR.coin, l.x - 5, y - 5, 10, 10);
      ctx.drawImage(SPR.coin, l.x - 9, y - 1, 7, 7);
    } else if (l.kind === 'essence') {
      const g2 = ctx.createRadialGradient(l.x, y, 1, l.x, y, 8);
      g2.addColorStop(0, '#ffffff'); g2.addColorStop(0.45, '#d38bff'); g2.addColorStop(1, 'rgba(160,60,255,0)');
      ctx.fillStyle = g2; ctx.fillRect(l.x - 8, y - 8, 16, 16);
      ctx.fillStyle = '#e8c8ff'; ctx.fillRect(l.x - 2, y - 3, 4, 6);
    } else if (l.kind === 'ticket') {
      ctx.fillStyle = '#ffd76a'; ctx.fillRect(l.x - 6, y - 4, 12, 8);
      ctx.fillStyle = '#b8862a'; ctx.fillRect(l.x - 1, y - 4, 1.4, 8);
    } else if (l.item) {
      ctx.drawImage(getItemSpriteO(l.item), l.x - 7, y - 7, 14, 14);
    }
    // 반짝임 입자
    if (!l.absorbed) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = hexA(l.col, 0.8);
      for (let i = 0; i < 3; i++) {
        const a = t * 3 + i * 2.1 + l.seed;
        ctx.fillRect(l.x + Math.cos(a) * 9, y - 3 + Math.sin(a * 1.4) * 6, 1.4, 1.4);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    // ★전용 강조 문구
    if (l.sig && !l.absorbed && t > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (t - 0.15) * 4);
      txtC('★ 전용 무기!', l.x, y - 26, 5.6, '#ffe27a');
      ctx.restore();
    }
  }
}

/* ═════════ HUD ═════════ */
function speakerIcon(x, y, on, size) {
  const k = (size || 8) / 8;
  ctx.fillStyle = on ? '#e8e0f4' : '#6a6080';
  ctx.fillRect(x, y + 2 * k, 2 * k, 4 * k);
  ctx.beginPath();
  ctx.moveTo(x + 2 * k, y + 2 * k); ctx.lineTo(x + 5 * k, y); ctx.lineTo(x + 5 * k, y + 8 * k); ctx.lineTo(x + 2 * k, y + 6 * k);
  ctx.closePath(); ctx.fill();
  if (on) {
    ctx.strokeStyle = '#e8e0f4'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(x + 5 * k, y + 4 * k, 3 * k, -0.8, 0.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 5 * k, y + 4 * k, 5 * k, -0.8, 0.8); ctx.stroke();
  } else {
    ctx.strokeStyle = '#ff7a7a'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(x + 6.5 * k, y + 1.5 * k); ctx.lineTo(x + 10 * k, y + 6.5 * k); ctx.stroke();
  }
}
function drawUltStrip() {
  const W = V.w, y = LAYOUT.hud - 12, h = 11;
  const b = G.battle;
  const allies = b ? b.units.filter(u => u.side === 'ally' && !u.dead && u.charId) : [];
  const n = Math.max(allies.length, 1);
  const autoBtnW = LAYOUT.portrait ? 0 : 34;
  const leftW = W - autoBtnW - (autoBtnW ? 4 : 2);
  const cw = Math.min(30, (leftW - 4) / n);
  ctx.save();
  ctx.fillStyle = 'rgba(8,6,14,0.72)';
  ctx.fillRect(0, y, leftW, h);
  allies.forEach((u, i) => {
    const c = CH_BY_ID[u.charId]; if (!c) return;
    const x = 2 + i * cw;
    const k = clamp((u.mana || 0) / (u.manaMax || 100), 0, 1);
    const ready = k >= 1;
    const pulse = ready ? 0.62 + 0.38 * Math.sin(G.t * 9 + i) : 0;
    ctx.fillStyle = ready ? hexA(c.ult && c.ult.col || '#ffd76a', 0.22 + pulse * 0.3) : 'rgba(24,20,38,0.9)';
    ctx.fillRect(x, y + 1, cw - 1.5, h - 2);
    // 게이지
    ctx.fillStyle = ready ? (c.ult && c.ult.col || '#ffd76a') : '#4f9dff';
    ctx.fillRect(x + 0.6, y + h - 3.4, (cw - 3) * k, 2);
    // 아이콘(정면 도트 축소)
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y + 1, cw - 1.5, h - 2); ctx.clip();
    ART.drawFighter(ctx, c, { x: x + (cw - 1.5) / 2, y: y + h - 0.2, s: 0.34, facing: 1, t: 0.4 + i, anim: 'idle', front: true, noShadow: true });
    ctx.restore();
    if (ready) {
      ctx.strokeStyle = hexA(c.ult && c.ult.col || '#ffd76a', 0.55 + pulse * 0.45);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 1.5, cw - 2.5, h - 3);
    }
    IN.hot.push({ id: 'ult_' + u.charId, x: x, y: y, w: cw - 1.5, h: h, data: u.charId });
  });
  if (!autoBtnW) { ctx.restore(); return; }
  // 자동 궁극기 토글
  const ax = W - autoBtnW - 1;
  const on = !!SAVE.autoUlt;
  ctx.fillStyle = on ? 'rgba(255,196,80,0.22)' : 'rgba(24,20,38,0.92)';
  ctx.fillRect(ax, y + 1, autoBtnW, h - 2);
  ctx.strokeStyle = on ? '#ffd76a' : '#4a4460'; ctx.lineWidth = 0.8;
  ctx.strokeRect(ax + 0.4, y + 1.4, autoBtnW - 0.8, h - 2.8);
  txtC('자동궁 ' + (on ? 'ON' : 'OFF'), ax + autoBtnW / 2, y + 2.2, 4.6, on ? '#ffe9a0' : '#8a80a8');
  IN.hot.push({ id: 'autoUlt', x: ax, y: y + 1, w: autoBtnW, h: h - 2 });
  ctx.restore();
}
function drawHUD() {
  const W = V.w;
  const hudH = LAYOUT.hud;
  panel(0, 0, W, hudH, { bg: 'rgba(10,8,16,0.95)', border: '#2e2842', inner: false });
  const info = G.mode === 'arena' ? null : stageInfo(G.stage);
  // ── 좌: 스테이지 · 진행 ──
  txt('S' + G.stage, 5, 2, 10, '#ffd76a');
  txt('최고 ' + SAVE.best, 5 + measure('S' + G.stage, 10) + 4, 6, 5, '#9a90b8', 'left', '600');
  if (G.battle && G.battle.info) {
    const alive = G.battle.units.filter(u => u.side === 'enemy' && !u.dead).length;
    const total = G.battle.units.filter(u => u.side === 'enemy').length || 1;
    const k = 1 - alive / total;
    const bw = Math.min(56, W * 0.24);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(5, 17, bw, 2.5);
    ctx.fillStyle = G.battle.info.isBoss ? '#ff7a3a' : '#5fd36a';
    ctx.fillRect(5, 17, Math.round(bw * k), 2.5);
    txt('처치 ' + (total - alive) + '/' + total, 5 + bw + 3, 15, 4.6, '#9a90b8', 'left', '600');
  }
  // ── 우: 골드 · 음소거/볼륨 ──
  const goldStr = SAVE.gold.toLocaleString();
  const gx = W - 5 - measure(goldStr, 7.5);
  ctx.drawImage(SPR.coin, gx - 10, 2, 8, 8);
  txt(goldStr, W - 5, 2, 7.5, '#ffd76a', 'right');
  // 볼륨 버튼 (가로 화면 전용 — 세로는 하단 바에 소리 버튼)
  if (!LAYOUT.portrait) {
  const vx = W - 16, vy = 13;
  ctx.fillStyle = 'rgba(30,26,46,0.95)'; ctx.fillRect(vx - 1, vy - 1, 15, 12);
  ctx.strokeStyle = SFX.muted ? '#a06a80' : '#5a6a9a'; ctx.lineWidth = 0.7;
  ctx.strokeRect(vx - 0.4, vy - 0.4, 14, 11);
  speakerIcon(vx + 1.5, vy + 2, !SFX.muted && SFX.volume > 0.02, 8);
  IN.hot.push({ id: 'audioPanel', x: vx - 1, y: vy - 1, w: 15, h: 12 });
  if (!SFX.muted) txt(Math.round(SFX.volume * 100) + '', vx + 11, vy + 2, 4.4, '#9fd0ff', 'left', '600');
  }
  // ── 중앙: 스테이지명 / 보스 ──
  const bossU = G.battle ? G.battle.units.find(u => u.isBoss && !u.dead) : null;
  if (G.mode === 'arena') {
    txtC('투기장 · ' + (G.battle ? G.battle.vsName : ''), W / 2, 1, 6.5, '#b26bf0');
    txtC(RANKS[Math.min(RANKS.length - 1, Math.floor(SAVE.rank / 100))] + ' ' + SAVE.rank + '점', W / 2, 9, 5, '#d8c8f0', '600');
  } else if (bossU) {
    const bw = Math.min(W - 120, 150), bx = (W - bw) / 2, by = 3;
    txtC(bossU.name, W / 2, by - 1, 6, '#ffb0a0');
    ctx.fillStyle = 'rgba(6,4,10,0.94)'; ctx.fillRect(bx - 1, by + 8, bw + 2, 6);
    ctx.fillStyle = '#2a0d10'; ctx.fillRect(bx, by + 9, bw, 4);
    const k = clamp(bossU.hp / bossU.maxHp, 0, 1);
    ctx.fillStyle = '#ff6a3a'; ctx.fillRect(bx, by + 9, Math.round(bw * k), 4);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(bx, by + 9, Math.round(bw * k), 1);
  } else if (info) {
    txtC(info.name, W / 2, 2, 7, '#e8e0f4');
    txtC('자동 전투 ' + (G.auto ? 'ON' : 'OFF') + ' · E~SSS+ 공명', W / 2, 11.5, 4.6, G.auto ? '#8fdc6a' : '#8a80a8', '600');
  }
  drawUltStrip();
  if (G.audioOpen) drawAudioPanel();
}
function drawAudioPanel() {
  const pw = 132, ph = 46;
  const px = Math.min(V.w - pw - 4, V.w - pw - 3), py = LAYOUT.hud + 3;
  panel(px, py, pw, ph, { bg: 'rgba(12,10,22,0.98)', border: '#7c6aa8' });
  txt('사운드', px + 5, py + 3, 6, '#ffd76a');
  btn('mute', px + pw - 40, py + 2, 36, 10, SFX.muted ? '음소거 ON' : '음소거 OFF', { size: 4.6, bg: SFX.muted ? '#3a2030' : '#20283a', border: SFX.muted ? '#c06a7a' : '#5a6a9a' });
  const steps = [0, 20, 40, 60, 80, 100];
  const bw = (pw - 14) / steps.length;
  steps.forEach((v, i) => {
    const on = Math.abs(SFX.volume * 100 - v) < 11 && !SFX.muted;
    const x = px + 6 + i * bw;
    ctx.fillStyle = on ? 'rgba(120,180,255,0.35)' : 'rgba(30,26,46,0.95)';
    ctx.fillRect(x, py + 16, bw - 2, 11);
    ctx.strokeStyle = on ? '#8fd0ff' : '#413a5c'; ctx.lineWidth = 0.7;
    ctx.strokeRect(x + 0.4, py + 16.4, bw - 2.8, 10.2);
    txtC(v + '', x + (bw - 2) / 2, py + 18, 4.6, on ? '#dff0ff' : '#8a80a8', '600');
    IN.hot.push({ id: 'volStep', x: x, y: py + 16, w: bw - 2, h: 11, data: v });
  });
  txt('볼륨 ' + Math.round(SFX.volume * 100) + '% · 저장됨', px + 6, py + 31, 4.6, '#9a90b8', 'left', '600');
  btn('audioClose', px + pw - 26, py + ph - 12, 22, 9, '닫기', { size: 4.6 });
}

/* ═════════ 덱(벤치) 패널 ═════════ *//* ═════════ 덱(벤치) 패널 ═════════ */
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
  panel(b.x, b.y, b.w, b.h, { bg: 'rgba(10,8,16,0.97)', border: '#2e2842', inner: false });
  const slots = [];
  for (let i = 0; i < 8; i++) slots.push(SAVE.team[i] || null);
  if (LAYOUT.portrait) {
    // ── 세로 모바일: 2줄 슬림 바 + 버튼 한 줄 ──
    const btnH = 12, headH = 12;
    const gy = b.y + headH + 1;
    const rows = 2, cols = 4;
    const ch = (b.h - headH - btnH - 4) / rows;
    const cw = b.w / cols;
    txt(fitText('덱 ' + SAVE.team.length + '/8', b.w - 96, 5.5), b.x + 5, b.y + 3, 5.5, '#e8e0f4');
    let bx = b.x + b.w - 4 - 24 * 4 - 6;
    const bw = 24;
    btn('roster', bx, b.y + 2, bw, 9, '도감', { size: 4.6 }); bx += bw + 2;
    btn('forge', bx, b.y + 2, bw, 9, '합성', { size: 4.6 }); bx += bw + 2;
    btn('arena', bx, b.y + 2, bw, 9, '투기장', { size: 4.2 }); bx += bw + 2;
    btn('speed', bx, b.y + 2, bw, 9, 'x' + G.speed, { size: 4.8, bg: '#2a2240' });
    for (let i = 0; i < 8; i++) {
      const cx = b.x + (i % cols) * cw, cy = gy + Math.floor(i / cols) * ch;
      drawBenchSlot(i, slots[i], cx, cy, cw, ch);
    }
    let x = b.x + 4;
    const y = b.y + b.h - btnH;
    const w4 = (b.w - 8 - 6) / 4;
    btn('autoEquip', x, y, w4, btnH - 1, '자동장착 ' + (SAVE.autoEquip ? 'ON' : 'OFF'), { size: 4.2, bg: SAVE.autoEquip ? '#1e3020' : '#241d36', border: SAVE.autoEquip ? '#5fbf6a' : '#4a4460', col: SAVE.autoEquip ? '#c8ffc8' : '#a89cc8' }); x += w4 + 2;
    btn('autoDeploy', x, y, w4, btnH - 1, '자동편성 ' + (SAVE.autoDeploy ? 'ON' : 'OFF'), { size: 4.2, bg: SAVE.autoDeploy ? '#1e3020' : '#241d36', border: SAVE.autoDeploy ? '#5fbf6a' : '#4a4460', col: SAVE.autoDeploy ? '#c8ffc8' : '#a89cc8' }); x += w4 + 2;
    btn('summon', x, y, w4, btnH - 1, '소환', { size: 4.6, bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff' }); x += w4 + 2;
    btn('audioPanel', x, y, w4, btnH - 1, '소리 ' + Math.round(SFX.volume * 100) + '%', { size: 4.2 });
  } else {
    // ── 가로: 하단 슬림 바 — 슬롯 8개 + 버튼/토글 ──
    const rightW = 176;
    const slotsW = b.w - rightW - 4;
    const cw = slotsW / 8, chh = b.h - 3;
    txt('덱 ' + SAVE.team.length + '/8', b.x + 3, b.y + b.h - 7, 4.6, '#8a80a8', 'left', '600');
    for (let i = 0; i < 8; i++) drawBenchSlot(i, slots[i], b.x + 2 + i * cw, b.y + 1, cw, chh - 1);
    let x = b.x + b.w - rightW, y = b.y + 2;
    const bw = 40, bh = 11;
    btn('roster', x, y, bw, bh, '도감', { size: 5 }); x += bw + 2;
    btn('forge', x, y, bw, bh, '합성' + (SAVE.blessing ? ' +' + SAVE.blessing : ''), { size: 4.6, border: SAVE.blessing ? '#ffb84a' : '#7c6aa8' }); x += bw + 2;
    btn('arena', x, y, bw, bh, '투기장', { size: 4.8 }); x += bw + 2;
    btn('speed', x, y, 24, bh, 'x' + G.speed, { size: 5.5, bg: '#2a2240' });
    x = b.x + b.w - rightW; y += bh + 2;
    const w3 = (rightW - 4) / 3;
    btn('summon', x, y, w3, bh, '✨ 소환', { size: 4.8, bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff' }); x += w3 + 2;
    btn('autoEquip', x, y, w3, bh, '자동장착 ' + (SAVE.autoEquip ? 'ON' : 'OFF'), { size: 4.0, bg: SAVE.autoEquip ? '#1e3020' : '#241d36', border: SAVE.autoEquip ? '#5fbf6a' : '#4a4460', col: SAVE.autoEquip ? '#c8ffc8' : '#a89cc8' }); x += w3 + 2;
    btn('autoDeploy', x, y, w3, bh, '자동편성 ' + (SAVE.autoDeploy ? 'ON' : 'OFF'), { size: 4.0, bg: SAVE.autoDeploy ? '#1e3020' : '#241d36', border: SAVE.autoDeploy ? '#5fbf6a' : '#4a4460', col: SAVE.autoDeploy ? '#c8ffc8' : '#a89cc8' });
    y += bh + 2;
    const ax0 = b.x + b.w - rightW;
    btn('autoUlt', ax0, y, (rightW - 4) / 2, bh - 1, '자동궁 ' + (SAVE.autoUlt ? 'ON' : 'OFF'), { size: 4.4, bg: SAVE.autoUlt ? '#3a2a12' : '#241d36', border: SAVE.autoUlt ? '#ffb84a' : '#4a4460', col: SAVE.autoUlt ? '#ffe9a0' : '#a89cc8' });
    btn('autoRewardFree', ax0 + (rightW - 4) / 2 + 4, y, (rightW - 4) / 2, bh - 1, '가방 ' + SAVE.inv.length, { size: 4.4 });
  }
}
function drawBenchSlot(i, id, cx, cy, cw, chh) {
  const asc = id && SAVE.asc[id];
  ctx.fillStyle = id ? 'rgba(46,38,70,0.95)' : 'rgba(18,15,26,0.85)';
  ctx.fillRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
  ctx.strokeStyle = id ? (asc ? '#ffe27a' : '#8c7ab8') : '#2a2438';
  ctx.lineWidth = id ? 1 : 0.6;
  ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
  if (!id) {
    txtC('+', cx + cw / 2, cy + chh / 2 - 5, 8, '#3f3654');
    IN.hot.push({ id: 'summon', x: cx, y: cy, w: cw - 2, h: chh - 2 });
    return;
  }
  const sz = Math.min(chh - 4, cw - 6);
  drawCharIcon(id, cx + cw / 2 - sz / 2, cy + 1, sz, { bob: true, seed: i });
  gradeBadge(cx + cw - 2 - gradeBadgeW(id, 7), cy + 1.5, id, 7);
  if (asc) txt('★', cx + 1.5, cy + 1, 4.5, '#ffe27a');
  if (SAVE.newChars[id]) drawNewBadge(cx + cw - 2 - 16, cy + chh - 12, 7);
  IN.hot.push({ id: 'charSlot', x: cx, y: cy, w: cw - 2, h: chh - 2, data: id });
}

/* ═════════ 도감 (수집 현황) + ✨ 영혼 소환 ═════════ */
function drawRoster() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.90)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 6, 420), ph = Math.min(H - 6, 330);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph);
  const ownedN = Object.keys(SAVE.roster).length;
  const seenN = Object.keys(SAVE.seenChars || {}).filter(id => CH_BY_ID[id]).length;
  txt('영웅 도감 · 소환', px + 8, py + 4, 8, '#ffd76a');
  txt('보유 ' + ownedN + '/30 · 발견 ' + seenN + '/30 · 정수 ' + (SAVE.essence || 0), px + 8, py + 15, 5.4, '#a89cc8', 'left', '600');
  btn('close', px + pw - 18, py + 3, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  // 소환 버튼 (하단 고정)
  const sy = py + ph - 17;
  const c1 = summonCost(1), c10 = summonCost(10);
  const bw1 = Math.min(96, (pw - 20) / 3), bh1 = 14;
  let bx = px + 6;
  btn('summon1', bx, sy, bw1, bh1, '✨ 소환 1회 ' + c1 + 'G', { size: 5, bg: '#3a2050', border: canSummon(1) ? '#b26bf0' : '#4a3a60', col: canSummon(1) ? '#f0e0ff' : '#7a7098', disabled: !canSummon(1) });
  bx += bw1 + 3;
  btn('summon10', bx, sy, bw1, bh1, '10회 ' + c10 + 'G', { size: 5, bg: '#2a1a40', border: canSummon(10) ? '#ffd76a' : '#4a3a60', col: canSummon(10) ? '#fff0b0' : '#7a7098', disabled: !canSummon(10) });
  bx += bw1 + 3;
  btn('summonTicket', bx, sy, Math.max(40, pw - (bx - px) - 6), bh1, '영입권 ' + (SAVE.tickets || 0), { size: 4.6, bg: '#3a3012', border: '#ffd76a', col: '#fff0b0', disabled: (SAVE.tickets || 0) <= 0 });
  // 도감 그리드
  const cols = pw < 300 ? 5 : 6;
  const rowsN = Math.ceil(CHARS.length / cols);
  const gx = px + 5, gy = py + 24;
  const cw = (pw - 10) / cols;
  const chh = Math.min((ph - 24 - 22) / rowsN, cw * 1.28);
  CHARS.forEach((c, i) => {
    const cx = gx + (i % cols) * cw, cy = gy + Math.floor(i / cols) * chh;
    const g = gradeOf(c.id);
    const owned = g != null;
    const seen = !!SAVE.seenChars[c.id];
    const asc = !!SAVE.asc[c.id];
    const isNew = !!SAVE.newChars[c.id];
    ctx.fillStyle = owned ? 'rgba(34,28,50,0.95)' : 'rgba(14,12,22,0.9)';
    ctx.fillRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    if (isNew) {
      const pu = 0.5 + 0.5 * Math.sin(G.t * 6 + i);
      ctx.strokeStyle = 'rgba(255,220,120,' + (0.55 + pu * 0.45) + ')';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    } else {
      ctx.strokeStyle = owned ? (asc ? '#ffe27a' : GRADES[g].col) : '#241f34';
      ctx.lineWidth = owned ? 1 : 0.6;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    }
    const sz = Math.min(chh - 11, cw - 10);
    if (!seen) {
      ctx.globalAlpha = 0.5;
      drawCharIcon(c.id, cx + cw / 2 - sz / 2, cy + 1, sz, { silhouette: true });
      ctx.globalAlpha = 1;
      txtC('???', cx + cw / 2, cy + chh - 9, 5.5, '#4f4768');
    } else {
      drawCharIcon(c.id, cx + cw / 2 - sz / 2, cy + 1, sz, {});
      if (owned) gradeBadge(cx + cw - 2 - gradeBadgeW(c.id, 7), cy + 1, c.id, 7);
      else txtC('미보유', cx + cw / 2, cy + chh - 8.5, 4.4, '#7a7098', '600');
      if (asc) txt('★', cx + 1.5, cy + 1, 5, '#ffe27a');
      const st = SAVE.stars[c.id] || 0;
      if (st > 0) txt('+' + st, cx + cw - 9, cy + chh - 9, 4.4, '#ffd76a', 'left', '600');
    }
    if (isNew) drawNewBadge(cx + cw - 2 - 15, cy + chh - 12, 6.6);
    IN.hot.push({ id: owned ? 'charSlot' : (seen ? 'charSlot' : 'charLocked'), x: cx, y: cy, w: cw - 2, h: chh - 2, data: c.id, fromRoster: true });
  });
}

/* ═════════ 소환 결과 (가챠 리빌) ═════════ */
function drawGacha() {
  const g = G.gacha; if (!g) return;
  const W = V.w, H = V.h;
  const t = g.t;
  ctx.fillStyle = 'rgba(4,3,8,' + Math.min(0.92, t * 4) + ')'; ctx.fillRect(0, 0, W, H);
  const n = g.results.length;
  const cols = n > 1 ? Math.min(5, n) : 1;
  const rows = Math.ceil(n / cols);
  const best = g.results.reduce((m, r) => Math.max(m, r.grade), 0);
  const gcol = GRADES[best].col;
  // 배경 광휘
  const g1 = ctx.createRadialGradient(W / 2, H * 0.42, 4, W / 2, H * 0.42, Math.max(W, H) * 0.6);
  g1.addColorStop(0, hexA(gcol, 0.35 * Math.min(1, t * 3)));
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
  txtC('영혼 소환', W / 2, H * 0.1, 10, '#ffd76a');
  txtC(g.n + '회 · 등급 E ~ SSS+', W / 2, H * 0.1 + 13, 5.4, '#c0b8d4', '600');
  const cw = Math.min(n > 1 ? 70 : 104, (W - 24) / cols);
  const chh = cw * 1.06;
  const totalW = cols * cw, totalH = rows * chh;
  const ox = (W - totalW) / 2, oy = H * 0.28;
  g.results.forEach((r, i) => {
    const k = clamp((t - 0.12 - i * 0.06) * 3.2, 0, 1);      // 순차 등장
    if (k <= 0) return;
    const cx = ox + (i % cols) * cw, cy = oy + Math.floor(i / cols) * chh;
    const c = CH_BY_ID[r.charId]; if (!c) return;
    const gd = GRADES[r.grade];
    ctx.save();
    ctx.globalAlpha = k;
    const scale = 0.86 + 0.14 * k + (r.grade >= 5 ? 0.06 * Math.sin(t * 9 + i) : 0);
    ctx.translate(cx + cw / 2, cy + chh / 2);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(20,16,32,0.96)';
    ctx.fillRect(-cw / 2 + 1, -chh / 2 + 1, cw - 2, chh - 2);
    ctx.strokeStyle = gd.col; ctx.lineWidth = r.grade >= 4 ? 1.4 : 0.9;
    ctx.strokeRect(-cw / 2 + 1, -chh / 2 + 1, cw - 2, chh - 2);
    ctx.fillStyle = hexA(gd.col, 0.18); ctx.fillRect(-cw / 2 + 1, -chh / 2 + 1, cw - 2, 8);
    txtC(gd.l, 0, -chh / 2 + 1.6, 6, gd.col);
    drawCharIcon(r.charId, -cw / 2 + 4, -chh / 2 + 10, cw - 8, {});
    wrapLines(c.name, cw - 6, 4.4).slice(0, 2).forEach((ln, li) => {
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.font = 'bold 4.4px ' + FONT_STACK; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(ln, 1, chh / 2 - 15 + li * 5.2);
      ctx.fillStyle = '#f0eaff'; ctx.fillText(ln, 0, chh / 2 - 16 + li * 5.2);
    });
    if (r.dup) {
      const tag = r.upgraded ? '등급↑' : '중복 +' + (r.star || 0) + '★';
      ctx.fillStyle = 'rgba(8,6,14,0.9)';
      const tw2 = tag.length * 3.4;
      ctx.fillRect(-tw2 / 2, chh / 2 - 6, tw2, 5.4);
      ctx.fillStyle = r.upgraded ? '#8fdc6a' : '#ffd76a';
      ctx.font = 'bold 4.2px ' + FONT_STACK; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(tag, 0, chh / 2 - 5.6);
    }
    drawNewBadge(-cw / 2 + 2, chh / 2 - 13, 5.6);
    ctx.restore();
  });
  if (t > 0.45) {
    const y = Math.min(H - 34, oy + totalH + 8);
    const bw = Math.min(84, (W - 24) / 3);
    btn('gachaOk', W / 2 - bw - 22, y, bw, 15, '확인', { size: 6.5, bg: '#2a2040', border: gcol });
    btn('gachaAgain', W / 2 + 2, y, bw, 15, '한 번 더', { size: 6, bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff' });
    if (G.gacha.n === 1) btn('summon10', W / 2 + bw + 24, y, bw - 20, 15, '10회', { size: 5.5, bg: '#2a1a40', border: '#ffd76a', col: '#fff0b0' });
  }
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

/* ═════════ 모달: 캐릭터 상세 (3슬롯 장비 · 출전) ═════════ */
function drawCharModal(charId) {
  const W = V.w, H = V.h;
  const c = CH_BY_ID[charId] || CHARS[0];
  ctx.fillStyle = 'rgba(6,4,12,0.80)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 8, 380), ph = Math.min(H - 8, 320);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph);
  const asc = !!SAVE.asc[c.id];
  const gidx = gradeOf(c.id);
  const gcol = gidx == null ? '#6a6088' : GRADES[gidx].col;
  const narrow = pw < 280;
  // 헤더
  let nameX = px + 8;
  if (gidx != null) {
    const gl = GRADES[gidx].l, bh = 11;
    const bw = bh * 0.85 + Math.max(0, gl.length - 1) * bh * 0.85 * 0.55;
    ctx.fillStyle = gcol; ctx.fillRect(px + 7, py + 4, bw, bh);
    const fs = gl.length > 2 ? 5.2 : gl.length > 1 ? 6.4 : 8;
    txtC(gl, px + 7 + bw / 2, py + 4 + (bh - fs) / 2, fs, '#0d0a16');
    nameX = px + 7 + bw + 4;
  }
  const starN = Math.min(20, SAVE.stars[c.id] || 0);
  txt(fitText(c.name + (asc ? ' ★' : '') + (starN ? '  +' + starN + '★' : ''), px + pw - 26 - nameX, 8.5), nameX, py + 5, 8.5, asc ? '#ffe9a0' : '#f0eaff');
  btn('close', px + pw - 18, py + 3, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  txt(fitText(c.role + ' · ' + c.tag + (isHealerChar(c) ? ' · ⚕힐러' : ''), pw - 16, 5.6), px + 8, py + 16, 5.6, TAGS[c.tag] ? TAGS[c.tag].col : '#8ff7ff');

  const headH = 25, footH = 16;
  const viewX = px + 2, viewY = py + headH, viewW = pw - 4, viewH = Math.max(20, ph - headH - footH);

  // 스탯 (실전 계산식 반영)
  const syn = synergyBonus(SAVE.team.filter(id => CH_BY_ID[id]));
  const gm = gradeMul(c.id);
  const eb = equipBonus(c.id);
  const starMul = 1 + 0.03 * starN;
  const hpV = Math.round((c.hp * syn.maxHp * gm * (asc ? 1.08 : 1) + eb.hp) * (1 + eb.hpPct) * starMul);
  const atkV = Math.round((c.atk * gm + eb.atk * syn.gear * gm) * syn.atk * (asc ? 1.1 : 1) * (eb.sig ? 1.05 : 1) * starMul);
  const critV = Math.round((0.06 + syn.crit + eb.crit) * 100);

  const big = narrow ? 40 : 52;
  const boxW = big + 8;
  const statsX = px + 8 + boxW + 6;
  const wideBtn = !narrow;
  const statsRight = wideBtn ? px + pw - 62 : px + pw - 8;
  const statsW = Math.max(30, statsRight - statsX);
  const statLines = [
    ['체력 ' + hpV, '#ffb0b0', 6.2],
    ['공격력 ' + atkV + ' · 치명 ' + critV + '%', '#ffd76a', 6.2],
    ['사거리 ' + c.range + ' · 공속 ' + c.cd.toFixed(2) + 's', '#c0b8d4', 5.2],
    ['공명 ' + (gidx != null ? GRADES[gidx].l + ' (x' + GRADES[gidx].mul.toFixed(2) + ')' : '-') + (starN ? ' · 돌파 +' + starN : ''), gcol, 5.2],
    ['전투력 ' + charPower(c.id), '#8ff7ff', 5.2],
    ['특성 · ' + c.passive.name, '#8ff7ff', 5.2],
    ['스킬 · ' + (c.skill ? c.skill.name : '-') + ' / 궁 · ' + (c.ult ? c.ult.name : '-'), '#ff9a7a', 5.2]
  ];
  const descLines = wrapLines(c.passive.desc, statsW, 4.8);
  const statsH = 64 + descLines.length * 6;
  const secAH = Math.max(boxW, statsH);

  let y = 3;
  const A = { y };
  y += secAH;
  if (narrow) y += 4 + 14;
  const SLOT_H = 16, SLOT_GAP = 2;
  const B = { y: y + 5, h: SLOT_H * 3 + SLOT_GAP * 2 };
  y = B.y + B.h + 4;
  const T = { y, h: 12 };                        // 가방 탭
  y += T.h + 3;
  const cols = narrow ? 3 : 4;
  const rowsN = LAYOUT.portrait ? 3 : 2;
  const perPage = cols * rowsN;
  const D = { y, gridY: y + 9 };
  y = D.gridY + rowsN * 19 + 2;
  const contentH = y;
  UI.charScrollMax = Math.max(0, contentH - viewH);
  UI.charScroll = clamp(UI.charScroll || 0, 0, UI.charScrollMax);
  const oy = viewY - UI.charScroll;

  const deployed = SAVE.team.includes(c.id);
  const defs = [];
  if (gidx != null) {
    defs.push({ id: 'deploy_' + c.id, label: deployed ? '출전 해제' : '출전', h: 13,
      opt: { size: 5.6, bg: deployed ? '#3a2030' : '#1e2c40', border: deployed ? '#c06a7a' : '#6aa8ff', col: deployed ? '#ffd0d0' : '#cfe6ff', disabled: !deployed && SAVE.team.length >= 8 } });
    defs.push({ id: 'release_' + c.id, label: '방출', h: 11,
      opt: { size: 5.2, bg: '#2a1018', border: '#8a3a48', col: '#ffb0b0' } });
  }
  const scrollHotFrom = IN.hot.length;
  ctx.save();
  ctx.beginPath(); ctx.rect(viewX, viewY, viewW, viewH); ctx.clip();

  if (wideBtn) {
    let by = oy + A.y;
    for (const d of defs) { btn(d.id, px + pw - 58, by, 50, d.h, d.label, d.opt); by += d.h + 3; }
  } else {
    const bw2 = Math.floor((pw - 16 - 4) / 2);
    let bx = px + 8;
    const by = oy + A.y + secAH + 4;
    for (const d of defs) { btn(d.id, bx, by, bw2, 13, d.label, Object.assign({ size: 5.8 }, d.opt)); bx += bw2 + 4; }
  }

  // A. 정면 초상화 + 스탯
  const ax = px + 8, ay = oy + A.y;
  panel(ax, ay, boxW, boxW, { bg: 'rgba(24,20,36,0.9)', border: asc ? '#ffd76a' : '#3a3450', inner: false });
  drawCharIcon(c.id, ax + 4, ay + 4, big, {});
  statLines.forEach((ln, i) => {
    txt(fitText(ln[0], statsW, ln[2], i >= 2 ? '600' : undefined), statsX, ay + i * (i < 2 ? 8.6 : 7.6) + (i >= 2 ? 1.6 : 0), ln[2], ln[1], 'left', i >= 2 ? '600' : undefined);
  });
  descLines.forEach((ln, i) => txt(ln, statsX, ay + 54 + i * 6, 4.8, '#b9afd0', 'left', '600'));

  // B. 3슬롯 장비
  const sx0 = px + 6, sy0 = oy + B.y, sw = pw - 12;
  const slotsOrder = ['weapon', 'armor', 'accessory'];
  slotsOrder.forEach((slot, si) => {
    const yy = sy0 + si * (SLOT_H + SLOT_GAP);
    const it = equippedItem(c.id, slot);
    panel(sx0, yy, sw, SLOT_H, { bg: 'rgba(24,20,36,0.92)', border: it ? RAR[it.rarity].col : '#3a3450', inner: false });
    txt(SLOT_NAME[slot], sx0 + 4, yy + 5, 4.6, '#9a90b8', 'left', '600');
    if (it) {
      ctx.drawImage(getItemSpriteO(it), sx0 + 22, yy + 1, 14, 14);
      const tw = sw - 24 - 62;
      txt(fitText((it.starFor ? '★' : '') + it.name, tw, 5.4), sx0 + 38, yy + 2, 5.4, RAR[it.rarity].col);
      txt(fitText(itemStatText(it, c.id), tw, 4.4, '600'), sx0 + 38, yy + 9, 4.4, '#c0b8d4', 'left', '600');
      btn('unequip_' + c.id + '_' + slot, sx0 + sw - 30, yy + 2, 27, 12, '해제', { size: 4.8, bg: '#2a1a20', border: '#8a5a6a', col: '#ffd0d0' });
    } else {
      txt(fitText('비어 있음 — 아래 가방에서 ' + SLOT_NAME[slot] + ' 장착', sw - 30, 5, '600'), sx0 + 24, yy + 5, 5, '#6f6488', 'left', '600');
    }
  });

  // 탭: 가방 슬롯 필터
  const tabY = oy + T.y;
  const tabs = [['all', '전체'], ['weapon', '무기'], ['armor', '방어구'], ['accessory', '장신구']];
  let tx = px + 6;
  const tabW = (pw - 12) / tabs.length;
  tabs.forEach((tb, i) => {
    const on = (UI.slotTab || 'all') === tb[0];
    const xx = px + 6 + i * tabW;
    ctx.fillStyle = on ? 'rgba(120,90,200,0.35)' : 'rgba(24,20,36,0.9)';
    ctx.fillRect(xx, tabY, tabW - 2, T.h);
    ctx.strokeStyle = on ? '#b8a0ff' : '#3a3450'; ctx.lineWidth = 0.7;
    ctx.strokeRect(xx + 0.4, tabY + 0.4, tabW - 2.8, T.h - 0.8);
    txtC(tb[1], xx + (tabW - 2) / 2, tabY + 3, 4.8, on ? '#f0e8ff' : '#8a80a8');
    IN.hot.push({ id: 'slotTab', x: xx, y: tabY, w: tabW - 2, h: T.h, data: tb[0] });
  });
  txtC('가방 ' + SAVE.inv.length + '개', px + pw - 30, tabY + 3, 4.4, '#7a7098', '600');

  // D. 가방
  const list = SAVE.inv.filter(it => (UI.slotTab || 'all') === 'all' ? true : itemSlotOf(it) === UI.slotTab);
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  UI.charPage = clamp(UI.charPage || 0, 0, pages - 1);
  const startI = UI.charPage * perPage;
  const bx0 = px + 6;
  const cellW = (pw - 12) / cols;
  if (!list.length) txt('비어 있음 — 적을 처치하면 장비가 바닥에 떨어집니다', px + 8, oy + D.gridY + 4, 4.8, '#6f6488', 'left', '600');
  for (let i = 0; i < perPage; i++) {
    const item = list[startI + i];
    if (!item) continue;
    const cx = bx0 + (i % cols) * cellW;
    const cy2 = oy + D.gridY + Math.floor(i / cols) * 19;
    const isEq = slotsOrder.some(sl => { const eq = equippedItem(c.id, sl); return eq && eq.uid === item.uid; });
    ctx.fillStyle = isEq ? hexA(RAR[item.rarity].col, 0.22) : 'rgba(20,18,30,0.92)';
    ctx.fillRect(cx, cy2, cellW - 2, 17);
    ctx.strokeStyle = isEq ? RAR[item.rarity].col : '#332c48';
    ctx.lineWidth = isEq ? 1 : 0.6;
    ctx.strokeRect(cx + 0.3, cy2 + 0.3, cellW - 2.6, 16.4);
    ctx.drawImage(getItemSprite(item), cx + 1.5, cy2 + 1.5, 13, 13);
    txt(fitText(item.name, cellW - 18, 4.6), cx + 16, cy2 + 2, 4.6, RAR[item.rarity].col);
    txt(fitText(itemStatText(item, c.id), cellW - 18, 3.9, '600'), cx + 16, cy2 + 9.5, 3.9, '#a89cc8', 'left', '600');
    if (item.isNew) drawNewBadge(cx + cellW - 16, cy2 + 1, 5.6);
    const vy0 = Math.max(cy2, viewY), vy1 = Math.min(cy2 + 17, viewY + viewH);
    if (vy1 - vy0 >= 4) IN.hot.push({ id: 'equipItem', x: cx, y: vy0, w: cellW - 2, h: vy1 - vy0, data: item.uid });
  }
  ctx.restore();
  for (let i = IN.hot.length - 1; i >= scrollHotFrom; i--) {
    const hb = IN.hot[i];
    if (hb.y < viewY - 0.5 || hb.y + hb.h > viewY + viewH + 0.5) IN.hot.splice(i, 1);
  }
  if (UI.charScrollMax > 0) {
    const trackH = viewH - 2, tx2 = px + pw - 4;
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(tx2, viewY + 1, 2, trackH);
    const thumbH = Math.max(8, trackH * viewH / contentH);
    const thumbY = viewY + 1 + (trackH - thumbH) * (UI.charScroll / UI.charScrollMax);
    ctx.fillStyle = 'rgba(200,180,255,0.55)'; ctx.fillRect(tx2, thumbY, 2, thumbH);
  }
  const fy = py + ph - 14;
  btn('iprev', px + 6, fy, 18, 11, '<', { size: 5.5, disabled: UI.charPage <= 0 });
  txtC((UI.charPage + 1) + '/' + pages, px + 32, fy + 2, 5.2, '#a89cc8', '600');
  btn('inext', px + 46, fy, 18, 11, '>', { size: 5.5, disabled: UI.charPage >= pages - 1 });
  txtC(UI.charScrollMax > 0 ? '휠·드래그로 스크롤 · 아이템을 누르면 장착' : '아이템을 누르면 장착', px + pw / 2 + 18, fy + 2, 4.6, '#7a7098', '600');
}

/* ═════════ 모루 ═════════ */
function drawForge() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.88)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 8, 400), ph = Math.min(H - 8, 320);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph);
  const narrow = pw < 300;
  txt('장비 합성', px + 8, py + 4, 8.5, '#ffd76a');
  btn('close', px + pw - 18, py + 3, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  const selA = G.forgeSel[0] ? SAVE.inv.find(x => x.uid === G.forgeSel[0]) : null;
  const selB = G.forgeSel[1] ? SAVE.inv.find(x => x.uid === G.forgeSel[1]) : null;
  const pairOk = selA && selB && selA.uid !== selB.uid && selA.rarity === selB.rarity && selA.rarity < 5;
  const rar = pairOk ? selA.rarity : 0;
  const rate = fuseRate(rar), greatP = fuseGreatChance();
  const blessed = SAVE.blessing || 0;
  txtC('같은 등급 · 같은 슬롯 2개를 합성', px + pw / 2, py + 15, 5, '#c0b8d4', '600');
  // 선택 슬롯 2개
  const sy = py + 22;
  const sw = narrow ? Math.floor((pw - 16 - 4) / 2) : 56;
  for (let i = 0; i < 2; i++) {
    const sx = px + 8 + i * (sw + 4);
    panel(sx, sy, sw, 26, { bg: 'rgba(24,20,36,0.9)', border: '#3a3450', inner: false });
    const sel = i === 0 ? selA : selB;
    if (sel) {
      ctx.drawImage(getItemSpriteO(sel), sx + 2, sy + 4, 16, 16);
      txt(fitText(sel.name, sw - 22, 4.6), sx + 20, sy + 3, 4.6, RAR[sel.rarity].col);
      txt((sel.slot === 'weapon' ? '+' + sel.atk : sel.slot === 'armor' ? '+' + sel.hp + 'HP' : '+' + Math.round((sel.val || 0) * 100) + '%'), sx + 20, sy + 11, 4.6, '#e8e0f4');
      txt(SLOT_NAME[itemSlotOf(sel)], sx + 20, sy + 18, 4.2, '#8a80a8', 'left', '600');
    } else {
      txtC('비어있음', sx + sw / 2, sy + 9, 4.8, '#6f6488', '600');
    }
  }
  // 확률 표시
  const rx0 = px + 8 + (sw + 4) * 2 + (narrow ? 0 : 4);
  if (!narrow) {
    txt('성공 ' + Math.round(rate * 100) + '%', rx0, sy + 2, 5.4, '#8fdc6a');
    txt('대성공 ' + Math.round(greatP * 100) + '%', rx0, sy + 10, 5.4, '#ffd76a');
    txt('실패 ' + Math.round(Math.max(0, 1 - rate) * 100) + '%', rx0, sy + 18, 5.4, '#ff8a8a');
  }
  // 합성 버튼
  let listY;
  if (narrow) {
    const by = sy + 29;
    btn('fuse', px + 8, by, 58, 13, '합성', { size: 6, disabled: !pairOk, bg: '#3a2a12', border: pairOk ? '#ffb84a' : '#5a4a30', col: '#ffe0a0' });
    txt('성공 ' + Math.round(rate * 100) + '% · 대성공 ' + Math.round(greatP * 100) + '%', px + 70, by + 1, 4.6, '#8fdc6a');
    txt('실패 ' + Math.round(Math.max(0, 1 - rate) * 100) + '% · 재료 1개만 소실', px + 70, by + 7, 4.4, '#ff9a9a', 'left', '600');
    btn('clear', px + pw - 50, by, 44, 13, '비우기', { size: 5.2 });
    listY = by + 18;
  } else {
    btn('fuse', px + 8 + (sw + 4) * 2 + 60, sy + 4, 56, 14, '합성', { size: 6.2, disabled: !pairOk, bg: '#3a2a12', border: pairOk ? '#ffb84a' : '#5a4a30', col: '#ffe0a0' });
    btn('clear', px + 8 + (sw + 4) * 2 + 120, sy + 4, 40, 14, '비우기', { size: 5 });
    listY = sy + 30;
  }
  // 연성 축복 스택
  if (blessed > 0) {
    txt('연성 축복 ×' + blessed + '  (성공률 +' + blessed * 5 + '%)', px + 8, listY - 8, 4.8, '#ffb84a', 'left', '600');
  }
  // 인벤토리 (슬롯 필터)
  const tabs = [['all', '전체'], ['weapon', '무기'], ['armor', '방어구'], ['accessory', '장신구']];
  const tabW = (pw - 12) / tabs.length;
  const tabY = listY - (blessed > 0 ? 0 : 2);
  tabs.forEach((tb, i) => {
    const on = (UI.forgeTab || 'all') === tb[0];
    const xx = px + 6 + i * tabW;
    ctx.fillStyle = on ? 'rgba(120,90,200,0.32)' : 'rgba(24,20,36,0.9)';
    ctx.fillRect(xx, tabY, tabW - 2, 9);
    txtC(tb[1], xx + (tabW - 2) / 2, tabY + 2.2, 4.4, on ? '#f0e8ff' : '#8a80a8');
    IN.hot.push({ id: 'forgeTab', x: xx, y: tabY, w: tabW - 2, h: 9, data: tb[0] });
  });
  const items = SAVE.inv.filter(it => (UI.forgeTab || 'all') === 'all' ? true : itemSlotOf(it) === UI.forgeTab);
  const cols = narrow ? 4 : 6;
  const rowsN = Math.max(1, Math.floor((py + ph - 16 - 2 - (tabY + 11)) / 21));
  const cellW = (pw - 12) / cols;
  const perPage = cols * rowsN;
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  UI.forgePage = clamp(UI.forgePage || 0, 0, pages - 1);
  const startI = UI.forgePage * perPage;
  for (let i = 0; i < perPage; i++) {
    const it = items[startI + i];
    if (!it) continue;
    const cx = px + 6 + (i % cols) * cellW;
    const cy = tabY + 11 + Math.floor(i / cols) * 19;
    const sel = G.forgeSel.includes(it.uid);
    ctx.fillStyle = sel ? hexA(RAR[it.rarity].col, 0.24) : 'rgba(20,18,30,0.92)';
    ctx.fillRect(cx, cy, cellW - 3, 17);
    ctx.strokeStyle = sel ? RAR[it.rarity].col : '#332c48';
    ctx.lineWidth = sel ? 1 : 0.6;
    ctx.strokeRect(cx + 0.3, cy + 0.3, cellW - 3.6, 16.4);
    ctx.drawImage(getItemSprite(it), cx + 1.5, cy + 1.5, 13, 13);
    txt(fitText(it.name, cellW - 19, 4.2), cx + 16, cy + 2, 4.2, RAR[it.rarity].col);
    txt(SLOT_NAME[itemSlotOf(it)].slice(0, 2) + (it.slot === 'weapon' ? ' +' + it.atk : it.slot === 'armor' ? ' +' + it.hp : ' +' + Math.round((it.val || 0) * 100) + '%'), cx + 16, cy + 9.5, 3.9, '#a89cc8', 'left', '600');
    if (it.isNew) drawNewBadge(cx + cellW - 16, cy + 1, 5.2);
    IN.hot.push({ id: 'forgeItem', x: cx, y: cy, w: cellW - 3, h: 17, data: it.uid });
  }
  btn('fprev', px + 6, py + ph - 15, 18, 11, '<', { size: 5.5, disabled: UI.forgePage <= 0 });
  txtC((UI.forgePage + 1) + '/' + pages + ' · ' + items.length + '개', px + 48, py + ph - 13, 5, '#a89cc8', '600');
  btn('fnext', px + 66, py + ph - 15, 18, 11, '>', { size: 5.5, disabled: UI.forgePage >= pages - 1 });
  btn('selldup', px + pw - 84, py + ph - 15, 78, 11, '같은 등급 자동선택', { size: 4.4 });
  if (G.forgeResult) {
    const r = G.forgeResult;
    const rw = 170, rh = 58;
    const rx = (W - rw) / 2, ry = H * 0.5 - rh / 2;
    ctx.globalAlpha = Math.min(1, r.t * 4);
    panel(rx, ry, rw, rh, { bg: 'rgba(14,10,22,0.98)', border: r.fail ? '#ff8a8a' : RAR[(r.item || { rarity: 0 }).rarity].col });
    txtC(r.fail ? '합성 실패…' : (r.great ? '대성공!' : '합성 성공'), W / 2, ry + 4, 8, r.fail ? '#ff9a9a' : (r.great ? '#ffe27a' : '#a8e0ff'));
    if (r.fail) {
      ctx.drawImage(getItemSprite(r.keep), W / 2 - 26, ry + 16, 15, 15);
      txtC('재료 1개만 소실 · 연성 축복 +' + (r.blessing || 1) + ' (성공률 +' + (r.blessing || 1) * 5 + '%)', W / 2, ry + 33, 4.8, '#ffd76a', '600');
    } else if (r.item) {
      ctx.drawImage(getItemSprite(r.item), W / 2 - 8, ry + 15, 16, 16);
      txtC(r.item.name, W / 2, ry + 33, 5.6, RAR[r.item.rarity].col);
      txtC(r.item.starFor ? '★전용 무기 변환!' : itemStatText(r.item), W / 2, ry + 43, 4.6, '#c0b8d4', '600');
    }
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
  const W = V.w, H = V.h;
  const t = b.t, dur = b.dur || 1.35;
  const a = t < 0.08 ? t / 0.08 : Math.max(0, Math.min(1, (dur - t) / 0.26));
  const role = b.role || 'warrior';
  const conf = CUTIN_ROLE[role] || CUTIN_ROLE.warrior;
  const c = CH_BY_ID[b.charId];
  const col = b.col || '#ffd76a';
  const f = LAYOUT.field;
  ctx.save();
  ctx.globalAlpha = Math.max(0, a);
  // ── 역할별 배경 연출 ──
  if (role === 'assassin') {
    // 순간 암전 + X자 크로스
    ctx.fillStyle = 'rgba(4,2,8,' + (0.62 * Math.min(1, t * 6)) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const kk = clamp(t / 0.22, 0, 1);
    for (const sgn of [-1, 1]) {
      ctx.strokeStyle = hexA(col, 0.85 * (1 - kk * 0.35));
      ctx.lineWidth = 5 * (1 - kk * 0.4);
      ctx.beginPath();
      ctx.moveTo(-20, H * 0.5 - sgn * 90 - kk * 20);
      ctx.lineTo(W + 20, H * 0.5 + sgn * 90 - kk * 20);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - kk * 0.3)) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-20, H * 0.5 - sgn * 88); ctx.lineTo(W + 20, H * 0.5 + sgn * 88); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if (role === 'mage') {
    // 화면 중앙 배경에 거대하게 비침 + 마법진
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(W / 2, f.y + f.h * 0.45, 6, W / 2, f.y + f.h * 0.45, W * 0.62);
    gr.addColorStop(0, hexA(col, 0.42 * a)); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  } else if (role === 'healer') {
    ctx.globalCompositeOperation = 'lighter';
    for (const a2 of aliveOf(G.battle || { units: [] }, 'ally')) {
      const gg = ctx.createLinearGradient(a2.x, f.y, a2.x, a2.y);
      gg.addColorStop(0, hexA('#fff7c0', 0.32 * a)); gg.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = gg; ctx.fillRect(a2.x - 6, f.y, 12, Math.max(2, a2.y - f.y));
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  // ── 캐릭터 일러스트 (역할별 위치) ──
  const side = conf.side;
  const img = cutinMasked(b.charId, side === 'left' ? 'left' : side === 'center' ? 'center' : 'right');
  if (img) {
    const iw = Math.max(140, Math.min(W * 0.66, 280)) * conf.scale;
    const ih = iw * 0.5625;
    let ix, iy;
    const slide = (1 - Math.min(1, t / 0.24));
    if (side === 'right') { ix = W - iw * 0.72 + slide * iw * 0.6; iy = f.y + f.h * conf.y - ih * 0.55; }
    else if (side === 'left') { ix = -iw * 0.28 - slide * iw * 0.6; iy = f.y + f.h * conf.y - ih * 0.55; }
    else if (side === 'topRight') { ix = W - iw * 0.82 + slide * iw * 0.5; iy = f.y - ih * 0.12 + slide * -8; }
    else if (side === 'topCenter') { ix = (W - iw) / 2; iy = f.y - ih * 0.3 - slide * 20; }
    else { ix = (W - iw) / 2; iy = f.y + f.h * conf.y - ih * 0.5; }
    ctx.save();
    ctx.translate(ix + iw / 2, iy + ih / 2);
    ctx.rotate(conf.rot || 0);
    ctx.globalAlpha = Math.max(0, a) * (side === 'center' ? 0.92 : 1);
    ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
    // 발광 하이라이트 (lighter)
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, a) * 0.18;
    ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
  // ── 스킬명 (얇게, 우하단 흐르는 텍스트) ──
  const nameCol = lighten(col, 0.55);
  const nx = side === 'left' ? W * 0.12 : W * 0.88;
  const ny = f.y + f.h * 0.8;
  ctx.globalAlpha = Math.max(0, a) * 0.95;
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  ctx.textBaseline = 'top';
  ctx.font = '900 ' + (W < 300 ? 9 : 12) + 'px ' + FONT_STACK;
  ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(8,4,16,0.92)'; ctx.lineJoin = 'round';
  const skillName = (b.skill || '') + '!';
  ctx.strokeText(skillName, nx, ny);
  const g3 = ctx.createLinearGradient(0, ny, 0, ny + 14);
  g3.addColorStop(0, '#ffffff'); g3.addColorStop(0.6, nameCol); g3.addColorStop(1, col);
  ctx.fillStyle = g3; ctx.fillText(skillName, nx, ny);
  ctx.font = 'bold 6px ' + FONT_STACK;
  ctx.fillStyle = lighten(col, 0.3);
  ctx.fillText('『' + (b.charName || '') + '』 궁극기', nx, ny + (W < 300 ? 10 : 14));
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
  return !!(G.rosterOpen || G.screen === 'roster' || G.screen === 'forge' || G.screen === 'arena' || G.gacha);
}
function isScrollOverlay() {
  return !!(G.screen === 'roster' && G.selectedChar && !G.rosterOpen && !G.recruitChar && !G.measure);
}
function handleOverlayClick(p) {
  if (G.gacha) {                                // 소환 결과: 확인을 눌러야 닫힘
    if (G.gacha.t > 0.5) { G.gacha = null; SFX.tap(); }
    return true;
  }
  if (!isOverlayOpen()) return false;
  const r = UI.overlayRect;
  const inside = r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  if (!inside) closeCurrentOverlay();          // 창 바깥(어두운 배경) 클릭 = 닫기
  return true;                                 // 창 안쪽 빈 곳 클릭은 전장/벤치로 통과시키지 않는다
}
function closeCurrentOverlay() {
  if (G.gacha) { G.gacha = null; SFX.tap(); return; }
  if (G.audioOpen) { G.audioOpen = false; SFX.tap(); return; }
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
  if (SAVE.newChars[charId]) { SAVE.newChars[charId] = 0; writeSave(); }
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
  if (id.indexOf('ult_') === 0) { fireUlt(id.slice(4)); return; }
  if (id.indexOf('deploy_') === 0) { toggleDeploy(id.slice(7)); return; }
  if (id.indexOf('release_') === 0) {
    const cid = id.slice(8);
    releaseChar(cid);
    refreshBattleTeam();
    if (G.selectedChar === cid) closeCurrentOverlay();
    return;
  }
  if (id.indexOf('unequip_') === 0) {
    const rest = id.slice(8);
    const k = rest.lastIndexOf('_');
    const cid = k > 0 ? rest.slice(0, k) : rest;
    const slot = k > 0 ? rest.slice(k + 1) : undefined;
    equipTo(cid, null, slot);
    SFX.tap();
    refreshBattleTeam();
    return;
  }
  switch (id) {
    case 'audioPanel': G.audioOpen = !G.audioOpen; SFX.tap(); break;
    case 'audioClose': G.audioOpen = false; SFX.tap(); break;
    case 'mute': SFX.toggle(); SFX.tap(); break;
    case 'volStep': SFX.setVolume((d || 0) / 100); SFX.tap(); break;
    case 'autoUlt': SAVE.autoUlt = !SAVE.autoUlt; writeSave(); SFX.tap(); msg(SAVE.autoUlt ? '자동 궁극기 ON' : '자동 궁극기 OFF', SAVE.autoUlt ? '#8fdc6a' : '#9fd0ff', SAVE.autoUlt ? '게이지 100%면 자동 발동' : '게이지를 눌러 직접 발동'); break;
    case 'autoEquip':
      SAVE.autoEquip = !SAVE.autoEquip; writeSave(); SFX.tap();
      if (SAVE.autoEquip) { const n = autoEquipBestAll(); refreshBattleTeam(); msg('자동 장착 ON', '#8fdc6a', n ? n + '개 슬롯 자동 장착' : '더 좋은 장비가 나오면 자동 장착'); }
      else msg('자동 장착 OFF', '#9fd0ff');
      break;
    case 'autoDeploy':
      SAVE.autoDeploy = !SAVE.autoDeploy; writeSave(); SFX.tap();
      if (SAVE.autoDeploy) { const n = autoDeployBest(); refreshBattleTeam(); msg('자동 편성 ON', '#8fdc6a', n ? n + '명 자동 교체' : '더 강한 캐릭터가 나오면 자동 교체'); }
      else msg('자동 편성 OFF', '#9fd0ff');
      break;
    case 'summon': G.rosterOpen = true; G.screen = 'battle'; G.selectedChar = null; SFX.tap(); break;
    case 'summon1': doSummon(1); break;
    case 'summon10': doSummon(10); break;
    case 'summonTicket':
      if ((SAVE.tickets || 0) > 0) {
        SAVE.tickets--; writeSave();
        const r = rollSummonOne();
        autoDeployChar(r.charId); writeSave(); refreshBattleTeam();
        G.gacha = { results: [r], t: 0, cost: 0, n: 1 };
        SFX.recruitReveal(r.grade >= 4);
      } else { SFX.deny(); }
      break;
    case 'gachaOk': G.gacha = null; SFX.tap(); break;
    case 'gachaAgain':
      if (G.gacha && G.gacha.n > 1) doSummon(10); else doSummon(1);
      break;
    case 'slotTab': UI.slotTab = d; UI.charPage = 0; UI.charScroll = 0; SFX.tap(); break;
    case 'forgeTab': UI.forgeTab = d; UI.forgePage = 0; SFX.tap(); break;
    case 'charLocked': SFX.deny(); { const c = CH_BY_ID[d]; msg('아직 만나지 못한 영웅', '#8a7ab0', c ? ('“' + (c.hint || '영혼의 공명으로 만날 수 있습니다') + '”') : ''); } break;
    case 'forge': G.screen = 'forge'; G.rosterOpen = false; G.selectedChar = null; G.charFromRoster = false; UI.forgePage = 0; SFX.tap(); break;
    case 'roster': G.rosterOpen = true; G.screen = 'battle'; G.selectedChar = null; G.charFromRoster = false; SFX.tap(); break;
    case 'arena': G.screen = 'arena'; G.rosterOpen = false; G.selectedChar = null; SFX.tap(); break;
    case 'speed': toggleSpeed(); break;
    case 'close': closeCurrentOverlay(); break;
    case 'charSlot':
      if (gradeOf(d) == null) { SFX.deny(); { const c = CH_BY_ID[d]; msg('미보유 영웅', '#8a7ab0', c ? ('“' + (c.hint || '영혼 소환으로 만날 수 있습니다') + '”') : ''); } }
      else openChar(d, !!b.fromRoster);
      break;
    case 'equipItem': {
      const it = SAVE.inv.find(x => x.uid === d);
      equipTo(G.selectedChar, d, it ? itemSlotOf(it) : 'weapon');
      SFX.equip(); msg('장착 완료', '#8fdc6a', it ? itemStatText(it, G.selectedChar) : '');
      refreshBattleTeam();
      break;
    }
    case 'iprev': UI.charPage = Math.max(0, UI.charPage - 1); UI.charScroll = 0; SFX.tap(); break;
    case 'inext': UI.charPage++; UI.charScroll = 0; SFX.tap(); break;
    case 'forgeItem': {
      const i = G.forgeSel.indexOf(d);
      if (i >= 0) G.forgeSel.splice(i, 1);
      else {
        const it = SAVE.inv.find(x => x.uid === d);
        G.forgeSel.push(d);
        if (G.forgeSel.length > 2) G.forgeSel.shift();
        if (it) it.isNew = false;
      }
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
      for (const it of SAVE.inv) { const k = itemSlotOf(it) + ':' + it.rarity; counts[k] = (counts[k] || 0) + 1; }
      for (const k in counts) {
        if (counts[k] >= 2) {
          const two = SAVE.inv.filter(i => itemSlotOf(i) + ':' + i.rarity === k).slice(0, 2);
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
  if (G.forgeResult) { G.forgeResult.t += dt; if (G.forgeResult.t > 2.6) G.forgeResult = null; }
  if (G.gacha) G.gacha.t += dt;
  if (G.zoomPulse > 0) G.zoomPulse = Math.max(0, G.zoomPulse - dt * 2.6);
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
  // 궁극기 미세 줌 펄스
  const zp = G.zoomPulse > 0.001 ? 0.022 * G.zoomPulse : 0;
  if (zp) {
    const f = LAYOUT.field;
    const cxz = f.x + f.w / 2, cyz = f.y + f.h / 2;
    ctx.translate(cxz, cyz); ctx.scale(1 + zp, 1 + zp); ctx.translate(-cxz, -cyz);
  }
  drawBattleScene();
  drawLoot();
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
  if (G.gacha) { overlayFrom = IN.hot.length; UI.overlayRect = null; drawGacha(); baseOverlay = true; }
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
