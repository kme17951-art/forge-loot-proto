import sys, json
sys.path.insert(0, "/workspace/work/forge-loot-proto/tests")
from qjs_harness import run

ctx = run(viewport=(1280, 800))
def ev(code): return ctx.eval(code)
ev("""
function __click(id) { const b = IN.hotPrev.find(b => b.id === id); if (!b) return 'nohit:' + id; try { onUIClick(b); return 'ok'; } catch (e) { return 'ERR:' + e; } }
function __click2(id) { const b = IN.hotPrev.find(b => b.id === id && !b.disabled); if (!b) return 'nohit:' + id; try { onUIClick(b); return 'ok'; } catch (e) { return 'ERR:' + e; } }
""")

ev("__step(3)")
print("boot:", ev("JSON.stringify({ok: !!G.battle, errs: __errors.length})"))

# ── 장비 생성: 5슬롯(무기·방어구·장신구·공명석·유물) ──
print("slots:", ev(r"""JSON.stringify((()=>{
  const cnt = {};
  for (let i=0;i<400;i++){ const it = makeItem(2); cnt[it.slot]=(cnt[it.slot]||0)+1; }
  return cnt;
})())"""))

# ── 강화(+1~+15) · 마법부여 ──
print("enhance:", ev(r"""JSON.stringify((()=>{
  SAVE.gold = 999999; SAVE.shards = 999;
  const it = makeItem(3, {slot:'weapon', type:'sword'}); SAVE.inv.push(it);
  SAVE.equip['wanderer'] = { weapon: it.uid };
  const before = itemAtk(it), bPower = itemPower(it);
  let n = 0, fails = 0;
  for (let i=0;i<40 && it.plus < 15; i++) { const r = doEnhance(it.uid); if (!r) break; if (r.ok) n++; else fails++; }
  const r = doReroll(it.uid);
  return { plus: it.plus, succ: n, fails, atkBefore: before, atkAfter: itemAtk(it), powerBefore: bPower, powerAfter: itemPower(it), rerolled: !!r, text: itemStatText(it, 'wanderer') };
})())"""))

# ── 진형 · 시너지 · 훈련소 · 수집 ──
print("formation/syn:", ev(r"""JSON.stringify((()=>{
  const syn = synergyBonus(SAVE.team.filter(id=>CH_BY_ID[id]));
  const r0 = rowOf('wanderer');
  const r1 = cycleRow('wanderer');
  const r2 = cycleRow('wanderer');
  SAVE.gold = 999999;
  const t0 = trainingBonus().atk;
  const lv = trainingUp('atk');
  const t1 = trainingBonus().atk;
  const cb = collectionBonus();
  SAVE.sigSeen.wanderer = 1;
  const cb2 = collectionBonus();
  return { r0, r1, r2, roleSyn: syn.roleSyn, speciesSyn: syn.speciesSyn, goldMul: syn.goldMul, lifesteal: syn.lifesteal,
           trainLv: lv, trainFrom: t0, trainTo: t1, collectBefore: cb.atk, collectAfter: cb2.atk, species: CH_BY_ID.wanderer.species };
})())"""))

# ── 장비 5슬롯 장착 + makeAllyUnit 스탯 반영 ──
print("equip5:", ev(r"""JSON.stringify((()=>{
  const res = makeAllyUnit('wanderer', 0, synergyBonus(SAVE.team));
  const its = SLOT_ORDER.map(sl => { const it = makeItem(3, {slot: sl}); SAVE.inv.push(it); equipTo('wanderer', it.uid, sl); return sl + ':' + it.name; });
  const eb = equipBonus('wanderer');
  const res2 = makeAllyUnit('wanderer', 0, synergyBonus(SAVE.team));
  return { atk0: res.atk, atk1: res2.atk, hp0: res.maxHp, hp1: res2.maxHp, atkPct: eb.atkPct, hpPct: eb.hpPct, drop: eb.drop, crit: eb.crit, its };
})())"""))

# ── UI: 도감(출전중·NEW) · 종이인형 장비창 · < > 전환 · 가방 클릭 · 강화 클릭 ──
print("ui roster:", ev(r"""JSON.stringify((()=>{
  G.screen = 'battle'; G.rosterOpen = true; G.selectedChar = null;
  SAVE.newChars['pyromancer'] = 1;
  __step(2);
  const ids = IN.hotPrev.map(b => b.id);
  return { hot: { charSlot: ids.filter(x=>x==='charSlot').length, summon1: ids.includes('summon1'), newN: CHARS.filter(c=>SAVE.newChars[c.id]).length } };
})())"""))

print("ui charm:", ev(r"""JSON.stringify((()=>{
  G.rosterOpen = false; G.charFromRoster = true; G.screen = 'roster'; G.selectedChar = 'wanderer'; UI.slotSel = 'weapon'; UI.modalMsg = null;
  __step(2);
  const ids = IN.hotPrev.map(b => b.id);
  const has = id => ids.includes(id);
  const before = G.selectedChar;
  __click2('charNext'); __step(1); const afterNext = G.selectedChar;
  __click2('charPrev'); __step(1); const afterPrev = G.selectedChar;
  __click2('slotSel'); // slotSel에 data 없음 -> weapon
  __step(1);
  // weapon 장비 + 가방 아이템 클릭(이미 장착된 것 제외)
  const bagHot = IN.hotPrev.filter(b => b.id === 'bagItem');
  let bagRes = 'none';
  if (bagHot.length) bagRes = __click2('bagItem');
  __step(1);
  // 강화 버튼 클릭
  SAVE.gold = 999999; SAVE.shards = 999;
  const eq = equippedItem(G.selectedChar, 'weapon');
  const plus0 = eq ? eq.plus : -1;
  const enhRes = __click2('enhanceItem');
  __step(1);
  const rerRes = __click2('rerollItem');
  __step(1);
  const rowRes = __click2('rowToggle');
  __step(1);
  return { before, afterNext, afterPrev, bagRes, enhRes, rerRes, rowRes, plus0, plus1: eq ? eq.plus : -1, modalMsg: UI.modalMsg && UI.modalMsg.text, errs: __errors.length };
})())"""))

# ── 소환 결과: 큰 등급 배지 · NEW 유지 ──
print("gacha:", ev(r"""JSON.stringify((()=>{
  G.screen = 'battle'; G.selectedChar = null; G.rosterOpen = false; G.charFromRoster = false;
  SAVE.gold = 999999;
  const before = CHARS.filter(c => SAVE.newChars[c.id]).length;
  const res = doSummon(10);
  __step(40);
  const g = G.gacha;
  __step(60);
  __click2('gachaOk'); __step(2);
  const afterOk = CHARS.filter(c => SAVE.newChars[c.id]).length;
  return { n: res.length, grades: res.map(r=>GRADES[r.grade].l), labels: res.slice(0,3).map(r=>gradeBadgeLabel(GRADES[r.grade])), newBefore: before, newAfterOk: afterOk, stillSet: res.filter(r=>SAVE.newChars[r.charId]).length };
})())"""))

# ── 던전 3종 실행 ──
print("dungeons:", ev(r"""JSON.stringify((()=>{
  const out = {};
  for (const t of ['goblin','mine','tower']) {
    G.mode = 'stage'; G.screen = 'battle'; G.dungeonResult = null;
    const b = startDungeon(t);
    const u0 = b.units.length;
    __step(60);
    b.introT = 0;
    // 시간을 당겨 종료 (앞선 웨이브 처치 없이도 시간 종료로 정산 검증)
    b.t = b.dungeon.time + 0.01;
    __step(4);
    const r = G.dungeonResult;
    out[t] = { u0, over: b.over, result: r ? { win: r.win, gold: r.gold, essence: r.essence, tickets: r.tickets, shards: r.shards, items: (r.items||[]).length, sig: r.sig ? r.sig.name : null } : null, screen: G.screen, errs: __errors.length };
    __step(50);
  }
  return out;
})())"""))

print("dungeon result ui:", ev(r"""JSON.stringify((()=>{
  if (!G.dungeonResult) { G.dungeonResult = { type: 'tower', win: true, kills: 5, gold: 100, essence: 3, tickets: 1, shards: 4, items: [makeItem(4)], sig: null, t: 0 }; }
  __step(2);
  const ids = IN.hotPrev.map(b => b.id);
  const r1 = __click2('dgRetry'); __step(2);
  const modeAfter = G.mode;
  // 다시 종료 후 나가기
  if (G.battle && G.battle.dungeon) { G.battle.introT = 0; G.battle.t = G.battle.dungeon.time + 0.1; __step(4); }
  const r2 = __click2('dgLeave'); __step(3);
  return { ids: ids.slice(-6), retry: r1, modeAfter, leave: r2, modeFinal: G.mode, stageBattle: G.battle ? G.battle.mode : null, errs: __errors.length };
})())"""))

# ── 던전/훈련소 모달 UI 렌더 ──
print("modals:", ev(r"""JSON.stringify((()=>{
  SAVE.best = 8; G.screen = 'dungeon'; G.farmSel = 8; __step(2);
  const ids1 = IN.hotPrev.map(b => b.id);
  const fm = __click2('farmMinus'); __step(1);
  const fp = __click2('farmPlus'); __step(1);
  const fe = __click2('farmEnter'); __step(2);
  const farm = { stage: G.stage, replay: G.replay, mode: G.mode };
  G.screen = 'training'; __step(2);
  const ids2 = IN.hotPrev.map(b => b.id);
  SAVE.gold = 999999;
  const tu = __click2('trainUp');
  __step(1);
  return { dungeonHot: ids1.filter(x=>['dgEnter','farmEnter','farmMinus','farmPlus'].includes(x)), fm, fp, fe, farm, trainHot: ids2.filter(x=>x==='trainUp').length, tu, errs: __errors.length };
})())"""))

# ── 반복 파밍 클리어 시 스테이지 미증가 검증 ──
print("replay:", ev(r"""JSON.stringify((()=>{
  SAVE.best = 10; SAVE.stage = 10;
  startFarmStage(6);
  const b = G.battle; const before = G.stage;
  for (const u of b.units) if (u.side === 'enemy') u.hp = 0;
  __step(5);
  const st1 = G.stage;
  // 일반 스테이지 진행은 증가
  G.replay = false; startFarmStage(10);
  const b2 = G.battle;
  for (const u of b2.units) if (u.side === 'enemy') u.hp = 0;
  __step(5);
  return { before, afterReplay: st1, afterPush: G.stage, best: SAVE.best, errs: __errors.length };
})())"""))

print("ult (no cutin):", ev(r"""JSON.stringify((()=>{
  G.mode = 'stage'; startBattle('stage'); __step(5);
  const u = G.battle.units.find(x => x.side === 'ally' && x.charId);
  u.mana = 100;
  castUlt(G.battle, u);
  __step(2);
  const ov = G.ultBanner;
  const fxKinds = (G.battle.fx || []).map(f => f.kind);
  const overlayGone = (typeof ultOverlayShow === 'undefined') && (typeof ultLayerEl === 'undefined');
  const okFire = fireUlt(u.charId + 'x') === false;
  __step(120);
  return { banner: ov ? ov.skill : null, fx: fxKinds.slice(0, 8), ultAura: fxKinds.includes('ultAura'), overlayGone, okFire, errs: __errors.length };
})())"""))

print("ERRORS:", ev("JSON.stringify(__errors.slice(0, 5))"))

# mobile portrait render
ctx2 = run(viewport=(390, 844))
ctx2.eval("""
function __click(id) { const b = IN.hotPrev.find(b => b.id === id); if (!b) return 'nohit:' + id; try { onUIClick(b); return 'ok'; } catch (e) { return 'ERR:' + e; } }
function __click2(id) { const b = IN.hotPrev.find(b => b.id === id && !b.disabled); if (!b) return 'nohit:' + id; try { onUIClick(b); return 'ok'; } catch (e) { return 'ERR:' + e; } }
""")
ctx2.eval("__step(3)")
print("mobile boot:", ctx2.eval("JSON.stringify({w:V.w,h:V.h,portrait:LAYOUT.portrait,errs:__errors.length})"))
ctx2.eval("G.rosterOpen = true; SAVE.newChars.pyromancer = 1; __step(2);")
ctx2.eval("G.rosterOpen = false; G.charFromRoster = true; G.screen='roster'; G.selectedChar='wanderer'; __step(2);")
ctx2.eval("SAVE.gold=9999; SAVE.shards=99; __click2('rerollItem'); __step(1); __click2('slotSel'); __step(1); __click2('charNext'); __step(1);")
ctx2.eval("G.screen='dungeon'; __step(2); G.screen='training'; __step(2); G.screen='battle'; G.dungeonResult={type:'goblin',win:true,kills:9,gold:300,shards:2,items:[makeItem(2)],t:0}; __step(2); G.dungeonResult=null;")
ctx2.eval("SAVE.gold=99999; doSummon(10); __step(40);")
print("mobile ui:", ctx2.eval("JSON.stringify({errs: __errors.length, sample: __errors.slice(0,3)})"))
