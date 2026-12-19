'use strict';
/* ═══════════════════════════════════════════════════════════════
   ART — HD-2D 고해상도 도트(3/4 측면) 캐릭터 · 몬스터 렌더러 (외부 이미지 0)
   · 44×42 저해상도 오프스크린 픽셀 캔버스에 1×1 픽셀(fillRect) 단위 작화
   · 1px 도트 외곽선 자동 베이킹 + 3단계 명암 + 2.5~3등신 비율
   · 모든 캐릭터는 3/4 측면(오른쪽 진행 방향) 기본 포즈 → facing=-1 이면 좌우 반전
   · 몸통과 무기·팔 포즈를 분리: 근접(스윙 아크) · 원거리(조준/반동) · 마법(시전 발광)
   · 메인 캔버스에는 imageSmoothingEnabled=false 정수 배율로 합성
   ═══════════════════════════════════════════════════════════════ */
const ART = (() => {
  const GW = 44, GH = 42;      // 픽셀 그리드
  const AX = 18;                // 몸통 중심 열 (앵커)
  const FEET = 39;              // 발바닥 행
  const OUT = '#120c1c';        // 도트 외곽선
  const SIL = '#07050d';        // 실루엣(히든 ???)
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;

  /* ══════════ 색 유틸 ══════════ */
  function rgbOf(h) {
    h = String(h || '#000000');
    if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    const n = parseInt(h.slice(1), 16);
    if (isNaN(n)) return [128, 128, 128];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hex2(r, g, b) {
    r = cl(Math.round(r), 0, 255); g = cl(Math.round(g), 0, 255); b = cl(Math.round(b), 0, 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  const _mix = new Map();
  function mixc(a, b, t) {
    const k = a + '|' + b + '|' + t;
    let v = _mix.get(k);
    if (v) return v;
    const A = rgbOf(a), B = rgbOf(b);
    v = hex2(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
    _mix.set(k, v);
    return v;
  }
  const lt = (h, t) => mixc(h, '#ffffff', t);
  const dk = (h, t) => mixc(h, '#0d0916', t);

  /* ══════════ 픽셀 레이어 & 프리미티브 ══════════ */
  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    return c;
  }
  function newLayer() {
    const c = newCanvas(GW, GH);
    return { c, x: c.getContext('2d'), m: new Uint8Array(GW * GH), g: new Uint8Array(GW * GH) };
  }
  /* 밝기 판별(무기·금장 하이라이트 글린트 마스크용) */
  const _lumCache = new Map();
  function isBright(col) {
    if (!col || typeof col !== 'string' || col[0] !== '#') return false;
    let v = _lumCache.get(col);
    if (v == null) { const a = rgbOf(col); v = a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11; _lumCache.set(col, v); }
    return v > 180;
  }
  function hexA2(h, a) {
    const n = rgbOf(h);
    return 'rgba(' + n[0] + ',' + n[1] + ',' + n[2] + ',' + a + ')';
  }
  function dot(L, x, y, col) {
    x = Math.round(x); y = Math.round(y);
    if (!col || x < 0 || y < 0 || x >= GW || y >= GH) return;
    L.x.fillStyle = col; L.x.fillRect(x, y, 1, 1);
    L.m[y * GW + x] = 1;
    if (L.g) L.g[y * GW + x] = isBright(col) ? 1 : 0;
  }
  function rect(L, x, y, w, h, col) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (!col || w <= 0 || h <= 0) return;
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(GW, x + w), y1 = Math.min(GH, y + h);
    if (x1 <= x0 || y1 <= y0) return;
    L.x.fillStyle = col; L.x.fillRect(x0, y0, x1 - x0, y1 - y0);
    const br = isBright(col) ? 1 : 0;
    for (let yy = y0; yy < y1; yy++) { const row = yy * GW; for (let xx = x0; xx < x1; xx++) { L.m[row + xx] = 1; if (L.g) L.g[row + xx] = br; } }
  }
  function ell(L, cx, cy, rx, ry, col) {
    if (!col || rx <= 0 || ry <= 0) return;
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(GW - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(GH - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) dot(L, x, y, col);
    }
  }
  function ellRing(L, cx, cy, rx, ry, th, col) {
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(GW - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(GH - 1, Math.ceil(cy + ry));
    const lo = Math.max(0, 1 - th);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d <= 1 && d >= lo * lo) dot(L, x, y, col);
    }
  }
  function line(L, x0, y0, x1, y1, col, th) {
    th = th || 1;
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    const o = Math.floor((th - 1) / 2);
    for (let i = 0; i < 240; i++) {
      if (th <= 1) dot(L, x0, y0, col); else rect(L, x0 - o, y0 - o, th, th, col);
      if (x0 === x1 && y0 === y1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
  }
  function poly(L, pts, col) {
    if (!col) return;
    let minY = 1e9, maxY = -1e9;
    for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
    for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(GH - 1, Math.ceil(maxY)); y++) {
      const yc = y + 0.5; const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) {
          xs.push(a[0] + (yc - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const xa = Math.round(xs[i]), xb = Math.round(xs[i + 1]);
        for (let x = xa; x < xb; x++) dot(L, x, y, col);
      }
    }
  }

  /* ══════════ 베이킹(외곽선) · 캐시 · 실루엣 ══════════ */
  function bake(L, anchor) {
    anchor = anchor == null ? AX : anchor;
    const c = newCanvas(GW, GH), x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(L.c, 0, 0);
    const fm = new Uint8Array(GW * GH);
    fm.set(L.m);
    x.fillStyle = OUT;
    for (let y = 0; y < GH; y++) {
      for (let xx = 0; xx < GW; xx++) {
        const i = y * GW + xx;
        if (L.m[i]) continue;
        const n = (xx > 0 && L.m[i - 1]) || (xx < GW - 1 && L.m[i + 1]) || (y > 0 && L.m[i - GW]) || (y < GH - 1 && L.m[i + GW]);
        if (n) { x.fillRect(xx, y, 1, 1); fm[i] = 1; }
      }
    }
    // ── 외곽 림(2번째 테두리) 마스크: 배틀 2.5D 발광 외곽선 ──
    const rm = new Uint8Array(GW * GH);
    for (let y = 0; y < GH; y++) {
      for (let xx = 0; xx < GW; xx++) {
        const i = y * GW + xx;
        if (fm[i]) continue;
        let n = false;
        for (let dy = -1; dy <= 1 && !n; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = xx + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
          if (fm[ny * GW + nx]) { n = true; break; }
        }
        if (n) rm[i] = 1;
      }
    }
    // ── 무기·금장 하이라이트 글린트 레이어 ──
    let glint = null;
    if (L.g) {
      let any = false;
      const mc = newCanvas(GW, GH), mx = mc.getContext('2d');
      mx.fillStyle = '#ffffff';
      for (let y = 0; y < GH; y++) for (let xx = 0; xx < GW; xx++) {
        if (L.g[y * GW + xx] && L.m[y * GW + xx]) { mx.fillRect(xx, y, 1, 1); any = true; }
      }
      if (any) {
        glint = newCanvas(GW, GH);
        const gx = glint.getContext('2d');
        gx.imageSmoothingEnabled = false;
        gx.drawImage(L.c, 0, 0);
        gx.globalCompositeOperation = 'destination-in';
        gx.drawImage(mc, 0, 0);
      }
    }
    // 접지 그림자 폭: 발밑 2행의 마스크 스팬
    let sx0 = GW, sx1 = -1;
    for (let yy = FEET - 1; yy <= FEET; yy++) for (let xx = 0; xx < GW; xx++) if (L.m[yy * GW + xx]) { if (xx < sx0) sx0 = xx; if (xx > sx1) sx1 = xx; }
    if (sx1 < sx0) { sx0 = Math.floor(anchor) - 6; sx1 = Math.floor(anchor) + 7; }
    return { c, fm, glint, rm, rimTint: {}, sx0, sx1, tint: {} };
  }
  /* 림 발광 테두리(컬러별 캐시) */
  function rimTinted(entry, col) {
    let t = entry.rimTint[col];
    if (!t) {
      t = newCanvas(GW, GH);
      const x = t.getContext('2d');
      x.fillStyle = col;
      for (let y = 0; y < GH; y++) for (let xx = 0; xx < GW; xx++) if (entry.rm && entry.rm[y * GW + xx]) x.fillRect(xx, y, 1, 1);
      entry.rimTint[col] = t;
    }
    return t;
  }
  function tinted(entry, prop, col) {
    let t = entry.tint[prop];
    if (!t) {
      t = newCanvas(GW, GH);
      const x = t.getContext('2d');
      x.fillStyle = col;
      for (let y = 0; y < GH; y++) for (let xx = 0; xx < GW; xx++) if (entry.fm[y * GW + xx]) x.fillRect(xx, y, 1, 1);
      entry.tint[prop] = t;
    }
    return t;
  }
  const SHADOWS = {};
  function shadowFor(span) {
    let s = SHADOWS[span];
    if (s) return s;
    const w = span, h = 6;
    s = newCanvas(w, h);
    const x = s.getContext('2d');
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
      const dx = (i + 0.5 - w / 2) / (w / 2), dy = (y + 0.5 - h / 2) / (h / 2);
      const d = dx * dx + dy * dy;
      if (d > 1) continue;
      if (((i + y) & 1) && d > 0.45) continue;          // 도트 디더
      x.fillStyle = d < 0.45 ? 'rgba(0,0,0,0.46)' : 'rgba(0,0,0,0.28)';
      x.fillRect(i, y, 1, 1);
    }
    SHADOWS[span] = s;
    return s;
  }
  const CACHE = new Map();
  function spriteFor(key, build) {
    let e = CACHE.get(key);
    if (!e) { e = build(); CACHE.set(key, e); }
    return e;
  }

  /* ══════════ 종족 · 무기 분류 ══════════ */
  const SP_BY_ID = {
    babyDragon: 'dragonlet', stoneGolem: 'golem', clockwork: 'robot', pumpkinFairy: 'pumpkin',
    catRogue: 'catfolk', siren: 'mer', dragonborn: 'dragonkin'
  };
  const SP_BY_EK = { slime: 'slime', kingSlime: 'kingSlime', wolf: 'wolf', bat: 'bat', lavaLord: 'golem', stoneGolemF: 'golem' };

  function speciesOf(id) { return SP_BY_ID[id] || SP_BY_EK[id] || ''; }
  function weaponClass(wt) {
    if (wt === 'bow') return 'bow';
    if (wt === 'gun') return 'gun';
    if (wt === 'staff' || wt === 'orb') return 'magic';
    return 'melee';
  }
  function pickFrame(a, def, opt, t) {
    if (opt.front || opt.portrait) return 'front' + (Math.floor(t * 2.2) & 1);
    const wt = a.weapon || (def && def.weapon) || 'sword';
    const cls = weaponClass(wt);
    if (opt.cast) return (Math.floor(t * 7) & 1) ? 'cast1' : 'cast0';
    const atk = opt.atk;
    if (atk != null) {
      const p = cl(atk, 0, 1);
      if (cls === 'bow' || cls === 'gun') return p < 0.45 ? 'aim' : 'recoil';
      if (cls === 'magic') return p < 0.4 ? 'cast0' : 'cast1';
      return p < 0.32 ? 'atkw' : (p < 0.72 ? 'atk' : 'atkr');
    }
    if (opt.anim === 'walk') return 'walk' + (Math.floor(t * 9) & 3);
    return 'idle' + (Math.floor(t * 3.4) & 3);            // 4프레임 호흡(망토·머리카락 바람 연출)
  }

  /* ══════════ 체형 수치 ══════════ */
  const BUILDS = {
    hero:  { hW: 12, hH: 11, tW: 11, tH: 11, lH: 11, aW: 3, lW: 4 },
    tall:  { hW: 11, hH: 11, tW: 10, tH: 11, lH: 13, aW: 3, lW: 4 },
    slim:  { hW: 11, hH: 11, tW: 9,  tH: 10, lH: 12, aW: 2, lW: 3 },
    bulky: { hW: 11, hH: 10, tW: 14, tH: 12, lH: 10, aW: 4, lW: 5 },
    chibi: { hW: 14, hH: 13, tW: 9,  tH: 9,  lH: 9,  aW: 3, lW: 4 }
  };

  function palette(a) {
    const c1 = a.c1 || '#5a5a7a', c2 = a.c2 || '#2e2a40', c3 = a.c3 || '#ffd76a';
    const skin = a.skin || '#f2c49b';
    const hair = a.hair || '#3a2a2a';
    return {
      c1, c2, c3, c1l: lt(c1, 0.32), c1d: dk(c1, 0.32), c1dd: dk(c1, 0.52),
      c2l: lt(c2, 0.28), c2d: dk(c2, 0.4), c3l: lt(c3, 0.45), c3d: dk(c3, 0.35),
      skin, skinD: a.skinD || dk(skin, 0.26), skinL: lt(skin, 0.3),
      hair, hair2: a.hair2 || lt(hair, 0.32), hairD: dk(hair, 0.35),
      eye: a.eye || '#3a5aa0', glow: a.glow || null,
      armor: a.armor || lt(c1, 0.2), shoulder: a.shoulder || lt(c1, 0.14),
      wcol: a.wcol || '#e8eef8', wcol2: a.wcol2 || '#d9a441',
      glove: a.gloves || skin
    };
  }

  function dollGeo(a, frame, B) {
    let dx = 0, bob = 0, stance = 0;
    const fr = parseInt(frame.slice(4), 10) || 0;
    if (frame === 'idle1' || frame === 'idle3' || frame === 'walk1' || frame === 'walk3' || frame === 'cast0') bob = -1;
    if (frame === 'atkw') dx = -1;
    if (frame === 'atk') { dx = 2; stance = 1; }
    if (frame === 'atkr') { dx = 1; stance = 1; }
    if (frame === 'aim') dx = 1;
    if (frame === 'recoil') dx = -1;
    if (frame === 'cast1') dx = 1;
    const legTop = FEET - B.lH + 1;
    const torsoBot = legTop, torsoTop = torsoBot - B.tH;
    const shoulderY = torsoTop + 1 + bob;
    const headTop = torsoTop - B.hH + bob, headBot = torsoTop - 1 + bob;
    const g = {
      B, dx, bob, stance, legTop, torsoTop, torsoBot, shoulderY, headTop, headBot,
      cx: AX + dx, hx: AX + 1 + dx
    };
    g.tL = g.cx - Math.floor(B.tW / 2); g.tR = g.tL + B.tW - 1;
    g.hL = g.hx - Math.floor(B.hW / 2); g.hR = g.hL + B.hW - 1;
    g.headCy = (headTop + headBot + 1) / 2;
    g.sx = g.tR - 1;          // 앞쪽 어깨
    g.shY = g.shoulderY + 2;
    return g;
  }

  /* ══════════ 뒤 레이어: 망토 · 날개 · 꼬리 · 활통 · 태엽 · 긴머리 · 스카프 꼬리 ══════════ */
  function drawCape(L, a, g, frame) {
    if (!a.cape) return;
    const cape = a.cape, len = a.capeLen == null ? 0.78 : a.capeLen;
    const isWalk = frame.indexOf('walk') === 0, isIdle = frame.indexOf('idle') === 0;
    const fr = parseInt(frame.slice(4), 10) || 0;
    // 바람에 펄럭이는 망토: 프레임별 위상 + 물결
    let flut = 0;
    if (isWalk) flut = [0, -1, -2, -1][fr & 3];
    else if (isIdle) flut = [0, -1, -2, -1][fr & 3];
    else if (frame === 'atk' || frame === 'aim' || frame === 'recoil') flut = -2;
    else if (frame === 'atkw') flut = 1;
    else if (frame === 'cast0' || frame === 'cast1') flut = [2, 3][fr & 1];
    const bot0 = Math.min(FEET - 1, g.shoulderY + 6 + Math.round(len * 16));
    const xr = g.cx - 1, xl = g.cx - 4 - Math.round(len * 4);
    for (let x = xl; x <= xr; x++) {
      const dxf = (x - xl) / Math.max(1, xr - xl);
      // 사인파 물결(끝으로 갈수록 크게 휘날림)
      const wave = Math.round(Math.sin(x * 0.95 + fr * 1.7 + (isWalk ? 1.2 : 0)) * (0.7 + dxf * 1.5));
      const bot = Math.min(FEET, bot0 + wave + flut + Math.round((1 - dxf) * 1));
      const topY = Math.max(1, g.shoulderY - 1 + Math.round(dxf * 1));
      for (let y = topY; y <= bot; y++) {
        let c = cape;
        if (x === xl) c = dk(cape, 0.42);
        else if (x <= xl + 1) c = dk(cape, 0.24);
        else if (y < g.shoulderY + 2) c = lt(cape, 0.24);
        else if (y >= bot - 1) c = lt(cape, 0.16);                 // 바람 받는 밝은 끝단
        else if (x === xl + Math.round((xr - xl) * 0.55)) c = dk(cape, 0.16);
        else if ((x + y + fr) % 5 === 0) c = lt(cape, 0.1);     // 펄럭임 주름 하이라이트
        dot(L, x, y, c);
      }
    }
  }

  function drawWings(L, a, g, frame) {
    const wg = a.wings; if (!wg) return;
    const type = wg.t || 'feather';
    const c1 = wg.c1 || '#ffffff', c2 = wg.c2 || dk(c1, 0.35);
    const c1d = dk(c1, 0.3), c1l = lt(c1, 0.4);
    const fr = parseInt(frame.slice(4), 10) || 0;
    // 날개 퍼덕임: 호흡/걷기 프레임에 따라 미세하게 상하
    let fl = 0;
    if (frame.indexOf('walk') === 0) fl = (fr & 1) ? 1 : 0;
    else if (frame.indexOf('idle') === 0) fl = [0, 0, 1, 0][fr & 3];
    else if (frame === 'atk' || frame === 'atkw' || frame === 'cast0') fl = 1;
    else if (frame === 'cast1' || frame === 'atkr') fl = -1;
    const bx = g.cx - 2, by = g.shoulderY + 2 + fl;
    if (type === 'feather') {
      poly(L, [[bx + 1, by], [bx - 2, by - 5], [bx - 5, by - 10], [bx - 9, by - 13], [bx - 12, by - 12],
        [bx - 10, by - 8], [bx - 12, by - 6], [bx - 9, by - 5], [bx - 10, by - 1], [bx - 6, by - 1], [bx - 5, by + 3], [bx - 1, by + 2]], c1);
      line(L, bx - 1, by - 1, bx - 10, by - 11, c2, 1);
      line(L, bx - 4, by - 5, bx - 11, by - 7, c2, 1);
      line(L, bx - 4, by - 2, bx - 9, by - 2, c1d, 1);
      dot(L, bx - 8, by - 12, c1l); dot(L, bx - 6, by - 9, c1l); dot(L, bx - 10, by - 4, c1l);
    } else if (type === 'bat') {
      poly(L, [[bx + 1, by], [bx - 3, by - 5], [bx - 8, by - 8], [bx - 7, by - 4], [bx - 11, by - 3],
        [bx - 8, by - 1], [bx - 10, by + 3], [bx - 6, by + 2], [bx - 5, by + 5], [bx - 2, by + 2]], c1);
      line(L, bx - 1, by - 1, bx - 8, by - 7, c2, 1);
      line(L, bx - 2, by, bx - 10, by - 2, c2, 1);
      line(L, bx - 2, by + 1, bx - 8, by + 2, c2, 1);
      line(L, bx, by - 1, bx - 6, by - 6, c1l, 1);
    } else if (type === 'dragon') {
      poly(L, [[bx + 1, by + 1], [bx - 2, by - 4], [bx - 7, by - 7], [bx - 6, by - 3], [bx - 9, by - 1],
        [bx - 6, by + 1], [bx - 6, by + 4], [bx - 2, by + 2]], c1);
      line(L, bx - 1, by, bx - 7, by - 6, c2, 1);
      line(L, bx - 1, by + 1, bx - 8, by, c2, 1);
      dot(L, bx - 8, by - 6, c1l); dot(L, bx - 7, by - 2, c1l);
    } else { // fairy
      ell(L, bx - 3, by - 4, 2.6, 4.8, lt(c1, 0.25));
      ell(L, bx - 3, by - 2, 1.6, 3.2, c1);
      ell(L, bx - 4, by + 2, 2.0, 3.2, lt(c1, 0.2));
      dot(L, bx - 3, by - 6, c1l); dot(L, bx - 4, by + 4, c1l);
    }
  }

  function drawTailBack(L, a, g, frame) {
    if (!a.tail || a.tail === 'mer') return;
    const col = a.tailCol || a.c1 || '#4a8a6a', col2 = a.tailCol2 || lt(col, 0.35);
    const sway = (frame === 'walk0' || frame === 'walk2') ? 1 : ((frame === 'idle1' || frame === 'atk') ? -1 : 0);
    const hx = g.cx - 3, hy = g.legTop - 1;
    if (a.tail === 'cat') {
      line(L, hx, hy, hx - 4, hy - 2 + sway, col, 2);
      line(L, hx - 4, hy - 2 + sway, hx - 6, hy - 8 + sway, col, 2);
      line(L, hx - 6, hy - 8 + sway, hx - 4, hy - 11 + sway, lt(col, 0.4), 1);
      dot(L, hx - 3, hy - 10 + sway, lt(col, 0.5));
    } else if (a.tail === 'fox9') {
      const n = Math.min(4, a.tailN || 3);
      for (let i = 0; i < n; i++) {
        const tx = hx - 2 - i * 2, ty = hy - 1 - i * 2 + sway;
        ell(L, tx - 2, ty - 3, 2.6, 4.6, i % 2 ? col : col2);
        ell(L, tx - 3, ty - 6, 1.6, 2.0, lt(col, 0.75));
        dot(L, tx - 3, ty - 8, '#ffffff');
      }
    } else { // dragon
      line(L, hx, hy + 1, hx - 5, hy + 1 + sway, col, 3);
      line(L, hx - 5, hy + 1 + sway, hx - 8, hy - 3 + sway, col, 2);
      line(L, hx - 8, hy - 3 + sway, hx - 7, hy - 7 + sway, col2, 2);
      dot(L, hx - 7, hy - 8 + sway, col2);
      dot(L, hx - 4, hy - 2 + sway, col2); dot(L, hx - 6, hy - 5 + sway, col2);
    }
  }

  function drawHairBack(L, a, g, P, frame) {
    const hs = a.hs || 'short';
    if (hs !== 'long' && hs !== 'flow' && hs !== 'pony' && hs !== 'twin') return;
    const fr = parseInt(frame.slice(4), 10) || 0;
    const moving = frame.indexOf('walk') === 0 || frame.indexOf('idle') === 0 || frame === 'atk' || frame === 'aim';
    const sw = moving ? Math.round(Math.sin(fr * 1.6 + (frame.indexOf('walk') === 0 ? 1 : 0)) * 1.6) : 0;
    if (hs === 'pony') {
      line(L, g.hx - 5, g.headCy - 1, g.hx - 8 + sw, g.headCy + 3, P.hair, 2);
      line(L, g.hx - 8 + sw, g.headCy + 3, g.hx - 9 + sw, g.headCy + 8, P.hair, 2);
      dot(L, g.hx - 9 + sw, g.headCy + 9, P.hair2);
    } else if (hs === 'twin') {
      line(L, g.hx - 5, g.headCy, g.hx - 8 + sw, g.headCy + 4, P.hair, 2);
      dot(L, g.hx - 9 + sw, g.headCy + 5, P.hair2);
    }
    if (hs === 'long' || hs === 'flow' || hs === 'twin') {
      const len = hs === 'flow' ? 1 : 0;
      const tipSway = Math.round(Math.sin(fr * 1.7) * 1.3);
      for (let y = g.headTop + 3; y <= g.shoulderY + 5 + len * 3; y++) {
        const t = (y - g.headTop) / (g.shoulderY + 5 + len * 3 - g.headTop);
        const sway2 = Math.round(sw * t + (t > 0.55 ? tipSway * t : 0));
        const xl = Math.round(g.hL - 1 - t * 2 + sway2), xr = Math.round(g.hL + 3 - t * 1.5 + Math.round(sway2 * 0.5));
        for (let x = xl; x <= xr; x++) dot(L, x, y, x === xl ? P.hairD : (x < g.hL + 1 ? P.hair : dk(P.hair, 0.15)));
        if (y === g.shoulderY + 3 + len) dot(L, xr + 1, y, lt(P.hair, 0.3));   // 바람에 날리는 끝머리 하이라이트
      }
      if (hs === 'flow') { dot(L, g.hL - 2 + sw, g.shoulderY + 2, P.hair2); dot(L, g.hL - 1, g.headTop + 5, P.hair2); }
    }
  }

  function drawScarfTail(L, a, g, frame) {
    if (!a.scarf) return;
    const sc = a.scarf;
    const fr = parseInt(frame.slice(4), 10) || 0;
    const flut = frame === 'atk' || frame === 'aim' ? -2 : (frame.indexOf('walk') === 0 ? [0, -1, -2, -1][fr & 3] : (frame.indexOf('idle') === 0 ? [0, -1, -1, 0][fr & 3] : 0));
    const y0 = g.shoulderY - 1;
    line(L, g.cx - 3, y0, g.cx - 6, y0 + 2 + flut, sc, 2);
    line(L, g.cx - 6, y0 + 2 + flut, g.cx - 8, y0 + 1 + flut, dk(sc, 0.25), 2);
    dot(L, g.cx - 9, y0 + 1 + flut, lt(sc, 0.3));
  }

  function drawBackExtras(L, a, g, P, frame) {
    // 활통
    if (a.quiver) {
      line(L, g.tL + 2, g.shoulderY + 2, g.tL - 1, g.shoulderY - 4, '#7a5634', 2);
      dot(L, g.tL - 2, g.shoulderY - 5, '#e8e0d0'); dot(L, g.tL, g.shoulderY - 5, '#e8e0d0');
    }
    // 태엽 열쇠(로봇은 전용 렌더러에서)
    // 목 깃(뱀파이어)
    if (a.collar) {
      const cc = a.collar;
      poly(L, [[g.hL - 2, g.headBot + 1], [g.hL - 4, g.headTop + 2], [g.hL - 1, g.headTop + 5], [g.hL + 1, g.headBot + 1]], cc);
      poly(L, [[g.hR + 1, g.headBot + 1], [g.hR + 2, g.headTop + 3], [g.hR, g.headTop + 6], [g.hR - 2, g.headBot + 1]], dk(cc, 0.2));
    }
  }

  /* ══════════ 다리 / 치마 / 인어 꼬리 ══════════ */
  function drawLegs(L, a, g, P, frame) {
    const B = g.B;
    const body = a.body || 'armor';
    const isRobe = body === 'robe' || a.robe;
    if (isRobe) { drawSkirt(L, a, g, P, frame); return; }
    const legCol = body === 'plate' ? P.armor : (body === 'scale' || body === 'dragon' ? P.c1 : P.c2);
    const bootCol = body === 'plate' ? dk(P.c1, 0.35) : '#3b2a22';
    const w = B.lW;
    // 발 위치 오프셋
    let nf = 1, ff = -1, lift = 0, liftF = 0;
    if (frame === 'walk0') { nf = 2; ff = -2; }
    else if (frame === 'walk2') { nf = -2; ff = 2; }
    else if (frame === 'walk1') { nf = 0; ff = 0; liftF = 1; }
    else if (frame === 'walk3') { nf = 0; ff = 0; lift = 1; }
    else if (frame === 'atk' || frame === 'atkr') { nf = 2; ff = -2; }
    else if (frame === 'atkw') { nf = 0; ff = 0; }
    const drawOne = (cxLeg, off, col, colD, boot, isNear, liftPx) => {
      const top = g.legTop, bot = FEET - liftPx;
      for (let y = top; y <= bot; y++) {
        const t = (y - top) / Math.max(1, FEET - top);
        const xc = Math.round(cxLeg + off * t);
        const x0 = xc - Math.floor(w / 2);
        for (let i = 0; i < w; i++) {
          let c = col;
          if (i === 0) c = lt(col, 0.18);
          else if (i === w - 1) c = colD;
          if (y >= FEET - 2 - liftPx) c = (i === w - 1) ? dk(boot, 0.3) : boot;     // 부츠
          if (y === bot) c = isNear ? dk(boot, 0.15) : dk(boot, 0.35);
          dot(L, x0 + i, y, c);
        }
      }
      // 발끝 1px 앞으로
      rect(L, Math.round(cxLeg + off) + Math.ceil(w / 2) - 1, bot - 1, 1, 2, isNear ? boot : dk(boot, 0.3));
    };
    drawOne(g.cx - 2, ff, dk(legCol, 0.22), dk(legCol, 0.42), dk(bootCol, 0.28), false, liftF);   // 먼쪽 다리
    drawOne(g.cx + 1, nf, legCol, dk(legCol, 0.34), bootCol, true, lift);                          // 가까운 다리
    // 무릎/허벅지 포인트
    if (body === 'plate') { dot(L, g.cx + 1, g.legTop + 2, P.c3l); dot(L, g.cx, g.legTop + 3, P.c3); }
  }

  function drawSkirt(L, a, g, P, frame) {
    const hem = P.c1, hemD = P.c1d, trim = a.sash || P.c3;
    const top = g.torsoBot - 1, bot = FEET - 1;
    const sw = (frame === 'walk0') ? 1 : (frame === 'walk2' ? -1 : 0);
    const n = bot - top;
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / n;
      const xl = Math.round(g.tL - 1 - t * 2.5 + sw * t), xr = Math.round(g.tR + 1 + t * 2.5 + sw * t);
      for (let x = xl; x <= xr; x++) {
        let c = hem;
        if (x <= xl + 1) c = hemD;
        else if (x >= xr - 1) c = dk(hem, 0.2);
        else if (x === Math.round((xl + xr) / 2) || x === Math.round((xl + xr) / 2) + 3) c = dk(hem, 0.14);
        else if (a.skirt && y > top + n * 0.55) c = a.skirt;
        if (y === bot) c = trim;
        else if (y === top) c = a.sash || P.c2;
        dot(L, x, y, c);
      }
    }
    // 발끝 살짝
    const fs = (frame === 'walk0' || frame === 'walk2') ? 1 : 0;
    rect(L, g.cx + 2 + sw + fs, FEET, 3, 1, '#3b2a22');
    rect(L, g.cx - 2 + sw - fs, FEET, 2, 1, '#2c1e18');
    ell(L, g.cx + 1 + sw, FEET - 1, 3.2, 1, P.c2d);
  }

  function drawMerTail(L, a, g, P, frame) {
    const col = a.tailCol || '#4fb7ff', col2 = a.tailCol2 || dk(col, 0.3), colL = lt(col, 0.4);
    const sway = (frame === 'walk0' || frame === 'atk') ? 1 : ((frame === 'walk2' || frame === 'atkw') ? -1 : 0);
    const top = g.torsoBot - 1;
    // 허리 → 꼬리 (아래로 내려왔다가 왼쪽으로 말림)
    const spine = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      let x = g.cx + 1 - Math.round(t * t * 9);
      let y = top + Math.round(t * (FEET - 1 - top));
      if (i > 6) y -= Math.round((i - 6) * (i - 6) * 0.28);
      x += (i > 6 ? sway : 0);
      spine.push([x, y]);
    }
    for (let i = 0; i < spine.length; i++) {
      const t = i / (spine.length - 1);
      const w = Math.max(1, Math.round(6 * (1 - t * 0.72)));
      const [sx0, sy0] = spine[i];
      for (let k = 0; k < w; k++) {
        const xx = sx0 - Math.floor(w / 2) + k;
        let c = col;
        if (k === 0) c = colL;
        else if (k >= w - 1) c = col2;
        else if ((k + i) % 3 === 0) c = col2;     // 비늘 무늬
        dot(L, xx, sy0, c);
      }
      if (i % 3 === 1) dot(L, sx0 + 1, sy0 - 1, lt(col, 0.65));
    }
    // 꼬리지느러미
    const [fx, fy] = spine[spine.length - 1];
    poly(L, [[fx + 1, fy - 1], [fx - 4, fy - 5 - sway], [fx - 6, fy - 2 - sway], [fx - 3, fy], [fx - 7, fy + 3 - sway], [fx - 4, fy + 3 - sway], [fx, fy + 1]], col2);
    line(L, fx, fy, fx - 5, fy - 4 - sway, colL, 1);
    line(L, fx, fy, fx - 5, fy + 2 - sway, col, 1);
    dot(L, fx - 6, fy - 2 - sway, colL); dot(L, fx - 6, fy + 2 - sway, col2);
  }

  /* ══════════ 몸통 ══════════ */
  function drawTorso(L, a, g, P, sp) {
    const body = a.body || 'armor';
    const tT = g.torsoTop, tB = g.torsoBot - 1;
    const c1 = P.c1, c2 = P.c2, c3 = P.c3;
    const w = g.tR - g.tL + 1;
    const rows = tB - tT + 1;
    // 기본 몸통 (아래로 갈수록 1px씩 좁아지는 3/4 체형)
    for (let y = tT; y <= tB; y++) {
      const k = (y - tT) / Math.max(1, rows - 1);
      const ins = Math.round(k * 1.0);
      const xl = g.tL + ins, xr = g.tR - ins;
      for (let x = xl; x <= xr; x++) {
        let c = c1;
        if (x === xl) c = P.c1d;
        else if (y === tB && x > xl + 1) c = P.c1d;
        dot(L, x, y, c);
      }
    }
    if (body === 'plate' || body === 'armor') {
      // 가슴 판금
      rect(L, g.tR - 5, tT + 1, 4, Math.max(4, Math.round(rows * 0.55)), P.armor);
      rect(L, g.tR - 5, tT + 1, 4, 1, lt(P.armor, 0.45));
      dot(L, g.tR - 5, tT + 2, lt(P.armor, 0.2));
      rect(L, g.tR - 2, tT + 1, 1, Math.max(4, Math.round(rows * 0.55)), dk(P.armor, 0.3));
      // 벨트
      rect(L, g.tL + 1, tB - 1, w - 2, 2, '#2a2233');
      rect(L, g.tR - 4, tB - 1, 2, 2, c3);
      dot(L, g.tR - 4, tB - 1, P.c3l);
      // 턱 가리개(판금 치마)
      rect(L, g.tL + 2, tB + 1, w - 4, 2, P.c1d);
      rect(L, g.tL + 2, tB + 2, w - 4, 1, P.c2);
    } else if (body === 'cloth') {
      rect(L, g.tR - 3, tT + 1, 1, rows - 2, c3);
      rect(L, g.tR - 4, tT + 1, 1, rows - 2, P.c1l);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, g.tR - 4, tB - 1, 2, 2, c3);
    } else if (body === 'leather') {
      line(L, g.tL + 2, tT + 1, g.tR - 2, tB - 3, c2, 2);
      line(L, g.tL + 2, tT + 2, g.tR - 3, tB - 2, P.c1l, 1);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, '#2a2233');
      rect(L, g.tR - 4, tB - 1, 2, 1, c3);
      dot(L, g.tL + 3, tB - 3, c3);
    } else if (body === 'scale') {
      for (let y = tT + 1; y <= tB - 1; y++) for (let x = g.tL + 1; x <= g.tR - 1; x++) {
        if (((x + y) % 3) === 0) dot(L, x, y, P.c1l);
        else if (((x + y) % 3) === 1 && (y - tT) % 2 === 0) dot(L, x, y, dk(c1, 0.18));
      }
      rect(L, g.tR - 4, tT + 1, 3, Math.max(4, Math.round(rows * 0.5)), P.armor);
      rect(L, g.tR - 4, tT + 1, 3, 1, lt(P.armor, 0.4));
      if (a.belly) {
        rect(L, g.tR - 3, tT + Math.round(rows * 0.55), 2, rows - Math.round(rows * 0.55) - 2, a.belly);
        dot(L, g.tR - 3, tT + Math.round(rows * 0.55) + 2, dk(a.belly, 0.2));
      }
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, g.tR - 4, tB - 1, 2, 2, c3);
    } else if (body === 'dragon') {
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, g.tR - 4, tB - 1, 2, 2, c3);
    } else if (body === 'bone') {
      // 해골 몸통: 어두운 속 + 늑골
      rect(L, g.tL + 1, tT, w - 2, rows, c2);
      for (let y = tT + 1; y <= tB - 2; y += 2) {
        rect(L, g.tL + 2, y, w - 4, 1, a.armor || P.skin);
        dot(L, g.tL + 2, y, P.skinD);
      }
      rect(L, g.cx, tT, 1, rows, P.skin);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c3);
    } else {
      // 기타
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, g.tR - 4, tB - 1, 2, 2, c3);
    }
    // 스카프(목)
    if (a.scarf) {
      rect(L, g.tL + 2, tT - 1, w - 3, 2, a.scarf);
      dot(L, g.tL + 2, tT - 1, lt(a.scarf, 0.3));
      rect(L, g.tR - 3, tT, 2, 1, dk(a.scarf, 0.25));
    }
    // 엠블럼
    if (a.emblem) { rect(L, g.cx + 1, tT + 3, 2, 2, a.emblem); dot(L, g.cx + 1, tT + 3, lt(a.emblem, 0.5)); }
    // 가슴 장식(c3)
    if (!a.scarf) rect(L, g.cx + 2, tT + 2, 1, 2, c3);
    // 앞쪽 어깨 견갑
    if (sp !== 'golem' && sp !== 'robot' && sp !== 'pumpkin' && sp !== 'dragonlet' && sp !== 'mer' && !a.veil) {
      const big = g.B.tW >= 12;
      const shc = P.shoulder;
      ell(L, g.tR - 1 + 0.5, tT + 0.5, big ? 3.2 : 2.4, big ? 2.6 : 2.1, shc);
      dot(L, g.tR - 2, tT - 1, lt(shc, 0.4)); dot(L, g.tR - 3, tT - 1, lt(shc, 0.25));
      dot(L, g.tR, tT + 2, dk(shc, 0.35));
      if (a.tiara || a.iceCrown || a.wings) { /* 여성형은 어깨선 유지 */ }
      if (g.B.tW >= 14) { // 거구 스파이크
        dot(L, g.tR + 1, tT - 2, P.c3); dot(L, g.tR + 1, tT - 3, P.c3l);
      }
    }
  }

  /* ══════════ 머리: 사람/엘프/악마형 ══════════ */
  function drawFace(L, a, g, P, ey, ex, fx) {
    const skin = P.skin, skinD = P.skinD, eye = P.eye;
    // 볼터치
    if (a.blush) { dot(L, ex - 4, ey + 3, mixc(skin, '#ff7a9a', 0.55)); dot(L, ex - 3, ey + 3, mixc(skin, '#ff7a9a', 0.55)); }
    // 눈
    if (a.glow) {
      const gl = P.glow;
      dot(L, ex, ey, gl); dot(L, ex + 1, ey, gl); dot(L, ex, ey + 1, gl); dot(L, ex + 1, ey + 1, dk(gl, 0.25));
      dot(L, ex, ey, '#ffffff');
      dot(L, fx, ey, dk(gl, 0.2)); dot(L, fx, ey + 1, gl);
    } else {
      dot(L, ex, ey, lt(eye, 0.55)); dot(L, ex + 1, ey, eye);
      dot(L, ex, ey + 1, eye); dot(L, ex + 1, ey + 1, dk(eye, 0.55));
      dot(L, ex, ey, '#ffffff');
      dot(L, ex + 1, ey + 2, dk(eye, 0.3));
      dot(L, fx, ey, dk(eye, 0.25)); dot(L, fx, ey + 1, eye);
    }
    // 눈썹
    const brow = a.brow || 'sharp';
    const bcol = dk(P.hair, 0.15);
    if (brow === 'sharp' || brow === 'angry') {
      dot(L, ex - 1, ey - 2, bcol); dot(L, ex, ey - 2, bcol); dot(L, ex + 1, ey - 1, bcol);
      dot(L, fx - 1, ey - 1, bcol); dot(L, fx, ey - 1, bcol);
    } else if (brow === 'soft') {
      dot(L, ex, ey - 2, bcol); dot(L, ex + 1, ey - 2, bcol);
      dot(L, fx, ey - 2, bcol);
    }
    // 코 (3/4 측면 콧등)
    dot(L, g.hR, ey + 1, skin);
    dot(L, g.hR, ey + 2, skinD);
    // 입
    const my = ey + 4;
    const mcol = mixc(skinD, '#8a3a4a', 0.45);
    if (!a.mask && !a.beard) {
      if (a.mouthSmile) { dot(L, ex - 2, my, mcol); dot(L, ex - 1, my + 1, mcol); dot(L, ex, my + 1, mcol); dot(L, ex + 1, my, mcol); }
      else { dot(L, ex - 1, my, mcol); dot(L, ex, my, mcol); }
    }
    // 수염
    if (a.beard) {
      const bc = a.beard;
      for (let y = ey + 3; y <= g.headBot; y++) for (let x = g.hL + 1; x <= g.hR; x++) {
        const dx = (x + 0.5 - g.hx) / (g.B.hW / 2), dy = (y + 0.5 - g.headCy) / (g.B.hH / 2);
        if (dx * dx + dy * dy <= 1.02) dot(L, x, y, y === ey + 3 ? dk(bc, 0.2) : bc);
      }
      rect(L, g.hx - 1, g.headBot + 1, 5, 1, bc);
      dot(L, ex - 2, my, mcol); dot(L, ex - 1, my, mcol); dot(L, ex, my, mcol);
    }
    // 복면
    if (a.mask) {
      const mc = a.mask;
      for (let y = ey + 3; y <= g.headBot + 1; y++) for (let x = g.hL; x <= g.hR; x++) {
        const dx = (x + 0.5 - g.hx) / (g.B.hW / 2 + 0.4), dy = (y + 0.5 - g.headCy) / (g.B.hH / 2 + 0.4);
        if (dx * dx + dy * dy <= 1 && y <= g.headBot) dot(L, x, y, y === ey + 3 ? lt(mc, 0.22) : mc);
      }
      line(L, g.hL, ey + 3, g.hR, ey + 3, lt(mc, 0.25), 1);
    }
  }

  function drawHairFront(L, a, g, P, ey) {
    const hs = a.hs || 'short';
    if (hs === 'none' || hs === 'bald') return;
    const B = g.B;
    const top = g.headTop - 1;
    const cap = (x, y) => {
      const dx = (x + 0.5 - g.hx) / (B.hW / 2 + 0.9), dy = (y + 0.5 - (g.headCy - 0.6)) / (B.hH / 2 + 0.9);
      return dx * dx + dy * dy <= 1 && y <= top + 6;
    };
    if (hs === 'flame') {
      // 불꽃 머리: 위로 타오르는 2색 술
      for (let x = g.hL; x <= g.hR + 1; x++) {
        for (let y = g.headTop - 1; y <= g.headTop + 4; y++) {
          const dx = (x + 0.5 - g.hx) / (B.hW / 2 + 1), dy = (y + 0.5 - (g.headCy - 1.5)) / (B.hH / 2 + 0.5);
          if (dx * dx + dy * dy <= 1) dot(L, x, y, ((x >> 1) + (y >> 1)) & 1 ? P.hair : P.hair2);
        }
      }
      const spikes = [[g.hL + 2, 5], [g.hx - 1, 7], [g.hx + 3, 6], [g.hR - 2, 4]];
      for (const [sxp, sh] of spikes) {
        for (let i = 1; i <= sh; i++) dot(L, sxp + Math.round(Math.sin(i * 0.9) * 1.2), g.headTop - i, i % 2 ? (i > sh - 2 ? lt(P.hair2, 0.4) : P.hair) : P.hair2);
      }
      return;
    }
    // 기본 캡 + 앞머리
    for (let y = top; y <= ey + 2; y++) for (let x = g.hL - 1; x <= g.hR + 1; x++) {
      const dx = (x + 0.5 - g.hx) / (B.hW / 2 + 0.7), dy = (y + 0.5 - (g.headCy - 0.4)) / (B.hH / 2 + 0.9);
      const inside = dx * dx + dy * dy <= 1;
      if (!inside) continue;
      let isHair = false;
      if (y <= top + 2) isHair = true;                         // 정수리
      else if (x < g.hL + 3 && y <= ey + 3) isHair = (x <= g.hL + 1 || y <= ey + 1);   // 뒤통수 머리
      else if (y <= ey - 2) isHair = true;                     // 이마 위
      else if (y === ey - 1 && (x === g.hx - 2 || x === g.hx + 1 || x === g.hR - 1)) isHair = true;  // 앞머리 끝
      if (!isHair) continue;
      let c = P.hair;
      if (y <= top + 1) c = P.hair2;
      if (y === top + 5 || y === top + 6) c = dk(P.hair, 0.12);
      if (x <= g.hL) c = P.hairD;
      dot(L, x, y, c);
    }
    // 하이라이트
    dot(L, g.hx - 3, top + 1, lt(P.hair2, 0.3)); dot(L, g.hx - 1, top, P.hair2); dot(L, g.hx + 1, top + 1, P.hair2);
    if (hs === 'spiky') {
      const sp = [[g.hx - 5, 3], [g.hx - 2, 4], [g.hx + 1, 4], [g.hx + 4, 2]];
      for (const [sxp, sh] of sp) for (let i = 1; i <= sh; i++) {
        const px0 = sxp + Math.round(i * 0.45);
        if (i >= sh) dot(L, px0, top - i + 1, P.hair2);
        else { dot(L, px0, top - i + 1, P.hair); dot(L, px0 - 1, top - i + 1, P.hair); }
      }
    }
    if (hs === 'long' || hs === 'flow') {
      // 앞으로 흘러내린 머리 한 가닥
      const xa = g.hL - 1;
      for (let y = g.headCy; y <= g.shoulderY + 3; y++) { dot(L, xa - (y > g.headCy + 3 ? 1 : 0), y, y % 3 === 0 ? P.hair2 : P.hair); dot(L, xa + 1, y, dk(P.hair, 0.15)); }
    }
  }

  function drawHeadgear(L, a, g, P, ey, ex, fx) {
    const B = g.B;
    const top = g.headTop - 1;
    // 후드(얼굴 제외 덮개)는 얼굴 앞에 그려지므로 여기서는 테두리/깃털만
    if (a.hood) {
      const hc = a.hood;
      // 후드 테두리(얼굴 개구부 주변) 어두운 선
      for (let ang = -2.5; ang <= 0.6; ang += 0.12) {
        const rx = B.hW / 2 + 0.2, ry = B.hH / 2 + 0.6;
        dot(L, g.hx + 1 + Math.cos(ang) * rx, g.headCy + 0.4 + Math.sin(ang) * ry, dk(hc, 0.35));
      }
      if (a.feather) {
        const fc = a.feather;
        line(L, g.hR - 1, top + 1, g.hR + 2, top - 3, fc, 2);
        dot(L, g.hR + 3, top - 4, lt(fc, 0.4));
      }
    }
    // 헬멧
    if (a.helm) {
      const hcol = a.helm, hl = lt(hcol, 0.45), hd = dk(hcol, 0.35);
      for (let y = g.headTop - 1; y <= ey - 1; y++) for (let x = g.hL - 1; x <= g.hR + 1; x++) {
        const dx = (x + 0.5 - g.hx) / (B.hW / 2 + 0.9), dy = (y + 0.5 - (g.headCy - 0.4)) / (B.hH / 2 + 0.9);
        if (dx * dx + dy * dy <= 1) dot(L, x, y, y === ey - 1 ? hd : hcol);
      }
      // 광택
      dot(L, g.hx - 3, g.headTop, hl); dot(L, g.hx - 2, g.headTop, hl); dot(L, g.hx - 4, g.headTop + 1, hl);
      // 코가리개
      rect(L, g.hx + 2, g.headTop, 1, ey - g.headTop + 3, hd);
      rect(L, g.hx + 2, g.headTop + 1, 1, ey - g.headTop + 1, hcol);
      // 볼가드
      rect(L, g.hL, ey - 1, 2, Math.max(2, g.headBot - ey - 1), hd);
      rect(L, g.hR, ey - 1, 1, Math.max(2, g.headBot - ey - 2), hd);
      // 깃털 장식
      if (a.plume) {
        const pc = a.plume;
        line(L, g.hx - 1, g.headTop - 1, g.hx - 5, g.headTop - 3, pc, 2);
        line(L, g.hx - 5, g.headTop - 3, g.hx - 7, g.headTop, dk(pc, 0.2), 2);
        dot(L, g.hx - 6, g.headTop - 4, lt(pc, 0.4));
      }
    }
    // 뿔 (헬멧/머리 위)
    if (a.horns && a.hg !== 'helm' || (a.hg === 'horn' && a.horns)) {
      const hc = a.horns;
      const big = !!a.hornBig;
      const len = big ? 6 : 4;
      // 뒤쪽 뿔
      line(L, g.hL + 1, g.headTop + 1, g.hL - 2 - (big ? 1 : 0), g.headTop - len + 2, hc, 2);
      dot(L, g.hL - 3 - (big ? 1 : 0), g.headTop - len + 1, lt(hc, 0.4));
      // 앞쪽 뿔
      line(L, g.hR - 2, g.headTop + 1, g.hR - 1, g.headTop - len + 1, hc, 2);
      dot(L, g.hR - 1, g.headTop - len, lt(hc, 0.4));
    }
    // 왕관
    if (a.crown) {
      const cc = a.crown;
      rect(L, g.hx - 3, g.headTop - 1, 8, 2, cc);
      for (const [ox, hh] of [[-3, 2], [0, 3], [3, 2]]) {
        rect(L, g.hx + ox, g.headTop - 1 - hh, 1, hh, cc);
        dot(L, g.hx + ox, g.headTop - 1 - hh, lt(cc, 0.5));
      }
      dot(L, g.hx, g.headTop - 1, '#e8434a');
      dot(L, g.hx + 2, g.headTop, cc === '#ffd35a' ? cc : dk(cc, 0.25));
    }
    // 티아라
    if (a.tiara) {
      const tc = a.tiara;
      dot(L, g.hx - 3, g.headTop + 1, tc); dot(L, g.hx - 2, g.headTop + 1, tc);
      dot(L, g.hx - 1, g.headTop, tc); dot(L, g.hx, g.headTop, tc); dot(L, g.hx + 1, g.headTop, tc);
      dot(L, g.hx + 2, g.headTop + 1, tc); dot(L, g.hx + 3, g.headTop + 1, tc);
      dot(L, g.hx, g.headTop, '#ffffff');
    }
    // 얼음 왕관
    if (a.iceCrown) {
      const ic = a.iceCrown;
      rect(L, g.hx - 4, g.headTop - 1, 10, 1, ic);
      for (const [ox, hh] of [[-4, 2], [-1, 4], [2, 3], [4, 2]]) {
        rect(L, g.hx + ox, g.headTop - 1 - hh, 1, hh, ic);
        dot(L, g.hx + ox, g.headTop - 1 - hh, '#ffffff');
      }
      dot(L, g.hx - 1, g.headTop - 1, '#ffffff');
    }
    // 헤일로
    if (a.halo) {
      const hy = g.headTop - 4;
      ellRing(L, g.hx, hy, 5.5, 1.8, 0.5, a.halo);
      dot(L, g.hx - 3, hy, lt(a.halo, 0.6)); dot(L, g.hx + 2, hy, lt(a.halo, 0.6));
    }
    // 베일
    if (a.veil) {
      const vc = a.veil;
      line(L, g.hL - 1, g.headTop + 1, g.hL - 2, g.shoulderY + 1, vc, 2);
      line(L, g.hR + 1, g.headTop + 2, g.hR + 1, g.shoulderY, dk(vc, 0.2), 1);
      line(L, g.hx - 2, top, g.hx + 3, top, vc, 2);
      dot(L, g.hL - 2, g.shoulderY, P.c3); dot(L, g.hR + 1, g.shoulderY - 1, P.c3);
    }
    // 고글
    if (a.goggles) {
      rect(L, g.hx - 4, g.headTop + 1, 9, 1, '#3a3a4a');
      rect(L, g.hx + 1, g.headTop + 1, 3, 2, '#3a3a4a'); rect(L, g.hx + 1, g.headTop + 1, 2, 1, '#8ff7ff'); dot(L, g.hx + 1, g.headTop + 1, '#ffffff');
      rect(L, g.hx - 4, g.headTop + 1, 2, 2, '#3a3a4a'); dot(L, g.hx - 4, g.headTop + 1, '#8ff7ff');
    }
    // 마법사 모자 (꺾인 콘)
    if (a.hat === 'witch') {
      const wc = a.hatCol || '#3a1a2a', wl = lt(wc, 0.32), wd = dk(wc, 0.35);
      const by = g.headTop + 1;
      poly(L, [[g.hx - 5, by], [g.hx - 3, g.headTop - 3], [g.hx, g.headTop - 6], [g.hx + 6, g.headTop - 6], [g.hx + 2, g.headTop - 3], [g.hx + 4, by]], wc);
      line(L, g.hx - 3, g.headTop - 2, g.hx + 1, g.headTop - 5, wl, 1);
      dot(L, g.hx + 6, g.headTop - 6, wl); dot(L, g.hx + 5, g.headTop - 5, wl);
      ell(L, g.hx, by, B.hW / 2 + 3.4, 2.0, wc);
      ell(L, g.hx - 1, by - 0.6, B.hW / 2 + 1.8, 0.9, wl);
      rect(L, g.hx - 3, by - 1, 7, 1, a.c3 || '#ffd76a');
      dot(L, g.hx + 2, by - 1, '#ffffff');
    }
    // 해적 모자 (트라이콘)
    if (a.hat === 'pirate') {
      const pc = a.hatCol || '#241a22', pl = lt(pc, 0.32);
      poly(L, [[g.hL - 6, g.headTop + 2], [g.hL - 2, g.headTop - 3], [g.hx + 1, g.headTop - 4], [g.hR + 4, g.headTop - 3], [g.hR + 5, g.headTop + 1], [g.hx + 1, g.headTop + 3]], pc);
      line(L, g.hL - 4, g.headTop - 1, g.hx + 1, g.headTop - 2, pl, 1);
      line(L, g.hL - 5, g.headTop + 2, g.hx + 1, g.headTop + 3, a.c3 || '#e8b64c', 1);
      line(L, g.hx + 1, g.headTop + 3, g.hR + 4, g.headTop + 1, a.c3 || '#e8b64c', 1);
      // 해골 마크
      rect(L, g.hx + 1, g.headTop - 2, 2, 1, '#f2ead8'); dot(L, g.hx + 2, g.headTop - 1, '#f2ead8'); dot(L, g.hx + 1, g.headTop - 1, '#17121f');
    }
    // 터번
    if (a.hat === 'turban') {
      const tc = a.hatCol || '#c8a050', tl = lt(tc, 0.35), td = dk(tc, 0.32);
      ell(L, g.hx, g.headTop - 0.2, B.hW / 2 + 2.4, 3.0, tc);
      ell(L, g.hx - 1, g.headTop - 1.4, B.hW / 2 + 1.0, 1.4, tl);
      line(L, g.hx - 5, g.headTop, g.hx + 1, g.headTop - 1, td, 1);
      line(L, g.hx - 4, g.headTop + 1, g.hx + 5, g.headTop, td, 1);
      rect(L, g.hx + 2, g.headTop + 1, 2, 2, '#ffe27a'); dot(L, g.hx + 2, g.headTop + 1, '#ffffff');
      line(L, g.hL - 3, g.headTop, g.hL - 5, g.shoulderY - 2, tc, 2);
      dot(L, g.hL - 5, g.shoulderY - 1, tl);
    }
    // 안대
    if (a.eyepatch) {
      rect(L, g.hL + 1, ey - 1, 4, 4, '#1c1620');
      rect(L, g.hL + 2, ey, 2, 2, '#2e2634');
      line(L, g.hL, ey - 2, g.hR - 1, ey - 3, '#1c1620', 1);
      dot(L, g.hL + 1, ey - 1, '#3a3244');
    }
    // 고양이/여우 귀
    if (a.ears === 'cat' || a.ears === 'fox') {
      const ec = a.earCol || a.hair || '#e8a050';
      const big = a.ears === 'fox' ? 1.3 : 1;
      const hgt = Math.round(5 * big);
      // 뒤쪽 귀
      poly(L, [[g.hL, g.headTop + 2], [g.hL + 1, g.headTop - hgt], [g.hL + 5, g.headTop + 1]], ec);
      dot(L, g.hL + 2, g.headTop - 1, '#ffb0c4'); dot(L, g.hL + 2, g.headTop, '#ffb0c4');
      // 앞쪽 귀
      poly(L, [[g.hR - 5, g.headTop + 1], [g.hR - 2, g.headTop - hgt], [g.hR + 1, g.headTop + 2]], ec);
      dot(L, g.hR - 2, g.headTop - 1, '#ffb0c4'); dot(L, g.hR - 2, g.headTop, '#ffc8d6'); dot(L, g.hR - 3, g.headTop, dk(ec, 0.2));
    }
    // 엘프/고블린 귀
    if (a.ears === 'elf' || a.ears === 'goblin') {
      const ec = a.earCol || P.skin;
      const L2 = a.ears === 'goblin' ? 5 : 4;
      poly(L, [[g.hL + 1, g.headCy - 1], [g.hL - L2, g.headCy - 2], [g.hL, g.headCy + 2]], ec);
      dot(L, g.hL - 1, g.headCy, dk(ec, 0.25));
    }
  }

  function drawHumanHead(L, a, g, P, sp) {
    const B = g.B;
    const ey = Math.floor(g.headCy) - 1;
    const ex = g.hR - 4, fx = g.hL + 2;
    // 후드 뒤판(얼굴보다 먼저)
    if (a.hood) {
      ell(L, g.hx - 0.5, g.headCy - 0.5, B.hW / 2 + 2.2, B.hH / 2 + 2.0, a.hood);
      ell(L, g.hx - 1.5, g.headCy - 1.5, B.hW / 2 + 1.2, B.hH / 2 + 1.2, lt(a.hood, 0.2));
      ell(L, g.hx - 0.5, g.headCy - 0.5, B.hW / 2 + 1.0, B.hH / 2 + 1.0, a.hood);
    }
    // 얼굴
    if (a.skull) {
      const sc = '#e8e2cf', scD = '#a39c85';
      ell(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, sc);
      ell(L, g.hx + 1, g.headCy + 2, B.hW / 2 - 1.5, B.hH / 2 - 2.5, scD);
      ell(L, g.hx, g.headCy + (a.hood ? 0.5 : 0), B.hW / 2 - 0.4, B.hH / 2 - 0.4, sc);
      // 눈구멍
      rect(L, ex, ey, 2, 2, '#17121f'); rect(L, fx, ey, 1, 2, '#17121f');
      if (a.glow) { dot(L, ex, ey, a.glow); dot(L, ex + 1, ey, a.glow); dot(L, ex, ey + 1, dk(a.glow, 0.3)); dot(L, fx, ey + 1, a.glow); }
      // 코·치아
      rect(L, g.hx + 2, ey + 2, 1, 1, '#17121f');
      for (let i = 0; i < 4; i++) dot(L, ex - 2 + i, ey + 4, '#17121f');
      dot(L, ex - 1, ey + 4, dk(sc, 0.3));
    } else {
      ell(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, P.skin);
      // 아래 턱선 음영
      for (let x = g.hL + 2; x <= g.hR - 1; x++) if (((x + 1) & 1)) dot(L, x, g.headBot, P.skinD);
      dot(L, g.hR, ey + 3, P.skinD); dot(L, g.hR, ey + 4, P.skinD);
      dot(L, ex - 3, ey + 1, P.skinL); dot(L, ex - 2, ey, P.skinL);
      drawFace(L, a, g, P, ey, ex, fx);
    }
    // 머리카락
    drawHairFront(L, a, g, P, ey);
    // 머리 장식
    drawHeadgear(L, a, g, P, ey, ex, fx);
    // 각성 광휘
    if (a.aura && a.asc) { dot(L, g.hx - 3, g.headTop - 2, a.aura); dot(L, g.hx + 4, g.headTop - 1, a.aura); }
  }

  /* ══════════ 종족 전용 머리: 고양이 수인 ══════════ */
  function drawCatHead(L, a, g, P) {
    const B = g.B, fur = a.hair || '#e8a050', fur2 = a.hair2 || '#ffd090', furD = dk(fur, 0.3);
    const ey = Math.floor(g.headCy) - 1;
    const ex = g.hR - 4, fx = g.hL + 3;
    ell(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, fur);
    // 얼굴 흰 털(3/4 앞쪽)
    ell(L, g.hx + 3, g.headCy + 2.5, B.hW / 2 - 2.5, B.hH / 2 - 2.6, mixc(fur, '#fff6e0', 0.75));
    // 이마 줄무늬
    dot(L, g.hx - 2, g.headTop + 2, furD); dot(L, g.hx - 1, g.headTop + 3, furD); dot(L, g.hx, g.headTop + 2, furD);
    dot(L, g.hx - 4, g.headTop + 4, furD);
    // 턱선 음영
    for (let x = g.hL + 3; x <= g.hR - 2; x += 2) dot(L, x, g.headBot, furD);
    // 볼 하이라이트
    dot(L, g.hx - 2, g.headTop + 1, fur2); dot(L, g.hx - 1, g.headTop, fur2); dot(L, g.hx + 1, g.headTop + 1, fur2);
    // 눈 (고양이 눈: 세로 동공)
    const eye = a.eye || '#5a8a4a';
    dot(L, ex, ey, '#ffffff'); dot(L, ex + 1, ey, eye); dot(L, ex, ey + 1, eye); dot(L, ex + 1, ey + 1, dk(eye, 0.5));
    dot(L, fx, ey, eye); dot(L, fx, ey + 1, dk(eye, 0.4));
    // 눈썹
    dot(L, ex - 1, ey - 1, furD); dot(L, ex, ey - 1, furD); dot(L, fx, ey - 1, furD);
    // 코·입
    dot(L, g.hR - 1, ey + 3, '#ff7a90'); dot(L, g.hR - 1, ey + 4, '#d85a70');
    dot(L, g.hR - 3, ey + 4, dk(fur, 0.45)); dot(L, g.hR - 2, ey + 5, dk(fur, 0.45)); dot(L, g.hR - 1, ey + 4, dk(fur, 0.35));
    // 수염
    line(L, g.hR, ey + 4, g.hR + 3, ey + 3, '#fff6e0', 1);
    line(L, g.hR, ey + 5, g.hR + 3, ey + 6, '#fff6e0', 1);
    line(L, g.hL + 2, ey + 4, g.hL - 1, ey + 3, '#fff6e0', 1);
    line(L, g.hL + 2, ey + 5, g.hL - 1, ey + 6, '#e8dcc0', 1);
    // 삼각 귀 (뒤/앞)
    const hgt = 5;
    poly(L, [[g.hL, g.headTop + 2], [g.hL + 1, g.headTop - hgt], [g.hL + 5, g.headTop + 1]], fur);
    dot(L, g.hL + 2, g.headTop - 2, '#ffb0c4'); dot(L, g.hL + 2, g.headTop - 1, '#ffb0c4'); dot(L, g.hL + 3, g.headTop, '#ffb0c4');
    poly(L, [[g.hR - 5, g.headTop + 1], [g.hR - 2, g.headTop - hgt], [g.hR + 1, g.headTop + 2]], fur);
    dot(L, g.hR - 2, g.headTop - 2, '#ffb0c4'); dot(L, g.hR - 2, g.headTop - 1, '#ffb0c4'); dot(L, g.hR - 3, g.headTop, '#ffc8d6');
    dot(L, g.hR - 2, g.headTop - hgt, lt(fur, 0.4));
  }

  /* ══════════ 종족 전용 머리: 드래곤본(용 머리) ══════════ */
  function drawDragonHead(L, a, g, P) {
    const B = g.B, skin = P.skin, skinD = P.skinD, skinL = P.skinL;
    const ey = Math.floor(g.headCy) - 1;
    // 두개골
    ell(L, g.hx - 1, g.headCy, B.hW / 2, B.hH / 2, skin);
    // 주둥이 (오른쪽으로 길게)
    poly(L, [[g.hx + 1, g.headCy - 2], [g.hx + 7, g.headCy], [g.hx + 8, g.headCy + 2], [g.hx + 6, g.headCy + 3], [g.hx + 1, g.headCy + 3]], skin);
    ell(L, g.hx + 5.5, g.headCy + 1.5, 3.2, 2.2, skin);
    dot(L, g.hx + 8, g.headCy + 1, dk(skin, 0.5));               // 콧구멍
    dot(L, g.hx + 8, g.headCy + 2, skinD);
    // 입 · 이빨
    line(L, g.hx + 2, g.headCy + 4, g.hx + 8, g.headCy + 3, dk(skin, 0.45), 1);
    dot(L, g.hx + 4, g.headCy + 3, '#fff6e0'); dot(L, g.hx + 6, g.headCy + 3, '#fff6e0');
    // 턱 음영 · 비늘
    for (let x = g.hx - 2; x <= g.hx + 5; x += 2) dot(L, x, g.headCy + 4, skinD);
    dot(L, g.hx - 3, g.headCy + 1, skinD); dot(L, g.hx - 1, g.headCy + 2, skinD); dot(L, g.hx - 4, g.headCy - 1, skinD);
    dot(L, g.hx - 2, g.headCy - 3, skinL); dot(L, g.hx, g.headCy - 4, skinL);
    // 눈 (발광)
    const gl = a.glow || a.eye || '#ffd35a';
    rect(L, g.hx + 1, ey, 2, 2, gl); dot(L, g.hx + 2, ey + 1, dk(gl, 0.55)); dot(L, g.hx + 1, ey, '#ffffff');
    dot(L, g.hx - 4, ey + 1, dk(gl, 0.2));
    // 눈썹 융기
    rect(L, g.hx, ey - 1, 4, 1, skinD);
    // 뿔 (크게 뒤로)
    const hc = a.horns || '#c8e8a0';
    line(L, g.hx - 3, g.headTop + 1, g.hx - 6, g.headTop - 2, hc, 2);
    line(L, g.hx - 6, g.headTop - 2, g.hx - 6, g.headTop - 5, lt(hc, 0.3), 2);
    line(L, g.hx + 1, g.headTop, g.hx - 1, g.headTop - 4, hc, 2);
    dot(L, g.hx - 1, g.headTop - 5, lt(hc, 0.4));
    // 목덜미 가시
    dot(L, g.hL - 1, g.headCy + 1, a.c3 || P.c3); dot(L, g.hL - 2, g.headCy + 3, a.c3 || P.c3); dot(L, g.hL, g.headTop + 3, a.c3 || P.c3);
  }

  /* ══════════ 전면 무기 · 팔 레이어 ══════════ */
  function drawArmTo(L, sx, sy, hx, hy, col, colD, handCol, thick) {
    thick = thick || 3;
    line(L, sx, sy, hx, hy, colD, thick + 1);
    line(L, sx, sy - 1, hx, hy - 1, col, thick - 1);
    ell(L, hx, hy, thick * 0.55 + 0.6, thick * 0.55 + 0.6, colD);
    ell(L, hx, hy - 0.3, thick * 0.55, thick * 0.55, handCol);
  }

  function drawWeaponAt(L, wt, kind, hx, hy, ang, a, P) {
    const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
    const X = (t, o) => hx + dx * t + px * (o || 0);
    const Y = (t, o) => hy + dy * t + py * (o || 0);
    const seg = (t0, t1, o, col, th) => line(L, X(t0, o), Y(t0, o), X(t1, o), Y(t1, o), col, th || 1);
    const pt = (t, o, col) => dot(L, X(t, o), Y(t, o), col);
    const TP = (pts, col) => poly(L, pts.map(p => [X(p[0], p[1]), Y(p[0], p[1])]), col);
    const bl = P.wcol, blL = lt(P.wcol, 0.5), blD = dk(P.wcol, 0.3), gd = P.wcol2, gdL = lt(P.wcol2, 0.4), gdD = dk(P.wcol2, 0.3);
    const grip = '#5a3a22', gripL = '#7a5232';
    if (wt === 'sword') {
      seg(-3, 0, 0, grip, 2); pt(0, 0, gripL);
      line(L, X(1, -2), Y(1, -2), X(1, 2), Y(1, 2), gd, 2); pt(1, -2, gdL);
      TP([[2, -1], [11, -1], [14, 0], [11, 1], [2, 1]], bl);
      TP([[3, -1], [11, -1], [13, 0], [11, 0], [3, 0]], blL);
      TP([[7, 0], [11, 0], [11, 1], [7, 1]], blD);
      pt(12, 0, '#ffffff');
    } else if (wt === 'great') {
      seg(-4, 1, 0, grip, 2); pt(-1, 0, gripL);
      line(L, X(1, -3), Y(1, -3), X(1, 3), Y(1, 3), gd, 2); pt(1, -3, gdL); pt(1, 3, gdD);
      TP([[2, -2], [14, -2], [17, 0], [14, 2], [2, 2]], bl);
      TP([[3, -2], [14, -2], [16, 0], [14, 0], [3, 0]], blL);
      TP([[8, 0], [14, 0], [14, 2], [8, 2]], blD);
      seg(3, 12, 0, gd, 1); pt(13, 0, gdL);
      pt(15, 0, '#ffffff');
    } else if (wt === 'dagger') {
      seg(-2, 0, 0, grip, 2);
      line(L, X(1, -1), Y(1, -1), X(1, 1), Y(1, 1), gd, 2);
      TP([[2, -1], [6, -1], [8, 0], [6, 1], [2, 1]], bl);
      TP([[2, -1], [6, -1], [7, 0], [6, 0], [2, 0]], blL);
      pt(7, 0, '#ffffff');
    } else if (wt === 'spear') {
      seg(-4, 13, 0, '#6a4a2a', 1); seg(-4, 13, 0, gripL, 1); seg(-4, 13, 1, dk('#6a4a2a', 0.35), 1);
      // 창끝
      TP([[13, -1], [15, -2], [19, 0], [15, 2], [13, 1]], bl);
      TP([[15, -1], [19, 0], [15, 0]], blL);
      line(L, X(12.5, -2), Y(12.5, -2), X(12.5, 2), Y(12.5, 2), gd, 2);
      pt(11, 1, gd); pt(11, -1, gdL);
    } else if (wt === 'axe') {
      seg(-3, 14, 0, '#6a4a2a', 2); seg(-3, 13, -1, gripL, 1);
      TP([[10, 0], [12, -5], [15, -6], [17, -4], [17, 0], [16, 3], [13, 4], [11, 3], [12, 1], [11, 0]], bl);
      TP([[12, -5], [15, -6], [17, -4], [17, -1], [15, -2], [13, -3]], blL);
      TP([[13, 4], [16, 3], [17, 0], [15, 1], [12, 2]], blD);
      dot(L, X(11, 0), Y(11, 0), gd); dot(L, X(15, -6), Y(15, -6), '#ffffff');
    } else if (wt === 'hammer') {
      seg(-3, 10, 0, '#6a4a2a', 2); seg(-3, 9, -1, gripL, 1);
      TP([[9, -4], [14, -4], [15, -3], [15, 3], [14, 4], [9, 4]], bl);
      TP([[11, -4], [12, -4], [12, 4], [11, 4]], gd);
      TP([[12, -4], [14, -4], [15, -3], [15, 0], [12, 0]], blL);
      TP([[9, 2], [15, 2], [15, 3], [14, 4], [9, 4]], blD);
      pt(10, -3, '#ffffff');
    } else if (wt === 'club') {
      seg(-2, 6, 0, '#6a4a2a', 2); pt(-1, 0, gripL);
      ell(L, X(8, 0), Y(8, 0), 3.4, 2.8, '#8a6a4a');
      pt(8, -2, '#b08a62'); pt(9, -1, '#b08a62'); pt(9, 2, '#5a4028'); pt(8, 0, gd);
    } else if (wt === 'bow') {
      // (조준/대기 포즈는 drawRangedArm에서 그림)
    } else if (wt === 'staff') {
      // drawMagicArm에서 그림
    } else if (wt === 'gun') {
      // drawRangedArm
    }
  }

  function drawSlashArc(L, g, x0, y0, r, a0, a1, col, colHot) {
    const N = 28;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const aa = a0 + (a1 - a0) * t;
      const env = Math.sin(t * Math.PI);
      const rr = r * (0.74 + 0.26 * env);
      const hot = i > 4 && i < N - 4;
      dot(L, x0 + Math.cos(aa) * rr, y0 + Math.sin(aa) * rr, hot ? colHot : col);
      dot(L, x0 + Math.cos(aa) * (rr - 1), y0 + Math.sin(aa) * (rr - 1), col);
      if (hot) dot(L, x0 + Math.cos(aa) * (rr - 2), y0 + Math.sin(aa) * (rr - 2), dk(col, 0.15));
    }
  }

  function drawFrontArm(L, def, a, g, P, sp, frame) {
    const wt = a.weapon || (def && def.weapon) || 'sword';
    const cls = weaponClass(wt);
    const B = g.B;
    const sx0 = g.sx, sy0 = g.shY - 1;
    const sleeve = sp === 'golem' ? P.c1 : (a.body === 'bone' ? P.skin : P.c1);
    const sleeveD = dk(sleeve, 0.32);
    const handCol = a.gloves || (a.body === 'bone' ? P.skin : P.skin);
    const armW = sp === 'golem' ? 5 : (B.tW >= 13 || B.tW >= 14 ? 4 : 3);
    // 무기별 손 위치/각도
    if (cls === 'melee') {
      let hx, hy, ang, arc = null, fist = false;
      const idle = (frame === 'idle0' || frame === 'idle1' || frame === 'walk1' || frame === 'walk3');
      if (wt === 'spear') {
        if (frame === 'atk') { hx = g.sx + 3; hy = g.shY + 3; ang = 0; }
        else if (frame === 'atkw') { hx = g.sx + 4; hy = g.shY - 6; ang = -1.05; }
        else if (frame === 'atkr') { hx = g.sx + 2; hy = g.shY + 5; ang = -0.6; }
        else if (frame === 'cast0' || frame === 'cast1') { hx = g.sx + 4; hy = g.shY - 3; ang = -1.2; }
        else if (frame === 'walk0') { hx = g.sx + 3; hy = g.shY + 5; ang = -1.25; }
        else if (frame === 'walk2') { hx = g.sx + 2; hy = g.shY + 6; ang = -1.15; }
        else if (frame === 'aim' || frame === 'recoil') { hx = g.sx + 3; hy = g.shY + 4; ang = -1.3; }
        else { hx = g.sx + 3; hy = g.shY + 5; ang = -1.25 + (frame === 'idle1' ? 0.05 : 0); }
      } else if (wt === 'none') {
        fist = true;
        if (frame === 'atk') { hx = g.sx + 9; hy = g.shY + 3; ang = 0; }
        else if (frame === 'atkw') { hx = g.sx - 2; hy = g.shY - 4; ang = 0; }
        else if (frame === 'atkr') { hx = g.sx + 5; hy = g.shY + 4; ang = 0; }
        else if (frame === 'cast0') { hx = g.sx + 3; hy = g.shY - 1; ang = 0; }
        else if (frame === 'cast1') { hx = g.sx + 5; hy = g.shY + 1; ang = 0; }
        else if (frame === 'walk0') { hx = g.sx + 6; hy = g.shY + 5; ang = 0; }
        else if (frame === 'walk2') { hx = g.sx + 4; hy = g.shY + 6; ang = 0; }
        else { hx = g.sx + 5; hy = g.shY + 6 + (frame === 'idle1' ? -1 : 0); ang = 0; }
      } else if (wt === 'dual') {
        if (frame === 'atk') { hx = g.sx + 5; hy = g.shY + 2; ang = 0.1; }
        else if (frame === 'atkw') { hx = g.sx + (B.hW >= 13 ? 5 : 4); hy = g.shY - (B.hW >= 13 ? 6 : 7); ang = -2.05; }
        else if (frame === 'atkr') { hx = g.sx + 4; hy = g.shY + 4; ang = -0.2; }
        else if (frame === 'cast0' || frame === 'cast1') { hx = g.sx + 3; hy = g.shY - 1; ang = -1.4; }
        else if (frame === 'walk0') { hx = g.sx + 4; hy = g.shY + 3; ang = -0.5; }
        else if (frame === 'walk2') { hx = g.sx + 2; hy = g.shY + 5; ang = -1.1; }
        else { hx = g.sx + 3; hy = g.shY + 3 + (frame === 'idle1' ? -1 : 0); ang = -0.8; }
      } else {
        // sword / great / dagger / axe / hammer / club
        if (frame === 'atk') { hx = g.sx + 4; hy = g.shY + 4; ang = (wt === 'hammer' || wt === 'axe' || wt === 'club') ? 0.8 : 0.28; }
        else if (frame === 'atkw') { hx = g.sx + (B.hW >= 13 ? 5 : 4); hy = g.shY - (B.hW >= 13 ? 7 : 8); ang = -2.05; }
        else if (frame === 'atkr') { hx = g.sx + 3; hy = g.shY + 6; ang = -0.15; }
        else if (frame === 'cast0' || frame === 'cast1') { hx = g.sx + 3; hy = g.shY - 2; ang = -1.4; }
        else if (frame === 'walk0') { hx = g.sx + 4; hy = g.shY + 5; ang = -0.6; }
        else if (frame === 'walk2') { hx = g.sx + 2; hy = g.shY + 7; ang = -1.05; }
        else if (frame === 'aim' || frame === 'recoil') { hx = g.sx + 3; hy = g.shY + 5; ang = -0.85; }
        else { hx = g.sx + 3; hy = g.shY + 6 + (frame === 'idle1' ? -1 : 0); ang = -0.85 + (frame === 'idle1' ? 0.06 : 0); }
      }
      const bigArm = sp === 'golem' || B.tW >= 14;
      if (fist) {
        // 주먹 돌진
        drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, sp === 'golem' ? P.c1l : handCol, armW + 1);
        const fr = bigArm ? 3.2 : 2.2;
        ell(L, hx + 0.5, hy, fr, fr, sp === 'golem' ? P.c1 : handCol);
        dot(L, hx, hy - 1, sp === 'golem' ? P.c1l : lt(handCol, 0.3));
        dot(L, hx + 1, hy + 1, sp === 'golem' ? P.c1d : dk(handCol, 0.3));
        if (frame === 'atk') {
          const im = P.wcol || '#ffffff';
          dot(L, hx + fr + 2, hy - 2, im); dot(L, hx + fr + 3, hy, im); dot(L, hx + fr + 2, hy + 2, im);
          dot(L, hx + fr + 1, hy - 3, P.wcol2); dot(L, hx + fr + 1, hy + 3, P.wcol2);
        }
      } else if (wt === 'dual') {
        // 뒤쪽 손 단검
        const h2x = hx - 3 + (frame === 'atk' ? 2 : 0), h2y = hy - 3 + (frame === 'atk' ? 0 : 0);
        const a2 = frame === 'atk' ? -0.15 : (frame === 'atkw' ? -1.5 : (frame === 'atkr' ? -0.5 : -1.2));
        drawArmTo(L, sx0 - 2, sy0, h2x, h2y, dk(sleeve, 0.2), dk(sleeve, 0.45), dk(handCol, 0.15), armW - 1);
        drawWeaponAt(L, 'dagger', 'dagger', h2x, h2y, a2, a, P);
        drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
        drawWeaponAt(L, 'dagger', 'dagger', hx, hy, ang, a, P);
        if (frame === 'atk') {
          drawSlashArc(L, g, g.sx, g.shY + 2, 11, -1.1, 0.7, P.wcol, lt(P.wcol, 0.6));
          drawSlashArc(L, g, g.sx, g.shY + 3, 8, 0.9, -0.9, P.wcol2, lt(P.wcol2, 0.6));
        }
      } else {
        drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
        drawWeaponAt(L, wt, wt, hx, hy, ang, a, P);
        if (frame === 'atk') {
          if (wt === 'spear') {
            // 찌르기 속도선
            const tipx = hx + 19;
            line(L, hx + 6, hy - 3, Math.min(GW - 2, tipx - 4), hy - 3, lt(P.wcol, 0.5), 1);
            line(L, hx + 10, hy + 3, Math.min(GW - 2, tipx - 2), hy + 3, P.wcol, 1);
            dot(L, tipx + 1, hy, lt(P.wcol, 0.7));
          } else if (wt === 'hammer' || wt === 'axe' || wt === 'club') {
            drawSlashArc(L, g, g.sx + 1, g.shY + 1, 14, -1.35, 1.05, P.wcol2, lt(P.wcol, 0.55));
          } else if (wt === 'great') {
            drawSlashArc(L, g, g.sx, g.shY + 2, 14, -1.25, 0.85, P.wcol, lt(P.wcol, 0.6));
          } else if (wt === 'dagger') {
            drawSlashArc(L, g, g.sx + 1, g.shY + 3, 9, -1.0, 0.7, P.wcol, lt(P.wcol, 0.6));
          } else {
            drawSlashArc(L, g, g.sx, g.shY + 2, 12, -1.15, 0.8, P.wcol, lt(P.wcol, 0.6));
          }
        }
      }
    } else if (cls === 'bow') {
      let hx, hy, drawString = 0, arrow = false, glide = 0;
      if (frame === 'aim') { hx = g.sx + 5; hy = g.shY + 1; drawString = 1; arrow = true; }
      else if (frame === 'atkw') { hx = g.sx + 5; hy = g.shY + 1; drawString = 1; arrow = true; }
      else if (frame === 'recoil') { hx = g.sx + 4; hy = g.shY + 1; glide = 1; }
      else if (frame === 'cast0' || frame === 'cast1') { hx = g.sx + 5; hy = g.shY - 1; drawString = 1; arrow = true; }
      else if (frame === 'walk0') { hx = g.sx + 5; hy = g.shY + 3; }
      else if (frame === 'walk2') { hx = g.sx + 4; hy = g.shY + 5; }
      else { hx = g.sx + 5; hy = g.shY + 4 + (frame === 'idle1' ? -1 : 0); }
      // 활 몸체 (오른쪽으로 볼록한 호)
      const bw = P.wcol2, bwL = lt(P.wcol2, 0.45), bwD = dk(P.wcol2, 0.3), stg = '#e8e0d0';
      const topY = hy - 7 - glide, botY = hy + 7 - glide;
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, yy = topY + (botY - topY) * t;
        const bulge = Math.round(4.2 * Math.sin(t * Math.PI));
        dot(L, hx + 1 + bulge, yy, t < 0.15 || t > 0.85 ? bwL : bw);
        dot(L, hx + bulge, yy, bwD);
      }
      dot(L, hx - 1, Math.round((topY + botY) / 2), bwL);
      // 줄
      if (drawString) {
        line(L, hx + 1, topY, hx - 2, hy - glide, stg, 1);
        line(L, hx - 2, hy - glide, hx + 1, botY, stg, 1);
      } else {
        line(L, hx + 1, topY, hx + 1, botY, stg, 1);
      }
      // 손
      drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
      // 화살
      if (arrow) {
        const ay = hy - glide;
        line(L, hx - 2, ay, hx + 9, ay, '#c8b88a', 1);
        dot(L, hx + 10, ay, P.wcol); dot(L, hx + 10, ay - 1, lt(P.wcol, 0.4)); dot(L, hx + 10, ay + 1, dk(P.wcol, 0.2));
        dot(L, hx - 2, ay - 1, P.wcol2); dot(L, hx - 3, ay, P.wcol2); dot(L, hx - 2, ay + 1, P.wcol2);
      }
      if (frame === 'recoil') {
        dot(L, hx + 95 > GW ? GW - 4 : hx + 9, hy - 2, lt(P.wcol, 0.55));
        dot(L, hx + 11, hy - 1, lt(P.wcol, 0.7)); dot(L, hx + 12, hy, P.wcol);
        dot(L, hx + 10, hy + 1, lt(P.wcol, 0.4));
      }
    } else if (cls === 'gun') {
      let hx, hy, ang;
      if (frame === 'aim') { hx = g.sx + 6; hy = g.shY; ang = 0; }
      else if (frame === 'atkw') { hx = g.sx + 6; hy = g.shY; ang = 0; }
      else if (frame === 'recoil') { hx = g.sx + 4; hy = g.shY - 1; ang = -0.42; }
      else if (frame === 'cast0' || frame === 'cast1') { hx = g.sx + 5; hy = g.shY; ang = 0; }
      else if (frame === 'walk0') { hx = g.sx + 4; hy = g.shY + 5; ang = 0.22; }
      else if (frame === 'walk2') { hx = g.sx + 2; hy = g.shY + 6; ang = 0.38; }
      else { hx = g.sx + 3; hy = g.shY + 5 + (frame === 'idle1' ? -1 : 0); ang = 0.3; }
      drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
      drawWeaponAt(L, 'gun', 'gun', hx, hy, ang, a, P);
      // 총기: 손 위치에서 직접 그림
      const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
      const X = (t, o) => hx + dx * t + px * (o || 0), Y = (t, o) => hy + dy * t + py * (o || 0);
      const mtl = '#6a6a7a', mtlL = '#a8a8b8', wd = '#5a3a22', gd = P.wcol2;
      // 손잡이
      rect(L, Math.round(X(-3, 0)) - 1, Math.round(Y(-3, 0)), 2, 4, wd);
      // 몸통
      line(L, X(0, 0), Y(0, 0), X(6, 0), Y(6, 0), mtl, 3);
      line(L, X(0, -1), Y(0, -1), X(5, -1), Y(5, -1), mtlL, 1);
      // 총열
      line(L, X(6, 0), Y(6, 0), X(12, 0), Y(12, 0), '#c8c8d4', 2);
      line(L, X(6, -1), Y(6, -1), X(12, -1), Y(12, -1), '#f0f0f8', 1);
      dot(L, X(7, 0), Y(7, 0), gd); dot(L, X(8, 0), Y(8, 0), gd);
      // 머즐
      dot(L, X(13, 0), Y(13, 0), P.wcol);
      if (frame === 'recoil') {
        const mx = Math.round(X(14, 0)), my = Math.round(Y(14, 0));
        dot(L, mx, my, '#ffffff');
        dot(L, mx - 1, my, '#ffe27a'); dot(L, mx + 1, my, '#ffe27a'); dot(L, mx, my - 1, '#ffe27a'); dot(L, mx, my + 1, '#ffe27a');
        dot(L, mx + 2, my, '#fff2a0'); dot(L, mx + 1, my - 2, '#ffd35a'); dot(L, mx - 1, my + 2, '#ffd35a');
        dot(L, mx + 1, my + 2, 'rgba(200,200,210,0.75)'); dot(L, mx + 2, my + 3, 'rgba(180,180,190,0.55)');
      } else if (frame === 'idle0' || frame === 'idle1' || frame === 'walk1' || frame === 'walk3') {
        dot(L, Math.round(X(14, 0)), Math.round(Y(14, 0)), 'rgba(255,240,180,0.5)');
      }
    } else if (wt === 'staff') {
      let hx, hy, ang, rays = 0, streak = false;
      const orbCol = P.wcol, orbL = lt(P.wcol, 0.6), orbD = dk(P.wcol, 0.35), orbG = P.wcol2;
      if (frame === 'cast0') { hx = g.sx + 3; hy = g.shY - 2; ang = -1.5; rays = 1; }
      else if (frame === 'cast1') { hx = g.sx + 5; hy = g.shY + 1; ang = -1.05; rays = 2; streak = true; }
      else if (frame === 'atkw' || frame === 'atk') { hx = g.sx + 4; hy = g.shY - 1; ang = -1.3; rays = 1; }
      else if (frame === 'atkr') { hx = g.sx + 3; hy = g.shY + 4; ang = -1.4; }
      else if (frame === 'aim' || frame === 'recoil') { hx = g.sx + 4; hy = g.shY + 1; ang = -1.35; rays = 1; }
      else if (frame === 'walk0') { hx = g.sx + 4; hy = g.shY + 5; ang = -1.3; }
      else if (frame === 'walk2') { hx = g.sx + 3; hy = g.shY + 6; ang = -1.2; }
      else { hx = g.sx + 3; hy = g.shY + 5 + (frame === 'idle1' ? -1 : 0); ang = -1.42; }
      // 지팡이 (손 아래로도 꼬리, 위로 기둥)
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const topT = 12, botT = -5;
      line(L, hx + dx * botT, hy + dy * botT, hx + dx * topT, hy + dy * topT, '#4a2f1e', 3);
      line(L, hx + dx * botT, hy + dy * botT - 1, hx + dx * topT, hy + dy * topT - 1, '#7a5232', 1);
      // 지팡이 머리 장식
      const tx = Math.round(hx + dx * (topT + 1)), ty = Math.round(hy + dy * (topT + 1));
      rect(L, tx - 1, ty - 1, 3, 3, orbD);
      rect(L, tx - 1, ty - 1, 2, 2, orbG);
      dot(L, tx, ty, orbCol); dot(L, tx - 1, ty - 1, orbL);
      // 오브 발광
      if (rays >= 1) {
        dot(L, tx + 2, ty, orbCol); dot(L, tx - 2, ty, orbCol); dot(L, tx, ty + 2, orbCol); dot(L, tx, ty - 2, orbL);
        if (rays >= 2) {
          dot(L, tx + 3, ty, lt(orbCol, 0.4)); dot(L, tx - 3, ty, lt(orbCol, 0.4)); dot(L, tx, ty - 3, '#ffffff'); dot(L, tx, ty + 3, lt(orbCol, 0.35));
          dot(L, tx + 1, ty + 1, orbL); dot(L, tx - 1, ty - 1, '#ffffff'); dot(L, tx + 1, ty - 1, orbL); dot(L, tx - 1, ty + 1, orbL);
        }
      }
      if (streak) {
        for (let i = 0; i < 4; i++) dot(L, Math.min(GW - 2, tx + 4 + i), ty - (i & 1), i < 2 ? '#ffffff' : orbCol);
        dot(L, tx + 6, ty - 2, lt(orbCol, 0.5)); dot(L, tx + 7, ty, orbL);
      }
      drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
    } else { // orb
      let ox, oy, orbR = 2, rays = 0, streak = false, hx, hy;
      const orbCol = P.wcol, orbL = lt(P.wcol, 0.6), orbD = dk(P.wcol, 0.4), orbG = P.wcol2;
      if (frame === 'cast0') { ox = g.sx + 5; oy = g.shY - 5; rays = 1; hx = g.sx + 3; hy = g.shY; }
      else if (frame === 'cast1') { ox = g.sx + 9; oy = g.shY - 1; rays = 2; streak = true; hx = g.sx + 4; hy = g.shY + 2; }
      else if (frame === 'atkw') { ox = g.sx + 2; oy = g.shY - 5; rays = 1; hx = g.sx + 1; hy = g.shY + 1; }
      else if (frame === 'atk') { ox = g.sx + 8; oy = g.shY; rays = 1; hx = g.sx + 4; hy = g.shY + 3; }
      else if (frame === 'atkr') { ox = g.sx + 6; oy = g.shY + 2; hx = g.sx + 3; hy = g.shY + 5; }
      else if (frame === 'aim' || frame === 'recoil') { ox = g.sx + 7; oy = g.shY - 2; rays = 1; hx = g.sx + 4; hy = g.shY + 2; }
      else if (frame === 'walk0') { ox = g.sx + 6; oy = g.shY + 2; hx = g.sx + 4; hy = g.shY + 5; }
      else if (frame === 'walk2') { ox = g.sx + 5; oy = g.shY + 4; hx = g.sx + 3; hy = g.shY + 6; }
      else { ox = g.sx + 6; oy = g.shY + 1 + (frame === 'idle1' ? -1 : 0); hx = g.sx + 4; hy = g.shY + 5 + (frame === 'idle1' ? -1 : 0); }
      // 떠 있는 오브
      ell(L, ox, oy, orbR + 0.6, orbR + 0.6, orbD);
      ell(L, ox, oy, orbR, orbR, orbCol);
      dot(L, Math.round(ox) - 1, Math.round(oy) - 1, '#ffffff');
      dot(L, Math.round(ox) + 1, Math.round(oy) + 1, orbD);
      dot(L, Math.round(ox) + 1, Math.round(oy) - 1, orbL);
      if (rays) {
        dot(L, ox + orbR + 1, oy, orbCol); dot(L, ox - orbR - 1, oy, orbCol); dot(L, ox, oy - orbR - 1, orbL); dot(L, ox, oy + orbR + 1, orbCol);
        if (rays >= 2) { dot(L, ox + orbR + 2, oy - 1, lt(orbCol, 0.5)); dot(L, ox - orbR - 2, oy + 1, lt(orbCol, 0.5)); dot(L, ox, oy - orbR - 2, '#ffffff'); dot(L, ox + 1, oy + orbR + 2, orbL); }
      }
      if (streak) for (let i = 0; i < 3; i++) dot(L, Math.min(GW - 2, ox + orbR + 2 + i), oy - (i & 1), i ? orbCol : orbG);
      // 손 (오브를 향해 뻗음)
      drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
      dot(L, Math.round(hx) + 1, Math.round(hy) - 1, orbL);
    }
    // 보조 장비: 방패 / 부채 / 류트
    if (a.offhand === 'shieldBig' || a.offhand === 'shield') {
      const big = a.offhand === 'shieldBig';
      const sc = a.shieldCol || '#5f8fc0', sl = lt(sc, 0.55), sd = dk(sc, 0.3);
      const cx2 = g.sx + (big ? 2 : 3) + (frame === 'atk' || frame === 'aim' ? 1 : 0), cy2 = g.shY + (big ? 6 : 5);
      const hw = big ? 4 : 3, hh = big ? 6 : 5;
      // 연( kite ) 방패
      for (let y = -hh; y <= hh; y++) {
        const w = y > hh * 0.25 ? Math.max(1, Math.round(hw * (1 - (y - hh * 0.25) / (hh * 0.78)))) : hw;
        rect(L, cx2 - w, cy2 + y, w * 2 + 1, 1, y === -hh ? sl : (y >= hh - 1 ? sd : sc));
      }
      rect(L, cx2 - hw, cy2 - hh + 1, 1, hh * 2 - 3, sl);
      rect(L, cx2 - hw + 1, cy2 - hh, 2 * hw - 1, 1, lt(sc, 0.3));
      rect(L, cx2 - 1, cy2 - 2, 3, 3, P.c3); dot(L, cx2, cy2 - 1, lt(P.c3, 0.55));
      rect(L, cx2 + hw, cy2 - hh + 1, 1, hh * 1.1, sd);
      dot(L, cx2 - hw, cy2 - hh, sl); dot(L, cx2 + hw, cy2 - hh, sl);
    } else if (a.offhand === 'fan') {
      const fc = a.fanCol || '#ff9ac0';
      const fx0 = g.sx + 4, fy0 = g.shY + 2;
      for (let i = 0; i <= 5; i++) {
        const aa = -1.45 + i * 0.34;
        line(L, fx0, fy0, fx0 + Math.cos(aa) * 6, fy0 + Math.sin(aa) * 5, i % 2 ? fc : lt(fc, 0.3), 1);
      }
      ell(L, fx0 + 1, fy0 - 1, 3.2, 2.4, lt(fc, 0.15));
      line(L, fx0, fy0, fx0 + 5, fy0 - 3, dk(fc, 0.3), 1);
      dot(L, fx0 + 1, fy0 - 1, '#fff0f6');
    } else if (a.offhand === 'lute') {
      const wd = '#8a5a34', wl = '#c08a58';
      ell(L, g.tR - 1, g.shY + 5, 3.6, 4.2, wd);
      ell(L, g.tR - 2, g.shY + 4, 2.0, 2.4, wl);
      rect(L, g.tR - 3, g.shY + 4, 2, 2, '#3a2418');
      line(L, g.tR, g.shY + 1, g.tR - 4, g.shY - 5, wd, 2);
      dot(L, g.tR - 5, g.shY - 6, P.wcol2);
      line(L, g.tR - 1, g.shY + 1, g.tR + 1, g.shY + 8, '#f0e0b0', 1);
    }
  }

  /* ══════════ 사람형 도트 인형 통합 렌더 ══════════ */
  function drawDoll(L, a, def, frame, sp) {
    const B = BUILDS[a.build] || BUILDS.hero;
    const g = dollGeo(a, frame, B);
    const P = palette(a);
    drawCape(L, a, g, frame);
    drawWings(L, a, g, frame);
    drawTailBack(L, a, g, frame);
    drawBackExtras(L, a, g, P, frame);
    drawHairBack(L, a, g, P, frame);
    if (a.scarf) drawScarfTail(L, a, g, frame);
    if (sp === 'mer') drawMerTail(L, a, g, P, frame);
    else drawLegs(L, a, g, P, frame);
    drawTorso(L, a, g, P, sp);
    drawFrontArm(L, def, a, g, P, sp, frame);
    if (sp === 'catfolk') drawCatHead(L, a, g, P);
    else if (sp === 'dragonkin') drawDragonHead(L, a, g, P);
    else drawHumanHead(L, a, g, P, sp);
  }

  /* ══════════ 바위 골렘 (머리가 몸에 파묻힌 거대 암석 거신) ══════════ */
  function drawGolem(L, a, frame) {
    const P = palette(a);
    const c1 = a.c1 || '#7a7a70', c1l = lt(c1, 0.28), c1d = dk(c1, 0.32), c1dd = dk(c1, 0.5);
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const bob = (frame === 'idle1' || frame === 'cast0') ? -1 : 0;
    const cx = 21 + dx;
    const glow = a.glow || '#ffd35a';
    const lava = a.aura && a.body === 'rock' && (a.weapon === 'none' && a.emblem);
    // 그림자용 발
    // 먼쪽 다리
    rect(L, cx - 9, 32, 6, 7, c1dd); rect(L, cx - 10, 38, 8, 2, dk(c1, 0.55));
    dot(L, cx - 8, 34, c1d); dot(L, cx - 6, 36, c1d);
    // 가까운 다리
    const lshift = frame === 'walk0' ? 1 : (frame === 'walk2' ? -1 : 0);
    rect(L, cx - 1 + lshift, 31 + bob, 7, 8 - bob, c1); rect(L, cx - 2 + lshift, 38, 9, 2, c1d);
    dot(L, cx + 2 + lshift, 33 + bob, c1l); dot(L, cx + 4 + lshift, 35 + bob, c1d); dot(L, cx + 1 + lshift, 36 + bob, c1d);
    // 뒤쪽 어깨 바위
    ell(L, cx - 9, 19 + bob, 5.5, 5.0, c1d);
    ell(L, cx - 10, 17.5 + bob, 3.2, 2.2, c1);
    // 뒤쪽 팔
    rect(L, cx - 13, 23 + bob, 5, 8, c1dd); ell(L, cx - 11, 31 + bob, 3.4, 3.0, dk(c1, 0.42)); dot(L, cx - 13, 30 + bob, c1d);
    // 몸통 바위 덩어리
    ell(L, cx + 1, 25 + bob, 12.5, 9.2, c1);
    poly(L, [[cx - 10, 24 + bob], [cx - 6, 18 + bob], [cx + 8, 17 + bob], [cx + 13, 23 + bob], [cx + 12, 32 + bob], [cx - 7, 33 + bob]], c1);
    ell(L, cx + 1, 25 + bob, 12.0, 8.8, c1);
    // 하이라이트 덩어리
    ell(L, cx - 2, 21 + bob, 5.0, 3.2, c1l);
    dot(L, cx - 4, 19 + bob, lt(c1, 0.45)); dot(L, cx - 3, 18 + bob, lt(c1, 0.45));
    // 아래쪽 그늘
    for (let x = cx - 10; x <= cx + 11; x += 1) if ((x + cx) % 3 !== 0) dot(L, x, 32 + bob, c1d);
    for (let x = cx - 8; x <= cx + 9; x += 2) dot(L, x, 33 + bob, c1dd);
    // 균열
    line(L, cx - 6, 23 + bob, cx - 3, 27 + bob, c1d, 1); line(L, cx - 3, 27 + bob, cx - 4, 30 + bob, c1d, 1);
    line(L, cx + 5, 22 + bob, cx + 7, 26 + bob, c1d, 1); dot(L, cx + 8, 27 + bob, c1dd);
    dot(L, cx + 1, 29 + bob, c1d); dot(L, cx - 8, 28 + bob, c1d);
    // 이끼
    if (a.beltMoss) {
      const m = a.beltMoss;
      dot(L, cx - 8, 17 + bob, m); dot(L, cx - 7, 17 + bob, lt(m, 0.2)); dot(L, cx - 6, 18 + bob, m); dot(L, cx - 9, 18 + bob, dk(m, 0.2));
      dot(L, cx + 4, 33 + bob, m); dot(L, cx + 5, 33 + bob, dk(m, 0.2));
    }
    // 용암 균열/문장
    if (lava) {
      const lc = a.c3 || '#ff7a2a', lg = glow;
      line(L, cx - 5, 21 + bob, cx - 2, 26 + bob, lc, 1); line(L, cx - 2, 26 + bob, cx - 3, 30 + bob, lc, 1);
      line(L, cx + 4, 23 + bob, cx + 6, 28 + bob, lc, 1);
      dot(L, cx - 4, 22 + bob, lg); dot(L, cx - 1, 27 + bob, lg); dot(L, cx + 5, 24 + bob, lg);
      if (a.emblem) { rect(L, cx + 1, 23 + bob, 2, 3, lg); dot(L, cx + 1, 24 + bob, '#ffffff'); dot(L, cx + 2, 25 + bob, lc); }
    }
    // 머리 (어깨 사이에 파묻힘)
    const hy0 = 12 + bob;
    rect(L, cx - 4, hy0 + 2, 10, 6, c1); rect(L, cx - 5, hy0 + 3, 1, 4, c1d);
    rect(L, cx - 3, hy0 + 1, 8, 1, c1l); rect(L, cx - 4, hy0 + 7, 10, 1, c1d);
    dot(L, cx - 3, hy0 + 1, lt(c1, 0.45)); dot(L, cx - 2, hy0 + 1, lt(c1, 0.35));
    // 이마 바위 능선
    rect(L, cx - 2, hy0 + 3, 7, 1, c1d);
    // 눈 (발광)
    if (frame === 'atkw') { rect(L, cx, hy0 + 4, 2, 1, glow); rect(L, cx - 4, hy0 + 4, 1, 1, dk(glow, 0.2)); }
    else {
      rect(L, cx + 1, hy0 + 4, 2, 2, glow); dot(L, cx + 1, hy0 + 4, '#ffffff'); dot(L, cx + 2, hy0 + 5, lt(glow, 0.2));
      rect(L, cx - 3, hy0 + 4, 2, 1, dk(glow, 0.15));
    }
    // 입
    rect(L, cx, hy0 + 6, 3, 1, c1dd);
    // 뿔 (용암 군주)
    if (a.horns) {
      const hc = a.horns;
      line(L, cx - 4, hy0 + 2, cx - 7, hy0 - 2, hc, 2); dot(L, cx - 8, hy0 - 3, lt(hc, 0.3));
      line(L, cx + 5, hy0 + 2, cx + 7, hy0 - 2, hc, 2); dot(L, cx + 8, hy0 - 3, lt(hc, 0.3));
    }
    // 앞 어깨 바위 견갑
    ell(L, cx + 10, 19 + bob, 5.6, 5.0, c1);
    ell(L, cx + 9.5, 17.5 + bob, 3.4, 2.2, c1l);
    dot(L, cx + 12, 17 + bob, lt(c1, 0.45)); dot(L, cx + 13, 21 + bob, c1d); dot(L, cx + 11, 22 + bob, c1d);
    // 앞팔 + 주먹
    let fx, fy;
    if (frame === 'atk') { fx = cx + 12; fy = 30; }
    else if (frame === 'atkw') { fx = cx + 2; fy = 6 + bob; }
    else if (frame === 'cast0') { fx = cx + 11; fy = 12 + bob; }
    else if (frame === 'cast1') { fx = cx + 13; fy = 17 + bob; }
    else if (frame === 'walk0') { fx = cx + 13; fy = 29 + (bob ? 1 : 0); }
    else if (frame === 'walk2') { fx = cx + 10; fy = 30 + (bob ? 1 : 0); }
    else if (frame === 'recoil') { fx = cx + 11; fy = 29; }
    else { fx = cx + 13; fy = 30 + (frame === 'idle1' ? 0 : 0); }
    const sx0 = cx + 9, sy0 = 21 + bob;
    line(L, sx0, sy0, fx, fy, c1dd, 6);
    line(L, sx0, sy0 - 1, fx, fy - 1, c1d, 4);
    line(L, sx0 - 1, sy0 - 2, fx - 1, fy - 2, c1, 2);
    ell(L, fx, fy + 1, 4.2, 3.8, c1); ell(L, fx - 1, fy, 2.4, 2.0, c1l);
    dot(L, fx + 2, fy + 2, c1d); dot(L, fx - 2, fy + 2, c1d); dot(L, fx, fy + 2, c1dd);
    if (frame === 'atk') {
      // 충격 스파크
      const sp = a.c3 || '#ffd35a';
      dot(L, fx + 4, fy - 2, sp); dot(L, fx + 5, fy, lt(sp, 0.4)); dot(L, fx + 4, fy + 3, sp); dot(L, fx + 2, fy + 5, sp);
      dot(L, fx - 2, fy + 5, P.wcol || '#ffffff'); dot(L, fx + 6, fy - 4, P.wcol || '#ffffff');
      rect(L, fx - 4, 39, 9, 1, c1d);
    }
    if (lava) {
      // 불씨 입자
      const fl = frame === 'idle1' || frame === 'walk1' ? 1 : 0;
      dot(L, cx - 11, 8 + fl, glow); dot(L, cx - 10, 6 + fl, a.c3 || '#ff7a2a');
      dot(L, cx + 14, 7 - fl, a.c3 || '#ff7a2a'); dot(L, cx + 15, 5 - fl, glow);
      dot(L, cx + 4, 4 + fl, glow);
    }
  }

  /* ══════════ 태엽 로봇 (각진 철제 몸통 · 원형 단안 렌즈 · 회전 태엽) ══════════ */
  function drawRobot(L, a, frame) {
    const P = palette(a);
    const c1 = a.c1 || '#b0b0a0', c1l = lt(c1, 0.4), c1d = dk(c1, 0.32), c1dd = dk(c1, 0.5);
    const c3 = a.c3 || '#ffd35a', c3l = lt(c3, 0.4);
    const glow = a.glow || '#8ff7ff';
    const dx = (frame === 'atk') ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const bob = (frame === 'idle1' || frame === 'cast0') ? -1 : 0;
    const cx = AX + 1 + dx;
    // 태엽 열쇠 (뒤, 회전)
    const spin = (frame === 'idle0' || frame === 'idle1') ? (frame === 'idle1' ? 0 : 1) : (['walk0', 'walk1', 'walk2', 'walk3'].indexOf(frame) >= 0 ? (['walk0', 'walk2'].indexOf(frame) >= 0 ? 0 : 1) : (frame === 'atk' || frame === 'atkw' ? 0 : 1));
    const kx = cx - 10, ky = 23 + bob;
    rect(L, kx + 3, ky, 5, 2, c1dd);
    if (spin) { rect(L, kx, ky - 3, 2, 8, c3); rect(L, kx - 1, ky - 4, 4, 2, c3l); rect(L, kx - 1, ky + 4, 4, 2, dk(c3, 0.3)); dot(L, kx, ky - 3, c3l); }
    else { rect(L, kx - 3, ky, 8, 2, c3); rect(L, kx - 4, ky - 1, 2, 4, c3l); rect(L, kx + 4, ky - 1, 2, 4, dk(c3, 0.3)); dot(L, kx - 3, ky, c3l); }
    // 먼쪽 다리
    rect(L, cx - 5, 31 + bob, 5, 7, c1dd); rect(L, cx - 6, 38, 7, 2, c1d);
    dot(L, cx - 3, 34 + bob, c1d);
    // 가까운 다리
    const ls = frame === 'walk0' ? 1 : (frame === 'walk2' ? -1 : 0);
    rect(L, cx + 1 + ls, 31 + bob, 6, 7, c1); rect(L, cx, 38, 8, 2, c1d);
    rect(L, cx + 1 + ls, 31 + bob, 1, 7, c1l); rect(L, cx + 4 + ls, 34 + bob, 2, 2, c3);
    dot(L, cx + 5 + ls, 31 + bob, c1l); dot(L, cx + 6 + ls, 33 + bob, c1d);
    // 몸통 (각진 철제 박스)
    rect(L, cx - 6, 19 + bob, 14, 12, c1);
    rect(L, cx - 6, 19 + bob, 14, 2, c1l);
    rect(L, cx - 6, 29 + bob, 14, 2, c1d);
    rect(L, cx - 6, 21 + bob, 1, 8, c1l);
    rect(L, cx + 7, 21 + bob, 1, 8, c1dd);
    rect(L, cx - 5, 31 + bob, 12, 1, c1dd);
    // 가슴 코어 (발광 램프)
    rect(L, cx + 1, 23 + bob, 3, 3, c1dd); rect(L, cx + 2, 24 + bob, 1, 1, glow);
    rect(L, cx - 4, 22 + bob, 1, 1, c3); rect(L, cx + 5, 22 + bob, 1, 1, c3);
    rect(L, cx - 4, 27 + bob, 1, 1, c3); rect(L, cx + 5, 27 + bob, 1, 1, c3);
    line(L, cx - 3, 26 + bob, cx - 1, 26 + bob, c1d, 1);
    // 어깨 박스
    rect(L, cx - 11, 18 + bob, 6, 5, a.shoulder || c1d); rect(L, cx - 11, 18 + bob, 6, 1, lt(a.shoulder || c1d, 0.35));
    rect(L, cx + 6, 19 + bob, 7, 5, a.shoulder || c1d); rect(L, cx + 6, 19 + bob, 7, 1, lt(a.shoulder || c1d, 0.4));
    dot(L, cx + 11, 21 + bob, c3);
    // 머리 (각진 박스 + 원형 단안 렌즈)
    const hx0 = cx - 5, hy0 = 10 + bob;
    rect(L, hx0, hy0, 12, 9, a.robotHead || c1);
    rect(L, hx0 + 1, hy0, 10, 1, lt(a.robotHead || c1, 0.4));
    rect(L, hx0, hy0 + 7, 12, 2, c1d);
    rect(L, hx0 + 1, hy0 + 2, 8, 4, c1dd);               // 안면 플레이트
    // 원형 단안 렌즈
    ellRing(L, hx0 + 6.5, hy0 + 4, 3.1, 3.1, 0.42, c1l);
    ell(L, hx0 + 6.5, hy0 + 4, 2.1, 2.1, glow);
    dot(L, hx0 + 5, hy0 + 3, '#ffffff'); dot(L, hx0 + 7, hy0 + 5, dk(glow, 0.35));
    if (frame === 'atk' || frame === 'cast1') { dot(L, hx0 + 9, hy0 + 4, lt(glow, 0.4)); dot(L, hx0 + 3, hy0 + 4, lt(glow, 0.3)); }
    // 스피커 그릴 입
    for (let i = 0; i < 3; i++) dot(L, hx0 + 4 + i * 2, hy0 + 7, c1dd);
    // 옆 볼트 + 안테나
    dot(L, hx0 - 1, hy0 + 4, c3); dot(L, hx0 + 12, hy0 + 4, c3);
    rect(L, hx0 + 9, hy0 - 3, 1, 3, c1d); ell(L, hx0 + 9.5, hy0 - 4, 1.6, 1.4, c3); dot(L, hx0 + 9, hy0 - 4, c3l);
    // 앞팔 + 망치
    let ax, ay, ang;
    if (frame === 'atk') { ax = cx + 11; ay = 24 + bob; ang = 0.55; }
    else if (frame === 'atkw') { ax = cx + 3; ay = 12 + bob; ang = -2.0; }
    else if (frame === 'atkr') { ax = cx + 10; ay = 26 + bob; ang = 0.1; }
    else if (frame === 'cast0') { ax = cx + 9; ay = 16 + bob; ang = -1.4; }
    else if (frame === 'cast1') { ax = cx + 12; ay = 20 + bob; ang = -0.3; }
    else if (frame === 'walk0') { ax = cx + 10; ay = 26 + bob; ang = -0.5; }
    else if (frame === 'walk2') { ax = cx + 8; ay = 27 + bob; ang = -1.0; }
    else { ax = cx + 10; ay = 26 + bob; ang = -0.8; }
    line(L, cx + 9, 22 + bob, ax, ay, c1dd, 4);
    line(L, cx + 9, 22 + bob, ax, ay - 1, c1l, 2);
    ell(L, ax, ay, 2.4, 2.4, c1);
    drawWeaponAt(L, 'hammer', 'hammer', ax, ay, ang, a, P);
    if (frame === 'atk') drawSlashArc(L, cx, 14 + bob, 14, -1.3, 0.9, a.wcol2 || c3, P.wcol || '#ffffff');
    // 스팀 퍼프
    if (frame === 'atk' || frame === 'walk1' || frame === 'walk3') {
      dot(L, cx - 13, 30 + bob, 'rgba(220,230,240,0.75)'); dot(L, cx - 15, 28 + bob, 'rgba(220,230,240,0.5)');
    }
  }

  /* ══════════ 호박 요정 (몸통 없이 떠다니는 잭오랜턴 정령) ══════════ */
  function drawPumpkin(L, a, frame) {
    const P = palette(a);
    const pkc = a.pumpkin || '#ff9a2a';
    const pkL = lt(pkc, 0.42), pkD = dk(pkc, 0.36), pkDD = dk(pkc, 0.55);
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const bob = (frame === 'idle1' || frame === 'cast0') ? -1 : (frame === 'walk1' || frame === 'walk3' ? -2 : 0);
    const cx = 20 + dx, cy = 22 + bob;
    // 뒤쪽 작은 요정 날개 (왼쪽)
    ell(L, cx - 10, cy - 1, 2.2, 4.2, lt('#ffe27a', 0.3));
    ell(L, cx - 9, cy + 4, 1.8, 3.0, lt('#ffe27a', 0.15));
    dot(L, cx - 10, cy - 3, '#fff7c0'); dot(L, cx - 9, cy + 5, '#ffd35a');
    // 호박 몸통
    ell(L, cx, cy, 8.2, 7.4, pkD);
    ell(L, cx - 0.4, cy - 0.4, 7.6, 6.8, pkc);
    // 골 ridges
    for (let i = -1; i <= 1; i++) {
      const ox = i * 4.2;
      for (let y = -6; y <= 6; y++) {
        const w = Math.round(Math.sqrt(Math.max(0, 1 - (y / 7) * (y / 7))) * 12);
        dot(L, cx + ox - (cx + ox - cx) * 0, cy + y + Math.round((y * y) / 18) * 0, i === 0 ? pkD : (i < 0 ? pkD : dk(pkc, 0.2)));
      }
    }
    ell(L, cx - 0.6, cy - 0.8, 6.2, 5.6, pkc);
    // 하이라이트
    ell(L, cx - 3, cy - 4, 2.6, 1.6, pkL); dot(L, cx - 4, cy - 5, '#fff2c0');
    dot(L, cx + 3, cy + 4, pkD); dot(L, cx - 2, cy + 5, pkD);
    // 줄기
    rect(L, cx - 1, cy - 9, 2, 2, '#4e7a2a'); rect(L, cx, cy - 11, 2, 2, '#3e6a20'); dot(L, cx + 2, cy - 10, '#6a9a3a');
    // 잭오랜턴 얼굴 (빛 발광)
    const glowC = '#ffe27a', hot = '#fffbe0';
    const lit = frame === 'cast0' || frame === 'atk' || frame === 'atkw' || frame === 'cast1';
    // 앞쪽 눈(오른쪽, 큰 삼각형)
    rect(L, cx + 2, cy - 2, 3, 2, '#3a1408'); dot(L, cx + 3, cy - 1, lit ? hot : glowC); dot(L, cx + 4, cy - 2, lit ? hot : glowC);
    // 뒤쪽 눈
    rect(L, cx - 5, cy - 2, 2, 2, '#3a1408'); dot(L, cx - 5, cy - 1, lit ? hot : glowC);
    // 입 (톱니 지그재그)
    const my = cy + 3;
    for (let i = 0; i < 3; i++) { rect(L, cx - 4 + i * 3, my, 2, 1, '#3a1408'); if (lit || i === 1) rect(L, cx - 3 + i * 3, my + 1, 1, 1, lit ? hot : glowC); }
    rect(L, cx - 2, my, 4, 1, '#3a1408'); rect(L, cx - 1, my - 1, 2, 1, '#3a1408');
    dot(L, cx + 1, my + 1, lit ? hot : glowC); dot(L, cx - 2, my + 1, glowC);
    if (lit) {
      // 발광 광선
      dot(L, cx + 6, cy - 3, gt(glowC)); dot(L, cx + 8, cy - 5, glowC); dot(L, cx - 8, cy - 4, glowC);
      dot(L, cx + 7, cy + 3, glowC); dot(L, cx - 7, cy + 5, glowC); dot(L, cx + 10, cy - 1, hot);
    }
    // 떠도는 불씨(윌-o'-위습)
    const w1 = (frame === 'idle1' || frame === 'walk2') ? 1 : 0;
    dot(L, cx + 10, cy + 7 - w1, '#ffd35a'); dot(L, cx + 11, cy + 9 + w1, '#ff9a2a');
    dot(L, cx - 11, cy + 8 + w1, '#ffd35a'); dot(L, cx - 12, cy + 6 - w1, '#ffb23a');
    if (frame === 'atk' || frame === 'cast1') {
      for (let i = 0; i < 4; i++) dot(L, cx + 11 + i, cy - 1 - (i & 1), i < 2 ? '#ffe27a' : '#ff9a2a');
      dot(L, cx + 13, cy + 2, '#ffd35a'); dot(L, cx + 12, cy - 4, '#ffb23a');
    }
  }
  function gt(hex) { return lt(hex, 0.6); }

  /* ══════════ 아기 용 (작은 4족 + 날개 드래곤) ══════════ */
  function drawDragonlet(L, a, frame) {
    const P = palette(a);
    const c1 = a.skin || '#8fe0b0', c1l = lt(c1, 0.35), c1d = a.skinD || dk(c1, 0.3), c1dd = dk(c1, 0.5);
    const belly = a.belly || '#e8fff0';
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const bob = (frame === 'idle1' || frame === 'cast0') ? -1 : 0;
    const cx = 17 + dx;
    const wg = a.wings || { c1: '#a8f0c8', c2: '#5ab080' };
    const wc = wg.c1 || c1l, wc2 = wg.c2 || c1d;
    const up = (frame === 'walk0' || frame === 'walk2' || frame === 'atk') ? 1 : 0;
    // 꼬리
    const sway = up ? 1 : 0;
    line(L, cx - 7, 32 + bob, cx - 12, 31 + bob - sway, c1, 3);
    line(L, cx - 12, 31 + bob - sway, cx - 14, 26 + bob - sway, c1, 2);
    line(L, cx - 14, 26 + bob - sway, cx - 13, 23 + bob - sway, c1l, 2);
    poly(L, [[cx - 13, 24 + bob - sway], [cx - 16, 21 + bob - sway], [cx - 12, 21 + bob - sway], [cx - 11, 23 + bob - sway]], a.c3 || '#ffe27a');
    dot(L, cx - 11, 30 + bob, c1d); dot(L, cx - 13, 28 + bob, c1d);
    // 뒤쪽 날개
    poly(L, [[cx - 2, 27 + bob], [cx - 7, 20 + bob + up], [cx - 11, 19 + bob + up], [cx - 9, 23 + bob], [cx - 11, 25 + bob], [cx - 6, 26 + bob], [cx - 5, 29 + bob]], wc2);
    line(L, cx - 3, 27 + bob, cx - 10, 20 + bob + up, wc, 1);
    line(L, cx - 3, 28 + bob, cx - 10, 24 + bob, wc, 1);
    // 먼쪽 다리들
    const wf = (frame === 'walk0') ? 1 : (frame === 'walk2' ? -1 : 0);
    rect(L, cx - 5 + wf, 36, 3, 3, c1dd); rect(L, cx - 6 + wf, 38, 4, 1, c1dd);
    rect(L, cx + 3 - wf, 36, 3, 3, c1dd); rect(L, cx + 2 - wf, 38, 4, 1, c1dd);
    // 몸통
    ell(L, cx, 32 + bob, 7.6, 5.2, c1);
    ell(L, cx - 1, 31 + bob, 6.2, 3.8, c1l);
    // 배
    ell(L, cx + 3, 35 + bob, 4.2, 2.6, belly);
    dot(L, cx + 2, 35 + bob, dk(belly, 0.2)); dot(L, cx + 5, 34 + bob, c1d);
    // 등 가시
    for (let i = -1; i <= 1; i++) dot(L, cx + i * 3, 26 + bob, a.c3 || '#ffe27a');
    dot(L, cx - 1, 27 + bob, c1d);
    // 가까운 다리들
    rect(L, cx - 3 - wf, 37, 4, 2, c1); rect(L, cx - 3 - wf, 39, 4, 1, c1d);
    rect(L, cx + 5 + wf, 36 + bob, 4, 3, c1); rect(L, cx + 5 + wf, 39, 4, 1, c1d);
    dot(L, cx + 6 + wf, 39, '#ffe27a'); dot(L, cx - 2 - wf, 39, '#ffe27a');
    // 목 + 머리 (크게)
    line(L, cx + 4, 30 + bob, cx + 8, 27 + bob, c1, 5);
    const hdx = frame === 'atkw' ? -1 : 0, hdy = frame === 'atkw' ? -1 : (frame === 'cast0' ? -1 : 0);
    const hxx = cx + 10 + hdx, hyy = 24 + bob - (frame === 'cast0' ? 1 : 0);
    ell(L, hxx, hyy, 5.6, 5.2, c1);
    ell(L, hxx - 1, hyy - 1.5, 4.0, 2.8, c1l);
    // 주둥이
    ell(L, hxx + 5, hyy + 1.5, 3.4, 2.4, c1);
    dot(L, hxx + 7, hyy, dk(c1, 0.5)); dot(L, hxx + 8, hyy + 1, c1d);
    // 입
    if (frame === 'atk' || frame === 'cast1') {
      rect(L, hxx + 3, hyy + 2, 5, 2, '#5a1f1f');
      dot(L, hxx + 4, hyy + 2, '#ffffff'); dot(L, hxx + 6, hyy + 2, '#ffffff');
      // 불꽃 뿜기
      dot(L, hxx + 8, hyy + 3, '#ff8a3a'); dot(L, hxx + 9, hyy + 2, '#ffe27a'); dot(L, hxx + 10, hyy + 3, '#ff8a3a');
      dot(L, hxx + 10, hyy + 2, '#fff2a0'); dot(L, hxx + 11, hyy + 3, '#ff5a2a'); dot(L, hxx + 12, hyy + 2, '#ff9a3a');
    } else {
      line(L, hxx + 3, hyy + 3, hxx + 7, hyy + 3, dk(c1, 0.45), 1);
      dot(L, hxx + 4, hyy + 3, '#ffffff');
      if (frame === 'atkw' || frame === 'cast0') { dot(L, hxx + 8, hyy + 2, '#ffe27a'); }
    }
    // 눈 (앞쪽 크게, 뒤쪽 작게)
    const eye = a.eye || '#ffd35a';
    rect(L, hxx + 1, hyy - 2, 2, 2, eye); dot(L, hxx + 2, hyy - 1, '#3a2a10'); dot(L, hxx + 1, hyy - 2, '#ffffff');
    rect(L, hxx - 4, hyy - 1, 1, 2, dk(eye, 0.2));
    // 눈썹 융기
    rect(L, hxx, hyy - 3, 3, 1, c1d);
    // 뿔
    const hc = a.horns || '#d0ffe0';
    line(L, hxx - 3, hyy - 4, hxx - 6, hyy - 8, hc, 2); dot(L, hxx - 6, hyy - 9, lt(hc, 0.4));
    line(L, hxx, hyy - 5, hxx - 1, hyy - 9, hc, 2); dot(L, hxx - 1, hyy - 10, lt(hc, 0.4));
    // 볼 프릴
    dot(L, hxx - 4, hyy + 2, a.c3 || '#ffe27a'); dot(L, hxx - 4, hyy + 3, a.c3 || '#ffe27a');
  }

  /* ══════════ 슬라임 (일반 / 킹) ══════════ */
  function blobFill(L, cx, base, rx, ry, col) {
    for (let y = Math.ceil(base - 2 * ry); y <= base; y++) {
      const dy = (y + 0.5 - (base - ry)) / ry;
      if (Math.abs(dy) > 1) continue;
      const hw = rx * Math.sqrt(Math.max(0, 1 - dy * dy));
      const x0 = Math.round(cx - hw), x1 = Math.round(cx + hw) - 1;
      if (x1 >= x0) rect(L, x0, y, x1 - x0 + 1, 1, col);
    }
  }
  function drawSlime(L, a, frame, big) {
    const base = FEET;
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const hop = (frame === 'walk1') ? 2 : 0;
    const sq = frame === 'atkw' ? 0.8 : (frame === 'idle1' ? 0.93 : 1);
    const st = frame === 'atk' ? 1.12 : 1;
    const cx = (big ? 22 : 21) + dx;
    const rx = (big ? 13.5 : 8.2) * st, ry = (big ? 11.5 : 7.8) * (frame === 'atk' ? 1.05 : sq);
    const body = big ? '#6ad06a' : '#5cc95c';
    const bL = lt(body, 0.45), bD = dk(body, 0.32), bDD = dk(body, 0.5);
    const b1 = base - hop;
    blobFill(L, cx, b1, rx, ry, bD);
    blobFill(L, cx - 0.4, b1 - 1, rx - 0.8, ry - 0.8, body);
    // 배 그늘
    ell(L, cx + 1.5, b1 - 2.5, rx * 0.62, ry * 0.34, dk(body, 0.2));
    // 하이라이트
    ell(L, cx - rx * 0.36, b1 - ry * 1.35, rx * 0.24, ry * 0.16, bL);
    dot(L, cx - Math.round(rx * 0.5), b1 - Math.round(ry * 1.5), lt(bL, 0.5));
    dot(L, cx - Math.round(rx * 0.34), b1 - Math.round(ry * 1.64), '#ffffff');
    // 눈
    const eyY = Math.round(b1 - ry * 1.05);
    const eR = big ? 3 : 2;
    const exF = cx + Math.round(rx * 0.34), exB = cx - Math.round(rx * 0.4);
    // 먼쪽 눈 (작게)
    rect(L, exB, eyY, eR - 1, eR, '#ffffff'); dot(L, exB, eyY + 1, '#173022'); dot(L, exB, eyY, '#173022');
    // 앞쪽 눈 (크게)
    rect(L, exF, eyY - 1, eR + 1, eR + 1, '#ffffff');
    rect(L, exF + 1, eyY, eR, eR, '#173022'); dot(L, exF, eyY - 1, '#ffffff'); dot(L, exF + 2, eyY + 1, '#4a8a5a');
    if (frame === 'atkw') { rect(L, exF - 1, eyY - 2, eR + 3, 1, dk(body, 0.55)); rect(L, exB - 1, eyY - 2, eR, 1, dk(body, 0.55)); }
    // 입
    const my = eyY + (big ? 6 : 4);
    if (frame === 'atk' || frame === 'cast1') {
      ell(L, exF + 1, my + 1, big ? 3 : 2, big ? 2.4 : 1.8, '#1e3a22');
      dot(L, exF, my, '#5a9a5a');
    } else {
      line(L, exF - 2, my, exF + 2, my, dk(body, 0.55), 1);
      dot(L, exF + 2, my - 1, dk(body, 0.55));
    }
    if (big) {
      // 왕관
      const cc = '#ffd34d';
      const topY = Math.round(b1 - 2 * ry);
      rect(L, cx - 5, topY - 1, 10, 2, cc);
      for (const [ox, hh] of [[-5, 3], [-1, 4], [3, 3]]) {
        rect(L, cx + ox, topY - 1 - hh, 2, hh, cc);
        dot(L, cx + ox, topY - 1 - hh, lt(cc, 0.5));
      }
      dot(L, cx, topY - 1, '#e8434a');
      // 왕 눈썹
      rect(L, exF - 1, eyY - 3, eR + 3, 1, dk(body, 0.55)); rect(L, exB, eyY - 2, eR, 1, dk(body, 0.55));
      // 망토 자락
      poly(L, [[cx - rx + 2, b1 - ry * 1.1], [cx - rx - 4, b1 - 4], [cx - rx - 5, b1], [cx - rx + 3, b1 - 1]], '#b23030');
      dot(L, cx - rx - 3, b1 - 3, '#e05050');
    }
  }

  /* ══════════ 늑대 (4족, 3/4 측면 오른쪽) ══════════ */
  function drawWolf(L, a, frame) {
    const dx = frame === 'atk' ? 3 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const cx = 19 + dx;
    const bob = (frame === 'idle1' || frame === 'walk1' || frame === 'walk3') ? -1 : 0;
    const fur = '#4e4e62', furL = '#70708a', furD = '#34344a', furDD = '#242436';
    const mouth = frame === 'atk' || frame === 'cast1';
    const crouch = frame === 'atkw' ? 2 : 0;
    const y0 = bob + crouch;
    // 꼬리
    const tw = (frame === 'idle1' || frame === 'walk2') ? 1 : 0;
    line(L, cx - 8, 25 + y0, cx - 12, 22 + y0 - tw, furD, 3);
    line(L, cx - 12, 22 + y0 - tw, cx - 13, 17 + y0 - tw, fur, 3);
    dot(L, cx - 13, 15 + y0 - tw, furL); dot(L, cx - 11, 16 + y0 - tw, furD);
    // 먼쪽 다리 (어두움)
    const gait = frame === 'walk0' ? 2 : (frame === 'walk2' ? -2 : 0);
    const leg = (lx, sw, col, colD) => {
      const topY = 30 + y0;
      line(L, lx, topY, lx + sw, 38, colD, 3);
      rect(L, lx + sw - 1, 38, 4, 2, col);
      dot(L, lx + sw + 2, 39, colD);
    };
    leg(cx - 5 - gait, 0, furDD, furDD);     // 먼쪽 뒷다리
    leg(cx + 4 + gait, 0, furDD, furDD);     // 먼쪽 앞다리
    // 몸통
    ell(L, cx, 28 + y0, 9.5, 5.2, fur);
    ell(L, cx - 1, 26.5 + y0, 7.6, 3.2, furL);
    // 배 그늘
    for (let x = cx - 6; x <= cx + 6; x += 2) dot(L, x, 32 + y0, furD);
    // 등 털 갈기
    dot(L, cx - 5, 23 + y0, furD); dot(L, cx - 4, 22 + y0, furL); dot(L, cx - 2, 22 + y0, furD); dot(L, cx, 23 + y0, furL); dot(L, cx + 2, 22 + y0, furD);
    // 가까운 다리
    leg(cx - 7 + gait, 0, fur, furD);        // 가까운 뒷다리
    leg(cx + 2 - gait, 0, fur, furD);        // 가까운 앞다리
    // 목 갈기
    poly(L, [[cx + 4, 24 + y0], [cx + 7, 21 + y0], [cx + 9, 24 + y0], [cx + 8, 29 + y0], [cx + 4, 30 + y0]], fur);
    dot(L, cx + 6, 23 + y0, furL); dot(L, cx + 5, 26 + y0, furD); dot(L, cx + 7, 28 + y0, furL);
    // 머리
    const hx = cx + 9, hy = 23 + y0;
    ell(L, hx, hy, 5.4, 4.8, fur);
    ell(L, hx - 1, hy - 1.5, 3.6, 2.4, furL);
    // 주둥이
    poly(L, [[hx + 3, hy - 1], [hx + 9, hy + 1], [hx + 9, hy + 3], [hx + 4, hy + 3.5]], fur);
    rect(L, hx + 8, hy + 1, 2, 1, fur);
    dot(L, hx + 9, hy + 1, '#17121f'); dot(L, hx + 9, hy + 2, '#17121f');
    // 입 / 이빨
    if (mouth) {
      poly(L, [[hx + 4, hy + 3], [hx + 9, hy + 3], [hx + 7, hy + 6], [hx + 4, hy + 4]], '#3a1418');
      dot(L, hx + 5, hy + 3, '#fff6e8'); dot(L, hx + 7, hy + 3, '#fff6e8');
      dot(L, hx + 6, hy + 5, '#fff6e8'); dot(L, hx + 5, hy + 5, '#ff6a5a');
    } else {
      line(L, hx + 4, hy + 3, hx + 9, hy + 3, furD, 1);
      dot(L, hx + 6, hy + 3, '#fff6e8');
    }
    // 이빨 (송곳니)
    dot(L, hx + 7, hy + 4, '#fff6e8');
    // 귀
    poly(L, [[hx - 3, hy - 3], [hx - 4, hy - 8], [hx - 1, hy - 4]], fur);
    dot(L, hx - 3, hy - 5, furD);
    poly(L, [[hx + 1, hy - 4], [hx + 2, hy - 9], [hx + 4, hy - 4]], fur);
    dot(L, hx + 2, hy - 6, '#c05555');
    // 눈 (붉게)
    rect(L, hx + 1, hy - 2, 2, 2, '#ff5a4a'); dot(L, hx + 1, hy - 2, '#ffe0c0'); dot(L, hx + 2, hy - 1, '#a82020');
    rect(L, hx - 4, hy - 1, 1, 2, '#e84a3a');
    if (frame === 'atkw') { rect(L, hx + 1, hy - 3, 3, 1, furDD); }
  }

  /* ══════════ 박쥐 (날개짓, 공중 부양) ══════════ */
  function drawBat(L, a, frame) {
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : 0);
    const hover = (frame === 'idle1' || frame === 'walk1' || frame === 'walk3') ? -2 : 0;
    const cx = 21 + dx, cy = 21 + hover;
    const up = (frame === 'idle0' || frame === 'walk0' || frame === 'walk2' || frame === 'atkw' || frame === 'cast0');
    const mem = '#5a4a6a', memD = '#3a2c4a', memL = '#8a78a0', body = '#4a3a5a', bodyL = '#6a5a80';
    // 날개 (양쪽)
    const wy = up ? -5 : 3;
    // 왼쪽(뒤) 날개
    poly(L, [[cx - 2, cy - 1], [cx - 8, cy + wy - 3], [cx - 12, cy + wy - 1], [cx - 10, cy + wy + 3], [cx - 13, cy + wy + 5], [cx - 8, cy + wy + 4], [cx - 8, cy + wy + 7], [cx - 4, cy + 3], [cx - 2, cy + 2]], mem);
    line(L, cx - 2, cy, cx - 11, cy + wy - 1, memD, 1);
    line(L, cx - 2, cy + 1, cx - 12, cy + wy + 4, memD, 1);
    dot(L, cx - 11, cy + wy, memL); dot(L, cx - 7, cy + wy - 2, memL);
    // 오른쪽(앞) 날개
    poly(L, [[cx + 2, cy - 1], [cx + 8, cy + wy - 3], [cx + 12, cy + wy - 2], [cx + 10, cy + wy + 2], [cx + 13, cy + wy + 4], [cx + 8, cy + wy + 4], [cx + 8, cy + wy + 7], [cx + 4, cy + 2], [cx + 2, cy + 1]], memD);
    line(L, cx + 2, cy, cx + 11, cy + wy - 1, '#2a2038', 1);
    line(L, cx + 2, cy + 1, cx + 12, cy + wy + 3, '#2a2038', 1);
    dot(L, cx + 9, cy + wy - 1, mem);
    // 몸통
    ell(L, cx, cy, 3.6, 4.2, body);
    ell(L, cx - 1, cy - 1, 2.2, 2.6, bodyL);
    // 귀
    poly(L, [[cx - 3, cy - 3], [cx - 5, cy - 7], [cx - 1, cy - 4]], body);
    poly(L, [[cx + 1, cy - 4], [cx + 2, cy - 8], [cx + 4, cy - 3]], body);
    dot(L, cx + 2, cy - 5, '#c05555');
    // 눈
    rect(L, cx + 1, cy - 2, 2, 1, '#ffd35a'); dot(L, cx + 1, cy - 2, '#ffffff');
    dot(L, cx - 2, cy - 2, '#e8b84a'); rect(L, cx - 1, cy - 2, 1, 2, '#e8b84a');
    // 이빨
    if (frame === 'atk' || frame === 'cast1') {
      rect(L, cx - 1, cy + 2, 4, 2, '#2a1018');
      dot(L, cx, cy + 2, '#fff6e8'); dot(L, cx + 2, cy + 2, '#fff6e8');
    } else {
      dot(L, cx, cy + 2, '#fff6e8'); dot(L, cx + 2, cy + 2, '#fff6e8');
    }
    // 발톱
    dot(L, cx - 1, cy + 5, '#2a2038'); dot(L, cx + 2, cy + 5, '#2a2038');
  }

  /* ══════════ 프레임 렌더 진입점 ══════════ */
  const EDEF = {
    goblin: { weapon: 'club', name: '고블린', art: { h: 23, build: 'chibi', skin: '#7fbf4d', skinD: '#4d7f2c', eye: '#ffe14a', brow: 'angry', hs: 'none', ears: 'goblin', earCol: '#7fbf4d', c1: '#8a5a34', c2: '#5a3320', c3: '#c8a050', body: 'cloth', wcol: '#8a6a4a', wcol2: '#c8a050', mouthSmile: false } },
    skeleton: { weapon: 'sword', name: '해골병사', art: { h: 27, build: 'slim', skin: '#e8e2cf', skinD: '#a39c85', glow: '#ff6a4a', hs: 'none', skull: true, c1: '#6b7488', c2: '#454c5e', c3: '#c8b88a', body: 'bone', armor: '#5a6378', shoulder: '#6b7488', wcol: '#c8d2e2', wcol2: '#a39c85' } },
    imp: { weapon: 'orb', name: '임프', art: { h: 22, build: 'chibi', skin: '#e8543a', skinD: '#a63222', eye: '#fff3c4', glow: '#fff3c4', brow: 'angry', hs: 'none', horns: '#ffd35a', wings: { t: 'bat', c1: '#a63222', c2: '#6a1a10' }, tail: 'dragon', tailCol: '#a63222', c1: '#a63222', c2: '#6a1a10', c3: '#ffd35a', body: 'cloth', wcol: '#ff7a2a', wcol2: '#ffe27a', blush: false } },
    skelCap: { weapon: 'great', name: '해골 대장', art: { h: 42, build: 'bulky', skin: '#e8e2cf', skinD: '#a39c85', glow: '#8ff7ff', hs: 'none', c1: '#4a5068', c2: '#232838', c3: '#e0b04a', body: 'bone', helm: '#3c4358', hg: 'horn', horns: '#e0b04a', cape: '#7a1f22', capeLen: 0.95, shoulder: '#4a5068', armor: '#3c4358', wcol: '#dfe6f2', wcol2: '#e0b04a' } },
    lavaLord: { weapon: 'none', name: '용암 군주', art: { h: 46, build: 'golem', skin: '#5a3427', skinD: '#2a1410', glow: '#ffd34d', hs: 'none', horns: '#5a3427', hornBig: true, c1: '#5a3427', c2: '#3a201a', c3: '#ff7a2a', body: 'rock', shoulder: '#6a3c2c', aura: '#ff7a2a', wcol: '#5a3427', emblem: '#ff7a2a' } },
    stoneGolemF: { weapon: 'none', name: '바위 골렘', art: { h: 40, build: 'golem', skin: '#8a8a7a', skinD: '#5a5a50', glow: '#ffd35a', hs: 'none', c1: '#7a7a70', c2: '#5a5a52', c3: '#c8a050', body: 'rock', shoulder: '#8f8f80', beltMoss: '#6a8a4a' } }
  };

  /* ══════════ 정면(도감 · 초상화) HD-2D 도트 렌더 ══════════
     전장의 3/4 측면 포즈와 별도로, 카메라(유저)를 정면으로 바라보는
     스탠딩 포즈. 같은 44×42 그리드·같은 팔레트·같은 종족 실루엣을
     좌우 대칭으로 재구성한다. */
  function frontGeo(a, frame, B) {
    const bob = frame === 'front1' ? -1 : 0;
    const legTop = FEET - B.lH + 1;
    const torsoBot = legTop, torsoTop = torsoBot - B.tH;
    const shoulderY = torsoTop + 1 + bob;
    const headTop = torsoTop - B.hH + bob, headBot = torsoTop - 1 + bob;
    const tW = B.tW, tL = Math.floor(21.5 - tW / 2), tR = tL + tW - 1;
    const hW = B.hW, hL = Math.floor(21.5 - hW / 2), hR = hL + hW - 1;
    const g = {
      B, bob, legTop, torsoBot, torsoTop, shoulderY, headTop, headBot,
      tL, tR, hL, hR, tW, hW,
      cx: (tL + tR + 1) / 2, hx: (hL + hR + 1) / 2,
      headCy: (headTop + headBot + 1) / 2,
      shY: shoulderY + 2,
      eL: hL + 3, eR: hR - 4
    };
    g.ey = Math.floor(g.headCy) - 1;
    return g;
  }

  function frontCape(L, a, g) {
    if (!a.cape) return;
    const cape = a.cape, len = a.capeLen == null ? 0.78 : a.capeLen;
    const top = g.shoulderY - 1 + g.bob;
    const bot = Math.min(FEET - 1, g.shoulderY + 6 + Math.round(len * 16));
    const halfT = Math.ceil(g.B.tW / 2) - 1;
    const halfB = halfT + 2 + Math.round(len * 2);
    const c = Math.floor(g.cx);
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / Math.max(1, bot - top);
      const hw = Math.round(halfT + (halfB - halfT) * t);
      const wave = (y >= bot - 1 && (y & 1)) ? 1 : 0;
      const xl = c - hw, xr = c + hw - 1 + wave;
      for (let x = xl; x <= xr; x++) {
        let col = cape;
        if (x === xl || x === xr) col = dk(cape, 0.42);
        else if (x === xl + 1 || x === xr - 1) col = dk(cape, 0.22);
        else if (y <= top + 1) col = lt(cape, 0.26);
        else if (y >= bot - 1) col = dk(cape, 0.24);
        else if (x === c - 1 || x === c) col = dk(cape, 0.12);
        dot(L, x, y, col);
      }
    }
  }

  function frontWings(L, a, g) {
    const wg = a.wings; if (!wg) return;
    const type = wg.t || 'feather';
    const c1 = wg.c1 || '#ffffff', c2 = wg.c2 || dk(c1, 0.35);
    const c1d = dk(c1, 0.3), c1l = lt(c1, 0.45);
    const ay = g.shoulderY + 2;
    for (const s of [-1, 1]) {
      const bx = g.cx + s * (g.B.tW / 2 + 0.5), by = ay;
      const X = (px) => bx + s * px, Y = (py) => by + py;
      const shape = type === 'feather'
        ? [[0, 0], [2, -5], [5, -10], [9, -13], [12, -12], [10, -8], [12, -6], [9, -5], [10, -1], [6, -1], [5, 3], [1, 2]]
        : type === 'bat'
          ? [[0, 0], [3, -5], [8, -8], [7, -4], [11, -3], [8, -1], [10, 3], [6, 2], [5, 5], [2, 2]]
          : [[0, 1], [2, -4], [7, -7], [6, -3], [9, -1], [6, 1], [6, 4], [2, 2]];
      poly(L, shape.map(p => [X(p[0]), Y(p[1])]), c1);
      line(L, X(1), Y(-1), X(9), Y(-11), c2, 1);
      line(L, X(3), Y(-4), X(10), Y(-6), c2, 1);
      line(L, X(3), Y(-1), X(7), Y(-1), c1d, 1);
      dot(L, X(8), Y(-12), c1l); dot(L, X(6), Y(-9), c1l); dot(L, X(9), Y(-4), c1l);
    }
  }

  function frontTail(L, a, g) {
    if (!a.tail || a.tail === 'mer') return;
    const col = a.tailCol || a.c1 || '#4a8a6a', col2 = a.tailCol2 || lt(col, 0.35);
    if (a.tail === 'cat') {
      const bx = Math.floor(g.cx + g.B.tW / 2) + 1, by = g.legTop + 1;
      line(L, bx, by, bx + 2, by - 1, col, 2);
      line(L, bx + 2, by - 1, bx + 5, by - 4, col, 2);
      line(L, bx + 5, by - 4, bx + 5, by - 9, col, 2);
      line(L, bx + 5, by - 9, bx + 3, by - 12, lt(col, 0.35), 1);
      dot(L, bx + 2, by - 12, lt(col, 0.55));
      dot(L, bx + 4, by - 5, col2);
    } else if (a.tail === 'fox9') {
      const n = Math.min(3, Math.ceil((a.tailN || 3) / 2));
      for (const s of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          const baseX = g.cx + s * (g.B.tW / 2 + 1.2 + i * 1.6);
          const baseY = g.legTop - 2;
          const tipX = g.cx + s * (g.B.tW / 2 + 4 + i * 3.2);
          const tipY = g.shoulderY - 2 - i * 2.4;
          const midX = (baseX + tipX) / 2 + s * 2.0, midY = (baseY + tipY) / 2 + 1.5;
          ell(L, midX, midY, 2.7, 4.4, i % 2 ? col : col2);
          ell(L, tipX, tipY, 2.3, 3.6, i % 2 ? col2 : col);
          ell(L, tipX, tipY - 3, 1.5, 1.7, lt(col, 0.8));
          dot(L, tipX, tipY - 5, '#ffffff');
          dot(L, midX + s * 1, midY + 1, lt(col, 0.3));
        }
      }
    } else { // dragon
      const bx = Math.floor(g.cx + g.B.tW / 2), by = g.legTop + 2;
      line(L, bx, by, bx + 4, by + 2, col, 3);
      line(L, bx + 4, by + 2, bx + 8, by + 1, col, 2);
      line(L, bx + 8, by + 1, bx + 10, by - 3, col, 2);
      line(L, bx + 10, by - 3, bx + 9, by - 7, col2, 2);
      dot(L, bx + 9, by - 8, col2);
      dot(L, bx + 5, by, col2); dot(L, bx + 8, by - 2, col2);
    }
  }

  function frontQuiver(L, a, g, P) {
    if (!a.quiver) return;
    const bx = g.tL + 1, by = g.shoulderY + 1;
    line(L, bx, by, bx - 3, by - 5, '#7a5634', 2);
    dot(L, bx - 4, by - 6, '#e8e0d0'); dot(L, bx - 2, by - 6, '#e8e0d0');
    dot(L, bx - 3, by - 7, '#e8e0d0');
  }

  function frontHairBack(L, a, g, P) {
    const hs = a.hs || 'short';
    if (hs !== 'long' && hs !== 'flow' && hs !== 'pony' && hs !== 'twin') return;
    const bot = g.shoulderY + (hs === 'flow' ? 5 : 3);
    if (hs === 'pony') {
      const sx = Math.floor(g.hx + g.B.hW / 2 - 1), sy = g.headCy - 2;
      line(L, sx, sy, sx + 4, sy + 2, P.hair, 2);
      line(L, sx + 4, sy + 2, sx + 5, sy + 7, P.hair, 2);
      line(L, sx + 5, sy + 7, sx + 4, sy + 11, P.hair, 1);
      dot(L, sx + 4, sy + 12, P.hair2);
    }
    if (hs === 'twin') {
      for (const s of [-1, 1]) {
        const bx = g.cx + s * (g.B.hW / 2 + 1.4), by = g.headCy + 1;
        line(L, bx, by, bx + s * 1.6, by + 4, P.hair, 2);
        line(L, bx + s * 1.6, by + 4, bx + s * 1.2, by + 9, P.hair, 2);
        dot(L, bx + s * 1.2, by + 10, P.hair2);
        dot(L, bx, by - 1, P.c3);
      }
    }
    if (hs === 'long' || hs === 'flow' || hs === 'twin') {
      const len = hs === 'flow' ? 2 : 0;
      for (let y = g.headTop + 2; y <= bot + len; y++) {
        const t = (y - g.headTop) / Math.max(1, bot + len - g.headTop);
        const hw = Math.round((g.B.hW / 2 + 1.6) * (0.86 + t * 0.16));
        const xl = Math.floor(g.cx - hw), xr = Math.floor(g.cx + hw) - 1;
        for (let x = xl; x <= xr; x++) {
          dot(L, x, y, (x === xl || x === xr) ? P.hairD : (x > g.cx ? dk(P.hair, 0.15) : P.hair));
        }
      }
      if (hs === 'flow') {
        dot(L, Math.floor(g.cx - g.B.hW / 2 - 1), g.shoulderY + 2, P.hair2);
        dot(L, Math.floor(g.cx + g.B.hW / 2 + 1), g.shoulderY + 3, P.hair2);
      }
    }
  }

  function frontScarfTail(L, a, g) {
    if (!a.scarf) return;
    const sc = a.scarf;
    const y0 = g.shoulderY - 1 + g.bob;
    const bx = Math.floor(g.cx + g.B.tW / 2);
    line(L, bx, y0, bx + 3, y0 + 2, sc, 2);
    line(L, bx + 3, y0 + 2, bx + 5, y0 + 1, dk(sc, 0.25), 2);
    dot(L, bx + 6, y0 + 1, lt(sc, 0.3));
  }

  function frontCollar(L, a, g) {
    if (!a.collar) return;
    const cc = a.collar;
    for (const s of [-1, 1]) {
      const bx = g.cx + s * (g.B.hW / 2 + 0.2), by = g.torsoTop + 1;
      poly(L, [[bx, by], [bx + s * 4, by - 2], [bx + s * 5, g.headCy - 2], [bx + s * 1.5, g.headCy + 1], [bx - s * 2, by]], s > 0 ? dk(cc, 0.18) : cc);
      line(L, bx + s * 1, by - 1, bx + s * 4.4, g.headCy - 1, lt(cc, 0.3), 1);
    }
  }

  function frontLegs(L, a, g, P) {
    const B = g.B, body = a.body || 'armor';
    if (body === 'robe' || a.robe) { frontSkirt(L, a, g, P); return; }
    const legCol = body === 'plate' ? P.armor : ((body === 'scale' || body === 'dragon') ? P.c1 : P.c2);
    const bootCol = body === 'plate' ? dk(P.c1, 0.35) : '#3b2a22';
    const w = B.lW, gap = 2;
    const total = w * 2 + gap;
    const x0 = Math.round(g.cx - total / 2);
    const lx = x0, rx = x0 + w + gap;
    const drawOne = (x1, isRight) => {
      for (let y = g.legTop; y <= FEET; y++) {
        for (let i = 0; i < w; i++) {
          const x = x1 + i;
          let c = legCol;
          if (i === 0) c = lt(legCol, 0.16);
          else if (i === w - 1) c = dk(legCol, 0.3);
          if (y >= FEET - 2) c = (i === w - 1) ? dk(bootCol, 0.3) : (i === 0 ? lt(bootCol, 0.14) : bootCol);
          if (y === FEET) c = (i === w - 1) ? dk(bootCol, 0.3) : (i === 0 ? lt(bootCol, 0.1) : bootCol);
          dot(L, x, y, c);
        }
      }
      rect(L, isRight ? x1 + w : x1 - 1, FEET, 1, 1, dk(bootCol, 0.3));
      if (body === 'plate') {
        const mx = x1 + Math.floor(w / 2);
        dot(L, mx, g.legTop + 2, P.c3); dot(L, mx, g.legTop + 3, P.c3l);
      }
    };
    drawOne(lx, false); drawOne(rx, true);
  }

  function frontSkirt(L, a, g, P) {
    const hem = P.c1, hemD = P.c1d, trim = a.sash || P.c3;
    const top = g.torsoBot - 1, bot = FEET - 1;
    const halfT = g.B.tW / 2, halfB = g.B.tW / 2 + 2.5;
    const n = bot - top;
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / Math.max(1, n);
      const hw = Math.round(halfT + (halfB - halfT) * t);
      const xl = Math.floor(g.cx - hw), xr = Math.floor(g.cx + hw) - 1;
      for (let x = xl; x <= xr; x++) {
        let c = (a.skirt && y > top + n * 0.55) ? a.skirt : hem;
        if (x === xl || x === xr) c = dk(c, 0.25);
        else if (x === xl + 1) c = hemD;
        else if (x === Math.round(g.cx) - 1 || x === Math.round(g.cx)) c = dk(c, 0.15);
        else if (x === xl + Math.round((xr - xl) * 0.28) || x === xl + Math.round((xr - xl) * 0.72)) c = dk(c, 0.1);
        if (y === bot) c = trim;
        else if (y === top) c = a.sash || P.c2;
        dot(L, x, y, c);
      }
    }
    const cxI = Math.round(g.cx);
    rect(L, cxI - 4, FEET, 2, 1, '#3b2a22');
    rect(L, cxI + 2, FEET, 2, 1, '#2c1e18');
    ell(L, g.cx, FEET - 1, 3.2, 1, P.c2d);
  }

  function frontMerTail(L, a, g, P) {
    const col = a.tailCol || '#4fb7ff', col2 = a.tailCol2 || dk(col, 0.3), colL = lt(col, 0.4);
    const top = g.torsoBot - 1;
    const n = FEET - top;
    for (let y = top; y <= FEET; y++) {
      const t = (y - top) / n;
      let hw;
      if (t < 0.42) hw = 4.5 - t * 4.2;
      else if (t < 0.80) hw = 2.6 - (t - 0.42) * 4.4;
      else hw = 1.1 + (t - 0.80) * 22;
      hw = Math.max(0.9, hw);
      const xl = Math.floor(g.cx - hw), xr = Math.floor(g.cx + hw) - 1;
      for (let x = xl; x <= xr; x++) {
        const isFin = t >= 0.80;
        if (isFin && y >= FEET - 1 && Math.abs(x + 0.5 - g.cx) < 1) continue;   // 지느러미 가운데 홈
        let c = col;
        if (isFin) c = ((x + y) & 1) ? col2 : col;
        else if (x === xl) c = colL;
        else if (x === xr) c = col2;
        else if (((x + y) % 3) === 0) c = col2;
        else if (((x - y) % 5) === 0) c = colL;
        if (isFin && (x === xl || x === xr)) c = colL;
        dot(L, x, y, c);
      }
    }
    for (const s of [-1, 1]) {
      const bx = g.cx + s * 4.4;
      poly(L, [[bx, top + 1], [bx + s * 3.2, top], [bx + s * 2.6, top + 3.2], [bx, top + 2]], col2);
      dot(L, bx + s * 2.6, top, colL);
    }
  }

  function frontTorso(L, a, g, P, sp) {
    const body = a.body || 'armor';
    const tT = g.torsoTop, tB = g.torsoBot - 1;
    const c1 = P.c1, c2 = P.c2, c3 = P.c3;
    const w = g.tR - g.tL + 1, rows = tB - tT + 1;
    const cxI = Math.floor(g.cx - 0.5);
    for (let y = tT; y <= tB; y++) for (let x = g.tL; x <= g.tR; x++) {
      let c = c1;
      if (x === g.tL) c = lt(c1, 0.16);
      else if (x === g.tR) c = P.c1d;
      else if (y === tB) c = P.c1d;
      dot(L, x, y, c);
    }
    if (body === 'plate' || body === 'armor') {
      const pw = w - 4, px = g.tL + 2, py = tT + 1, ph = Math.max(4, Math.round(rows * 0.55));
      rect(L, px, py, pw, ph, P.armor);
      rect(L, px, py, pw, 1, lt(P.armor, 0.45));
      rect(L, px + pw - 1, py + 1, 1, ph - 1, dk(P.armor, 0.3));
      rect(L, cxI, py + 1, 2, ph - 1, dk(P.armor, 0.12));
      dot(L, px + 1, py + 1, lt(P.armor, 0.28));
      rect(L, g.tL + 1, tB - 1, w - 2, 2, '#2a2233');
      rect(L, cxI - 1, tB - 1, 4, 2, c3);
      dot(L, cxI, tB - 1, P.c3l);
      rect(L, g.tL + 1, tB + 1, 2, 2, P.c1d); rect(L, g.tR - 2, tB + 1, 2, 2, P.c1d);
    } else if (body === 'cloth') {
      rect(L, cxI, tT + 1, 2, rows - 2, c3);
      rect(L, cxI - 1, tT + 1, 1, rows - 2, P.c1l);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, cxI - 1, tB - 1, 4, 2, c3);
    } else if (body === 'leather') {
      line(L, g.tL + 2, tT + 1, g.tR - 2, tB - 3, c2, 2);
      line(L, g.tL + 2, tT + 2, g.tR - 3, tB - 2, P.c1l, 1);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, '#2a2233');
      rect(L, cxI - 1, tB - 1, 4, 2, c3);
      dot(L, cxI, tB - 1, P.c3l);
      dot(L, g.tR - 4, tT + 3, c3); dot(L, g.tL + 3, tT + 3, c3);
    } else if (body === 'scale') {
      for (let y = tT + 1; y <= tB - 1; y++) for (let x = g.tL + 1; x <= g.tR - 1; x++) {
        if (((x + y) % 3) === 0) dot(L, x, y, P.c1l);
        else if (((x + y) % 3) === 1 && (y - tT) % 2 === 0) dot(L, x, y, dk(c1, 0.18));
      }
      rect(L, g.tL + 3, tT + 1, w - 6, Math.max(4, Math.round(rows * 0.45)), P.armor);
      rect(L, g.tL + 3, tT + 1, w - 6, 1, lt(P.armor, 0.4));
      if (a.belly) {
        const bw = Math.max(3, w - 8);
        rect(L, cxI - Math.floor(bw / 2), tT + Math.round(rows * 0.5), bw, rows - Math.round(rows * 0.5) - 2, a.belly);
        dot(L, cxI, tT + Math.round(rows * 0.5) + 2, dk(a.belly, 0.2));
      }
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, cxI - 1, tB - 1, 4, 2, c3);
    } else if (body === 'dragon') {
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, cxI - 1, tB - 1, 4, 2, c3);
    } else if (body === 'bone') {
      rect(L, g.tL + 1, tT, w - 2, rows, c2);
      for (let y = tT + 1; y <= tB - 2; y += 2) {
        rect(L, g.tL + 2, y, w - 4, 1, a.armor || P.skin);
        dot(L, g.tL + 2, y, P.skinD); dot(L, g.tR - 2, y, P.skinD);
      }
      rect(L, cxI, tT, 2, rows, P.skin);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c3);
    } else {
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, cxI - 1, tB - 1, 4, 2, c3);
    }
    if (a.scarf) {
      rect(L, g.tL + 2, tT - 1, w - 4, 2, a.scarf);
      dot(L, g.tL + 2, tT - 1, lt(a.scarf, 0.3)); dot(L, g.tR - 3, tT - 1, lt(a.scarf, 0.3));
      rect(L, g.tL + 3, tT, w - 6, 1, dk(a.scarf, 0.22));
    }
    if (a.emblem) { rect(L, cxI, tT + 3, 2, 2, a.emblem); dot(L, cxI, tT + 3, lt(a.emblem, 0.5)); }
    else if (!a.scarf) { rect(L, cxI, tT + 2, 2, 2, c3); dot(L, cxI, tT + 2, P.c3l); }
    if (a.quiver) line(L, g.tR - 2, tT + 1, g.tL + 2, tB - 2, '#5a3a22', 1);
    // 양쪽 견갑
    if (sp !== 'golem' && sp !== 'robot' && sp !== 'pumpkin' && sp !== 'dragonlet' && sp !== 'mer' && !a.veil) {
      const big = g.B.tW >= 12;
      const shc = P.shoulder;
      for (const s of [-1, 1]) {
        const ex = (s < 0 ? g.tL : g.tR) + s * 0.5;
        ell(L, ex, tT + 1, big ? 3.2 : 2.4, big ? 2.6 : 2.1, shc);
        dot(L, ex - 1, tT - 1, lt(shc, 0.4)); dot(L, ex, tT - 1, lt(shc, 0.25));
        dot(L, ex, tT + 2, dk(shc, 0.35));
        if (g.B.tW >= 14) { dot(L, ex + s, tT - 3, P.c3); dot(L, ex + s, tT - 2, P.c3l); }
      }
    }
  }

  function frontWeapon(L, a, g, P, sp, def) {
    const wt = a.weapon || (def && def.weapon) || 'sword';
    const cls = weaponClass(wt);
    const B = g.B, armW = B.tW >= 13 ? 4 : (B.tW <= 9 ? 2 : 3);
    const sleeve = a.body === 'bone' ? P.skin : P.c1;
    const sleeveD = dk(sleeve, 0.32);
    const handCol = a.gloves || P.skin;
    const lSX = g.tL + 1, lSY = g.shY - 1;
    const rSX = g.tR - 1, rSY = g.shY - 1;
    const restLX = g.tL - 1, restRX = g.tR + 1;
    const restY = g.torsoBot - 2;
    if (a.dual) {
      const hx = restLX - 1, hy = restY - 2;
      drawArmTo(L, lSX, lSY, hx, hy, sleeve, sleeveD, handCol, armW);
      drawWeaponAt(L, 'dagger', 'dagger', hx, hy, -2.08, a, P);
      const hx2 = restRX + 1, hy2 = restY - 2;
      drawArmTo(L, rSX, rSY, hx2, hy2, sleeve, sleeveD, handCol, armW);
      drawWeaponAt(L, 'dagger', 'dagger', hx2, hy2, -1.06, a, P);
      return;
    }
    if (wt === 'none') {
      drawArmTo(L, lSX, lSY, restLX, restY, sleeve, sleeveD, handCol, armW);
    } else if (cls === 'melee' && wt !== 'spear') {
      const hx = (wt === 'sword' || wt === 'dagger') ? restLX : restLX - 1;
      const hy = restY - 2;
      drawArmTo(L, lSX, lSY, hx, hy, sleeve, sleeveD, handCol, armW);
      const ang = wt === 'great' ? -1.78 : wt === 'hammer' ? -1.66 : wt === 'dagger' ? -2.0 : -1.72;
      drawWeaponAt(L, wt, wt, hx, hy, ang, a, P);
    } else if (wt === 'spear') {
      const hx = restLX - 1, hy = restY - 1;
      drawArmTo(L, lSX, lSY, hx, hy, sleeve, sleeveD, handCol, armW);
      drawWeaponAt(L, 'spear', 'spear', hx, hy, -Math.PI / 2, a, P);
      line(L, hx, hy + 4, hx, FEET - 2, '#6a4a2a', 1);
      line(L, hx + 1, hy + 4, hx + 1, FEET - 2, dk('#6a4a2a', 0.35), 1);
    } else if (cls === 'bow') {
      const hx = restLX - 2, hy = restY - 1;
      drawArmTo(L, lSX, lSY, hx + 1, hy, sleeve, sleeveD, handCol, armW);
      const bw = P.wcol2, bwL = lt(P.wcol2, 0.45), bwD = dk(P.wcol2, 0.3), stg = '#e8e0d0';
      const topY = hy - 8, botY = hy + 8;
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, yy = topY + (botY - topY) * t;
        const bulge = Math.round(4.2 * (1 - Math.sin(t * Math.PI)));
        dot(L, hx + bulge, yy, (t < 0.12 || t > 0.88) ? bwL : bw);
        dot(L, hx + bulge + 1, yy, bwD);
      }
      line(L, hx + 4, topY, hx + 4, botY, stg, 1);
      dot(L, hx, Math.round(hy), P.c3); dot(L, hx + 1, Math.round(hy), bwL);
    } else if (cls === 'gun') {
      const hx = restLX, hy = restY - 3;
      drawArmTo(L, lSX, lSY, hx, hy + 1, sleeve, sleeveD, handCol, armW);
      const ang = -2.25;
      const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
      const X = (t, o) => hx + dx * t + px * (o || 0), Y = (t, o) => hy + dy * t + py * (o || 0);
      const mtl = '#6a6a7a', mtlL = '#a8a8b8', wd = '#5a3a22', gd = P.wcol2;
      rect(L, Math.round(X(-2, 0)) - 1, Math.round(Y(-2, 0)) + 1, 2, 4, wd);
      line(L, X(0, 0), Y(0, 0), X(5, 0), Y(5, 0), mtl, 3);
      line(L, X(0, -1), Y(0, -1), X(4, -1), Y(4, -1), mtlL, 1);
      ell(L, X(2.5, 0), Y(2.5, 0), 1.6, 1.6, gd);
      dot(L, Math.round(X(2.5, 0)), Math.round(Y(2.5, 0)), '#fff6c0');
      line(L, X(5, 0), Y(5, 0), X(11, 0), Y(11, 0), '#c8c8d4', 2);
      line(L, X(5, -1), Y(5, -1), X(11, -1), Y(11, -1), '#f0f0f8', 1);
      dot(L, Math.round(X(12, 0)), Math.round(Y(12, 0)), P.wcol);
      dot(L, Math.round(X(1, 1)), Math.round(Y(1, 1)), mtl);
    } else if (wt === 'staff') {
      const hx = restLX - 1, hy = restY - 3;
      const orbCol = P.wcol, orbL = lt(P.wcol, 0.6), orbD = dk(P.wcol, 0.35), orbG = P.wcol2;
      drawArmTo(L, lSX, lSY, hx, hy, sleeve, sleeveD, handCol, armW);
      const topY = g.headTop + 2, botY = FEET - 1;
      line(L, hx, botY, hx, topY, '#4a2f1e', 2);
      line(L, hx - 1, botY, hx - 1, topY, '#7a5232', 1);
      const tx = hx, ty = topY - 3;
      rect(L, tx - 1, ty - 1, 3, 3, orbD);
      rect(L, tx - 1, ty - 1, 2, 2, orbG);
      dot(L, tx, ty, orbCol); dot(L, tx - 1, ty - 1, orbL);
      dot(L, tx - 3, ty, orbCol); dot(L, tx + 1, ty, orbCol); dot(L, tx, ty - 2, orbL); dot(L, tx, ty + 2, orbCol);
      dot(L, tx, ty, '#ffffff');
      dot(L, tx - 2, ty - 2, orbL); dot(L, tx + 1, ty - 2, orbL); dot(L, tx + 2, ty, orbCol);
    } else if (wt === 'orb') {
      const hx = restLX - 1, hy = restY - 4;
      const orbCol = P.wcol, orbL = lt(P.wcol, 0.6), orbD = dk(P.wcol, 0.4), orbG = P.wcol2;
      drawArmTo(L, lSX, lSY, hx, hy, sleeve, sleeveD, handCol, armW);
      dot(L, hx + 1, hy - 1, handCol); dot(L, hx - 1, hy - 1, handCol);
      const ox = hx - 1, oy = hy - 5;
      ell(L, ox, oy, 2.6, 2.6, orbD);
      ell(L, ox, oy, 2.0, 2.0, orbCol);
      dot(L, Math.round(ox) - 1, Math.round(oy) - 1, '#ffffff');
      dot(L, Math.round(ox) + 1, Math.round(oy) + 1, orbD);
      dot(L, Math.round(ox) + 1, Math.round(oy) - 1, orbL);
      dot(L, ox + 3, oy, orbG); dot(L, ox - 3, oy, orbCol); dot(L, ox, oy - 3, orbL); dot(L, ox, oy + 3, orbCol);
    }
    // ── 오른팔(보조 장비, 화면 오른쪽 = 캐릭터 왼손) ──
    if (a.offhand === 'shieldBig' || a.offhand === 'shield') {
      const big = a.offhand === 'shieldBig';
      const sc = a.shieldCol || '#5f8fc0', sl = lt(sc, 0.55), sd = dk(sc, 0.3);
      const cx2 = Math.round(g.tR - 1), cy2 = restY - 1;
      const hw = big ? 4 : 3, hh = big ? 6 : 5;
      drawArmTo(L, rSX, rSY, cx2 + 1, cy2, sleeve, sleeveD, handCol, armW);
      for (let y = -hh; y <= hh; y++) {
        const w2 = y > hh * 0.25 ? Math.max(1, Math.round(hw * (1 - (y - hh * 0.25) / (hh * 0.78)))) : hw;
        for (let x = cx2 - w2; x <= cx2 + w2; x++) {
          let c = sc;
          if (y === -hh) c = sl;
          else if (y >= hh - 1) c = sd;
          else if (x === cx2 - w2) c = sl;
          else if (x === cx2 + w2) c = sd;
          dot(L, x, y + cy2, c);
        }
      }
      rect(L, cx2 - 2, cy2 - 2, 5, 5, P.c3);
      dot(L, cx2, cy2, lt(P.c3, 0.55)); dot(L, cx2 - 2, cy2 - 2, lt(P.c3, 0.4)); dot(L, cx2, cy2 - 1, '#fff8e0');
    } else if (a.offhand === 'fan') {
      const fc = a.fanCol || '#ff9ac0';
      const fx0 = restRX - 1, fy0 = restY - 4;
      drawArmTo(L, rSX, rSY, fx0, fy0, sleeve, sleeveD, handCol, armW);
      const a0 = -2.5, a1 = -0.62, rad = 6.4;
      const pts = [[fx0, fy0]];
      for (let i = 0; i <= 6; i++) { const aa = a0 + (a1 - a0) * (i / 6); pts.push([fx0 + Math.cos(aa) * rad, fy0 + Math.sin(aa) * rad]); }
      poly(L, pts, lt(fc, 0.16));
      for (let i = 0; i <= 6; i++) {
        const aa = a0 + (a1 - a0) * (i / 6);
        line(L, fx0, fy0, fx0 + Math.cos(aa) * rad, fy0 + Math.sin(aa) * rad, i % 2 ? fc : lt(fc, 0.3), 1);
      }
      ell(L, fx0, fy0, 1.6, 1.6, dk(fc, 0.3));
      dot(L, Math.round(fx0 + Math.cos(a0) * rad), Math.round(fy0 + Math.sin(a0) * rad), '#fff0f6');
      dot(L, Math.round(fx0 + Math.cos(a1) * rad), Math.round(fy0 + Math.sin(a1) * rad), '#fff0f6');
    } else if (a.offhand === 'lute') {
      const wd = '#8a5a34', wl = '#c08a58';
      const lx = restRX - 1, ly = restY - 1;
      drawArmTo(L, rSX, rSY, lx, ly + 1, sleeve, sleeveD, handCol, armW);
      ell(L, lx, ly, 3.8, 4.4, wd);
      ell(L, lx - 0.6, ly - 0.6, 2.2, 2.6, wl);
      rect(L, Math.round(lx) - 1, Math.round(ly) - 1, 2, 2, '#3a2418');
      line(L, lx + 1, ly - 3, lx + 4, ly - 9, wd, 2);
      dot(L, lx + 5, ly - 10, P.wcol2);
      line(L, lx - 1, ly - 4, lx - 1, ly + 3, '#f0e0b0', 1);
    } else {
      drawArmTo(L, rSX, rSY, restRX, restY, sleeve, sleeveD, handCol, armW);
    }
  }

  function frontFace(L, a, g, P, ey) {
    const skin = P.skin, skinD = P.skinD, eye = a.eye || '#3a5aa0';
    const eL = g.eL, eR = g.eR, hL = g.hL, hR = g.hR, hx = g.hx;
    if (a.blush) {
      const bc = mixc(skin, '#ff7a9a', 0.55);
      dot(L, hL + 2, ey + 3, bc); dot(L, hL + 3, ey + 3, bc);
      dot(L, hR - 2, ey + 3, bc); dot(L, hR - 3, ey + 3, bc);
    }
    if (a.glow) {
      const gl = P.glow || a.glow;
      for (const x0 of [eL, eR]) {
        dot(L, x0, ey, '#ffffff'); dot(L, x0 + 1, ey, gl);
        dot(L, x0, ey + 1, gl); dot(L, x0 + 1, ey + 1, dk(gl, 0.3));
      }
    } else {
      for (const x0 of [eL, eR]) {
        dot(L, x0, ey, '#ffffff'); dot(L, x0 + 1, ey, lt(eye, 0.5));
        dot(L, x0, ey + 1, eye); dot(L, x0 + 1, ey + 1, dk(eye, 0.55));
      }
    }
    const brow = a.brow || 'sharp';
    const bald = a.hs === 'none' || a.hs === 'bald';
    const bcol = bald ? dk(skin, 0.45) : dk(P.hair, 0.15);
    if (brow === 'angry') {
      dot(L, eL - 1, ey - 2, bcol); dot(L, eL, ey - 1, bcol); dot(L, eL + 1, ey - 1, bcol);
      dot(L, eR, ey - 1, bcol); dot(L, eR + 1, ey - 1, bcol); dot(L, eR + 2, ey - 2, bcol);
    } else if (brow === 'sharp') {
      dot(L, eL - 1, ey - 1, bcol); dot(L, eL, ey - 1, bcol); dot(L, eL + 1, ey - 1, bcol);
      dot(L, eR, ey - 1, bcol); dot(L, eR + 1, ey - 1, bcol); dot(L, eR + 2, ey - 1, bcol);
      dot(L, eL - 1, ey - 2, bcol); dot(L, eR + 2, ey - 2, bcol);
    } else {
      dot(L, eL, ey - 1, bcol); dot(L, eL + 1, ey - 1, bcol);
      dot(L, eR, ey - 1, bcol); dot(L, eR + 1, ey - 1, bcol);
    }
    const nc = Math.floor(hx - 0.5);
    dot(L, nc, ey + 2, skinD); dot(L, nc + 1, ey + 3, skinD);
    const my = ey + 4;
    const mcol = mixc(skinD, '#8a3a4a', 0.45);
    if (!a.mask && !a.beard) {
      if (a.mouthSmile) {
        dot(L, nc - 1, my, mcol); dot(L, nc + 2, my, mcol);
        dot(L, nc, my + 1, mcol); dot(L, nc + 1, my + 1, mcol);
      } else { dot(L, nc, my, mcol); dot(L, nc + 1, my, mcol); }
    }
    if (a.beard) {
      const bc = a.beard;
      for (let y = ey + 3; y <= g.headBot + 1; y++) for (let x = hL + 1; x <= hR - 1; x++) {
        const ddx = (x + 0.5 - hx) / (g.B.hW / 2), ddy = (y + 0.5 - g.headCy) / (g.B.hH / 2);
        if (ddx * ddx + ddy * ddy <= 1.06) dot(L, x, y, y === ey + 3 ? dk(bc, 0.15) : bc);
      }
      rect(L, hL + 3, ey + 3, hR - hL - 5, 1, dk(bc, 0.25));
      dot(L, nc, ey + 4, mcol); dot(L, nc + 1, ey + 4, mcol);
      rect(L, Math.floor(hx) - 2, g.headBot + 1, 4, 1, bc);
      rect(L, Math.floor(hx) - 1, g.headBot + 2, 2, 1, bc);
    }
    if (a.mask) {
      const mc = a.mask;
      for (let y = ey + 2; y <= g.headBot; y++) for (let x = hL; x <= hR; x++) {
        const ddx = (x + 0.5 - hx) / (g.B.hW / 2 + 0.4), ddy = (y + 0.5 - g.headCy) / (g.B.hH / 2 + 0.4);
        if (ddx * ddx + ddy * ddy <= 1) dot(L, x, y, y === ey + 2 ? lt(mc, 0.22) : mc);
      }
      line(L, hL + 2, ey + 2, hR - 2, ey + 2, lt(mc, 0.3), 1);
    }
  }

  function frontHair(L, a, g, P, ey) {
    const hs = a.hs || 'short';
    if (hs === 'none' || hs === 'bald') return;
    const B = g.B, hx = g.hx, hL = g.hL, hR = g.hR, headCy = g.headCy, top = g.headTop;
    const inHead = (x, y, gr) => {
      const ddx = (x + 0.5 - hx) / (B.hW / 2 + gr), ddy = (y + 0.5 - (headCy - 0.4)) / (B.hH / 2 + gr + 0.2);
      return ddx * ddx + ddy * ddy <= 1;
    };
    if (hs === 'flame') {
      for (let x = hL - 1; x <= hR + 1; x++)
        for (let y = top - 4; y <= ey - 2; y++)
          if (inHead(x, y, 0.9)) dot(L, x, y, (((x >> 1) + (y >> 1)) & 1) ? P.hair : P.hair2);
      const hxI = Math.floor(hx);
      const spikes = [[hL, 4], [hL + 3, 6], [hxI - 2, 7], [hxI + 1, 7], [hR - 3, 6], [hR, 4]];
      for (const [sxp, sh] of spikes) for (let i = 1; i <= sh; i++) {
        const yy = top - i + 1; if (yy < 0) break;
        const ox = Math.round(Math.sin(i * 0.8) * 0.8);
        dot(L, sxp + ox, yy, i % 2 ? P.hair : P.hair2);
        dot(L, sxp + ox + (sxp < hxI ? 1 : -1), yy, P.hair);
      }
      return;
    }
    for (let y = top - 1; y <= ey - 2; y++) for (let x = hL - 1; x <= hR + 1; x++) {
      if (!inHead(x, y, 0.7)) continue;
      let c = P.hair;
      if (y <= top + 1) c = P.hair2;
      else if (y >= ey - 3) c = dk(P.hair, 0.08);
      if (x <= hL) c = P.hairD;
      dot(L, x, y, c);
    }
    for (let x = hL; x <= hR; x++) {
      if (!inHead(x, ey - 2, 0.4)) continue;
      if (x === hL + 2 || x === hR - 2 || x === Math.floor(hx) - 2 || x === Math.floor(hx) + 1) {
        if (inHead(x, ey - 1, 0)) dot(L, x, ey - 2, P.hair);
      }
    }
    const longHair = hs === 'long' || hs === 'flow';
    const sideBot = longHair ? Math.min(g.shoulderY + 1, ey + 7) : ey + 2;
    for (const s of [-1, 1]) {
      const xa = s < 0 ? hL : hR, xb = s < 0 ? hL + 1 : hR - 1;
      for (let y = ey - 2; y <= sideBot; y++) {
        dot(L, xa, y, s < 0 ? P.hair : dk(P.hair, 0.15));
        if (y <= ey + 1) dot(L, xb, y, s < 0 ? dk(P.hair, 0.05) : P.hairD);
        if (longHair && y > ey + 1) dot(L, xa + s, y, P.hairD);
      }
    }
    dot(L, hL + 2, top, lt(P.hair2, 0.3)); dot(L, hL + 3, top + 1, P.hair2); dot(L, hL + 4, top + 1, P.hair2);
    if (hs === 'spiky') {
      const hxI = Math.floor(hx);
      const sp = [[hL, 2], [hL + 3, 4], [hxI - 2, 5], [hxI + 1, 5], [hR - 3, 4], [hR, 2]];
      for (const [sxp, sh] of sp) for (let i = 1; i <= sh; i++) {
        const yy = top - i + 1; if (yy < 0) break;
        const dirn = sxp < hxI ? -1 : 1;
        const ox = Math.round(dirn * i * 0.35);
        dot(L, sxp + ox, yy, i >= sh ? P.hair2 : P.hair);
        dot(L, sxp + ox + 1, yy, i >= sh ? P.hair2 : dk(P.hair, 0.12));
      }
    }
    if (longHair) {
      for (const s of [-1, 1]) {
        const xa = s < 0 ? hL - 1 : hR + 1;
        for (let y = g.torsoTop + 1; y <= g.torsoTop + Math.min(g.B.tH - 3, 7); y++) {
          dot(L, xa, y, y % 3 === 0 ? P.hair2 : P.hair);
          dot(L, xa + s, y, dk(P.hair, 0.18));
        }
      }
    }
  }

  function frontHeadgear(L, a, g, P, ey) {
    const B = g.B, hx = g.hx, hL = g.hL, hR = g.hR, headCy = g.headCy, top = g.headTop;
    const cxm = Math.floor(hx);
    if (a.helm) {
      const hcol = a.helm, hl = lt(hcol, 0.45), hd = dk(hcol, 0.35);
      for (let y = top - 1; y <= ey - 1; y++) for (let x = hL - 1; x <= hR + 1; x++) {
        const ddx = (x + 0.5 - hx) / (B.hW / 2 + 0.9), ddy = (y + 0.5 - (headCy - 0.4)) / (B.hH / 2 + 0.9);
        if (ddx * ddx + ddy * ddy <= 1) dot(L, x, y, y === ey - 1 ? hd : hcol);
      }
      dot(L, hL + 2, top, hl); dot(L, hL + 3, top, hl); dot(L, hL + 2, top + 1, hl); dot(L, hL + 4, top + 1, hl);
      rect(L, hL + 1, ey - 1, g.hW - 2, 1, hd);
      for (let y = ey; y <= ey + 3; y++) {
        dot(L, hL, y, hd); dot(L, hL + 1, y, hcol);
        dot(L, hR, y, hd); dot(L, hR - 1, y, dk(hcol, 0.18));
      }
      const gcx = Math.floor(hx - 0.5), gw = g.hW % 2 === 0 ? 2 : 1;
      rect(L, gcx, ey - 1, gw, 5, hd);
      rect(L, gcx, ey - 1, 1, 4, hcol);
      if (a.plume) {
        const pc = a.plume, pl = lt(pc, 0.4), pd = dk(pc, 0.25);
        line(L, hx, top - 1, hx, top - 3, pc, 2);
        line(L, hx, top - 3, hx + 3, top - 4, pc, 2);
        line(L, hx + 3, top - 4, hx + 5, top - 3, pd, 1);
        dot(L, hx - 1, top - 3, pl); dot(L, hx + 2, top - 4, pl); dot(L, hx + 4, top - 4, pl); dot(L, hx, top - 2, pl);
      }
    }
    if (a.horns) {
      const hc = a.horns, big = !!a.hornBig, len = big ? 5 : 4;
      for (const s of [-1, 1]) {
        const bx = hx + s * (B.hW / 2 - 1.2), by = top + 1;
        line(L, bx, by, bx + s * (big ? 3 : 2), Math.max(1, top - len + 2), hc, 2);
        line(L, bx + s * (big ? 3 : 2), Math.max(1, top - len + 2), bx + s * (big ? 4 : 3), Math.max(0, top - len), hc, 2);
        dot(L, bx + s * (big ? 4 : 3), Math.max(0, top - len - 1), lt(hc, 0.45));
        dot(L, bx + s * (big ? 2 : 1), Math.max(1, top - len + 2), lt(hc, 0.25));
      }
    }
    if (a.crown) {
      const cc = a.crown, cl2 = lt(cc, 0.45), cd = dk(cc, 0.3);
      rect(L, hL + 1, top - 1, B.hW - 2, 2, cc);
      rect(L, hL + 1, top, B.hW - 2, 1, cd);
      for (const ox of [-4, -2, 0, 2, 4]) {
        const px2 = cxm + ox, hh = ox === 0 ? 4 : 3;
        rect(L, px2, Math.max(0, top - 1 - hh), 1, hh, cc);
        dot(L, px2, Math.max(0, top - 1 - hh), cl2);
      }
      dot(L, cxm, top, '#e8434a'); dot(L, cxm - 1, top, '#ff8a8a');
      dot(L, cxm + 2, top, cl2); dot(L, cxm - 2, top, cl2);
    }
    if (a.tiara) {
      const tc = a.tiara;
      dot(L, cxm - 3, top + 1, tc); dot(L, cxm - 2, top + 1, tc);
      dot(L, cxm - 1, top, tc); dot(L, cxm, top, tc); dot(L, cxm + 1, top, tc);
      dot(L, cxm + 2, top + 1, tc); dot(L, cxm + 3, top + 1, tc);
      dot(L, cxm, top, '#ffffff');
    }
    if (a.iceCrown) {
      const ic = a.iceCrown;
      rect(L, cxm - 4, Math.max(0, top - 1), 9, 2, ic);
      for (const [ox, hh] of [[-4, 2], [-1, 4], [2, 3], [4, 2]]) {
        rect(L, cxm + ox, Math.max(0, top - 1 - hh), 1, hh, ic);
        dot(L, cxm + ox, Math.max(0, top - 1 - hh), '#ffffff');
      }
      dot(L, cxm, top - 1, '#ffffff'); dot(L, cxm - 2, Math.max(0, top), lt(ic, 0.5));
    }
    if (a.halo) {
      const hy2 = Math.max(1, top - (a.plume ? 5 : 4));
      ellRing(L, hx, hy2, 5.5, 1.8, 0.5, a.halo);
      dot(L, cxm - 3, hy2, lt(a.halo, 0.6)); dot(L, cxm + 2, hy2, lt(a.halo, 0.6));
    }
    if (a.veil) {
      const vc = a.veil, vd = dk(vc, 0.2), vl = lt(vc, 0.5);
      for (let y = top - 1; y <= top + 1; y++) for (let x = hL - 1; x <= hR + 1; x++) {
        const ddx = (x + 0.5 - hx) / (B.hW / 2 + 1.6), ddy = (y + 0.5 - (headCy - 0.4)) / (B.hH / 2 + 1.8);
        if (ddx * ddx + ddy * ddy <= 1) dot(L, x, y, y === top - 1 ? vl : vc);
      }
      for (const s of [-1, 1]) {
        const xa = s < 0 ? hL - 2 : hR + 1;
        for (let y = top + 1; y <= g.shoulderY + 2; y++) {
          dot(L, xa, y, s < 0 ? vc : vd); dot(L, xa + s, y, s < 0 ? vl : vc);
          if (y > top + 4) dot(L, xa + s * 2, y, vd);
        }
      }
      dot(L, hL - 1, g.shoulderY + 2, P.c3); dot(L, hR + 1, g.shoulderY + 2, P.c3);
    }
    if (a.goggles) {
      rect(L, hL, top + 2, B.hW - 1, 1, '#3a3a4a');
      for (const s of [-1, 1]) {
        const gx0 = cxm + (s < 0 ? -5 : 3);
        rect(L, gx0, top + 1, 3, 2, '#3a3a4a');
        dot(L, gx0, top + 1, '#8ff7ff'); dot(L, gx0 + 1, top + 1, '#bff8ff'); dot(L, gx0 + 2, top + 1, '#8ff7ff');
        dot(L, gx0, top + 2, '#2a2a3a'); dot(L, gx0 + 2, top + 2, '#2a2a3a');
      }
    }
    if (a.hat === 'witch') {
      const wc = a.hatCol || '#3a1a2a', wl = lt(wc, 0.32), wd = dk(wc, 0.35);
      const by = top + 1;
      poly(L, [[hx - 4, by], [hx - 1, Math.max(0, top - 5)], [hx + 2, Math.max(0, top - 7)], [hx + 6, Math.max(0, top - 6)], [hx + 4, Math.max(0, top - 4)], [hx + 2, top - 2], [hx + 4, by]], wc);
      line(L, hx - 2, top - 1, hx + 2, Math.max(0, top - 5), wl, 1);
      dot(L, hx + 3, Math.max(0, top - 6), wl); dot(L, hx + 5, Math.max(0, top - 6), wl);
      ell(L, hx, by, B.hW / 2 + 3.4, 2.0, wc);
      ell(L, hx - 1, by - 0.6, B.hW / 2 + 1.8, 0.9, wl);
      rect(L, Math.floor(hx) - 4, by - 2, 9, 1, a.c3 || '#ffd76a');
      dot(L, Math.floor(hx) + 3, by - 2, '#ffffff');
    }
    if (a.hat === 'pirate') {
      const pc = a.hatCol || '#241a22', pl = lt(pc, 0.32);
      poly(L, [[hL - 6, top + 2], [hL - 2, top - 4], [hx, top - 5], [hR + 2, top - 4], [hR + 6, top + 2], [hx, top + 3]], pc);
      line(L, hL - 4, top - 1, hx, top - 2, pl, 1); line(L, hx, top - 2, hR + 4, top - 1, pl, 1);
      line(L, hL - 5, top + 2, hx, top + 3, a.c3 || '#e8b64c', 1);
      line(L, hx, top + 3, hR + 5, top + 2, a.c3 || '#e8b64c', 1);
      rect(L, cxm - 1, top - 2, 3, 2, '#f2ead8'); dot(L, cxm - 1, top - 1, '#17121f'); dot(L, cxm + 1, top - 1, '#17121f');
      dot(L, cxm, top, '#f2ead8');
    }
    if (a.hat === 'turban') {
      const tc = a.hatCol || '#c8a050', tl = lt(tc, 0.35), td = dk(tc, 0.32);
      ell(L, hx, top - 0.2, B.hW / 2 + 2.4, 3.0, tc);
      ell(L, hx - 1, top - 1.2, B.hW / 2 + 1.0, 1.4, tl);
      line(L, hx - 6, top, hx + 1, top - 1, td, 1);
      line(L, hx - 5, top + 2, hx + 5, top + 1, td, 1);
      rect(L, cxm, top + 1, 2, 2, '#ffe27a'); dot(L, cxm, top + 1, '#ffffff');
      line(L, hR + 2, top + 1, hR + 4, g.shoulderY, tc, 2); dot(L, hR + 4, g.shoulderY + 1, tl);
    }
    if (a.eyepatch) {
      rect(L, g.eL - 1, ey - 1, 4, 4, '#1c1620');
      rect(L, g.eL, ey, 2, 2, '#2e2634');
      line(L, g.eL + 3, ey - 2, hR + 1, ey - 3, '#1c1620', 1);
      dot(L, g.eL - 1, ey - 1, '#3a3244');
    }
    if (a.ears === 'cat' || a.ears === 'fox') {
      const ec = a.earCol || a.hair || '#e8a050';
      const big = a.ears === 'fox' ? 1.3 : 1;
      const hgt = Math.round(5 * big);
      poly(L, [[hL, top + 2], [hL + 1, top - hgt], [hL + 5, top + 1]], ec);
      dot(L, hL + 2, top - 1, '#ffb0c4'); dot(L, hL + 2, top, '#ffb0c4'); dot(L, hL + 3, top + 1, '#ffb0c4');
      dot(L, hL + 1, top - hgt, lt(ec, 0.4));
      poly(L, [[hR, top + 2], [hR - 1, top - hgt], [hR - 5, top + 1]], ec);
      dot(L, hR - 2, top - 1, '#ffb0c4'); dot(L, hR - 2, top, '#ffc8d6'); dot(L, hR - 3, top + 1, '#ffb0c4');
      dot(L, hR - 1, top - hgt, lt(ec, 0.4));
    }
    if (a.ears === 'elf' || a.ears === 'goblin') {
      const ec = a.earCol || P.skin;
      const len = a.ears === 'goblin' ? 5 : 4;
      for (const s of [-1, 1]) {
        const bx = s < 0 ? hL : hR;
        poly(L, [[bx, headCy - 1], [bx + s * len, headCy - 2], [bx, headCy + 2]], ec);
        dot(L, bx + s * 2, headCy - 1, dk(ec, 0.25)); dot(L, bx + s * (len - 1), headCy - 1, lt(ec, 0.3));
      }
    }
  }

  function frontHumanHead(L, a, g, P, sp) {
    const B = g.B, hx = g.hx, hL = g.hL, hR = g.hR, headCy = g.headCy, top = g.headTop, headBot = g.headBot, ey = g.ey;
    if (a.hood) {
      const hc = a.hood;
      ell(L, hx, headCy - 0.4, B.hW / 2 + 2.4, B.hH / 2 + 2.2, hc);
      ell(L, hx - 1, headCy - 1.4, B.hW / 2 + 1.0, B.hH / 2 + 0.8, lt(hc, 0.2));
      ell(L, hx, headCy - 0.3, B.hW / 2 + 1.5, B.hH / 2 + 1.3, hc);
      for (const s of [-1, 1]) {
        for (let y = headCy; y <= g.shoulderY + 1; y++) {
          const t = (y - headCy) / Math.max(1, g.shoulderY + 1 - headCy);
          const xa = Math.round(hx + s * (B.hW / 2 + 1.5 - t * 1.2));
          dot(L, xa + s, y, s < 0 ? lt(hc, 0.12) : dk(hc, 0.15));
          dot(L, xa + s * 2, y, dk(hc, 0.3));
        }
      }
      if (a.feather) {
        const fc = a.feather;
        line(L, hR + 1, top + 1, hR + 4, Math.max(0, top - 3), fc, 2);
        dot(L, hR + 5, Math.max(0, top - 4), lt(fc, 0.4)); dot(L, hR + 4, Math.max(0, top - 2), lt(fc, 0.2));
      }
    }
    if (a.skull) {
      const sc = '#e8e2cf', scD = '#a39c85';
      ell(L, hx, headCy, B.hW / 2, B.hH / 2, sc);
      ell(L, hx, headCy + 1.5, B.hW / 2 - 1.2, B.hH / 2 - 2.0, scD);
      ell(L, hx, headCy + 0.2, B.hW / 2 - 0.4, B.hH / 2 - 0.5, sc);
      const sk = '#17121f';
      rect(L, g.eL - 1, ey - 1, 3, 3, sk); rect(L, g.eR, ey - 1, 3, 3, sk);
      const gl = a.glow || '#8fdc6a';
      dot(L, g.eL, ey, gl); dot(L, g.eL, ey - 1, lt(gl, 0.45)); dot(L, g.eL + 1, ey, dk(gl, 0.2));
      dot(L, g.eR + 1, ey, gl); dot(L, g.eR + 1, ey - 1, lt(gl, 0.45)); dot(L, g.eR, ey, dk(gl, 0.2));
      rect(L, Math.floor(hx) - 1, ey + 2, 2, 2, sk);
      for (let x = hL + 3; x <= hR - 3; x++) dot(L, x, headBot - 1, ((x - hL) & 1) ? '#17121f' : dk(sc, 0.32));
    } else {
      ell(L, hx, headCy, B.hW / 2, B.hH / 2, P.skin);
      for (let x = hL + 2; x <= hR - 2; x++) if (((x + 1) & 1)) dot(L, x, headBot, P.skinD);
      dot(L, hL, ey + 2, P.skinD); dot(L, hR, ey + 2, P.skinD);
      dot(L, hL + 2, ey, P.skinL); dot(L, hL + 1, ey - 1, P.skinL);
      frontFace(L, a, g, P, ey);
      if (!a.hood && !a.helm && !a.veil && a.ears !== 'cat' && a.ears !== 'fox') {
        dot(L, hL - 1, headCy + 1, P.skin); dot(L, hR + 1, headCy + 1, P.skin);
      }
    }
    frontHair(L, a, g, P, ey);
    frontHeadgear(L, a, g, P, ey);
  }

  function frontCatHead(L, a, g, P) {
    const B = g.B, hx = g.hx, hL = g.hL, hR = g.hR, headCy = g.headCy, top = g.headTop, headBot = g.headBot, ey = g.ey;
    const fur = a.hair || '#e8a050', fur2 = a.hair2 || '#ffd090', furD = dk(fur, 0.3);
    ell(L, hx, headCy, B.hW / 2, B.hH / 2, fur);
    ell(L, hx, headCy + 2.2, B.hW / 2 - 2.2, B.hH / 2 - 2.6, mixc(fur, '#fff6e0', 0.76));
    dot(L, Math.floor(hx) - 2, top + 2, furD); dot(L, Math.floor(hx) + 1, top + 2, furD); dot(L, hx, top + 3, furD);
    dot(L, hL + 2, top + 3, furD); dot(L, hR - 2, top + 3, furD);
    for (let x = hL + 3; x <= hR - 3; x += 2) dot(L, x, headBot, furD);
    dot(L, hL + 2, top + 1, fur2); dot(L, hL + 3, top, fur2); dot(L, hR - 2, top + 1, fur2);
    const eye = a.eye || '#5a8a4a';
    for (const x0 of [g.eL, g.eR]) {
      dot(L, x0, ey, '#ffffff'); dot(L, x0 + 1, ey, eye);
      dot(L, x0, ey + 1, eye); dot(L, x0 + 1, ey + 1, dk(eye, 0.5));
      dot(L, x0, ey - 1, furD); dot(L, x0 + 1, ey - 1, furD);
    }
    const nc = Math.floor(hx - 0.5);
    dot(L, nc, ey + 2, '#ff7a90'); dot(L, nc + 1, ey + 2, '#ff7a90');
    dot(L, nc, ey + 3, '#d85a70');
    dot(L, nc - 2, ey + 4, furD); dot(L, nc - 1, ey + 4, furD);
    dot(L, nc + 2, ey + 4, furD); dot(L, nc + 3, ey + 4, furD);
    // 수염 (좌우)
    line(L, hL + 1, ey + 4, hL - 2, ey + 3, '#fff6e0', 1);
    line(L, hL + 1, ey + 5, hL - 2, ey + 6, '#e8dcc0', 1);
    line(L, hR - 1, ey + 4, hR + 2, ey + 3, '#fff6e0', 1);
    line(L, hR - 1, ey + 5, hR + 2, ey + 6, '#e8dcc0', 1);
    // 삼각 귀
    const hgt = 5;
    poly(L, [[hL, top + 2], [hL + 1, top - hgt], [hL + 5, top + 1]], fur);
    dot(L, hL + 2, top - 2, '#ffb0c4'); dot(L, hL + 2, top - 1, '#ffb0c4'); dot(L, hL + 3, top, '#ffb0c4');
    dot(L, hL + 1, top - hgt, lt(fur, 0.4));
    poly(L, [[hR, top + 2], [hR - 1, top - hgt], [hR - 5, top + 1]], fur);
    dot(L, hR - 2, top - 2, '#ffb0c4'); dot(L, hR - 2, top - 1, '#ffb0c4'); dot(L, hR - 3, top, '#ffc8d6');
    dot(L, hR - 1, top - hgt, lt(fur, 0.4));
    if (a.blush) {
      const bc = mixc(fur, '#ff7a9a', 0.5);
      dot(L, hL + 2, ey + 3, bc); dot(L, hR - 2, ey + 3, bc);
    }
  }

  function frontDragonkinHead(L, a, g, P) {
    const B = g.B, hx = g.hx, hL = g.hL, hR = g.hR, headCy = g.headCy, top = g.headTop, headBot = g.headBot, ey = g.ey;
    const skin = P.skin, skinD = P.skinD, skinL = P.skinL;
    ell(L, hx, headCy - 0.5, B.hW / 2, B.hH / 2, skin);
    // 정면 주둥이
    ell(L, hx, headCy + 3.2, B.hW / 2 - 2.2, B.hH / 2 - 3.2, skin);
    ell(L, hx, headCy + 2.6, B.hW / 2 - 3.2, B.hH / 2 - 4.2, skinL);
    // 콧구멍
    const nc = Math.floor(hx - 0.5);
    dot(L, nc - 1, ey + 2, dk(skin, 0.5)); dot(L, nc + 2, ey + 2, dk(skin, 0.5));
    // 입 · 이빨
    line(L, hL + 3, ey + 4, hR - 3, ey + 4, dk(skin, 0.45), 1);
    dot(L, hL + 4, ey + 3, '#fff6e0'); dot(L, hR - 4, ey + 3, '#fff6e0');
    dot(L, nc, ey + 3, skinD); dot(L, nc + 1, ey + 3, skinD);
    // 턱 음영 · 비늘
    for (let x = hL + 3; x <= hR - 3; x += 2) dot(L, x, headBot, skinD);
    dot(L, hL + 2, headCy, skinD); dot(L, hR - 2, headCy, skinD); dot(L, hL + 1, headCy + 1, skinD); dot(L, hR - 1, headCy + 1, skinD);
    dot(L, hL + 3, top + 2, skinL); dot(L, hR - 3, top + 2, skinL);
    // 눈 (발광)
    const gl = a.glow || a.eye || '#ffd35a';
    for (const x0 of [g.eL, g.eR]) {
      rect(L, x0, ey, 2, 2, gl); dot(L, x0, ey, '#ffffff'); dot(L, x0 + 1, ey + 1, dk(gl, 0.55));
      rect(L, x0 - 1, ey - 2, 4, 1, skinD);
    }
    // 큰 뿔 (좌우)
    const hc = a.horns || '#c8e8a0';
    for (const s of [-1, 1]) {
      const bx = hx + s * (B.hW / 2 - 1.4), by = top + 2;
      line(L, bx, by, bx + s * 3, by - 4, hc, 2);
      line(L, bx + s * 3, by - 4, bx + s * 3, by - 7, lt(hc, 0.3), 2);
      dot(L, bx + s * 3, by - 8, lt(hc, 0.45));
      dot(L, bx + s * 1, by - 2, dk(hc, 0.2));
    }
    // 이마 뿔
    line(L, hx, top, hx, top - 3, hc, 2); dot(L, hx, top - 4, lt(hc, 0.45));
    // 볼 가시
    const sp = a.c3 || P.c3;
    dot(L, hL - 1, headCy + 2, sp); dot(L, hR + 1, headCy + 2, sp); dot(L, hL - 1, headCy + 4, sp); dot(L, hR + 1, headCy + 4, sp);
  }

  /* ══════════ 종족 정면: 바위 골렘 · 태엽 로봇 · 호박 요정 · 아기 용 ══════════ */
  function drawGolemFront(L, a, frame) {
    const P = palette(a);
    const c1 = a.c1 || '#7a7a70', c1l = lt(c1, 0.28), c1d = dk(c1, 0.32), c1dd = dk(c1, 0.5);
    const bob = frame === 'front1' ? -1 : 0;
    const glow = a.glow || '#ffd35a';
    const lava = a.aura && a.body === 'rock' && (a.weapon === 'none' && a.emblem);
    // 다리
    rect(L, 13, 31, 7, 8, c1dd); rect(L, 12, 38, 9, 2, dk(c1, 0.55));
    rect(L, 24, 31, 7, 8, c1); rect(L, 23, 38, 9, 2, c1d);
    dot(L, 16, 33, c1l); dot(L, 18, 35, c1d); dot(L, 14, 36, c1d);
    dot(L, 26, 33, c1l); dot(L, 28, 35, c1d); dot(L, 30, 36, c1d);
    // 몸통
    ell(L, 21.5, 25 + bob, 12.0, 9.0, c1);
    poly(L, [[11, 24 + bob], [15, 18 + bob], [28, 17 + bob], [33, 23 + bob], [32, 32 + bob], [12, 33 + bob]], c1);
    ell(L, 21.5, 25 + bob, 12.0, 8.8, c1);
    ell(L, 17, 21 + bob, 5.0, 3.2, c1l);
    dot(L, 15, 19 + bob, lt(c1, 0.45)); dot(L, 16, 18 + bob, lt(c1, 0.45));
    for (let x = 12; x <= 31; x++) if ((x + 21) % 3 !== 0) dot(L, x, 32 + bob, c1d);
    for (let x = 14; x <= 29; x += 2) dot(L, x, 33 + bob, c1dd);
    // 균열
    line(L, 16, 23 + bob, 19, 27 + bob, c1d, 1); line(L, 19, 27 + bob, 18, 30 + bob, c1d, 1);
    line(L, 27, 22 + bob, 25, 26 + bob, c1d, 1); dot(L, 24, 27 + bob, c1dd);
    dot(L, 22, 29 + bob, c1d); dot(L, 14, 28 + bob, c1d); dot(L, 30, 29 + bob, c1d);
    // 이끼
    if (a.beltMoss) {
      const m = a.beltMoss;
      dot(L, 13, 17 + bob, m); dot(L, 14, 17 + bob, lt(m, 0.2)); dot(L, 15, 18 + bob, m); dot(L, 12, 18 + bob, dk(m, 0.2));
      dot(L, 26, 33 + bob, m); dot(L, 27, 33 + bob, dk(m, 0.2));
    }
    // 용암 균열/문장
    if (lava) {
      const lc = a.c3 || '#ff7a2a', lg = glow;
      line(L, 16, 21 + bob, 19, 26 + bob, lc, 1); line(L, 19, 26 + bob, 18, 30 + bob, lc, 1);
      line(L, 26, 23 + bob, 25, 28 + bob, lc, 1);
      dot(L, 17, 22 + bob, lg); dot(L, 20, 27 + bob, lg); dot(L, 25, 24 + bob, lg);
      if (a.emblem) { rect(L, 21, 23 + bob, 2, 3, lg); dot(L, 21, 24 + bob, '#ffffff'); dot(L, 22, 25 + bob, lc); }
    }
    // 머리 (어깨 사이)
    const hy0 = 11 + bob;
    rect(L, 17, hy0 + 2, 10, 6, c1); rect(L, 16, hy0 + 3, 1, 4, c1d); rect(L, 27, hy0 + 3, 1, 4, c1d);
    rect(L, 18, hy0 + 1, 8, 1, c1l); rect(L, 17, hy0 + 7, 10, 1, c1d);
    dot(L, 18, hy0 + 1, lt(c1, 0.45)); dot(L, 19, hy0 + 1, lt(c1, 0.35));
    rect(L, 19, hy0 + 3, 7, 1, c1d);
    // 눈 (발광 좌우)
    for (const exx of [18, 23]) {
      rect(L, exx, hy0 + 4, 2, 2, glow); dot(L, exx, hy0 + 4, '#ffffff'); dot(L, exx + 1, hy0 + 5, lt(glow, 0.2));
    }
    rect(L, 20, hy0 + 6, 3, 1, c1dd);
    if (a.horns) {
      const hc = a.horns;
      line(L, 17, hy0 + 2, 13, hy0 - 2, hc, 2); dot(L, 12, hy0 - 3, lt(hc, 0.3));
      line(L, 26, hy0 + 2, 30, hy0 - 2, hc, 2); dot(L, 31, hy0 - 3, lt(hc, 0.3));
    }
    // 어깨 바위 (좌우)
    ell(L, 11, 20 + bob, 5.6, 5.0, c1d); ell(L, 10.5, 18.5 + bob, 3.4, 2.2, c1);
    dot(L, 8, 17 + bob, lt(c1, 0.4)); dot(L, 9, 22 + bob, c1dd);
    ell(L, 32, 20 + bob, 5.6, 5.0, c1); ell(L, 31.5, 18.5 + bob, 3.4, 2.2, c1l);
    dot(L, 34, 18 + bob, lt(c1, 0.45)); dot(L, 34, 22 + bob, c1d); dot(L, 30, 23 + bob, c1d);
    // 양팔 + 주먹
    for (const s of [-1, 1]) {
      const sx0 = s < 0 ? 11 : 32, sy0 = 24 + bob;
      const fx = s < 0 ? 8 : 35, fy = 31 + bob;
      line(L, sx0, sy0, fx, fy, c1dd, 6); line(L, sx0, sy0 - 1, fx, fy - 1, c1d, 4); line(L, sx0 - s, sy0 - 2, fx - s, fy - 2, c1, 2);
      ell(L, fx, fy + 1, 4.2, 3.8, c1); ell(L, fx - 1, fy, 2.4, 2.0, c1l);
      dot(L, fx + 2, fy + 2, c1d); dot(L, fx - 2, fy + 2, c1d); dot(L, fx, fy + 2, c1dd);
    }
    if (lava) {
      dot(L, 10, 8 + bob, glow); dot(L, 11, 6 + bob, a.c3 || '#ff7a2a'); dot(L, 33, 7 - bob, a.c3 || '#ff7a2a'); dot(L, 34, 5 - bob, glow);
    }
  }

  function drawRobotFront(L, a, frame) {
    const P = palette(a);
    const c1 = a.c1 || '#b0b0a0', c1l = lt(c1, 0.4), c1d = dk(c1, 0.32), c1dd = dk(c1, 0.5);
    const c3 = a.c3 || '#ffd35a', c3l = lt(c3, 0.4);
    const glow = a.glow || '#8ff7ff';
    const bob = frame === 'front1' ? -1 : 0;
    // 태엽 열쇠 (등 뒤 오른쪽)
    rect(L, 29, 21 + bob, 5, 2, c1dd);
    rect(L, 34, 18 + bob, 2, 8, c3); rect(L, 33, 17 + bob, 4, 2, c3l); rect(L, 33, 25 + bob, 4, 2, dk(c3, 0.3));
    dot(L, 34, 18 + bob, c3l);
    // 다리
    rect(L, 15, 31 + bob, 6, 7, c1dd); rect(L, 14, 38, 8, 2, c1d);
    dot(L, 17, 34 + bob, c1d); dot(L, 19, 36 + bob, c1d);
    rect(L, 23, 31 + bob, 6, 7, c1); rect(L, 22, 38, 8, 2, c1d);
    rect(L, 23, 31 + bob, 1, 7, c1l); rect(L, 26, 34 + bob, 2, 2, c3); dot(L, 27, 31 + bob, c1l); dot(L, 28, 33 + bob, c1d);
    // 몸통
    rect(L, 14, 19 + bob, 15, 12, c1);
    rect(L, 14, 19 + bob, 15, 2, c1l); rect(L, 14, 29 + bob, 15, 2, c1d);
    rect(L, 14, 21 + bob, 1, 8, c1l); rect(L, 28, 21 + bob, 1, 8, c1dd);
    rect(L, 15, 31 + bob, 13, 1, c1dd);
    // 가슴 코어
    rect(L, 19, 23 + bob, 5, 5, c1dd); rect(L, 20, 24 + bob, 3, 3, dk(glow, 0.35)); rect(L, 21, 25 + bob, 1, 1, glow);
    rect(L, 16, 22 + bob, 1, 1, c3); rect(L, 26, 22 + bob, 1, 1, c3); rect(L, 16, 27 + bob, 1, 1, c3); rect(L, 26, 27 + bob, 1, 1, c3);
    line(L, 16, 26 + bob, 18, 26 + bob, c1d, 1);
    // 어깨 박스
    rect(L, 8, 18 + bob, 6, 5, a.shoulder || c1d); rect(L, 8, 18 + bob, 6, 1, lt(a.shoulder || c1d, 0.35));
    rect(L, 29, 18 + bob, 6, 5, a.shoulder || c1d); rect(L, 29, 18 + bob, 6, 1, lt(a.shoulder || c1d, 0.4));
    dot(L, 9, 21 + bob, c3); dot(L, 34, 21 + bob, c3);
    // 머리
    const hx0 = 15, hy0 = 10 + bob;
    rect(L, hx0, hy0, 13, 9, a.robotHead || c1);
    rect(L, hx0 + 1, hy0, 11, 1, lt(a.robotHead || c1, 0.4));
    rect(L, hx0, hy0 + 7, 13, 2, c1d);
    rect(L, hx0 + 2, hy0 + 2, 9, 4, c1dd);
    ellRing(L, hx0 + 6.5, hy0 + 4, 3.0, 3.0, 0.42, c1l);
    ell(L, hx0 + 6.5, hy0 + 4, 2.0, 2.0, glow);
    dot(L, hx0 + 5, hy0 + 3, '#ffffff'); dot(L, hx0 + 8, hy0 + 5, dk(glow, 0.35));
    dot(L, hx0 + 3, hy0 + 4, lt(glow, 0.35)); dot(L, hx0 + 10, hy0 + 4, lt(glow, 0.35));
    // 스피커 그릴 입
    dot(L, hx0 + 4, hy0 + 7, c1dd); dot(L, hx0 + 6, hy0 + 7, c1dd); dot(L, hx0 + 7, hy0 + 7, c1dd); dot(L, hx0 + 9, hy0 + 7, c1dd);
    dot(L, hx0 - 1, hy0 + 4, c3); dot(L, hx0 + 13, hy0 + 4, c3);
    // 안테나
    rect(L, hx0 + 6, hy0 - 3, 1, 3, c1d); ell(L, hx0 + 6.5, hy0 - 4, 1.6, 1.4, c3); dot(L, hx0 + 6, hy0 - 4, c3l);
    // 왼팔 + 망치
    let ax = 9, ay = 25 + bob, ang = -1.62;
    line(L, 10, 23 + bob, ax, ay, c1dd, 4);
    line(L, 10, 23 + bob, ax, ay - 1, c1l, 2);
    ell(L, ax, ay, 2.4, 2.4, c1);
    drawWeaponAt(L, 'hammer', 'hammer', ax, ay, ang, a, P);
    // 오른팔
    line(L, 32, 23 + bob, 34, 28 + bob, c1dd, 4);
    line(L, 32, 23 + bob, 34, 27 + bob, c1l, 2);
    ell(L, 34, 29 + bob, 2.4, 2.4, c1);
    dot(L, 35, 30 + bob, c3);
    if (frame === 'front1') {
      dot(L, 8, 15 + bob, 'rgba(220,230,240,0.7)'); dot(L, 6, 13 + bob, 'rgba(220,230,240,0.45)');
    }
  }

  function drawPumpkinFront(L, a, frame) {
    const pkc = a.pumpkin || '#ff9a2a';
    const pkL = lt(pkc, 0.42), pkD = dk(pkc, 0.36);
    const bob = frame === 'front1' ? -1 : 0;
    const cx = 21.5, cy = 22 + bob;
    const wg = a.wings || { c1: '#ffe27a', c2: '#ff9a2a' };
    const wc = wg.c1 || '#ffe27a', wd = wg.c2 || dk(wc, 0.3);
    for (const s of [-1, 1]) {
      ell(L, cx + s * 9.5, cy - 2, 2.4, 4.6, lt(wc, 0.2));
      ell(L, cx + s * 8.5, cy + 3, 2.0, 3.2, lt(wc, 0.05));
      dot(L, cx + s * 10, cy - 5, '#fff7c0'); dot(L, cx + s * 9, cy + 4, wd);
    }
    ell(L, cx, cy, 8.4, 7.6, pkD);
    ell(L, cx, cy - 0.4, 7.8, 7.0, pkc);
    for (let i = -1; i <= 1; i++) {
      const ox = i * 4.0;
      for (let y = -5; y <= 5; y++) {
        const xx = Math.round(cx + ox - (i === 0 ? 0.5 : 0));
        dot(L, xx, cy + y, i === 0 ? pkD : (i < 0 ? pkD : dk(pkc, 0.2)));
      }
    }
    ell(L, cx, cy - 0.6, 6.0, 5.2, pkc);
    ell(L, cx - 2.6, cy - 3.8, 2.4, 1.5, pkL); dot(L, cx - 3.4, cy - 4.6, '#fff2c0');
    dot(L, cx + 3, cy + 4.4, pkD); dot(L, cx - 2, cy + 5, pkD);
    rect(L, Math.round(cx) - 1, Math.round(cy) - 9, 2, 2, '#4e7a2a');
    rect(L, Math.round(cx), Math.round(cy) - 11, 2, 2, '#3e6a20');
    dot(L, Math.round(cx) + 2, Math.round(cy) - 10, '#6a9a3a');
    // 얼굴
    const glowC = '#ffe27a', hot = '#fffbe0', sock = '#3a1408';
    const lit = frame === 'front1';
    const iy = Math.round(cy) - 3;
    // 눈 (삼각형) — 왼쪽 16..18 / 오른쪽 25..27
    for (const ex0 of [16, 25]) {
      dot(L, ex0 + 1, iy, sock);
      dot(L, ex0, iy + 1, sock); dot(L, ex0 + 1, iy + 1, lit ? hot : glowC); dot(L, ex0 + 2, iy + 1, sock); dot(L, ex0 + (ex0 < 21 ? 3 : -1), iy + 1, sock);
      dot(L, ex0, iy + 2, sock); dot(L, ex0 + 1, iy + 2, glowC); dot(L, ex0 + 2, iy + 2, lit ? hot : glowC); dot(L, ex0 + (ex0 < 21 ? 3 : -1), iy + 2, sock);
      dot(L, ex0, iy + 2, sock);
    }
    // 코
    dot(L, 21, iy + 3, sock); dot(L, 22, iy + 3, sock);
    // 입 (지그재그 톱니 미소)
    const my = Math.round(cy) + 3;
    dot(L, 17, my - 1, sock); dot(L, 26, my - 1, sock);
    for (let i = 0; i < 6; i++) {
      const x0 = 16 + i * 2;
      dot(L, x0, my, sock); dot(L, x0 + 1, my, (i % 2 === 0) ? (lit ? hot : glowC) : sock);
      dot(L, x0, my + 1, (i % 2 === 0) ? sock : glowC); dot(L, x0 + 1, my + 1, (i % 2 === 0) ? (lit ? hot : glowC) : sock);
    }
    if (lit) {
      dot(L, 28, cy - 3, lt(glowC, 0.4)); dot(L, 30, cy - 5, glowC); dot(L, 13, cy - 4, glowC);
      dot(L, 29, cy + 3, glowC); dot(L, 14, cy + 5, glowC);
    }
    const w1 = frame === 'front1' ? 1 : 0;
    dot(L, cx + 10, cy + 7 - w1, '#ffd35a'); dot(L, cx + 11, cy + 9 + w1, '#ff9a2a');
    dot(L, cx - 11, cy + 8 + w1, '#ffd35a'); dot(L, cx - 12, cy + 6 - w1, '#ffb23a');
  }

  function drawDragonletFront(L, a, frame) {
    const P = palette(a);
    const c1 = a.skin || '#8fe0b0', c1l = lt(c1, 0.35), c1d = a.skinD || dk(c1, 0.3), c1dd = dk(c1, 0.5);
    const belly = a.belly || '#e8fff0';
    const bob = frame === 'front1' ? -1 : 0;
    const cx = 21.5;
    const wg = a.wings || { c1: '#a8f0c8', c2: '#5ab080' };
    const wc = wg.c1 || c1l, wc2 = wg.c2 || c1d;
    // 꼬리 (오른쪽)
    line(L, cx + 6, 32 + bob, cx + 12, 31 + bob, c1, 3);
    line(L, cx + 12, 31 + bob, cx + 14, 27 + bob, c1, 2);
    line(L, cx + 14, 27 + bob, cx + 13, 24 + bob, c1l, 2);
    poly(L, [[cx + 13, 24 + bob], [cx + 17, 21 + bob], [cx + 12, 21 + bob], [cx + 11, 23 + bob]], a.c3 || '#ffe27a');
    dot(L, cx + 12, 30 + bob, c1d); dot(L, cx + 13, 28 + bob, c1d);
    // 좌우 날개 (뒤)
    for (const s of [-1, 1]) {
      const bx = cx + s * 3.5, by = 27 + bob;
      const P2 = (px, py) => [bx + s * px, by + py];
      poly(L, [P2(0, 0), P2(5, -8), P2(9, -9), P2(7, -4), P2(9, -2), P2(4, -1), P2(3, 2)], wc2);
      line(L, bx, by, bx + s * 8, by - 8, wc, 1);
      line(L, bx, by + 1, bx + s * 8, by - 3, wc, 1);
      dot(L, bx + s * 8, by - 9, lt(wc, 0.4));
    }
    // 뒷발
    rect(L, 12, 35 + bob, 4, 4, c1dd); rect(L, 11, 38, 6, 2, c1d); dot(L, 12, 39, '#ffe27a'); dot(L, 15, 39, '#ffe27a');
    rect(L, 28, 35 + bob, 4, 4, c1dd); rect(L, 27, 38, 6, 2, c1d); dot(L, 31, 39, '#ffe27a'); dot(L, 28, 39, '#ffe27a');
    // 몸통
    ell(L, cx, 32 + bob, 7.5, 5.2, c1);
    ell(L, cx - 1.5, 30.5 + bob, 5.4, 3.2, c1l);
    ell(L, cx, 34 + bob, 4.2, 3.0, belly);
    dot(L, cx - 2, 34 + bob, dk(belly, 0.2)); dot(L, cx + 2, 35 + bob, dk(belly, 0.15));
    // 앞발
    rect(L, 17, 34 + bob, 4, 5, c1); rect(L, 16, 39, 5, 1, c1d); rect(L, 17, 35 + bob, 1, 3, c1l);
    rect(L, 23, 34 + bob, 4, 5, c1); rect(L, 23, 39, 5, 1, c1d); rect(L, 23, 35 + bob, 1, 3, c1l);
    // 목 + 머리
    line(L, cx, 28 + bob, cx, 24 + bob, c1, 7);
    const hy = 19 + bob;
    ell(L, cx, hy, 6.2, 5.4, c1);
    ell(L, cx - 1.4, hy - 1.6, 4.2, 3.0, c1l);
    // 주둥이
    ell(L, cx, hy + 3, 3.8, 2.6, c1);
    ell(L, cx, hy + 2.6, 2.8, 1.7, c1l);
    dot(L, cx - 1.6, hy + 1.5, dk(c1, 0.55)); dot(L, cx + 1.6, hy + 1.5, dk(c1, 0.55));
    line(L, cx - 2, hy + 3.6, cx + 2, hy + 3.6, dk(c1, 0.45), 1);
    dot(L, cx - 1, hy + 4, '#ffffff'); dot(L, cx + 1, hy + 4, '#ffffff');
    // 눈 (크게, 좌우)
    const eye = a.eye || '#ffd35a';
    for (const ex0 of [16, 24]) {
      rect(L, ex0, hy - 2, 2, 2, eye); dot(L, ex0, hy - 2, '#ffffff'); dot(L, ex0 + 1, hy - 1, '#3a2a10');
      dot(L, ex0, hy - 3, dk(c1, 0.4)); dot(L, ex0 + 1, hy - 3, dk(c1, 0.4));
    }
    // 뿔
    const hc = a.horns || '#d0ffe0';
    for (const s of [-1, 1]) {
      const bx = cx + s * 4.5, by = hy - 4;
      line(L, bx, by, bx + s * 2.5, by - 4, hc, 2);
      dot(L, bx + s * 2.5, by - 5, lt(hc, 0.4));
    }
    // 등 가시
    dot(L, cx - 3, 26 + bob, a.c3 || '#ffe27a'); dot(L, cx + 3, 26 + bob, a.c3 || '#ffe27a');
  }

  function renderFrontFrame(id, a, def, frame) {
    const L = newLayer();
    const sp = speciesOf(id);
    if (sp === 'golem') drawGolemFront(L, a, frame);
    else if (sp === 'robot') drawRobotFront(L, a, frame);
    else if (sp === 'pumpkin') drawPumpkinFront(L, a, frame);
    else if (sp === 'dragonlet') drawDragonletFront(L, a, frame);
    else {
      const B = BUILDS[a.build] || BUILDS.hero;
      const g = frontGeo(a, frame, B);
      const P = palette(a);
      frontCape(L, a, g);
      frontWings(L, a, g);
      frontTail(L, a, g);
      frontQuiver(L, a, g, P);
      frontHairBack(L, a, g, P);
      frontScarfTail(L, a, g);
      frontCollar(L, a, g);
      if (sp === 'mer') frontMerTail(L, a, g, P);
      else frontLegs(L, a, g, P);
      frontTorso(L, a, g, P, sp);
      frontWeapon(L, a, g, P, sp, def);
      if (sp === 'catfolk') frontCatHead(L, a, g, P);
      else if (sp === 'dragonkin') frontDragonkinHead(L, a, g, P);
      else frontHumanHead(L, a, g, P, sp);
    }
    return bake(L, 21.5);
  }

  function renderFrame(id, a, def, frame) {
    if (frame === 'front0' || frame === 'front1') return renderFrontFrame(id, a, def, frame);
    const L = newLayer();
    const sp = speciesOf(id);
    if (sp === 'slime') drawSlime(L, a, frame, false);
    else if (sp === 'kingSlime') drawSlime(L, a, frame, true);
    else if (sp === 'wolf') drawWolf(L, a, frame);
    else if (sp === 'bat') drawBat(L, a, frame);
    else if (sp === 'golem') drawGolem(L, a, frame);
    else if (sp === 'robot') drawRobot(L, a, frame);
    else if (sp === 'pumpkin') drawPumpkin(L, a, frame);
    else if (sp === 'dragonlet') drawDragonlet(L, a, frame);
    else drawDoll(L, a, def, frame, sp);
    return bake(L);
  }

  /* ══════════ 메인 캔버스 합성 ══════════ */
  function scaleK(s) {
    // s: 기존 벡터 렌더러(세로 40단위) 배율. 픽셀 그리드(≈36행)에 맞춰 변환.
    if (s >= 1.45) return Math.max(1, Math.floor(s + 0.2));   // 도감·큰 초상화: 정수 배
    if (s >= 0.8) return 1;                                    // 전장 유닛·중간 초상화: 1:1 정수
    return Math.max(0.45, Math.round(s * 1.15 * 20) / 20);     // 작은 벤치·로스터 아이콘: 축소
  }
  function drawSprite(g, cacheKey, id, a, def, opt) {
    opt = opt || {};
    const s = opt.s != null ? opt.s : 1;
    const k = scaleK(s);
    const t = opt.t || 0;
    const frame = pickFrame(a, def, opt, t);
    const entry = spriteFor(cacheKey + '|' + frame, () => renderFrame(id, a, def, frame));
    const facing = opt.facing === -1 ? -1 : 1;
    const isFront = frame === 'front0' || frame === 'front1';
    const axBase = isFront ? 21.5 : AX;
    const flash = cl(opt.flash || 0, 0, 1);
    const hurt = cl(opt.hurt || 0, 0, 1);
    const sil = !!opt.sil;
    const px0 = Math.round(opt.x || 0), py0 = Math.round(opt.y || 0);
    const ga = g.globalAlpha == null ? 1 : g.globalAlpha;
    // 배틀 3/4 측면 2.5D 연출(발밑 오라 링 · 발광 림 · 무기 글린트 · 잔상)
    const battleLook = !isFront && !opt.front && !opt.portrait && !sil && opt.battle !== false;
    const ringCol = opt.ring || (a && (a.c3 || a.wcol)) || '#ffd76a';

    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(px0, py0);

    // ── 발밑 오라 링 (2중 링 + 회전 불티 + 바닥 광휘) ──
    if (battleLook && !opt.noRing) {
      const rp = 0.72 + 0.28 * Math.sin(t * 5 + (opt.seed || 0));
      const rr = (opt.ringScale || 1) * k;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const grd = g.createRadialGradient(0, -2 * k, 1, 0, -2 * k, 19 * rr);
      grd.addColorStop(0, hexA2(ringCol, 0.30 * rp)); grd.addColorStop(0.55, hexA2(ringCol, 0.14 * rp)); grd.addColorStop(1, hexA2(ringCol, 0));
      g.fillStyle = grd;
      g.beginPath(); g.ellipse(0, -2 * k, 19 * rr, 8.4 * rr, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = hexA2(ringCol, 0.9 * rp); g.lineWidth = 1.7 * Math.max(0.8, k * 0.8);
      g.beginPath(); g.ellipse(0, -2 * k, 13 * rr, 5.6 * rr, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = hexA2('#ffffff', 0.55 * rp); g.lineWidth = 0.8;
      g.beginPath(); g.ellipse(0, -2 * k, 9.4 * rr, 4 * rr, 0, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 4; i++) {
        const aa = t * 2.4 + i * Math.PI / 2;
        g.fillStyle = hexA2(i % 2 ? '#ffffff' : ringCol, 0.9 * rp);
        g.fillRect(Math.cos(aa) * 13 * rr - 1, -2 * k + Math.sin(aa) * 5.6 * rr - 1, 2, 2);
      }
      g.restore();
    }

    // ── 타원형 접지 그림자 (도트 디더) ──
    if (!opt.noShadow && !sil) {
      const span = cl(entry.sx1 - entry.sx0 + 5, 10, 36);
      const sh = shadowFor(span);
      const leftCol = Math.round((entry.sx0 + entry.sx1 + 1) / 2 - span / 2) - axBase;
      g.drawImage(sh, leftCol * k, (FEET - 2) * k, span * k, 6 * k);
    }
    // ── 각성/시전 오라 ──
    if (opt.aura && !sil) {
      const pulse = 0.6 + Math.sin(t * 4) * 0.2;
      g.save(); g.globalAlpha = ga * 0.42 * pulse;
      const gr = g.createRadialGradient(0, -20 * k, 1, 0, -20 * k, 24 * k);
      gr.addColorStop(0, opt.aura); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(-26 * k, -46 * k, 52 * k, 52 * k);
      g.restore();
    }

    g.scale(facing * k, k);
    const knock = hurt > 0.03 ? -Math.round(hurt * 1.5) : 0;
    const dx = -axBase + knock, dy = -(FEET + 1);

    // ── 달리기/공격 잔상 속도선 ──
    if (battleLook && (opt.anim === 'walk' || opt.atk != null)) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const sp = opt.anim === 'walk' ? 0.34 : 0.5;
      for (let i = 0; i < 3; i++) {
        const ly = -8 - i * 5 - ((t * 30 + i * 7) % 4);
        const lx = -axBase - 6 - i * 3 - ((t * 40 + i * 5) % 5);
        g.fillStyle = hexA2(ringCol, sp * (0.7 - i * 0.18));
        g.fillRect(lx, ly, 7 + i * 2, 1);
      }
      g.restore();
    }

    // ── 바깥 림 발광(선명한 외곽선) ──
    if (battleLook && entry.rm) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.globalAlpha = ga * (0.26 + 0.14 * Math.sin(t * 4.6 + (opt.seed || 0)) + (flash > 0.1 ? 0.35 : 0));
      g.drawImage(rimTinted(entry, opt.rim || lt(ringCol, 0.35)), dx, dy);
      g.restore();
    }

    if (sil) {
      g.drawImage(tinted(entry, 'sil', SIL), dx, dy);
    } else {
      g.drawImage(entry.c, dx, dy);
      // ── 무기·금장 하이라이트 글린트 ──
      if (battleLook && entry.glint) {
        const gp = 0.20 + 0.16 * Math.sin(t * 6 + (opt.seed || 0)) + (opt.atk != null ? 0.40 : 0) + (opt.cast ? 0.30 : 0);
        g.save(); g.globalCompositeOperation = 'lighter';
        g.globalAlpha = ga * cl(gp, 0.08, 0.82);
        g.drawImage(entry.glint, dx, dy);
        g.restore();
      }
      if (flash > 0.03) {
        g.globalAlpha = ga * flash * 0.9;
        g.drawImage(tinted(entry, 'white', '#ffffff'), dx, dy);
        g.globalAlpha = ga;
      } else if (hurt > 0.03) {
        g.globalAlpha = ga * hurt * 0.45;
        g.drawImage(tinted(entry, 'red', '#ff5a4a'), dx, dy);
        g.globalAlpha = ga;
      }
    }
    g.restore();
  }

  function drawFighter(g, def, opt) {
    opt = opt || {};
    if (!def) return;
    const a0 = (def.art) || {};
    const asc = !!opt.asc && !!def.hidden;
    const a = (asc && a0.asc) ? Object.assign({}, a0, a0.asc) : a0;
    const id = def.id || 'x';
    drawSprite(g, 'c|' + id + '|' + (asc ? 1 : 0), id, a, def, opt);
  }

  function drawEnemy(g, key, opt) {
    opt = opt || {};
    // 투기장 상대 영웅(charId / charId_asc)은 영웅 도트로 그린다
    let asc = false, cid = key;
    if (typeof key === 'string' && key.length > 4 && key.slice(-4) === '_asc') { asc = true; cid = key.slice(0, -4); }
    if (typeof CH_BY_ID !== 'undefined' && CH_BY_ID[cid]) {
      const cd = CH_BY_ID[cid];
      const a0 = cd.art || {};
      const a = (asc && a0.asc) ? Object.assign({}, a0, a0.asc) : a0;
      drawSprite(g, 'c|' + cid + '|' + (asc ? 1 : 0), cid, a, cd, opt);
      return;
    }
    if (key === 'slime' || key === 'kingSlime' || key === 'wolf' || key === 'bat') {
      drawSprite(g, 'e|' + key, key, {}, { weapon: 'none' }, opt);
      return;
    }
    const d = EDEF[key] || EDEF.goblin;
    drawSprite(g, 'e|' + key, key, d.art, d, opt);
  }

  return { drawFighter, drawEnemy, EDEF };
})();
