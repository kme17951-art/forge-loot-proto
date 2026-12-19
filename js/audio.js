/* Web Audio 합성 효과음 — 외부 오디오 파일 없음 */
const SFX = (() => {
  let ac = null, master = null, muted = false, noiseBuf = null;
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.3;
      master.connect(ac.destination);
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  let lastHit = 0;
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol == null ? 0.1 : vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, vol, freq, delay, q) {
    if (!ac || muted) return;
    try {
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const t0 = ac.currentTime + (delay || 0);
      const s = ac.createBufferSource(); s.buffer = noiseBuf;
      const f = ac.createBiquadFilter(); f.type = 'bandpass';
      f.frequency.value = freq || 1200; f.Q.value = q || 1;
      const g = ac.createGain();
      g.gain.setValueAtTime(vol == null ? 0.2 : vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t0); s.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  return {
    init,
    get muted() { return muted; },
    toggle() { muted = !muted; return muted; },
    hit(heavy) {
      const now = performance.now();
      if (now - lastHit < 45) return;   // 타격음 폭주 방지
      lastHit = now;
      noise(0.06, heavy ? 0.22 : 0.14, heavy ? 500 : 900, 0, 1.6);
      tone(heavy ? 140 : 190, 0.06, 'square', 0.07, heavy ? 70 : 110);
    },
    crit() { noise(0.07, 0.24, 1100, 0, 2); tone(880, 0.05, 'square', 0.09, 1320); },
    shoot(kind) {
      if (kind === 'fire') { noise(0.06, 0.12, 700, 0, 1); tone(300, 0.08, 'sawtooth', 0.05, 180); }
      else if (kind === 'ice') { tone(1200, 0.07, 'triangle', 0.06, 700); }
      else if (kind === 'holy') { tone(880, 0.08, 'triangle', 0.05, 1100); }
      else { noise(0.04, 0.08, 2200, 0, 3); }
    },
    death(boss) {
      if (boss) { noise(0.5, 0.3, 180, 0, 0.6); tone(90, 0.6, 'sawtooth', 0.2, 40); }
      else { noise(0.12, 0.14, 400, 0, 0.8); tone(180, 0.14, 'square', 0.07, 90); }
    },
    ult() {
      tone(220, 0.5, 'sawtooth', 0.13, 880); noise(0.4, 0.18, 1200, 0.05, 2);
    },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'square', 0.1, null, i * 0.08)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, null, i * 0.12)); },
    victory() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.24, 'square', 0.11, null, i * 0.1)); },
    fuse(great) {
      noise(0.08, 0.24, 2200, 0, 3); tone(660, 0.1, 'square', 0.09, 330);
      if (great) { [784, 988, 1318].forEach((f, i) => tone(f, 0.16, 'square', 0.1, null, 0.18 + i * 0.08)); }
    },
    ascend() {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.3, 'triangle', 0.11, null, i * 0.1));
      noise(0.5, 0.12, 2400, 0.2, 3);
    },
    weapon(rarity) {
      const base = 520 + rarity * 90;
      tone(base, 0.06, 'triangle', 0.1);
      tone(base * 1.5, 0.09, 'triangle', 0.09, null, 0.06);
      if (rarity >= 4) [1, 1.25, 1.5].forEach((m, i) => tone(base * m * 2, 0.12, 'square', 0.05, null, 0.16 + i * 0.07));
    },
    buy() { tone(660, 0.06, 'square', 0.09); tone(990, 0.09, 'square', 0.09, null, 0.06); },
    sell() { tone(1046, 0.05, 'square', 0.08); tone(784, 0.08, 'square', 0.08, null, 0.05); },
    equip() { noise(0.05, 0.2, 2400, 0, 3); tone(660, 0.06, 'square', 0.08, 880); },
    deny() { tone(170, 0.12, 'square', 0.1, 100); },
    tap() { tone(880, 0.03, 'square', 0.05); },
    recruitCharge() {
      [220, 277, 330, 415, 523].forEach((f, i) => tone(f, 0.28, 'triangle', 0.07, null, i * 0.16));
      noise(0.9, 0.06, 2600, 0.1, 3);
    },
    recruitReveal(big) {
      if (big) { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.3, 'square', 0.11, null, i * 0.09)); }
      else { [523, 659, 784].forEach((f, i) => tone(f, 0.2, 'square', 0.09, null, i * 0.1)); }
      noise(0.3, 0.16, 3000, 0, 3);
    },
    release() { tone(520, 0.14, 'triangle', 0.1, 200); noise(0.16, 0.1, 900, 0, 1); },
    coin() { tone(1175, 0.04, 'square', 0.06); tone(1568, 0.07, 'square', 0.06, null, 0.035); }
  };
})();
