/* Web Audio 경쾌한 액션 타격음 — 외부 오디오 파일 0
   · 리버브(컨볼루션) 없음 · 종소리(비조화 금속 배음) 없음 · 북소리(긴 저역 사인) 없음
   · 전투음은 짧고 날카로운 밴드패스 노이즈 스윕(40~70ms '휙! 착!') + 초단기 타격 크랙(20~35ms '퍽!')만 사용
   · 평타(일반 공격)는 190~220ms 쓰로틀 + 낮은 볼륨 + 랜덤 피치/필터로 "도도도도" 반복음 방지
   · 보상·UI 음은 짧은 플럭(현악) + 초단기 노이즈 틱으로 가볍게
   · 볼륨(0~100%) · 음소거 상태는 localStorage('forge-loot-audio-v1')에 저장 */
const SFX = (() => {
  let ac = null, master = null, comp = null;
  let noiseBuf = null, pinkBuf = null;
  let muted = false, vol = 0.7;
  const LS_KEY = 'forge-loot-audio-v1';
  const MAX_VOICES = 16;
  let voiceEnds = [];
  const lastAt = {};
  let basicLast = 0;

  try {
    const d = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(LS_KEY)) || 'null');
    if (d) {
      if (typeof d.vol === 'number' && isFinite(d.vol)) vol = Math.max(0, Math.min(1, d.vol));
      if (typeof d.muted === 'boolean') muted = d.muted;
    }
  } catch (e) { }
  function persist() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ vol: vol, muted: muted })); } catch (e) { }
  }
  function applyGain() {
    if (!master) return;
    try { master.gain.value = (muted ? 0 : 1) * vol * 0.72; } catch (e) { }
  }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); applyGain(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      applyGain();
      try {
        comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 20; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.12;
        master.connect(comp); comp.connect(ac.destination);
      } catch (e) { master.connect(ac.destination); }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  function ensureNoise() {
    if (noiseBuf) return;
    noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.6), ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    pinkBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.6), ac.sampleRate);
    const p = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < p.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      p[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    }
  }
  /* ── 동시 발음 수 제한 ── */
  function voiceOk(key, gapMs) {
    const now = performance.now();
    if (key) {
      const last = lastAt[key] || 0;
      if (now - last < (gapMs || 60)) return false;
      lastAt[key] = now;
    }
    if (!ac) return true;
    const t = ac.currentTime;
    voiceEnds = voiceEnds.filter(e => e > t - 0.02);
    if (voiceEnds.length >= MAX_VOICES) return false;
    return true;
  }
  function reserve(until) { if (ac) voiceEnds.push(ac.currentTime + until); }
  /* ── 평타 전용 게이트: 일정 간격 안에는 아예 재생하지 않아 "도도도도" 방지 ── */
  function basicGate(gap) {
    const now = performance.now();
    if (now - basicLast < (gap || 190)) return false;
    basicLast = now;
    return true;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ═════════ 합성 프리미티브 — 오실레이터 금속음·저역 사인·리버브 없음 ═════════ */
  /* 밴드패스 노이즈 버스트: 고주파→중주파 스윕('휙!'), 또는 초단기 크랙('퍽!') */
  function noise(dur, v, ftype, freq, q, delay, sweepTo, attack, pink) {
    if (!ac || muted) return;
    try {
      ensureNoise();
      const t0 = ac.currentTime + (delay || 0);
      const s = ac.createBufferSource(); s.buffer = pink ? pinkBuf : noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter();
      f.type = ftype || 'bandpass';
      f.frequency.setValueAtTime(Math.max(30, freq || 1800), t0);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, sweepTo), t0 + dur);
      f.Q.value = q == null ? 1 : q;
      const g = ac.createGain();
      const a = attack || 0.002;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v == null ? 0.16 : v), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t0, Math.random() * 0.9); s.stop(t0 + dur + 0.04);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  /* '휙!' — 고주파에서 중주파로 떨어지는 밴드패스 노이즈 스윕 (40~70ms) */
  function whoosh(ms, fHi, fLo, v, q, delay, pink) {
    noise(ms / 1000, v, 'bandpass', fHi, q == null ? 1.3 : q, delay || 0, fLo, 0.004, pink);
  }
  /* '퍽!' — 초단기 타격 크랙 (20~35ms) */
  function crack(ms, v, freq, q, delay) {
    noise(ms / 1000, v, 'bandpass', freq || 2400, q == null ? 1.0 : q, delay || 0, null, 0.0015, false);
  }
  /* 초고역 틱(날카로움 보강) */
  function tick(ms, v, delay) {
    noise(ms / 1000, v, 'highpass', 4600, 0.8, delay || 0, null, 0.001, false);
  }
  /* 짧은 플럭(현악기 톡): 보상·UI 전용 — 금속 배음/긴 여운 없음 */
  function pluck(freq, dur, v, delay) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(dur, 0.5));
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.04);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  function chord(freqs, dur, v, delay, spread) {
    for (let i = 0; i < freqs.length; i++) pluck(freqs[i], dur, v, (delay || 0) + i * (spread || 0));
  }

  return {
    init,
    get muted() { return muted; },
    get volume() { return vol; },
    toggle() { muted = !muted; applyGain(); persist(); return muted; },
    setVolume(v) { vol = Math.max(0, Math.min(1, Math.round(v * 100) / 100)); applyGain(); persist(); return vol; },
    stepVolume(d) { return this.setVolume(vol + d); },
    setMuted(m) { muted = !!m; applyGain(); persist(); return muted; },

    /* ── 평타 계열: 190~220ms 쓰로틀 · 낮은 볼륨 · 랜덤 피치 ── '휙! 착!' + '퍽!' */
    hit(heavy, magic) {
      if (!basicGate(190)) return;
      const p = rnd(0.86, 1.16);
      if (magic) {
        whoosh(55, 3900 * p, 950 * p, 0.065, 1.4);
        crack(22, 0.05, 2600 * p, 1.0, 0.004);
        return;
      }
      if (heavy) {
        whoosh(62, 3000 * p, 520 * p, 0.085, 1.1, 0, true);
        crack(32, 0.085, 1700 * p, 0.9);
        tick(12, 0.035);
      } else {
        whoosh(48, 4400 * p, 820 * p, 0.07, 1.2);
        crack(26, 0.065, 2400 * p, 1.0, 0.003);
        tick(12, 0.03);
      }
    },
    crit() {
      if (!voiceOk('crit', 85)) return;
      const p = rnd(0.94, 1.08);
      whoosh(68, 5800 * p, 700 * p, 0.13, 1.2);
      crack(30, 0.11, 2700 * p, 1.0, 0.004);
      crack(22, 0.07, 1200 * p, 0.9, 0.02);
      tick(14, 0.06);
    },
    slash(pitch) {
      if (!basicGate(200)) return;
      const p = (pitch || 1) * rnd(0.88, 1.16);
      whoosh(56, 4800 * p, 760 * p, 0.08, 1.5);
      crack(20, 0.04, 3500 * p, 1.1, 0.045);
    },
    shoot(kind) {
      if (!basicGate(205)) return;
      const p = rnd(0.92, 1.1);
      if (kind === 'fire') { whoosh(60, 3200 * p, 480 * p, 0.075, 1.0, 0, true); crack(24, 0.05, 1500 * p, 0.9, 0.01); }
      else if (kind === 'ice') { whoosh(55, 6500 * p, 2400 * p, 0.055, 1.9, 0, true); crack(18, 0.035, 4200, 1.2, 0.02); }
      else if (kind === 'holy') { whoosh(68, 5400, 1700, 0.048, 1.7); tick(14, 0.03, 0.02); }
      else if (kind === 'gun') { crack(24, 0.1, 1900 * p, 0.8); whoosh(46, 3600 * p, 700 * p, 0.07, 1.1, 0.004); tick(12, 0.045); }
      else if (kind === 'moon') { whoosh(60, 5000 * p, 1100 * p, 0.065, 1.6); crack(20, 0.035, 3800, 1.1, 0.02); }
      else if (kind === 'pumpkin') { whoosh(58, 2700 * p, 420 * p, 0.06, 1.0, 0, true); crack(22, 0.04, 1400, 0.9, 0.01); }
      else if (kind === 'dark') { whoosh(65, 2200 * p, 300 * p, 0.06, 1.0, 0, true); crack(20, 0.035, 1000, 0.9, 0.01); }
      else { whoosh(54, 3900 * p, 880 * p, 0.06, 1.6); crack(18, 0.03, 2400 * p, 1.0, 0.02); }
    },
    arrowHit() {
      if (!basicGate(190)) return;
      const p = rnd(0.9, 1.12);
      crack(25, 0.07, 1600 * p, 1.0);
      whoosh(44, 2700 * p, 650 * p, 0.055, 1.2);
    },

    /* ── 폭발 · 사망: 짧은 저역대 노이즈 스윕 + 크랙 (오래 울리지 않음) ── */
    boom(size) {
      if (!voiceOk('boom', 70)) return;
      const s = size || 1, p = rnd(0.94, 1.07);
      whoosh(70, 3400 * p, 170, 0.17 * s, 0.7);
      crack(34, 0.12 * Math.min(1.4, s), 1100 * p, 0.8, 0.004);
      whoosh(58, 1100, 150, 0.08, 0.8, 0.02, true);
      tick(14, 0.05, 0.006);
    },
    death(boss) {
      if (!voiceOk('death', 70)) return;
      if (boss) {
        whoosh(70, 2900, 170, 0.18, 0.7);
        crack(35, 0.11, 900, 0.8, 0.004);
        whoosh(60, 1500, 200, 0.08, 0.9, 0.03, true);
        whoosh(52, 5600, 1400, 0.06, 1.6, 0.06);
      } else {
        whoosh(62, 2500, 280, 0.09, 0.9);
        crack(28, 0.07, 1050, 0.9, 0.004);
      }
    },

    /* ── 스킬 · 궁극기: 60~70ms 스윕 + 크랙 조합 (가볍고 선명) ── */
    skill(kind) {
      if (!voiceOk('skill', 95)) return;
      const p = rnd(0.97, 1.05);
      if (kind === 'heal' || kind === 'aria') {
        whoosh(68, 5400, 2200, 0.045, 2.0, 0, true);
        pluck(523, 0.32, 0.045, 0); pluck(659, 0.32, 0.04, 0.05); pluck(784, 0.36, 0.04, 0.1);
        tick(14, 0.03, 0.12);
      } else if (kind === 'ice') {
        whoosh(64, 6600 * p, 2300, 0.08, 1.8, 0, true);
        crack(20, 0.05, 4300, 1.2, 0.02);
        whoosh(50, 3600, 900, 0.05, 1.3, 0.01);
      } else if (kind === 'thunder') {
        whoosh(68, 4800 * p, 300, 0.15, 0.7);
        crack(30, 0.11, 1300, 0.8, 0.004);
        tick(12, 0.05);
      } else if (kind === 'magic') {
        whoosh(64, 3300, 950, 0.08, 1.5);
        whoosh(52, 5400, 1900, 0.05, 1.8, 0.012, true);
      } else if (kind === 'buff') {
        whoosh(60, 4400, 1600, 0.05, 1.6);
        pluck(392, 0.3, 0.04, 0); pluck(523, 0.32, 0.036, 0.05); pluck(659, 0.34, 0.036, 0.1);
      } else if (kind === 'dark') {
        whoosh(66, 1700 * p, 260, 0.085, 1.0, 0, true);
        crack(24, 0.055, 950, 0.9, 0.008);
      } else {
        whoosh(62, 4800 * p, 640, 0.09, 1.25);
        crack(26, 0.065, 2300 * p, 1.0, 0.004);
        tick(12, 0.035, 0.004);
      }
    },
    ultCharge() {
      if (!voiceOk('ultc', 250)) return;
      whoosh(330, 480, 4300, 0.07, 2.2, 0, true);
      whoosh(110, 6200, 2500, 0.045, 1.6, 0.24);
    },
    ultImpact(kind) {
      if (!ac) return;
      const k = kind || 'magic';
      if (!voiceOk('ulti', 140)) return;
      whoosh(70, 3700, 170, 0.16, 0.7);
      crack(35, 0.12, 1100, 0.8, 0.004);
      if (k === 'ice' || k === 'frostStorm') { whoosh(66, 6600, 2300, 0.09, 1.8, 0.03, true); crack(20, 0.05, 4300, 1.2, 0.01); }
      else if (k === 'thunder' || k === 'holyBeams' || k === 'starfall') { whoosh(68, 5000, 320, 0.14, 0.7, 0.02); crack(30, 0.1, 1600, 0.9, 0.01); whoosh(54, 5600, 1300, 0.06, 1.5, 0.05); }
      else if (k === 'holySanct' || k === 'aria' || k === 'aegis') { whoosh(68, 5600, 2300, 0.05, 1.9, 0.02, true); pluck(523, 0.4, 0.04, 0.04); pluck(659, 0.4, 0.036, 0.1); pluck(784, 0.44, 0.036, 0.16); }
      else if (k === 'swordwave' || k === 'crossSlash' || k === 'claws' || k === 'clones') { whoosh(62, 5200, 700, 0.13, 1.2, 0.02); crack(28, 0.09, 2600, 1.0, 0.04); whoosh(50, 4200, 1100, 0.07, 1.5, 0.09); }
      else if (k === 'meteor' || k === 'fireBreath' || k === 'hammer' || k === 'pumpkins' || k === 'quake') { whoosh(70, 3200, 180, 0.14, 0.7, 0.04, true); crack(32, 0.1, 1200, 0.8, 0.05); whoosh(56, 5200, 1200, 0.06, 1.4, 0.1); }
      else if (k === 'vortex' || k === 'necro' || k === 'bloodGrasp' || k === 'bloodMoon' || k === 'darkJudgement') { whoosh(68, 1900, 200, 0.12, 0.95, 0.03, true); crack(30, 0.08, 900, 0.8, 0.05); whoosh(54, 3600, 700, 0.05, 1.5, 0.08); }
      else if (k === 'tidal') { whoosh(68, 2600, 260, 0.11, 0.9, 0.02, true); crack(28, 0.07, 1200, 0.9, 0.04); }
      else { whoosh(64, 3400, 400, 0.11, 0.9, 0.02); crack(28, 0.08, 1500, 0.9, 0.03); }
      whoosh(58, 5600, 950, 0.06, 1.4, 0.12);
    },

    /* ── 보상 · 강화 · UI ── */
    chest(rar) {
      if (!voiceOk('chest', 80)) return;
      whoosh(56, 3800, 900, 0.085, 1.3);
      crack(22, 0.055, 2000, 1.0, 0.008);
      const base = [523, 659, 784, 1046, 1318, 1568];
      const n = Math.min(base.length, 3 + (rar || 0));
      for (let i = 0; i < n; i++) pluck(base[i], 0.42, 0.055, 0.1 + i * 0.07);
      tick(20, 0.04, 0.1 + n * 0.07);
    },
    ticket() {
      whoosh(48, 4600, 1500, 0.05, 1.6);
      pluck(784, 0.3, 0.045, 0.02); pluck(988, 0.3, 0.04, 0.07); pluck(1175, 0.34, 0.04, 0.12);
      tick(14, 0.03, 0.16);
    },
    essence() {
      whoosh(62, 5400, 1900, 0.05, 1.8, 0, true);
      pluck(880, 0.36, 0.045, 0.02); pluck(1320, 0.4, 0.038, 0.08);
    },
    shard() {
      crack(22, 0.05, 3600, 1.1);
      whoosh(54, 6400, 2100, 0.05, 1.8, 0.01);
      tick(14, 0.035, 0.02);
    },
    cardPick() { whoosh(42, 4200, 1400, 0.055, 1.5); pluck(700, 0.24, 0.04, 0.02); },
    sparkle() { whoosh(46, 6400, 2500, 0.042, 2.0); whoosh(42, 5600, 2200, 0.035, 2.0, 0.05); },
    heal() {
      whoosh(64, 5400, 2200, 0.045, 1.9, 0, true);
      pluck(659, 0.3, 0.038, 0); pluck(784, 0.32, 0.034, 0.05); pluck(988, 0.34, 0.032, 0.1);
    },
    shield() { whoosh(56, 2500, 700, 0.075, 1.2); crack(20, 0.05, 1600, 0.9, 0.006); },
    freeze() { whoosh(64, 6600, 2400, 0.075, 1.8, 0, true); crack(20, 0.045, 4300, 1.2, 0.02); },
    thunder() { whoosh(68, 4800, 300, 0.13, 0.7); crack(30, 0.095, 1350, 0.8, 0.004); },
    spawn() { whoosh(58, 2000, 380, 0.065, 0.9, 0, true); },
    pickup() { pluck(990, 0.14, 0.03, 0); whoosh(38, 5400, 1900, 0.035, 1.8, 0.01); },
    lootDrop(rarity) {
      whoosh(50, 3000, 650, 0.065, 1.2);
      crack(22, 0.045, 1500, 0.9, 0.004);
      if ((rarity || 0) >= 2) {
        whoosh(60, 5600, 1600, 0.065, 1.5, 0.03);
        tick(16, 0.04, 0.05);
      }
    },
    sigDrop() {
      whoosh(68, 3600, 180, 0.14, 0.7);
      crack(30, 0.09, 1100, 0.8, 0.006);
      whoosh(62, 6200, 1500, 0.07, 1.5, 0.05);
      chord([523, 659, 784, 1046], 0.5, 0.04, 0.08, 0.06);
    },
    win() {
      if (!voiceOk('win', 300)) return;
      [523, 659, 784, 1046].forEach((f, i) => pluck(f, 0.44, 0.06, i * 0.075));
      whoosh(58, 5400, 1700, 0.045, 1.5, 0.1);
    },
    lose() {
      if (!voiceOk('lose', 300)) return;
      [392, 330, 262, 196].forEach((f, i) => pluck(f, 0.5, 0.055, i * 0.13));
      whoosh(62, 1500, 320, 0.055, 0.9, 0.05, true);
    },
    victory() {
      if (!voiceOk('victory', 400)) return;
      [392, 523, 659, 784, 1046, 1318].forEach((f, i) => pluck(f, 0.46, 0.055, i * 0.085));
      whoosh(60, 5400, 1700, 0.05, 1.5, 0.15);
    },
    fuse(great) {
      if (!voiceOk('fuse', 200)) return;
      for (let i = 0; i < 3; i++) {
        crack(26, 0.095, 2000 - i * 150, 1.0, i * 0.14);
        whoosh(52, 3800, 850, 0.08, 1.2, i * 0.14 + 0.004);
        tick(12, 0.045, i * 0.14 + 0.004);
      }
      whoosh(56, 4800, 1200, 0.07, 1.5, 0.42);
      pluck(990, 0.34, 0.04, 0.42);
      if (great) { whoosh(62, 6200, 1600, 0.065, 1.6, 0.52); chord([784, 988, 1318, 1568], 0.44, 0.036, 0.52, 0.05); }
    },
    fuseFail() {
      if (!voiceOk('fuse', 200)) return;
      whoosh(64, 1700, 240, 0.085, 0.9, 0, true);
      crack(26, 0.05, 800, 0.9, 0.01);
    },
    /* 장비 강화: 모루 '쨍-퍽' 대미지 크랙 + (성공 시) 상승 스윕과 짧은 플럭 */
    enhance(ok, plus) {
      if (!voiceOk('enhance', 90)) return;
      crack(28, 0.11, 1900, 1.0);
      whoosh(56, 4300, 800, 0.09, 1.2, 0.004);
      tick(14, 0.05, 0.004);
      if (ok) {
        whoosh(62, 5400, 1700, 0.06, 1.5, 0.07);
        pluck(1046, 0.34, 0.04, 0.08); pluck(1568, 0.38, 0.035, 0.14);
        if ((plus || 0) >= 10) chord([784, 988, 1318, 1568], 0.42, 0.038, 0.18, 0.05);
      } else {
        whoosh(58, 1500, 300, 0.07, 0.9, 0.03, true);
        crack(24, 0.04, 900, 0.9, 0.05);
      }
    },
    /* 마법부여: 상승 노이즈 스윕 + 짧은 플럭 */
    enchant() {
      if (!voiceOk('enchant', 100)) return;
      whoosh(280, 560, 4300, 0.06, 2.2, 0, true);
      pluck(1175, 0.32, 0.038, 0.06); pluck(1568, 0.34, 0.033, 0.12); pluck(2093, 0.36, 0.026, 0.18);
      tick(16, 0.035, 0.2);
    },
    ascend() {
      if (!voiceOk('ascend', 300)) return;
      whoosh(360, 480, 4800, 0.055, 2.2, 0, true);
      [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => pluck(f, 0.5, 0.038, i * 0.08));
      tick(20, 0.04, 0.2);
    },
    weapon(rarity) {
      if (!voiceOk('weapon', 70)) return;
      whoosh(56, 4300, 900, 0.075, 1.4);
      crack(22, 0.05, 2300, 1.0, 0.01);
      const base = 520 + (rarity || 0) * 90;
      pluck(base, 0.3, 0.04, 0.02); pluck(base * 1.5, 0.32, 0.036, 0.08);
      if ((rarity || 0) >= 4) chord([base * 1.5, base * 1.9, base * 2.3, base * 3], 0.4, 0.03, 0.14, 0.05);
      if ((rarity || 0) >= 5) { whoosh(60, 6400, 1800, 0.055, 1.6, 0.12); tick(18, 0.04, 0.16); }
    },
    buy() { whoosh(42, 3600, 1300, 0.045, 1.5); pluck(660, 0.2, 0.036, 0.01); pluck(990, 0.24, 0.034, 0.06); },
    sell() { whoosh(42, 4200, 1500, 0.045, 1.5); pluck(1046, 0.2, 0.034, 0.01); pluck(784, 0.24, 0.034, 0.05); },
    equip() { whoosh(46, 4600, 1500, 0.06, 1.5); pluck(660, 0.2, 0.03, 0.01); },
    deny() { whoosh(52, 1300, 420, 0.055, 0.9, 0, true); crack(22, 0.035, 700, 0.9, 0.006); },
    tap() { noise(0.022, 0.04, 'bandpass', 1900, 2.2, 0, 1500, 0.002, false); },
    recruitCharge() {
      whoosh(300, 480, 4200, 0.06, 2.2, 0, true);
      [220, 277, 330, 415, 523].forEach((f, i) => pluck(f, 0.42, 0.036, i * 0.15));
      whoosh(140, 5600, 1900, 0.045, 1.7, 0.3);
    },
    recruitReveal(big) {
      if (!voiceOk('reveal', 150)) return;
      whoosh(66, 3700, 320, 0.1, 0.8);
      crack(30, 0.085, 1300, 0.9, 0.004);
      if (big) { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => pluck(f, 0.5, 0.04, i * 0.075)); whoosh(62, 6400, 1900, 0.055, 1.6, 0.1); }
      else { [523, 659, 784].forEach((f, i) => pluck(f, 0.42, 0.04, i * 0.09)); }
      tick(16, 0.035, 0.12);
    },
    release() { whoosh(58, 2200, 400, 0.06, 1.0, 0, true); crack(22, 0.035, 900, 0.9, 0.008); },
    coin() { pluck(1175, 0.18, 0.03, 0); pluck(1568, 0.24, 0.03, 0.035); tick(10, 0.02, 0.01); },
    dungeonStart() {
      if (!voiceOk('dg', 250)) return;
      whoosh(68, 3400, 200, 0.12, 0.7);
      crack(32, 0.09, 1200, 0.9, 0.004);
      pluck(392, 0.36, 0.04, 0.03); pluck(523, 0.4, 0.036, 0.09); pluck(659, 0.42, 0.036, 0.15);
    }
  };
})();
