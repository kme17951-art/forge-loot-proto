'use strict';
/* ═══════════════════════════════════════════════════════════════
   RIG · R6 전장 2D 관절(본) 리깅 렌더러
   - 아군 30종 영웅 · 적(고블린/해골/늑대/임프/박쥐/슬라임) · 보스 3종
   - 정면 스탠딩 이미지를 옆으로 미는 방식을 폐기하고, 계층적 뼈대
     (root → pelvis → torso → head / cape / backLeg·frontLeg / backArm·frontArm → weapon)
     를 매 프레임 포즈 계산 후 고해상도 캔버스에 직접 벡터 렌더링한다.
   - 좌표계: 설계 단위 100 = 표준 영웅 전신 높이. y는 아래로(+), 지면 y=0.
   - R6-SD: 아담한 SD 치비 비율(모든 영웅 빌드·2족 적 약 2.0~2.2등신, 전신 높이 ≈81~100 설계 단위).
     머리를 키우고 몸통·허벅지·종아리를 줄였으며, 무기·망토·포즈 좌표는 TK(몸통 비율 계수)로 함께 스케일된다.
   - 모든 포즈는 '+x(오른쪽)를 바라보는' 로컬 좌표로 계산하고, root 변환에서
     dir(-1)로 좌우를 뒤집는다(아군은 +x, 적은 -x를 바라봄).
   ═══════════════════════════════════════════════════════════════ */
const RIG = (function () {
  const TAU = Math.PI * 2;
  const OL = '#120d1a';
  const DEG = Math.PI / 180;

  /* ───────────── 수학 유틸 ───────────── */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sm(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  /* 키프레임 보간: keys = [[t, value], ...] (오름차순) */
  function kf(p, keys) {
    if (p <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (p <= keys[i][0]) {
        const a = keys[i - 1], b = keys[i];
        const u = (p - a[0]) / ((b[0] - a[0]) || 1e-6);
        return a[1] + (b[1] - a[1]) * sm(u);
      }
    }
    return keys[keys.length - 1][1];
  }
  /* 각도 컨벤션: 0 = 아래(0,+1), +π/2 = 앞(+1,0), π = 위(0,-1) */
  function dirv(a) { return [Math.sin(a), Math.cos(a)]; }
  function rot2(x, y, ang) { const c = Math.cos(ang), s = Math.sin(ang); return [x * c - y * s, x * s + y * c]; }

  /* ───────────── 색 유틸 ───────────── */
  function parseHex(h) {
    if (typeof h !== 'string' || h.charAt(0) !== '#' || h.length < 7) return [200, 200, 210];
    const n = parseInt(h.slice(1, 7), 16);
    if (isNaN(n)) return [200, 200, 210];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixHex(a, b, t) {
    const A = parseHex(a), B = parseHex(b);
    const r = Math.round(A[0] + (B[0] - A[0]) * t), g = Math.round(A[1] + (B[1] - A[1]) * t), bl = Math.round(A[2] + (B[2] - A[2]) * t);
    return '#' + [r, g, bl].map(v => (v < 16 ? '0' : '') + v.toString(16)).join('');
  }
  function lt(h, t) { return mixHex(h, '#ffffff', clamp(t, 0, 1)); }
  function dk(h, t) { return mixHex(h, '#0a0712', clamp(t, 0, 1)); }
  function rgba(h, a) { const c = parseHex(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  let _flash = 0;
  /* 피격 플래시: 모든 채색을 흰색 쪽으로 섞어 '몸 전체가 번쩍'이게 */
  function fc(h) { return _flash > 0.02 ? mixHex(h, '#fff6e8', Math.min(0.86, _flash * 0.9)) : h; }

  /* ───────────── 그리기 기본 도형 (설계 단위) ───────────── */
  let _lw = 3.0;
  function strokeOL(g, lw) {
    if (lw === 0) return;
    g.lineWidth = lw == null ? _lw : lw;
    g.strokeStyle = OL; g.lineJoin = 'round'; g.lineCap = 'round';
    g.stroke();
  }
  /* 2점 캡슐 (관절/팔다리) */
  function rCap(g, x0, y0, x1, y1, r0, r1, fill, lw) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 0.001, ang = Math.atan2(dy, dx);
    r0 = Math.max(0.08, r0); r1 = Math.max(0.08, r1);
    g.beginPath();
    g.arc(x0, y0, r0, ang + Math.PI / 2, ang - Math.PI / 2, false);
    g.arc(x1, y1, r1, ang - Math.PI / 2, ang + Math.PI / 2, false);
    g.closePath();
    g.fillStyle = fill; g.fill();
    strokeOL(g, lw);
  }
  /* 그라디언트 캡슐(팔다리) + 하이라이트 스트릭 */
  function rLimb(g, x0, y0, x1, y1, r0, r1, base, lw, shade) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 0.001;
    const nx = dy / d, ny = -dx / d;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, rr = Math.max(0.5, (r0 + r1) / 2);
    let gr = null;
    try {
      gr = g.createLinearGradient(mx + nx * rr, my + ny * rr, mx - nx * rr, my - ny * rr);
      gr.addColorStop(0, fc(lt(base, 0.30)));
      gr.addColorStop(0.5, fc(base));
      gr.addColorStop(1, fc(dk(base, 0.30)));
    } catch (e) { gr = fc(base); }
    rCap(g, x0, y0, x1, y1, r0, r1, gr, lw);
    if (shade !== false && r0 > 2.2 && _flash < 0.5) {
      g.save();
      g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = Math.max(0.7, rr * 0.24); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0 + nx * rr * 0.46, y0 + ny * rr * 0.46); g.lineTo(x1 + nx * r1 * 0.46, y1 + ny * r1 * 0.46); g.stroke();
      g.restore();
    }
  }
  function rEll(g, cx, cy, rx, ry, rot, fill, lw) {
    g.beginPath(); g.ellipse(cx, cy, Math.max(0.05, rx), Math.max(0.05, ry), rot || 0, 0, TAU);
    g.fillStyle = fill; g.fill();
    strokeOL(g, lw);
  }
  function rCirc(g, cx, cy, r, fill, lw) { rEll(g, cx, cy, r, r, 0, fill, lw); }
  function rPoly(g, pts, fill, lw, close) {
    g.beginPath();
    for (let i = 0; i < pts.length; i++) { if (i === 0) g.moveTo(pts[i][0], pts[i][1]); else g.lineTo(pts[i][0], pts[i][1]); }
    if (close !== false) g.closePath();
    g.fillStyle = fill; g.fill();
    strokeOL(g, lw);
  }
  function rLine(g, x0, y0, x1, y1, col, lw, cap) {
    g.strokeStyle = col; g.lineWidth = lw; g.lineCap = cap || 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  /* 빛 번짐(radial, lighter) */
  function rGlow(g, cx, cy, r, col, alpha) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(cx, cy, 0.2, cx, cy, Math.max(0.5, r));
    gr.addColorStop(0, rgba('#ffffff', Math.min(1, alpha * 0.9)));
    gr.addColorStop(0.35, rgba(col, alpha * 0.65));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.restore();
  }
  /* 그라디언트 타원 */
  function rEllGrad(g, cx, cy, rx, ry, rot, colA, colB, lw) {
    let gr = null;
    const dy = Math.max(0.5, ry);
    try {
      gr = g.createLinearGradient(cx - rx * 0.3, cy - dy, cx + rx * 0.2, cy + dy);
      gr.addColorStop(0, fc(colA)); gr.addColorStop(1, fc(colB));
    } catch (e) { gr = fc(colA); }
    rEll(g, cx, cy, rx, ry, rot, gr, lw);
  }

  /* 2관절 IK: 어깨/엉덩이(p0)에서 목표(target)까지 L1·L2 뼈로 굽힘 */
  function ik2(x0, y0, tx, ty, L1, L2, bend) {
    let dx = tx - x0, dy = ty - y0;
    let d = Math.hypot(dx, dy) || 0.001;
    const maxD = L1 + L2 - 0.05, minD = Math.abs(L1 - L2) + 0.05;
    if (d > maxD) { const k = maxD / d; dx *= k; dy *= k; d = maxD; }
    else if (d < minD) { const k = minD / d; dx *= k; dy *= k; d = minD; }
    const th = Math.atan2(dx, dy);
    const ca = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const A = Math.acos(ca);
    const a1 = th + bend * A;
    const ex = x0 + Math.sin(a1) * L1, ey = y0 + Math.cos(a1) * L1;
    const a2 = Math.atan2(x0 + dx - ex, y0 + dy - ey);
    const d2 = Math.hypot(x0 + dx - ex, y0 + dy - ey);
    const hx = ex + Math.sin(a2) * d2, hy = ey + Math.cos(a2) * d2;
    return { ex, ey, hx, hy, a1, a2 };
  }

  /* ═════════════ 스펙(외형 데이터) ═════════════ */
  /* ── R6-SD(아담한 SD 치비 비율): 모든 빌드를 약 2.0~2.2등신(headR*2 = 1등신)으로 축소 ──
     몸통·허벅지·종아리를 줄이고 머리를 키워 전신 높이(≈87~94 설계 단위)는 콤팩트하게 유지한다. */
  const BUILDS = {
    hero:  { headR: 21.6, torsoLen: 24, torsoW: 12.0, leg1: 12.2, leg2: 11.4, arm1: 11.2, arm2: 10.2, hand: 3.3, footDrop: 3.5 },
    tall:  { headR: 21.4, torsoLen: 25, torsoW: 11.8, leg1: 12.5, leg2: 11.5, arm1: 11.6, arm2: 10.6, hand: 3.3, footDrop: 3.5 },
    slim:  { headR: 21.4, torsoLen: 23.5, torsoW: 10.6, leg1: 12, leg2: 11.2, arm1: 11, arm2: 10, hand: 3.1, footDrop: 3.5 },
    bulky: { headR: 21.0, torsoLen: 24, torsoW: 14.2, leg1: 11.8, leg2: 11.0, arm1: 11.8, arm2: 10.6, hand: 3.7, footDrop: 3.8 },
    chibi: { headR: 21.4, torsoLen: 22, torsoW: 11.0, leg1: 10.8, leg2: 10.0, arm1: 9.8, arm2: 9.0, hand: 3.0, footDrop: 3.2 },
    golem: { headR: 18.6, torsoLen: 20.5, torsoW: 17.0, leg1: 11, leg2: 10, arm1: 13, arm2: 12, hand: 5.2, footDrop: 4.2 },
    robot: { headR: 20.0, torsoLen: 22.5, torsoW: 13.0, leg1: 11.6, leg2: 10.8, arm1: 11.4, arm2: 10.4, hand: 4.2, footDrop: 4.0 }
  };
  const WLEN = { sword: 26, great: 37, dagger: 15.5, axe: 25, hammer: 27, spear: 40, staff: 32, bow: 0, gun: 0 };
  const SPEC_CACHE = {};
  function heroSpec(id, asc) {
    const key = id + (asc ? '|asc' : '');
    if (SPEC_CACHE[key]) return SPEC_CACHE[key];
    const c = (typeof CH_BY_ID !== 'undefined' && CH_BY_ID[id]) || null;
    const a0 = (typeof CHAR_ART !== 'undefined' && CHAR_ART[id]) || {};
    const art = (asc && a0.asc) ? Object.assign({}, a0, a0.asc) : Object.assign({}, a0);
    const build = art.build || 'hero';
    const B = BUILDS[build] || BUILDS.hero;
    const w = (c && c.weapon) || 'sword';
    let style = 'sword';
    if (id === 'bard' || art.offhand === 'lute') style = 'lute';
    else if (art.weapon === 'none') style = 'golem';
    else if (w === 'sword') style = 'sword';
    else if (w === 'great') style = 'great';
    else if (w === 'dagger') style = art.dual ? 'dual' : 'dagger';
    else if (w === 'axe') style = 'axe';
    else if (w === 'hammer') style = 'hammer';
    else if (w === 'spear') style = 'spear';
    else if (w === 'bow') style = 'bow';
    else if (w === 'gun') style = 'gun';
    else if (w === 'staff') style = 'staff';
    else if (w === 'orb') style = 'orb';
    const shield = !!(art.offhand && String(art.offhand).indexOf('shield') === 0);
    const body = art.body || 'leather';
    const c1 = art.c1 || '#6a6a8a', c2 = art.c2 || '#3d3d58', c3 = art.c3 || '#ffd76a';
    const armor = art.armor || lt(c1, 0.18), shoulder = art.shoulder || lt(armor, 0.1);
    const skin = art.skin || '#f1c39a', skinD = art.skinD || '#c98f68';
    const armored = body === 'plate' || body === 'scale' || body === 'robot' || body === 'rock';
    let armUp, armLo, handCol, padCol, legUp, legLo, boot, torsoCol;
    if (armored) {
      armUp = armor; armLo = armor; handCol = mixHex(armor, c2, 0.42); padCol = shoulder;
      legUp = armor; legLo = armor; boot = dk(c2, 0.05); torsoCol = armor;
    } else if (body === 'robe') {
      armUp = c1; armLo = c1; handCol = skin; padCol = shoulder;
      legUp = skin; legLo = dk(skin, 0.12); boot = dk(c2, 0.12); torsoCol = c1;
    } else if (body === 'cloth') {
      armUp = c1; armLo = c1; handCol = skin; padCol = shoulder;
      legUp = dk(c1, 0.22); legLo = dk(c1, 0.28); boot = dk(c2, 0.1); torsoCol = c1;
    } else if (body === 'dragon') {
      armUp = skin; armLo = skin; handCol = skin; padCol = shoulder;
      legUp = skin; legLo = skin; boot = dk(skin, 0.25); torsoCol = skin;
    } else { // leather
      armUp = c1; armLo = skin; handCol = skin; padCol = shoulder;
      legUp = dk(c1, 0.22); legLo = dk(c1, 0.2); boot = dk(c2, 0.08); torsoCol = c1;
    }
    const sp = {
      id, asc: !!asc, art, build, B, style, shield, dual: !!art.dual, body,
      twoHand: style === 'great' && !shield,
      fan: art.offhand === 'fan',
      heavy: style === 'hammer' || style === 'golem' || style === 'great' || build === 'bulky' || build === 'golem' || build === 'robot',
      merTail: art.tail === 'mer',
      skin, skinD, hair: art.hair || '#3a2a32', hair2: art.hair2 || lt(art.hair || '#3a2a32', 0.35),
      eye: art.eye || '#2f2f3f', c1, c2, c3, armor, shoulder, padCol,
      wcol: art.wcol || '#dfe6f2', wcol2: art.wcol2 || c3,
      cape: art.cape || null, capeLen: art.capeLen || 0,
      armUp, armLo, handCol, legUp, legLo, boot, torsoCol,
      glow: art.glow || null, aura: art.aura || null,
      WLEN: WLEN[style] || 24
    };
    SPEC_CACHE[key] = sp;
    return sp;
  }

  /* ═════════════ 포즈 계산 (순수 수학) ═════════════ */
  function legFK(hipX, hipY, leg, B) {
    const knee = { x: hipX + Math.sin(leg.a1) * B.leg1, y: hipY + Math.cos(leg.a1) * B.leg1 };
    const ankle = { x: knee.x + Math.sin(leg.a2) * B.leg2, y: knee.y + Math.cos(leg.a2) * B.leg2 };
    return { hip: { x: hipX, y: hipY }, knee, ankle, foot: leg.foot || 0 };
  }
  function mkArm(sh, ik) {
    return { sh: { x: sh.x, y: sh.y }, el: { x: ik.ex, y: ik.ey }, hand: { x: ik.hx, y: ik.hy }, a1: ik.a1, a2: ik.a2 };
  }

  function computeHeroPose(sp, o) {
    const B = sp.B, t = o.t || 0, seed = o.seed || 0;
    const breathK = o.breath == null ? 1 : o.breath;
    const breath = Math.sin(t * 2.6 + seed) * breathK;
    const atkRaw = o.atkP == null ? null : clamp(o.atkP, 0, 1);
    const castRaw = o.castP == null ? null : clamp(o.castP, 0, 1);
    const isCast = castRaw != null;
    const isAtk = atkRaw != null && !isCast;
    const acting = isCast || isAtk;
    const p = isCast ? castRaw : (isAtk ? atkRaw : 0);
    const stun = !!o.stun;
    const hurt = clamp(o.hurt || 0, 0, 1);
    const walking = !!o.moving && !acting && !stun && !sp.merTail;
    const wp = o.walkPhase || 0;
    const TK = (B.leg1 + B.leg2 + B.footDrop + B.torsoLen) / 65.6;
    const P = (x, y) => ({ x: x * TK, y: y * TK });

    const keyW = isCast ? [[0, 0], [0.38, 1], [0.50, 0.55], [0.70, 0.05], [1, 0]] : [[0, 0], [0.22, 1], [0.34, 0], [1, 0]];
    const keyS = isCast ? [[0.38, 0], [0.55, 1], [0.76, 0.86], [1, 0]] : [[0.22, 0], [0.40, 1], [0.58, 0.72], [0.86, 0.04], [1, 0]];
    let w = acting ? kf(p, keyW) : 0;
    let s = acting ? kf(p, keyS) : 0;
    const bl = (idle, wind, strike) => [
      idle[0] + (wind[0] - idle[0]) * w + (strike[0] - idle[0]) * s,
      idle[1] + (wind[1] - idle[1]) * w + (strike[1] - idle[1]) * s
    ];

    let tA = P(7.5, -47), tB = P(-4.5, -46);
    let wang = 2.45;
    const ex = {};
    let trail = 0, glow = 0;
    let leanAdd = 0, lungeAdd = 0, crouch = 0, headAdd = 0, extraLegF = 0, extraLegB = 0;
    const st = sp.style;

    if (st === 'sword' || st === 'axe' || st === 'dagger' || st === 'dual') {
      if (st === 'dagger' || st === 'dual') {
        const kw = isCast ? keyW : [[0, 0], [0.16, 1], [0.27, 0], [1, 0]];
        const ks = isCast ? keyS : [[0.16, 0], [0.33, 1], [0.52, 0.70], [0.85, 0.04], [1, 0]];
        w = acting ? kf(p, kw) : 0; s = acting ? kf(p, ks) : 0;
      }
      const tab = {
        sword:  { idle: [14, -45], wind: [-25, -64], strike: [15, -47.5], ai: 2.15, aw: 3.95, as: 0.92, cw: [-25, -66], cs: [16, -46], caw: 4.00, cas: 0.78 },
        axe:    { idle: [13.5, -45], wind: [-25, -64], strike: [15, -47], ai: 2.15, aw: 3.95, as: 0.85, cw: [-25, -66], cs: [16, -45], caw: 4.00, cas: 0.74 },
        dagger: { idle: [13, -45], wind: [-25, -63], strike: [14.5, -47], ai: 1.62, aw: 3.50, as: 0.85, cw: [-25, -65], cs: [15.5, -45], caw: 3.60, cas: 0.78 },
        dual:   { idle: [12.5, -45], wind: [-25, -63], strike: [14, -47], ai: 1.62, aw: 3.50, as: 0.85, cw: [-25, -65], cs: [15, -45], caw: 3.60, cas: 0.78 }
      }[st];
      const wi = isCast ? tab.cw : tab.wind;
      const si = isCast ? tab.cs : tab.strike;
      const aw = isCast ? tab.caw : tab.aw;
      const as = isCast ? tab.cas : tab.as;
      const h = bl(tab.idle, wi, si);
      tA = P(h[0], h[1]);
      wang = tab.ai + (aw - tab.ai) * w + (as - tab.ai) * s;
      leanAdd = -0.20 * w + (isCast ? 0.34 : 0.27) * s;
      lungeAdd = -2.0 * w + (isCast ? 7.0 : 5.2) * s;
      crouch = 0.16 * s;
      extraLegF = 0.26 * w + 0.30 * s;
      extraLegB = -(0.20 * w + 0.36 * s);
      headAdd = -0.05 * w + 0.08 * s;
      trail = s;
      if (st === 'dual') {
        const pB = clamp(p - 0.055, 0, 1);
        const wB = acting ? kf(pB, isCast ? keyW : [[0, 0], [0.16, 1], [0.27, 0], [1, 0]]) : 0;
        const sB = acting ? kf(pB, isCast ? keyS : [[0.16, 0], [0.33, 1], [0.52, 0.70], [0.85, 0.04], [1, 0]]) : 0;
        const hB = [4.5 + (-25 - 4.5) * wB + (10.5 - 4.5) * sB, -43 + (-63 + 43) * wB + (-48 + 43) * sB];
        tB = P(hB[0], hB[1]);
        ex.wangB = 1.75 + (3.45 - 1.75) * wB + (0.78 - 1.75) * sB;
        ex.strikeB = sB;
      } else if (sp.shield) {
        tB = P(10.5 + 3.0 * s + 0.8 * w, -48 - 1.2 * s);
        ex.shieldTilt = 0.10 + 0.10 * s;
      } else if (sp.fan) {
        tB = P(6.5 + 2.0 * s, -50 - 3.0 * s);
        ex.fanTilt = -0.55 - 0.5 * s;
      } else {
        tB = P(-4.5 - 2.5 * w + 4.0 * s, -46 + 3 * s);
      }
    } else if (st === 'great') {
      const h = bl([13, -44], isCast ? [-29, -68] : [-28, -66], isCast ? [16, -44.5] : [15.5, -45.5]);
      tA = P(h[0], h[1]);
      wang = 2.20 + ((4.02) - 2.20) * w + ((isCast ? 0.74 : 0.82) - 2.20) * s;
      leanAdd = -0.14 * w + (isCast ? 0.36 : 0.32) * s;
      lungeAdd = -3.0 * w + (isCast ? 8.5 : 6.6) * s;
      crouch = 0.20 * s;
      extraLegF = 0.30 * w + 0.34 * s;
      extraLegB = -(0.24 * w + 0.40 * s);
      headAdd = -0.06 * w + 0.09 * s;
      trail = s;
      if (sp.shield) {
        tB = P(10.5 + 3.2 * s + 0.8 * w, -47.5 - 1.2 * s);
        ex.shieldTilt = 0.10 + 0.12 * s;
      } else {
        ex.twoHand = true;
      }
    } else if (st === 'hammer') {
      const kw = isCast ? keyW : [[0, 0], [0.26, 1], [0.38, 0], [1, 0]];
      const ks = isCast ? keyS : [[0.26, 0], [0.45, 1], [0.64, 0.85], [0.90, 0.05], [1, 0]];
      w = acting ? kf(p, kw) : 0; s = acting ? kf(p, ks) : 0;
      const h = bl([13, -45], isCast ? [-28, -70] : [-28, -68], isCast ? [14.5, -43] : [14, -44]);
      tA = P(h[0], h[1]);
      wang = 2.25 + (4.00 - 2.25) * w + ((isCast ? 0.82 : 0.94) - 2.25) * s;
      leanAdd = -0.16 * w + (isCast ? 0.38 : 0.34) * s;
      lungeAdd = -2.5 * w + (isCast ? 8 : 6.2) * s;
      crouch = 0.20 * s;
      extraLegF = 0.28 * w + 0.32 * s;
      extraLegB = -(0.22 * w + 0.38 * s);
      headAdd = -0.06 * w + 0.10 * s;
      trail = s * 0.9;
      tB = P(-5 - 2 * w + 4 * s, -46 + 3 * s);
    } else if (st === 'spear') {
      const h = bl([11, -47], isCast ? [-8, -52] : [-6, -52], isCast ? [17, -53] : [16, -53]);
      tA = P(h[0], h[1]);
      wang = 0.95 + (1.0 - 0.95) * w + (1.45 - 0.95) * s;
      leanAdd = -0.14 * w + 0.20 * s;
      lungeAdd = -4 * w + (isCast ? 11 : 9) * s;
      crouch = 0.14 * s;
      extraLegF = 0.30 * w + 0.28 * s;
      extraLegB = -(0.20 * w + 0.44 * s);
      headAdd = 0.05 * s;
      trail = Math.min(1, s * 0.85 + 0.25 * s * s);
      ex.twoHand = true;
      ex.thrust = s;
    } else if (st === 'golem') {
      const h = bl([11, -43], isCast ? [-33, -76] : [-32, -74], isCast ? [14, -39] : [13.5, -40]);
      tA = P(h[0], h[1]);
      const hb = bl([-5, -43], [-31, -78], [6, -38]);
      tB = P(hb[0], hb[1]);
      ex.fist = 1;
      leanAdd = -0.22 * w + 0.30 * s;
      lungeAdd = -2 * w + 5.5 * s;
      crouch = 0.16 * s;
      extraLegF = 0.22 * w + 0.26 * s;
      extraLegB = -(0.20 * w + 0.32 * s);
      headAdd = 0.08 * s;
      trail = s * 0.7;
      wang = 0;
    } else if (st === 'bow') {
      let raise = 0, draw = 0, snap = 0;
      if (isCast) {
        raise = kf(p, [[0, 0], [0.22, 1], [0.78, 1], [1, 0]]);
        draw = kf(p, [[0, 0], [0.40, 1], [0.62, 1], [0.69, 0], [1, 0]]);
        snap = kf(p, [[0, 0], [0.62, 0], [0.69, 1], [0.92, 0.2], [1, 0]]);
      } else if (isAtk) {
        raise = kf(p, [[0, 0], [0.18, 1], [0.84, 1], [1, 0]]);
        draw = kf(p, [[0, 0], [0.44, 1], [0.63, 1], [0.68, 0], [1, 0]]);
        snap = kf(p, [[0, 0], [0.62, 0], [0.68, 1], [0.90, 0.18], [1, 0]]);
      }
      const idleA = P(13.5, -51), aimA = P(isCast ? 23 : 22, -52);
      tA = { x: idleA.x + (aimA.x - idleA.x) * raise, y: idleA.y + (aimA.y - idleA.y) * raise };
      const idleB = P(9, -48), nock = P(13, -54), anchor = P(1.0, -56);
      const dbx = nock.x + (anchor.x - nock.x) * draw - 1.6 * snap * TK;
      const dby = nock.y + (anchor.y - nock.y) * draw - 2.2 * snap * TK;
      tB = { x: idleB.x + (dbx - idleB.x) * raise, y: idleB.y + (dby - idleB.y) * raise };
      ex.bowRaise = raise; ex.bowDraw = draw; ex.bowSnap = snap;
      ex.bowTilt = 0.10 * raise + 0.12 * snap;
      leanAdd = -0.05 * raise + 0.06 * snap;
      lungeAdd = -2.5 * draw + 1.8 * snap;
      extraLegF = 0.16 * raise + 0.10 * draw;
      extraLegB = -(0.10 * raise + 0.22 * draw);
      headAdd = -0.02 * raise;
      glow = isCast ? draw : 0.25 * draw;
    } else if (st === 'gun') {
      let raise = 0, rec = 0, muz = 0;
      if (isCast) {
        raise = kf(p, [[0, 0], [0.16, 1], [0.86, 1], [1, 0]]);
        rec = kf(p, [[0, 0], [0.15, 1], [0.32, 0.2], [0.48, 1], [0.66, 0.2], [0.84, 0.8], [1, 0]]);
        muz = kf(p, [[0, 0], [0.10, 1], [0.34, 0], [0.45, 0.8], [0.62, 0], [0.78, 0.8], [1, 0]]);
      } else if (isAtk) {
        raise = kf(p, [[0, 0], [0.16, 1], [0.84, 1], [1, 0]]);
        rec = kf(p, [[0.08, 0], [0.16, 1], [0.50, 0.25], [0.86, 0], [1, 0]]);
        muz = kf(p, [[0.07, 0], [0.15, 1], [0.42, 0], [1, 0]]);
      }
      const idle = P(13, -47), aim = P(16.5, -55);
      tA = { x: idle.x + (aim.x - idle.x) * raise - 3.0 * rec * TK, y: idle.y + (aim.y - idle.y) * raise - 1.4 * rec * TK };
      wang = 1.20 + (1.57 - 1.20) * raise + 0.30 * rec;
      ex.muzzle = muz;
      tB = P(-4.5, -45);
      leanAdd = -0.05 * raise - 0.04 * rec;
      lungeAdd = -0.8 * rec;
      extraLegF = 0.12 * raise;
      extraLegB = -(0.16 * raise);
      headAdd = -0.03 * rec;
    } else if (st === 'staff') {
      const h = bl([14, -49], isCast ? [-30, -70] : [-30, -68], isCast ? [15.5, -52] : [15, -51]);
      tA = P(h[0], h[1]);
      wang = 2.75 + ((isCast ? 3.78 : 3.70) - 2.75) * w + ((isCast ? 1.95 : 2.02) - 2.75) * s;
      leanAdd = -0.16 * w + 0.22 * s;
      lungeAdd = -2 * w + (isCast ? 6 : 4.5) * s;
      crouch = 0.12 * s;
      extraLegF = 0.20 * w + 0.22 * s;
      extraLegB = -(0.16 * w + 0.26 * s);
      headAdd = -0.04 * w + 0.06 * s;
      glow = Math.min(1.4, w * 0.5 + s * 1.1);
      const bx = -4 + (isCast ? -20 * w + 9 * s : 3.5 * s);
      const by = -46 + (isCast ? -3 * w - 4 * s : -6 * s);
      tB = P(bx, by);
    } else if (st === 'orb') {
      const h = bl([12, -50], isCast ? [-24, -60] : [-1.5, -55], isCast ? [15.5, -58] : [16, -56]);
      tA = P(h[0], h[1]);
      const oh = bl([16, -56], isCast ? [-2, -132] : [0, -64], isCast ? [26, -62] : [27, -58]);
      const bobY = (acting ? 0 : 1.8 * Math.sin(t * 3.1 + seed)) + (stun ? 6 : 0);
      ex.orb = { x: oh[0] * TK, y: (oh[1] + bobY) * TK };
      ex.orbSize = 4.9 + 0.5 * Math.sin(t * 4 + seed) + glow * 1.2 + 2.2 * s;
      leanAdd = -0.12 * w + 0.18 * s;
      lungeAdd = -1.5 * w + 4.5 * s;
      crouch = 0.10 * s;
      extraLegF = 0.18 * w + 0.24 * s;
      extraLegB = -(0.14 * w + 0.28 * s);
      glow = Math.min(1.4, w * 0.5 + s * 1.0);
      const bx = -4 + (isCast ? -20 * w + 7 * s : 2.5 * s);
      const by = -46 + (isCast ? -3 * w - 4 * s : -4 * s);
      tB = P(bx, by);
    } else if (st === 'lute') {
      let strumY, strumX;
      if (isCast) {
        strumY = -45 + 8.6 * Math.sin(p * TAU * 2.6 - 0.5);
        strumX = 22 + 1.5 * Math.cos(p * TAU * 2.6 - 0.5);
        leanAdd = 0.05 * Math.sin(p * TAU * 2.6);
      } else if (isAtk) {
        strumY = -45 + 7.4 * Math.sin(p * TAU * 1.5 - 0.7);
        strumX = 22 + 1.3 * Math.cos(p * TAU * 1.5 - 0.7);
        leanAdd = 0.045 * Math.sin(p * TAU * 1.5);
      } else {
        strumY = -45 + 1.5 * Math.sin(t * 2.2 + seed);
        strumX = 21.6 + 0.4 * Math.sin(t * 4.4 + seed);
        leanAdd = 0.02 * Math.sin(t * 2.2 + seed);
      }
      tA = P(strumX, strumY);
      tB = P(14.5, -40.5 - (acting ? 1.2 * s : 0) + 0.6 * Math.sin(t * 2.6 + seed));
      ex.luteTilt = 0.32 - 0.10 * s + 0.03 * Math.sin(t * 2.6 + seed);
      ex.strum = acting ? 1 : 0.25;
      glow = isCast ? 0.6 : 0;
    }

    if (stun) {
      leanAdd += 0.18; headAdd += 0.26;
      tA = P(3, -40); tB = P(-4, -40); wang = 1.55; ex.orb = null; trail = 0; glow = 0;
      if (ex.twoHand) ex.twoHand = false;
    }

    let lean = 0.045 + 0.014 * breath + leanAdd - 0.22 * hurt;
    let headTilt = -0.025 * breath + headAdd - 0.14 * hurt;
    let lunge = lungeAdd - 3.0 * hurt;

    let legF = { a1: 0.12, a2: 0.02, foot: 0 };
    let legB = { a1: -0.20, a2: -0.16, foot: 0 };
    if (acting) {
      legF = { a1: 0.12 + extraLegF, a2: 0.12 + extraLegF - 0.10 - crouch, foot: 0 };
      legB = { a1: -0.20 + extraLegB, a2: -0.20 + extraLegB - 0.04 - crouch * 0.8, foot: 0 };
    } else if (walking) {
      const A = (sp.heavy ? 0.50 : 0.62) * (sp.build === 'chibi' ? 1.12 : 1);
      const mkLeg = (ph) => {
        const sw = Math.sin(ph), cs = Math.cos(ph);
        const swing = Math.max(0, cs);
        const a1 = 0.07 + A * sw;
        const knee = 0.10 + (sp.heavy ? 0.82 : 1.0) * Math.pow(swing, 1.25);
        const a2 = a1 - knee;
        const push = Math.max(0, -sw);
        const foot = 0.55 * swing + 0.30 * push * (0.35 + Math.max(0, -cs));
        return { a1, a2, foot };
      };
      legF = mkLeg(wp); legB = mkLeg(wp + Math.PI);
      lean = 0.085 + 0.022 * Math.sin(wp * 2) + 0.012 * breath + leanAdd * 0.4 - 0.22 * hurt;
      headTilt = -0.035 + 0.018 * Math.sin(wp * 2 + 0.5) + headAdd * 0.5;
    } else {
      const flex = 0.02 * (breath * 0.5 + 0.5);
      legF.a2 -= flex; legB.a2 -= flex;
      if (stun) { legF = { a1: 0.05, a2: 0.02, foot: 0 }; legB = { a1: -0.1, a2: -0.1, foot: 0 }; }
    }

    /* pelvis 높이: 지면에 닿는 발(가장 낮은 발)이 정확히 y=0에 닿도록 자동 보정 → 허공 게걸음 방지 */
    let pelvisY;
    let hipBob = 0;
    if (sp.merTail) {
      pelvisY = -26 - 1.2 * (0.5 + 0.5 * Math.sin(t * 2.4 + seed)) + (walking ? -2.2 * Math.abs(Math.sin(wp)) : 0);
    } else {
      const reachF = B.leg1 * Math.cos(legF.a1) + B.leg2 * Math.cos(legF.a2) + B.footDrop;
      const reachB = B.leg1 * Math.cos(legB.a1) + B.leg2 * Math.cos(legB.a2) + B.footDrop;
      pelvisY = -Math.max(reachF, reachB);
    }
    const torsoLen = B.torsoLen;
    const tx = Math.sin(lean), ty = -Math.cos(lean);
    const pelvis = { x: 0, y: pelvisY + hipBob };
    const neck = { x: tx * torsoLen, y: pelvis.y + ty * torsoLen };
    const shC = { x: tx * torsoLen * 0.82, y: pelvis.y + ty * torsoLen * 0.82 };
    const hAng = lean + headTilt;
    const headR = B.headR;
    const headC = { x: neck.x + Math.sin(hAng) * headR * 0.92, y: neck.y - Math.cos(hAng) * headR * 0.92 };
    const headRot = hAng * 0.55;
    const shF = { x: shC.x + 1.8, y: shC.y + 0.6 };
    const shB = { x: shC.x - 1.8, y: shC.y + 0.6 };

    if (ex.twoHand) {
      const dv = dirv(wang);
      tB = { x: tA.x - dv[0] * 8 * TK, y: tA.y - dv[1] * 8 * TK };
    }

    const armA = mkArm(shF, ik2(shF.x, shF.y, tA.x, tA.y, B.arm1, B.arm2, -1));
    const armB = mkArm(shB, ik2(shB.x, shB.y, tB.x, tB.y, B.arm1, B.arm2, -1));
    const legFp = legFK(1.6, pelvis.y, legF, B);
    const legBp = legFK(-1.6, pelvis.y, legB, B);

    /* 무기 끝(검기 궤적 샘플링용) */
    let tip = null;
    if (st === 'sword' || st === 'great' || st === 'dagger' || st === 'axe' || st === 'hammer' || st === 'spear' || st === 'staff') {
      const L = st === 'staff' ? 30 : WLEN[st];
      const dv = dirv(wang);
      tip = { x: armA.hand.x + dv[0] * L * TK, y: armA.hand.y + dv[1] * L * TK };
    } else if (st === 'dual') {
      const dv = dirv(wang), dv2 = dirv(ex.wangB || 1.6);
      tip = { x: armA.hand.x + dv[0] * WLEN.dagger * TK, y: armA.hand.y + dv[1] * WLEN.dagger * TK };
      ex.tipB = { x: armB.hand.x + dv2[0] * WLEN.dagger * TK, y: armB.hand.y + dv2[1] * WLEN.dagger * TK };
    } else if (st === 'golem') {
      tip = { x: armA.hand.x, y: armA.hand.y };
    } else if (st === 'orb' && ex.orb) {
      tip = ex.orb;
    } else if (st === 'lute') {
      tip = { x: armA.hand.x + 3, y: armA.hand.y };
    }

    /* 망토 물리 흔들림 체인 */
    const cape = [];
    if (sp.cape) {
      const len = (sp.capeLen || 0.55) * 46 * TK;
      const n = 4, seg = len / n;
      const sweep = 0.42 + 0.12 * breath + (walking ? 0.55 + 0.10 * Math.sin(wp * 2) : 0) + 0.50 * w - 0.18 * s + 0.35 * hurt;
      const amp = 0.08 + (walking ? 0.12 : 0) + 0.05 * s;
      let cx = shB.x - 2.2, cy = shB.y - 1.2;
      cape.push({ x: cx, y: cy });
      for (let i = 1; i <= n; i++) {
        const th = sweep * (0.15 + 0.26 * i) + Math.sin(t * 3.2 + seed + i * 0.9) * amp * i;
        cx += -Math.sin(th) * seg; cy += Math.cos(th) * seg;
        cape.push({ x: cx, y: cy });
      }
    }

    return {
      sp, o, t, seed, p, w, s, acting, isCast, isAtk, walking, stun, hurt, wp,
      lean, headTilt, headRot, lunge, TK, ex, trail, glow, wang,
      pelvis, neck, shC, shF, shB, headC, headR, shFp: shF,
      armA, armB, legF: legFp, legB: legBp, legFa: legF, legBa: legB,
      tip, cape,
      footDrop: B.footDrop,
      wobble: Math.sin(t * 2.4 + seed)
    };
  }

  /* ═════════════ 히어로 그리기 ═════════════ */
  function drawHero(g, charId, o) {
    const sp = heroSpec(charId, o.asc);
    if (!sp.art || !sp.art.skin) return false;
    const pose = computeHeroPose(sp, o);
    const k = (o.h || 46) / 100;
    _flash = o.flash || 0;
    _lw = 3.0;
    g.save();
    g.translate(o.x, o.y);
    g.scale((o.dir === -1 ? -1 : 1) * k, k);
    if (pose.lunge) g.translate(pose.lunge, 0);
    if (o.deadK != null) g.globalAlpha *= clamp(1 - o.deadK * 0.6, 0, 1);
    drawHeroBody(g, sp, pose, o);
    g.restore();
    _flash = 0;
    return true;
  }

  function drawHeroBody(g, sp, pose, o) {
    const st = sp.style;
    drawWings(g, sp, pose);
    drawTails(g, sp, pose);
    drawCape(g, sp, pose);
    drawHairBack(g, sp, pose);
    drawBackItem(g, sp, pose);
    drawScarfTail(g, sp, pose);
    drawCollar(g, sp, pose);

    if (sp.merTail) {
      drawMerTail(g, sp, pose);
      drawSkirt(g, sp, pose);
    } else {
      drawLeg(g, sp, pose, pose.legB, true);
      drawLeg(g, sp, pose, pose.legF, false);
      drawSkirt(g, sp, pose);
    }

    const offFront = sp.shield || sp.twoHand || st === 'great' || st === 'golem' || st === 'bow' || st === 'lute';
    if (!offFront && !sp.dual && !sp.fan) drawArm(g, sp, pose, pose.armB, true, 'free');

    drawTorso(g, sp, pose);
    drawHead(g, sp, pose);

    if (sp.dual && !sp.fan) {
      drawArm(g, sp, pose, pose.armB, true, 'weaponB');
      drawBlade(g, sp, pose.armB.hand.x, pose.armB.hand.y, pose.ex.wangB || 1.6, WLEN.dagger * pose.TK, sp.wcol, sp.wcol2, { dagger: true, glow: pose.ex.strikeB > 0.2 ? 0.5 : 0 });
    } else if (sp.fan) {
      drawArm(g, sp, pose, pose.armB, true, 'free');
      drawFan(g, sp, pose);
    }
    if (sp.shield && st !== 'bow') {
      drawArm(g, sp, pose, pose.armB, true, 'shield');
      drawShield(g, sp, pose, pose.armB.hand.x, pose.armB.hand.y, pose.ex.shieldTilt || 0.1);
    } else if (sp.twoHand && st !== 'great') {
      drawArm(g, sp, pose, pose.armB, true, 'weaponB');
    } else if (st === 'great' && !sp.shield) {
      drawArm(g, sp, pose, pose.armB, true, 'weaponB');
    } else if (st === 'golem') {
      drawArm(g, sp, pose, pose.armB, true, 'fist');
      drawFist(g, sp, pose.armB.hand.x, pose.armB.hand.y);
    } else if (st === 'lute') {
      drawArm(g, sp, pose, pose.armB, true, 'lute');
      drawLute(g, sp, pose);
    } else if (st === 'bow') {
      drawArm(g, sp, pose, pose.armA, false, 'bow');
      drawBow(g, sp, pose);
      drawBowString(g, sp, pose);
      drawArm(g, sp, pose, pose.armB, true, 'free');
    }

    if (st !== 'bow') {
      drawArm(g, sp, pose, pose.armA, false, 'weapon');
      if (st === 'golem') drawFist(g, sp, pose.armA.hand.x, pose.armA.hand.y);
      else if (st === 'staff') drawStaff(g, sp, pose);
      else if (st === 'orb') drawOrb(g, sp, pose);
      else if (st === 'lute') { /* 류트는 armB 쪽에서 그림 */ }
      else if (st === 'gun') drawGun(g, sp, pose);
      else drawBlade(g, sp, pose.armA.hand.x, pose.armA.hand.y, pose.wang, sp.WLEN * pose.TK, sp.wcol, sp.wcol2, { kind: st, glow: pose.trail });
    }

    if (pose.trail > 0.08) drawTrail(g, sp, pose, o);
    if (pose.glow > 0.04) drawTipGlow(g, sp, pose);
    if (_flash > 0.08) {
      const cy = (pose.shC.y + pose.pelvis.y) / 2;
      g.save(); g.globalCompositeOperation = 'lighter';
      g.globalAlpha *= Math.min(0.55, _flash * 0.5);
      g.fillStyle = '#fff4e0';
      g.beginPath(); g.ellipse(0, cy, 16, 34, 0, 0, TAU); g.fill();
      g.restore();
    }
  }

  /* ── 다리 ── */
  function drawLeg(g, sp, pose, leg, isBack) {
    const B = sp.B, a = sp.art;
    const dkAmt = isBack ? 0.20 : 0;
    const upC = dk(sp.legUp, dkAmt), loC = dk(sp.legLo, dkAmt), bootC = dk(sp.boot, dkAmt);
    const rTh = (sp.build === 'golem' ? 4.8 : sp.build === 'chibi' ? 3.5 : sp.build === 'bulky' ? 4.2 : 3.7) * (B.torsoW / 10.4);
    const rSh = rTh * 0.84, rAnk = rTh * 0.62;
    rLimb(g, leg.hip.x, leg.hip.y, leg.knee.x, leg.knee.y, rTh, rSh, upC, null, !isBack);
    if (sp.body === 'plate' || sp.body === 'scale' || sp.body === 'robot') {
      // 무릎 관절 가드
      rCirc(g, leg.knee.x, leg.knee.y, rSh * 0.92, fc(dk(sp.c3, dkAmt + 0.05)), 2.2);
    } else if (sp.body === 'robe' || sp.body === 'cloth') {
      // 부츠 상단 장식
    }
    rLimb(g, leg.knee.x, leg.knee.y, leg.ankle.x, leg.ankle.y, rSh, rAnk, loC, null, !isBack);
    // 발(발끝 방향 회전)
    const fs = (B.leg1 + B.leg2) / 29;
    const hx0 = -1.9 * fs, hy0 = 0.8, tx0 = 7.4 * fs, ty0 = 1.3;
    const hh = rot2(hx0, hy0, leg.foot), tt = rot2(tx0, ty0, leg.foot);
    const heel = { x: leg.ankle.x + hh[0], y: leg.ankle.y + hh[1] };
    const toe = { x: leg.ankle.x + tt[0], y: leg.ankle.y + tt[1] };
    rLimb(g, heel.x, heel.y, toe.x, toe.y, 2.25 * fs, 2.45 * fs, bootC, null, !isBack);
    if (sp.body === 'plate' || sp.body === 'robot') {
      rLine(g, leg.ankle.x + hh[0] * 0.4, leg.ankle.y + hh[1] * 0.4 - 1.2, leg.ankle.x + tt[0] * 0.7, leg.ankle.y + tt[1] * 0.7 - 1.2, rgba('#ffffff', 0.35), 0.9);
    }
  }

  /* ── 팔 ── */
  function drawArm(g, sp, pose, arm, isOff, role) {
    const B = sp.B;
    const dkAmt = isOff ? 0.16 : 0;
    const armored = sp.body === 'plate' || sp.body === 'scale' || sp.body === 'robot' || sp.body === 'rock';
    let upC = sp.armUp, loC = sp.armLo;
    if (role === 'lute' || role === 'shield') loC = sp.armUp;
    upC = dk(upC, dkAmt); loC = dk(loC, dkAmt);
    const rSh = (sp.build === 'golem' ? 5.0 : sp.build === 'chibi' ? 3.4 : sp.build === 'bulky' ? 4.0 : 3.6) * (B.torsoW / 10.4);
    const rEl = rSh * 0.88, rWr = rSh * 0.74;
    rLimb(g, arm.sh.x, arm.sh.y, arm.el.x, arm.el.y, rSh, rEl, upC, null, !isOff);
    rLimb(g, arm.el.x, arm.el.y, arm.hand.x, arm.hand.y, rEl, rWr, loC, null, !isOff);
    // 손목/건틀릿
    if (sp.body === 'leather' || sp.body === 'plate' || sp.body === 'robot' || sp.body === 'scale') {
      const bx = lerp(arm.el.x, arm.hand.x, 0.72), by = lerp(arm.el.y, arm.hand.y, 0.72);
      rCap(g, bx, by, lerp(arm.el.x, arm.hand.x, 0.96), lerp(arm.el.y, arm.hand.y, 0.96), rWr * 1.04, rWr * 1.02, fc(dk(sp.c2, dkAmt + 0.1)), 2.2);
    }
    // 손
    const hs = B.hand * (sp.build === 'golem' ? 1.25 : 1);
    if (role === 'shield' || role === 'lute' || role === 'bow' || role === 'fist') {
      rCirc(g, arm.hand.x, arm.hand.y, hs * 1.05, fc(sp.handCol), 2.4);
    } else {
      rCirc(g, arm.hand.x, arm.hand.y, hs, fc(sp.handCol), 2.4);
      if (!armored && sp.body !== 'dragon') rLine(g, arm.hand.x - hs * 0.3, arm.hand.y - hs * 0.1, arm.hand.x + hs * 0.4, arm.hand.y - hs * 0.1, rgba('#000000', 0.18), 0.8);
    }
  }

  /* ── 몸통 ── */
  function drawTorso(g, sp, pose) {
    const B = sp.B, a = sp.art;
    const px = pose.pelvis.x, py = pose.pelvis.y, nx = pose.neck.x, ny = pose.neck.y;
    const tw = B.torsoW;
    const dx = nx - px, dy = ny - py, L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L, rx = -uy, ry = ux;      // 몸통 축(위)과 전방 수직
    // 몸통(허리→가슴 캡슐, 그라디언트)
    const baseC = sp.torsoCol;
    rLimb(g, px, py, nx, ny, tw * 0.80, tw, baseC, _lw, true);
    // 몸통 디테일
    const chestY = 0.72 * L, waistY = 0.14 * L;
    const cxC = px + ux * chestY, cyC = py + uy * chestY;
    const cxW = px + ux * waistY, cyW = py + uy * waistY;
    if (sp.body === 'plate') {
      // 가슴 판금 하이라이트 + 트림
      rCap(g, cxC - rx * tw * 0.10, cyC - ry * tw * 0.10, cxC + rx * tw * 0.02, cyC + ry * tw * 0.02, tw * 0.62, tw * 0.55, fc(lt(sp.armor, 0.16)), 2.0);
      rLine(g, cxC + rx * tw * 0.52, cyC + ry * tw * 0.52, cxW + rx * tw * 0.5, cyW + ry * tw * 0.5, rgba(sp.c3, 0.85), 1.5);
      // 목선 갑옷 깃
      rCap(g, nx - tw * 0.7 + rx * 0, ny + tw * 0.18, nx + tw * 0.75, ny + tw * 0.18, 2.2, 2.2, fc(lt(sp.armor, 0.1)), 2.0);
    } else if (sp.body === 'scale') {
      // 비늘 판금 흉갑
      rCap(g, cxC - rx * tw * 0.1, cyC - ry * tw * 0.1, cxC + rx * tw * 0.04, cyC + ry * tw * 0.04, tw * 0.58, tw * 0.5, fc(lt(sp.c1, 0.12)), 2.0);
      rLine(g, cxC + rx * tw * 0.45 - ux * 3, cyC + ry * tw * 0.45 - uy * 3, cxC + rx * tw * 0.45 + ux * 3, cyC + ry * tw * 0.45 + uy * 3, rgba(sp.c3, 0.85), 1.4);
    } else if (sp.body === 'robe') {
      // 로브 앞자락 트림 + 허리띠
      rLine(g, cxC + rx * tw * 0.34, cyC + ry * tw * 0.34, cxW + rx * tw * 0.42, cyW + ry * tw * 0.42, rgba(sp.c3, 0.9), 1.6);
      rLine(g, nx - rx * tw * 0.3, ny + 2, cxC - rx * tw * 0.25, cyC + 2, rgba(sp.c2, 0.9), 2.2);
    } else {
      // 가죽/천: 사선 가슴끈
      rLine(g, nx - rx * tw * 0.55 + ux * -1, ny - ry * tw * 0.55, cxW + rx * tw * 0.5, cyW + ry * tw * 0.5, rgba(dk(sp.c2, 0.15), 0.95), 2.4);
      if (sp.body === 'leather' && a.armor) {
        rCap(g, cxC - rx * tw * 0.05, cyC - ry * tw * 0.05, cxC + rx * tw * 0.06, cyC + ry * tw * 0.06, tw * 0.46, tw * 0.42, fc(a.armor), 2.0);
      }
    }
    // 허리띠 + 버클
    const br = 2.15;
    rCap(g, cxW - rx * tw * 0.82, cyW - ry * tw * 0.82, cxW + rx * tw * 0.82, cyW + ry * tw * 0.82, br, br, fc(dk(sp.c2, 0.08)), 2.2);
    rCirc(g, cxW + rx * tw * 0.38, cyW + ry * tw * 0.38, br * 0.95, fc(sp.c3), 1.8);
    // 에이프런(강철 대장)
    if (a.apron) {
      rPoly(g, [[cxW + rx * tw * 0.05, cyW + ry * tw * 0.05], [cxW + rx * tw * 0.72, cyW + ry * tw * 0.72], [cxW + rx * tw * 0.66 + ux * 15, cyW + ry * tw * 0.66 + uy * 15], [cxW + rx * tw * 0.12 + ux * 16, cyW + ry * tw * 0.12 + uy * 16]], fc(a.apron), 2.4);
    }
    // 스카프 밴드
    if (a.scarf) {
      rCap(g, nx - tw * 0.78, ny + 1.4, nx + tw * 0.7, ny + 1.4, 2.9, 2.9, fc(a.scarf), 2.4);
      rLine(g, nx + tw * 0.15, ny + 0.2, nx + tw * 0.62, ny + 0.4, rgba('#ffffff', 0.28), 1.0);
    }
    // 어깨 견갑
    const padR = (sp.build === 'golem' ? 6.6 : sp.build === 'bulky' || sp.body === 'plate' ? 5.3 : 4.3) * (B.torsoW / 10.4);
    const padCol = sp.padCol;
    rEllGrad(g, pose.shB.x - 0.6, pose.shB.y - 0.6, padR, padR * 0.86, -0.15, lt(padCol, 0.18), dk(padCol, 0.25), 2.6);
    rEllGrad(g, pose.shF.x + 0.4, pose.shF.y - 0.4, padR * 1.06, padR * 0.9, 0.12, lt(padCol, 0.24), dk(padCol, 0.24), 2.6);
    if (sp.body === 'plate' || sp.body === 'scale' || sp.body === 'robot') {
      rLine(g, pose.shF.x - padR * 0.55, pose.shF.y - padR * 0.42, pose.shF.x + padR * 0.55, pose.shF.y - padR * 0.42, rgba(sp.c3, 0.9), 1.3);
    }
    // 바위 골렘 이끼
    if (a.beltMoss) {
      rEll(g, pose.shB.x - 2, pose.shB.y - padR * 0.5, 3.4, 2.1, -0.4, fc(a.beltMoss), 1.8);
      rEll(g, cxW + rx * tw * 0.4, cyW + ry * tw * 0.4 - 2, 2.8, 1.8, 0.2, fc(a.beltMoss), 1.8);
    }
  }

  /* ── 치마/로브 자락 ── */
  function drawSkirt(g, sp, pose) {
    const a = sp.art;
    if (!a.robe && !a.skirt) return;
    const B = sp.B;
    const py = pose.pelvis.y, tw = B.torsoW;
    const hemY = py + B.leg1 * 0.55 + B.leg2 * 0.15;
    const sway = Math.sin(pose.t * 3.0 + pose.seed) * (pose.walking ? 2.6 : 1.3) + (pose.acting ? -pose.w * 1.5 + pose.s * 2.2 : 0);
    const hemW = tw * (a.skirt ? 1.85 : 1.65);
    const col1 = a.skirt || sp.c1, col2 = a.skirt ? dk(a.skirt, 0.28) : sp.c2;
    let gr = null;
    try {
      gr = g.createLinearGradient(0, py, 0, hemY);
      gr.addColorStop(0, fc(col1)); gr.addColorStop(1, fc(col2));
    } catch (e) { gr = fc(col1); }
    g.beginPath();
    g.moveTo(-tw * 0.86, py - 3);
    g.lineTo(tw * 0.86, py - 3);
    g.quadraticCurveTo(tw * 1.1, (py + hemY) / 2, hemW + sway, hemY - 2);
    g.quadraticCurveTo(tw * 0.4 + sway * 0.7, hemY + 3.5, 0 + sway * 0.5, hemY + 1.5);
    g.quadraticCurveTo(-tw * 0.5 + sway * 0.6, hemY + 4.5, -hemW + sway, hemY - 3);
    g.quadraticCurveTo(-tw * 1.05, (py + hemY) / 2, -tw * 0.86, py - 3);
    g.closePath();
    g.fillStyle = gr; g.fill(); strokeOL(g, 2.6);
    // 주름 + 단 장식
    rLine(g, tw * 0.2, py + 2, tw * 0.42 + sway * 0.6, hemY, rgba('#000000', 0.16), 1.1);
    rLine(g, -tw * 0.1, py + 2, -tw * 0.1 + sway * 0.5, hemY, rgba('#000000', 0.14), 1.1);
    if (a.sash) rLine(g, -hemW * 0.8 + sway, hemY - 4, hemW * 0.8 + sway, hemY - 4.5, rgba(a.sash, 0.9), 1.6);
    // 앞자락 트림
    rLine(g, tw * 0.18, py + 1, tw * 0.6 + sway * 0.8, hemY - 2, rgba(sp.c3, 0.75), 1.4);
  }

  /* ── 망토 ── */
  function drawCape(g, sp, pose) {
    if (!sp.cape || pose.cape.length < 2) return;
    const pts = pose.cape;
    const cap = sp.cape;
    const n = pts.length - 1;
    const len = (sp.capeLen || 0.55) * 46 * pose.TK;
    const topW = 3.0, botW = 5.5 + len * 0.16;
    const outer = [], inner = [];
    for (let i = 0; i <= n; i++) {
      const p = pts[i];
      const q = pts[Math.min(n, i + 1)], q0 = pts[Math.max(0, i - 1)];
      const tx = q.x - q0.x, ty = q.y - q0.y, tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl, ny = tx / tl;   // +perp: 바깥쪽(뒤)쪽으로
      const wdt = lerp(topW, botW, i / n);
      outer.push([p.x + nx * wdt, p.y + ny * wdt]);
      inner.push([p.x - nx * wdt, p.y - ny * wdt]);
    }
    g.beginPath();
    g.moveTo(inner[0][0], inner[0][1]);
    for (let i = 1; i <= n; i++) g.lineTo(inner[i][0], inner[i][1]);
    // 자락 물결
    const bl = inner[n], ol = outer[n];
    g.quadraticCurveTo((bl[0] + ol[0]) / 2 - 2, (bl[1] + ol[1]) / 2 + 2.5, ol[0], ol[1]);
    for (let i = n; i >= 1; i--) g.lineTo(outer[i - 1][0], outer[i - 1][1]);
    g.closePath();
    let gr = null;
    try {
      gr = g.createLinearGradient(pts[0].x, pts[0].y, pts[n].x, pts[n].y);
      gr.addColorStop(0, fc(lt(cap, 0.16))); gr.addColorStop(0.6, fc(cap)); gr.addColorStop(1, fc(dk(cap, 0.30)));
    } catch (e) { gr = fc(cap); }
    g.fillStyle = gr; g.fill(); strokeOL(g, 2.7);
    // 안감 라인 + 접힘
    const i4 = Math.floor(n / 2);
    g.strokeStyle = rgba('#ffffff', 0.18); g.lineWidth = 1.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(pts[1].x + 1, pts[1].y); g.quadraticCurveTo(pts[i4].x + 1.5, pts[i4].y, pts[n].x + 1, pts[n].y - 2); g.stroke();
  }

  /* ── 스카프 자락 ── */
  function drawScarfTail(g, sp, pose) {
    const a = sp.art;
    if (!a.scarf) return;
    if (a.scarf && (sp.style === 'lute')) { /* 바드도 스카프 대신 후드 */ }
    const nx = pose.neck.x, ny = pose.neck.y;
    const sway = Math.sin(pose.t * 4.2 + pose.seed) * (pose.walking ? 2.8 : 1.5) + (pose.walking ? 6 : 2);
    const lift = pose.acting ? -pose.w * 3 + pose.s * 3 : 0;
    const col = fc(dk(a.scarf, 0.05));
    rCap(g, nx - 2, ny + 2, nx - 8 - sway * 0.5, ny + 7 + lift * 0.3, 2.4, 2.0, col, 2.3);
    rCap(g, nx - 8 - sway * 0.5, ny + 7 + lift * 0.3, nx - 14 - sway, ny + 13 + lift, 2.0, 1.4, col, 2.3);
  }

  /* ── 높은 깃(뱀파이어) ── */
  function drawCollar(g, sp, pose) {
    const a = sp.art;
    if (!a.collar) return;
    const nx = pose.neck.x, ny = pose.neck.y;
    const col = fc(sp.cape || a.collar), inner = fc(a.collar);
    rPoly(g, [[nx - 8, ny + 2], [nx - 13, ny - 11], [nx - 4, ny - 8], [nx - 2, ny + 1]], col, 2.4);
    rPoly(g, [[nx - 7, ny + 1], [nx - 11.5, ny - 9], [nx - 4.5, ny - 6.5], [nx - 3, ny + 1]], rgba('#ff3a4a', 0.55), 0);
    rPoly(g, [[nx + 3, ny + 1], [nx + 2, ny - 9], [nx + 9, ny - 10], [nx + 8, ny + 2]], col, 2.4);
  }

  /* ── 뒤로 흐르는 머리카락 ── */
  function drawHairBack(g, sp, pose) {
    const a = sp.art, hs = a.hs || 'none', r = pose.headR;
    const hx = pose.headC.x, hy = pose.headC.y;
    const sway = Math.sin(pose.t * 2.8 + pose.seed) * (pose.walking ? 2.6 : 1.2) + (pose.acting ? -pose.w * 1.5 + pose.s * 2.5 : 0);
    const hang = Math.sin(pose.t * 2.2 + pose.seed + 1) * 1.2;
    const colA = fc(sp.hair), colB = fc(dk(sp.hair, 0.28));
    // 베일(성녀): 뒤로 흘러내리는 흰 베일
    if (a.veil) {
      const vcol = fc(a.veil);
      g.beginPath();
      g.moveTo(hx - r * 0.2, hy - r * 0.7);
      g.quadraticCurveTo(hx - r * 1.4, hy + r * 0.6, hx - r * 1.15 + sway * 0.5, pose.shC.y + 12);
      g.quadraticCurveTo(hx - r * 0.4 + sway, pose.shC.y + 16, hx + r * 0.05, pose.shC.y + 8);
      g.closePath();
      g.fillStyle = vcol; g.fill(); strokeOL(g, 2.5);
      return;
    }
    if (hs === 'long' || hs === 'flow') {
      const L = hs === 'flow' ? r * 2.0 : r * 1.72;
      const w = hs === 'flow' ? r * 0.64 : r * 0.55;
      g.beginPath();
      g.moveTo(hx - r * 0.15, hy - r * 0.55);
      g.quadraticCurveTo(hx - r * 0.95, hy + r * 0.2, hx - r * 0.78 - sway * 0.3, hy + L * 0.5);
      g.quadraticCurveTo(hx - r * 1.05 - sway, hy + L * 0.82, hx - r * 0.72 - sway * 1.15, hy + L);
      g.quadraticCurveTo(hx - r * 0.2 - sway, hy + L * 0.92 + hang, hx - r * 0.05, hy + L * 0.72);
      g.closePath();
      let gr = null;
      try { gr = g.createLinearGradient(0, hy, 0, hy + L); gr.addColorStop(0, colA); gr.addColorStop(1, colB); } catch (e) { gr = colA; }
      g.fillStyle = gr; g.fill(); strokeOL(g, 2.6);
      rLine(g, hx - r * 0.55, hy + 3, hx - r * 0.75 - sway * 0.6, hy + L * 0.8, rgba('#ffffff', 0.22), 1.1);
      if (hs === 'flow') {
        // 옆머리 갈래
        rCap(g, hx - r * 0.4, hy + r * 0.1, hx - r * 0.7 - sway * 0.4, hy + L * 0.55, 2.2, 1.3, colA, 2.0);
      }
    } else if (hs === 'twin') {
      // 양갈래 꼬리(뒤쪽 두 갈래)
      for (let i = 0; i < 2; i++) {
        const off = i ? 0.25 : -0.45;
        const bx = hx - r * (i ? 0.15 : 0.75), by = hy - r * 0.1 + i * 1.5;
        const ex = bx - r * 0.55 - sway * (i ? 0.9 : 0.6), ey = by + r * (i ? 1.4 : 1.7) + hang;
        rLimb(g, bx, by, ex, ey, r * 0.32, r * 0.18, i ? dk(sp.hair, 0.12) : sp.hair, 2.4, true);
        rCirc(g, ex, ey + 1.5, r * 0.14, fc(sp.c3), 1.4);   // 머리끈
      }
    } else if (hs === 'pony') {
      const bx = hx - r * 0.55, by = hy - r * 0.35;
      rLimb(g, bx, by, bx - r * 0.9 - sway * 0.7, by + r * 0.5, r * 0.3, r * 0.22, sp.hair, 2.4, true);
      rLimb(g, bx - r * 0.9 - sway * 0.7, by + r * 0.5, bx - r * 1.15 - sway * 1.1, by + r * 1.45 + hang, r * 0.22, r * 0.1, sp.hair, 2.4, true);
    } else if (hs === 'flame') {
      // 불꽃 머리: 뒤로 일렁이는 불길
      for (let i = 0; i < 3; i++) {
        const bx = hx - r * (0.35 + i * 0.28), by = hy - r * (0.45 + i * 0.08);
        const wob = Math.sin(pose.t * 6 + pose.seed + i * 1.7) * 2.4;
        const ex = bx - r * (0.75 + i * 0.18) + wob * 0.5, ey = by - r * (0.45 + i * 0.2) - Math.abs(wob) * 0.6 - (pose.acting ? 3 : 0);
        rCap(g, bx, by, ex, ey, r * 0.22, 0.7, fc(i === 1 ? sp.hair2 : sp.hair), 2.0);
      }
    }
  }

  /* ── 등 뒤 장비(화살통 · 태엽 열쇠 · 배낭) ── */
  function drawBackItem(g, sp, pose) {
    const a = sp.art;
    const sx = pose.shC.x, sy = pose.shC.y;
    if (a.quiver) {
      rCap(g, sx - 4, sy - 6, sx - 9, sy + 8, 2.6, 2.2, fc(dk(sp.c2, 0.05)), 2.2);
      for (let i = 0; i < 3; i++) rLine(g, sx - 5 - i * 1.2, sy - 7, sx - 7 - i * 1.5, sy - 15, fc(a.c3), 1.4);
    }
    if (a.key) {
      const ang = pose.t * 2.6 + pose.seed;
      const c = Math.cos(ang);
      rCap(g, sx - 5, sy - 2, sx - 13, sy - 4, 2.2, 2.2, fc(a.key), 2.3);
      rEllGrad(g, sx - 16, sy - 5, 7.2, 2.4 + 5.4 * Math.max(0.2, Math.abs(c)), 0, lt(a.key, 0.3), dk(a.key, 0.28), 2.3);
      rCirc(g, sx - 16, sy - 5, 1.8, fc(a.c2), 1.4);
    }
    if (a.build === 'hero' && sp.id === 'steampunkGunner') {
      rCap(g, sx - 5, sy - 2, sx - 8, sy + 11, 5.4, 4.6, fc('#6a5a4a'), 2.4);
      rCirc(g, sx - 8, sy + 9, 2.8, fc(a.c3), 1.8);
    }
  }

  /* ── 날개 ── */
  function drawWings(g, sp, pose) {
    const a = sp.art;
    if (!a.wings) return;
    const w = a.wings, t = pose.t, seed = pose.seed;
    const bx = pose.shB.x - 2, by = pose.shB.y - 1.5;
    const fast = pose.acting ? 9.5 : (pose.walking ? 6.2 : 4.0);
    const flap = Math.sin(t * fast + seed) * 0.32 + 0.12 + (pose.acting ? 0.25 * pose.s : 0);
    if (w.t === 'feather') {
      // 발키리: 층층이 겹친 깃털 날개 (등 뒤 위-뒤쪽으로 펼쳐짐)
      for (let layer = 0; layer < 2; layer++) {
        const base = by + layer * 5 + 4, bx2 = bx - layer * 3;
        const colA = fc(lt(w.c1, layer ? 0.0 : 0.18)), colB = fc(w.c2);
        for (let i = 0; i < 4; i++) {
          const ang = -1.92 - i * 0.27 - flap * (0.7 + i * 0.08) - (layer ? 0.12 : 0);
          const len = (31 - i * 3.6) - layer * 5;
          const ex = bx2 + Math.cos(ang) * len * 0.92, ey = base + Math.sin(ang) * len * 0.92;
          rLimb(g, bx2, base, ex, ey, 3.8, 1.7, colA, 2.3, true);
          rLimb(g, lerp(bx2, ex, 0.5), lerp(base, ey, 0.5), ex - 1.5, ey + 2.4, 2.3, 0.9, colB, 0);
        }
      }
      rGlow(g, bx - 12, by - 12, 24, '#cfe4ff', 0.12);
    } else if (w.t === 'bat') {
      // 타락천사: 갈라진 박막 날개
      for (let layer = 0; layer < 2; layer++) {
        const rx = bx - layer * 2.5, ry = by + layer * 5;
        const a0 = -2.25 - flap - layer * 0.15;
        const armLen = 26 - layer * 6;
        const tipX = rx + Math.cos(a0) * armLen, tipY = ry + Math.sin(a0) * armLen;
        const midX = rx + Math.cos(a0 + 0.55) * armLen * 0.72, midY = ry + Math.sin(a0 + 0.55) * armLen * 0.72;
        const lowX = rx + Math.cos(a0 + 1.05) * armLen * 0.83, lowY = ry + Math.sin(a0 + 1.05) * armLen * 0.83;
        g.beginPath();
        g.moveTo(rx, ry);
        g.lineTo(tipX, tipY);
        g.quadraticCurveTo(midX + 3, midY + 5, rx - 4, ry + 14);
        g.lineTo(lowX * 0.55 + rx * 0.45, lowY * 0.55 + ry * 0.45);
        g.closePath();
        g.fillStyle = fc(dk(w.c1, layer ? 0.22 : 0)); g.fill(); strokeOL(g, 2.3);
        rLine(g, rx, ry, tipX, tipY, fc(w.c2), 1.6);
        rLine(g, rx, ry, midX, midY, fc(w.c2), 1.3);
      }
    } else if (w.t === 'dragon') {
      // 아기 용: 작은 박막 날개 (팔을 뻗어 퍼덕임)
      for (let layer = 0; layer < 2; layer++) {
        const rx = bx - layer * 2, ry = by - 2 + layer * 5;
        const a0 = -2.0 - flap * 1.35 - layer * 0.22;
        const L = 23 - layer * 5;
        const tx = rx + Math.cos(a0) * L, ty = ry + Math.sin(a0) * L;
        const mx = rx + Math.cos(a0 + 0.62) * L * 0.82, my = ry + Math.sin(a0 + 0.62) * L * 0.82;
        g.beginPath();
        g.moveTo(rx, ry); g.lineTo(tx, ty);
        g.quadraticCurveTo(mx + 2, my + 5, rx - 1, ry + 11);
        g.closePath();
        g.fillStyle = fc(layer ? dk(w.c2, 0.12) : w.c1); g.fill(); strokeOL(g, 2.3);
        rLine(g, rx, ry, tx, ty, fc(dk(w.c2, 0.05)), 1.6);
        rLine(g, rx, ry, mx, my, fc(dk(w.c2, 0.05)), 1.2);
      }
    } else if (w.t === 'fairy') {
      // 호박 요정: 반짝이는 반투명 날개
      const f2 = Math.sin(t * 26 + seed) * 0.5 + 0.4;
      for (let i = 0; i < 2; i++) {
        g.save();
        g.globalAlpha *= 0.82;
        const ex = bx - 9 - i * 2, ey = by - 8 + i * 9;
        rEllGrad(g, ex, ey, 13, 5.2 + i * 1.2, -0.75 + f2 * 0.5 + i * 0.6, lt(w.c1, 0.15), w.c2, 2.0);
        g.restore();
      }
      rGlow(g, bx - 10, by - 4, 18, w.c1, 0.14);
    }
  }

  /* ── 꼬리 ── */
  function drawTails(g, sp, pose) {
    const a = sp.art;
    if (!a.tail || a.tail === 'mer') return;
    const t = pose.t, seed = pose.seed;
    const px = pose.pelvis.x, py = pose.pelvis.y + 2;
    if (a.tail === 'dragon') {
      const col = fc(a.tailCol || sp.c1), colD = fc(dk(a.tailCol || sp.c1, 0.22));
      const sw = Math.sin(t * 2.8 + seed) * 3.2 + (pose.acting ? -pose.w * 2 + pose.s * 4 : 0);
      const p1 = [px - 9, py + 6], p2 = [px - 19, py + 4 + sw * 0.4], p3 = [px - 27, py - 4 + sw], p4 = [px - 33, py - 12 + sw * 1.4];
      rLimb(g, px, py, p1[0], p1[1], 4.6, 3.9, col, 2.5, true);
      rLimb(g, p1[0], p1[1], p2[0], p2[1], 3.9, 3.0, col, 2.4, true);
      rLimb(g, p2[0], p2[1], p3[0], p3[1], 3.0, 2.0, col, 2.3, true);
      rLimb(g, p3[0], p3[1], p4[0], p4[1], 2.0, 0.8, colD, 2.2, true);
      // 등 가시
      rPoly(g, [[p1[0] + 2, p1[1] - 3], [p1[0] - 2, p1[1] - 7.5], [p1[0] - 3, p1[1] - 2]], colD, 1.8);
      rPoly(g, [[p2[0] + 2, p2[1] - 2.5], [p2[0] - 1.5, p2[1] - 6.5], [p2[0] - 2.5, p2[1] - 1.5]], colD, 1.8);
    } else if (a.tail === 'cat') {
      const col = fc(a.tailCol || sp.c1), tip = fc(lt(a.tailCol || sp.c1, 0.45));
      const sw = Math.sin(t * 3.6 + seed) * 2.8;
      const p1 = [px - 7, py + 6], p2 = [px - 15, py + 2], p3 = [px - 19 + sw, py - 9], p4 = [px - 14 + sw * 1.3, py - 19];
      rLimb(g, px, py, p1[0], p1[1], 2.7, 2.5, col, 2.4, true);
      rLimb(g, p1[0], p1[1], p2[0], p2[1], 2.5, 2.3, col, 2.3, true);
      rLimb(g, p2[0], p2[1], p3[0], p3[1], 2.3, 2.1, col, 2.2, true);
      rLimb(g, p3[0], p3[1], p4[0], p4[1], 2.2, 1.9, tip, 2.2, true);
    } else if (a.tail === 'fox9') {
      // 구미호: 큰 여우 꼬리 여러 개가 등 뒤로 부채꼴로 부풀어 흔들림
      const n = a.tailN || 5;
      const c0 = fc(a.tailCol || '#ffd9a0'), c1 = fc(lt(a.tailCol || '#ffd9a0', 0.38)), c2 = fc(a.tailCol2 || '#fff3e0');
      for (let i = 0; i < n; i++) {
        const k2 = i / Math.max(1, n - 1);
        const ang = -2.92 + k2 * 1.02;                 // 뒤쪽에서 위쪽으로 부채꼴
        const sw = Math.sin(t * 2.4 + seed + i * 0.7) * 0.10 + (pose.acting ? -pose.w * 0.10 + pose.s * 0.14 : 0);
        const base = { x: px - 2, y: py + 2 - k2 * 4 };
        const len = 30 + (i % 2) * 3;
        const a1 = ang + sw, a2 = ang + 0.40 + sw * 1.5;
        const m = { x: base.x + Math.cos(a1) * len * 0.5, y: base.y + Math.sin(a1) * len * 0.5 };
        const e = { x: m.x + Math.cos(a2) * len * 0.55, y: m.y + Math.sin(a2) * len * 0.55 };
        const bodyC = i % 2 ? c0 : fc(dk(c0, 0.07));
        rLimb(g, base.x, base.y, m.x, m.y, 3.6, 5.6, bodyC, 2.5, true);
        rLimb(g, m.x, m.y, e.x, e.y, 5.6, 2.2, bodyC, 2.4, true);
        rEll(g, e.x, e.y, 2.7, 2.2, a2, c2, 0);
      }
    }
  }

  /* ── 세이렌 꼬리 ── */
  function drawMerTail(g, sp, pose) {
    const a = sp.art, t = pose.t, seed = pose.seed;
    const px = pose.pelvis.x, py = pose.pelvis.y;
    const col = fc(a.tailCol || '#4fb7ff'), col2 = fc(a.tailCol2 || dk(a.tailCol || '#4fb7ff', 0.3));
    const wob = Math.sin(t * 2.6 + seed) * (pose.walking ? 3.6 : 1.8) + (pose.acting ? 2 : 0);
    const p0 = { x: px - 1, y: py + 2 };
    const p1 = { x: px + 3, y: py + 11 };
    const p2 = { x: px - 4 + wob * 0.4, y: py + 20 };
    const p3 = { x: px - 15 - wob * 0.5, y: 4 - Math.abs(wob) * 0.3 };
    const p4 = { x: px - 27 - wob, y: -3 + wob * 0.4 };
    rLimb(g, p0.x, p0.y, p1.x, p1.y, 6.4, 5.6, col, 2.8, true);
    rLimb(g, p1.x, p1.y, p2.x, p2.y, 5.6, 4.2, col, 2.7, true);
    rLimb(g, p2.x, p2.y, p3.x, p3.y, 4.2, 2.8, col, 2.6, true);
    rLimb(g, p3.x, p3.y, p4.x, p4.y, 2.8, 1.4, col2, 2.5, true);
    // 비늘 하이라이트
    rLine(g, p1.x + 1, p1.y - 2, p2.x - 1, p2.y - 1, rgba('#ffffff', 0.35), 1.2);
    rLine(g, p2.x, p2.y + 1, p3.x + 2, p3.y - 2, rgba('#ffffff', 0.25), 1.0);
    // 꼬리 지느러미
    g.beginPath();
    g.moveTo(p4.x + 3, p4.y - 1);
    g.quadraticCurveTo(p4.x - 4, p4.y - 12, p4.x - 11, p4.y - 13 + wob * 0.3);
    g.quadraticCurveTo(p4.x - 7, p4.y - 4, p4.x - 8, p4.y + 5);
    g.quadraticCurveTo(p4.x - 2, p4.y + 3, p4.x + 3, p4.y - 1);
    g.closePath();
    g.fillStyle = fc(lt(a.tailCol || '#4fb7ff', 0.25)); g.fill(); strokeOL(g, 2.4);
  }

  /* ═════════════ 머리 ═════════════ */
  function drawHead(g, sp, pose) {
    const a = sp.art, r = pose.headR;
    const t = pose.t, seed = pose.seed;

    // ── 특수 머리: 호박 요정 ──
    if (a.pumpkin) {
      g.save(); g.translate(pose.headC.x, pose.headC.y); g.rotate(pose.headRot);
      const pk = fc(a.pumpkin);
      const q = r / 15.6;
      rEllGrad(g, 0, 1 * q, r * 1.12, r * 1.0, 0, lt(pk, 0.25), dk(pk, 0.28), 2.8);
      g.save(); g.strokeStyle = rgba(dk(pk, 0.35), 0.85); g.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.ellipse(0, 1 * q, r * (0.5 + Math.abs(i) * 0.32), r * 0.95, 0, -Math.PI / 2 * 0.85, Math.PI / 2 * 0.85); g.stroke(); }
      g.restore();
      // 줄기
      rCap(g, -1 * q, -r * 0.92, -4 * q, -r * 1.32, 2.6 * q, 1.8 * q, fc('#5a8a3a'), 2.0);
      // 잭오랜턴 얼굴(발광)
      const ey = -2 * q, ex1 = 5.5 * q, ex2 = 12.5 * q;
      g.save(); g.globalCompositeOperation = 'lighter';
      rGlow(g, 9 * q, -1 * q, 13 * q, '#ffb23a', 0.35);
      g.restore();
      rPoly(g, [[ex1 - 2.6 * q, ey - 1 * q], [ex1 + 2.2 * q, ey - 1.4 * q], [ex1 - 0.2 * q, ey - 5.4 * q]], fc('#ffe27a'), 1.4);
      rPoly(g, [[ex2 - 2.2 * q, ey - 1.6 * q], [ex2 + 1.8 * q, ey - 1.4 * q], [ex2 - 0.2 * q, ey - 5.2 * q]], fc('#ffe27a'), 1.4);
      g.fillStyle = fc('#ffe27a');
      g.beginPath(); g.moveTo(2 * q, 6 * q); g.lineTo(5 * q, 4 * q); g.lineTo(8 * q, 6 * q); g.lineTo(11 * q, 4 * q); g.lineTo(14 * q, 6 * q);
      g.quadraticCurveTo(12 * q, 11 * q, 8 * q, 11 * q); g.quadraticCurveTo(4 * q, 11 * q, 2 * q, 6 * q); g.closePath(); g.fill(); strokeOL(g, 1.6);
      g.restore();
      return;
    }
    // ── 특수 머리: 바위 골렘 ──
    if (sp.body === 'rock') {
      g.save(); g.translate(pose.headC.x, pose.headC.y); g.rotate(pose.headRot);
      const rk = fc(a.skin || '#8a8a7a');
      rEllGrad(g, 0, 0, r * 1.05, r * 0.92, 0, lt(rk, 0.22), dk(rk, 0.28), 2.8);
      // 눈썹 바위 + 빛나는 눈
      rCap(g, -r * 0.6, -r * 0.42, r * 0.85, -r * 0.34, 2.4, 2.2, fc(dk(rk, 0.22)), 2.0);
      g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, r * 0.45, -r * 0.05, 12, a.glow || '#ffd35a', 0.38); g.restore();
      rEll(g, r * 0.32, -r * 0.02, r * 0.17, r * 0.12, 0, fc('#ffe27a'), 1.4);
      rEll(g, r * 0.72, -r * 0.02, r * 0.13, r * 0.11, 0, fc('#ffe27a'), 1.4);
      // 입 균열
      rLine(g, r * 0.1, r * 0.5, r * 0.8, r * 0.42, OL, 2.2);
      rLine(g, r * 0.25, r * 0.5, r * 0.35, r * 0.66, OL, 1.8);
      rLine(g, r * 0.55, r * 0.46, r * 0.63, r * 0.6, OL, 1.8);
      // 균열
      rLine(g, -r * 0.55, -r * 0.5, -r * 0.35, -r * 0.05, rgba(OL, 0.65), 1.4);
      rLine(g, -r * 0.35, -r * 0.05, -r * 0.6, r * 0.4, rgba(OL, 0.55), 1.2);
      g.restore();
      return;
    }
    // ── 특수 머리: 태엽 로봇 ──
    if (sp.body === 'robot') {
      g.save(); g.translate(pose.headC.x, pose.headC.y); g.rotate(pose.headRot);
      const mt = fc(a.robotHead || '#9a9a8a');
      // 안테나
      const q = r / 14.2;
      rLine(g, 2 * q, -r * 0.85, 5 * q, -r * 1.6, OL, 4.2);
      rLine(g, 2 * q, -r * 0.85, 5 * q, -r * 1.6, fc(a.c3), 2.2);
      rCirc(g, 5 * q, -r * 1.66, 3.0 * q, fc(a.glow || '#8ff7ff'), 1.8);
      rGlow(g, 5 * q, -r * 1.66, 8 * q, a.glow || '#8ff7ff', 0.45);
      // 머리 박스
      rEllGrad(g, 0, 0, r * 1.02, r * 0.9, 0, lt(mt, 0.24), dk(mt, 0.26), 2.8);
      rCap(g, -r * 0.65, -r * 0.02, r * 0.86, -r * 0.02, r * 0.5, r * 0.56, fc(dk(mt, 0.18)), 2.0);   // 안면 패널
      // 발광 눈
      g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, r * 0.4, -r * 0.06, 13, a.glow || '#8ff7ff', 0.4); g.restore();
      rEll(g, r * 0.28, -r * 0.06, r * 0.16, r * 0.14, 0, fc('#bffcff'), 1.4);
      rEll(g, r * 0.68, -r * 0.06, r * 0.12, r * 0.13, 0, fc('#bffcff'), 1.4);
      // 입 그릴
      for (let i = 0; i < 3; i++) rLine(g, r * 0.16 + i * r * 0.2, r * 0.34, r * 0.24 + i * r * 0.2, r * 0.34, OL, 1.8);
      // 리벳
      rCirc(g, -r * 0.66, -r * 0.52, 1.3, fc(a.c3), 0);
      rCirc(g, -r * 0.66, r * 0.42, 1.3, fc(a.c3), 0);
      g.restore();
      return;
    }

    g.save();
    g.translate(pose.headC.x, pose.headC.y);
    g.rotate(pose.headRot);
    const sk = sp.skin, skD = sp.skinD;

    // 1) 후드 뒤판
    if (a.hood) {
      rEllGrad(g, -r * 0.10, -r * 0.06, r * 1.22, r * 1.2, 0, lt(a.hood, 0.12), dk(a.hood, 0.3), 2.8);
    }
    // 2) 뒤쪽 귀(엘프)
    if (a.ears === 'elf') {
      const ec = fc(a.earCol || sk);
      rPoly(g, [[-r * 0.42, -r * 0.12], [-r * 1.62, -r * 0.66], [-r * 1.46, -r * 0.06], [-r * 0.55, r * 0.28]], ec, 2.4);
      rLine(g, -r * 0.6, -r * 0.04, -r * 1.35, -r * 0.48, rgba(dk(sk, 0.3), 0.7), 1.3);
    }
    // 3) 얼굴 기본형
    const sg = (() => {
      try {
        const gr = g.createLinearGradient(-r * 0.3, -r, r * 0.25, r);
        gr.addColorStop(0, fc(lt(sk, 0.16))); gr.addColorStop(0.55, fc(sk)); gr.addColorStop(1, fc(skD));
        return gr;
      } catch (e) { return fc(sk); }
    })();
    rEll(g, 0, 0, r * 0.98, r * 1.0, 0, sg, _lw);
    // 입술/턱 그림자
    rEll(g, r * 0.28, r * 0.52, r * 0.34, r * 0.2, 0.1, rgba(dk(sk, 0.35), 0.22), 0);
    // 볼 홍조
    if (a.blush) rEll(g, r * 0.02, r * 0.36, r * 0.17, r * 0.1, 0, 'rgba(255,120,150,0.42)', 0);

    // 4) 동물 귀(고양이/여우)
    if (a.ears === 'cat' || a.ears === 'fox') {
      const ec = fc(a.earCol || sp.hair), inner = fc(lt('#ff9ab0', 0.1));
      const tall = a.ears === 'fox' ? 1.28 : 1.0;
      rPoly(g, [[-r * 0.62, -r * 0.72], [-r * 0.46, -r * 1.48 * tall], [-r * 0.02, -r * 0.92]], ec, 2.5);
      rPoly(g, [[-r * 0.44, -r * 0.86], [-r * 0.38, -r * 1.22 * tall], [-r * 0.16, -r * 0.9]], inner, 0);
      rPoly(g, [[r * 0.12, -r * 0.92], [r * 0.42, -r * 1.42 * tall], [r * 0.68, -r * 0.66]], fc(dk(ec, 0.1)), 2.5);
      rPoly(g, [[r * 0.28, -r * 0.92], [r * 0.42, -r * 1.18 * tall], [r * 0.55, -r * 0.82]], inner, 0);
    }
    // 5) 용 머리(아기 용) 주둥이 + 뿔
    if (sp.body === 'dragon') {
      rEllGrad(g, r * 0.78, r * 0.16, r * 0.5, r * 0.36, 0.08, fc(lt(sk, 0.22)), fc(skD), 2.4);
      rCirc(g, r * 1.08, r * 0.04, r * 0.055, OL, 0);           // 콧구멍
      // 작은 이빨
      rPoly(g, [[r * 0.88, r * 0.36], [r * 0.98, r * 0.56], [r * 1.02, r * 0.34]], fc('#fffbe8'), 1.2);
    }
    // 6) 얼굴: 눈 · 눈썹 · 입
    const ex = r * 0.36, ey = -r * 0.04;
    if (a.eyepatch) {
      // 안대(먼 쪽 눈 위) + 끈
      rLine(g, -r * 0.7, -r * 0.5, r * 0.9, -r * 0.12, OL, 2.0);
      rCirc(g, r * 0.82, ey + r * 0.02, r * 0.22, fc('#1c1824'), 1.8);
    } else {
      // 먼 쪽 눈(작게)
      rEll(g, r * 0.82, ey + r * 0.02, r * 0.105, r * 0.21, 0, fc('#ffffff'), 1.4);
      rCirc(g, r * 0.84, ey + r * 0.03, r * 0.085, fc(sp.eye), 0);
      rCirc(g, r * 0.85, ey + r * 0.04, r * 0.045, '#15101c', 0);
    }
    // 가까운 쪽 큰 눈
    rEll(g, ex, ey, r * 0.24, r * 0.29, 0, fc('#ffffff'), 1.8);
    rCirc(g, ex + r * 0.03, ey + r * 0.015, r * 0.16, fc(sp.eye), 0);
    rCirc(g, ex + r * 0.05, ey + r * 0.03, r * 0.08, '#15101c', 0);
    rCirc(g, ex - r * 0.02, ey - r * 0.075, r * 0.05, '#ffffff', 0);
    if (a.glow) rGlow(g, ex, ey, r * 0.5, a.glow, 0.22);
    // 눈썹
    const browC = fc(dk(sp.hair, 0.15));
    if (a.brow === 'angry') rLine(g, ex - r * 0.24, ey - r * 0.42, ex + r * 0.26, ey - r * 0.24, browC, 2.2);
    else if (a.brow === 'sharp') rLine(g, ex - r * 0.22, ey - r * 0.46, ex + r * 0.24, ey - r * 0.30, browC, 2.0);
    else { g.strokeStyle = browC; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - r * 0.2, ey - r * 0.4); g.quadraticCurveTo(ex + r * 0.02, ey - r * 0.5, ex + r * 0.24, ey - r * 0.36); g.stroke(); }
    // 입
    const my = r * 0.48, mx = r * 0.42;
    if (a.mask) { /* 마스크는 아래에서 덮음 */ }
    else if (a.mouthSmile || a.blush) {
      g.strokeStyle = fc(dk(sk, 0.5)); g.lineWidth = 1.8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(mx - r * 0.16, my - r * 0.02); g.quadraticCurveTo(mx + r * 0.04, my + r * 0.12, mx + r * 0.2, my - r * 0.04); g.stroke();
    } else {
      rLine(g, mx - r * 0.12, my + 0.5, mx + r * 0.16, my + 0.5, fc(dk(sk, 0.5)), 1.8);
    }
    // 수염(해적) — 턱선을 따라 짧게 깎은 콧수염·턱수염
    if (a.beard) {
      g.beginPath();
      g.moveTo(r * 0.02, r * 0.46);
      g.quadraticCurveTo(r * 0.1, r * 1.02, r * 0.46, r * 1.0);
      g.quadraticCurveTo(r * 0.82, r * 0.92, r * 0.9, r * 0.46);
      g.quadraticCurveTo(r * 0.66, r * 0.66, r * 0.44, r * 0.68);
      g.quadraticCurveTo(r * 0.24, r * 0.66, r * 0.02, r * 0.46);
      g.closePath();
      g.fillStyle = fc(a.beard); g.fill(); strokeOL(g, 2.2);
      // 콧수염
      rCap(g, r * 0.34, r * 0.34, r * 0.68, r * 0.42, 1.9, 1.5, fc(a.beard), 2.0);
      rCap(g, r * 0.34, r * 0.34, r * 0.1, r * 0.5, 1.8, 1.4, fc(a.beard), 2.0);
    }
    // 마스크(사막 암살자/그림자 닌자)
    if (a.mask) {
      g.beginPath();
      g.moveTo(-r * 0.55, r * 0.1);
      g.quadraticCurveTo(r * 0.2, r * 0.2, r * 0.98, r * 0.02);
      g.quadraticCurveTo(r * 0.9, r * 0.62, r * 0.4, r * 0.86);
      g.quadraticCurveTo(-r * 0.2, r * 0.8, -r * 0.55, r * 0.45);
      g.closePath();
      g.fillStyle = fc(a.mask); g.fill(); strokeOL(g, 2.4);
      rLine(g, -r * 0.4, r * 0.24, r * 0.86, r * 0.14, rgba('#ffffff', 0.18), 1.1);
    }

    // 7) 앞머리
    drawHairFront(g, sp, pose, r);

    // 8) 머리 장식들
    // 8a) 후드 앞테
    if (a.hood) {
      g.beginPath();
      g.arc(0, -1, r * 1.16, Math.PI * 0.86, Math.PI * 2.0, false);
      g.arc(0, -1, r * 0.86, Math.PI * 2.0, Math.PI * 0.86, true);
      g.closePath();
      let gr = null;
      try { gr = g.createLinearGradient(0, -r * 1.2, 0, r * 0.4); gr.addColorStop(0, fc(lt(a.hood, 0.2))); gr.addColorStop(1, fc(dk(a.hood, 0.18))); } catch (e) { gr = fc(a.hood); }
      g.fillStyle = gr; g.fill(); strokeOL(g, 2.6);
      if (a.feather) {
        // 후드 깃털(깃대 + 깃가지가 있는 진짜 깃털 모양)
        const fc1 = fc(a.feather);
        const swayF = Math.sin(pose.t * 3.4 + pose.seed) * 1.2;
        g.beginPath();
        g.moveTo(-r * 0.66, -r * 0.7);
        g.quadraticCurveTo(-r * 1.22, -r * 1.05, -r * 1.52 - swayF * 0.3, -r * 1.66);
        g.quadraticCurveTo(-r * 1.02, -r * 1.42, -r * 0.86, -r * 1.02);
        g.quadraticCurveTo(-r * 0.72, -r * 0.86, -r * 0.66, -r * 0.7);
        g.closePath();
        g.fillStyle = fc1; g.fill(); strokeOL(g, 2.0);
        rLine(g, -r * 0.7, -r * 0.78, -r * 1.46 - swayF * 0.3, -r * 1.6, fc(lt(a.feather, 0.45)), 1.1);
        rLine(g, -r * 0.95, -r * 1.02, -r * 1.16, -r * 0.96, rgba('#ffffff', 0.35), 0.9);
      }
    }
    if (a.veil) {
      // 성녀의 베일 앞테
      g.beginPath();
      g.arc(0, -1, r * 1.19, Math.PI * 0.9, Math.PI * 2.02, false);
      g.arc(0, -1, r * 0.85, Math.PI * 2.02, Math.PI * 0.9, true);
      g.closePath();
      g.fillStyle = fc(a.veil); g.fill(); strokeOL(g, 2.4);
      rLine(g, -r * 0.9, -r * 0.8, r * 0.6, -r * 0.96, rgba('#d8c890', 0.75), 1.4);
      rCirc(g, r * 0.36, -r * 1.02, r * 0.12, fc('#ffe27a'), 1.2);
    }
    // 8b) 투구
    if (a.helm) {
      const hc = fc(a.helm);
      g.beginPath();
      g.arc(0, 0, r * 1.12, Math.PI * 0.94, Math.PI * 2.04, false);
      g.quadraticCurveTo(r * 0.66, -r * 0.72, r * 0.78, -r * 0.18);
      g.quadraticCurveTo(r * 0.1, -r * 0.5, -r * 0.62, -r * 0.12);
      g.quadraticCurveTo(-r * 0.92, -r * 0.06, -r * 1.08, r * 0.1);
      g.closePath();
      let gr = null;
      try { gr = g.createLinearGradient(-r * 0.4, -r * 1.1, r * 0.5, r * 0.2); gr.addColorStop(0, fc(lt(hc, 0.3))); gr.addColorStop(0.55, hc); gr.addColorStop(1, fc(dk(hc, 0.25))); } catch (e) { gr = hc; }
      g.fillStyle = gr; g.fill(); strokeOL(g, 2.7);
      // 코 가드 + 볼 가드
      rCap(g, r * 0.60, -r * 0.18, r * 0.68, r * 0.5, 1.9, 1.5, fc(lt(hc, 0.1)), 2.0);
      rPoly(g, [[-r * 0.98, -r * 0.16], [-r * 0.72, -r * 0.1], [-r * 0.62, r * 0.62], [-r * 0.9, r * 0.42]], fc(dk(hc, 0.15)), 2.2);
      // 트림 라인
      rLine(g, -r * 0.9, -r * 0.56, r * 0.6, -r * 0.64, rgba(sp.c3, 0.9), 1.5);
      // 깃털 장식(플룸)
      if (a.plume) {
        const pl = fc(a.plume);
        const wave = Math.sin(t * 3.4 + seed) * 2.2 + (pose.walking ? 3 : 0);
        for (let i = 0; i < 3; i++) {
          rLimb(g, r * (0.25 - i * 0.28), -r * (1.02 + i * 0.03), -r * (0.75 + i * 0.5) - wave * 0.3, -r * (1.3 + i * 0.16) - wave * 0.25, 2.4, 1.2, i === 1 ? fc(lt(pl, 0.25)) : pl, 2.0, true);
        }
      }
    }
    // 8c) 뿔
    if (a.horns || a.hg === 'horn') {
      const hnc = fc(a.horns || a.c3);
      const big = a.hornBig ? 1.25 : 1.0;
      // 뒤쪽 뿔
      g.beginPath(); g.moveTo(-r * 0.52, -r * 0.82);
      g.quadraticCurveTo(-r * 1.05 * big, -r * 1.2 * big, -r * 0.82 * big, -r * 1.78 * big);
      g.quadraticCurveTo(-r * 0.55, -r * 1.3, -r * 0.12, -r * 0.96); g.closePath();
      g.fillStyle = fc(dk(hnc, 0.16)); g.fill(); strokeOL(g, 2.3);
      // 앞쪽 뿔
      g.beginPath(); g.moveTo(r * 0.18, -r * 0.94);
      g.quadraticCurveTo(r * 0.72 * big, -r * 1.32 * big, r * 0.46 * big, -r * 1.86 * big);
      g.quadraticCurveTo(r * 0.96 * big, -r * 1.3 * big, r * 0.6, -r * 0.78); g.closePath();
      g.fillStyle = hnc; g.fill(); strokeOL(g, 2.3);
      rLine(g, r * 0.4, -r * 1.05, r * 0.46, -r * 1.5, rgba('#ffffff', 0.35), 1.0);
    }
    // 8d) 모자: 터번 / 해적 / 마녀
    if (a.hat === 'turban') {
      const hc = fc(a.hatCol || '#c8a050');
      rEllGrad(g, -r * 0.06, -r * 0.78, r * 1.18, r * 0.56, -0.12, lt(hc, 0.26), dk(hc, 0.25), 2.7);
      rEllGrad(g, -r * 0.1, -r * 1.05, r * 0.88, r * 0.44, -0.1, lt(hc, 0.34), hc, 2.6);
      g.strokeStyle = rgba(dk(hc, 0.35), 0.8); g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-r * 0.9, -r * 0.74); g.quadraticCurveTo(0, -r * 0.5, r * 0.92, -r * 0.7); g.stroke();
      rCirc(g, r * 0.42, -r * 0.66, r * 0.14, fc(sp.c3), 1.6);
    } else if (a.hat === 'pirate') {
      const hc = fc(a.hatCol || '#241a22');
      // 챙 넓은 삼각 모자
      rEllGrad(g, 0, -r * 0.72, r * 1.72, r * 0.46, -0.06, lt(hc, 0.2), dk(hc, 0.2), 2.7);
      g.beginPath();
      g.moveTo(-r * 1.0, -r * 0.76); g.quadraticCurveTo(-r * 0.6, -r * 1.5, 0, -r * 1.48); g.quadraticCurveTo(r * 0.62, -r * 1.48, r * 1.02, -r * 0.74);
      g.closePath(); g.fillStyle = fc(hc); g.fill(); strokeOL(g, 2.7);
      rLine(g, -r * 0.8, -r * 0.9, r * 0.82, -r * 0.9, rgba(sp.c3, 0.95), 2.0);
      rCirc(g, r * 0.12, -r * 1.1, r * 0.2, fc(sp.c3), 1.5);
    } else if (a.hat === 'witch') {
      const hc = fc(a.hatCol || '#3a1a2a');
      rEllGrad(g, -r * 0.05, -r * 0.7, r * 1.86, r * 0.44, -0.06, lt(hc, 0.16), dk(hc, 0.22), 2.7);
      g.beginPath();
      g.moveTo(-r * 0.86, -r * 0.8);
      g.quadraticCurveTo(-r * 0.5, -r * 1.75, -r * 0.78, -r * 2.42);
      g.quadraticCurveTo(-r * 0.2, -r * 1.9, r * 0.68, -r * 0.84);
      g.closePath(); g.fillStyle = hc; g.fill(); strokeOL(g, 2.7);
      rLine(g, -r * 0.74, -r * 0.86, r * 0.64, -r * 0.9, rgba(sp.c3, 0.95), 2.4);
      rCirc(g, r * 0.1, -r * 0.95, r * 0.18, fc(sp.c3), 1.8);
      rLine(g, -r * 0.5, -r * 1.36, -r * 0.72, -r * 2.1, rgba('#ffffff', 0.2), 1.2);
    }
    // 8e) 왕관/티아라/얼음왕관/후광
    if (a.iceCrown) {
      const ic = fc(a.iceCrown);
      for (let i = 0; i < 5; i++) {
        const x = -r * 0.72 + i * r * 0.36;
        const hgt = r * (0.5 + (i === 2 ? 0.42 : i % 2 ? 0.14 : 0));
        rPoly(g, [[x - r * 0.14, -r * 0.82], [x, -r * 0.82 - hgt], [x + r * 0.14, -r * 0.82]], ic, 2.0);
      }
      rLine(g, -r * 0.74, -r * 0.8, r * 0.74, -r * 0.8, fc('#ffffff'), 1.8);
      rGlow(g, 0, -r * 1.1, 14, ic, 0.24);
    }
    if (a.crown) {
      const cc = fc(a.crown === '#2a0a10' ? '#c8a050' : a.crown);
      rPoly(g, [[-r * 0.62, -r * 0.86], [-r * 0.62, -r * 1.34], [-r * 0.3, -r * 1.06], [0, -r * 1.42], [r * 0.3, -r * 1.06], [r * 0.62, -r * 1.34], [r * 0.62, -r * 0.86]], cc, 2.2);
      rCirc(g, 0, -r * 0.98, r * 0.1, fc('#ff3a5a'), 1.2);
    }
    if (a.tiara) {
      const tc = fc(a.tiara);
      g.strokeStyle = tc; g.lineWidth = 2.6; g.lineCap = 'round';
      g.beginPath(); g.arc(0, -r * 0.4, r * 0.98, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      g.strokeStyle = OL; g.lineWidth = 0.9; g.beginPath(); g.arc(0, -r * 0.4, r * 0.98, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      rPoly(g, [[r * 0.18, -r * 1.32], [r * 0.34, -r * 1.56], [r * 0.5, -r * 1.28]], tc, 1.8);
      rCirc(g, r * 0.34, -r * 1.24, r * 0.1, fc('#8ff7ff'), 1.2);
    }
    if (a.halo) {
      const hc = fc(a.halo);
      const hy = -r * 1.42 + Math.sin(t * 2.2 + seed) * 1.0;
      g.save(); g.globalCompositeOperation = 'lighter';
      rGlow(g, 0, hy, r * 1.05, hc, 0.30);
      g.restore();
      g.strokeStyle = OL; g.lineWidth = 4.2; g.beginPath(); g.ellipse(0, hy, r * 0.74, r * 0.24, 0, 0, TAU); g.stroke();
      g.strokeStyle = hc; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, hy, r * 0.74, r * 0.24, 0, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, hy - 0.5, r * 0.6, r * 0.16, 0, 0, TAU); g.stroke();
    }
    // 8f) 고글
    if (a.goggles) {
      const gc = a.glow || '#8ff7ff';
      rLine(g, -r * 0.86, -r * 0.62, r * 0.86, -r * 0.66, OL, 3.4);
      rCirc(g, r * 0.44, -r * 0.64, r * 0.26, fc('#2a2a34'), 2.2);
      rCirc(g, r * 0.44, -r * 0.64, r * 0.17, fc(gc), 1.2);
      rCirc(g, -r * 0.24, -r * 0.62, r * 0.22, fc('#2a2a34'), 2.0);
      rCirc(g, -r * 0.24, -r * 0.62, r * 0.13, fc(gc), 1.0);
      rGlow(g, r * 0.44, -r * 0.64, r * 0.5, gc, 0.3);
    }
    // 8g) 왕관(성녀/구미호 머리장식 계열은 tiara로 처리)
    g.restore();
  }

  function drawHairFront(g, sp, pose, r) {
    const a = sp.art, hs = a.hs || 'none';
    if (hs === 'none' || a.helm || a.hat === 'turban' || a.hat === 'pirate' || sp.body === 'dragon') return;
    if (a.hat === 'witch' && hs !== 'flame') {
      // 마녀 모자 아래 앞머리 살짝
    }
    const colA = fc(lt(sp.hair2, 0.1)), colB = fc(sp.hair);
    let gr = null;
    try { gr = g.createLinearGradient(0, -r * 1.2, 0, -r * 0.1); gr.addColorStop(0, colA); gr.addColorStop(1, colB); } catch (e) { gr = colB; }
    if (hs === 'spiky') {
      g.beginPath();
      g.arc(0, 0, r * 1.12, Math.PI * 0.96, Math.PI * 2.06, false);
      g.lineTo(r * 0.98, -r * 0.24);
      const pts = [[0.72, -0.02], [0.56, -0.36], [0.3, -0.06], [0.06, -0.42], [-0.24, -0.08], [-0.52, -0.38], [-0.82, -0.08], [-1.0, -0.32]];
      for (const p of pts) g.lineTo(p[0] * r, p[1] * r);
      g.closePath(); g.fillStyle = gr; g.fill(); strokeOL(g, 2.5);
      // 삐죽 머리 꼭대기
      rPoly(g, [[-r * 0.2, -r * 0.96], [-r * 0.02, -r * 1.3], [r * 0.16, -r * 0.96]], colB, 2.2);
      rPoly(g, [[-r * 0.7, -r * 0.8], [-r * 0.86, -r * 1.12], [-r * 0.48, -r * 0.94]], colB, 2.0);
    } else if (hs === 'flame') {
      g.beginPath();
      g.arc(0, 0, r * 1.1, Math.PI * 0.96, Math.PI * 2.06, false);
      g.lineTo(r * 0.98, -r * 0.26);
      g.quadraticCurveTo(r * 0.5, -r * 0.14, r * 0.1, -r * 0.46);
      g.quadraticCurveTo(-r * 0.4, -r * 0.12, -r * 0.98, -r * 0.34);
      g.closePath(); g.fillStyle = gr; g.fill(); strokeOL(g, 2.5);
      // 위로 타오르는 불꽃 머리
      for (let i = 0; i < 3; i++) {
        const bx = -r * 0.5 + i * r * 0.5, wob = Math.sin(pose.t * 7 + pose.seed + i) * 2.0;
        rPoly(g, [[bx - r * 0.2, -r * 0.95], [bx + wob, -r * (1.42 + (i === 1 ? 0.18 : 0))], [bx + r * 0.22, -r * 0.92]], i === 1 ? fc(sp.hair2) : colB, 2.2);
      }
    } else {
      // short / long / flow / twin / pony 공통: 부드러운 앞머리
      g.beginPath();
      g.arc(0, 0, r * 1.1, Math.PI * 0.97, Math.PI * 2.05, false);
      g.lineTo(r * 0.95, -r * 0.3);
      g.quadraticCurveTo(r * 0.62, -r * 0.08, r * 0.36, -r * 0.32);
      g.quadraticCurveTo(r * 0.1, -r * 0.06, -r * 0.2, -r * 0.34);
      g.quadraticCurveTo(-r * 0.5, -r * 0.06, -r * 0.98, -r * 0.32);
      g.closePath(); g.fillStyle = gr; g.fill(); strokeOL(g, 2.5);
      if (hs === 'short') rPoly(g, [[-r * 0.25, -r * 0.98], [-r * 0.05, -r * 1.24], [r * 0.18, -r * 0.96]], colB, 2.0);
    }
        // 옆머리 갈래 (옆얼굴 라인 뒤쪽으로)
    if (hs === 'long' || hs === 'flow' || hs === 'twin') {
      rCap(g, -r * 0.58, -r * 0.62, -r * 0.68, r * 0.42, r * 0.17, r * 0.1, fc(sp.hair), 2.1);
    }
  }

  /* ═════════════ 무기 · 소품 ═════════════ */
  function withWeapon(g, hx, hy, ang, fn) {
    g.save(); g.translate(hx, hy); g.rotate(-ang); fn(g); g.restore();
  }

  /* 근접 무기(검/대검/단검/도끼/망치/창) — 앵글 컨벤션: 로컬 +y = 무기 끝 방향 */
  function drawBlade(g, sp, hx, hy, ang, L, wcol, wcol2, opt) {
    opt = opt || {};
    const kind = opt.kind || (opt.dagger ? 'dagger' : sp.style);
    const glow = opt.glow || 0;
    withWeapon(g, hx, hy, ang, (g) => {
      if (kind === 'sword' || kind === 'great' || kind === 'dagger') {
        const great = kind === 'great';
        const bw = great ? 3.6 : kind === 'dagger' ? 2.1 : 2.7;
        const guard = great ? 6.6 : kind === 'dagger' ? 3.4 : 4.6;
        // 자루/폼멜
        rCap(g, 0, -5.5, 0, 3.6, 2.0, 2.1, fc(dk('#3a2a24', 0.1)), 2.2);
        rCirc(g, 0, -6.0, great ? 2.8 : 2.3, fc(wcol2), 2.2);
        // 가드
        rCap(g, -guard * 0.5, 4.4, guard * 0.5, 4.4, 1.9, 1.9, fc(wcol2), 2.2);
        // 칼날
        let gr = null;
        try {
          gr = g.createLinearGradient(-bw, 10, bw, 10);
          gr.addColorStop(0, fc(lt(wcol, 0.55))); gr.addColorStop(0.45, fc(wcol)); gr.addColorStop(1, fc(dk(wcol, 0.28)));
        } catch (e) { gr = fc(wcol); }
        const tipY = L;
        rPoly(g, [[-bw, 5.2], [bw, 5.2], [bw * 1.05, tipY - 5.5], [0, tipY], [-bw * 1.05, tipY - 5.5]], gr, 2.5);
        // 중앙 날줄 + 하이라이트
        rLine(g, 0, 7, 0, tipY - 3.5, fc(lt(wcol, 0.55)), 1.1);
        rLine(g, -bw * 0.55, 8, -bw * 0.55, tipY - 6.5, rgba('#ffffff', 0.4), 0.8);
        if (glow > 0.1) rGlow(g, 0, tipY - 5, 9, wcol2, 0.4 * glow);
      } else if (kind === 'axe') {
        // 자루
        rCap(g, 0, -8, 0, L, 1.8, 2.0, fc('#6a4a2a'), 2.4);
        rLine(g, -0.5, -6, -0.5, L - 2, rgba('#ffffff', 0.22), 0.8);
        // 도끼 머리(앞쪽 커다란 반달)
        let gr = null;
        try { gr = g.createLinearGradient(0, L - 14, 12, L + 2); gr.addColorStop(0, fc(lt(wcol, 0.45))); gr.addColorStop(0.6, fc(wcol)); gr.addColorStop(1, fc(dk(wcol, 0.25))); } catch (e) { gr = fc(wcol); }
        g.beginPath();
        g.moveTo(-1.5, L - 12);
        g.quadraticCurveTo(9, L - 15, 11.5, L - 3);
        g.quadraticCurveTo(10, L + 4, 1.5, L + 3);
        g.closePath(); g.fillStyle = gr; g.fill(); strokeOL(g, 2.5);
        rLine(g, 4.5, L - 10, 8.5, L - 2, rgba('#ffffff', 0.42), 1.0);
        // 뒤쪽 장식
        rPoly(g, [[-1.5, L - 5], [-6, L - 4], [-5, L + 1], [-1.5, L + 1]], fc(wcol2), 2.0);
        if (glow > 0.1) rGlow(g, 5, L, 11, wcol2, 0.35 * glow);
      } else if (kind === 'hammer') {
        // 자루
        rCap(g, 0, -9, 0, L, 1.9, 2.0, fc('#6a4a3a'), 2.4);
        rLine(g, -0.5, -7, -0.5, L - 2, rgba('#ffffff', 0.22), 0.8);
        // 망치 머리(양쪽 블록)
        const bw2 = sp.id === 'clockwork' ? 8.4 : 7.2;
        rCap(g, -bw2, L + 0.5, bw2, L + 0.5, 4.6, 4.6, fc(dk(wcol, 0.12)), 2.8);
        rCap(g, -bw2 * 0.95, L + 0.5, -bw2 * 0.45, L + 0.5, 4.4, 4.4, fc(lt(wcol, 0.28)), 2.4);
        rCap(g, bw2 * 0.45, L + 0.5, bw2 * 0.95, L + 0.5, 4.4, 4.4, fc(wcol), 2.4);
        // 금장 밴드
        rLine(g, -1.8, L - 3.4, -1.8, L + 4.4, fc(wcol2), 2.0);
        rLine(g, 1.8, L - 3.4, 1.8, L + 4.4, fc(wcol2), 2.0);
        if (sp.id === 'clockwork') rCirc(g, 0, L + 0.5, 2.2, fc(sp.c3), 1.4);
        rCap(g, 0, L + 5.2, 0, L + 6.2, 2.2, 2.0, fc(wcol2), 2.0);
        if (glow > 0.1) rGlow(g, 0, L + 1, 13, wcol2, 0.35 * glow);
      } else if (kind === 'spear') {
        // 창대
        rCap(g, 0, -13, 0, L - 2, 1.75, 1.85, fc(dk(wcol2, 0.34)), 2.4);
        rLine(g, -0.5, -11, -0.5, L - 4, rgba('#ffffff', 0.2), 0.7);
        // 창날(잎 모양)
        let gr = null;
        try { gr = g.createLinearGradient(-3, L, 3, L); gr.addColorStop(0, fc(lt(wcol, 0.55))); gr.addColorStop(0.5, fc(wcol)); gr.addColorStop(1, fc(dk(wcol, 0.25))); } catch (e) { gr = fc(wcol); }
        rPoly(g, [[-3.0, L - 4], [3.0, L - 4], [2.6, L + 5], [0, L + 15], [-2.6, L + 5]], gr, 2.5);
        rLine(g, 0, L - 2, 0, L + 11, fc(lt(wcol, 0.6)), 1.0);
        // 깃/장식
        rCap(g, -2.6, L - 5.4, 2.6, L - 5.4, 1.7, 1.7, fc(wcol2), 2.0);
        rPoly(g, [[0, L - 5], [-4.5, L - 10], [-1, L - 7]], fc(wcol2), 1.6);
        rPoly(g, [[0, L - 5], [4.5, L - 10], [1, L - 7]], fc(wcol2), 1.6);
        rCirc(g, 0, -14, 1.9, fc(wcol2), 2.0);
        if (glow > 0.1) rGlow(g, 0, L + 4, 12, wcol2, 0.4 * glow);
      }
    });
  }

  function drawShield(g, sp, pose, hx, hy, tilt) {
    const a = sp.art;
    const col = fc(a.shieldCol || sp.c2), colL = fc(lt(a.shieldCol || sp.c2, 0.28)), trim = fc(sp.c3);
    const big = a.offhand === 'shieldBig';
    const sw = big ? 8.4 : 7.2, sh = big ? 12.6 : 11.0;
    g.save(); g.translate(hx + 2.2, hy - 0.6); g.rotate(tilt || 0.1);
    let gr = null;
    try { gr = g.createLinearGradient(-sw, -sh, sw, sh); gr.addColorStop(0, colL); gr.addColorStop(0.55, col); gr.addColorStop(1, fc(dk(col, 0.3))); } catch (e) { gr = col; }
    // 카이트 실드
    g.beginPath();
    g.moveTo(-sw, -sh * 0.72);
    g.quadraticCurveTo(0, -sh * 1.08, sw, -sh * 0.72);
    g.quadraticCurveTo(sw * 1.06, sh * 0.25, 0, sh * 1.02);
    g.quadraticCurveTo(-sw * 1.06, sh * 0.25, -sw, -sh * 0.72);
    g.closePath();
    g.fillStyle = gr; g.fill(); strokeOL(g, 2.8);
    // 테두리 + 엠블럼
    g.strokeStyle = trim; g.lineWidth = 1.8; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-sw * 0.82, -sh * 0.6); g.quadraticCurveTo(0, -sh * 0.9, sw * 0.82, -sh * 0.6);
    g.quadraticCurveTo(sw * 0.86, sh * 0.2, 0, sh * 0.84);
    g.quadraticCurveTo(-sw * 0.86, sh * 0.2, -sw * 0.82, -sh * 0.6); g.closePath(); g.stroke();
    // 중앙 보스 + 십자 문장
    rCirc(g, 0, -sh * 0.12, sw * 0.42, fc(dk(col, 0.32)), 1.8);
    rCirc(g, 0, -sh * 0.12, sw * 0.24, trim, 1.4);
    rLine(g, 0, -sh * 0.62, 0, sh * 0.5, rgba(trim, 0.75), 1.5);
    rLine(g, -sw * 0.2, -sh * 0.34, sw * 0.2, -sh * 0.34, rgba(trim, 0.75), 1.5);
    // 하이라이트
    rLine(g, -sw * 0.52, -sh * 0.4, -sw * 0.42, sh * 0.1, rgba('#ffffff', 0.32), 1.2);
    g.restore();
  }

  function drawFan(g, sp, pose) {
    const a = sp.art, hx = pose.armB.hand.x, hy = pose.armB.hand.y;
    const col = fc(a.fanCol || sp.c1), tilt = pose.ex.fanTilt || -0.55;
    g.save(); g.translate(hx, hy); g.rotate(tilt);
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 13, -0.95, 0.45, false);
    g.closePath();
    g.fillStyle = rgba(col, 0.95); g.fill(); strokeOL(g, 2.2);
    for (let i = 0; i < 5; i++) {
      const ang = -0.95 + i * 0.35;
      rLine(g, 0, 0, Math.cos(ang) * 12, Math.sin(ang) * 12, rgba(sp.c3, 0.8), 1.1);
    }
    rCirc(g, 0, 0, 2.0, fc(sp.c3), 1.5);
    g.restore();
  }

  function drawFist(g, sp, x, y) {
    const r = 6.2;
    rEllGrad(g, x, y, r * 1.06, r * 0.96, 0, fc(lt(sp.skin, 0.2)), fc(dk(sp.skin, 0.28)), 2.8);
    rLine(g, x - r * 0.4, y - r * 0.1, x + r * 0.45, y - r * 0.1, rgba('#000000', 0.3), 1.4);
    rLine(g, x - r * 0.1, y - r * 0.35, x - r * 0.05, y + r * 0.35, rgba('#000000', 0.2), 1.1);
    if (sp.art.beltMoss) rEll(g, x - 2, y - r * 0.6, 2.4, 1.3, -0.3, fc(sp.art.beltMoss), 1.4);
  }

  /* 활 + 시위 + 화살 */
  const BOW_TOP = [2.4, -21.5], BOW_BOT = [2.4, 19.0], BOW_CTL = 7.6;
  function bowGeom(pose) {
    const hx = pose.armA.hand.x, hy = pose.armA.hand.y;
    const tilt = pose.ex.bowTilt || 0;
    const S = pose.TK;
    const top = rot2(BOW_TOP[0] * S, BOW_TOP[1] * S, tilt), bot = rot2(BOW_BOT[0] * S, BOW_BOT[1] * S, tilt);
    const mid = rot2(BOW_TOP[0] * S, (BOW_TOP[1] + BOW_BOT[1]) / 2 * S, tilt);
    return {
      hx, hy, tilt,
      top: { x: hx + top[0], y: hy + top[1] },
      bot: { x: hx + bot[0], y: hy + bot[1] },
      mid: { x: hx + mid[0], y: hy + mid[1] }
    };
  }
  function drawBow(g, sp, pose) {
    const a = sp.art, S = pose.TK;
    const hx = pose.armA.hand.x, hy = pose.armA.hand.y;
    const tilt = pose.ex.bowTilt || 0;
    const wood = fc(a.wcol || '#c8b88a'), trim = fc(sp.wcol2), glow = pose.glow || 0;
    const T = BOW_TOP[1] * S, B = BOW_BOT[1] * S, TL = BOW_TOP[0] * S, C = BOW_CTL * S;
    g.save(); g.translate(hx, hy); g.rotate(tilt);
    // 활 몸체: 위팔·아래팔 (앞쪽으로 볼록한 리커브, 끝은 뒤로 마는 팁)
    g.strokeStyle = OL; g.lineWidth = 6.2; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -2.2 * S); g.quadraticCurveTo(C, -11.5 * S, TL, T); g.stroke();
    g.beginPath(); g.moveTo(0, 2.2 * S); g.quadraticCurveTo(C, 10.5 * S, TL, B); g.stroke();
    g.strokeStyle = wood; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(0, -2.2 * S); g.quadraticCurveTo(C, -11.5 * S, TL, T); g.stroke();
    g.beginPath(); g.moveTo(0, 2.2 * S); g.quadraticCurveTo(C, 10.5 * S, TL, B); g.stroke();
    g.strokeStyle = rgba('#ffffff', 0.38); g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(0.6 * S, -2.8 * S); g.quadraticCurveTo(C - 0.9 * S, -11.5 * S, TL - 0.4 * S, T + 1.5 * S); g.stroke();
    g.beginPath(); g.moveTo(0.6 * S, 2.8 * S); g.quadraticCurveTo(C - 0.9 * S, 10.5 * S, TL - 0.4 * S, B - 1.5 * S); g.stroke();
    // 팁 장식 + 손잡이
    rCap(g, 0, -2.8 * S, 0, 2.8 * S, 2.1 * S, 2.1 * S, fc(trim), 2.2);
    rCirc(g, TL, T, 1.8, trim, 1.8);
    rCirc(g, TL, B, 1.8, trim, 1.8);
    // 마법 활 발광
    if (glow > 0.05) {
      g.save(); g.globalCompositeOperation = 'lighter';
      rGlow(g, C, 0, (10 + 8 * glow) * S, sp.art.aura || sp.wcol2 || '#cfe8ff', 0.35 * glow);
      g.restore();
    }
    g.restore();
  }
  function drawBowString(g, sp, pose) {
    const a = sp.art, S = pose.TK;
    const gm = bowGeom(pose);
    const draw = pose.ex.bowDraw || 0, snap = pose.ex.bowSnap || 0;
    // 시위 당김점: 활 손에서 뒤로(얼굴 앞쪽으로) 당겨진다
    const pull = { x: lerp(gm.mid.x, pose.armB.hand.x, draw), y: lerp(gm.mid.y, pose.armB.hand.y, draw) };
    // 시위 진동(놓는 순간)
    const vib = snap * Math.sin(pose.t * 90) * 2.4 * S;
    const px = pull.x + (draw < 0.05 ? vib : 0), py = pull.y + (draw < 0.05 ? vib * 0.25 : 0);
    g.save();
    // 시위(실제로 꺾이는 줄)
    g.strokeStyle = OL; g.lineWidth = 2.8; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(gm.top.x, gm.top.y); g.lineTo(px, py); g.lineTo(gm.bot.x, gm.bot.y); g.stroke();
    g.strokeStyle = '#f2ead6'; g.lineWidth = 1.25;
    g.beginPath(); g.moveTo(gm.top.x, gm.top.y); g.lineTo(px, py); g.lineTo(gm.bot.x, gm.bot.y); g.stroke();
    // 화살: 시위를 당기는 동안 장전
    if (draw > 0.06) {
      const ex = gm.hx + 9.5 * S, ey = py;
      g.strokeStyle = OL; g.lineWidth = 3.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey); g.stroke();
      g.strokeStyle = '#d8c8a0'; g.lineWidth = 1.9; g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey); g.stroke();
      // 화살촉
      rPoly(g, [[ex + 6.5 * S, ey], [ex, ey - 3.0 * S], [ex - 0.6 * S, ey], [ex, ey + 3.0 * S]], fc(sp.wcol), 1.8);
      // 깃
      rPoly(g, [[px + 1.5, py], [px - 3.2 * S, py - 2.2 * S], [px - 3.8 * S, py + 0.6 * S]], fc(sp.wcol2), 1.3);
      rPoly(g, [[px + 1.5, py], [px - 3.2 * S, py + 2.2 * S], [px - 3.8 * S, py - 0.6 * S]], fc(sp.wcol2), 1.3);
      // 조준 빛(활시위 팽팽할 때 화살촉 발광)
      if (draw > 0.3) {
        g.save(); g.globalCompositeOperation = 'lighter';
        g.globalAlpha = Math.min(1, (draw - 0.25) * 1.6) * 0.95;
        rGlow(g, ex + 2 * S, ey, (5 + 4.5 * draw) * S, pose.glow > 0.5 ? (sp.art.aura || '#cfe8ff') : (sp.wcol2 || '#cfe8ff'), 0.6);
        g.restore();
      }
    }
    // 놓는 순간 시위 잔상
    if (snap > 0.15) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = snap * 0.75;
      g.strokeStyle = rgba(sp.wcol2 || '#ffffff', 0.7); g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(gm.top.x, gm.top.y); g.lineTo(gm.mid.x - 1.5 * S, gm.mid.y); g.lineTo(gm.bot.x, gm.bot.y); g.stroke();
      g.restore();
    }
    g.restore();
  }

  function drawStaff(g, sp, pose) {
    const a = sp.art, id = sp.id;
    const hx = pose.armA.hand.x, hy = pose.armA.hand.y, ang = pose.wang, TK = pose.TK;
    const wood = fc(dk(sp.c2, 0.1)), trim = fc(sp.c3), top = fc(sp.wcol);
    const glow = pose.glow || 0;
    withWeapon(g, hx, hy, ang, (g) => {
      const T = 31 * TK, B = 47 * TK;
      // 지팡이 자루
      rCap(g, 0, -B, 0, T - 3, 1.9, 2.0, wood, 2.5);
      rLine(g, -0.5, -B + 3, -0.5, T - 6, rgba('#ffffff', 0.2), 0.8);
      // 손잡이 감김
      for (let i = 0; i < 3; i++) rLine(g, -2.0, -2 + i * 3, 2.0, -1 + i * 3, rgba(trim, 0.8), 1.6);
      // 꼭대기 장식
      const ty = T;
      if (id === 'saintess' || id === 'paladin') {
        // 황금 태양/십자 성표
        rCirc(g, 0, ty + 2, 4.6 * TK, fc(trim), 2.4);
        rCirc(g, 0, ty + 2, 2.4 * TK, fc('#fffbe8'), 1.2);
        rLine(g, -2.2 * TK, ty + 2, 2.2 * TK, ty + 2, fc(trim), 2.0);
        rLine(g, 0, ty - 0.4 * TK, 0, ty + 4.4 * TK, fc(trim), 2.0);
        g.strokeStyle = rgba('#fffbe8', 0.7); g.lineWidth = 1.0; g.beginPath(); g.arc(0, ty + 2, 6.2 * TK, 0, TAU); g.stroke();
      } else if (id === 'pyromancer') {
        rCirc(g, 0, ty + 1, 4.8 * TK, fc('#ff7a2a'), 2.2);
        rPoly(g, [[-3.4 * TK, ty - 1], [0, ty - 9 * TK], [3.4 * TK, ty - 1]], fc('#ffb23a'), 2.0);
        rCirc(g, 0, ty + 1, 2.4 * TK, fc('#ffe27a'), 0);
      } else if (id === 'frostQueen') {
        rPoly(g, [[0, ty - 10 * TK], [4.4 * TK, ty], [0, ty + 8 * TK], [-4.4 * TK, ty]], fc('#9fe8ff'), 2.4);
        rPoly(g, [[0, ty - 5 * TK], [2.4 * TK, ty], [0, ty + 4 * TK], [-2.4 * TK, ty]], fc('#ffffff'), 0);
        rLine(g, -5.5 * TK, ty + 2, 5.5 * TK, ty + 2, fc('#cfe8ff'), 1.8);
      } else if (id === 'necromancer') {
        rCirc(g, 0, ty + 1, 4.6 * TK, fc('#8fdc6a'), 2.2);
        rCirc(g, -1.7 * TK, ty - 0.2, 1.3 * TK, fc('#182418'), 0);
        rCirc(g, 1.7 * TK, ty - 0.2, 1.3 * TK, fc('#182418'), 0);
        rLine(g, -1.4 * TK, ty + 3.4 * TK, 1.4 * TK, ty + 3.4 * TK, fc('#182418'), 1.2);
        if (a.crown) rPoly(g, [[-3 * TK, ty - 3], [-3 * TK, ty - 7 * TK], [-1 * TK, ty - 4.6 * TK], [0, ty - 7.6 * TK], [1 * TK, ty - 4.6 * TK], [3 * TK, ty - 7 * TK], [3 * TK, ty - 3]], fc(a.crown), 1.8);
      } else if (id === 'pumpkinFairy') {
        rEll(g, 0, ty + 1, 5.4 * TK, 4.8 * TK, 0, fc('#ff9a2a'), 2.2);
        rCap(g, 0, ty - 3.4 * TK, -1.4 * TK, ty - 6.4 * TK, 1.2, 0.8, fc('#5a8a3a'), 1.6);
        rPoly(g, [[-2.6 * TK, ty], [-0.6 * TK, ty + 0.8 * TK], [-1.6 * TK, ty - 2 * TK]], fc('#ffe27a'), 0);
        rPoly(g, [[2.6 * TK, ty], [0.6 * TK, ty + 0.8 * TK], [1.6 * TK, ty - 2 * TK]], fc('#ffe27a'), 0);
      } else {
        rCirc(g, 0, ty + 1, 4.4 * TK, fc(top), 2.2);
        rCirc(g, 0, ty + 1, 2.0 * TK, fc('#ffffff'), 0);
      }
      if (glow > 0.05) {
        g.save(); g.globalCompositeOperation = 'lighter';
        rGlow(g, 0, ty + 1, (13 + 11 * glow) * TK, sp.glow || sp.art.aura || sp.c3, Math.min(0.85, 0.42 + 0.32 * glow));
        g.restore();
      }
    });
  }

  function drawOrb(g, sp, pose) {
    const ex = pose.ex; if (!ex.orb) return;
    const a = sp.art, ox = ex.orb.x, oy = ex.orb.y, sz = ex.orbSize * pose.TK;
    const col = sp.wcol || '#8ff7ff', col2 = sp.wcol2 || '#ffffff';
    const glow = pose.glow || 0;
    g.save(); g.globalCompositeOperation = 'lighter';
    rGlow(g, ox, oy, sz * (3.0 + glow * 1.4), col, 0.42 + 0.30 * glow);
    g.restore();
    rEllGrad(g, ox, oy, sz * 0.92, sz * 0.92, 0, fc(lt(col, 0.45)), fc(col), 2.0);
    rCirc(g, ox - sz * 0.28, oy - sz * 0.3, sz * 0.25, 'rgba(255,255,255,0.85)', 0);
    // 궤도 링
    g.strokeStyle = rgba(col2, 0.85); g.lineWidth = 1.3;
    g.beginPath(); g.ellipse(ox, oy, sz * 1.4, sz * 0.5, pose.t * 3.2, 0, TAU); g.stroke();
    if (sp.id === 'gumiho') { rPoly(g, [[ox - sz * 0.5, oy - sz * 0.8], [ox, oy - sz * 1.6], [ox + sz * 0.5, oy - sz * 0.8]], fc('#ffb86a'), 1.5); }
    if (sp.id === 'babyDragon') { rGlow(g, ox, oy, sz * 2.4, '#ff9a3a', 0.3); }
  }

  function drawGun(g, sp, pose) {
    const a = sp.art, hx = pose.armA.hand.x, hy = pose.armA.hand.y, ang = pose.wang, TK = pose.TK;
    const steel = fc(lt(a.wcol || '#8a8a7a', 0.25)), brass = fc(sp.wcol2 || '#ffd35a'), dark = fc(dk(a.c2 || '#3a2a20', 0.05));
    withWeapon(g, hx, hy, ang, (g) => {
      // 총열 (길게)
      rCap(g, 0, 3, 0, 22 * TK, 2.1, 1.7, steel, 2.5);
      rLine(g, -0.6, 6, -0.6, 19 * TK, rgba('#ffffff', 0.45), 0.9);
      // 총구 테 + 가늠쇠
      rCap(g, -1.9, 22 * TK, 1.9, 22 * TK, 1.2, 1.2, fc(dark), 1.8);
      rPoly(g, [[0, 19 * TK], [0, 16 * TK], [2.2 * TK, 18.5 * TK]], brass, 1.6);
      // 총몸
      rCap(g, 0, -3, 0, 5, 3.3, 3.9, brass, 2.5);
      rLine(g, -2.2, 1, 2.2, 1, rgba('#ffffff', 0.35), 1.0);
      // 손잡이(그립)
      rCap(g, -3.6, 1.5, -5.4, -6.5, 2.2, 1.9, fc('#5a3a24'), 2.3);
      // 방아쇠 가드
      g.strokeStyle = OL; g.lineWidth = 1.7; g.beginPath(); g.arc(-1.0, 0.5, 2.5, 0.2, 2.8); g.stroke();
      // 기어 장식
      rCirc(g, 2.2, 1.5, 2.0, fc(brass), 1.6);
      rCirc(g, 2.2, 1.5, 0.8, fc(dark), 0);
      // 총구 섬광
      const muz = pose.ex.muzzle || 0;
      if (muz > 0.05) {
        g.save(); g.globalCompositeOperation = 'lighter';
        rGlow(g, 0, 26 * TK, (9 + 10 * muz) * TK, '#ffe27a', 0.85 * muz);
        g.fillStyle = rgba('#fff6c0', 0.92 * muz);
        for (let i = 0; i < 4; i++) {
          const aa = i * Math.PI / 2 + 0.4;
          g.beginPath(); g.moveTo(Math.cos(aa) * 2, 25 * TK + Math.sin(aa) * 2);
          g.lineTo(Math.cos(aa + 0.5) * 10 * TK, 25 * TK + Math.sin(aa + 0.5) * 10 * TK);
          g.lineTo(Math.cos(aa) * 4, 25 * TK + Math.sin(aa) * 4 + 3); g.closePath(); g.fill();
        }
        g.restore();
      }
    });
  }

  function drawLute(g, sp, pose) {
    const a = sp.art, hx = pose.armB.hand.x, hy = pose.armB.hand.y;
    const tilt = pose.ex.luteTilt || -0.48;
    const bodyC = fc(a.lute || '#b06a3a'), bodyL = fc(lt(a.lute || '#b06a3a', 0.30)), trim = fc(sp.c3);
    const S = pose.TK * 1.45;
    g.save(); g.translate(hx - 1.5, hy - 1); g.rotate(tilt);
    // 목(넥) + 헤드
    rCap(g, 3 * S, -3 * S, 16 * S, -23 * S, 2.2 * S, 1.8 * S, fc(dk(bodyC, 0.25)), 2.4);
    rEllGrad(g, 18.5 * S, -26.5 * S, 3.8 * S, 2.8 * S, -0.6, lt(trim, 0.25), dk(trim, 0.2), 2.2);
    // 튜닝 페그
    for (let i = 0; i < 3; i++) rCirc(g, (16.4 + i * 1.3) * S, (-25.8 - i * 1.0) * S, 0.8 * S, fc('#3a2414'), 0);
    // 몸통 (배 모양)
    rEllGrad(g, 2 * S, 2.5 * S, 9.4 * S, 11.5 * S, -0.25, bodyL, dk(bodyC, 0.28), 2.8);
    // 앞판 목재 결 + 사운드홀
    rCirc(g, 2.6 * S, -0.5 * S, 2.8 * S, fc('#3a2414'), 1.8);
    rCirc(g, 2.6 * S, -0.5 * S, 1.5 * S, fc(bodyC), 0);
    g.strokeStyle = rgba(trim, 0.8); g.lineWidth = 1.4; g.beginPath(); g.arc(2.6 * S, -0.5 * S, 3.9 * S, 0, TAU); g.stroke();
    // 브릿지
    rCap(g, -1.2 * S, 6.6 * S, 6.0 * S, 5.5 * S, 1.3 * S, 1.3 * S, fc(trim), 2.0);
    // 현 3줄 (브릿지 → 넥)
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 1.6 * S;
      rLine(g, (1.4 + ox * 0.5) * S, 6.0 * S, (14.4 + ox * 0.25) * S, -22.2 * S, 'rgba(255,244,214,0.95)', 0.95);
    }
    // 스트럼 손이 지날 때 반짝
    if (pose.ex.strum && pose.ex.strum > 0.5 && (pose.isAtk || pose.isCast)) {
      g.save(); g.globalCompositeOperation = 'lighter';
      rGlow(g, 4.5 * S, 1.5 * S, 10 * S, trim, 0.5);
      g.restore();
    }
    g.restore();
  }

  /* 검기 궤적(무기 끝을 따라가는 부드러운 리본) */
  function drawTrail(g, sp, pose, o) {
    const st = sp.style;
    const N = 6;
    const span = st === 'spear' ? 0.09 : 0.14;
    const pts = [];
    for (let i = 0; i < N; i++) {
      const q = pose.p - (i / (N - 1)) * span;
      if (q < 0.18) break;
      const oo = Object.assign({}, o);
      if (pose.isCast) { oo.castP = q; oo.atkP = null; } else { oo.atkP = q; oo.castP = null; }
      const pp = computeHeroPose(sp, oo);
      if (pp.tip) pts.push({ x: pp.tip.x, y: pp.tip.y });
    }
    if (pts.length < 2) return;
    const col = sp.art.ult && sp.art.ult.col ? sp.art.ult.col : (o.slashCol || sp.c3 || sp.wcol2);
    const inten = clamp(pose.trail, 0, 1);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let pass = 0; pass < 3; pass++) {
      const wMul = [2.6, 1.5, 0.6][pass];
      const col2 = [col, lt(col, 0.35), '#ffffff'][pass];
      const aMul = [0.20, 0.45, 0.85][pass];
      for (let i = 0; i < pts.length - 1; i++) {
        const k = 1 - i / (pts.length - 1);
        g.strokeStyle = rgba(col2, (0.18 + aMul * k) * inten);
        g.lineWidth = (0.7 + 3.4 * k * wMul * 0.55) * (pose.TK);
        g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[i + 1].x, pts[i + 1].y); g.stroke();
      }
    }
    // 끝부분 잔광
    const tp = pts[0];
    rGlow(g, tp.x, tp.y, 7 * pose.TK, col, 0.5 * inten);
    g.restore();
  }

  function drawTipGlow(g, sp, pose) {
    if (!pose.tip) return;
    const col = sp.glow || sp.art.aura || sp.c3 || '#ffe27a';
    g.save(); g.globalCompositeOperation = 'lighter';
    rGlow(g, pose.tip.x, pose.tip.y, (10 + 8 * pose.glow) * pose.TK, col, Math.min(0.8, 0.35 + 0.35 * pose.glow));
    g.restore();
  }

  /* ═════════════ 적·보스 리깅 ═════════════ */
  const ENEMY_DH = { goblin: 100, goldGoblin: 100, skeleton: 100, skelCap: 108, lavaLord: 126, imp: 100, bat: 70, wolf: 74, slime: 46, kingSlime: 84, stoneGolemF: 100 };
  function enemyHeight(key, u) {
    if (u && u.goldGoblin) return 44;
    if (u && u.isBoss) {
      if (key === 'kingSlime') return 54;
      if (key === 'skelCap') return 64;
      if (key === 'lavaLord') return 70;
      if (key === 'boss') return 62;
    }
    const m = { goblin: 42, slime: 30, skeleton: 44, imp: 38, wolf: 40, bat: 30, kingSlime: 54, skelCap: 64, lavaLord: 70, stoneGolemF: 46 };
    return m[key] || 40;
  }

  /* ── 공통 2족 적 포즈(고블린·해골·해골 대장·용암 군주) ── */
  function bipedPose(cfg, o) {
    const B = cfg.B, t = o.t || 0, seed = o.seed || 0;
    const breath = Math.sin(t * 2.8 + seed);
    const atkRaw = o.atkP == null ? null : clamp(o.atkP, 0, 1);
    const castRaw = o.castP == null ? null : clamp(o.castP, 0, 1);
    const isCast = castRaw != null, isAtk = atkRaw != null && !isCast, acting = isCast || isAtk;
    const p = isCast ? castRaw : (isAtk ? atkRaw : 0);
    const stun = !!o.stun, hurt = clamp(o.hurt || 0, 0, 1);
    const walking = !!o.moving && !acting && !stun;
    const wp = o.walkPhase || 0;
    const keysW = isCast ? (cfg.castW || [[0, 0], [0.36, 1], [0.50, 0.5], [0.72, 0.06], [1, 0]])
                         : (cfg.atkW || [[0, 0], [0.24, 1], [0.36, 0], [1, 0]]);
    const keysS = isCast ? (cfg.castS || [[0.36, 0], [0.54, 1], [0.76, 0.85], [1, 0]])
                         : (cfg.atkS || [[0.24, 0], [0.42, 1], [0.60, 0.75], [0.90, 0.05], [1, 0]]);
    const w = acting ? kf(p, keysW) : 0, s = acting ? kf(p, keysS) : 0;
    const bl = (id, wv, stv) => [
      id[0] + (wv[0] - id[0]) * w + (stv[0] - id[0]) * s,
      id[1] + (wv[1] - id[1]) * w + (stv[1] - id[1]) * s
    ];
    const idleT = cfg.idle, windT = isCast ? (cfg.cwind || cfg.wind) : cfg.wind, strikeT = isCast ? (cfg.cstrike || cfg.strike) : cfg.strike;
    const TK = cfg.TK || 1;
    const h = bl(idleT, windT, strikeT);
    const tA = { x: h[0] * TK, y: h[1] * TK };
    const ang = cfg.ai + ((isCast ? (cfg.caw || cfg.aw) : cfg.aw) - cfg.ai) * w + ((isCast ? (cfg.cas || cfg.as) : cfg.as) - cfg.ai) * s;
    const offT = bl(cfg.offIdle || [-5, -40], cfg.offWind || [-9, -58], cfg.offStrike || [3, -42]);
    const tB = { x: offT[0] * TK, y: offT[1] * TK };
    if (walking) {
      tB.x += Math.sin(wp + Math.PI) * (cfg.offSwing == null ? 5 : cfg.offSwing) * TK;
      tB.y -= Math.abs(Math.sin(wp)) * 2 * TK;
    }
    if (cfg.twoHand) {
      const dv = dirv(ang);
      tB.x = tA.x - dv[0] * cfg.gripOff * TK; tB.y = tA.y - dv[1] * cfg.gripOff * TK;
    }
    let lean = cfg.lean + 0.03 * breath + cfg.leanW * (-w) + cfg.leanS * s - 0.20 * hurt;
    if (walking) lean = cfg.walkLean + 0.03 * Math.sin(wp * 2) + 0.015 * breath;
    if (stun) lean += 0.2;
    let lunge = -cfg.lungeW * w + cfg.lungeS * s - 3 * hurt;
    const crouch = (cfg.crouchW || 0.10) * w + (cfg.crouchS || 0.18) * s;
    let legF, legB;
    if (acting) {
      const fa1 = cfg.stanceF + (cfg.legFW || 0.22) * w + (cfg.legFS || 0.28) * s;
      const ba1 = -cfg.stanceB - (cfg.legBW || 0.18) * w - (cfg.legBS || 0.32) * s;
      legF = { a1: fa1, a2: fa1 - 0.12 - crouch, foot: 0 };
      legB = { a1: ba1, a2: ba1 - 0.10 - crouch * 0.9, foot: 0 };
    } else if (walking) {
      const A = cfg.walkAmp, K = cfg.kneeAmp == null ? 0.95 : cfg.kneeAmp;
      const mk = (ph) => {
        const sw = Math.sin(ph), cs = Math.cos(ph), swing = Math.max(0, cs);
        const a1 = 0.06 + A * sw;
        const a2 = a1 - (0.08 + K * Math.pow(swing, 1.25));
        const push = Math.max(0, -sw);
        return { a1, a2, foot: 0.5 * swing + 0.26 * push * (0.35 + Math.max(0, -cs)) };
      };
      legF = mk(wp); legB = mk(wp + Math.PI);
    } else {
      const flex = 0.02 * (breath * 0.5 + 0.5);
      legF = { a1: cfg.stanceF, a2: cfg.stanceF - 0.10 - flex, foot: 0 };
      legB = { a1: -cfg.stanceB, a2: -cfg.stanceB - 0.06 - flex, foot: 0 };
    }
    const reachF = B.leg1 * Math.cos(legF.a1) + B.leg2 * Math.cos(legF.a2) + B.footDrop;
    const reachB = B.leg1 * Math.cos(legB.a1) + B.leg2 * Math.cos(legB.a2) + B.footDrop;
    const pelvisY = -Math.max(reachF, reachB);
    const tx = Math.sin(lean), ty = -Math.cos(lean);
    const pelvis = { x: 0, y: pelvisY };
    const neck = { x: tx * B.torsoLen, y: pelvisY + ty * B.torsoLen };
    const shC = { x: tx * B.torsoLen * 0.82, y: pelvisY + ty * B.torsoLen * 0.82 };
    const headAdd = (cfg.headW || -0.05) * w + (cfg.headS || 0.08) * s;
    const hAng = lean + cfg.headTilt + headAdd - 0.12 * hurt + (stun ? 0.25 : 0);
    const headR = B.headR;
    const headC = { x: neck.x + Math.sin(hAng) * headR * 0.92, y: neck.y - Math.cos(hAng) * headR * 0.92 };
    const headRot = hAng * 0.55;
    const shF = { x: shC.x + 1.8, y: shC.y + 0.7 }, shB = { x: shC.x - 1.8, y: shC.y + 0.7 };
    const armA = mkArm(shF, ik2(shF.x, shF.y, tA.x, tA.y, B.arm1, B.arm2, -1));
    const armB = mkArm(shB, ik2(shB.x, shB.y, tB.x, tB.y, B.arm1, B.arm2, -1));
    const legFp = legFK(1.8, pelvis.y, legF, B), legBp = legFK(-1.8, pelvis.y, legB, B);
    let tip = null;
    if (cfg.wlen) {
      const dv = dirv(ang);
      tip = { x: armA.hand.x + dv[0] * cfg.wlen, y: armA.hand.y + dv[1] * cfg.wlen };
    }
    const cape = [];
    if (cfg.cape) {
      const len = cfg.capeLen || 40, n = 4, seg = len / n;
      const sweep = 0.40 + 0.12 * breath + (walking ? 0.45 : 0) + 0.5 * w - 0.18 * s + 0.35 * hurt + (cfg.capeSweep || 0);
      const amp = 0.09 + (walking ? 0.10 : 0) + 0.05 * s;
      let cx = shB.x - 3, cy = shB.y - 1.5;
      cape.push({ x: cx, y: cy });
      for (let i = 1; i <= n; i++) {
        const th = sweep * (0.15 + 0.26 * i) + Math.sin(t * 3.0 + seed + i * 0.9) * amp * i;
        cx += -Math.sin(th) * seg; cy += Math.cos(th) * seg;
        cape.push({ x: cx, y: cy });
      }
    }
    return { cfg, B, t, seed, p, w, s, acting, isCast, isAtk, walking, stun, hurt, wp, lean, headTilt: hAng, headRot, lunge, pelvis, neck, shC, shF, shB, headC, headR, armA, armB, legF: legFp, legB: legBp, legFa: legF, legBa: legB, tip, wang: ang, cape, TK, ex: {} };
  }

  /* ── 2족 적 검기 궤적 (무기 끝 샘플링) ── */
  function drawBipedTrail(g, cfg, pose, o, col) {
    if (!cfg.wlen) return;
    const N = 6, span = 0.14, pts = [];
    for (let i = 0; i < N; i++) {
      const q = pose.p - (i / (N - 1)) * span;
      if (q < 0.2) break;
      const oo = Object.assign({}, o);
      if (pose.isCast) { oo.castP = q; oo.atkP = null; } else { oo.atkP = q; oo.castP = null; }
      const pp = bipedPose(cfg, oo);
      if (pp.tip) pts.push(pp.tip);
    }
    if (pts.length < 2) return;
    const inten = clamp(pose.isCast ? pose.s : pose.trail != null ? pose.trail : pose.s, 0, 1);
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let pass = 0; pass < 3; pass++) {
      const wMul = [2.6, 1.5, 0.6][pass];
      const col2 = [col, lt(col, 0.35), '#ffffff'][pass];
      const aMul = [0.20, 0.45, 0.85][pass];
      for (let i = 0; i < pts.length - 1; i++) {
        const k = 1 - i / (pts.length - 1);
        g.strokeStyle = rgba(col2, (0.18 + aMul * k) * inten);
        g.lineWidth = (0.8 + 4.4 * k * wMul * 0.55);
        g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[i + 1].x, pts[i + 1].y); g.stroke();
      }
    }
    rGlow(g, pts[0].x, pts[0].y, 9, col, 0.45 * inten);
    g.restore();
  }

  /* ── 고블린 (아담한 SD 치비 비율: 약 2.1등신) ── */
  const GOBLIN_B = { leg1: 11.8, leg2: 10.8, footDrop: 3.4, torsoLen: 22.0, torsoW: 12.0, arm1: 12.5, arm2: 11.5, hand: 3.6, headR: 21.0 };
  function goblinCfg(gold) {
    return {
      B: GOBLIN_B, wlen: 22, TK: (GOBLIN_B.leg1 + GOBLIN_B.leg2 + GOBLIN_B.footDrop + GOBLIN_B.torsoLen) / 53.4,
      idle: [14, -37], wind: [-22, -56], strike: [16, -35],
      cwind: [-24, -57], cstrike: [17, -33],
      ai: 2.15, aw: 3.55, as: 0.85, caw: 3.60, cas: 0.78,
      offIdle: [-5, -36], offWind: [-10, -56], offStrike: [3, -38], offSwing: 5,
      lean: 0.30, walkLean: 0.34, leanW: 0.14, leanS: 0.22, headTilt: 0.05, headW: -0.06, headS: 0.08,
      walkAmp: 0.78, kneeAmp: 1.05, stanceF: 0.10, stanceB: 0.16,
      legFW: 0.24, legFS: 0.28, legBW: 0.20, legBS: 0.34, crouchW: 0.10, crouchS: 0.18,
      lungeW: 2, lungeS: 6.5, gold: !!gold, cape: gold ? true : false, capeLen: 20, capeSweep: 0.1
    };
  }
  const GOBLIN_CFG = goblinCfg(false), GOBLIN_GOLD_CFG = goblinCfg(true);
  function drawGoblinBody(g, pose, o, gold) {
    const P = {
      skin: gold ? '#f0c040' : '#6fbf5a', skinD: gold ? '#a87a20' : '#3f8a3a', belly: gold ? '#fff0a0' : '#a8e08a', earIn: gold ? '#d86a5a' : '#d87a6a',
      vest: gold ? '#8a2a2a' : '#6a4a2a', vestD: gold ? '#5a1a1a' : '#3f2a16', cloth: gold ? '#c8a050' : '#8a5a34', belt: '#3a2a1a', trim: '#ffd35a',
      eye: gold ? '#ff5a4a' : '#ffe14a', mouth: '#2a1418', tooth: '#fff6dc', club: gold ? '#c8a050' : '#7a5632', clubD: gold ? '#7a5a20' : '#4a3018', spike: '#dcd6c4'
    };
    const B = pose.B;
    const seed = pose.seed, t = pose.t;
    // 망토(황금 고블린)
    if (pose.cfg.cape) drawEnemyCape(g, pose, P.vest, P.vestD, 2.6);
    // 뒷팔
    drawSimpleArm(g, pose.armB, P.skinD, P.skinD, 3.1, 2.5, pose.shB, true, 2.4, 2.4);
    // 다리
    drawEnemyLeg(g, pose.legB, P.skinD, P.skinD, P.clubD, 3.9, 3.3, 2.0, 2.3, 2.4, true);
    drawEnemyLeg(g, pose.legF, P.skin, P.skinD, P.clubD, 4.0, 3.4, 2.1, 2.5, 2.5, false);
    // 몸통(조끼)
    rLimb(g, pose.pelvis.x, pose.pelvis.y, pose.neck.x, pose.neck.y, B.torsoW * 0.82, B.torsoW, P.vest, 2.8, true);
    // 배 패치 + 벨트 + 천 자락
    rEll(g, pose.pelvis.x + 4, pose.pelvis.y - 9, 6.5, 7.5, 0.1, fc(P.belly), 2.0);
    rCap(g, pose.pelvis.x - 8, pose.pelvis.y - 1, pose.pelvis.x + 8, pose.pelvis.y - 1, 2.3, 2.3, fc(P.belt), 2.2);
    rCirc(g, pose.pelvis.x + 6.5, pose.pelvis.y - 1, 2.1, fc(P.trim), 1.6);
    rPoly(g, [[pose.pelvis.x + 1, pose.pelvis.y + 1], [pose.pelvis.x + 8, pose.pelvis.y + 1], [pose.pelvis.x + 5, pose.pelvis.y + 13]], fc(P.cloth), 2.2);
    // 어깨
    rEllGrad(g, pose.shB.x - 0.5, pose.shB.y - 0.5, 4.4, 3.8, -0.1, fc(lt(P.vest, 0.2)), fc(P.vestD), 2.4);
    rEllGrad(g, pose.shF.x + 0.4, pose.shF.y - 0.4, 4.8, 4.0, 0.1, fc(lt(P.vest, 0.25)), fc(P.vest), 2.4);

    // ── 머리 ──
    g.save(); g.translate(pose.headC.x, pose.headC.y); g.rotate(pose.headRot);
    const r = pose.headR;
    const flop = Math.sin(t * 7 + seed) * 0.10 + (pose.acting ? 0.16 * pose.s : 0) + (pose.walking ? 0.08 * Math.sin(pose.wp) : 0);
    // 뒷귀(긴 뾰족귀)
    g.save(); g.rotate(flop);
    rPoly(g, [[-r * 0.45, -r * 0.42], [-r * 1.95, -r * 0.58], [-r * 1.62, -r * 0.08], [-r * 0.62, r * 0.22]], fc(P.skinD), 2.6);
    rPoly(g, [[-r * 0.68, -r * 0.34], [-r * 1.62, -r * 0.46], [-r * 1.42, -r * 0.14], [-r * 0.76, r * 0.08]], fc(P.earIn), 0);
    g.restore();
    // 앞귀
    g.save(); g.rotate(-flop * 0.6);
    rPoly(g, [[-r * 0.1, -r * 0.85], [-r * 0.35, -r * 1.82], [r * 0.3, -r * 0.9]], fc(P.skin), 2.5);
    rPoly(g, [[-r * 0.02, -r * 0.98], [-r * 0.24, -r * 1.56], [r * 0.12, -r * 0.98]], fc(P.earIn), 0);
    g.restore();
    // 머리
    rEllGrad(g, 0, 0, r * 1.02, r * 0.95, 0, fc(lt(P.skin, 0.16)), fc(P.skinD), 2.9);
    // 이마 주름
    rLine(g, -r * 0.1, -r * 0.62, r * 0.5, -r * 0.56, rgba(OL, 0.45), 1.6);
    // 눈(사나운 노란 눈)
    g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, r * 0.42, -r * 0.1, r * 0.55, P.eye, 0.25); g.restore();
    rEll(g, r * 0.42, -r * 0.1, r * 0.27, r * 0.23, 0.1, fc(P.eye), 2.0);
    rEll(g, r * 0.47, -r * 0.1, r * 0.075, r * 0.19, 0, '#1a1408', 0);
    rEll(g, r * 0.86, -r * 0.06, r * 0.13, r * 0.17, 0, fc(P.eye), 1.6);
    rEll(g, r * 0.88, -r * 0.06, r * 0.04, r * 0.12, 0, '#1a1408', 0);
    // 눈썹(사나움)
    rLine(g, r * 0.08, -r * 0.42, r * 0.7, -r * 0.2, OL, 3.0);
    rLine(g, r * 0.72, -r * 0.3, r * 1.0, -r * 0.22, OL, 2.4);
    // 큰 코
    rEllGrad(g, r * 0.9, r * 0.16, r * 0.24, r * 0.17, 0.2, fc(lt(P.skin, 0.12)), fc(P.skinD), 2.0);
    // 입(활짝 웃는 아가리 + 송곳니)
    g.beginPath();
    g.moveTo(r * 0.02, r * 0.42); g.quadraticCurveTo(r * 0.5, r * 0.78, r * 0.96, r * 0.34);
    g.quadraticCurveTo(r * 0.5, r * 0.58, r * 0.02, r * 0.42); g.closePath();
    g.fillStyle = fc(P.mouth); g.fill(); strokeOL(g, 2.0);
    rPoly(g, [[r * 0.3, r * 0.46], [r * 0.44, r * 0.46], [r * 0.37, r * 0.66]], fc(P.tooth), 1.2);
    rPoly(g, [[r * 0.68, r * 0.42], [r * 0.82, r * 0.4], [r * 0.76, r * 0.6]], fc(P.tooth), 1.2);
    // 사마귀 점
    rCirc(g, -r * 0.3, -r * 0.42, 1.5, rgba(OL, 0.4), 0);
    rCirc(g, -r * 0.05, r * 0.1, 1.2, rgba(OL, 0.35), 0);
    // 황금 고블린 왕관
    if (gold) {
      rPoly(g, [[-r * 0.5, -r * 0.86], [-r * 0.56, -r * 1.36], [-r * 0.22, -r * 1.05], [0.05, -r * 1.44], [r * 0.32, -r * 1.05], [r * 0.6, -r * 1.34], [r * 0.56, -r * 0.82]], fc('#ffd35a'), 2.4);
      rCirc(g, 0, -r * 1.02, r * 0.1, fc('#e8434a'), 1.4);
    }
    g.restore();
    // 앞팔 + 몽둥이
    drawSimpleArm(g, pose.armA, P.skin, P.skinD, 3.4, 2.7, pose.shF, false, 2.6, 2.6);
    withWeapon(g, pose.armA.hand.x, pose.armA.hand.y, pose.wang, (g) => {
      rCap(g, 0, -4, 0, 20, 2.2, 2.9, fc(P.club), 2.6);
      rEllGrad(g, 0, 21.5, 5.8, 5.6, 0, fc(lt(P.club, 0.25)), fc(P.clubD), 2.8);
      rLine(g, -1.5, 6, -1.5, 18, rgba('#ffffff', 0.25), 1.0);
      // 박힌 못
      for (const sd of [-1, 1]) {
        rPoly(g, [[sd * 4.6, 19], [sd * 8.6, 20.6], [sd * 4.8, 23]], fc(P.spike), 1.6);
        rPoly(g, [[sd * 3.6, 24.5], [sd * 6.8, 27.6], [sd * 2.2, 26.6]], fc(P.spike), 1.6);
      }
      rEllGrad(g, 0, 21.5, 2.4, 2.2, 0, fc(lt(P.club, 0.3)), fc(P.club), 0);
    });
    if (pose.s > 0.15) {
      rGlow(g, pose.armA.hand.x + dirv(pose.wang)[0] * 22, pose.armA.hand.y + dirv(pose.wang)[1] * 22, 10, '#ffb23a', 0.35 * pose.s);
      drawBipedTrail(g, pose.cfg, pose, o, '#ffb23a');
    }
  }

  /* ── 해골 병사 / 해골 대장 (아담한 SD 치비 비율: 약 2.1등신) ── */
  const SKEL_B = { leg1: 11.5, leg2: 10.5, footDrop: 3.0, torsoLen: 21, torsoW: 9.6, arm1: 11.5, arm2: 10.5, hand: 2.9, headR: 20.0 };
  const SKEL_CAP_B = { leg1: 12.5, leg2: 11.5, footDrop: 3.5, torsoLen: 22.5, torsoW: 13.0, arm1: 12.5, arm2: 11.5, hand: 3.5, headR: 21.0 };
  function skelCfg(cap) {
    const BB = cap ? SKEL_CAP_B : SKEL_B;
    return {
      B: BB, wlen: cap ? 40 : 25, TK: (BB.leg1 + BB.leg2 + BB.footDrop + BB.torsoLen) / (cap ? 64.6 : 56),
      idle: cap ? [15, -50] : [14, -46], wind: cap ? [-28, -62] : [-22, -60], strike: cap ? [17, -45] : [15, -46],
      cwind: cap ? [-29, -64] : [-23, -62], cstrike: cap ? [18, -43] : [16, -44],
      ai: cap ? 2.25 : 2.10, aw: cap ? 3.72 : 3.60, as: cap ? 0.82 : 0.90, caw: cap ? 3.80 : 3.68, cas: cap ? 0.76 : 0.84,
      offIdle: cap ? [12, -46] : [-4, -42], offWind: cap ? [-2, -84] : [-8, -58], offStrike: cap ? [16, -42] : [2, -44], offSwing: cap ? 0 : 4,
      twoHand: !!cap, gripOff: cap ? 8 : 0,
      lean: cap ? 0.10 : 0.08, walkLean: cap ? 0.14 : 0.12, leanW: cap ? 0.20 : 0.15, leanS: cap ? 0.30 : 0.22, headTilt: 0.02, headW: -0.05, headS: 0.08,
      walkAmp: cap ? 0.50 : 0.58, kneeAmp: cap ? 0.85 : 0.80, stanceF: 0.10, stanceB: 0.16,
      legFW: 0.24, legFS: 0.28, legBW: 0.20, legBS: 0.34, crouchW: 0.10, crouchS: 0.18,
      lungeW: 2, lungeS: cap ? 8 : 6, cape: !!cap, capeLen: 46, capeSweep: 0.15, cap: !!cap
    };
  }
  const SKEL_CFG = skelCfg(false), SKEL_CAP_CFG = skelCfg(true);
  function drawSkeletonBody(g, pose, o, cap) {
    const P = {
      bone: '#e8e4d6', boneD: '#a8a390', dark: '#221e2c', cloth: cap ? '#2a2a44' : '#4a3a48', patch: cap ? '#3a3a5a' : '#5a4a58',
      steel: cap ? '#7a8aa8' : '#8a94a8', steelD: '#3a4458', wood: '#6a4a30', eye: cap ? '#8ff7ff' : '#cfe8ff', eyeD: '#2a2a3a',
      cape: '#1a2440', capeD: '#0e1428', plume: '#8fd0ff', trim: cap ? '#8ff7ff' : '#9aa4b8', red: '#7a1f22'
    };
    const B = pose.B, t = pose.t, seed = pose.seed;
    if (cap) drawEnemyCape(g, pose, P.cape, P.capeD, 2.9, P.trim);
    // 뒷팔
    drawBoneArm(g, pose.armB, P.boneD, P.bone, 2.6, 2.2, true);
    if (!cap) drawRoundShield(g, pose.armB.hand.x, pose.armB.hand.y, P.wood, P.steelD, 8.4);
    // 다리(뼈다리)
    drawBoneLeg(g, pose.legB, P.boneD, P.boneD, 2.8, 2.4, P.steelD, true, cap);
    drawBoneLeg(g, pose.legF, P.bone, P.boneD, 3.0, 2.5, P.steelD, false, cap);
    // 골반
    rEllGrad(g, pose.pelvis.x, pose.pelvis.y + 1, 6.2, 3.8, 0, fc(P.bone), fc(P.boneD), 2.4);
    // 몸통(해진 튜닉 + 갈비뼈 + 척추)
    rLimb(g, pose.pelvis.x, pose.pelvis.y, pose.neck.x, pose.neck.y, 4.8, 6.6, P.cloth, 2.6, true);
    const dx = pose.neck.x - pose.pelvis.x, dy = pose.neck.y - pose.pelvis.y;
    for (let i = 1; i <= 3; i++) {
      const f = 0.24 + i * 0.17;
      const rx = pose.pelvis.x + dx * f, ry = pose.pelvis.y + dy * f;
      g.strokeStyle = OL; g.lineWidth = 4.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(rx + 1, ry); g.quadraticCurveTo(rx + 8, ry - 1.5, rx + 4.5, ry - 5.5); g.stroke();
      g.strokeStyle = fc(P.bone); g.lineWidth = 2.4; g.beginPath(); g.moveTo(rx + 1, ry); g.quadraticCurveTo(rx + 8, ry - 1.5, rx + 4.5, ry - 5.5); g.stroke();
    }
    rLine(g, pose.pelvis.x + 1, pose.pelvis.y - 2, pose.neck.x + 1, pose.neck.y + 2, fc(P.bone), 2.6);
    // 어깨(대장은 어깨갑옷)
    if (cap) {
      rEllGrad(g, pose.shB.x - 0.8, pose.shB.y - 0.6, 6.6, 5.4, -0.15, fc(lt(P.steel, 0.2)), fc(P.steelD), 2.8);
      rEllGrad(g, pose.shF.x + 0.6, pose.shF.y - 0.5, 7.4, 5.8, 0.12, fc(lt(P.steel, 0.28)), fc(P.steel), 2.8);
      rLine(g, pose.shF.x - 4, pose.shF.y - 3.4, pose.shF.x + 4.4, pose.shF.y - 3.4, rgba(P.trim, 0.95), 1.6);
      rPoly(g, [[pose.shF.x - 4.6, pose.shF.y - 3], [pose.shF.x - 7.4, pose.shF.y - 8.6], [pose.shF.x - 1.6, pose.shF.y - 4.4]], fc(P.steelD), 2.2);
      rPoly(g, [[pose.shB.x - 2, pose.shB.y - 3.4], [pose.shB.x - 4.4, pose.shB.y - 8.8], [pose.shB.x + 0.8, pose.shB.y - 4.6]], fc(P.steelD), 2.2);
    } else {
      rCirc(g, pose.shB.x, pose.shB.y, 3.2, fc(P.boneD), 2.2);
      rCirc(g, pose.shF.x, pose.shF.y, 3.6, fc(P.bone), 2.2);
    }

    // ── 해골 머리 ──
    g.save(); g.translate(pose.headC.x, pose.headC.y); g.rotate(pose.headRot);
    const r = pose.headR;
    // 턱
    rPoly(g, [[0, r * 0.42], [r * 0.92, r * 0.3], [r * 0.78, r * 0.86], [0, r * 0.9]], fc(P.boneD), 2.4);
    rLine(g, r * 0.16, r * 0.6, r * 0.16, r * 0.86, OL, 1.4);
    rLine(g, r * 0.4, r * 0.56, r * 0.4, r * 0.86, OL, 1.4);
    rLine(g, r * 0.64, r * 0.52, r * 0.64, r * 0.82, OL, 1.4);
    // 두개골
    rEllGrad(g, 0, -r * 0.1, r * 0.98, r * 0.94, 0, fc(lt(P.bone, 0.12)), fc(P.boneD), 2.8);
    // 광대뼈 라인
    rLine(g, -r * 0.4, r * 0.24, r * 0.86, r * 0.12, rgba(OL, 0.5), 1.6);
    // 눈구멍(발광)
    g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, r * 0.4, -r * 0.12, r * (cap ? 1.0 : 0.7), P.eye, cap ? 0.45 : 0.28); g.restore();
    rEll(g, r * 0.36, -r * 0.14, r * 0.25, r * 0.26, 0.1, fc(P.eyeD), 1.8);
    rEll(g, r * 0.4, -r * 0.12, r * 0.13, r * 0.14, 0, fc(P.eye), 0);
    rEll(g, r * 0.82, -r * 0.08, r * 0.13, r * 0.2, 0, fc(P.eyeD), 1.5);
    rEll(g, r * 0.83, -r * 0.08, r * 0.07, r * 0.11, 0, fc(P.eye), 0);
    // 콧구멍
    rPoly(g, [[r * 0.5, r * 0.18], [r * 0.68, r * 0.18], [r * 0.58, r * 0.38]], fc(P.dark), 1.2);
    // 이빨 홈
    rLine(g, r * 0.08, r * 0.38, r * 0.86, r * 0.3, OL, 1.5);
    // 두개골 균열
    rLine(g, -r * 0.5, -r * 0.6, -r * 0.28, -r * 0.3, rgba(OL, 0.6), 1.4);
    rLine(g, -r * 0.28, -r * 0.3, -r * 0.42, -r * 0.02, rgba(OL, 0.5), 1.2);
    if (cap) {
      // 대장 투구(뿔 달린 철모 + 깃털)
      g.beginPath();
      g.arc(0, -r * 0.08, r * 1.1, Math.PI * 0.94, Math.PI * 2.04, false);
      g.quadraticCurveTo(r * 0.66, -r * 0.74, r * 0.8, -r * 0.2);
      g.quadraticCurveTo(r * 0.2, -r * 0.52, -r * 0.64, -r * 0.16);
      g.quadraticCurveTo(-r * 0.94, -r * 0.08, -r * 1.08, r * 0.14);
      g.closePath();
      let gr = null;
      try { gr = g.createLinearGradient(-r * 0.4, -r * 1.1, r * 0.5, r * 0.2); gr.addColorStop(0, fc(lt(P.steel, 0.32))); gr.addColorStop(0.55, fc(P.steel)); gr.addColorStop(1, fc(P.steelD)); } catch (e) { gr = fc(P.steel); }
      g.fillStyle = gr; g.fill(); strokeOL(g, 2.7);
      rCap(g, r * 0.6, -r * 0.16, r * 0.68, r * 0.42, 1.9, 1.5, fc(P.steel), 2.0);
      rLine(g, -r * 0.86, -r * 0.56, r * 0.62, -r * 0.66, rgba(P.trim, 0.95), 1.6);
      // 뿔
      rPoly(g, [[-r * 0.36, -r * 0.88], [-r * 1.36, -r * 1.34], [-r * 1.02, -r * 1.7], [-r * 0.1, -r * 1.02]], fc(P.steelD), 2.3);
      rPoly(g, [[r * 0.2, -r * 0.98], [r * 0.74, -r * 1.56], [r * 1.14, -r * 1.26], [r * 0.66, -r * 0.84]], fc(dk(P.steel, 0.12)), 2.3);
      // 깃털
      const wave = Math.sin(t * 3.2 + seed) * 2.2 + (pose.walking ? 2.6 : 0);
      for (let i = 0; i < 3; i++) rLimb(g, r * (0.2 - i * 0.26), -r * (1.02 + i * 0.02), -r * (0.78 + i * 0.46) - wave * 0.3, -r * (1.34 + i * 0.14) - wave * 0.25, 2.5, 1.2, i === 1 ? fc(lt(P.plume, 0.3)) : fc(P.plume), 2.1, true);
    }
    g.restore();
    // 앞팔(대장은 양손 그립)
    drawBoneArm(g, pose.armA, P.bone, P.boneD, 2.9, 2.3, false);
    // 무기
    const kind = cap ? 'great' : 'sword';
    drawBlade(g, { style: kind, id: 'enemy' }, pose.armA.hand.x, pose.armA.hand.y, pose.wang, pose.cfg.wlen, cap ? '#8f9ab8' : '#b8b0a0', P.trim, { kind, glow: pose.s });
    if (pose.s > 0.12) {
      if (cap) rGlow(g, pose.tip.x, pose.tip.y, 12, P.trim, 0.4 * pose.s);
      drawBipedTrail(g, pose.cfg, pose, o, cap ? P.trim : '#dfe8f8');
    }
  }

  /* ── 용암 군주(보스) ── */
  const LAVA_CFG = (() => {
    const BB = { leg1: 13.5, leg2: 12.5, footDrop: 4.6, torsoLen: 25, torsoW: 19.0, arm1: 14.5, arm2: 13.5, hand: 5.4, headR: 23.0 };
    return {
    B: BB,
    wlen: 52, TK: (BB.leg1 + BB.leg2 + BB.footDrop + BB.torsoLen) / 82,
    idle: [22, -66], wind: [-33, -82], strike: [26, -62],
    cwind: [-34, -84], cstrike: [28, -58],
    ai: 2.15, aw: 3.75, as: 0.80, caw: 3.82, cas: 0.74,
    twoHand: true, gripOff: 12,
    lean: 0.16, walkLean: 0.20, leanW: 0.22, leanS: 0.30, headTilt: 0.02, headW: -0.06, headS: 0.10,
    walkAmp: 0.45, kneeAmp: 0.80, stanceF: 0.12, stanceB: 0.18,
    legFW: 0.24, legFS: 0.28, legBW: 0.20, legBS: 0.36, crouchW: 0.10, crouchS: 0.20,
    lungeW: 4, lungeS: 10, cape: true, capeLen: 58, capeSweep: 0.2
    };
  })();
  function drawEnemyCape(g, pose, colTop, colBot, lw, trim) {
    const pts = pose.cape;
    if (!pts || pts.length < 2) return;
    const n = pts.length - 1;
    const topW = 4.5, botW = 10;
    const outer = [], inner = [];
    for (let i = 0; i <= n; i++) {
      const p = pts[i];
      const q = pts[Math.min(n, i + 1)], q0 = pts[Math.max(0, i - 1)];
      const tx = q.x - q0.x, ty = q.y - q0.y, tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl, ny = tx / tl;
      const wdt = lerp(topW, botW, i / n);
      outer.push([p.x + nx * wdt, p.y + ny * wdt]);
      inner.push([p.x - nx * wdt, p.y - ny * wdt]);
    }
    g.beginPath();
    g.moveTo(inner[0][0], inner[0][1]);
    for (let i = 1; i <= n; i++) g.lineTo(inner[i][0], inner[i][1]);
    const bl = inner[n], ol = outer[n];
    // 해진 자락(톱니)
    g.lineTo((bl[0] * 0.7 + ol[0] * 0.3), (bl[1] * 0.7 + ol[1] * 0.3) + 5);
    g.lineTo((bl[0] + ol[0]) / 2 - 1, (bl[1] + ol[1]) / 2 - 3);
    g.lineTo((bl[0] * 0.3 + ol[0] * 0.7), (bl[1] * 0.3 + ol[1] * 0.7) + 5);
    g.lineTo(ol[0], ol[1]);
    for (let i = n; i >= 1; i--) g.lineTo(outer[i - 1][0], outer[i - 1][1]);
    g.closePath();
    let gr = null;
    try { gr = g.createLinearGradient(pts[0].x, pts[0].y, pts[n].x, pts[n].y); gr.addColorStop(0, fc(lt(colTop, 0.14))); gr.addColorStop(0.6, fc(colTop)); gr.addColorStop(1, fc(colBot)); } catch (e) { gr = fc(colTop); }
    g.fillStyle = gr; g.fill(); strokeOL(g, lw);
    if (trim) {
      g.strokeStyle = rgba(trim, 0.75); g.lineWidth = 1.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(inner[1][0], inner[1][1]); g.quadraticCurveTo(inner[2][0], inner[2][1], inner[n][0], inner[n][1] - 2); g.stroke();
    }
  }
  function drawLavaBody(g, pose, o) {
    const P = {
      armor: '#2e1c28', armorL: '#4a2c38', armorD: '#180c14', trim: '#5a2a30', lava: '#ff7a2a', lavaHot: '#ffd35a',
      cape: '#5a1420', capeD: '#260810', horn: '#3a2a30', hornD: '#1e1418', bone: '#d8c8b8', eye: '#ffe27a'
    };
    const B = pose.B, t = pose.t, seed = pose.seed;
    const pulse = 0.62 + 0.38 * Math.sin(t * 5.2 + seed);
    drawEnemyCape(g, pose, P.cape, P.capeD, 3.0);
    // 자락 불씨 테두리
    if (pose.cape.length > 2) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const lp = pose.cape[pose.cape.length - 1];
      rGlow(g, lp.x - 4, lp.y, 22, P.lava, 0.28 * pulse);
      g.restore();
    }
    // 뒷팔(양손 그립)
    drawSimpleArm(g, pose.armB, P.armorD, P.armorD, 5.6, 4.8, pose.shB, true, 4.6, 4.4);
    // 다리(중갑 + 용암 균열)
    drawLavaLeg(g, pose.legB, P, true, pulse, B);
    drawLavaLeg(g, pose.legF, P, false, pulse, B);
    // 몸통(거대 흉갑)
    rLimb(g, pose.pelvis.x, pose.pelvis.y, pose.neck.x, pose.neck.y, B.torsoW * 0.76, B.torsoW, P.armor, 3.0, true);
    // 흉갑 판 + 용암 균열
    rEllGrad(g, pose.pelvis.x + 4, pose.pelvis.y - 18, 11, 13, 0.1, fc(P.armorL), fc(P.armorD), 2.4);
    g.save(); g.globalCompositeOperation = 'lighter';
    rGlow(g, pose.pelvis.x + 6, pose.pelvis.y - 22, 16 + 4 * pulse, P.lava, 0.35 * pulse);
    g.restore();
    g.strokeStyle = rgba(P.lava, 0.55 + 0.4 * pulse); g.lineWidth = 2.0; g.lineCap = 'round';
    g.beginPath(); g.moveTo(pose.pelvis.x - 3, pose.pelvis.y - 30); g.lineTo(pose.pelvis.x + 3, pose.pelvis.y - 24); g.lineTo(pose.pelvis.x - 1, pose.pelvis.y - 19); g.lineTo(pose.pelvis.x + 5, pose.pelvis.y - 13); g.stroke();
    g.beginPath(); g.moveTo(pose.neck.x + 3, pose.neck.y + 12); g.lineTo(pose.neck.x - 1, pose.neck.y + 18); g.lineTo(pose.neck.x + 2, pose.neck.y + 24); g.stroke();
    // 허리띠(해골 버클)
    rCap(g, pose.pelvis.x - 13, pose.pelvis.y + 1, pose.pelvis.x + 13, pose.pelvis.y + 1, 3.0, 3.0, fc(P.armorD), 2.6);
    rEllGrad(g, pose.pelvis.x + 9, pose.pelvis.y + 1, 3.8, 3.4, 0, fc(P.bone), fc(dk(P.bone, 0.3)), 2.0);
    // 거대 어깨 갑옷 + 가시
    rEllGrad(g, pose.shB.x - 2, pose.shB.y - 1, 9.5, 7.6, -0.15, fc(P.armorL), fc(P.armorD), 3.0);
    rEllGrad(g, pose.shF.x + 1, pose.shF.y - 1, 10.5, 8.2, 0.12, fc(lt(P.armorL, 0.12)), fc(P.armor), 3.0);
    rPoly(g, [[pose.shF.x - 6, pose.shF.y - 5], [pose.shF.x - 10, pose.shF.y - 15], [pose.shF.x - 1, pose.shF.y - 7]], fc(P.armorD), 2.4);
    rPoly(g, [[pose.shF.x + 2, pose.shF.y - 6], [pose.shF.x + 5, pose.shF.y - 15], [pose.shF.x + 8, pose.shF.y - 5]], fc(P.armorD), 2.4);
    rLine(g, pose.shF.x - 6, pose.shF.y - 2.5, pose.shF.x + 7, pose.shF.y - 3.5, rgba(P.lava, 0.75 + 0.2 * pulse), 2.0);

    // ── 머리 ──
    g.save(); g.translate(pose.headC.x, pose.headC.y); g.rotate(pose.headRot);
    const r = pose.headR;
    // 둥근 황소뿔 2쌍(SD 큰 머리에 맞게 콤팩트하게)
    rPoly(g, [[-r * 0.58, -r * 0.72], [-r * 1.34, -r * 1.02], [-r * 1.52, -r * 1.62], [-r * 1.18, -r * 1.72], [-r * 0.92, -r * 1.34], [-r * 0.08, -r * 1.0]], fc(P.hornD), 2.6);
    rPoly(g, [[r * 0.16, -r * 1.0], [r * 0.76, -r * 1.44], [r * 1.56, -r * 1.56], [r * 1.38, -r * 1.14], [r * 0.98, -r * 0.98], [r * 0.66, -r * 0.8]], fc(P.horn), 2.6);
    rLine(g, r * 0.5, -r * 1.12, r * 0.98, -r * 1.42, rgba(P.lava, 0.8), 1.7);
    rLine(g, -r * 0.74, -r * 1.02, -r * 1.18, -r * 1.36, rgba(P.lava, 0.65), 1.6);
    // 작은 뿔
    rPoly(g, [[-r * 0.9, -r * 0.2], [-r * 1.5, -r * 0.5], [-r * 1.1, r * 0.18]], fc(P.hornD), 2.2);
    // 머리(흑요석 얼굴)
    rEllGrad(g, 0, 0, r * 1.0, r * 0.98, 0, fc(P.armorL), fc(P.armorD), 2.9);
    // 이마 장식 + 균열
    rPoly(g, [[-r * 0.32, -r * 0.62], [0, -r * 0.96], [r * 0.32, -r * 0.62], [0, -r * 0.5]], fc(P.trim), 2.0);
    rLine(g, r * 0.1, -r * 0.5, r * 0.34, -r * 0.12, rgba(P.lava, 0.85), 1.6);
    // 눈(불타는 노란 눈)
    g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, r * 0.45, -r * 0.1, r * 1.0, P.lava, 0.45); g.restore();
    rPoly(g, [[r * 0.12, -r * 0.24], [r * 0.66, -r * 0.12], [r * 0.24, r * 0.02]], fc(P.eye), 1.6);
    rPoly(g, [[r * 0.74, -r * 0.14], [r * 1.0, -r * 0.12], [r * 0.8, r * 0.02]], fc(P.eye), 1.4);
    // 아가리(용암 이빨)
    g.beginPath(); g.moveTo(-r * 0.02, r * 0.42); g.quadraticCurveTo(r * 0.44, r * 0.66, r * 0.92, r * 0.32);
    g.quadraticCurveTo(r * 0.5, r * 0.86, -r * 0.02, r * 0.42); g.closePath();
    g.fillStyle = fc('#1a0a08'); g.fill(); strokeOL(g, 2.0);
    g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, r * 0.45, r * 0.5, 8, P.lavaHot, 0.5 * pulse); g.restore();
    for (let i = 0; i < 4; i++) {
      const tx = r * (0.14 + i * 0.2);
      rPoly(g, [[tx, r * 0.46], [tx + r * 0.1, r * 0.46], [tx + r * 0.05, r * 0.6]], fc(P.lavaHot), 1.0);
    }
    g.restore();

    // 앞팔(거대 중갑)
    drawSimpleArm(g, pose.armA, P.armorL, P.armor, 6.2, 5.2, pose.shF, false, 4.8, 2.9);
    // 대검(흑요석 + 용암 심)
    const wc = P.lava, wc2 = P.lavaHot;
    withWeapon(g, pose.armA.hand.x, pose.armA.hand.y, pose.wang, (g) => {
      rCap(g, 0, -13, 0, 8, 3.0, 3.2, fc(P.armorD), 2.8);
      rCirc(g, 0, -13.5, 3.6, fc(P.trim), 2.4);
      rCap(g, -8.5, 9, 8.5, 9, 2.8, 2.8, fc(P.trim), 2.6);
      let gr = null;
      try { gr = g.createLinearGradient(-6, 10, 6, 10); gr.addColorStop(0, fc(P.armorL)); gr.addColorStop(0.5, fc(P.armor)); gr.addColorStop(1, fc(P.armorD)); } catch (e) { gr = fc(P.armor); }
      rPoly(g, [[-5.8, 11], [5.8, 11], [6.2, 40], [0, 53], [-6.2, 40]], gr, 2.8);
      g.save(); g.globalCompositeOperation = 'lighter';
      const gl = 0.5 + 0.5 * pulse;
      g.globalAlpha *= 0.85;
      let cg = null;
      try { cg = g.createLinearGradient(0, 14, 0, 48); cg.addColorStop(0, rgba('#ffd35a', 0.55)); cg.addColorStop(0.5, rgba('#ff7a2a', 0.95)); cg.addColorStop(1, rgba('#ffe27a', 0.6)); } catch (e) { cg = wc; }
      g.fillStyle = cg;
      g.beginPath(); g.moveTo(0, 15); g.lineTo(2.4, 24); g.lineTo(0.8, 32); g.lineTo(2.2, 41); g.lineTo(0, 49); g.lineTo(-2.2, 41); g.lineTo(-0.8, 32); g.lineTo(-2.4, 24); g.closePath(); g.fill();
      rGlow(g, 0, 34, 13 + 4 * gl, wc, 0.5 * gl);
      rGlow(g, 0, 50, 10, wc2, 0.55 * pose.s);
      g.restore();
      rLine(g, -3.4, 14, -4.0, 38, rgba(P.lava, 0.7), 1.2);
      rLine(g, 3.4, 14, 4.0, 38, rgba(P.lava, 0.55), 1.2);
    });
    if (pose.s > 0.1) drawBipedTrail(g, pose.cfg, pose, o, wc);
    // 불티(상승)
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const ph = (t * 0.55 + i * 0.19) % 1;
      const ex = -18 + i * 7 + Math.sin(t * 2.2 + i * 1.7) * 5;
      const ey = -10 - ph * 70;
      const al = (1 - ph) * 0.8;
      g.fillStyle = rgba(i % 2 ? '#ffd35a' : '#ff7a2a', al);
      g.beginPath(); g.arc(ex, ey, 1.3 + (i % 3) * 0.5, 0, TAU); g.fill();
    }
    g.restore();
  }

  /* ── 적 공통 팔다리 헬퍼 ── */
  function drawSimpleArm(g, arm, colU, colL, rU, rL, sh, isOff, rHand, padR) {
    const dkU = isOff ? 0.14 : 0;
    rLimb(g, arm.sh.x, arm.sh.y, arm.el.x, arm.el.y, rU, rU * 0.88, dk(colU, dkU), 2.5, !isOff);
    rLimb(g, arm.el.x, arm.el.y, arm.hand.x, arm.hand.y, rU * 0.88, rL, dk(colL, dkU), 2.4, !isOff);
    if (padR) rCirc(g, arm.hand.x, arm.hand.y, rHand || rL, fc(dk(colL, dkU + 0.06)), 2.4);
  }
  function drawEnemyLeg(g, leg, colU, colL, boot, rU, rL, rF, rHand, lw, isBack) {
    const dkA = isBack ? 0.18 : 0;
    rLimb(g, leg.hip.x, leg.hip.y, leg.knee.x, leg.knee.y, rU, rL, dk(colU, dkA), 2.5, !isBack);
    rLimb(g, leg.knee.x, leg.knee.y, leg.ankle.x, leg.ankle.y, rL, rL * 0.8, dk(colL, dkA), 2.4, !isBack);
    const fs = (leg.ankle.y < 0 ? 1 : 1);
    const hh = rot2(-1.8, 0.9, leg.foot), tt = rot2(7.2, 1.3, leg.foot);
    rLimb(g, leg.ankle.x + hh[0], leg.ankle.y + hh[1], leg.ankle.x + tt[0], leg.ankle.y + tt[1], rF, rF * 1.04, dk(boot, dkA), 2.4, !isBack);
  }
  function drawBoneArm(g, arm, colU, colL, rU, rL, isOff) {
    const dkA = isOff ? 0.16 : 0;
    rLimb(g, arm.sh.x, arm.sh.y, arm.el.x, arm.el.y, rU, rU * 0.85, dk(colU, dkA), 2.4, !isOff);
    rLimb(g, arm.el.x, arm.el.y, arm.hand.x, arm.hand.y, rU * 0.85, rL, dk(colL, dkA), 2.3, !isOff);
    rCirc(g, arm.el.x, arm.el.y, rU * 0.95, fc(dk(colL, dkA + 0.08)), 1.8);
    rCirc(g, arm.hand.x, arm.hand.y, rL * 1.05, fc(dk(colL, dkA + 0.05)), 2.0);
  }
  function drawBoneLeg(g, leg, colU, colL, rU, rL, boot, isBack, cap) {
    const dkA = isBack ? 0.16 : 0;
    rLimb(g, leg.hip.x, leg.hip.y, leg.knee.x, leg.knee.y, rU, rU * 0.85, dk(colU, dkA), 2.4, !isBack);
    rLimb(g, leg.knee.x, leg.knee.y, leg.ankle.x, leg.ankle.y, rU * 0.85, rL, dk(colL, dkA), 2.3, !isBack);
    rCirc(g, leg.knee.x, leg.knee.y, rU * (cap ? 1.15 : 0.95), fc(dk(colU, dkA + 0.05)), 1.8);
    // 뼈 발
    const hh = rot2(-1.8, 0.8, leg.foot), tt = rot2(6.6, 1.2, leg.foot);
    rLimb(g, leg.ankle.x + hh[0], leg.ankle.y + hh[1], leg.ankle.x + tt[0], leg.ankle.y + tt[1], 2.1, 1.9, dk(colL, dkA), 2.2, !isBack);
    if (cap) rCap(g, leg.ankle.x, leg.ankle.y, leg.ankle.x + 2, leg.ankle.y - 2, 3.0, 2.8, dk(boot, dkA), 2.2);
  }
  function drawRoundShield(g, hx, hy, wood, rim, R) {
    rEllGrad(g, hx - 3, hy - 1, R, R * 1.1, 0, fc(lt(wood, 0.2)), fc(dk(wood, 0.3)), 2.6);
    g.strokeStyle = fc(rim); g.lineWidth = 2.0; g.beginPath(); g.ellipse(hx - 3, hy - 1, R * 0.8, R * 0.88, 0, 0, TAU); g.stroke();
    rCirc(g, hx - 3, hy - 1, 2.2, fc(rim), 1.6);
    rLine(g, hx - 3, hy - 1 - R * 0.75, hx - 3, hy - 1 + R * 0.75, rgba(OL, 0.35), 1.4);
    rLine(g, hx - 3 - R * 0.66, hy - 1, hx - 3 + R * 0.66, hy - 1, rgba(OL, 0.35), 1.4);
  }
  function drawLavaLeg(g, leg, P, isBack, pulse, B) {
    const dkA = isBack ? 0.18 : 0;
    rLimb(g, leg.hip.x, leg.hip.y, leg.knee.x, leg.knee.y, 7.4, 6.4, fc(dk(P.armor, dkA)), 2.9, !isBack);
    rLimb(g, leg.knee.x, leg.knee.y, leg.ankle.x, leg.ankle.y, 6.4, 5.2, fc(dk(P.armorL, dkA)), 2.8, !isBack);
    // 무릎 가시
    rPoly(g, [[leg.knee.x + 3, leg.knee.y - 3], [leg.knee.x + 10, leg.knee.y - 1], [leg.knee.x + 4, leg.knee.y + 3]], fc(P.armorD), 2.2);
    // 용암 균열
    const lx = leg.knee.x - 1, ly = leg.knee.y;
    rLine(g, lx - 1, ly + 3, lx + 1, ly + 8, rgba(P.lava, 0.55 + 0.35 * pulse), 1.8, 'round');
    rLine(g, leg.hip.x + 1, leg.hip.y - 5, leg.hip.x - 1, leg.hip.y + 1, rgba(P.lava, 0.45 + 0.3 * pulse), 1.6);
    // 발(중갑 부츠)
    const hh = rot2(-3.2, 1.6, leg.foot), tt = rot2(9.6, 2.0, leg.foot);
    rLimb(g, leg.ankle.x + hh[0], leg.ankle.y + hh[1], leg.ankle.x + tt[0], leg.ankle.y + tt[1], 4.4, 4.8, fc(dk(P.armorD, dkA)), 2.8, !isBack);
    rLine(g, leg.ankle.x + hh[0] * 0.4, leg.ankle.y + hh[1] * 0.4 - 2.4, leg.ankle.x + tt[0] * 0.75, leg.ankle.y + tt[1] * 0.75 - 2.4, rgba(P.lava, 0.6 + 0.3 * pulse), 1.4);
  }

  /* ── 임프(날개 달린 악마 — 원거리 화염구) ── */
  function drawImp(g, o) {
    const t = o.t || 0, seed = o.seed || 0;
    const atkRaw = o.atkP == null ? null : clamp(o.atkP, 0, 1);
    const castRaw = o.castP == null ? null : clamp(o.castP, 0, 1);
    const isCast = castRaw != null, isAtk = atkRaw != null && !isCast, acting = isCast || isAtk;
    const p = isCast ? castRaw : isAtk ? atkRaw : 0;
    const w = acting ? kf(p, [[0, 0], [0.26, 1], [0.38, 0], [1, 0]]) : 0;
    const s = acting ? kf(p, [[0.26, 0], [0.44, 1], [0.62, 0.75], [0.9, 0.05], [1, 0]]) : 0;
    const hover = -5 + Math.sin(t * 4.2 + seed) * 2.2 - 2.0 * s;
    g.save(); g.translate(0, hover);
    const flap = Math.sin(t * (acting ? 20 : 15) + seed) * (0.30 + 0.08 * s);
    const P = { body: '#c84a4a', bodyD: '#7a2a3a', belly: '#e8865a', horn: '#f0d8a0', wing: '#5a2a4a', wingBone: '#2a1a24', eye: '#ffe14a', fire: '#ff9a3a', fireHot: '#ffe27a', claw: '#2a1a22' };
    // 뒤쪽 날개
    drawImpWing(g, -5, -44, 1.0 + flap, P, true);
    // 다리(매달린 짧은 다리)
    for (let i = 0; i < 2; i++) {
      const sw = Math.sin(t * 4.4 + seed + i * Math.PI) * 0.22 + (acting ? -0.3 * s : 0);
      const hx = -3.5 + i * 6.4, hy = -27.5;
      const kx = hx + Math.sin(sw) * 5.2, ky = hy + Math.cos(sw) * 5.5;
      const ax = kx + Math.sin(sw - 0.5) * 5.0, ay = ky + Math.cos(sw - 0.5) * 5.0;
      rLimb(g, hx, hy, kx, ky, 3.1, 2.7, fc(i ? P.bodyD : P.body), 2.5, i === 1);
      rLimb(g, kx, ky, ax, ay, 2.7, 2.3, fc(i ? dk(P.bodyD, 0.1) : dk(P.body, 0.1)), 2.4, i === 1);
      rPoly(g, [[ax - 1.8, ay + 1], [ax - 4.8, ay + 4.4], [ax + 0.6, ay + 3.4]], fc(P.claw), 1.8);
      rPoly(g, [[ax + 0.4, ay + 1.4], [ax + 3.8, ay + 4.6], [ax + 2.8, ay + 1.2]], fc(P.claw), 1.8);
    }
    // 꼬리
    const tsw = Math.sin(t * 3.2 + seed) * 3;
    rLimb(g, -6, -33, -15, -28 + tsw * 0.4, 2.7, 2.1, fc(P.bodyD), 2.4, true);
    rLimb(g, -15, -28 + tsw * 0.4, -22, -33 + tsw, 2.1, 1.4, fc(P.bodyD), 2.3, true);
    rPoly(g, [[-22, -33 + tsw], [-27, -39 + tsw], [-24, -30 + tsw]], fc(P.bodyD), 2.2);
    // 몸통
    rEllGrad(g, 0, -38, 12.2, 10.6, 0.05, fc(lt(P.body, 0.18)), fc(P.bodyD), 2.9);
    rEll(g, 5, -35.5, 6.4, 7.4, 0.15, fc(P.belly), 0);
    // 뒷팔
    const bsh = { x: -5.5, y: -43 }, bha = { x: -13 - 2.5 * w + 9 * s, y: -36 - 4 * w - 3 * s };
    rLimb(g, bsh.x, bsh.y, (bsh.x + bha.x) / 2 - 2, (bsh.y + bha.y) / 2, 2.8, 2.4, fc(P.bodyD), 2.3, true);
    rLimb(g, (bsh.x + bha.x) / 2 - 2, (bsh.y + bha.y) / 2, bha.x, bha.y, 2.4, 2.1, fc(P.bodyD), 2.3, true);
    rCirc(g, bha.x, bha.y, 2.6, fc(dk(P.bodyD, 0.1)), 2.1);
    // 머리
    g.save(); g.translate(2, -62); g.rotate(-0.06 + 0.10 * w + 0.12 * s);
    const r = 15.4;
    // 뿔 2개
    g.beginPath(); g.moveTo(-r * 0.5, -r * 0.7); g.quadraticCurveTo(-r * 1.2, -r * 1.2, -r * 0.86, -r * 1.75); g.quadraticCurveTo(-r * 0.5, -r * 1.25, -r * 0.04, -r * 0.92); g.closePath(); g.fillStyle = fc(P.horn); g.fill(); strokeOL(g, 2.2);
    g.beginPath(); g.moveTo(r * 0.16, -r * 0.94); g.quadraticCurveTo(r * 0.62, -r * 1.36, r * 0.44, -r * 1.8); g.quadraticCurveTo(r * 0.8, -r * 1.24, r * 0.5, -r * 0.8); g.closePath(); g.fillStyle = fc(P.horn); g.fill(); strokeOL(g, 2.2);
    // 뾰족귀
    rPoly(g, [[-r * 0.72, -r * 0.12], [-r * 1.72, -r * 0.36], [-r * 0.86, r * 0.3]], fc(P.body), 2.3);
    rPoly(g, [[-r * 0.8, -r * 0.06], [-r * 1.36, -r * 0.24], [-r * 0.86, r * 0.1]], fc('#e8a0a0'), 0);
    // 얼굴
    rEllGrad(g, 0, 0, r * 1.0, r * 0.96, 0, fc(lt(P.body, 0.16)), fc(P.bodyD), 2.8);
    g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, r * 0.42, -r * 0.06, r * 0.7, P.eye, 0.35); g.restore();
    rEll(g, r * 0.36, -r * 0.08, r * 0.26, r * 0.18, 0.15, fc(P.eye), 1.8);
    rEll(g, r * 0.4, -r * 0.08, r * 0.06, r * 0.16, 0, '#2a1408', 0);
    rEll(g, r * 0.8, -r * 0.04, r * 0.14, r * 0.14, 0, fc(P.eye), 1.5);
    rLine(g, r * 0.06, -r * 0.34, r * 0.64, -r * 0.16, OL, 2.6);
    // 아가리 + 송곳니
    g.beginPath(); g.moveTo(r * 0.08, r * 0.34); g.quadraticCurveTo(r * 0.5, r * 0.62 + r * 0.12 * s, r * 0.92, r * 0.26); g.quadraticCurveTo(r * 0.5, r * 0.46, r * 0.08, r * 0.34); g.closePath();
    g.fillStyle = fc('#2a1014'); g.fill(); strokeOL(g, 1.9);
    rPoly(g, [[r * 0.3, r * 0.36], [r * 0.44, r * 0.36], [r * 0.36, r * 0.56]], fc('#fff6dc'), 1.0);
    rPoly(g, [[r * 0.66, r * 0.32], [r * 0.8, r * 0.3], [r * 0.72, r * 0.5]], fc('#fff6dc'), 1.0);
    g.restore();
    // 앞팔 + 화염구
    const shF = { x: 8, y: -43 };
    const hand = { x: 15 - 27 * w + 24 * s + (acting ? 0 : Math.sin(t * 2.6 + seed) * 1.0), y: -40 - 4 * w + 1 * s };
    const el = { x: (shF.x + hand.x) / 2 + 2.8, y: (shF.y + hand.y) / 2 + 2.8 };
    rLimb(g, shF.x, shF.y, el.x, el.y, 3.1, 2.7, fc(P.body), 2.5, false);
    rLimb(g, el.x, el.y, hand.x, hand.y, 2.7, 2.3, fc(dk(P.body, 0.08)), 2.4, false);
    rCirc(g, hand.x, hand.y, 3.0, fc(dk(P.body, 0.1)), 2.1);
    // 화염구: 손 위에서 타오름, 공격 시 앞으로 발사
    const fx = hand.x + 2 + 14 * s, fy = hand.y - 2 - 1.0 * Math.sin(t * 6 + seed);
    const fr = (4.6 + 1.3 * w + 2.2 * s) * (1 + 0.12 * Math.sin(t * 11 + seed));
    rGlow(g, fx, fy, fr * 3.4, P.fire, 0.5 + 0.25 * w + 0.2 * s);
    rCirc(g, fx, fy, fr, fc(P.fire), 1.8);
    rCirc(g, fx - fr * 0.2, fy - fr * 0.25, fr * 0.5, fc(P.fireHot), 0);
    g.restore();
    // 앞쪽 날개(몸 앞으로 겹쳐 그림)
    g.save(); g.translate(0, hover);
    drawImpWing(g, 2, -45, 0.85 + flap, P, false);
    g.restore();
    if (s > 0.2) { g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, 30, -42, 20, P.fire, 0.4 * s); g.restore(); }
  }
  function drawImpWing(g, bx, by, flap, P, back) {
    const a0 = -2.1 - flap * 1.2;
    const L = back ? 22 : 25;
    const tx = bx + Math.cos(a0) * L, ty = by + Math.sin(a0) * L;
    const mx = bx + Math.cos(a0 + 0.65) * L * 0.85, my = by + Math.sin(a0 + 0.65) * L * 0.85;
    g.beginPath();
    g.moveTo(bx, by); g.lineTo(tx, ty);
    g.quadraticCurveTo(mx + 1.5, my + 5, bx - 1, by + 13);
    g.closePath();
    g.fillStyle = fc(back ? dk(P.wing, 0.2) : P.wing); g.fill(); strokeOL(g, 2.4);
    rLine(g, bx, by, tx, ty, fc(P.wingBone), 1.8);
    rLine(g, bx, by, mx, my, fc(P.wingBone), 1.4);
    rCirc(g, tx, ty, 1.3, fc(P.wingBone), 0);
  }

  /* ── 박쥐 ── */
  function drawBat(g, o) {
    const t = o.t || 0, seed = o.seed || 0;
    const atkRaw = o.atkP == null ? null : clamp(o.atkP, 0, 1);
    const castRaw = o.castP == null ? null : clamp(o.castP, 0, 1);
    const isCast = castRaw != null, isAtk = atkRaw != null && !isCast, acting = isCast || isAtk;
    const p = isCast ? castRaw : isAtk ? atkRaw : 0;
    const w = acting ? kf(p, [[0, 0], [0.2, 1], [0.34, 0], [1, 0]]) : 0;
    const s = acting ? kf(p, [[0.2, 0], [0.4, 1], [0.62, 0.7], [0.9, 0.05], [1, 0]]) : 0;
    const P = { body: '#6a4a9a', bodyD: '#3a2a5a', belly: '#9a7ad0', wing: '#8a6ce0', wingD: '#4a348a', bone: '#2a1a3a', eye: '#ff5a8a', ear: '#c07af0', fang: '#fff6e8' };
    const hover = -6 + Math.sin(t * 5.0 + seed) * 2.4 - 2.5 * s;
    const flap = Math.sin(t * (acting ? 26 : 19) + seed) * (0.42 + 0.1 * s);
    g.save();
    g.translate(-2 * w + 10 * s, hover);
    g.rotate(0.10 * s - 0.06 * w);
    // 뒤쪽 날개(어둡게)
    drawBatWing(g, -2, -38, flap * 0.95, P, true, 23);
    // 작은 발
    for (let i = 0; i < 2; i++) {
      const fx = -2 + i * 5, sw = Math.sin(t * 5 + seed + i) * 0.3;
      rLimb(g, fx, -27, fx + 1.4 + sw * 2, -20, 1.9, 1.5, fc(P.bodyD), 2.0, true);
      rPoly(g, [[fx + 0.4 + sw * 2, -20], [fx + 3.6 + sw * 2, -17.6], [fx + 1.6 + sw * 2, -16.4]], fc('#d8c8e8'), 1.4);
    }
    // 몸통
    rEllGrad(g, 0, -35, 8.8, 9.6, 0.05, fc(lt(P.body, 0.2)), fc(P.bodyD), 2.8);
    rEll(g, 3.2, -32, 4.4, 5.2, 0.1, fc(P.belly), 0);
    // 머리(몸과 이어진 큰 귀)
    g.save(); g.translate(1, -46);
    const r = 10.4;
    // 귀 2개
    rPoly(g, [[-r * 0.62, -r * 0.5], [-r * 0.5, -r * 1.62], [0.06, -r * 0.86]], fc(P.body), 2.4);
    rPoly(g, [[-r * 0.42, -r * 0.62], [-r * 0.42, -r * 1.24], [-r * 0.08, -r * 0.82]], fc(P.ear), 0);
    rPoly(g, [[r * 0.1, -r * 0.86], [r * 0.66, -r * 1.56], [r * 0.82, -r * 0.5]], fc(dk(P.body, 0.1)), 2.4);
    rPoly(g, [[r * 0.28, -r * 0.82], [r * 0.6, -r * 1.2], [r * 0.68, -r * 0.62]], fc(P.ear), 0);
    rEllGrad(g, 0, 0, r * 1.0, r * 0.95, 0, fc(lt(P.body, 0.2)), fc(P.bodyD), 2.8);
    // 눈(발광)
    g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, r * 0.4, -r * 0.04, r * 0.7, P.eye, 0.38); g.restore();
    rEll(g, r * 0.34, -r * 0.06, r * 0.22, r * 0.17, 0.12, fc(P.eye), 1.7);
    rEll(g, r * 0.36, -r * 0.06, r * 0.05, r * 0.14, 0, '#2a0a1a', 0);
    rEll(g, r * 0.8, -r * 0.02, r * 0.12, r * 0.13, 0, fc(P.eye), 1.4);
    // 아가리 + 송곳니(공격 시 크게 벌림)
    const open = r * (0.14 + 0.35 * s + 0.15 * w);
    g.beginPath(); g.moveTo(r * 0.06, r * 0.34); g.quadraticCurveTo(r * 0.46, r * 0.42 + open, r * 0.86, r * 0.2); g.quadraticCurveTo(r * 0.46, r * 0.4, r * 0.06, r * 0.34); g.closePath();
    g.fillStyle = fc('#2a0c1c'); g.fill(); strokeOL(g, 1.8);
    rPoly(g, [[r * 0.26, r * 0.36], [r * 0.38, r * 0.36], [r * 0.32, r * 0.58]], fc(P.fang), 1.0);
    rPoly(g, [[r * 0.56, r * 0.32], [r * 0.68, r * 0.3], [r * 0.62, r * 0.52]], fc(P.fang), 1.0);
    g.restore();
    // 앞쪽 날개
    drawBatWing(g, 0, -39, flap, P, false, 26);
    g.restore();
    if (s > 0.2) { g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, 18, -44, 16, P.eye, 0.28 * s); g.restore(); }
  }
  function drawBatWing(g, bx, by, flap, P, back, span) {
    const a0 = -2.35 - flap * 1.05;
    const L = span;
    const Wx = bx + Math.cos(a0) * L * 0.62, Wy = by + Math.sin(a0) * L * 0.62;
    const t1a = a0 + 0.52, t2a = a0 + 1.02;
    const T1x = Wx + Math.cos(t1a) * L * 0.46, T1y = Wy + Math.sin(t1a) * L * 0.46;
    const T2x = Wx + Math.cos(t2a) * L * 0.38, T2y = Wy + Math.sin(t2a) * L * 0.38;
    const Bx = bx - 0.5, By = by + 11;
    g.beginPath();
    g.moveTo(bx, by); g.lineTo(Wx, Wy); g.lineTo(T1x, T1y);
    g.quadraticCurveTo((T1x + T2x) / 2 + 1.5, (T1y + T2y) / 2 + 4.5, T2x, T2y);
    g.quadraticCurveTo((T2x + Bx) / 2 + 1, (T2y + By) / 2 + 3.5, Bx, By);
    g.closePath();
    g.fillStyle = fc(back ? dk(P.wingD, 0.08) : P.wing); g.fill(); strokeOL(g, 2.4);
    rLine(g, bx, by, Wx, Wy, fc(P.bone), 1.9);
    rLine(g, Wx, Wy, T1x, T1y, fc(P.bone), 1.4);
    rLine(g, Wx, Wy, T2x, T2y, fc(P.bone), 1.3);
    rCirc(g, Wx, Wy, 1.6, fc(P.bone), 0);
    rCirc(g, T1x, T1y, 1.2, fc(P.bone), 0);
  }

  /* ── 늑대(4족 — 네 발 달리기 + 물기 도약) ── */
  function drawWolf(g, o) {
    const t = o.t || 0, seed = o.seed || 0;
    const atkRaw = o.atkP == null ? null : clamp(o.atkP, 0, 1);
    const castRaw = o.castP == null ? null : clamp(o.castP, 0, 1);
    const isCast = castRaw != null, isAtk = atkRaw != null && !isCast, acting = isCast || isAtk;
    const p = isCast ? castRaw : isAtk ? atkRaw : 0;
    const w = acting ? kf(p, isCast ? [[0, 0], [0.34, 1], [0.5, 0.5], [0.72, 0.06], [1, 0]] : [[0, 0], [0.26, 1], [0.36, 0.35], [0.6, 0], [1, 0]]) : 0;
    const s = acting ? kf(p, isCast ? [[0.34, 0], [0.54, 1], [0.76, 0.8], [1, 0]] : [[0.26, 0], [0.44, 1], [0.62, 0.65], [0.9, 0.05], [1, 0]]) : 0;
    const walking = !!o.moving && !acting && !o.stun;
    const wp = o.walkPhase || 0;
    const P = { fur: '#666f82', furL: '#8a95aa', furD: '#3a4254', belly: '#b8c2d0', paw: '#2a3040', eye: '#ffd35a', nose: '#1a1a22', mouth: '#5a1a24', tongue: '#e06a7a', tooth: '#fff8e8' };
    const L1 = 15, L2 = 14, pawDrop = 3.6;
    const A = 0.62, K = walking ? 0.85 : 0;
    // 다리 4개: farFront, farBack, nearBack, nearFront (대각선 쌍 trot)
    const legsDef = [
      { hx: 9, ph: wp + Math.PI, far: true },
      { hx: -11, ph: wp, far: true },
      { hx: -13, ph: wp + Math.PI, far: false },
      { hx: 11, ph: wp, far: false }
    ];
    const legs = [];
    let maxReach = 0;
    for (const d of legsDef) {
      let a1, a2, foot = 0;
      if (acting) {
        // 와인드업: 웅크림 / 스트라이크: 도약(앞다리 뻗음, 뒷다리 뒤로 밀기)
        const isFront = d.hx > 0;
        a1 = isFront ? (0.06 + 0.85 * s) : (-0.10 - 0.85 * s);
        a2 = a1 - (0.16 + 0.55 * w) - (isFront ? 0.15 * s : 0);
        foot = isFront ? 0.25 * s : -0.1 * s;
      } else if (walking) {
        const sw = Math.sin(d.ph), cs = Math.cos(d.ph), swing = Math.max(0, cs);
        a1 = 0.05 + A * sw;
        a2 = a1 - (0.10 + K * Math.pow(swing, 1.3));
        foot = 0.45 * swing + 0.2 * Math.max(0, -sw);
      } else {
        a1 = d.hx > 0 ? 0.05 + 0.01 * (d.far ? -1 : 1) : -0.08 + 0.01 * (d.far ? 1 : -1);
        a2 = a1 - (d.far ? 0.12 : 0.08);
      }
      const reach = L1 * Math.cos(a1) + L2 * Math.cos(a2) + pawDrop;
      if (reach > maxReach) maxReach = reach;
      legs.push({ d, a1, a2, foot, reach });
    }
    const hipY = -maxReach;
    const lift = 3.5 * s;
    const bodyY = hipY - 6 - lift;                 // 몸통 중심선
    const lunge = -3 * w + 15 * s;
    g.save(); g.translate(lunge, 0);
    // 꼬리(위로 말린 텁수룩한 꼬리)
    const sw2 = Math.sin(t * 3.4 + seed) * 3.2 + (acting ? 4 * s : 0) + (drawingIdle(walking, wp));
    rLimb(g, -17, bodyY - 4, -25, bodyY - 9 + sw2 * 0.4, 4.4, 3.8, fc(P.furD), 2.5, true);
    rLimb(g, -25, bodyY - 9 + sw2 * 0.4, -29 + sw2 * 0.4, bodyY - 18 + sw2 * 0.8, 3.8, 2.4, fc(P.fur), 2.4, true);
    rLimb(g, -29 + sw2 * 0.4, bodyY - 18 + sw2 * 0.8, -27 + sw2, bodyY - 26 + sw2, 2.4, 1.0, fc(P.furL), 2.3, true);
    // 먼 쪽 다리 2개
    for (const lg of legs) if (lg.d.far) drawWolfLeg(g, lg, hipY, P, true);
    // 몸통
    const rearY = bodyY - 3, chestY = bodyY - 1.5;
    rLimb(g, -17, rearY, 12, chestY, 9.2, 10.6, P.fur, 2.9, true);
    // 배(밝은 털)
    rEll(g, -2, bodyY + 4.5, 14, 4.6, -0.03, fc(P.belly), 0);
    // 등줄기 갈기(뾰족)
    for (let i = 0; i < 4; i++) {
      const bx = -15 + i * 7, by = bodyY - 8.5 - i * 0.4;
      rPoly(g, [[bx - 3, by + 2], [bx - 1 + i * 0.5, by - 5.5], [bx + 3, by + 2]], fc(P.furD), 2.0);
    }
    // 목 + 머리
    const neckTip = { x: 20, y: bodyY - 7 - 2 * s };
    rLimb(g, 10, chestY - 1, neckTip.x, neckTip.y, 8.2, 6.8, P.furL, 2.7, true);
    // 가슴 털 갈기
    rPoly(g, [[12, chestY + 5], [17, chestY + 1], [15, chestY + 7]], fc(P.furL), 2.0);
    const pitch = -0.06 + 0.10 * w - 0.22 * s;
    g.save(); g.translate(neckTip.x + 3, neckTip.y - 1); g.rotate(pitch);
    // 귀(뒤쪽)
    rPoly(g, [[-4.5, -5.5], [-7.5, -17.5], [1.5, -7.5]], fc(P.furD), 2.3);
    rPoly(g, [[2.5, -7], [4.2, -18.5], [8.6, -6.5]], fc(P.fur), 2.3);
    rPoly(g, [[3.8, -8], [4.8, -14.6], [7.0, -7.6]], fc('#c88a9a'), 0);
    // 머리(윗머리 + 긴 주둥이)
    rEllGrad(g, 0, -1, 9.8, 8.4, 0.05, fc(lt(P.fur, 0.16)), fc(P.furD), 2.8);
    rLimb(g, 3, 1.6, 15.5, 2.4, 5.6, 3.2, P.furL, 2.6, true);
    rCirc(g, 17.2, 1.8, 2.4, fc(P.nose), 1.8);
    // 눈(발광) + 눈썹
    g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, 4.0, -2.6, 8, P.eye, 0.35); g.restore();
    rEll(g, 4.0, -2.6, 2.5, 1.8, 0.12, fc(P.eye), 1.5);
    rEll(g, 4.4, -2.6, 0.8, 1.5, 0, '#1a1408', 0);
    rLine(g, 0.6, -5.2, 6.6, -4.2, OL, 2.0);
    // 아랫턱(입 벌림)
    const jaw = 0.16 * w + 0.62 * s + 0.05 * Math.sin(t * 2.2 + seed);
    g.save(); g.translate(5, 4.4); g.rotate(jaw);
    rLimb(g, 0, 0, 8.6, 0.4, 3.0, 2.2, P.furD, 2.4, true);
    rPoly(g, [[3.6, -1.2], [4.8, -1.2], [4.3, -3.4]], fc(P.tooth), 1.0);
    rPoly(g, [[6.6, -1.0], [7.8, -1.0], [7.3, -3.0]], fc(P.tooth), 1.0);
    if (jaw > 0.25) rEll(g, 4.5, 0.8, 3.6, 1.3, 0.02, fc(P.tongue), 0);
    g.restore();
    // 윗니(송곳니)
    rPoly(g, [[8.6, 3.4], [10.0, 3.4], [9.3, 6.4]], fc(P.tooth), 1.2);
    rPoly(g, [[11.6, 3.0], [12.9, 3.0], [12.2, 5.6]], fc(P.tooth), 1.2);
    g.restore();
    // 가까운 쪽 다리 2개
    for (const lg of legs) if (!lg.d.far) drawWolfLeg(g, lg, hipY, P, false);
    g.restore();
    if (s > 0.2) { g.save(); g.globalCompositeOperation = 'lighter'; g.translate(lunge, 0); rGlow(g, 34, bodyY - 4, 14, P.eye, 0.22 * s); g.restore(); }
  }
  function drawingIdle(walking, wp) { return walking ? Math.sin(wp * 2) * 1.5 : 0; }
  function drawWolfLeg(g, lg, hipY, P, far) {
    const dkA = far ? 0.2 : 0;
    const hx = lg.d.hx, hy = hipY;
    const kx = hx + Math.sin(lg.a1) * 15, ky = hy + Math.cos(lg.a1) * 15;
    const ax = kx + Math.sin(lg.a2) * 14, ay = ky + Math.cos(lg.a2) * 14;
    rLimb(g, hx, hy, kx, ky, far ? 4.0 : 4.5, far ? 3.3 : 3.7, dk(P.furD, dkA), 2.5, !far);
    rLimb(g, kx, ky, ax, ay, far ? 3.3 : 3.7, far ? 2.6 : 2.9, dk(P.fur, dkA + 0.12), 2.4, !far);
    const hh = rot2(-1.8, 0.9, lg.foot), tt = rot2(6.4, 1.3, lg.foot);
    rLimb(g, ax + hh[0], ay + hh[1], ax + tt[0], ay + tt[1], 2.4, 2.9, dk(P.paw, dkA), 2.4, !far);
    rPoly(g, [[ax + tt[0], ay + tt[1] - 1.4], [ax + tt[0] + 3.6, ay + tt[1] + 2.4], [ax + tt[0] - 0.4, ay + tt[1] + 1.8]], fc(dk(P.paw, dkA)), 1.6);
  }

  /* ── 슬라임 / 킹 슬라임 ── */
  function drawSlime(g, o, king) {
    const t = o.t || 0, seed = o.seed || 0;
    const atkRaw = o.atkP == null ? null : clamp(o.atkP, 0, 1);
    const castRaw = o.castP == null ? null : clamp(o.castP, 0, 1);
    const isCast = castRaw != null, isAtk = atkRaw != null && !isCast, acting = isCast || isAtk;
    const p = isCast ? castRaw : isAtk ? atkRaw : 0;
    const w = acting ? kf(p, isCast ? [[0, 0], [0.34, 1], [0.5, 0.55], [0.72, 0.06], [1, 0]] : [[0, 0], [0.26, 1], [0.38, 0], [1, 0]]) : 0;
    const s = acting ? kf(p, isCast ? [[0.34, 0], [0.54, 1], [0.76, 0.8], [1, 0]] : [[0.26, 0], [0.44, 1], [0.62, 0.7], [0.9, 0.05], [1, 0]]) : 0;
    const walking = !!o.moving && !acting && !o.stun;
    const wp = o.walkPhase || 0;
    const R = king ? 27 : 15.5;
    const cA = king ? '#8fe06a' : '#74d65e', cB = king ? '#2f8a2a' : '#2e8a3a', cHi = king ? '#d8ffb0' : '#c4f29a';
    let hop = 0, sq = 0;
    if (walking) { hop = Math.abs(Math.sin(wp)); sq = Math.cos(wp * 2); }
    const breath = Math.sin(t * 3 + seed);
    let sx = 1 + 0.045 * sq + 0.035 * breath + 0.30 * w - 0.22 * s;
    let sy = 1 - 0.045 * sq - 0.03 * breath - 0.32 * w + 0.50 * s;
    const yOff = -hop * R * 0.55 - 5 * s - (king ? 0 : 0);
    const lunge = -3 * w + (king ? 11 : 9) * s;
    g.save(); g.translate(lunge, yOff);
    // 몸통 중심: 바닥이 y≈0에 닿게
    const cx = 0, cy = -R * sy + 1.5;
    const rx = R * sx, ry = R * sy;
    // 그림자 느낌의 밑단 어둠
    let gr = null;
    try {
      gr = g.createLinearGradient(-rx * 0.4, cy - ry, rx * 0.3, cy + ry);
      gr.addColorStop(0, fc(lt(cA, 0.25))); gr.addColorStop(0.5, fc(cA)); gr.addColorStop(1, fc(cB));
    } catch (e) { gr = fc(cA); }
    // 젤리 형태(아래는 살짝 퍼진 물결)
    g.beginPath();
    g.moveTo(cx - rx, cy + ry * 0.15);
    g.quadraticCurveTo(cx - rx * 1.06, cy - ry * 0.9, cx - rx * 0.45, cy - ry * 0.98);
    g.quadraticCurveTo(cx + rx * 0.1, cy - ry * 1.08, cx + rx * 0.55, cy - ry * 0.94);
    g.quadraticCurveTo(cx + rx * 1.05, cy - ry * 0.8, cx + rx, cy + ry * 0.15);
    g.quadraticCurveTo(cx + rx * 0.86, cy + ry * 0.72, cx + rx * 0.45, cy + ry * 0.86);
    g.quadraticCurveTo(cx, cy + ry * 1.0, cx - rx * 0.5, cy + ry * 0.84);
    g.quadraticCurveTo(cx - rx * 0.86, cy + ry * 0.7, cx - rx, cy + ry * 0.15);
    g.closePath();
    g.fillStyle = gr; g.fill(); strokeOL(g, 3.0);
    // 안쪽 반투명 코어
    rEll(g, cx - rx * 0.05, cy + ry * 0.22, rx * 0.6, ry * 0.5, 0, rgba(dk(cB, 0.12), 0.42), 0);
    // 윗면 광택
    rEll(g, cx - rx * 0.36, cy - ry * 0.5, rx * 0.3, ry * 0.2, -0.5, rgba('#ffffff', 0.42), 0);
    rEll(g, cx + rx * 0.28, cy - ry * 0.66, rx * 0.14, ry * 0.09, 0.3, rgba('#ffffff', 0.3), 0);
    // 내부 기포
    for (let i = 0; i < (king ? 4 : 2); i++) {
      const bx = cx + Math.sin(t * 1.3 + i * 2.1 + seed) * rx * 0.42;
      const by = cy + ry * (0.2 - ((t * 0.12 + i * 0.27) % 0.6));
      rCirc(g, bx, by, (king ? 2.4 : 1.5) + (i % 2), rgba('#ffffff', 0.22), 0);
    }
    if (king) {
      // 삼킨 검/뼈 실루엣
      rLine(g, cx - 9, cy + ry * 0.25, cx - 2, cy + ry * 0.42, rgba('#2a4a2a', 0.45), 3.0);
      rLine(g, cx - 9, cy + ry * 0.25, cx - 13, cy + ry * 0.12, rgba('#2a4a2a', 0.45), 2.4);
    }
    // 얼굴
    const fy = cy - ry * 0.12, ey = ry * (king ? 0.2 : 0.2);
    const e1x = cx + rx * 0.12, e2x = cx + rx * 0.56;
    if (king) {
      // 사나운 눈 + 눈썹
      g.save(); g.globalCompositeOperation = 'lighter'; rGlow(g, cx + rx * 0.3, fy, rx * 0.7, '#fff6a0', 0.18); g.restore();
      rEll(g, e1x, fy, rx * 0.11, ey * 0.72, 0.05, fc('#14240f'), 2.0);
      rEll(g, e2x, fy, rx * 0.1, ey * 0.66, 0, fc('#14240f'), 2.0);
      rCirc(g, e1x + 1.4, fy - 2.0, rx * 0.035, '#fffbe0', 0);
      rCirc(g, e2x + 1.4, fy - 1.6, rx * 0.03, '#fffbe0', 0);
      rLine(g, e1x - rx * 0.12, fy - ey * 0.7, e1x + rx * 0.13, fy - ey * 0.42, '#14240f', 3.0);
      rLine(g, e2x - rx * 0.1, fy - ey * 0.5, e2x + rx * 0.11, fy - ey * 0.66, '#14240f', 2.8);
      // 벌린 아가리 + 이빨
      g.beginPath(); g.moveTo(cx + rx * 0.08, fy + ry * 0.3); g.quadraticCurveTo(cx + rx * 0.35, fy + ry * (0.62 + 0.1 * s), cx + rx * 0.68, fy + ry * 0.26); g.quadraticCurveTo(cx + rx * 0.36, fy + ry * 0.44, cx + rx * 0.08, fy + ry * 0.3); g.closePath();
      g.fillStyle = fc('#143018'); g.fill(); strokeOL(g, 2.2);
      for (let i = 0; i < 3; i++) { const tx = cx + rx * (0.2 + i * 0.15); rPoly(g, [[tx - 3, fy + ry * 0.34], [tx + 3, fy + ry * 0.34], [tx, fy + ry * 0.52]], fc('#fffbe0'), 1.2); }
    } else {
      rEll(g, e1x, fy, rx * 0.11, ry * 0.18, 0, fc('#14240f'), 1.8);
      rEll(g, e2x, fy, rx * 0.1, ry * 0.17, 0, fc('#14240f'), 1.8);
      rCirc(g, e1x + 1.2, fy - 2.0, 1.5, '#ffffff', 0);
      rCirc(g, e2x + 1.2, fy - 1.8, 1.3, '#ffffff', 0);
      g.strokeStyle = fc('#14240f'); g.lineWidth = 2.0; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx + rx * 0.36, fy + ry * 0.3); g.quadraticCurveTo(cx + rx * 0.46, fy + ry * 0.44, cx + rx * 0.58, fy + ry * 0.28); g.stroke();
    }
    // 킹 슬라임 왕관
    if (king) {
      const ct = Math.sin(t * 2.6 + seed) * 0.05 - 0.08;
      g.save(); g.translate(cx + 1, cy - ry * 0.96); g.rotate(ct);
      rEll(g, 0, 2, 12, 4.2, 0, fc('#8a6a1a'), 0);
      rPoly(g, [[-11, 1], [-12.5, -12], [-5.5, -5.5], [0, -15], [5.5, -5.5], [12.5, -12], [11, 1]], fc('#ffd34d'), 2.8);
      rLine(g, -9, -2, 9, -2, rgba('#fff3b0', 0.8), 1.6);
      rCirc(g, 0, -5.5, 2.2, fc('#e8434a'), 1.4);
      rCirc(g, -6.5, -5, 1.6, fc('#5fd36a'), 1.2);
      rCirc(g, 6.5, -5, 1.6, fc('#5fd36a'), 1.2);
      g.restore();
    }
    // 스플래시 방울(공격 시)
    if (s > 0.35) {
      g.save(); g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 4; i++) {
        const bx = (i % 2 ? 1 : -1) * (rx * 0.9 + i * 3 + 4 * s), by = cy - ry * 0.4 - i * 4 - 6 * s;
        rEll(g, bx, by, 2.2 - i * 0.3, 2.8 - i * 0.3, 0.4, fc(cA), 1.6);
      }
      g.restore();
    }
    g.restore();
  }

  /* ── 적 디스패치 ── */
  function drawEnemy(g, key, o) {
    const k2 = (key === 'goldGoblin') ? 'goblin' : key;
    const dh = ENEMY_DH[k2] || 100;
    const k = (o.h || 42) / dh;
    _flash = o.flash || 0;
    _lw = 3.0;
    g.save();
    g.translate(o.x, o.y);
    g.scale((o.dir === -1 ? -1 : 1) * k, k);
    if (k2 === 'goblin') {
      const gold = !!o.goldGoblin || key === 'goldGoblin';
      const cfg = gold ? GOBLIN_GOLD_CFG : GOBLIN_CFG;
      const pose = bipedPose(cfg, o);
      if (pose.lunge) g.translate(pose.lunge, 0);
      drawGoblinBody(g, pose, o, gold);
    } else if (k2 === 'skeleton') {
      const pose = bipedPose(SKEL_CFG, o);
      if (pose.lunge) g.translate(pose.lunge, 0);
      drawSkeletonBody(g, pose, o, false);
    } else if (k2 === 'skelCap') {
      const pose = bipedPose(SKEL_CAP_CFG, o);
      if (pose.lunge) g.translate(pose.lunge, 0);
      drawSkeletonBody(g, pose, o, true);
    } else if (k2 === 'lavaLord') {
      const pose = bipedPose(LAVA_CFG, o);
      if (pose.lunge) g.translate(pose.lunge, 0);
      drawLavaBody(g, pose, o);
    } else if (k2 === 'imp') {
      drawImp(g, o);
    } else if (k2 === 'bat') {
      drawBat(g, o);
    } else if (k2 === 'wolf') {
      drawWolf(g, o);
    } else if (k2 === 'slime' || k2 === 'kingSlime') {
      drawSlime(g, o, k2 === 'kingSlime');
    } else {
      const pose = bipedPose(GOBLIN_CFG, o);
      if (pose.lunge) g.translate(pose.lunge, 0);
      drawGoblinBody(g, pose, o, false);
    }
    g.restore();
    _flash = 0;
    return true;
  }

  return {
    drawHero, drawEnemy, enemyHeight,
    enemyPose: function (key, o) {
      if (key === 'goblin' || key === 'goldGoblin') return bipedPose(key === 'goldGoblin' ? GOBLIN_GOLD_CFG : GOBLIN_CFG, o);
      if (key === 'skeleton') return bipedPose(SKEL_CFG, o);
      if (key === 'skelCap') return bipedPose(SKEL_CAP_CFG, o);
      if (key === 'lavaLord') return bipedPose(LAVA_CFG, o);
      return null;
    },
    heroPose: function (charId, o) { return computeHeroPose(heroSpec(charId, o && o.asc), o || {}); },
    specOf: heroSpec,
    WLEN, BUILDS, ENEMY_DH, VERSION: 'r6-rig-sd'
  };
})();
