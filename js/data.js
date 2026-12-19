'use strict';
/* ═══════════════════════════════════════════════════════════════
   데이터 — 30종 캐릭터 · 시너지 · 장비 · 스테이지 · 투기장
   ═══════════════════════════════════════════════════════════════ */

const RAR = [
  { name: '일반', col: '#c3c9d6' },
  { name: '고급', col: '#5fd36a' },
  { name: '희귀', col: '#4f9dff' },
  { name: '영웅', col: '#b26bf0' },
  { name: '전설', col: '#ffc63f' },
  { name: '신화', col: '#ff6a3d' }
];
const WTYPE = {
  sword: { id: 'sword', name: '한손검' },
  great: { id: 'great', name: '대검' },
  dagger: { id: 'dagger', name: '단검' },
  axe: { id: 'axe', name: '도끼' },
  spear: { id: 'spear', name: '창' },
  hammer: { id: 'hammer', name: '망치' },
  bow: { id: 'bow', name: '활' },
  staff: { id: 'staff', name: '지팡이' },
  gun: { id: 'gun', name: '총기' },
  orb: { id: 'orb', name: '오브' }
};
const WKEYS = Object.keys(WTYPE);
const PREFIX = ['불타는', '폭풍의', '광기의', '태초의', '심연의', '성스러운', '서릿발', '피의', '용암의', '별빛의', '황혼의', '서약의'];

const TAGS = {
  수호: { col: '#8fd0ff', tiers: [2, 4], desc: ['아군 전체 받는 피해 -8%', '받는 피해 -16%, 최대 체력 +10%'] },
  검사: { col: '#ff9a7a', tiers: [2, 4], desc: ['공격 속도 +10%', '공격 속도 +22%, 공격력 +10%'] },
  마법: { col: '#c39bff', tiers: [2, 4], desc: ['마법 피해 +20%', '마법 피해 +45%'] },
  궁수: { col: '#9fe08a', tiers: [2, 4], desc: ['원거리 공격력 +15%', '원거리 공격력 +35%'] },
  성역: { col: '#ffe27a', tiers: [2, 4], desc: ['받는 피해 -6%, 회복량 +20%', '받는 피해 -12%, 회복량 +40%'] },
  그림자: { col: '#b0b8d8', tiers: [2, 4], desc: ['치명타 +12%', '치명타 +26%, 공격속도 +8%'] },
  사제: { col: '#ffd6ea', tiers: [2], desc: ['회복량 +30%'] },
  단련: { col: '#ffb86a', tiers: [2], desc: ['장비 공격력 +12%'] }
};

/* ══════════ 공명 등급 (E → SSS) ══════════ */
/* E → D → C → B → A → S → SS → SSS → SSS+ */
const GRADES = [
  { l: 'E', col: '#9a9aa8', mul: 1.00 },
  { l: 'D', col: '#8fdc6a', mul: 1.12 },
  { l: 'C', col: '#4fb7ff', mul: 1.24 },
  { l: 'B', col: '#b26bf0', mul: 1.38 },
  { l: 'A', col: '#ffc63f', mul: 1.54 },
  { l: 'S', col: '#ff6a3d', mul: 1.72 },
  { l: 'SS', col: '#ff3a8a', mul: 1.90 },
  { l: 'SSS', col: '#fff0a0', mul: 2.10 },
  { l: 'SSS+', col: '#8ff7ff', mul: 2.32 }
];
const GRADE_W = [33, 26, 19, 12, 6.4, 2.5, 0.5, 0.07, 0.02];   // 영입 확률(%)
function rollGrade() {
  const total = GRADE_W.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < GRADE_W.length; i++) { r -= GRADE_W[i]; if (r <= 0) return i; }
  return 0;
}

/* ══════════ 성격 · 특성 (R9 — 영웅마다 소폭 스탯 보정, 8종) ══════════
   필드 의미: atkMul/hpMul/speedMul/haste/manaMul/healMul = 배율(1 기준), dmgTakenMul = 받는 피해 배율(0.97 = -3%), critAdd/dropAdd = 가산 */
const TRAITS = {
  reckless: { id: 'reckless', name: '저돌적', col: '#ff8a6a', desc: '공격력 +6% · 받는 피해 +3%', atkMul: 1.06, dmgTakenMul: 1.03, line: '한 방 더!' },
  fortress: { id: 'fortress', name: '철벽', col: '#8fd0ff', desc: '최대 체력 +8% · 받는 피해 -3%', hpMul: 1.08, dmgTakenMul: 0.97, line: '내가 버틴다!' },
  swift: { id: 'swift', name: '재빠름', col: '#8fdc6a', desc: '공격 속도 +6% · 이동 속도 +5%', haste: 1.06, speedMul: 1.05, line: '따라올 수 있겠어?' },
  lucky: { id: 'lucky', name: '행운아', col: '#ffe27a', desc: '치명타 +5% · 드롭 확률 +4%', critAdd: 0.05, dropAdd: 0.04, line: '오늘 운 좋은데?' },
  sage: { id: 'sage', name: '명석함', col: '#8ff7ff', desc: '쿨타임 -5% · 마나 획득 +8%', haste: 1.05, manaMul: 1.08, line: '약점이 보인다.' },
  kind: { id: 'kind', name: '다정함', col: '#ffb0d0', desc: '회복량 +12% · 최대 체력 +4%', healMul: 1.12, hpMul: 1.04, line: '다들 무사하죠?' },
  calm: { id: 'calm', name: '침착함', col: '#c8d2e2', desc: '받는 피해 -2% · 쿨타임 -3%', dmgTakenMul: 0.98, haste: 1.03, line: '침착하게 가자.' },
  greedy: { id: 'greedy', name: '욕심쟁이', col: '#ffc63f', desc: '드롭 확률 +6% · 치명타 +2%', dropAdd: 0.06, critAdd: 0.02, line: '보물은 내 거다!' }
};
const TRAIT_ORDER = ['reckless', 'fortress', 'swift', 'lucky', 'sage', 'kind', 'calm', 'greedy'];
const TRAIT_SAYS = ['단장님! 저만 믿으세요!', '오늘도 이깁시다!', '한 방 더!', '돌격이다!', '함께면 이겨요!', '내 활약을 보여주겠어!', '물러서지 않는다!', '가자, 용병단!'];
function traitDef(id) { return (typeof id === 'string' && TRAITS[id]) || null; }
/* 신규 · 기존(특성 없는) 영웅에게 deterministic 하게 배정 — 30종에 8종이 고르게 퍼지도록 */
function traitDefaultFor(charId) {
  let idx = -1;
  for (let i = 0; i < CHARS.length; i++) if (CHARS[i].id === charId) { idx = i; break; }
  if (idx < 0) idx = String(charId).length;
  return TRAIT_ORDER[(idx * 3 + 5) % TRAIT_ORDER.length];
}
function traitMods(id) {
  const t = traitDef(id) || {};
  return {
    atkMul: t.atkMul || 1, hpMul: t.hpMul || 1, dmgTakenMul: t.dmgTakenMul || 1,
    haste: t.haste || 1, critAdd: t.critAdd || 0, dropAdd: t.dropAdd || 0,
    manaMul: t.manaMul || 1, healMul: t.healMul || 1, speedMul: t.speedMul || 1
  };
}

/* ══════════ 용병단 리그 (R9 — 스테이지 연동 5단계) ══════════
   best(최고 도달 스테이지)로 승급: 브론즈 1~9 → 실버 10~19 → 골드 20~29 → 플래티넘 30~39 → 챔피언스 40~49(+정상) */
const LEAGUES = [
  { id: 'bronze', name: '브론즈 리그', short: '브론즈', col: '#c98a5a', from: 1, to: 9 },
  { id: 'silver', name: '실버 리그', short: '실버', col: '#c8d2e2', from: 10, to: 19 },
  { id: 'gold', name: '골드 리그', short: '골드', col: '#ffd76a', from: 20, to: 29 },
  { id: 'platinum', name: '플래티넘 리그', short: '플래티넘', col: '#8ff7ff', from: 30, to: 39 },
  { id: 'champions', name: '챔피언스 리그', short: '챔피언스', col: '#ff8a5a', from: 40, to: 49 }
];
function leagueOf(best) {
  best = Math.max(1, Math.floor(best || 1));
  let idx = 0;
  for (let i = 0; i < LEAGUES.length; i++) if (best >= LEAGUES[i].from) idx = i;
  const L = LEAGUES[idx];
  const span = L.to - L.from + 1;
  const pos = Math.min(span, best - L.from + 1);
  const rank = span - pos + 1;                       // 1위 = 승격(또는 정상) 직전
  const next = LEAGUES[idx + 1] || null;
  const nextBest = next ? next.from : null;
  const need = next ? Math.max(0, nextBest - best) : 0;
  const top = !next && best >= L.to;
  const progress = next ? Math.max(0, Math.min(1, (best - L.from) / (nextBest - L.from))) : 1;
  return {
    index: idx, id: L.id, name: L.name, short: L.short, col: L.col,
    from: L.from, to: L.to, span, best, pos, rank, rankTotal: span,
    next: next ? { id: next.id, name: next.name, short: next.short, col: next.col, from: next.from } : null,
    nextBest, need, top, progress
  };
}
function leagueText(L) {
  return L.name + ' ' + L.rank + '위' + (L.next ? (' · 승격 S' + L.nextBest + ' (' + L.next.short + ')') : ' · 최고 등급');
}
const PAL = o => Object.assign({
  k: '#14111c', H: '#c8d2e2', h: '#8a94a8', P: '#3f6c9e', p: '#274a72',
  M: '#c8d2e2', m: '#8c98ac', B: '#4a5a74', b: '#33405a', l: '#6a7c98',
  G: '#e8b64c', C: '#3f6c9e', c: '#274a72', E: '#20304a', f: '#c98f68', F: '#f2c49b', O: '#2a3040'
}, o || {});

/* ══════════ 30종 ══════════ */
const CHARS = [
  /* ── 기사·검사 ── */
  {
    id: 'wanderer', name: '붉은 망토 검사', role: '전사', tag: '검사', weapon: 'sword', pk: 'double',
    hp: 250, atk: 23, range: 16, cd: 0.72, speed: 40, row: 'front',
    pal: PAL({ H: '#6f2a2a', h: '#4a1b1e', P: '#8c3131', p: '#5c1f22', M: '#3a3348', m: '#262033', C: '#d33b3b', c: '#992626', G: '#d9a441' }),
    look: { hood: '#4a1b1e', cape: '#d33b3b', shoulders: '#3a3348' },
    passive: { name: '질풍', desc: '공격 속도 +20%, 25% 확률로 2연격' }, ult: { name: '섬광 연참' }
  },
  {
    id: 'dragonKnight', name: '용기사', role: '전사', tag: '검사', weapon: 'spear', pk: 'scales',
    hp: 300, atk: 25, range: 18, cd: 0.85, speed: 30, row: 'front',
    pal: PAL({ H: '#3f7a6a', h: '#2a5a4a', P: '#2e6a5a', p: '#1e4a3e', M: '#8fd0a0', m: '#5a8a6a', C: '#1e4a3e', c: '#143428', G: '#c8e8a0', B: '#3a5a4a' }),
    look: { helm: '#3f7a6a', hornHelm: '#c8e8a0', cape: '#2e6a5a', armorTrim: '#9fe0b0', tail: '#4a8a6a' },
    passive: { name: '용의 비늘', desc: '받는 피해 12% 감소' }, ult: { name: '용창 돌격' }
  },
  {
    id: 'twinBlade', name: '쌍검 블레이드', role: '암살자', tag: '그림자', weapon: 'dagger', pk: 'double',
    hp: 225, atk: 26, range: 15, cd: 0.62, speed: 48, row: 'front',
    pal: PAL({ H: '#2a2a40', h: '#1a1a2c', P: '#4a4a6a', p: '#2e2e46', M: '#c8d2e2', m: '#8c98ac', C: '#c04a4a', c: '#8a2a2a', G: '#e8e0d0' }),
    look: { hood: '#2a2a40', twin: '#c8d2e2', scarf: '#c04a4a', shoulders: '#4a4a6a' },
    passive: { name: '쌍검 난무', desc: '35% 확률로 추가타, 이동속도 +15%' }, ult: { name: '십자 참격' }
  },
  {
    id: 'desertAssassin', name: '사막 암살자', role: '암살자', tag: '그림자', weapon: 'dagger', pk: 'crit',
    hp: 215, atk: 28, range: 14, cd: 0.66, speed: 46, row: 'front',
    pal: PAL({ H: '#c8a050', h: '#9a7530', P: '#e0c890', p: '#b09a68', M: '#8a6a3a', m: '#5a4520', C: '#c8a050', c: '#8a6a30', G: '#ffe27a', E: '#8a6a30' }),
    look: { turban: '#c8a050', mask: '#3a2a2a', veil: '#e0c890', cape: '#c8a050', twin: '#e8e0d0' },
    passive: { name: '모래 은신', desc: '치명타 +18%' }, ult: { name: '모래 칼날' }
  },
  {
    id: 'bard', name: '음유시인', role: '사제', tag: '사제', weapon: 'orb', pk: 'song',
    hp: 205, atk: 12, range: 58, cd: 1.25, speed: 26, row: 'back',
    pal: PAL({ H: '#5a3a8a', h: '#3a245a', P: '#7a52a8', p: '#52367a', M: '#c8a050', m: '#8a6a30', C: '#e8434a', c: '#a82a2a', G: '#ffe27a', E: '#ffe9a0' }),
    look: { hood: '#5a3a8a', feather: '#e8434a', book: '#b06a3a', cape: '#52367a' },
    passive: { name: '용기의 노래', desc: '아군 전체 공격력 +8%' }, ult: { name: '대합창' }
  },
  {
    id: 'dragonborn', name: '드래곤본', role: '전사', tag: '검사', weapon: 'great', pk: 'breath',
    hp: 310, atk: 24, range: 17, cd: 0.9, speed: 28, row: 'front',
    pal: PAL({ H: '#4a7a5a', h: '#2e5a3e', P: '#6a9a6a', p: '#456a48', M: '#9fe0b0', m: '#5a8a6a', C: '#2e4a34', c: '#1e3424', G: '#ffe27a', E: '#ffd35a' }),
    look: { dragonHorns: '#c8e8a0', tail: '#4a8a6a', shoulders: '#6a9a6a', armorTrim: '#9fe0b0', cape: '#2e4a34' },
    passive: { name: '용의 숨결', desc: '5초마다 전방에 화염 숨결' }, ult: { name: '용의 포효' }
  },
  {
    id: 'pirateCaptain', name: '해적 선장', role: '전사', tag: '검사', weapon: 'axe', pk: 'loot',
    hp: 285, atk: 24, range: 16, cd: 0.8, speed: 34, row: 'front',
    pal: PAL({ H: '#2a2030', h: '#1a1420', P: '#8a2a2a', p: '#5a1a1a', M: '#c8a050', m: '#8a6a30', C: '#2a2030', c: '#181020', G: '#e0b04a', B: '#3a2a20' }),
    look: { pirate: '#2a2030', cape: '#8a2a2a', gun: '#5a5a6a', shoulders: '#3a2a20', eyeGlow: '#ffd35a' },
    passive: { name: '약탈', desc: '골드 획득 +50%' }, ult: { name: '현상금 사냥' }
  },
  /* ── 탱커·거신 ── */
  {
    id: 'guardian', name: '철벽 중장갑병', role: '탱커', tag: '수호', weapon: 'sword', pk: 'taunt',
    hp: 380, atk: 13, range: 15, cd: 1.05, speed: 22, row: 'front',
    pal: PAL({ H: '#a8b4cc', h: '#6f7c96', P: '#3f6c9e', p: '#274a72', M: '#c8d2e2', m: '#8c98ac', C: '#274a72', c: '#1a3050' }),
    look: { helm: '#a8b4cc', plume: '#8fd0ff', shield: '#5f8fc0', cape: '#274a72', shoulders: '#c8d2e2', armorTrim: '#8fd0ff' },
    passive: { name: '철벽', desc: '받는 피해 20% 감소, 적의 표적이 되기 쉽다' }, ult: { name: '방패 강타' }
  },
  {
    id: 'paladin', name: '황금 성기사', role: '성기사', tag: '성역', weapon: 'great', pk: 'aura',
    hp: 330, atk: 19, range: 16, cd: 0.95, speed: 26, row: 'front',
    pal: PAL({ H: '#f2c14e', h: '#b0812c', P: '#f4f0e2', p: '#c8c2b0', M: '#e4dfd0', m: '#a9a390', C: '#e9e2cf', c: '#b6ad97', G: '#ffe07a' }),
    look: { helm: '#f2c14e', hornHelm: '#ffe27a', cape: '#e9e2cf', halo: '#fff7c0', shoulders: '#fff0b0' },
    passive: { name: '황금의 가호', desc: '아군 전체 받는 피해 5% 감소' }, ult: { name: '심판의 빛' },
    hint: '전설의 빛을 두른 자가 왕좌를 베면',
    hidden: {
      name: '성역의 심판관', desc: '받는 피해 -12%, 궁극기 피해 +40%',
      pal: { H: '#fff0b0', P: '#ffffff', M: '#ffffff', C: '#fff8e0', G: '#fff7c0' },
      look: { helm: '#fff0b0', hornHelm: '#fff7c0', cape: '#fff8e0', halo: '#fff7c0', shoulders: '#fff8e0' }, aura: '#fff2a0'
    }
  },
  {
    id: 'smith', name: '강철 대장', role: '전사', tag: '단련', weapon: 'hammer', pk: 'forge',
    hp: 305, atk: 21, range: 15, cd: 0.92, speed: 28, row: 'front',
    pal: PAL({ H: '#cfd8e6', h: '#8f9db4', P: '#d93b3b', p: '#a8262c', M: '#5d6f90', m: '#3f4d68', G: '#f2c14e', C: '#c23a3a' }),
    look: { helm: '#cfd8e6', plume: '#d93b3b', apron: '#8a4a30', shoulders: '#5d6f90' },
    passive: { name: '단련의 힘', desc: '아군 전체 장비 공격력 +8%' }, ult: { name: '불꽃 분쇄' },
    hint: '강철이 천 번 불에 달궈지면',
    hidden: {
      name: '신화 대장군', desc: '공격력 +20%, 합성 대성공 확률 +10%',
      pal: { H: '#ffd35a', P: '#ffdd66', p: '#c2902a', M: '#b23a2a', m: '#7a2220', G: '#fff0a0' },
      look: { helm: '#ffd35a', plume: '#ffd35a', hornHelm: '#ffe27a', apron: '#7a2a20', shoulders: '#b23a2a' }, aura: '#ffc63f'
    }
  },
  {
    id: 'stoneGolem', name: '바위 골렘', role: '탱커', tag: '수호', weapon: 'hammer', pk: 'stone',
    hp: 470, atk: 15, range: 15, cd: 1.25, speed: 16, row: 'front',
    pal: PAL({ H: '#6a6a62', h: '#4a4a44', P: '#7a7a70', p: '#5a5a52', M: '#8a8a7a', m: '#5a5a50', C: '#4a4a44', c: '#3a3a34', G: '#ffd35a', E: '#ffd35a' }),
    look: { robotHead: '#5a5a52', shoulders: '#7a7a70', shell: '#5a5a52', eyeGlow: '#ffd35a' },
    passive: { name: '거신', desc: '최대 체력 +40%, 이동이 느리다' }, ult: { name: '대지 강타' }
  },
  {
    id: 'abyssWarden', name: '심연 수호자', role: '탱커', tag: '수호', weapon: 'great', pk: 'abyss',
    hp: 360, atk: 17, range: 16, cd: 1.0, speed: 24, row: 'front',
    pal: PAL({ H: '#2a2a40', h: '#1a1a2c', P: '#3a2a5a', p: '#241a3a', M: '#7a5ab0', m: '#4a3a6a', C: '#241a3a', c: '#160f22', G: '#b26bf0', E: '#d38bff' }),
    look: { helm: '#2a2a40', hornHelm: '#7a5ab0', cape: '#241a3a', shield: '#3a2a5a', eyeGlow: '#d38bff', shoulders: '#4a3a6a' },
    passive: { name: '심연의 갑주', desc: '체력 30% 이하일 때 받는 피해 -30%' }, ult: { name: '심연의 손아귀' }
  },
  {
    id: 'clockwork', name: '태엽 로봇', role: '탱커', tag: '수호', weapon: 'hammer', pk: 'repair',
    hp: 350, atk: 16, range: 15, cd: 1.1, speed: 20, row: 'front',
    pal: PAL({ H: '#8a8a7a', h: '#6a6a5a', P: '#b0b0a0', p: '#7a7a6a', M: '#d0d0c0', m: '#8a8a7a', C: '#6a6a5a', c: '#4a4a44', G: '#ffd35a', E: '#8ff7ff' }),
    look: { robotHead: '#8a8a7a', mechAnt: '#9fe8ff', shoulders: '#b0b0a0', armorTrim: '#ffd35a', eyeGlow: '#8ff7ff' },
    passive: { name: '태엽 장치', desc: '6초마다 스스로 수리한다' }, ult: { name: '기관 과부하' }
  },
  /* ── 엘프·성녀·무희 ── */
  {
    id: 'moonElf', name: '달빛 엘프 궁수', role: '궁수', tag: '궁수', weapon: 'bow', pk: 'aim',
    hp: 195, atk: 21, range: 82, cd: 0.85, speed: 30, row: 'back',
    pal: PAL({ H: '#e8e0d0', h: '#c8c0b0', P: '#3a4a8a', p: '#26345e', M: '#c8d8ff', m: '#8a9ac0', C: '#2a3a6a', c: '#1a2850', G: '#d8e8ff', E: '#8ff7ff' }),
    look: { longEars: '#e8e0d0', hood: '#2a3a6a', bow: '#c8b88a', cape: '#3a4a8a', shoulders: '#c8d8ff' },
    passive: { name: '달빛 조준', desc: '치명타 +15%, 사거리 증가' }, ult: { name: '달의 화살' }
  },
  {
    id: 'saintess', name: '성녀 힐러', role: '사제', tag: '사제', weapon: 'staff', pk: 'heal',
    hp: 215, atk: 11, range: 58, cd: 1.35, speed: 24, row: 'back',
    pal: PAL({ H: '#f4f0e2', h: '#c8c2b0', P: '#ffffff', p: '#d8d2c0', M: '#e8e2cf', m: '#b6ad97', C: '#f4f0e2', c: '#d8d2c0', G: '#ffe27a', E: '#8a7a90' }),
    look: { halo: '#fff7c0', veil: '#ffffff', staff: '#ffe27a', robe: true },
    passive: { name: '치유의 기도', desc: '3초마다 가장 다친 아군 회복' }, ult: { name: '성역' }
  },
  {
    id: 'blossomDancer', name: '벚꽃 무희', role: '암살자', tag: '그림자', weapon: 'dagger', pk: 'petal',
    hp: 210, atk: 24, range: 16, cd: 0.68, speed: 44, row: 'front',
    pal: PAL({ H: '#ffd0e0', h: '#e8a0c0', P: '#ff9ac0', p: '#d86a9a', M: '#ffe8f0', m: '#e0b0c8', C: '#ffb0d0', c: '#d880a8', G: '#fff0a0', E: '#8a4a6a' }),
    look: { tiara: '#ffd0e0', skirt: '#ff7aa8', fan: '#ff9ac0', scarf: '#ffb0d0', twin: '#ffe8f0' },
    passive: { name: '꽃잎의 춤', desc: '적중 시 적 이동·공속 20% 감소' }, ult: { name: '만개' }
  },
  {
    id: 'valkyrie', name: '별빛 발키리', role: '성기사', tag: '성역', weapon: 'spear', pk: 'pierce',
    hp: 290, atk: 23, range: 18, cd: 0.82, speed: 32, row: 'front',
    pal: PAL({ H: '#e8e8ff', h: '#b8b8e0', P: '#c8d8ff', p: '#8a9ac8', M: '#ffffff', m: '#c0c8e0', C: '#c8d8ff', c: '#8a9ac8', G: '#ffe27a', E: '#8f9ad0' }),
    look: { wings: '#e8e8ff', tiara: '#ffe27a', cape: '#c8d8ff', shoulders: '#e0e8ff', armorTrim: '#ffe27a' },
    passive: { name: '발키리의 창', desc: '공격이 관통해 뒤쪽 적도 맞는다' }, ult: { name: '별의 창' }
  },
  {
    id: 'siren', name: '바다 세이렌', role: '마법사', tag: '마법', weapon: 'orb', pk: 'charm',
    hp: 180, atk: 20, range: 64, cd: 1.25, speed: 24, row: 'back',
    pal: PAL({ H: '#8ff7ff', h: '#4fb7ff', P: '#2a86b8', p: '#1a5a80', M: '#9fe8ff', m: '#4a9ac0', C: '#2a86b8', c: '#1a5a80', G: '#d6f4ff', E: '#d6f4ff' }),
    look: { tail: '#4fb7ff', orb: '#4fb7ff', tiara: '#8ff7ff', robe: true, longEars: '#9fe8ff' },
    passive: { name: '세이렌의 노래', desc: '4초마다 적 하나를 매혹(기절)' }, ult: { name: '파도의 합창' }
  },
  /* ── 수인·정령 ── */
  {
    id: 'catRogue', name: '고양이 도적냥', role: '암살자', tag: '그림자', weapon: 'dagger', pk: 'dodge',
    hp: 205, atk: 25, range: 15, cd: 0.64, speed: 50, row: 'front',
    pal: PAL({ H: '#e8a050', h: '#c07a30', P: '#f0b870', p: '#c08a48', M: '#ffe0b0', m: '#d0a070', C: '#e8a050', c: '#b07030', G: '#ffe27a', E: '#5a8a4a' }),
    look: { catEars: '#e8a050', tail: '#e8a050', twin: '#c8d2e2', scarf: '#c04a4a', shoulders: '#f0b870' },
    passive: { name: '야옹 스텝', desc: '이동속도 +25%, 받는 피해 10% 감소' }, ult: { name: '할퀴기 난무' }
  },
  {
    id: 'babyDragon', name: '아기 용', role: '마법사', tag: '마법', weapon: 'orb', pk: 'splash',
    hp: 220, atk: 19, range: 56, cd: 1.15, speed: 26, row: 'back',
    pal: PAL({ H: '#8fe0b0', h: '#5ab080', P: '#a8f0c8', p: '#6ac090', M: '#d0ffe0', m: '#8ac0a0', C: '#8fe0b0', c: '#5ab080', G: '#ffe27a', E: '#3a6a4a' }),
    look: { dragonHorns: '#8fe0b0', wings: '#8fe0b0', tail: '#8fe0b0', shoulders: '#a8f0c8', eyeGlow: '#ffd35a' },
    passive: { name: '아기 용의 불꽃', desc: '공격이 폭발해 주변에 25% 피해' }, ult: { name: '불꽃 뿜기' }
  },
  {
    id: 'pumpkinFairy', name: '호박 요정', role: '마법사', tag: '마법', weapon: 'staff', pk: 'bomb',
    hp: 185, atk: 18, range: 60, cd: 1.2, speed: 30, row: 'back',
    pal: PAL({ H: '#ff9a2a', h: '#d06a10', P: '#7a3a9a', p: '#4e2464', M: '#ffd35a', m: '#c09a30', C: '#7a3a9a', c: '#4e2464', G: '#ffe27a', E: '#2a1a10' }),
    look: { pumpkin: '#ff9a2a', wings: '#ffd35a', orb: '#ff9a2a', robe: true },
    passive: { name: '호박 마법', desc: '3초마다 무작위 적에게 호박탄' }, ult: { name: '대형 호박' }
  },
  {
    id: 'gumiho', name: '구미호', role: '암살자', tag: '그림자', weapon: 'orb', pk: 'seduce',
    hp: 235, atk: 24, range: 20, cd: 0.75, speed: 42, row: 'front',
    pal: PAL({ H: '#e8a050', h: '#c07a30', P: '#ffffff', p: '#e0d0c0', M: '#ffe0b0', m: '#d0a070', C: '#ffd9a0', c: '#c09a60', G: '#ffe27a', E: '#c04a6a' }),
    look: { foxEars: '#e8a050', foxTails: '#ffd9a0', robe: true, orb: '#ffd9a0' },
    passive: { name: '구미호의 홀림', desc: '20% 확률로 적을 1.2초 기절' }, ult: { name: '구미호의 불꽃' },
    hint: '달빛 아래 연승이 쌓이면',
    hidden: {
      name: '천호', desc: '치명타 +20%, 기절 확률 35%',
      pal: { H: '#ffffff', P: '#fff0f4', p: '#e8d0d8', C: '#ffb0c0', G: '#ffe27a' },
      look: { foxEars: '#ffffff', foxTails: '#fff0e0', robe: true, orb: '#ffb0c0' }, aura: '#ff9ac0'
    }
  },
  /* ── 암살자·닌자 ── */
  {
    id: 'shadowNinja', name: '그림자 닌자', role: '암살자', tag: '그림자', weapon: 'dagger', pk: 'ninjutsu',
    hp: 215, atk: 27, range: 15, cd: 0.6, speed: 46, row: 'front',
    pal: PAL({ H: '#1a1a28', h: '#0e0e18', P: '#2a2a3a', p: '#181824', M: '#8a8a9a', m: '#4a4a5a', C: '#8a2a3a', c: '#5a1828', G: '#ffd35a', E: '#ff5a5a' }),
    look: { hood: '#1a1a28', mask: '#2a2a3a', scarf: '#8a2a3a', twin: '#c8d2e2' },
    passive: { name: '인법', desc: '25% 확률로 2연타, 이동속도 +20%' }, ult: { name: '그림자 분신' }
  },
  {
    id: 'bloodAssassin', name: '핏빛 어쌔신', role: '암살자', tag: '그림자', weapon: 'dagger', pk: 'lifesteal',
    hp: 220, atk: 29, range: 15, cd: 0.65, speed: 44, row: 'front',
    pal: PAL({ H: '#3a1020', h: '#26080f', P: '#6a1020', p: '#420a14', M: '#ff6a6a', m: '#a02020', C: '#6a1020', c: '#40080f', G: '#ffd35a', E: '#ff5a5a' }),
    look: { hood: '#3a1020', twin: '#ff6a6a', cape: '#6a1020', eyeGlow: '#ff5a5a', scarf: '#8a0a18' },
    passive: { name: '흡혈', desc: '가한 피해의 25% 회복' }, ult: { name: '붉은 손아귀' }
  },
  {
    id: 'steampunkGunner', name: '스팀펑크 거너', role: '궁수', tag: '궁수', weapon: 'gun', pk: 'rapid',
    hp: 200, atk: 18, range: 76, cd: 0.62, speed: 26, row: 'back',
    pal: PAL({ H: '#6a5a4a', h: '#4a3c30', P: '#8a6a4a', p: '#5a4230', M: '#c8a050', m: '#8a6a30', C: '#5a4230', c: '#3a2a20', G: '#ffd35a', E: '#8ff7ff' }),
    look: { goggles: '#8ff7ff', gun: '#8a8a7a', shoulders: '#6a5a4a', backpack: '#6a5a4a', hood: '#4a3c30' },
    passive: { name: '기관총', desc: '공격 속도 +35%' }, ult: { name: '증기 폭발' }
  },
  /* ── 마법사 ── */
  {
    id: 'pyromancer', name: '화염 대마법사', role: '마법사', tag: '마법', weapon: 'staff', pk: 'splash',
    hp: 175, atk: 22, range: 70, cd: 1.3, speed: 22, row: 'back',
    pal: PAL({ H: '#7a2a1a', h: '#4a1710', P: '#e8543a', p: '#a63222', M: '#ffd35a', m: '#c09a30', C: '#e8543a', c: '#a63222', G: '#ffe27a', E: '#ffe9a0' }),
    look: { witch: '#3a1a2a', flameHair: '#ff5a2a', staff: '#ff7a2a', robe: true, eyeGlow: '#ffe9a0' },
    passive: { name: '작열', desc: '공격이 폭발해 주변에 30% 피해' }, ult: { name: '화염 폭풍' }
  },
  {
    id: 'frostQueen', name: '서리 여왕', role: '마법사', tag: '마법', weapon: 'staff', pk: 'freeze',
    hp: 190, atk: 19, range: 66, cd: 1.2, speed: 22, row: 'back',
    pal: PAL({ H: '#cfe8ff', h: '#9fc0e0', P: '#cfe8ff', p: '#9fc0e0', M: '#ffffff', m: '#c0d8f0', C: '#cfe8ff', c: '#9fc0e0', G: '#9fe8ff', E: '#4fb7ff' }),
    look: { iceCrown: '#9fe8ff', cape: '#cfe8ff', robe: true, staff: '#4fb7ff', shoulders: '#e0f0ff' },
    passive: { name: '빙결', desc: '적중 시 적 이동·공격속도 30% 감소' }, ult: { name: '빙하 감옥' }
  },
  {
    id: 'necromancer', name: '네크로맨서', role: '마법사', tag: '마법', weapon: 'staff', pk: 'necro',
    hp: 185, atk: 21, range: 62, cd: 1.25, speed: 22, row: 'back',
    pal: PAL({ H: '#1a2a1a', h: '#0e1a0e', P: '#2a3a2a', p: '#182418', M: '#8fdc6a', m: '#4a7a3a', C: '#2a3a2a', c: '#182418', G: '#8fdc6a', E: '#8fdc6a' }),
    look: { hood: '#1a2a1a', staff: '#8fdc6a', robe: true, eyeGlow: '#8fdc6a', skullHead: false },
    passive: { name: '망자의 군세', desc: '적 처치 시 아군 전체 체력 6% 회복' }, ult: { name: '망자 소환' },
    hint: '무덤이 산처럼 쌓이면',
    hidden: {
      name: '사령 군주', desc: '처치 회복 12%, 마법 피해 +25%',
      pal: { H: '#3a2a4a', P: '#4a3a5a', p: '#2a1e34', M: '#d38bff', G: '#d38bff', E: '#d38bff' },
      look: { hood: '#3a2a4a', staff: '#d38bff', robe: true, eyeGlow: '#d38bff', skullHead: true, crown: '#8fdc6a' }, aura: '#8fdc6a'
    }
  },
  {
    id: 'vampireCount', name: '뱀파이어 백작', role: '마법사', tag: '마법', weapon: 'orb', pk: 'lifesteal',
    hp: 240, atk: 23, range: 30, cd: 0.85, speed: 34, row: 'front',
    pal: PAL({ H: '#e8e0e8', h: '#c0b0c0', P: '#2a0a14', p: '#18060c', M: '#8a0a20', m: '#5a0612', C: '#8a0a20', c: '#5a0612', G: '#ffd35a', E: '#ff3a3a' }),
    look: { cape: '#8a0a20', shoulders: '#2a0a14', eyeGlow: '#ff3a3a', orb: '#ff3a3a', crown: '#2a0a10' },
    passive: { name: '흡혈귀', desc: '가한 피해 20% 회복, 받는 피해 10% 감소' }, ult: { name: '붉은 만찬' },
    hint: '붉은 성문은 새벽을 세며 열린다',
    hidden: {
      name: '진조', desc: '흡혈 35%, 공격력 +20%',
      pal: { H: '#ffffff', P: '#4a0a18', p: '#2a0610', M: '#ff3a5a', G: '#ffe27a' },
      look: { cape: '#c00a28', shoulders: '#4a0a18', eyeGlow: '#ffe27a', orb: '#ff3a5a', crown: '#8a0a20' }, aura: '#ff3a5a'
    }
  },
  {
    id: 'fallenAngel', name: '타락천사', role: '성기사', tag: '성역', weapon: 'great', pk: 'fallen',
    hp: 280, atk: 25, range: 17, cd: 0.88, speed: 30, row: 'front',
    pal: PAL({ H: '#2a2030', h: '#181020', P: '#3a2a4a', p: '#241a34', M: '#b26bf0', m: '#6a3a9a', C: '#2a2030', c: '#181020', G: '#d38bff', E: '#b26bf0' }),
    look: { wings: '#3a2a4a', halo: '#6a3a8a', cape: '#2a2030', eyeGlow: '#b26bf0', shoulders: '#4a3a5a', armorTrim: '#b26bf0' },
    passive: { name: '타락의 날개', desc: '체력 50% 이하에서 공격력 +40%' }, ult: { name: '타락의 심판' }
  }
];
const CH_BY_ID = {};
CHARS.forEach(c => { CH_BY_ID[c.id] = c; });

/* ══════════ 종족 · 직업 시너지 · 진형 · 훈련소 · 던전 (라운드 확장) ══════════ */
/* 덱 바(벤치) 이름표용 짧은 이름 */
const CHAR_SHORT = {
  wanderer: '붉은검사', dragonKnight: '용기사', twinBlade: '쌍검', desertAssassin: '사막암살', bard: '음유시인', dragonborn: '드래곤본', pirateCaptain: '해적선장',
  guardian: '철벽병', paladin: '성기사', smith: '강철대장', stoneGolem: '골렘', abyssWarden: '심연수호', clockwork: '태엽봇',
  moonElf: '달빛궁수', saintess: '성녀', blossomDancer: '무희', valkyrie: '발키리', siren: '세이렌',
  catRogue: '도적냥', babyDragon: '아기용', pumpkinFairy: '호박요정', gumiho: '구미호',
  shadowNinja: '그림닌자', bloodAssassin: '어쌔신', steampunkGunner: '거너', pyromancer: '화염법사', frostQueen: '서리여왕', necromancer: '네크로', vampireCount: '뱀파백작', fallenAngel: '타락천사'
};
CHARS.forEach(c => { c.short = CHAR_SHORT[c.id] || c.name; });

const CHAR_SPECIES = {
  wanderer: 'human', dragonKnight: 'dragon', twinBlade: 'human', desertAssassin: 'human', bard: 'human', dragonborn: 'dragon', pirateCaptain: 'human',
  guardian: 'human', paladin: 'angel', smith: 'human', stoneGolem: 'construct', abyssWarden: 'undead', clockwork: 'construct',
  moonElf: 'elf', saintess: 'angel', blossomDancer: 'spirit', valkyrie: 'angel', siren: 'spirit',
  catRogue: 'beast', babyDragon: 'dragon', pumpkinFairy: 'spirit', gumiho: 'beast',
  shadowNinja: 'human', bloodAssassin: 'undead', steampunkGunner: 'human',
  pyromancer: 'human', frostQueen: 'spirit', necromancer: 'undead', vampireCount: 'undead', fallenAngel: 'undead'
};
CHARS.forEach(c => { c.species = CHAR_SPECIES[c.id] || 'human'; });
const SPECIES = {
  human:     { name: '인간',   col: '#ffd76a', tiers: [2, 4], desc: ['골드 획득 +12%', '골드 획득 +30%, 공격력 +6%'] },
  elf:       { name: '엘프',   col: '#9fe08a', tiers: [2, 3], desc: ['치명타 +10%', '치명타 +22%, 공격속도 +8%'] },
  dragon:    { name: '용족',   col: '#7fe0a8', tiers: [2, 3], desc: ['최대 체력 +12%', '최대 체력 +28%, 공격력 +10%'] },
  beast:     { name: '수인',   col: '#ffb86a', tiers: [2, 3], desc: ['공격속도 +10%', '공격속도 +22%'] },
  undead:    { name: '언데드', col: '#c08aff', tiers: [2, 3], desc: ['흡혈 5%', '흡혈 12%, 공격력 +8%'] },
  spirit:    { name: '정령',   col: '#8ff7ff', tiers: [2, 3], desc: ['마법 피해 +18%', '마법 피해 +40%'] },
  construct: { name: '거신',   col: '#c8d2e2', tiers: [2],    desc: ['받는 피해 -8%'] },
  angel:     { name: '천사',   col: '#fff2a0', tiers: [2],    desc: ['회복량 +25%, 받는 피해 -5%'] }
};
const ROLE_SYNERGY = {
  '전사':   { col: '#ff9a7a', tiers: [2, 3], desc: ['공격력 +7%', '공격력 +16%, 공격속도 +6%'] },
  '탱커':   { col: '#8fd0ff', tiers: [2, 3], desc: ['받는 피해 -7%', '받는 피해 -15%, 최대 체력 +8%'] },
  '암살자': { col: '#b0b8d8', tiers: [2, 3], desc: ['치명타 +9%', '치명타 +20%, 공격속도 +6%'] },
  '궁수':   { col: '#9fe08a', tiers: [2, 3], desc: ['원거리 공격력 +10%', '원거리 공격력 +24%'] },
  '마법사': { col: '#c39bff', tiers: [2, 3], desc: ['마법 피해 +14%', '마법 피해 +32%'] },
  '사제':   { col: '#ffd6ea', tiers: [2, 3], desc: ['회복량 +25%', '회복량 +55%, 받는 피해 -5%'] },
  '성기사': { col: '#ffe27a', tiers: [2, 3], desc: ['받는 피해 -5%, 회복량 +12%', '받는 피해 -10%, 회복량 +28%'] }
};
const ROWS = {
  front: { name: '전열', col: '#ff9a7a', desc: '체력 +15% · 받는 피해 -5%' },
  mid:   { name: '중열', col: '#ffd76a', desc: '공격력 +5% · 공격속도 +5%' },
  back:  { name: '후열', col: '#8fd0ff', desc: '공격력 +12% · 치명 +5% · 받는 피해 +5%' }
};
const ROW_ORDER = ['front', 'mid', 'back'];
const TRAINING = {
  atk:  { name: '공격력 단련', desc: '파티 전체 공격력 +1.5% / 레벨', col: '#ff9a7a', max: 30, base: 120 },
  hp:   { name: '체력 단련',   desc: '파티 전체 체력 +1.5% / 레벨',   col: '#8fd0ff', max: 30, base: 120 },
  crit: { name: '치명 단련',   desc: '파티 전체 치명타 +0.4% / 레벨', col: '#ffe27a', max: 30, base: 160 },
  drop: { name: '수집 단련',   desc: '파티 전체 드롭률 +1% / 레벨',   col: '#d38bff', max: 30, base: 200 }
};
const TRAIN_KEYS = ['atk', 'hp', 'crit', 'drop'];
function trainingCost(key, lv) {
  const def = TRAINING[key];
  return Math.round((def ? def.base : 150) * Math.pow(1.32, lv || 0) * 0.1) * 10;
}
const DUNGEONS = {
  goblin: { id: 'goblin', name: '황금 고블린 소굴', icon: '🪙', col: '#ffd76a', time: 24, waves: 3,
    desc: '제한시간 안에 황금 고블린 떼를 사냥해 골드를 대량 획득', reward: '골드 대량',
    detail: ['황금 고블린 3웨이브 · 처치할수록 골드 폭발', '시간 종료·전멸 시 획득 골드를 한 번에 정산', '8마리 이상 처치 시 연성 파편 보너스'] },
  mine:   { id: 'mine',   name: '영혼석 광산', icon: '💎', col: '#8ff7ff', time: 30, waves: 2,
    desc: '광산 수정 골렘을 부숴 영입권 · 공명 정수 · 연성 파편 집중 수급', reward: '영입권 · 정수 · 파편',
    detail: ['수정 골렘 · 광석 늑대 2웨이브', '공명 정수 · 영웅 영입권 · 연성 파편 집중', '장비 2개 확정 드롭'] },
  tower:  { id: 'tower',  name: '시련의 탑 · 보스 토벌전', icon: '⚔️', col: '#ff9a7a', time: 45, waves: 1,
    desc: '고등급 장비와 ★전용 무기가 높은 확률로 드롭되는 보스 토벌전', reward: '고등급 장비 · ★전용 무기',
    detail: ['보스 + 졸개 4명과의 정면 결전', '3~5등급 장비 3개 확정 드롭', '★전용 무기 최대 40% 확률 드롭'] }
};
const DUNGEON_ORDER = ['goblin', 'mine', 'tower'];

/* ══════════ 30종 캐릭터 2D 일러스트 외형 (ART 렌더러) ══════════ */
const CHAR_ART = {
  wanderer: { h: 33, build: 'hero', skin: '#f1c39a', skinD: '#c98f68', eye: '#2f5fa8', brow: 'sharp', hair: '#4a1d24', hair2: '#7a3034', hs: 'spiky', c1: '#8c3131', c2: '#2b2438', c3: '#d9a441', body: 'leather', armor: '#c7ccd8', shoulder: '#b9bfcc', cape: '#d33b3b', capeLen: 0.85, scarf: '#d33b3b', wcol: '#e8eef8', wcol2: '#d9a441', mouthSmile: false },
  dragonKnight: { h: 35, build: 'tall', skin: '#e9c09a', skinD: '#c08e64', eye: '#3aa07a', brow: 'sharp', hair: '#2a5a4a', hs: 'short', c1: '#2e6a5a', c2: '#1e4a3e', c3: '#9fe0b0', body: 'scale', armor: '#3f8a72', shoulder: '#56a888', cape: '#1e4a3e', capeLen: 0.8, helm: '#3f7a6a', hg: 'horn', horns: '#c8e8a0', tail: 'dragon', tailCol: '#4a8a6a', wcol: '#bfe8c8', wcol2: '#c8e8a0' },
  twinBlade: { h: 33, build: 'slim', skin: '#f0c8a2', skinD: '#c4966c', eye: '#c0c8e8', brow: 'sharp', hair: '#c8d2e2', hair2: '#eef4ff', hs: 'spiky', c1: '#4a4a6a', c2: '#2a2a44', c3: '#c04a4a', body: 'leather', armor: '#8a8aa8', shoulder: '#5c5c84', scarf: '#c04a4a', cape: '#3a3450', capeLen: 0.45, dual: true, wcol: '#e8eef8', wcol2: '#c04a4a' },
  desertAssassin: { h: 33, build: 'slim', skin: '#b9805a', skinD: '#8a5a3a', eye: '#ffd76a', brow: 'sharp', hs: 'none', c1: '#e0c890', c2: '#8a6a3a', c3: '#ffe27a', body: 'cloth', shoulder: '#8a6a3a', cape: '#c8a050', capeLen: 0.6, hat: 'turban', hatCol: '#c8a050', mask: '#3a2a2a', scarf: '#e0c890', dual: true, wcol: '#f2e2b0', wcol2: '#ffe27a' },
  bard: { h: 31, build: 'slim', skin: '#f4cfa8', skinD: '#cfa478', eye: '#8a5ad0', brow: 'soft', hair: '#e8c060', hair2: '#ffe79a', hs: 'short', c1: '#7a52a8', c2: '#52367a', c3: '#ffe27a', body: 'robe', robe: true, hood: '#5a3a8a', feather: '#e8434a', cape: '#52367a', capeLen: 0.8, offhand: 'lute', wcol: '#ffd76a', wcol2: '#ffe27a', blush: true, mouthSmile: true },
  dragonborn: { h: 35, build: 'tall', skin: '#7fbf8a', skinD: '#4a8a5a', eye: '#ffd35a', glow: '#ffd35a', hs: 'none', horns: '#c8e8a0', hornBig: true, c1: '#6a9a6a', c2: '#2e4a34', c3: '#c8e8a0', body: 'scale', belly: '#cff0c8', armor: '#4f7a52', shoulder: '#82b282', cape: '#2e4a34', capeLen: 0.7, tail: 'dragon', tailCol: '#4a8a6a', wcol: '#bff0c0', wcol2: '#c8e8a0' },
  pirateCaptain: { h: 34, build: 'bulky', skin: '#d9a878', skinD: '#a87a50', eye: '#3a2a2a', brow: 'angry', hair: '#1e1a24', hair2: '#3a3344', hs: 'long', beard: '#1e1a24', c1: '#8a2a2a', c2: '#2a2030', c3: '#e0b04a', body: 'cloth', shoulder: '#c8a050', cape: '#7a2222', capeLen: 0.7, hat: 'pirate', hatCol: '#241a22', eyepatch: true, wcol: '#d8d8e0', wcol2: '#c8a050' },
  guardian: { h: 35, build: 'bulky', skin: '#e9c09a', skinD: '#c08e64', eye: '#4a7ac0', hs: 'none', c1: '#3f6c9e', c2: '#274a72', c3: '#8fd0ff', body: 'plate', armor: '#a8b4cc', shoulder: '#c8d2e2', helm: '#a8b4cc', hg: 'helm', plume: '#8fd0ff', cape: '#274a72', capeLen: 0.7, offhand: 'shieldBig', shieldCol: '#5f8fc0', wcol: '#dfe6f2', wcol2: '#8fd0ff' },
  paladin: { h: 34, build: 'hero', skin: '#f4cfa8', skinD: '#cfa478', eye: '#3a7ad0', brow: 'sharp', hair: '#f0d070', hair2: '#fff0a0', hs: 'short', c1: '#e9e2cf', c2: '#b6ad97', c3: '#f2c14e', body: 'plate', armor: '#f2c14e', shoulder: '#fff0b0', helm: '#f2c14e', hg: 'helm', plume: '#fff7c0', halo: '#fff7c0', cape: '#f4f0e2', capeLen: 0.95, wcol: '#fff2b0', wcol2: '#ffd76a', aura: '#fff2a0',
    asc: { armor: '#fff8e0', shoulder: '#ffffff', helm: '#fff0b0', plume: '#fffbe0', halo: '#fffbe0', cape: '#ffffff', c1: '#ffffff', c3: '#fff7c0', wcol: '#ffffff', wcol2: '#fff7c0', aura: '#ffe27a' } },
  smith: { h: 34, build: 'bulky', skin: '#e0a878', skinD: '#b07848', eye: '#3a3a4a', brow: 'angry', hair: '#3a2a22', hs: 'short', c1: '#5d6f90', c2: '#3f4d68', c3: '#f2c14e', body: 'plate', armor: '#b6c2d6', shoulder: '#8a9ab8', helm: '#cfd8e6', hg: 'helm', plume: '#d93b3b', cape: '#8a2a2a', capeLen: 0.45, wcol: '#dfe6f2', wcol2: '#d9a441',
    asc: { c1: '#b23a2a', armor: '#ffd35a', shoulder: '#ffb84a', helm: '#ffd35a', plume: '#ffe27a', c2: '#7a2220', cape: '#7a2220', wcol: '#fff0a0', wcol2: '#ffd35a', aura: '#ffc63f' } },
  stoneGolem: { h: 40, build: 'golem', skin: '#8a8a7a', skinD: '#5a5a50', eye: '#ffd35a', glow: '#ffd35a', hs: 'none', c1: '#7a7a70', c2: '#5a5a52', c3: '#c8a050', body: 'rock', shoulder: '#8f8f80', beltMoss: '#6a8a4a', weapon: 'none', wcol: '#8a8a7a' },
  abyssWarden: { h: 36, build: 'bulky', skin: '#bfa8d8', skinD: '#8f78a8', eye: '#d38bff', glow: '#d38bff', hs: 'none', c1: '#3a2a5a', c2: '#241a3a', c3: '#7a5ab0', body: 'plate', armor: '#4a3a6a', shoulder: '#6a4a9a', helm: '#2a2a40', hg: 'horn', horns: '#7a5ab0', cape: '#1c1230', capeLen: 0.95, offhand: 'shield', shieldCol: '#3a2a5a', wcol: '#b26bf0', wcol2: '#7a5ab0', aura: '#b26bf0' },
  clockwork: { h: 34, build: 'robot', skin: '#b0b0a0', skinD: '#7a7a6a', glow: '#8ff7ff', eye: '#8ff7ff', hs: 'none', c1: '#b0b0a0', c2: '#6a6a5a', c3: '#ffd35a', body: 'robot', armor: '#d0d0c0', shoulder: '#8a8a7a', robotHead: '#9a9a8a', key: '#ffd35a', wcol: '#d8d8d0', wcol2: '#ffd35a', aura: '#8ff7ff' },
  moonElf: { h: 33, build: 'slim', skin: '#f6d9b8', skinD: '#cfa880', eye: '#3fa0e8', brow: 'soft', hair: '#e8e0c8', hair2: '#fff8e8', hs: 'long', ears: 'elf', earCol: '#f6d9b8', c1: '#3a4a8a', c2: '#26345e', c3: '#d8e8ff', body: 'leather', armor: '#c8d8ff', shoulder: '#c8d8ff', cape: '#2a3a6a', capeLen: 0.9, quiver: true, wcol: '#c8b88a', wcol2: '#d8e8ff', blush: true, mouthSmile: true },
  saintess: { h: 31, build: 'slim', skin: '#f8dcc0', skinD: '#d0b090', eye: '#5a8ad0', brow: 'soft', hair: '#f4e6c8', hair2: '#fffbe8', hs: 'flow', c1: '#ffffff', c2: '#d8d2c0', c3: '#ffe27a', body: 'robe', robe: true, veil: '#ffffff', halo: '#fff7c0', cape: '#f4f0e2', capeLen: 0.55, wcol: '#ffe27a', wcol2: '#fff7c0', aura: '#fff2a0', blush: true, mouthSmile: true },
  blossomDancer: { h: 31, build: 'slim', skin: '#f8dcc4', skinD: '#d0a890', eye: '#d85a9a', brow: 'soft', hair: '#ffb0d0', hair2: '#ffe0ec', hs: 'twin', tiara: '#ffd0e0', c1: '#ff9ac0', c2: '#d86a9a', c3: '#fff0a0', body: 'robe', robe: true, skirt: '#ff7aa8', sash: '#fff0a0', scarf: '#ffb0d0', offhand: 'fan', fanCol: '#ff9ac0', wcol: '#ffe8f0', wcol2: '#ffd0e0', blush: true, mouthSmile: true },
  valkyrie: { h: 34, build: 'tall', skin: '#f4d6b8', skinD: '#cfa888', eye: '#5a7ae0', brow: 'soft', hair: '#e8e8ff', hair2: '#ffffff', hs: 'long', c1: '#c8d8ff', c2: '#8a9ac8', c3: '#ffe27a', body: 'plate', armor: '#e8eef8', shoulder: '#ffffff', tiara: '#ffe27a', wings: { t: 'feather', c1: '#ffffff', c2: '#c8d8ff' }, cape: '#c8d8ff', capeLen: 0.8, wcol: '#e8f0ff', wcol2: '#ffe27a', blush: true, mouthSmile: true },
  siren: { h: 32, build: 'slim', skin: '#c8f0e8', skinD: '#7ac0c0', eye: '#2a86b8', brow: 'soft', hair: '#5fd0e8', hair2: '#a8f0ff', hs: 'flow', ears: 'elf', earCol: '#c8f0e8', c1: '#2a86b8', c2: '#1a5a80', c3: '#d6f4ff', body: 'cloth', tail: 'mer', tailCol: '#4fb7ff', tailCol2: '#2a86b8', tiara: '#8ff7ff', wcol: '#8ff7ff', wcol2: '#d6f4ff', aura: '#5fd0ff', blush: true, mouthSmile: true },
  catRogue: { h: 30, build: 'chibi', skin: '#f6d2a8', skinD: '#cfa06a', eye: '#5a8a4a', brow: 'soft', hair: '#e8a050', hair2: '#ffd090', hs: 'short', ears: 'cat', earCol: '#e8a050', tail: 'cat', tailCol: '#e8a050', c1: '#f0b870', c2: '#c08a48', c3: '#ffe27a', body: 'leather', scarf: '#c04a4a', armor: '#ffe0b0', shoulder: '#f0b870', dual: true, wcol: '#e8eef8', wcol2: '#c04a4a', blush: true, mouthSmile: true },
  babyDragon: { h: 25, build: 'chibi', skin: '#8fe0b0', skinD: '#5ab080', eye: '#ffd35a', glow: '#ffd35a', hs: 'none', horns: '#d0ffe0', wings: { t: 'dragon', c1: '#a8f0c8', c2: '#5ab080' }, tail: 'dragon', tailCol: '#8fe0b0', c1: '#a8f0c8', c2: '#5ab080', c3: '#ffe27a', body: 'dragon', belly: '#e8fff0', wcol: '#8fe0b0', blush: true },
  pumpkinFairy: { h: 27, build: 'chibi', skin: '#ffe0b0', skinD: '#d0a870', eye: '#3a2a2a', brow: 'soft', hair: '#ff9a2a', hair2: '#ffc04a', hs: 'short', pumpkin: '#ff9a2a', wings: { t: 'fairy', c1: '#ffe27a', c2: '#ff9a2a' }, c1: '#7a3a9a', c2: '#4e2464', c3: '#ffd35a', body: 'robe', robe: true, wcol: '#ff9a2a', wcol2: '#ffe27a', aura: '#ff9a2a' },
  gumiho: { h: 32, build: 'slim', skin: '#f8dcc0', skinD: '#d0b090', eye: '#d08a2a', brow: 'soft', hair: '#e8a050', hair2: '#ffd090', hs: 'flow', ears: 'fox', earCol: '#e8a050', tail: 'fox9', tailN: 5, tailCol: '#ffd9a0', tailCol2: '#fff3e0', c1: '#ffffff', c2: '#e0d0c0', c3: '#ffe27a', body: 'robe', robe: true, skirt: '#ffd9a0', sash: '#ffd9a0', scarf: '#ffd9a0', wcol: '#ffb86a', wcol2: '#fff3e0', blush: true, mouthSmile: true, halo: null,
    asc: { hair: '#fff6f8', hair2: '#ffffff', earCol: '#ffffff', tailCol: '#ffd0dc', tailCol2: '#fff4f8', tailN: 6, c1: '#fff0f4', c2: '#e8c8d4', c3: '#ff9ac0', skirt: '#ffb8cc', sash: '#ffe27a', scarf: '#ffc0d4', wcol: '#ff8ab8', wcol2: '#ffe0ea', eye: '#d04a7a', aura: '#ff9ac0' } },
  shadowNinja: { h: 33, build: 'slim', skin: '#e8c8a8', skinD: '#b89878', eye: '#ff5a5a', glow: '#ff5a5a', hs: 'pony', hair: '#1a1a28', mask: '#2a2a3a', c1: '#2a2a3a', c2: '#181824', c3: '#8a2a3a', body: 'cloth', scarf: '#8a2a3a', shoulder: '#3a3a50', dual: true, wcol: '#c8d2e2', wcol2: '#8a2a3a' },
  bloodAssassin: { h: 33, build: 'slim', skin: '#e8dcd8', skinD: '#b8a8a8', eye: '#ff3a3a', glow: '#ff3a3a', hair: '#3a1020', hs: 'short', hood: '#3a1020', c1: '#6a1020', c2: '#40080f', c3: '#ff6a6a', body: 'leather', cape: '#4a0a14', capeLen: 0.8, scarf: '#8a0a18', dual: true, wcol: '#ff6a6a', wcol2: '#ffd35a', aura: '#ff3a3a' },
  steampunkGunner: { h: 33, build: 'hero', skin: '#f0c8a0', skinD: '#c69868', eye: '#3a8a9a', brow: 'sharp', hair: '#6a4a30', hair2: '#8a6a48', hs: 'short', goggles: true, c1: '#6a5a4a', c2: '#3a2a20', c3: '#ffd35a', body: 'leather', armor: '#c8a050', shoulder: '#8a6a4a', cape: '#3a2a20', capeLen: 0.4, wcol: '#8a8a7a', wcol2: '#ffd35a' },
  pyromancer: { h: 32, build: 'slim', skin: '#f4d0b0', skinD: '#cfa884', eye: '#ffe9a0', glow: '#ff7a2a', hs: 'flame', hair: '#ff5a2a', hair2: '#ffb23a', hat: 'witch', hatCol: '#3a1a2a', c1: '#e8543a', c2: '#a63222', c3: '#ffd35a', body: 'robe', robe: true, cape: '#7a2a1a', capeLen: 0.4, wcol: '#ff7a2a', wcol2: '#ffe27a', aura: '#ff7a2a' },
  frostQueen: { h: 33, build: 'tall', skin: '#f0f6ff', skinD: '#b8cfe8', eye: '#3fa8ff', brow: 'soft', hair: '#cfe8ff', hair2: '#ffffff', hs: 'flow', iceCrown: '#9fe8ff', c1: '#cfe8ff', c2: '#9fc0e0', c3: '#9fe8ff', body: 'robe', robe: true, cape: '#bfe0ff', capeLen: 0.95, wcol: '#4fb7ff', wcol2: '#e0f4ff', aura: '#9fe8ff', blush: true, mouthSmile: true },
  necromancer: { h: 33, build: 'slim', skin: '#c8d8c0', skinD: '#8fa888', eye: '#8fdc6a', glow: '#8fdc6a', hood: '#1a2a1a', hs: 'none', c1: '#2a3a2a', c2: '#182418', c3: '#8fdc6a', body: 'robe', robe: true, cape: '#182418', capeLen: 0.85, wcol: '#8fdc6a', wcol2: '#d0ffb0', aura: '#8fdc6a',
    asc: { hood: '#3a2a4a', c1: '#4a3a5a', c2: '#2a1e34', c3: '#d38bff', skull: true, glow: '#d38bff', eye: '#d38bff', crown: '#8fdc6a', cape: '#2a1e34', wcol: '#d38bff', wcol2: '#8fdc6a', aura: '#8fdc6a' } },
  vampireCount: { h: 35, build: 'tall', skin: '#f0e8f0', skinD: '#c0b0c8', eye: '#ff3a3a', glow: '#ff3a3a', brow: 'sharp', hair: '#1a1018', hair2: '#40304a', hs: 'short', c1: '#2a0a14', c2: '#18060c', c3: '#ffd35a', body: 'cloth', armor: '#8a0a20', shoulder: '#5a0a18', cape: '#8a0a20', capeLen: 1.0, collar: '#8a0a20', crown: '#2a0a10', wcol: '#ff3a3a', wcol2: '#ff6a6a', aura: '#ff3a3a',
    asc: { hair: '#ffffff', hair2: '#f0f0ff', c1: '#4a0a18', armor: '#ff3a5a', shoulder: '#8a0a20', eye: '#ffe27a', glow: '#ffe27a', cape: '#c00a28', crown: '#ffe27a', wcol: '#ff5a6a', wcol2: '#ffe27a', aura: '#ff3a5a' } },
  fallenAngel: { h: 35, build: 'tall', skin: '#e0d8e8', skinD: '#b0a8c0', eye: '#b26bf0', glow: '#b26bf0', hs: 'long', hair: '#2a2030', hair2: '#4a3a5a', c1: '#3a2a4a', c2: '#241a34', c3: '#b26bf0', body: 'plate', armor: '#4a3a5a', shoulder: '#6a4a8a', wings: { t: 'bat', c1: '#4a3a6a', c2: '#2a2030' }, halo: '#6a3a8a', cape: '#1a1224', capeLen: 0.95, wcol: '#b26bf0', wcol2: '#6a4a9a', aura: '#b26bf0' }
};

/* ══════════ 고유 스킬 & 궁극기 (마나 100% 발동) ══════════ */
const CHAR_SKILLS = {
  wanderer: { skill: { name: '질풍 연참', desc: '적 3명에게 연속 베기', cd: 6.5 }, ult: { name: '섬광 연참', fx: 'swordwave', col: '#ff7a5a' } },
  dragonKnight: { skill: { name: '용창 관통', desc: '전방 적을 꿰뚫는 창격', cd: 7 }, ult: { name: '용창 폭풍', fx: 'dragon', col: '#7fe0a8' } },
  twinBlade: { skill: { name: '쌍검 회전', desc: '주변 적 2명에게 회전 베기', cd: 6 }, ult: { name: '십자 참격', fx: 'crossSlash', col: '#d8e0ff' } },
  desertAssassin: { skill: { name: '모래 칼날', desc: '적 2명에게 모래 칼날 투척', cd: 6 }, ult: { name: '모래 폭풍', fx: 'sandstorm', col: '#ffd98a' } },
  bard: { skill: { name: '용기의 노래', desc: '아군 전체 회복 + 공격력 증가', cd: 9 }, ult: { name: '대합창', fx: 'aria', col: '#ffd76a' } },
  dragonborn: { skill: { name: '용의 숨결', desc: '전방 적 3명에게 화염 숨결', cd: 7 }, ult: { name: '용의 포효', fx: 'fireBreath', col: '#ff9a3a' } },
  pirateCaptain: { skill: { name: '포격', desc: '적 하나에게 대포 폭발', cd: 7 }, ult: { name: '현상금 사냥', fx: 'cannon', col: '#ffb84a' } },
  guardian: { skill: { name: '방패 강타', desc: '주변 적에게 강타 + 기절', cd: 7 }, ult: { name: '철벽 진형', fx: 'aegis', col: '#8fd0ff' } },
  paladin: { skill: { name: '신성한 베기', desc: '전방 적 2명에게 성광 베기', cd: 6.5 }, ult: { name: '심판의 빛', fx: 'holyBeams', col: '#ffe27a' } },
  smith: { skill: { name: '분쇄 강타', desc: '주변 적에게 망치 강타', cd: 7 }, ult: { name: '불꽃 분쇄', fx: 'hammer', col: '#ff9a3a' } },
  stoneGolem: { skill: { name: '대지 강타', desc: '전방 적에게 바위 충격파', cd: 8 }, ult: { name: '대지 붕괴', fx: 'quake', col: '#ffd35a' } },
  abyssWarden: { skill: { name: '심연의 손아귀', desc: '적 하나를 끌어와 기절', cd: 7 }, ult: { name: '심연의 심판', fx: 'vortex', col: '#b26bf0' } },
  clockwork: { skill: { name: '기관 과부하', desc: '자신 공격속도 급증 + 충격파', cd: 8 }, ult: { name: '태엽 폭주', fx: 'overload', col: '#8ff7ff' } },
  moonElf: { skill: { name: '달빛 관통 화살', desc: '관통하는 달빛 화살', cd: 5.5 }, ult: { name: '달의 화살', fx: 'moonArrows', col: '#bfe8ff' } },
  saintess: { skill: { name: '치유의 기도', desc: '가장 다친 아군 회복', cd: 6 }, ult: { name: '성역', fx: 'holySanct', col: '#fff2a0' } },
  blossomDancer: { skill: { name: '꽃잎 베기', desc: '적 2명에게 꽃잎 베기', cd: 6 }, ult: { name: '만개', fx: 'petals', col: '#ff9ac0' } },
  valkyrie: { skill: { name: '관통 창격', desc: '일직선 적 2명 관통', cd: 6 }, ult: { name: '별의 창', fx: 'starfall', col: '#dfe8ff' } },
  siren: { skill: { name: '매혹의 노래', desc: '적 1명 매혹(기절) + 물결', cd: 8 }, ult: { name: '파도의 합창', fx: 'tidal', col: '#5fd0ff' } },
  catRogue: { skill: { name: '할퀴기', desc: '적 1명에게 3연속 할퀴기', cd: 5.5 }, ult: { name: '할퀴기 난무', fx: 'claws', col: '#ffd76a' } },
  babyDragon: { skill: { name: '불꽃 뿜기', desc: '적에게 작은 불꽃 폭발', cd: 6 }, ult: { name: '드래곤 브레스', fx: 'fireBreath', col: '#ff8a3a' } },
  pumpkinFairy: { skill: { name: '호박탄', desc: '적 2명에게 호박 폭탄', cd: 6 }, ult: { name: '대형 호박 폭격', fx: 'pumpkins', col: '#ff9a2a' } },
  gumiho: { skill: { name: '홀림', desc: '적 1명 기절 + 여우불', cd: 7 }, ult: { name: '구미호의 불꽃', fx: 'foxfire', col: '#ffb86a' } },
  shadowNinja: { skill: { name: '그림자 찌르기', desc: '가장 약한 적에게 치명타', cd: 5.5 }, ult: { name: '그림자 분신', fx: 'clones', col: '#c8b8ff' } },
  bloodAssassin: { skill: { name: '출혈 베기', desc: '적 1명 출혈 + 체력 흡수', cd: 6 }, ult: { name: '붉은 손아귀', fx: 'bloodGrasp', col: '#ff4a5a' } },
  steampunkGunner: { skill: { name: '기관총 난사', desc: '무작위 적에게 5연사', cd: 6 }, ult: { name: '증기 폭발', fx: 'gatling', col: '#ffd35a' } },
  pyromancer: { skill: { name: '작열 폭발', desc: '적 2명에게 화염 폭발', cd: 6.5 }, ult: { name: '화염 폭풍', fx: 'meteor', col: '#ff7a2a' } },
  frostQueen: { skill: { name: '빙결 파동', desc: '적 2명 빙결 + 둔화', cd: 6.5 }, ult: { name: '서리 폭풍', fx: 'frostStorm', col: '#9fe8ff' } },
  necromancer: { skill: { name: '망자 소환', desc: '해골 병사 1명 소환', cd: 8 }, ult: { name: '망자의 군세', fx: 'necro', col: '#8fdc6a' } },
  vampireCount: { skill: { name: '피의 갈증', desc: '적 1명 흡혈 + 공격력 증가', cd: 6 }, ult: { name: '붉은 만찬', fx: 'bloodMoon', col: '#ff3a5a' } },
  fallenAngel: { skill: { name: '타락한 깃털', desc: '적 2명에게 암흑 깃털', cd: 6.5 }, ult: { name: '타락의 심판', fx: 'darkJudgement', col: '#b26bf0' } }
};
/* ══════════ 스킬·궁극기 상세 수치 (장비창 스킬/궁 버튼 → 하단 상세 패널) ══════════
   mul: 1회 피해 계수(공격력 대비) · hits: 연속 타수 · splash: 주변 확산 계수
   healMul: 공격력 기반 회복 계수 · healPct: 최대 체력 기반 회복 비율 · healTarget: lowest | all
   selfHealAtk / selfHealPct: 자신 회복 · target: 대상 설명 · fx: 부가효과 설명 */
const CHAR_SKILL_DETAIL = {
  wanderer: {
    skill: { mul: 0.85, hits: 3, target: '적 최대 3명' },
    ult: { mul: 1.95, target: '적 전체', fx: '전체 섬광 참격' }
  },
  dragonKnight: {
    skill: { mul: 1.55, splash: 0.6, target: '적 1명 + 주변', fx: '주변 60% 확산' },
    ult: { mul: 1.95, target: '적 전체', fx: '둔화 1.5초' }
  },
  twinBlade: {
    skill: { mul: 1.35, hits: 2, target: '적 2명' },
    ult: { mul: 1.85, target: '적 전체', fx: '십자 참격' }
  },
  desertAssassin: {
    skill: { mul: 1.15, hits: 2, target: '적 2명', fx: '둔화 1.5초' },
    ult: { mul: 1.75, target: '적 전체', fx: '둔화 2.4초' }
  },
  bard: {
    skill: { kind: 'heal', healMul: 1.8, healTarget: 'all', target: '아군 전체', fx: '4초 공격력 증가' },
    ult: { mul: 1.25, healPct: 0.28, healTarget: 'all', target: '적 전체 · 아군 전체', fx: '5초 공격력 증가' }
  },
  dragonborn: {
    skill: { mul: 0.95, hits: 3, target: '적 3명' },
    ult: { mul: 1.9, target: '적 전체', fx: '화염 숨결 · 전체 폭발' }
  },
  pirateCaptain: {
    skill: { mul: 1.9, splash: 0.7, target: '적 1명 + 주변', fx: '주변 70% 대포 폭발' },
    ult: { mul: 1.8, target: '적 전체', fx: '골드 추가 획득' }
  },
  guardian: {
    skill: { mul: 1.2, target: '주변 적', fx: '기절 1초' },
    ult: { mul: 1.2, healPct: 0.22, healTarget: 'all', target: '적 전체 · 아군 전체', fx: '기절 1.3초 · 방어 태세 6초' }
  },
  paladin: {
    skill: { mul: 1.35, hits: 2, healMul: 1.3, healPct: 0.04, healTarget: 'lowest', target: '적 2명 + 최저 아군', fx: '최저 체력 아군 회복' },
    ult: { mul: 1.95, target: '적 전체', fx: '성광 기둥 (각성 시 피해 +40%)' }
  },
  smith: {
    skill: { mul: 1.3, target: '주변 적' },
    ult: { mul: 1.85, target: '적 전체', fx: '기절 1초 · 대지 강타' }
  },
  stoneGolem: {
    skill: { mul: 1.05, hits: 3, target: '적 3명' },
    ult: { mul: 1.65, target: '적 전체', fx: '기절 1.5초' }
  },
  abyssWarden: {
    skill: { mul: 1.5, target: '적 1명', fx: '끌어오기 · 기절 1.3초' },
    ult: { mul: 1.85, target: '적 전체', fx: '끌어당김 · 둔화 2초' }
  },
  clockwork: {
    skill: { mul: 0.8, target: '주변 적', fx: '자신 공격속도 급증 4초' },
    ult: { mul: 1.75, target: '적 전체', fx: '자신 공격속도 급증 5초' }
  },
  moonElf: {
    skill: { mul: 1.35, splash: 0.5, target: '적 1명 + 주변', fx: '둔화 1초' },
    ult: { mul: 1.85, target: '적 전체', fx: '달빛 화살 폭격' }
  },
  saintess: {
    skill: { kind: 'heal', healMul: 3.2, healTarget: 'lowest', target: '최저 체력 아군' },
    ult: { mul: 0.95, healPct: 0.55, healTarget: 'all', target: '적 전체 · 아군 전체', fx: '아군 전체 대회복' }
  },
  blossomDancer: {
    skill: { mul: 1.25, hits: 2, target: '적 2명', fx: '둔화 1.6초' },
    ult: { mul: 1.75, target: '적 전체', fx: '둔화 2.2초' }
  },
  valkyrie: {
    skill: { mul: 1.3, hits: 2, healMul: 1.25, healPct: 0.04, healTarget: 'lowest', target: '적 2명 + 최저 아군', fx: '최저 체력 아군 회복' },
    ult: { mul: 1.9, target: '적 전체', fx: '별빛 창 낙하' }
  },
  siren: {
    skill: { mul: 0.9, target: '적 1명', fx: '매혹(기절) 1.6초' },
    ult: { mul: 1.7, healPct: 0.15, healTarget: 'all', target: '적 전체 · 아군 전체', fx: '기절 1.5초' }
  },
  catRogue: {
    skill: { mul: 0.62, hits: 3, target: '적 1명' },
    ult: { mul: 1.9, target: '적 전체', fx: '할퀴기 난무' }
  },
  babyDragon: {
    skill: { mul: 1.35, splash: 0.45, target: '적 1명 + 주변', fx: '주변 45% 폭발' },
    ult: { mul: 1.9, target: '적 전체', fx: '드래곤 브레스' }
  },
  pumpkinFairy: {
    skill: { mul: 1.15, hits: 2, target: '적 2명' },
    ult: { mul: 1.8, target: '적 전체', fx: '대형 호박 폭격' }
  },
  gumiho: {
    skill: { mul: 1.05, target: '적 1명', fx: '기절 1.7초 · 여우불' },
    ult: { mul: 1.8, target: '적 전체', fx: '기절 1.2초 (각성 1.7초)' }
  },
  shadowNinja: {
    skill: { mul: 2.6, target: '가장 약한 적 1명', fx: '확정 치명타' },
    ult: { mul: 2.0, target: '적 전체', fx: '그림자 분신 난무' }
  },
  bloodAssassin: {
    skill: { mul: 1.6, selfHealAtk: 0.6, target: '적 1명' },
    ult: { mul: 1.85, selfHealPct: 0.18, target: '적 전체', fx: '자신 체력 회복' }
  },
  steampunkGunner: {
    skill: { mul: 0.55, hits: 5, target: '무작위 적' },
    ult: { mul: 1.9, target: '적 전체', fx: '증기 폭발' }
  },
  pyromancer: {
    skill: { mul: 1.3, hits: 2, splash: 0.45, target: '적 2명 + 주변', fx: '주변 45% 폭발' },
    ult: { mul: 2.0, target: '적 전체', fx: '메테오 폭격' }
  },
  frostQueen: {
    skill: { mul: 1.05, hits: 2, target: '적 2명', fx: '빙결 1.4초' },
    ult: { mul: 1.8, target: '적 전체', fx: '기절 1.8초 · 서리 폭풍' }
  },
  necromancer: {
    skill: { kind: 'summon', summonAtk: 0.65, summonBaseHp: 60, summonAtkHp: 5, target: '해골 병사 1명 소환', fx: '소환 유닛 14초 유지' },
    ult: { mul: 1.65, healPct: 0.15, healTarget: 'all', target: '적 전체 · 아군 전체', fx: '아군 전체 체력 회복' }
  },
  vampireCount: {
    skill: { mul: 1.65, selfHealAtk: 0.8, target: '적 1명' },
    ult: { mul: 1.9, selfHealPct: 0.3, target: '적 전체', fx: '자신 체력 대량 회복' }
  },
  fallenAngel: {
    skill: { mul: 1.35, hits: 2, target: '적 2명' },
    ult: { mul: 1.9, target: '적 전체', fx: '타락의 심판' }
  }
};
CHARS.forEach(c => {
  if (CHAR_ART[c.id]) c.art = CHAR_ART[c.id];
  const sk = CHAR_SKILLS[c.id];
  if (sk) { c.skill = sk.skill; c.ult = Object.assign({}, c.ult, sk.ult); }
  const det = CHAR_SKILL_DETAIL[c.id];
  if (det) {
    if (c.skill && det.skill) c.skill.info = det.skill;
    if (c.ult && det.ult) c.ult.info = det.ult;
  }
});

/* 스프라이트 캐시 */
CHARS.forEach(def => {
  cacheCharSet(def.id, def);
  if (def.hidden) cacheCharSet(def.id + '_asc', def, { pal: def.hidden.pal, style: def.hidden.look });
});

/* ── 적 유닛 ── */
const ENEMY_DEF = {
  slime: { name: '슬라임', sprite: 'slime', hp: 150, atk: 10, range: 14, cd: 1.1, speed: 22, row: 'front' },
  goblin: { name: '고블린', sprite: 'goblin', hp: 170, atk: 14, range: 15, cd: 0.9, speed: 34, row: 'front' },
  skeleton: { name: '해골병사', sprite: 'skeleton', hp: 210, atk: 16, range: 16, cd: 1.0, speed: 27, row: 'front' },
  imp: { name: '임프', sprite: 'imp', hp: 140, atk: 18, range: 62, cd: 1.25, speed: 26, row: 'back', ranged: true },
  wolf: { name: '늑대', sprite: 'wolf', hp: 160, atk: 15, range: 14, cd: 0.75, speed: 46, row: 'front' },
  bat: { name: '박쥐', sprite: 'bat', hp: 120, atk: 12, range: 54, cd: 1.0, speed: 38, row: 'back', ranged: true }
};
const BOSSES = [
  { id: 'kingSlime', name: '킹 슬라임', sprite: 'kingSlime', hp: 3000, atk: 40, range: 22, cd: 1.5, speed: 16, color: '#5cc95c', title: '슬라임 군단의 왕' },
  { id: 'skelCap', name: '해골 대장', sprite: 'skelCap', hp: 4200, atk: 52, range: 24, cd: 1.35, speed: 20, color: '#8ff7ff', title: '망자의 성소의 주인' },
  { id: 'lavaLord', name: '용암 군주', sprite: 'lavaLord', hp: 5600, atk: 66, range: 26, cd: 1.25, speed: 18, color: '#ff7a2a', title: '심연의 화신' }
];

/* ── 장비 (무기 · 방어구 · 장신구 3슬롯 + 30종 ★전용 무기) ── */
let UID = 1;
const ARMOR_TYPES = {
  plate: { name: '판금 갑옷' }, leather: { name: '가죽 갑옷' }, robe: { name: '마법 로브' }
};
const ARMOR_KEYS = Object.keys(ARMOR_TYPES);
const ACC_TYPES = { ring: { name: '반지' }, amulet: { name: '목걸이' }, charm: { name: '부적' }, idol: { name: '구슬' } };
const ACC_ICONS = Object.keys(ACC_TYPES);
const ACC_STATS = {
  spd: { name: '공속', w: 1.0 },
  mana: { name: '마나', w: 0.72 },
  crit: { name: '치명', w: 1.0 },
  drop: { name: '드롭', w: 0.8 }
};
const ACC_KEYS = Object.keys(ACC_STATS);
/* ── 추가 슬롯: 공명석 · 유물 ── */
const RES_TYPES = { gem: { name: '혼의 수정' }, orb: { name: '공명 구슬' }, sigil: { name: '각인 룬' }, core: { name: '영혼 핵' } };
const RES_KEYS = Object.keys(RES_TYPES);
const RELIC_TYPES = { grail: { name: '성배' }, crown: { name: '왕관' }, feather: { name: '깃털' }, heart: { name: '심장' } };
const RELIC_KEYS = Object.keys(RELIC_TYPES);
const SLOT_NAME = { weapon: '무기', armor: '방어구', accessory: '장신구', resonance: '공명석', relic: '유물' };
const SLOT_ORDER = ['weapon', 'armor', 'accessory', 'resonance', 'relic'];
const MAX_PLUS = 15;
/* 장비 강화(+1~+15) 배율: +1마다 +7%, 5강마다 추가 +5% */
function enhMul(it) { const p = Math.max(0, Math.min(MAX_PLUS, (it && it.plus) || 0)); return 1 + 0.07 * p + 0.05 * Math.floor(p / 5); }
function itemAtk(it) { return it && it.atk != null ? Math.round(it.atk * enhMul(it)) : 0; }
function itemHp(it) { return it && it.hp != null ? Math.round(it.hp * enhMul(it)) : 0; }
function itemVal(it) { return ((it && it.val) || 0) * (1 + 0.05 * ((it && it.plus) || 0)); }
function itemAtkPct(it) { return ((it && it.atkPct) || 0) * (1 + 0.04 * ((it && it.plus) || 0)); }
function itemHpPct(it) { return ((it && it.hpPct) || 0) * (1 + 0.04 * ((it && it.plus) || 0)); }
/* 강화 성공 확률: +1~+3 확정 이후 점차 하락 (실패해도 하락/파괴 없음) */
const ENH_RATE = [1, 1, 0.98, 0.94, 0.88, 0.82, 0.76, 0.68, 0.60, 0.52, 0.46, 0.40, 0.34, 0.30, 0.26, 0.22];
function enhanceRate(it) {
  let p = ENH_RATE[Math.max(0, Math.min(MAX_PLUS, (it && it.plus) || 0))];
  if (p == null) p = 0.22;
  if (typeof SAVE !== 'undefined' && SAVE) {
    if (SAVE.team && SAVE.team.includes('smith')) p += 0.03;
    if (SAVE.asc && SAVE.asc.smith) p += 0.03;
  }
  return Math.min(1, p);
}
function enhanceCost(it) {
  const plus = (it && it.plus) || 0, rar = (it && it.rarity) || 0;
  return {
    gold: Math.round((40 + rar * 55 + plus * plus * 1.6 + plus * rar * 10) * (1 + plus * 0.1)),
    shard: 1 + Math.floor(plus / 3) + Math.floor(rar / 2)
  };
}
function rerollCost(it) {
  const rar = (it && it.rarity) || 0;
  return { gold: Math.round(80 + rar * 70 + ((it && it.plus) || 0) * 12), shard: 2 + Math.floor(rar / 2) };
}

/* 30종 캐릭터별 ★전용 무기 (낮은 확률 드롭 · 장착 시 +35% + 특수효과) */
const SIG_WEAPONS = {
  wanderer: '진홍의 블러드엣지',
  dragonKnight: '용린창 · 드래곤브레스',
  twinBlade: '쌍월의 은단 · 루나엣지',
  desertAssassin: '모래폭풍 쌍곡도 · 사하라',
  bard: '별의 서사시 · 아스트랄 리라',
  dragonborn: '용왕의 대검 · 이그니스',
  pirateCaptain: '해골왕의 약탈 도끼 · 데드타이드',
  guardian: '철벽의 성채검 · 이지스',
  paladin: '심판의 황금검 · 오러솔',
  smith: '천상의 대장간 망치 · 볼칸',
  stoneGolem: '대지의 심장 · 골렘해머',
  abyssWarden: '심연의 대검 · 아비소스',
  clockwork: '영원의 태엽 망치 · 크로노스',
  moonElf: '은빛 달의 장궁 · 셀레네',
  saintess: '성역의 빛 · 루미너스 성배',
  blossomDancer: '만개 벚꽃 단검 · 하나미',
  valkyrie: '별빛 창 · 발키리언',
  siren: '심해의 세이렌 오브 · 아발론',
  catRogue: '고양이발톱 쌍단검 · 냥냥',
  babyDragon: '아기용의 불꽃 오브 · 스파키',
  pumpkinFairy: '잭오랜턴 호박지팡이 · 할로윈',
  gumiho: '구미호의 여우불 · 미호',
  shadowNinja: '그림자 쌍단 · 암영',
  bloodAssassin: '핏빛 쌍단검 · 크림슨',
  steampunkGunner: '증기기관 리볼버 · 기어스',
  pyromancer: '화염폭풍 지팡이 · 인페르노',
  frostQueen: '빙결여왕의 홀 · 글라시에',
  necromancer: '종말의 영혼수확 · 모르스',
  vampireCount: '혈월의 오브 · 크림슨문',
  fallenAngel: '타락의 심판검 · 루시퍼'
};
const SIG_CHANCE = 0.05;          // 일반 상자·드롭 ★전용 등장 확률 (보스/대성공은 8%)

/* 등급·직업에 걸맞은 장비 이름 (0 일반 → 5 신화) */
const NAME_ADJ = {
  weapon: [
    ['녹슨', '무딘', '이빨 빠진', '금 간', '닳아빠진'],
    ['단단한', '벼려낸', '숙련된', '보강한', '훈련용'],
    ['정예 기사의', '은빛 사냥꾼의', '용병단의', '왕국 근위의', '푸른 서약의'],
    ['룬이 새겨진', '붉은 성전의', '심록 수호의', '폭풍 서약의', '백은 기사의'],
    ['심연을 가르는', '불멸의', '천년 서리의', '종말의 새벽을 여는', '황금 성좌의'],
    ['멸망의 별을 삼킨', '태초의 혼을 담은', '신을 벨', '영겁의 심연을 깬', '천상의 심판을 부르는']
  ],
  armor: [
    ['낡은', '헤진', '때 묻은', '구멍 난', '물에 젖은'],
    ['단단한', '보강된', '숙련된', '질긴', '전투용'],
    ['정예 기사의', '은빛 수호의', '왕국 근위의', '용병단의', '푸른 서약의'],
    ['룬이 새겨진', '붉은 성전의', '심록 수호의', '백은 기사의', '폭풍 서약의'],
    ['심연을 막아선', '불멸의', '천년의', '종말의 새벽을 견디는', '황금 성좌의'],
    ['멸망을 삼킨', '태초의 혼이 깃든', '신이 내린', '영겁의 심연을 감싼', '천상의 심판관']
  ],
  accessory: [
    ['금 간', '흐린', '녹슨', '닳은', '헤진'],
    ['단단한', '벼려낸', '숙련된', '보강된', '훈련용'],
    ['정예 기사의', '은빛 사냥꾼의', '왕국 근위의', '용병단의', '푸른 서약의'],
    ['룬이 새겨진', '붉은 성전의', '심록 수호의', '백은 기사의', '폭풍 서약의'],
    ['불멸의', '심연의', '천년 서리의', '황금 성좌의', '종말의 새벽'],
    ['멸망의 별을 삼킨', '태초의 혼을 담은', '신의 눈물이 깃든', '영겁의 심연', '천상의 성배']
  ],
  resonance: [
    ['흐릿한', '금 간', '어두운', '탁한', '작은'],
    ['빛나는', '맑은', '갓 깎은', '단단한', '맥박 뛰는'],
    ['정예 기사의', '은빛 사냥꾼의', '왕국 근위의', '용병단의', '푸른 서약의'],
    ['룬이 새겨진', '붉은 성전의', '심록 수호의', '백은 기사의', '폭풍 서약의'],
    ['불멸의', '심연의', '천년 서리의', '황금 성좌의', '종말의 새벽'],
    ['멸망의 별을 삼킨', '태초의 혼을 담은', '신의 눈물이 깃든', '영겁의 심연', '천상의 공명']
  ],
  relic: [
    ['닳은', '금 간', '잊힌', '작은', '오래된'],
    ['빛나는', '단단한', '보강된', '정제된', '고대의'],
    ['정예 기사의', '은빛 사냥꾼의', '왕국 근위의', '용병단의', '푸른 서약의'],
    ['룬이 새겨진', '붉은 성전의', '심록 수호의', '백은 기사의', '폭풍 서약의'],
    ['불멸의', '심연의', '천년 서리의', '황금 성좌의', '종말의 새벽'],
    ['멸망의 별을 삼킨', '태초의 혼을 담은', '신의 유물', '영겁의 심연', '천상의 성물']
  ]
};
const NAME_NOUN = {
  sword: ['철검', '강철 장검', '장검', '장검', '흑요석 대검', '루미너스 성검'],
  great: ['대검', '강철 대검', '대검', '대검', '용비늘 대검', '멸망의 대검'],
  dagger: ['단검', '강철 단검', '단검', '단검', '흑요석 쌍단검', '죽음의 쌍단검'],
  axe: ['손도끼', '전투 도끼', '도끼', '도끼', '용암 도끼', '종말의 도끼'],
  spear: ['나무 창', '강철 창', '창', '창', '용린 장창', '천벌의 창'],
  hammer: ['쇠망치', '강철 망치', '망치', '망치', '대지의 망치', '신벌의 망치'],
  bow: ['사냥 활', '강궁', '장궁', '장궁', '월광 장궁', '성좌의 장궁'],
  staff: ['나무 지팡이', '수정 지팡이', '지팡이', '지팡이', '흑요석 홀', '천상의 홀'],
  gun: ['낡은 총', '철제 총', '단총', '단총', '증기 리볼버', '심연의 총'],
  orb: ['수정구', '빛나는 오브', '오브', '오브', '흑요석 오브', '혼의 오브'],
  plate: ['판금', '강철 판금갑옷', '판금갑옷', '판금갑옷', '용비늘 흉갑', '불멸의 흉갑'],
  leather: ['가죽 조끼', '질긴 가죽갑옷', '가죽갑옷', '가죽갑옷', '그림자 가죽갑옷', '불사의 가죽갑옷'],
  robe: ['로브', '수련 로브', '로브', '로브', '별빛 로브', '천상의 성의'],
  ring: ['나무 반지', '은 반지', '반지', '반지', '성좌의 반지', '영겁의 반지'],
  amulet: ['뼈 목걸이', '은 목걸이', '목걸이', '목걸이', '용의 눈 목걸이', '신의 눈물 목걸이'],
  charm: ['천 부적', '나무 부적', '부적', '부적', '심연 부적', '불멸의 부적'],
  idol: ['유리 구슬', '현자 구슬', '구슬', '구슬', '혼의 구슬', '태초의 구슬'],
  gem: ['혼의 수정', '빛의 수정', '수정', '수정', '성좌의 수정', '태초의 수정'],
  orb: ['공명 구슬', '빛나는 구슬', '구슬', '구슬', '심연의 구슬', '천상의 구슬'],
  sigil: ['각인 룬', '고대 룬', '룬', '룬', '용의 룬', '신의 룬'],
  core: ['영혼 핵', '작은 핵', '핵', '핵', '거인의 핵', '불멸의 핵'],
  grail: ['낡은 성배', '은 성배', '성배', '성배', '황금 성배', '천상의 성배'],
  crown: ['잎사귀 관', '은 관', '왕관', '왕관', '별빛 왕관', '신의 왕관'],
  feather: ['작은 깃', '빛깔 깃', '깃털', '깃털', '천사의 깃털', '태초의 날개'],
  heart: ['돌 심장', '수정 심장', '심장', '심장', '용의 심장', '불멸의 심장']
};
function itemName(slot, type, rarity, awaken) {
  const tier = Math.min(5, rarity);
  const adjList = (NAME_ADJ[slot] || NAME_ADJ.weapon)[tier];
  const adj = adjList[Math.floor(Math.random() * adjList.length)];
  const nounList = NAME_NOUN[type] || NAME_NOUN.sword;
  const noun = nounList[tier];
  const base = adj + ' ' + noun;
  return awaken && rarity >= 2 ? '각성한 ' + base : base;
}
function itemSlotOf(it) { return (it && it.slot) || 'weapon'; }
function makeSigWeapon(charId, rarity) {
  const c = CH_BY_ID[charId];
  if (!c) return null;
  const rar = Math.max(4, Math.min(5, rarity == null ? 4 : rarity));
  const it = {
    uid: UID++, slot: 'weapon', type: c.weapon, rarity: rar, awaken: true, sig: true, starFor: charId, plus: 0,
    atk: Math.round((6 + rar * 9) * 1.12 + 10 + rar * 2),
    crit: Math.round((0.06 + rar * 0.01) * 100) / 100,
    name: SIG_WEAPONS[charId] || ('★' + c.name + '의 전용 무기'), isNew: true
  };
  if (typeof SAVE !== 'undefined' && SAVE && SAVE.sigSeen) SAVE.sigSeen[charId] = 1;
  return it;
}
function makeItem(rarity, opts) {
  opts = opts || {};
  let slot = opts.slot;
  if (!slot) {
    if (opts.type && WTYPE[opts.type]) slot = 'weapon';
    else {
      const r0 = Math.random();
      slot = r0 < 0.36 ? 'weapon' : r0 < 0.60 ? 'armor' : r0 < 0.78 ? 'accessory' : r0 < 0.90 ? 'resonance' : 'relic';
    }
  }
  const awaken = Math.random() < (0.08 + rarity * 0.06);
  const it = { uid: UID++, slot, rarity, awaken: !!awaken, plus: 0, isNew: true };
  if (slot === 'weapon') {
    const type = opts.type || WKEYS[Math.floor(Math.random() * WKEYS.length)];
    it.type = type;
    it.atk = Math.round((6 + rarity * 9) * (0.85 + Math.random() * 0.3) + (awaken ? 5 + rarity * 2 : 0));
    it.crit = Math.round((0.01 + rarity * 0.008 + (awaken ? 0.01 : 0)) * 1000) / 1000;
    it.name = itemName('weapon', type, rarity, it.awaken);
  } else if (slot === 'armor') {
    const type = opts.type || ARMOR_KEYS[Math.floor(Math.random() * ARMOR_KEYS.length)];
    it.type = type;
    it.hp = Math.round((24 + rarity * 22) * (0.85 + Math.random() * 0.3) + (awaken ? 10 + rarity * 4 : 0));
    it.def = Math.round((0.02 + rarity * 0.012 + (awaken ? 0.01 : 0)) * 1000) / 1000;
    it.name = itemName('armor', type, rarity, it.awaken);
  } else if (slot === 'resonance') {
    const type = opts.type || RES_KEYS[Math.floor(Math.random() * RES_KEYS.length)];
    const stat = opts.stat || ['mana', 'spd', 'crit'][Math.floor(Math.random() * 3)];
    it.type = type; it.stat = stat;
    const base = 0.06 + rarity * 0.03 + (awaken ? 0.02 : 0);
    it.val = Math.round(base * (stat === 'crit' ? 0.55 : stat === 'spd' ? 0.8 : 1) * 100) / 100;
    it.crit = Math.round((0.015 + rarity * 0.006 + (awaken ? 0.008 : 0)) * 1000) / 1000;
    it.name = itemName('resonance', type, rarity, it.awaken);
  } else if (slot === 'relic') {
    const type = opts.type || RELIC_KEYS[Math.floor(Math.random() * RELIC_KEYS.length)];
    it.type = type;
    it.atkPct = Math.round((0.025 + rarity * 0.014 + (awaken ? 0.01 : 0)) * 1000) / 1000;
    it.hpPct = Math.round((0.03 + rarity * 0.016 + (awaken ? 0.012 : 0)) * 1000) / 1000;
    it.crit = Math.round((0.01 + rarity * 0.005 + (awaken ? 0.006 : 0)) * 1000) / 1000;
    it.val = Math.round((0.04 + rarity * 0.025 + (awaken ? 0.02 : 0)) * 100) / 100;
    it.stat = 'drop';
    it.name = itemName('relic', type, rarity, it.awaken);
  } else {
    const type = ACC_ICONS[Math.floor(Math.random() * ACC_ICONS.length)];
    const stat = opts.stat || ACC_KEYS[Math.floor(Math.random() * ACC_KEYS.length)];
    it.type = type; it.stat = stat;
    if (stat === 'spd') it.val = Math.round((0.05 + rarity * 0.02) * 100) / 100;
    else if (stat === 'mana') it.val = Math.round((0.08 + rarity * 0.035) * 100) / 100;
    else if (stat === 'drop') it.val = Math.round((0.06 + rarity * 0.04) * 100) / 100;
    else it.val = Math.round((0.02 + rarity * 0.01) * 100) / 100;
    if (stat !== 'crit') it.crit = Math.round((0.01 + rarity * 0.005) * 1000) / 1000;
    it.name = itemName('accessory', type, rarity, it.awaken);
  }
  return it;
}
/* 모든 슬롯 공통 비교용 성능 점수 (가방 정리 · 자동 장착에 사용) */
const itemPower = it => {
  if (!it) return 0;
  const slot = itemSlotOf(it);
  if (slot === 'weapon') return itemAtk(it) + (it.crit || 0) * 300;
  if (slot === 'armor') return itemHp(it) * 0.6 + (it.def || 0) * 500;
  if (slot === 'resonance') {
    const v = itemVal(it);
    const sc = it.stat === 'spd' ? v * 340 : it.stat === 'mana' ? v * 220 : v * 520;
    return sc + (it.crit || 0) * 300;
  }
  if (slot === 'relic') return itemAtkPct(it) * 1400 + itemHpPct(it) * 950 + (it.crit || 0) * 280 + itemVal(it) * 220;
  const v = itemVal(it);
  const sc = it.stat === 'spd' ? v * 340 : it.stat === 'mana' ? v * 220 : it.stat === 'crit' ? v * 520 : v * 260;
  return sc + (it.crit || 0) * 300;
};
function effAtkFor(it, charId) {
  if (!it || itemSlotOf(it) !== 'weapon') return 0;
  const c = CH_BY_ID[charId];
  let m = 0.85;
  if (it.starFor) m = it.starFor === charId ? 1.35 : 0.85;
  else if (c && it.type === c.weapon) m = 1.25;
  return Math.round(itemAtk(it) * m);
}
/* 특정 캐릭터가 이 장비를 착용했을 때의 실성능 (전용 +25% / ★전용 +35% · 강화 +N 반영) */
function effPowerFor(it, charId) {
  if (!it) return 0;
  if (itemSlotOf(it) === 'weapon') {
    let p = effAtkFor(it, charId) + (it.crit || 0) * 300;
    if (it.starFor === charId) p += 120 + 0.08 * 300 + 0.05 * 950;   // ★전용: 치명 +8% · 체력 +5% + 보너스
    return p;
  }
  return itemPower(it);
}
const itemPrice = it => {
  const base = Math.round((12 + it.rarity * it.rarity * 14 + it.rarity * 18) * (it.awaken ? 1.5 : 1));
  const withPlus = Math.round(base * (1 + 0.08 * ((it && it.plus) || 0)));
  return itemSlotOf(it) === 'weapon' ? withPlus : Math.round(withPlus * 0.85);
};
function itemStatText(it, charId) {
  const slot = itemSlotOf(it);
  const pl = it.plus ? ' (+' + it.plus + ')' : '';
  if (slot === 'weapon') {
    let t = '공격력 +' + itemAtk(it) + (it.crit ? ' · 치명 +' + Math.round(it.crit * 100) + '%' : '') + pl;
    if (it.starFor) t += it.starFor === charId ? '  ★전용 +35%' : '  (타 캐릭터 -15%)';
    else if (charId && CH_BY_ID[charId] && it.type === CH_BY_ID[charId].weapon) t += '  (전용 +25%)';
    return t;
  }
  if (slot === 'armor') return '체력 +' + itemHp(it) + ' · 방어 +' + Math.round((it.def || 0) * 100) + '%' + (it.crit ? ' · 치명 +' + Math.round(it.crit * 100) + '%' : '') + pl;
  if (slot === 'resonance') {
    const st = ACC_STATS[it.stat] || { name: '옵션' };
    return st.name + ' +' + Math.round(itemVal(it) * 100) + '%' + (it.crit ? ' · 치명 +' + Math.round(it.crit * 100) + '%' : '') + pl;
  }
  if (slot === 'relic') {
    return '공격력 +' + (Math.round(itemAtkPct(it) * 1000) / 10) + '% · 체력 +' + (Math.round(itemHpPct(it) * 1000) / 10) + '%' + (it.crit ? ' · 치명 +' + Math.round(it.crit * 100) + '%' : '') + pl;
  }
  const st = ACC_STATS[it.stat] || { name: '옵션' };
  return st.name + ' +' + Math.round(itemVal(it) * 100) + '%' + (it.crit ? ' · 치명 +' + Math.round(it.crit * 100) + '%' : '') + pl;
}
/* ── 마법부여(옵션 재설정): 부가 옵션을 새로 굴린다 ── */
function rerollItemStats(it) {
  if (!it) return null;
  const rar = it.rarity || 0, aw = it.awaken ? 1 : 0;
  const slot = itemSlotOf(it);
  const before = itemStatText(it, null);
  if (slot === 'weapon') {
    it.crit = Math.round((0.01 + rar * 0.008 + aw * 0.01 + Math.random() * (0.02 + rar * 0.008)) * 1000) / 1000;
  } else if (slot === 'armor') {
    it.def = Math.round((0.015 + rar * 0.01 + aw * 0.008 + Math.random() * (0.02 + rar * 0.01)) * 1000) / 1000;
    it.crit = Math.round((0.005 + rar * 0.004 + Math.random() * (0.02 + rar * 0.006)) * 1000) / 1000;
  } else if (slot === 'resonance') {
    it.stat = ['mana', 'spd', 'crit'][Math.floor(Math.random() * 3)];
    const base = 0.06 + rar * 0.03 + aw * 0.02;
    it.val = Math.round(base * (0.7 + Math.random() * 0.7) * (it.stat === 'crit' ? 0.55 : it.stat === 'spd' ? 0.8 : 1) * 100) / 100;
    it.crit = Math.round((0.01 + rar * 0.006 + Math.random() * 0.02) * 1000) / 1000;
  } else if (slot === 'relic') {
    it.atkPct = Math.round((0.02 + rar * 0.013 + Math.random() * (0.03 + rar * 0.012)) * 1000) / 1000;
    it.hpPct = Math.round((0.025 + rar * 0.015 + Math.random() * (0.035 + rar * 0.014)) * 1000) / 1000;
    it.crit = Math.round((0.008 + rar * 0.005 + Math.random() * 0.016) * 1000) / 1000;
    it.val = Math.round((0.03 + rar * 0.02 + Math.random() * (0.05 + rar * 0.02)) * 100) / 100;
    it.stat = 'drop';
  } else {
    it.stat = ACC_KEYS[Math.floor(Math.random() * ACC_KEYS.length)];
    if (it.stat === 'spd') it.val = Math.round((0.04 + rar * 0.02 + Math.random() * 0.04) * 100) / 100;
    else if (it.stat === 'mana') it.val = Math.round((0.06 + rar * 0.03 + Math.random() * 0.06) * 100) / 100;
    else if (it.stat === 'drop') it.val = Math.round((0.04 + rar * 0.035 + Math.random() * 0.06) * 100) / 100;
    else it.val = Math.round((0.015 + rar * 0.01 + Math.random() * 0.025) * 100) / 100;
    it.crit = Math.round((0.005 + rar * 0.004 + Math.random() * 0.015) * 1000) / 1000;
  }
  return { before, after: itemStatText(it, null) };
}
/* 사제 · 힐러 계열 (전투 중 최저 체력 아군 우선 회복) */
const HEALER_IDS = { saintess: 1, bard: 1, valkyrie: 1, paladin: 1 };
function isHealerChar(c) { return !!(c && HEALER_IDS[c.id]); }

/* ── 스테이지 ── */
function stageInfo(stage) {
  const isBoss = stage % 5 === 0;
  const loop = Math.floor((stage - 1) / 5);
  const scale = Math.pow(1.185, stage - 1) * (1 + loop * 0.12);
  const count = isBoss ? 7 : Math.min(8, 3 + Math.floor(stage / 2));
  const pool = stage < 4 ? ['slime', 'goblin']
    : stage < 8 ? ['slime', 'goblin', 'skeleton', 'wolf']
      : stage < 13 ? ['goblin', 'skeleton', 'wolf', 'imp']
        : ['skeleton', 'wolf', 'imp', 'bat'];
  const list = [];
  for (let i = 0; i < count; i++) list.push(pool[(i + stage) % pool.length]);
  const boss = isBoss ? BOSSES[(Math.floor(stage / 5) - 1) % BOSSES.length] : null;
  return {
    stage, isBoss, scale, list, boss,
    name: isBoss ? ('B' + stage + ' — ' + boss.name) : ('스테이지 ' + stage),
    gold: Math.round((8 + stage * 3) * (isBoss ? 4 : 1)),
    dropChance: isBoss ? 1 : 0.34
  };
}

/* ── 투기장 고스트 덱 ── */
const GHOST_DECKS = [
  { name: '달빛 길드 · 방패진', deck: ['guardian', 'paladin', 'saintess', 'smith', 'wanderer', 'moonElf', 'frostQueen', 'stoneGolem'], power: 1.0, rank: '실버' },
  { name: '붉은 송곳니 · 돌격대', deck: ['twinBlade', 'wanderer', 'shadowNinja', 'catRogue', 'bloodAssassin', 'guardian', 'steampunkGunner', 'pyromancer'], power: 1.08, rank: '골드' },
  { name: '서리 성좌 · 마법진', deck: ['frostQueen', 'pyromancer', 'saintess', 'siren', 'moonElf', 'guardian', 'paladin', 'necromancer'], power: 1.14, rank: '골드' },
  { name: '황금 성전 · 성역단', deck: ['paladin', 'valkyrie', 'saintess', 'guardian', 'smith', 'fallenAngel', 'bard', 'frostQueen'], power: 1.22, rank: '플래티넘' },
  { name: '심연 상단 · 약탈자', deck: ['abyssWarden', 'vampireCount', 'bloodAssassin', 'gumiho', 'pyromancer', 'guardian', 'shadowNinja', 'saintess'], power: 1.3, rank: '플래티넘' },
  { name: '용암 군단 · 심연', deck: ['pyromancer', 'dragonKnight', 'dragonborn', 'babyDragon', 'clockwork', 'paladin', 'necromancer', 'pirateCaptain'], power: 1.42, rank: '다이아' }
];
const RANKS = ['브론즈', '실버', '골드', '플래티넘', '다이아', '마스터'];
