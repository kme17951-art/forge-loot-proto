'use strict';
/* ═══════════════════════════════════════════════════════════════════════
   RIG · R8 전장 픽셀아트(도트) 렌더러  (RIG.VERSION = 'r8-pixel')
   ─────────────────────────────────────────────────────────────────────
   · 전장(Battlefield)의 아군 30종 영웅 · 히든 전직(각성) · 적/보스 전원을
     저해상도 픽셀 그리드(오프스크린 72×84 캔버스)에 1×1 픽셀 단위로 작화해
     `imageSmoothingEnabled = false` 정수배 확대로 합성한다.
   · 굵은 검정 벡터 외곽선을 버리고, 소재 고유 색을 어둡게 누른
     1픽셀 셀렉티브 컬러 아웃라인(윗면은 살짝 밝게)을 자동 베이킹한다.
   · 피부·머리·갑옷·망토·무기는 하이라이트·기본·그림자·딥셰도우 3~4단 도트 명암.
   · 아담한 SD 비율(약 2.0~2.2등신) · 3/4 측면 시선 · 발 접지(바닥 행 FEET).
   · 프레임 교체 + 픽셀 오프셋:
       idle0/1(호흡 바운스) · walk0~3(다리 앞뒤 교차 스텝) · atkw/atk/atkr(공격) ·
       aim/recoil(활/총) · cast0/1(마법 시전) · hurt(피격) · win0/1(승리) · stun0/1(기절)
   · 정면 SD 일러스트(도감·장비창·덱 바의 CHAR_ART)는 그대로 두고 전장만 도트로 그린다.
   · 좌표: 스프라이트 로컬(+x = 진행 방향)로 작화하고 그릴 때 dir 로 좌우 반전.
   ═══════════════════════════════════════════════════════════════════════ */
const RIG = (function () {
  /* ───────────── 픽셀 그리드 ───────────── */
  const GW = 72, GH = 84;       // 오프스크린 픽셀 캔버스 크기
  const FEET = 80;              // 발바닥(밑창) 행 — 모든 캐릭터 접지선
  const AX = 32;                // 몸통 중심 열(가로 앵커)
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const TAU = Math.PI * 2;

  /* ───────────── 색 유틸 ───────────── */
  function rgbOf(h) {
    h = String(h || '#000000');
    if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    const n = parseInt(h.slice(1, 7), 16);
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
  const lt = (h, t) => mixc(h, '#fff8ee', t);
  const dk = (h, t) => mixc(h, '#0a0614', t);

  /* ───────────── 픽셀 레이어 & 프리미티브 ───────────── */
  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    if (x) x.imageSmoothingEnabled = false;
    return c;
  }
  function newLayer() {
    const c = newCanvas(GW, GH);
    return { c, x: c.getContext('2d'), m: new Uint8Array(GW * GH), cols: new Array(GW * GH).fill(null), eye: [] };
  }
  /* R9: 눈 픽셀 기록용 도트 — 16비트 점눈 통계(유색 점눈 + 작은 하이라이트 비율)를 bake 에서 계산 */
  function eyePix(L, x, y, col) {
    dot(L, x, y, col);
    if (L.eye && col) L.eye.push(col);
  }
  function dot(L, x, y, col) {
    x = Math.round(x); y = Math.round(y);
    if (!col || x < 0 || y < 0 || x >= GW || y >= GH) return;
    const i = y * GW + x;
    L.cols[i] = col; L.m[i] = 1;
    L.x.fillStyle = col; L.x.fillRect(x, y, 1, 1);
  }
  function rect(L, x, y, w, h, col) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (!col || w <= 0 || h <= 0) return;
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(GW, x + w), y1 = Math.min(GH, y + h);
    if (x1 <= x0 || y1 <= y0) return;
    L.x.fillStyle = col; L.x.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let yy = y0; yy < y1; yy++) { const row = yy * GW; for (let xx = x0; xx < x1; xx++) { const i = row + xx; L.m[i] = 1; L.cols[i] = col; } }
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
  /* 타원 안이면서 (cx+ox, cy+oy) 로 살짝 옮긴 타원 밖 = 아래·뒤쪽 초승달 그늘 */
  function crescent(L, cx, cy, rx, ry, ox, oy, col) {
    if (!col) return;
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(GW - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(GH - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const ex = (x + 0.5 - (cx + ox)) / (rx - 0.2), ey = (y + 0.5 - (cy + oy)) / (ry - 0.2);
      if (ex * ex + ey * ey <= 1) continue;
      dot(L, x, y, col);
    }
  }
  function ellRing(L, cx, cy, rx, ry, th, col) {
    if (!col) return;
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
    for (let i = 0; i < 300; i++) {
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
  /* 세로 그라데이션 느낌의 2단 음영 사각형 (아래 1~2행 어둡게) */
  function rectSh(L, x, y, w, h, col, colD) {
    rect(L, x, y, w, h, col);
    if (colD && h > 2) rect(L, x, y + h - 1, w, 1, colD);
  }

  /* ───────────── 셀렉티브 컬러 아웃라인 베이킹 ───────────── */
  /* 소재 색을 어둡게 누르되(검정 금지) 어두운 배경에서도 윤곽이 보이게 살짝 띄운다 */
  function outlineOf(h) {
    let o = mixc(h, '#0a0512', 0.70);
    const c = rgbOf(o);
    if (c[0] + c[1] + c[2] < 105) o = mixc(o, '#30264c', 0.52);   // 어두운 소재(검은 머리·망토)도 보이게
    return o;
  }
  function bake(L) {
    const c = newCanvas(GW, GH), x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(L.c, 0, 0);
    const fm = new Uint8Array(GW * GH);
    fm.set(L.m);
    const fillSet = new Set();
    for (let i = 0; i < L.cols.length; i++) if (L.m[i] && L.cols[i]) fillSet.add(L.cols[i]);
    const outSet = new Set();
    for (let y = 0; y < GH; y++) {
      for (let xx = 0; xx < GW; xx++) {
        const i = y * GW + xx;
        if (L.m[i]) continue;
        let col = null, fromAbove = false;
        if (y + 1 < GH && L.m[i + GW]) { col = L.cols[i + GW]; fromAbove = true; }          // 아래가 채워짐 → 윗면 외곽선
        else if (xx > 0 && L.m[i - 1]) col = L.cols[i - 1];
        else if (xx < GW - 1 && L.m[i + 1]) col = L.cols[i + 1];
        else if (y > 0 && L.m[i - GW]) col = L.cols[i - GW];
        if (!col) continue;
        let oc = outlineOf(col);
        if (fromAbove) oc = mixc(oc, '#fff4e0', 0.10);                                      // 윗면은 한 톤 밝게
        x.fillStyle = oc; x.fillRect(xx, y, 1, 1);
        fm[i] = 1; outSet.add(oc);
      }
    }
    // 접지 스팬(발밑 그림자) · 바운딩 박스 · 통계
    let sx0 = GW, sx1 = -1, bx0 = GW, bx1 = -1, by0 = GH, by1 = -1, px = 0;
    for (let yy = 0; yy < GH; yy++) for (let xx = 0; xx < GW; xx++) {
      const i = yy * GW + xx;
      if (L.m[i]) {
        px++;
        if (xx < bx0) bx0 = xx; if (xx > bx1) bx1 = xx; if (yy < by0) by0 = yy; if (yy > by1) by1 = yy;
        if (yy >= FEET - 2 && yy <= FEET) { if (xx < sx0) sx0 = xx; if (xx > sx1) sx1 = xx; }
      }
    }
    if (sx1 < sx0) { sx0 = AX - 8; sx1 = AX + 8; }
    if (bx1 < bx0) { bx0 = AX - 8; bx1 = AX + 8; by0 = FEET - 40; by1 = FEET; }
    const stats = {
      gw: GW, gh: GH, fillTones: fillSet.size, outlineTones: outSet.size,
      pixels: px, bbox: [bx0, by0, bx1, by1], grounded: by1 === FEET,
      pureBlack: outSet.has('#000000') || fillSet.has('#000000')
    };
    // R9: 16비트 도트 눈 통계 — 유색 점눈(colored) + 작은 흰 하이라이트(white) + 사용 색 수
    const eyeCols = L.eye || [];
    let eyeWhite = 0, eyeColored = 0;
    const eyeSet = new Set();
    for (const ec of eyeCols) {
      const rgb = rgbOf(ec);
      if (rgb[0] >= 235 && rgb[1] >= 235 && rgb[2] >= 225) eyeWhite++; else eyeColored++;
      eyeSet.add(ec);
    }
    stats.eye = { n: eyeCols.length, white: eyeWhite, colored: eyeColored, distinct: eyeSet.size };
    return { c, fm, sx0, sx1, tint: {}, stats };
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
    const w = span, h = 7;
    s = newCanvas(w, h);
    const x = s.getContext('2d');
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
      const dx = (i + 0.5 - w / 2) / (w / 2), dy = (y + 0.5 - h / 2) / (h / 2);
      const d = dx * dx + dy * dy;
      if (d > 1) continue;
      if (((i + y) & 1) && d > 0.42) continue;          // 도트 디더
      x.fillStyle = d < 0.42 ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.25)';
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

  /* ───────────── 종족 · 무기 분류 ───────────── */
  const SP_BY_ID = {
    babyDragon: 'dragonlet', stoneGolem: 'golem', clockwork: 'robot', pumpkinFairy: 'pumpkin',
    catRogue: 'catfolk', siren: 'mer', dragonborn: 'dragonkin'
  };
  const SP_BY_EK = { slime: 'slime', kingSlime: 'kingSlime', wolf: 'wolf', bat: 'bat', lavaLord: 'lavaGolem', stoneGolemF: 'golem' };
  function speciesOf(id) { return SP_BY_ID[id] || SP_BY_EK[id] || ''; }
  function weaponClass(wt) {
    if (wt === 'bow') return 'bow';
    if (wt === 'gun') return 'gun';
    if (wt === 'staff' || wt === 'orb') return 'magic';
    return 'melee';
  }
  /* RIG 표준 무기 스타일 이름(호환용: qa·테스트가 specOf(id).style 로 무기 분류를 확인) */
  function styleOf(id, a) {
    const c = (typeof CH_BY_ID !== 'undefined' && CH_BY_ID[id]) || null;
    const w = (c && c.weapon) || 'sword';
    if (id === 'bard' || (a && a.offhand === 'lute')) return 'lute';
    if (a && a.weapon === 'none') return 'golem';
    if (w === 'dagger') return (a && a.dual) ? 'dual' : 'dagger';
    return w || 'sword';
  }

  /* ───────────── 프레임 선택 ───────────── */
  function pickFrame(a, def, o) {
    const wt = a.weapon || (def && def.weapon) || 'sword';
    const cls = weaponClass(wt);
    const t = o.t || 0, seed = o.seed || 0;
    if (o.hurt > 0.35 && !o.win) return 'hurt';
    if (o.win) return (Math.floor(t * 5.5 + seed) & 1) ? 'win1' : 'win0';
    if (o.stun) return (Math.floor(t * 5 + seed) & 1) ? 'stun1' : 'stun0';
    const atk = o.castP != null ? o.castP : o.atkP;
    if (o.castP != null) {
      const p = cl(o.castP, 0, 1);
      if (cls === 'bow' || cls === 'gun') return p < 0.46 ? 'aim' : 'recoil';
      if (cls === 'magic') return p < 0.44 ? 'cast0' : 'cast1';
      return p < 0.34 ? 'atkw' : (p < 0.72 ? 'atk' : 'atkr');
    }
    if (o.atkP != null) {
      const p = cl(o.atkP, 0, 1);
      if (cls === 'bow' || cls === 'gun') return p < 0.5 ? 'aim' : 'recoil';
      if (cls === 'magic') return p < 0.42 ? 'cast0' : 'cast1';
      return p < 0.30 ? 'atkw' : (p < 0.70 ? 'atk' : 'atkr');
    }
    if (o.moving) {
      const ph = o.walkPhase || 0;
      const i = Math.floor(((ph % TAU) + TAU) % TAU / (Math.PI / 2)) & 3;
      return 'walk' + i;
    }
    const br = o.breath == null ? 1 : o.breath;
    const f = br < 0.5 ? 0 : (Math.floor(t * 2.4 + seed) & 1);
    return 'idle' + f;
  }

  /* ───────────── 체형 수치 (SD 2.0~2.2등신 픽셀 비율) ───────────── */
  /* hW/hH: 머리 가로·세로(px), tW/tH: 몸통, lH: 다리 길이, aW: 팔 두께, lW: 다리 두께 */
  const BUILDS = {
    hero:  { hW: 20, hH: 21, tW: 15, tH: 10, lH: 11, aW: 4, lW: 5 },
    tall:  { hW: 19, hH: 21, tW: 14, tH: 10, lH: 12, aW: 4, lW: 5 },
    slim:  { hW: 19, hH: 21, tW: 13, tH: 10, lH: 11, aW: 3, lW: 4 },
    bulky: { hW: 19, hH: 21, tW: 19, tH: 11, lH: 10, aW: 5, lW: 6 },
    chibi: { hW: 21, hH: 21, tW: 13, tH: 10, lH: 9,  aW: 4, lW: 5 },
    boss:  { hW: 24, hH: 25, tW: 22, tH: 14, lH: 16, aW: 6, lW: 7 },
    robot: { hW: 16, hH: 12, tW: 18, tH: 15, lH: 12, aW: 5, lW: 6 },
    golem: { hW: 10, hH: 8,  tW: 26, tH: 20, lH: 12, aW: 6, lW: 7 }
  };
  const NATIVE_H = { hero: 46, goblin: 42, goldGoblin: 42, skeleton: 44, skelCap: 62, lavaLord: 70, imp: 38, bat: 30, wolf: 40, slime: 30, kingSlime: 54, stoneGolemF: 44, boss: 62 };

  function palette(a) {
    const c1 = a.c1 || '#5a5a7a', c2 = a.c2 || '#2e2a40', c3 = a.c3 || '#ffd76a';
    const skin = a.skin || '#f2c49b';
    const hair = a.hair || '#3a2a2a';
    const armor = a.armor || lt(c1, 0.2);
    const shoulder = a.shoulder || lt(c1, 0.14);
    return {
      c1, c1l: lt(c1, 0.34), c1d: dk(c1, 0.26), c1dd: dk(c1, 0.48),
      c2, c2l: lt(c2, 0.3), c2d: dk(c2, 0.34), c2dd: dk(c2, 0.52),
      c3, c3l: lt(c3, 0.48), c3d: dk(c3, 0.34),
      skin, skinD: a.skinD || dk(skin, 0.24), skinL: lt(skin, 0.34), skinDD: dk(a.skinD || dk(skin, 0.24), 0.3),
      hair, hair2: a.hair2 || lt(hair, 0.36), hairD: dk(hair, 0.32), hairDD: dk(hair, 0.52),
      eye: a.eye || '#3a5aa0', glow: a.glow || null,
      armor, armorL: lt(armor, 0.42), armorD: dk(armor, 0.3), armorDD: dk(armor, 0.5),
      shoulder, shoulderL: lt(shoulder, 0.38), shoulderD: dk(shoulder, 0.34),
      wcol: a.wcol || '#e8eef8', wcol2: a.wcol2 || '#d9a441',
      glove: a.gloves || skin
    };
  }

  /* 도트 인형 기본 골격: 발바닥 FEET 고정, 위로 다리→몸통→머리 순 */
  function dollGeo(a, frame, B) {
    let dx = 0, bob = 0, stance = 0;
    if (frame === 'idle1' || frame === 'walk1' || frame === 'walk3' || frame === 'cast0' || frame === 'win1' || frame === 'stun1') bob = -1;
    if (frame === 'atkw') dx = -1;
    if (frame === 'atk') { dx = 2; stance = 1; }
    if (frame === 'atkr') dx = 1; stance = 1;
    if (frame === 'aim') dx = 1;
    if (frame === 'recoil') dx = -1;
    if (frame === 'cast1') dx = 1;
    if (frame === 'hurt') dx = -2;
    if (frame === 'win0') { dx = 0; }
    if (frame === 'win1') { dx = 0; bob = -2; }
    const legTop = FEET - B.lH + 1;
    const torsoBot = legTop;
    const torsoTop = torsoBot - B.tH;
    const shoulderY = torsoTop + 1 + bob;
    const headTop = torsoTop - B.hH + bob, headBot = torsoTop - 1 + bob;
    const g = {
      B, dx, bob, stance, legTop, torsoTop, torsoBot, shoulderY, headTop, headBot,
      cx: AX + dx, hx: AX + 1 + Math.round(dx * 0.5)
    };
    g.tL = g.cx - Math.floor(B.tW / 2); g.tR = g.tL + B.tW - 1;
    g.hL = g.hx - Math.floor(B.hW / 2); g.hR = g.hL + B.hW - 1;
    g.headCy = (g.headTop + g.headBot + 1) / 2;
    g.sx = g.tR - 1;          // 앞쪽 어깨
    g.shY = g.shoulderY + 2;
    return g;
  }

  /* ══════════ 뒤 레이어: 망토 · 날개 · 꼬리 · 활통 · 긴머리 · 스카프 꼬리 ══════════ */
  function drawCape(L, a, g, frame) {
    if (!a.cape) return;
    const cape = a.cape, len = a.capeLen == null ? 0.78 : a.capeLen;
    const fl = (frame === 'walk0' || frame === 'walk2' || frame === 'atk') ? -2 : (frame === 'atkw' || frame === 'recoil' || frame === 'aim' ? 2 : (frame === 'hurt' ? 4 : (frame === 'win1' ? -1 : 0)));
    const bot0 = Math.min(FEET - 1, g.shoulderY + 8 + Math.round(len * 22));
    const xr = g.cx - 1, xl = g.cx - 5 - Math.round(len * 7);
    for (let x = xl; x <= xr; x++) {
      const t = (x - xl) / Math.max(1, xr - xl);
      const wave = ((x + (frame === 'walk1' || frame === 'walk3' ? 1 : 0)) & 1) ? 0 : 1;
      const bot = Math.min(FEET, bot0 + wave + fl + Math.round((1 - t) * 2));
      const topY = Math.max(1, g.shoulderY - 1 + Math.round(t * 2));
      for (let y = topY; y <= bot; y++) {
        let c = cape;
        if (x === xl) c = dk(cape, 0.44);
        else if (x <= xl + 1) c = dk(cape, 0.26);
        else if (x === xr) c = lt(cape, 0.16);
        else if (y < g.shoulderY + 3) c = lt(cape, 0.28);
        else if (y >= bot - 1) c = dk(cape, 0.26);
        else if (x === xl + Math.round((xr - xl) * 0.58)) c = dk(cape, 0.18);
        dot(L, x, y, c);
      }
      dot(L, x, bot, dk(cape, 0.4));
    }
  }

  function drawWings(L, a, g, frame) {
    const wg = a.wings; if (!wg) return;
    const type = wg.t || 'feather';
    const c1 = wg.c1 || '#ffffff', c2 = wg.c2 || dk(c1, 0.35);
    const c1d = dk(c1, 0.28), c1l = lt(c1, 0.45), c2l = lt(c2, 0.3);
    const lift = (frame === 'walk0' || frame === 'walk2' || frame === 'atk' || frame === 'win1') ? -2 : ((frame === 'atkw' || frame === 'aim' || frame === 'recoil' || frame === 'hurt') ? 2 : 0);
    const bx = g.cx - 3, by = g.shoulderY + 3 + lift;
    if (type === 'feather') {
      poly(L, [[bx + 1, by], [bx - 3, by - 8], [bx - 8, by - 15], [bx - 13, by - 20], [bx - 19, by - 23],
        [bx - 18, by - 15], [bx - 21, by - 11], [bx - 16, by - 7], [bx - 17, by - 2], [bx - 11, by], [bx - 10, by + 5], [bx - 3, by + 4]], c1);
      line(L, bx - 1, by - 2, bx - 17, by - 21, c2, 1);
      line(L, bx - 5, by - 10, bx - 19, by - 12, c2, 1);
      line(L, bx - 6, by - 6, bx - 15, by - 3, c1d, 1);
      line(L, bx - 8, by - 13, bx - 15, by - 18, c1d, 1);
      dot(L, bx - 18, by - 22, c1l); dot(L, bx - 13, by - 16, c1l); dot(L, bx - 11, by - 8, c1l); dot(L, bx - 19, by - 10, c1l);
    } else if (type === 'bat') {
      poly(L, [[bx + 1, by], [bx - 4, by - 8], [bx - 11, by - 12], [bx - 10, by - 6], [bx - 17, by - 7],
        [bx - 13, by - 1], [bx - 18, by + 4], [bx - 10, by + 3], [bx - 9, by + 8], [bx - 3, by + 4]], c1);
      line(L, bx - 1, by - 2, bx - 11, by - 11, c2, 1);
      line(L, bx - 3, by, bx - 16, by - 5, c2, 1);
      line(L, bx - 3, by + 1, bx - 16, by + 4, c2, 1);
      line(L, bx - 1, by - 1, bx - 9, by - 8, c2l, 1);
      dot(L, bx - 12, by - 11, c2l); dot(L, bx - 17, by - 6, c2l); dot(L, bx - 17, by + 4, c2l);
    } else if (type === 'dragon') {
      poly(L, [[bx + 1, by + 1], [bx - 3, by - 6], [bx - 9, by - 12], [bx - 8, by - 5], [bx - 14, by - 3],
        [bx - 9, by + 1], [bx - 9, by + 6], [bx - 3, by + 4]], c1);
      line(L, bx - 1, by, bx - 9, by - 11, c2, 1);
      line(L, bx - 2, by + 1, bx - 13, by - 2, c2, 1);
      line(L, bx - 2, by + 2, bx - 8, by + 5, c2, 1);
      dot(L, bx - 9, by - 12, c1l); dot(L, bx - 14, by - 3, c1l); dot(L, bx - 9, by + 6, c1l);
    } else { // fairy
      ell(L, bx - 4, by - 6, 3.6, 6.4, lt(c1, 0.2));
      ell(L, bx - 4, by - 3, 2.0, 4.0, c1);
      ell(L, bx - 5, by + 3, 2.6, 4.2, lt(c1, 0.15));
      ell(L, bx - 5, by + 3, 1.2, 2.0, c2);
      dot(L, bx - 4, by - 11, c1l); dot(L, bx - 6, by + 6, c1l); dot(L, bx - 8, by - 6, c1l);
    }
  }

  function drawTailBack(L, a, g, frame) {
    if (!a.tail || a.tail === 'mer') return;
    const col = a.tailCol || a.c1 || '#4a8a6a', col2 = a.tailCol2 || lt(col, 0.35);
    const sway = (frame === 'walk0' || frame === 'walk2') ? 2 : ((frame === 'idle1' || frame === 'atk' || frame === 'win1') ? -2 : 0);
    const hx = g.cx - 4, hy = g.legTop;
    if (a.tail === 'cat') {
      line(L, hx, hy, hx - 5, hy - 2 + sway, col, 3);
      line(L, hx - 5, hy - 2 + sway, hx - 8, hy - 9 + sway, col, 3);
      line(L, hx - 8, hy - 9 + sway, hx - 6, hy - 14 + sway, lt(col, 0.25), 2);
      line(L, hx - 4, hy - 2 + sway, hx - 7, hy - 8 + sway, dk(col, 0.25), 1);
      dot(L, hx - 6, hy - 14 + sway, lt(col, 0.5));
    } else if (a.tail === 'fox9') {
      const n = Math.min(6, a.tailN || 3);
      for (let i = 0; i < n; i++) {
        const tx = hx - 1 - i * 3, ty = hy + 2 - i * 3 + sway;
        ell(L, tx - 2, ty - 6, 3.4, 7.0, i % 2 ? col : col2);
        ell(L, tx - 3, ty - 10, 2.2, 3.2, i % 2 ? col : col2);
        ell(L, tx - 4, ty - 13, 1.6, 2.4, lt(col, 0.72));
        dot(L, tx - 4, ty - 15, '#ffffff'); dot(L, tx - 2, ty - 14, '#fff4f8'); dot(L, tx - 3, ty - 4, dk(col, 0.2));
      }
    } else { // dragon
      line(L, hx, hy + 2, hx - 8, hy + 3 + sway, col, 4);
      line(L, hx - 8, hy + 3 + sway, hx - 13, hy - 3 + sway, col, 3);
      line(L, hx - 13, hy - 3 + sway, hx - 11, hy - 9 + sway, col2, 3);
      line(L, hx - 11, hy - 9 + sway, hx - 8, hy - 12 + sway, col2, 2);
      dot(L, hx - 7, hy - 13 + sway, lt(col2, 0.4));
      dot(L, hx - 5, hy + 1 + sway, col2); dot(L, hx - 10, hy + 1 + sway, col2); dot(L, hx - 13, hy - 4 + sway, lt(col, 0.4));
      dot(L, hx - 11, hy + 4 + sway, dk(col, 0.25));
    }
  }

  function drawHairBack(L, a, g, P, frame) {
    const hs = a.hs || 'short';
    if (hs !== 'long' && hs !== 'flow' && hs !== 'pony' && hs !== 'twin') return;
    const sw = (frame === 'walk0' || frame === 'walk2' || frame === 'atk') ? -1 : ((frame === 'atkw' ? 1 : 0));
    // 뒤통수 머리 덩어리(머리 뒤에 살짝 보이게)
    ell(L, g.hx - 2, g.headCy + 1, g.B.hW / 2 - 0.5, g.B.hH / 2 + 0.6, P.hairD);
    if (hs === 'pony') {
      line(L, g.hx - 6, g.headCy - 4, g.hx - 11 + sw, g.headCy + 2, P.hair, 3);
      line(L, g.hx - 11 + sw, g.headCy + 2, g.hx - 13 + sw, g.headCy + 10, P.hair, 3);
      dot(L, g.hx - 13 + sw, g.headCy + 12, P.hair2); dot(L, g.hx - 14 + sw, g.headCy + 8, P.hairD);
    } else if (hs === 'twin') {
      line(L, g.hx - 6, g.headCy, g.hx - 11 + sw, g.headCy + 5, P.hair, 3);
      line(L, g.hx - 11 + sw, g.headCy + 5, g.hx - 12 + sw, g.headCy + 12, P.hair, 3);
      dot(L, g.hx - 12 + sw, g.headCy + 14, P.hair2); dot(L, g.hx - 13 + sw, g.headCy + 9, P.hairD);
    }
    if (hs === 'long' || hs === 'flow' || hs === 'twin') {
      const len = hs === 'flow' ? 1 : 0;
      const endY = g.shoulderY + 7 + len * 4;
      for (let y = g.headTop + 4; y <= endY; y++) {
        const t = (y - g.headTop) / (endY - g.headTop);
        const xl = Math.round(g.hL - 1 - t * 3 + sw * t), xr = Math.round(g.hL + 5 - t * 2.5);
        for (let x = xl; x <= xr; x++) {
          let c = x === xl ? P.hairD : (x < g.hL + 2 ? P.hair : dk(P.hair, 0.18));
          if (x === xr && y > g.headTop + 8) continue;
          dot(L, x, y, c);
        }
      }
      if (hs === 'flow') { dot(L, g.hL - 2, endY - 2, P.hair2); dot(L, g.hL - 1, g.headTop + 8, P.hair2); dot(L, g.hL, endY - 4, P.hair2); }
    }
  }

  function drawScarfTail(L, a, g, frame) {
    if (!a.scarf) return;
    const sc = a.scarf;
    const flut = (frame === 'walk0' || frame === 'walk2' || frame === 'atk' || frame === 'win1') ? -2 : ((frame === 'atkw' ? 1 : 0));
    const y0 = g.shoulderY - 1;
    line(L, g.cx - 4, y0 + 1, g.cx - 9, y0 + 3 + flut, sc, 3);
    line(L, g.cx - 9, y0 + 3 + flut, g.cx - 13, y0 + 1 + flut, dk(sc, 0.22), 3);
    line(L, g.cx - 4, y0 + 1, g.cx - 9, y0 + 2 + flut, lt(sc, 0.28), 1);
    dot(L, g.cx - 14, y0 + 1 + flut, lt(sc, 0.3));
  }

  function drawBackExtras(L, a, g, P, frame) {
    // 활통
    if (a.quiver) {
      line(L, g.tL + 3, g.shoulderY + 4, g.tL - 2, g.shoulderY - 6, '#7a5634', 3);
      line(L, g.tL + 2, g.shoulderY + 3, g.tL - 2, g.shoulderY - 5, '#a87a4e', 1);
      dot(L, g.tL - 3, g.shoulderY - 8, '#f0e8d8'); dot(L, g.tL - 1, g.shoulderY - 7, '#f0e8d8'); dot(L, g.tL - 4, g.shoulderY - 6, '#e8e0d0');
    }
    // 목 깃(뱀파이어)
    if (a.collar) {
      const cc = a.collar;
      poly(L, [[g.hL - 1, g.headBot + 2], [g.hL - 5, g.headTop + 3], [g.hL - 1, g.headTop + 7], [g.hL + 3, g.headBot + 2]], cc);
      poly(L, [[g.hR + 1, g.headBot + 2], [g.hR + 4, g.headTop + 4], [g.hR + 1, g.headTop + 8], [g.hR - 3, g.headBot + 2]], dk(cc, 0.22));
      dot(L, g.hL - 4, g.headTop + 4, lt(cc, 0.3)); dot(L, g.hR + 3, g.headTop + 5, lt(cc, 0.25));
    }
  }

  /* ══════════ 다리 / 치마 / 인어 꼬리 ══════════ */
  function drawLegs(L, a, g, P, frame) {
    const B = g.B;
    const body = a.body || 'armor';
    const isRobe = body === 'robe' || a.robe;
    if (isRobe) { drawSkirt(L, a, g, P, frame); return; }
    const legCol = body === 'plate' ? P.armor : ((body === 'scale' || body === 'dragon') ? P.c1 : (body === 'bone' ? P.skin : P.c2));
    const bootCol = body === 'plate' ? dk(P.c1, 0.3) : (body === 'bone' ? dk(P.skin, 0.45) : '#4a3226');
    const w = B.lW;
    let nf = 1, ff = -1, lift = 0, liftF = 0;
    if (frame === 'walk0') { nf = 3; ff = -3; }
    else if (frame === 'walk2') { nf = -3; ff = 3; }
    else if (frame === 'walk1') { nf = 0; ff = 0; liftF = 3; }
    else if (frame === 'walk3') { nf = 0; ff = 0; lift = 3; }
    else if (frame === 'atk' || frame === 'atkr') { nf = 3; ff = -3; }
    else if (frame === 'atkw') { nf = -1; ff = 1; }
    else if (frame === 'aim' || frame === 'recoil') { nf = 2; ff = -2; }
    else if (frame === 'cast0') { nf = 0; ff = 0; }
    else if (frame === 'cast1') { nf = 2; ff = -1; }
    else if (frame === 'hurt') { nf = -2; ff = 2; }
    else if (frame === 'win0' || frame === 'win1') { nf = 2; ff = -2; if (frame === 'win1') lift = 2; }
    else if (frame === 'stun0' || frame === 'stun1') { nf = 1; ff = -1; }
    const stride = w >= 6 ? 5 : 4;
    const offN = Math.round(nf * stride / 3), offF = Math.round(ff * stride / 3);
    const drawOne = (cxLeg, off, col, colD, boot, isNear, liftPx) => {
      const top = g.legTop, bot = FEET - liftPx;
      for (let y = top; y <= bot; y++) {
        const t = (y - top) / Math.max(1, FEET - top);
        const xc = Math.round(cxLeg + off * t);
        const ww = y > top + (B.lH * 0.62) ? w - (w >= 5 ? 1 : 0) : w;
        const x0 = xc - Math.floor(ww / 2);
        for (let i = 0; i < ww; i++) {
          let c = col;
          if (i === 0) c = colD;
          else if (i === ww - 1) c = lt(col, 0.26);
          else if (i === 1 && ww >= 5) c = dk(col, 0.12);
          if (y >= FEET - 3 - liftPx) {                         // 부츠
            c = (i === ww - 1) ? dk(boot, 0.26) : boot;
            if (y === FEET - 3 - liftPx) c = lt(boot, 0.3);      // 부츠 커프
            if (y === bot) c = dk(boot, 0.34);                   // 밑창
          }
          dot(L, x0 + i, y, c);
        }
      }
      // 발끝 1px 앞으로
      rect(L, Math.round(cxLeg + off) + Math.ceil(w / 2) - 1, bot - 1, 1, 2, isNear ? boot : dk(boot, 0.32));
      dot(L, Math.round(cxLeg + off) + Math.ceil(w / 2) - 1, bot - 1, isNear ? lt(boot, 0.3) : boot);
    };
    const farX = g.cx - Math.floor(B.tW / 5) - (B.tW >= 18 ? 1 : 0), nearX = g.cx + Math.floor(B.tW / 9);
    drawOne(farX, offF, dk(legCol, 0.22), dk(legCol, 0.44), dk(bootCol, 0.3), false, liftF);   // 먼쪽 다리
    drawOne(nearX, offN, legCol, dk(legCol, 0.32), bootCol, true, lift);                       // 가까운 다리
    // 무릎 가드
    if (body === 'plate' || body === 'robot' || body === 'scale') {
      dot(L, nearX + 1, g.legTop + 3, P.c3); dot(L, nearX, g.legTop + 2, P.c3l);
      if (body === 'plate') { dot(L, farX, g.legTop + 3, dk(P.c3, 0.35)); }
    }
  }

  function drawSkirt(L, a, g, P, frame) {
    const hem = P.c1, hemD = P.c1d, trim = a.sash || P.c3;
    const top = g.torsoBot - 2, bot = FEET - 1;
    const sw = (frame === 'walk0' || frame === 'atk' || frame === 'win1') ? 2 : ((frame === 'walk2' || frame === 'atkw' || frame === 'atkr') ? -2 : 0);
    const n = Math.max(1, bot - top);
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / n;
      const xl = Math.round(g.tL - 2 - t * 5 + sw * t), xr = Math.round(g.tR + 2 + t * 5 + sw * t);
      for (let x = xl; x <= xr; x++) {
        let c = hem;
        if (x <= xl + 1) c = hemD;
        else if (x === xl + 2) c = dk(hem, 0.16);
        else if (x >= xr - 2) c = P.c1l;
        else if (x === xr) c = dk(hem, 0.2);
        else if (x === Math.round((xl + xr) / 2) || x === Math.round((xl + xr) / 2) + 4) c = dk(hem, 0.15);
        else if (a.skirt && y > top + n * 0.55) c = a.skirt;
        if (y === bot) c = trim;
        else if (y === bot - 1) c = a.skirt ? dk(a.skirt, 0.2) : dk(hem, 0.25);
        else if (y === top) c = a.sash || P.c2;
        dot(L, x, y, c);
      }
    }
    // 발끝 살짝
    const fs = (frame === 'walk0' || frame === 'walk2') ? 2 : 0;
    rect(L, g.cx + 3 + sw + fs, FEET, 4, 1, '#4a3226');
    rect(L, g.cx - 3 + sw - fs, FEET, 3, 1, '#2c1e18');
    rect(L, g.cx + 1 + sw, FEET - 1, 4, 1, dk(trim, 0.45));
  }

  function drawMerTail(L, a, g, P, frame) {
    const col = a.tailCol || '#4fb7ff', col2 = a.tailCol2 || dk(col, 0.3), colL = lt(col, 0.42);
    const sway = (frame === 'walk0' || frame === 'atk' || frame === 'win1') ? 2 : ((frame === 'walk2' || frame === 'atkw') ? -2 : 0);
    const top = g.torsoBot - 2;
    const H = FEET - 2 - top;
    const spine = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      let x = g.cx + 1 - Math.round(t * t * 15);
      let y = top + Math.round(t * H);
      if (i > 9) { y -= Math.round((i - 9) * (i - 9) * 0.45); x += sway; }
      spine.push([x, y]);
    }
    for (let i = 0; i < spine.length; i++) {
      const t = i / (spine.length - 1);
      const w = Math.max(2, Math.round(10 * (1 - t * 0.72)));
      const [sx0, sy0] = spine[i];
      for (let k = 0; k < w; k++) {
        const xx = sx0 - Math.floor(w / 2) + k;
        let c = col;
        if (k === 0) c = colL;
        else if (k >= w - 1) c = col2;
        else if ((k + i) % 3 === 0) c = col2;
        dot(L, xx, sy0, c);
      }
      if (i % 3 === 1) dot(L, sx0 + 1, sy0, lt(col, 0.65));
    }
    const [fx, fy] = spine[spine.length - 1];
    poly(L, [[fx + 2, fy - 2], [fx - 5, fy - 8 - sway], [fx - 9, fy - 3 - sway], [fx - 4, fy], [fx - 10, fy + 4 - sway], [fx - 5, fy + 5 - sway], [fx, fy + 2]], col2);
    line(L, fx, fy, fx - 8, fy - 6 - sway, colL, 1);
    line(L, fx, fy, fx - 8, fy + 3 - sway, col, 1);
    dot(L, fx - 9, fy - 3 - sway, colL); dot(L, fx - 9, fy + 4 - sway, col2);
    rect(L, g.tL + 1, top, g.tR - g.tL - 1, 2, col2);
    rect(L, g.tL + 2, top, g.tR - g.tL - 3, 1, colL);
  }

  /* ══════════ 몸통 ══════════ */
  function drawTorso(L, a, g, P, sp) {
    const body = a.body || 'armor';
    const tT = g.torsoTop, tB = g.torsoBot - 1;
    const c1 = P.c1, c2 = P.c2, c3 = P.c3, c3l = P.c3l, c3d = P.c3d;
    const w = g.tR - g.tL + 1;
    const rows = Math.max(1, tB - tT + 1);
    // 기본 몸통 (아래로 갈수록 1px씩 좁아지는 3/4 체형) + 좌 그늘 / 우 하이라이트
    for (let y = tT; y <= tB; y++) {
      const k = (y - tT) / Math.max(1, rows - 1);
      const ins = Math.round(k * 1.0);
      const xl = g.tL + ins, xr = g.tR - ins;
      for (let x = xl; x <= xr; x++) {
        let c = c1;
        if (x === xl) c = P.c1d;
        else if (x === xr) c = P.c1l;
        else if (y === tB) c = P.c1d;
        dot(L, x, y, c);
      }
    }
    if (body === 'plate' || body === 'armor' || body === 'robot') {
      const ph = Math.max(4, Math.round(rows * 0.58));
      rect(L, g.tR - 6, tT + 1, 5, ph, P.armor);
      rect(L, g.tR - 6, tT + 1, 5, 1, P.armorL);
      rect(L, g.tR - 6, tT + 1, 1, ph, P.armorL);
      rect(L, g.tR - 2, tT + 1, 1, ph, P.armorD);
      dot(L, g.tR - 4, tT + 2, lt(P.armor, 0.6));
      dot(L, g.tR - 4, tT + ph, P.armorD);
      // 벨트 + 금장 버클
      rect(L, g.tL + 1, tB - 1, w - 2, 2, '#2a2233');
      rect(L, g.tL + 1, tB - 1, w - 2, 1, '#3c3350');
      rect(L, g.tR - 5, tB - 1, 2, 2, c3); dot(L, g.tR - 5, tB - 1, c3l);
      // 턱 가리개(판금 치마)
      rect(L, g.tL + 2, tB + 1, w - 4, 2, P.c1d);
      rect(L, g.tL + 2, tB + 2, w - 4, 1, P.c2);
      dot(L, g.tL + 3, tB + 1, P.c1l);
    } else if (body === 'cloth') {
      rect(L, g.tR - 4, tT + 1, 1, rows - 2, c3);
      rect(L, g.tR - 5, tT + 1, 1, rows - 2, P.c1l);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, g.tR - 4, tB - 1, 2, 2, c3); dot(L, g.tR - 4, tB - 1, c3l);
    } else if (body === 'leather') {
      line(L, g.tL + 2, tT + 1, g.tR - 2, tB - 3, c2, 3);
      line(L, g.tL + 2, tT + 1, g.tR - 3, tB - 4, P.c1l, 1);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, '#2a2233');
      rect(L, g.tR - 5, tB - 1, 2, 2, c3); dot(L, g.tR - 5, tB - 1, c3l);
      dot(L, g.tL + 3, tB - 4, c3);
    } else if (body === 'scale') {
      for (let y = tT + 1; y <= tB - 1; y++) for (let x = g.tL + 1; x <= g.tR - 1; x++) {
        if (((x + y) % 3) === 0) dot(L, x, y, P.c1l);
        else if (((x + y) % 3) === 1 && (y - tT) % 2 === 0) dot(L, x, y, dk(c1, 0.16));
      }
      rect(L, g.tR - 5, tT + 1, 4, Math.max(4, Math.round(rows * 0.5)), P.armor);
      rect(L, g.tR - 5, tT + 1, 4, 1, P.armorL);
      rect(L, g.tR - 2, tT + 1, 1, Math.max(4, Math.round(rows * 0.5)), P.armorD);
      if (a.belly) {
        rect(L, g.tR - 4, tT + Math.round(rows * 0.55), 3, rows - Math.round(rows * 0.55) - 1, a.belly);
        dot(L, g.tR - 4, tT + Math.round(rows * 0.55) + 2, dk(a.belly, 0.2));
      }
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, g.tR - 5, tB - 1, 2, 2, c3);
    } else if (body === 'dragon') {
      rect(L, g.tR - 4, tT + 2, 3, rows - 3, a.belly || P.skinL);
      for (let y = tT + 3; y <= tB - 2; y += 2) dot(L, g.tR - 3, y, dk(a.belly || P.skinL, 0.25));
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, g.tR - 4, tB - 1, 2, 2, c3);
    } else if (body === 'bone') {
      // 해골 몸통: 어두운 속 + 늑골 (보스는 흑철 흉갑을 입는다)
      rect(L, g.tL + 1, tT, w - 2, rows, c2);
      rect(L, g.tL + 1, tT, 1, rows, P.skinD);
      const bigBone = g.B.tW >= 20;
      if (bigBone) {
        rect(L, g.tL + 2, tT + 1, w - 4, 5, c1);
        rect(L, g.tL + 2, tT + 1, w - 4, 1, P.c1l);
        rect(L, g.tL + 2, tT + 1, 1, 5, P.c1l);
        rect(L, g.tR - 3, tT + 1, 1, 5, P.c1d);
        rect(L, g.tL + 2, tT + 5, w - 4, 1, P.c1d);
        dot(L, g.cx + 1, tT + 3, c3); dot(L, g.cx + 2, tT + 3, c3l); dot(L, g.cx + 3, tT + 3, c3); dot(L, g.cx + 2, tT + 4, c3d);
        for (let y = tT + 7; y <= tB - 2; y += 2) { rect(L, g.tL + 2, y, w - 4, 1, P.skin); dot(L, g.tL + 2, y, P.skinL); dot(L, g.tR - 3, y, P.skinD); }
      } else {
        for (let y = tT + 1; y <= tB - 2; y += 2) {
          rect(L, g.tL + 2, y, w - 4, 1, P.skin);
          dot(L, g.tL + 2, y, P.skinL);
          dot(L, g.tR - 3, y, P.skinD);
        }
      }
      rect(L, g.cx, tT, 1, rows, P.skin);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c3);
      rect(L, g.tL + 1, tB - 1, w - 2, 1, P.c3l);
      dot(L, g.tR - 4, tB - 1, P.c3l);
    } else if (body === 'robe') {
      // 로브 V넥 깃 + 앞자락
      line(L, g.tL + 3, tT, g.cx + 1, tT + Math.round(rows * 0.55), P.c2, 2);
      line(L, g.tR - 2, tT, g.cx + 1, tT + Math.round(rows * 0.55), dk(c1, 0.15), 2);
      dot(L, g.cx + 1, tT + Math.round(rows * 0.55), c3);
      rect(L, g.tL + 1, tB - 1, w - 2, 2, a.sash || c2);
      rect(L, g.tR - 4, tB - 1, 2, 2, c3); dot(L, g.tR - 4, tB - 1, c3l);
      rect(L, g.cx - 1, tT + Math.round(rows * 0.55) + 1, 1, rows - Math.round(rows * 0.55) - 1, dk(c1, 0.2));
    } else {
      rect(L, g.tL + 1, tB - 1, w - 2, 2, c2);
      rect(L, g.tR - 4, tB - 1, 2, 2, c3);
    }
    // 스카프(목)
    if (a.scarf) {
      rect(L, g.tL + 2, tT - 1, w - 3, 2, a.scarf);
      dot(L, g.tL + 2, tT - 1, lt(a.scarf, 0.3));
      rect(L, g.tR - 4, tT, 2, 1, dk(a.scarf, 0.25));
      dot(L, g.tL + 3, tT, lt(a.scarf, 0.2));
    }
    // 엠블럼
    if (a.emblem) { rect(L, g.cx + 1, tT + 3, 3, 3, a.emblem); dot(L, g.cx + 1, tT + 3, lt(a.emblem, 0.5)); dot(L, g.cx + 3, tT + 5, dk(a.emblem, 0.3)); }
    // 가슴 장식(c3)
    if (!a.scarf && !a.emblem) { rect(L, g.cx + 2, tT + 2, 2, 2, c3); dot(L, g.cx + 2, tT + 2, c3l); }
    // 앞쪽 어깨 견갑
    if (sp !== 'golem' && sp !== 'robot' && sp !== 'pumpkin' && sp !== 'dragonlet' && sp !== 'mer' && sp !== 'lavaGolem' && !a.veil) {
      const big = g.B.tW >= 17;
      const rx = big ? 5.4 : 4.0, ry = big ? 4.4 : 3.4;
      ell(L, g.tR - 1 + 0.5, tT + 1.5, rx, ry, P.shoulder);
      ell(L, g.tR - 1.5, tT + 0.5, rx - 1.4, ry - 1.4, P.shoulderL);
      dot(L, g.tR - 2, tT, lt(P.shoulderL, 0.35)); dot(L, g.tR - 3, tT, lt(P.shoulder, 0.25));
      dot(L, g.tR + (big ? 3 : 2), tT + 3, P.shoulderD);
      if (body === 'plate' || body === 'scale') { dot(L, g.tR + (big ? 2 : 1), tT + 4, c3); dot(L, g.tR + (big ? 2 : 1), tT + 3, c3l); }
      if (big) { dot(L, g.tR + 2, tT - 2, c3); dot(L, g.tR + 2, tT - 3, c3l); dot(L, g.tR + 1, tT - 3, c3d); }
    }
  }

  /* ══════════ 머리: 사람/엘프/악마형 ══════════ */
  function drawFace(L, a, g, P, ey, ex, fx, frame) {
    const skin = P.skin, skinD = P.skinD, eye = P.eye;
    const hx = g.hx, hR = g.hR;
    const mcol = mixc(skinD, '#8a3a4a', 0.5);
    const lash = mixc(P.hair, '#2a1e2c', 0.35);
    // 볼터치
    if (a.blush) {
      const bc = mixc(skin, '#ff7a9a', 0.5);
      dot(L, ex - 4, ey + 4, bc); dot(L, ex - 3, ey + 4, bc); dot(L, ex - 2, ey + 4, lt(bc, 0.2));
    }
    const closed = frame === 'hurt' || frame === 'win0' || frame === 'win1';
    if (closed) {
      // 감은 눈: 피격 = 찡그림(>,<), 승리 = 웃는 눈(^ ^)
      if (frame === 'hurt') {
        dot(L, ex, ey, lash); dot(L, ex + 1, ey + 1, lash); dot(L, ex, ey + 2, lash);
        dot(L, fx, ey + 1, lash); dot(L, fx, ey + 2, lash);
      } else {
        dot(L, ex - 1, ey + 1, lash); dot(L, ex, ey, lash); dot(L, ex + 1, ey + 1, lash); dot(L, ex + 2, ey + 1, lash);
        dot(L, fx, ey + 1, lash); dot(L, fx + 1, ey, lash);
      }
    } else if (a.glow) {
      // R9 발광 점눈: 2×3 유색 발광 점눈 + 흰 하이라이트 1px · 먼쪽 1×2
      const gl = P.glow, glL = lt(gl, 0.42), glD = dk(gl, 0.34);
      eyePix(L, ex, ey, '#ffffff'); eyePix(L, ex + 1, ey, glL);
      eyePix(L, ex, ey + 1, gl); eyePix(L, ex + 1, ey + 1, gl);
      eyePix(L, ex, ey + 2, glD); eyePix(L, ex + 1, ey + 2, dk(gl, 0.52));
      eyePix(L, fx, ey + 1, gl); eyePix(L, fx, ey + 2, glD);
      dot(L, ex - 1, ey - 1, dk(gl, 0.6)); dot(L, ex, ey - 1, dk(gl, 0.55)); dot(L, ex + 1, ey - 1, dk(gl, 0.55)); dot(L, fx, ey, dk(gl, 0.55));
    } else {
      // R9 16비트 도트 눈: 큰 흰자 없이 또렸한 2×3 유색 점눈 + 작은 하이라이트 1px · 먼쪽 1×3
      const eL = lt(eye, 0.30), eD = dk(eye, 0.30), eDD = dk(eye, 0.52);
      eyePix(L, ex, ey, '#ffffff');                       // 작은 하이라이트 1px
      eyePix(L, ex + 1, ey, eL);
      eyePix(L, ex, ey + 1, eye); eyePix(L, ex + 1, ey + 1, eye);
      eyePix(L, ex, ey + 2, eD); eyePix(L, ex + 1, ey + 2, eDD);
      eyePix(L, fx, ey, eL); eyePix(L, fx, ey + 1, eye); eyePix(L, fx, ey + 2, eDD);
      // 얇은 윗 속눈썹 (눈매를 또렸하게)
      dot(L, ex - 1, ey - 1, lash); dot(L, ex, ey - 1, lash); dot(L, ex + 1, ey - 1, lash);
      dot(L, fx, ey - 1, lash);
    }
    // 눈썹
    const brow = a.brow || 'sharp';
    const bcol = mixc(P.hair, '#4a3440', 0.42);
    const by = ey - 3;
    if (brow === 'sharp') {
      dot(L, ex - 1, by, bcol); dot(L, ex, by - 1, bcol); dot(L, ex + 1, by - 1, bcol);
      dot(L, fx, by, bcol); dot(L, fx + 1, by - 1, bcol);
    } else if (brow === 'angry') {
      dot(L, ex - 1, by - 1, bcol); dot(L, ex, by, bcol); dot(L, ex + 1, by, bcol);
      dot(L, fx, by - 1, bcol); dot(L, fx + 1, by, bcol);
    } else {
      dot(L, ex - 1, by, bcol); dot(L, ex, by, bcol); dot(L, ex + 1, by, bcol);
      dot(L, fx, by, bcol);
    }
    // 코 (3/4 콧등)
    dot(L, hR - 2, ey + 3, skinD); dot(L, hR - 2, ey + 4, skinD); dot(L, hR - 3, ey + 4, lt(skinD, 0.3));
    // 입
    const my = ey + 6;
    if (!a.mask && !a.beard && !a.skull) {
      if (frame === 'hurt') { rect(L, hx + 2, my - 1, 3, 2, mcol); dot(L, hx + 3, my - 1, dk(mcol, 0.35)); }
      else if (frame === 'win0' || frame === 'win1') {
        dot(L, hx + 2, my - 1, mcol); dot(L, hx + 3, my, mcol); dot(L, hx + 4, my, mcol); dot(L, hx + 5, my - 1, mcol);
      } else if (a.mouthSmile) {
        dot(L, hx + 2, my, mcol); dot(L, hx + 3, my + 1, mcol); dot(L, hx + 4, my + 1, mcol); dot(L, hx + 5, my, mcol);
      } else {
        dot(L, hx + 3, my, mcol); dot(L, hx + 4, my, mcol); dot(L, hx + 3, my + 1, lt(mcol, 0.25));
      }
    }
    // 수염
    if (a.beard) {
      const bc = a.beard;
      for (let y = ey + 4; y <= g.headBot + 1; y++) for (let x = g.hL + 1; x <= g.hR - 1; x++) {
        const dx = (x + 0.5 - g.hx) / (g.B.hW / 2), dy = (y + 0.5 - g.headCy) / (g.B.hH / 2);
        if (dx * dx + dy * dy <= 1.0 && y >= ey + 4 + (x < g.hx + 1 && y < ey + 6 ? 1 : 0)) dot(L, x, y, y === ey + 4 ? dk(bc, 0.2) : (x > g.hx + 2 ? lt(bc, 0.16) : bc));
      }
      rect(L, g.hx - 1, g.headBot + 1, 7, 1, bc);
      dot(L, g.hx + 4, g.headBot + 1, lt(bc, 0.25));
      rect(L, g.hx + 2, ey + 5, 4, 1, dk(bc, 0.3));
      dot(L, hx + 3, ey + 6, mcol); dot(L, hx + 4, ey + 6, mcol);
    }
    // 복면
    if (a.mask) {
      const mc = a.mask;
      for (let y = ey + 4; y <= g.headBot + 1; y++) for (let x = g.hL; x <= g.hR; x++) {
        const dx = (x + 0.5 - g.hx) / (g.B.hW / 2 + 0.5), dy = (y + 0.5 - g.headCy) / (g.B.hH / 2 + 0.5);
        if (dx * dx + dy * dy <= 1 && y <= g.headBot) dot(L, x, y, y === ey + 4 ? lt(mc, 0.22) : (x > g.hx + 2 ? lt(mc, 0.12) : mc));
      }
      rect(L, g.hx + 1, ey + 4, w2(g) - 4, 1, lt(mc, 0.28));
    }
  }
  function w2(g) { return g.tR - g.tL + 1; }

  function drawHairFront(L, a, g, P, ey, frame) {
    const hs = a.hs || 'short';
    if (hs === 'none' || hs === 'bald') return;
    const B = g.B;
    const top = g.headTop - 1;
    const hx = g.hx;
    if (hs === 'flame') {
      // 불꽃 머리: 위로 타오르는 2색 술
      for (let x = g.hL; x <= g.hR + 1; x++) for (let y = g.headTop - 2; y <= g.headTop + 5; y++) {
        const dx = (x + 0.5 - hx) / (B.hW / 2 + 1.6), dy = (y + 0.5 - (g.headCy - 2.5)) / (B.hH / 2 + 1.0);
        if (dx * dx + dy * dy <= 1) dot(L, x, y, ((x >> 1) + (y >> 1)) & 1 ? P.hair : P.hair2);
      }
      const spikes = [[g.hL + 3, 8], [hx - 3, 11], [hx + 3, 9], [g.hR - 3, 7]];
      for (const [sxp, sh] of spikes) for (let i = 1; i <= sh; i++) {
        dot(L, sxp + Math.round(Math.sin(i * 0.8) * 1.6), g.headTop - i, i % 2 ? (i > sh - 2 ? lt(P.hair2, 0.4) : P.hair) : P.hair2);
        if (i < sh - 1) dot(L, sxp + 1 + Math.round(Math.sin(i * 0.8) * 1.6), g.headTop - i, P.hair);
      }
      return;
    }
    // 기본 캡 + 앞머리 (머리 타원 둘레 + 살짝 부푼 볼륨)
    for (let y = g.headTop - 2; y <= ey + 4; y++) for (let x = g.hL - 2; x <= g.hR + 2; x++) {
      const dx = (x + 0.5 - hx) / (B.hW / 2 + 1.3), dy = (y + 0.5 - (g.headCy - 1.0)) / (B.hH / 2 + 1.5);
      if (dx * dx + dy * dy > 1) continue;
      let isHair = false;
      if (y <= g.headTop + 4) isHair = true;                                    // 정수리
      else if (y <= ey - 3) isHair = true;                                      // 이마 위
      else if (x <= g.hL + 4 && y <= ey + 2) isHair = true;                     // 뒤통수 옆머리
      else if (y <= ey - 1) {                                                   // 앞머리 가닥(이마 덮는 술)
        if (y === ey - 2 && ((x >= hx - 7 && x <= hx - 5) || (x >= hx - 2 && x <= hx) || (x >= hx + 3 && x <= hx + 5))) isHair = true;
        if (y === ey - 1 && ((x === hx - 6) || (x === hx - 1) || (x === hx + 4) || (x === g.hR - 2))) isHair = true;
      }
      if (!isHair) continue;
      let c = P.hair;
      if (y <= g.headTop) c = P.hair2;                                          // 윗면 하이라이트
      else if (y === g.headTop + 5 || y === g.headTop + 6) c = dk(P.hair, 0.1);
      if (x <= g.hL) c = P.hairD;
      if (y === ey - 2 && isHair) c = dk(P.hair, 0.14);
      dot(L, x, y, c);
    }
    // 엔젤링 윤기 (정수리 곡선 하이라이트)
    const hl = lt(P.hair2, 0.25);
    dot(L, hx - 5, g.headTop + 2, hl); dot(L, hx - 4, g.headTop + 2, P.hair2); dot(L, hx - 2, g.headTop + 1, P.hair2); dot(L, hx, g.headTop + 1, hl);
    dot(L, hx + 2, g.headTop + 2, hl); dot(L, hx + 4, g.headTop + 3, P.hair2);
    if (hs === 'spiky') {
      const sp = [[hx - 7, 5], [hx - 3, 7], [hx + 1, 7], [hx + 5, 4]];
      for (const [sxp, sh] of sp) for (let i = 1; i <= sh; i++) {
        const px0 = sxp + Math.round(i * 0.5);
        if (i >= sh) { dot(L, px0, top - i + 1, P.hair2); dot(L, px0 - 1, top - i + 1, P.hair); }
        else { dot(L, px0, top - i + 1, i > sh - 3 ? P.hair2 : P.hair); dot(L, px0 - 1, top - i + 1, P.hair); dot(L, px0 + 1, top - i + 1, P.hairD); }
      }
    } else if (hs === 'short') {
      // 작은 앞머리 숱 + 윗머리 볼륨
      dot(L, hx - 4, top, P.hair); dot(L, hx - 3, top - 1, P.hair2); dot(L, hx - 2, top, P.hair);
      dot(L, hx + 1, top, P.hair); dot(L, hx + 2, top - 1, P.hair);
    }
    if (hs === 'long' || hs === 'flow') {
      // 앞으로 흘러내린 머리 한 가닥
      const xa = g.hL - 1, yEnd = g.shoulderY + (hs === 'flow' ? 6 : 3);
      for (let y = g.headCy; y <= yEnd; y++) {
        dot(L, xa - (y > g.headCy + 4 ? 1 : 0), y, y % 3 === 0 ? P.hair2 : P.hair);
        dot(L, xa + 1, y, dk(P.hair, 0.18));
        if (hs === 'flow' && y > g.headCy + 3) dot(L, xa - 2, y, P.hairD);
      }
    }
    if (hs === 'twin') {
      dot(L, g.hL - 1, g.headTop + 3, P.c3 || P.hair2); dot(L, g.hL - 1, g.headTop + 4, P.c3d || dk(P.hair, 0.2));
    }
    if (hs === 'pony') {
      dot(L, g.hL + 1, g.headTop + 2, P.c3 || P.hair2); dot(L, g.hL + 1, g.headTop + 3, dk(P.hair, 0.2));
    }
  }

  function drawHeadgear(L, a, g, P, ey, ex, fx, frame) {
    const B = g.B;
    const top = g.headTop - 1;
    const hx = g.hx;
    // 후드(얼굴 개구부 테두리) + 깃털
    if (a.hood) {
      const hc = a.hood;
      for (let ang = -2.55; ang <= 0.5; ang += 0.10) {
        const rx = B.hW / 2 + 1.4, ry = B.hH / 2 + 1.8;
        dot(L, hx + Math.cos(ang) * rx, g.headCy + 0.4 + Math.sin(ang) * ry, dk(hc, 0.38));
        dot(L, hx + Math.cos(ang) * (rx + 1.0), g.headCy + 0.4 + Math.sin(ang) * (ry + 1.0), lt(hc, 0.18));
      }
      if (a.feather) {
        const fc = a.feather;
        line(L, g.hR - 1, top + 2, g.hR + 3, top - 4, fc, 3);
        line(L, g.hR, top + 1, g.hR + 3, top - 3, lt(fc, 0.35), 1);
        dot(L, g.hR + 4, top - 6, lt(fc, 0.45)); dot(L, g.hR + 2, top - 5, lt(fc, 0.25));
      }
    }
    // 헬멧
    if (a.helm) {
      const hcol = a.helm, hl = lt(hcol, 0.48), hd = dk(hcol, 0.36), hdd = dk(hcol, 0.52);
      const skullBoss = !!a.skull;
      const helmBot = skullBoss ? ey - 5 : ey - 2;           // 해골 대장은 이마 위만 덮어 해골 얼굴이 드러나게
      for (let y = g.headTop - 2; y <= helmBot; y++) for (let x = g.hL - 2; x <= g.hR + 2; x++) {
        const dx = (x + 0.5 - hx) / (B.hW / 2 + 1.5), dy = (y + 0.5 - (g.headCy - 1.2)) / (B.hH / 2 + 1.6);
        if (dx * dx + dy * dy <= 1) dot(L, x, y, y >= helmBot - 1 ? hd : hcol);
      }
      // 챙(이마 테) + 금장 리벳
      rect(L, g.hL - 1, helmBot, B.hW + 3, 2, hd);
      rect(L, g.hL - 1, helmBot, B.hW + 3, 1, hcol);
      if (skullBoss) { dot(L, g.hL + 1, helmBot, P.c3); dot(L, hx, helmBot, P.c3l); dot(L, hx + 4, helmBot, P.c3); dot(L, g.hR - 1, helmBot, P.c3); }
      // 광택 + 능선
      rect(L, hx - 5, g.headTop, 3, 1, hl); dot(L, hx - 6, g.headTop + 1, hl); dot(L, hx - 4, g.headTop - 1, lt(hl, 0.3));
      line(L, hx, g.headTop - 1, hx, helmBot - 1, hl, 1);
      // 코가리개
      if (!skullBoss) {
        rect(L, hx + 4, g.headTop, 1, ey - g.headTop + 3, hd);
        rect(L, hx + 4, g.headTop + 1, 1, ey - g.headTop + 1, hcol);
      } else {
        rect(L, hx + 4, helmBot, 1, 2, hd);
      }
      // 볼가드
      rect(L, g.hL - 1, helmBot + 1, 3, Math.max(3, g.headBot - helmBot - 4), hd);
      rect(L, g.hR - 1, helmBot + 1, 2, Math.max(2, g.headBot - helmBot - 6), hdd);
      dot(L, g.hL, helmBot + 4, hcol); dot(L, g.hR, helmBot + 3, hd);
      if (skullBoss) { dot(L, g.hL, helmBot + 6, P.c3); dot(L, g.hR, helmBot + 5, P.c3); }
      // 깃털 장식
      if (a.plume) {
        const pc = a.plume, pl = lt(pc, 0.4), pd = dk(pc, 0.25);
        line(L, hx - 2, g.headTop - 2, hx - 8, g.headTop - 6, pc, 3);
        line(L, hx - 8, g.headTop - 6, hx - 12, g.headTop - 1, pd, 3);
        line(L, hx - 3, g.headTop - 3, hx - 8, g.headTop - 6, pl, 1);
        dot(L, hx - 9, g.headTop - 8, pl); dot(L, hx - 12, g.headTop, pl);
      }
    }
    // 뿔 (헬멧/머리 위)
    if (a.horns && (a.hg !== 'helm' || a.hg === 'horn')) {
      const hc = a.horns, hl = lt(hc, 0.42), hd2 = dk(hc, 0.28);
      const big = !!a.hornBig;
      const len = big ? 10 : 7;
      // 뒤쪽 뿔
      line(L, g.hL + 2, g.headTop + 2, g.hL - 3 - (big ? 2 : 0), g.headTop - len + 3, hc, 3);
      line(L, g.hL - 3 - (big ? 2 : 0), g.headTop - len + 3, g.hL - 4 - (big ? 3 : 0), g.headTop - len + 1, hl, 2);
      line(L, g.hL + 1, g.headTop + 2, g.hL - 3 - (big ? 2 : 0), g.headTop - len + 4, hd2, 1);
      // 앞쪽 뿔
      line(L, g.hR - 3, g.headTop + 2, g.hR - 1, g.headTop - len + 2, hc, 3);
      line(L, g.hR - 1, g.headTop - len + 2, g.hR - 1, g.headTop - len, hl, 2);
      dot(L, g.hR - 2, g.headTop - len, lt(hc, 0.55));
    }
    // 왕관
    if (a.crown) {
      const cc = a.crown, cl = lt(cc, 0.5), cd = dk(cc, 0.3);
      rect(L, hx - 4, g.headTop - 2, 10, 2, cc);
      rect(L, hx - 4, g.headTop - 1, 10, 1, cd);
      for (const [ox, hh] of [[-4, 3], [-1, 4], [2, 4], [5, 3]]) {
        rect(L, hx + ox, g.headTop - 2 - hh, 1, hh, cc);
        dot(L, hx + ox, g.headTop - 2 - hh, cl);
      }
      dot(L, hx - 1, g.headTop - 2, '#ff4a5a'); dot(L, hx + 3, g.headTop - 2, '#5ad0ff'); dot(L, hx + 1, g.headTop - 1, cl);
    }
    // 티아라
    if (a.tiara) {
      const tc = a.tiara;
      for (let i = -4; i <= 4; i++) dot(L, hx + i, g.headTop - 1 - Math.round(Math.cos(i * 0.42) * 1.6), tc);
      dot(L, hx, g.headTop - 3, '#ffffff'); dot(L, hx - 2, g.headTop - 2, lt(tc, 0.5)); dot(L, hx + 2, g.headTop - 2, lt(tc, 0.5));
    }
    // 얼음 왕관
    if (a.iceCrown) {
      const ic = a.iceCrown, il = lt(ic, 0.55);
      rect(L, hx - 5, g.headTop - 2, 12, 2, ic);
      for (const [ox, hh] of [[-5, 3], [-2, 5], [1, 6], [4, 4], [6, 2]]) {
        rect(L, hx + ox, g.headTop - 2 - hh, 1, hh, ic);
        dot(L, hx + ox, g.headTop - 2 - hh, '#ffffff');
      }
      dot(L, hx - 3, g.headTop - 2, il); dot(L, hx + 2, g.headTop - 1, il); dot(L, hx + 1, g.headTop - 4, '#ffffff');
    }
    // 헤일로
    if (a.halo) {
      const hy = g.headTop - 7;
      ellRing(L, hx, hy, 7.5, 2.4, 0.45, a.halo);
      dot(L, hx - 4, hy, lt(a.halo, 0.6)); dot(L, hx + 3, hy, lt(a.halo, 0.6)); dot(L, hx, hy - 2, '#ffffff');
    }
    // 베일
    if (a.veil) {
      const vc = a.veil, vd = dk(vc, 0.2);
      line(L, g.hL - 1, g.headTop + 2, g.hL - 3, g.shoulderY + 2, vc, 3);
      line(L, g.hR + 1, g.headTop + 3, g.hR + 2, g.shoulderY + 1, vd, 2);
      line(L, hx - 4, top, hx + 4, top, vc, 2);
      line(L, g.hL - 2, g.headTop + 4, g.hL - 3, g.shoulderY + 1, lt(vc, 0.4), 1);
      dot(L, g.hL - 3, g.shoulderY + 2, P.c3); dot(L, g.hR + 2, g.shoulderY + 1, P.c3);
    }
    // 고글
    if (a.goggles) {
      rect(L, hx - 6, g.headTop + 2, 14, 2, '#3a3a4a');
      rect(L, hx + 1, g.headTop + 1, 5, 4, '#3a3a4a'); rect(L, hx + 2, g.headTop + 2, 3, 2, '#8ff7ff'); dot(L, hx + 2, g.headTop + 2, '#ffffff');
      rect(L, hx - 5, g.headTop + 1, 3, 3, '#3a3a4a'); dot(L, hx - 4, g.headTop + 2, '#8ff7ff');
    }
    // 마법사 모자 (꺾인 콘)
    if (a.hat === 'witch') {
      const wc = a.hatCol || '#3a1a2a', wl = lt(wc, 0.34), wd = dk(wc, 0.35);
      const by = g.headTop + 2;
      poly(L, [[hx - 8, by], [hx - 5, g.headTop - 4], [hx - 1, g.headTop - 9], [hx + 10, g.headTop - 10], [hx + 4, g.headTop - 4], [hx + 7, by]], wc);
      line(L, hx - 4, g.headTop - 3, hx + 1, g.headTop - 8, wl, 1);
      line(L, hx + 1, g.headTop - 8, hx + 8, g.headTop - 9, wl, 1);
      poly(L, [[hx + 1, g.headTop - 8], [hx + 10, g.headTop - 10], [hx + 4, g.headTop - 5]], wd);
      dot(L, hx + 10, g.headTop - 10, wl); dot(L, hx + 9, g.headTop - 9, wl);
      ell(L, hx, by, B.hW / 2 + 5.0, 2.8, wc);
      ell(L, hx - 1, by - 0.8, B.hW / 2 + 2.6, 1.2, wl);
      rect(L, hx - 5, by - 1, 11, 1, a.c3 || '#ffd76a');
      dot(L, hx + 3, by - 1, '#ffffff'); dot(L, hx - 4, by - 1, P.c3d);
    }
    // 해적 모자 (트라이콘)
    if (a.hat === 'pirate') {
      const pc = a.hatCol || '#241a22', pl = lt(pc, 0.34), pd = dk(pc, 0.35), gc = a.c3 || '#e8b64c';
      poly(L, [[g.hL - 9, g.headTop + 3], [g.hL - 3, g.headTop - 5], [hx + 1, g.headTop - 7], [g.hR + 5, g.headTop - 5], [g.hR + 7, g.headTop + 2], [hx + 1, g.headTop + 4]], pc);
      line(L, g.hL - 6, g.headTop - 2, hx + 1, g.headTop - 4, pl, 1);
      line(L, g.hL - 8, g.headTop + 3, hx + 1, g.headTop + 4, gc, 1);
      line(L, hx + 1, g.headTop + 4, g.hR + 6, g.headTop + 2, gc, 1);
      dot(L, g.hL - 4, g.headTop - 3, pl); dot(L, hx + 4, g.headTop - 4, pd);
      // 해골 마크
      rect(L, hx + 1, g.headTop - 4, 3, 2, '#f2ead8'); dot(L, hx + 2, g.headTop - 2, '#f2ead8');
      dot(L, hx + 1, g.headTop - 3, '#17121f'); dot(L, hx + 3, g.headTop - 3, '#17121f');
    }
    // 터번
    if (a.hat === 'turban') {
      const tc = a.hatCol || '#c8a050', tl = lt(tc, 0.36), td = dk(tc, 0.32);
      ell(L, hx, g.headTop - 0.4, B.hW / 2 + 3.4, 4.2, tc);
      ell(L, hx - 1, g.headTop - 2.0, B.hW / 2 + 1.4, 2.0, tl);
      line(L, hx - 7, g.headTop, hx + 1, g.headTop - 1, td, 1);
      line(L, hx - 6, g.headTop + 2, hx + 7, g.headTop, td, 1);
      rect(L, hx + 3, g.headTop + 1, 2, 3, '#ffe27a'); dot(L, hx + 3, g.headTop + 1, '#ffffff');
      line(L, g.hL - 3, g.headTop + 1, g.hL - 6, g.shoulderY - 1, tc, 3);
      line(L, g.hL - 4, g.headTop + 1, g.hL - 6, g.shoulderY - 2, tl, 1);
      dot(L, g.hL - 6, g.shoulderY, td);
    }
    // 안대 (근쪽 눈 위)
    if (a.eyepatch) {
      rect(L, ex - 1, ey - 1, 5, 5, '#1c1620');
      rect(L, ex, ey, 3, 3, '#2e2634');
      dot(L, ex, ey - 1, '#3a3244');
      line(L, ex - 2, ey - 1, g.hL + 2, ey - 4, '#1c1620', 1);
      line(L, ex + 4, ey, g.hR + 1, ey - 2, '#1c1620', 1);
    }
    // 고양이/여우 귀
    if (a.ears === 'cat' || a.ears === 'fox') {
      const ec = a.earCol || a.hair || '#e8a050';
      const big = a.ears === 'fox' ? 1.3 : 1;
      const hgt = Math.round(7 * big);
      poly(L, [[g.hL - 1, g.headTop + 3], [g.hL + 1, g.headTop - hgt], [g.hL + 7, g.headTop + 2]], ec);
      dot(L, g.hL + 2, g.headTop - 2, '#ffb0c4'); dot(L, g.hL + 2, g.headTop - 1, '#ffb0c4'); dot(L, g.hL + 3, g.headTop, '#ffb0c4');
      poly(L, [[g.hR - 7, g.headTop + 2], [g.hR - 3, g.headTop - hgt], [g.hR + 2, g.headTop + 3]], ec);
      dot(L, g.hR - 3, g.headTop - 2, '#ffb0c4'); dot(L, g.hR - 3, g.headTop - 1, '#ffb0c4'); dot(L, g.hR - 4, g.headTop, '#ffc8d6');
      dot(L, g.hR - 3, g.headTop - hgt, lt(ec, 0.4)); dot(L, g.hL + 1, g.headTop - hgt, lt(ec, 0.4));
    }
    // 엘프/고블린 귀
    if (a.ears === 'elf' || a.ears === 'goblin') {
      const ec = a.earCol || P.skin, ecd = dk(ec, 0.28);
      const L2 = a.ears === 'goblin' ? 9 : 7;
      poly(L, [[g.hL + 2, g.headCy - 2], [g.hL - L2, g.headCy - 3], [g.hL + 1, g.headCy + 4]], ec);
      dot(L, g.hL - 1, g.headCy, ecd); dot(L, g.hL - 2, g.headCy - 1, ecd);
      dot(L, g.hL + 1, g.headCy - 1, lt(ec, 0.3));
    }
  }

  function drawHumanHead(L, a, g, P, sp, frame) {
    const B = g.B;
    const ey = Math.floor(g.headCy) - 2;
    const ex = g.hR - 5, fx = g.hL + 3;
    // 후드 뒤판
    if (a.hood) {
      ell(L, g.hx - 0.5, g.headCy - 0.5, B.hW / 2 + 4.2, B.hH / 2 + 4.0, a.hood);
      ell(L, g.hx - 1.5, g.headCy - 1.5, B.hW / 2 + 3.0, B.hH / 2 + 3.0, lt(a.hood, 0.2));
      ell(L, g.hx - 0.5, g.headCy - 0.5, B.hW / 2 + 2.4, B.hH / 2 + 2.4, dk(a.hood, 0.12));
    }
    if (a.skull) {
      const sc = '#ece6d4', scD = '#a8a08a', scL = '#ffffff';
      ell(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, sc);
      crescent(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, 1.8, -1.6, scD);
      ell(L, g.hx, g.headCy, B.hW / 2 - 0.6, B.hH / 2 - 0.6, sc);
      dot(L, g.hx - 2, g.headTop + 2, scL); dot(L, g.hx - 1, g.headTop + 1, scL);
      // 눈구멍 (발광)
      const gl = a.glow || '#ff6a4a';
      rect(L, ex - 1, ey - 1, 4, 4, '#1a1422'); rect(L, fx - 1, ey - 1, 3, 4, '#1a1422');
      dot(L, ex - 1, ey - 1, scD); dot(L, fx - 1, ey - 1, scD);
      if (gl) {
        dot(L, ex, ey, '#ffffff'); dot(L, ex + 1, ey, lt(gl, 0.3)); dot(L, ex, ey + 1, gl); dot(L, ex + 1, ey + 1, gl);
        dot(L, fx, ey, lt(gl, 0.3)); dot(L, fx, ey + 1, gl); dot(L, ex, ey + 2, dk(gl, 0.4));
      }
      // 코 · 이빨
      poly(L, [[g.hx + 4, ey + 3], [g.hx + 6, ey + 4], [g.hx + 4, ey + 5]], '#1a1422');
      rect(L, ex - 2, ey + 5, 8, 2, '#1a1422');
      for (let i = 0; i < 4; i++) { dot(L, ex - 1 + i * 2, ey + 5, sc); dot(L, ex + i * 2, ey + 6, scD); }
      dot(L, g.hx + 5, g.headBot, scD); dot(L, g.hx + 1, g.headBot, scD);
    } else {
      ell(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, P.skin);
      crescent(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, 1.8, -1.5, P.skinD);
      ell(L, g.hx + 0.4, g.headCy - 0.3, B.hW / 2 - 0.6, B.hH / 2 - 0.6, P.skin);
      // 이마·볼 하이라이트
      ell(L, g.hx + 3, g.headTop + 4, 3.0, 2.0, P.skinL);
      dot(L, g.hR - 2, ey + 1, P.skinL); dot(L, g.hR - 3, ey + 1, P.skinL);
      // 턱선 음영
      for (let x = g.hL + 4; x <= g.hR - 2; x++) if ((x & 1)) dot(L, x, g.headBot, P.skinD);
      dot(L, g.hR - 1, ey + 5, P.skinD); dot(L, g.hR - 1, ey + 6, P.skinD);
      drawFace(L, a, g, P, ey, ex, fx, frame);
    }
    drawHairFront(L, a, g, P, ey, frame);
    drawHeadgear(L, a, g, P, ey, ex, fx, frame);
    // 각성 광휘 스파클
    if (a.asc && (a.aura || a.halo || a.crown || a.iceCrown)) {
      const au = a.aura || '#ffe27a';
      dot(L, g.hL - 5, g.headTop - 6, au); dot(L, g.hR + 6, g.headTop - 3, au); dot(L, g.hR + 4, g.headTop - 9, lt(au, 0.4));
      dot(L, g.hL - 8, g.headTop + 2, lt(au, 0.5));
    }
    // 기절 별
    if (frame === 'stun0' || frame === 'stun1') drawStunStars(L, g, frame);
    if (frame === 'win1') {
      dot(L, g.hR + 6, g.headTop - 2, '#fff2a0'); dot(L, g.hR + 8, g.headTop - 4, '#ffe27a'); dot(L, g.hL - 7, g.headTop - 4, '#fff2a0');
    }
  }

  function drawStunStars(L, g, frame) {
    const cx = g.hx + (frame === 'stun1' ? 4 : 0), cy = g.headTop - 4;
    ellRing(L, cx, cy, 8, 2.6, 0.4, '#ffe27a');
    dot(L, cx - 6, cy, '#fff7c0'); dot(L, cx + 5, cy - 1, '#fff7c0'); dot(L, cx, cy + 2, '#ffd35a');
    dot(L, cx - 2, cy - 2, '#ffffff');
  }

  /* ══════════ 종족 전용 머리: 고양이 수인 ══════════ */
  function drawCatHead(L, a, g, P) {
    const B = g.B, fur = a.hair || '#e8a050', fur2 = a.hair2 || '#ffd090', furD = dk(fur, 0.3), furL = lt(fur, 0.4);
    const ey = Math.floor(g.headCy) - 2;
    const ex = g.hR - 5, fx = g.hL + 3;
    ell(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, fur);
    crescent(L, g.hx, g.headCy, B.hW / 2, B.hH / 2, 1.8, -1.5, furD);
    ell(L, g.hx, g.headCy, B.hW / 2 - 0.5, B.hH / 2 - 0.5, fur);
    // 얼굴 흰 털
    ell(L, g.hx + 4, g.headCy + 4, B.hW / 2 - 4.0, B.hH / 2 - 4.6, mixc(fur, '#fff6e0', 0.78));
    // 이마 줄무늬
    dot(L, g.hx - 3, g.headTop + 3, furD); dot(L, g.hx - 2, g.headTop + 4, furD); dot(L, g.hx - 1, g.headTop + 3, furD);
    dot(L, g.hx, g.headTop + 4, furD); dot(L, g.hx - 5, g.headTop + 5, furD);
    // 볼 하이라이트
    dot(L, g.hx - 3, g.headTop + 1, fur2); dot(L, g.hx - 1, g.headTop, fur2); dot(L, g.hx + 2, g.headTop + 1, furL);
    // 고양이 눈 (R9 16비트 점눈: 2×3 유색 + 작은 하이라이트 1px)
    const eye = a.eye || '#5a8a4a';
    const eL = lt(eye, 0.30), eD = dk(eye, 0.32), eDD = dk(eye, 0.55);
    eyePix(L, ex, ey, '#ffffff'); eyePix(L, ex + 1, ey, eL);
    eyePix(L, ex, ey + 1, eye); eyePix(L, ex + 1, ey + 1, eD);
    eyePix(L, ex, ey + 2, eD); eyePix(L, ex + 1, ey + 2, eDD);
    eyePix(L, fx, ey, eL); eyePix(L, fx, ey + 1, eye); eyePix(L, fx, ey + 2, eDD);
    dot(L, ex - 1, ey - 1, furD); dot(L, ex, ey - 1, furD); dot(L, ex + 1, ey - 1, furD); dot(L, fx, ey - 1, furD);
    // 코 · 입
    dot(L, g.hx + 5, ey + 4, '#ff7a90'); dot(L, g.hx + 5, ey + 5, '#d85a70');
    dot(L, g.hx + 3, ey + 6, dk(fur, 0.45)); dot(L, g.hx + 4, ey + 7, dk(fur, 0.45)); dot(L, g.hx + 5, ey + 6, dk(fur, 0.35)); dot(L, g.hx + 6, ey + 6, dk(fur, 0.35));
    // 수염
    line(L, g.hR - 1, ey + 5, g.hR + 4, ey + 4, '#fff6e0', 1);
    line(L, g.hR - 1, ey + 6, g.hR + 4, ey + 8, '#fff6e0', 1);
    line(L, g.hL + 3, ey + 5, g.hL - 2, ey + 4, '#fff6e0', 1);
    line(L, g.hL + 3, ey + 6, g.hL - 2, ey + 8, '#e8dcc0', 1);
    // 삼각 귀
    const hgt = 8;
    poly(L, [[g.hL - 1, g.headTop + 3], [g.hL + 1, g.headTop - hgt], [g.hL + 7, g.headTop + 2]], fur);
    dot(L, g.hL + 2, g.headTop - 3, '#ffb0c4'); dot(L, g.hL + 2, g.headTop - 2, '#ffb0c4'); dot(L, g.hL + 3, g.headTop - 1, '#ffb0c4'); dot(L, g.hL + 4, g.headTop, '#ffb0c4');
    poly(L, [[g.hR - 7, g.headTop + 2], [g.hR - 3, g.headTop - hgt], [g.hR + 2, g.headTop + 3]], fur);
    dot(L, g.hR - 3, g.headTop - 3, '#ffb0c4'); dot(L, g.hR - 3, g.headTop - 2, '#ffb0c4'); dot(L, g.hR - 4, g.headTop - 1, '#ffc8d6');
    dot(L, g.hR - 3, g.headTop - hgt, lt(fur, 0.45)); dot(L, g.hL + 1, g.headTop - hgt, lt(fur, 0.4));
    // 앞머리 숱
    dot(L, g.hx - 4, g.headTop + 5, fur); dot(L, g.hx - 2, g.headTop + 6, furD); dot(L, g.hx + 1, g.headTop + 5, fur2);
    if (a.scarf) { dot(L, g.hL + 1, g.headBot, a.scarf); dot(L, g.hx + 2, g.headBot, a.scarf); }
  }

  /* ══════════ 종족 전용 머리: 드래곤본(용 머리) ══════════ */
  function drawDragonHead(L, a, g, P) {
    const B = g.B, skin = P.skin, skinD = P.skinD, skinL = P.skinL;
    const ey = Math.floor(g.headCy) - 2;
    // 두개골
    ell(L, g.hx - 1, g.headCy, B.hW / 2, B.hH / 2, skin);
    crescent(L, g.hx - 1, g.headCy, B.hW / 2, B.hH / 2, 1.8, -1.6, skinD);
    ell(L, g.hx - 0.5, g.headCy, B.hW / 2 - 0.6, B.hH / 2 - 0.6, skin);
    // 주둥이 (오른쪽으로 길게)
    poly(L, [[g.hx + 1, g.headCy - 3], [g.hx + 10, g.headCy - 1], [g.hx + 13, g.headCy + 2], [g.hx + 10, g.headCy + 5], [g.hx + 1, g.headCy + 5]], skin);
    ell(L, g.hx + 9, g.headCy + 2.5, 4.4, 3.0, skin);
    ell(L, g.hx + 8, g.headCy + 1, 3.2, 2.0, skinL);
    dot(L, g.hx + 12, g.headCy + 1, dk(skin, 0.5));               // 콧구멍
    dot(L, g.hx + 12, g.headCy + 3, skinD);
    // 입 · 이빨
    line(L, g.hx + 2, g.headCy + 6, g.hx + 12, g.headCy + 5, dk(skin, 0.45), 1);
    dot(L, g.hx + 5, g.headCy + 5, '#fff6e0'); dot(L, g.hx + 8, g.headCy + 5, '#fff6e0'); dot(L, g.hx + 11, g.headCy + 4, '#fff6e0');
    // 턱 음영 · 비늘
    for (let x = g.hx - 2; x <= g.hx + 8; x += 3) dot(L, x, g.headCy + 7, skinD);
    dot(L, g.hx - 4, g.headCy + 2, skinD); dot(L, g.hx - 1, g.headCy + 4, skinD); dot(L, g.hx - 6, g.headCy - 1, skinD);
    dot(L, g.hx - 3, g.headCy - 5, skinL); dot(L, g.hx, g.headCy - 6, skinL);
    // 눈 (발광 · R9 유색 점눈 2×3 + 작은 하이라이트 1px)
    const gl = a.glow || a.eye || '#ffd35a';
    eyePix(L, g.hx + 2, ey, dk(gl, 0.55)); eyePix(L, g.hx + 3, ey, dk(gl, 0.50)); eyePix(L, g.hx + 4, ey, dk(gl, 0.55));
    eyePix(L, g.hx + 2, ey + 1, '#ffffff'); eyePix(L, g.hx + 3, ey + 1, gl); eyePix(L, g.hx + 4, ey + 1, gl);
    eyePix(L, g.hx + 2, ey + 2, gl); eyePix(L, g.hx + 3, ey + 2, dk(gl, 0.38)); eyePix(L, g.hx + 4, ey + 2, dk(gl, 0.45));
    eyePix(L, g.hx - 5, ey + 1, gl); eyePix(L, g.hx - 5, ey + 2, dk(gl, 0.3));
    // 눈썹 융기
    rect(L, g.hx + 1, ey - 1, 5, 1, skinD);
    // 뿔 (크게 뒤로)
    const hc = a.horns || '#c8e8a0', hl = lt(hc, 0.4), hd2 = dk(hc, 0.3);
    line(L, g.hx - 3, g.headTop + 2, g.hx - 8, g.headTop - 3, hc, 3);
    line(L, g.hx - 8, g.headTop - 3, g.hx - 8, g.headTop - 8, hl, 2);
    line(L, g.hx - 4, g.headTop + 2, g.hx - 8, g.headTop - 2, hd2, 1);
    line(L, g.hx + 2, g.headTop + 1, g.hx - 1, g.headTop - 5, hc, 3);
    line(L, g.hx - 1, g.headTop - 5, g.hx - 1, g.headTop - 8, hl, 2);
    // 목덜미 가시
    dot(L, g.hL - 2, g.headCy + 1, a.c3 || P.c3); dot(L, g.hL - 3, g.headCy + 4, a.c3 || P.c3); dot(L, g.hL - 1, g.headTop + 4, a.c3 || P.c3);
    dot(L, g.hL - 1, g.headCy - 2, lt(a.c3 || P.c3, 0.35));
  }

  /* ══════════ 전면 무기 · 팔 레이어 ══════════ */
  function drawArmTo(L, sx, sy, hx, hy, col, colD, handCol, thick) {
    thick = thick || 4;
    line(L, sx, sy, hx, hy, colD, thick + 2);
    line(L, sx, sy - 1, hx, hy - 1, col, thick);
    if (thick >= 4) line(L, sx, sy - 2, hx, hy - 2, lt(col, 0.3), 1);
    ell(L, hx, hy, thick * 0.62 + 0.8, thick * 0.62 + 0.8, colD);
    ell(L, hx, hy, thick * 0.58, thick * 0.58, handCol);
    dot(L, Math.round(hx) - 1, Math.round(hy) - 1, lt(handCol, 0.32));
    dot(L, Math.round(hx) + 1, Math.round(hy) + 1, dk(handCol, 0.3));
  }

  function drawWeaponAt(L, wt, kind, hx, hy, ang, a, P) {
    const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
    const X = (t, o) => hx + dx * t + px * (o || 0);
    const Y = (t, o) => hy + dy * t + py * (o || 0);
    const seg = (t0, t1, o, col, th) => line(L, X(t0, o), Y(t0, o), X(t1, o), Y(t1, o), col, th || 1);
    const pt = (t, o, col) => dot(L, X(t, o), Y(t, o), col);
    const TP = (pts, col) => poly(L, pts.map(p => [X(p[0], p[1]), Y(p[0], p[1])]), col);
    const bl = P.wcol, blL = lt(P.wcol, 0.55), blD = dk(P.wcol, 0.34), blDD = dk(P.wcol, 0.56);
    const gd = P.wcol2, gdL = lt(P.wcol2, 0.45), gdD = dk(P.wcol2, 0.32);
    const grip = '#5a3a22', gripL = '#8a5e38';
    if (wt === 'sword') {
      seg(-4, 0, 0, grip, 3); pt(-2, 0, gripL); pt(-4, 0, gd);
      line(L, X(1, -3), Y(1, -3), X(1, 3), Y(1, 3), gdD, 3);
      line(L, X(1, -2), Y(1, -2), X(1, 2), Y(1, 2), gd, 2); pt(1, -3, gdL); pt(1, 0, '#ffffff');
      TP([[2, -2], [13, -2], [18, 0], [13, 2], [2, 2]], blD);
      TP([[2, -1], [13, -1], [17, 0], [13, 1], [2, 1]], bl);
      TP([[3, -1], [13, -1], [16, 0], [13, 0], [3, 0]], blL);
      seg(4, 12, 0, dk(bl, 0.16), 1);
      pt(17, 0, '#ffffff'); pt(15, -1, blL);
    } else if (wt === 'great') {
      seg(-5, 1, 0, grip, 3); pt(-2, 0, gripL); pt(-4, 0, gd);
      line(L, X(1, -4), Y(1, -4), X(1, 4), Y(1, 4), gdD, 3);
      line(L, X(1, -3), Y(1, -3), X(1, 3), Y(1, 3), gd, 2); pt(1, -4, gdL); pt(1, 0, '#ffffff');
      TP([[2, -3], [16, -3], [21, 0], [16, 3], [2, 3]], blD);
      TP([[2, -2], [16, -2], [20, 0], [16, 2], [2, 2]], bl);
      TP([[3, -2], [16, -2], [19, 0], [16, 0], [3, 0]], blL);
      seg(4, 14, 0, gd, 1); pt(9, 0, gdL); pt(12, 0, gdL); pt(7, 0, gdD);
      pt(20, 0, '#ffffff');
    } else if (wt === 'dagger') {
      seg(-3, 0, 0, grip, 2); pt(-1, 0, gripL);
      line(L, X(1, -2), Y(1, -2), X(1, 2), Y(1, 2), gdD, 2);
      line(L, X(1, -1), Y(1, -1), X(1, 1), Y(1, 1), gd, 1);
      TP([[2, -2], [7, -2], [11, 0], [7, 2], [2, 2]], blD);
      TP([[2, -1], [7, -1], [10, 0], [7, 1], [2, 1]], bl);
      TP([[3, -1], [7, -1], [9, 0], [7, 0], [3, 0]], blL);
      pt(10, 0, '#ffffff');
    } else if (wt === 'spear') {
      seg(-6, 17, 0, '#6a4a2a', 2); seg(-6, 17, -1, gripL, 1); seg(-6, 17, 1, dk('#6a4a2a', 0.35), 1);
      TP([[17, -1], [20, -3], [27, 0], [20, 3], [17, 1]], blD);
      TP([[17, 0], [20, -2], [26, 0], [20, 1]], bl);
      TP([[19, -1], [24, 0], [19, 0]], blL);
      line(L, X(16.5, -3), Y(16.5, -3), X(16.5, 3), Y(16.5, 3), gdD, 2);
      line(L, X(16.5, -2), Y(16.5, -2), X(16.5, 2), Y(16.5, 2), gd, 1);
      pt(15, 2, gd); pt(15, -2, gdL); pt(26, 0, '#ffffff');
    } else if (wt === 'axe') {
      seg(-4, 18, 0, '#6a4a2a', 3); seg(-4, 17, -1, gripL, 1);
      TP([[12, 0], [15, -7], [21, -8], [24, -5], [23, 0], [22, 4], [18, 7], [14, 5], [15, 1], [13, 0]], blD);
      TP([[13, 0], [16, -6], [21, -7], [23, -4], [22, 0], [21, 3], [18, 6], [15, 4], [16, 1]], bl);
      TP([[16, -6], [21, -7], [23, -4], [22, -1], [19, -3], [17, -4]], blL);
      TP([[18, 6], [21, 3], [22, 0], [20, 1], [16, 3]], dk(bl, 0.2));
      line(L, X(23.5, -5), Y(23.5, -5), X(22, 4), Y(22, 4), lt(bl, 0.65), 1);
      dot(L, X(13, 0), Y(13, 0), gd); dot(L, X(21, -8), Y(21, -8), '#ffffff'); dot(L, X(15, -5), Y(15, -5), gdL);
    } else if (wt === 'hammer') {
      seg(-4, 13, 0, '#6a4a2a', 3); seg(-4, 12, -1, gripL, 1);
      TP([[11, -5], [19, -5], [21, -4], [21, 5], [19, 6], [11, 6]], blD);
      TP([[11, -4], [19, -4], [20, -3], [20, 4], [19, 5], [11, 5]], bl);
      TP([[15, -4], [17, -4], [17, 5], [15, 5]], gd); dot(L, X(16, -3), Y(16, -3), gdL); dot(L, X(16, 2), Y(16, 2), gdD);
      TP([[11, -4], [15, -4], [15, -1], [11, -1]], blL);
      TP([[11, 3], [20, 3], [20, 4], [19, 5], [11, 5]], dk(bl, 0.2));
      pt(13, -3, '#ffffff');
    } else if (wt === 'club') {
      seg(-3, 9, 0, '#6a4a2a', 3); pt(-2, 0, gripL);
      ell(L, X(12, 0), Y(12, 0), 4.6, 3.8, '#6a4e34');
      ell(L, X(12, 0), Y(12, -0.4), 4.0, 3.0, '#8a6a4a');
      ell(L, X(12.5, -1), Y(12.5, -1), 2.2, 1.4, '#b08a62');
      ell(L, X(13, 1.5), Y(13, 1.5), 2.4, 1.2, '#5a4028');
      pt(10, 0, gd); pt(14, 0, gd); pt(12, -3, gdL); pt(16, -1, '#d8d2c2'); pt(16, 1, '#c8c0b0');
    }
  }

  function drawSlashArc(L, g, x0, y0, r, a0, a1, col, colHot) {
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const aa = a0 + (a1 - a0) * t;
      const env = Math.sin(t * Math.PI);
      const rr = r * (0.70 + 0.30 * env);
      const hot = i > 5 && i < N - 5;
      dot(L, x0 + Math.cos(aa) * rr, y0 + Math.sin(aa) * rr, hot ? colHot : col);
      dot(L, x0 + Math.cos(aa) * (rr - 1), y0 + Math.sin(aa) * (rr - 1), col);
      if (hot) {
        dot(L, x0 + Math.cos(aa) * (rr - 2), y0 + Math.sin(aa) * (rr - 2), lt(col, 0.25));
        dot(L, x0 + Math.cos(aa) * (rr - 3), y0 + Math.sin(aa) * (rr - 3), dk(col, 0.15));
      }
    }
  }

  function drawFrontArm(L, def, a, g, P, sp, frame) {
    const wt = a.weapon || (def && def.weapon) || 'sword';
    const cls = weaponClass(wt);
    const B = g.B;
    const sx0 = g.sx, sy0 = g.shY;
    const sleeve = sp === 'golem' ? P.c1 : (a.body === 'bone' ? P.skin : P.c1);
    const sleeveD = dk(sleeve, 0.34);
    const handCol = a.gloves || P.skin;
    const armW = sp === 'golem' ? 6 : (B.tW >= 17 ? 5 : (B.tW >= 14 ? 4 : 3));
    const isWin = frame === 'win0' || frame === 'win1';
    const isHurt = frame === 'hurt';
    const isStun = frame === 'stun0' || frame === 'stun1';

    if (cls === 'melee') {
      let hx, hy, ang, fist = false;
      if (wt === 'spear') {
        if (frame === 'atk') { hx = g.sx + 3; hy = g.shY + 4; ang = 0; }
        else if (frame === 'atkw') { hx = g.sx + 5; hy = g.shY - 8; ang = -1.15; }
        else if (frame === 'atkr') { hx = g.sx + 2; hy = g.shY + 6; ang = -0.6; }
        else if (frame === 'cast0') { hx = g.sx + 4; hy = g.shY - 6; ang = -1.3; }
        else if (frame === 'cast1') { hx = g.sx + 5; hy = g.shY - 2; ang = -0.9; }
        else if (frame === 'walk0') { hx = g.sx + 4; hy = g.shY + 6; ang = -1.25; }
        else if (frame === 'walk2') { hx = g.sx + 3; hy = g.shY + 7; ang = -1.05; }
        else if (frame === 'aim' || frame === 'recoil') { hx = g.sx + 4; hy = g.shY + 5; ang = -1.3; }
        else if (isWin) { hx = g.sx + 3; hy = g.shY - 7; ang = -1.5; }
        else if (isHurt) { hx = g.sx + 1; hy = g.shY + 6; ang = -1.1; }
        else { hx = g.sx + 4; hy = g.shY + 6; ang = -1.25; }
      } else if (wt === 'none') {
        fist = true;
        if (frame === 'atk') { hx = g.sx + 11; hy = g.shY + 4; ang = 0; }
        else if (frame === 'atkw') { hx = g.sx - 3; hy = g.shY - 6; ang = 0; }
        else if (frame === 'atkr') { hx = g.sx + 6; hy = g.shY + 6; ang = 0; }
        else if (frame === 'cast0') { hx = g.sx + 4; hy = g.shY - 3; ang = 0; }
        else if (frame === 'cast1') { hx = g.sx + 7; hy = g.shY + 1; ang = 0; }
        else if (frame === 'walk0') { hx = g.sx + 7; hy = g.shY + 6; ang = 0; }
        else if (frame === 'walk2') { hx = g.sx + 5; hy = g.shY + 8; ang = 0; }
        else if (isWin) { hx = g.sx + 5; hy = g.shY - 7; ang = 0; }
        else if (isHurt) { hx = g.sx + 2; hy = g.shY + 7; ang = 0; }
        else { hx = g.sx + 6; hy = g.shY + 7; ang = 0; }
      } else if (wt === 'dual') {
        if (frame === 'atk') { hx = g.sx + 6; hy = g.shY + 3; ang = 0.1; }
        else if (frame === 'atkw') { hx = g.sx + 5; hy = g.shY - 8; ang = -2.05; }
        else if (frame === 'atkr') { hx = g.sx + 5; hy = g.shY + 5; ang = -0.2; }
        else if (frame === 'cast0') { hx = g.sx + 4; hy = g.shY - 2; ang = -1.4; }
        else if (frame === 'cast1') { hx = g.sx + 5; hy = g.shY; ang = -1.0; }
        else if (frame === 'walk0') { hx = g.sx + 5; hy = g.shY + 4; ang = -0.5; }
        else if (frame === 'walk2') { hx = g.sx + 3; hy = g.shY + 6; ang = -1.1; }
        else if (isWin) { hx = g.sx + 4; hy = g.shY - 7; ang = -1.7; }
        else if (isHurt) { hx = g.sx + 1; hy = g.shY + 5; ang = -0.5; }
        else { hx = g.sx + 4; hy = g.shY + 4; ang = -0.8; }
      } else {
        // sword / great / dagger / axe / hammer / club
        if (frame === 'atk') { hx = g.sx + 5; hy = g.shY + 5; ang = (wt === 'hammer' || wt === 'axe' || wt === 'club') ? 0.8 : 0.28; }
        else if (frame === 'atkw') { hx = g.sx + 5; hy = g.shY - 9; ang = -2.05; }
        else if (frame === 'atkr') { hx = g.sx + 4; hy = g.shY + 7; ang = -0.15; }
        else if (frame === 'cast0') { hx = g.sx + 4; hy = g.shY - 4; ang = -1.5; }
        else if (frame === 'cast1') { hx = g.sx + 5; hy = g.shY; ang = -0.8; }
        else if (frame === 'walk0') { hx = g.sx + 5; hy = g.shY + 6; ang = -0.6; }
        else if (frame === 'walk2') { hx = g.sx + 3; hy = g.shY + 8; ang = -1.05; }
        else if (frame === 'aim' || frame === 'recoil') { hx = g.sx + 4; hy = g.shY + 6; ang = -0.85; }
        else if (isWin) { hx = g.sx + 4; hy = g.shY - 8; ang = -1.25; }
        else if (isHurt) { hx = g.sx + 1; hy = g.shY + 6; ang = -0.45; }
        else if (isStun) { hx = g.sx + 3; hy = g.shY + 8; ang = -0.55; }
        else { hx = g.sx + 4; hy = g.shY + 7; ang = -0.85; }
      }
      const bigArm = sp === 'golem' || B.tW >= 17;
      if (fist) {
        drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, sp === 'golem' ? P.c1l : handCol, armW + 1);
        const fr = bigArm ? 4.6 : 3.0;
        ell(L, hx + 0.5, hy, fr + 0.8, fr + 0.8, dk(sp === 'golem' ? P.c1 : handCol, 0.4));
        ell(L, hx + 0.5, hy, fr, fr, sp === 'golem' ? P.c1 : handCol);
        dot(L, hx - 1, hy - 1, sp === 'golem' ? P.c1l : lt(handCol, 0.34));
        dot(L, hx + 2, hy + 2, sp === 'golem' ? P.c1d : dk(handCol, 0.32));
        if (frame === 'atk') {
          const im = P.wcol || '#ffffff';
          dot(L, hx + fr + 3, hy - 3, im); dot(L, hx + fr + 4, hy, im); dot(L, hx + fr + 3, hy + 3, im);
          dot(L, hx + fr + 2, hy - 5, P.wcol2); dot(L, hx + fr + 2, hy + 5, P.wcol2); dot(L, hx + fr + 1, hy - 4, P.wcol2);
        }
      } else if (wt === 'dual') {
        // 뒤쪽 손 단검
        const h2x = hx - 4 + (frame === 'atk' ? 2 : 0), h2y = hy - 4 + (frame === 'atk' ? 1 : 0);
        const a2 = frame === 'atk' ? -0.15 : (frame === 'atkw' ? -1.55 : (frame === 'atkr' ? -0.5 : (isWin ? -1.9 : -1.2)));
        drawArmTo(L, sx0 - 3, sy0, h2x, h2y, dk(sleeve, 0.2), dk(sleeve, 0.45), dk(handCol, 0.15), armW - 1);
        drawWeaponAt(L, 'dagger', 'dagger', h2x, h2y, a2, a, P);
        drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
        drawWeaponAt(L, 'dagger', 'dagger', hx, hy, ang, a, P);
        if (frame === 'atk') {
          drawSlashArc(L, g, g.sx + 1, g.shY + 3, 15, -1.1, 0.7, P.wcol, lt(P.wcol, 0.62));
          drawSlashArc(L, g, g.sx + 1, g.shY + 4, 11, 0.9, -0.9, P.wcol2, lt(P.wcol2, 0.62));
        }
      } else {
        drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
        drawWeaponAt(L, wt, wt, hx, hy, ang, a, P);
        if (frame === 'atk' || frame === 'cast1') {
          const big = frame === 'cast1';
          if (wt === 'spear') {
            const tipx = Math.min(GW - 3, hx + 27);
            line(L, hx + 8, hy - 4, tipx - 6, hy - 4, lt(P.wcol, 0.5), 1);
            line(L, hx + 12, hy + 4, tipx - 3, hy + 4, P.wcol, 1);
            dot(L, tipx, hy, lt(P.wcol, 0.75)); dot(L, tipx + 1, hy - 1, '#ffffff');
          } else if (wt === 'hammer' || wt === 'axe' || wt === 'club') {
            drawSlashArc(L, g, g.sx + 1, g.shY + 2, 19, -1.35, 1.05, P.wcol2, lt(P.wcol, 0.6));
          } else if (wt === 'great') {
            drawSlashArc(L, g, g.sx + 1, g.shY + 3, 21, -1.25, 0.85, P.wcol, lt(P.wcol, 0.65));
            if (big) drawSlashArc(L, g, g.sx + 1, g.shY + 3, 16, -1.0, 0.9, P.wcol2, lt(P.wcol2, 0.65));
          } else if (wt === 'dagger') {
            drawSlashArc(L, g, g.sx + 1, g.shY + 3, 13, -1.0, 0.7, P.wcol, lt(P.wcol, 0.62));
          } else {
            drawSlashArc(L, g, g.sx + 1, g.shY + 3, 17, -1.15, 0.8, P.wcol, lt(P.wcol, 0.62));
            if (wt === 'sword' && (a.wcol2)) dot(L, hx + 18, hy, lt(P.wcol, 0.8));
          }
        }
      }
    } else if (cls === 'bow') {
      let hx, hy, drawString = 0, arrow = false, glide = 0, up = 0;
      if (frame === 'aim' || frame === 'atkw') { hx = g.sx + 6; hy = g.shY + 1; drawString = 1; arrow = true; }
      else if (frame === 'recoil') { hx = g.sx + 5; hy = g.shY + 1; glide = 1; }
      else if (frame === 'cast0') { hx = g.sx + 6; hy = g.shY - 2; drawString = 1; arrow = true; up = -2; }
      else if (frame === 'cast1') { hx = g.sx + 7; hy = g.shY; drawString = 0; glide = 1; }
      else if (frame === 'walk0') { hx = g.sx + 6; hy = g.shY + 4; }
      else if (frame === 'walk2') { hx = g.sx + 5; hy = g.shY + 6; }
      else if (isWin) { hx = g.sx + 5; hy = g.shY - 5; up = -3; }
      else if (isHurt) { hx = g.sx + 2; hy = g.shY + 5; }
      else { hx = g.sx + 6; hy = g.shY + 5; }
      const bw = P.wcol2, bwL = lt(P.wcol2, 0.45), bwD = dk(P.wcol2, 0.32), stg = '#e8e0d0';
      const topY = hy - 9 - glide + up, botY = hy + 9 - glide + up;
      for (let i = 0; i <= 20; i++) {
        const t = i / 20, yy = topY + (botY - topY) * t;
        const bulge = Math.round(5.4 * Math.sin(t * Math.PI));
        dot(L, hx + 1 + bulge, yy, t < 0.12 || t > 0.88 ? bwL : bw);
        dot(L, hx + bulge, yy, bwD);
        if (i % 5 === 2) dot(L, hx + bulge + 1, yy, bwL);
      }
      dot(L, hx - 1, Math.round((topY + botY) / 2), bwL); dot(L, hx, Math.round((topY + botY) / 2), bwL);
      if (drawString) {
        line(L, hx + 1, topY, hx - 3, hy - glide + up, stg, 1);
        line(L, hx - 3, hy - glide + up, hx + 1, botY, stg, 1);
      } else {
        line(L, hx + 1, topY, hx + 1, botY, stg, 1);
      }
      drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
      if (arrow) {
        const ay = hy - glide + up;
        line(L, hx - 3, ay, hx + 12, ay, '#c8b88a', 2);
        line(L, hx - 2, ay - 1, hx + 11, ay - 1, '#e8d8b0', 1);
        dot(L, hx + 13, ay, P.wcol); dot(L, hx + 13, ay - 1, lt(P.wcol, 0.45)); dot(L, hx + 13, ay + 1, dk(P.wcol, 0.2));
        dot(L, hx - 3, ay - 1, P.wcol2); dot(L, hx - 4, ay, P.wcol2); dot(L, hx - 3, ay + 1, P.wcol2); dot(L, hx - 5, ay, dk(P.wcol2, 0.2));
      }
      if (frame === 'recoil') {
        dot(L, hx + 14, hy - 2, lt(P.wcol, 0.55)); dot(L, hx + 15, hy - 1, lt(P.wcol, 0.7)); dot(L, hx + 16, hy, P.wcol);
        dot(L, hx + 14, hy + 1, lt(P.wcol, 0.4)); dot(L, hx + 17, hy - 1, lt(P.wcol, 0.3));
      }
    } else if (cls === 'gun') {
      let hx, hy, ang;
      if (frame === 'aim' || frame === 'atkw') { hx = g.sx + 7; hy = g.shY + 1; ang = 0; }
      else if (frame === 'recoil') { hx = g.sx + 5; hy = g.shY; ang = -0.42; }
      else if (frame === 'cast0') { hx = g.sx + 6; hy = g.shY - 1; ang = -0.1; }
      else if (frame === 'cast1') { hx = g.sx + 7; hy = g.shY; ang = 0; }
      else if (frame === 'walk0') { hx = g.sx + 5; hy = g.shY + 5; ang = 0.22; }
      else if (frame === 'walk2') { hx = g.sx + 3; hy = g.shY + 6; ang = 0.38; }
      else if (isWin) { hx = g.sx + 5; hy = g.shY - 6; ang = -1.2; }
      else if (isHurt) { hx = g.sx + 2; hy = g.shY + 5; ang = -0.5; }
      else { hx = g.sx + 4; hy = g.shY + 5; ang = 0.3; }
      drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
      const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
      const X = (t, o) => hx + dx * t + px * (o || 0), Y = (t, o) => hy + dy * t + py * (o || 0);
      const mtl = '#6a6a7a', mtlL = '#a8a8b8', wd = '#5a3a22', gd = P.wcol2;
      rect(L, Math.round(X(-4, 0)) - 1, Math.round(Y(-4, 0)), 3, 5, wd);
      line(L, X(0, 0), Y(0, 0), X(8, 0), Y(8, 0), '#3a3a4a', 5);
      line(L, X(0, 0), Y(0, 0), X(8, 0), Y(8, 0), mtl, 3);
      line(L, X(0, -1), Y(0, -1), X(7, -1), Y(7, -1), mtlL, 1);
      line(L, X(8, 0), Y(8, 0), X(16, 0), Y(16, 0), '#3a3a4a', 3);
      line(L, X(8, 0), Y(8, 0), X(16, 0), Y(16, 0), '#c8c8d4', 2);
      line(L, X(8, -1), Y(8, -1), X(15, -1), Y(15, -1), '#f0f0f8', 1);
      dot(L, X(9, 0), Y(9, 0), gd); dot(L, X(11, 0), Y(11, 0), gd); dot(L, X(13, 0), Y(13, 0), gd);
      dot(L, X(17, 0), Y(17, 0), P.wcol);
      if (frame === 'recoil') {
        const mx = Math.round(X(18, 0)), my = Math.round(Y(18, 0));
        dot(L, mx, my, '#ffffff');
        dot(L, mx - 2, my, '#ffe27a'); dot(L, mx + 2, my, '#ffe27a'); dot(L, mx, my - 2, '#ffe27a'); dot(L, mx, my + 2, '#ffe27a');
        dot(L, mx + 3, my, '#fff2a0'); dot(L, mx + 2, my - 3, '#ffd35a'); dot(L, mx - 2, my + 3, '#ffd35a'); dot(L, mx + 4, my - 1, '#ffb84a');
        dot(L, mx + 2, my + 3, 'rgba(200,200,210,0.75)'); dot(L, mx + 4, my + 4, 'rgba(180,180,190,0.55)');
      } else if (frame === 'aim' || frame === 'idle0' || frame === 'idle1' || frame === 'walk1' || frame === 'walk3') {
        dot(L, Math.round(X(18, 0)), Math.round(Y(18, 0)), 'rgba(255,240,180,0.5)');
      }
    } else if (wt === 'staff') {
      let hx, hy, ang, rays = 0, streak = false;
      const orbCol = P.wcol, orbL = lt(P.wcol, 0.62), orbD = dk(P.wcol, 0.38), orbG = P.wcol2;
      if (frame === 'cast0') { hx = g.sx + 4; hy = g.shY - 4; ang = -1.5; rays = 1; }
      else if (frame === 'cast1') { hx = g.sx + 6; hy = g.shY; ang = -1.0; rays = 2; streak = true; }
      else if (frame === 'atkw' || frame === 'atk') { hx = g.sx + 5; hy = g.shY - 3; ang = -1.35; rays = 1; }
      else if (frame === 'atkr') { hx = g.sx + 4; hy = g.shY + 5; ang = -1.4; }
      else if (frame === 'aim' || frame === 'recoil') { hx = g.sx + 5; hy = g.shY - 1; ang = -1.35; rays = 1; }
      else if (frame === 'walk0') { hx = g.sx + 5; hy = g.shY + 6; ang = -1.3; }
      else if (frame === 'walk2') { hx = g.sx + 4; hy = g.shY + 8; ang = -1.15; }
      else if (isWin) { hx = g.sx + 4; hy = g.shY - 6; ang = -1.5; rays = 1; }
      else if (isHurt) { hx = g.sx + 2; hy = g.shY + 5; ang = -1.2; }
      else { hx = g.sx + 4; hy = g.shY + 6; ang = -1.42; }
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const topT = 15, botT = -6;
      line(L, hx + dx * botT, hy + dy * botT, hx + dx * topT, hy + dy * topT, '#33200f', 4);
      line(L, hx + dx * botT, hy + dy * botT, hx + dx * topT, hy + dy * topT, '#6a4a2a', 2);
      line(L, hx + dx * botT - 1, hy + dy * botT - 1, hx + dx * topT - 1, hy + dy * topT - 1, '#8a6240', 1);
      const tx = Math.round(hx + dx * (topT + 2)), ty = Math.round(hy + dy * (topT + 2));
      // 지팡이 머리 장식
      ell(L, tx, ty, 3.4, 3.4, orbD);
      ell(L, tx, ty, 2.6, 2.6, orbG);
      ell(L, tx, ty, 1.7, 1.7, orbCol);
      dot(L, tx - 1, ty - 1, '#ffffff'); dot(L, tx + 1, ty + 1, orbD);
      dot(L, tx + 1, ty - 1, orbL); dot(L, tx - 2, ty + 1, orbG);
      if (rays >= 1) {
        dot(L, tx + 4, ty, orbCol); dot(L, tx - 4, ty, orbCol); dot(L, tx, ty + 4, orbCol); dot(L, tx, ty - 4, orbL);
        dot(L, tx + 3, ty - 3, orbG); dot(L, tx - 3, ty - 3, orbG);
        if (rays >= 2) {
          dot(L, tx + 5, ty, lt(orbCol, 0.4)); dot(L, tx - 5, ty, lt(orbCol, 0.4)); dot(L, tx, ty - 5, '#ffffff'); dot(L, tx, ty + 5, lt(orbCol, 0.35));
          dot(L, tx + 2, ty + 2, orbL); dot(L, tx - 2, ty - 2, '#ffffff'); dot(L, tx + 2, ty - 2, orbL); dot(L, tx - 2, ty + 2, orbL);
          dot(L, tx + 4, ty - 4, lt(orbCol, 0.5)); dot(L, tx - 4, ty + 4, lt(orbCol, 0.5));
        }
      }
      if (streak) {
        for (let i = 0; i < 6; i++) dot(L, Math.min(GW - 3, tx + 6 + i), ty - ((i & 1) ? 1 : 0), i < 2 ? '#ffffff' : orbCol);
        dot(L, tx + 9, ty - 3, lt(orbCol, 0.5)); dot(L, tx + 10, ty, orbL);
      }
      drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
    } else { // orb
      let ox, oy, orbR = 3.2, rays = 0, streak = false, hx, hy;
      const orbCol = P.wcol, orbL = lt(P.wcol, 0.62), orbD = dk(P.wcol, 0.42), orbG = P.wcol2;
      if (frame === 'cast0') { ox = g.sx + 7; oy = g.shY - 8; rays = 1; hx = g.sx + 4; hy = g.shY; }
      else if (frame === 'cast1') { ox = g.sx + 12; oy = g.shY - 2; rays = 2; streak = true; hx = g.sx + 5; hy = g.shY + 2; }
      else if (frame === 'atkw') { ox = g.sx + 3; oy = g.shY - 8; rays = 1; hx = g.sx + 2; hy = g.shY + 1; }
      else if (frame === 'atk') { ox = g.sx + 11; oy = g.shY - 1; rays = 1; hx = g.sx + 5; hy = g.shY + 3; }
      else if (frame === 'atkr') { ox = g.sx + 8; oy = g.shY + 1; hx = g.sx + 4; hy = g.shY + 6; }
      else if (frame === 'aim' || frame === 'recoil') { ox = g.sx + 9; oy = g.shY - 3; rays = 1; hx = g.sx + 5; hy = g.shY + 2; }
      else if (frame === 'walk0') { ox = g.sx + 8; oy = g.shY + 2; hx = g.sx + 5; hy = g.shY + 6; }
      else if (frame === 'walk2') { ox = g.sx + 6; oy = g.shY + 5; hx = g.sx + 4; hy = g.shY + 8; }
      else if (isWin) { ox = g.sx + 6; oy = g.shY - 8; rays = 1; hx = g.sx + 4; hy = g.shY - 4; }
      else { ox = g.sx + 8; oy = g.shY + 1; hx = g.sx + 5; hy = g.shY + 6; }
      ell(L, ox, oy, orbR + 0.9, orbR + 0.9, orbD);
      ell(L, ox, oy, orbR, orbR, orbCol);
      dot(L, Math.round(ox) - 1, Math.round(oy) - 1, '#ffffff');
      dot(L, Math.round(ox) - 2, Math.round(oy) - 1, orbL);
      dot(L, Math.round(ox) + 1, Math.round(oy) + 1, orbD);
      dot(L, Math.round(ox) + 1, Math.round(oy) - 1, orbL);
      if (rays) {
        dot(L, ox + orbR + 2, oy, orbCol); dot(L, ox - orbR - 2, oy, orbCol); dot(L, ox, oy - orbR - 2, orbL); dot(L, ox, oy + orbR + 2, orbCol);
        if (rays >= 2) {
          dot(L, ox + orbR + 3, oy - 1, lt(orbCol, 0.5)); dot(L, ox - orbR - 3, oy + 1, lt(orbCol, 0.5));
          dot(L, ox, oy - orbR - 4, '#ffffff'); dot(L, ox + 1, oy + orbR + 4, orbL);
          dot(L, ox + orbR + 2, oy - orbR - 1, orbG); dot(L, ox - orbR - 2, oy - orbR + 1, orbG);
        }
      }
      if (streak) for (let i = 0; i < 5; i++) dot(L, Math.min(GW - 3, ox + orbR + 3 + i), oy - ((i & 1) ? 1 : 0), i ? orbCol : orbG);
      drawArmTo(L, sx0, sy0, hx, hy, sleeve, sleeveD, handCol, armW);
      dot(L, Math.round(hx) + 1, Math.round(hy) - 1, orbL);
    }
    // 보조 장비: 방패 / 부채 / 류트
    if (a.offhand === 'shieldBig' || a.offhand === 'shield') {
      const big = a.offhand === 'shieldBig';
      const sc = a.shieldCol || '#5f8fc0', sl = lt(sc, 0.58), sd = dk(sc, 0.32), sdd = dk(sc, 0.5);
      const up = isWin ? -4 : 0;
      const cx2 = g.sx + (big ? 3 : 4) + (frame === 'atk' || frame === 'aim' ? 1 : 0), cy2 = g.shY + (big ? 8 : 6) + up;
      const hw = big ? 5 : 4, hh = big ? 9 : 7;
      for (let y = -hh; y <= hh; y++) {
        const w = y > hh * 0.25 ? Math.max(1, Math.round(hw * (1 - (y - hh * 0.25) / (hh * 0.78)))) : hw;
        rect(L, cx2 - w, cy2 + y, w * 2 + 1, 1, y === -hh ? sl : (y >= hh - 1 ? sd : sc));
        dot(L, cx2 - w, cy2 + y, y > -hh ? sl : lt(sc, 0.3));
        dot(L, cx2 + w, cy2 + y, sdd);
        if (y > 2 && y < hh - 1) dot(L, cx2 + w - 1, cy2 + y, sd);
      }
      rect(L, cx2 - hw, cy2 - hh + 1, 1, hh * 2 - 3, sl);
      rect(L, cx2 - hw + 1, cy2 - hh, 2 * hw - 1, 1, lt(sc, 0.32));
      rect(L, cx2 - 2, cy2 - 3, 5, 5, P.c3); dot(L, cx2 - 2, cy2 - 3, P.c3l); dot(L, cx2 + 2, cy2 + 1, P.c3d);
      rect(L, cx2 - 1, cy2 - 2, 2, 2, lt(P.c3, 0.55)); dot(L, cx2 - 1, cy2 - 2, '#ffffff');
      dot(L, cx2 - hw, cy2 - hh, sl); dot(L, cx2 + hw, cy2 - hh, sl);
      dot(L, cx2 - hw + 1, cy2 - hh + 2, lt(sc, 0.45));
    } else if (a.offhand === 'fan') {
      const fc = a.fanCol || '#ff9ac0', fd = dk(fc, 0.3), fl = lt(fc, 0.35);
      const sway = isWin ? -1 : (frame === 'atk' ? 1 : 0);
      const fx0 = g.sx + 6, fy0 = g.shY + 4 + (isWin ? -5 : 0);
      for (let i = 0; i <= 7; i++) {
        const aa = -1.75 + i * 0.3 + sway * 0.08;
        line(L, fx0, fy0, fx0 + Math.cos(aa) * 10, fy0 + Math.sin(aa) * 9, i % 2 ? fc : fl, 2);
        dot(L, fx0 + Math.cos(aa) * 11, fy0 + Math.sin(aa) * 10, i % 2 ? fd : fc);
      }
      ell(L, fx0 + 1, fy0 - 2, 4.6, 3.4, lt(fc, 0.18));
      ell(L, fx0 + 2, fy0 - 2, 2.4, 1.8, fl);
      line(L, fx0, fy0, fx0 + 7, fy0 - 5, fd, 1);
      dot(L, fx0 + 2, fy0 - 2, '#fff0f6'); dot(L, fx0 + 4, fy0 - 4, fd);
    } else if (a.offhand === 'lute') {
      const wd = '#5a3a22', wl = '#8a5a34', wl2 = '#c08a58';
      const strum = (frame === 'atk' || frame === 'cast1') ? 1 : ((frame === 'cast0' || frame === 'atkw') ? -1 : 0);
      const lx = g.tR - 1, ly = g.shY + 7 + (isWin ? -4 : 0);
      ell(L, lx, ly, 5.2, 6.2, wd);
      ell(L, lx - 0.5, ly, 4.4, 5.4, wl);
      ell(L, lx - 1.5, ly - 1, 2.6, 3.0, wl2);
      ell(L, lx - 2, ly - 1, 1.4, 1.6, '#3a2418');
      ell(L, lx + 2, ly + 2, 1.4, 1.4, '#3a2418');
      line(L, lx + 1, ly - 5, lx - 5, ly - 11, wd, 3);
      line(L, lx, ly - 5, lx - 5, ly - 11, wl2, 1);
      dot(L, lx - 6, ly - 12, P.wcol2); dot(L, lx - 7, ly - 13, lt(P.wcol2, 0.4));
      line(L, lx - 2, ly - 1, lx + 2, ly + 8, '#f0e0b0', 1);
      line(L, lx - 1, ly - 1, lx + 3, ly + 8, '#f0e0b0', 1 + (strum ? 1 : 0));
      line(L, lx, ly - 1, lx + 4, ly + 7, '#d8c890', 1);
      if (frame === 'atk' || frame === 'cast1') {
        dot(L, lx + 6, ly - 4, P.wcol); dot(L, lx + 8, ly - 6, P.c3); dot(L, lx + 9, ly - 2, lt(P.wcol, 0.4)); dot(L, lx + 7, ly + 1, P.c3);
      }
      // 현 튕기는 앞팔(둘째 팔)
      const h2x = lx + (strum > 0 ? 3 : 1), h2y = ly + 1 + (strum < 0 ? -2 : 1);
      drawArmTo(L, g.sx - 3, g.shY, h2x, h2y, dk(sleeve, 0.12), dk(sleeve, 0.4), handCol, armW);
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
    else drawHumanHead(L, a, g, P, sp, frame);
    // 각성 오라 반짝임 · 승리 스파클
    if (a.asc && a.aura) {
      const au = a.aura;
      dot(L, g.cx - 16, g.torsoTop + 1, au); dot(L, g.cx + 15, g.headTop + 3, au); dot(L, g.cx - 14, g.headTop + 2, lt(au, 0.4));
      dot(L, g.cx + 12, g.torsoTop + 4, lt(au, 0.5)); dot(L, g.cx - 12, g.torsoBot, au);
    }
    if (frame === 'win1') {
      const sc = P.c3l;
      dot(L, g.cx - 15, g.headTop + 1, sc); dot(L, g.cx + 14, g.headTop - 4, '#fff7c0'); dot(L, g.cx + 16, g.torsoTop + 2, sc);
      dot(L, g.cx - 13, g.torsoTop - 2, '#ffffff');
    }
  }

  /* ══════════ 바위 골렘 · 용암 군주 (머리가 몸에 파묻힌 거대 암석 거신) ══════════ */
  function drawGolem(L, a, frame, H) {
    const P = palette(a);
    const c1 = a.c1 || '#7a7a70', c1l = lt(c1, 0.30), c1ll = lt(c1, 0.5), c1d = dk(c1, 0.3), c1dd = dk(c1, 0.5);
    const lava = !!a.aura && a.body === 'rock' && !!a.emblem;
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const bob = (frame === 'idle1' || frame === 'cast0' || frame === 'win1') ? -1 : 0;
    const base = FEET;
    const cx = (H > 55 ? 36 : 34) + dx;
    const q = v => Math.round(v * H);
    const X = v => cx + q(v), Y = v => base - q(v);
    const glow = a.glow || '#ffd35a';
    const lc = a.c3 || '#ff7a2a';
    // 먼쪽 다리
    rect(L, X(-0.30), Y(0.18), q(0.17), q(0.18) + 1, c1dd);
    rect(L, X(-0.32), Y(0.03), q(0.22), q(0.03) + 1, dk(c1, 0.56));
    dot(L, X(-0.22), Y(0.11), c1d); dot(L, X(-0.16), Y(0.07), c1d);
    // 가까운 다리
    const lsh = frame === 'walk0' ? 1 : (frame === 'walk2' ? -1 : 0);
    rect(L, X(0.02) + lsh, Y(0.20), q(0.20), q(0.20) + 1, c1);
    rect(L, X(0.00) + lsh, Y(0.03), q(0.25), q(0.03) + 1, c1d);
    rect(L, X(0.02) + lsh, Y(0.20), 1, q(0.17), c1l);
    dot(L, X(0.12) + lsh, Y(0.14), c1l); dot(L, X(0.16) + lsh, Y(0.09), c1d); dot(L, X(0.08) + lsh, Y(0.06), c1d);
    // 뒤쪽 어깨 바위
    ell(L, X(-0.28), Y(0.60), q(0.14), q(0.12), c1d);
    ell(L, X(-0.30), Y(0.63), q(0.08), q(0.055), c1);
    // 뒤쪽 팔
    rect(L, X(-0.42), Y(0.50), q(0.12), q(0.24), c1dd);
    ell(L, X(-0.36), Y(0.24), q(0.08), q(0.07), dk(c1, 0.44)); dot(L, X(-0.41), Y(0.28), c1d);
    // 몸통 바위 덩어리
    ell(L, X(0.0), Y(0.45), q(0.31), q(0.22), c1);
    poly(L, [[X(-0.27), Y(0.48)], [X(-0.20), Y(0.63)], [X(0.10), Y(0.66)], [X(0.32), Y(0.56)], [X(0.31), Y(0.34)], [X(-0.20), Y(0.32)]], c1);
    ell(L, X(0.0), Y(0.45), q(0.30), q(0.21), c1);
    // 하이라이트 덩어리
    ell(L, X(-0.08), Y(0.55), q(0.14), q(0.085), c1l);
    dot(L, X(-0.12), Y(0.62), c1ll); dot(L, X(-0.08), Y(0.64), c1ll); dot(L, X(-0.02), Y(0.60), c1ll);
    // 아래쪽 그늘
    for (let x = X(-0.26); x <= X(0.28); x++) if ((x & 1)) dot(L, x, Y(0.29), c1d);
    for (let x = X(-0.20); x <= X(0.22); x += 2) dot(L, x, Y(0.25), c1dd);
    // 균열
    line(L, X(-0.16), Y(0.50), X(-0.08), Y(0.40), c1d, 1); line(L, X(-0.08), Y(0.40), X(-0.10), Y(0.32), c1d, 1);
    line(L, X(0.12), Y(0.52), X(0.17), Y(0.43), c1d, 1); dot(L, X(0.19), Y(0.38), c1dd);
    dot(L, X(0.02), Y(0.34), c1d); dot(L, X(-0.20), Y(0.36), c1d);
    // 이끼
    if (a.beltMoss) {
      const m = a.beltMoss;
      dot(L, X(-0.22), Y(0.60), m); dot(L, X(-0.19), Y(0.60), lt(m, 0.25)); dot(L, X(-0.16), Y(0.58), m); dot(L, X(-0.25), Y(0.57), dk(m, 0.2));
      dot(L, X(0.10), Y(0.30), m); dot(L, X(0.13), Y(0.30), dk(m, 0.2)); dot(L, X(0.06), Y(0.28), m);
    }
    // 용암 균열/문장
    if (lava) {
      line(L, X(-0.15), Y(0.56), X(-0.06), Y(0.44), lc, 1); line(L, X(-0.06), Y(0.44), X(-0.09), Y(0.34), lc, 1);
      line(L, X(0.11), Y(0.50), X(0.15), Y(0.37), lc, 1); line(L, X(-0.22), Y(0.45), X(-0.16), Y(0.40), lc, 1);
      dot(L, X(-0.10), Y(0.52), glow); dot(L, X(-0.04), Y(0.40), glow); dot(L, X(0.13), Y(0.46), glow); dot(L, X(-0.19), Y(0.42), glow);
      rect(L, X(0.02), Y(0.50), q(0.06) + 1, q(0.10), lc); dot(L, X(0.03), Y(0.47), '#ffffff'); dot(L, X(0.05), Y(0.43), lt(glow, 0.4));
      dot(L, X(0.01), Y(0.52), glow); dot(L, X(0.08), Y(0.52), glow);
    }
    // 머리 (어깨 사이에 파묻힘)
    const hy0 = Y(0.85) + bob;
    const hx0 = X(-0.11), hw = q(0.26) + 1, hh = q(0.20) + 1;
    rect(L, hx0, hy0 + q(0.05), hw, hh, c1);
    rect(L, hx0 - 1, hy0 + q(0.07), 2, hh - q(0.07) - 1, c1d);
    rect(L, hx0 + 1, hy0 + q(0.02), hw - 3, q(0.03) + 1, c1l);
    rect(L, hx0, hy0 + hh + q(0.05) - 1, hw, 1, c1d);
    dot(L, hx0 + 2, hy0 + q(0.03), c1ll); dot(L, hx0 + 4, hy0 + q(0.03), c1ll);
    rect(L, hx0 + q(0.05), hy0 + q(0.09), hw - q(0.1), 1, c1d);          // 이마 능선
    // 눈 (발광)
    const eyeY = hy0 + q(0.11), eyeX = hx0 + q(0.15);
    if (frame === 'atkw' || frame === 'hurt') {
      rect(L, eyeX, eyeY + 1, q(0.09), 1, glow); rect(L, hx0 + q(0.03), eyeY + 1, q(0.04), 1, dk(glow, 0.2));
    } else {
      const ew = Math.max(2, q(0.05)), eh = Math.max(2, q(0.05));
      rect(L, eyeX, eyeY, ew, eh, glow); dot(L, eyeX, eyeY, '#ffffff'); dot(L, eyeX + ew - 1, eyeY + eh - 1, lt(glow, 0.25));
      rect(L, hx0 + q(0.03), eyeY, Math.max(2, q(0.035)), Math.max(1, q(0.03)), dk(glow, 0.15));
    }
    // 입
    rect(L, hx0 + q(0.10), hy0 + q(0.16), q(0.12) + 1, 1, c1dd);
    // 뿔 (용암 군주)
    if (a.horns) {
      const hc = a.horns, hl = lt(hc, 0.35), hd = dk(hc, 0.3);
      line(L, hx0 + 2, hy0 + q(0.06), hx0 - q(0.08), hy0 - q(0.06), hc, Math.max(3, q(0.05)));
      line(L, hx0 - q(0.08), hy0 - q(0.06), hx0 - q(0.11), hy0 - q(0.14), hl, Math.max(2, q(0.035)));
      line(L, hx0 + 2, hy0 + q(0.06), hx0 - q(0.07), hy0 - q(0.05), hd, 1);
      line(L, hx0 + hw - 3, hy0 + q(0.06), hx0 + hw + q(0.05), hy0 - q(0.07), hc, Math.max(3, q(0.05)));
      line(L, hx0 + hw + q(0.05), hy0 - q(0.07), hx0 + hw + q(0.07), hy0 - q(0.15), hl, Math.max(2, q(0.035)));
    }
    // 앞 어깨 바위 견갑
    ell(L, X(0.30), Y(0.60), q(0.15), q(0.12), c1);
    ell(L, X(0.28), Y(0.63), q(0.09), q(0.055), c1l);
    dot(L, X(0.36), Y(0.65), c1ll); dot(L, X(0.40), Y(0.55), c1d); dot(L, X(0.34), Y(0.52), c1d);
    // 앞팔 + 주먹
    let fx, fy;
    if (frame === 'atk') { fx = X(0.36); fy = Y(0.16); }
    else if (frame === 'atkw') { fx = X(0.08); fy = Y(0.88); }
    else if (frame === 'atkr') { fx = X(0.34); fy = Y(0.22); }
    else if (frame === 'cast0') { fx = X(0.32); fy = Y(0.76); }
    else if (frame === 'cast1') { fx = X(0.40); fy = Y(0.62); }
    else if (frame === 'walk0') { fx = X(0.40); fy = Y(0.18); }
    else if (frame === 'walk2') { fx = X(0.28); fy = Y(0.18); }
    else if (frame === 'win0' || frame === 'win1') { fx = X(0.24); fy = Y(0.84) + bob; }
    else if (frame === 'hurt') { fx = X(0.26); fy = Y(0.30); }
    else { fx = X(0.40); fy = Y(0.17); }
    const sx0 = X(0.27), sy0 = Y(0.56) + bob;
    const armT = Math.max(4, q(0.13));
    line(L, sx0, sy0, fx, fy, c1dd, armT + 2);
    line(L, sx0, sy0, fx, fy, c1d, armT);
    line(L, sx0 - 1, sy0 - 2, fx - 1, fy - 2, c1l, Math.max(2, q(0.04)));
    ell(L, fx, fy + 1, q(0.12), q(0.105), dk(c1, 0.42));
    ell(L, fx, fy + 1, q(0.11), q(0.095), c1);
    ell(L, fx - q(0.03), fy, q(0.06), q(0.05), c1l);
    dot(L, fx + q(0.05), fy + q(0.06), c1d); dot(L, fx - q(0.06), fy + q(0.06), c1d); dot(L, fx, fy + q(0.07), c1dd);
    if (frame === 'atk') {
      const spark = a.c3 || '#ffd35a';
      dot(L, fx + q(0.16), fy - q(0.06), spark); dot(L, fx + q(0.20), fy, lt(spark, 0.4)); dot(L, fx + q(0.16), fy + q(0.10), spark);
      dot(L, fx + q(0.08), fy + q(0.14), spark); dot(L, fx - q(0.08), fy + q(0.14), P.wcol || '#ffffff'); dot(L, fx + q(0.24), fy - q(0.12), P.wcol || '#ffffff');
      rect(L, fx - q(0.12), base - 1, q(0.30), 1, c1d);
    }
    if (frame === 'cast1') {
      dot(L, fx + q(0.12), fy - q(0.08), glow); dot(L, fx + q(0.15), fy, lt(glow, 0.3)); dot(L, fx + q(0.10), fy + q(0.08), lc);
    }
    if (lava) {
      const fl = (frame === 'idle1' || frame === 'walk1' || frame === 'cast0') ? 1 : 0;
      dot(L, cx - q(0.34), Y(0.80) + fl, glow); dot(L, cx - q(0.31), Y(0.86) + fl, lc);
      dot(L, cx + q(0.44), Y(0.82) - fl, lc); dot(L, cx + q(0.47), Y(0.88) - fl, glow);
      dot(L, cx + q(0.12), Y(0.96) + fl, glow); dot(L, cx - q(0.12), Y(0.94) - fl, lc);
    }
  }

  /* ══════════ 태엽 로봇 (각진 철제 몸통 · 원형 단안 렌즈 · 회전 태엽) ══════════ */
  function drawRobot(L, a, frame) {
    const P = palette(a);
    const c1 = a.c1 || '#b0b0a0', c1l = lt(c1, 0.42), c1d = dk(c1, 0.3), c1dd = dk(c1, 0.5);
    const c3 = a.c3 || '#ffd35a', c3l = lt(c3, 0.4), c3d = dk(c3, 0.3);
    const glow = a.glow || '#8ff7ff';
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const bob = (frame === 'idle1' || frame === 'cast0' || frame === 'win1') ? -1 : 0;
    const cx = AX + 2 + dx;
    const base = FEET;
    // 태엽 열쇠 (뒤, 회전)
    const spin = ['idle1', 'walk0', 'walk2', 'atk', 'atkw', 'cast0', 'win1'].indexOf(frame) >= 0 ? 0 : 1;
    const kx = cx - 13, ky = base - 22 + bob;
    rect(L, kx + 4, ky, 6, 3, c1dd);
    if (spin) {
      rect(L, kx, ky - 4, 3, 10, c3d); rect(L, kx + 1, ky - 4, 2, 10, c3);
      rect(L, kx - 1, ky - 6, 5, 2, c3l); rect(L, kx - 1, ky + 5, 5, 2, c3d); dot(L, kx, ky - 5, '#ffffff');
    } else {
      rect(L, kx - 5, ky, 11, 3, c3d); rect(L, kx - 5, ky + 1, 11, 2, c3);
      rect(L, kx - 7, ky - 1, 2, 5, c3l); rect(L, kx + 6, ky - 1, 2, 5, c3d); dot(L, kx - 2, ky + 1, '#ffffff');
    }
    // 먼쪽 다리
    rect(L, cx - 7, base - 12 + bob, 6, 9, c1dd); rect(L, cx - 8, base - 3, 8, 4, c1d);
    dot(L, cx - 5, base - 9 + bob, c1d);
    // 가까운 다리
    const ls = frame === 'walk0' ? 2 : (frame === 'walk2' ? -2 : 0);
    rect(L, cx + 1 + ls, base - 13 + bob, 7, 10, c1); rect(L, cx, base - 3, 9, 4, c1d);
    rect(L, cx + 1 + ls, base - 13 + bob, 1, 10, c1l); rect(L, cx + 5 + ls, base - 9 + bob, 2, 2, c3);
    dot(L, cx + 6 + ls, base - 13 + bob, c1l); dot(L, cx + 7 + ls, base - 10 + bob, c1d);
    // 몸통 (각진 철제 박스)
    rect(L, cx - 8, base - 34 + bob, 18, 20, c1);
    rect(L, cx - 8, base - 34 + bob, 18, 2, c1l);
    rect(L, cx - 8, base - 17 + bob, 18, 3, c1d);
    rect(L, cx - 8, base - 32 + bob, 1, 15, c1l);
    rect(L, cx + 9, base - 32 + bob, 1, 15, c1dd);
    rect(L, cx - 7, base - 15 + bob, 16, 1, c1dd);
    // 가슴 코어 (발광 램프)
    rect(L, cx, base - 29 + bob, 5, 5, c1dd); rect(L, cx + 1, base - 28 + bob, 3, 3, glow); dot(L, cx + 1, base - 28 + bob, '#ffffff');
    // 리벳
    rect(L, cx - 6, base - 31 + bob, 1, 1, c3); rect(L, cx + 7, base - 31 + bob, 1, 1, c3);
    rect(L, cx - 6, base - 20 + bob, 1, 1, c3); rect(L, cx + 7, base - 20 + bob, 1, 1, c3);
    line(L, cx - 5, base - 23 + bob, cx - 2, base - 23 + bob, c1d, 1); line(L, cx + 3, base - 23 + bob, cx + 6, base - 23 + bob, c1d, 1);
    // 어깨 박스
    rect(L, cx - 14, base - 36 + bob, 7, 6, a.shoulder || c1d); rect(L, cx - 14, base - 36 + bob, 7, 1, lt(a.shoulder || c1d, 0.4));
    rect(L, cx + 8, base - 35 + bob, 8, 6, a.shoulder || c1d); rect(L, cx + 8, base - 35 + bob, 8, 1, lt(a.shoulder || c1d, 0.45));
    dot(L, cx + 14, base - 32 + bob, c3); dot(L, cx + 9, base - 30 + bob, c1dd);
    // 머리 (각진 박스 + 원형 단안 렌즈)
    const hx0 = cx - 7, hy0 = base - 50 + bob;
    rect(L, hx0, hy0, 16, 13, a.robotHead || c1);
    rect(L, hx0 + 1, hy0, 13, 1, lt(a.robotHead || c1, 0.42));
    rect(L, hx0, hy0 + 10, 16, 3, c1d);
    rect(L, hx0 + 1, hy0 + 3, 11, 5, c1dd);                 // 안면 플레이트
    // 원형 단안 렌즈
    ellRing(L, hx0 + 9, hy0 + 5.5, 4.2, 4.2, 0.42, c1l);
    ell(L, hx0 + 9, hy0 + 5.5, 3.0, 3.0, glow);
    ell(L, hx0 + 8.6, hy0 + 5.0, 1.6, 1.6, lt(glow, 0.45));
    dot(L, hx0 + 7, hy0 + 4, '#ffffff'); dot(L, hx0 + 10, hy0 + 7, dk(glow, 0.4));
    if (frame === 'atk' || frame === 'cast1' || frame === 'aim' || frame === 'recoil') {
      dot(L, hx0 + 13, hy0 + 5, lt(glow, 0.45)); dot(L, hx0 + 5, hy0 + 5, lt(glow, 0.3)); dot(L, hx0 + 14, hy0 + 6, glow);
    }
    // 스피커 그릴 입
    for (let i = 0; i < 4; i++) dot(L, hx0 + 5 + i * 2, hy0 + 9, c1dd);
    // 옆 볼트 + 안테나
    dot(L, hx0 - 1, hy0 + 5, c3); dot(L, hx0 + 16, hy0 + 5, c3);
    rect(L, hx0 + 12, hy0 - 4, 1, 4, c1d); ell(L, hx0 + 12.5, hy0 - 5, 2.0, 1.8, c3); dot(L, hx0 + 12, hy0 - 6, c3l); dot(L, hx0 + 11, hy0 - 5, '#ffffff');
    // 앞팔 + 망치
    let ax, ay, ang;
    if (frame === 'atk') { ax = cx + 14; ay = base - 30 + bob; ang = 0.55; }
    else if (frame === 'atkw') { ax = cx + 4; ay = base - 46 + bob; ang = -2.0; }
    else if (frame === 'atkr') { ax = cx + 13; ay = base - 28 + bob; ang = 0.1; }
    else if (frame === 'cast0') { ax = cx + 12; ay = base - 42 + bob; ang = -1.4; }
    else if (frame === 'cast1') { ax = cx + 15; ay = base - 37 + bob; ang = -0.3; }
    else if (frame === 'walk0') { ax = cx + 13; ay = base - 28 + bob; ang = -0.5; }
    else if (frame === 'walk2') { ax = cx + 11; ay = base - 27 + bob; ang = -1.0; }
    else if (frame === 'win0' || frame === 'win1') { ax = cx + 11; ay = base - 45 + bob; ang = -1.25; }
    else if (frame === 'hurt') { ax = cx + 8; ay = base - 27 + bob; ang = -0.3; }
    else { ax = cx + 13; ay = base - 28 + bob; ang = -0.8; }
    line(L, cx + 12, base - 33 + bob, ax, ay, c1dd, 6);
    line(L, cx + 12, base - 33 + bob, ax, ay - 1, c1, 4);
    line(L, cx + 12, base - 34 + bob, ax, ay - 2, c1l, 1);
    ell(L, ax, ay, 3.2, 3.2, c1dd); ell(L, ax, ay, 2.4, 2.4, c1); dot(L, ax - 1, ay - 1, c1l);
    drawWeaponAt(L, 'hammer', 'hammer', ax, ay, ang, a, P);
    if (frame === 'atk' || frame === 'cast1') drawSlashArc(L, cx + 1, base - 34 + bob, 20, -1.3, 0.9, a.wcol2 || c3, P.wcol || '#ffffff');
    // 스팀 퍼프
    if (frame === 'atk' || frame === 'walk1' || frame === 'walk3' || frame === 'cast1') {
      dot(L, cx - 16, base - 8 + bob, 'rgba(220,230,240,0.78)'); dot(L, cx - 18, base - 11 + bob, 'rgba(220,230,240,0.5)');
      dot(L, cx - 19, base - 6 + bob, 'rgba(220,230,240,0.4)');
    }
  }

  /* ══════════ 호박 요정 (몸통 없이 떠다니는 잭오랜턴 정령) ══════════ */
  function drawPumpkin(L, a, frame) {
    const P = palette(a);
    const pkc = a.pumpkin || '#ff9a2a';
    const pkL = lt(pkc, 0.42), pkLL = lt(pkc, 0.65), pkD = dk(pkc, 0.32), pkDD = dk(pkc, 0.52);
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const bob = (frame === 'idle1' || frame === 'cast0' || frame === 'win1') ? -2 : ((frame === 'walk1' || frame === 'walk3' ? -3 : 0));
    const cx = AX + 1 + dx, cy = FEET - 24 + bob;
    // 뒤쪽 작은 요정 날개 (왼쪽)
    ell(L, cx - 13, cy - 2, 3.0, 6.0, lt('#ffe27a', 0.3));
    ell(L, cx - 12, cy + 5, 2.4, 4.2, lt('#ffe27a', 0.15));
    ell(L, cx - 14, cy - 1, 1.4, 3.2, '#fff7c0');
    dot(L, cx - 13, cy - 5, '#fff7c0'); dot(L, cx - 12, cy + 7, '#ffd35a'); dot(L, cx - 16, cy + 3, '#ffd35a');
    // 호박 몸통
    ell(L, cx, cy, 11.2, 10.0, pkD);
    ell(L, cx - 0.4, cy - 0.4, 10.4, 9.2, pkc);
    // 골 ridges
    for (let i = -1; i <= 1; i++) {
      const rx = cx + i * 5.5;
      for (let y = cy - 7; y <= cy + 7; y++) {
        const dy = (y + 0.5 - cy) / 9.2;
        if (dy * dy > 1) continue;
        dot(L, rx + Math.round(2.0 * Math.sin(dy * 2.6)), y, i < 0 ? pkD : pkL);
      }
    }
    // 하이라이트 · 그늘
    ell(L, cx - 4, cy - 5, 4.2, 2.6, pkL);
    dot(L, cx - 6, cy - 6, pkLL); dot(L, cx - 3, cy - 7, pkLL); dot(L, cx - 1, cy - 6, pkLL);
    crescent(L, cx, cy, 10.6, 9.4, 1.6, -1.6, pkD);
    ell(L, cx - 0.3, cy - 0.3, 9.6, 8.4, pkc);
    ell(L, cx - 4, cy - 5, 4.0, 2.4, pkL);
    dot(L, cx - 6, cy - 6, pkLL); dot(L, cx - 3, cy - 7, pkLL);
    // 줄기
    line(L, cx - 1, cy - 9, cx + 2, cy - 14, '#4a7a2a', 3);
    line(L, cx - 2, cy - 10, cx + 1, cy - 14, '#7ab04a', 1); dot(L, cx + 3, cy - 15, '#8ac85a');
    // 잎사귀
    poly(L, [[cx - 2, cy - 12], [cx - 8, cy - 14], [cx - 5, cy - 10]], '#4a8a2a');
    // 잭오랜턴 얼굴 (발광)
    const fl = frame === 'atk' || frame === 'cast1' ? '#fff7c0' : '#ffe27a';
    const fx0 = cx + 1, ey0 = cy - 2;
    // 눈 (삼각)
    poly(L, [[fx0 - 1, ey0 + 3], [fx0 + 1, ey0 - 1], [fx0 + 3, ey0 + 3]], fl);
    poly(L, [[fx0 + 5, ey0 + 3], [fx0 + 7, ey0 - 1], [fx0 + 9, ey0 + 3]], fl);
    dot(L, fx0 + 1, ey0 + 2, '#ffffff'); dot(L, fx0 + 7, ey0 + 2, '#ffffff');
    // 입 (지그재그 웃음)
    const my = ey0 + 6;
    const open = frame === 'atk' || frame === 'cast1' || frame === 'atkw';
    if (open) { rect(L, fx0, my - 1, 10, 4, fl); dot(L, fx0 + 2, my - 1, pkc); dot(L, fx0 + 5, my - 1, pkc); dot(L, fx0 + 8, my - 1, pkc); dot(L, fx0 + 3, my + 2, pkc); dot(L, fx0 + 6, my + 2, pkc); }
    else { rect(L, fx0, my, 10, 1, fl); dot(L, fx0 + 1, my - 1, fl); dot(L, fx0 + 4, my - 1, fl); dot(L, fx0 + 7, my - 1, fl); dot(L, fx0 + 3, my + 1, fl); dot(L, fx0 + 6, my + 1, fl); dot(L, fx0 + 9, my + 1, fl); }
    // 공격 불꽃
    if (frame === 'atk' || frame === 'cast1') {
      dot(L, cx + 15, cy + 1, '#ffe27a'); dot(L, cx + 17, cy - 2, '#ff9a2a'); dot(L, cx + 18, cy + 3, '#fff7c0');
      dot(L, cx + 16, cy + 6, '#ffd35a'); dot(L, cx + 20, cy, '#ff7a2a');
    }
    if (frame === 'win1') { dot(L, cx + 13, cy - 12, '#fff7c0'); dot(L, cx - 12, cy - 12, '#ffe27a'); dot(L, cx + 16, cy - 6, '#ffd35a'); }
  }

  /* ══════════ 아기 용 (작은 4족 + 날개 드래곤) ══════════ */
  function drawDragonlet(L, a, frame) {
    const P = palette(a);
    const c1 = a.c1 || '#a8f0c8', c1l = P.c1l, c1d = P.c1d, c1dd = P.c1dd, belly = a.belly || '#e8fff0';
    const dx = frame === 'atk' ? 2 : (frame === 'atkw' ? -1 : (frame === 'atkr' ? 1 : 0));
    const bob = (frame === 'idle1' || frame === 'walk1' || frame === 'walk3' || frame === 'cast0' || frame === 'win1') ? -1 : 0;
    const cx = AX + 1 + dx, base = FEET;
    const skin = P.skin, skinD = P.skinD, skinL = P.skinL;
    // 꼬리
    const sway = (frame === 'walk0' || frame === 'atk') ? 2 : ((frame === 'walk2' || frame === 'atkw') ? -2 : 0);
    line(L, cx - 10, base - 14, cx - 17, base - 16 + sway, c1d, 4);
    line(L, cx - 17, base - 16 + sway, cx - 20, base - 22 + sway, c1, 3);
    dot(L, cx - 21, base - 24 + sway, P.c3l); dot(L, cx - 19, base - 14 + sway, c1l);
    poly(L, [[cx - 20, base - 22 + sway], [cx - 24, base - 27 + sway], [cx - 18, base - 25 + sway]], P.c3);
    // 날개 (뒤)
    const wl = (frame === 'walk0' || frame === 'walk2' || frame === 'cast0' || frame === 'cast1' || frame === 'win1') ? -3 : ((frame === 'atkw' || frame === 'hurt') ? 2 : 0);
    poly(L, [[cx - 4, base - 30], [cx - 10, base - 40 + wl], [cx - 17, base - 42 + wl], [cx - 14, base - 35 + wl], [cx - 18, base - 31 + wl], [cx - 12, base - 30 + wl], [cx - 12, base - 25], [cx - 5, base - 26]], c1d);
    poly(L, [[cx - 5, base - 30], [cx - 10, base - 38 + wl], [cx - 15, base - 39 + wl], [cx - 12, base - 34 + wl], [cx - 14, base - 31 + wl], [cx - 9, base - 30]], c1);
    line(L, cx - 6, base - 31, cx - 14, base - 39 + wl, c1l, 1); dot(L, cx - 16, base - 41 + wl, P.c3l);
    // 먼쪽 다리
    rect(L, cx - 8, base - 9, 5, 7, c1dd); rect(L, cx - 9, base - 2, 7, 3, dk(c1, 0.55));
    // 몸통
    ell(L, cx, base - 17 + bob, 13.0, 10.6, c1d);
    ell(L, cx - 0.3, base - 17.3 + bob, 12.4, 10.0, c1);
    crescent(L, cx, base - 17 + bob, 12.4, 10.0, 1.8, -1.6, c1d);
    ell(L, cx - 0.2, base - 17.4 + bob, 11.8, 9.4, c1);
    ell(L, cx + 2, base - 14 + bob, 7.6, 6.4, belly);
    crescent(L, cx + 2, base - 14 + bob, 7.6, 6.4, 1.2, -1.2, dk(belly, 0.16));
    // 등 가시
    dot(L, cx - 8, base - 27 + bob, P.c3); dot(L, cx - 6, base - 28 + bob, P.c3l); dot(L, cx - 10, base - 25 + bob, P.c3d);
    dot(L, cx - 3, base - 28 + bob, P.c3); dot(L, cx, base - 27 + bob, P.c3l);
    // 가까운 다리 (걷기)
    const ls = frame === 'walk0' ? 2 : (frame === 'walk2' ? -2 : 0), lf = -ls;
    rect(L, cx + 4 + lf, base - 10, 6, 8, c1dd); rect(L, cx + 3 + lf, base - 2, 8, 3, dk(c1, 0.5)); dot(L, cx + 9 + lf, base - 2, c1l);
    rect(L, cx - 2 + ls, base - 11, 6, 9, c1); rect(L, cx - 3 + ls, base - 2, 8, 3, c1d); dot(L, cx + 4 + ls, base - 3, c1l); dot(L, cx + 1 + ls, base - 8, c1l);
    // 목 · 머리
    ell(L, cx + 8, base - 27 + bob, 6.4, 7.2, c1);
    ell(L, cx + 13, base - 30 + bob, 8.6, 7.6, c1);
    crescent(L, cx + 13, base - 30 + bob, 8.6, 7.6, 1.6, -1.4, c1d);
    ell(L, cx + 13.2, base - 30.2 + bob, 8.0, 7.0, c1);
    // 주둥이
    ell(L, cx + 18, base - 27 + bob, 6.0, 4.2, c1);
    ell(L, cx + 18, base - 28 + bob, 5.0, 3.0, c1l);
    dot(L, cx + 22, base - 28 + bob, dk(c1, 0.5));
    line(L, cx + 14, base - 24 + bob, cx + 22, base - 25 + bob, dk(c1, 0.45), 1);
    dot(L, cx + 16, base - 24 + bob, '#fff6e0'); dot(L, cx + 19, base - 24 + bob, '#fff6e0');
    // 눈 (발광 큰 눈)
    const gl = a.glow || a.eye || '#ffd35a';
    const ex = cx + 14, ey = base - 33 + bob;
    if (frame === 'hurt' || frame === 'win0' || frame === 'win1') {
      dot(L, ex, ey + 1, dk(gl, 0.4)); dot(L, ex + 1, ey, dk(gl, 0.4)); dot(L, ex + 2, ey + 1, dk(gl, 0.4));
    } else {
      eyePix(L, ex, ey, '#ffffff'); eyePix(L, ex + 1, ey, lt(gl, 0.42));
      eyePix(L, ex, ey + 1, gl); eyePix(L, ex + 1, ey + 1, gl);
      eyePix(L, ex, ey + 2, dk(gl, 0.45)); eyePix(L, ex + 1, ey + 2, dk(gl, 0.52));
      eyePix(L, cx + 7, ey + 1, gl); eyePix(L, cx + 8, ey + 1, dk(gl, 0.3));
    }
    // 볼터치 · 뿔
    if (a.blush) { dot(L, cx + 11, base - 27 + bob, mixc(c1, '#ff7a9a', 0.5)); dot(L, cx + 12, base - 27 + bob, mixc(c1, '#ff7a9a', 0.4)); }
    const hc = a.horns || '#d0ffe0', hl = lt(hc, 0.4);
    line(L, cx + 9, base - 36 + bob, cx + 5, base - 42 + bob, hc, 3); dot(L, cx + 4, base - 44 + bob, hl);
    line(L, cx + 14, base - 37 + bob, cx + 13, base - 43 + bob, hc, 3); dot(L, cx + 13, base - 45 + bob, hl);
    // 날개 (앞쪽 작은 겹)
    if (frame === 'cast1' || frame === 'atk') { dot(L, cx + 24, base - 30, '#ffe27a'); dot(L, cx + 26, base - 26, '#fff7c0'); dot(L, cx + 25, base - 22, P.c3l); }
    if (frame === 'win1') { dot(L, cx + 22, base - 44, '#fff7c0'); dot(L, cx + 26, base - 38, '#ffe27a'); }
  }

  /* ══════════ 슬라임 (일반 / 킹) ══════════ */
  function blobFill(L, cx, base, rx, ry, col, colD, colL) {
    ell(L, cx, base - ry, rx + 0.6, ry + 0.6, colD);
    ell(L, cx, base - ry, rx, ry, col);
    // 아래쪽 초승달 딥셰도우
    crescent(L, cx, base - ry, rx, ry, 1.8, -2.2, colD);
    ell(L, cx, base - ry, rx - 0.5, ry - 0.5, col);
    // 윗쪽 하이라이트
    ell(L, cx - rx * 0.32, base - ry * 1.42, rx * 0.34, ry * 0.26, colL);
    dot(L, cx - rx * 0.52, base - ry * 1.55, '#ffffff'); dot(L, cx - rx * 0.30, base - ry * 1.66, lt(colL, 0.5));
    dot(L, cx + rx * 0.42, base - ry * 0.42, colL); dot(L, cx + rx * 0.26, base - ry * 1.52, lt(colL, 0.3));
  }
  function drawSlime(L, a, frame, king) {
    const P = palette(a);
    const H = king ? 54 : 30;
    const c1 = a.c1 || '#63c94e', c1l = lt(c1, 0.42), c1ll = lt(c1, 0.7), c1d = dk(c1, 0.28), c1dd = dk(c1, 0.5);
    let sq = 0, hop = 0, dx = 0;
    if (frame === 'idle1') sq = 1;
    if (frame === 'walk0') { sq = -1; hop = king ? 3 : 2; dx = 1; }
    if (frame === 'walk1') { sq = 0; hop = king ? 4 : 3; }
    if (frame === 'walk2') { sq = -1; hop = king ? 2 : 1; dx = -1; }
    if (frame === 'walk3') sq = 1;
    if (frame === 'atkw') { sq = 1; dx = -2; }
    if (frame === 'atk' || frame === 'cast1') { sq = -2; dx = 3; hop = king ? 2 : 1; }
    if (frame === 'atkr') { sq = 1; dx = 1; }
    if (frame === 'aim') { sq = 1; dx = -1; }
    if (frame === 'recoil' || frame === 'hurt') { sq = 2; dx = -3; }
    if (frame === 'win0') { sq = -1; hop = king ? 4 : 3; }
    if (frame === 'win1') { sq = 0; hop = king ? 8 : 6; }
    if (frame === 'cast0') { sq = 1; hop = 1; }
    if (frame === 'stun0' || frame === 'stun1') { sq = 1; dx = frame === 'stun1' ? 1 : -1; }
    const cx = AX + 1 + dx;
    const rx = Math.round(H * 0.44) + sq, ry = Math.round(H * 0.36) - sq + (frame === 'cast1' ? 2 : 0);
    const base = FEET - hop;
    blobFill(L, cx, base, rx, ry, c1, c1d, c1l);
    // 젤리 내부 반사광
    ell(L, cx + rx * 0.2, base - ry * 0.55, rx * 0.5, ry * 0.36, lt(c1, 0.2));
    ell(L, cx + rx * 0.15, base - ry * 0.42, rx * 0.42, ry * 0.28, c1);
    dot(L, cx - rx * 0.55, base - ry * 0.9, c1ll); dot(L, cx - rx * 0.4, base - ry * 1.1, '#ffffff');
    // 얼굴
    const ey = base - ry * 1.22, ex = cx + rx * 0.14, fx = cx - rx * 0.44;
    const ecol = frame === 'win0' || frame === 'win1' ? '#1c2a14' : '#1a1a24';
    const ew = king ? 4 : 3, eh = king ? 4 : 3;
    if (frame === 'hurt') {
      dot(L, ex, ey + 1, ecol); dot(L, ex + 1, ey, ecol); dot(L, ex + 2, ey + 1, ecol);
      dot(L, fx, ey, ecol); dot(L, fx + 1, ey + 1, ecol);
      ell(L, cx + rx * 0.2, ey + (king ? 6 : 4), king ? 4 : 2.6, king ? 2.6 : 1.8, '#3a1a2a');
    } else if (frame === 'win0' || frame === 'win1') {
      // 웃는 ^ ^ 눈
      dot(L, ex - 1, ey + 1, ecol); dot(L, ex, ey, ecol); dot(L, ex + 1, ey + 1, ecol); dot(L, ex + 2, ey + 1, ecol);
      dot(L, fx, ey + 1, ecol); dot(L, fx + 1, ey, ecol);
      ell(L, cx + rx * 0.16, ey + (king ? 6 : 4), king ? 3.6 : 2.4, king ? 2.2 : 1.6, '#3a1a2a');
    } else if (frame === 'atk' || frame === 'cast1') {
      // 공격: 큰 입 벌림
      dot(L, ex, ey, ecol); dot(L, ex + 1, ey, ecol); dot(L, ex, ey + 1, ecol); dot(L, ex + 1, ey + 1, ecol);
      dot(L, ex, ey + 2, '#ffffff'); dot(L, ex + 1, ey + 2, '#ffffff');
      dot(L, fx, ey, ecol); dot(L, fx, ey + 1, ecol);
      ell(L, cx + rx * 0.18, ey + (king ? 7 : 5), king ? 5 : 3.4, king ? 3.4 : 2.4, '#3a1a2a');
      dot(L, cx + rx * 0.12, ey + (king ? 5 : 3.5), '#ff8a9a'); dot(L, cx + rx * 0.3, ey + (king ? 8 : 6), '#ff8a9a');
    } else if (frame === 'atkw' || frame === 'cast0' || frame === 'recoil' || frame === 'aim') {
      dot(L, ex, ey + 1, ecol); dot(L, ex + 1, ey + 1, ecol); dot(L, ex, ey, '#ffffff');
      dot(L, fx, ey + 1, ecol); dot(L, fx, ey, '#ffffff');
      dot(L, cx + rx * 0.16, ey + (king ? 6 : 4), '#3a1a2a'); dot(L, cx + rx * 0.16 + 1, ey + (king ? 6 : 4), '#3a1a2a');
    } else {
      // 평온한 반짝이 눈
      rect(L, ex, ey, ew - 1, eh, ecol); dot(L, ex, ey, '#ffffff'); dot(L, ex + 1, ey + 1, c1ll);
      rect(L, fx, ey, ew - 2, eh, ecol); dot(L, fx, ey, '#ffffff');
      dot(L, cx + rx * 0.14, ey + (king ? 6 : 4), '#2a2a1a'); dot(L, cx + rx * 0.14 + 1, ey + (king ? 6 : 4), '#2a2a1a');
      if (king) { dot(L, cx + rx * 0.14 - 1, ey + 5, '#2a2a1a'); dot(L, cx + rx * 0.14 + 2, ey + 5, '#2a2a1a'); }
    }
    // 볼터치
    if (king) {
      const bc = mixc(c1, '#ff7a8a', 0.5);
      rect(L, cx - rx * 0.58, ey + 2, 3, 2, bc); rect(L, cx + rx * 0.5, ey + 2, 3, 2, bc);
      // 왕관
      const cc = a.crown || '#ffd35a', ccL = lt(cc, 0.5), ccD = dk(cc, 0.3);
      const cy0 = base - ry * 2 - 1;
      rect(L, cx - 9, cy0, 18, 4, cc); rect(L, cx - 9, cy0 + 3, 18, 1, ccD);
      for (const [ox, hh] of [[-9, 5], [-3, 7], [3, 7], [8, 5]]) {
        poly(L, [[cx + ox - 2, cy0], [cx + ox, cy0 - hh], [cx + ox + 2, cy0]], cc);
        dot(L, cx + ox, cy0 - hh, ccL);
      }
      rect(L, cx - 6, cy0, 2, 2, '#ff4a5a'); rect(L, cx, cy0, 2, 2, '#5ad0ff'); rect(L, cx + 5, cy0, 2, 2, '#8fdc6a');
      dot(L, cx - 5, cy0, '#ffffff'); dot(L, cx + 1, cy0, '#ffffff');
    } else if (a.crown) {
      const cc = a.crown, cy0 = base - ry * 2;
      rect(L, cx - 4, cy0, 8, 2, cc); dot(L, cx - 2, cy0 - 1, cc); dot(L, cx + 1, cy0 - 1, cc);
    }
    if (frame === 'win1') { dot(L, cx - rx - 6, base - ry * 2 - 4, '#ffe27a'); dot(L, cx + rx + 4, base - ry * 2 - 2, '#fff7c0'); dot(L, cx + rx + 7, base - ry, '#ffd35a'); }
    if (frame === 'cast1') { dot(L, cx + rx + 4, base - ry * 1.6, c1ll); dot(L, cx + rx + 6, base - ry * 1.9, '#ffffff'); dot(L, cx - rx - 5, base - ry * 1.7, c1l); }
  }

  /* ══════════ 늑대 (4족, 3/4 측면 오른쪽 · 대각선 trot) ══════════ */
  function drawWolf(L, a, frame) {
    const fur = a.hair || '#5a5f78', furL = lt(fur, 0.28), furLL = lt(fur, 0.5), furD = dk(fur, 0.28), furDD = dk(fur, 0.48);
    const belly = lt(fur, 0.52), pawC = dk(fur, 0.55);
    const lunge = frame === 'atk' ? 5 : (frame === 'atkw' ? -3 : (frame === 'atkr' ? 2 : 0));
    const bob = (frame === 'idle1' || frame === 'walk1' || frame === 'walk3' || frame === 'win1') ? -1 : 0;
    const cx = AX - 1 + lunge, base = FEET;
    const hurt = frame === 'hurt';
    // 꼬리 (풍성하게 3덩이)
    const sway = frame === 'walk0' ? 2 : (frame === 'walk2' ? -2 : (frame === 'win1' ? 3 : (frame === 'atkw' ? -2 : 0)));
    ell(L, cx - 15, base - 25, 5.2, 4.2, furD);
    ell(L, cx - 19, base - 30 + sway, 4.4, 4.0, fur);
    ell(L, cx - 22, base - 35 + sway, 3.4, 3.4, fur);
    ell(L, cx - 24, base - 38 + sway, 2.2, 2.2, furLL);
    dot(L, cx - 25, base - 40 + sway, '#ffffff'); dot(L, cx - 21, base - 33 + sway, furL); dot(L, cx - 18, base - 28 + sway, furLL);
    // 다리 스윙 (대각선 쌍)
    let sA = 0, sB = 0, lA = 0, lB = 0;
    if (frame === 'walk0') { sA = 3; sB = -3; }
    else if (frame === 'walk1') { sA = 0; sB = 2; lB = 2; }
    else if (frame === 'walk2') { sA = -3; sB = 3; }
    else if (frame === 'walk3') { sA = -2; sB = 0; lA = 2; }
    else if (frame === 'atk' || frame === 'atkr') { sA = 3; sB = -3; }
    else if (frame === 'atkw') { sA = -2; sB = 2; }
    else if (frame === 'hurt') { sA = -2; sB = 2; }
    const leg = (x, swing, lift, isFar, isFront) => {
      const topY = base - 16, bot = base - lift;
      const col = isFar ? furDD : furD, hi = isFar ? furD : furL, dkc = isFar ? dk(fur, 0.58) : furDD;
      for (let y = topY; y <= bot; y++) {
        const t = (y - topY) / Math.max(1, base - topY);
        const xc = Math.round(x + swing * t);
        const w = isFront ? 6 : 7, ww = t > 0.5 ? w - 1 : w;
        const x0 = xc - Math.floor(ww / 2);
        for (let i = 0; i < ww; i++) {
          let c = col;
          if (i === 0) c = hi; else if (i === ww - 1) c = dkc;
          if (y >= bot - 2) { c = (i === ww - 1) ? dk(pawC, 0.25) : pawC; if (y === bot - 2) c = isFar ? col : furD; }
          if (y === bot) c = dk(pawC, 0.3);
          dot(L, x0 + i, y, c);
        }
      }
      // 발가락 (앞으로)
      const px0 = Math.round(x + swing) + Math.ceil((isFront ? 6 : 7) / 2) - 1;
      rect(L, px0, bot - 1, 2, 2, isFar ? dk(pawC, 0.25) : pawC);
      dot(L, px0 + 1, bot - 1, isFar ? pawC : lt(pawC, 0.25));
      // 허벅지 털
      ell(L, x - (isFront ? 1 : 2), topY + 2, isFront ? 4.4 : 5.2, 5.2, col);
      ell(L, x - (isFront ? 2 : 2), topY + 1, isFront ? 2.6 : 3.4, 2.8, hi);
    };
    // 먼쪽 다리 (뒤 → 앞) — 대각선 쌍: 먼-앞 = B, 먼-뒤 = A
    leg(cx - 9, sA, lA, true, false);
    leg(cx + 5, sB, lB, true, true);
    // 몸통
    ell(L, cx - 2, base - 22 + bob, 15.0, 9.4, furD);
    ell(L, cx - 2.4, base - 22.4 + bob, 14.4, 8.8, fur);
    crescent(L, cx - 2, base - 22 + bob, 14.4, 8.8, 1.8, -2.2, furD);
    ell(L, cx - 2.2, base - 22.6 + bob, 13.8, 8.2, fur);
    // 등 하이라이트 · 배
    ell(L, cx - 5, base - 28 + bob, 8.0, 2.4, furL);
    ell(L, cx - 1, base - 17 + bob, 9.6, 3.2, belly);
    crescent(L, cx - 1, base - 17 + bob, 9.6, 3.2, 1.0, -1.3, dk(belly, 0.2));
    // 등털 갈기 (목까지)
    for (let i = 0; i < 7; i++) {
      const gx = cx - 12 + i * 4, gy = base - 31 - (i > 3 ? (i - 3) * 0.8 : 0) + bob;
      dot(L, gx, gy, i % 2 ? furLL : furL); dot(L, gx + 1, gy + 1, furL); dot(L, gx - 1, gy + 2, furD);
      if (i % 2) dot(L, gx + 2, gy + 2, furD);
    }
    // 가까운 다리 — 대각선 쌍: 가까운-뒤 = B, 가까운-앞 = A
    leg(cx - 5, sB, lB, false, false);
    leg(cx + 9, sA, lA, false, true);
    // 가슴 털
    ell(L, cx + 9, base - 22 + bob, 6.4, 7.8, fur);
    ell(L, cx + 10, base - 21 + bob, 4.8, 5.8, furL);
    dot(L, cx + 7, base - 26 + bob, furLL); dot(L, cx + 11, base - 18 + bob, furLL);
    // 목 · 머리
    const hx = cx + 12 + (hurt ? -2 : 0), hy = base - 31 + bob + (frame === 'atkw' ? 2 : (frame === 'win1' ? -3 : 0));
    rect(L, hx - 4, hy + 3, 9, 7, fur);
    rect(L, hx - 4, hy + 3, 2, 6, furL);
    // 귀 (뒤쪽 → 앞쪽)
    poly(L, [[hx - 5, hy - 1], [hx - 4, hy - 11], [hx + 1, hy - 3]], furD);
    dot(L, hx - 3, hy - 5, '#ff9a9a'); dot(L, hx - 3, hy - 6, '#ffb0b0'); dot(L, hx - 4, hy - 11, furLL);
    poly(L, [[hx + 1, hy - 2], [hx + 4, hy - 12], [hx + 7, hy - 2]], fur);
    dot(L, hx + 4, hy - 6, '#ff9a9a'); dot(L, hx + 4, hy - 7, '#ffb0b0'); dot(L, hx + 4, hy - 12, furLL); dot(L, hx + 3, hy - 5, furD);
    // 머리 덩어리
    ell(L, hx, hy, 8.6, 7.6, furD);
    ell(L, hx - 0.2, hy - 0.3, 8.1, 7.1, fur);
    ell(L, hx - 2, hy - 3, 4.8, 2.8, furL);
    dot(L, hx - 3, hy - 4, furLL); dot(L, hx - 1, hy - 5, furLL);
    // 주둥이
    poly(L, [[hx + 2, hy - 1], [hx + 12, hy + 2], [hx + 11, hy + 5], [hx + 1, hy + 5]], fur);
    ell(L, hx + 8.5, hy + 3, 4.8, 3.4, fur);
    ell(L, hx + 8.6, hy + 2.2, 3.8, 1.8, furL);
    dot(L, hx + 12, hy + 2, '#1a1420'); dot(L, hx + 12, hy + 3, '#1a1420'); dot(L, hx + 11, hy + 1, furLL);
    // 입 · 이빨
    const jaw = frame === 'atk' || frame === 'atkw' || frame === 'cast1' || frame === 'cast0' || frame === 'win1';
    line(L, hx + 3, hy + 5, hx + 11, hy + 5, dk(fur, 0.55), 1);
    if (jaw) {
      ell(L, hx + 7, hy + 8, 4.6, 2.4, '#3a1626');
      ell(L, hx + 8, hy + 9, 3.0, 1.4, '#c04a5a');
      dot(L, hx + 5, hy + 5, '#ffffff'); dot(L, hx + 8, hy + 5, '#ffffff'); dot(L, hx + 6, hy + 8, '#ffffff'); dot(L, hx + 9, hy + 8, '#ffffff');
    } else {
      dot(L, hx + 5, hy + 6, '#ffffff'); dot(L, hx + 8, hy + 6, '#f0e8d8'); dot(L, hx + 6, hy + 6, dk(fur, 0.5));
    }
    // 눈 (발광)
    const gl = a.glow || '#ff5a4a';
    if (hurt || frame === 'atkw') {
      dot(L, hx + 2, hy - 2, gl); dot(L, hx + 3, hy - 3, gl); dot(L, hx + 4, hy - 2, gl);
    } else {
      rect(L, hx + 2, hy - 3, 4, 2, dk(gl, 0.3)); dot(L, hx + 2, hy - 3, '#ffffff'); dot(L, hx + 3, hy - 2, gl); dot(L, hx + 4, hy - 2, lt(gl, 0.25)); dot(L, hx + 5, hy - 2, dk(gl, 0.2));
      dot(L, hx - 3, hy - 3, gl); dot(L, hx - 2, hy - 2, dk(gl, 0.3));
    }
    line(L, hx + 1, hy - 4, hx + 5, hy - 3, furDD, 1);
    if (frame === 'atk') {
      dot(L, hx + 14, hy + 1, '#ffffff'); dot(L, hx + 15, hy + 4, '#ffe27a'); dot(L, hx + 13, hy + 7, '#ffd35a'); dot(L, hx + 16, hy + 2, '#ff9a5a');
    }
    if (frame === 'win1') { dot(L, cx - 26, base - 43, '#ffe27a'); dot(L, cx + 21, base - 37, '#fff7c0'); }
    if (frame === 'hurt') { dot(L, hx - 7, hy + 6, '#ff6a5a'); dot(L, hx - 9, hy + 3, '#ffb0a0'); }
  }

  /* ══════════ 박쥐 (날개짓, 공중 부양) ══════════ */
  function drawBat(L, a, frame) {
    const fur = a.hair || '#6a4aa8', furL = lt(fur, 0.34), furLL = lt(fur, 0.56), furD = dk(fur, 0.32), furDD = dk(fur, 0.5);
    const wing = a.c1 || '#4a346e', wingL = lt(wing, 0.34), wingLL = lt(wing, 0.56), wingD = dk(wing, 0.38), wingDD = dk(wing, 0.56);
    const gl = a.glow || '#ff5a5a';
    const hover = (frame === 'idle1' || frame === 'walk1' || frame === 'walk3' || frame === 'cast1') ? -3 : 0;
    const lunge = frame === 'atk' ? 4 : (frame === 'atkw' ? -2 : 0);
    const cx = AX + 7 + lunge, cy = FEET - 17 + hover;
    const up = (frame === 'idle1' || frame === 'walk1' || frame === 'atkw' || frame === 'cast0' || frame === 'win1');
    const dn = (frame === 'idle0' || frame === 'walk0' || frame === 'atk' || frame === 'recoil' || frame === 'hurt');
    const d = up ? -11 : (dn ? 9 : 0);
    // 날개 (뒤쪽 겹 → 앞쪽 겹)
    const wingAt = (rx, ry, dd, cMain, cEdge, cRib, cHi) => {
      const tipX = rx - 22, tipY = ry - 7 + dd;
      const f2X = rx - 19, f2Y = ry + 2 + Math.round(dd * 0.55);
      const f3X = rx - 11, f3Y = ry + 8 + Math.round(dd * 0.3);
      poly(L, [[rx + 2, ry - 2], [rx - 6, ry - 8 + (dd >> 1)], [tipX, tipY], [tipX + 5, tipY + 5], [f2X, f2Y], [f2X + 5, f2Y + 2], [f3X, f3Y], [f3X + 5, f3Y - 1], [rx - 2, ry + 8]], cEdge);
      poly(L, [[rx + 1, ry - 2], [rx - 6, ry - 7 + (dd >> 1)], [tipX + 2, tipY + 1], [tipX + 6, tipY + 5], [f2X + 1, f2Y - 1], [f2X + 5, f2Y + 1], [f3X + 1, f3Y - 1], [f3X + 5, f3Y - 2], [rx - 2, ry + 6]], cMain);
      line(L, rx, ry - 1, tipX + 2, tipY + 1, cRib, 1);
      line(L, rx - 1, ry, f2X + 1, f2Y, cRib, 1);
      line(L, rx - 1, ry + 1, f3X + 1, f3Y, cRib, 1);
      line(L, rx, ry - 2, tipX + 1, tipY, cHi, 1);
      dot(L, tipX, tipY, cHi); dot(L, f2X, f2Y, cHi); dot(L, f3X, f3Y, cHi);
    };
    wingAt(cx - 1, cy - 3, d - 2, wingD, wingDD, wingDD, wingL);
    wingAt(cx - 2, cy - 1, d, wing, wingD, wingL, wingLL);
    // 몸통
    ell(L, cx, cy, 7.6, 7.2, furD);
    ell(L, cx - 0.2, cy - 0.3, 7.0, 6.6, fur);
    crescent(L, cx, cy, 7.0, 6.6, 1.4, -1.4, furD);
    ell(L, cx - 0.2, cy - 0.5, 6.4, 6.0, fur);
    ell(L, cx - 2.0, cy - 2.8, 3.4, 2.4, furL);
    dot(L, cx - 3, cy - 4, furLL); dot(L, cx - 1, cy - 4, furLL);
    ell(L, cx + 1.5, cy + 2.5, 3.4, 3.4, lt(fur, 0.22));
    // 귀 (크고 뾰족)
    poly(L, [[cx - 5, cy - 3], [cx - 7, cy - 13], [cx - 1, cy - 5]], fur);
    dot(L, cx - 4, cy - 7, '#ff9ab0'); dot(L, cx - 4, cy - 8, '#ffb8c8'); dot(L, cx - 6, cy - 12, furLL);
    poly(L, [[cx + 1, cy - 5], [cx + 4, cy - 14], [cx + 6, cy - 4]], fur);
    dot(L, cx + 4, cy - 9, '#ff9ab0'); dot(L, cx + 4, cy - 8, '#ffb8c8'); dot(L, cx + 4, cy - 13, furLL); dot(L, cx + 3, cy - 4, furD);
    // 얼굴
    if (frame === 'hurt') {
      dot(L, cx + 2, cy - 2, gl); dot(L, cx + 3, cy - 1, gl); dot(L, cx + 2, cy, gl);
    } else if (frame === 'win0' || frame === 'win1') {
      dot(L, cx + 1, cy - 1, gl); dot(L, cx + 2, cy - 2, gl); dot(L, cx + 3, cy - 1, gl);
    } else {
      rect(L, cx + 1, cy - 2, 3, 3, dk(gl, 0.35)); rect(L, cx + 1, cy - 2, 2, 2, gl); dot(L, cx + 1, cy - 2, '#ffffff'); dot(L, cx + 3, cy - 1, lt(gl, 0.25));
    }
    dot(L, cx - 2, cy - 1, gl); dot(L, cx - 1, cy, dk(gl, 0.35));
    // 입 · 송곳니
    if (frame === 'atk' || frame === 'atkw' || frame === 'cast1') {
      ell(L, cx + 2.5, cy + 4, 3.0, 2.4, '#3a1020');
      dot(L, cx + 1, cy + 3, '#ffffff'); dot(L, cx + 4, cy + 3, '#ffffff'); dot(L, cx + 2, cy + 5, '#ff7a8a'); dot(L, cx + 3, cy + 5, '#c04a5a');
    } else {
      dot(L, cx + 1, cy + 3, '#ffffff'); dot(L, cx + 4, cy + 3, '#ffffff'); dot(L, cx + 2, cy + 4, '#e8dcc0'); dot(L, cx + 3, cy + 4, '#c04a5a');
    }
    // 발 (작은 발톱)
    line(L, cx - 1, cy + 7, cx - 2, cy + 10, furD, 2); dot(L, cx - 3, cy + 11, '#ffe27a');
    line(L, cx + 3, cy + 7, cx + 4, cy + 10, furD, 2); dot(L, cx + 5, cy + 11, '#ffe27a');
    if (frame === 'atk' || frame === 'recoil' || frame === 'cast1') { dot(L, cx + 11, cy + 1, gl); dot(L, cx + 13, cy - 1, lt(gl, 0.4)); dot(L, cx + 12, cy + 4, '#ffb0a0'); }
    if (frame === 'win1') { dot(L, cx - 8, cy - 24, '#ffe27a'); dot(L, cx + 2, cy - 27, '#fff7c0'); dot(L, cx + 12, cy - 18, '#ffe27a'); }
    if (frame === 'stun0' || frame === 'stun1') drawStunStars(L, { hx: cx, headTop: cy - 10 }, frame);
  }

  /* ══════════ 적 · 보스 정의 ══════════ */
  const EDEF = {
    goblin: { weapon: 'club', name: '고블린', art: {
      build: 'chibi', skin: '#7fbf4d', skinD: '#4d7f2c', eye: '#ffe14a', brow: 'angry', hs: 'none',
      ears: 'goblin', earCol: '#7fbf4d', c1: '#8a5a34', c2: '#5a3320', c3: '#c8a050', body: 'cloth',
      shoulder: '#6a8a4a', wcol: '#8a6a4a', wcol2: '#c8a050', mouthSmile: false } },
    skeleton: { weapon: 'sword', name: '해골병사', art: {
      build: 'slim', skin: '#e8e2cf', skinD: '#a39c85', glow: '#ff6a4a', hs: 'none', skull: true,
      c1: '#6b7488', c2: '#454c5e', c3: '#c8b88a', body: 'bone', armor: '#5a6378', shoulder: '#6b7488',
      wcol: '#c8d2e2', wcol2: '#a39c85', offhand: 'shield', shieldCol: '#5a6378', brow: 'angry' } },
    skelCap: { weapon: 'great', name: '해골 대장', art: {
      build: 'boss', skin: '#e8e2cf', skinD: '#a39c85', glow: '#8ff7ff', hs: 'none', skull: true,
      c1: '#4a5068', c2: '#232838', c3: '#e0b04a', body: 'bone', helm: '#3c4358', hg: 'horn', horns: '#e0b04a',
      cape: '#7a1f22', capeLen: 0.95, shoulder: '#4a5068', armor: '#3c4358', wcol: '#dfe6f2', wcol2: '#e0b04a' } },
    imp: { weapon: 'orb', name: '임프', art: {
      build: 'chibi', skin: '#e8543a', skinD: '#a63222', eye: '#fff3c4', glow: '#fff3c4', brow: 'angry', hs: 'none',
      ears: 'goblin', earCol: '#e8543a', horns: '#ffd35a', wings: { t: 'bat', c1: '#a63222', c2: '#6a1a10' },
      tail: 'dragon', tailCol: '#a63222', c1: '#a63222', c2: '#6a1a10', c3: '#ffd35a', body: 'cloth',
      wcol: '#ff7a2a', wcol2: '#ffe27a' } },
    lavaLord: { weapon: 'none', name: '용암 군주', art: {
      build: 'golem', skin: '#5a3427', skinD: '#2a1410', glow: '#ffd34d', hs: 'none', horns: '#5a3427', hornBig: true,
      c1: '#5a3427', c2: '#3a201a', c3: '#ff7a2a', body: 'rock', shoulder: '#6a3c2c', aura: '#ff7a2a', wcol: '#5a3427', emblem: '#ff7a2a' } },
    stoneGolemF: { weapon: 'none', name: '바위 골렘', art: {
      build: 'golem', skin: '#8a8a7a', skinD: '#5a5a50', glow: '#ffd35a', hs: 'none', c1: '#7a7a70', c2: '#5a5a52',
      c3: '#c8a050', body: 'rock', shoulder: '#8f8f80', beltMoss: '#6a8a4a', wcol: '#8a8a7a' } }
  };
  const GOLD_GOBLIN_ART = Object.assign({}, EDEF.goblin.art, {
    skin: '#ffd76a', skinD: '#c89a2a', earCol: '#ffd76a', eye: '#ff4a4a', glow: null,
    c1: '#c89a2a', c2: '#7a5a18', c3: '#fff2a0', shoulder: '#ffe27a', wcol: '#ffe27a', wcol2: '#fff7c0',
    crown: '#ffd35a', mouthSmile: false, brow: 'angry'
  });
  const ENEMY_ART = {
    slime: { c1: '#63c94e', c3: '#ffe27a', crown: null, weapon: 'none' },
    kingSlime: { c1: '#4fb84a', c3: '#ffe27a', crown: '#ffd35a', weapon: 'none' },
    wolf: { hair: '#5a5f78', glow: '#ff5a4a', c1: '#5a5f78', weapon: 'none' },
    bat: { hair: '#6a4aa8', c1: '#4a346e', glow: '#ff5a5a', weapon: 'none' }
  };

  function renderFrame(id, a, def, frame) {
    const L = newLayer();
    const sp = speciesOf(id);
    if (sp === 'slime') drawSlime(L, a, frame, false);
    else if (sp === 'kingSlime') drawSlime(L, a, frame, true);
    else if (sp === 'wolf') drawWolf(L, a, frame);
    else if (sp === 'bat') drawBat(L, a, frame);
    else if (sp === 'golem') drawGolem(L, a, frame, 44);
    else if (sp === 'lavaGolem') drawGolem(L, a, frame, 70);
    else if (sp === 'robot') drawRobot(L, a, frame);
    else if (sp === 'pumpkin') drawPumpkin(L, a, frame);
    else if (sp === 'dragonlet') drawDragonlet(L, a, frame);
    else drawDoll(L, a, def, frame, sp);
    return bake(L);
  }

  /* ══════════ 메인 캔버스 합성 (정수배 · imageSmoothingEnabled=false) ══════════ */
  function drawSprite(g, entry, opt, nativeH, frame) {
    const h = opt.h || nativeH;
    const k = Math.max(1, Math.min(8, Math.round(h / nativeH)));
    const facing = opt.dir === -1 ? -1 : 1;
    const px0 = Math.round(opt.x || 0), py0 = Math.round(opt.y || 0);
    const t = opt.t || 0;
    const flash = cl(opt.flash || 0, 0, 1), hurt = cl(opt.hurt || 0, 0, 1);
    const ga = g.globalAlpha == null ? 1 : g.globalAlpha;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(px0, py0);
    // 도트 디더 접지 그림자
    if (!opt.noShadow && !opt.sil) {
      const span = cl(entry.sx1 - entry.sx0 + 7, 14, 56);
      const sh = shadowFor(span);
      const leftCol = Math.round((entry.sx0 + entry.sx1 + 1) / 2 - span / 2) - AX;
      g.drawImage(sh, leftCol * k, (FEET - 2) * k, span * k, 7 * k);
    }
    // 각성/시전 오라
    if (opt.aura && !opt.sil) {
      const pulse = 0.55 + Math.sin(t * 4) * 0.2;
      g.save(); g.globalAlpha = ga * 0.4 * pulse;
      const gr = g.createRadialGradient(0, -22 * k, 1, 0, -22 * k, 28 * k);
      gr.addColorStop(0, opt.aura); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(-30 * k, -54 * k, 60 * k, 62 * k);
      g.restore();
    }
    g.scale(facing * k, k);
    const knock = (hurt > 0.03 && frame !== 'hurt') ? -1 : 0;
    const dx = -AX + knock, dy = -(FEET + 1);
    if (opt.sil) {
      g.drawImage(tinted(entry, 'sil', '#07050d'), dx, dy);
    } else {
      g.drawImage(entry.c, dx, dy);
      if (flash > 0.03) {
        g.globalAlpha = ga * Math.min(0.92, flash * 0.95);
        g.drawImage(tinted(entry, 'white', '#fff6e8'), dx, dy);
        g.globalAlpha = ga;
      } else if (hurt > 0.03) {
        g.globalAlpha = ga * hurt * 0.42;
        g.drawImage(tinted(entry, 'red', '#ff5a4a'), dx, dy);
        g.globalAlpha = ga;
      }
    }
    g.restore();
  }

  function heroOpts(o) {
    return {
      x: o.x, y: o.y, h: o.h, dir: o.dir === -1 ? -1 : 1, t: o.t || 0, seed: o.seed || 0,
      moving: !!o.moving, walkPhase: o.walkPhase || 0,
      atkP: o.atkP == null ? null : cl(o.atkP, 0, 1),
      castP: o.castP == null ? null : cl(o.castP, 0, 1),
      castKind: o.castKind || 'skill',
      hurt: cl(o.hurt || 0, 0, 1), flash: cl(o.flash || 0, 0, 1),
      stun: !!o.stun, win: !!o.win, breath: o.breath == null ? 1 : o.breath,
      noShadow: !!o.noShadow, sil: !!o.sil, deadK: o.deadK, asc: !!o.asc, aura: o.aura || null
    };
  }

  function heroArt(charId, asc) {
    const def = (typeof CH_BY_ID !== 'undefined' && CH_BY_ID[charId]) || null;
    const a0 = (def && def.art) || ((typeof CHAR_ART !== 'undefined' && CHAR_ART[charId]) || null);
    if (!a0) return null;
    const useAsc = !!asc && !!a0.asc;
    const a = useAsc ? Object.assign({}, a0, a0.asc) : Object.assign({}, a0);
    return { def, a, useAsc, a0 };
  }

  /* ══════════ 공개 API: RIG.drawHero / RIG.drawEnemy ══════════ */
  function drawHero(g, charId, o) {
    o = o || {};
    const ha = heroArt(charId, o.asc);
    if (!ha) return false;
    const { def, a, useAsc, a0 } = ha;
    const opt = heroOpts(o);
    const frame = pickFrame(a, def, opt);
    if (!opt.aura && o.asc && (a.aura || (def && def.hidden && def.hidden.aura))) opt.aura = a.aura || def.hidden.aura;
    const entry = spriteFor('h|' + charId + '|' + (useAsc ? 1 : 0) + '|' + frame, () => renderFrame(charId, a, def, frame));
    drawSprite(g, entry, opt, NATIVE_H.hero, frame);
    return true;
  }

  function drawEnemy(g, key, o) {
    o = o || {};
    // 투기장 상대 영웅(charId / charId_asc)은 영웅 도트로 그린다
    let asc = false, cid = key;
    if (typeof key === 'string' && key.length > 4 && key.slice(-4) === '_asc') { asc = true; cid = key.slice(0, -4); }
    if (typeof CH_BY_ID !== 'undefined' && CH_BY_ID[cid]) {
      return drawHero(g, cid, Object.assign({}, o, { asc: asc || !!o.asc, dir: o.dir == null ? -1 : o.dir }));
    }
    const isGold = (key === 'goldGoblin' || !!o.goldGoblin);
    let k2 = key === 'goldGoblin' ? 'goblin' : key;
    let a, def, spriteId = key, nativeH = NATIVE_H[k2] || NATIVE_H[key] || 40;
    if (isGold && EDEF.goblin) {
      a = GOLD_GOBLIN_ART; def = EDEF.goblin; spriteId = 'goldGoblin'; nativeH = NATIVE_H.goldGoblin;
    } else if (EDEF[k2]) {
      def = EDEF[k2]; a = def.art;
    } else if (ENEMY_ART[k2]) {
      def = ENEMY_ART[k2]; a = ENEMY_ART[k2]; spriteId = k2;
    } else {
      def = EDEF.goblin; a = EDEF.goblin.art; spriteId = 'goblin'; nativeH = NATIVE_H.goblin;
    }
    const opt = heroOpts(o);
    const frame = pickFrame(a, def, opt);
    const entry = spriteFor('e|' + spriteId + '|' + frame, () => renderFrame(spriteId === 'goldGoblin' ? 'goblin' : spriteId, a, def, frame));
    drawSprite(g, entry, opt, nativeH, frame);
    return true;
  }

  /* ══════════ 적 키별 높이 (기존 r7 과 동일 규칙) ══════════ */
  const ENEMY_DH = { goblin: 100, goldGoblin: 100, skeleton: 100, skelCap: 108, lavaLord: 126, imp: 100, bat: 70, wolf: 74, slime: 46, kingSlime: 84, stoneGolemF: 100 };
  function enemyHeight(key, u) {
    if (u && u.goldGoblin) return 44;
    if (u && u.isBoss) {
      if (key === 'kingSlime') return 54;
      if (key === 'skelCap') return 64;
      if (key === 'lavaLord') return 70;
      if (key === 'boss') return 62;
    }
    const m = { goblin: 42, slime: 30, skeleton: 44, imp: 38, wolf: 40, bat: 30, kingSlime: 54, skelCap: 64, lavaLord: 70, stoneGolemF: 46, goldGoblin: 44 };
    return m[key] || 40;
  }

  /* ══════════ 스펙 · 통계 (테스트/QA용 내성) ══════════ */
  const WLEN = { sword: 18, great: 21, dagger: 11, axe: 23, hammer: 21, spear: 27, staff: 15, bow: 0, gun: 0 };
  function specOf(id, asc) {
    const ha = heroArt(id, asc);
    if (!ha) return null;
    const a = ha.a;
    const build = a.build || 'hero';
    return { id, asc: !!asc, style: styleOf(id, a), build, B: BUILDS[build] || BUILDS.hero, art: a };
  }
  function pixelStats(kind, key, frame, opt) {
    frame = frame || 'idle0';
    opt = opt || {};
    if (kind === 'hero') {
      const ha = heroArt(key, opt.asc);
      if (!ha) return null;
      if (opt.frame) frame = opt.frame;
      const entry = spriteFor('h|' + key + '|' + (ha.useAsc ? 1 : 0) + '|' + frame, () => renderFrame(key, ha.a, ha.def, frame));
      return entry.stats;
    }
    // enemy
    const isGold = key === 'goldGoblin' || opt.goldGoblin;
    let k2 = key === 'goldGoblin' ? 'goblin' : key;
    let a, def, spriteId = key;
    if (isGold && EDEF.goblin) { a = GOLD_GOBLIN_ART; def = EDEF.goblin; spriteId = 'goldGoblin'; }
    else if (EDEF[k2]) { a = EDEF[k2].art; def = EDEF[k2]; }
    else if (ENEMY_ART[k2]) { a = ENEMY_ART[k2]; def = ENEMY_ART[k2]; }
    else { a = EDEF.goblin.art; def = EDEF.goblin; spriteId = 'goblin'; }
    if (opt.frame) frame = opt.frame;
    const entry = spriteFor('e|' + spriteId + '|' + frame, () => renderFrame(spriteId === 'goldGoblin' ? 'goblin' : spriteId, a, def, frame));
    return entry.stats;
  }
  function frameForHero(charId, o) {
    const ha = heroArt(charId, o && o.asc);
    if (!ha) return null;
    return pickFrame(ha.a, ha.def, heroOpts(o || {}));
  }
  function frameForEnemy(key, o) {
    const k2 = key === 'goldGoblin' ? 'goblin' : key;
    let a, def;
    if (EDEF[k2]) { a = EDEF[k2].art; def = EDEF[k2]; }
    else if (ENEMY_ART[k2]) { a = ENEMY_ART[k2]; def = ENEMY_ART[k2]; }
    else { a = EDEF.goblin.art; def = EDEF.goblin; }
    return pickFrame(a, def, heroOpts(o || {}));
  }
  function clearCache() { CACHE.clear(); }

  return {
    drawHero, drawEnemy, enemyHeight, specOf, pixelStats, frameForHero, frameForEnemy, clearCache,
    EDEF, ENEMY_DH, WLEN, BUILDS, NATIVE_H, VERSION: 'r8-pixel', BUILD: 'r9-doteyes',
    GRID: { GW, GH, FEET, AX },
    FRAMES: ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'atkw', 'atk', 'atkr', 'aim', 'recoil', 'cast0', 'cast1', 'hurt', 'win0', 'win1', 'stun0', 'stun1']
  };
})();
