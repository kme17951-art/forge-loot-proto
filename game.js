/* ══════════════════════════════════════════════════════════════
   ⚒️ 전설 대장장이 — 합성·흥정 프로토타입
   다크 판타지 대장간 게임 (별도 테스트 게임 / 독립 실행)
   ══════════════════════════════════════════════════════════════ */
'use strict';

/* ─────────────── 1. 데이터 ─────────────── */
const TIER_NAME = { 1: '일반', 2: '고급', 3: '희귀', 4: '영웅', 5: '전설', 6: '신화' };
const TIER_PRICE = { 1: 10, 2: 26, 3: 68, 4: 170, 5: 440, 6: 1200 };
const TIER_COLOR = { 1: '#a2adba', 2: '#4ade80', 3: '#5aa9ff', 4: '#b57cff', 5: '#ffd24a', 6: '#ff5a3c' };

const ITEM_LIST = [
  /* 1 일반 */
  { id: 't1_sword',  tier: 1, name: '녹슨 단검',     icon: 'sword',   kind: '무기', mult: 1.00 },
  { id: 't1_axe',    tier: 1, name: '부러진 손도끼', icon: 'axe',     kind: '무기', mult: 1.05 },
  { id: 't1_shield', tier: 1, name: '찌그러진 방패', icon: 'shield',  kind: '무기', mult: 1.00 },
  { id: 't1_ingot',  tier: 1, name: '폐철 덩어리',   icon: 'ingot',   kind: '재료', mult: 0.90 },
  { id: 't1_dust',   tier: 1, name: '숯가루',        icon: 'dust',    kind: '재료', mult: 0.85 },
  /* 2 고급 */
  { id: 't2_sword',  tier: 2, name: '단단한 철검',   icon: 'sword',   kind: '무기', mult: 1.00 },
  { id: 't2_bow',    tier: 2, name: '사냥꾼의 활',   icon: 'bow',     kind: '무기', mult: 1.05 },
  { id: 't2_shield', tier: 2, name: '철제 방패',     icon: 'shield',  kind: '무기', mult: 1.00 },
  { id: 't2_ingot',  tier: 2, name: '담금질한 강철', icon: 'ingot',   kind: '재료', mult: 0.95 },
  { id: 't2_crystal',tier: 2, name: '불씨 결정',     icon: 'crystal', kind: '재료', mult: 0.95 },
  /* 3 희귀 */
  { id: 't3_sword',  tier: 3, name: '푸른 강철 장검', icon: 'sword',  kind: '무기', mult: 1.00 },
  { id: 't3_axe',    tier: 3, name: '서리 도끼',      icon: 'axe',    kind: '무기', mult: 1.05 },
  { id: 't3_shield', tier: 3, name: '룬 방패',        icon: 'shield', kind: '무기', mult: 1.00 },
  { id: 't3_crystal',tier: 3, name: '미스릴 파편',    icon: 'crystal',kind: '재료', mult: 0.95 },
  { id: 't3_ingot',  tier: 3, name: '뇌전의 쇠',      icon: 'ingot',  kind: '재료', mult: 0.95 },
  /* 4 영웅 */
  { id: 't4_sword',  tier: 4, name: '용비늘 대검',    icon: 'sword',  kind: '무기', mult: 1.00 },
  { id: 't4_spear',  tier: 4, name: '번개 창',        icon: 'spear',  kind: '무기', mult: 1.05 },
  { id: 't4_shield', tier: 4, name: '성기사의 방패',  icon: 'shield', kind: '무기', mult: 1.05 },
  { id: 't4_ingot',  tier: 4, name: '별철 주괴',      icon: 'ingot',  kind: '재료', mult: 0.95 },
  { id: 't4_core',   tier: 4, name: '심연의 핵',      icon: 'core',   kind: '재료', mult: 0.95 },
  /* 5 전설 */
  { id: 't5_sword',  tier: 5, name: '불멸의 성검',    icon: 'sword',  kind: '무기', mult: 1.00 },
  { id: 't5_axe',    tier: 5, name: '천둥 도끼',      icon: 'axe',    kind: '무기', mult: 1.05 },
  { id: 't5_shield', tier: 5, name: '태양의 방패',    icon: 'shield', kind: '무기', mult: 1.00 },
  { id: 't5_crystal',tier: 5, name: '운석 정수',      icon: 'crystal',kind: '재료', mult: 0.95 },
  { id: 't5_core',   tier: 5, name: '용의 심장',      icon: 'core',   kind: '재료', mult: 0.95 },
  /* 6 신화 */
  { id: 't6_sword',  tier: 6, name: '창세의 대검',    icon: 'sword',  kind: '무기', mult: 1.00 },
  { id: 't6_scythe', tier: 6, name: '종말의 낫',      icon: 'scythe', kind: '무기', mult: 1.05 },
  { id: 't6_shield', tier: 6, name: '신들의 방패',    icon: 'shield', kind: '무기', mult: 1.00 },
  { id: 't6_crystal',tier: 6, name: '세계의 불씨',    icon: 'crystal',kind: '재료', mult: 0.95 },
  { id: 't6_core',   tier: 6, name: '혼돈의 핵',      icon: 'core',   kind: '재료', mult: 0.95 },
];
const ITEMS = {};
ITEM_LIST.forEach(d => { ITEMS[d.id] = d; });
const ITEMS_BY_TIER = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
ITEM_LIST.forEach(d => ITEMS_BY_TIER[d.tier].push(d));

const PREFIXES = [
  { id: 'fire',   name: '불타는',   mult: 2.0, color: '#ff7a3c', w: 30 },
  { id: 'storm',  name: '폭풍의',   mult: 2.2, color: '#7dd3fc', w: 22 },
  { id: 'frost',  name: '서리의',   mult: 2.0, color: '#a5f3fc', w: 18 },
  { id: 'mad',    name: '광기의',   mult: 2.4, color: '#e879f9', w: 13 },
  { id: 'holy',   name: '성스러운', mult: 2.5, color: '#fde68a', w: 9 },
  { id: 'abyss',  name: '심연의',   mult: 2.8, color: '#818cf8', w: 5 },
  { id: 'doom',   name: '천벌의',   mult: 3.0, color: '#f87171', w: 2 },
  { id: 'origin', name: '태초의',   mult: 4.0, color: '#ffb020', w: 1 },
];
const PREFIX_MAP = {};
PREFIXES.forEach(p => { PREFIX_MAP[p.id] = p; });

const CHEST_LIST = [
  { id: 'wood',   name: '나무 상자', cls: 'chest-wood',   roll: { 1: 85, 2: 15 },             count: [2, 2] },
  { id: 'iron',   name: '철 상자',   cls: 'chest-iron',   roll: { 1: 30, 2: 55, 3: 15 },       count: [2, 3] },
  { id: 'gold',   name: '황금 상자', cls: 'chest-gold',   roll: { 2: 30, 3: 50, 4: 20 },       count: [3, 3] },
  { id: 'mystic', name: '신비 상자', cls: 'chest-mystic', roll: { 3: 20, 4: 50, 5: 25, 6: 5 }, count: [3, 3] },
];
const CHESTS = {};
CHEST_LIST.forEach(c => { CHESTS[c.id] = c; });

const CUSTOMERS = [
  { id: 'rookie',   name: '초보 모험가', emoji: '🧒', color: '#8fbf7a', factor: 0.90, haggle: 0.08,
    hello: ['저, 저… 이거 살 수 있을까요?', '드디어 첫 무기를 살 수 있겠어요!'],
    ok: ['우와, 감사합니다!!', '소중히 쓸게요!'],
    bad: ['으앙… 그럼 이만큼만요…'], leave: ['죄송해요… 다음에 다시 올게요…'], accept: ['감사합니다!! 평생 쓸게요!'] },
  { id: 'merchant', name: '떠돌이 상인', emoji: '🧳', color: '#d7b36a', factor: 1.00, haggle: 0.0,
    hello: ['흠, 쓸 만한 물건이군요.', '장사가 되는 물건인지 볼까요?'],
    ok: ['크크, 눈이 있군요.', '좋소, 그 값에 하지요.'],
    bad: ['흥, 그럼 이 값이면 어떻소?'], leave: ['거래는 어렵겠군요. 안녕히.'], accept: ['거래 성사! 잘 쓰겠습니다.'] },
  { id: 'captain',  name: '용병단장',   emoji: '🪖', color: '#c97d5a', factor: 1.00, haggle: 0.03,
    hello: ['전장에 들고 갈 만한 놈인가?', '싸고 좋은 놈으로 보여줘!'],
    ok: ['흐음, 나쁘지 않군.', '좋아, 그 값으로 하지.'],
    bad: ['흥… 그럼 이만큼이 한계다.'], leave: ['시간 없어. 다음에 보자.'], accept: ['단원들 몫으로 잘 쓰겠다!'] },
  { id: 'smith',    name: '드워프 감정사', emoji: '🧔', color: '#bfa27a', factor: 1.05, haggle: -0.08,
    hello: ['감정은 내가 한다! 이리 가져와 봐.', '자, 어디… 쓸 만한 물건인가?'],
    ok: ['크흠… 인정하지.', '값어치를 아는군.'],
    bad: ['흥! 그 값이면 나도 손해다.'], leave: ['가짜 같은 건 안 사! 잘 있어라!'], accept: ['공정한 거래였다.'] },
  { id: 'witch',    name: '수상한 마녀', emoji: '🧙‍♀️', color: '#b07cff', factor: 1.10, haggle: -0.03,
    hello: ['이런 물건에 영혼이 깃들었군…', '후후, 이 기운이 마음에 드는걸?'],
    ok: ['크큭… 그 정도는 내겠어.', '역시 눈이 있는 인간이군.'],
    bad: ['후후… 그럼 이 값이면?'], leave: ['심술이 났어. 다음에나 보자.'], accept: ['후후, 좋은 거래였어.'] },
  { id: 'knight',   name: '귀족 기사', emoji: '🎖️', color: '#9ab6ff', factor: 1.15, haggle: -0.06,
    hello: ['품격 있는 무기만 사들이오.', '명예에 걸맞은 물건인지 보겠소.'],
    ok: ['명예로운 거래군.', '그 정도 값은 당연하지.'],
    bad: ['흠… 그 값이라면 재고하겠소.'], leave: ['품격이 맞지 않는군. 실례하겠소.'], accept: ['명예롭게 쓰겠소.'] },
  { id: 'royal',    name: '왕실 대장장이', emoji: '👑', color: '#ffd24a', factor: 1.20, haggle: -0.05,
    hello: ['왕실에 납품할 물건이오.', '왕실의 눈은 까다롭지.'],
    ok: ['훌륭하군. 왕실도 만족할 것이오.', '그 정도면 합당하오.'],
    bad: ['흠… 그 값은 납득하기 어렵군.'], leave: ['왕실의 시간을 낭비하게 만드는군.'], accept: ['왕실에 잘 전하겠소.'] },
  { id: 'collector',name: '암시장 수집가', emoji: '🕵️', color: '#e879f9', factor: 1.25, haggle: -0.12,
    hello: ['귀한 건 값어치를 하지…', '어디, 진짜 물건인지 볼까?'],
    ok: ['크크, 흥정이 통하는군.', '좋아, 이 정도면 사겠어.'],
    bad: ['크흠… 그 값은 좀…'], leave: ['흥, 다른 곳에서 구하지 뭐.'], accept: ['크크, 좋은 거래였어.'] },
];

const BAG_BASE = 14, BAG_PER = 3;
const SHELF_MAX = 6;
const EXP_CD_MS = 4000;
const AUTO_BASE_MS = 20000, AUTO_STEP_MS = 1600, AUTO_MIN_MS = 4000;
const SAVE_KEY = 'forge-loot-proto-v1';

const UPGRADES = [
  { id: 'luck',   icon: '🎁', name: '행운의 부적',   max: 10, base: 60,  growth: 1.75,
    desc: '원정 상자에서 황금·신비 상자가 나올 확률이 올라요.',
    eff: l => `신비 ${1 + l}% · 황금 ${7 + 2 * l}%` },
  { id: 'flame',  icon: '🔥', name: '장인의 불꽃',   max: 10, base: 80,  growth: 1.8,
    desc: '모루 합성에서 대성공(2단계 도약) 확률이 올라요.',
    eff: l => `대성공 확률 ${Math.round((0.10 + 0.02 * l) * 100)}%` },
  { id: 'bag',    icon: '🎒', name: '가죽 배낭',     max: 10, base: 40,  growth: 1.7,
    desc: '가방에 아이템을 더 많이 담을 수 있어요.',
    eff: l => `가방 ${BAG_BASE + BAG_PER * l}칸` },
  { id: 'auto',   icon: '⛏️', name: '견습 대장장이', max: 10, base: 120, growth: 2.0,
    desc: '고용하면 일정 시간마다 자동으로 상자를 가져와요.',
    eff: l => l === 0 ? '고용 전 (잠김)' : `${autoSecOf(l)}초마다 자동 원정` },
  { id: 'haggle', icon: '🗣️', name: '흥정의 달인',   max: 5,  base: 100, growth: 1.9,
    desc: '손님과의 흥정 성공률이 올라가요.',
    eff: l => `흥정 성공률 +${5 * l}%p` },
];
const UPGRADE_MAP = {};
UPGRADES.forEach(u => { UPGRADE_MAP[u.id] = u; });

function autoIntervalMs(lvl) { return Math.max(AUTO_MIN_MS, AUTO_BASE_MS - AUTO_STEP_MS * (lvl - 1)); }
function autoSecOf(lvl) { return lvl <= 0 ? 0 : Math.round(autoIntervalMs(lvl) / 100) / 10; }
function upgCost(u, lvl) { return Math.round(u.base * Math.pow(u.growth, lvl) / 5) * 5; }

/* ─────────────── 2. 상태 / 저장 ─────────────── */
function freshState() {
  return {
    v: 1,
    gold: 0,
    bag: [
      { key: 't1_sword|', item: 't1_sword', prefix: null, n: 1 },
      { key: 't1_axe|',   item: 't1_axe',   prefix: null, n: 1 },
    ],
    chests: ['wood'],
    upg: { luck: 0, flame: 0, bag: 0, auto: 0, haggle: 0 },
    codex: { items: { t1_sword: true, t1_axe: true }, prefixes: {} },
    stats: { chests: 0, forges: 0, greats: 0, earned: 0, sold: 0, mythic: 0 },
    sound: true,
    introDone: false,
    lastAuto: Date.now(),
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return freshState();
    const p = JSON.parse(raw);
    if (!p || p.v !== 1) return freshState();
    const s = freshState();
    s.gold = Math.max(0, Math.floor(Number(p.gold) || 0));
    if (Array.isArray(p.bag)) {
      s.bag = p.bag
        .filter(x => x && ITEMS[x.item])
        .map(x => {
          const pf = (x.prefix && PREFIX_MAP[x.prefix]) ? x.prefix : null;
          return { key: x.item + '|' + (pf || ''), item: x.item, prefix: pf, n: Math.max(1, Math.floor(Number(x.n) || 1)) };
        });
    }
    if (Array.isArray(p.chests)) s.chests = p.chests.filter(id => CHESTS[id]).slice(0, SHELF_MAX);
    if (p.upg && typeof p.upg === 'object') {
      UPGRADES.forEach(u => {
        const v = Math.floor(Number(p.upg[u.id]) || 0);
        s.upg[u.id] = Math.max(0, Math.min(u.max, v));
      });
    }
    if (p.codex && p.codex.items && typeof p.codex.items === 'object') {
      Object.keys(p.codex.items).forEach(k => { if (ITEMS[k] && p.codex.items[k]) s.codex.items[k] = true; });
    }
    if (p.codex && p.codex.prefixes && typeof p.codex.prefixes === 'object') {
      Object.keys(p.codex.prefixes).forEach(k => { if (PREFIX_MAP[k] && p.codex.prefixes[k]) s.codex.prefixes[k] = true; });
    }
    if (p.stats && typeof p.stats === 'object') {
      ['chests', 'forges', 'greats', 'earned', 'sold', 'mythic'].forEach(k => {
        s.stats[k] = Math.max(0, Math.floor(Number(p.stats[k]) || 0));
      });
    }
    s.sound = p.sound !== false;
    s.introDone = !!p.introDone;
    s.lastAuto = Date.now();
    return s;
  } catch (e) {
    return freshState();
  }
}

function saveState() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* 저장 불가 환경 무시 */ }
}

let state = loadState();
let curTab = 'expedition';
let forgeSel = [];              // [{key}] 최대 2개
let forgeBusy = false;
let expCdUntil = 0, expToken = 0;
let overlayToken = 0, animBusy = false;

function freshSell() { return { stage: 'idle', key: null, itemId: null, prefix: null, customer: null, offer: 0, haggles: 0, line: '', bump: false }; }
let sell = freshSell();
let sellToken = 0;

/* ─────────────── 3. 유틸 ─────────────── */
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const randPick = arr => arr[Math.floor(Math.random() * arr.length)];

function weightedIndex(weights, rnd = Math.random) {
  let sum = 0;
  for (const w of weights) sum += w;
  let r = rnd() * sum;
  for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i; }
  return weights.length - 1;
}
function weightedPickObj(obj, rnd = Math.random) {
  const keys = Object.keys(obj);
  const ws = keys.map(k => obj[k]);
  return keys[weightedIndex(ws, rnd)];
}

function priceOf(def, pdef) {
  return Math.max(1, Math.round(TIER_PRICE[def.tier] * def.mult * (pdef ? pdef.mult : 1)));
}

function bagUsed() { return state.bag.reduce((a, s) => a + s.n, 0); }
function bagCap() { return BAG_BASE + BAG_PER * state.upg.bag; }
function bagFree() { return bagCap() - bagUsed(); }

function addToBag(itemId, prefixId) {
  const key = itemId + '|' + (prefixId || '');
  const st = state.bag.find(s => s.key === key);
  if (st) st.n++;
  else state.bag.push({ key, item: itemId, prefix: prefixId || null, n: 1 });
}
function removeFromBag(key, n = 1) {
  const i = state.bag.findIndex(s => s.key === key);
  if (i < 0) return false;
  state.bag[i].n -= n;
  if (state.bag[i].n <= 0) state.bag.splice(i, 1);
  return true;
}

function toast(msg, kind = '') {
  const box = $('#toasts');
  if (!box) return;
  while (box.children.length >= 3) box.removeChild(box.firstChild);
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 2500);
}

/* ─────────────── 4. 사운드 (Web Audio API) ─────────────── */
const Sound = (() => {
  let ctx = null, master = null, enabled = true;
  function ensure() {
    if (!enabled) return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (e) { return null; }
  }
  function unlock() { ensure(); }
  function setEnabled(v) {
    enabled = !!v;
    if (master && ctx) master.gain.value = enabled ? 0.55 : 0;
  }
  function tone(freq, o = {}) {
    const c = ensure(); if (!c) return;
    try {
      const { t = 0, dur = 0.25, type = 'sine', vol = 0.15, slide = 0 } = o;
      const t0 = c.currentTime + t;
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.05);
    } catch (e) { /* 무시 */ }
  }
  function noise(o = {}) {
    const c = ensure(); if (!c) return;
    try {
      const { t = 0, dur = 0.08, vol = 0.2, freq = 2400, type = 'highpass', q = 1 } = o;
      const t0 = c.currentTime + t;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.02);
    } catch (e) { /* 무시 */ }
  }
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568, 1760, 2093, 2349.3];
  return {
    unlock, setEnabled,
    click() { tone(720, { dur: 0.045, type: 'triangle', vol: 0.05 }); },
    whoosh() { noise({ dur: 0.28, vol: 0.12, freq: 700, type: 'bandpass', q: 0.7 }); tone(220, { dur: 0.28, type: 'sine', vol: 0.07, slide: 0.5 }); },
    thud() { tone(150, { dur: 0.16, type: 'sine', vol: 0.28, slide: 0.55 }); noise({ dur: 0.05, vol: 0.15, freq: 400, type: 'lowpass' }); },
    clang(pitch = 1, vol = 1) {
      [880, 1320, 1870, 2480, 3330, 4430].forEach((f, i) => {
        tone(f * pitch * (1 + (Math.random() - 0.5) * 0.012), { dur: 0.2 + 0.2 / (i + 1), type: i % 2 ? 'triangle' : 'sine', vol: 0.14 * vol / (i * 0.55 + 1) });
      });
      noise({ dur: 0.06, vol: 0.22 * vol, freq: 2800, type: 'highpass' });
      tone(115 * pitch, { dur: 0.16, type: 'sine', vol: 0.3 * vol, slide: 0.6 });
    },
    greatChime() {
      [783.99, 1046.5, 1318.5, 1568].forEach((f, i) => tone(f, { t: 0.05 + i * 0.075, dur: 0.5, type: 'sine', vol: 0.13 }));
      noise({ t: 0.05, dur: 0.5, vol: 0.06, freq: 5000, type: 'highpass' });
    },
    fanfare(tier = 5) {
      const base = tier >= 6 ? 196 : 261.63;
      [1, 1.25, 1.5, 2].forEach((m, i) => tone(base * m, { t: i * 0.09, dur: 0.7, type: 'sawtooth', vol: 0.045 }));
      [1, 1.25, 1.5, 2, 2.5, 3].forEach((m, i) => tone(base * 2 * m, { t: 0.36 + i * 0.075, dur: 0.5, type: 'triangle', vol: 0.09 }));
      if (tier >= 6) {
        tone(70, { t: 0.3, dur: 0.8, type: 'sine', vol: 0.35, slide: 0.5 });
        noise({ t: 0.3, dur: 0.9, vol: 0.08, freq: 6000 });
      }
    },
    chestOpen(type) {
      tone(170, { dur: 0.28, type: 'triangle', vol: 0.12, slide: 1.9 });
      noise({ dur: 0.4, vol: 0.1, freq: 500, type: 'bandpass', q: 0.6 });
      if (type === 'mystic' || type === 'gold') tone(392, { dur: 0.35, type: 'sine', vol: 0.08, slide: 1.5 });
    },
    reveal(tier = 1) {
      const n = Math.max(2, tier + 1);
      for (let i = 0; i < n; i++) tone(PENTA[Math.min(PENTA.length - 1, i + Math.max(0, tier - 2))], { t: i * 0.09, dur: 0.4, type: 'sine', vol: 0.12 });
      noise({ dur: 0.3, vol: 0.06, freq: 6000 });
    },
    customer() { tone(440, { dur: 0.1, type: 'triangle', vol: 0.09 }); tone(587, { t: 0.09, dur: 0.16, type: 'triangle', vol: 0.09 }); },
    coin() { [0, 0.07].forEach(d => { tone(1568, { t: d, dur: 0.07, type: 'square', vol: 0.05 }); tone(2093, { t: d + 0.035, dur: 0.12, type: 'square', vol: 0.05 }); }); },
    haggleOk() { [523.25, 659.25, 880].forEach((f, i) => tone(f, { t: i * 0.07, dur: 0.22, type: 'triangle', vol: 0.13 })); noise({ dur: 0.2, vol: 0.05, freq: 5000 }); },
    haggleFail() { [329.6, 261.6, 196].forEach((f, i) => tone(f, { t: i * 0.11, dur: 0.25, type: 'sawtooth', vol: 0.07 })); },
    upgrade() { [659.25, 987.77].forEach((f, i) => tone(f, { t: i * 0.09, dur: 0.35, type: 'sine', vol: 0.14 })); noise({ t: 0.12, dur: 0.25, vol: 0.06, freq: 5000 }); },
    fail() { tone(180, { dur: 0.18, type: 'square', vol: 0.06, slide: 0.7 }); },
  };
})();

/* ─────────────── 5. 파티클 (Canvas) ─────────────── */
const fx = (() => {
  let cv, ctx, W = 0, H = 0, dpr = 1, parts = [], embers = [], last = 0, started = false;

  function resize() {
    cv = cv || document.getElementById('fx');
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.floor(W * dpr); cv.height = Math.floor(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function initEmbers() {
    embers = [];
    for (let i = 0; i < 14; i++) {
      embers.push({ x: Math.random() * W, y: H * (0.3 + Math.random() * 0.7), r: 0.8 + Math.random() * 1.5, vy: -(8 + Math.random() * 20), vx: (Math.random() - 0.5) * 10, life: Math.random() * 4, max: 4 + Math.random() * 4, hue: Math.random() < 0.5 ? '#ff9a3c' : '#ffd24a' });
    }
  }
  function frame(now) {
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!ctx) { requestAnimationFrame(frame); return; }
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    /* 주변 불씨 */
    for (const e of embers) {
      e.life += dt; e.x += e.vx * dt; e.y += e.vy * dt;
      e.vx += Math.sin(now / 900 + e.life * 2) * 5 * dt;
      if (e.life > e.max || e.y < -12) {
        e.life = 0; e.max = 4 + Math.random() * 4; e.x = Math.random() * W; e.y = H + 6;
        e.r = 0.8 + Math.random() * 1.5; e.vy = -(10 + Math.random() * 24); e.vx = (Math.random() - 0.5) * 10;
      }
      const a = Math.sin(Math.PI * Math.min(1, e.life / e.max)) * 0.5;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = e.hue;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.2832); ctx.fill();
    }
    /* 파티클 */
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy += (p.g || 0) * dt;
      p.vx *= Math.pow(p.drag || 0.999, dt * 60);
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += (p.vr || 0) * dt;
      const k = Math.max(0, p.life / p.max);
      if (p.type === 'spark') {
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.strokeStyle = p.color; ctx.lineWidth = p.size; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022); ctx.stroke();
      } else if (p.type === 'rect') {
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1); ctx.restore();
      } else if (p.type === 'coin') {
        ctx.globalAlpha = Math.min(1, k * 2.2);
        ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.52, 0, 6.2832); ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, k * 1.5);
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * k, 0, 6.2832); ctx.fill();
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(frame);
  }
  function start() {
    if (started) return;
    started = true;
    resize(); initEmbers();
    window.addEventListener('resize', () => { resize(); initEmbers(); });
    requestAnimationFrame(frame);
  }
  function push(p) { if (parts.length < 700) parts.push(p); }
  function sparks(x, y, o = {}) {
    const { count = 30, tier = 0, power = 1 } = o;
    const palette = ['#ffd24a', '#ff9a3c', '#fff1c4', '#ffb347'];
    if (tier >= 2) palette.push(TIER_COLOR[tier]);
    if (tier >= 5) palette.unshift(TIER_COLOR[tier], '#fff3c4');
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
      const sp = (70 + Math.random() * 300) * power;
      push({ type: 'spark', x: x + (Math.random() - 0.5) * 26, y: y + (Math.random() - 0.5) * 8, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 760, drag: 0.985, life: 0.35 + Math.random() * 0.55, max: 0.9, size: 1.4 + Math.random() * 1.8, color: palette[Math.floor(Math.random() * palette.length)] });
    }
    for (let i = 0; i < Math.max(2, count * 0.15); i++) {
      push({ type: 'dot', x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 10, vx: (Math.random() - 0.5) * 60, vy: -60 - Math.random() * 90, g: -30, drag: 0.98, life: 0.5 + Math.random() * 0.4, max: 0.9, size: 4 + Math.random() * 6, color: palette[Math.floor(Math.random() * palette.length)] });
    }
  }
  function confetti(x, y, colors, n = 60) {
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.8;
      const sp = 120 + Math.random() * 380;
      push({ type: 'rect', x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 620, drag: 0.975, life: 0.9 + Math.random() * 0.8, max: 1.7, size: 3 + Math.random() * 4, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14, color: colors[Math.floor(Math.random() * colors.length)] });
    }
  }
  function coins(x, y, n = 14) {
    for (let i = 0; i < n; i++) {
      push({ type: 'coin', x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 16, vx: (Math.random() - 0.5) * 170, vy: -180 - Math.random() * 260, g: 520, drag: 0.99, life: 0.65 + Math.random() * 0.45, max: 1.1, size: 4 + Math.random() * 4 });
    }
  }
  function burstAt(el, colors, n = 14) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 2, colors, n);
  }
  function sparksAtElement(el, color, n = 20) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    sparks(r.left + r.width / 2, r.top + r.height / 2, { count: n, tier: 5 });
  }
  return { start, sparks, confetti, coins, burstAt, sparksAtElement };
})();

/* ─────────────── 6. 렌더링 ─────────────── */
function codexCounts() {
  let items = 0, prefs = 0;
  ITEM_LIST.forEach(d => { if (state.codex.items[d.id]) items++; });
  PREFIXES.forEach(p => { if (state.codex.prefixes[p.id]) prefs++; });
  const total = ITEM_LIST.length + PREFIXES.length;
  return { items, prefs, total, pct: Math.round(100 * (items + prefs) / total) };
}

function renderHud() {
  $('#goldVal').textContent = state.gold.toLocaleString();
  $('#codexVal').textContent = codexCounts().pct + '%';
  const badge = $('#chestBadge');
  if (badge) { badge.textContent = state.chests.length; badge.hidden = state.chests.length === 0; }
  const sb = $('#soundBtn');
  sb.textContent = state.sound ? '🔊' : '🔇';
  sb.classList.toggle('off', !state.sound);
  $('#intro').hidden = state.introDone;
}

function renderExpedition() {
  const shelf = $('#chestShelf');
  if (!shelf) return;
  if (state.chests.length === 0) {
    shelf.innerHTML = '<div class="chest-empty">아직 상자가 없어요.<br>🏕️ 원정을 떠나 상자를 획득하세요!</div>';
  } else {
    shelf.innerHTML = state.chests.map((cid, i) => {
      const c = CHESTS[cid];
      return `<button class="chest-card ${c.cls}" data-chest-idx="${i}" aria-label="${c.name} 열기">
        <span class="chest-ic"><svg viewBox="0 0 64 64"><use href="#i-chest"/></svg></span>
        <span class="chest-name">${c.name}</span>
        <span class="chest-open-hint">눌러서 개봉!</span>
      </button>`;
    }).join('');
  }
  $('#chestCount').textContent = `${state.chests.length}/${SHELF_MAX}`;
  $('#expStatus').textContent = bagFree() < 3 ? '⚠️ 가방이 거의 꽉 찼어요! 판매·합성으로 공간을 비워주세요' : '폐품이 가득한 던전에서 상자를 캐오세요!';
  const ab = $('#autoBanner');
  if (state.upg.auto > 0) {
    ab.innerHTML = `⛏️ <b>견습 대장장이</b>가 <b>${autoSecOf(state.upg.auto)}초</b>마다 자동으로 상자를 가져와요!`;
    ab.classList.add('on');
  } else {
    ab.innerHTML = `💡 <b>강화</b> 탭에서 견습 대장장이를 고용하면 자동으로 상자를 모아줘요.`;
    ab.classList.remove('on');
  }
  renderExpButton();
}

function renderExpButton() {
  const btn = $('#expBtn');
  if (!btn) return;
  const remain = expCdUntil - Date.now();
  const fill = $('#expCdFill');
  if (remain > 0) {
    btn.disabled = true;
    btn.classList.add('cooling');
    btn.innerHTML = `🏕️ 원정 중… <span class="cd-num">${(remain / 1000).toFixed(1)}초</span>`;
    if (fill) fill.style.width = `${100 * (1 - remain / EXP_CD_MS)}%`;
  } else {
    btn.disabled = false;
    btn.classList.remove('cooling');
    btn.innerHTML = '🏕️ 원정 떠나기';
    if (fill) fill.style.width = '0%';
  }
}

function sanitizeForgeSel() {
  const out = [];
  for (const sel of forgeSel) {
    const st = state.bag.find(s => s.key === sel.key);
    if (!st) continue;
    const cur = out.filter(x => x.key === sel.key).length;
    if (cur < st.n) out.push(sel);
  }
  forgeSel = out.slice(0, 2);
}

function slotInner(sel, idx) {
  const label = idx === 0 ? '재료 1' : '재료 2';
  const stack = sel ? state.bag.find(s => s.key === sel.key) : null;
  if (!stack) return `<span class="slot-idx">${label}</span><span class="slot-plus">＋</span><span class="slot-empty">가방에서 선택</span>`;
  const def = ITEMS[stack.item];
  const pdef = stack.prefix ? PREFIX_MAP[stack.prefix] : null;
  return `<span class="slot-idx">${label}</span><span class="slot-ic"><svg viewBox="0 0 64 64"><use href="#i-${def.icon}"/></svg></span><span class="slot-name">${pdef ? pdef.name + ' ' : ''}${def.name}</span>`;
}

function greatChance() { return Math.min(0.5, 0.10 + 0.02 * state.upg.flame); }

function renderForge() {
  if (!$('#tab-forge')) return;
  sanitizeForgeSel();
  const slotA = $('#slotA'), slotB = $('#slotB');
  const stackA = forgeSel[0] ? state.bag.find(s => s.key === forgeSel[0].key) : null;
  const stackB = forgeSel[1] ? state.bag.find(s => s.key === forgeSel[1].key) : null;
  slotA.className = 'slot' + (stackA ? ' filled tier-' + ITEMS[stackA.item].tier : '');
  slotB.className = 'slot' + (stackB ? ' filled tier-' + ITEMS[stackB.item].tier : '');
  slotA.innerHTML = slotInner(forgeSel[0], 0);
  slotB.innerHTML = slotInner(forgeSel[1], 1);

  const both = stackA && stackB;
  const sameTier = both && ITEMS[stackA.item].tier === ITEMS[stackB.item].tier;
  const ok = both && sameTier && !forgeBusy;
  const fb = $('#forgeBtn');
  fb.disabled = !ok;
  fb.innerHTML = forgeBusy ? '🔨 두드리는 중…' : '⚒️ 모루에서 두드리기';
  $('#greatChance').textContent = Math.round(greatChance() * 100) + '%';
  $('#bagCountForge').textContent = `${bagUsed()}/${bagCap()}`;
  renderBag($('#bagGridForge'), 'forge');
}

function renderBag(container, mode) {
  if (!container) return;
  const sorted = [...state.bag].sort((a, b) => {
    const ta = ITEMS[a.item].tier, tb = ITEMS[b.item].tier;
    if (ta !== tb) return tb - ta;
    if (!!b.prefix !== !!a.prefix) return b.prefix ? 1 : -1;
    return ITEMS[a.item].name.localeCompare(ITEMS[b.item].name, 'ko');
  });
  const locked = mode === 'sell' && sell.stage !== 'idle';
  container.classList.toggle('locked', locked);
  if (sorted.length === 0) {
    container.innerHTML = '<div class="bag-empty">가방이 비었어요! 🏕️ 원정을 떠나 상자를 열어보세요.</div>';
    return;
  }
  container.innerHTML = sorted.map(s => {
    const def = ITEMS[s.item];
    const pdef = s.prefix ? PREFIX_MAP[s.prefix] : null;
    let selBadge = '';
    if (mode === 'forge') {
      const cnt = forgeSel.filter(x => x.key === s.key).length;
      if (cnt > 0) selBadge = `<span class="bag-sel">${cnt === 2 ? '2' : '1'}</span>`;
    }
    return `<button class="bag-item tier-${def.tier}${selBadge ? ' selected' : ''}${pdef ? ' awakened' : ''}" data-key="${s.key}"${pdef ? ` style="--pc:${pdef.color}"` : ''}>
      ${selBadge}${pdef ? '<span class="bag-prefix"></span>' : ''}
      <span class="bag-ic"><svg viewBox="0 0 64 64"><use href="#i-${def.icon}"/></svg></span>
      <span class="bag-name">${pdef ? pdef.name + ' ' : ''}${def.name}</span>
      ${s.n > 1 ? `<span class="bag-count">×${s.n}</span>` : ''}
    </button>`;
  }).join('');
}

function haggleChance() {
  if (!sell.customer) return 0;
  return clamp(0.55 + 0.05 * state.upg.haggle + sell.customer.haggle - 0.17 * sell.haggles, 0.08, 0.93);
}

function renderSell() {
  const stageEl = $('#sellStage'), actionsEl = $('#sellActions');
  if (!stageEl) return;

  if (sell.stage === 'idle' || !sell.itemId) {
    stageEl.innerHTML = `<div class="sell-empty">
      <div class="pedestal-empty">💰</div>
      <p>판매할 아이템을 아래 가방에서 골라<br>판매대에 올려보세요!</p>
    </div>`;
    actionsEl.innerHTML = `<div class="sell-hint">손님이 제시가를 부르면 <b>바로 팔거나</b> <b>🔥 가격을 더 불러</b> 보세요!</div>`;
    renderBag($('#bagGridSell'), 'sell');
    return;
  }

  const def = ITEMS[sell.itemId];
  const pdef = sell.prefix ? PREFIX_MAP[sell.prefix] : null;
  const cls = 'tier-' + def.tier;
  const cust = sell.customer;

  let customerHtml;
  if (cust) {
    const line = sell.stage === 'leave' ? cust.leave : sell.stage === 'sold' ? cust.accept : (sell.line || cust.hello[0]);
    customerHtml = `<div class="customer ${sell.stage}">
      <div class="cust-ava" style="--cc:${cust.color}">${cust.emoji}</div>
      <div class="cust-info">
        <div class="cust-name">${cust.name}</div>
        <div class="cust-bubble" id="custBubble">${line}</div>
      </div>
    </div>`;
  } else {
    customerHtml = `<div class="customer incoming">
      <div class="cust-ava" style="--cc:#6d5c84">🚶</div>
      <div class="cust-info"><div class="cust-name">손님이 오고 있어요…</div><div class="cust-bubble">두근두근… 어떤 값을 부를까?</div></div>
    </div>`;
  }

  let offerHtml;
  if (sell.stage === 'offer' || sell.stage === 'leave') {
    const bump = sell.bump ? ' bump' : '';
    offerHtml = `<div class="offer-box" id="offerBox"><span class="offer-label">제시가</span><b class="offer-num${bump}" id="offerNum">🪙 ${sell.offer.toLocaleString()}</b></div>`;
  } else if (sell.stage === 'incoming') {
    offerHtml = `<div class="offer-box dim"><span class="offer-label">제시가</span><b class="offer-num">…</b></div>`;
  } else {
    offerHtml = `<div class="offer-box sold"><b>🪙 +${sell.offer.toLocaleString()} 골드 획득!</b></div>`;
  }
  sell.bump = false;

  stageEl.innerHTML = `${customerHtml}
    <div class="pedestal">
      <div class="pedestal-glow ${cls}"></div>
      <div class="item-card pedestal-card ${cls} pop">
        ${pdef ? `<div class="prefix-tag" style="--pc:${pdef.color}">✦ ${pdef.name}</div>` : ''}
        <div class="card-ic"><svg viewBox="0 0 64 64"><use href="#i-${def.icon}"/></svg></div>
        <div class="card-tier">${TIER_NAME[def.tier]} ${def.kind}</div>
        <div class="card-name">${pdef ? pdef.name + ' ' : ''}${def.name}</div>
        <div class="card-price">시장가 🪙 ${priceOf(def, pdef).toLocaleString()}</div>
      </div>
      ${offerHtml}
    </div>`;

  if (sell.stage === 'offer') {
    const chance = Math.round(haggleChance() * 100);
    const noMore = sell.haggles >= 2;
    actionsEl.innerHTML = `
      <div class="sell-btns">
        <button class="btn-primary sell-now" id="btnSellNow">💰 바로 판매<small>${sell.offer.toLocaleString()} 골드 받기</small></button>
        <button class="btn-haggle" id="btnHaggle"${noMore ? ' disabled' : ''}>🔥 가격 더 부르기<small>${noMore ? '더는 안 받아줘요' : `성공률 ${chance}%`}</small></button>
      </div>
      <div class="sell-hint">흥정 성공 시 제시가 <b>+25~40%</b> · 실패하면 가격이 깎이거나 손님이 떠나요!</div>`;
  } else if (sell.stage === 'incoming') {
    actionsEl.innerHTML = `<div class="sell-hint">손님이 판매대를 살펴보고 있어요…</div>`;
  } else if (sell.stage === 'sold') {
    actionsEl.innerHTML = `<div class="sell-hint">거래 성사! 골드가 들어왔어요 ✨</div>`;
  } else {
    actionsEl.innerHTML = `<div class="sell-hint">손님이 떠났어요… 다음 손님을 불러보세요!</div>`;
  }
  renderBag($('#bagGridSell'), 'sell');
}

function renderUpgrade() {
  const box = $('#upgradeList');
  if (!box) return;
  box.innerHTML = UPGRADES.map(u => {
    const lvl = state.upg[u.id];
    const maxed = lvl >= u.max;
    const cost = upgCost(u, lvl);
    const afford = state.gold >= cost;
    return `<div class="upg-card${maxed ? ' maxed' : ''}">
      <div class="upg-ic">${u.icon}</div>
      <div class="upg-body">
        <div class="upg-name">${u.name} <span class="upg-lvl">Lv.${lvl}/${u.max}</span></div>
        <div class="upg-desc">${u.desc}</div>
        <div class="upg-eff">${u.eff(lvl)}${maxed ? '' : ` <span class="arr">→</span> <b>${u.eff(lvl + 1)}</b>`}</div>
      </div>
      <button class="upg-buy${(!maxed && !afford) ? ' off' : ''}" data-buy="${u.id}"${maxed ? ' disabled' : ''}>${maxed ? 'MAX' : `🪙 ${cost.toLocaleString()}`}</button>
    </div>`;
  }).join('');
}

function renderCodex() {
  if (!$('#codexTiers')) return;
  const c = codexCounts();
  $('#codexPct').textContent = c.pct + '%';
  $('#codexBarFill').style.width = c.pct + '%';
  $('#codexSub').textContent = `아이템 ${c.items}/${ITEM_LIST.length} · 접두사 ${c.prefs}/${PREFIXES.length}`;

  let html = '';
  for (let t = 6; t >= 1; t--) {
    const list = ITEMS_BY_TIER[t];
    const found = list.filter(d => state.codex.items[d.id]).length;
    html += `<div class="codex-block">
      <div class="codex-head"><span class="tier-badge tier-${t}">${TIER_NAME[t]}</span><span class="codex-cnt">${found}/${list.length}</span></div>
      <div class="codex-grid">${list.map(d => {
        const got = !!state.codex.items[d.id];
        return `<div class="codex-item tier-${t} ${got ? 'got' : 'locked'}">
          <span class="ci-ic"><svg viewBox="0 0 64 64"><use href="#i-${d.icon}"/></svg></span>
          <span class="ci-name">${got ? d.name : '???'}</span>
        </div>`;
      }).join('')}</div>
    </div>`;
  }
  $('#codexTiers').innerHTML = html;
  $('#codexPrefixes').innerHTML = PREFIXES.map(p => {
    const got = !!state.codex.prefixes[p.id];
    return `<div class="prefix-chip ${got ? 'got' : 'locked'}" style="--pc:${p.color}">
      <span class="pc-name">${got ? p.name : '???'}</span>
      <span class="pc-mult">${got ? '×' + p.mult.toFixed(1) : '🔒'}</span>
    </div>`;
  }).join('');

  const s = state.stats;
  $('#statsGrid').innerHTML = `
    <div class="stat"><span>개봉한 상자</span><b>${s.chests}개</b></div>
    <div class="stat"><span>합성 횟수</span><b>${s.forges}회</b></div>
    <div class="stat"><span>대성공</span><b>${s.greats}회</b></div>
    <div class="stat"><span>누적 판매</span><b>🪙 ${s.earned.toLocaleString()}</b></div>
    <div class="stat"><span>판매 건수</span><b>${s.sold}건</b></div>
    <div class="stat"><span>신화 탄생</span><b>${s.mythic}개</b></div>`;
}

function renderAll() {
  renderHud();
  renderExpedition();
  renderForge();
  renderSell();
  renderUpgrade();
  renderCodex();
}

/* ─────────────── 7. 화면 효과 헬퍼 ─────────────── */
function goldPulse() {
  const el = $('#goldPill');
  el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
}
function flashScreen(strength = 0.6) {
  const f = $('#flash');
  f.style.setProperty('--f', strength);
  f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
}
function bigCelebrate(tier) {
  flashScreen(tier >= 6 ? 1 : 0.75);
  const cx = window.innerWidth / 2, cy = window.innerHeight * 0.36;
  const colors = tier >= 6 ? ['#ffd24a', '#ff5a3c', '#fff3c4', '#ff9a3c'] : ['#ffd24a', '#fff3c4', '#ffb347'];
  fx.confetti(cx, cy, colors, 70);
  setTimeout(() => fx.confetti(cx, cy + 30, colors, 40), 190);
  if (tier >= 6) {
    const app = $('#app');
    app.classList.remove('quake'); void app.offsetWidth; app.classList.add('quake');
    setTimeout(() => app.classList.remove('quake'), 540);
  }
}
function dismissIntro() {
  if (!state.introDone) {
    state.introDone = true;
    saveState();
    $('#intro').hidden = true;
  }
}

/* ─────────────── 8. 탭 전환 ─────────────── */
function switchTab(id) {
  curTab = id;
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + id));
  document.querySelectorAll('.tabbtn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
  if (id === 'expedition') renderExpedition();
  else if (id === 'forge') renderForge();
  else if (id === 'sell') renderSell();
  else if (id === 'upgrade') renderUpgrade();
  else if (id === 'codex') renderCodex();
  const sc = document.querySelector('#tab-' + id + ' .tab-scroll');
  if (sc) sc.scrollTop = 0;
}

/* ─────────────── 9. 오버레이 ─────────────── */
function openOverlay(html, opts = {}) {
  overlayToken++;
  const ov = $('#overlay');
  $('#overlayPanel').innerHTML = html;
  ov.hidden = false;
  ov.dataset.ready = opts.ready === false ? '' : '1';
}
function closeOverlay() {
  overlayToken++;
  const ov = $('#overlay');
  ov.hidden = true;
  ov.dataset.ready = '';
  $('#overlayPanel').innerHTML = '';
  animBusy = false;
  forgeBusy = false;
  renderAll();
}
function onOverlayClick(e) {
  const t = e.target;
  const rc = t.closest('#revealClose');
  if (rc) { if (!rc.disabled) closeOverlay(); return; }
  if (t.closest('#cancelReset')) { closeOverlay(); return; }
  if (t.closest('#confirmReset')) { doReset(); return; }
  if (t.id === 'overlay' || t.classList.contains('overlay-backdrop')) {
    const ov = $('#overlay');
    if (ov.dataset.ready === '1' && !ov.querySelector('.confirm')) closeOverlay();
  }
}

/* ─────────────── 10. 원정 / 상자 ─────────────── */
function rollChestType() {
  const l = state.upg.luck;
  return weightedPickObj({
    wood: Math.max(18, 70 - 5 * l),
    iron: 22 + 2 * l,
    gold: 7 + 2 * l,
    mystic: 1 + l,
  });
}

function goExpedition() {
  if (Date.now() < expCdUntil) return;
  if (state.chests.length >= SHELF_MAX) { toast('상자 선반이 가득 찼어요! 먼저 상자를 열어주세요', 'warn'); Sound.fail(); return; }
  Sound.click(); Sound.whoosh();
  expCdUntil = Date.now() + EXP_CD_MS;
  renderExpButton();
  const token = ++expToken;
  setTimeout(() => {
    if (token !== expToken) return;
    if (state.chests.length >= SHELF_MAX) return;
    if (curTab !== 'expedition') return;
    const type = rollChestType();
    state.chests.push(type);
    saveState();
    renderHud();
    renderExpedition();
    Sound.thud();
    const emo = type === 'mystic' ? '🌌' : type === 'gold' ? '✨' : type === 'iron' ? '⚙️' : '🪵';
    toast(`${emo} ${CHESTS[type].name} 획득!`);
    const el = document.querySelector(`#chestShelf [data-chest-idx="${state.chests.length - 1}"]`);
    if (el) { el.classList.add('spawn'); fx.burstAt(el, ['#ffd24a', '#ff9a3c', '#fff3c4'], 10); }
  }, 640);
}

function openChest(idx) {
  if (animBusy) return;
  const type = state.chests[idx];
  if (!type) return;
  const chest = CHESTS[type];
  const count = randInt(chest.count[0], chest.count[1]);
  const rolls = [];
  for (let i = 0; i < count; i++) {
    const t = Number(weightedPickObj(chest.roll));
    const pool = ITEMS_BY_TIER[t];
    rolls.push(pool[randInt(0, pool.length - 1)]);
  }
  if (bagFree() < count) {
    toast(`가방이 ${count - bagFree()}칸 부족해요! 판매하거나 합성해 비워주세요`, 'warn');
    Sound.fail();
    return;
  }
  animBusy = true;
  state.chests.splice(idx, 1);
  state.stats.chests++;
  let maxTier = 0;
  const newFlags = rolls.map(def => {
    const isNew = !state.codex.items[def.id];
    state.codex.items[def.id] = true;
    addToBag(def.id, null);
    if (def.tier > maxTier) maxTier = def.tier;
    return isNew;
  });
  dismissIntro();
  saveState();
  renderAll();

  const cardsHtml = rolls.map((def, i) => {
    return `<div class="item-card tier-${def.tier}" style="animation-delay:${i * 110}ms">
      ${newFlags[i] ? '<div class="new-tag">NEW</div>' : ''}
      <div class="card-ic"><svg viewBox="0 0 64 64"><use href="#i-${def.icon}"/></svg></div>
      <div class="card-tier">${TIER_NAME[def.tier]} ${def.kind}</div>
      <div class="card-name">${def.name}</div>
      <div class="card-price">🪙 ${priceOf(def, null).toLocaleString()}</div>
    </div>`;
  }).join('');

  openOverlay(`<div class="reveal chest-reveal">
    <div class="reveal-beam beam-${type}"></div>
    <div class="reveal-chest ${chest.cls}"><svg viewBox="0 0 64 64"><use href="#i-chest"/></svg></div>
    <div class="reveal-title">${chest.name} 개봉!</div>
    <div class="reveal-cards" id="revealCards">${cardsHtml}</div>
    <button class="btn-primary big" id="revealClose" disabled>가방에 넣기 ✓</button>
  </div>`, { ready: false });

  const token = ++overlayToken;
  Sound.chestOpen(type);
  setTimeout(() => {
    if (token !== overlayToken) { animBusy = false; return; }
    const cards = document.getElementById('revealCards');
    if (cards) cards.classList.add('shown');
    const btn = document.getElementById('revealClose');
    if (btn) btn.disabled = false;
    $('#overlay').dataset.ready = '1';
    animBusy = false;
    if (maxTier >= 5) { Sound.reveal(maxTier); Sound.fanfare(maxTier); bigCelebrate(maxTier); }
    else Sound.reveal(maxTier);
  }, 620);
}

/* ─────────────── 11. 모루 합성 ─────────────── */
function pickForge(key) {
  if (forgeBusy) return;
  const stack = state.bag.find(s => s.key === key);
  if (!stack) return;
  const def = ITEMS[stack.item];
  if (def.tier >= 6) { toast('신화 등급은 이미 최고예요! 판매대에 올려보세요', 'warn'); return; }
  const already = forgeSel.filter(x => x.key === key).length;
  if (already > 0) {
    if (already < stack.n && forgeSel.length < 2) {
      /* 같은 스택에서 두 번째 한 개 더 선택 (예: ×2 아이템 둘 다 올리기) */
      forgeSel.push({ key });
    } else {
      forgeSel.splice(forgeSel.findIndex(x => x.key === key), 1);
    }
    Sound.click();
    renderForge();
    return;
  }
  if (forgeSel.length >= 2) { toast('이미 2개를 골랐어요. 바꾸려면 선택을 해제하세요', 'warn'); return; }
  if (forgeSel.length === 1) {
    const first = state.bag.find(s => s.key === forgeSel[0].key);
    if (!first) { forgeSel = []; renderForge(); return; }
    if (ITEMS[first.item].tier !== def.tier) {
      forgeSel = [{ key }];
      toast('같은 등급 2개를 골라야 해요!', 'warn');
      Sound.fail();
      renderForge();
      return;
    }
  }
  if (already + 1 > stack.n) { toast('같은 아이템이 1개뿐이라 2개로 못 골라요', 'warn'); return; }
  forgeSel.push({ key });
  Sound.click();
  renderForge();
}

function rollPrefix(tier, rnd = Math.random) {
  const boost = 1 + 0.3 * (tier - 1);
  const ws = PREFIXES.map((p, i) => p.w * (i >= 4 ? boost : 1));
  return PREFIXES[weightedIndex(ws, rnd)];
}

function rollForge(tier, rnd = Math.random) {
  const gc = Math.min(0.5, 0.10 + 0.02 * state.upg.flame);
  const great = rnd() < gc;
  const rt = Math.min(6, tier + (great ? 2 : 1));
  const pool = ITEMS_BY_TIER[rt];
  const def = pool[Math.floor(rnd() * pool.length)];
  let prefix = null;
  const prefixChance = great ? 1 : (rt === 6 ? 1 : Math.min(0.5, 0.07 + 0.02 * (tier - 1)));
  if (rnd() < prefixChance) prefix = rollPrefix(rt, rnd);
  return { def, prefix, great, rt, greatChance: gc };
}

function swingHammer(superSwing = false) {
  const h = $('#hammerSvg');
  h.classList.remove('swing', 'super');
  void h.offsetWidth;
  h.classList.add('swing');
  if (superSwing) h.classList.add('super');
}

function anvilAnchor() {
  const r = $('#forgeStage').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height * 0.5 };
}

async function doForge() {
  sanitizeForgeSel();
  if (forgeBusy || forgeSel.length !== 2) return;
  const stA = state.bag.find(s => s.key === forgeSel[0].key);
  const stB = state.bag.find(s => s.key === forgeSel[1].key);
  if (!stA || !stB) return;
  const tier = ITEMS[stA.item].tier;
  if (ITEMS[stB.item].tier !== tier) { toast('같은 등급 2개를 골라야 해요!', 'warn'); return; }
  if (tier >= 6) { toast('신화 등급은 이미 최고예요! 판매대에 올려보세요', 'warn'); return; }

  forgeBusy = true;
  renderForge();
  const stage = $('#forgeStage');
  const anchor = anvilAnchor();

  /* 재료 소모 */
  removeFromBag(forgeSel[0].key, 1);
  removeFromBag(forgeSel[1].key, 1);
  const res = rollForge(tier);
  forgeSel = [];

  state.stats.forges++;
  if (res.great) state.stats.greats++;
  if (res.rt === 6) state.stats.mythic++;
  const isNew = !state.codex.items[res.def.id];
  state.codex.items[res.def.id] = true;
  let prefixNew = false;
  if (res.prefix) {
    prefixNew = !state.codex.prefixes[res.prefix.id];
    state.codex.prefixes[res.prefix.id] = true;
  }
  addToBag(res.def.id, res.prefix ? res.prefix.id : null);
  dismissIntro();
  saveState();

  /* 두드리는 연출 — 3번 타격 + 최종 강타 */
  stage.classList.add('hot');
  for (let i = 0; i < 3; i++) {
    swingHammer(false);
    await sleep(92);
    Sound.clang(1 + i * 0.05, 0.75 + i * 0.12);
    fx.sparks(anchor.x, anchor.y, { count: 14 + i * 6, tier: res.rt, power: 0.9 });
    stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake');
    await sleep(132);
  }
  swingHammer(true);
  await sleep(96);
  Sound.clang(0.8, 1.35);
  fx.sparks(anchor.x, anchor.y, { count: res.great ? 74 : 44, tier: res.rt, power: 1.5 });
  flashScreen(res.rt >= 5 ? 0.95 : (res.great ? 0.6 : 0.4));
  stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake');
  await sleep(260);
  stage.classList.remove('hot', 'shake');
  forgeBusy = false;

  renderAll();
  showForgeResult(res, isNew, prefixNew);
  if (res.rt >= 5) { Sound.fanfare(res.rt); bigCelebrate(res.rt); }
  else if (res.great || res.prefix) Sound.greatChime();
}

function showForgeResult(res, isNew, prefixNew) {
  const def = res.def, p = res.prefix, rt = res.rt;
  const cls = 'tier-' + rt;
  const price = priceOf(def, p);
  const head = res.great ? '✨ 대성공! 2단계 도약! ✨' : (p ? '⚡ 각성 성공!' : '🔨 합성 성공!');
  const bits = [];
  if (res.great) bits.push(`${TIER_NAME[Math.max(1, rt - 2)]} 2개 → ${TIER_NAME[rt]} 등급으로 두 칸 도약!`);
  else bits.push(`${TIER_NAME[rt]} 등급 탄생!`);
  if (p) bits.push(`접두사 「${p.name}」 각성 · 가격 ×${p.mult.toFixed(1)}`);
  if (isNew) bits.push('장비 도감 NEW 등록!');
  if (prefixNew) bits.push('접두사 도감 NEW 등록!');

  openOverlay(`<div class="reveal forge-result ${res.great ? 'great' : ''}">
    <div class="reveal-beam ${cls}"></div>
    <div class="result-head">${head}</div>
    <div class="item-card big ${cls} pop">
      ${p ? `<div class="prefix-tag" style="--pc:${p.color}">✦ ${p.name}</div>` : ''}
      ${isNew ? '<div class="new-tag">NEW</div>' : ''}
      <div class="card-ic"><svg viewBox="0 0 64 64"><use href="#i-${def.icon}"/></svg></div>
      <div class="card-tier">${TIER_NAME[rt]} ${def.kind}</div>
      <div class="card-name">${p ? p.name + ' ' : ''}${def.name}</div>
      <div class="card-price">🪙 ${price.toLocaleString()}</div>
    </div>
    <p class="result-sub">${bits.join(' · ')}</p>
    <button class="btn-primary big" id="revealClose">가방에 넣기 ✓</button>
  </div>`, { ready: true });
}

/* ─────────────── 12. 판매 / 흥정 ─────────────── */
function pickCustomer(tier) {
  const base = [34, 26, 20, 16, 12, 10, 8, 6];
  const ws = base.map((w, i) => w * (1 + i * (tier - 1) * 0.14));
  return CUSTOMERS[weightedIndex(ws)];
}

function pickSellItem(key) {
  if (sell.stage !== 'idle') return;
  const stack = state.bag.find(s => s.key === key);
  if (!stack) return;
  sell = freshSell();
  sell.stage = 'incoming';
  sell.key = key;
  sell.itemId = stack.item;
  sell.prefix = stack.prefix;
  Sound.click();
  renderSell();
  const sc = document.querySelector('#tab-sell .tab-scroll');
  if (sc) sc.scrollTop = 0;

  const token = ++sellToken;
  setTimeout(() => {
    if (token !== sellToken || sell.stage !== 'incoming') return;
    const def = ITEMS[sell.itemId];
    const pdef = sell.prefix ? PREFIX_MAP[sell.prefix] : null;
    const cust = pickCustomer(def.tier);
    const base = priceOf(def, pdef);
    const offer = Math.max(1, Math.round(base * cust.factor * (0.94 + Math.random() * 0.12)));
    sell.customer = cust;
    sell.offer = offer;
    sell.stage = 'offer';
    sell.line = randPick(cust.hello);
    Sound.customer();
    renderSell();
  }, 700);
}

function sellNow() {
  if (sell.stage !== 'offer') return;
  const stack = state.bag.find(s => s.key === sell.key);
  if (!stack) { sell = freshSell(); renderSell(); return; }
  const amount = sell.offer;
  state.gold += amount;
  state.stats.earned += amount;
  state.stats.sold++;
  removeFromBag(sell.key, 1);
  sell.stage = 'sold';
  sell.line = sell.customer.accept;
  Sound.coin();
  goldPulse();
  const offerEl = $('#offerNum');
  if (offerEl) {
    const r = offerEl.getBoundingClientRect();
    fx.coins(r.left + r.width / 2, r.top + r.height / 2, 16);
  }
  saveState();
  renderAll();
  toast(`🪙 +${amount.toLocaleString()} 골드!`);
  const token = ++sellToken;
  setTimeout(() => {
    if (token === sellToken && sell.stage === 'sold') { sell = freshSell(); renderSell(); }
  }, 1000);
}

function haggle() {
  if (sell.stage !== 'offer') return;
  const cust = sell.customer;
  if (!cust || sell.haggles >= 2) return;
  const chance = haggleChance();
  if (Math.random() < chance) {
    const inc = 0.25 + Math.random() * 0.15;
    sell.offer = Math.round(sell.offer * (1 + inc));
    sell.haggles++;
    sell.bump = true;
    sell.line = randPick(cust.ok);
    Sound.haggleOk();
    const el = $('#offerNum');
    if (el) {
      const r = el.getBoundingClientRect();
      fx.sparks(r.left + r.width / 2, r.top + r.height / 2, { count: 24, tier: 5, power: 0.9 });
    }
    renderSell();
    toast(`🔥 흥정 성공! +${Math.round(inc * 100)}% → ${sell.offer.toLocaleString()} 골드`);
  } else {
    const leaveChance = 0.45 + 0.12 * sell.haggles;
    Sound.haggleFail();
    if (Math.random() < leaveChance) {
      sell.stage = 'leave';
      sell.line = cust.leave;
      renderSell();
      toast('💨 흥정 실패… 손님이 떠났어요', 'warn');
      const token = ++sellToken;
      setTimeout(() => {
        if (token === sellToken && sell.stage === 'leave') { sell = freshSell(); renderSell(); }
      }, 1150);
    } else {
      const cut = 0.82 + Math.random() * 0.08;
      sell.offer = Math.max(1, Math.round(sell.offer * cut));
      sell.haggles++;
      sell.bump = true;
      sell.line = randPick(cust.bad);
      renderSell();
      toast(`😤 흥정 실패… 제시가가 ${sell.offer.toLocaleString()} 골드로 내려갔어요`, 'warn');
    }
  }
}

/* ─────────────── 13. 업그레이드 ─────────────── */
function buyUpgrade(id) {
  const u = UPGRADE_MAP[id];
  if (!u) return;
  const lvl = state.upg[id];
  if (lvl >= u.max) return;
  const cost = upgCost(u, lvl);
  if (state.gold < cost) { toast(`골드가 ${ (cost - state.gold).toLocaleString() } 부족해요!`, 'warn'); Sound.fail(); return; }
  const btn = document.querySelector(`[data-buy="${id}"]`);
  state.gold -= cost;
  state.upg[id] = lvl + 1;
  if (id === 'auto') state.lastAuto = Date.now();
  Sound.upgrade();
  goldPulse();
  if (btn) {
    const r = btn.getBoundingClientRect();
    fx.sparks(r.left + r.width / 2, r.top + r.height / 2, { count: 22, tier: 5, power: 0.9 });
  }
  saveState();
  renderAll();
  toast(`${u.icon} ${u.name} Lv.${lvl + 1} 달성!`);
}

/* ─────────────── 14. 초기화 ─────────────── */
function askReset() {
  Sound.click();
  openOverlay(`<div class="confirm">
    <div class="confirm-ic">🗑️</div>
    <h3>처음부터 다시 시작할까요?</h3>
    <p>모은 골드, 가방, 도감, 강화 기록이<br>모두 사라져요.</p>
    <div class="confirm-btns">
      <button class="btn-ghost" id="cancelReset">취소</button>
      <button class="btn-danger" id="confirmReset">초기화</button>
    </div>
  </div>`, { ready: true });
}

function doReset() {
  const keepSound = state.sound;
  state = freshState();
  state.sound = keepSound;
  state.introDone = false;
  forgeSel = [];
  forgeBusy = false;
  sell = freshSell();
  sellToken++;
  expCdUntil = 0;
  expToken++;
  saveState();
  closeOverlay();
  Sound.setEnabled(state.sound);
  renderAll();
  toast('처음부터 다시 시작합니다! ✨');
}

function toggleSound() {
  state.sound = !state.sound;
  Sound.setEnabled(state.sound);
  if (state.sound) Sound.click();
  saveState();
  renderHud();
}

/* ─────────────── 15. 주기 tick (원정 쿨타임 / 자동 원정) ─────────────── */
function tick() {
  const now = Date.now();
  if (expCdUntil > 0) {
    if (now >= expCdUntil) { expCdUntil = 0; if (curTab === 'expedition') renderExpButton(); }
    else if (curTab === 'expedition') renderExpButton();
  }
  if (state.upg.auto > 0) {
    const iv = autoIntervalMs(state.upg.auto);
    if (now - state.lastAuto >= iv) {
      state.lastAuto = now;
      if (state.chests.length < SHELF_MAX) {
        const type = rollChestType();
        state.chests.push(type);
        saveState();
        renderHud();
        if (curTab === 'expedition') renderExpedition();
        toast(`⛏️ 견습 대장장이: ${CHESTS[type].name} 획득!`, 'auto');
        Sound.thud();
      }
    }
  }
}

/* ─────────────── 16. 이벤트 바인딩 / 시작 ─────────────── */
function bindEvents() {
  $('#tabbar').addEventListener('click', e => {
    const b = e.target.closest('.tabbtn');
    if (!b) return;
    Sound.click();
    switchTab(b.dataset.tab);
  });
  $('#expBtn').addEventListener('click', goExpedition);
  $('#chestShelf').addEventListener('click', e => {
    const b = e.target.closest('.chest-card');
    if (!b) return;
    Sound.click();
    openChest(Number(b.dataset.chestIdx));
  });
  $('#bagGridForge').addEventListener('click', e => {
    const b = e.target.closest('.bag-item');
    if (!b) return;
    pickForge(b.dataset.key);
  });
  $('#bagGridSell').addEventListener('click', e => {
    const b = e.target.closest('.bag-item');
    if (!b) return;
    pickSellItem(b.dataset.key);
  });
  $('#slotA').addEventListener('click', () => {
    if (forgeBusy) return;
    if (forgeSel.length >= 1) { forgeSel.splice(0, 1); Sound.click(); renderForge(); }
  });
  $('#slotB').addEventListener('click', () => {
    if (forgeBusy) return;
    if (forgeSel.length >= 2) { forgeSel.splice(1, 1); Sound.click(); renderForge(); }
  });
  $('#forgeBtn').addEventListener('click', doForge);
  $('#sellActions').addEventListener('click', e => {
    if (e.target.closest('#btnSellNow')) sellNow();
    else if (e.target.closest('#btnHaggle')) haggle();
  });
  $('#upgradeList').addEventListener('click', e => {
    const b = e.target.closest('.upg-buy');
    if (!b || b.disabled) return;
    buyUpgrade(b.dataset.buy);
  });
  $('#resetBtn').addEventListener('click', askReset);
  $('#introClose').addEventListener('click', () => { Sound.click(); dismissIntro(); });
  $('#soundBtn').addEventListener('click', toggleSound);
  $('#overlay').addEventListener('click', onOverlayClick);
  document.addEventListener('keydown', e => {
    const ov = $('#overlay');
    if (e.key === 'Escape' && !ov.hidden && ov.dataset.ready === '1' && !ov.querySelector('.confirm')) closeOverlay();
  });
  document.addEventListener('pointerdown', () => Sound.unlock(), { once: true, passive: true });
}

function init() {
  fx.start();
  Sound.setEnabled(state.sound);
  bindEvents();
  renderAll();
  setInterval(tick, 200);
}

/* 디버그/검증용 훅 (게임 동작에는 영향 없음) */
window.__forge = {
  get state() { return state; },
  rollForge, rollPrefix, priceOf, rollChestType, haggleChance, greatChance, upgCost,
  ITEM_LIST, PREFIXES, UPGRADES, CHESTS,
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
