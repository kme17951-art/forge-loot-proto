/* Web Audio 다층 합성 효과음 — 외부 오디오 파일 0
   타격음(저역 썸 + 노이즈 크런치 + 클릭), 칼 베기(휘두름 공기 + 금속 절단),
   마법 폭발, 궁극기 차징/임팩트, 상자·득템 팡파르를 레이어로 합성한다. */
const SFX = (() => {
  let ac = null, master = null, comp = null, muted = false, noiseBuf = null;
  let lastHit = 0, lastSlash = 0;

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.42;
      try {
        comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 22; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.18;
        master.connect(comp); comp.connect(ac.destination);
      } catch (e) { master.connect(ac.destination); }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  function ensureNoise() {
    if (noiseBuf) return;
    noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.2), ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  /* 단일 톤 레이어 */
  function tone(type, f0, f1, dur, vol, delay, attack) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      const v = vol == null ? 0.12 : vol;
      const a = attack || 0.004;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) { }
  }
  /* 노이즈 레이어 (필터 타입/주파수 스윕) */
  function noise(dur, vol, ftype, freq, q, delay, sweepTo, attack) {
    if (!ac || muted) return;
    try {
      ensureNoise();
      const t0 = ac.currentTime + (delay || 0);
      const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter();
      f.type = ftype || 'bandpass';
      f.frequency.setValueAtTime(freq || 1200, t0);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, sweepTo), t0 + dur);
      f.Q.value = q == null ? 1 : q;
      const g = ac.createGain();
      const v = vol == null ? 0.2 : vol;
      const a = attack || 0.003;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t0); s.stop(t0 + dur + 0.05);
    } catch (e) { }
  }
  function chord(freqs, dur, type, vol, delay, spread) {
    for (let i = 0; i < freqs.length; i++) tone(type || 'triangle', freqs[i], freqs[i], dur, vol, (delay || 0) + i * (spread || 0));
  }

  return {
    init,
    get muted() { return muted; },
    toggle() { muted = !muted; return muted; },

    /* ── 타격 계열 ── */
    hit(heavy, magic) {
      const now = performance.now();
      if (now - lastHit < 34) return;
      lastHit = now;
      if (magic) {
        noise(0.09, 0.2, 'bandpass', 1400, 1.2, 0, 500);
        tone('sine', 260, 90, 0.11, 0.16);
        tone('triangle', 880, 440, 0.08, 0.07);
        return;
      }
      // 묵직한 썸 + 크런치 + 클릭
      tone('sine', heavy ? 150 : 190, heavy ? 46 : 70, heavy ? 0.13 : 0.09, heavy ? 0.34 : 0.24);
      noise(heavy ? 0.09 : 0.06, heavy ? 0.26 : 0.17, 'lowpass', heavy ? 900 : 1300, 0.8, 0, 240);
      noise(0.025, 0.14, 'highpass', 2600, 0.7);
      tone('square', heavy ? 110 : 150, 60, 0.04, 0.05);
    },
    crit() {
      const now = performance.now();
      if (now - lastHit < 30) return;
      lastHit = now;
      tone('sine', 180, 50, 0.14, 0.36);
      noise(0.1, 0.28, 'lowpass', 1100, 0.8, 0, 200);
      noise(0.05, 0.2, 'highpass', 3200, 0.8, 0.005);
      tone('triangle', 1180, 1760, 0.12, 0.1, 0.005);
      tone('square', 1560, 2090, 0.09, 0.05, 0.02);
    },
    /* 칼 베기: 휘두름 공기(Whoosh) + 금속 절단(Slash) */
    slash(pitch) {
      const now = performance.now();
      if (now - lastSlash < 40) return;
      lastSlash = now;
      const p = pitch || 1;
      noise(0.13, 0.16, 'bandpass', 500 * p, 1.4, 0, 2600 * p, 0.05);     // whoosh 상승
      noise(0.07, 0.2, 'highpass', 3600 * p, 1.1, 0.05);                   // slash 절단
      tone('triangle', 2300 * p, 1500 * p, 0.09, 0.055, 0.055);
      tone('sine', 3200 * p, 2600 * p, 0.07, 0.035, 0.06);
    },
    shoot(kind) {
      if (kind === 'fire') { noise(0.13, 0.14, 'bandpass', 900, 1.2, 0, 300); tone('sawtooth', 340, 150, 0.12, 0.06); }
      else if (kind === 'ice') { tone('triangle', 1500, 900, 0.1, 0.07); tone('sine', 2400, 1800, 0.08, 0.04, 0.02); noise(0.05, 0.06, 'highpass', 4200, 1.4); }
      else if (kind === 'holy') { tone('sine', 880, 880, 0.12, 0.07); tone('sine', 1320, 1320, 0.12, 0.05, 0.02); }
      else if (kind === 'gun') { noise(0.05, 0.2, 'bandpass', 1800, 0.8, 0, 700); tone('square', 700, 180, 0.05, 0.08); }
      else if (kind === 'moon') { tone('sine', 1100, 1500, 0.14, 0.07); noise(0.08, 0.07, 'bandpass', 2600, 2, 0, 900); }
      else if (kind === 'pumpkin') { tone('triangle', 420, 180, 0.14, 0.08); noise(0.08, 0.08, 'bandpass', 700, 1.2); }
      else if (kind === 'dark') { tone('sawtooth', 220, 100, 0.16, 0.07); noise(0.12, 0.1, 'lowpass', 700, 0.9, 0, 200); }
      else { noise(0.06, 0.11, 'bandpass', 2400, 1.4, 0, 1200); tone('triangle', 1200, 800, 0.06, 0.04); }
    },
    boom(size) {
      const s = size || 1;
      tone('sine', 120, 34, 0.34 * s, 0.36);
      noise(0.3 * s, 0.3, 'lowpass', 1400, 0.7, 0, 160);
      noise(0.08, 0.2, 'highpass', 2200, 0.8, 0.006);
      tone('sawtooth', 180, 50, 0.16 * s, 0.1);
    },
    death(boss) {
      if (boss) {
        noise(0.7, 0.32, 'lowpass', 500, 0.6, 0, 80);
        tone('sawtooth', 110, 32, 0.8, 0.22);
        tone('sine', 60, 28, 0.9, 0.25, 0.05);
        chord([262, 196, 156], 0.5, 'triangle', 0.09, 0.25, 0.09);
      } else {
        noise(0.14, 0.15, 'bandpass', 520, 0.9, 0, 160);
        tone('square', 200, 80, 0.14, 0.06);
      }
    },

    /* ── 고유 스킬 / 궁극기 ── */
    skill(kind) {
      if (kind === 'heal' || kind === 'aria') { chord([523, 659, 784], 0.22, 'sine', 0.09, 0, 0.05); noise(0.2, 0.05, 'highpass', 5000, 1.5); }
      else if (kind === 'ice') { tone('triangle', 1800, 1200, 0.16, 0.08); noise(0.14, 0.08, 'highpass', 4200, 1.5); }
      else if (kind === 'thunder') { noise(0.16, 0.24, 'highpass', 2000, 0.7, 0, 400); tone('sawtooth', 90, 40, 0.25, 0.16); }
      else if (kind === 'magic') { tone('sawtooth', 420, 880, 0.14, 0.06); noise(0.12, 0.1, 'bandpass', 1500, 1.4, 0, 3000); }
      else if (kind === 'buff') { chord([392, 523, 659], 0.2, 'square', 0.055, 0, 0.04); }
      else if (kind === 'dark') { tone('sawtooth', 180, 90, 0.2, 0.08); noise(0.16, 0.12, 'lowpass', 800, 0.8, 0, 200); }
      else { noise(0.1, 0.15, 'bandpass', 900, 1.3, 0, 2200); tone('triangle', 660, 990, 0.12, 0.07); }
    },
    ultCharge() {
      // 상승 차징 + 고조 노이즈
      tone('sawtooth', 110, 880, 0.42, 0.11, 0, 0.14);
      tone('triangle', 220, 1760, 0.42, 0.06, 0.02, 0.16);
      noise(0.42, 0.16, 'bandpass', 300, 2.2, 0, 5200, 0.2);
      tone('sine', 1760, 1760, 0.12, 0.05, 0.42);
    },
    ultImpact(kind) {
      const k = kind || 'magic';
      // 임팩트: 큰 저역 + 폭발 + 하모닉
      tone('sine', 130, 34, 0.55, 0.42);
      tone('sawtooth', 220, 55, 0.35, 0.16);
      noise(0.42, 0.3, 'lowpass', 1800, 0.7, 0, 120);
      noise(0.1, 0.18, 'highpass', 3000, 0.8, 0.01);
      if (k === 'ice' || k === 'frostStorm') { chord([1568, 2093, 2637], 0.5, 'sine', 0.06, 0.04, 0.06); noise(0.5, 0.1, 'highpass', 4800, 1.6, 0.05); }
      else if (k === 'thunder' || k === 'holyBeams' || k === 'starfall') { noise(0.4, 0.22, 'highpass', 1800, 0.7, 0.02, 500); chord([784, 1046, 1568], 0.5, 'triangle', 0.07, 0.06, 0.05); }
      else if (k === 'holySanct' || k === 'aria' || k === 'aegis') { chord([523, 659, 784, 1046], 0.6, 'sine', 0.09, 0.05, 0.06); noise(0.5, 0.07, 'highpass', 5200, 1.4, 0.04); }
      else if (k === 'swordwave' || k === 'crossSlash' || k === 'claws' || k === 'clones') { noise(0.24, 0.26, 'bandpass', 600, 1.3, 0.02, 4200, 0.06); tone('triangle', 2400, 1400, 0.2, 0.09, 0.06); }
      else if (k === 'meteor' || k === 'fireBreath' || k === 'hammer' || k === 'pumpkins') { noise(0.5, 0.3, 'lowpass', 1200, 0.7, 0.06, 90); tone('sawtooth', 140, 40, 0.5, 0.18, 0.06); }
      else if (k === 'vortex' || k === 'necro' || k === 'bloodGrasp' || k === 'bloodMoon' || k === 'darkJudgement') { tone('sawtooth', 196, 73, 0.6, 0.15, 0.04); chord([262, 311, 370], 0.6, 'triangle', 0.06, 0.06, 0.08); }
      else if (k === 'tidal') { noise(0.6, 0.24, 'lowpass', 900, 0.8, 0.02, 260); chord([392, 523, 659], 0.5, 'sine', 0.07, 0.1, 0.07); }
      else { chord([523, 659, 880, 1175], 0.45, 'triangle', 0.07, 0.06, 0.05); }
      noise(0.25, 0.12, 'bandpass', 2400, 1.6, 0.12, 500);   // 잔향 스파클
    },

    /* ── 보상 · UI ── */
    chest(rar) {
      noise(0.12, 0.2, 'bandpass', 900, 1.5, 0, 2600);                 // 자물쇠 풀림
      tone('square', 520, 760, 0.08, 0.07, 0.06);
      const base = [523, 659, 784, 1046, 1318, 1568];
      const n = Math.min(base.length, 3 + (rar || 0));
      for (let i = 0; i < n; i++) tone('triangle', base[i], base[i], 0.2, 0.1, 0.14 + i * 0.07);
      chord([base[n - 1] * 1.5, base[n - 1] * 2], 0.35, 'sine', 0.06, 0.14 + n * 0.07, 0.03);
      noise(0.3, 0.09, 'highpass', 5200, 1.6, 0.14);
    },
    ticket() {
      [784, 988, 1175, 1568].forEach((f, i) => tone('square', f, f, 0.14, 0.075, i * 0.06));
      noise(0.2, 0.07, 'highpass', 5000, 1.6, 0.05);
    },
    essence() {
      tone('sine', 880, 1320, 0.16, 0.08); tone('sine', 1320, 1760, 0.2, 0.06, 0.08);
      noise(0.2, 0.05, 'highpass', 5600, 1.6, 0.04);
    },
    cardPick() {
      tone('triangle', 660, 990, 0.12, 0.08); tone('sine', 1320, 1320, 0.16, 0.05, 0.06);
      noise(0.16, 0.08, 'highpass', 4600, 1.6, 0.02);
    },
    sparkle() { tone('sine', 1760, 2637, 0.16, 0.05); tone('sine', 2637, 3520, 0.14, 0.035, 0.05); },
    heal() { chord([659, 784, 988], 0.2, 'sine', 0.07, 0, 0.05); noise(0.18, 0.04, 'highpass', 5200, 1.5); },
    shield() { tone('triangle', 392, 523, 0.18, 0.08); noise(0.16, 0.08, 'bandpass', 1200, 2, 0, 2200); },
    freeze() { tone('triangle', 1600, 900, 0.22, 0.07); noise(0.22, 0.09, 'highpass', 4200, 1.6); },
    thunder() { noise(0.2, 0.26, 'highpass', 1900, 0.7, 0, 420); tone('sawtooth', 100, 38, 0.32, 0.18); },
    spawn() { tone('sawtooth', 140, 280, 0.2, 0.07); noise(0.2, 0.1, 'lowpass', 600, 0.9, 0, 250); },

    win() { [523, 659, 784, 1046].forEach((f, i) => { tone('triangle', f, f, 0.2, 0.1, i * 0.075); tone('sine', f * 2, f * 2, 0.16, 0.04, i * 0.075); }); noise(0.25, 0.06, 'highpass', 5000, 1.5, 0.1); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f, 0.26, 0.12, i * 0.13)); tone('sine', 98, 82, 0.4, 0.16, 0.4); },
    victory() {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => { tone('square', f, f, 0.24, 0.075, i * 0.085); tone('triangle', f / 2, f / 2, 0.26, 0.08, i * 0.085); });
      noise(0.5, 0.1, 'highpass', 5200, 1.5, 0.2);
      tone('sine', 110, 60, 0.5, 0.2, 0.45);
    },
    fuse(great) {
      // 망치질 3타 + 반짝임
      for (let i = 0; i < 3; i++) {
        tone('sine', 170, 60, 0.11, 0.26, i * 0.13);
        noise(0.07, 0.2, 'highpass', 2800, 0.9, i * 0.13);
      }
      noise(0.14, 0.2, 'bandpass', 1600, 1.5, 0.4, 3600);
      tone('triangle', 660, 990, 0.16, 0.08, 0.4);
      if (great) { [784, 988, 1318, 1568].forEach((f, i) => tone('square', f, f, 0.18, 0.08, 0.52 + i * 0.08)); noise(0.3, 0.09, 'highpass', 5400, 1.6, 0.56); }
    },
    ascend() {
      [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => { tone('triangle', f, f, 0.32, 0.1, i * 0.09); tone('sine', f * 2, f * 2, 0.24, 0.04, i * 0.09); });
      noise(0.6, 0.12, 'highpass', 4400, 1.4, 0.15);
      tone('sine', 90, 180, 0.5, 0.14, 0.4);
    },
    weapon(rarity) {
      const base = 520 + (rarity || 0) * 90;
      tone('triangle', base, base, 0.07, 0.1); tone('triangle', base * 1.5, base * 1.5, 0.1, 0.09, 0.06);
      if ((rarity || 0) >= 4) [1, 1.25, 1.5, 2].forEach((m, i) => tone('square', base * m * 1.5, base * m * 1.5, 0.13, 0.05, 0.16 + i * 0.07));
    },
    buy() { tone('triangle', 660, 660, 0.06, 0.08); tone('triangle', 990, 990, 0.09, 0.08, 0.06); },
    sell() { tone('triangle', 1046, 1046, 0.05, 0.08); tone('triangle', 784, 784, 0.08, 0.08, 0.05); },
    equip() { noise(0.06, 0.16, 'highpass', 3000, 1.2); tone('triangle', 660, 880, 0.09, 0.08); },
    deny() { tone('square', 170, 100, 0.14, 0.09); },
    tap() { tone('sine', 900, 900, 0.03, 0.05); },
    recruitCharge() {
      tone('sawtooth', 110, 440, 1.5, 0.07, 0, 0.4);
      [220, 277, 330, 415, 523].forEach((f, i) => tone('triangle', f, f, 0.3, 0.07, i * 0.17));
      noise(1.0, 0.07, 'bandpass', 500, 2.4, 0.1, 4200, 0.5);
    },
    recruitReveal(big) {
      if (big) { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => { tone('square', f, f, 0.3, 0.08, i * 0.085); tone('triangle', f / 2, f / 2, 0.3, 0.08, i * 0.085); }); }
      else { [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.22, 0.1, i * 0.1)); }
      noise(0.35, 0.14, 'highpass', 4200, 1.5);
      tone('sine', 120, 50, 0.4, 0.16, 0.02);
    },
    release() { tone('triangle', 520, 200, 0.16, 0.1); noise(0.18, 0.1, 'bandpass', 900, 1, 0, 300); },
    coin() { tone('triangle', 1175, 1175, 0.04, 0.06); tone('triangle', 1568, 1568, 0.07, 0.06, 0.035); }
  };
})();
