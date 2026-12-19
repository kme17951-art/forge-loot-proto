'use strict';
/* ═══════════════════════════════════════════════════════════════
   UI · 8:8 전장 렌더 · 덱 편성 · 모루 · 투기장
   ═══════════════════════════════════════════════════════════════ */
const FONT_STACK = '"Galmuri11","DungGeunMo","NeoDunggeunmo","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const UI = { charPage: 0, forgePage: 0, charScroll: 0, charScrollMax: 0, overlayRect: null, slotSel: 'weapon', bagPage: 0, modalMsg: null, lastUltBanner: null, ultHideT: 0 };
const SLOT_TABS = [['all', '전체'], ['weapon', '무기'], ['armor', '방어구'], ['accessory', '장신구'], ['extra', '공명·유물']];
function slotTabMatch(it, tab) {
  if (!tab || tab === 'all') return true;
  if (tab === 'extra') return itemSlotOf(it) === 'resonance' || itemSlotOf(it) === 'relic';
  return itemSlotOf(it) === tab;
}
function shortStat(it) {
  const s = itemSlotOf(it);
  if (s === 'weapon') return '+' + itemAtk(it);
  if (s === 'armor') return '+' + itemHp(it) + 'HP';
  if (s === 'resonance') return (ACC_STATS[it.stat] ? ACC_STATS[it.stat].name : '옵') + ' +' + Math.round(itemVal(it) * 100) + '%';
  if (s === 'relic') return '공+' + (Math.round(itemAtkPct(it) * 1000) / 10) + '%';
  const st = ACC_STATS[it.stat] || { name: '옵션' };
  return st.name + ' +' + Math.round(itemVal(it) * 100) + '%';
}
/* ═════════ 스탠딩 일러스트 (assets/standings/{id}.webp · HD) ═════════ */
const STAND = { img: {} };
function standingImg(id) {
  let im = STAND.img[id];
  if (!im) {
    if (typeof Image === 'undefined') return null;
    im = new Image();
    im.src = 'assets/standings/' + id + '.webp';
    STAND.img[id] = im;
  }
  return im;
}
function drawStanding(charId, cx, cy, w, h, opt) {
  opt = opt || {};
  const im = standingImg(charId);
  if (!im || !im.complete || !im.naturalWidth) {
    const sz = Math.min(w, h) * 0.9;
    drawCharIcon(charId, cx - sz / 2, cy - sz / 2, sz, opt);
    return false;
  }
  const r = im.naturalWidth / im.naturalHeight;
  let dw = w, dh = w / r;
  if (dh > h) { dh = h; dw = h * r; }
  ctx.save();
  ctx.imageSmoothingEnabled = true;                      // 일러스트는 선명한 HD로(도트 캔버스 위에서도 부드럽게)
  if (opt.alpha != null) ctx.globalAlpha = Math.min(1, (ctx.globalAlpha == null ? 1 : ctx.globalAlpha) * opt.alpha);
  if (opt.glow) {
    const gy = cy + h / 2 - dh * 0.16;
    const gr = ctx.createRadialGradient(cx, gy, 2, cx, gy, dw * 0.52);
    gr.addColorStop(0, hexA(opt.glow, 0.34)); gr.addColorStop(1, hexA(opt.glow, 0));
    ctx.fillStyle = gr; ctx.fillRect(cx - dw * 0.6, gy - dw * 0.5, dw * 1.2, dw * 1.0);
  }
  ctx.drawImage(im, Math.round(cx - dw / 2), Math.floor(cy + h / 2 - dh), Math.round(dw), Math.round(dh));
  ctx.restore();
  return true;
}
function standingReady(id) { const im = standingImg(id); return !!(im && im.complete && im.naturalWidth); }

/* ═════════ 프레임 애니메이션 이미지 (assets/anim/{id}_{walk|atk}.webp) ═════════
   대표 핵심 영웅의 걷기(발걸음)·공격(무기 휘두르기·악기 튕기기·활 당기기·시전) 포즈 프레임 — 없으면 스탠딩 폴백 */
const ANIM = { img: {} };
/* 걷기·공격 프레임 이미지가 생성된 대표 핵심 영웅 10종 (없는 영웅은 스탠딩 + 절차적 모션 폴백) */
const ANIM_SET = { wanderer: 1, bard: 1, moonElf: 1, pyromancer: 1, guardian: 1, saintess: 1, catRogue: 1, dragonKnight: 1, smith: 1, paladin: 1 };
function animImg(id, kind) {
  if (!ANIM_SET[id]) return null;                       // 없는 파일을 요청해 404 콘솔 오류를 내지 않는다
  const key = id + '_' + kind;
  let im = ANIM.img[key];
  if (!im) {
    if (typeof Image === 'undefined') return null;
    im = new Image();
    im.src = 'assets/anim/' + key + '.webp';
    ANIM.img[key] = im;
  }
  return im;
}
function animReady(id, kind) { const im = animImg(id, kind); return imgReady(im); }
function imgReady(im) { return !!(im && im.complete && im.naturalWidth); }
function allyAnimFrames(id) { return { idle: standingImg(id), walk: animImg(id, 'walk'), atk: animImg(id, 'atk') }; }
/* 상태별 프레임 선택: 공격 중 실제 공격 포즈 프레임 · 이동 중 걷기(발걸음) 프레임 교차 · 평시 숨쉬기 스탠딩 */
function unitAnimFrame(frames, u, ap) {
  const atk = imgReady(frames.atk) ? frames.atk : null;
  const walk = imgReady(frames.walk) ? frames.walk : null;
  if (ap.atkP != null && atk) {
    const p = ap.atkP;
    if (u.ranged) return p < 0.8 ? { src: atk, mode: 'atk' } : { src: frames.idle, mode: 'wind' };
    return (p >= 0.2 && p < 0.95) ? { src: atk, mode: 'atk' } : { src: frames.idle, mode: 'wind' };
  }
  if (u.castT > 0 && atk) return { src: atk, mode: 'cast' };
  if (ap.anim === 'move' && walk) {
    const step = Math.sin((u.walk || 0) * 2.4 + (u.bob || 0));
    return step > -0.15 ? { src: walk, mode: 'walk' } : { src: frames.idle, mode: 'step' };
  }
  return { src: frames.idle, mode: 'idle' };
}

/* ═════════ 고화질 SD 전장 스프라이트: standings(아군)·enemies(적) webp + 2D 액션 모션 ═════════ */
const ENEMY_IMG = {};
function enemyImg(kind) {
  let im = ENEMY_IMG[kind];
  if (!im) {
    if (typeof Image === 'undefined') return null;
    im = new Image();
    im.src = 'assets/enemies/' + kind + '.webp';
    ENEMY_IMG[kind] = im;
  }
  return im;
}
/* 적 kind → 대표 5종 HD 스프라이트(goblin·imp·wolf·goldGoblin·boss) 재사용 + 크기/틴트로 변형 */
const ENEMY_ART_MAP = {
  goblin: { kind: 'goblin', h: 40 },
  goldGoblin: { kind: 'goldGoblin', h: 42 },
  slime: { kind: 'goblin', h: 32, tint: '#74d65e' },
  skeleton: { kind: 'goblin', h: 42, tint: '#c6d2e2' },
  imp: { kind: 'imp', h: 40 },
  wolf: { kind: 'wolf', h: 38 },
  bat: { kind: 'imp', h: 30, tint: '#8a6ce0' },
  kingSlime: { kind: 'boss', h: 56, tint: '#5cc95c' },
  skelCap: { kind: 'boss', h: 60, tint: '#8ff7ff' },
  lavaLord: { kind: 'boss', h: 62, tint: '#ff7a2a' },
  boss: { kind: 'boss', h: 62 },
  stoneGolemF: { kind: 'goblin', h: 46, tint: '#9a9a8a' }
};
const HD_CACHE = { tint: {} };
function hdTintCanvas(kind, tint) {
  const key = kind + '|' + tint;
  if (HD_CACHE.tint[key]) return HD_CACHE.tint[key];
  const im = enemyImg(kind);
  if (!im || !im.complete || !im.naturalWidth) return null;
  const c = document.createElement('canvas');
  c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  x.globalAlpha = 0.55;
  x.fillStyle = tint; x.fillRect(0, 0, c.width, c.height);
  HD_CACHE.tint[key] = c;
  return c;
}
/* 원본 알파 마스크를 유지한 단색 오버레이 캐시(흰색 피격 플래시 · 붉은 피격 · ??? 실루엣) */
const HD_OVER = { white: {}, sil: {}, red: {} };
function hdOverlay(cache, src, cacheKey, color) {
  if (cache[cacheKey]) return cache[cacheKey];
  if (!src) return null;
  const sw = src.naturalWidth || src.width || 0, sh = src.naturalHeight || src.height || 0;
  if (!sw || !sh) return null;
  const w = Math.max(32, Math.round(sw / 2)), h = Math.max(32, Math.round(sh / 2));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, w, h);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color; x.fillRect(0, 0, w, h);
  cache[cacheKey] = c;
  return c;
}
/* 상단 HUD 궁극기 칩용: standings 상반신/얼굴 크롭(위쪽 50%) — 머리가 잘리지 않고 한눈에 보이게 */
function drawStandingHead(charId, x, y, w, h, opt) {
  opt = opt || {};
  const im = standingImg(charId);
  if (!im || !im.complete || !im.naturalWidth) return false;
  const sw = im.naturalWidth * 0.78, sh = im.naturalHeight * 0.5;
  const sx = im.naturalWidth * 0.11, sy = 0;
  const r = sw / sh;
  let dw = w, dh = w / r;
  if (dh > h) { dh = h; dw = h * r; }
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (opt.alpha != null) ctx.globalAlpha = Math.min(1, (ctx.globalAlpha == null ? 1 : ctx.globalAlpha) * opt.alpha);
  ctx.drawImage(im, sx, sy, sw, sh, x + (w - dw) / 2, y + (h - dh), dw, dh);
  ctx.restore();
  return true;
}
/* 미보유 도감 ??? 실루엣: standings 투명 알파 마스크를 어두운 실루엣으로 */
function drawStandingSilhouette(charId, cx, cy, w, h, opt) {
  opt = opt || {};
  const im = standingImg(charId);
  if (!im || !im.complete || !im.naturalWidth) return false;
  const sil = hdOverlay(HD_OVER.sil, im, 'stand:' + charId, '#3d3660');
  if (!sil) return false;
  const r = im.naturalWidth / im.naturalHeight;
  let dw = w, dh = w / r;
  if (dh > h) { dh = h; dw = h * r; }
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (opt.alpha != null) ctx.globalAlpha = Math.min(1, (ctx.globalAlpha == null ? 1 : ctx.globalAlpha) * opt.alpha);
  ctx.drawImage(sil, cx - dw / 2, cy + h / 2 - dh, dw, dh);
  ctx.restore();
  return true;
}
/* 발밑 그림자 + 오라 링 */
function drawFootAura(cx, baseY, wide, ring, t, seed, scale) {
  const rp = 0.72 + 0.28 * Math.sin(t * 5 + (seed || 0));
  const rx = wide * 0.42 * (scale || 1), ry = rx * 0.4;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(cx, baseY - 1, rx * 0.72, ry * 0.66, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  const grd = ctx.createRadialGradient(cx, baseY - 1, 1, cx, baseY - 1, rx * 1.2);
  grd.addColorStop(0, hexA(ring, 0.30 * rp)); grd.addColorStop(0.55, hexA(ring, 0.13 * rp)); grd.addColorStop(1, hexA(ring, 0));
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.ellipse(cx, baseY - 1, rx * 1.2, ry * 1.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = hexA(ring, 0.88 * rp); ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.ellipse(cx, baseY - 1, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = hexA('#ffffff', 0.5 * rp); ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.ellipse(cx, baseY - 1, rx * 0.68, ry * 0.68, 0, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const aa = t * 2.4 + i * Math.PI / 2;
    ctx.fillStyle = hexA(i % 2 ? '#ffffff' : ring, 0.9 * rp);
    ctx.beginPath(); ctx.arc(cx + Math.cos(aa) * rx, baseY - 1 + Math.sin(aa) * ry, 0.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
/* 고화질 SD 캐릭터 2D 액션 모션: 숨쉬기 바운스 · 전방 기울임+먼지 · 돌진/회전 스윙 · 원거리 반동 · 피격 플래시+넉백 */
function drawHDBattleSprite(src, o) {
  if (!src) return false;
  const sw = src.naturalWidth || src.width || 0, sh = src.naturalHeight || src.height || 0;
  if (!sw || !sh) return false;
  const h = o.h || 46, dw = h * (sw / sh), dh = h;
  const t = o.t || 0, seed = o.seed || 0;
  const flip = o.flip ? -1 : 1;
  const moving = o.anim === 'move';
  const mode = o.mode || 'idle';
  const stepPose = mode === 'walk' || mode === 'step';
  const br = Math.sin(t * 3.3 + seed);                         // 숨쉬기
  let sx = 1 - 0.022 * br, sy = 1 + 0.036 * br;                // squash & stretch
  let ox = 0, oy = 0, rot = 0;
  if (moving) {
    // 걷기 프레임 교차(발걸음): 좌우 발을 번갈아 내딛는 2프레임 스텝 사이클
    const st = Math.sin(t * 8.4 + seed);
    const hop = Math.abs(st);
    oy = -hop * (stepPose ? 2.6 : 2.2); rot = 0.10 + 0.055 * st;   // 전방 기울임 + 교차 바운스
    ox = st * 1.1;
    sy *= 1 + 0.032 * hop; sx *= 1 - 0.02 * hop;
  }
  if (o.atkP != null) {
    const p = Math.max(0, Math.min(1, o.atkP));
    if (o.ranged) {                                             // 원거리/마법: 발사 순간 반동 킥백(-8px)
      const rec = Math.sin(Math.PI * Math.min(1, p * 1.25));
      ox = -8 * rec; rot = -0.10 * rec; sy *= 1 - 0.03 * rec; sx *= 1 + 0.02 * rec;
    } else {                                                    // 근접: 백스윙(-18°) → 다운스윙(+25°) 스냅 + 큰 전진 러쉬
      const wind = p < 0.18 ? Math.sin(Math.PI * 0.5 * (p / 0.18)) : Math.max(0, 1 - (p - 0.18) / 0.2);
      const strike = p <= 0.15 ? 0 : Math.sin(Math.PI * Math.min(1, (p - 0.15) / 0.62));
      ox = 18 * strike; rot = -0.31 * wind + 0.44 * strike;
      sy *= 1 + 0.085 * strike; sx *= 1 - 0.05 * strike;
    }
  }
  if (o.cast) { oy -= 1.3 + 0.9 * Math.sin(t * 13); sy *= 1.025; }
  if (o.hurt > 0.03) { ox -= 7.2 * o.hurt; rot -= 0.15 * o.hurt; sy *= 1 - 0.04 * o.hurt; }   // 피격 넉백(뒤로 살짝)
  const cx = o.x, baseY = o.y;
  // 발밑 오라 링 + 그림자
  if (!o.noRing) drawFootAura(cx, baseY, dw * 1.05, o.ring || '#ffd76a', t, seed, o.ringScale || 1);
  // 이동 시 발밑 먼지 퍼프
  if (moving) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const pu = (t * 1.9 + i / 3) % 1;
      ctx.fillStyle = 'rgba(214,204,184,' + (0.42 * (1 - pu)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(cx - flip * (5 + pu * 14), baseY - 1 - pu * 2.5, 1.0 + pu * 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // 각성/시전 오라
  if (o.aura) {
    const pulse = 0.6 + Math.sin(t * 4) * 0.2;
    ctx.save(); ctx.globalAlpha = 0.4 * pulse;
    const gr = ctx.createRadialGradient(cx, baseY - dh * 0.45, 1, cx, baseY - dh * 0.45, dh * 0.62);
    gr.addColorStop(0, o.aura); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(cx - dh * 0.7, baseY - dh * 1.15, dh * 1.4, dh * 1.4);
    ctx.restore();
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.translate(cx + ox * flip, baseY + oy);
  ctx.rotate(rot * flip);
  ctx.scale(flip, 1);
  ctx.scale(sx, sy);
  if (o.alpha != null) ctx.globalAlpha = Math.min(1, (ctx.globalAlpha == null ? 1 : ctx.globalAlpha) * o.alpha);
  // 숨쉬기: 하체는 고정, 상체·머리·망토(위쪽 56%)는 미세하게 부풀며 들썩이는 분리 펄스
  const br2 = Math.sin(t * 2.9 + seed);
  const brAmt = (o.breath == null ? 1 : o.breath) * (mode === 'idle' || mode === 'wind' ? 1 : 0.45);
  const lift = (0.3 + 0.42 * (0.5 + 0.5 * br2)) * brAmt;         // 0.3 ~ 0.72px 상하 분리
  const ws = 1 + 0.014 * br2 * brAmt;
  const topF = 0.56, ov = 0.08;
  ctx.drawImage(src, 0, sh * (topF - ov), sw, sh * (1 - topF + ov), -dw / 2, -dh * (1 - topF + ov), dw, dh * (1 - topF + ov));
  ctx.drawImage(src, 0, 0, sw, sh * topF, -dw / 2 * ws, -dh - lift, dw * ws, dh * topF);
  // 피격 시 흔색 플래시 / 붉은 피격 틴트
  const flash = o.flash || 0, hurt = o.hurt || 0;
  if (flash > 0.03 && o.overKey) {
    const wt = hdOverlay(HD_OVER.white, src, o.overKey, '#ffffff');
    if (wt) { ctx.save(); ctx.globalAlpha = Math.min(1, (ctx.globalAlpha || 1) * flash); ctx.drawImage(wt, -dw / 2, -dh, dw, dh); ctx.restore(); }
  } else if (hurt > 0.03 && o.overKey) {
    const rt = hdOverlay(HD_OVER.red, src, o.overKey, '#ff5a4a');
    if (rt) { ctx.save(); ctx.globalAlpha = Math.min(1, (ctx.globalAlpha || 1) * hurt * 0.42); ctx.drawImage(rt, -dw / 2, -dh, dw, dh); ctx.restore(); }
  }
  ctx.restore();
  // ── 공격 액션 이펙트: 근접 큰 발광 검기 궤적 / 원거리 발사 섬광 ──
  if (o.atkP != null) {
    const p = Math.max(0, Math.min(1, o.atkP));
    const swCol = o.slashCol || o.ring || '#ffd76a';
    if (!o.ranged) {
      const strike = p <= 0.15 ? 0 : Math.sin(Math.PI * Math.min(1, (p - 0.15) / 0.62));
      if (strike > 0.04) {
        const aS = flip > 0 ? -1.35 : Math.PI + 1.35;
        const aE = flip > 0 ? 0.78 : Math.PI - 0.78;
        const aN = aS + (aE - aS) * strike;
        const ccw = flip < 0;
        const arcCx = cx + flip * 9, arcCy = baseY - dh * 0.5, R = dh * 0.58;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.strokeStyle = hexA(swCol, 0.32 * strike); ctx.lineWidth = 7.2;
        ctx.beginPath(); ctx.arc(arcCx, arcCy, R * 1.04, aS, aN, ccw); ctx.stroke();
        ctx.strokeStyle = hexA(swCol, 0.78 * strike); ctx.lineWidth = 4.2;
        ctx.beginPath(); ctx.arc(arcCx, arcCy, R, aS, aN, ccw); ctx.stroke();
        ctx.strokeStyle = hexA('#ffffff', 0.9 * strike); ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.arc(arcCx, arcCy, R * 0.96, aS, aN, ccw); ctx.stroke();
        ctx.restore();
      }
    } else {
      const fl = Math.max(0, 1 - p / 0.45);
      if (fl > 0.04) {
        const mx = cx + flip * dw * 0.30, my = baseY - dh * 0.55;
        const rr = dh * 0.24 * (0.65 + 0.55 * fl);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const gg = ctx.createRadialGradient(mx, my, 0.5, mx, my, rr * 1.9);
        gg.addColorStop(0, 'rgba(255,255,255,' + (0.95 * fl).toFixed(3) + ')');
        gg.addColorStop(0.4, hexA(swCol, 0.75 * fl)); gg.addColorStop(1, hexA(swCol, 0));
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(mx, my, rr * 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = hexA('#ffffff', 0.85 * fl); ctx.lineWidth = 1.3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + flip * rr * 2.3, my); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + flip * rr * 0.7, my - rr * 1.5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + flip * rr * 0.7, my + rr * 1.5); ctx.stroke();
        ctx.restore();
      }
    }
  }
  return true;
}
function battleAnimParams(u) {
  const cd = u.castDur || (u.castKind === 'ult' ? 0.55 : (u.castKind === 'boss' ? 0.45 : 0.34));
  return {
    atkP: u.atkAnim > 0 ? 1 - u.atkAnim / 0.24 : null,
    castP: u.castT > 0 ? Math.max(0, Math.min(1, 1 - u.castT / cd)) : null,
    castKind: u.castKind || 'skill',
    flash: u.hitFlash > 0 ? Math.min(1, u.hitFlash / 0.15) : 0,
    hurt: u.hurtT > 0 ? Math.min(1, u.hurtT / 0.16) : 0,
    anim: u.state === 'move' ? 'move' : 'idle'
  };
}
/* 아군 전장 스프라이트 높이: 세로 모바일 준비 단계에서는 셀(4×4)에 들어가도록 살짝 축소 */
function allySpriteH(u) {
  const base = u.asc ? 50 : (u.summon ? 30 : 46);
  if (LAYOUT.portrait && G.battle && G.battle.phase === 'prep') return Math.round(base * 0.72);
  return base;
}
/* 전장 유닛 발밑 연출: 그림자·오라 링·이동 먼지·각성 오라 (2D 리깅 캐릭터와 분리해 지면에 그림) */
function drawRigGroundFx(cx, baseY, h, ring, t, seed, ringScale, aura, moving, flip) {
  drawFootAura(cx, baseY, h * 0.92, ring, t, seed, ringScale || 1);
  if (moving) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const pu = (t * 1.9 + i / 3) % 1;
      ctx.fillStyle = 'rgba(214,204,184,' + (0.42 * (1 - pu)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(cx - flip * (5 + pu * 14), baseY - 1 - pu * 2.5, 1.0 + pu * 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  if (aura) {
    const pulse = 0.6 + Math.sin(t * 4) * 0.2;
    ctx.save(); ctx.globalAlpha = 0.4 * pulse;
    const gr = ctx.createRadialGradient(cx, baseY - h * 0.45, 1, cx, baseY - h * 0.45, h * 0.62);
    gr.addColorStop(0, aura); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(cx - h * 0.7, baseY - h * 1.15, h * 1.4, h * 1.4);
    ctx.restore();
  }
}
/* 아군: R6 2D 관절(본) 리깅 — 옆모습 뼈대(다리·팔·몸통·머리·망토·무기)로 걷기/휘두르기/활당김/스트럼 렌더 */
function drawBattleAllyUnit(u) {
  const c = CH_BY_ID[u.charId]; if (!c) return;
  const asc = !!u.asc;
  const aura = (asc && c.hidden) ? (c.hidden.aura || '#ffd76a') : null;
  const ring = (c.ult && c.ult.col) || (c.art && c.art.c3) || '#ffd76a';
  const ap = battleAnimParams(u);
  // 준비 단계에서 드래그 중인 유닛은 원래 칸에는 그리지 않고 고스트로 그린다
  if (G.battle && G.battle.phase === 'prep' && G.prepDrag && G.prepDrag.charId === u.charId && G.prepDrag.moved) return;
  const h = allySpriteH(u), gy = u.y + 5;
  const flip = (u.dir || 1) < 0 ? -1 : 1;
  drawRigGroundFx(u.x, gy, h, ring, u.t, u.bob, 1, aura, ap.anim === 'move', flip);
  if (typeof RIG !== 'undefined') {
    RIG.drawHero(ctx, u.charId, {
      x: u.x, y: gy, h, dir: flip, t: u.t, seed: u.bob, asc,
      moving: ap.anim === 'move', walkPhase: u.walk || 0,
      atkP: ap.atkP, castP: ap.castP, castKind: ap.castKind,
      hurt: ap.hurt, flash: ap.flash, stun: u.stunT > 0,
      win: !!(G.battle && G.battle.over && G.battle.result === 'win'),
      breath: (G.battle && G.battle.phase === 'prep') ? 1.5 : 1
    });
    return;
  }
  ART.drawFighter(ctx, c, {
    x: u.x, y: gy, s: asc ? 0.96 : 0.88, facing: u.dir, t: u.t, anim: ap.anim === 'move' ? 'walk' : 'idle',
    atk: ap.atkP, cast: u.castT > 0, hurt: ap.hurt, flash: ap.flash, asc, aura, ring, seed: u.bob, ringScale: 1
  });
}
/* 적·보스·소환체·투기장 상대: R6 2D 관절 리깅 (고블린·해골·늑대·임프·박쥐·슬라임·보스 3종 / 투기장 상대 영웅은 아군과 같은 리그) */
function drawBattleEnemyUnit(u) {
  const key = u.key || 'slime';
  const ap = battleAnimParams(u);
  let asc = false, cid = key;
  if (typeof key === 'string' && key.length > 4 && key.slice(-4) === '_asc') { asc = true; cid = key.slice(0, -4); }
  const gy = u.y + 5;
  const flip = (u.dir || -1) < 0 ? -1 : 1;
  if (CH_BY_ID[cid]) {
    const cd = CH_BY_ID[cid];
    const ring = (cd.ult && cd.ult.col) || (cd.art && cd.art.c3) || '#ff6a5a';
    const h = asc ? 50 : 46;
    drawRigGroundFx(u.x, gy, h, ring, u.t, u.bob, 1, null, ap.anim === 'move', flip);
    if (typeof RIG !== 'undefined') {
      RIG.drawHero(ctx, cid, {
        x: u.x, y: gy, h, dir: flip, t: u.t, seed: u.bob, asc,
        moving: ap.anim === 'move', walkPhase: u.walk || 0,
        atkP: ap.atkP, castP: ap.castP, castKind: ap.castKind,
        hurt: ap.hurt, flash: ap.flash, stun: u.stunT > 0, enemySide: true,
        win: !!(G.battle && G.battle.over && G.battle.result === 'lose')
      });
      return;
    }
    ART.drawEnemy(ctx, key, {
      x: u.x, y: gy, s: 0.92, facing: u.dir || -1, t: u.t, anim: ap.anim === 'move' ? 'walk' : 'idle',
      atk: ap.atkP, cast: u.castT > 0, hurt: ap.hurt, flash: ap.flash, ring, seed: u.bob, ringScale: 1
    });
    return;
  }
  const kindKey = u.goldGoblin ? 'goldGoblin' : key;
  const ring = u.isBoss ? (u.color || '#ff7a3a') : (u.goldGoblin ? '#ffd76a' : '#ff6a5a');
  const h = (typeof RIG !== 'undefined') ? RIG.enemyHeight(kindKey, u) : ((ENEMY_ART_MAP[key] || ENEMY_ART_MAP.goblin).h);
  drawRigGroundFx(u.x, gy, h, ring, u.t, u.bob, u.isBoss ? 1.55 : 1, null, ap.anim === 'move', flip);
  if (typeof RIG !== 'undefined') {
    RIG.drawEnemy(ctx, kindKey, {
      x: u.x, y: gy, h, dir: flip, t: u.t, seed: u.bob,
      moving: ap.anim === 'move', walkPhase: u.walk || 0,
      atkP: ap.atkP, castP: ap.castP, castKind: ap.castKind,
      hurt: ap.hurt, flash: ap.flash, stun: u.stunT > 0,
      isBoss: !!u.isBoss, goldGoblin: !!u.goldGoblin, summon: !!u.summon,
      win: !!(G.battle && G.battle.over && G.battle.result === 'lose')
    });
    return;
  }
  ART.drawEnemy(ctx, key, {
    x: u.x, y: gy, s: u.isBoss ? 1.1 : 0.92, facing: u.dir || -1, t: u.t, anim: ap.anim === 'move' ? 'walk' : 'idle',
    atk: ap.atkP, cast: u.castT > 0, hurt: ap.hurt, flash: ap.flash, ring, seed: u.bob, ringScale: u.isBoss ? 1.7 : 1
  });
}
/* 황금빛 NEW 강조 테두리: 반짝이는 글로우 + 회전 하이라이트 */
function drawNewGlow(x, y, w, h, t) {
  const pu = 0.55 + 0.45 * Math.sin((t || G.t) * 6.4);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = 'rgba(255,214,90,' + ((0.65 - i * 0.18) * pu).toFixed(3) + ')';
    ctx.lineWidth = 1.2 + i * 0.9;
    ctx.strokeRect(x - i * 1.1, y - i * 1.1, w + i * 2.2, h + i * 2.2);
  }
  // 반짝임 스파클
  const sx = x + ((G.t * 0.6) % 1) * w;
  ctx.fillStyle = 'rgba(255,248,200,' + (0.75 * pu).toFixed(3) + ')';
  ctx.fillRect(sx - 1, y - 3, 2, 5); ctx.fillRect(sx - 3, y - 1, 6, 1);
  ctx.restore();
  ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
/* 소환 결과용 큼직한 등급 배지 [B급] / [S급] / [SSS+] */
function gradeBadgeLabel(g) { return '[' + g.l + (g.l.length <= 2 ? '급' : '') + ']'; }
function drawGradeBigBadge(cx, cy, gradeIdx, size, t) {
  const g = GRADES[gradeIdx]; if (!g) return;
  const label = gradeBadgeLabel(g);
  const h = size, w = Math.max(h * 2.0, label.length * h * 0.66 + h * 0.7);
  const x = cx - w / 2, y = cy - h / 2;
  const high = gradeIdx >= 4;
  const pu = 0.7 + 0.3 * Math.sin((t || G.t) * 6);
  ctx.save();
  // 후광 (고등급은 방사 광선)
  const gr = ctx.createRadialGradient(cx, cy, h * 0.2, cx, cy, h * 2.4);
  gr.addColorStop(0, hexA(g.col, high ? 0.65 : 0.42)); gr.addColorStop(1, hexA(g.col, 0));
  ctx.fillStyle = gr; ctx.fillRect(cx - h * 2.5, cy - h * 2.5, h * 5, h * 5);
  if (high) {
    ctx.save(); ctx.translate(cx, cy); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = hexA(g.col, 0.22 + 0.14 * pu);
      ctx.beginPath(); ctx.moveTo(0, -1.5); ctx.lineTo(h * 2.1, 0); ctx.lineTo(0, 1.5); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // 배지 본체 (등급 컬러 그라데이션)
  const x0 = x - 2, y0 = y - 2, w0 = w + 4, h0 = h + 4;
  ctx.fillStyle = 'rgba(8,6,14,0.92)';
  ctx.fillRect(x0 - 1.5, y0 - 1.5, w0 + 3, h0 + 3);
  const lg = ctx.createLinearGradient(0, y0, 0, y0 + h0);
  lg.addColorStop(0, lighten(g.col, 0.45)); lg.addColorStop(0.5, g.col); lg.addColorStop(1, darken(g.col, 0.28));
  ctx.fillStyle = lg;
  ctx.fillRect(x0, y0, w0, h0);
  ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x0, y0, w0, 1.4);
  ctx.strokeStyle = high ? '#fffbe0' : 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4 + (high ? pu * 0.8 : 0);
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, w0 - 1, h0 - 1);
  // 텍스트
  const fs = h * 0.78;
  ctx.font = '900 ' + fs + 'px ' + FONT_STACK;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(1.6, fs * 0.14); ctx.strokeStyle = 'rgba(20,10,24,0.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(label, cx + 0.5, cy + fs * 0.04);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, cx + 0.5, cy + fs * 0.04);
  // 등급명 소문자 (예: 영웅 · 전설)
  const names = ['일반', '고급', '희귀', '영웅', '전설', '신화', '초월', '극', '신'];
  ctx.font = 'bold ' + Math.max(4.6, h * 0.3) + 'px ' + FONT_STACK;
  ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(10,6,18,0.9)';
  ctx.strokeText(names[gradeIdx] || '등급', cx, y0 + h0 + Math.max(5, h * 0.36));
  ctx.fillStyle = lighten(g.col, 0.5);
  ctx.fillText(names[gradeIdx] || '등급', cx, y0 + h0 + Math.max(5, h * 0.36));
  ctx.restore();
}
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
  // HD 스탠딩 일러스트가 로드돼 있으면 벤치·궁극기 스트립·소환 연출 모두 HD SD 캐릭터로 통일
  if (standingReady(charId)) {
    if (opt.silhouette) { drawStandingSilhouette(charId, x + size / 2, y + size / 2 + bob, size, size, { alpha: opt.alpha }); return; }
    drawStanding(charId, x + size / 2, y + size / 2 + bob, size, size, { glow: (asc && c.hidden && c.hidden.aura) || opt.aura || null });
    return;
  }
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
/* 궁극기 역할 판별 (컷인 팝업 없음 — 전장 역할별 스킬 이펙트 선택용) */
function cutinRoleOf(c) {
  if (!c) return 'warrior';
  if (isHealerChar(c)) return 'healer';
  if (c.role === '탱커') return 'tank';
  if (c.role === '암살자') return 'assassin';
  if (c.role === '궁수') return 'archer';
  if (c.role === '마법사') return 'mage';
  return 'warrior';
}

/* ═════════ 화면: 전장 (R9 — 픽셀 던전 아레나 배경) ═════════ */
const ARENA_BG = { key: '', c: null };
function arenaHash(x, y, s) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + (s | 0) * 2147483647;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
/* 정적(캐시) 배경: 석재 벽돌 타일 · 돌결 도트 · 균열 · 이끼 · 금빛 경계 · 중앙 아레나 문양 · 도트 디더 그림자 */
function buildArenaBg(f) {
  const W = f.w, H = f.h;
  const c = _cv(W, H), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const px = (xx, yy, w, h, col) => { x.fillStyle = col; x.fillRect(xx, yy, w, h); };
  const dot = (xx, yy, col) => { if (xx < 0 || yy < 0 || xx >= W || yy >= H) return; x.fillStyle = col; x.fillRect(xx, yy, 1, 1); };
  // 1) 바닥 석재 벽돌 (16×8, 줄마다 8px 엇갈림)
  const base = ['#272c3a', '#232836', '#2a3040', '#202532', '#282d3c', '#252a38'];
  const BW = 16, BH = 8;
  for (let row = 0; row * BH < H + BH; row++) {
    const off = (row & 1) ? 8 : 0;
    for (let bx = -off; bx < W; bx += BW) {
      const tx = Math.floor((bx + off) / BW), ty = row;
      const hv = Math.floor(arenaHash(tx, ty, 3) * base.length);
      const col = base[hv];
      const x0 = bx, y0 = row * BH;
      px(x0, y0, BW, BH, col);
      // 윗면 하이라이트 1px · 오른쪽/아래 줄눈 1px
      px(x0 + 1, y0, BW - 1, 1, lighten(col, 0.13));
      px(x0, y0, 1, BH, lighten(col, 0.06));
      px(x0, y0 + BH - 1, BW, 1, '#12151f');
      px(x0 + BW - 1, y0, 1, BH, '#151924');
      // 돌결 도트 (3~6개)
      const gn = 3 + Math.floor(arenaHash(tx, ty, 5) * 4);
      for (let i = 0; i < gn; i++) {
        const gx = x0 + 2 + Math.floor(arenaHash(tx * 7 + i, ty, 9) * (BW - 4));
        const gy = y0 + 1 + Math.floor(arenaHash(tx, ty * 7 + i, 13) * (BH - 2));
        const light = arenaHash(tx + i, ty + i, 17) > 0.45;
        dot(gx, gy, light ? lighten(col, 0.22) : darken(col, 0.22));
      }
      // 랜덤 균열
      if (arenaHash(tx, ty, 21) > 0.88) {
        const cx0 = x0 + 3 + Math.floor(arenaHash(tx, ty, 23) * 8), cy0 = y0 + 2;
        const ck = darken(col, 0.42);
        dot(cx0, cy0, ck); dot(cx0 + 1, cy0 + 1, ck); dot(cx0 + 1, cy0 + 2, ck); dot(cx0 + 2, cy0 + 2, ck);
        if (arenaHash(tx, ty, 27) > 0.5) { dot(cx0 - 1, cy0 + 1, ck); dot(cx0 + 2, cy0 + 3, ck); }
      }
      // 은은한 이끼 (주로 가장자리·일부 바닥)
      const edge = (row <= 1 || y0 >= H - 12 || x0 <= 10 || x0 >= W - 22);
      const mossP = edge ? 0.28 : 0.07;
      if (arenaHash(tx, ty, 31) < mossP) {
        const mx = x0 + 2 + Math.floor(arenaHash(tx, ty, 33) * (BW - 5));
        const my = y0 + BH - 2;
        dot(mx, my, '#3f5e3a'); dot(mx + 1, my, '#4f7745'); dot(mx + 2, my - 1, '#395434'); dot(mx + 1, my - 1, '#2f4630');
        if (arenaHash(tx, ty, 37) > 0.5) { dot(mx + 3, my, '#3f5e3a'); dot(mx - 1, my - 1, '#334c33'); }
      }
    }
  }
  // 2) 중앙 아레나 문양 (점선 원 · 다이아몬드 — 이동 경계선이 아닌 바닥 장식)
  const cx = Math.round(W / 2), cy = Math.round(H * 0.5);
  const rx = Math.min(W * 0.17, H * 0.34), ry = Math.min(H * 0.27, W * 0.10);
  const motif = '#8a7440';
  for (let a = 0; a < Math.PI * 2; a += 0.026) {
    if (((a * 29) | 0) & 1) continue;                       // 점선 이음
    const ex = Math.round(cx + Math.cos(a) * rx), ey = Math.round(cy + Math.sin(a) * ry);
    dot(ex, ey, motif);
  }
  for (let a = 0; a < Math.PI * 2; a += 0.06) {
    const ex = Math.round(cx + Math.cos(a) * rx * 0.62), ey = Math.round(cy + Math.sin(a) * ry * 0.62);
    dot(ex, ey, '#5c5236');
  }
  const dm = Math.min(rx, ry) * 0.34;
  for (let i = -dm; i <= dm; i++) {
    const t = Math.round(dm - Math.abs(i));
    dot(cx + i, cy - t, motif); dot(cx + i, cy + t, motif); dot(cx - t, cy + i, motif); dot(cx + t, cy + i, motif);
  }
  dot(cx, cy, '#c8a04a'); dot(cx - 1, cy, '#8a7440'); dot(cx + 1, cy, '#8a7440'); dot(cx, cy - 1, '#8a7440'); dot(cx, cy + 1, '#8a7440');
  // 3) 진영 틴트 (왼쪽 = 아군 푸른빛 · 오른쪽 = 적군 붉은빛)
  x.save();
  const g1 = x.createLinearGradient(0, 0, W * 0.5, 0);
  g1.addColorStop(0, 'rgba(60,110,190,0.16)'); g1.addColorStop(1, 'rgba(60,110,190,0)');
  x.fillStyle = g1; x.fillRect(0, 0, W * 0.5, H);
  const g2 = x.createLinearGradient(W, 0, W * 0.5, 0);
  g2.addColorStop(0, 'rgba(190,60,60,0.16)'); g2.addColorStop(1, 'rgba(190,60,60,0)');
  x.fillStyle = g2; x.fillRect(W * 0.5, 0, W * 0.5, H);
  x.restore();
  // 4) 벽 가장자리 도트 디더 그림자 (위·아래·좌·우)
  for (let y = 0; y < 9; y++) for (let xx = 0; xx < W; xx++) {
    if (((xx + y) & 1) && y >= 3) continue;
    x.fillStyle = 'rgba(4,3,10,' + (0.30 - y * 0.030).toFixed(3) + ')';
    x.fillRect(xx, y, 1, 1);
  }
  for (let y = 0; y < 11; y++) for (let xx = 0; xx < W; xx++) {
    const yy = H - 1 - y;
    if (((xx + y) & 1) && y >= 4) continue;
    x.fillStyle = 'rgba(4,3,10,' + (0.34 - y * 0.028).toFixed(3) + ')';
    x.fillRect(xx, yy, 1, 1);
  }
  for (let i = 0; i < 7; i++) for (let yy = 0; yy < H; yy++) {
    if (((yy + i) & 1) && i >= 3) continue;
    x.fillStyle = 'rgba(4,3,10,' + (0.24 - i * 0.030).toFixed(3) + ')';
    x.fillRect(i, yy, 1, 1); x.fillRect(W - 1 - i, yy, 1, 1);
  }
  // 5) 금빛 경계 인레이 (외곽 1px 음각 + 점박이 금장 + 모서리 브래킷)
  px(0, 0, W, 1, '#1a1626'); px(0, H - 1, W, 1, '#1a1626'); px(0, 0, 1, H, '#1a1626'); px(W - 1, 0, 1, H, '#1a1626');
  px(1, 3, W - 2, 1, '#6a562c'); px(1, H - 4, W - 2, 1, '#6a562c'); px(3, 1, 1, H - 2, '#6a562c'); px(W - 4, 1, 1, H - 2, '#6a562c');
  for (let xx = 4; xx < W - 4; xx += 4) {
    dot(xx, 3, '#b08a3e'); dot(xx, H - 4, '#b08a3e');
    dot(xx + 2, 4, '#3a3220'); dot(xx + 2, H - 5, '#3a3220');
  }
  for (let yy = 5; yy < H - 5; yy += 4) {
    dot(3, yy, '#b08a3e'); dot(W - 4, yy, '#b08a3e');
    dot(4, yy + 2, '#3a3220'); dot(W - 5, yy + 2, '#3a3220');
  }
  const corner = (cx0, cy0, sx, sy) => {
    for (let i = 0; i < 7; i++) { dot(cx0 + sx * i, cy0, '#c8a04a'); dot(cx0, cy0 + sy * i, '#c8a04a'); }
    dot(cx0 + sx * 2, cy0 + sy * 2, '#ffe27a'); dot(cx0 + sx * 4, cy0 + sy, '#8a7440'); dot(cx0 + sx, cy0 + sy * 4, '#8a7440');
  };
  corner(2, 2, 1, 1); corner(W - 3, 2, -1, 1); corner(2, H - 3, 1, -1); corner(W - 3, H - 3, -1, -1);
  // 6) 화로 자리 픽셀 디더 그림자 (가장자리 두 곳)
  const spots = [[10, H - 18], [W - 14, H - 18]];
  for (const [sx, sy] of spots) {
    for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 22; xx++) {
      const dxx = (xx - 11) / 11, dyy = (yy - 2) / 2.5;
      if (dxx * dxx + dyy * dyy > 1) continue;
      if (((xx + yy) & 1) && dxx * dxx + dyy * dyy > 0.4) continue;
      dot(sx - 6 + xx, sy + yy, 'rgba(0,0,0,0.30)');
    }
  }
  return c;
}
/* 픽셀 화로 + 불꽃 (1px 단위 애니메이션 · logical 좌표 정수) */
function drawPixelBrazier(x, y, seed, big) {
  const px = (dx, dy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + dx, y + dy, w, h); };
  // 불티용 글로우 (은은한 빛 풀)
  const fl = 0.5 + 0.5 * Math.sin(G.t * 7.9 + seed * 2.1) * Math.sin(G.t * 3.3 + seed * 1.3);
  const r = (big ? 24 : 17) + fl * 4;
  const gg = ctx.createRadialGradient(x + 5, y + 4, 1, x + 5, y + 4, r);
  gg.addColorStop(0, 'rgba(255,180,80,' + (0.20 + fl * 0.07).toFixed(3) + ')');
  gg.addColorStop(0.55, 'rgba(255,140,60,0.07)');
  gg.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = gg; ctx.fillRect(x + 5 - r, y + 4 - r, r * 2, r * 2);
  if (big) {
    // 화로 받침대 · 돌 그릇
    px(4, 11, 4, 1, '#2a2d3c'); px(5, 10, 2, 1, '#3a3e52');
    px(1, 7, 10, 1, '#15111c'); px(2, 5, 8, 2, '#4a4f63'); px(3, 5, 2, 1, '#8b93ad'); px(8, 6, 1, 1, '#2c3040');
    px(1, 5, 1, 3, '#2c3040'); px(10, 5, 1, 3, '#2c3040'); px(2, 8, 8, 1, '#2c3040');
    px(3, 6, 1, 1, '#ff7a2a'); px(7, 6, 1, 1, '#ffb23a');       // 그을음·불씨
    // 불꽃 1px 도트 (4프레임 일렁임)
    const tt = G.t * 10 + seed * 3.7, frame = Math.floor(tt) & 3;
    const sway = [0, 1, 0, -1][frame];
    for (let rr = 0; rr < 9; rr++) {
      const k = rr / 8;
      const wob = Math.sin(tt * 1.9 + rr * 0.9 + seed) * (0.35 + k * 1.15) + sway * k * 0.85;
      const cxf = 5.5 + wob;
      const half = Math.max(0.4, 3.4 * (1 - k * 0.92) * Math.sin(Math.PI * Math.min(1, 0.32 + k * 0.82)));
      for (let i = 0; i < 11; i++) {
        const d = Math.abs(i - cxf);
        if (d > half) continue;
        let col = '#ff6a1e';
        if (d < half * 0.68) col = '#ffb23a';
        if (d < half * 0.34 && k < 0.7) col = '#fff2a0';
        if (k > 0.82) col = col === '#fff2a0' ? '#ffb23a' : '#d8481a';
        px(i, 5 - rr, 1, 1, col);
      }
    }
  } else {
    // 작은 벽걸이 횃불
    px(2, 9, 7, 1, '#15111c'); px(3, 8, 5, 1, '#4a4f63'); px(4, 9, 3, 1, '#3a3e52');
    px(4, 6, 3, 2, '#3a3e52'); px(5, 7, 1, 1, '#8b93ad');
    const tt = G.t * 11 + seed * 2.3, frame = Math.floor(tt) & 3;
    const sway = [0, 1, -1, 0][frame];
    for (let rr = 0; rr < 6; rr++) {
      const k = rr / 5;
      const cxf = 5 + Math.sin(tt * 2.1 + rr + seed) * (0.3 + k * 0.9) + sway * k * 0.7;
      const half = Math.max(0.4, 2.3 * (1 - k * 0.9) * Math.sin(Math.PI * Math.min(1, 0.36 + k * 0.8)));
      for (let i = 1; i < 10; i++) {
        const d = Math.abs(i - cxf);
        if (d > half) continue;
        let col = '#ff6a1e';
        if (d < half * 0.66) col = '#ffb23a';
        if (d < half * 0.32 && k < 0.68) col = '#fff2a0';
        px(i, 5 - rr, 1, 1, col);
      }
    }
  }
  // 날아오르는 픽셀 불티
  for (let k = 0; k < 5; k++) {
    const a = G.t * 1.6 + k * 1.15 + seed;
    const sx = Math.round(x + 5 + Math.cos(a) * (5 + (k % 3) * 2.5));
    const sy = Math.round(y - ((G.t * 7 + k * 3 + seed * 4) % 12) + Math.sin(a * 1.3) * 2);
    ctx.fillStyle = 'rgba(255,204,120,' + (0.35 + 0.3 * Math.sin(a * 2.7)).toFixed(2) + ')';
    ctx.fillRect(sx, sy, 1, 1);
  }
}
function drawFieldBg() {
  const f = LAYOUT.field;
  ctx.fillStyle = '#0b0a12';
  ctx.fillRect(f.x, f.y, f.w, f.h);
  // 캐시된 픽셀 던전 아레나 타일 (레이아웃 크기가 바뀔 때만 재생성)
  const key = f.w + 'x' + f.h;
  if (ARENA_BG.key !== key || !ARENA_BG.c) { ARENA_BG.key = key; ARENA_BG.c = buildArenaBg(f); }
  ctx.save();
  ctx.imageSmoothingEnabled = false;                     // 1px 도트를 또렷하게 (nearest)
  ctx.drawImage(ARENA_BG.c, f.x, f.y);
  ctx.restore();
  // 진영 깃발 (픽셀 스프라이트)
  const by = f.y + 4;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(SPR.banner, f.x + 6, by, 12, 16);
  ctx.globalAlpha = 0.62;
  ctx.drawImage(tintSprite(SPR.banner, '#3a6aa0', 1), f.x + 6, by, 12, 16);
  ctx.globalAlpha = 1;
  ctx.drawImage(tintSprite(SPR.banner, '#c03a3a', 1), f.x + f.w - 18, by, 12, 16);
  ctx.restore();
  // 양쪽 화로 + 벽걸이 횃불 (매 프레임 일렁이는 픽셀 불꽃)
  const H = f.h;
  drawPixelBrazier(f.x + 3, f.y + H - 34, 1, true);
  drawPixelBrazier(f.x + f.w - 17, f.y + H - 34, 2, true);
  drawPixelBrazier(f.x + 26, f.y + 5, 5, false);
  drawPixelBrazier(f.x + f.w - 36, f.y + 5, 6, false);
  // 은은하게 떠다니는 픽셀 먼지
  ctx.fillStyle = 'rgba(255,232,196,0.22)';
  for (let i = 0; i < 8; i++) {
    const sx2 = Math.round(f.x + ((arenaHash(i, 3, 41) * f.w + G.t * (2 + (i % 3))) % f.w));
    const sy2 = Math.round(f.y + 8 + arenaHash(i, 7, 43) * (f.h - 16) + Math.sin(G.t * 0.9 + i) * 3);
    ctx.fillRect(sx2, sy2, 1, 1);
  }
  // 전장 외곽 상·하단 부드러운 비네트 (픽셀 그림자 위에 얇게)
  const vt = ctx.createLinearGradient(0, f.y, 0, f.y + 12);
  vt.addColorStop(0, 'rgba(4,3,10,0.34)'); vt.addColorStop(1, 'rgba(4,3,10,0)');
  ctx.fillStyle = vt; ctx.fillRect(f.x, f.y, f.w, 12);
  const vb = ctx.createLinearGradient(0, f.y + f.h - 12, 0, f.y + f.h);
  vb.addColorStop(0, 'rgba(4,3,10,0)'); vb.addColorStop(1, 'rgba(4,3,10,0.30)');
  ctx.fillStyle = vb; ctx.fillRect(f.x, f.y + f.h - 12, f.w, 12);
  // 상단 테두리
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(f.x, f.y, f.w, 2);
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
  if (u.side === 'ally' && u.charId && CH_BY_ID[u.charId]) drawBattleAllyUnit(u);
  else drawBattleEnemyUnit(u);
  ctx.restore();
  // 준비 단계에서는 체력바 없이 깔끔한 셀 배치 화면만 (전투 시작과 동시에 표시)
  if (G.battle && G.battle.phase === 'prep' && !u.dead) return;
  // 상태 아이콘 (기절)
  if (u.stunT > 0 && !u.dead) {
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < 3; i++) {
      const a = G.t * 4 + i * 2.1;
      ctx.fillStyle = '#ffe27a';
      ctx.fillRect(u.x + Math.cos(a) * 8 - 1, u.y - (u.isBoss ? 66 : 42) + Math.sin(a) * 1.5, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // HP 바 · 마나 바
  const barW = u.isBoss ? 46 : (u.summon ? 12 : 15);
  const barH = u.isBoss ? 3 : 2;
  const by = u.y - (u.isBoss ? 62 : 42);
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
    } else if (l.kind === 'shard') {
      // 연성 파편: 청록 다이아 결정
      ctx.fillStyle = '#7fe8ff';
      ctx.beginPath(); ctx.moveTo(l.x, y - 6); ctx.lineTo(l.x + 5, y); ctx.lineTo(l.x, y + 6); ctx.lineTo(l.x - 5, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e0fbff';
      ctx.beginPath(); ctx.moveTo(l.x, y - 5); ctx.lineTo(l.x + 2, y - 1); ctx.lineTo(l.x - 1, y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2a8aa8'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(l.x, y - 6); ctx.lineTo(l.x + 5, y); ctx.lineTo(l.x, y + 6); ctx.lineTo(l.x - 5, y); ctx.closePath(); ctx.stroke();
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
function drawHUD() {
  const W = V.w;
  const hudH = LAYOUT.hud;
  panel(0, 0, W, hudH, { bg: 'rgba(10,8,16,0.95)', border: '#2e2842', inner: false });
  const info = G.mode === 'arena' ? null : stageInfo(G.stage);
  const isDungeon = G.mode === 'dungeon' && G.battle && G.battle.dungeon;
  // ── 좌: 스테이지 · 진행 ──
  txt(isDungeon ? '던전' : (G.replay && G.mode !== 'arena' ? 'S' + G.stage + '↻' : 'S' + G.stage), 5, 2, isDungeon ? 8.5 : 10, isDungeon ? (G.battle.dungeon.def.col || '#ffd76a') : '#ffd76a');
  txt('최고 ' + SAVE.best, 5 + measure(isDungeon ? '던전' : (G.replay ? 'S' + G.stage + '↻' : 'S' + G.stage), isDungeon ? 8.5 : 10) + 4, 6, 5, '#9a90b8', 'left', '600');
  if (isDungeon) {
    const d = G.battle.dungeon;
    const k = clamp(1 - G.battle.t / d.time, 0, 1);
    const bw = Math.min(56, W * 0.24);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(5, 17, bw, 2.5);
    ctx.fillStyle = k < 0.25 ? '#ff6a4a' : '#5fd3c8';
    ctx.fillRect(5, 17, Math.round(bw * k), 2.5);
    txt('남은 ' + Math.max(0, Math.ceil(d.time - G.battle.t)) + '초 · 처치 ' + d.kills, 5 + bw + 3, 15, 4.6, '#9a90b8', 'left', '600');
  } else if (G.battle && G.battle.info) {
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
  // 연성 파편 (강화 파편)
  txt('◆' + (SAVE.shards || 0), LAYOUT.portrait ? W - 5 : W - 21, 11.5, 5.8, '#7fe8ff', 'right');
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
  } else if (isDungeon) {
    const d = G.battle.dungeon, def = d.def;
    txtC(def.name, W / 2, 1, 6.5, def.col || '#ffd76a');
    txtC('웨이브 ' + Math.min(d.wave, d.waves) + '/' + d.waves + ' · 제한시간 ' + Math.ceil(d.time) + '초', W / 2, 10, 4.8, '#c0b8d4', '600');
  } else if (bossU) {
    const bw = Math.min(W - 120, 150), bx = (W - bw) / 2, by = 3;
    txtC(bossU.name, W / 2, by - 1, 6, '#ffb0a0');
    ctx.fillStyle = 'rgba(6,4,10,0.94)'; ctx.fillRect(bx - 1, by + 8, bw + 2, 6);
    ctx.fillStyle = '#2a0d10'; ctx.fillRect(bx, by + 9, bw, 4);
    const k = clamp(bossU.hp / bossU.maxHp, 0, 1);
    ctx.fillStyle = '#ff6a3a'; ctx.fillRect(bx, by + 9, Math.round(bw * k), 4);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(bx, by + 9, Math.round(bw * k), 1);
  } else if (info) {
    txtC(info.name + (G.replay ? ' · 반복 파밍' : ''), W / 2, 2, 7, G.replay ? '#8fdc6a' : '#e8e0f4');
    txtC('자동 전투 ' + (G.auto ? 'ON' : 'OFF') + ' · E~SSS+ 공명', W / 2, 11.5, 4.6, G.auto ? '#8fdc6a' : '#8a80a8', '600');
  }
  drawLeagueHud();                         // R9: 용병단 리그 등급 · 순위 · 승격 목표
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
    txt(fitText('덱 ' + SAVE.team.length + '/8', 46, 5.5), b.x + 5, b.y + 3, 5.5, '#e8e0f4');
    const gapP = 1.5;
    const bw = 24;
    let bx = b.x + b.w - 4 - (bw + gapP) * 5 + gapP;
    btn('roster', bx, b.y + 2, bw, 9, '도감', { size: 4.4 }); bx += bw + gapP;
    btn('forge', bx, b.y + 2, bw, 9, '합성', { size: 4.4 }); bx += bw + gapP;
    btn('dungeonOpen', bx, b.y + 2, bw, 9, '던전', { size: 4.4, bg: '#3a2a12', border: '#ffb84a', col: '#ffe9a0' }); bx += bw + gapP;
    btn('arena', bx, b.y + 2, bw, 9, '투기장', { size: 4.0 }); bx += bw + gapP;
    btn('speed', bx, b.y + 2, bw, 9, 'x' + G.speed, { size: 4.8, bg: '#2a2240' });
    for (let i = 0; i < 8; i++) {
      const cx = b.x + (i % cols) * cw, cy = gy + Math.floor(i / cols) * ch;
      drawBenchSlot(i, slots[i], cx, cy, cw, ch);
    }
    let x = b.x + 4;
    const y = b.y + b.h - btnH;
    const w6 = (b.w - 8 - 10) / 6;
    btn('autoEquip', x, y, w6, btnH - 1, '자동장착 ' + (SAVE.autoEquip ? 'ON' : 'OFF'), { size: 3.2, bg: SAVE.autoEquip ? '#1e3020' : '#241d36', border: SAVE.autoEquip ? '#5fbf6a' : '#4a4460', col: SAVE.autoEquip ? '#c8ffc8' : '#a89cc8' }); x += w6 + 2;
    btn('autoDeploy', x, y, w6, btnH - 1, '자동편성 ' + (SAVE.autoDeploy ? 'ON' : 'OFF'), { size: 3.2, bg: SAVE.autoDeploy ? '#1e3020' : '#241d36', border: SAVE.autoDeploy ? '#5fbf6a' : '#4a4460', col: SAVE.autoDeploy ? '#c8ffc8' : '#a89cc8' }); x += w6 + 2;
    btn('prepTimer', x, y, w6, btnH - 1, '타이머 ' + (SAVE.prepTimer !== false ? 'ON' : 'OFF'), { size: 3.2, bg: SAVE.prepTimer !== false ? '#152a36' : '#241d36', border: SAVE.prepTimer !== false ? '#5fd0d0' : '#4a4460', col: SAVE.prepTimer !== false ? '#c8f8ff' : '#a89cc8' }); x += w6 + 2;
    btn('summon', x, y, w6, btnH - 1, '소환', { size: 4.0, bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff' }); x += w6 + 2;
    btn('trainingOpen', x, y, w6, btnH - 1, '훈련소', { size: 3.6, bg: '#12303a', border: '#5fd0d0', col: '#c8f8ff' }); x += w6 + 2;
    btn('audioPanel', x, y, w6, btnH - 1, '소리 ' + Math.round(SFX.volume * 100) + '%', { size: 3.2 });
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
    btn('dungeonOpen', x, y, bw, bh, '던전', { size: 5, bg: '#3a2a12', border: '#ffb84a', col: '#ffe9a0' }); x += bw + 2;
    btn('arena', x, y, bw, bh, '투기장', { size: 4.8 });
    x = b.x + b.w - rightW; y += bh + 2;
    const w4b = (rightW - 6) / 4;
    btn('summon', x, y, w4b, bh, '✨ 소환', { size: 4.4, bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff' }); x += w4b + 2;
    btn('trainingOpen', x, y, w4b, bh, '훈련소', { size: 4.8, bg: '#12303a', border: '#5fd0d0', col: '#c8f8ff' }); x += w4b + 2;
    btn('speed', x, y, w4b, bh, 'x' + G.speed, { size: 5.2, bg: '#2a2240' }); x += w4b + 2;
    btn('autoRewardFree', x, y, w4b, bh, '가방 ' + SAVE.inv.length, { size: 4.2 });
    x = b.x + b.w - rightW; y += bh + 2;
    const w4t = (rightW - 6) / 4;
    btn('autoEquip', x, y, w4t, bh, '자동장착 ' + (SAVE.autoEquip ? 'ON' : 'OFF'), { size: 3.3, bg: SAVE.autoEquip ? '#1e3020' : '#241d36', border: SAVE.autoEquip ? '#5fbf6a' : '#4a4460', col: SAVE.autoEquip ? '#c8ffc8' : '#a89cc8' }); x += w4t + 2;
    btn('autoDeploy', x, y, w4t, bh, '자동편성 ' + (SAVE.autoDeploy ? 'ON' : 'OFF'), { size: 3.3, bg: SAVE.autoDeploy ? '#1e3020' : '#241d36', border: SAVE.autoDeploy ? '#5fbf6a' : '#4a4460', col: SAVE.autoDeploy ? '#c8ffc8' : '#a89cc8' }); x += w4t + 2;
    btn('autoUlt', x, y, w4t, bh, '자동궁 ' + (SAVE.autoUlt ? 'ON' : 'OFF'), { size: 3.3, bg: SAVE.autoUlt ? '#3a2a12' : '#241d36', border: SAVE.autoUlt ? '#ffb84a' : '#4a4460', col: SAVE.autoUlt ? '#ffe9a0' : '#a89cc8' }); x += w4t + 2;
    btn('prepTimer', x, y, w4t, bh, '타이머 ' + (SAVE.prepTimer !== false ? 'ON' : 'OFF'), { size: 3.3, bg: SAVE.prepTimer !== false ? '#152a36' : '#241d36', border: SAVE.prepTimer !== false ? '#5fd0d0' : '#4a4460', col: SAVE.prepTimer !== false ? '#c8f8ff' : '#a89cc8' });
  }
}
function drawBenchSlot(i, id, cx, cy, cw, chh) {
  const asc = id && SAVE.asc[id];
  if (!id) {
    ctx.fillStyle = 'rgba(18,15,26,0.85)';
    ctx.fillRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    ctx.strokeStyle = '#2a2438'; ctx.lineWidth = 0.6;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    txtC('+', cx + cw / 2, cy + chh / 2 - 5, 8, '#3f3654');
    IN.hot.push({ id: 'summon', x: cx, y: cy, w: cw - 2, h: chh - 2 });
    return;
  }
  const c = CH_BY_ID[id];
  const b = G.battle;
  const unit = b ? b.units.find(u => u.side === 'ally' && u.charId === id) : null;
  const manaK = unit ? clamp((unit.mana || 0) / (unit.manaMax || 100), 0, 1) : 0;
  const ready = !!(unit && !unit.dead && manaK >= 1);
  const pulse = ready ? 0.5 + 0.5 * Math.sin(G.t * 7.5 + i * 1.1) : 0;
  // 궁 READY: 카드 전체 황금빛 맥박
  if (ready) {
    ctx.fillStyle = hexA('#ffd76a', 0.12 + 0.16 * pulse);
    ctx.fillRect(cx - 0.5, cy - 0.5, cw - 1, chh - 1);
  }
  ctx.fillStyle = ready ? 'rgba(58,42,16,0.96)' : 'rgba(46,38,70,0.95)';
  ctx.fillRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
  ctx.strokeStyle = ready ? 'rgba(255,226,122,' + (0.65 + 0.35 * pulse).toFixed(2) + ')' : (asc ? '#ffe27a' : '#8c7ab8');
  ctx.lineWidth = ready ? 1.5 : 1;
  ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);

  // 칸 구성: [초상화] → [짧은 이름표] → [궁극기 게이지 바(0~100%)]
  const narrowSlot = chh < 34;
  const gaugeH = narrowSlot ? 4 : 4.6;
  const nameH = narrowSlot ? 5.6 : 6.8;
  const innerBottom = cy + chh - 1.5;
  const gaugeY = innerBottom - gaugeH - 0.8;
  const nameY = gaugeY - nameH - 0.4;
  const iconAreaH = nameY - (cy + 1) - 0.5;
  const sz = Math.max(10, Math.min(iconAreaH, cw - 9));
  drawCharIcon(id, cx + cw / 2 - sz / 2, cy + 1, sz, { bob: true, seed: i });

  // 등급 배지(좌상단) · 각성 ★ · 우상단 '정보' 아이콘(i)
  gradeBadge(cx + 2, cy + 1.5, id, 7);
  if (asc) txt('★', cx + 2.5 + gradeBadgeW(id, 7), cy + 1, 4.5, '#ffe27a');
  const ib = narrowSlot ? 7.6 : 8.4;
  const iFs = narrowSlot ? 4.6 : 5.4;
  const ix = cx + cw - 2 - ib - 0.5, iy = cy + 1.5;
  ctx.fillStyle = 'rgba(14,11,24,0.88)'; ctx.fillRect(ix, iy, ib, ib);
  ctx.strokeStyle = ready ? '#ffe27a' : '#8a7cc0'; ctx.lineWidth = 0.7;
  ctx.strokeRect(ix + 0.4, iy + 0.4, ib - 0.8, ib - 0.8);
  ctx.font = 'bold ' + iFs + 'px ' + FONT_STACK;
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = ready ? '#fff3b0' : '#d6ccf8';
  ctx.fillText('i', ix + ib / 2, iy + (ib - iFs) / 2 + 0.1);

  // 캐릭터 짧은 이름표
  ctx.fillStyle = 'rgba(8,6,14,0.78)';
  ctx.fillRect(cx + 1.5, nameY, cw - 3.5, nameH);
  const nameFs = narrowSlot ? 4.1 : 5.0;
  txtC(fitText((c && c.short) || (c && c.name) || id, cw - 5, nameFs, 'bold'), cx + cw / 2 - 0.5, nameY + (nameH - nameFs) / 2 + 0.1, nameFs, ready ? '#fff3b0' : '#f2ecff');

  // 궁극기 게이지 바
  const gx = cx + 2, gw = cw - 5;
  ctx.fillStyle = 'rgba(4,3,9,0.95)';
  ctx.fillRect(gx, gaugeY, gw, gaugeH);
  if (ready) {
    ctx.fillStyle = lighten('#ffd76a', 0.10 + 0.30 * pulse);
    ctx.fillRect(gx, gaugeY, gw, gaugeH);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.45 * pulse) + ')';
    ctx.fillRect(gx, gaugeY, gw, 1);
  } else {
    ctx.fillStyle = (unit && unit.dead) ? '#5a3a4a' : '#4f9dff';
    ctx.fillRect(gx, gaugeY, Math.round(gw * manaK), gaugeH);
    if (manaK > 0) { ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(gx, gaugeY, Math.round(gw * manaK), 0.8); }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 0.5;
  ctx.strokeRect(gx - 0.5, gaugeY - 0.5, gw + 1, gaugeH + 1);

  // 궁 READY 리본 (게이지 100%)
  if (ready) {
    const rfs = narrowSlot ? 4.5 : 5.4;
    const rh = narrowSlot ? 6.8 : 7.8;
    const rw = Math.min(cw - 3, measure('궁 READY', rfs, 'bold') + 4.5);
    const rx = cx + cw / 2 - rw / 2 - 0.5, ry = nameY - rh - 1.4;
    ctx.fillStyle = 'rgba(255,226,122,' + (0.84 + 0.16 * pulse) + ')';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = '#fff7d0'; ctx.lineWidth = 0.6;
    ctx.strokeRect(rx + 0.3, ry + 0.3, rw - 0.6, rh - 0.6);
    ctx.font = 'bold ' + rfs + 'px ' + FONT_STACK;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#2a1606';
    ctx.fillText('궁 READY', rx + rw / 2, ry + (rh - rfs) / 2 + 0.2);
  }

  if (SAVE.newChars[id]) drawNewBadge(cx + cw - 2 - 16, ready ? cy + 10.5 : nameY - 9, 7);

  // 클릭: 궁 READY 카드 = 궁극기 발동 · 일반 카드 = 상세창 · 우상단 i = 항상 상세창
  IN.hot.push(ready
    ? { id: 'ult_' + id, x: cx, y: cy, w: cw - 2, h: chh - 2, data: id }
    : { id: 'charSlot', x: cx, y: cy, w: cw - 2, h: chh - 2, data: id });
  IN.hot.push({ id: 'charSlot', x: ix - 1, y: iy - 1, w: ib + 2, h: ib + 2, data: id });
}
/* R9: 덱 바 카드 호버 툴팁 — 성격 · 특성 · 패시브를 한눈에 */
function drawBenchTooltip() {
  if (!IN.hover || isOverlayOpen() || G.modal || G.screen !== 'battle') return;
  let slot = null;
  for (const b of IN.hotPrev) {
    if (b.id !== IN.hover) continue;
    if (b.y >= LAYOUT.bench.y - 2) slot = b;
  }
  if (!slot) return;
  let id = slot.data || null;
  if (!id && typeof slot.id === 'string' && slot.id.indexOf('ult_') === 0) id = slot.id.slice(4);
  if (!id || !CH_BY_ID[id]) return;
  const c = CH_BY_ID[id];
  const tr = (typeof traitOf === 'function') ? traitOf(id) : null;
  const cw = Math.min(V.w - 8, 132), ch = 27;
  const x0 = clamp(Math.round(slot.x + (slot.w || 0) / 2 - cw / 2), 4, V.w - cw - 4);
  const y0 = Math.max(LAYOUT.hud + 2, LAYOUT.bench.y - ch - 2);
  panel(x0, y0, cw, ch, { bg: 'rgba(10,8,20,0.97)', border: tr ? tr.col : '#7c6aa8', inner: false });
  txt(fitText(c.name, cw - 8, 5.2), x0 + 4, y0 + 2, 5.2, '#f0eaff');
  if (tr) {
    txt(fitText('성격 · ' + tr.name + ' — ' + tr.desc, cw - 8, 4.2, '600'), x0 + 4, y0 + 9.2, 4.2, tr.col, 'left', '600');
  }
  txt(fitText('패시브 · ' + c.passive.name + ' — ' + c.passive.desc, cw - 8, 4.0, '600'), x0 + 4, y0 + 15.8, 4.0, '#cdc4e2', 'left', '600');
  txt('클릭 → 상세창', x0 + cw - 4, y0 + 21.4, 3.6, '#8a80a8', 'right', '600');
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
  const newN = CHARS.filter(c => SAVE.newChars && SAVE.newChars[c.id] && gradeOf(c.id) != null).length;
  txt('영웅 도감 · 소환', px + 8, py + 4, 8, '#ffd76a');
  // NEW 요약 배지 (방금 뽑은 캐릭터 수)
  if (newN > 0) {
    const pu = 0.65 + 0.35 * Math.sin(G.t * 6.4);
    const nx = px + 8 + measure('영웅 도감 · 소환', 8) + 5;
    ctx.fillStyle = 'rgba(255,90,60,0.92)'; ctx.fillRect(nx, py + 4, 30, 9);
    ctx.strokeStyle = 'rgba(255,226,122,' + (0.6 + 0.4 * pu) + ')'; ctx.lineWidth = 1;
    ctx.strokeRect(nx - 1, py + 3, 32, 11);
    txtC('NEW ' + newN, nx + 15, py + 5.6, 5.2, '#fffbe0');
  }
  txt('보유 ' + ownedN + '/30 · 발견 ' + seenN + '/30 · 정수 ' + (SAVE.essence || 0), px + 8, py + 15, 5.4, '#a89cc8', 'left', '600');
  txt('★출전중 = 현재 파티', px + pw - 22, py + 15, 4.4, '#8ff7ff', 'right', '600');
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
    const isNew = owned && !!(SAVE.newChars && SAVE.newChars[c.id]);
    const deployed = SAVE.team.includes(c.id);
    ctx.fillStyle = owned ? 'rgba(34,28,50,0.95)' : 'rgba(14,12,22,0.9)';
    ctx.fillRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    if (owned) { ctx.fillStyle = hexA(GRADES[g].col, 0.12); ctx.fillRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2); }
    if (!isNew) {
      ctx.strokeStyle = owned ? (asc ? '#ffe27a' : GRADES[g].col) : '#241f34';
      ctx.lineWidth = owned ? 1 : 0.6;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 2, chh - 2);
    }
    if (!seen) {
      const sz = Math.min(chh - 9, cw - 6);
      ctx.globalAlpha = 0.9;
      drawCharIcon(c.id, cx + cw / 2 - sz / 2, cy + 1, sz, { silhouette: true });
      ctx.globalAlpha = 1;
      txtC('???', cx + cw / 2, cy + chh - 9, 5.5, '#6a6088');
    } else {
      // 보유/발견 캐릭터는 HD 스탠딩 일러스트 썸네일
      drawStanding(c.id, cx + cw / 2, cy + 1.5 + (chh - 4) / 2, cw - 4, chh - 4, { glow: owned ? GRADES[g].col : null, alpha: owned ? 1 : 0.55 });
      if (owned) gradeBadge(cx + 2, cy + 1.5, c.id, 8);
      else txtC('미보유', cx + cw / 2, cy + chh - 8.5, 4.4, '#7a7098', '600');
      if (asc) txt('★', cx + cw - 7, cy + 1.5, 5, '#ffe27a');
      const st = SAVE.stars[c.id] || 0;
      if (st > 0) txt('+' + st, cx + cw - 2, cy + chh - 9, 4.4, '#ffd76a', 'right', '600');
    }
    // [출전중] 컬러 배지 — 현재 파티에 들어간 캐릭터
    if (owned && deployed) {
      const tw = Math.min(cw - 4, 26), th = 8.6;
      const tx = cx + 2, ty = cy + chh - 1 - th - 2;
      const tg = ctx.createLinearGradient(tx, 0, tx + tw, 0);
      tg.addColorStop(0, '#1e8a5a'); tg.addColorStop(1, '#2fc4b0');
      ctx.fillStyle = tg; ctx.fillRect(tx, ty, tw, th);
      ctx.strokeStyle = '#c8fff0'; ctx.lineWidth = 0.8; ctx.strokeRect(tx + 0.4, ty + 0.4, tw - 0.8, th - 0.8);
      txtC('출전중', tx + tw / 2, ty + 1.9, 4.4, '#ffffff');
    }
    if (isNew) {
      drawNewGlow(cx, cy, cw - 2, chh - 2, G.t + i);
      drawNewBadge(cx + cw - 2 - 16, cy + chh - 13, 7);
    }
    IN.hot.push({ id: owned ? 'charSlot' : (seen ? 'charSlot' : 'charLocked'), x: cx, y: cy, w: cw - 2, h: chh - 2, data: c.id, fromRoster: true });
  });
}

/* ═════════ 소환 결과 (가챠 리빌) ═════════ */
function drawGacha() {
  const g = G.gacha; if (!g) return;
  const W = V.w, H = V.h;
  const t = g.t;
  ctx.fillStyle = 'rgba(4,3,8,' + Math.min(0.95, t * 4) + ')'; ctx.fillRect(0, 0, W, H);
  const n = g.results.length;
  const cols = n > 1 ? (W < 300 ? 3 : Math.min(5, n)) : 1;
  const rows = Math.ceil(n / cols);
  const best = g.results.reduce((m, r) => Math.max(m, r.grade), 0);
  const gcol = GRADES[best].col;
  // 배경 광휘
  const g1 = ctx.createRadialGradient(W / 2, H * 0.42, 4, W / 2, H * 0.42, Math.max(W, H) * 0.62);
  g1.addColorStop(0, hexA(gcol, 0.38 * Math.min(1, t * 3)));
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
  txtC('영혼 소환', W / 2, Math.max(4, H * 0.045), n > 1 ? 9.5 : 11, '#ffd76a');
  txtC(g.n + '회 · 등급 E ~ SSS+', W / 2, Math.max(4, H * 0.045) + 12, 5, '#c0b8d4', '600');
  const top = Math.max(4, H * 0.045) + 24;
  const btnArea = 30;
  const cw = Math.min(n > 1 ? 86 : 114, (W - 14) / cols);
  const chh = Math.min(cw * 1.34, (H - top - btnArea) / rows);
  const totalW = cols * cw, totalH = rows * chh;
  const ox = (W - totalW) / 2, oy = top;
  g.results.forEach((r, i) => {
    const k = clamp((t - 0.12 - i * 0.06) * 3.2, 0, 1);
    if (k <= 0) return;
    const cx = ox + (i % cols) * cw, cy = oy + Math.floor(i / cols) * chh;
    const c = CH_BY_ID[r.charId]; if (!c) return;
    const gd = GRADES[r.grade];
    const isBig = r.grade >= 4;
    ctx.save();
    ctx.globalAlpha = k;
    const scale = 0.86 + 0.14 * k + (isBig ? 0.04 * Math.sin(t * 9 + i) : 0);
    ctx.translate(cx + cw / 2, cy + chh / 2);
    ctx.scale(scale, scale);
    const bx = -cw / 2 + 2, by = -chh / 2 + 2, bw2 = cw - 4, bh2 = chh - 4;
    // 카드 배경 (등급 컬러 그라데이션 + 광휘)
    ctx.fillStyle = 'rgba(16,12,28,0.97)'; ctx.fillRect(bx, by, bw2, bh2);
    const bg = ctx.createLinearGradient(0, by, 0, by + bh2);
    bg.addColorStop(0, hexA(gd.col, 0.46)); bg.addColorStop(0.42, hexA(gd.col, 0.16)); bg.addColorStop(1, 'rgba(14,10,24,0.98)');
    ctx.fillStyle = bg; ctx.fillRect(bx, by, bw2, bh2);
    ctx.strokeStyle = gd.col; ctx.lineWidth = isBig ? 2.2 : 1.4;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw2 - 1, bh2 - 1);
    if (isBig) {
      ctx.strokeStyle = hexA('#ffffff', 0.35 + 0.25 * Math.sin(t * 8 + i)); ctx.lineWidth = 0.9;
      ctx.strokeRect(bx + 2, by + 2, bw2 - 4, bh2 - 4);
    }
    // 스탠딩 일러스트 (HD · 카드 안에 딱 맞게)
    const artTop = by + 12, artH = bh2 - 26;
    drawStanding(r.charId, 0, artTop + artH / 2, bw2 - 8, artH, { glow: gd.col });
    // 이름
    wrapLines(c.name, bw2 - 6, 4.2).slice(0, 2).forEach((ln, li) => txtC(ln, 0, by + bh2 - 12 + li * 5.2, 4.2, '#f0eaff'));
    if (r.dup) {
      const tag = r.upgraded ? '등급↑' : '중복 +' + (r.star || 0) + '★';
      const tw2 = tag.length * 3.4;
      ctx.fillStyle = 'rgba(8,6,14,0.92)';
      ctx.fillRect(-tw2 / 2, by + 2, tw2, 6);
      ctx.fillStyle = r.upgraded ? '#8fdc6a' : '#ffd76a';
      ctx.font = 'bold 4.2px ' + FONT_STACK; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(tag, 0, by + 2.6);
    }
    // R9: 성격 · 특성 태그 (카드 우상단)
    const trc = (typeof traitOf === 'function') ? traitOf(r.charId) : null;
    if (trc) {
      const tfs2 = n > 1 ? 3.5 : 4.2;
      const ttw = measure(trc.name, tfs2, 'bold') + 3;
      ctx.fillStyle = 'rgba(8,6,14,0.86)'; ctx.fillRect(bx + bw2 - ttw - 1, by + 2, ttw, tfs2 + 2.2);
      ctx.fillStyle = trc.col; ctx.fillRect(bx + bw2 - ttw - 1, by + 2, 1, tfs2 + 2.2);
      txt(trc.name, bx + bw2 - ttw + 0.2, by + 3, tfs2, trc.col, 'left', 'bold');
    }
    ctx.restore();
    // R9: 첫 카드에 짧은 픽셀 말풍선 (성격 대사)
    if (i === 0 && k > 0.55) {
      const tr0 = (typeof traitOf === 'function') ? traitOf(r.charId) : null;
      const line = (tr0 && tr0.line) || ((typeof TRAIT_SAYS !== 'undefined' && TRAIT_SAYS[0]) || '오늘도 이깁시다!');
      const bfs = n > 1 ? 3.4 : 4.0;
      const bw3 = Math.min(cw - 8, measure(line, bfs, 'bold') + 6), bh3 = bfs + 4;
      const bxx = cx + cw / 2 - bw3 / 2, byy = cy + chh - bh3 - (n > 1 ? 18 : 16);
      ctx.save(); ctx.globalAlpha = Math.min(1, (t - 0.55) * 3);
      ctx.fillStyle = 'rgba(4,3,8,0.62)'; ctx.fillRect(bxx, byy, bw3, bh3);
      ctx.fillStyle = (tr0 && tr0.col) || '#ffe27a'; ctx.fillRect(bxx, byy, bw3, 0.8); ctx.fillRect(bxx, byy + bh3 - 0.8, bw3, 0.8);
      ctx.font = 'bold ' + bfs + 'px ' + FONT_STACK; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = '#fff7e2'; ctx.fillText(fitText(line, bw3 - 4, bfs, 'bold'), cx + cw / 2, byy + (bh3 - bfs) / 2);
      ctx.restore();
    }
    // ── 큼직한 등급 배지 [B급]/[S급]/[SSS+] — 카드 상단 중앙에 또렷하게 ──
    if (k > 0.45) {
      const bsz = n > 1 ? clamp(cw * 0.16, 7.5, 10.5) : 14;
      drawGradeBigBadge(cx + cw / 2, cy + (n > 1 ? 9 : 10), r.grade, bsz, t + i);
      drawNewBadge(cx + 4, cy + (n > 1 ? 15.5 : 17), n > 1 ? clamp(cw * 0.1, 5.4, 6.4) : 7.2);
    }
  });
  if (t > 0.45) {
    const y = Math.min(H - 19, oy + totalH + 2);
    const bw = Math.min(84, (W - 24) / 3);
    btn('gachaOk', W / 2 - bw - 22, y, bw, 15, '확인', { size: 6.5, bg: '#2a2040', border: gcol });
    btn('gachaAgain', W / 2 + 2, y, bw, 15, '한 번 더', { size: 6, bg: '#3a2050', border: '#b26bf0', col: '#f0e0ff' });
    if (G.gacha.n === 1) btn('summon10', W / 2 + bw + 24, y, bw - 20, 15, '10회', { size: 5.5, bg: '#2a1a40', border: '#ffd76a', col: '#fff0b0' });
    txtC('NEW는 도감에서 직접 확인할 때까지 유지됩니다', W / 2, Math.min(H - 2, y + 16), 4.2, '#9a90b8', '600');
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
/* ═════════ 모달: 종이인형(Paper-doll) 캐릭터 장비창 ═════════ */
/* 종이인형 장비창 슬롯 스타일: 슬롯별 고유 색 · 대표 아이콘 · 짧은 이름 */
const SLOT_UI = {
  weapon:    { col: '#ff9a6a', icon: 'sword', short: '무기', long: '무기' },
  armor:     { col: '#8fb8ff', icon: 'armor', short: '방어', long: '방어구' },
  accessory: { col: '#ffd76a', icon: 'ring',  short: '장신', long: '장신구' },
  resonance: { col: '#c39bff', icon: 'gem',   short: '공명', long: '공명석' },
  relic:     { col: '#7fe8ff', icon: 'grail', short: '유물', long: '유물' }
};
const SLOT_ICON_CACHE = {};
function slotIconSprite(slot) {
  if (SLOT_ICON_CACHE[slot]) return SLOT_ICON_CACHE[slot];
  const st = SLOT_UI[slot] || SLOT_UI.weapon;
  const col = st.col;
  const pal = { '1': lighten(col, 0.62), '2': col, '3': darken(col, 0.32), '4': '#ffe27a', '5': '#6b4326', '6': lighten(col, 0.35) };
  const rows = st.icon === 'sword' ? WEAPON_ROWS.sword : (ITEM_ROWS[st.icon] || ITEM_ROWS.ring);
  const spr = outlineOf(makeSprite(rows, pal, 16), '#07060c');
  SLOT_ICON_CACHE[slot] = spr;
  return spr;
}
function charStatSummary(c, syn) {
  const asc = !!SAVE.asc[c.id];
  const gm = gradeMul(c.id);
  const eb = equipBonus(c.id);
  const starN = Math.min(20, SAVE.stars[c.id] || 0);
  const starMul = 1 + 0.03 * starN;
  const tb = trainingBonus(), cb = collectionBonus();
  const trm = (typeof traitBonusOf === 'function') ? traitBonusOf(c.id) : { hpMul: 1, atkMul: 1, critAdd: 0 };   // R9 성격·특성 반영
  const hpV = Math.round((c.hp * syn.maxHp * gm * (asc ? 1.08 : 1) + eb.hp) * (1 + (eb.hpPct || 0)) * starMul * tb.hp * cb.hp * trm.hpMul);
  const atkV = Math.round((c.atk * gm + eb.atk * syn.gear * gm) * syn.atk * (c.range > 40 ? syn.ranged : 1) * (asc ? 1.1 : 1) * (eb.sig ? 1.05 : 1) * (1 + (eb.atkPct || 0)) * starMul * tb.atk * cb.atk * trm.atkMul);
  const critV = Math.round((0.06 + syn.crit + eb.crit + tb.crit + cb.crit + trm.critAdd) * 100);
  return { hpV, atkV, critV };
}
function drawCharModal(charId) {
  const W = V.w, H = V.h;
  const c = CH_BY_ID[charId] || CHARS[0];
  const asc = !!SAVE.asc[c.id];
  const gidx = gradeOf(c.id);
  const gcol = gidx == null ? '#6a6088' : GRADES[gidx].col;
  ctx.fillStyle = 'rgba(6,4,12,0.84)'; ctx.fillRect(0, 0, W, H);
  const narrow = W < 300;
  const pw = narrow ? Math.min(W - 6, 190) : Math.min(W - 8, 462);
  const ph = narrow ? Math.min(H - 6, 404) : Math.min(H - 6, 294);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  // 다크 판타지 패널 + 등급 광휘
  panel(px, py, pw, ph, { bg: 'rgba(12,10,22,0.97)', border: gcol });
  const gl = ctx.createRadialGradient(px + pw / 2, py + ph * 0.36, 4, px + pw / 2, py + ph * 0.36, pw * 0.56);
  gl.addColorStop(0, hexA(gcol, 0.17)); gl.addColorStop(1, hexA(gcol, 0));
  ctx.fillStyle = gl; ctx.fillRect(px + 1, py + 1, pw - 2, ph - 2);

  // ── 헤더 ──
  const headH = narrow ? 24 : 28;
  let nameX = px + 7;
  if (gidx != null) {
    const glabel = GRADES[gidx].l, bh = narrow ? 11 : 13;
    const bw = bh * 0.85 + Math.max(0, glabel.length - 1) * bh * 0.85 * 0.55;
    ctx.fillStyle = gcol; ctx.fillRect(px + 6, py + 3, bw, bh);
    const fs = glabel.length > 2 ? bh * 0.48 : bh * 0.66;
    txtC(glabel, px + 6 + bw / 2, py + 3 + (bh - fs) / 2, fs, '#0d0a16');
    nameX = px + 6 + bw + 4;
  }
  btn('close', px + pw - 17, py + 2, 13, 11, 'X', { bg: '#3a2030', border: '#a06a80' });
  const starN = Math.min(20, SAVE.stars[c.id] || 0);
  const dispName = (asc && c.hidden ? c.hidden.name : c.name);
  txt(fitText(dispName + (asc ? ' ★' : '') + (starN ? ' +' + starN + '★' : ''), px + pw - 22 - nameX, narrow ? 8 : 9.5), nameX, py + 3, narrow ? 8 : 9.5, asc ? '#ffe9a0' : '#f0eaff');
  const sp = c.species && SPECIES[c.species];
  const tr = (typeof traitOf === 'function') ? traitOf(c.id) : null;           // R9: 성격·특성
  const trCol = tr ? tr.col : '#ffe27a';
  const hdr2Y = py + (narrow ? 16 : 17), hdr2Fs = narrow ? 4.8 : 5.4;
  const tfs = narrow ? 4.6 : 5.0;
  const trChipW = tr ? (measure(tr.name, tfs, 'bold') + 6) : 0;
  txt(fitText('Lv.' + charLevel(c.id) + ' · ' + c.role + ' · ' + c.tag + (sp ? ' · ' + sp.name : ''), pw - 14 - (tr ? trChipW + 3 : 0), hdr2Fs), px + 7, hdr2Y, hdr2Fs, sp ? sp.col : '#8ff7ff', 'left', '600');
  if (tr) {
    // 우상단 성격 배지 (특성 컬러 칩)
    const tx2 = px + pw - 6 - trChipW, ty2 = py + (narrow ? 15.2 : 15.8);
    ctx.fillStyle = trCol; ctx.fillRect(tx2, ty2, trChipW, narrow ? 7.6 : 8.4);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(tx2, ty2, trChipW, 0.8);
    txtC(tr.name, tx2 + trChipW / 2, ty2 + 0.7, tfs, '#16121f');
  }

  const syn = synergyBonus(SAVE.team.filter(id => CH_BY_ID[id]));
  const stv = charStatSummary(c, syn);
  const footH = 11;
  const detH = narrow ? 88 : Math.min(90, Math.max(84, Math.round(ph * 0.31)));
  const bagHN = narrow ? 72 : 0;
  const midH = narrow ? (ph - headH - detH - bagHN - footH - 10) : (ph - headH - detH - footH - 4);
  const my = py + headH;

  const colW = narrow ? 33 : 82;
  const colL = px + 5, colR = px + pw - 5 - colW;
  const cx0 = colL + colW + 3, cxW = colR - 3 - cx0;
  const scx = cx0 + cxW / 2;

  // ── 슬롯 그리기 헬퍼 (선명한 슬롯 아이콘 + 밝은 슬롯명 배지 + 등급 컬러 테두리) ──
  const drawSlot = (slot, x, y, w, h) => {
    const it = equippedItem(c.id, slot);
    const sel = UI.slotSel === slot && !UI.skillSel;
    const st = SLOT_UI[slot] || SLOT_UI.weapon;
    const slotCol = st.col;
    const rarCol = it ? RAR[it.rarity].col : slotCol;
    ctx.fillStyle = sel ? hexA(rarCol, 0.30) : (it ? hexA(rarCol, 0.14) : 'rgba(26,22,42,0.96)');
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = it ? hexA(rarCol, 0.10) : hexA(slotCol, 0.06);
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    // 테두리: 선택 = 황금 · 장비 = 등급 컬러(굵게) · 빈칸 = 슬롯 컬러(옅게)
    ctx.strokeStyle = sel ? '#ffe27a' : (it ? rarCol : hexA(slotCol, 0.6));
    ctx.lineWidth = sel ? 1.8 : (it ? 1.5 : 0.9);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    // 밝은 슬롯명 배지 (슬롯 컬러 배경 + 어두운 글씨)
    const label = narrow ? st.short : st.long;
    const bfs = narrow ? 4.3 : 4.5;
    const bw2 = Math.min(w - 4, measure(label, bfs, 'bold') + 5);
    const bh2 = narrow ? 7.4 : 8.4;
    const bx = x + 2.5, by = y + 2;
    ctx.fillStyle = slotCol;
    ctx.fillRect(bx, by, bw2, bh2);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(bx, by, bw2, 0.8);
    txtC(label, bx + bw2 / 2, by + (bh2 - bfs) / 2 + 0.1, bfs, '#14101f');
    if (narrow) {
      const isz = 15;
      if (it) {
        ctx.drawImage(getItemSpriteO(it), x + (w - isz) / 2, y + 10.5, isz, isz);
        if (it.plus) txtC('+' + it.plus, x + w / 2, y + h - 7.2, 4.4, '#ffe27a');
      } else {
        ctx.globalAlpha = 0.55;
        ctx.drawImage(slotIconSprite(slot), x + (w - isz) / 2, y + 10.5, isz, isz);
        ctx.globalAlpha = 1;
        txtC('빈칸', x + w / 2, y + h - 7.2, 3.9, '#a99fd0', '600');
      }
    } else if (it) {
      ctx.drawImage(getItemSpriteO(it), x + 3, y + 11, 16, 16);
      txt(fitText(it.name, w - 27, 4.3), x + 21.5, y + 10.4, 4.3, RAR[it.rarity].col);
      txt(fitText(itemStatText(it, c.id), w - 27, 3.8, '600'), x + 21.5, y + 18.2, 3.8, '#dcd3f0', 'left', '600');
      if (it.plus) txt('+' + it.plus, x + w - 3, y + 2, 5.4, '#ffe27a', 'right');
    } else {
      ctx.globalAlpha = 0.6;
      ctx.drawImage(slotIconSprite(slot), x + 3, y + 11, 16, 16);
      ctx.globalAlpha = 1;
      txt('비어 있음', x + 22, y + 14.5, 4.4, '#b3a9d2', 'left', '600');
    }
    IN.hot.push({ id: 'slotSel', x, y, w, h, data: slot });
  };

  // ── 좌측 세로 열: 무기 · 방어구 · 장신구 + 진형/출전/방출 ──
  const slotH = narrow ? 34 : Math.min(30, Math.floor((midH - 48) / 3));
  const slotGap = 2;
  const leftSlots = ['weapon', 'armor', 'accessory'];
  leftSlots.forEach((sl, i) => drawSlot(sl, colL, my + i * (slotH + slotGap), colW, slotH));
  let ly = my + 3 * (slotH + slotGap) + 2;
  const rowKey = rowOf(c.id);
  const rdef = ROWS[rowKey];
  const rowH = narrow ? 14 : 16;
  btn('rowToggle', colL, ly, colW, rowH, narrow ? rdef.name : rdef.name + ' ▸', { size: narrow ? 4.8 : 5.4, bg: hexA(rdef.col, 0.2), border: rdef.col, col: rdef.col });
  ly += rowH + 2;
  const deployed = SAVE.team.includes(c.id);
  btn('deploy_' + c.id, colL, ly, colW, 13, deployed ? '출전 해제' : '출전', { size: narrow ? 4.4 : 5.0, bg: deployed ? '#3a2030' : '#1e2c40', border: deployed ? '#c06a7a' : '#6aa8ff', col: deployed ? '#ffd0d0' : '#cfe6ff', disabled: !deployed && SAVE.team.length >= 8 });
  ly += 15;
  btn('release_' + c.id, colL, ly, colW, 12, '방출', { size: narrow ? 4.4 : 4.8, bg: '#2a1018', border: '#8a3a48', col: '#ffb0b0' });

  // ── 우측 세로 열: 공명석 · 유물 + 특성 · 시너지 ──
  const rightSlots = ['resonance', 'relic'];
  rightSlots.forEach((sl, i) => drawSlot(sl, colR, my + i * (slotH + slotGap), colW, slotH));
  let ry2 = my + 2 * (slotH + slotGap) + 2;
  const restH = my + midH - (narrow ? 23 : 0) - ry2;
  const passH = Math.round((restH - 2) * (narrow ? 0.42 : 0.48));
  panel(colR, ry2, colW, passH, { bg: 'rgba(20,16,34,0.92)', border: '#4a4268', inner: false });
  // R9: 성격 · 특성 (소폭 스탯 보정) + 고유 패시브
  txt('성격 · ' + (tr ? tr.name : '-'), colR + 3, ry2 + 2, narrow ? 3.9 : 4.3, trCol);
  wrapLines(tr ? tr.desc : '', colW - 6, narrow ? 3.7 : 4.0).slice(0, 2).forEach((ln, i) => txt(ln, colR + 3, ry2 + (narrow ? 8.0 : 8.8) + i * (narrow ? 4.4 : 4.8), narrow ? 3.7 : 4.0, '#f0e6ff', 'left', '600'));
  const divY = ry2 + (narrow ? 16.8 : 18.4);
  ctx.fillStyle = 'rgba(120,108,160,0.5)'; ctx.fillRect(colR + 3, divY, colW - 6, 0.6);
  txt('특성 · ' + c.passive.name, colR + 3, divY + 1.2, narrow ? 3.8 : 4.1, '#8ff7ff');
  wrapLines(c.passive.desc, colW - 6, narrow ? 3.7 : 4.0).slice(0, narrow ? 3 : 2).forEach((ln, i) => txt(ln, colR + 3, divY + (narrow ? 6.8 : 7.4) + i * (narrow ? 4.5 : 4.9), narrow ? 3.7 : 4.0, '#cdc4e2', 'left', '600'));
  const synY = ry2 + passH + 2;
  const synH = restH - passH - 2;
  panel(colR, synY, colW, synH, { bg: 'rgba(24,18,38,0.95)', border: '#5a4c80', inner: false });
  const roleN = syn.roleCounts[c.role] || 0;
  const spN = syn.speciesCounts[c.species] || 0;
  const rRole = (ROLE_SYNERGY[c.role] || null);
  const rSp = (SPECIES[c.species] || null);
  const actR = syn.roleSyn.find(x => x.role === c.role);
  const actS = syn.speciesSyn.find(x => x.species === c.species);
  const rRoleOn = !!actR, rSpOn = !!actS;
  const actN = (actR ? 1 : 0) + (actS ? 1 : 0);
  // 시너지 헤더 (금색 배지 바 + 활성 수)
  ctx.fillStyle = hexA('#ffd76a', 0.2);
  ctx.fillRect(colR + 1, synY + 1, colW - 2, narrow ? 7.4 : 8.4);
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(colR + 1, synY + (narrow ? 8.1 : 9.1), colW - 2, 0.8);
  txt('시너지', colR + 3, synY + 1.8, narrow ? 4.1 : 4.6, '#ffe27a');
  if (!narrow) txt(actN ? '활성 ' + actN : '미달성', colR + colW - 3, synY + 2.4, 3.8, actN ? '#b8ffb0' : '#c9bfe0', 'right', '600');
  const synFs = narrow ? 3.9 : 4.2;
  const effFs = narrow ? 3.8 : 4.1;
  const effLH = narrow ? 4.7 : 5.1;
  let sy = synY + (narrow ? 10.6 : 12);
  // ── 직업 시너지 ──
  const roleNeed = rRole ? rRole.tiers.filter(t => roleN < t)[0] : null;
  const roleTxt = narrow
    ? c.role + ' ' + roleN + (rRoleOn ? ' ✔' : (roleNeed ? '/' + roleNeed : ''))
    : ('직업 ' + c.role + ' ' + roleN + '명' + (rRoleOn ? ' ✔' : (roleNeed ? ' · ' + roleNeed + '명 필요' : '')));
  if (rRoleOn) {
    ctx.fillStyle = hexA(rRole ? rRole.col : '#ff9a7a', 0.18 + 0.06 * Math.sin(G.t * 5));
    ctx.fillRect(colR + 2, sy - 0.8, colW - 4, synFs + 2.2);
  }
  txt(fitText(roleTxt, colW - 6, synFs), colR + 3, sy, synFs, rRoleOn ? '#fff6c8' : '#d4cbec', 'left', '600'); sy += narrow ? 5.2 : 5.8;
  if (actR && rRole) {
    const allL = wrapLines(rRole.desc[actR.tier - 1], colW - 8, effFs);
    const lines = allL.slice(0, 2);
    if (allL.length > 2) lines[1] = fitText(lines[1] + ' …', colW - 8, effFs);
    const dcol = lighten(rRole.col, 0.34);
    lines.forEach((ln, i) => txt(ln, colR + 4.5, sy + i * effLH, effFs, dcol, 'left', 'bold'));
    sy += effLH * lines.length;
  }
  // ── 종족 시너지 ──
  const spNeed = rSp ? rSp.tiers.filter(t => spN < t)[0] : null;
  const spTxt = narrow
    ? (sp ? sp.name : '-') + ' ' + spN + (rSpOn ? ' ✔' : (spNeed ? '/' + spNeed : ''))
    : ('종족 ' + (sp ? sp.name : '-') + ' ' + spN + '명' + (rSpOn ? ' ✔' : (spNeed ? ' · ' + spNeed + '명 필요' : '')));
  if (rSpOn) {
    ctx.fillStyle = hexA(rSp ? rSp.col : '#8ff7ff', 0.18 + 0.06 * Math.sin(G.t * 5));
    ctx.fillRect(colR + 2, sy - 0.8, colW - 4, synFs + 2.2);
  }
  txt(fitText(spTxt, colW - 6, synFs), colR + 3, sy, synFs, rSpOn ? '#e8fff6' : '#d4cbec', 'left', '600'); sy += narrow ? 5.4 : 5.8;
  if (actS && rSp) {
    const allL = wrapLines(rSp.desc[actS.tier - 1], colW - 8, effFs);
    const lines = allL.slice(0, 2);
    if (allL.length > 2) lines[1] = fitText(lines[1] + ' …', colW - 8, effFs);
    const dcol = lighten(rSp.col, 0.34);
    lines.forEach((ln, i) => txt(ln, colR + 4.5, sy + i * effLH, effFs, dcol, 'left', 'bold'));
  }

  // ── 가운데: HD 스탠딩 일러스트 + 발판 + 좌우 화살표 ──
  const stripRes = narrow ? 20 : 28;
  const standH = midH - stripRes;
  // 다크 판타지 원형 발판(마법진)
  const pedY = my + standH - (narrow ? 8 : 9);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const rr = (cxW * (0.30 - i * 0.06)) * (1 + 0.02 * Math.sin(G.t * 2.4 + i));
    ctx.strokeStyle = hexA(gcol, 0.34 - i * 0.08); ctx.lineWidth = 1.2 - i * 0.25;
    ctx.beginPath(); ctx.ellipse(scx, pedY, rr, rr * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const pedG = ctx.createRadialGradient(scx, pedY, 2, scx, pedY, cxW * 0.42);
  pedG.addColorStop(0, hexA(gcol, 0.3)); pedG.addColorStop(1, hexA(gcol, 0));
  ctx.fillStyle = pedG;
  ctx.beginPath(); ctx.ellipse(scx, pedY, cxW * 0.42, cxW * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // 스탠딩 (HD 일러스트 · 투명 컷아웃 · 박스 중앙 기준)
  drawStanding(c.id, scx, my + standH / 2, cxW - (narrow ? 6 : 18), standH, { glow: gcol, aura: asc ? '#ffd76a' : null });
  // 좌우 화살표
  const arrowW = narrow ? 12 : 18, arrowH = narrow ? 24 : 30;
  btn('charPrev', cx0 - 1, my + standH / 2 - arrowH / 2, arrowW, arrowH, '‹', { size: narrow ? 9 : 11, bg: 'rgba(20,16,34,0.82)', border: '#7c6aa8' });
  btn('charNext', cx0 + cxW - arrowW + 1, my + standH / 2 - arrowH / 2, arrowW, arrowH, '›', { size: narrow ? 9 : 11, bg: 'rgba(20,16,34,0.82)', border: '#7c6aa8' });
  // 이름 / 레벨 / 총 전투력 오버레이 (상단 중앙)
  const infoH = narrow ? 20 : 23;
  ctx.fillStyle = 'rgba(8,6,16,0.74)'; ctx.fillRect(cx0 + 2, my, cxW - 4, infoH);
  ctx.strokeStyle = hexA(gcol, 0.6); ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(cx0 + 12, my + infoH); ctx.lineTo(cx0 + cxW - 12, my + infoH); ctx.stroke();
  txtC(fitText(dispName + (asc ? ' ★' : ''), cxW - 10, narrow ? 8 : 9), scx, my + 1, narrow ? 8 : 9, asc ? '#ffe9a0' : '#f0eaff');
  txtC('Lv.' + charLevel(c.id) + '  ·  전투력 ' + charPower(c.id).toLocaleString(), scx, my + (narrow ? 10.5 : 12.5), narrow ? 5 : 5.8, '#ffd76a', '600');

  // 스탯 + 스킬/궁극기 이름 (스탠딩 하단 밴드 위에 겹쳐 그려 가독성 확보)
  const statY = my + standH - (narrow ? 11.5 : 13.5);
  const bandG = ctx.createLinearGradient(0, statY - 2, 0, my + standH + 1);
  bandG.addColorStop(0, 'rgba(8,6,16,0)'); bandG.addColorStop(0.4, 'rgba(8,6,16,0.74)'); bandG.addColorStop(1, 'rgba(8,6,16,0.9)');
  ctx.fillStyle = bandG; ctx.fillRect(cx0 + 2, statY - 2, Math.max(10, cxW - 4), (my + standH) - statY + 3);
  txtC(fitText('체력 ' + stv.hpV.toLocaleString() + ' · 공격 ' + stv.atkV.toLocaleString() + ' · 치명 ' + stv.critV + '% · ' + rdef.name, cxW - 6, narrow ? 4.4 : 5.1, '600'), scx, statY, narrow ? 4.4 : 5.1, '#e0d8f4', '600');
  txtC(fitText('스킬 「' + (c.skill ? c.skill.name : '-') + '」 · 궁극기 「' + (c.ult ? c.ult.name : '-') + '」', cxW - 6, narrow ? 4.1 : 4.6, '600'), scx, statY + (narrow ? 5.2 : 6.2), narrow ? 4.1 : 4.6, '#8ff7ff', '600');

  // ── 하단: 현재 출전 파티 초상화 + 스킬/궁극기 아이콘 ──
  const team = SAVE.team.filter(id => CH_BY_ID[id]).slice(0, 8);
  const pSize = narrow ? 13 : 16;
  const pGap = narrow ? 1.6 : 2.2;
  const abW = narrow ? 16 : 24;
  const pTotal = team.length * (pSize + pGap);
  const totalW2 = pTotal + 5 + (abW + 3) * 2;
  const wideStrip = narrow;                       // 좁은 화면: 모달 전체 폭 사용
  const stripY = wideStrip ? (my + midH - pSize - 1) : (my + standH + 4);
  const stripX0 = wideStrip ? (px + 6) : (cx0 + 2);
  const stripW = wideStrip ? (pw - 12) : (cxW - 4);
  const sx0 = Math.round(stripX0 + Math.max(0, (stripW - totalW2) / 2));
  team.forEach((id, i) => {
    const x = sx0 + i * (pSize + pGap);
    const me = id === c.id;
    ctx.fillStyle = me ? hexA(gcol, 0.35) : 'rgba(24,20,38,0.92)';
    ctx.fillRect(x, stripY, pSize, pSize);
    drawStanding(id, x + pSize / 2, stripY + (pSize - 2) / 2, pSize - 2, pSize - 2, {});
    ctx.strokeStyle = me ? '#ffe27a' : '#4a4460'; ctx.lineWidth = me ? 1.4 : 0.6;
    ctx.strokeRect(x + 0.4, stripY + 0.4, pSize - 0.8, pSize - 0.8);
    IN.hot.push({ id: 'partyPick', x, y: stripY, w: pSize, h: pSize, data: id });
  });
  let kx = sx0 + pTotal + 4;
  const skCols = [['스킬', '#8ff7ff', 'skill'], ['궁', (c.ult && c.ult.col) || '#ffd76a', 'ult']];
  for (let k = 0; k < 2; k++) {
    const [lbl, colk, kindKey] = skCols[k];
    const selSk = UI.skillSel === kindKey;
    btn('skillSel', kx, stripY, abW, abW, lbl, {
      size: k === 0 ? (narrow ? 4.4 : 5.2) : (narrow ? 6.2 : 7.4),
      bg: selSk ? hexA(colk, 0.55) : hexA(colk, 0.24),
      border: selSk ? '#ffe27a' : colk,
      col: lighten(colk, selSk ? 0.65 : 0.4),
      data: kindKey
    });
    if (selSk) { ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 1.4; ctx.strokeRect(kx - 0.8, stripY - 0.8, abW + 1.6, abW + 1.6); }
    kx += abW + 3;
  }

  // ── 하단 상세 패널: [스킬]/[궁] 선택 시 스킬 상세, 아니면 선택 슬롯 장비 상세 ──
  const detY = my + midH + 3;
  const detX = px + 5;
  const detW = narrow ? pw - 10 : Math.round((pw - 15) * 0.5);
  const slotKey = UI.slotSel || 'weapon';
  const it = equippedItem(c.id, slotKey);
  if (UI.skillSel) {
    const isUlt = UI.skillSel === 'ult';
    const sk = isUlt ? c.ult : c.skill;
    const inf = (sk && sk.info) || {};
    const skCol = isUlt ? ((c.ult && c.ult.col) || '#ffd76a') : '#8ff7ff';
    panel(detX, detY, detW, detH, { bg: 'rgba(16,12,28,0.97)', border: skCol });
    ctx.fillStyle = hexA(skCol, 0.10);
    ctx.fillRect(detX + 1, detY + 1, detW - 2, detH - 2);
    ctx.fillStyle = skCol;
    ctx.fillRect(detX, detY, detW, 1.4);
    const tag = isUlt ? '궁극기' : '스킬';
    const tfs = narrow ? 5.6 : 6.2;
    const cfs = narrow ? 4.6 : 5.2;
    const costTxt = isUlt ? '마나 100%' : ('쿨타임 ' + (c.skill && c.skill.cd != null ? c.skill.cd : '-') + '초');
    const nameW = detW - 8 - measure(costTxt, cfs, 'bold') - 4;
    txt(fitText('[' + tag + '] ' + (sk ? sk.name : '-'), nameW, tfs), detX + 4, detY + (narrow ? 3.4 : 4), tfs, lighten(skCol, 0.4));
    txt(costTxt, detX + detW - 4, detY + (narrow ? 4.2 : 4.8), cfs, '#ffe27a', 'right', 'bold');
    // 계수(%) + 현재 공격력 기준 예상 피해/회복량
    const atk0 = stv.atkV, hp0 = stv.hpV;
    const hits = inf.hits || 1;
    const num = v => Math.round(v).toLocaleString();
    const mainLines = [];
    if (inf.kind === 'summon') {
      mainLines.push('소환 해골 공격력 ' + num(atk0 * (inf.summonAtk || 0.65)) + ' · 체력 ' + num((inf.summonBaseHp || 60) + atk0 * (inf.summonAtkHp || 5)));
    } else if (inf.mul != null) {
      const pct = Math.round(inf.mul * hits * 100);
      let ln = '공격력 ' + pct + '%';
      if (hits > 1) ln += ' (' + (Math.round(inf.mul * 1000) / 10) + '%×' + hits + ')';
      ln += ' · 약 ' + num(atk0 * inf.mul * hits) + ' 피해';
      mainLines.push(ln);
    }
    if (inf.healMul != null) {
      const heal = atk0 * inf.healMul + (inf.healPct ? hp0 * inf.healPct : 0);
      const hwho = inf.kind === 'heal' ? ('회복량 ' + Math.round(inf.healMul * 100) + '%') : (inf.healTarget === 'lowest' ? '최저 아군 회복' : '회복');
      mainLines.push(hwho + ' · 약 ' + num(heal) + ' 회복');
    }
    if (inf.healPct != null && inf.healMul == null && inf.kind !== 'summon') {
      mainLines.push('아군 전체 체력 ' + Math.round(inf.healPct * 100) + '% 회복 · 약 ' + num(hp0 * inf.healPct));
    }
    if (inf.selfHealAtk != null) mainLines.push('자신 회복 약 ' + num(atk0 * inf.selfHealAtk));
    if (inf.selfHealPct != null) mainLines.push('자신 체력 ' + Math.round(inf.selfHealPct * 100) + '% 회복 · 약 ' + num(hp0 * inf.selfHealPct));
    const mfs = narrow ? 4.9 : 5.6;
    const mLH = narrow ? 6 : 6.8;
    let dy = detY + (narrow ? 11.4 : 13);
    mainLines.slice(0, 2).forEach((ln, i) => txt(fitText(ln, detW - 8, mfs, 'bold'), detX + 4, dy + i * mLH, mfs, '#fff3b0', 'left', 'bold'));
    dy += mLH * Math.min(2, mainLines.length) + 0.6;
    // 대상 · 부가효과 · 설명
    const fxParts = [];
    if (inf.target) fxParts.push(inf.kind === 'summon' ? inf.target : ('대상 ' + inf.target));
    if (inf.splash != null) fxParts.push('주변 ' + Math.round(inf.splash * 100) + '% 확산');
    if (inf.fx) fxParts.push(inf.fx);
    if (sk && sk.desc) fxParts.push(sk.desc);
    const efs = narrow ? 4.1 : 4.5;
    const eLH = narrow ? 5.2 : 5.6;
    const maxLines = Math.max(1, Math.floor((detY + detH - 7 - dy) / eLH));
    wrapLines(fxParts.join(' · '), detW - 8, efs).slice(0, maxLines).forEach((ln, i) => txt(ln, detX + 4, dy + i * eLH, efs, '#e6dcf8', 'left', '600'));
    txtC(fitText(isUlt ? '궁 버튼 다시 누르면 장비 상세 · 전투 중 궁 READY 카드 클릭으로 발동' : '스킬 버튼 다시 누르면 장비 상세 · 쿨다운마다 자동 발동', detW - 8, narrow ? 3.7 : 4.0, '600'), detX + detW / 2, detY + detH - (narrow ? 5.2 : 5.6), narrow ? 3.7 : 4.0, '#9a90b8');
  } else {
    panel(detX, detY, detW, detH, { bg: 'rgba(18,14,30,0.94)', border: '#3a3450' });
    const rarC = it ? RAR[it.rarity].col : '#6a6088';
    txt(fitText('[' + SLOT_NAME[slotKey] + '] ' + (it ? (it.starFor ? '★' : '') + it.name + (it.plus ? ' +' + it.plus : '') : '장착된 장비 없음'), detW - (narrow ? 46 : 76), narrow ? 5.8 : 6.4), detX + 4, detY + 3, narrow ? 5.8 : 6.4, rarC);
    txt((SAVE.gold || 0).toLocaleString() + 'G · ◆' + (SAVE.shards || 0), detX + detW - 4, detY + 3.4, 4.4, '#ffd76a', 'right');
    if (it) {
      txt(fitText(itemStatText(it, c.id), detW - 8, 4.6, '600'), detX + 4, detY + (narrow ? 11 : 12), 4.6, '#cfc6e4', 'left', '600');
      const plus = it.plus || 0;
      const eCost = enhanceCost(it), rCost = rerollCost(it), eRate = enhanceRate(it);
      if (narrow) {
        const by2 = detY + detH - 41;
        if (plus >= MAX_PLUS) txt('+15 최대 강화 달성!', detX + 4, by2, 5.4, '#ffe27a');
        else txt(fitText('강화 +' + (plus + 1) + ' · 성공 ' + Math.round(eRate * 100) + '% · ' + eCost.gold.toLocaleString() + 'G + ◆' + eCost.shard, detW - 8, 4.4, '600'), detX + 4, by2, 4.4, '#8fdc6a', 'left', '600');
        txt(fitText('마법부여 ' + rCost.gold.toLocaleString() + 'G + ◆' + rCost.shard + ' · 보조 옵션 재설정', detW - 8, 4.2, '600'), detX + 4, by2 + 6, 4.2, '#c39bff', 'left', '600');
        const b3 = (detW - 12) / 3;
        btn('enhanceItem', detX + 4, detY + detH - 25, b3, 13, '강화 +' + (plus + 1), { size: 4.8, bg: '#2a3a1e', border: '#8fdc6a', col: '#d8ffc8', disabled: plus >= MAX_PLUS });
        btn('rerollItem', detX + 4 + b3 + 2, detY + detH - 25, b3, 13, '마법부여', { size: 4.8, bg: '#2a1a40', border: '#b26bf0', col: '#f0e0ff' });
        btn('unequip_' + c.id + '_' + slotKey, detX + 4 + (b3 + 2) * 2, detY + detH - 25, b3, 13, '해제', { size: 4.8, bg: '#2a1a20', border: '#8a5a6a', col: '#ffd0d0' });
      } else {
        const by2 = detY + detH - 30;
        if (plus >= MAX_PLUS) txt('+15 최대 강화 달성!', detX + 4, by2 + 4, 5.4, '#ffe27a');
        else {
          txt(fitText('강화 +' + (plus + 1) + ' · 성공 ' + Math.round(eRate * 100) + '% · ' + eCost.gold.toLocaleString() + 'G + ◆' + eCost.shard, detW - 80, 4.6, '600'), detX + 4, by2, 4.6, '#8fdc6a', 'left', '600');
          btn('enhanceItem', detX + detW - 72, by2 - 2, 68, 14, '강화 +' + (plus + 1), { size: 5.2, bg: '#2a3a1e', border: '#8fdc6a', col: '#d8ffc8' });
        }
        const by3 = detY + detH - 15;
        txt(fitText('마법부여 ' + rCost.gold.toLocaleString() + 'G + ◆' + rCost.shard + ' · 보조 옵션 재설정', detW - 144, 4.4, '600'), detX + 4, by3 + 1, 4.4, '#c39bff', 'left', '600');
        btn('rerollItem', detX + detW - 136, by3 - 1, 64, 13, '마법부여', { size: 5, bg: '#2a1a40', border: '#b26bf0', col: '#f0e0ff' });
        btn('unequip_' + c.id + '_' + slotKey, detX + detW - 68, by3 - 1, 64, 13, '해제', { size: 5, bg: '#2a1a20', border: '#8a5a6a', col: '#ffd0d0' });
      }
    } else {
      txt(fitText(SLOT_NAME[slotKey] + ' 슬롯이 비어 있습니다 — 오른쪽 가방에서 장비를 눌러 장착', detW - 8, 4.6, '600'), detX + 4, detY + (narrow ? 16 : 18), 4.6, '#7a7098', 'left', '600');
    }
  }

  // ── 가방 패널 (선택 슬롯 장비 목록) ──
  const bagX = narrow ? px + 5 : detX + detW + 5;
  const bagY = narrow ? detY + detH + 3 : detY;
  const bagW = narrow ? pw - 10 : pw - 10 - detW - 5;
  const bagH = narrow ? bagHN : detH;
  panel(bagX, bagY, bagW, bagH, { bg: 'rgba(18,14,30,0.94)', border: '#3a3450' });
  const list = SAVE.inv.filter(x => itemSlotOf(x) === slotKey).sort((a, b2) => itemPower(b2) - itemPower(a));
  const cols = 4;
  const rowsN = narrow ? 2 : 3;
  const perPage = cols * rowsN;
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  UI.bagPage = clamp(UI.bagPage || 0, 0, pages - 1);
  txt(fitText('가방 · ' + SLOT_NAME[slotKey] + ' ' + list.length + '개', bagW - 60, 4.8, '600'), bagX + 4, bagY + 2.5, 4.8, '#c0b8d4', 'left', '600');
  btn('bagPrev', bagX + bagW - 52, bagY + 2, 14, 9, '‹', { size: 5.4, disabled: UI.bagPage <= 0 });
  txtC((UI.bagPage + 1) + '/' + pages, bagX + bagW - 31, bagY + 3.4, 4.4, '#a89cc8', '600');
  btn('bagNext', bagX + bagW - 17, bagY + 2, 14, 9, '›', { size: 5.4, disabled: UI.bagPage >= pages - 1 });
  const cellW = (bagW - 6) / cols;
  const gridY = bagY + 13;
  const cellH = Math.min(narrow ? 19 : 22, (bagH - 14) / rowsN);
  if (!list.length) txt('이 슬롯 장비 없음 — 스테이지·던전 파밍!', bagX + 4, gridY + 4, 4.4, '#6f6488', 'left', '600');
  const startI = UI.bagPage * perPage;
  for (let i = 0; i < perPage; i++) {
    const item = list[startI + i]; if (!item) continue;
    const gx2 = bagX + 3 + (i % cols) * cellW, gy2 = gridY + Math.floor(i / cols) * cellH;
    const isEq = it && it.uid === item.uid;
    ctx.fillStyle = isEq ? hexA(RAR[item.rarity].col, 0.26) : 'rgba(20,18,32,0.92)';
    ctx.fillRect(gx2, gy2, cellW - 2, cellH - 2);
    ctx.strokeStyle = isEq ? RAR[item.rarity].col : '#332c48'; ctx.lineWidth = isEq ? 1.1 : 0.6;
    ctx.strokeRect(gx2 + 0.3, gy2 + 0.3, cellW - 2.6, cellH - 2.6);
    ctx.drawImage(getItemSprite(item), gx2 + 1.5, gy2 + Math.max(1, (cellH - 2 - 13) / 2), 13, 13);
    txt(fitText((item.plus ? '+' + item.plus + ' ' : '') + item.name, cellW - 19, narrow ? 4.0 : 4.2), gx2 + 16, gy2 + 1.8, narrow ? 4.0 : 4.2, RAR[item.rarity].col);
    txt(fitText(shortStat(item), cellW - 19, 3.7, '600'), gx2 + 16, gy2 + (narrow ? 8.2 : 10), 3.7, '#a89cc8', 'left', '600');
    if (item.isNew) { drawNewGlow(gx2, gy2, cellW - 2, cellH - 2, G.t + i); drawNewBadge(gx2 + cellW - 16, gy2 + cellH - 12, 5.2); }
    IN.hot.push({ id: 'bagItem', x: gx2, y: gy2, w: cellW - 2, h: cellH - 2, data: item.uid });
  }

  // ── 푸터 (피드백 메시지 / 조작 힌트) ──
  const fy = py + ph - footH + 1;
  if (UI.modalMsg && UI.modalMsg.t > 0) {
    ctx.globalAlpha = Math.min(1, UI.modalMsg.t * 2);
    txtC(fitText(UI.modalMsg.text + (UI.modalMsg.sub ? ' — ' + UI.modalMsg.sub : ''), pw - 12, 5.4), px + pw / 2, fy, 5.4, UI.modalMsg.col || '#ffe27a');
    ctx.globalAlpha = 1;
  } else {
    txtC(fitText('‹ › 전환 · 슬롯 선택 후 가방 장비 클릭 장착 · [스킬]/[궁] 버튼 = 스킬 상세 · ◆연성 파편 ' + (SAVE.shards || 0), pw - 10, narrow ? 4.3 : 4.8, '600'), px + pw / 2, fy, narrow ? 4.3 : 4.8, '#9a90b8', '600');
  }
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
      txt((sel.slot === 'weapon' ? '+' + itemAtk(sel) : sel.slot === 'armor' ? '+' + itemHp(sel) + 'HP' : shortStat(sel)) + (sel.plus ? ' +' + sel.plus : ''), sx + 20, sy + 11, 4.6, '#e8e0f4');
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
  const tabs = SLOT_TABS;
  const tabW = (pw - 12) / tabs.length;
  const tabY = listY - (blessed > 0 ? 0 : 2);
  tabs.forEach((tb, i) => {
    const on = (UI.forgeTab || 'all') === tb[0];
    const xx = px + 6 + i * tabW;
    ctx.fillStyle = on ? 'rgba(120,90,200,0.32)' : 'rgba(24,20,36,0.9)';
    ctx.fillRect(xx, tabY, tabW - 2, 9);
    txtC(tb[1], xx + (tabW - 2) / 2, tabY + 2.2, 4.2, on ? '#f0e8ff' : '#8a80a8');
    IN.hot.push({ id: 'forgeTab', x: xx, y: tabY, w: tabW - 2, h: 9, data: tb[0] });
  });
  const items = SAVE.inv.filter(it => slotTabMatch(it, UI.forgeTab || 'all'));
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
    txt(fitText(SLOT_NAME[itemSlotOf(it)].slice(0, 2) + ' ' + shortStat(it), cellW - 19, 3.9, '600'), cx + 16, cy + 9.5, 3.9, '#a89cc8', 'left', '600');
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
/* 궁극기는 화면을 가리는 컷인 팝업 없이 전장 자체의 스킬 이펙트로만 연출한다 (컷인 오버레이 제거) */
function drawUltBanner() {
  const b = G.ultBanner; if (!b) return;
  const W = V.w, H = V.h;
  const t = b.t, dur = b.dur || 1.35;
  const a = t < 0.08 ? t / 0.08 : Math.max(0, Math.min(1, (dur - t) / 0.26));
  if (a <= 0.01) return;
  const col = b.col || '#ffd76a';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, hexA(col, 0)); gr.addColorStop(0.5, hexA(col, 0.16 * a)); gr.addColorStop(1, hexA(col, 0));
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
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

/* ═════════ 특수 파밍 던전 · 훈련소 · 던전 결과 ═════════ */
function drawDungeonIcon(id, cx, cy, r, col) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 1.8);
  gr.addColorStop(0, hexA(col, 0.5)); gr.addColorStop(1, hexA(col, 0));
  ctx.fillStyle = gr; ctx.fillRect(cx - r * 1.9, cy - r * 1.9, r * 3.8, r * 3.8);
  ctx.restore();
  if (id === 'goblin') {
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a86a12'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#a86a12'; ctx.font = 'bold ' + (r * 1.05) + 'px ' + FONT_STACK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('G', cx, cy + 0.5);
  } else if (id === 'mine') {
    ctx.fillStyle = '#8ff7ff';
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.8, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.8, cy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.25, cy - r * 0.1); ctx.lineTo(cx - r * 0.2, cy); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2a8aa8'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.8, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.8, cy); ctx.closePath(); ctx.stroke();
  } else {
    ctx.strokeStyle = '#ffe6d0'; ctx.lineWidth = Math.max(1.6, r * 0.2); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - r * 0.7, cy + r * 0.75); ctx.lineTo(cx + r * 0.7, cy - r * 0.75); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + r * 0.7, cy + r * 0.75); ctx.lineTo(cx - r * 0.7, cy - r * 0.75); ctx.stroke();
    ctx.strokeStyle = '#ffd35a'; ctx.lineWidth = Math.max(1.2, r * 0.14);
    ctx.beginPath(); ctx.moveTo(cx - r * 0.55, cy + r * 0.2); ctx.lineTo(cx + r * 0.15, cy + r * 0.95); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + r * 0.55, cy + r * 0.2); ctx.lineTo(cx - r * 0.15, cy + r * 0.95); ctx.stroke();
  }
}
function drawDungeon() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.9)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 8, 430), ph = Math.min(H - 8, 320);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph, { border: '#7a5a2a' });
  const narrow = pw < 300;
  txt('특수 파밍 던전', px + 8, py + 4, 8.5, '#ffd76a');
  txt('◆' + (SAVE.shards || 0) + ' · 정수 ' + (SAVE.essence || 0) + ' · 영입권 ' + (SAVE.tickets || 0) + ' · ' + SAVE.gold.toLocaleString() + 'G', px + pw - 24, py + 6, 4.6, '#a89cc8', 'right', '600');
  btn('close', px + pw - 18, py + 3, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  const listY = py + 18;
  const cardH = narrow ? 46 : Math.max(108, ph - 18 - 84 - 12);
  const cw = narrow ? pw - 16 : (pw - 16 - 8) / 3;
  for (let i = 0; i < 3; i++) {
    const id = DUNGEON_ORDER[i], def = DUNGEONS[id];
    const x = narrow ? px + 8 : px + 8 + i * (cw + 4);
    const y = narrow ? listY + i * (cardH + 4) : listY;
    ctx.fillStyle = 'rgba(22,18,36,0.95)'; ctx.fillRect(x, y, cw, cardH);
    ctx.strokeStyle = def.col; ctx.lineWidth = 1.2; ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, cardH - 1);
    const gg = ctx.createLinearGradient(0, y, 0, y + cardH);
    gg.addColorStop(0, hexA(def.col, 0.24)); gg.addColorStop(1, hexA(def.col, 0));
    ctx.fillStyle = gg; ctx.fillRect(x + 1, y + 1, cw - 2, cardH - 2);
    if (narrow) {
      drawDungeonIcon(id, x + 14, y + cardH / 2 - 1, 9, def.col);
      txt(fitText(def.name, cw - 86, 6.4), x + 27, y + 4, 6.4, def.col);
      txt(fitText('제한 ' + def.time + '초 · 웨이브 ' + def.waves + ' · ' + def.reward, cw - 86, 4.4, '600'), x + 27, y + 13, 4.4, '#ffd76a', 'left', '600');
      wrapLines(def.desc, cw - 86, 4.0).slice(0, 2).forEach((ln, li) => txt(ln, x + 27, y + 20.5 + li * 4.8, 4.0, '#b9afd0', 'left', '600'));
      btn('dgEnter', x + cw - 54, y + cardH / 2 - 8, 48, 16, '입장', { size: 5.6, bg: hexA(def.col, 0.25), border: def.col, col: '#ffffff', data: id });
    } else {
      drawDungeonIcon(id, x + cw / 2, y + cardH * 0.19, 15, def.col);
      txtC(fitText(def.name, cw - 6, 6.6), x + cw / 2, y + cardH * 0.33, 6.6, def.col);
      txtC('제한 ' + def.time + '초 · 웨이브 ' + def.waves + '회', x + cw / 2, y + cardH * 0.33 + 10, 4.8, '#ffd76a', '600');
      wrapLines(def.desc, cw - 8, 4.4).slice(0, 3).forEach((ln, li) => txtC(ln, x + cw / 2, y + cardH * 0.33 + 19 + li * 5.6, 4.4, '#c0b8d4', '600'));
      // 보상·특징 목록
      const lineY0 = y + cardH * 0.33 + 32;
      (def.detail || []).slice(0, 3).forEach((ln, li) => {
        const ly2 = lineY0 + li * 7;
        ctx.fillStyle = hexA(def.col, 0.9); ctx.fillRect(x + 8, ly2 + 1.8, 2.2, 2.2);
        txt(fitText(ln, cw - 20, 4.3, '600'), x + 13, ly2, 4.3, '#d8d0e8', 'left', '600');
      });
      txtC('보상: ' + def.reward, x + cw / 2, y + cardH - 32, 5.0, def.col, '600');
      btn('dgEnter', x + 4, y + cardH - 19, cw - 8, 15, '입장', { size: 6.2, bg: hexA(def.col, 0.25), border: def.col, col: '#ffffff', data: id });
    }
  }
  // 이전 스테이지 반복 파밍
  const fy2 = narrow ? listY + 3 * (cardH + 4) + 2 : listY + cardH + 6;
  const fh = narrow ? Math.max(58, py + ph - fy2 - 6) : 78;
  ctx.fillStyle = 'rgba(18,24,24,0.94)'; ctx.fillRect(px + 8, fy2, pw - 16, fh);
  ctx.strokeStyle = '#4a8a7a'; ctx.lineWidth = 1; ctx.strokeRect(px + 8.5, fy2 + 0.5, pw - 17, fh - 1);
  const best = Math.max(1, SAVE.best || 1);
  G.farmSel = clamp(G.farmSel == null ? best : G.farmSel, 1, best);
  txt('이전 스테이지 반복 파밍', px + 13, fy2 + 3, narrow ? 6 : 6.8, '#8fdc6a');
  const fdesc = '클리어해도 다음 스테이지로 넘어가지 않고 계속 파밍 — 보상 +25% · 공명 정수 확정';
  txt(fitText(fdesc, narrow ? pw - 26 : pw - 26, 4.6, '600'), px + 13, fy2 + (narrow ? 12 : 13), narrow ? 4.3 : 4.6, '#b0c8c0', 'left', '600');
  const ctrlY = fy2 + fh - 21;
  if (!narrow) txt('최고 스테이지 S' + best + ' · 예상: 골드 · 장비 1개+ · 공명 정수 확정 · 연성 파편 45%', px + 13, fy2 + 21, 4.4, '#8fd0a8', 'left', '600');
  btn('farmMinus', px + 13, ctrlY, 18, 16, '−', { size: 7.5, disabled: G.farmSel <= 1 });
  txtC('S' + G.farmSel + (G.farmSel >= best ? ' (최고)' : ''), px + 13 + 18 + 34, ctrlY + 3.6, narrow ? 6 : 6.8, '#ffe27a');
  btn('farmPlus', px + 13 + 18 + 68, ctrlY, 18, 16, '+', { size: 7.5, disabled: G.farmSel >= best });
  const fbx = narrow ? px + 13 + 18 + 68 + 22 : px + pw - 8 - 74;
  btn('farmEnter', narrow ? fbx : px + pw - 8 - 74, ctrlY, narrow ? Math.max(44, px + pw - 8 - fbx) : 68, 16, '반복 입장', { size: narrow ? 5.0 : 5.8, bg: hexA('#8fdc6a', 0.22), border: '#8fdc6a', col: '#e8ffd8' });
  if (UI.modalMsg && UI.modalMsg.t > 0) {
    txtC(fitText(UI.modalMsg.text + (UI.modalMsg.sub ? ' — ' + UI.modalMsg.sub : ''), pw - 12, 5), px + pw / 2, py + ph - 10, 5, UI.modalMsg.col || '#ffe27a', '600')
  }
}
function drawTraining() {
  const W = V.w, H = V.h;
  ctx.fillStyle = 'rgba(6,4,12,0.9)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(W - 8, 420), ph = Math.min(H - 8, 310);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph, { border: '#3a7a8a' });
  const narrow = pw < 300;
  txt('파티 훈련소 — 영구 강화', px + 8, py + 4, 8.5, '#8ff7ff');
  btn('close', px + pw - 18, py + 3, 14, 12, 'X', { bg: '#3a2030', border: '#a06a80' });
  txt(fitText('골드로 파티 전체를 영구히 단련합니다 · 보유 ' + SAVE.gold.toLocaleString() + 'G · ◆' + (SAVE.shards || 0), pw - 24, 5.4, '600'), px + 8, py + 15, 5.4, '#ffd76a', 'left', '600');
  const cb = collectionBonus(), tb = trainingBonus();
  const cby = py + 23, cbh = 24;
  ctx.fillStyle = 'rgba(30,24,50,0.9)'; ctx.fillRect(px + 6, cby, pw - 12, cbh);
  ctx.strokeStyle = '#7c6aa8'; ctx.lineWidth = 0.8; ctx.strokeRect(px + 6.4, cby + 0.4, pw - 12.8, cbh - 0.8);
  txt('도감 수집 보너스', px + 10, cby + 2.5, 5.2, '#c39bff');
  txt(fitText('보유 ' + cb.owned + '/30 · ★전용 무기 ' + cb.sig + '/30 → 공격·체력 +' + Math.round((cb.atk - 1) * 100) + '% · 치명 +' + (Math.round(cb.crit * 1000) / 10) + '% · 드롭 +' + (Math.round(cb.drop * 1000) / 10) + '%', pw - 20, 4.7, '600'), px + 10, cby + 10, 4.7, '#e8e0f4', 'left', '600');
  txt(fitText('훈련 적용: 공격 ×' + tb.atk.toFixed(2) + ' · 체력 ×' + tb.hp.toFixed(2) + ' · 치명 +' + (tb.crit * 100).toFixed(1) + '% · 드롭 +' + Math.round(tb.drop * 100) + '%', pw - 20, 4.3, '600'), px + 10, cby + 16, 4.3, '#9fd0ff', 'left', '600');
  const listY = cby + cbh + 3;
  const rowH = narrow ? 34 : Math.min(52, (py + ph - listY - 8) / 4 - 3);
  TRAIN_KEYS.forEach((key, i) => {
    const def = TRAINING[key];
    const lv = (SAVE.training && SAVE.training[key]) || 0;
    const max = lv >= def.max;
    const cost = trainingCost(key, lv);
    const y = listY + i * (rowH + 3);
    ctx.fillStyle = 'rgba(20,18,34,0.94)'; ctx.fillRect(px + 6, y, pw - 12, rowH);
    ctx.strokeStyle = max ? '#5a4a2a' : hexA(def.col, 0.7); ctx.lineWidth = 1; ctx.strokeRect(px + 6.5, y + 0.5, pw - 13, rowH - 1);
    ctx.fillStyle = hexA(def.col, 0.16); ctx.fillRect(px + 7, y + 1, pw - 14, rowH - 2);
    txt(def.name, px + 11, y + 3, narrow ? 5.6 : 6.4, def.col);
    txtC('Lv.' + lv + '/' + def.max, px + pw - (narrow ? 54 : 102), y + 4, narrow ? 5.4 : 6, '#ffe27a');
    const cur = key === 'crit' ? (lv * 0.4).toFixed(1) + '%' : key === 'drop' ? lv + '%' : (lv * 1.5).toFixed(1) + '%';
    txt(fitText(def.desc + '  (현재 +' + cur + ')', pw - (narrow ? 110 : 146), 4.6, '600'), px + 11, y + (narrow ? 11 : 13), 4.6, '#c0b8d4', 'left', '600');
    const gx = px + 11, gy = y + rowH - 7, gw = pw - 22 - (narrow ? 68 : 76);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(gx, gy, gw, 2.5);
    ctx.fillStyle = def.col; ctx.fillRect(gx, gy, Math.round(gw * (lv / def.max)), 2.5);
    if (max) txtC('최대', px + pw - 36, y + rowH / 2 - 3, 5.8, '#ffe27a');
    else btn('trainUp', px + pw - (narrow ? 60 : 70), y + rowH / 2 - 8, narrow ? 56 : 66, 16, '단련 ' + cost.toLocaleString() + 'G', { size: narrow ? 4.3 : 4.8, bg: hexA(def.col, 0.22), border: SAVE.gold >= cost ? def.col : '#4a4460', col: SAVE.gold >= cost ? '#ffffff' : '#7a7098', data: key });
  });
  if (UI.modalMsg && UI.modalMsg.t > 0) {
    txtC(fitText(UI.modalMsg.text + (UI.modalMsg.sub ? ' — ' + UI.modalMsg.sub : ''), pw - 12, 5), px + pw / 2, py + ph - 12, 5, UI.modalMsg.col || '#ffe27a', '600');
  }
}
function drawDungeonResult() {
  const r = G.dungeonResult; if (!r) return;
  const W = V.w, H = V.h;
  const def = DUNGEONS[r.type] || { name: '던전', col: '#ffd76a' };
  ctx.fillStyle = 'rgba(4,3,8,0.72)'; ctx.fillRect(0, 0, W, H);
  const narrow = W < 300;
  // 보상 줄 구성
  const rows = [];
  if (r.win) {
    if (r.gold) rows.push(['골드 +' + r.gold.toLocaleString(), '#ffd76a']);
    if (r.essence) rows.push(['공명 정수 +' + r.essence, '#d38bff']);
    if (r.tickets) rows.push(['영웅 영입권 +' + r.tickets + '장', '#ffe27a']);
    if (r.shards) rows.push(['◆ 연성 파편 +' + r.shards, '#8ff7ff']);
    (r.items || []).slice(0, 4).forEach(it => rows.push(['• ' + (it.starFor ? '★ ' : '') + it.name + ' [' + RAR[it.rarity].name + ']', RAR[it.rarity].col]));
    if (r.sig) rows.push(['★ 전용 무기 획득!', '#ffe27a']);
  }
  const lineH = narrow ? 10.6 : 12;
  const linesN = Math.max(2, rows.length);
  const pw = Math.min(W - 12, narrow ? 180 : 286);
  const ph = Math.min(H - 20, (narrow ? 34 : 40) + linesN * lineH + 26);
  const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
  UI.overlayRect = { x: px, y: py, w: pw, h: ph };
  panel(px, py, pw, ph, { bg: 'rgba(14,10,24,0.98)', border: r.win ? def.col : '#8a5a6a' });
  txtC(r.win ? def.name + ' 정복!' : '던전 실패…', px + pw / 2, py + 5, narrow ? 7 : 9, r.win ? def.col : '#ff9a9a');
  txtC(r.win ? '처치 ' + r.kills + ' · 보상 획득' : '처치 ' + r.kills + ' — 파티를 강화해 재도전!', px + pw / 2, py + (narrow ? 15 : 17), 5, '#c0b8d4', '600');
  let y = py + (narrow ? 24 : 27);
  if (rows.length) {
    for (const [label, col] of rows) {
      txt(fitText(label, pw - 20, narrow ? 5.2 : 5.8), px + 10, y, narrow ? 5.2 : 5.8, col, 'left', '600');
      y += lineH;
    }
  } else {
    txtC('보상 없음 — 한 번 더 도전해 보세요', px + pw / 2, y + 8, 5, '#9a90b8', '600');
  }
  const by = py + ph - 20;
  btn('dgRetry', px + 8, by, (pw - 20) / 2, 15, '다시 도전', { size: narrow ? 5.4 : 6, bg: hexA(def.col, 0.22), border: def.col, col: '#ffffff' });
  btn('dgLeave', px + 10 + (pw - 20) / 2, by, (pw - 20) / 2, 15, '전장으로', { size: narrow ? 5.4 : 6 });
}

/* ═════════ 준비 단계: 롤체식 셀 격자 · 배치 · 카운트다운 ═════════ */
function rrPath(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
function drawPrepGrid(b) {
  const g = prepGrid(LAYOUT.field);
  const cells = resolveTeamCells(SAVE.team, false);
  const drag = G.prepDrag;
  const activeId = (drag && drag.charId) || G.prepSel;
  const activeCell = activeId && cells[activeId] ? cells[activeId] : null;
  const hovCell = drag ? drag.over : (G.prepSel ? cellAtPoint({ x: IN.x, y: IN.y }) : null);
  // 아군 진영 은은한 발광 배경
  ctx.save();
  const zg = ctx.createLinearGradient(g.x, 0, g.x + g.w, 0);
  zg.addColorStop(0, 'rgba(84,150,255,0.045)'); zg.addColorStop(1, 'rgba(120,190,255,0.12)');
  ctx.fillStyle = zg; ctx.fillRect(g.x, g.y, g.w, g.h);
  ctx.restore();
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const x = g.x + c * g.cw + 1.4, y = g.y + r * g.ch + 1.4, w = g.cw - 2.8, h = g.ch - 2.8;
      const occ = cellOccupant(cells, r, c, null);
      const isSel = activeCell && activeCell.r === r && activeCell.c === c;
      const isHov = hovCell && hovCell.r === r && hovCell.c === c;
      ctx.save();
      rrPath(x, y, w, h, Math.min(4.5, g.cw * 0.14));
      ctx.fillStyle = (r + c) % 2 ? 'rgba(110,165,255,0.075)' : 'rgba(110,165,255,0.042)';
      ctx.fill();
      if (isHov) { ctx.fillStyle = 'rgba(130,220,255,0.22)'; ctx.fill(); }
      if (isSel) { const pu = 0.55 + 0.45 * Math.sin(G.t * 7); ctx.fillStyle = hexA('#ffd76a', 0.10 + 0.08 * pu); ctx.fill(); }
      ctx.lineWidth = isSel ? 1.3 : (isHov ? 1.1 : 0.75);
      ctx.strokeStyle = isSel ? hexA('#ffe27a', 0.7 + 0.3 * Math.sin(G.t * 7)) : (isHov ? '#aef0ff' : (occ ? 'rgba(165,215,255,0.44)' : 'rgba(150,200,255,0.24)'));
      ctx.stroke();
      ctx.restore();
      // 점유 칸 발밑 앵커 도트
      if (occ) {
        ctx.fillStyle = isSel ? '#ffe27a' : 'rgba(190,230,255,0.75)';
        ctx.beginPath(); ctx.arc(x + w / 2, y + h - 4, 1.1, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}
function drawPrepDragGhost(b) {
  const d = G.prepDrag;
  if (!d || !d.moved) return;
  const u = b.units.find(x => x.side === 'ally' && x.charId === d.charId);
  if (!u) return;
  const c = CH_BY_ID[d.charId]; if (!c) return;
  const ring = (c.ult && c.ult.col) || (c.art && c.art.c3) || '#ffd76a';
  ctx.save(); ctx.globalAlpha = 0.95;
  if (typeof RIG !== 'undefined') {
    RIG.drawHero(ctx, d.charId, {
      x: d.x, y: d.y + 6, h: allySpriteH(u), dir: (u.dir || 1) < 0 ? -1 : 1,
      t: u.t, seed: u.bob, asc: !!u.asc, moving: false, walkPhase: 0,
      atkP: null, castP: null, breath: 0.4
    });
  } else {
    const fr = allyAnimFrames(d.charId);
    if (!imgReady(fr.idle)) { ctx.restore(); return; }
    drawHDBattleSprite(fr.idle, {
      x: d.x, y: d.y + 6, h: allySpriteH(u), flip: (u.dir || 1) < 0, t: u.t, seed: u.bob, anim: 'idle', atkP: null,
      cast: false, flash: 0, hurt: 0, ranged: !!u.ranged, ring, overKey: 'stand:' + d.charId, ringScale: 1, mode: 'idle', breath: 0.4
    });
  }
  ctx.restore();
}
function drawPrepUI(b) {
  const f = LAYOUT.field;
  const narrow = f.w < 260;
  const pw = Math.min(252, f.w - 8), ph = 24;
  const px = f.x + (f.w - pw) / 2, py = f.y + f.h - ph - 2;
  panel(px, py, pw, ph, { bg: 'rgba(9,13,25,0.94)', border: '#3f7fa8' });
  const sec = Math.max(0, b.prepT);
  const leftW = narrow ? 54 : 68;
  txt('준비 ' + sec.toFixed(1) + '초', px + 4, py + 1.2, narrow ? 6.0 : 6.8, sec <= 3 ? '#ffd76a' : '#e8f6ff', 'left', 'bold');
  // 남은 시간 프로그레스 바
  const bx = px + 4, by = py + 10.6, bw = leftW - 6;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx, by, bw, 2.6);
  ctx.fillStyle = sec <= 3 ? '#ffb84a' : '#5fd3ff';
  ctx.fillRect(bx, by, Math.round(bw * clamp(sec / PREP_TIME, 0, 1)), 2.6);
  // 수동 시작 + 타이머 ON/OFF
  const b1w = narrow ? 50 : 60, b2w = narrow ? 56 : 64, gap = 2;
  const b2x = px + pw - 4 - b2w, b1x = b2x - gap - b1w, byy = py + 2.4, bh = 11.5;
  btn('prepStart', b1x, byy, b1w, bh, '⚡ 바로 시작', { size: narrow ? 4.4 : 5.0, bg: '#3a2a12', border: '#ffb84a', col: '#ffe9a0' });
  btn('prepTimer', b2x, byy, b2w, bh, '타이머 ' + (SAVE.prepTimer !== false ? 'ON' : 'OFF'), { size: narrow ? 4.4 : 5.0, bg: '#152a36', border: '#5fd0d0', col: '#c8f8ff' });
  // 배치 도움말 (패널 아랫줄)
  txtC('영웅을 드래그하거나 영웅→빈 칸 클릭으로 배치', px + pw / 2, py + ph - 8.2, narrow ? 4.4 : 5.0, 'rgba(190,220,255,0.85)');
}

/* ═════════ 화면 그리기 ═════════ */
function drawBattleScene() {
  drawFieldBg();
  const b = G.battle;
  if (!b) return;
  const prep = b.phase === 'prep';
  if (prep) drawPrepGrid(b);
  // 유닛 정렬
  const units = b.units.slice().sort((a, c2) => a.y - c2.y);
  for (const u of units) if (!u.dead) drawUnit(u);
  for (const u of units) if (u.dead) drawUnit(u);
  if (prep) drawPrepDragGhost(b);
  drawProjectiles();
  drawFx();
  drawTexts();
  if (!prep) drawFocusMarker(b);          // R9: 🎯 집중 타겟 마크
  drawBubbles(b);                          // R9: 머리 위 픽셀 말풍선
  drawDrops();
  if (prep) drawPrepUI(b);
  // R9: 초반 조작 힌트 (적 클릭 → 집중 공격)
  if (!prep && !b.over && b.t < 14 && !b.dungeon) {
    const ha = Math.min(1, (14 - b.t) / 3) * 0.78;
    if (ha > 0.01) {
      ctx.globalAlpha = ha;
      const hint = '적을 클릭하면 🎯 집중 공격 (+10%)';
      const hw2 = measure(hint, 4.4, 'bold') + 8;
      const hx2 = Math.round(LAYOUT.field.x + LAYOUT.field.w / 2 - hw2 / 2), hy2 = LAYOUT.field.y + LAYOUT.field.h - 11;
      ctx.fillStyle = 'rgba(8,6,16,0.72)'; ctx.fillRect(hx2, hy2, hw2, 9);
      ctx.fillStyle = 'rgba(255,214,90,0.45)'; ctx.fillRect(hx2, hy2, hw2, 0.8);
      txtC(hint, hx2 + hw2 / 2, hy2 + 2, 4.4, '#ffe9a8', 'bold');
      ctx.globalAlpha = 1;
    }
  }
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
/* ═════════ R9: 말풍선 · 집중 타겟 마크 · 리그 HUD ═════════ */
function drawPixSpeech(cx, topY, text, col, fs) {
  fs = fs || 4.2;
  const w = Math.min(110, Math.max(16, Math.ceil(measure(text, fs, 'bold')) + 6));
  const h = fs + 4.2;
  const x0 = Math.round(cx - w / 2), y0 = Math.round(topY);
  // 픽셀 모서리 말풍선 (흰 종이 + 자주빛 1px 테두리)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x0 + 1, y0 + 1.4, w, h);
  ctx.fillStyle = '#fff7e2'; ctx.fillRect(x0 + 1, y0, w - 2, h); ctx.fillRect(x0, y0 + 1, w, h - 2);
  ctx.fillStyle = col || '#3a2a48';
  ctx.fillRect(x0 + 1, y0 - 1, w - 2, 1); ctx.fillRect(x0 + 1, y0 + h, w - 2, 1);
  ctx.fillRect(x0 - 1, y0 + 1, 1, h - 2); ctx.fillRect(x0 + w, y0 + 1, 1, h - 2);
  ctx.fillRect(x0, y0, 1, 1); ctx.fillRect(x0 + w - 1, y0, 1, 1); ctx.fillRect(x0, y0 + h - 1, 1, 1); ctx.fillRect(x0 + w - 1, y0 + h - 1, 1, 1);
  ctx.font = 'bold ' + fs + 'px ' + FONT_STACK;
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#2a1c38';
  ctx.fillText(fitText(text, w - 5, fs, 'bold'), x0 + w / 2, y0 + (h - fs) / 2 + 0.2);
  return { x: x0, y: y0, w, h };
}
function drawBubbles(b) {
  if (!b || !b.bubbles || !b.bubbles.length) return;
  const f = LAYOUT.field;
  let shown = 0;
  for (const bb of b.bubbles) {
    if (bb.t < 0 || bb.t >= bb.dur) continue;
    if (shown >= MAX_BUBBLES) break;
    const u = bb.u; if (!u || u.dead) continue;
    shown++;
    const a = Math.min(1, bb.t / 0.12, (bb.dur - bb.t) / 0.25);
    if (a <= 0.01) continue;
    const fs = 4.3;
    const w = Math.min(104, Math.max(16, Math.ceil(measure(bb.text, fs, 'bold')) + 6));
    const h = fs + 4.2;
    const rise = (1 - Math.min(1, bb.t / 0.16)) * 3;
    const bx = Math.round(clamp(u.x - w / 2, f.x + 2, f.x + f.w - w - 2));
    const by = Math.round(Math.max(f.y + 3, u.y - 46 - h - rise));
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    // 그림자 + 흰 말풍선 + 1px 자주빛 테두리
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(bx + 1, by + 1.4, w, h);
    ctx.fillStyle = '#fff7e2'; ctx.fillRect(bx + 1, by, w - 2, h); ctx.fillRect(bx, by + 1, w, h - 2);
    ctx.fillStyle = '#3a2a48';
    ctx.fillRect(bx + 1, by - 1, w - 2, 1); ctx.fillRect(bx + 1, by + h, w - 2, 1);
    ctx.fillRect(bx - 1, by + 1, 1, h - 2); ctx.fillRect(bx + w, by + 1, 1, h - 2);
    ctx.fillRect(bx, by, 1, 1); ctx.fillRect(bx + w - 1, by, 1, 1); ctx.fillRect(bx, by + h - 1, 1, 1); ctx.fillRect(bx + w - 1, by + h - 1, 1, 1);
    // 말풍선 꼬리 (대상 머리 위로 2px)
    const tx = Math.round(clamp(u.x, bx + 5, bx + w - 8));
    ctx.fillStyle = '#fff7e2'; ctx.fillRect(tx, by + h, 3, 1); ctx.fillRect(tx + 1, by + h + 1, 1, 1);
    ctx.fillStyle = '#3a2a48'; ctx.fillRect(tx - 1, by + h + 1, 1, 1); ctx.fillRect(tx + 3, by + h + 1, 1, 1); ctx.fillRect(tx, by + h + 2, 1, 1); ctx.fillRect(tx + 2, by + h + 2, 1, 1);
    // 텍스트
    ctx.font = 'bold ' + fs + 'px ' + FONT_STACK;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#2a1c38';
    ctx.fillText(fitText(bb.text, w - 5, fs, 'bold'), bx + w / 2, by + (h - fs) / 2 + 0.2);
    ctx.restore();
  }
}
function drawFocusMarker(b) {
  const tgt = (typeof focusTargetOf === 'function') ? focusTargetOf(b) : null;
  if (!tgt) return;
  const h = tgt.isBoss ? 70 : (tgt.summon ? 30 : 44);
  const hw = tgt.isBoss ? 22 : 12;
  const top = tgt.y - h, bot = tgt.y + 4;
  const pulse = 0.6 + 0.4 * Math.sin(G.t * 8);
  const col = 'rgba(255,214,90,' + (0.65 + 0.35 * pulse).toFixed(2) + ')';
  ctx.save();
  // 4모서리 픽셀 브래킷
  ctx.fillStyle = col;
  const L = 6;
  const corners = [[tgt.x - hw, top, 1, 1], [tgt.x + hw, top, -1, 1], [tgt.x - hw, bot, 1, -1], [tgt.x + hw, bot, -1, -1]];
  for (const [cx0, cy0, sx, sy] of corners) {
    ctx.fillRect(sx > 0 ? cx0 : cx0 - L + 1, sy > 0 ? cy0 : cy0 - 1, L, 1);
    ctx.fillRect(sx > 0 ? cx0 : cx0 - 1, sy > 0 ? cy0 : cy0 - L + 1, 1, L);
  }
  // 위쪽 🎯 집중 라벨
  const label = '🎯 집중';
  const fs = 4.6;
  const tw = measure(label, fs, 'bold') + 6;
  const lx = Math.round(clamp(tgt.x - tw / 2, LAYOUT.field.x + 2, LAYOUT.field.x + LAYOUT.field.w - tw - 2));
  const ly = Math.max(LAYOUT.field.y + 2, Math.round(top - 10));
  ctx.fillStyle = 'rgba(30,16,10,0.92)'; ctx.fillRect(lx, ly, tw, 8);
  ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.strokeRect(lx + 0.4, ly + 0.4, tw - 0.8, 7.2);
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(tgt.x) - 1, ly + 8, 3, 1); ctx.fillRect(Math.round(tgt.x), ly + 9, 1, 1);
  ctx.font = 'bold ' + fs + 'px ' + FONT_STACK; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffe27a'; ctx.fillText(label, lx + tw / 2, ly + (8 - fs) / 2 + 0.2);
  // 발밑 펄스 링
  ctx.strokeStyle = 'rgba(255,214,90,' + (0.25 + 0.25 * pulse).toFixed(2) + ')';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(tgt.x, tgt.y + 2, hw + 3 + pulse * 2, 4 + pulse, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
function drawLeagueHud() {
  const L = leagueOf(SAVE.best);
  const fs = 4.4;
  const x0 = 5, y0 = 20.2, h = 5.4;
  const chip = L.short + ' 리그';
  const cw = measure(chip, fs, 'bold') + 5;
  ctx.fillStyle = L.col; ctx.fillRect(x0, y0, cw, h);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x0, y0, cw, 0.8);
  txtC(chip, x0 + cw / 2, y0 + 0.7, fs, '#16121f');
  const tx = x0 + cw + 3;
  const rankTxt = L.rank + '위/' + L.rankTotal + (L.next ? (' · 승격까지 S' + L.nextBest + ' (' + L.need + '스테이지)') : ' · 최고 등급');
  txt(fitText(rankTxt, V.w - tx - 5, fs, '600'), tx, y0 + 0.7, fs, '#d8cff0', 'left', '600');
  // 리그 승격 축하 배너 (토스트 외 별도 강조)
  if (G.leagueUp) {
    const u = G.leagueUp, a = u.t < 0.25 ? u.t / 0.25 : Math.max(0, Math.min(1, (3.2 - u.t) / 0.5));
    if (a > 0.01) {
      ctx.save(); ctx.globalAlpha = a;
      const w = Math.min(V.w - 24, measure(u.name + ' 승격!', 8, 'bold') + 22);
      const x2 = Math.round((V.w - w) / 2), y2 = LAYOUT.hud + 26;
      ctx.fillStyle = 'rgba(10,8,18,0.9)'; ctx.fillRect(x2, y2, w, 16);
      ctx.fillStyle = u.col; ctx.fillRect(x2, y2, w, 1); ctx.fillRect(x2, y2 + 15, w, 1);
      txtC('🏆 ' + u.name + ' 승격!', V.w / 2, y2 + 4, 8, u.col);
      ctx.restore();
    }
  }
}

/* ═════════ 클릭 처리 ═════════ */
function isOverlayOpen() {
  return !!(G.rosterOpen || G.screen === 'roster' || G.screen === 'forge' || G.screen === 'arena' || G.screen === 'dungeon' || G.screen === 'training' || G.gacha || G.dungeonResult);
}
function isScrollOverlay() {
  return false;
}
function closeGacha() {
  const g = G.gacha;
  if (!g) return;
  G.gacha = null;
  // R9: 소환 결과를 닫으면 전장의 해당 아군 머리 위에 짧은 말풍선
  if (g.sayPending) { g.sayPending = false; if (typeof sayOnSummon === 'function') sayOnSummon(g.results); }
  SFX.tap();
}
function handleOverlayClick(p) {
  if (G.gacha) {                                // 소환 결과: 확인을 눌러야 닫힘
    if (G.gacha.t > 0.5) closeGacha();
    return true;
  }
  if (G.dungeonResult) return true;            // 던전 결과창: 버튼으로만 닫힘
  if (!isOverlayOpen()) return false;
  const r = UI.overlayRect;
  const inside = r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  if (!inside) closeCurrentOverlay();          // 창 바깥(어두운 배경) 클릭 = 닫기
  return true;                                 // 창 안쪽 빈 곳 클릭은 전장/벤치로 통과시키지 않는다
}
function closeCurrentOverlay() {
  if (G.gacha) { closeGacha(); return; }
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
  if (G.screen === 'dungeon') { G.screen = 'battle'; SFX.tap(); return; }
  if (G.screen === 'training') { G.screen = 'battle'; SFX.tap(); return; }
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
  if (b.phase === 'prep') { prepPointerDown(p); return; }      // 준비 단계: 드래그/클릭으로 셀 배치
  // R9: 적 유닛을 클릭/터치하면 🎯 집중 타겟 지정 (다시 누르면 해제)
  if (!b.over) {
    const foe = enemyAtPoint(b, p);
    if (foe) { setFocusTarget(b, foe); return; }
  }
  // 유닛을 누르면 그 캐릭터 상세
  for (const u of b.units) {
    if (u.side !== 'ally' || u.dead || !u.charId) continue;
    if (Math.abs(p.x - u.x) < 13 && p.y > u.y - 44 && p.y < u.y + 6) {
      openChar(u.charId, false);
      return;
    }
  }
}
/* 적 유닛 히트 판정 (보스 · 슬라임은 판정 상자 넓게) */
function enemyAtPoint(b, p) {
  let best = null, bd = 1e9;
  for (const u of b.units) {
    if (u.side !== 'enemy' || u.dead) continue;
    const hh = u.isBoss ? 66 : (u.summon ? 30 : 42);
    const hw = u.isBoss ? 24 : ((u.key === 'slime' || u.key === 'kingSlime') ? 18 : 14);
    if (Math.abs(p.x - u.x) <= hw && p.y > u.y - hh && p.y < u.y + 8) {
      const d = Math.abs(p.x - u.x);
      if (d < bd) { bd = d; best = u; }
    }
  }
  return best;
}
/* ═════════ 준비 단계 배치 입력 (PC 마우스 · 모바일 터치 공통 pointer 이벤트) ═════════ */
function prepUnitAtPoint(p) {
  const b = G.battle; if (!b || b.phase !== 'prep') return null;
  const cell = cellAtPoint(p);
  if (cell) {
    const ally = b.units.find(u => u.side === 'ally' && !u.dead && u.charId && u.cell && u.cell.r === cell.r && u.cell.c === cell.c);
    if (ally) return ally;
  }
  // 셀 밖으로 삐져나온 머리/발끝도 잡히게
  let best = null, bd = 1e9;
  for (const u of b.units) {
    if (u.side !== 'ally' || u.dead || !u.charId || !u.cell) continue;
    const hh = LAYOUT.portrait ? 34 : 46, hw = LAYOUT.portrait ? 14 : 16;
    if (Math.abs(p.x - u.x) < hw && p.y > u.y - hh && p.y < u.y + 8) {
      const d = Math.abs(p.x - u.x);
      if (d < bd) { bd = d; best = u; }
    }
  }
  return best;
}
function prepCellLabel(r, c) { return (r + 1) + '행 ' + (c + 1) + '열'; }
function prepPointerDown(p) {
  const b = G.battle; if (!b || b.phase !== 'prep') return;
  const u = prepUnitAtPoint(p);
  if (u) {
    G.prepDrag = { charId: u.charId, prevSel: G.prepSel, from: { r: u.cell.r, c: u.cell.c }, x0: p.x, y0: p.y, x: p.x, y: p.y, moved: false, over: null };
    return;
  }
  const cell = cellAtPoint(p);
  if (cell && G.prepSel) {
    const sel = G.prepSel, cells = resolveTeamCells(SAVE.team, false);
    if (cells[sel]) {
      const occ = cellOccupant(cells, cell.r, cell.c, sel);
      if (setAllyCell(sel, cell.r, cell.c)) { SFX.tap(); msg(occ ? '자리 교환' : '배치 변경', '#8fe0ff', prepCellLabel(cell.r, cell.c)); }
      G.prepSel = null;
    }
  }
}
function prepPointerMove(p) {
  const b = G.battle, d = G.prepDrag;
  if (!b || b.phase !== 'prep' || !d || !IN.down) return;
  d.x = p.x; d.y = p.y;
  if (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) > 4) d.moved = true;
  d.over = cellAtPoint(p);
}
function prepPointerUp(p, cancel) {
  const b = G.battle, d = G.prepDrag;
  if (!d) return;
  G.prepDrag = null;
  if (!b || b.phase !== 'prep' || cancel) return;
  if (!d.moved) {
    // 탭: 이전에 선택된 다른 영웅이 있으면 자리 교환, 없으면 선택 (같은 영웅 다시 탭 = 해제)
    if (d.prevSel && d.prevSel !== d.charId) {
      const selId = d.prevSel, cells = resolveTeamCells(SAVE.team, false);
      const uc = cells[d.charId], sc = cells[selId];
      if (uc && sc) { setAllyCell(selId, uc.r, uc.c); SFX.tap(); msg('자리 교환', '#8fe0ff', prepCellLabel(uc.r, uc.c)); }
      G.prepSel = null;
    } else {
      G.prepSel = (d.prevSel === d.charId) ? null : d.charId;
      if (G.prepSel) SFX.tap();
    }
    return;
  }
  if (d.over) {
    const cells = resolveTeamCells(SAVE.team, false);
    const occ = cellOccupant(cells, d.over.r, d.over.c, d.charId);
    if (setAllyCell(d.charId, d.over.r, d.over.c)) { SFX.tap(); msg(occ ? '자리 교환' : '배치 완료', '#8fe0ff', prepCellLabel(d.over.r, d.over.c)); }
  }
  G.prepSel = null;
}
function openChar(charId, fromRoster) {
  if (SAVE.newChars[charId]) { SAVE.newChars[charId] = 0; writeSave(); }   // NEW 해제: 사용자가 직접 열었을 때만
  G.screen = 'roster';
  G.selectedChar = charId;
  G.rosterOpen = false;
  G.charFromRoster = !!fromRoster;
  UI.charPage = 0;
  UI.charScroll = 0;
  UI.bagPage = 0;
  UI.skillSel = null;
  UI.modalMsg = null;
  SFX.tap();
}
function switchChar(dir) {
  const owned = CHARS.filter(x => gradeOf(x.id) != null).map(x => x.id);
  if (!owned.length) return;
  const i = owned.indexOf(G.selectedChar);
  const ni = (i < 0 ? 0 : i + dir + owned.length) % owned.length;
  const id = owned[ni];
  if (SAVE.newChars[id]) { SAVE.newChars[id] = 0; writeSave(); }
  G.selectedChar = id;
  G.charFromRoster = true;
  UI.bagPage = 0; UI.modalMsg = null; UI.skillSel = null;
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
    u.maxHp = fresh.maxHp; u.rowKey = fresh.rowKey; u.dropBonus = fresh.dropBonus;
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
      if (u.charId) u.cell = allyCellOf(u.charId);
      const p = unitHomePos(u, field);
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
      if (SAVE.autoEquip) { const chg = autoEquipAll(); refreshBattleTeam(); msg('자동 장착 ON', '#8fdc6a', chg.length ? chg.length + '개 슬롯 자동 장착' : '더 좋은 장비가 나오면 자동 장착'); }
      else msg('자동 장착 OFF', '#9fd0ff');
      break;
    case 'autoDeploy':
      SAVE.autoDeploy = !SAVE.autoDeploy; writeSave(); SFX.tap();
      if (SAVE.autoDeploy) { const n = autoDeployBest(); if (SAVE.autoEquip) autoEquipAll(); refreshBattleTeam(); msg('자동 편성 ON', '#8fdc6a', n ? n + '명 자동 교체' : '더 강한 캐릭터가 나오면 자동 교체'); }
      else msg('자동 편성 OFF', '#9fd0ff');
      break;
    case 'summon': G.rosterOpen = true; G.screen = 'battle'; G.selectedChar = null; SFX.tap(); break;
    case 'summon1': doSummon(1); break;
    case 'summon10': doSummon(10); break;
    case 'summonTicket':
      if ((SAVE.tickets || 0) > 0) {
        SAVE.tickets--; writeSave();
        const r = rollSummonOne();
        autoDeployChar(r.charId); if (SAVE.autoEquip) autoEquipAll(); writeSave(); refreshBattleTeam();
        G.gacha = { results: [r], t: 0, cost: 0, n: 1, sayPending: true };
        SFX.recruitReveal(r.grade >= 4);
      } else { SFX.deny(); }
      break;
    case 'gachaOk': closeGacha(); break;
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
    case 'prepStart': startPrepNow(); SFX.tap(); break;
    case 'prepTimer':
      SAVE.prepTimer = !(SAVE.prepTimer !== false);
      writeSave(); SFX.tap();
      if (!SAVE.prepTimer) {
        const pb = G.battle;
        if (pb && pb.phase === 'prep') startPrepNow();
        msg('준비 타이머 OFF', '#9fd0ff', '다음 스테이지부터 바로 전투 시작');
      } else msg('준비 타이머 ON', '#8fdc6a', '전투 전 ' + PREP_TIME + '초 셀 배치 준비');
      break;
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
    // ── 종이인형 장비창 조작 ──
    case 'charPrev': switchChar(-1); break;
    case 'charNext': switchChar(1); break;
    case 'slotSel': UI.slotSel = d || 'weapon'; UI.skillSel = null; UI.bagPage = 0; UI.modalMsg = null; SFX.tap(); break;
    case 'skillSel': UI.skillSel = (UI.skillSel === d) ? null : d; UI.modalMsg = null; SFX.tap(); break;
    case 'bagPrev': UI.bagPage = Math.max(0, (UI.bagPage || 0) - 1); SFX.tap(); break;
    case 'bagNext': UI.bagPage = (UI.bagPage || 0) + 1; SFX.tap(); break;
    case 'partyPick':
      if (d && d !== G.selectedChar && gradeOf(d) != null) {
        if (SAVE.newChars[d]) { SAVE.newChars[d] = 0; writeSave(); }
        G.selectedChar = d; UI.bagPage = 0; UI.modalMsg = null; SFX.tap();
      }
      break;
    case 'bagItem': {
      const it = SAVE.inv.find(x => x.uid === d);
      if (!it) break;
      const sl = itemSlotOf(it);
      equipTo(G.selectedChar, d, sl);
      it.isNew = false; it.seen = 1;
      UI.slotSel = sl;
      UI.skillSel = null;
      SFX.equip();
      msg('장착 완료', '#8fdc6a', itemStatText(it, G.selectedChar));
      refreshBattleTeam(); writeSave();
      break;
    }
    case 'enhanceItem': {
      const it = equippedItem(G.selectedChar, UI.slotSel || 'weapon');
      if (it) doEnhance(it.uid); else SFX.deny();
      break;
    }
    case 'rerollItem': {
      const it = equippedItem(G.selectedChar, UI.slotSel || 'weapon');
      if (it) doReroll(it.uid); else SFX.deny();
      break;
    }
    case 'rowToggle': {
      const next = cycleRow(G.selectedChar);
      if (next) { msg('진형 변경 → ' + ROWS[next].name, ROWS[next].col, ROWS[next].desc); refreshBattleTeam(); }
      break;
    }
    // ── 던전 · 훈련소 · 반복 파밍 ──
    case 'dungeonOpen': G.screen = 'dungeon'; G.rosterOpen = false; G.selectedChar = null; G.farmSel = Math.max(1, SAVE.best || 1); SFX.tap(); break;
    case 'trainingOpen': G.screen = 'training'; G.rosterOpen = false; G.selectedChar = null; SFX.tap(); break;
    case 'dgEnter':
      if (DUNGEONS[d]) {
        G.screen = 'battle'; G.dungeonResult = null;
        startDungeon(d);
        SFX.dungeonStart && SFX.dungeonStart();
      }
      break;
    case 'dgRetry': {
      const t = (G.dungeonResult && G.dungeonResult.type) || G.dungeonRun || 'goblin';
      G.dungeonResult = null; G.screen = 'battle';
      startDungeon(t);
      SFX.dungeonStart && SFX.dungeonStart();
      break;
    }
    case 'dgLeave': leaveDungeon(); SFX.tap(); break;
    case 'farmMinus': G.farmSel = Math.max(1, (G.farmSel || 1) - 1); SFX.tap(); break;
    case 'farmPlus': G.farmSel = Math.min(Math.max(1, SAVE.best || 1), (G.farmSel || 1) + 1); SFX.tap(); break;
    case 'farmEnter': {
      const s = startFarmStage(G.farmSel || SAVE.best || 1);
      msg('스테이지 ' + s + ' 반복 파밍 시작', '#8fdc6a', G.replay ? '보상 +25% · 정수 확정' : '최고 스테이지 — 클리어 시 다음 스테이지로 진행');
      SFX.tap();
      break;
    }
    case 'trainUp': {
      const lv = trainingUp(d);
      if (lv != null) msg(DUNGEONS ? (TRAINING[d] ? TRAINING[d].name + ' Lv.' + lv : '단련 완료') : '', TRAINING[d] ? TRAINING[d].col : '#8ff7ff', TRAINING[d] ? TRAINING[d].desc : '');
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
  if (SAVE.autoEquip) autoEquipAll();
  writeSave();
  SFX.tap();
  refreshBattleTeam();     // 전투를 끊지 않고 출전 명단만 바로 반영
}

/* ═════════ 루프 ═════════ */
let lastT = 0;
function update(dt) {
  G.t += dt;
  if (G.msgT > 0) G.msgT -= dt;
  // R9: 말풍선 수명 · 리그 승격 배너 타이머
  if (G.battle && G.battle.bubbles && G.battle.bubbles.length) {
    for (const bb of G.battle.bubbles) bb.t += dt;
    G.battle.bubbles = G.battle.bubbles.filter(bb => bb.t < bb.dur && bb.u && !bb.u.dead);
  }
  if (G.leagueUp) { G.leagueUp.t += dt; if (G.leagueUp.t > 3.3) G.leagueUp = null; }
  for (const t of G.toast) t.t += dt;
  G.toast = G.toast.filter(t => t.t < 1.8);
  if (G.banner) { G.banner.t += dt; if (G.banner.t > 3.4) G.banner = null; }
  if (G.measure) {
    G.measure.t += dt;
    if (G.measure.phase === 'charge' && G.measure.t > 1.7) finishMeasure();
  }
  if (G.forgeResult) { G.forgeResult.t += dt; if (G.forgeResult.t > 2.6) G.forgeResult = null; }
  if (G.gacha) G.gacha.t += dt;
  if (G.dungeonResult) G.dungeonResult.t = (G.dungeonResult.t || 0) + dt;
  if (UI.modalMsg) { UI.modalMsg.t -= dt; if (UI.modalMsg.t <= 0) UI.modalMsg = null; }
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
  // 궁극기 연출: 화면을 가리는 컷인 팝업 제거 — 전장의 스킬 이펙트만 시원하게 터진다
  updateRewards(dt);
  // 드롭 연출
  for (const d of G.drops) { d.t += dt; if (d.t > 0.85) d.done = true; }
  G.drops = G.drops.filter(d => !d.done);
  // 전투 진행 — 어떤 창(상세·로스터·합성·투기장·영입)을 열어도 배경의 방치 전투는 멈추지 않는다.
  if (G.battle) {
    if (!G.battle.over) {
      if (G.hitstop > 0) G.hitstop = Math.max(0, G.hitstop - dt);   // 히트스톱(짧은 정지 프레임)
      else if (G.battle.phase === 'prep') updateBattle(dt);         // 준비 카운트다운은 배속과 무관하게 실시간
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
  ctx.imageSmoothingEnabled = true;                      // 고해상도 DPR 스케일링 — 선명한 HD 렌더링
  ctx.imageSmoothingQuality = 'high';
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
  drawBenchTooltip();
  if (G.whiteFlash > 0.01) { ctx.fillStyle = 'rgba(255,250,235,' + Math.min(0.5, G.whiteFlash * 0.6) + ')'; ctx.fillRect(0, 0, W, H); }
  drawUltBanner();
  // 모달/오버레이가 열려 있을 때는 전투 배너·토스트가 모달 위에 겹치지 않도록 먼저(아래 레이어로) 그린다.
  const overlayUp = !!(G.rosterOpen || (G.screen === 'roster' && G.selectedChar) || G.screen === 'forge' || G.screen === 'arena' || G.screen === 'dungeon' || G.screen === 'training' || G.gacha || G.dungeonResult);
  if (!overlayUp) { drawToast(); drawBanner(); }
  const preOverlayHot = IN.hot.length;
  let baseOverlay = false;
  if (G.rosterOpen) { drawRoster(); baseOverlay = true; }
  else if (G.screen === 'roster' && G.selectedChar) { drawCharModal(G.selectedChar); baseOverlay = true; }
  else if (G.screen === 'forge') { drawForge(); baseOverlay = true; }
  else if (G.screen === 'arena') { drawArena(); baseOverlay = true; }
  else if (G.screen === 'dungeon') { drawDungeon(); baseOverlay = true; }
  else if (G.screen === 'training') { drawTraining(); baseOverlay = true; }
  let overlayFrom = baseOverlay ? preOverlayHot : -1;
  if (G.gacha) { overlayFrom = IN.hot.length; UI.overlayRect = null; drawGacha(); baseOverlay = true; }
  if (G.dungeonResult) {
    overlayFrom = IN.hot.length;
    drawDungeonResult();
    baseOverlay = true;
  }
  IN.overlayHotFrom = baseOverlay ? overlayFrom : -1;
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
  if (SAVE.autoEquip) autoEquipAll();     // 저장된 장비도 5슬롯 전부 최고 실성능으로 정리(빈 슬롯·미교체분 보정)
  G.stage = SAVE.stage || 1;
  startBattle('stage');
  requestAnimationFrame(loop);
}
window.addEventListener('load', boot);
if (document.readyState === 'complete') boot();
