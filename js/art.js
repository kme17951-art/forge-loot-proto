'use strict';
/* ═══════════════════════════════════════════════════════════════
   ART — 2D 관절형 캐릭터 · 몬스터 일러스트 렌더러 (외부 이미지 0)
   모든 캐릭터는 머리·얼굴·눈빛·머리·몸통·팔·다리·망토·무기를
   코드로 합성해 그리는 2.5~3등신 정교한 2D 캐릭터다.
   좌표계: 발밑 중심(0,0), 위가 -(음수) y. opt.s 로 배율 조절.
   ═══════════════════════════════════════════════════════════════ */
const ART = (() => {
  const OUT = '#140f1e';
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const lp = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);

  function paint(g, fill, stroke, lw) {
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1.05; g.stroke(); }
  }
  function ellPath(g, x, y, rx, ry, rot) {
    g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
  }
  function limb(g, x1, y1, x2, y2, w, color, oc, ow) {
    g.lineCap = 'round';
    g.strokeStyle = oc; g.lineWidth = w + (ow == null ? 1.9 : ow);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }

  /* ───────── 머리카락 뒤편 (긴 머리) ───────── */
  function drawHairBack(g, a, cc, oc, headR, headRy) {
    const hs = a.hs || 'short';
    const hc = cc(a.hair || '#3a2a2a');
    if (hs === 'long' || hs === 'flow') {
      g.beginPath();
      g.moveTo(-headR - 0.6, -1.0);
      g.quadraticCurveTo(-headR - 2.4, headRy * 1.1, -headR - 1.2, headRy + (hs === 'flow' ? 9.5 : 6.0));
      g.quadraticCurveTo(0, headRy + (hs === 'flow' ? 11.5 : 8.0), headR + 1.4, headRy + (hs === 'flow' ? 9.5 : 6.0));
      g.quadraticCurveTo(headR + 2.6, headRy * 1.1, headR + 0.6, -1.0);
      g.closePath();
      paint(g, hc, oc, 1.05);
    } else if (hs === 'pony') {
      g.beginPath();
      g.moveTo(-headR * 0.2, -headRy * 0.7);
      g.quadraticCurveTo(-headR - 3.6, -headRy * 0.2, -headR - 2.8, headRy + 5.5);
      g.quadraticCurveTo(-headR - 0.6, headRy + 4.0, -headR + 1.2, headRy * 0.2);
      g.closePath();
      paint(g, hc, oc, 1.0);
    } else if (hs === 'twin') {
      for (const sgn of [-1, 1]) {
        g.beginPath();
        g.moveTo(sgn * (headR * 0.82), -headRy * 0.2);
        g.quadraticCurveTo(sgn * (headR + 3.2), headRy * 0.9, sgn * (headR + 1.8), headRy + 6.5);
        g.quadraticCurveTo(sgn * (headR + 0.2), headRy + 1.0, sgn * (headR * 0.5), headRy * 0.5);
        g.closePath();
        paint(g, hc, oc, 1.0);
      }
    }
  }

  /* ───────── 앞머리 ───────── */
  function drawHairFront(g, a, cc, oc, headR, headRy, white, sil) {
    const hs = a.hs || 'short';
    if (hs === 'none' || hs === 'bald') return;
    const hc = cc(a.hair || '#3a2a2a');
    const hc2 = cc(a.hair2 || lighten(a.hair || '#3a2a2a', 0.28));
    if (hs === 'flame') {
      for (let i = -2; i <= 2; i++) {
        const bx = i * headR * 0.42, hh = 5.0 + (i === 0 ? 2.6 : Math.abs(i) === 1 ? 1.2 : 0);
        g.beginPath();
        g.moveTo(bx - 1.9, -headRy * 0.42);
        g.quadraticCurveTo(bx - 1.4, -headRy - hh * 0.45, bx + i * 0.3, -headRy - hh);
        g.quadraticCurveTo(bx + 1.6, -headRy - hh * 0.35, bx + 1.9, -headRy * 0.42);
        g.closePath();
        paint(g, i % 2 === 0 ? hc : hc2, oc, 1.0);
      }
      g.beginPath(); g.ellipse(0, -headRy * 0.42, headR + 0.5, headRy * 0.62, 0, Math.PI, Math.PI * 2); g.closePath();
      paint(g, hc, oc, 1.0);
      return;
    }
    // 기본 캡 + 앞머리
    g.beginPath();
    g.ellipse(0, -0.8, headR + 0.6, headRy + 0.2, 0, Math.PI * 1.02, Math.PI * 1.99);
    g.lineTo(headR + 0.45, -headRy * 0.16);
    g.lineTo(headR * 0.66, -headRy * 0.44);
    g.lineTo(headR * 0.32, -headRy * 0.14);
    g.lineTo(0.4, -headRy * 0.46);
    g.lineTo(-headR * 0.34, -headRy * 0.12);
    g.lineTo(-headR * 0.68, -headRy * 0.44);
    g.lineTo(-headR - 0.45, -headRy * 0.16);
    g.closePath();
    paint(g, hc, oc, 1.05);
    if (!white && !sil) {
      g.beginPath(); g.ellipse(-headR * 0.34, -headRy * 0.64, headR * 0.42, 0.75, -0.5, 0, Math.PI * 2);
      g.fillStyle = hc2; g.fill();
    }
    if (hs === 'spiky') {
      for (let i = -1; i <= 1; i++) {
        const bx = i * headR * 0.5;
        g.beginPath();
        g.moveTo(bx - 1.7, -headRy * 0.72);
        g.lineTo(bx + i * 0.9 + 0.6, -headRy - 2.8 - (i === 0 ? 1.2 : 0));
        g.lineTo(bx + 2.0, -headRy * 0.66);
        g.closePath(); paint(g, hc, oc, 1.0);
      }
    }
    if (hs === 'long' || hs === 'flow') {
      for (const sgn of [-1, 1]) {
        g.beginPath();
        g.moveTo(sgn * (headR - 0.3), -headRy * 0.36);
        g.quadraticCurveTo(sgn * (headR + 1.9), 0, sgn * (headR + 0.9), headRy + (hs === 'flow' ? 6.5 : 3.6));
        g.lineTo(sgn * (headR - 1.0), headRy * 0.9);
        g.closePath();
        paint(g, hc, oc, 1.0);
      }
    }
  }

  /* ───────── 무기 (원점 = 손, +x 방향) ───────── */
  function drawWeapon(g, type, a, cc, oc) {
    const wc = cc(a.wcol || '#e8eef8');
    const wc2 = cc(a.wcol2 || '#d9a441');
    const wl = cc('#eef4ff');
    const grip = cc('#5a3a22');
    if (type === 'none' || !type) return;
    if (type === 'sword') {
      g.beginPath(); g.moveTo(1.6, -1.15); g.lineTo(11.6, -0.95); g.lineTo(13.8, 0); g.lineTo(11.6, 0.95); g.lineTo(1.6, 1.15); g.closePath();
      paint(g, wc, oc, 1.0);
      g.strokeStyle = wl; g.lineWidth = 0.55; g.beginPath(); g.moveTo(2.6, -0.25); g.lineTo(11.2, -0.2); g.stroke();
      g.fillStyle = wc2; g.strokeStyle = oc; g.lineWidth = 1.0;
      g.beginPath(); g.rect(0.9, -2.6, 1.5, 5.2); g.fill(); g.stroke();
      g.fillStyle = grip; g.beginPath(); g.rect(-1.7, -0.85, 2.6, 1.7); g.fill(); g.stroke();
      g.fillStyle = wc2; g.beginPath(); g.arc(-2.1, 0, 1.0, 0, Math.PI * 2); g.fill(); g.stroke();
    } else if (type === 'great') {
      g.beginPath(); g.moveTo(2.0, -2.3); g.lineTo(15.0, -1.9); g.lineTo(18.6, 0); g.lineTo(15.0, 1.9); g.lineTo(2.0, 2.3); g.closePath();
      paint(g, wc, oc, 1.1);
      g.strokeStyle = wl; g.lineWidth = 0.65; g.beginPath(); g.moveTo(3.2, -0.5); g.lineTo(14.4, -0.45); g.stroke();
      g.fillStyle = wc2; g.strokeStyle = oc; g.lineWidth = 1.05;
      g.beginPath(); g.rect(1.0, -3.5, 1.7, 7.0); g.fill(); g.stroke();
      g.fillStyle = grip; g.beginPath(); g.rect(-2.4, -0.95, 3.4, 1.9); g.fill(); g.stroke();
      g.fillStyle = wc2; g.beginPath(); g.arc(-2.8, 0, 1.15, 0, Math.PI * 2); g.fill(); g.stroke();
    } else if (type === 'dagger') {
      g.beginPath(); g.moveTo(1.2, -1.2); g.lineTo(6.6, -0.9); g.lineTo(9.0, 0); g.lineTo(6.6, 0.9); g.lineTo(1.2, 1.2); g.closePath();
      paint(g, wc, oc, 1.0);
      g.fillStyle = wc2; g.strokeStyle = oc; g.lineWidth = 0.9;
      g.beginPath(); g.rect(0.7, -2.1, 1.2, 4.2); g.fill(); g.stroke();
      g.fillStyle = grip; g.beginPath(); g.rect(-1.4, -0.8, 2.1, 1.6); g.fill(); g.stroke();
    } else if (type === 'axe') {
      g.strokeStyle = oc; g.lineWidth = 2.9; g.beginPath(); g.moveTo(-3, 0); g.lineTo(14.5, 0); g.stroke();
      g.strokeStyle = grip; g.lineWidth = 1.7; g.beginPath(); g.moveTo(-3, 0); g.lineTo(14.5, 0); g.stroke();
      g.beginPath(); g.moveTo(8.2, -0.4); g.quadraticCurveTo(10.5, -5.6, 15.8, -5.0); g.quadraticCurveTo(13.2, -2.0, 14.2, 0);
      g.quadraticCurveTo(13.2, 2.0, 15.8, 5.0); g.quadraticCurveTo(10.5, 5.6, 8.2, 0.4); g.closePath();
      paint(g, wc, oc, 1.05);
      g.strokeStyle = wl; g.lineWidth = 0.5; g.beginPath(); g.moveTo(13.4, -4.0); g.quadraticCurveTo(12.6, 0, 13.4, 4.0); g.stroke();
    } else if (type === 'spear') {
      g.strokeStyle = oc; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-4.5, 0); g.lineTo(17.5, 0); g.stroke();
      g.strokeStyle = grip; g.lineWidth = 1.35; g.beginPath(); g.moveTo(-4.5, 0); g.lineTo(17.5, 0); g.stroke();
      g.fillStyle = wc2; g.beginPath(); g.rect(16.2, -1.6, 1.4, 3.2); g.fill(); g.strokeStyle = oc; g.lineWidth = 0.8; g.stroke();
      g.beginPath(); g.moveTo(17.2, -2.3); g.lineTo(24.0, 0); g.lineTo(17.2, 2.3); g.closePath();
      paint(g, wc, oc, 1.0);
      g.strokeStyle = wl; g.lineWidth = 0.5; g.beginPath(); g.moveTo(18.2, 0); g.lineTo(22.8, 0); g.stroke();
    } else if (type === 'hammer') {
      g.strokeStyle = oc; g.lineWidth = 3.0; g.beginPath(); g.moveTo(-3.4, 0); g.lineTo(12.6, 0); g.stroke();
      g.strokeStyle = grip; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-3.4, 0); g.lineTo(12.6, 0); g.stroke();
      g.fillStyle = wc; g.strokeStyle = oc; g.lineWidth = 1.1;
      g.beginPath(); g.rect(9.2, -4.8, 6.6, 9.6); g.fill(); g.stroke();
      g.fillStyle = wc2; g.beginPath(); g.rect(10.8, -4.8, 1.8, 9.6); g.fill(); g.stroke();
      g.strokeStyle = wl; g.lineWidth = 0.5; g.beginPath(); g.moveTo(13.2, -4.0); g.lineTo(13.2, 4.0); g.stroke();
    } else if (type === 'bow') {
      g.strokeStyle = oc; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(0.5, -8.4); g.quadraticCurveTo(7.4, -5.2, 7.4, 0); g.quadraticCurveTo(7.4, 5.2, 0.5, 8.4); g.stroke();
      g.strokeStyle = wc; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(0.5, -8.4); g.quadraticCurveTo(7.4, -5.2, 7.4, 0); g.quadraticCurveTo(7.4, 5.2, 0.5, 8.4); g.stroke();
      g.strokeStyle = cc('#e8e0d0'); g.lineWidth = 0.45;
      g.beginPath(); g.moveTo(0.5, -8.4); g.lineTo(0.5, 8.4); g.stroke();
      g.fillStyle = wc2; g.beginPath(); g.arc(4.6, 0, 1.4, 0, Math.PI * 2); g.fill();
    } else if (type === 'staff') {
      g.strokeStyle = oc; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-4.5, 0); g.lineTo(11.5, 0); g.stroke();
      g.strokeStyle = cc('#7a5634'); g.lineWidth = 1.3; g.beginPath(); g.moveTo(-4.5, 0); g.lineTo(11.5, 0); g.stroke();
      g.strokeStyle = oc; g.lineWidth = 2.2; g.beginPath(); g.arc(13.4, 0, 3.1, -1.25, 1.25); g.stroke();
      g.strokeStyle = wc2; g.lineWidth = 1.2; g.beginPath(); g.arc(13.4, 0, 3.1, -1.25, 1.25); g.stroke();
      if (!cc.__white) { g.globalAlpha *= 0.35; ellPath(g, 15.4, 0, 4.6, 4.6); g.fillStyle = wc; g.fill(); g.globalAlpha /= 0.35; }
      ellPath(g, 15.4, 0, 2.5, 2.5); paint(g, wc, oc, 0.9);
      ellPath(g, 14.6, -0.8, 0.8, 0.8); g.fillStyle = wl; g.fill();
    } else if (type === 'gun') {
      g.fillStyle = grip; g.strokeStyle = oc; g.lineWidth = 1.0;
      g.beginPath(); g.rect(-4.0, -1.5, 4.2, 3.4); g.fill(); g.stroke();
      g.fillStyle = wc; g.beginPath(); g.rect(-0.4, -2.4, 6.4, 3.2); g.fill(); g.stroke();
      g.fillStyle = cc('#cfd4de'); g.beginPath(); g.rect(5.8, -1.7, 8.0, 1.8); g.fill(); g.stroke();
      g.fillStyle = wc2; g.beginPath(); g.rect(3.0, -2.9, 1.3, 4.0); g.fill(); g.stroke();
      g.fillStyle = wl; g.beginPath(); g.rect(13.4, -1.6, 0.9, 1.6); g.fill();
    } else if (type === 'orb') {
      // 손에 든 오브는 따로 그리지 않음(손 위에 떠 있는 마법 구체로 그림)
    } else if (type === 'club') {
      g.strokeStyle = oc; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-1, 0); g.lineTo(7, 0); g.stroke();
      g.strokeStyle = grip; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-1, 0); g.lineTo(7, 0); g.stroke();
      ellPath(g, 9.2, 0, 4.2, 3.4); paint(g, cc('#8a6a4a'), oc, 1.0);
    }
  }

  /* ───────── 머리 장식 ───────── */
  function drawHeadgear(g, a, cc, oc, headR, headRy, t, white, sil) {
    const hg = a.hg || null;
    const topY = -headRy;
    if (a.halo) {
      const hy = -headRy - 3.6 + Math.sin(t * 2.2) * 0.5;
      g.save();
      g.globalAlpha *= 0.35; ellPath(g, 0, hy, headR * 1.15, 1.9); g.fillStyle = cc(a.halo); g.fill();
      g.globalAlpha /= 0.35;
      g.strokeStyle = cc(a.halo); g.lineWidth = 1.35; ellPath(g, 0, hy, headR * 0.95, 1.25); g.stroke();
      g.strokeStyle = cc('#ffffff'); g.lineWidth = 0.45; ellPath(g, 0, hy - 0.2, headR * 0.95, 1.2); g.stroke();
      g.restore();
    }
    if (a.helm) {
      const hc = cc(a.helm), hl = cc(lighten(a.helm, 0.4)), hd = cc(darken(a.helm, 0.35));
      // 돔
      g.beginPath();
      g.moveTo(-headR - 0.9, -0.6);
      g.quadraticCurveTo(-headR - 0.9, topY - 1.8, 0, topY - 1.9);
      g.quadraticCurveTo(headR + 0.9, topY - 1.8, headR + 0.9, -0.6);
      g.lineTo(headR + 0.5, -0.2);
      g.lineTo(headR * 0.38, -1.4);
      g.lineTo(-headR * 0.38, -1.4);
      g.lineTo(-headR - 0.5, -0.2);
      g.closePath();
      paint(g, hc, oc, 1.1);
      // 광택
      if (!white && !sil) { g.beginPath(); g.ellipse(-headR * 0.35, topY * 0.7, headR * 0.4, 0.8, -0.4, 0, Math.PI * 2); g.fillStyle = hl; g.fill(); }
      // 볼가드
      g.fillStyle = hd; g.strokeStyle = oc; g.lineWidth = 0.9;
      g.beginPath(); g.rect(-headR - 0.9, -0.6, 1.6, headRy * 0.9); g.fill(); g.stroke();
      g.beginPath(); g.rect(headR - 0.7, -0.6, 1.6, headRy * 0.9); g.fill(); g.stroke();
      g.fillStyle = cc(a.c3 || '#ffd76a'); g.beginPath(); g.rect(-0.55, topY - 1.9, 1.1, headRy + 1.0); g.fill();
      if (hg === 'horn' && a.horns) {
        const hcol = cc(a.horns);
        for (const sgn of [-1, 1]) {
          g.beginPath();
          g.moveTo(sgn * (headR + 0.2), topY * 0.55);
          g.quadraticCurveTo(sgn * (headR + 3.4), topY * 0.7, sgn * (headR + 3.6), topY - 3.0);
          g.quadraticCurveTo(sgn * (headR + 2.0), topY * 0.35, sgn * (headR * 0.75), topY * 0.42);
          g.closePath(); paint(g, hcol, oc, 0.95);
        }
      }
    }
    if (a.plume) {
      const pc = cc(a.plume);
      g.beginPath();
      g.moveTo(-1.6, topY - 1.6);
      g.quadraticCurveTo(1.0, topY - 5.2, 5.2, topY - 3.4);
      g.quadraticCurveTo(2.2, topY - 2.6, 1.8, topY - 1.2);
      g.closePath(); paint(g, pc, oc, 0.95);
    }
    if (hg === 'helm' && !a.helm) { /* nothing */ }
    if (a.crown) {
      const cc2 = cc(a.crown);
      g.beginPath();
      g.moveTo(-headR * 0.85, topY * 0.62);
      g.lineTo(-headR * 0.85, topY * 0.1); g.lineTo(-headR * 0.5, topY * 0.5); g.lineTo(-headR * 0.2, topY * 0.0);
      g.lineTo(0, topY * 0.42); g.lineTo(headR * 0.2, topY * 0.0); g.lineTo(headR * 0.5, topY * 0.5); g.lineTo(headR * 0.85, topY * 0.1);
      g.lineTo(headR * 0.85, topY * 0.62); g.closePath();
      paint(g, cc2, oc, 1.0);
      g.fillStyle = cc('#e8434a'); g.beginPath(); g.arc(0, topY * 0.42, 0.75, 0, Math.PI * 2); g.fill();
    }
    if (a.tiara) {
      const tc = cc(a.tiara);
      g.beginPath(); g.moveTo(-headR * 0.8, topY * 0.55); g.lineTo(0, topY * 0.05); g.lineTo(headR * 0.8, topY * 0.55);
      g.lineTo(headR * 0.75, topY * 0.78); g.lineTo(0, topY * 0.3); g.lineTo(-headR * 0.75, topY * 0.78); g.closePath();
      paint(g, tc, oc, 0.9);
      g.fillStyle = cc('#ffffff'); g.beginPath(); g.arc(0, topY * 0.3, 0.7, 0, Math.PI * 2); g.fill();
    }
    if (a.iceCrown) {
      const ic = cc(a.iceCrown);
      for (let i = -2; i <= 2; i++) {
        const bx = i * headR * 0.4, hh = i === 0 ? 4.2 : Math.abs(i) === 1 ? 3.2 : 2.2;
        g.beginPath(); g.moveTo(bx - 0.95, topY * 0.5); g.lineTo(bx, topY * 0.5 - hh); g.lineTo(bx + 0.95, topY * 0.5); g.closePath();
        paint(g, ic, oc, 0.8);
        g.strokeStyle = cc('#ffffff'); g.lineWidth = 0.4; g.beginPath(); g.moveTo(bx, topY * 0.5 - hh + 0.8); g.lineTo(bx, topY * 0.5 - 0.4); g.stroke();
      }
      g.fillStyle = ic; g.strokeStyle = oc; g.lineWidth = 0.7; g.beginPath(); g.rect(-headR * 0.85, topY * 0.42, headR * 1.7, 1.2); g.fill(); g.stroke();
    }
    if (a.hood) {
      const hc = cc(a.hood), hd = cc(darken(a.hood, 0.35));
      g.beginPath();
      g.moveTo(-headR - 1.6, headRy * 1.25);
      g.quadraticCurveTo(-headR - 2.4, -headRy * 0.5, 0, topY - 1.9);
      g.quadraticCurveTo(headR + 2.4, -headRy * 0.5, headR + 1.6, headRy * 1.25);
      g.quadraticCurveTo(headR * 0.8, headRy * 0.35, headR * 0.62, -headRy * 0.1);
      g.quadraticCurveTo(0, -headRy - 0.1, -headR * 0.62, -headRy * 0.1);
      g.quadraticCurveTo(-headR * 0.8, headRy * 0.35, -headR - 1.6, headRy * 1.25);
      g.closePath();
      paint(g, hc, oc, 1.05);
      g.strokeStyle = hd; g.lineWidth = 0.9; g.beginPath();
      g.moveTo(-headR * 0.62, -headRy * 0.1); g.quadraticCurveTo(0, -headRy - 0.1, headR * 0.62, -headRy * 0.1); g.stroke();
      if (a.feather) {
        const fc = cc(a.feather);
        g.beginPath(); g.moveTo(headR * 0.35, topY - 0.6);
        g.quadraticCurveTo(headR * 1.4, topY - 3.6, headR * 2.0, topY - 4.6);
        g.quadraticCurveTo(headR * 1.3, topY - 2.0, headR * 0.8, topY - 0.2);
        g.closePath(); paint(g, fc, oc, 0.85);
      }
    }
    if (a.hat === 'witch') {
      const wc = cc(a.hatCol || '#3a1a2a'), wl2 = cc(lighten(a.hatCol || '#3a1a2a', 0.3));
      g.beginPath(); g.ellipse(0, topY * 0.62, headR * 1.9, 1.7, 0, 0, Math.PI * 2); paint(g, wc, oc, 1.05);
      g.beginPath();
      g.moveTo(-headR * 0.8, topY * 0.56);
      g.quadraticCurveTo(-headR * 0.35, topY - 3.2, headR * 0.7, topY - 6.4);
      g.quadraticCurveTo(headR * 0.9, topY - 2.6, headR * 1.25, topY * 0.56);
      g.closePath(); paint(g, wc, oc, 1.05);
      g.strokeStyle = cc(a.c3 || '#ffd76a'); g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(-headR * 0.82, topY * 0.36); g.lineTo(headR * 1.15, topY * 0.36); g.stroke();
      g.strokeStyle = wl2; g.lineWidth = 0.5;
      g.beginPath(); g.moveTo(-headR * 0.3, topY - 0.4); g.lineTo(headR * 0.6, topY - 4.4); g.stroke();
    }
    if (a.hat === 'pirate') {
      const pc = cc(a.hatCol || '#241a22');
      g.beginPath();
      g.moveTo(-headR * 2.0, topY * 0.5);
      g.quadraticCurveTo(-headR * 1.2, topY - 1.6, 0, topY - 2.2);
      g.quadraticCurveTo(headR * 1.2, topY - 1.6, headR * 2.0, topY * 0.5);
      g.quadraticCurveTo(headR * 0.9, topY * 0.86, 0, topY * 0.62);
      g.quadraticCurveTo(-headR * 0.9, topY * 0.86, -headR * 2.0, topY * 0.5);
      g.closePath(); paint(g, pc, oc, 1.05);
      g.strokeStyle = cc('#e8b64c'); g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(-headR * 1.3, topY * 0.5); g.quadraticCurveTo(0, topY * 0.15, headR * 1.3, topY * 0.5); g.stroke();
      ellPath(g, 0, topY * 0.0, 1.3, 1.5); g.fillStyle = cc('#f2ead8'); g.fill();
    }
    if (a.hat === 'turban') {
      const tc = cc(a.hatCol || '#c8a050');
      ellPath(g, 0, topY * 0.28, headR + 1.9, headRy * 0.9); paint(g, tc, oc, 1.05);
      g.beginPath(); g.ellipse(0, topY * 0.2, headR + 1.2, headRy * 0.66, -0.35, Math.PI * 1.05, Math.PI * 1.85); g.strokeStyle = cc(darken(a.hatCol || '#c8a050', 0.3)); g.lineWidth = 0.8; g.stroke();
      ellPath(g, 0.4, topY * 0.56, 1.25, 1.25); paint(g, cc('#ffe27a'), oc, 0.7);
      g.beginPath(); g.moveTo(headR + 1.5, topY * 0.5); g.quadraticCurveTo(headR + 4.0, 0.6, headR + 2.8, headRy + 3.4);
      g.lineTo(headR + 1.2, headRy + 2.2); g.closePath(); paint(g, tc, oc, 0.95);
    }
    if (a.pumpkin) {
      const pkc = cc(a.pumpkin);
      ellPath(g, 0, 0.2, headR + 2.0, headRy + 0.9); paint(g, pkc, oc, 1.15);
      g.strokeStyle = cc(darken(a.pumpkin, 0.28)); g.lineWidth = 0.7;
      g.beginPath(); g.ellipse(0, 0.2, headR * 0.96, headRy * 1.05, 0, -1.3, 1.3); g.stroke();
      g.beginPath(); g.ellipse(0, 0.2, headR * 0.6, headRy * 1.05, 0, -1.2, 1.2); g.stroke();
      // 잭오랜턴 얼굴
      g.fillStyle = cc('#2a1408');
      g.beginPath(); g.moveTo(-3.2, -1.0); g.lineTo(-1.1, -1.0); g.lineTo(-2.0, 0.4); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(1.1, -1.0); g.lineTo(3.2, -1.0); g.lineTo(2.2, 0.4); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(-2.6, 2.0); g.lineTo(-1.3, 2.9); g.lineTo(0, 2.0); g.lineTo(1.3, 2.9); g.lineTo(2.6, 2.0); g.lineTo(1.6, 3.5); g.lineTo(0, 2.8); g.lineTo(-1.6, 3.5); g.closePath(); g.fill();
      g.strokeStyle = cc('#4e7a2a'); g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -headRy - 0.6); g.lineTo(0.8, -headRy - 2.4); g.stroke();
      // 발광
      if (!white && !sil) {
        g.globalAlpha *= 0.5; ellPath(g, -2.1, -0.3, 1.4, 1.2); g.fillStyle = '#ffe27a'; g.fill();
        ellPath(g, 2.2, -0.3, 1.4, 1.2); g.fill(); g.globalAlpha /= 0.5;
      }
    }
    if (a.skull) {
      const sc = cc('#e8e2cf');
      g.beginPath(); g.ellipse(0, -1.0, headR * 0.98, headRy * 0.92, 0, 0, Math.PI * 2); paint(g, sc, oc, 1.05);
      g.fillStyle = cc('#17121f');
      g.beginPath(); g.ellipse(-1.7, -0.7, 1.45, 1.7, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(1.9, -0.7, 1.45, 1.7, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(0.1, 1.5); g.lineTo(-0.7, 2.5); g.lineTo(0.9, 2.5); g.closePath(); g.fill();
      g.strokeStyle = cc('#17121f'); g.lineWidth = 0.55;
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 1.1, 3.3); g.lineTo(i * 1.1, 4.4); g.stroke(); }
      if (a.glow) {
        g.fillStyle = cc(a.glow);
        ellPath(g, -1.7, -0.7, 0.6, 0.6); g.fill(); ellPath(g, 1.9, -0.7, 0.6, 0.6); g.fill();
      }
    }
    if (a.robotHead) {
      const rc = cc(a.robotHead), rd = cc(darken(a.robotHead, 0.35));
      g.beginPath(); g.rect(-headR - 0.4, -headRy - 0.6, headR * 2 + 0.8, headRy * 2 + 0.6); paint(g, rc, oc, 1.15);
      g.fillStyle = rd; g.beginPath(); g.rect(-headR * 0.82, -2.6, headR * 1.64, 3.6); g.fill();
      if (!white && !sil) {
        g.fillStyle = cc(a.glow || '#8ff7ff');
        g.beginPath(); g.ellipse(-1.7, -0.8, 1.15, 0.95, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(2.0, -0.8, 1.15, 0.95, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(-1.9, -1.1, 0.4, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(1.8, -1.1, 0.4, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = oc; g.lineWidth = 1.0; g.fillStyle = cc(a.wcol2 || '#ffd35a');
      g.beginPath(); g.rect(-0.7, -headRy - 2.6, 1.4, 2.2); g.fill(); g.stroke();
      ellPath(g, 0, -headRy - 2.9, 1.1, 1.1); paint(g, cc(a.wcol2 || '#ffd35a'), oc, 0.8);
      // 그리드 입
      g.strokeStyle = rd; g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(-1.8, 2.6); g.lineTo(2.2, 2.6); g.stroke();
      g.beginPath(); g.moveTo(-0.8, 1.9); g.lineTo(-0.8, 3.3); g.stroke();
      g.beginPath(); g.moveTo(0.4, 1.9); g.lineTo(0.4, 3.3); g.stroke();
      g.beginPath(); g.moveTo(1.5, 1.9); g.lineTo(1.5, 3.3); g.stroke();
    }
    if (a.mask) {
      const mc = cc(a.mask);
      g.beginPath();
      g.moveTo(-headR - 0.2, 0.5);
      g.quadraticCurveTo(0.4, 0.1, headR + 0.5, 0.5);
      g.quadraticCurveTo(headR + 0.4, headRy + 1.0, 0.4, headRy + 1.2);
      g.quadraticCurveTo(-headR - 0.1, headRy + 1.0, -headR - 0.2, 0.5);
      g.closePath(); paint(g, mc, oc, 0.95);
    }
    if (a.veil) {
      const vc = cc(a.veil);
      g.save(); g.globalAlpha *= 0.86;
      g.beginPath();
      g.moveTo(-headR - 2.2, headRy * 1.5);
      g.quadraticCurveTo(-headR - 2.4, -headRy * 0.6, 0, topY - 1.7);
      g.quadraticCurveTo(headR + 2.4, -headRy * 0.6, headR + 2.2, headRy * 1.5);
      g.quadraticCurveTo(headR * 1.2, headRy * 0.6, headR * 0.72, -headRy * 0.3);
      g.quadraticCurveTo(0, -headRy - 0.2, -headR * 0.72, -headRy * 0.3);
      g.quadraticCurveTo(-headR * 1.2, headRy * 0.6, -headR - 2.2, headRy * 1.5);
      g.closePath(); paint(g, vc, oc, 0.9);
      g.restore();
      g.strokeStyle = cc(a.c3 || '#ffe27a'); g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(-headR - 2.0, headRy * 1.4); g.lineTo(headR + 2.0, headRy * 1.4); g.stroke();
    }
    if (a.goggles) {
      g.strokeStyle = oc; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-headR - 0.4, topY * 0.55); g.lineTo(headR + 0.5, topY * 0.55); g.stroke();
      g.strokeStyle = cc('#3a3a4a'); g.lineWidth = 0.8; g.beginPath(); g.moveTo(-headR - 0.4, topY * 0.55); g.lineTo(headR + 0.5, topY * 0.55); g.stroke();
      for (const bx of [-2.3, 2.2]) {
        ellPath(g, bx, topY * 0.55, 2.0, 1.9); paint(g, cc('#3a3a4a'), oc, 0.9);
        ellPath(g, bx, topY * 0.55, 1.35, 1.25); paint(g, cc('#8ff7ff'), oc, 0.5);
        ellPath(g, bx - 0.4, topY * 0.55 - 0.4, 0.45, 0.4); g.fillStyle = cc('#ffffff'); g.fill();
      }
    }
    if (a.eyepatch) {
      g.strokeStyle = cc('#1c1620'); g.lineWidth = 0.8; g.beginPath(); g.moveTo(-headR - 0.3, -1.8); g.lineTo(headR + 0.4, -2.4); g.stroke();
      ellPath(g, -1.4, -0.2, 1.9, 1.8); paint(g, cc('#1c1620'), oc, 0.8);
    }
    if (a.ears === 'cat' || a.ears === 'fox') {
      const ec = cc(a.earCol || a.hair || '#e8a050');
      const big = a.ears === 'fox' ? 1.25 : 1;
      for (const sgn of [-1, 1]) {
        g.beginPath();
        g.moveTo(sgn * headR * 0.28, topY * 0.42);
        g.lineTo(sgn * headR * 0.66, topY - 3.6 * big);
        g.lineTo(sgn * headR * 1.02, topY * 0.3);
        g.closePath(); paint(g, ec, oc, 0.95);
        g.beginPath();
        g.moveTo(sgn * headR * 0.48, topY * 0.3);
        g.lineTo(sgn * headR * 0.68, topY - 2.2 * big);
        g.lineTo(sgn * headR * 0.86, topY * 0.3);
        g.closePath(); g.fillStyle = cc('#ffc0d0'); g.fill();
      }
    }
    if (a.ears === 'elf' || a.ears === 'goblin') {
      const ec = cc(a.earCol || a.skin || '#f2c49b');
      const L = a.ears === 'goblin' ? 3.6 : 4.4;
      for (const sgn of [-1, 1]) {
        g.beginPath();
        g.moveTo(sgn * (headR - 0.6), -0.8);
        g.lineTo(sgn * (headR + L), a.ears === 'goblin' ? -2.6 : -2.0);
        g.lineTo(sgn * (headR - 0.2), 0.9);
        g.closePath(); paint(g, ec, oc, 0.9);
      }
    }
    if (a.horns && !a.helm && hg !== 'horn') {
      const hc = cc(a.horns);
      for (const sgn of [-1, 1]) {
        g.beginPath();
        g.moveTo(sgn * headR * 0.4, topY * 0.6);
        g.quadraticCurveTo(sgn * headR * 0.86, topY - 1.4, sgn * headR * (a.hornBig ? 1.3 : 1.0), topY - 3.4);
        g.quadraticCurveTo(sgn * headR * 0.9, topY * 0.0, sgn * headR * 0.82, topY * 0.55);
        g.closePath(); paint(g, hc, oc, 0.95);
      }
    }
  }

  /* ───────── 파이터 본체 ───────── */
  function renderFighter(g, def, a, opt, white) {
    const sil = !!opt.sil;
    const cc = v => white ? '#ffffff' : (sil ? '#07050d' : v);
    cc.__white = white;
    const oc = cc(OUT);
    const t = opt.t || 0;
    const anim = opt.anim || 'idle';
    const H = a.h || 33;
    const build = a.build || 'hero';
    const isChibi = build === 'chibi', isGolem = build === 'golem', isRobot = build === 'robot';
    const bulky = build === 'bulky' || isGolem, slim = build === 'slim';
    const isMer = a.tail === 'mer';

    const w = opt.atk;
    const cast = !!opt.cast;
    const hurt = cl(opt.hurt || 0, 0, 1);
    const moving = anim === 'walk';
    const phase = t * 10.5;
    const breath = Math.sin(t * 2.1);
    const bob = moving ? -Math.abs(Math.sin(phase)) * 1.15 : breath * 0.32;
    const legSwing = moving ? Math.sin(phase) * 0.48 : 0;
    const armSwing = moving ? Math.sin(phase) * 0.3 : 0;

    let frontAng = 0.36 + armSwing, backAng = -0.24 - armSwing * 0.8;
    let lunge = 0;
    if (cast) { frontAng = -2.45; backAng = -0.55; }
    if (w != null) {
      const p = cl(w, 0, 1);
      if (p < 0.3) frontAng = lp(0.36, -2.35, ease(p / 0.3));
      else if (p < 0.62) { const k = (p - 0.3) / 0.32; frontAng = lp(-2.35, 1.35, ease(k)); }
      else frontAng = lp(1.35, 0.36, (p - 0.62) / 0.38);
      lunge = Math.sin(cl(p / 0.62, 0, 1) * Math.PI) * 1.9;
      backAng = lp(-0.24, -0.9, Math.sin(p * Math.PI));
    }

    const shoulderW = H * (isGolem ? 0.50 : bulky ? 0.46 : slim ? 0.33 : isChibi ? 0.37 : 0.38);
    const legLen = H * (isChibi ? 0.27 : isGolem ? 0.30 : 0.34);
    const torsoH = H * (isChibi ? 0.27 : isGolem ? 0.34 : 0.33);
    const hipY = -legLen, shoulderY = hipY - torsoH;
    const headR = H * (isChibi ? 0.18 : isGolem ? 0.12 : 0.155);
    const headRy = headR * 1.08;
    const headCy = shoulderY - headRy * 0.86 - 0.6;
    const hipW = shoulderW * 0.66;

    const c1 = cc(a.c1 || '#5a5a7a'), c2 = cc(a.c2 || '#2e2a40'), c3 = cc(a.c3 || '#ffd76a');
    const body = a.body || 'armor';
    const skin = cc(a.skin || '#f2c49b'), skinD = cc(a.skinD || darken(a.skin || '#f2c49b', 0.22));
    const armW = H * (isGolem ? 0.15 : bulky ? 0.105 : 0.078);
    const legW = H * (isGolem ? 0.15 : bulky ? 0.108 : isChibi ? 0.095 : 0.088);
    const armL = H * (isChibi ? 0.26 : isGolem ? 0.32 : 0.30);

    g.save();
    g.translate(opt.x || 0, opt.y || 0);
    g.scale((opt.facing === -1 ? -1 : 1) * (opt.s != null ? opt.s : 1), (opt.s != null ? opt.s : 1));
    if (hurt > 0.01) { g.translate(-1.7 * hurt, 0); g.rotate(-0.13 * hurt); }
    g.lineJoin = 'round'; g.lineCap = 'round';

    // 그림자
    if (!opt.noShadow) {
      g.fillStyle = 'rgba(0,0,0,0.34)';
      g.beginPath(); g.ellipse(0, 0.8, shoulderW * 0.62, 1.85, 0, 0, Math.PI * 2); g.fill();
    }
    // 각성/시전 오라
    if (opt.aura && !sil && !white) {
      const pulse = 0.55 + Math.sin(t * 4) * 0.2;
      g.save(); g.globalAlpha *= 0.42 * pulse;
      const gr = g.createRadialGradient(0, -H * 0.45, 1, 0, -H * 0.45, H * 0.78);
      gr.addColorStop(0, opt.aura); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(-H * 0.8, -H * 1.25, H * 1.6, H * 1.7);
      g.restore();
    }

    g.translate(lunge, bob);

    /* ── 뒤 레이어: 날개 · 꼬리 · 망토 · 활통 · 태엽 ── */
    // 날개
    if (a.wings) {
      const wg = a.wings, flap = Math.sin(t * 3.4) * 0.14 + (cast ? 0.25 : 0);
      const wc = cc(wg.c1 || '#ffffff'), wc2 = cc(wg.c2 || '#c8d8ff');
      for (const sgn of [-1, 1]) {
        g.save();
        g.translate(sgn * shoulderW * 0.18, shoulderY + 1.8);
        g.scale(sgn, 1);
        g.rotate(-0.25 - flap);
        if (wg.t === 'feather') {
          g.beginPath();
          g.moveTo(0, 0); g.quadraticCurveTo(2.5, -6.5, 10.5, -8.2); g.quadraticCurveTo(8.4, -4.8, 10.0, -4.0);
          g.quadraticCurveTo(7.2, -2.4, 9.0, -1.2); g.quadraticCurveTo(6.0, 0.2, 7.6, 1.8); g.quadraticCurveTo(3.2, 2.0, 0, 0.8);
          g.closePath(); paint(g, wc, oc, 1.0);
          g.strokeStyle = wc2; g.lineWidth = 0.7; g.beginPath(); g.moveTo(1.4, -0.3); g.lineTo(9.2, -6.4); g.stroke();
          g.beginPath(); g.moveTo(1.6, 0.4); g.lineTo(8.4, -1.4); g.stroke();
        } else if (wg.t === 'bat') {
          g.beginPath();
          g.moveTo(0, 0); g.quadraticCurveTo(2.2, -6.2, 5.0, -4.2); g.lineTo(6.4, -7.0);
          g.quadraticCurveTo(8.2, -4.6, 9.4, -5.6); g.quadraticCurveTo(8.8, -2.0, 7.4, -0.2);
          g.quadraticCurveTo(5.2, -1.2, 3.6, 1.2); g.quadraticCurveTo(1.8, -0.4, 0, 0.9);
          g.closePath(); paint(g, wc, oc, 1.0);
          g.strokeStyle = wc2; g.lineWidth = 0.6; g.beginPath(); g.moveTo(1.4, -0.8); g.lineTo(6.2, -4.2); g.stroke();
        } else if (wg.t === 'fairy') {
          g.globalAlpha *= 0.78;
          for (const k of [0, 1]) {
            g.save(); g.rotate(-k * 0.75);
            ellPath(g, 4.2, -2.6, 4.4, 2.5, -0.4); paint(g, k ? wc2 : wc, oc, 0.8);
            g.restore();
          }
          g.globalAlpha /= 0.78;
        } else if (wg.t === 'dragon') {
          g.beginPath();
          g.moveTo(0, 0); g.quadraticCurveTo(1.8, -5.2, 5.2, -3.6); g.lineTo(6.2, -5.8);
          g.quadraticCurveTo(7.6, -3.4, 8.8, -3.8); g.quadraticCurveTo(6.4, -0.4, 4.6, 1.0); g.closePath();
          paint(g, wc, oc, 0.95);
          g.strokeStyle = wc2; g.lineWidth = 0.6; g.beginPath(); g.moveTo(1.2, -0.4); g.lineTo(5.2, -3.2); g.stroke();
        }
        g.restore();
      }
    }
    // 꼬리
    if (a.tail === 'fox9') {
      const n = a.tailN || 5, tc = cc(a.tailCol || '#ffd9a0'), tc2 = cc(a.tailCol2 || '#fff3e0');
      for (let i = 0; i < n; i++) {
        const spread = i / (n - 1);
        const ang = lp(-2.65, -0.95, spread) + Math.sin(t * 2.2 + i * 1.3) * 0.09;
        g.save(); g.translate(-hipW * 0.25, hipY + 1.6); g.rotate(ang);
        g.beginPath();
        g.moveTo(0, -1.5); g.quadraticCurveTo(H * 0.18, -3.6, H * 0.42, -2.6);
        g.quadraticCurveTo(H * 0.5, 0, H * 0.42, 2.6); g.quadraticCurveTo(H * 0.18, 3.4, 0, 1.5); g.closePath();
        paint(g, tc, oc, 1.0);
        ellPath(g, H * 0.43, 0, 2.5, 2.3); paint(g, tc2, oc, 0.8);
        g.restore();
      }
    } else if (a.tail === 'cat') {
      const tc = cc(a.tailCol || '#e8a050');
      const sway = Math.sin(t * 3) * 2.2;
      g.strokeStyle = oc; g.lineWidth = 3.3; g.beginPath(); g.moveTo(-hipW * 0.35, hipY + 1);
      g.quadraticCurveTo(-shoulderW * 0.9, hipY - 2 + sway * 0.4, -shoulderW * 0.8 + sway, hipY - 8 - sway * 0.4); g.stroke();
      g.strokeStyle = tc; g.lineWidth = 2.0; g.beginPath(); g.moveTo(-hipW * 0.35, hipY + 1);
      g.quadraticCurveTo(-shoulderW * 0.9, hipY - 2 + sway * 0.4, -shoulderW * 0.8 + sway, hipY - 8 - sway * 0.4); g.stroke();
    } else if (a.tail === 'dragon') {
      const tc = cc(a.tailCol || '#4a8a6a');
      const sway = Math.sin(t * 2.6) * 1.8;
      g.beginPath();
      g.moveTo(-hipW * 0.3, hipY - 1);
      g.quadraticCurveTo(-shoulderW * 0.95, hipY + 2, -shoulderW * 0.85 + sway, hipY - 5.5 - sway * 0.3);
      g.quadraticCurveTo(-shoulderW * 0.55, hipY - 0.6, -hipW * 0.1, hipY + 2.6);
      g.closePath(); paint(g, tc, oc, 1.0);
    }

    // 망토
    if (a.cape) {
      const cp = cc(a.cape), cpd = cc(darken(a.cape, 0.3));
      const len = (a.capeLen != null ? a.capeLen : 0.8);
      const bottom = hipY + legLen * len + 1.2;
      const sway = Math.sin(t * 2.4) * 1.3 + (moving ? -1.6 : 0) + (cast ? -1.2 : 0);
      g.beginPath();
      g.moveTo(-shoulderW * 0.42, shoulderY + 0.8);
      g.quadraticCurveTo(-shoulderW * 0.8, shoulderY + torsoH * 0.5, -shoulderW * 0.72 - sway, bottom);
      g.quadraticCurveTo(0, bottom + 2.0, shoulderW * 0.72 - sway * 0.7, bottom);
      g.quadraticCurveTo(shoulderW * 0.8, shoulderY + torsoH * 0.5, shoulderW * 0.42, shoulderY + 0.8);
      g.closePath();
      paint(g, cp, oc, 1.1);
      g.strokeStyle = cpd; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(-shoulderW * 0.34, shoulderY + 2.5); g.quadraticCurveTo(-shoulderW * 0.5, bottom - 1.5, -shoulderW * 0.42 - sway * 0.6, bottom - 1.0); g.stroke();
    }
    // 활통
    if (a.quiver) {
      g.save(); g.translate(-shoulderW * 0.34, shoulderY + 0.4); g.rotate(0.4);
      g.fillStyle = cc('#7a5634'); g.strokeStyle = oc; g.lineWidth = 0.9;
      g.beginPath(); g.rect(-1.9, -4.6, 3.8, 10.5); g.fill(); g.stroke();
      g.strokeStyle = cc('#e8e0d0'); g.lineWidth = 0.8;
      for (const ax of [-1.0, 0.2, 1.2]) { g.beginPath(); g.moveTo(ax, -4.4); g.lineTo(ax - 0.4, -7.4); g.stroke(); }
      g.restore();
    }
    // 태엽 열쇠
    if (a.key) {
      const kc = cc(a.key);
      g.save(); g.translate(-shoulderW * 0.42, shoulderY + torsoH * 0.42); g.rotate(Math.sin(t * 3) * 0.25);
      g.strokeStyle = oc; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(-3.4, 0); g.stroke();
      g.strokeStyle = kc; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(-3.4, 0); g.stroke();
      g.strokeStyle = oc; g.lineWidth = 2.6; ellPath(g, -5.4, -1.5, 2.0, 1.5); g.stroke(); ellPath(g, -5.4, 1.5, 2.0, 1.5); g.stroke();
      g.strokeStyle = kc; g.lineWidth = 1.3; ellPath(g, -5.4, -1.5, 2.0, 1.5); g.stroke(); ellPath(g, -5.4, 1.5, 2.0, 1.5); g.stroke();
      g.restore();
    }
    // 악기(음유시인)
    if (a.offhand === 'lute') {
      g.save(); g.translate(-shoulderW * 0.5, shoulderY + torsoH * 0.6); g.rotate(-0.5);
      ellPath(g, 0, 0, 4.2, 5.4); paint(g, cc('#b06a3a'), oc, 1.0);
      g.strokeStyle = cc('#e8c888'); g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, -4.8); g.lineTo(0, -12.5); g.stroke();
      ellPath(g, 0, 1.2, 1.5, 1.7); g.fillStyle = cc('#3a2414'); g.fill();
      g.restore();
    }

    /* ── 다리 ── */
    if (isMer) {
      // 인어 꼬리
      const tc = cc(a.tailCol || '#4fb7ff'), tc2 = cc(a.tailCol2 || '#2a86b8');
      g.beginPath();
      g.moveTo(-hipW * 0.46, hipY - 0.5); g.lineTo(hipW * 0.46, hipY - 0.5);
      g.quadraticCurveTo(hipW * 0.9, hipY + legLen * 0.5, hipW * 0.35, hipY + legLen * 0.72);
      g.quadraticCurveTo(hipW * 0.2, hipY + legLen * 0.85, hipW * 0.5, -0.6);
      g.quadraticCurveTo(-hipW * 0.1, 0.4, -hipW * 0.4, -0.9);
      g.quadraticCurveTo(-hipW * 0.2, hipY + legLen * 0.55, -hipW * 0.46, hipY - 0.5);
      g.closePath(); paint(g, tc, oc, 1.1);
      g.strokeStyle = tc2; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(-hipW * 0.3, hipY + 2.5); g.quadraticCurveTo(0, hipY + legLen * 0.5, 0, -2.5); g.stroke();
      // 지느러미
      g.beginPath(); g.moveTo(hipW * 0.1, -1.6); g.quadraticCurveTo(hipW * 1.3, -3.8, hipW * 1.6, -0.2);
      g.quadraticCurveTo(hipW * 0.9, 0.6, hipW * 0.2, 0.4); g.closePath(); paint(g, cc(a.c3 || '#d6f4ff'), oc, 0.9);
    } else {
      const legs = [
        { sgn: -1, ang: -0.06 - legSwing, back: true },
        { sgn: 1, ang: 0.06 + legSwing, back: false }
      ];
      for (const L of legs) {
        const hx = L.sgn * hipW * 0.27, lhx = hipW * 0.27;
        const fx = hx + Math.sin(L.ang) * (legLen - 0.4);
        const fy = -0.5 + Math.cos(L.ang) * (legLen - 0.4) - legLen + 0.5;
        const footX = fx, footY = lp(hipY, 0, 1) + (Math.cos(L.ang) * legLen) - legLen + 0.2;
        const y2 = hipY + Math.cos(L.ang) * (legLen - 1.0) + 0.3;
        limb(g, hx, hipY, fx, y2, legW, L.back ? cc(darken(a.c2 || '#2e2a40', 0.2)) : c2, oc);
        // 부츠
        ellPath(g, fx + 0.5, y2 + 0.5, legW * 0.72, 1.45); paint(g, cc(a.boot || '#2a2233'), oc, 0.9);
      }
    }

    /* ── 뒷팔 ── */
    const armOff = isGolem ? 0.56 : bulky ? 0.45 : 0.40;
    const bsX = -shoulderW * armOff, bsY = shoulderY + 1.8;
    const bhX = bsX + Math.sin(backAng) * armL, bhY = bsY + Math.cos(backAng) * armL;
    const sleeve = body === 'robe' ? c1 : (body === 'plate' || body === 'robot' ? (a.armor || c1) : c1);
    limb(g, bsX, bsY, bhX, bhY, armW, cc(darken(sleeve, 0.14)), oc);
    ellPath(g, bhX, bhY + 0.3, armW * (isGolem ? 0.82 : 0.56), armW * (isGolem ? 0.82 : 0.56)); paint(g, a.gloves ? cc(a.gloves) : (isGolem ? cc(darken(a.c1 || '#7a7a70', 0.12)) : skin), oc, 0.85);
    // 쌍수 무기 (뒷손)
    if (a.dual) {
      g.save(); g.translate(bhX, bhY); g.rotate(backAng + 2.6);
      drawWeapon(g, def._dualType || (def.weapon === 'dagger' ? 'dagger' : 'dagger'), a, cc, oc);
      g.restore();
    }
    if (a.offhand === 'shield' || a.offhand === 'shieldBig') {
      // 등 뒤로 멘 작은 방패 (뒷팔 옆)
      const shc = cc(a.shieldCol || '#5f8fc0'), shl = cc(lighten(a.shieldCol || '#5f8fc0', 0.4));
      g.save(); g.translate(-shoulderW * 0.56, shoulderY + torsoH * 0.62); g.rotate(-0.12);
      g.beginPath(); g.moveTo(-3.4, -5); g.lineTo(3.4, -5); g.lineTo(3.4, 1.8); g.quadraticCurveTo(0, 6.2, -3.4, 1.8); g.closePath();
      paint(g, shc, oc, 1.05);
      g.fillStyle = shl; g.beginPath(); g.rect(-2.6, -4.2, 1.3, 6.4); g.fill();
      g.restore();
    }

    /* ── 몸통 ── */
    const tw = shoulderW, bw2 = hipW;
    g.beginPath();
    g.moveTo(-tw / 2 + 1.4, shoulderY);
    g.lineTo(tw / 2 - 1.4, shoulderY);
    g.quadraticCurveTo(tw / 2, shoulderY, tw / 2, shoulderY + 1.3);
    g.lineTo(bw2 * 0.54, hipY + 1.4);
    g.quadraticCurveTo(bw2 * 0.5, hipY + 2.6, bw2 * 0.5 - 1.2, hipY + 2.6);
    g.lineTo(-bw2 * 0.5 + 1.2, hipY + 2.6);
    g.quadraticCurveTo(-bw2 * 0.5, hipY + 2.6, -bw2 * 0.54, hipY + 1.4);
    g.lineTo(-tw / 2, shoulderY + 1.3);
    g.quadraticCurveTo(-tw / 2, shoulderY, -tw / 2 + 1.4, shoulderY);
    g.closePath();
    paint(g, c1, oc, 1.15);

    if (body === 'rock') {
      // 바위 균열 & 이끼
      g.strokeStyle = cc(a.crack || darken(a.c1 || '#7a7a70', 0.4)); g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(-tw * 0.25, shoulderY + 2); g.lineTo(-tw * 0.05, shoulderY + torsoH * 0.5); g.lineTo(-tw * 0.2, hipY - 0.5); g.stroke();
      g.beginPath(); g.moveTo(tw * 0.28, shoulderY + 3); g.lineTo(tw * 0.1, shoulderY + torsoH * 0.55); g.stroke();
      if (a.glow || a.aura) {
        g.strokeStyle = cc(a.aura || a.glow); g.lineWidth = 0.9;
        g.beginPath(); g.moveTo(0, shoulderY + torsoH * 0.35); g.lineTo(-tw * 0.12, shoulderY + torsoH * 0.6); g.lineTo(tw * 0.08, hipY - 0.8); g.stroke();
      }
    } else if (a.armor) {
      const ac = cc(a.armor), al = cc(lighten(a.armor, 0.38)), ad = cc(darken(a.armor, 0.3));
      g.beginPath();
      g.moveTo(-tw * 0.42, shoulderY + 1.2); g.lineTo(tw * 0.42, shoulderY + 1.2);
      g.lineTo(tw * 0.34, shoulderY + torsoH * 0.72); g.lineTo(0, shoulderY + torsoH * 0.86); g.lineTo(-tw * 0.34, shoulderY + torsoH * 0.72);
      g.closePath(); paint(g, ac, oc, 1.0);
      if (body === 'plate') {
        g.strokeStyle = ad; g.lineWidth = 0.7; g.beginPath(); g.moveTo(0, shoulderY + 1.6); g.lineTo(0, shoulderY + torsoH * 0.8); g.stroke();
        g.beginPath(); g.moveTo(-tw * 0.32, shoulderY + torsoH * 0.46); g.lineTo(tw * 0.32, shoulderY + torsoH * 0.46); g.stroke();
      }
      if (!white && !sil) { g.fillStyle = al; g.beginPath(); g.ellipse(-tw * 0.2, shoulderY + torsoH * 0.26, tw * 0.18, 0.85, -0.4, 0, Math.PI * 2); g.fill(); }
      if (a.emblem) { g.fillStyle = cc(a.emblem); ellPath(g, 0, shoulderY + torsoH * 0.4, 1.3, 1.3); g.fill(); }
    } else if (body === 'robe') {
      g.strokeStyle = cc(darken(a.c1 || '#7a52a8', 0.3)); g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(0, shoulderY + 1.4); g.lineTo(0, hipY + 1.8); g.stroke();
      if (a.sash) { g.strokeStyle = cc(a.sash); g.lineWidth = 1.4; g.beginPath(); g.moveTo(-tw * 0.36, shoulderY + 1.4); g.lineTo(hipW * 0.36, hipY + 0.6); g.stroke(); }
    } else if (body === 'bone') {
      // 갈비뼈
      g.strokeStyle = cc('#a39c85'); g.lineWidth = 0.85;
      for (let i = 0; i < 3; i++) {
        const yy = shoulderY + 2.0 + i * 1.9;
        g.beginPath(); g.moveTo(-tw * 0.3, yy); g.quadraticCurveTo(0, yy + 1.0, tw * 0.3, yy); g.stroke();
      }
      g.beginPath(); g.moveTo(0, shoulderY + 0.8); g.lineTo(0, hipY + 1.4); g.stroke();
    } else if (body === 'dragon') {
      // 배 스케일
      g.fillStyle = cc(a.belly || lighten(a.skin || '#8fe0b0', 0.3));
      g.beginPath(); g.ellipse(0, shoulderY + torsoH * 0.56, tw * 0.26, torsoH * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = cc(darken(a.skin || '#8fe0b0', 0.2)); g.lineWidth = 0.55;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-tw * 0.2, shoulderY + torsoH * (0.4 + i * 0.16)); g.lineTo(tw * 0.2, shoulderY + torsoH * (0.4 + i * 0.16)); g.stroke(); }
    } else if (body === 'robot') {
      g.fillStyle = cc(darken(a.c1 || '#b0b0a0', 0.3));
      g.beginPath(); g.rect(-tw * 0.3, shoulderY + torsoH * 0.35, tw * 0.6, torsoH * 0.3); g.fill();
      g.fillStyle = cc(a.wcol2 || '#ffd35a'); ellPath(g, 0, shoulderY + torsoH * 0.5, 1.5, 1.5); g.fill();
      g.strokeStyle = cc('#5a5a4a'); g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(-tw * 0.4, shoulderY + torsoH * 0.72); g.lineTo(tw * 0.4, shoulderY + torsoH * 0.72); g.stroke();
    } else if (body === 'leather') {
      g.strokeStyle = cc(darken(a.c1 || '#8c3131', 0.35)); g.lineWidth = 0.65;
      g.beginPath(); g.moveTo(-tw * 0.3, shoulderY + 1.4); g.lineTo(hipW * 0.3, hipY + 1.2); g.stroke();
      g.beginPath(); g.moveTo(tw * 0.3, shoulderY + 1.4); g.lineTo(-hipW * 0.3, hipY + 1.2); g.stroke();
    }
    // 벨트
    if (body !== 'bone' && body !== 'rock') {
      g.fillStyle = c3; g.strokeStyle = oc; g.lineWidth = 0.8;
      g.beginPath(); g.rect(-bw2 * 0.5, hipY - 0.2, bw2, 1.8); g.fill(); g.stroke();
      g.fillStyle = cc('#fff3c4'); g.beginPath(); g.rect(-1.1, hipY - 0.35, 2.2, 2.1); g.fill();
    } else if (body === 'rock' && a.beltMoss) {
      g.fillStyle = cc(a.beltMoss); g.beginPath(); g.rect(-bw2 * 0.5, hipY - 0.2, bw2, 1.8); g.fill();
    }
    // 스커트 / 로브 자락
    if (a.robe || a.skirt) {
      const rc = cc(a.skirt || a.c1 || '#ffffff');
      const rl = a.robe ? legLen + 1.6 : legLen * 0.5;
      const rw = bw2 * (a.robe ? 1.05 : 0.9);
      const hem = Math.sin(t * 2.4) * 0.7;
      g.beginPath();
      g.moveTo(-bw2 * 0.5, hipY + 0.6); g.lineTo(bw2 * 0.5, hipY + 0.6);
      g.quadraticCurveTo(rw * 0.7 + hem, hipY + rl * 0.6, rw * 0.62 + hem, hipY + rl);
      g.quadraticCurveTo(0, hipY + rl + 1.5, -rw * 0.62 + hem, hipY + rl);
      g.quadraticCurveTo(-rw * 0.7 + hem, hipY + rl * 0.6, -bw2 * 0.5, hipY + 0.6);
      g.closePath(); paint(g, rc, oc, 1.1);
      g.strokeStyle = cc(darken(a.skirt || a.c1 || '#ffffff', 0.28)); g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(-rw * 0.2, hipY + 3); g.lineTo(-rw * 0.28 + hem, hipY + rl - 0.8); g.stroke();
      g.beginPath(); g.moveTo(rw * 0.2, hipY + 3); g.lineTo(rw * 0.26 + hem, hipY + rl - 0.8); g.stroke();
      if (a.robe) {
        g.strokeStyle = c3; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(-rw * 0.55 + hem, hipY + rl - 1.3); g.quadraticCurveTo(0, hipY + rl + 0.4, rw * 0.55 + hem, hipY + rl - 1.3); g.stroke();
      }
    }
    // 어깨 견갑
    if (a.shoulder) {
      const sc = cc(a.shoulder), sl = cc(lighten(a.shoulder, 0.35));
      for (const sgn of [-1, 1]) {
        ellPath(g, sgn * (tw * 0.5 - 0.4), shoulderY + 1.7, 2.5, 2.0, sgn * 0.3); paint(g, sc, oc, 1.0);
        if (!white && !sil) { ellPath(g, sgn * (tw * 0.5 - 0.7), shoulderY + 1.1, 1.2, 0.6, sgn * 0.3); g.fillStyle = sl; g.fill(); }
      }
    }
    // 목 / 스카프 / 깃
    g.fillStyle = skin; g.strokeStyle = oc; g.lineWidth = 0.9;
    g.beginPath(); g.rect(-1.5, shoulderY - 2.4, 3.0, 3.2); g.fill(); g.stroke();
    if (a.scarf) {
      const scc = cc(a.scarf);
      g.beginPath(); g.ellipse(0.3, shoulderY - 0.4, tw * 0.42, 1.9, 0, 0, Math.PI * 2); paint(g, scc, oc, 1.0);
      const fl = Math.sin(t * 4) * 1.6;
      g.beginPath(); g.moveTo(-tw * 0.3, shoulderY - 0.2); g.quadraticCurveTo(-tw * 0.9, shoulderY + 1.5 + fl, -tw * 1.15, shoulderY + 4.6 + fl);
      g.lineTo(-tw * 0.85, shoulderY + 5.2 + fl); g.quadraticCurveTo(-tw * 0.6, shoulderY + 2.5, -tw * 0.1, shoulderY + 1.0); g.closePath();
      paint(g, scc, oc, 0.95);
    }
    if (a.collar) {
      const clc = cc(a.collar);
      g.beginPath(); g.moveTo(-2.6, shoulderY - 0.4); g.lineTo(-4.6, shoulderY - 5.4); g.lineTo(-0.8, shoulderY - 1.6); g.closePath(); paint(g, clc, oc, 0.95);
      g.beginPath(); g.moveTo(2.6, shoulderY - 0.4); g.lineTo(4.6, shoulderY - 5.4); g.lineTo(0.8, shoulderY - 1.6); g.closePath(); paint(g, clc, oc, 0.95);
    }

    /* ── 앞팔 + 무기 ── */
    const fsX = shoulderW * armOff, fsY = shoulderY + 1.8;
    // 무기 뒤(방패/앞팔) 판단: 무기부터 그려 팔이 위로 오게
    const fhX = fsX + Math.sin(frontAng) * armL, fhY = fsY + Math.cos(frontAng) * armL;
    const wtype = a.weapon || def.weapon || 'sword';
    if (wtype !== 'orb' && wtype !== 'none') {
      let phi;
      if (wtype === 'bow') phi = frontAng * 0.35 - 1.35;
      else if (wtype === 'staff') phi = -1.5 + (frontAng - 0.36) * 0.4;
      else if (wtype === 'gun') phi = (frontAng - 0.36) * 0.55;
      else phi = frontAng - 0.95;
      g.save(); g.translate(fhX, fhY); g.rotate(phi);
      drawWeapon(g, wtype, a, cc, oc);
      g.restore();
    }
    // 앞팔
    limb(g, fsX, fsY, fhX, fhY, armW, sleeve, oc);
    ellPath(g, fhX, fhY + 0.3, armW * (isGolem ? 0.86 : 0.56), armW * (isGolem ? 0.86 : 0.56)); paint(g, a.gloves ? cc(a.gloves) : (isGolem ? cc(a.c1 || '#7a7a70') : skin), oc, 0.85);
    // 오브류(손 위에 떠 있는 마법 구체)
    if (wtype === 'orb') {
      const oc2 = cc(a.wcol || '#8ff7ff');
      const ox = fhX + 2.2, oy = fhY - 4.2 + Math.sin(t * 3.4) * 0.8;
      if (!white && !sil) { g.save(); g.globalAlpha *= 0.4; ellPath(g, ox, oy, 5.2, 5.2); g.fillStyle = oc2; g.fill(); g.restore(); }
      ellPath(g, ox, oy, 2.7, 2.7); paint(g, oc2, oc, 0.9);
      ellPath(g, ox - 0.8, oy - 0.9, 0.9, 0.9); g.fillStyle = cc('#ffffff'); g.fill();
    }
    // 방패(앞)
    if (a.offhand === 'shieldBig' || a.offhand === 'shield') {
      const big = a.offhand === 'shieldBig';
      const shc = cc(a.shieldCol || '#5f8fc0'), shl = cc(lighten(a.shieldCol || '#5f8fc0', 0.42)), shd = cc(darken(a.shieldCol || '#5f8fc0', 0.35));
      const sx = big ? fsX + 2.0 : fsX + 1.4, sy = shoulderY + torsoH * (big ? 0.7 : 0.62);
      const sw2 = big ? 5.4 : 3.6, sh2 = big ? 8.4 : 5.6;
      g.save(); g.translate(sx, sy); g.rotate(0.08);
      g.beginPath(); g.moveTo(-sw2, -sh2); g.lineTo(sw2, -sh2); g.lineTo(sw2, sh2 * 0.3); g.quadraticCurveTo(0, sh2 * 1.25, -sw2, sh2 * 0.3); g.closePath();
      paint(g, shc, oc, 1.15);
      g.strokeStyle = shd; g.lineWidth = 0.75;
      g.beginPath(); g.moveTo(-sw2 + 1.2, -sh2 + 0.6); g.lineTo(sw2 - 1.2, -sh2 + 0.6); g.lineTo(sw2 - 1.2, sh2 * 0.25); g.quadraticCurveTo(0, sh2 * 0.95, -sw2 + 1.2, sh2 * 0.25); g.closePath(); g.stroke();
      g.fillStyle = shl; g.beginPath(); g.rect(-sw2 + 1.8, -sh2 + 1.4, 1.2, sh2 * 0.9); g.fill();
      g.fillStyle = c3; ellPath(g, 0, 0, 1.4, 1.6); g.fill();
      g.restore();
    } else if (a.offhand === 'fan') {
      const fcc = cc(a.fanCol || '#ff9ac0');
      g.save(); g.translate(fsX + 3.4, shoulderY + torsoH * 0.42); g.rotate(0.6 + Math.sin(t * 3) * 0.08);
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 5.2, -1.0, 0.5); g.closePath(); paint(g, fcc, oc, 0.95);
      g.strokeStyle = oc; g.lineWidth = 0.5;
      for (let i = 0; i < 4; i++) { const a2 = -0.85 + i * 0.35; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a2) * 4.8, Math.sin(a2) * 4.8); g.stroke(); }
      g.restore();
    }

    /* ── 머리 ── */
    g.save();
    g.translate(0, headCy + (moving ? 0 : breath * 0.18));
    if (hurt > 0.01) g.rotate(-0.06 * hurt);
    if (isRobot) {
      // 로봇은 머리통 자체를 박스로
      drawHeadgear(g, a, cc, oc, headR, headRy, t, white, sil);
      g.restore();
      g.restore();
      return;
    }
    drawHairBack(g, a, cc, oc, headR, headRy);
    // 얼굴 (스컬/펌킨은 헤드기어에서 얼굴을 그림)
    if (!a.skull && !a.pumpkin) {
      ellPath(g, 0, 0, headR, headRy); paint(g, skin, oc, 1.15);
      if (!white && !sil) {
        g.save(); g.globalAlpha *= 0.26; ellPath(g, 0.6, headRy * 0.42, headR * 0.78, headRy * 0.44); g.fillStyle = skinD; g.fill(); g.restore();
      }
      // 볼터치
      if (a.blush && !white && !sil) {
        g.save(); g.globalAlpha *= 0.5; ellPath(g, -2.6, 1.5, 1.5, 0.85); g.fillStyle = '#ff8aa0'; g.fill(); ellPath(g, 2.7, 1.5, 1.5, 0.85); g.fill(); g.restore();
      }
      // 눈
      const exL = -1.75, exR = 2.05, eyY = -0.15;
      const blink = (t % 4.6) < 0.11;
      if (a.glow) {
        for (const ex of [exL, exR]) {
          if (!white && !sil) { g.save(); g.globalAlpha *= 0.45; ellPath(g, ex, eyY, 1.9, 1.9); g.fillStyle = cc(a.glow); g.fill(); g.restore(); }
          ellPath(g, ex, eyY, 1.15, 1.35); g.fillStyle = cc(a.glow); g.fill();
          ellPath(g, ex - 0.3, eyY - 0.4, 0.45, 0.45); g.fillStyle = cc('#ffffff'); g.fill();
        }
      } else if (blink) {
        g.strokeStyle = oc; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(exL - 1.2, eyY); g.lineTo(exL + 1.2, eyY); g.stroke();
        g.beginPath(); g.moveTo(exR - 1.2, eyY); g.lineTo(exR + 1.2, eyY); g.stroke();
      } else {
        for (const ex of [exL, exR]) {
          ellPath(g, ex, eyY, 1.35, 1.6); paint(g, cc('#ffffff'), oc, 0.65);
          ellPath(g, ex + 0.25, eyY + 0.1, 0.95, 1.1); g.fillStyle = cc(a.eye || '#3a5aa0'); g.fill();
          ellPath(g, ex + 0.3, eyY + 0.25, 0.5, 0.6); g.fillStyle = cc('#171020'); g.fill();
          ellPath(g, ex - 0.15, eyY - 0.5, 0.38, 0.4); g.fillStyle = cc('#ffffff'); g.fill();
        }
        if (a.brow === 'sharp' || a.brow === 'angry') {
          g.strokeStyle = cc(a.hair || '#3a2a2a'); g.lineWidth = 0.85;
          g.beginPath(); g.moveTo(exL - 1.5, eyY - 2.3); g.lineTo(exL + 1.2, eyY - 1.65); g.stroke();
          g.beginPath(); g.moveTo(exR + 1.5, eyY - 2.3); g.lineTo(exR - 1.2, eyY - 1.65); g.stroke();
        } else if (a.brow === 'soft') {
          g.strokeStyle = cc(a.hair || '#3a2a2a'); g.lineWidth = 0.6;
          g.beginPath(); g.moveTo(exL - 1.2, eyY - 2.15); g.quadraticCurveTo(exL, eyY - 2.6, exL + 1.2, eyY - 2.1); g.stroke();
          g.beginPath(); g.moveTo(exR - 1.2, eyY - 2.1); g.quadraticCurveTo(exR, eyY - 2.6, exR + 1.2, eyY - 2.15); g.stroke();
        }
      }
      // 입
      g.strokeStyle = oc; g.lineWidth = 0.75;
      if (a.mouthSmile || isChibi) {
        g.beginPath(); g.moveTo(0.2, 2.35); g.quadraticCurveTo(1.25, 3.25, 2.25, 2.35); g.stroke();
      } else {
        g.beginPath(); g.moveTo(0.3, 2.55); g.lineTo(1.9, 2.55); g.stroke();
      }
      if (a.beard) {
        const bc = cc(a.beard);
        g.beginPath(); g.moveTo(-headR * 0.75, 1.1); g.quadraticCurveTo(-headR * 0.6, headRy + 3.4, 0.6, headRy + 3.8);
        g.quadraticCurveTo(headR * 0.75, headRy + 3.0, headR * 0.8, 1.0); g.quadraticCurveTo(headR * 0.3, 2.4, -0.2, 1.6); g.quadraticCurveTo(-headR * 0.4, 2.2, -headR * 0.75, 1.1);
        g.closePath(); paint(g, bc, oc, 0.95);
      }
    }
    drawHairFront(g, a, cc, oc, headR, headRy, white, sil);
    drawHeadgear(g, a, cc, oc, headR, headRy, t, white, sil);
    // 노란 성기사 각성 등 추가 광휘
    if (a.aura && opt.asc && !sil && !white && !a.pumpkin) {
      g.save(); g.globalAlpha *= 0.25; ellPath(g, 0, 0, headR + 3.4, headRy + 3.4); g.fillStyle = cc(a.aura); g.fill(); g.restore();
    }
    g.restore();

    g.restore();
  }

  function drawFighter(g, def, opt) {
    opt = opt || {};
    const a0 = def.art || {};
    const asc = !!opt.asc && !!def.hidden;
    let a = a0;
    if (asc && a0.asc) a = Object.assign({}, a0, a0.asc);
    const flash = cl(opt.flash || 0, 0, 1);
    if (flash > 0.03) opt = Object.assign({}, opt, { noShadow: true });
    renderFighter(g, def, a, opt, 0);
    if (flash > 0.03) {
      g.save(); g.globalAlpha = flash * 0.9;
      renderFighter(g, def, a, Object.assign({}, opt, { aura: null }), 1);
      g.restore();
    }
  }

  /* ═════════ 몬스터 · 보스 (2D 일러스트) ═════════ */
  function ccOf(white, sil) { const f = v => white ? '#ffffff' : (sil ? '#07050d' : v); return f; }

  function drawSlime(g, opt, big) {
    const white = false, sil = !!opt.sil, cc = ccOf(white, sil);
    const oc = cc(OUT);
    const t = opt.t || 0;
    const s = (opt.s != null ? opt.s : 1) * (big ? 2.3 : 1);
    const sq = 1 + Math.sin(t * 5 + (opt.seed || 0)) * 0.06;
    g.save();
    g.translate(opt.x || 0, opt.y || 0);
    g.scale((opt.facing === -1 ? -1 : 1) * s, s);
    g.fillStyle = 'rgba(0,0,0,0.32)';
    g.beginPath(); g.ellipse(0, 0.6, 7.5, 2.1, 0, 0, Math.PI * 2); g.fill();
    g.translate(0, -0.6);
    g.scale(1 / sq, sq);
    // 몸통 (물방울 모양)
    g.beginPath();
    g.moveTo(-7.2, -0.4);
    g.quadraticCurveTo(-7.6, -7.4, -2.2, -10.6);
    g.quadraticCurveTo(0, -12.4, 2.2, -10.6);
    g.quadraticCurveTo(7.6, -7.4, 7.2, -0.4);
    g.quadraticCurveTo(0, 1.8, -7.2, -0.4);
    g.closePath();
    paint(g, cc(big ? '#6ad06a' : '#5cc95c'), oc, 1.25);
    // 배 그림자
    g.save(); g.globalAlpha *= 0.25; g.beginPath(); g.ellipse(1.2, -2.2, 5.6, 3.2, 0, 0, Math.PI * 2); g.fillStyle = cc('#1e5a2c'); g.fill(); g.restore();
    // 하이라이트
    g.save(); g.globalAlpha *= 0.55; g.beginPath(); g.ellipse(-3.0, -8.2, 2.2, 1.3, -0.5, 0, Math.PI * 2); g.fillStyle = cc('#d8ffc0'); g.fill(); g.restore();
    // 눈
    for (const ex of [-2.6, 2.9]) {
      g.beginPath(); g.ellipse(ex, -5.4, 1.7, 2.0, 0, 0, Math.PI * 2); paint(g, cc('#ffffff'), oc, 0.8);
      g.beginPath(); g.ellipse(ex + 0.2, -5.2, 0.95, 1.15, 0, 0, Math.PI * 2); g.fillStyle = cc('#173022'); g.fill();
      g.beginPath(); g.arc(ex - 0.3, -5.8, 0.38, 0, Math.PI * 2); g.fillStyle = cc('#ffffff'); g.fill();
    }
    // 입
    g.strokeStyle = oc; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-0.6, -2.9); g.quadraticCurveTo(0.6, -1.9, 1.8, -2.9); g.stroke();
    if (big) {
      // 왕관 & 망토
      g.beginPath(); g.moveTo(-6.0, -9.4); g.lineTo(-6.0, -12.2); g.lineTo(-3.4, -10.6); g.lineTo(-1.0, -13.4); g.lineTo(0, -10.6);
      g.lineTo(1.0, -13.4); g.lineTo(3.4, -10.6); g.lineTo(6.0, -12.2); g.lineTo(6.0, -9.4); g.closePath();
      paint(g, cc('#ffd34d'), oc, 1.1);
      g.fillStyle = cc('#e8434a'); g.beginPath(); g.arc(0, -10.4, 0.85, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  function drawWolf(g, opt) {
    const sil = !!opt.sil, cc = ccOf(false, sil), oc = cc(OUT);
    const t = opt.t || 0, s = (opt.s != null ? opt.s : 1) * 1.1;
    const run = opt.anim === 'walk' ? Math.sin(t * 12) : 0;
    g.save();
    g.translate(opt.x || 0, opt.y || 0);
    g.scale((opt.facing === -1 ? -1 : 1) * s, s);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(0, 0.8, 10, 2.2, 0, 0, Math.PI * 2); g.fill();
    // 다리
    for (const [lx, ph] of [[-5.5, 1], [-3.5, -1], [5.0, -1], [7.0, 1]]) {
      const sw = run * ph * 1.6;
      limb(g, lx, -6, lx + sw, -0.6, 2.2, cc('#3e3e52'), oc);
    }
    // 꼬리
    const tw = Math.sin(t * 4) * 1.4;
    g.beginPath(); g.moveTo(-8, -9); g.quadraticCurveTo(-13.5, -12 + tw, -13.6, -7.0 + tw); g.quadraticCurveTo(-11.0, -8.6, -8.4, -6.4); g.closePath();
    paint(g, cc('#52526a'), oc, 1.05);
    // 몸통
    g.beginPath(); g.ellipse(-0.5, -8.2, 8.2, 4.6, 0, 0, Math.PI * 2); paint(g, cc('#4a4a5e'), oc, 1.15);
    g.save(); g.globalAlpha *= 0.3; g.beginPath(); g.ellipse(0, -6.2, 6.4, 2.2, 0, 0, Math.PI * 2); g.fillStyle = cc('#22222e'); g.fill(); g.restore();
    // 갈기
    g.beginPath(); g.moveTo(4, -12.2); g.lineTo(7.2, -13.6); g.lineTo(6.2, -10.6); g.lineTo(8.4, -9.6); g.lineTo(5.4, -7.2); g.closePath(); paint(g, cc('#3a3a4c'), oc, 1.0);
    // 머리
    g.beginPath(); g.ellipse(8.0, -10.8, 4.8, 4.0, 0.15, 0, Math.PI * 2); paint(g, cc('#52526a'), oc, 1.15);
    // 귀
    for (const ex of [5.2, 8.2]) {
      g.beginPath(); g.moveTo(ex - 1.2, -13.8); g.lineTo(ex + 0.2, -17.2); g.lineTo(ex + 1.6, -13.6); g.closePath();
      paint(g, cc('#4a4a5e'), oc, 0.95);
    }
    // 주둥이
    g.beginPath(); g.moveTo(10.6, -11.4); g.quadraticCurveTo(15.4, -10.4, 14.6, -8.3); g.quadraticCurveTo(12.0, -7.4, 9.6, -8.4); g.closePath();
    paint(g, cc('#6a6a80'), oc, 1.0);
    g.fillStyle = cc('#17121f'); g.beginPath(); g.arc(14.2, -9.6, 0.9, 0, Math.PI * 2); g.fill();
    // 이빨
    g.fillStyle = cc('#f4f4e8');
    g.beginPath(); g.moveTo(12.0, -8.2); g.lineTo(12.6, -6.8); g.lineTo(13.2, -8.2); g.closePath(); g.fill();
    // 눈 (붉게)
    ellPath(g, 9.6, -11.6, 1.2, 0.95); g.fillStyle = cc('#ff5a4a'); g.fill();
    g.fillStyle = cc('#ffe0c0'); g.beginPath(); g.arc(9.9, -11.9, 0.35, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function drawBat(g, opt) {
    const sil = !!opt.sil, cc = ccOf(false, sil), oc = cc(OUT);
    const t = opt.t || 0, s = (opt.s != null ? opt.s : 1) * 1.05;
    const flap = Math.sin(t * 14) * 0.55;
    const hover = Math.sin(t * 4.2) * 1.4;
    g.save();
    g.translate(opt.x || 0, opt.y || 0);
    g.scale((opt.facing === -1 ? -1 : 1) * s, s);
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(0, 1.2, 5.2, 1.5, 0, 0, Math.PI * 2); g.fill();
    g.translate(0, -11 + hover);
    for (const sgn of [-1, 1]) {
      g.save(); g.scale(sgn, 1); g.rotate(-flap * 0.5);
      g.beginPath(); g.moveTo(1.5, -1); g.quadraticCurveTo(5.5, -6.5, 11.5, -4.6); g.lineTo(9.4, -2.0); g.lineTo(10.6, 0.4);
      g.quadraticCurveTo(6.2, 0.0, 6.6, 2.6); g.quadraticCurveTo(3.4, 1.4, 1.5, 2.6); g.closePath();
      paint(g, cc('#5a4a6a'), oc, 1.0);
      g.strokeStyle = cc('#3a2c4a'); g.lineWidth = 0.55; g.beginPath(); g.moveTo(2, 0); g.lineTo(8.6, -3.4); g.stroke();
      g.restore();
    }
    ellPath(g, 0, 0, 3.6, 4.1); paint(g, cc('#4a3a5a'), oc, 1.1);
    // 귀
    for (const ex of [-2.2, 2.2]) { g.beginPath(); g.moveTo(ex - 1.1, -3.2); g.lineTo(ex, -6.2); g.lineTo(ex + 1.1, -3.2); g.closePath(); paint(g, cc('#4a3a5a'), oc, 0.9); }
    // 눈
    for (const ex of [-1.4, 1.5]) { ellPath(g, ex, -0.6, 0.85, 0.8); g.fillStyle = cc('#ffd35a'); g.fill(); g.fillStyle = cc('#ffffff'); g.beginPath(); g.arc(ex - 0.2, -0.9, 0.3, 0, Math.PI * 2); g.fill(); }
    // 이빨
    g.fillStyle = cc('#f4f4e8'); g.beginPath(); g.moveTo(-0.9, 1.7); g.lineTo(-0.4, 3.0); g.lineTo(0.1, 1.7); g.lineTo(0.6, 3.0); g.lineTo(1.1, 1.7); g.closePath(); g.fill();
    g.restore();
  }

  /* 몬스터/보스용 가상 캐릭터 정의 */
  const EDEF = {
    goblin: { weapon: 'club', art: { h: 23, build: 'chibi', skin: '#7fbf4d', skinD: '#4d7f2c', eye: '#ffe14a', brow: 'angry', hs: 'none', ears: 'goblin', earCol: '#7fbf4d', c1: '#8a5a34', c2: '#5a3320', c3: '#c8a050', body: 'cloth', wcol: '#8a6a4a', wcol2: '#c8a050', mouthSmile: false } },
    skeleton: { weapon: 'sword', art: { h: 27, build: 'slim', skin: '#e8e2cf', skinD: '#a39c85', glow: '#ff6a4a', hs: 'none', skull: true, c1: '#6b7488', c2: '#454c5e', c3: '#c8b88a', body: 'bone', armor: '#5a6378', shoulder: '#6b7488', wcol: '#c8d2e2', wcol2: '#a39c85' } },
    imp: { weapon: 'orb', art: { h: 22, build: 'chibi', skin: '#e8543a', skinD: '#a63222', eye: '#fff3c4', glow: '#fff3c4', brow: 'angry', hs: 'none', horns: '#ffd35a', wings: { t: 'bat', c1: '#a63222', c2: '#6a1a10' }, tail: 'dragon', tailCol: '#a63222', c1: '#a63222', c2: '#6a1a10', c3: '#ffd35a', body: 'cloth', wcol: '#ff7a2a', blush: false } },
    skelCap: { weapon: 'great', art: { h: 42, build: 'bulky', skin: '#e8e2cf', skinD: '#a39c85', glow: '#8ff7ff', hs: 'none', c1: '#4a5068', c2: '#232838', c3: '#e0b04a', body: 'bone', helm: '#3c4358', hg: 'horn', horns: '#e0b04a', cape: '#7a1f22', capeLen: 0.95, shoulder: '#4a5068', armor: '#3c4358', wcol: '#dfe6f2', wcol2: '#e0b04a' } },
    lavaLord: { weapon: 'none', art: { h: 46, build: 'golem', skin: '#5a3427', skinD: '#2a1410', glow: '#ffd34d', hs: 'none', horns: '#5a3427', hornBig: true, c1: '#5a3427', c2: '#3a201a', c3: '#ff7a2a', body: 'rock', shoulder: '#6a3c2c', aura: '#ff7a2a', wcol: '#5a3427', emblem: '#ff7a2a' } },
    stoneGolemF: { weapon: 'none', art: { h: 40, build: 'golem', skin: '#8a8a7a', skinD: '#5a5a50', glow: '#ffd35a', hs: 'none', c1: '#7a7a70', c2: '#5a5a52', c3: '#c8a050', body: 'rock', shoulder: '#8f8f80', beltMoss: '#6a8a4a' } }
  };

  function drawEnemy(g, key, opt) {
    opt = opt || {};
    if (key === 'slime') return drawSlime(g, opt, false);
    if (key === 'kingSlime') return drawSlime(g, opt, true);
    if (key === 'wolf') return drawWolf(g, opt);
    if (key === 'bat') return drawBat(g, opt);
    const d = EDEF[key] || EDEF.goblin;
    const flash = cl(opt.flash || 0, 0, 1);
    const artDef = d;
    const a0 = d.art;
    renderFighter(g, artDef, a0, opt, 0);
    if (flash > 0.03) {
      g.save(); g.globalAlpha = flash * 0.9;
      renderFighter(g, artDef, a0, Object.assign({}, opt, { noShadow: true }), 1);
      g.restore();
    }
  }

  return { drawFighter, drawEnemy, EDEF };
})();
