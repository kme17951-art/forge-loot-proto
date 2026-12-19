/* Web Audio 다층 합성 효과음 — 외부 오디오 파일 0
   전투음: 필터드 화이트/핑크 노이즈 버스트 + 짧은 서브베이스 펀치
   (칼: whoosh + 금속 shing / 타격: thud + crunch / 활: 시위 twang + 화살 꽂힘 thunk / 폭발: 서브 + 저역 노이즈)
   · 동시 발음 수 제한(MAX_VOICES)으로 겹쳐도 깨지지 않게
   · 볼륨(0~100%) · 음소거 상태는 localStorage('forge-loot-audio-v1')에 저장 */
const SFX = (() => {
  let ac = null, master = null, comp = null, noiseBuf = null, pinkBuf = null;
  let muted = false, vol = 0.7;
  const LS_KEY = 'forge-loot-audio-v1';
  const MAX_VOICES = 12;
  let voiceEnds = [];
  const lastAt = {};

  /* ── 저장된 볼륨/음소거 복원 ── */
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
    try { master.gain.value = (muted ? 0 : 1) * vol * 0.55; } catch (e) { }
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
        comp.threshold.value = -16; comp.knee.value = 20; comp.ratio.value = 9; comp.attack.value = 0.002; comp.release.value = 0.16;
        master.connect(comp); comp.connect(ac.destination);
      } catch (e) { master.connect(ac.destination); }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  function ensureNoise() {
    if (noiseBuf) return;
    noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.4), ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 핑크 노이즈 (저역이 두툼한 노이즈) — 폭발·대지·바람에 사용
    pinkBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.4), ac.sampleRate);
    const p = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < p.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      p[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    }
  }
  /* 동시 발음 수 제한 */
  function voiceOk(key, gapMs) {
    const now = performance.now();
    if (key) {
      const last = lastAt[key] || 0;
      if (now - last < (gapMs || 28)) return false;
      lastAt[key] = now;
    }
    if (!ac) return true;
    const t = ac.currentTime;
    voiceEnds = voiceEnds.filter(e => e > t - 0.02);
    if (voiceEnds.length >= MAX_VOICES) return false;
    return true;
  }
  function reserve(until) {
    if (ac) voiceEnds.push(ac.currentTime + until);
  }

  /* ── 저역 펀치 (사인 서브 + 삼각 하모닉) ── */
  function sub(f0, f1, dur, v, delay) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.04);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  /* ── 노이즈 버스트 (핑크/화이트, 필터 스윕 + 엔벨로프) ── */
  function noise(dur, v, ftype, freq, q, delay, sweepTo, attack, pink) {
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
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t0, Math.random() * 0.8); s.stop(t0 + dur + 0.05);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  /* ── 금속 울림(shing) : 좁은 대역 노이즈 + 아주 짧은 배음 ── */
  function shing(freq, dur, v, delay) {
    noise(dur, v, 'bandpass', freq, 9, delay, freq * 0.82, 0.006);
    noise(dur * 0.7, v * 0.5, 'highpass', freq * 1.5, 1.2, delay, null, 0.004);
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq * 0.52, t0);
      o.frequency.exponentialRampToValueAtTime(freq * 0.4, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * 0.22), t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { }
  }
  /* ── 짧은 음색 (UI/보상용 — 전투음에는 최소한만) ── */
  function tone(type, f0, f1, dur, v, delay, attack) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      const a = attack || 0.004;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v == null ? 0.1 : v), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.05);
      reserve(dur + (delay || 0));
    } catch (e) { }
  }
  function chord(freqs, dur, type, v, delay, spread) {
    for (let i = 0; i < freqs.length; i++) tone(type || 'triangle', freqs[i], freqs[i], dur, v, (delay || 0) + i * (spread || 0));
  }

  return {
    init,
    get muted() { return muted; },
    get volume() { return vol; },
    toggle() { muted = !muted; applyGain(); persist(); return muted; },
    setVolume(v) { vol = Math.max(0, Math.min(1, Math.round(v * 100) / 100)); applyGain(); persist(); return vol; },
    stepVolume(d) { return this.setVolume(vol + d); },
    setMuted(m) { muted = !!m; applyGain(); persist(); return muted; },
    /* ── 타격 계열 ── */
    hit(heavy, magic) {
      if (!voiceOk('hit', 26)) return;
      if (magic) {
        noise(0.1, 0.18, 'bandpass', 1500, 1.4, 0, 520, 0.004, true);
        sub(230, 80, 0.11, 0.2);
        noise(0.05, 0.1, 'highpass', 3600, 0.9, 0.004);
        return;
      }
      // 묵직한 서브 펀치 + 저역 thud + 크런치 + 클릭
      sub(heavy ? 145 : 185, heavy ? 38 : 62, heavy ? 0.16 : 0.11, heavy ? 0.5 : 36 / 100 * 1.0);
      noise(heavy ? 0.11 : 0.07, heavy ? 0.32 : 0.2, 'lowpass', heavy ? 760 : 1100, 0.7, 0, 150, 0.002, true);
      noise(0.05, heavy ? 0.2 : 0.13, 'bandpass', 1700, 1.1, 0, 700, 0.002, true);
      noise(0.014, 0.13, 'highpass', 3200, 0.8, 0);
    },
    crit() {
      if (!voiceOk('crit', 34)) return;
      sub(175, 40, 0.2, 0.55);
      noise(0.13, 0.32, 'lowpass', 1200, 0.7, 0, 140, 0.002, true);
      shing(4200, 0.14, 0.24, 0.006);
      noise(0.05, 0.16, 'bandpass', 2300, 1.2, 0.004, 800, 0.002, true);
    },
    /* 칼 베기: 휘두름 whoosh + 금속 shing */
    slash(pitch) {
      if (!voiceOk('slash', 32)) return;
      const p = pitch || 1;
      noise(0.14, 0.2, 'bandpass', 340 * p, 1.5, 0, 2400 * p, 0.05, true);
      noise(0.05, 0.18, 'highpass', 3800 * p, 1.0, 0.045);
      shing(5400 * p, 0.11, 0.16, 0.05);
    },
    /* 활시위 / 총성 / 마법 발사 */
    shoot(kind) {
      if (!voiceOk('shoot', 24)) return;
      if (kind === 'fire') { noise(0.16, 0.18, 'bandpass', 820, 1.1, 0, 260, 0.01, true); sub(180, 70, 0.12, 0.16); noise(0.08, 0.09, 'highpass', 3000, 1.1, 0.02); }
      else if (kind === 'ice') { noise(0.16, 0.14, 'highpass', 4200, 1.6, 0, 2200, 0.01); noise(0.12, 0.1, 'bandpass', 5200, 6, 0.02, 3800, 0.01); sub(300, 180, 0.08, 0.08); }
      else if (kind === 'holy') { noise(0.2, 0.1, 'highpass', 3600, 1.2, 0, 5200, 0.05); tone('triangle', 880, 1320, 0.14, 0.05, 0.01, 0.03); }
      else if (kind === 'gun') { noise(0.07, 0.3, 'bandpass', 1500, 0.8, 0, 420, 0.002, true); sub(200, 60, 0.09, 0.3); noise(0.02, 0.16, 'highpass', 3000, 0.8, 0); }
      else if (kind === 'moon') { noise(0.18, 0.14, 'bandpass', 2400, 1.6, 0, 700, 0.03); shing(5200, 0.12, 0.1, 0.02); sub(160, 90, 0.1, 0.1); }
      else if (kind === 'pumpkin') { sub(150, 60, 0.13, 0.2); noise(0.1, 0.14, 'lowpass', 600, 0.9, 0, 180, 0.004, true); noise(0.05, 0.08, 'bandpass', 900, 2, 0.01); }
      else if (kind === 'dark') { sub(130, 42, 0.18, 0.24); noise(0.16, 0.16, 'lowpass', 640, 0.9, 0, 150, 0.02, true); noise(0.08, 0.07, 'bandpass', 500, 3, 0.02, 200, 0.02, true); }
      else { // arrow / bowstring twang + air
        noise(0.06, 0.2, 'bandpass', 760, 1.8, 0, 300, 0.003);
        noise(0.12, 0.1, 'bandpass', 2100, 1.6, 0.01, 3400, 0.02);
        sub(240, 105, 0.09, 0.16, 0.004);
      }
    },
    arrowHit() {
      if (!voiceOk('ahit', 26)) return;
      sub(150, 48, 0.1, 0.26);
      noise(0.05, 0.2, 'bandpass', 1250, 1.2, 0, 480, 0.002, true);
      noise(0.015, 0.12, 'highpass', 3400, 0.9);
    },
    boom(size) {
      if (!voiceOk('boom', 40)) return;
      const s = size || 1;
      sub(105, 26, 0.42 * s, 0.55);
      sub(58, 24, 0.55 * s, 0.32, 0.02);
      noise(0.4 * s, 0.34, 'lowpass', 1700, 0.6, 0, 90, 0.004, true);
      noise(0.14, 0.22, 'bandpass', 900, 0.8, 0.004, 260, 0.002, true);
      noise(0.05, 0.15, 'highpass', 2600, 0.8, 0.008);
      noise(0.22, 0.1, 'bandpass', 3000, 1.2, 0.06, 900, 0.03);   // 파편 잔향
    },
    death(boss) {
      if (boss) {
        sub(90, 22, 0.95, 0.6);
        noise(0.9, 0.34, 'lowpass', 620, 0.6, 0, 70, 0.005, true);
        noise(0.3, 0.16, 'bandpass', 800, 0.8, 0.05, 180, 0.01, true);
        noise(0.6, 0.08, 'bandpass', 2400, 1.4, 0.15, 600, 0.08);
      } else {
        sub(140, 46, 0.16, 0.24);
        noise(0.15, 0.16, 'lowpass', 700, 0.8, 0, 160, 0.004, true);
        noise(0.05, 0.08, 'bandpass', 1400, 1.3, 0, 500, 0.004, true);
      }
    },

    /* ── 고유 스킬 / 궁극기 ── */
    skill(kind) {
      if (!voiceOk('skill', 55)) return;
      if (kind === 'heal' || kind === 'aria') { noise(0.34, 0.07, 'highpass', 4200, 1.4, 0, 6200, 0.08); chord([523, 659, 784], 0.3, 'triangle', 0.055, 0, 0.06); }
      else if (kind === 'ice') { noise(0.22, 0.16, 'highpass', 4600, 1.8, 0, 2400, 0.02); shing(6200, 0.16, 0.12, 0.02); sub(280, 140, 0.12, 0.1); }
      else if (kind === 'thunder') { noise(0.26, 0.4, 'highpass', 1800, 0.7, 0, 300, 0.004); sub(100, 34, 0.34, 0.4); noise(0.2, 0.2, 'bandpass', 1200, 0.9, 0.02, 300, 0.004, true); }
      else if (kind === 'magic') { noise(0.2, 0.14, 'bandpass', 1100, 2.0, 0, 3400, 0.05); sub(220, 100, 0.14, 0.14); noise(0.08, 0.09, 'highpass', 4600, 1.6, 0.06); }
      else if (kind === 'buff') { chord([392, 523, 659], 0.24, 'triangle', 0.05, 0, 0.05); noise(0.2, 0.06, 'highpass', 4600, 1.5, 0.03); }
      else if (kind === 'dark') { sub(110, 36, 0.28, 0.34); noise(0.22, 0.18, 'lowpass', 620, 0.8, 0, 130, 0.02, true); noise(0.1, 0.08, 'bandpass', 400, 3.5, 0.03, 180, 0.03, true); }
      else { noise(0.16, 0.2, 'bandpass', 700, 1.3, 0, 2400, 0.03, true); shing(4600, 0.12, 0.16, 0.05); sub(170, 60, 0.12, 0.2); }
    },
    ultCharge() {
      if (!voiceOk('ultc', 200)) return;
      noise(0.5, 0.2, 'bandpass', 220, 2.6, 0, 4800, 0.22, true);
      sub(70, 190, 0.5, 0.22, 0, 0.15);
      noise(0.2, 0.1, 'highpass', 5200, 1.8, 0.3, 6800, 0.08);
    },
    ultImpact(kind) {
      if (!ac) return;
      const k = kind || 'magic';
      voiceOk('ulti', 90);
      sub(120, 28, 0.7, 0.6);
      sub(60, 24, 0.9, 0.4, 0.03);
      noise(0.55, 0.36, 'lowpass', 2100, 0.6, 0, 90, 0.005, true);
      noise(0.14, 0.2, 'highpass', 2800, 0.8, 0.01);
      if (k === 'ice' || k === 'frostStorm') { noise(0.6, 0.16, 'highpass', 4800, 1.6, 0.05, 2600, 0.02); shing(6000, 0.3, 0.14, 0.05); }
      else if (k === 'thunder' || k === 'holyBeams' || k === 'starfall') { noise(0.5, 0.3, 'highpass', 1600, 0.7, 0.02, 400); noise(0.4, 0.14, 'bandpass', 3200, 1.2, 0.08, 900, 0.05); }
      else if (k === 'holySanct' || k === 'aria' || k === 'aegis') { noise(0.7, 0.1, 'highpass', 4600, 1.4, 0.05, 6000, 0.15); chord([523, 659, 784, 1046], 0.7, 'triangle', 0.06, 0.06, 0.07); }
      else if (k === 'swordwave' || k === 'crossSlash' || k === 'claws' || k === 'clones') { noise(0.3, 0.3, 'bandpass', 520, 1.3, 0.02, 4200, 0.06, true); shing(5200, 0.22, 0.2, 0.08); }
      else if (k === 'meteor' || k === 'fireBreath' || k === 'hammer' || k === 'pumpkins' || k === 'quake') { noise(0.55, 0.34, 'lowpass', 1300, 0.7, 0.06, 80, 0.004, true); sub(120, 28, 0.6, 0.4, 0.06); noise(0.3, 0.12, 'bandpass', 2600, 1.3, 0.14, 700, 0.05); }
      else if (k === 'vortex' || k === 'necro' || k === 'bloodGrasp' || k === 'bloodMoon' || k === 'darkJudgement') { sub(105, 30, 0.75, 0.4, 0.04); noise(0.6, 0.2, 'lowpass', 700, 1.0, 0.05, 120, 0.08, true); noise(0.3, 0.1, 'bandpass', 420, 4, 0.1, 160, 0.08, true); }
      else if (k === 'tidal') { noise(0.7, 0.3, 'lowpass', 950, 0.8, 0.02, 220, 0.08, true); sub(90, 40, 0.5, 0.24, 0.03); }
      else { sub(130, 40, 0.5, 0.36); noise(0.4, 0.24, 'lowpass', 1500, 0.7, 0.02, 200, 0.01, true); }
      noise(0.3, 0.1, 'bandpass', 3000, 1.4, 0.15, 600, 0.05);
    },

    /* ── 보상 · UI ── */
    chest(rar) {
      noise(0.14, 0.22, 'bandpass', 800, 1.4, 0, 2800, 0.01);
      sub(140, 60, 0.12, 0.2, 0.04);
      const base = [523, 659, 784, 1046, 1318, 1568];
      const n = Math.min(base.length, 3 + (rar || 0));
      for (let i = 0; i < n; i++) tone('triangle', base[i], base[i], 0.22, 0.09, 0.14 + i * 0.07, 0.01);
      chord([base[n - 1] * 1.5, base[n - 1] * 2], 0.36, 'triangle', 0.05, 0.14 + n * 0.07, 0.03);
      noise(0.35, 0.08, 'highpass', 5200, 1.6, 0.14);
    },
    ticket() {
      [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.14, 0.07, i * 0.06));
      noise(0.2, 0.07, 'highpass', 5000, 1.6, 0.05);
    },
    essence() {
      tone('triangle', 880, 1320, 0.16, 0.07); tone('triangle', 1320, 1760, 0.2, 0.05, 0.08);
      noise(0.2, 0.05, 'highpass', 5600, 1.6, 0.04);
    },
    cardPick() {
      tone('triangle', 700, 990, 0.1, 0.06); noise(0.14, 0.06, 'highpass', 4600, 1.6, 0.02);
    },
    sparkle() { tone('triangle', 1760, 2637, 0.16, 0.045); tone('triangle', 2637, 3520, 0.14, 0.03, 0.05); },
    heal() { noise(0.26, 0.07, 'highpass', 4600, 1.4, 0, 6200, 0.06); chord([659, 784, 988], 0.22, 'triangle', 0.05, 0, 0.05); },
    shield() { sub(120, 70, 0.2, 0.3); noise(0.2, 0.14, 'bandpass', 1100, 2, 0, 2200, 0.01); },
    freeze() { noise(0.24, 0.14, 'highpass', 4400, 1.7, 0, 2600, 0.02); shing(6400, 0.18, 0.1, 0.01); sub(260, 120, 0.14, 0.12); },
    thunder() { noise(0.26, 0.34, 'highpass', 1700, 0.7, 0, 360, 0.004); sub(95, 32, 0.4, 0.36); },
    spawn() { sub(110, 50, 0.24, 0.26); noise(0.24, 0.13, 'lowpass', 620, 0.9, 0, 200, 0.04, true); },
    pickup() { tone('triangle', 990, 1320, 0.06, 0.045); noise(0.05, 0.05, 'highpass', 5200, 1.6, 0.01); },
    lootDrop(rarity) {
      sub(120, 55, 0.12, 0.2);
      noise(0.08, 0.13, 'bandpass', 900, 1.3, 0, 420, 0.004, true);
      if ((rarity || 0) >= 2) { shing(4200 + rarity * 500, 0.24, 0.1, 0.04); noise(0.3, 0.06, 'highpass', 5000, 1.6, 0.05, 7000, 0.08); }
    },
    sigDrop() {
      sub(130, 30, 0.5, 0.45); noise(0.4, 0.16, 'lowpass', 1400, 0.7, 0, 120, 0.01, true);
      shing(5200, 0.4, 0.16, 0.06); shing(6800, 0.5, 0.12, 0.12);
      chord([523, 659, 784, 1046], 0.5, 'triangle', 0.055, 0.08, 0.07);
    },
    win() { [523, 659, 784, 1046].forEach((f, i) => { tone('triangle', f, f, 0.2, 0.085, i * 0.075); tone('sine', f * 2, f * 2, 0.16, 0.035, i * 0.075); }); noise(0.25, 0.06, 'highpass', 5000, 1.5, 0.1); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f, 0.26, 0.1, i * 0.13)); sub(98, 82, 0.4, 0.14, 0.4); },
    victory() {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => { tone('triangle', f, f, 0.24, 0.085, i * 0.085); tone('triangle', f / 2, f / 2, 0.26, 0.07, i * 0.085); });
      noise(0.5, 0.1, 'highpass', 5200, 1.5, 0.2);
      sub(110, 50, 0.5, 0.22, 0.45);
    },
    fuse(great) {
      for (let i = 0; i < 3; i++) {
        sub(150, 50, 0.13, 0.34, i * 0.14);
        noise(0.07, 0.2, 'bandpass', 1900, 1.0, i * 0.14, 900, 0.002);
        noise(0.03, 0.12, 'highpass', 3200, 0.8, i * 0.14);
      }
      noise(0.16, 0.16, 'bandpass', 1500, 1.5, 0.42, 3600, 0.01);
      tone('triangle', 660, 990, 0.16, 0.06, 0.42);
      if (great) { noise(0.36, 0.12, 'highpass', 5400, 1.6, 0.58); chord([784, 988, 1318, 1568], 0.22, 'triangle', 0.06, 0.54, 0.07); }
    },
    ascend() {
      [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => { tone('triangle', f, f, 0.32, 0.075, i * 0.09); tone('sine', f * 2, f * 2, 0.24, 0.03, i * 0.09); });
      noise(0.6, 0.12, 'highpass', 4400, 1.4, 0.15);
      sub(90, 180, 0.5, 0.14, 0.4);
    },
    weapon(rarity) {
      noise(0.07, 0.12, 'bandpass', 1600, 1.5, 0, 3400, 0.003);
      const base = 520 + (rarity || 0) * 90;
      tone('triangle', base, base, 0.07, 0.07); tone('triangle', base * 1.5, base * 1.5, 0.1, 0.06, 0.06);
      if ((rarity || 0) >= 4) chord([base * 1.5, base * 1.9, base * 2.3, base * 3], 0.14, 'triangle', 0.045, 0.16, 0.07);
      if ((rarity || 0) >= 5) { shing(5200, 0.3, 0.08, 0.1); noise(0.3, 0.05, 'highpass', 5200, 1.7, 0.12); }
    },
    buy() { tone('triangle', 660, 660, 0.06, 0.06); tone('triangle', 990, 990, 0.09, 0.06, 0.06); },
    sell() { tone('triangle', 1046, 1046, 0.05, 0.06); tone('triangle', 784, 784, 0.08, 0.06, 0.05); },
    equip() { noise(0.06, 0.13, 'bandpass', 2200, 1.4, 0, 3200, 0.002); tone('triangle', 660, 880, 0.08, 0.05); },
    deny() { tone('triangle', 170, 100, 0.13, 0.07); },
    tap() { tone('triangle', 900, 900, 0.03, 0.04); },
    recruitCharge() {
      noise(0.5, 0.1, 'bandpass', 420, 2.4, 0, 3600, 0.3, true);
      tone('triangle', 220, 440, 1.5, 0.05, 0, 0.4);
      [220, 277, 330, 415, 523].forEach((f, i) => tone('triangle', f, f, 0.3, 0.05, i * 0.17));
      noise(1.0, 0.06, 'bandpass', 500, 2.4, 0.1, 4200, 0.5);
    },
    recruitReveal(big) {
      noise(0.4, 0.16, 'lowpass', 1600, 0.6, 0, 120, 0.01, true);
      sub(120, 45, 0.45, 0.34, 0.02);
      if (big) { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => { tone('triangle', f, f, 0.3, 0.08, i * 0.085); tone('triangle', f / 2, f / 2, 0.3, 0.07, i * 0.085); }); shing(5200, 0.4, 0.12, 0.05); }
      else { [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.22, 0.08, i * 0.1)); }
      noise(0.35, 0.12, 'highpass', 4200, 1.5, 0.1);
    },
    release() { tone('triangle', 520, 200, 0.16, 0.08); noise(0.18, 0.1, 'bandpass', 900, 1, 0, 300); },
    coin() { tone('triangle', 1175, 1175, 0.04, 0.05); tone('triangle', 1568, 1568, 0.07, 0.05, 0.035); }
  };
})();
