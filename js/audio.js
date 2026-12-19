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
      master.gain.value = 0.34;
      master.connect(ac.destination);
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + (delay || 0);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol == null ? 0.12 : vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function noise(dur, vol, freq, delay, q) {
    if (!ac || muted) return;
    try {
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const t0 = ac.currentTime + (delay || 0);
      const s = ac.createBufferSource(); s.buffer = noiseBuf;
      const f = ac.createBiquadFilter(); f.type = 'bandpass';
      f.frequency.value = freq || 1200; f.Q.value = q || 1;
      const g = ac.createGain();
      g.gain.setValueAtTime(vol == null ? 0.25 : vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t0); s.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  return {
    init,
    get muted() { return muted; },
    toggle() { muted = !muted; return muted; },
    slash() { noise(0.09, 0.22, 1900, 0, 0.8); tone(520, 0.07, 'triangle', 0.07, 260); },
    hit(heavy) { noise(0.07, heavy ? 0.4 : 0.26, heavy ? 420 : 720, 0, 1.4); tone(heavy ? 120 : 170, 0.09, 'square', 0.18, heavy ? 55 : 90); },
    crit() { noise(0.08, 0.34, 900, 0, 2); tone(880, 0.06, 'square', 0.12, 1320); tone(1320, 0.09, 'square', 0.09, 660, 0.04); },
    hurt() { tone(220, 0.16, 'sawtooth', 0.2, 80); noise(0.12, 0.18, 500); },
    pickup() { tone(880, 0.05, 'square', 0.11); tone(1320, 0.09, 'square', 0.11, null, 0.05); },
    coin() { tone(1175, 0.05, 'square', 0.085); tone(1568, 0.09, 'square', 0.085, null, 0.045); },
    weapon(r) {
      const base = 440 + r * 110;
      tone(base, 0.07, 'triangle', 0.15); tone(base * 1.5, 0.1, 'triangle', 0.15, null, 0.07); tone(base * 2, 0.16, 'triangle', 0.11, null, 0.13);
      if (r >= 4) for (let i = 0; i < 5; i++) tone(base * 2 * (1 + i * 0.12), 0.12, 'square', 0.06, null, 0.22 + i * 0.07);
    },
    dash() { noise(0.12, 0.18, 900, 0, 0.7); tone(300, 0.1, 'triangle', 0.07, 520); },
    fuse() { for (let i = 0; i < 3; i++) { noise(0.06, 0.34, 2500, i * 0.16, 3); tone(1800 + i * 160, 0.05, 'square', 0.09, 900, i * 0.16); } },
    fuseWin(r) {
      const b = 523;
      [1, 1.26, 1.5, 2].forEach((m, i) => tone(b * m, 0.24, 'square', 0.12, null, 0.62 + i * 0.09));
      noise(0.1, 0.32, 2800, 0.62, 3);
      if (r >= 4) [1, 1.26, 1.5, 2, 2.52].forEach((m, i) => tone(b * m * 2, 0.2, 'triangle', 0.08, null, 0.98 + i * 0.07));
    },
    equip() { noise(0.05, 0.26, 2200, 0, 3); tone(660, 0.06, 'square', 0.11, 880); },
    sell() { tone(1046, 0.05, 'square', 0.09); tone(784, 0.09, 'square', 0.09, null, 0.06); tone(1046, 0.08, 'square', 0.08, null, 0.13); },
    buy() { tone(660, 0.07, 'square', 0.11); tone(990, 0.1, 'square', 0.11, null, 0.07); },
    deny() { tone(180, 0.13, 'square', 0.12, 110); },
    bossRoar() { tone(95, 0.75, 'sawtooth', 0.26, 44); noise(0.6, 0.2, 160, 0, 0.6); },
    slam() { noise(0.3, 0.44, 140, 0, 0.5); tone(70, 0.35, 'sine', 0.34, 35); },
    explode() { noise(0.25, 0.38, 320, 0, 0.6); tone(110, 0.22, 'square', 0.16, 50); },
    beam() { tone(160, 0.45, 'sawtooth', 0.13, 520); noise(0.4, 0.16, 600); },
    victory() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'square', 0.12, null, i * 0.14)); },
    death() { [440, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, null, i * 0.16)); },
    chest() { noise(0.06, 0.26, 1500, 0, 2); tone(392, 0.07, 'square', 0.11); tone(523, 0.1, 'square', 0.11, null, 0.07); },
    portal() { tone(220, 0.5, 'sine', 0.12, 880); tone(330, 0.5, 'triangle', 0.08, 1320, 0.05); }
  };
})();
