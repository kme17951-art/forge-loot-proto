/* ============================================================================
   🐍 스네이크 분대 — 브로타토 × SNKRX 스타일 미니 프로토타입
   - 브로타토풍 투명 PNG 스프라이트(assets/brotato/) + 자동 전투 스네이크 분대
   - 메인 게임(index.html / js/*)과 완전히 분리된 독립 페이지용 스크립트
   ========================================================================== */
(function () {
  'use strict';

  // ---------------------------------------------------------------- helpers
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const d2 = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
  const $ = (s) => document.querySelector(s);
  const easeOut = (k) => 1 - (1 - k) * (1 - k);
  function hash2(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return ((h >>> 0) % 1000) / 1000;
  }

  // ---------------------------------------------------------------- config
  const SPR = window.SNAKE_SPRITE_DEFS || {};
  const WORLD = { w: 1500, h: 1100 };
  const WALL = 30;
  const MAX_SQUAD = 8;
  const SPACING = 50;
  const SQUAD_R = 22;
  const LEADER_SPEED = 245;
  const TILE = 112;

  const HERO = {
    redsword: { name: '붉은 검사', skill: '참격 아크', desc: '전방 부채꼴을 시원하게 베어낸다', color: '#ff6a5a', price: 24, weight: 3 },
    cat: { name: '도적냥', skill: '쾌속 쌍단검', desc: '빠른 연속 베기 · 치명타 확률 UP', color: '#ffb23e', price: 28, weight: 3 },
    knight: { name: '철벽 기사', skill: '대지 충격파', desc: '주변 적을 크게 날려버린다', color: '#9fc4ff', price: 36, weight: 2 },
    mage: { name: '화염 법사', skill: '유도 파이어볼', desc: '추적 폭발 마법으로 광역 공격', color: '#ff8a2a', price: 42, weight: 2 },
  };
  const HERO_ORDER = ['redsword', 'cat', 'mage', 'knight'];

  // index 0 = ★1, index 1 = ★★2
  const HERO_STATS = {
    redsword: { vis: 68, atk: 'slash', cd: [0.72, 0.62], dmg: [20, 46], range: [90, 108], arc: [2.0, 2.7] },
    cat: { vis: 60, atk: 'dagger', cd: [0.42, 0.31], dmg: [8, 17], range: [78, 92], arc: [1.0, 1.3] },
    mage: { vis: 74, atk: 'fire', cd: [1.75, 1.42], dmg: [24, 48], range: [440, 480], radius: [64, 82] },
    knight: { vis: 70, atk: 'shock', cd: [2.9, 2.35], dmg: [18, 38], range: [116, 146], trigger: 90, knock: [250, 350] },
  };

  // 공격 모션 3단 구성: 선딜(W) 수축 → 폭발적 돌진/반동(S) → 탄성 복귀(나머지). dur=전체 길이(초)
  const ATK_CFG = {
    slash: { dur: 0.34, W: 0.26, S: 0.20, delay: 0.085, lunge: 20, tilt: 0.20, back: -0.12, squash: 0.06, stretch: 0.10 },
    dagger: { dur: 0.30, W: 0.22, S: 0.20, delay: 0.062, lunge: 26, tilt: 0.24, back: -0.10, squash: 0.07, stretch: 0.11 },
    shock: { dur: 0.50, W: 0.28, S: 0.18, delay: 0.135, lunge: 12, tilt: 0.18, back: -0.16, squash: 0.08, stretch: 0.08 },
    fire: { dur: 0.50, W: 0.22, S: 0.14, delay: 0.0, lunge: 0, tilt: 0.18, back: -0.10, squash: 0.07, stretch: 0.06 },
  };
  const FACE_MOVE_DEAD = { leader: 46, follower: 3.5, enemy: 22 }; // leader/enemy=px/s · follower=px(목표와의 x 오차)
  const FACE_CD = 0.3; // facing 전환 후 재전환 금지 시간(초)

  const ENEMY_STATS = {
    goblin: { vis: 60, hp: 24, speed: 92, dmg: 4, gold: [4, 6], xp: 2, r: 20, atkCd: 1.0 },
    skeleton: { vis: 62, hp: 40, speed: 74, dmg: 5, gold: [5, 8], xp: 4, r: 21, atkCd: 1.05 },
    golem: { vis: 182, hp: 950, speed: 46, dmg: 9, gold: [48, 60], xp: 45, r: 60, atkCd: 1.1, boss: true, slamCd: 3.3, slamR: 132, slamDmg: 12, slamWind: 0.95 },
  };

  const WAVES = [
    {
      name: '고블린 떼', sub: '몰려오는 고블린을 쓸어버려라!',
      groups: [{ type: 'goblin', count: 10, interval: 0.45, maxAlive: 6, delay: 0.5 }],
    },
    {
      name: '뼈다귀 무리', sub: '고블린 + 해골 병사의 합동 습격',
      groups: [
        { type: 'goblin', count: 8, interval: 0.5, maxAlive: 5, delay: 0.5 },
        { type: 'skeleton', count: 8, interval: 0.6, maxAlive: 5, delay: 1.2 },
      ],
    },
    {
      name: '불주먹 용암 골렘', sub: 'BOSS',
      boss: true,
      groups: [
        { type: 'golem', count: 1, interval: 1, maxAlive: 1, delay: 1.0 },
        { type: 'goblin', count: 6, interval: 3.6, maxAlive: 3, delay: 5 },
        { type: 'skeleton', count: 6, interval: 3.6, maxAlive: 3, delay: 8 },
      ],
    },
  ];

  // ---------------------------------------------------------------- audio
  const Sfx = (() => {
    let actx = null, master = null, noiseBuf = null;
    let muted = false;
    try { muted = localStorage.getItem('snakeProtoMute') === '1'; } catch (e) {}
    function ensure() {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
        master = actx.createGain();
        master.gain.value = muted ? 0 : 0.55;
        master.connect(actx.destination);
        const len = Math.floor(actx.sampleRate * 0.6);
        noiseBuf = actx.createBuffer(1, len, actx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    }
    function tone(o) {
      if (!ensure() || muted) return;
      const t0 = actx.currentTime + (o.delay || 0);
      const osc = actx.createOscillator();
      const g = actx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f0, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 || o.f0), t0 + (o.dur || 0.12));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(o.vol || 0.2, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.12));
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + (o.dur || 0.12) + 0.03);
    }
    function nburst(o) {
      if (!ensure() || muted) return;
      const t0 = actx.currentTime + (o.delay || 0);
      const src = actx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const flt = actx.createBiquadFilter();
      flt.type = o.filter || 'bandpass';
      flt.Q.value = o.q || 1;
      flt.frequency.setValueAtTime(o.f0 || 1200, t0);
      flt.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1 || 400), t0 + (o.dur || 0.08));
      const g = actx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(o.vol || 0.25, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.08));
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + (o.dur || 0.08) + 0.03);
    }
    return {
      ensure,
      get muted() { return muted; },
      toggleMute() {
        muted = !muted;
        try { localStorage.setItem('snakeProtoMute', muted ? '1' : '0'); } catch (e) {}
        if (master) master.gain.value = muted ? 0 : 0.55;
        return muted;
      },
      slash(heavy) { nburst({ dur: heavy ? 0.12 : 0.085, vol: heavy ? 0.26 : 0.2, f0: heavy ? 2200 : 2800, f1: 680, q: 1.2 }); },
      dagger() { nburst({ dur: 0.05, vol: 0.14, f0: 4400, f1: 1500, q: 1.6 }); },
      hit(crit) { nburst({ dur: 0.05, vol: 0.2, f0: crit ? 1500 : 900, f1: 200, q: 0.9 }); tone({ f0: crit ? 280 : 190, f1: 60, type: 'square', dur: 0.07, vol: crit ? 0.15 : 0.1 }); },
      fire() { tone({ f0: 300, f1: 820, type: 'triangle', dur: 0.16, vol: 0.15 }); nburst({ dur: 0.18, vol: 0.09, f0: 600, f1: 1600, q: 0.8 }); },
      boom() { nburst({ dur: 0.32, vol: 0.3, f0: 720, f1: 110, q: 0.6 }); tone({ f0: 115, f1: 38, type: 'sine', dur: 0.3, vol: 0.3 }); },
      shock() { tone({ f0: 190, f1: 48, type: 'sawtooth', dur: 0.22, vol: 0.14 }); nburst({ dur: 0.22, vol: 0.22, f0: 520, f1: 140, q: 0.8 }); },
      coin(step) { const s = Math.min(step || 0, 12); const f = 740 * Math.pow(1.0595, s); tone({ f0: f, f1: f * 1.5, type: 'sine', dur: 0.07, vol: 0.09 }); },
      hurt() { tone({ f0: 230, f1: 85, type: 'sawtooth', dur: 0.18, vol: 0.18 }); nburst({ dur: 0.12, vol: 0.14, f0: 320, f1: 90, q: 0.5 }); },
      merge() { [523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, type: 'triangle', dur: 0.18, vol: 0.18, delay: i * 0.07 })); },
      levelup() { [659, 880, 1175].forEach((f, i) => tone({ f0: f, type: 'sine', dur: 0.14, vol: 0.14, delay: i * 0.06 })); },
      buy() { tone({ f0: 520, f1: 800, type: 'triangle', dur: 0.1, vol: 0.16 }); tone({ f0: 1040, type: 'sine', dur: 0.08, vol: 0.08, delay: 0.06 }); },
      ui() { tone({ f0: 620, f1: 620, type: 'triangle', dur: 0.04, vol: 0.1 }); },
      slamWind() { tone({ f0: 70, f1: 190, type: 'sawtooth', dur: 0.8, vol: 0.12 }); },
      slam() { tone({ f0: 95, f1: 26, type: 'sine', dur: 0.55, vol: 0.5 }); nburst({ dur: 0.45, vol: 0.38, f0: 320, f1: 55, q: 0.5 }); },
      wave() { [392, 523, 659].forEach((f, i) => tone({ f0: f, type: 'square', dur: 0.13, vol: 0.08, delay: i * 0.1 })); },
      bossIn() { [147, 117, 98].forEach((f, i) => tone({ f0: f, f1: f * 0.7, type: 'sawtooth', dur: 0.35, vol: 0.18, delay: i * 0.22 })); },
      win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone({ f0: f, type: 'triangle', dur: 0.24, vol: 0.18, delay: i * 0.11 })); },
      lose() { [392, 330, 262, 196].forEach((f, i) => tone({ f0: f, type: 'sawtooth', dur: 0.26, vol: 0.13, delay: i * 0.16 })); },
    };
  })();

  // ---------------------------------------------------------------- DOM
  const cv = $('#game');
  const ctx = cv.getContext('2d');
  const el = {
    hpFill: $('#hpFill'), hpTxt: $('#hpTxt'), xpFill: $('#xpFill'), lvTxt: $('#lvTxt'),
    waveBadge: $('#waveBadge'), waveName: $('#waveName'),
    goldBadge: $('#goldBadge'), goldTxt: $('#goldTxt'), muteBtn: $('#muteBtn'),
    bossBar: $('#bossBar'), bossFill: $('#bossFill'),
    squadStrip: $('#squadStrip'),
    banner: $('#banner'), bannerTitle: $('#bannerTitle'), bannerSub: $('#bannerSub'),
    titleScreen: $('#titleScreen'), startBtn: $('#startBtn'),
    shopScreen: $('#shopScreen'), shopSub: $('#shopSub'), shopGold: $('#shopGold'),
    shopSquad: $('#shopSquad'), shopOffers: $('#shopOffers'), rerollBtn: $('#rerollBtn'),
    nextWaveBtn: $('#nextWaveBtn'),
    endScreen: $('#endScreen'), endTitle: $('#endTitle'), endSub: $('#endSub'), endStats: $('#endStats'), retryBtn: $('#retryBtn'),
  };
  el.muteBtn.textContent = Sfx.muted ? '🔇' : '🔊';
  el.muteBtn.classList.toggle('off', Sfx.muted);

  // ---------------------------------------------------------------- images
  const IMG = {}, WHITE = {};
  function loadAll() {
    const srcs = [];
    for (const k in SPR) for (const p in SPR[k].frames) srcs.push(SPR[k].frames[p]);
    return Promise.all(srcs.map((src) => new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        IMG[src] = im;
        const c = document.createElement('canvas');
        c.width = im.width; c.height = im.height;
        const x = c.getContext('2d');
        x.drawImage(im, 0, 0);
        x.globalCompositeOperation = 'source-in';
        x.fillStyle = '#ffffff';
        x.fillRect(0, 0, c.width, c.height);
        WHITE[src] = c;
        res();
      };
      im.onerror = () => { console.warn('[snake-proto] image failed:', src); res(); };
      im.src = src;
    })));
  }

  // ---------------------------------------------------------------- state
  let W = 0, H = 0, DPR = 1, zoom = 1;
  const cam = { x: WORLD.w / 2, y: WORLD.h / 2 };
  let time = 0, shake = 0, hurtFlash = 0, hurtInv = 0;
  let state = 'loading'; // loading | title | playing | clear | shop | victory | defeat
  let waveIdx = 0, wave = null, clearT = 0, runT = 0;
  let gold = 0, xp = 0, xpNext = 14, level = 1, maxHp = 120, hp = 120;
  let squad = [], enemies = [], gems = [], shots = [], slashes = [], parts = [], pops = [], decals = [];
  let trail = [];
  let offers = [];
  let kills = 0, gemsCollected = 0, goldCollected = 0, dmgDealt = 0, hitsLanded = 0, merges = 0, shotsFired = 0;
  let coinCombo = { n: 0, t: 0 };
  let nextUnitId = 1;
  const input = {
    keys: new Set(),
    pointer: { x: 0, y: 0, active: false },
    touch: { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 },
  };
  const dir = { x: 0, y: 0 };
  let vignette = null, hurtGrad = null;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.max(1, Math.round(W * DPR));
    cv.height = Math.max(1, Math.round(H * DPR));
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    zoom = Math.max(W / 1050, H / 720, 0.85);
    vignette = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.hypot(W, H) * 0.58);
    vignette.addColorStop(0, 'rgba(6,3,14,0)');
    vignette.addColorStop(1, 'rgba(6,3,14,0.62)');
    hurtGrad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    hurtGrad.addColorStop(0, 'rgba(255,40,70,0)');
    hurtGrad.addColorStop(1, 'rgba(255,40,70,0.55)');
  }
  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------- entity factories
  function makeUnit(type, star) {
    return {
      id: nextUnitId++, type, star: star || 1, x: 0, y: 0, vx: 0, vy: 0, facing: 1,
      faceCd: 0, faceLock: 0, flips: 0, walkT: Math.random() * 10,
      atkAnim: 0, atkDur: 0.3, atkKind: 'slash', atkAng: 0, cd: rand(0.05, 0.35), moving: false,
    };
  }

  // ---------------------------------------------------------------- facing rules
  // 시선 변경은 (1) 공격 중 잠금(faceLock) (2) 이동은 데드존 넘을 때만 (3) 전환 후 쿨다운
  function setFacing(u, want) {
    if (want !== u.facing) { u.facing = want; u.flips = (u.flips || 0) + 1; }
  }
  function tickFace(u, dt) {
    if (u.faceLock > 0) u.faceLock = Math.max(0, u.faceLock - dt);
    if (u.faceCd > 0) u.faceCd = Math.max(0, u.faceCd - dt);
  }
  function moveFace(u, dirX, dead) {
    if (u.faceLock > 0 || u.faceCd > 0) return;
    if (Math.abs(dirX) < dead) return;
    const want = dirX < 0 ? -1 : 1;
    if (want !== u.facing) { setFacing(u, want); u.faceCd = FACE_CD; }
  }
  function startAttackAnim(u, kind, ang) {
    const cfg = ATK_CFG[kind] || ATK_CFG.slash;
    u.atkKind = kind; u.atkAng = ang; u.atkDur = cfg.dur; u.atkAnim = cfg.dur;
    // 공격 중에는 타겟 방향을 잠그고(애니메이션 끝 + 여유), 그동안 이동 시선이 덮어쓰지 못하게 한다
    if (ang != null && Math.abs(Math.cos(ang)) > 0.15) setFacing(u, Math.cos(ang) < 0 ? -1 : 1);
    u.faceLock = Math.max(u.faceLock, cfg.dur + 0.22);
    u.faceCd = Math.max(u.faceCd, 0.12);
  }
  // 브라우저 주소에 ?squad=redsword,cat,mage,knight 를 주면 그 4인 분대로 시작(QA·시연용)
  function initialSquadTypes() {
    try {
      const q = new URLSearchParams(location.search).get('squad');
      if (!q) return null;
      const list = q.split(',').map((s) => s.trim()).filter((t) => HERO[t]);
      return list.length ? list.slice(0, MAX_SQUAD) : null;
    } catch (e) { return null; }
  }

  function resetRun() {
    squad = []; enemies = []; gems = []; shots = []; slashes = []; parts = []; pops = []; decals = [];
    gold = 0; xp = 0; xpNext = 14; level = 1; maxHp = 120; hp = 120;
    kills = 0; gemsCollected = 0; goldCollected = 0; dmgDealt = 0; hitsLanded = 0; merges = 0; shotsFired = 0; hurtInv = 0;
    runT = 0; coinCombo = { n: 0, t: 0 }; shake = 0; hurtFlash = 0;
    waveIdx = 0; wave = null; offers = []; clearT = 0;
    const pre = initialSquadTypes();
    const L = makeUnit(pre ? pre[0] : 'redsword', 1);
    L.x = WORLD.w / 2; L.y = WORLD.h / 2 + 60; L.facing = 1;
    squad = [L];
    cam.x = L.x; cam.y = L.y;
    if (pre && pre.length > 1) {
      for (let i = 1; i < pre.length; i++) {
        const u = makeUnit(pre[i], 1);
        u.x = L.x - SPACING * i; u.y = L.y + 6; u.facing = 1;
        squad.push(u);
      }
    }
    trail = [];
    for (let i = 0; i < 40; i++) trail.push({ x: L.x - i * 4, y: L.y });
    dir.x = 0; dir.y = 0;
    el.endScreen.classList.add('hidden');
    el.shopScreen.classList.add('hidden');
    syncSquadStrip();
    syncHud(true);
  }

  // ---------------------------------------------------------------- trail (snake)
  function pushTrail(x, y) {
    if (!trail.length) { trail.push({ x, y }); return; }
    const h = trail[0];
    if (Math.hypot(x - h.x, y - h.y) < 4) return;
    trail.unshift({ x, y });
    let acc = 0;
    const maxLen = SPACING * MAX_SQUAD + 160;
    for (let i = 1; i < trail.length; i++) {
      acc += Math.hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y);
      if (acc > maxLen) { trail.length = i + 1; break; }
    }
  }
  function pointAtDist(dist) {
    let acc = 0;
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      const seg = Math.hypot(a.x - b.x, a.y - b.y);
      if (acc + seg >= dist) {
        const t = (dist - acc) / Math.max(seg, 1e-6);
        return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
      }
      acc += seg;
    }
    const last = trail[trail.length - 1] || { x: squad[0].x, y: squad[0].y };
    return { x: last.x, y: last.y };
  }

  // ---------------------------------------------------------------- view helpers
  // 화염 법사 지팡이 불꽃(발사·마법진) 위치 — mage_attack 스프라이트의 불꽃 중심 로컬좌표(0.12W, -1.0H)
  function mageCastPoint(u, vis, m, feetY) {
    const f = u.facing || 1;
    const bx = u.x + (m ? (m.dx || 0) : -f * 4) + f * 0.12 * vis;
    const by = (feetY != null ? feetY : u.y - 7) + (m ? (m.dy || 0) : 0) - 1.005 * vis;
    return { x: bx, y: by };
  }
  function viewHalfW() { return W / (2 * zoom); }
  function viewHalfH() { return H / (2 * zoom); }
  function screenToWorld(sx, sy) { return { x: cam.x + (sx - W / 2) / zoom, y: cam.y + (sy - H / 2) / zoom }; }

  // ---------------------------------------------------------------- waves
  function startWave(n) {
    waveIdx = n;
    const def = WAVES[n];
    wave = { t: 0, def, groups: def.groups.map((g) => ({ ...g, spawned: 0, nextT: g.delay })), bossAnnounced: false };
    state = 'playing';
    input.pointer.active = false; input.touch.active = false; dir.x = 0; dir.y = 0;
    el.shopScreen.classList.add('hidden');
    el.endScreen.classList.add('hidden');
    showBanner(def.boss ? 'WAVE ' + (n + 1) : 'WAVE ' + (n + 1), def.name, !!def.boss);
    Sfx.wave();
    syncHud(true);
  }

  function updateWave(dt) {
    const w = wave; if (!w) return;
    w.t += dt;
    for (const g of w.groups) {
      if (g.spawned >= g.count) continue;
      let aliveOf = 0;
      for (const e of enemies) if (e.type === g.type) aliveOf++;
      if (w.t >= g.nextT && aliveOf < g.maxAlive) {
        spawnEnemy(g.type);
        g.spawned++;
        g.nextT = Math.max(g.nextT + g.interval, w.t + g.interval * 0.4);
      }
    }
    if (w.groups.every((g) => g.spawned >= g.count) && enemies.length === 0) {
      state = 'clear'; clearT = 0;
    }
  }

  function spawnEnemy(type) {
    const st = ENEMY_STATS[type];
    const L = squad[0];
    const viewR = Math.hypot(viewHalfW(), viewHalfH());
    let x = L.x, y = L.y;
    for (let tries = 0; tries < 30; tries++) {
      const a = rand(0, TAU); const dd = viewR + rand(40, 130) - (st.boss ? 40 : 0);
      x = clamp(L.x + Math.cos(a) * dd, WALL + st.r + 4, WORLD.w - WALL - st.r - 4);
      y = clamp(L.y + Math.sin(a) * dd, WALL + st.r + 4, WORLD.h - WALL - st.r - 4);
      if (Math.hypot(x - L.x, y - L.y) > 240 || tries > 14) break;
    }
    const e = {
      type, x, y, r: st.r, vis: st.vis, hp: st.hp, maxHp: st.hp,
      speed: st.speed * rand(0.92, 1.08), dmg: st.dmg,
      gold: randi(st.gold[0], st.gold[1]), xp: st.xp,
      boss: !!st.boss, facing: x < L.x ? 1 : -1, faceCd: 0, flips: 0, walkT: rand(0, 5),
      flash: 0, atkCd: 0.5, atkBase: st.atkCd, attackT: 0, kx: 0, ky: 0, stun: 0, dead: false,
    };
    if (st.boss) {
      e.slamCd = st.slamCd; e.slamR = st.slamR; e.slamDmg = st.slamDmg; e.slamWind = st.slamWind;
      e.slamTimer = 2.6; e.bossState = 'chase'; e.windT = 0; e.recT = 0; e.slamTarget = { x, y };
    }
    enemies.push(e);
    for (let i = 0; i < (st.boss ? 18 : 7); i++) {
      const aa = rand(0, TAU);
      parts.push({ x: x + rand(-10, 10), y: y - 8, vx: Math.cos(aa) * rand(30, st.boss ? 220 : 110), vy: Math.sin(aa) * rand(20, 80) - 40, life: 0.4, max: 0.4, size: rand(4, 9), color: st.boss ? '#ff8a2a' : '#4b3d6b', g: 80 });
    }
    if (st.boss) {
      showBanner('☠ BOSS', '불주먹 용암 골렘 등장!', true);
      shake = Math.min(1.4, shake + 0.6);
      Sfx.bossIn();
    }
    return e;
  }

  // ---------------------------------------------------------------- leader / followers
  function updateLeader(dt) {
    const u = squad[0];
    let dx = 0, dy = 0;
    const k = input.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) dy -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) dy += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) dx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) dx += 1;
    if (dx || dy) {
      const m = Math.hypot(dx, dy);
      dir.x = dx / m; dir.y = dy / m;
    } else if (input.touch.active) {
      const jx = input.touch.x - input.touch.ox, jy = input.touch.y - input.touch.oy;
      const m = Math.hypot(jx, jy);
      if (m > 9) { const mag = clamp(m / 62, 0, 1) ; dir.x = (jx / m) * mag; dir.y = (jy / m) * mag; }
      else { dir.x = 0; dir.y = 0; }
    } else if (input.pointer.active) {
      const wp = screenToWorld(input.pointer.x, input.pointer.y);
      const pdx = wp.x - u.x, pdy = wp.y - u.y;
      const m = Math.hypot(pdx, pdy);
      if (m > 16) { const mag = clamp(m / 90, 0.35, 1); dir.x = (pdx / m) * mag; dir.y = (pdy / m) * mag; }
      else { dir.x = 0; dir.y = 0; }
    } else { dir.x = 0; dir.y = 0; }

    const tvx = dir.x * LEADER_SPEED, tvy = dir.y * LEADER_SPEED;
    const acc = Math.min(1, dt * 13);
    u.vx = lerp(u.vx, tvx, acc); u.vy = lerp(u.vy, tvy, acc);
    // dust when running fast
    if (Math.hypot(u.vx, u.vy) > 150 && Math.random() < dt * 16) {
      parts.push({ x: u.x + rand(-8, 8), y: u.y - 2, vx: rand(-24, 24) - u.vx * 0.08, vy: rand(-30, -6), life: 0.32, max: 0.32, size: rand(3, 6), color: 'rgba(150,130,200,0.5)', g: 20, dust: true });
    }
    u.x = clamp(u.x + u.vx * dt, WALL + SQUAD_R, WORLD.w - WALL - SQUAD_R);
    u.y = clamp(u.y + u.vy * dt, WALL + SQUAD_R + 8, WORLD.h - WALL - SQUAD_R);
    u.moving = Math.hypot(u.vx, u.vy) > 18;
    tickFace(u, dt);
    moveFace(u, u.vx, FACE_MOVE_DEAD.leader);
    if (u.moving) u.walkT += dt;
    pushTrail(u.x, u.y);
  }

  function updateFollowers(dt) {
    for (let i = 1; i < squad.length; i++) {
      const u = squad[i];
      const target = pointAtDist(SPACING * i);
      const sway = Math.sin(time * 7 - i * 0.85) * 2.6;
      let dx = target.x - u.x, dy = target.y - u.y;
      const dd = Math.hypot(dx, dy) || 1;
      const px = -dy / dd, py = dx / dd;
      const tx = target.x + px * sway, ty = target.y + py * sway;
      const kfac = 1 - Math.exp(-dt * 26);
      const nx = u.x + (tx - u.x) * kfac, ny = u.y + (ty - u.y) * kfac;
      u.vx = (nx - u.x) / Math.max(dt, 1e-4); u.vy = (ny - u.y) / Math.max(dt, 1e-4);
      u.x = nx; u.y = ny;
      u.moving = Math.hypot(u.vx, u.vy) > 26;
      // 시선은 sway(사행)를 뺀 실제 경로 목표 방향으로만 바꾼다 — 제자리 사행 때 좌우 깜빡임 0
      tickFace(u, dt);
      moveFace(u, target.x - u.x, FACE_MOVE_DEAD.follower);
      if (u.moving) u.walkT += dt;
    }
  }

  // ---------------------------------------------------------------- combat
  function nearestEnemy(x, y, maxDist, exclude) {
    let best = null, bd = maxDist * maxDist;
    for (const e of enemies) {
      if (e.dead || e === exclude) continue;
      const dd = d2(x, y, e.x, e.y - e.vis * 0.35);
      if (dd < bd) { bd = dd; best = e; }
    }
    return best;
  }

  function updateSquadCombat(dt) {
    for (const u of squad) {
      u.cd -= dt;
      if (u.cd > 0) continue;
      const st = HERO_STATS[u.type];
      const si = u.star >= 2 ? 1 : 0;

      if (st.atk === 'slash' || st.atk === 'dagger') {
        const range = st.range[si];
        const t = nearestEnemy(u.x, u.y - 14, range + 18);
        if (!t) { u.cd = 0.05; continue; }
        const ang = Math.atan2((t.y - t.vis * 0.35) - (u.y - 14), t.x - u.x);
        u.cd = st.cd[si] * rand(0.92, 1.08);
        startAttackAnim(u, st.atk, ang);
        const cfg = ATK_CFG[st.atk];
        const arc = st.arc[si];
        const rng = range + (u.star >= 2 ? 12 : 0);
        const inArc = [];
        for (const e of enemies) {
          if (e.dead) continue;
          const ex = e.x - u.x, ey = (e.y - e.vis * 0.35) - (u.y - 14);
          const dd = Math.hypot(ex, ey);
          if (dd > rng + e.r) continue;
          let da = Math.abs(((Math.atan2(ey, ex) - ang + Math.PI * 3) % TAU) - Math.PI);
          if (da <= arc / 2) inArc.push(e);
        }
        if (st.atk === 'dagger') {
          inArc.sort((a, b) => d2(a.x, a.y, u.x, u.y) - d2(b.x, b.y, u.x, u.y));
        }
        const hits = st.atk === 'dagger' ? inArc.slice(0, 2) : inArc;
        const times = st.atk === 'dagger' ? 2 : 1;
        for (let k = 0; k < times; k++) {
          for (const e of hits) {
            if (e.dead) continue;
            const crit = Math.random() < (st.atk === 'dagger' ? 0.22 : 0.15);
            dealDamage(e, st.dmg[si] * (crit ? 1.6 : 1), crit, u.x, u.y - 10, st.atk === 'dagger' ? 0.12 : 0.2);
          }
        }
        if (st.atk === 'slash') {
          slashes.push({ kind: 'slash', x: u.x + Math.cos(ang) * 10, y: u.y - 18 + Math.sin(ang) * 8, ang, r: rng * 1.0, arc, t: 0, life: 0.26, delay: cfg.delay, color: u.star >= 2 ? '#ffd45a' : '#ff6a5a', star: u.star });
          shake = Math.min(1.2, shake + 0.06);
          Sfx.slash(u.star >= 2);
        } else {
          slashes.push({ kind: 'dagger', x: u.x, y: u.y - 16, ang, r: rng * 0.9, t: 0, life: 0.2, delay: cfg.delay, color: u.star >= 2 ? '#ffe08a' : '#fff0c8', star: u.star });
          if (Math.random() < 0.55) Sfx.dagger();
        }
      } else if (st.atk === 'fire') {
        const t = nearestEnemy(u.x, u.y - 14, st.range[si]);
        if (!t) { u.cd = 0.08; continue; }
        const targets = [t];
        if (u.star >= 2) { const t2 = nearestEnemy(u.x, u.y - 14, st.range[si], t); if (t2) targets.push(t2); }
        const ang0 = Math.atan2((t.y - t.vis * 0.35) - (u.y - 18), t.x - u.x);
        startAttackAnim(u, 'fire', ang0);
        const vis = st.vis * (u.star >= 2 ? 1.34 : 1);
        const cp = mageCastPoint(u, vis);
        for (const tg of targets) {
          const ang = Math.atan2((tg.y - tg.vis * 0.35) - cp.y, tg.x - cp.x);
          shots.push({
            x: cp.x + Math.cos(ang) * 8, y: cp.y + Math.sin(ang) * 8,
            vx: Math.cos(ang) * 250, vy: Math.sin(ang) * 250,
            target: tg, dmg: st.dmg[si], radius: st.radius[si], t: 0, life: 3.2, star: u.star, dead: false,
          });
          shotsFired++;
        }
        u.cd = st.cd[si] * rand(0.92, 1.08);
        // 손끝(지팡이 불꽃) 발사 플래시 + 마법진 링
        slashes.push({ kind: 'cast', x: cp.x, y: cp.y, ang: ang0, r: u.star >= 2 ? 46 : 38, t: 0, life: 0.3, color: u.star >= 2 ? '#ffd45a' : '#ff8a2a', star: u.star });
        for (let i = 0; i < 10; i++) {
          const a = ang0 + rand(-0.7, 0.7), sp = rand(90, 260);
          parts.push({ x: cp.x, y: cp.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: rand(0.16, 0.32), max: 0.32, size: rand(3, 7), color: Math.random() < 0.5 ? '#ffd45a' : '#ff7a2a', g: -40, spark: true });
        }
        Sfx.fire();
      } else if (st.atk === 'shock') {
        const near = nearestEnemy(u.x, u.y - 10, st.trigger);
        if (!near) { u.cd = 0.08; continue; }
        const R = st.range[si];
        u.cd = st.cd[si];
        const ang = Math.atan2((near.y - near.vis * 0.35) - (u.y - 18), near.x - u.x);
        startAttackAnim(u, 'shock', ang);
        slashes.push({ kind: 'ring', x: u.x, y: u.y - 10, r: R, t: 0, life: 0.44, delay: ATK_CFG.shock.delay, color: u.star >= 2 ? '#ffe08a' : '#ffd45a', star: u.star });
        for (const e of enemies) {
          if (e.dead) continue;
          const dd = Math.hypot(e.x - u.x, (e.y - e.vis * 0.35) - (u.y - 10));
          if (dd <= R + e.r) {
            const crit = Math.random() < 0.1;
            const a = Math.atan2(e.y - u.y, e.x - u.x);
            if (!e.boss) {
              const kb = st.knock[si] * (e.type === 'skeleton' ? 0.85 : 1);
              e.kx += Math.cos(a) * kb; e.ky += Math.sin(a) * kb;
            }
            dealDamage(e, st.dmg[si] * (crit ? 1.6 : 1), crit, u.x, u.y, 0.35);
          }
        }
        for (let i = 0; i < 16; i++) {
          const a = rand(0, TAU), sp = rand(80, 260);
          parts.push({ x: u.x + Math.cos(a) * 18, y: u.y - 8 + Math.sin(a) * 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 40, life: rand(0.25, 0.45), max: 0.45, size: rand(3, 7), color: Math.random() < 0.5 ? '#ffe08a' : '#ffd45a', g: 120, spark: true });
        }
        shake = Math.min(1.4, shake + 0.22);
        Sfx.shock();
      }
    }
  }

  function dealDamage(e, dmg, crit, fx, fy, stun) {
    if (e.dead) return;
    dmg = Math.max(1, Math.round(dmg));
    e.hp -= dmg; dmgDealt += dmg; hitsLanded++;
    e.flash = 0.11;
    if (stun) e.stun = Math.max(e.stun, stun);
    pops.push({
      x: e.x + rand(-8, 8), y: e.y - e.vis * 0.86 + rand(-6, 4), t: 0, life: crit ? 0.8 : 0.58,
      text: (crit ? '✦' : '') + dmg, color: crit ? '#ffe14d' : '#ffffff', size: crit ? 27 : 20, vy: -70, vx: rand(-16, 16),
    });
    const n = crit ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      parts.push({ x: e.x, y: e.y - e.vis * 0.4, vx: Math.cos(a) * rand(50, 190) + (e.x - fx) * 1.6, vy: Math.sin(a) * rand(40, 170) - 70, life: rand(0.18, 0.36), max: 0.36, size: rand(2, 5), color: crit ? '#ffe14d' : '#ffffff', g: 240, spark: true });
    }
    if (crit) Sfx.hit(true); else if (Math.random() < 0.6) Sfx.hit(false);
    if (e.hp <= 0) killEnemy(e);
  }

  function dropGem(x, y, kind, value) {
    const a = rand(0, TAU), sp = rand(40, 150);
    gems.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7, kind, value, magnet: false, dead: false, t: 0, seed: rand(0, 10), vx0: 0, vy0: 0 });
  }

  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true; kills++;
    const partsN = e.boss ? 6 : 1;
    for (let i = 0; i < partsN; i++) dropGem(e.x + rand(-20, 20) * (e.boss ? 1.6 : 1), e.y + rand(-14, 14), 'gold', Math.max(1, Math.round(e.gold / partsN)));
    dropGem(e.x + rand(-10, 10), e.y + rand(-8, 8), 'xp', e.xp);
    const n = e.boss ? 60 : 12;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(60, e.boss ? 520 : 240);
      parts.push({ x: e.x, y: e.y - e.vis * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: rand(0.3, e.boss ? 0.9 : 0.5), max: 0.9, size: rand(3, e.boss ? 10 : 7), color: Math.random() < 0.4 ? '#fff2b0' : (Math.random() < 0.5 ? '#ff8a2a' : '#ffffff'), g: 360, spark: true });
    }
    if (e.boss) {
      shake = Math.min(2, shake + 1.3);
      slashes.push({ kind: 'slam', x: e.x, y: e.y, r: 200, t: 0, life: 0.7 });
      slashes.push({ kind: 'boom', x: e.x, y: e.y - e.vis * 0.4, r: 170, t: 0, life: 0.5 });
      Sfx.boom(); Sfx.slam();
    }
  }

  function damageSquad(dmg, src) {
    if (state !== 'playing' || hurtInv > 0) return;
    hurtInv = 0.26;
    hp = Math.max(0, hp - dmg);
    hurtFlash = Math.min(1, hurtFlash + 0.55);
    shake = Math.min(1.5, shake + (src && src.boss ? 0.28 : 0.13));
    Sfx.hurt();
    const L = squad[0];
    pops.push({ x: L.x + rand(-10, 10), y: L.y - 78, t: 0, life: 0.62, text: '-' + dmg, color: '#ff5b6e', size: 22, vy: -72, vx: rand(-10, 10) });
    if (hp <= 0) defeat();
  }

  // ---------------------------------------------------------------- enemies update
  function updateEnemies(dt) {
    for (const e of enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.attackT = Math.max(0, e.attackT - dt);
      e.atkCd = Math.max(0, e.atkCd - dt);
      e.stun = Math.max(0, e.stun - dt);
      const damp = Math.pow(0.0015, dt);
      e.kx *= damp; e.ky *= damp;
      if (e.stun > 0) { e.x = clamp(e.x + e.kx * dt, WALL + e.r, WORLD.w - WALL - e.r); e.y = clamp(e.y + e.ky * dt, WALL + e.r, WORLD.h - WALL - e.r); continue; }

      let best = null, bd = Infinity;
      for (const u of squad) { const dd = d2(u.x, u.y, e.x, e.y); if (dd < bd) { bd = dd; best = u; } }
      const ang = Math.atan2(best.y - e.y, best.x - e.x);
      let mx = Math.cos(ang) * e.speed, my = Math.sin(ang) * e.speed;
      // separation
      for (const o of enemies) {
        if (o === e || o.dead) continue;
        const dx = e.x - o.x, dy = e.y - o.y;
        const dd = Math.hypot(dx, dy);
        const min = e.r + o.r;
        if (dd > 0.01 && dd < min) { const push = ((min - dd) / min) * 110; mx += (dx / dd) * push; my += (dy / dd) * push; }
      }
      if (e.boss && (e.bossState === 'windup' || e.bossState === 'recover')) { mx *= 0.0; my *= 0.0; }
      e.x = clamp(e.x + (mx + e.kx) * dt, WALL + e.r, WORLD.w - WALL - e.r);
      e.y = clamp(e.y + (my + e.ky) * dt, WALL + e.r, WORLD.h - WALL - e.r);
      if (e.faceCd > 0) e.faceCd = Math.max(0, e.faceCd - dt);
      if (e.attackT <= 0 && e.faceCd <= 0 && Math.abs(mx) > FACE_MOVE_DEAD.enemy) {
        const want = mx < 0 ? -1 : 1;
        if (want !== e.facing) { e.facing = want; e.flips = (e.flips || 0) + 1; e.faceCd = FACE_CD; }
      }
      e.walkT += dt;

      if (e.boss) { updateBoss(e, dt, best); continue; }

      const reach = e.r + SQUAD_R - 4;
      let touch = false;
      for (const u of squad) { if (d2(u.x, u.y - 6, e.x, e.y) < reach * reach) { touch = true; break; } }
      if (touch && e.atkCd <= 0) { e.atkCd = e.atkBase; e.attackT = 0.34; damageSquad(e.dmg, e); }
    }
    enemies = enemies.filter((e) => !e.dead);
  }

  function updateBoss(e, dt, target) {
    if (e.bossState === 'windup') {
      e.windT -= dt;
      if (e.windT <= 0) {
        e.bossState = 'recover'; e.recT = 0.55;
        const c = e.slamTarget;
        let hitMe = false;
        for (const u of squad) {
          const dx = u.x - c.x, dy = (u.y - 8 - c.y) / 0.78;
          if (Math.hypot(dx, dy) < e.slamR * 0.92) { hitMe = true; break; }
        }
        if (hitMe) damageSquad(e.slamDmg, e);
        slashes.push({ kind: 'slam', x: c.x, y: c.y, r: e.slamR, t: 0, life: 0.5 });
        for (let i = 0; i < 44; i++) {
          const a = rand(0, TAU), rr = rand(0.15, 1) * e.slamR;
          parts.push({ x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr * 0.78, vx: Math.cos(a) * rand(120, 430), vy: Math.sin(a) * rand(70, 280) - 150, life: rand(0.35, 0.85), max: 0.85, size: rand(3, 8), color: Math.random() < 0.5 ? '#ff8a2a' : '#ffd15a', g: 520, spark: true });
        }
        for (let i = 0; i < 14; i++) {
          const a = rand(0, TAU);
          parts.push({ x: c.x + Math.cos(a) * e.slamR * 0.45, y: c.y + Math.sin(a) * e.slamR * 0.35, vx: Math.cos(a) * rand(60, 240), vy: -rand(140, 330), life: rand(0.4, 0.7), max: 0.7, size: rand(5, 11), color: '#4a3a50', g: 720, rock: true });
        }
        decals.push({ x: c.x, y: c.y, r: e.slamR, t: 0, life: 7 });
        shake = Math.min(2, shake + 0.95);
        Sfx.slam();
      }
      return;
    }
    if (e.bossState === 'recover') {
      e.recT -= dt;
      if (e.recT <= 0) { e.bossState = 'chase'; e.slamTimer = e.slamCd; }
      return;
    }
    // chase
    e.slamTimer -= dt;
    const distL = Math.hypot(target.x - e.x, target.y - e.y);
    if (e.slamTimer <= 0 && distL < 360) {
      e.bossState = 'windup'; e.windT = e.slamWind;
      const L = squad[0];
      e.slamTarget = {
        x: clamp(L.x + L.vx * 0.28, WALL + 10, WORLD.w - WALL - 10),
        y: clamp(L.y + L.vy * 0.28, WALL + 10, WORLD.h - WALL - 10),
      };
      Sfx.slamWind();
      return;
    }
    const reach = e.r + SQUAD_R - 6;
    let touch = false;
    for (const u of squad) { if (d2(u.x, u.y - 6, e.x, e.y) < reach * reach) { touch = true; break; } }
    if (touch && e.atkCd <= 0) { e.atkCd = e.atkBase; e.attackT = 0.34; damageSquad(e.dmg, e); }
  }

  // ---------------------------------------------------------------- shots / gems
  function updateShots(dt) {
    for (const s of shots) {
      if (s.dead) continue;
      s.t += dt;
      let tg = s.target;
      if (!tg || tg.dead) { tg = nearestEnemy(s.x, s.y, 700); s.target = tg; }
      const sp = Math.hypot(s.vx, s.vy) || 1;
      const cur = Math.atan2(s.vy, s.vx);
      if (tg) {
        const want = Math.atan2((tg.y - tg.vis * 0.35) - s.y, tg.x - s.x);
        let da = ((want - cur + Math.PI * 3) % TAU) - Math.PI;
        const turn = Math.min(Math.abs(da), 8.5 * dt) * Math.sign(da);
        const na = cur + turn;
        s.vx = Math.cos(na) * sp; s.vy = Math.sin(na) * sp;
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.random() < dt * 55) {
        parts.push({ x: s.x + rand(-4, 4), y: s.y + rand(-4, 4), vx: rand(-18, 18), vy: rand(-30, 8), life: rand(0.2, 0.42), max: 0.42, size: rand(3, 7), color: Math.random() < 0.5 ? '#ff7a2a' : '#ffd45a', g: -50 });
      }
      let hit = false;
      for (const e of enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - s.x, (e.y - e.vis * 0.35) - s.y) < e.r + 8) { hit = true; break; }
      }
      if (hit || s.t > s.life || s.x < WALL || s.x > WORLD.w - WALL || s.y < WALL || s.y > WORLD.h - WALL) {
        explode(s.x, s.y, s.radius, s.dmg, s.star); s.dead = true;
      }
    }
    shots = shots.filter((s) => !s.dead);
  }

  function explode(x, y, R, dmg, star) {
    slashes.push({ kind: 'boom', x, y, r: R, t: 0, life: 0.34, color: star >= 2 ? '#ffd45a' : '#ff8a2a' });
    for (let i = 0; i < 18; i++) {
      const a = rand(0, TAU), sp = rand(60, 310);
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: rand(0.25, 0.52), max: 0.52, size: rand(3, 8), color: Math.random() < 0.4 ? '#fff2b0' : (Math.random() < 0.5 ? '#ff8a2a' : '#ff5a2a'), g: 140, spark: true });
    }
    Sfx.boom();
    shake = Math.min(1.4, shake + 0.16);
    for (const e of enemies) {
      if (e.dead) continue;
      const dd = Math.hypot(e.x - x, (e.y - e.vis * 0.35) - y);
      if (dd < R + e.r) {
        const crit = Math.random() < 0.15;
        dealDamage(e, dmg * (crit ? 1.6 : 1) * (dd < R * 0.6 ? 1.15 : 1), crit, x, y, 0.12);
      }
    }
  }

  function updateGems(dt) {
    if (!gems.length) return;
    const L = squad[0];
    for (const g of gems) {
      g.t += dt;
      const dx = L.x - g.x, dy = (L.y - 12) - g.y;
      const dd = Math.hypot(dx, dy) || 1;
      if (!g.magnet && (dd < 128 || state === 'clear' || state === 'victory')) g.magnet = true;
      if (g.magnet) {
        const pull = state === 'clear' ? 3200 : 2200;
        g.vx += (dx / dd) * pull * dt; g.vy += (dy / dd) * pull * dt;
        const sp = Math.hypot(g.vx, g.vy); const mx = state === 'clear' ? 1600 : 950;
        if (sp > mx) { g.vx *= mx / sp; g.vy *= mx / sp; }
        g.vx *= Math.pow(0.05, dt); g.vy *= Math.pow(0.05, dt);
        g.x += g.vx * dt; g.y += g.vy * dt;
        if (dd < 26) { collectGem(g); g.dead = true; }
      } else {
        g.x += g.vx * dt; g.y += g.vy * dt;
        const fr = Math.pow(0.0008, dt);
        g.vx *= fr; g.vy *= fr;
      }
    }
    gems = gems.filter((g) => !g.dead);
  }

  function collectGem(g) {
    gemsCollected++;
    const L = squad[0];
    if (g.kind === 'gold') {
      gold += g.value; goldCollected += g.value;
      coinCombo.n++; coinCombo.t = 0.45;
      Sfx.coin(coinCombo.n);
      el.goldBadge.classList.remove('bump'); void el.goldBadge.offsetWidth; el.goldBadge.classList.add('bump');
      parts.push({ x: g.x, y: g.y, vx: rand(-20, 20), vy: -60, life: 0.3, max: 0.3, size: 7, color: '#ffe14d', g: -20, spark: true });
    } else {
      xp += g.value;
      Sfx.coin(2);
      parts.push({ x: g.x, y: g.y, vx: rand(-20, 20), vy: -60, life: 0.3, max: 0.3, size: 7, color: '#4be3ff', g: -20, spark: true });
      while (xp >= xpNext) {
        xp -= xpNext; level++; xpNext = Math.round(xpNext * 1.35 + 4);
        hp = Math.min(maxHp, hp + 8);
        pops.push({ x: L.x, y: L.y - 86, t: 0, life: 1.0, text: 'LEVEL UP! Lv.' + level, color: '#7ff0ff', size: 24, vy: -46, vx: 0 });
        Sfx.levelup();
      }
    }
  }

  // ---------------------------------------------------------------- fx update
  function updateFx(dt) {
    for (const s of slashes) { if (s.delay > 0) { s.delay -= dt; continue; } s.t += dt; }
    slashes = slashes.filter((s) => s.t < s.life);
    for (const p of parts) {
      p.life -= dt;
      p.vy += (p.g || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    parts = parts.filter((p) => p.life > 0);
    for (const p of pops) {
      p.life -= dt; p.age = (p.age || 0) + dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy *= Math.pow(0.08, dt); p.vx *= Math.pow(0.08, dt);
    }
    pops = pops.filter((p) => p.life > 0);
    for (const dc of decals) dc.t += dt;
    decals = decals.filter((dc) => dc.t < dc.life);
    for (const u of squad) if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt);
  }

  // ---------------------------------------------------------------- 2★ merge
  function checkMerges() {
    let did = false;
    for (const type of HERO_ORDER) {
      for (;;) {
        const ones = squad.filter((u) => u.type === type && u.star === 1);
        if (ones.length < 3) break;
        const keep = (squad[0].type === type && squad[0].star === 1) ? squad[0] : ones[0];
        const rm = [];
        for (const u of ones) if (u !== keep && rm.length < 2) rm.push(u);
        for (const u of rm) { const i = squad.indexOf(u); if (i >= 0) squad.splice(i, 1); }
        keep.star = 2; keep.cd = 0.15; merges++; did = true;
        slashes.push({ kind: 'merge', x: keep.x, y: keep.y - 24, r: 96, t: 0, life: 0.75 });
        for (let k = 0; k < 30; k++) {
          const a = rand(0, TAU);
          parts.push({ x: keep.x, y: keep.y - 30, vx: Math.cos(a) * rand(70, 280), vy: Math.sin(a) * rand(60, 220) - 130, life: rand(0.4, 0.85), max: 0.85, size: rand(3, 8), color: Math.random() < 0.5 ? '#ffe14d' : '#fff6c0', g: 260, spark: true });
        }
        pops.push({ x: keep.x, y: keep.y - 84, t: 0, life: 1.3, text: '★★ 2성 승급!', color: '#ffe14d', size: 28, vy: -42, vx: 0 });
        shake = Math.min(1.4, shake + 0.25);
        Sfx.merge();
      }
    }
    if (did) syncSquadStrip();
    return did;
  }

  // ---------------------------------------------------------------- shop
  function rollOffers() {
    const available = HERO_ORDER.filter((t) => !squad.some((u) => u.type === t && u.star >= 2));
    const pool = available.length ? available : HERO_ORDER.slice();
    const weights = pool.map((t) => HERO[t].weight);
    const out = [];
    const typeCount = {};
    // 보유 중인 1★ 용병이 있으면 그 중 한 종류를 상점에 확정 등장시켜 합성을 돕는다
    const counts = {};
    for (const u of squad) if (u.star === 1) counts[u.type] = (counts[u.type] || 0) + 1;
    const owned = HERO_ORDER.filter((t) => pool.includes(t) && counts[t] > 0).sort((a, b) => counts[b] - counts[a]);
    if (owned.length) {
      const t = owned[0];
      // 2명 보유(합성까지 한 명 남음)면 그 종류를 2칸 확정 등장!
      const slots = counts[t] >= 2 ? 2 : 1;
      for (let i = 0; i < slots; i++) { out.push({ type: t, price: HERO[t].price, sold: false }); typeCount[t] = (typeCount[t] || 0) + 1; }
    }
    while (out.length < 4) {
      let sum = 0;
      for (let j = 0; j < pool.length; j++) sum += (typeCount[pool[j]] >= 2) ? 0.001 : weights[j];
      let r = Math.random() * sum;
      let pick = pool[0];
      for (let j = 0; j < pool.length; j++) { const w = (typeCount[pool[j]] >= 2) ? 0.001 : weights[j]; r -= w; if (r <= 0) { pick = pool[j]; break; } }
      if ((typeCount[pick] || 0) >= 2) continue;
      out.push({ type: pick, price: HERO[pick].price, sold: false });
      typeCount[pick] = (typeCount[pick] || 0) + 1;
    }
    return out;
  }

  function openShop() {
    state = 'shop';
    const bonus = 18;
    gold += bonus; goldCollected += bonus;
    hp = Math.min(maxHp, hp + 18);
    offers = rollOffers();
    renderShop(bonus);
    el.shopScreen.classList.remove('hidden');
    el.shopScreen.scrollTop = 0;
    Sfx.wave();
    syncHud(true);
  }

  function renderShop(bonus) {
    el.shopSub.textContent = `웨이브 ${waveIdx + 1} 클리어 보너스 +${bonus || 18}🪙 · 체력 +18 회복`;
    el.shopGold.textContent = gold;
    el.shopOffers.innerHTML = offers.map((o, i) => {
      const h = HERO[o.type]; const def = SPR[o.type];
      const imgH = Math.round(84 * def.h / def.content);
      const afford = gold >= o.price && squad.length < MAX_SQUAD;
      const dis = o.sold || !afford;
      return `<div class="offer ${o.sold ? 'sold' : ''}" style="--c:${h.color}">
        <div class="offer-art"><img src="${def.frames.idle}" alt="${h.name}" style="height:${imgH}px"></div>
        <div class="offer-name">${h.name}</div>
        <div class="offer-skill">${h.skill}</div>
        <div class="offer-desc">${h.desc}</div>
        <button class="buy-btn" data-idx="${i}" ${dis ? 'disabled' : ''}>${o.sold ? '영입 완료' : (squad.length >= MAX_SQUAD ? '분대 가득참' : '영입 · ' + o.price + '🪙')}</button>
      </div>`;
    }).join('');
    el.rerollBtn.disabled = gold < 8 || state !== 'shop';
    el.nextWaveBtn.textContent = `웨이브 ${waveIdx + 2} 시작 ▶`;
    // squad line
    let html = `<span class="lbl">현재 분대 ${squad.length}/${MAX_SQUAD}</span>`;
    for (const u of squad) {
      html += `<span class="chip ${u.star >= 2 ? 'star2' : ''}"><img src="${SPR[u.type].frames.idle}" alt="">${HERO[u.type].name}${u.star >= 2 ? ' <span class="st">★★</span>' : ''}</span>`;
    }
    const counts = {};
    for (const t of HERO_ORDER) { const n = squad.filter((u) => u.type === t && u.star === 1).length; if (n) counts[t] = n; }
    const near = Object.keys(counts).filter((t) => counts[t] === 2);
    if (near.length) html += `<span class="squad-count">💡 ${near.map((t) => HERO[t].name).join(', ')} 한 명 더 → ★★!</span>`;
    el.shopSquad.innerHTML = html;
  }

  function buyOffer(i) {
    if (state !== 'shop') return;
    const o = offers[i];
    if (!o || o.sold || gold < o.price || squad.length >= MAX_SQUAD) { Sfx.ui(); return; }
    gold -= o.price; o.sold = true;
    const u = makeUnit(o.type, 1);
    const p = pointAtDist(SPACING * squad.length);
    u.x = p.x; u.y = p.y; u.facing = squad[squad.length - 1].facing;
    squad.push(u);
    for (let k = 0; k < 12; k++) { const a = rand(0, TAU); parts.push({ x: u.x, y: u.y - 24, vx: Math.cos(a) * rand(40, 160), vy: Math.sin(a) * rand(40, 120) - 60, life: 0.4, max: 0.4, size: rand(3, 6), color: '#ffe9a8', g: 160, spark: true }); }
    Sfx.buy();
    checkMerges();
    renderShop();
    syncSquadStrip();
    syncHud(true);
  }

  function reroll() {
    if (state !== 'shop' || gold < 8) return;
    gold -= 8; offers = rollOffers();
    Sfx.ui(); renderShop(); syncHud(true);
  }

  function onWaveCleared() {
    if (state !== 'clear') return;
    if (waveIdx >= WAVES.length - 1) { victory(); return; }
    openShop();
  }

  // ---------------------------------------------------------------- end states
  function victory() {
    state = 'victory';
    Sfx.win();
    el.endTitle.textContent = '🏆 던전 정복!';
    el.endTitle.className = 'end-title win';
    el.endSub.textContent = '불주먹 용암 골렘을 쓰러뜨렸다!';
    fillEndStats();
    el.endScreen.classList.remove('hidden');
  }
  function defeat() {
    state = 'defeat';
    hp = 0;
    Sfx.lose();
    el.endTitle.textContent = '💀 분대 전멸...';
    el.endTitle.className = 'end-title lose';
    el.endSub.textContent = `웨이브 ${waveIdx + 1}에서 쓰러졌다. 다시 도전해 보자!`;
    fillEndStats();
    el.endScreen.classList.remove('hidden');
  }
  function fillEndStats() {
    const rows = [
      ['⏱️ 플레이 시간', Math.round(runT) + '초'],
      ['👾 처치한 적', kills + '마리'],
      ['🪙 모은 골드', goldCollected + '🪙'],
      ['💎 흡수한 보석', gemsCollected + '개'],
      ['★★ 2성 승급', merges + '회'],
      ['⚔️ 총 피해량', Math.round(dmgDealt).toLocaleString()],
    ];
    el.endStats.innerHTML = rows.map(([a, b]) => `<div class="st"><span>${a}</span><b>${b}</b></div>`).join('');
  }

  // ---------------------------------------------------------------- HUD sync
  const hudCache = {};
  function setTxt(key, node, v) { if (hudCache[key] !== v) { hudCache[key] = v; node.textContent = v; } }
  function syncHud(force) {
    const hpPct = Math.round(clamp(hp / maxHp, 0, 1) * 100);
    if (force || hudCache.hp !== hpPct) { hudCache.hp = hpPct; el.hpFill.style.width = hpPct + '%'; }
    setTxt('hpT', el.hpTxt, String(Math.ceil(hp)));
    const xpPct = Math.round(clamp(xp / xpNext, 0, 1) * 100);
    if (force || hudCache.xp !== xpPct) { hudCache.xp = xpPct; el.xpFill.style.width = xpPct + '%'; }
    setTxt('lv', el.lvTxt, 'Lv.' + level);
    setTxt('gold', el.goldTxt, String(gold));
    const def = WAVES[Math.min(waveIdx, WAVES.length - 1)];
    setTxt('wb', el.waveBadge, `WAVE ${Math.min(waveIdx + 1, WAVES.length)} / ${WAVES.length}`);
    setTxt('wn', el.waveName, def.name);
    // boss bar
    const boss = enemies.find((e) => e.boss && !e.dead);
    if (boss) {
      el.bossBar.classList.remove('hidden');
      const pct = clamp(boss.hp / boss.maxHp, 0, 1) * 100;
      if (force || hudCache.boss !== pct) { hudCache.boss = pct; el.bossFill.style.width = pct.toFixed(1) + '%'; }
    } else if (!el.bossBar.classList.contains('hidden')) {
      el.bossBar.classList.add('hidden'); hudCache.boss = null;
    }
    if (state === 'shop') { if (hudCache.sg !== gold) { hudCache.sg = gold; el.shopGold.textContent = gold; } }
  }

  function syncSquadStrip() {
    let html = `<span class="squad-count">🐍 ${squad.length}/${MAX_SQUAD}</span>`;
    for (const u of squad) {
      html += `<span class="chip ${u.star >= 2 ? 'star2' : ''}"><img src="${SPR[u.type].frames.idle}" alt="">${HERO[u.type].name}${u.star >= 2 ? ' <span class="st">★★</span>' : ''}</span>`;
    }
    el.squadStrip.innerHTML = html;
  }

  let bannerTimer = null;
  function showBanner(title, sub, danger) {
    el.bannerTitle.textContent = title;
    el.bannerTitle.classList.toggle('danger', !!danger);
    el.bannerSub.textContent = sub || '';
    el.banner.classList.add('hidden');
    void el.banner.offsetWidth;
    el.banner.classList.remove('hidden');
    el.banner.classList.remove('show');
    void el.banner.offsetWidth;
    el.banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.banner.classList.add('hidden'), 2100);
  }

  // ---------------------------------------------------------------- input
  function setPointer(e) { input.pointer.x = e.clientX; input.pointer.y = e.clientY; }
  cv.addEventListener('pointerdown', (e) => {
    Sfx.ensure();
    if (e.pointerType === 'mouse') {
      input.pointer.active = true; setPointer(e);
    } else {
      input.touch.active = true; input.touch.id = e.pointerId;
      input.touch.ox = e.clientX; input.touch.oy = e.clientY;
      input.touch.x = e.clientX; input.touch.y = e.clientY;
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    }
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      input.pointer.active = true; setPointer(e);
    } else if (input.touch.active && e.pointerId === input.touch.id) {
      input.touch.x = e.clientX; input.touch.y = e.clientY;
    }
  });
  const endTouch = (e) => {
    if (e.pointerType !== 'mouse' && input.touch.active && e.pointerId === input.touch.id) {
      input.touch.active = false; input.touch.id = null;
    }
  };
  cv.addEventListener('pointerup', endTouch);
  cv.addEventListener('pointercancel', endTouch);
  window.addEventListener('keydown', (e) => {
    input.keys.add(e.code);
    if (e.code === 'KeyM') { toggleMute(); }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.keys.clear());

  function toggleMute() {
    const m = Sfx.toggleMute();
    el.muteBtn.textContent = m ? '🔇' : '🔊';
    el.muteBtn.classList.toggle('off', m);
  }
  el.muteBtn.addEventListener('click', () => { Sfx.ensure(); toggleMute(); });
  el.muteBtn.addEventListener('pointerdown', (e) => e.stopPropagation());

  el.startBtn.addEventListener('click', () => {
    Sfx.ensure();
    el.titleScreen.classList.add('hidden');
    resetRun();
    startWave(0);
  });
  el.shopOffers.addEventListener('click', (e) => {
    const b = e.target.closest('.buy-btn');
    if (!b || b.disabled) return;
    Sfx.ensure();
    buyOffer(parseInt(b.dataset.idx, 10));
  });
  el.rerollBtn.addEventListener('click', () => { Sfx.ensure(); reroll(); });
  el.nextWaveBtn.addEventListener('click', () => {
    Sfx.ensure();
    if (state !== 'shop') return;
    startWave(waveIdx + 1);
  });
  el.retryBtn.addEventListener('click', () => {
    Sfx.ensure();
    resetRun();
    startWave(0);
  });

  // ---------------------------------------------------------------- drawing: world
  function drawWorld() {
    const hw = viewHalfW() + 60, hh = viewHalfH() + 60;
    const vx0 = cam.x - hw, vx1 = cam.x + hw, vy0 = cam.y - hh, vy1 = cam.y + hh;
    ctx.fillStyle = '#090612';
    ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);

    const tx0 = Math.max(0, Math.floor(vx0 / TILE)), tx1 = Math.min(Math.ceil(WORLD.w / TILE), Math.ceil(vx1 / TILE));
    const ty0 = Math.max(0, Math.floor(vy0 / TILE)), ty1 = Math.min(Math.ceil(WORLD.h / TILE), Math.ceil(vy1 / TILE));
    for (let ty = ty0; ty < ty1; ty++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const h = hash2(tx, ty);
        const x = tx * TILE, y = ty * TILE;
        ctx.fillStyle = ((tx + ty) & 1) ? '#221b32' : '#1e182b';
        ctx.fillRect(x, y, TILE + 1, TILE + 1);
        if (h < 0.5) { ctx.fillStyle = 'rgba(255,255,255,0.022)'; ctx.fillRect(x + 6, y + 6, TILE - 12, 3); ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x + 6, y + TILE - 10, TILE - 12, 4); }
        if (h > 0.82) {
          ctx.strokeStyle = 'rgba(9,6,18,0.6)'; ctx.lineWidth = 3.5; ctx.beginPath();
          const cx = x + TILE * (0.2 + ((h * 7) % 1) * 0.6), cy = y + TILE * (0.22 + ((h * 13) % 1) * 0.55);
          ctx.moveTo(cx, cy); ctx.lineTo(cx + 26 * (h - 0.5) * 2.2, cy + 16 * (((h * 3) % 1) - 0.3)); ctx.lineTo(cx + 40 * (h - 0.5), cy + 34); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 1.5; ctx.stroke();
        } else if (h < 0.09) {
          ctx.fillStyle = 'rgba(84,150,96,0.13)'; ctx.beginPath(); ctx.ellipse(x + TILE * 0.32, y + TILE * 0.68, 28, 12, h * 5, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(84,150,96,0.09)'; ctx.beginPath(); ctx.ellipse(x + TILE * 0.72, y + TILE * 0.3, 16, 8, h * 9, 0, TAU); ctx.fill();
        } else if (h > 0.62 && h < 0.66) {
          ctx.fillStyle = 'rgba(120,96,170,0.2)'; ctx.beginPath(); ctx.arc(x + TILE * 0.68, y + TILE * 0.62, 5, 0, TAU); ctx.fill();
        }
      }
    }
    ctx.strokeStyle = 'rgba(8,5,16,0.5)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let tx = tx0; tx <= tx1; tx++) { const x = tx * TILE; if (x < 0 || x > WORLD.w) continue; ctx.moveTo(x, Math.max(0, vy0)); ctx.lineTo(x, Math.min(WORLD.h, vy1)); }
    for (let ty = ty0; ty <= ty1; ty++) { const y = ty * TILE; if (y < 0 || y > WORLD.h) continue; ctx.moveTo(Math.max(0, vx0), y); ctx.lineTo(Math.min(WORLD.w, vx1), y); }
    ctx.stroke();

    // arena walls
    ctx.fillStyle = '#2b2244';
    ctx.fillRect(0, 0, WORLD.w, WALL); ctx.fillRect(0, WORLD.h - WALL, WORLD.w, WALL);
    ctx.fillRect(0, 0, WALL, WORLD.h); ctx.fillRect(WORLD.w - WALL, 0, WALL, WORLD.h);
    ctx.fillStyle = '#44376b';
    ctx.fillRect(0, 0, WORLD.w, 5); ctx.fillRect(0, 0, 5, WORLD.h);
    ctx.fillStyle = '#191330';
    ctx.fillRect(0, WALL - 6, WORLD.w, 6); ctx.fillRect(0, WORLD.h - WALL, WORLD.w, 6);
    ctx.fillRect(WALL - 6, 0, 6, WORLD.h); ctx.fillRect(WORLD.w - WALL, 0, 6, WORLD.h);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = 72; x < WORLD.w; x += 72) { ctx.moveTo(x, 0); ctx.lineTo(x, WALL - 6); ctx.moveTo(x, WORLD.h - WALL + 6); ctx.lineTo(x, WORLD.h); }
    for (let y = 72; y < WORLD.h; y += 72) { ctx.moveTo(0, y); ctx.lineTo(WALL - 6, y); ctx.moveTo(WORLD.w - WALL + 6, y); ctx.lineTo(WORLD.w, y); }
    ctx.stroke();
    const torches = [
      [WORLD.w * 0.22, WALL - 10], [WORLD.w * 0.5, WALL - 10], [WORLD.w * 0.78, WALL - 10],
      [WORLD.w * 0.22, WORLD.h - WALL + 10], [WORLD.w * 0.5, WORLD.h - WALL + 10], [WORLD.w * 0.78, WORLD.h - WALL + 10],
      [WALL - 10, WORLD.h * 0.32], [WALL - 10, WORLD.h * 0.68], [WORLD.w - WALL + 10, WORLD.h * 0.32], [WORLD.w - WALL + 10, WORLD.h * 0.68],
    ];
    for (const [tx, ty] of torches) drawTorch(tx, ty);
  }

  function drawTorch(x, y) {
    if (x < cam.x - viewHalfW() - 100 || x > cam.x + viewHalfW() + 100 || y < cam.y - viewHalfH() - 100 || y > cam.y + viewHalfH() + 100) return;
    const fl = 0.82 + 0.18 * Math.sin(time * 13 + x * 0.7) * Math.sin(time * 7.3 + y * 0.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, 140 * fl);
    g.addColorStop(0, 'rgba(255,170,70,0.5)'); g.addColorStop(0.4, 'rgba(255,110,40,0.16)'); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 140 * fl, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#2c2338'; ctx.fillRect(x - 5, y - 4, 10, 16);
    ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.ellipse(x, y - 10, 7, 12 + 2 * Math.sin(time * 11 + x), 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd45a'; ctx.beginPath(); ctx.ellipse(x, y - 8, 3.6, 7, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawShadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(x, y - 2, rx, ry, 0, 0, TAU); ctx.fill();
  }

  function drawAura(x, y, vis) {
    const pulse = 0.75 + 0.25 * Math.sin(time * 4 + x * 0.05);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y - 6, 0, x, y - 6, vis * 0.95);
    g.addColorStop(0, `rgba(255,214,90,${0.42 * pulse})`); g.addColorStop(0.55, `rgba(255,170,40,${0.2 * pulse})`); g.addColorStop(1, 'rgba(255,150,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y - 6, vis * 0.95, vis * 0.6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,225,110,${0.75 * pulse})`; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(x, y - 3, vis * 0.44, vis * 0.16, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    // orbiting sparkles
    for (let i = 0; i < 3; i++) {
      const a = time * 2.2 + i * (TAU / 3);
      const sx = x + Math.cos(a) * vis * 0.5, sy = y - 12 + Math.sin(a) * vis * 0.2 - Math.sin(time * 3 + i) * 4;
      ctx.fillStyle = 'rgba(255,238,150,0.9)';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 2, sy - 2); ctx.lineTo(sx + 6, sy); ctx.lineTo(sx + 2, sy + 2);
      ctx.lineTo(sx, sy + 6); ctx.lineTo(sx - 2, sy + 2); ctx.lineTo(sx - 6, sy); ctx.lineTo(sx - 2, sy - 2);
      ctx.closePath(); ctx.fill();
    }
  }

  // o: { dx, dy, rot, sx, sy, alpha } — dx/dy는 월드 px, rot>0은 바라보는 방향으로 기울기
  function drawSpriteT(charKey, pose, x, y, visH, facing, o) {
    const def = SPR[charKey]; if (!def) return;
    const src = def.frames[pose] || def.frames.idle;
    const img = IMG[src]; if (!img) return;
    const sc = visH / def.content;
    ctx.save();
    if (o && o.alpha != null) ctx.globalAlpha = clamp(o.alpha, 0, 1);
    ctx.translate(x + (o && o.dx || 0), y + (o && o.dy || 0));
    if (facing < 0) ctx.scale(-1, 1);
    if (o && o.rot) ctx.rotate(o.rot);
    if (o && (o.sx || o.sy)) ctx.scale(o.sx || 1, o.sy || 1);
    ctx.drawImage(img, -def.ax * sc, -def.ay * sc, def.w * sc, def.h * sc);
    ctx.restore();
  }
  function drawSprite(charKey, pose, x, y, visH, facing, alpha) {
    drawSpriteT(charKey, pose, x, y, visH, facing, alpha != null ? { alpha } : null);
  }
  function drawWhite(charKey, pose, x, y, visH, facing, alpha, o) {
    const def = SPR[charKey]; if (!def) return;
    const src = def.frames[pose] || def.frames.idle;
    const c = WHITE[src]; if (!c) return;
    const sc = visH / def.content;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(x + (o && o.dx || 0), y + (o && o.dy || 0));
    if (facing < 0) ctx.scale(-1, 1);
    if (o && o.rot) ctx.rotate(o.rot);
    if (o && (o.sx || o.sy)) ctx.scale(o.sx || 1, o.sy || 1);
    ctx.drawImage(c, -def.ax * sc, -def.ay * sc, def.w * sc, def.h * sc);
    ctx.restore();
  }

  // 걷기(좌/우 발) 프레임 — 둘 다 오른쪽을 보는 스프라이트라 이름만 발 구분용
  function moveFrame(u) {
    if (u.moving) return (Math.floor(u.walkT * 9 + u.id) % 2) ? 'walk_right' : 'walk_left';
    return 'idle';
  }

  // 공격 3단 모션: ① 선딜 준비 수축 ② 폭발적 돌진/반동(스쿼시-스트레치) ③ 탄성 있게 제자리 복귀
  // dx,dy=월드 px 이동 · rot=바라보는 방향으로 기울기 · sx,sy=스쿼시-스트레치 배율
  function atkMotion(u) {
    if (!(u.atkAnim > 0) || !(u.atkDur > 0)) return null;
    const p = clamp(1 - u.atkAnim / u.atkDur, 0, 1);
    const kind = u.atkKind || 'slash';
    const facing = u.facing || 1;
    const cfg = ATK_CFG[kind] || ATK_CFG.slash;
    if (kind === 'fire') {
      // 법사: 지탱이를 치켜드는 선딜 → 발사 반동(뒤로 튕김+수축) → 스프링 복귀
      if (p < cfg.W) {
        const w = easeOut(p / cfg.W);
        return { pose: w < 0.4 ? moveFrame(u) : 'attack', dx: -facing * 4 * w, dy: -7 * w, rot: cfg.back * w, sx: 1 - cfg.squash * 0.5 * w, sy: 1 + cfg.stretch * w };
      }
      if (p < cfg.W + cfg.S) {
        const k = easeOut((p - cfg.W) / cfg.S);
        return { pose: 'attack', dx: -facing * 11 * k, dy: 1.5 * k, rot: -cfg.tilt * k, sx: 1 + cfg.squash * 1.1 * k, sy: 1 - cfg.stretch * 1.4 * k };
      }
      const r = (p - cfg.W - cfg.S) / Math.max(1e-6, 1 - cfg.W - cfg.S);
      const e = Math.exp(-4.4 * r) * Math.cos(r * Math.PI * 2.4);
      return { pose: 'attack', dx: -facing * 11 * e, dy: 1.5 * e, rot: -cfg.tilt * e, sx: 1 + cfg.squash * 1.1 * e, sy: 1 - cfg.stretch * 1.4 * e };
    }
    // 근접: 선딜에 웅크렸다가(first frame 유지) → 공격 프레임으로 바꾸며 앞으로 찌르고 → 탄성 복귀
    const mf = moveFrame(u);
    if (p < cfg.W) {
      const w0 = p / cfg.W; const w = w0 * w0;
      return { pose: mf, dx: -facing * cfg.lunge * 0.28 * w, dy: 2.5 * w, rot: cfg.back * w, sx: 1 + cfg.squash * w, sy: 1 - cfg.stretch * w };
    }
    if (p < cfg.W + cfg.S) {
      const k = easeOut((p - cfg.W) / cfg.S);
      return { pose: 'attack', dx: facing * cfg.lunge * k, dy: -2 * k, rot: cfg.tilt * k, sx: 1 - cfg.squash * 0.9 * k, sy: 1 + cfg.stretch * k };
    }
    const r = (p - cfg.W - cfg.S) / Math.max(1e-6, 1 - cfg.W - cfg.S);
    const e = Math.exp(-4.4 * r) * Math.cos(r * Math.PI * 2.4);
    return { pose: 'attack', dx: facing * cfg.lunge * e, dy: -2 * e, rot: cfg.tilt * e, sx: 1 - cfg.squash * 0.9 * e, sy: 1 + cfg.stretch * e };
  }

  function unitFrame(u) {
    const m = atkMotion(u);
    return m ? m.pose : moveFrame(u);
  }

  // 법사 발사 직전 지팡이 불꽃 위 마법진 발광 (회전 룬링 + 후광)
  function drawCastGlow(u, vis, m, baseY, pose) {
    if (pose !== 'attack') return;
    const cfg = ATK_CFG.fire;
    const p = clamp(1 - u.atkAnim / u.atkDur, 0, 1);
    const glow = p < cfg.W ? easeOut(p / cfg.W) : clamp(1 - (p - cfg.W) / 0.38, 0, 1);
    if (glow <= 0.02) return;
    const cp = mageCastPoint(u, vis, m, baseY);
    const col = u.star >= 2 ? '255,212,90' : '255,150,60';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(cp.x, cp.y);
    const R = u.star >= 2 ? 54 : 46;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, `rgba(255,248,210,${0.95 * glow})`);
    g.addColorStop(0.4, `rgba(${col},${0.62 * glow})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    ctx.rotate(time * 4.5);
    ctx.strokeStyle = `rgba(${col},${0.9 * glow})`; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(0, 0, 24 + 5 * glow, 0, TAU); ctx.stroke();
    ctx.strokeStyle = `rgba(255,246,205,${0.85 * glow})`; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 17, Math.sin(a) * 17); ctx.lineTo(Math.cos(a) * (23 + 5 * glow), Math.sin(a) * (23 + 5 * glow)); ctx.stroke();
    }
    ctx.rotate(-time * 9.5);
    ctx.strokeStyle = `rgba(${col},${0.75 * glow})`; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; const px = Math.cos(a) * 11, py = Math.sin(a) * 11; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.closePath(); ctx.stroke();
    ctx.restore();
  }

  function drawLeaderMarker(x, y, vis) {
    const bob = Math.sin(time * 5) * 4;
    const my = y - vis * 1.16 - 12 + bob;
    ctx.save();
    ctx.fillStyle = '#ffe14d'; ctx.strokeStyle = '#241200'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - 13, my - 14); ctx.lineTo(x + 13, my - 14); ctx.lineTo(x, my + 4); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.restore();
  }

  function drawUnit(u, isLeader) {
    const st = HERO_STATS[u.type];
    const vis = st.vis * (u.star >= 2 ? 1.34 : 1);
    const bob = u.moving ? Math.abs(Math.sin(u.walkT * 11)) * 3 : Math.sin(time * 2.6 + u.id) * 1.1;
    const m = atkMotion(u);
    const pose = m ? m.pose : moveFrame(u);
    const baseY = u.y - bob * 0.5;
    if (u.star >= 2) drawAura(u.x, u.y, vis);
    drawShadow(u.x + (m ? (m.dx || 0) * 0.5 : 0), u.y, vis * 0.46, vis * 0.15);
    drawSpriteT(u.type, pose, u.x, baseY, vis, u.facing, m);
    if (u.type === 'mage' && u.atkKind === 'fire' && u.atkAnim > 0) drawCastGlow(u, vis, m, baseY, pose);
    if (u.star >= 2) {
      ctx.save();
      ctx.font = '900 15px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,20,0,0.95)'; ctx.fillStyle = '#ffe14d';
      const ty = u.y - vis * 1.0 - 6 - bob * 0.5;
      ctx.strokeText('★★', u.x, ty); ctx.fillText('★★', u.x, ty);
      ctx.restore();
    }
    if (isLeader) drawLeaderMarker(u.x, u.y, vis);
  }

  // 적 공격 모션: 근접 적은 예비동작 → 앞으로 찌르고 복귀, 보스는 선딜 진동 → 내리꽂기 반동
  function enemyAtkMotion(e) {
    const f = e.facing || 1;
    if (e.attackT > 0) {
      const p = clamp(1 - e.attackT / 0.34, 0, 1);
      if (p < 0.3) { const w0 = p / 0.3; const w = w0 * w0; return { dx: -f * 4 * w, dy: 1.5 * w, rot: -0.10 * w, sx: 1 + 0.04 * w, sy: 1 - 0.05 * w }; }
      const r = (p - 0.3) / 0.7;
      const e1 = Math.exp(-4.2 * r) * Math.cos(r * Math.PI * 2.2);
      return { dx: f * 10 * e1, dy: -1.5 * e1, rot: 0.14 * e1, sx: 1 - 0.04 * e1, sy: 1 + 0.06 * e1 };
    }
    if (e.boss && e.bossState === 'windup') {
      const w = clamp(1 - e.windT / e.slamWind, 0, 0.42) / 0.42;
      return { dx: Math.sin(time * 46) * 1.8 * w, dy: -2 * w, rot: -0.08 * w, sx: 1 + 0.03 * w, sy: 1 + 0.02 * w };
    }
    if (e.boss && e.bossState === 'recover') {
      const k = clamp(1 - e.recT / 0.55, 0, 1);
      const e1 = Math.exp(-4.2 * k) * Math.cos(k * Math.PI * 2.2);
      return { dx: 0, dy: 3 * e1, rot: 0.10 * e1, sx: 1 - 0.05 * e1, sy: 1 + 0.06 * e1 };
    }
    return null;
  }

  function drawEnemy(e) {
    const vis = e.vis;
    const bob = e.boss ? 0 : Math.abs(Math.sin(e.walkT * 9)) * 2.4;
    const m = enemyAtkMotion(e);
    let pose = (e.attackT > 0 || (e.boss && (e.bossState === 'windup' || e.bossState === 'recover'))) ? 'attack' : 'idle';
    drawShadow(e.x, e.y, vis * (e.boss ? 0.5 : 0.46), vis * (e.boss ? 0.17 : 0.15));
    drawSpriteT(e.type, pose, e.x, e.y - bob * 0.5, vis, e.facing || 1, m);
    if (e.flash > 0) drawWhite(e.type, pose, e.x, e.y - bob * 0.5, vis, e.facing || 1, (e.flash / 0.11) * 0.85, m);
    if (!e.boss && e.hp < e.maxHp) {
      const w = vis * 0.72, h = 5;
      const bx = e.x - w / 2, by = e.y - vis * 1.02 - 10 - bob * 0.5;
      ctx.fillStyle = 'rgba(10,6,20,0.85)'; ctx.fillRect(bx - 1.5, by - 1.5, w + 3, h + 3);
      ctx.fillStyle = '#ff5a66'; ctx.fillRect(bx, by, w * clamp(e.hp / e.maxHp, 0, 1), h);
    }
  }

  function drawBossTelegraph(e) {
    if (!e.boss) return;
    if (e.bossState === 'windup') {
      const p = 1 - e.windT / e.slamWind;
      const c = e.slamTarget;
      ctx.save();
      ctx.translate(c.x, c.y); ctx.scale(1, 0.78);
      ctx.fillStyle = `rgba(255,90,40,${0.1 + 0.2 * p})`;
      ctx.beginPath(); ctx.arc(0, 0, e.slamR, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,130,60,0.9)'; ctx.lineWidth = 6; ctx.setLineDash([18, 12]); ctx.lineDashOffset = -time * 60;
      ctx.beginPath(); ctx.arc(0, 0, e.slamR, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255,225,130,${0.6 + 0.4 * p})`; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, e.slamR * p, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  function drawDecals() {
    for (const dc of decals) {
      const a = clamp(1 - dc.t / dc.life, 0, 1) * 0.55;
      ctx.save(); ctx.translate(dc.x, dc.y); ctx.scale(1, 0.78);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, dc.r);
      g.addColorStop(0, `rgba(10,4,6,${a})`); g.addColorStop(0.7, `rgba(30,10,8,${a * 0.8})`); g.addColorStop(1, 'rgba(20,8,6,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, dc.r, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawGems() {
    for (const g of gems) {
      const bob = Math.sin(g.t * 5 + g.seed) * 3;
      ctx.save();
      ctx.translate(g.x, g.y - 12 + bob);
      ctx.globalCompositeOperation = 'lighter';
      const col = g.kind === 'gold' ? '255,200,60' : '80,225,255';
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 24);
      gr.addColorStop(0, `rgba(${col},0.6)`); gr.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.rotate(Math.sin(g.t * 3 + g.seed) * 0.3);
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(8, 0); ctx.lineTo(0, 10); ctx.lineTo(-8, 0); ctx.closePath();
      ctx.fillStyle = g.kind === 'gold' ? '#ffcf3d' : '#4be3ff'; ctx.fill();
      ctx.strokeStyle = 'rgba(24,10,20,0.75)'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath(); ctx.moveTo(-1, -6.5); ctx.lineTo(3.5, -1); ctx.lineTo(-1, 1); ctx.lineTo(-4.5, -2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawShots() {
    for (const s of shots) {
      const ang = Math.atan2(s.vy, s.vx);
      const warm = s.star >= 2 ? '255,212,90' : '255,150,60';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // 화염 궤적 꼬리 — 속도 반대 방향으로 길게 흐르는 그라데이션 혜성
      const tl = 52 + 8 * Math.sin(time * 42 + s.x * 0.05);
      const tx = s.x - Math.cos(ang) * tl, ty = s.y - Math.sin(ang) * tl;
      const tg = ctx.createLinearGradient(tx, ty, s.x, s.y);
      tg.addColorStop(0, 'rgba(255,90,30,0)');
      tg.addColorStop(0.55, `rgba(${warm},0.44)`);
      tg.addColorStop(1, 'rgba(255,244,200,0.95)');
      ctx.strokeStyle = tg; ctx.lineCap = 'round'; ctx.lineWidth = 15;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,250,225,0.8)';
      ctx.beginPath(); ctx.moveTo(s.x - Math.cos(ang) * tl * 0.5, s.y - Math.sin(ang) * tl * 0.5); ctx.lineTo(s.x, s.y); ctx.stroke();
      // 외곽 후광 + 백열 코어
      const gr = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 32);
      gr.addColorStop(0, 'rgba(255,250,220,1)');
      gr.addColorStop(0.35, `rgba(${warm},0.95)`);
      gr.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(s.x, s.y, 32, 0, TAU); ctx.fill();
      // 꼬리를 따라 흩어지는 불티 2개
      for (let i = 0; i < 2; i++) {
        const ph = time * 26 + i * 2.4 + s.t * 9;
        const back = 12 + i * 16 + Math.sin(ph) * 5, side = Math.cos(ph * 1.3 + i) * (6 + i * 3);
        const px = s.x - Math.cos(ang) * back - Math.sin(ang) * side, py = s.y - Math.sin(ang) * back + Math.cos(ang) * side;
        ctx.fillStyle = i ? 'rgba(255,212,90,0.85)' : 'rgba(255,140,50,0.9)';
        ctx.beginPath(); ctx.arc(px, py, 4.2 - i * 1.2, 0, TAU); ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#fff7d0'; ctx.beginPath(); ctx.arc(s.x, s.y, 6.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,40,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, 9.5, 0, TAU); ctx.stroke();
    }
  }

  function drawVfx() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of slashes) {
      if (s.delay > 0) continue; // 선딜 대기 중 — 아직 표시 안 함
      const k = clamp(s.t / s.life, 0, 1);
      const fade = 1 - k;
      if (s.kind === 'slash') {
        // 참절 검기 궤적: 외곽 글로우 + 본체 칼날 + 백열 코어 + 궤적 잔상 + 선두 섬광
        const sweep = Math.min(1, k * 2.2);
        const a0 = s.ang - s.arc / 2, a1 = a0 + s.arc * sweep;
        const rr = s.r * (0.86 + 0.2 * k);
        ctx.lineCap = 'round';
        ctx.globalAlpha = fade * 0.45; ctx.strokeStyle = s.color; ctx.lineWidth = (s.star >= 2 ? 30 : 24) * (1 - k * 0.4);
        if (a1 - a0 > 0.05) { ctx.beginPath(); ctx.arc(s.x, s.y, rr, a0, a1); ctx.stroke(); }
        ctx.globalAlpha = fade * 0.95; ctx.strokeStyle = s.color; ctx.lineWidth = (s.star >= 2 ? 18 : 14) * (1 - k * 0.45);
        if (a1 - a0 > 0.05) { ctx.beginPath(); ctx.arc(s.x, s.y, rr, a0, a1); ctx.stroke(); }
        ctx.globalAlpha = fade * 0.95; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5.5 * (1 - k * 0.45);
        if (a1 - a0 > 0.3) { ctx.beginPath(); ctx.arc(s.x, s.y, rr, a0 + 0.09 * sweep, a1 - 0.09 * sweep); ctx.stroke(); }
        if (a1 - a0 > 0.25) {
          ctx.globalAlpha = fade * 0.5; ctx.strokeStyle = s.color; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(s.x, s.y, rr * 0.78, a0 + 0.1, a1 - 0.25 * sweep); ctx.stroke();
        }
        const fx = s.x + Math.cos(a1) * rr, fy = s.y + Math.sin(a1) * rr;
        const fl = (s.star >= 2 ? 43 : 34) * fade;
        ctx.globalAlpha = fade * 0.95; ctx.fillStyle = '#fffbe6';
        ctx.beginPath();
        ctx.moveTo(fx, fy - fl); ctx.lineTo(fx + fl * 0.22, fy - fl * 0.22); ctx.lineTo(fx + fl, fy); ctx.lineTo(fx + fl * 0.22, fy + fl * 0.22);
        ctx.lineTo(fx, fy + fl); ctx.lineTo(fx - fl * 0.22, fy + fl * 0.22); ctx.lineTo(fx - fl, fy); ctx.lineTo(fx - fl * 0.22, fy - fl * 0.22);
        ctx.closePath(); ctx.fill();
      } else if (s.kind === 'dagger') {
        // 쌍단검 X자 교차 베기: 바라보는 방향 앞에서 두 칼날이 대각선으로 교차
        const e = easeOut(k);
        const cx = s.x + Math.cos(s.ang) * s.r * (0.42 + 0.22 * e);
        const cy = s.y + Math.sin(s.ang) * s.r * (0.42 + 0.22 * e);
        const L = s.r * (0.55 + 0.5 * e);
        const spread = 0.66;
        ctx.lineCap = 'round';
        for (let j = 0; j < 2; j++) {
          const aa = s.ang + (j ? spread : -spread);
          const dx = Math.cos(aa) * L, dy = Math.sin(aa) * L * 0.85;
          ctx.globalAlpha = fade * 0.55; ctx.strokeStyle = s.color; ctx.lineWidth = (s.star >= 2 ? 14 : 11) * (1 - k * 0.35);
          ctx.beginPath(); ctx.moveTo(cx - dx, cy - dy); ctx.lineTo(cx + dx, cy + dy); ctx.stroke();
          ctx.globalAlpha = fade * 0.95; ctx.strokeStyle = j ? '#fff6d8' : s.color; ctx.lineWidth = 6 * (1 - k * 0.4);
          ctx.beginPath(); ctx.moveTo(cx - dx * 0.9, cy - dy * 0.9); ctx.lineTo(cx + dx * 0.9, cy + dy * 0.9); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.moveTo(cx - dx * 0.7, cy - dy * 0.7); ctx.lineTo(cx + dx * 0.7, cy + dy * 0.7); ctx.stroke();
        }
        const fl = 20 * fade;
        ctx.globalAlpha = fade; ctx.fillStyle = '#fffbe6';
        ctx.beginPath();
        ctx.moveTo(cx, cy - fl); ctx.lineTo(cx + fl * 0.25, cy - fl * 0.25); ctx.lineTo(cx + fl, cy); ctx.lineTo(cx + fl * 0.25, cy + fl * 0.25);
        ctx.lineTo(cx, cy + fl); ctx.lineTo(cx - fl * 0.25, cy + fl * 0.25); ctx.lineTo(cx - fl, cy); ctx.lineTo(cx - fl * 0.25, cy - fl * 0.25);
        ctx.closePath(); ctx.fill();
      } else if (s.kind === 'ring') {
        // 기사 황금 충격파 링: 지면 타원으로 퍼지는 이중 링 + 방사형 충격선 + 바닥 글로우
        const e = easeOut(k); const rr = s.r * (0.26 + 0.78 * e);
        const g0 = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, Math.max(rr, 8));
        g0.addColorStop(0, `rgba(255,244,190,${fade * 0.42})`);
        g0.addColorStop(0.6, `rgba(255,200,80,${fade * 0.24})`);
        g0.addColorStop(1, 'rgba(255,180,60,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = g0;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, rr, rr * 0.78, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = fade * 0.95; ctx.strokeStyle = s.color; ctx.lineWidth = 16 * fade + 4;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, rr, rr * 0.78, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = '#fff7d6'; ctx.lineWidth = 5 * fade + 1.5;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, rr * 0.86, rr * 0.86 * 0.78, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = fade * 0.5; ctx.strokeStyle = s.color; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, rr * 0.68, rr * 0.68 * 0.78, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = fade * 0.85; ctx.strokeStyle = s.color; ctx.lineWidth = 3.5 * fade + 1;
        for (let j = 0; j < 14; j++) {
          const aa = (j / 14) * TAU + 0.22;
          const r0 = rr * (0.74 + 0.06 * (j % 2)), r1 = rr * (1.14 + 0.14 * (j % 3 === 0 ? 1 : 0));
          ctx.beginPath(); ctx.moveTo(s.x + Math.cos(aa) * r0, s.y + Math.sin(aa) * r0 * 0.78); ctx.lineTo(s.x + Math.cos(aa) * r1, s.y + Math.sin(aa) * r1 * 0.78); ctx.stroke();
        }
        const cg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 34 * fade + 4);
        cg.addColorStop(0, `rgba(255,250,220,${fade * 0.95})`); cg.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(s.x, s.y, 34 * fade + 4, 0, TAU); ctx.fill();
      } else if (s.kind === 'cast') {
        // 법사 발사 플래시: 손끝에서 터지는 별 모양 섬광 + 확산 링 + 발사 방향 화염 스파이크
        const e = easeOut(k);
        const rr = s.r * (0.35 + 0.85 * e);
        const col = s.star >= 2 ? '255,212,90' : '255,140,50';
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr);
        g.addColorStop(0, `rgba(255,250,225,${fade})`);
        g.addColorStop(0.4, `rgba(${col},${fade * 0.75})`);
        g.addColorStop(1, `rgba(${col},0)`);
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, TAU); ctx.fill();
        ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = '#fff3c8'; ctx.lineWidth = 5 * fade + 1.5;
        ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, TAU); ctx.stroke();
        const fl = (s.star >= 2 ? 46 : 36) * (0.5 + 0.5 * fade);
        ctx.globalAlpha = fade; ctx.fillStyle = '#fffbe8';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - fl); ctx.lineTo(s.x + fl * 0.2, s.y - fl * 0.2); ctx.lineTo(s.x + fl, s.y); ctx.lineTo(s.x + fl * 0.2, s.y + fl * 0.2);
        ctx.lineTo(s.x, s.y + fl); ctx.lineTo(s.x - fl * 0.2, s.y + fl * 0.2); ctx.lineTo(s.x - fl, s.y); ctx.lineTo(s.x - fl * 0.2, s.y - fl * 0.2);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = fade * 0.85; ctx.strokeStyle = `rgb(${col})`; ctx.lineCap = 'round';
        for (let j = -1; j <= 1; j++) {
          const aa = s.ang + j * 0.34;
          const len = rr * (1.25 - Math.abs(j) * 0.25);
          ctx.lineWidth = 8 - Math.abs(j) * 2.5;
          ctx.beginPath(); ctx.moveTo(s.x + Math.cos(aa) * rr * 0.15, s.y + Math.sin(aa) * rr * 0.15); ctx.lineTo(s.x + Math.cos(aa) * len, s.y + Math.sin(aa) * len); ctx.stroke();
        }
      } else if (s.kind === 'boom') {
        const e = easeOut(k); const rr = s.r * (0.35 + 0.7 * e);
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr);
        g.addColorStop(0, `rgba(255,242,185,${fade * 0.92})`);
        g.addColorStop(0.45, `rgba(255,140,50,${fade * 0.68})`);
        g.addColorStop(1, 'rgba(255,80,30,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, TAU); ctx.fill();
        ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = s.color; ctx.lineWidth = 6 * fade + 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, TAU); ctx.stroke();
      } else if (s.kind === 'slam') {
        const e = easeOut(k); const rr = s.r * (0.25 + 1.0 * e);
        ctx.globalAlpha = fade * 0.95; ctx.strokeStyle = '#ff9a3c'; ctx.lineWidth = 20 * fade + 4;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, rr, rr * 0.78, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = fade * 0.8; ctx.strokeStyle = '#ffe6a0'; ctx.lineWidth = 6 * fade + 2;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, rr * 0.8, rr * 0.8 * 0.78, 0, 0, TAU); ctx.stroke();
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr);
        g.addColorStop(0, `rgba(255,220,140,${fade * 0.8})`); g.addColorStop(0.5, `rgba(255,120,40,${fade * 0.4})`); g.addColorStop(1, 'rgba(255,90,30,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(s.x, s.y, rr, rr * 0.78, 0, 0, TAU); ctx.fill();
      } else if (s.kind === 'merge') {
        const e = easeOut(k); const rr = s.r * (0.2 + 1.05 * e);
        ctx.globalAlpha = fade * 0.95; ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 11 * fade + 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, TAU); ctx.stroke();
        ctx.globalAlpha = fade; ctx.strokeStyle = '#fff6b0'; ctx.lineWidth = 4;
        for (let j = 0; j < 12; j++) {
          const aa = (j / 12) * TAU + k * 1.5;
          ctx.beginPath(); ctx.moveTo(s.x + Math.cos(aa) * rr * 0.7, s.y + Math.sin(aa) * rr * 0.7); ctx.lineTo(s.x + Math.cos(aa) * rr * (1.25 + 0.2 * Math.sin(j)), s.y + Math.sin(aa) * rr * (1.25 + 0.2 * Math.sin(j))); ctx.stroke();
        }
      }
    }
    ctx.restore();

    // particles
    for (const p of parts) {
      const k = clamp(p.life / p.max, 0, 1);
      const sz = p.size * (p.rock ? 1 : (0.45 + 0.55 * k));
      ctx.globalAlpha = p.dust ? k * 0.7 : clamp(k * 1.6, 0, 1);
      ctx.fillStyle = p.color;
      if (p.rock) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.x * 0.05 + p.y * 0.03);
        ctx.fillRect(-sz / 2, -sz / 2, sz, sz); ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, sz, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawPops() {
    for (const p of pops) {
      const a = clamp((p.age || 0) / 0.06, 0, 1) * clamp(p.life / 0.2, 0, 1);
      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.font = `900 ${p.size}px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5.5; ctx.strokeStyle = 'rgba(18,9,28,0.92)'; ctx.lineJoin = 'round';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- render
  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    let shx = 0, shy = 0;
    if (shake > 0.01) { const s = Math.min(22, shake * shake * 15); shx = (Math.random() * 2 - 1) * s; shy = (Math.random() * 2 - 1) * s; }
    ctx.save();
    ctx.translate(W / 2 + shx, H / 2 + shy);
    ctx.scale(zoom, zoom);
    ctx.translate(-cam.x, -cam.y);

    drawWorld();
    drawDecals();
    for (const e of enemies) drawBossTelegraph(e);
    // shadows & auras are drawn in unit draw; draw gems under units
    drawGems();

    // y-sort units + enemies
    const drawables = [];
    for (let i = 0; i < squad.length; i++) drawables.push({ y: squad[i].y, fn: () => drawUnit(squad[i], i === 0) });
    for (const e of enemies) drawables.push({ y: e.y, fn: () => drawEnemy(e) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();

    drawShots();
    drawVfx();
    drawPops();

    // touch joystick in world? (drawn in screen space below)
    ctx.restore();

    // screen space overlays
    if (input.touch.active) {
      const tx = input.touch.ox, ty = input.touch.oy;
      const jx = input.touch.x - tx, jy = input.touch.y - ty;
      const m = Math.hypot(jx, jy);
      const maxR = 42; const k = m > maxR ? maxR / m : 1;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(tx, ty, 52, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.arc(tx, ty, 52, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,110,0.85)'; ctx.strokeStyle = 'rgba(60,30,0,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(tx + jx * k, ty + jy * k, 22, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (vignette) { ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H); }
    if (hurtFlash > 0.01 && hurtGrad) { ctx.globalAlpha = clamp(hurtFlash, 0, 1); ctx.fillStyle = hurtGrad; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    if (state === 'playing' && hp / maxHp < 0.3) {
      const p = 0.25 + 0.25 * Math.sin(time * 6);
      ctx.globalAlpha = p * (0.3 + (1 - hp / 0.3 / maxHp) * 0.5);
      ctx.fillStyle = hurtGrad; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- camera / loop
  function updateCamera(dt) {
    const L = squad[0]; if (!L) return;
    const hw = viewHalfW(), hh = viewHalfH();
    const tx = (WORLD.w <= hw * 2) ? WORLD.w / 2 : clamp(L.x + L.vx * 0.14, hw, WORLD.w - hw);
    const ty = (WORLD.h <= hh * 2) ? WORLD.h / 2 : clamp(L.y - 18 + L.vy * 0.14, hh, WORLD.h - hh);
    const k = 1 - Math.exp(-dt * 6.5);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  }

  function update(dt) {
    shake *= Math.exp(-dt * 8.5); if (shake < 0.002) shake = 0;
    hurtFlash = Math.max(0, hurtFlash - dt * 2.1);
    hurtInv = Math.max(0, hurtInv - dt);
    if (coinCombo.t > 0) { coinCombo.t -= dt; if (coinCombo.t <= 0) coinCombo.n = 0; }

    if (state === 'playing' || state === 'clear') {
      runT += dt;
      updateLeader(dt);
      updateFollowers(dt);
      if (state === 'playing') { updateWave(dt); if (state === 'playing') updateSquadCombat(dt); }
    }
    if (state === 'playing' || state === 'clear') {
      updateEnemies(dt);
      updateShots(dt);
      updateGems(dt);
    }
    updateFx(dt);
    updateCamera(dt);

    if (state === 'clear') {
      clearT += dt;
      if ((gems.length === 0 && wavesDone()) || clearT > 1.6) onWaveCleared();
    }
    syncHud(false);
  }
  function wavesDone() { return wave && wave.groups.every((g) => g.spawned >= g.count); }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
    last = now;
    time += dt;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- boot
  window.__snakeProbe = () => {
    const boss = enemies.find((e) => e.boss && !e.dead);
    let trailGap = null;
    if (squad.length > 1) {
      let sum = 0;
      for (let i = 1; i < squad.length; i++) sum += Math.hypot(squad[i].x - squad[i - 1].x, squad[i].y - squad[i - 1].y);
      trailGap = +(sum / (squad.length - 1)).toFixed(1);
    }
    return {
      state, ready: assetsReady, wave: waveIdx + 1, waveName: WAVES[Math.min(waveIdx, WAVES.length - 1)].name,
      gold, xp, level, hp: Math.ceil(hp), maxHp, kills, gems: gems.length, gemsCollected, goldCollected, dmgDealt: Math.round(dmgDealt),
      hitsLanded, shotsFired, merges, runT: +runT.toFixed(1), zoom: +zoom.toFixed(2),
      squad: squad.map((u) => ({ type: u.type, star: u.star, x: Math.round(u.x), y: Math.round(u.y), facing: u.facing, flips: u.flips || 0, faceLock: +(u.faceLock || 0).toFixed(2), atkAnim: +u.atkAnim.toFixed(3), atkKind: u.atkKind, atkDur: u.atkDur })),
      avgGap: trailGap,
      enemies: enemies.filter((e) => !e.dead).map((e) => ({ type: e.type, hp: Math.round(e.hp), maxHp: e.maxHp, x: Math.round(e.x), y: Math.round(e.y), boss: !!e.boss, facing: e.facing, flips: e.flips || 0, bossState: e.boss ? e.bossState : undefined })),
      boss: boss ? { hp: Math.round(boss.hp), maxHp: boss.maxHp, bossState: boss.bossState, slamTarget: boss.slamTarget ? { x: Math.round(boss.slamTarget.x), y: Math.round(boss.slamTarget.y) } : null, slamR: boss.slamR } : null,
      shots: shots.length, slashes: slashes.length, parts: parts.length, pops: pops.length, offers: offers.length,
      offersList: offers.map((o, i) => ({ idx: i, type: o.type, price: o.price, sold: o.sold })),
      offersLeft: offers.map((o, i) => ({ idx: i, type: o.type, price: o.price, sold: o.sold })).filter((o) => !o.sold),
      shopOpen: state === 'shop', shopVisible: !el.shopScreen.classList.contains('hidden'),
      endVisible: !el.endScreen.classList.contains('hidden'),
      camera: { x: Math.round(cam.x), y: Math.round(cam.y) },
      touchActive: input.touch.active,
      world: [WORLD.w, WORLD.h],
    };
  };

  let assetsReady = false;
  window.__snakeProbeReady = () => assetsReady;
  resize();
  resetRun();
  state = 'title';
  requestAnimationFrame(frame);
  loadAll().then(() => { assetsReady = true; }).catch(() => { assetsReady = true; });
})();
