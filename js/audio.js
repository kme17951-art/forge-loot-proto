/* Web Audio 다층 합성 + 컨볼루션 리버브 RPG 효과음 — 외부 오디오 파일 0
   · 컨볼루션 리버브(생성한 임펄스 응답)로 공간감 부여
   · 멀티 레이어 타격: 날카로운 트랜지언트 + 중저음 펀치 + 금속 잔향
   · 평타(일반 공격)는 190~220ms 쓰로틀 + 볼륨 0.3배 + 랜덤 피치/필터로 "도도도도" 반복음 방지
   · 스킬 · 치명타 · 궁극기 · 강화 · 빛기둥 드롭에 묵직하고 선명한 사운드를 집중
   · 볼륨(0~100%) · 음소거 상태는 localStorage('forge-loot-audio-v1')에 저장 */
const SFX = (() => {
  let ac = null, master = null, comp = null, conv = null, convOut = null;
  let noiseBuf = null, pinkBuf = null;
  let muted = false, vol = 0.7;
  const LS_KEY = 'forge-loot-audio-v1';
  const MAX_VOICES = 14;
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
    try { master.gain.value = (muted ? 0 : 1) * vol * 0.62; } catch (e) { }
  }

  /* ── 컨볼루션 리버브용 임펄스 응답 (잔향이 긴 홀/동굴 공간) ── */
  function makeIR(dur, decay) {
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp1 = 0, lp2 = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        const n = Math.random() * 2 - 1;
        lp1 = lp1 * 0.62 + n * 0.38; lp2 = lp2 * 0.88 + lp1 * 0.12;   // 부드럽게 깎인 테일
        d[i] = lp2 * env * (i < 300 ? i / 300 : 1) * 0.75;
      }
      // 초기 반사음
      const early = [0.011, 0.023, 0.038, 0.056, 0.079];
      early.forEach((tt, k) => { const idx = Math.floor(tt * ac.sampleRate * (1 + ch * 0.06)); if (idx < len) d[idx] += (0.55 - k * 0.09) * (ch ? -1 : 1); });
    }
    return buf;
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
        comp.threshold.value = -15; comp.knee.value = 22; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.22;
        master.connect(comp); comp.connect(ac.destination);
      } catch (e) { master.connect(ac.destination); }
      try {
        conv = ac.createConvolver();
        conv.buffer = makeIR(2.0, 2.8);
        convOut = ac.createGain(); convOut.gain.value = 0.9;
        conv.connect(convOut); convOut.connect(comp || ac.destination);
      } catch (e) { conv = null; }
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
  /* ── 출력 라우팅: 드라이 + 리버브 센드(0~1) ── */
  function route(node, wet) {
    if (!ac || !node) return;
    try {
      node.connect(master);
      if (wet > 0.01 && conv) {
        const s = ac.createGain(); s.gain.value = Math.max(0, Math.min(1.2, wet));
        node.connect(s); s.connect(conv);
      }
    } catch (e) { }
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

  /* ═════════ 합성 프리미티브 ═════════ */
  /* 저역 서브 펀치 */
  function sub(f0, f1, dur, v, delay, wet) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); route(g, wet == null ? 0.12 : wet);
      o.start(t0); o.stop(t0 + dur + 0.05);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  /* 필터드 노이즈 버스트 */
  function noise(dur, v, ftype, freq, q, delay, sweepTo, attack, pink, wet) {
    if (!ac || muted) return;
    try {
      ensureNoise();
      const t0 = ac.currentTime + (delay || 0);
      const s = ac.createBufferSource(); s.buffer = pink ? pinkBuf : noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter();
      f.type = ftype || 'bandpass';
      f.frequency.setValueAtTime(Math.max(20, freq || 1200), t0);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(24, sweepTo), t0 + dur);
      f.Q.value = q == null ? 1 : q;
      const g = ac.createGain();
      const a = attack || 0.004;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v == null ? 0.2 : v), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); route(g, wet == null ? 0.16 : wet);
      s.start(t0, Math.random() * 0.9); s.stop(t0 + dur + 0.06);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  /* 금속 울림(비조화 배음): 검·방패·모루 */
  function metal(freq, dur, v, delay, wet, bright) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const ratios = [1, 2.76, 5.40, 8.93];
      const lv = [1, 0.55, 0.3, 0.16];
      for (let i = 0; i < ratios.length; i++) {
        if (i > 1 && !bright) continue;
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq * ratios[i] * rnd(0.99, 1.01), t0);
        o.frequency.exponentialRampToValueAtTime(freq * ratios[i] * 0.985, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * lv[i]), t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * (1 - i * 0.14));
        o.connect(g); route(g, wet == null ? 0.32 : wet);
        o.start(t0); o.stop(t0 + dur + 0.05);
      }
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  /* 벨(비조화 배음 + 긴 감쇠): 보상·강화·궁극기 */
  function bell(freq, dur, v, delay, wet) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const ratios = [0.5, 1, 2.0, 2.4, 3.0, 4.5];
      const lv = [0.35, 1, 0.5, 0.32, 0.22, 0.12];
      for (let i = 0; i < ratios.length; i++) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq * ratios[i], t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * lv[i]), t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * (1 - i * 0.09));
        o.connect(g); route(g, wet == null ? 0.4 : wet);
        o.start(t0); o.stop(t0 + dur + 0.05);
      }
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  /* 플럭(하프/현악기 톡): 삐빅 전자음 대신 부드러운 현 소리 */
  function pluck(freq, dur, v, delay, wet) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o2.type = 'sine';
      o.frequency.setValueAtTime(freq, t0); o2.frequency.setValueAtTime(freq * 2, t0);
      const g2 = ac.createGain(); g2.gain.value = 0.25;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.frequency.exponentialRampToValueAtTime(freq * 0.997, t0 + dur);
      o.connect(g); o2.connect(g2); g2.connect(g); route(g, wet == null ? 0.34 : wet);
      o.start(t0); o2.start(t0); o.stop(t0 + dur + 0.05); o2.stop(t0 + dur + 0.05);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  function tone(type, f0, f1, dur, v, delay, attack, wet) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      const a = attack || 0.005;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v == null ? 0.1 : v), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); route(g, wet == null ? 0.2 : wet);
      o.start(t0); o.stop(t0 + dur + 0.06);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  function chord(freqs, dur, v, delay, spread, wet) {
    for (let i = 0; i < freqs.length; i++) bell(freqs[i], dur, v, (delay || 0) + i * (spread || 0), wet);
  }

  return {
    init,
    get muted() { return muted; },
    get volume() { return vol; },
    toggle() { muted = !muted; applyGain(); persist(); return muted; },
    setVolume(v) { vol = Math.max(0, Math.min(1, Math.round(v * 100) / 100)); applyGain(); persist(); return vol; },
    stepVolume(d) { return this.setVolume(vol + d); },
    setMuted(m) { muted = !!m; applyGain(); persist(); return muted; },

    /* ── 평타 계열: 190~220ms 쓰로틀 · 0.3배 볼륨 · 랜덤 피치/필터 ── */
    hit(heavy, magic) {
      if (!basicGate(190)) return;
      const p = rnd(0.86, 1.16);
      if (magic) {
        noise(0.09, 0.055, 'bandpass', 1500 * p, 1.5, 0, 520 * p, 0.004, true, 0.1);
        sub(230 * p, 85, 0.1, 0.07, 0, 0.08);
        noise(0.04, 0.03, 'highpass', 3600 * p, 0.9, 0.004, null, 0.002, false, 0.08);
        return;
      }
      sub((heavy ? 145 : 178) * p, heavy ? 40 : 60, heavy ? 0.13 : 0.09, heavy ? 0.13 : 0.1, 0, 0.08);
      noise(heavy ? 0.09 : 0.06, heavy ? 0.085 : 0.055, 'lowpass', (heavy ? 760 : 1050) * p, 0.7, 0, 170, 0.002, true, 0.1);
      noise(0.035, 0.045, 'bandpass', 1750 * p, 1.2, 0, 750, 0.002, true, 0.08);
      noise(0.012, 0.03, 'highpass', 3300 * p, 0.8, 0, null, 0.002, false, 0.06);
    },
    crit() {
      if (!voiceOk('crit', 85)) return;
      const p = rnd(0.94, 1.08);
      sub(172 * p, 42, 0.22, 0.42);
      noise(0.13, 0.24, 'lowpass', 1200, 0.7, 0, 140, 0.002, true, 0.2);
      metal(3900 * p, 0.5, 0.14, 0.006, 0.42, true);
      noise(0.05, 0.12, 'bandpass', 2300, 1.2, 0.004, 800, 0.002, true, 0.16);
    },
    slash(pitch) {
      if (!basicGate(200)) return;
      const p = (pitch || 1) * rnd(0.88, 1.16);
      noise(0.13, 0.065, 'bandpass', 340 * p, 1.6, 0, 2400 * p, 0.045, true, 0.12);
      noise(0.045, 0.05, 'highpass', 3800 * p, 1.0, 0.045, null, 0.002, false, 0.1);
      metal(5200 * p, 0.22, 0.035, 0.05, 0.3, false);
    },
    shoot(kind) {
      if (!basicGate(205)) return;
      const p = rnd(0.92, 1.1);
      if (kind === 'fire') { noise(0.15, 0.06, 'bandpass', 820 * p, 1.1, 0, 260, 0.01, true, 0.12); sub(180, 70, 0.11, 0.055); noise(0.07, 0.03, 'highpass', 3000, 1.1, 0.02, null, 0.002, false, 0.08); }
      else if (kind === 'ice') { noise(0.15, 0.05, 'highpass', 4200 * p, 1.6, 0, 2200, 0.01, false, 0.14); noise(0.1, 0.035, 'bandpass', 5200 * p, 6, 0.02, 3800, 0.01, false, 0.12); sub(300, 180, 0.07, 0.03); }
      else if (kind === 'holy') { noise(0.18, 0.04, 'highpass', 3600, 1.2, 0, 5200, 0.05, false, 0.16); bell(880, 0.3, 0.02, 0.01, 0.3); }
      else if (kind === 'gun') { noise(0.06, 0.1, 'bandpass', 1500 * p, 0.8, 0, 420, 0.002, true, 0.1); sub(200, 62, 0.08, 0.09); noise(0.018, 0.05, 'highpass', 3000, 0.8, 0, null, 0.002, false, 0.08); }
      else if (kind === 'moon') { noise(0.17, 0.05, 'bandpass', 2400 * p, 1.6, 0, 700, 0.03, false, 0.16); metal(5200, 0.25, 0.03, 0.02, 0.3, false); }
      else if (kind === 'pumpkin') { sub(150, 60, 0.12, 0.07); noise(0.09, 0.05, 'lowpass', 600, 0.9, 0, 180, 0.004, true, 0.1); }
      else if (kind === 'dark') { sub(130, 44, 0.17, 0.08); noise(0.15, 0.055, 'lowpass', 640 * p, 0.9, 0, 150, 0.02, true, 0.14); }
      else { noise(0.055, 0.06, 'bandpass', 760 * p, 1.8, 0, 300, 0.003, false, 0.1); noise(0.11, 0.035, 'bandpass', 2100 * p, 1.6, 0.01, 3400, 0.02, false, 0.1); sub(240 * p, 105, 0.08, 0.05); }
    },
    arrowHit() {
      if (!basicGate(190)) return;
      const p = rnd(0.9, 1.12);
      sub(150 * p, 48, 0.09, 0.08);
      noise(0.045, 0.06, 'bandpass', 1250 * p, 1.2, 0, 480, 0.002, true, 0.1);
      noise(0.013, 0.035, 'highpass', 3400, 0.9, 0, null, 0.002, false, 0.06);
    },

    /* ── 폭발 · 사망 ── */
    boom(size) {
      if (!voiceOk('boom', 70)) return;
      const s = size || 1, p = rnd(0.94, 1.07);
      sub(105 * p, 26, 0.42 * s, 0.42, 0, 0.28);
      sub(58, 24, 0.55 * s, 0.26, 0.02, 0.3);
      noise(0.4 * s, 0.28, 'lowpass', 1700, 0.6, 0, 90, 0.004, true, 0.3);
      noise(0.14, 0.16, 'bandpass', 900, 0.8, 0.004, 260, 0.002, true, 0.24);
      noise(0.05, 0.1, 'highpass', 2600, 0.8, 0.008, null, 0.002, false, 0.2);
      noise(0.24, 0.07, 'bandpass', 3000, 1.2, 0.06, 900, 0.03, false, 0.4);
    },
    death(boss) {
      if (!voiceOk('death', 70)) return;
      if (boss) {
        sub(90, 22, 0.95, 0.46, 0, 0.4);
        noise(0.9, 0.28, 'lowpass', 620, 0.6, 0, 70, 0.005, true, 0.4);
        noise(0.3, 0.12, 'bandpass', 800, 0.8, 0.05, 180, 0.01, true, 0.34);
        metal(180, 1.1, 0.08, 0.05, 0.5, true);
        noise(0.6, 0.05, 'bandpass', 2400, 1.4, 0.15, 600, 0.08, false, 0.45);
      } else {
        sub(140, 46, 0.16, 0.16, 0, 0.2);
        noise(0.15, 0.1, 'lowpass', 700, 0.8, 0, 160, 0.004, true, 0.2);
      }
    },

    /* ── 스킬 · 궁극기 (무게감 있게) ── */
    skill(kind) {
      if (!voiceOk('skill', 95)) return;
      const p = rnd(0.97, 1.05);
      if (kind === 'heal' || kind === 'aria') {
        noise(0.34, 0.05, 'highpass', 4200, 1.4, 0, 6200, 0.08, false, 0.36);
        pluck(523, 0.5, 0.05, 0, 0.4); pluck(659, 0.5, 0.045, 0.06, 0.4); pluck(784, 0.55, 0.045, 0.12, 0.4);
        bell(1046, 0.7, 0.025, 0.18, 0.45);
      } else if (kind === 'ice') {
        noise(0.22, 0.1, 'highpass', 4600, 1.8, 0, 2400, 0.02, false, 0.34);
        metal(5400 * p, 0.5, 0.08, 0.02, 0.42, true); sub(280, 140, 0.12, 0.08, 0, 0.25);
      } else if (kind === 'thunder') {
        noise(0.26, 0.32, 'highpass', 1800, 0.7, 0, 300, 0.004, false, 0.36);
        sub(100 * p, 34, 0.36, 0.34, 0, 0.34);
        noise(0.2, 0.16, 'bandpass', 1200, 0.9, 0.02, 300, 0.004, true, 0.32);
      } else if (kind === 'magic') {
        noise(0.22, 0.09, 'bandpass', 1100, 2.0, 0, 3400, 0.05, false, 0.34);
        sub(220, 100, 0.14, 0.11, 0, 0.25);
        bell(1320 * p, 0.45, 0.03, 0.05, 0.45);
      } else if (kind === 'buff') {
        pluck(392, 0.4, 0.045, 0, 0.38); pluck(523, 0.42, 0.04, 0.05, 0.38); pluck(659, 0.46, 0.04, 0.1, 0.38);
        noise(0.2, 0.04, 'highpass', 4600, 1.5, 0.03, null, 0.02, false, 0.3);
      } else if (kind === 'dark') {
        sub(110 * p, 36, 0.3, 0.28, 0, 0.34);
        noise(0.22, 0.13, 'lowpass', 620, 0.8, 0, 130, 0.02, true, 0.34);
        noise(0.1, 0.05, 'bandpass', 400, 3.5, 0.03, 180, 0.03, true, 0.36);
      } else {
        noise(0.16, 0.1, 'bandpass', 700, 1.3, 0, 2400, 0.03, true, 0.3);
        metal(4400 * p, 0.4, 0.08, 0.05, 0.42, true);
        sub(170, 60, 0.12, 0.16, 0, 0.24);
      }
    },
    ultCharge() {
      if (!voiceOk('ultc', 250)) return;
      noise(0.55, 0.14, 'bandpass', 220, 2.6, 0, 4800, 0.25, true, 0.4);
      sub(70, 190, 0.5, 0.18, 0, 0.2);
      pluck(220, 0.9, 0.04, 0.05, 0.45); pluck(330, 0.9, 0.035, 0.2, 0.45);
      noise(0.2, 0.06, 'highpass', 5200, 1.8, 0.3, 6800, 0.08, false, 0.5);
    },
    ultImpact(kind) {
      if (!ac) return;
      const k = kind || 'magic';
      if (!voiceOk('ulti', 140)) return;
      sub(120, 28, 0.7, 0.46, 0, 0.38);
      sub(60, 24, 0.9, 0.32, 0.03, 0.4);
      noise(0.55, 0.3, 'lowpass', 2100, 0.6, 0, 90, 0.005, true, 0.42);
      noise(0.14, 0.14, 'highpass', 2800, 0.8, 0.01, null, 0.002, false, 0.3);
      if (k === 'ice' || k === 'frostStorm') { noise(0.6, 0.12, 'highpass', 4800, 1.6, 0.05, 2600, 0.02, false, 0.42); metal(5200, 0.8, 0.1, 0.05, 0.5, true); }
      else if (k === 'thunder' || k === 'holyBeams' || k === 'starfall') { noise(0.5, 0.26, 'highpass', 1600, 0.7, 0.02, 400, 0.004, false, 0.4); metal(2800, 0.7, 0.09, 0.05, 0.5, true); noise(0.4, 0.1, 'bandpass', 3200, 1.2, 0.08, 900, 0.05, false, 0.45); }
      else if (k === 'holySanct' || k === 'aria' || k === 'aegis') { noise(0.7, 0.06, 'highpass', 4600, 1.4, 0.05, 6000, 0.15, false, 0.45); chord([523, 659, 784, 1046], 1.4, 0.045, 0.06, 0.08, 0.5); }
      else if (k === 'swordwave' || k === 'crossSlash' || k === 'claws' || k === 'clones') { noise(0.3, 0.26, 'bandpass', 520, 1.3, 0.02, 4200, 0.06, true, 0.32); metal(4400, 0.75, 0.14, 0.07, 0.5, true); metal(6200, 0.5, 0.08, 0.13, 0.5, false); }
      else if (k === 'meteor' || k === 'fireBreath' || k === 'hammer' || k === 'pumpkins' || k === 'quake') { noise(0.55, 0.28, 'lowpass', 1300, 0.7, 0.06, 80, 0.004, true, 0.38); sub(120, 28, 0.6, 0.32, 0.06, 0.34); noise(0.3, 0.09, 'bandpass', 2600, 1.3, 0.14, 700, 0.05, false, 0.45); }
      else if (k === 'vortex' || k === 'necro' || k === 'bloodGrasp' || k === 'bloodMoon' || k === 'darkJudgement') { sub(105, 30, 0.75, 0.32, 0.04, 0.4); noise(0.6, 0.15, 'lowpass', 700, 1.0, 0.05, 120, 0.08, true, 0.42); noise(0.3, 0.06, 'bandpass', 420, 4, 0.1, 160, 0.08, true, 0.46); }
      else if (k === 'tidal') { noise(0.7, 0.24, 'lowpass', 950, 0.8, 0.02, 220, 0.08, true, 0.4); sub(90, 40, 0.5, 0.2, 0.03, 0.34); }
      else { sub(130, 40, 0.5, 0.3, 0, 0.34); noise(0.4, 0.18, 'lowpass', 1500, 0.7, 0.02, 200, 0.01, true, 0.38); }
      noise(0.3, 0.06, 'bandpass', 3000, 1.4, 0.15, 600, 0.05, false, 0.5);
    },

    /* ── 보상 · 강화 · UI ── */
    chest(rar) {
      if (!voiceOk('chest', 80)) return;
      noise(0.14, 0.16, 'bandpass', 800, 1.4, 0, 2800, 0.01, true, 0.28);
      sub(140, 60, 0.13, 0.16, 0.04, 0.2);
      const base = [523, 659, 784, 1046, 1318, 1568];
      const n = Math.min(base.length, 3 + (rar || 0));
      for (let i = 0; i < n; i++) pluck(base[i], 0.55, 0.06, 0.12 + i * 0.075, 0.44);
      bell(base[n - 1] * 2, 1.0, 0.035, 0.14 + n * 0.075, 0.5);
      noise(0.35, 0.05, 'highpass', 5200, 1.6, 0.14, null, 0.03, false, 0.44);
    },
    ticket() {
      pluck(784, 0.4, 0.05, 0, 0.4); pluck(988, 0.4, 0.045, 0.06, 0.4); pluck(1175, 0.45, 0.045, 0.12, 0.4); bell(1568, 0.6, 0.03, 0.18, 0.46);
    },
    essence() {
      bell(880, 0.7, 0.045, 0, 0.46); bell(1320, 0.8, 0.035, 0.07, 0.48);
      noise(0.2, 0.03, 'highpass', 5600, 1.6, 0.04, null, 0.03, false, 0.4);
    },
    shard() {
      bell(1760, 0.55, 0.04, 0, 0.44); metal(3200, 0.35, 0.04, 0.02, 0.44, true);
      noise(0.14, 0.03, 'highpass', 6200, 1.8, 0.01, null, 0.01, false, 0.36);
    },
    cardPick() { pluck(700, 0.3, 0.045, 0, 0.35); noise(0.12, 0.035, 'highpass', 4600, 1.6, 0.02, null, 0.01, false, 0.24); },
    sparkle() { bell(1760, 0.5, 0.03, 0, 0.42); bell(2637, 0.45, 0.022, 0.05, 0.44); },
    heal() {
      noise(0.26, 0.045, 'highpass', 4600, 1.4, 0, 6200, 0.06, false, 0.36);
      pluck(659, 0.4, 0.04, 0, 0.38); pluck(784, 0.42, 0.036, 0.05, 0.38); pluck(988, 0.46, 0.034, 0.1, 0.38);
    },
    shield() { sub(120, 70, 0.2, 0.24, 0, 0.22); noise(0.2, 0.1, 'bandpass', 1100, 2, 0, 2200, 0.01, false, 0.3); metal(560, 0.4, 0.08, 0.01, 0.38, false); },
    freeze() { noise(0.24, 0.09, 'highpass', 4400, 1.7, 0, 2600, 0.02, false, 0.34); metal(6200, 0.45, 0.07, 0.01, 0.42, true); sub(260, 120, 0.14, 0.09, 0, 0.22); },
    thunder() { noise(0.26, 0.28, 'highpass', 1700, 0.7, 0, 360, 0.004, false, 0.34); sub(95, 32, 0.4, 0.3, 0, 0.32); },
    spawn() { sub(110, 50, 0.24, 0.2, 0, 0.26); noise(0.24, 0.09, 'lowpass', 620, 0.9, 0, 200, 0.04, true, 0.3); },
    pickup() { pluck(990, 0.16, 0.035, 0, 0.2); noise(0.04, 0.025, 'highpass', 5200, 1.6, 0.01, null, 0.005, false, 0.14); },
    lootDrop(rarity) {
      sub(120, 55, 0.12, 0.16, 0, 0.16);
      noise(0.08, 0.09, 'bandpass', 900, 1.3, 0, 420, 0.004, true, 0.2);
      if ((rarity || 0) >= 2) {
        metal(3600 + rarity * 520, 0.55, 0.09, 0.04, 0.46, true);
        noise(0.3, 0.045, 'highpass', 5000, 1.6, 0.05, 7000, 0.08, false, 0.44);
      }
    },
    sigDrop() {
      sub(130, 30, 0.5, 0.36, 0, 0.36);
      noise(0.4, 0.12, 'lowpass', 1400, 0.7, 0, 120, 0.01, true, 0.32);
      metal(5200, 0.9, 0.12, 0.06, 0.5, true); metal(6800, 0.8, 0.08, 0.14, 0.52, true);
      chord([523, 659, 784, 1046], 1.2, 0.045, 0.08, 0.07, 0.5);
    },
    win() {
      if (!voiceOk('win', 300)) return;
      [523, 659, 784, 1046].forEach((f, i) => { pluck(f, 0.6, 0.065, i * 0.08, 0.44); bell(f * 2, 0.7, 0.02, i * 0.08, 0.46); });
      noise(0.25, 0.04, 'highpass', 5000, 1.5, 0.1, null, 0.02, false, 0.4);
    },
    lose() {
      if (!voiceOk('lose', 300)) return;
      [392, 330, 262, 196].forEach((f, i) => pluck(f, 0.7, 0.06, i * 0.14, 0.42));
      sub(98, 82, 0.5, 0.1, 0.42, 0.3);
    },
    victory() {
      if (!voiceOk('victory', 400)) return;
      [392, 523, 659, 784, 1046, 1318].forEach((f, i) => { pluck(f, 0.65, 0.06, i * 0.09, 0.46); bell(f, 0.8, 0.028, i * 0.09, 0.48); });
      noise(0.5, 0.06, 'highpass', 5200, 1.5, 0.2, null, 0.03, false, 0.46);
      sub(110, 50, 0.5, 0.16, 0.45, 0.28);
    },
    fuse(great) {
      if (!voiceOk('fuse', 200)) return;
      for (let i = 0; i < 3; i++) {
        sub(150, 50, 0.13, 0.26, i * 0.14, 0.3);
        metal(680, 0.3, 0.1, i * 0.14, 0.42, false);
        noise(0.06, 0.13, 'bandpass', 1900, 1.0, i * 0.14, 900, 0.002, false, 0.3);
        noise(0.025, 0.07, 'highpass', 3200, 0.8, i * 0.14, null, 0.002, false, 0.26);
      }
      noise(0.16, 0.1, 'bandpass', 1500, 1.5, 0.42, 3600, 0.01, false, 0.34);
      bell(990, 0.6, 0.035, 0.42, 0.46);
      if (great) { noise(0.36, 0.07, 'highpass', 5400, 1.6, 0.58, null, 0.04, false, 0.46); chord([784, 988, 1318, 1568], 1.0, 0.04, 0.54, 0.06, 0.5); }
    },
    /* 장비 강화: 모루 타격 + 금속 잔향 + (성공 시) 상승 벨 */
    enhance(ok, plus) {
      if (!voiceOk('enhance', 90)) return;
      const p = 1 + ((plus || 1) - 1) * 0.02;
      sub(160, 55, 0.14, 0.28, 0, 0.28);
      noise(0.05, 0.14, 'bandpass', 2300, 1.1, 0, 1000, 0.002, false, 0.3);
      metal(880 * p, 0.5, 0.11, 0.005, 0.44, true);
      if (ok) {
        metal(1760 * p, 0.7, 0.075, 0.07, 0.48, true);
        bell(1046 * p, 0.8, 0.04, 0.1, 0.46); bell(1568 * p, 0.9, 0.03, 0.18, 0.5);
        noise(0.3, 0.05, 'highpass', 5400, 1.6, 0.08, 7000, 0.04, false, 0.46);
        if ((plus || 0) >= 10) chord([784, 988, 1318, 1568], 1.0, 0.04, 0.2, 0.06, 0.5);
      } else {
        sub(110, 48, 0.22, 0.2, 0.03, 0.26);
        metal(420, 0.4, 0.09, 0.02, 0.38, false);
        noise(0.12, 0.08, 'lowpass', 700, 0.8, 0.01, 200, 0.01, true, 0.3);
      }
    },
    /* 마법부여: 신비로운 상승 스윕 + 차임 */
    enchant() {
      if (!voiceOk('enchant', 100)) return;
      noise(0.4, 0.06, 'bandpass', 600, 2.4, 0, 4200, 0.12, false, 0.44);
      bell(1175, 0.7, 0.04, 0.06, 0.48); bell(1568, 0.8, 0.035, 0.14, 0.5); bell(2093, 0.9, 0.028, 0.22, 0.5);
      sub(180, 90, 0.3, 0.09, 0, 0.3);
    },
    ascend() {
      if (!voiceOk('ascend', 300)) return;
      [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => { bell(f, 1.1, 0.04, i * 0.09, 0.5); pluck(f, 0.7, 0.045, i * 0.09, 0.44); });
      noise(0.6, 0.07, 'highpass', 4400, 1.4, 0.15, null, 0.05, false, 0.46);
      sub(90, 180, 0.5, 0.11, 0.4, 0.28);
    },
    weapon(rarity) {
      if (!voiceOk('weapon', 70)) return;
      const p = rnd(0.97, 1.03);
      noise(0.07, 0.08, 'bandpass', 1600, 1.5, 0, 3400, 0.003, false, 0.26);
      metal((520 + (rarity || 0) * 90) * p, 0.45, 0.07, 0, 0.4, (rarity || 0) >= 4);
      const base = 520 + (rarity || 0) * 90;
      pluck(base, 0.4, 0.045, 0, 0.36); pluck(base * 1.5, 0.45, 0.04, 0.06, 0.36);
      if ((rarity || 0) >= 4) chord([base * 1.5, base * 1.9, base * 2.3, base * 3], 0.8, 0.032, 0.16, 0.07, 0.46);
      if ((rarity || 0) >= 5) { metal(5200, 0.7, 0.07, 0.1, 0.48, true); noise(0.3, 0.035, 'highpass', 5200, 1.7, 0.12, null, 0.03, false, 0.42); }
    },
    buy() { pluck(660, 0.22, 0.04, 0, 0.3); pluck(990, 0.28, 0.04, 0.06, 0.3); },
    sell() { pluck(1046, 0.22, 0.04, 0, 0.3); pluck(784, 0.28, 0.04, 0.05, 0.3); },
    equip() { noise(0.06, 0.09, 'bandpass', 2200, 1.4, 0, 3200, 0.002, false, 0.2); pluck(660, 0.25, 0.035, 0, 0.28); },
    deny() { sub(150, 90, 0.16, 0.12, 0, 0.14); noise(0.08, 0.07, 'lowpass', 420, 0.9, 0, 220, 0.004, true, 0.14); },
    tap() { noise(0.025, 0.045, 'bandpass', 1900, 2.2, 0, 1500, 0.002, false, 0.06); tone('sine', 720, 640, 0.035, 0.022, 0, 0.002, 0.06); },
    recruitCharge() {
      noise(0.55, 0.07, 'bandpass', 420, 2.4, 0, 3600, 0.3, true, 0.42);
      [220, 277, 330, 415, 523].forEach((f, i) => pluck(f, 0.6, 0.04, i * 0.17, 0.44));
      noise(1.0, 0.04, 'bandpass', 500, 2.4, 0.1, 4200, 0.5, false, 0.46);
    },
    recruitReveal(big) {
      if (!voiceOk('reveal', 150)) return;
      noise(0.4, 0.12, 'lowpass', 1600, 0.6, 0, 120, 0.01, true, 0.36);
      sub(120, 45, 0.45, 0.26, 0.02, 0.3);
      if (big) { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => { bell(f, 1.1, 0.042, i * 0.085, 0.5); pluck(f, 0.7, 0.045, i * 0.085, 0.44); }); metal(5200, 0.8, 0.08, 0.05, 0.5, true); }
      else { [523, 659, 784].forEach((f, i) => { pluck(f, 0.6, 0.05, i * 0.1, 0.44); bell(f, 0.8, 0.028, i * 0.1, 0.46); }); }
      noise(0.35, 0.06, 'highpass', 4200, 1.5, 0.1, null, 0.04, false, 0.44);
    },
    release() { sub(130, 60, 0.2, 0.14, 0, 0.2); noise(0.18, 0.07, 'bandpass', 900, 1, 0, 300, 0.01, true, 0.24); },
    coin() { pluck(1175, 0.2, 0.035, 0, 0.2); pluck(1568, 0.28, 0.035, 0.035, 0.22); },
    dungeonStart() {
      if (!voiceOk('dg', 250)) return;
      sub(150, 45, 0.4, 0.3, 0, 0.34);
      noise(0.4, 0.14, 'lowpass', 1100, 0.7, 0, 140, 0.01, true, 0.36);
      metal(520, 0.7, 0.09, 0.04, 0.46, true);
      chord([392, 523, 659], 0.9, 0.04, 0.12, 0.06, 0.48);
    }
  };
})();
