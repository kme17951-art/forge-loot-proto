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
  대장장이: { col: '#ffb86a', tiers: [2], desc: ['장비 공격력 +12%'] }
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
    id: 'smith', name: '강철 대장장이', role: '대장장이', tag: '대장장이', weapon: 'hammer', pk: 'forge',
    hp: 305, atk: 21, range: 15, cd: 0.92, speed: 28, row: 'front',
    pal: PAL({ H: '#cfd8e6', h: '#8f9db4', P: '#d93b3b', p: '#a8262c', M: '#5d6f90', m: '#3f4d68', G: '#f2c14e', C: '#c23a3a' }),
    look: { helm: '#cfd8e6', plume: '#d93b3b', apron: '#8a4a30', shoulders: '#5d6f90' },
    passive: { name: '모루의 힘', desc: '아군 전체 장비 공격력 +8%' }, ult: { name: '대장간의 분노' },
    hint: '모루의 불꽃이 거듭 타오르면',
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

/* ── 장비 ── */
let UID = 1;
function makeItem(rarity, opts) {
  opts = opts || {};
  const type = opts.type || WKEYS[Math.floor(Math.random() * WKEYS.length)];
  const awaken = Math.random() < (0.08 + rarity * 0.06);
  const atk = Math.round((6 + rarity * 9) * (0.85 + Math.random() * 0.3) + (awaken ? 5 + rarity * 2 : 0));
  const prefix = awaken ? PREFIX[Math.floor(Math.random() * PREFIX.length)] : null;
  const tierName = ['낡은', '단단한', '빛나는', '고대의', '왕실', '신화의'][rarity];
  return {
    uid: UID++, type, rarity, awaken: !!awaken, atk,
    name: (prefix ? prefix + ' ' : '') + tierName + ' ' + WTYPE[type].name
  };
}
const itemPower = it => it.atk;
const itemPrice = it => Math.round((12 + it.rarity * it.rarity * 14 + it.rarity * 18) * (it.awaken ? 1.5 : 1));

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
