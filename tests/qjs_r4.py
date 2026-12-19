"""라운드4 검증 — 5슬롯 자동장착 · 스킬/궁 상세 · 하단 덱바(이름표+궁 게이지) · 중앙선 제거 이동"""
import sys, json
sys.path.insert(0, "/workspace/work/forge-loot-proto/tests")
from qjs_harness import run

fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (" " + str(extra) if extra else ""))
    if not cond: fails.append(name)

ctx = run(viewport=(1280, 800))
ev = ctx.eval
ev("__step(3)")

# ── 1) 5슬롯 자동 장착: 공속 +5% 구슬 장착 중, 가방에 공속 +8% 반지 + 빈 공명석·유물 ──
ev("""
SAVE.inv = []; SAVE.equip = {}; SAVE.autoEquip = true;
SAVE.roster = { smith: 3, catRogue: 2, guardian: 2, bard: 2, wanderer: 2 };
SAVE.team = ['smith','catRogue','guardian','bard','wanderer'];
const mk = (slot, o) => { const it = makeItem(2, { slot, type: o.type, stat: o.stat }); Object.assign(it, o); return it; };
const orb = mk('accessory', { type: 'idol', stat: 'spd', val: 0.05, crit: 0.01, name: '혜진 유리 구슬' });
const ring = mk('accessory', { type: 'ring', stat: 'spd', val: 0.08, crit: 0.005, name: '정예 기사의 반지' });
const res = mk('resonance', { type: 'orb', stat: 'spd', val: 0.06, crit: 0.02, name: '공명 구슬' });
const rel = mk('relic', { type: 'grail', atkPct: 0.05, hpPct: 0.06, crit: 0.02, val: 0.05, name: '황금 성배' });
const arm = mk('armor', { name: '판금갑옷', hp: 90, def: 0.05, crit: 0 });
const w1 = mk('weapon', { type: 'hammer', name: '강철 망치', atk: 34, crit: 0.03 });
const w2 = mk('weapon', { type: 'dagger', name: '흑요석 단검', atk: 26, crit: 0.02 });
SAVE.inv.push(orb, ring, res, rel, arm, w1, w2);
SAVE.equip['catRogue'] = { accessory: orb.uid };
""")
chg = json.loads(ev("JSON.stringify(autoEquipAll())"))
check("autoEquip fills all 5 slots for team", ev("SLOT_ORDER.every(sl => !!equippedItem('smith', sl))") and ev("!!equippedItem('catRogue','weapon')") and ev("!!equippedItem('catRogue','accessory')"))
check("accessory upgraded to 공속+8% ring", ev("equippedItem('smith','accessory').name === '정예 기사의 반지'"), ev("equippedItem('smith','accessory').name"))
check("resonance & relic populated", ev("equippedItem('smith','resonance').name === '공명 구슬' && equippedItem('smith','relic').name === '황금 성배'"))
check("old +5% orb kept on catRogue (minimal churn)", ev("equippedItem('catRogue','accessory').name === '혜진 유리 구슬'"))
check("weapon specialization: smith gets hammer, catRogue dagger", ev("equippedItem('smith','weapon').name === '강철 망치' && equippedItem('catRogue','weapon').name === '흑요석 단검'"))
check("no item double-equipped", ev("""(()=>{ const seen={}; for (const cid of Object.keys(SAVE.roster)) for (const sl of SLOT_ORDER) { const it = equippedItem(cid, sl); if (!it) continue; if (seen[it.uid]) return false; seen[it.uid]=1; } return true; })()"""))

# 드롭 경로: 더 좋은 반지가 떨어지면 autoEquipItem 이 교체
ev("""const ring2 = makeItem(2, { slot:'accessory', type:'ring', stat:'spd' }); ring2.val = 0.10; ring2.crit = 0.01; ring2.name = '최고급 반지'; SAVE.inv.push(ring2);""")
r = json.loads(ev("JSON.stringify(autoEquipItem(ring2))"))
check("drop path auto-equips better item", r and r.get("slot") == "accessory" and ev("equippedItem(ring2.charId||'smith','accessory').name === '최고급 반지'"), r)

# 출전 우선: 벤치가 최고 무기를 들고 있어도 출전 영웅으로 이동
ev("""
SAVE.inv = []; SAVE.equip = {};
SAVE.roster = { smith: 3, abyssWarden: 2 };
SAVE.team = ['smith'];
const wBig = makeItem(4, { slot:'weapon', type:'sword' }); wBig.name='강한 검'; wBig.atk = 200; wBig.crit = 0.05;
const wSmall = makeItem(1, { slot:'weapon', type:'sword' }); wSmall.name='약한 검'; wSmall.atk = 10; wSmall.crit = 0.01;
SAVE.inv.push(wBig, wSmall);
SAVE.equip['abyssWarden'] = { weapon: wBig.uid };
SAVE.equip['smith'] = { weapon: wSmall.uid };
autoEquipAll();
""")
check("team priority over bench", ev("equippedItem('smith','weapon').name === '강한 검'"), ev("equippedItem('smith','weapon').name"))

# 자동장착 OFF면 건드리지 않음
ev("SAVE.autoEquip = false; const __before = JSON.stringify(SAVE.equip); autoEquipAll();")
check("autoEquip OFF does nothing", ev("JSON.stringify(SAVE.equip) === __before"))
ev("SAVE.autoEquip = true;")

# ── 2) 스킬·궁 상세 데이터: 30종 전부 + 수치가 실제 전투 계수와 일치(대표 검증) ──
check("all 30 chars have skill/ult info", ev("CHARS.every(c => c.skill && c.skill.info && c.ult && c.ult.info)"))
check("wanderer skill 0.85×3=255%", ev("CH_BY_ID.wanderer.skill.info.mul === 0.85 && CH_BY_ID.wanderer.skill.info.hits === 3"))
check("shadowNinja skill 2.6 exta crit note", ev("CH_BY_ID.shadowNinja.skill.info.mul === 2.6 && /치명/.test(CH_BY_ID.shadowNinja.skill.info.fx)"))
check("saintess heal 3.2 lowest", ev("CH_BY_ID.saintess.skill.info.kind === 'heal' && CH_BY_ID.saintess.skill.info.healMul === 3.2 && CH_BY_ID.saintess.skill.info.healTarget === 'lowest'"))
check("bard ult heal 28% all", ev("CH_BY_ID.bard.ult.info.healPct === 0.28 && CH_BY_ID.bard.ult.info.healTarget === 'all'"))
check("short names all 30", ev("CHARS.every(c => c.short && c.short.length >= 2 && c.short.length <= 4)"))

# ── 3) 덱 바: 이름표 + 궁 게이지 + READY 클릭 발동 + 정보 아이콘 ──
ev("""
SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
for (const id of SAVE.team) SAVE.roster[id] = 4;
SAVE.inv = []; SAVE.equip = {}; SAVE.autoUlt = false; G.autoUlt = false;
G.screen = 'battle'; G.mode = 'stage'; G.replay = false; startBattle('stage'); G.battle.introT = 0; __step(2);
""")
check("bench short name labels exist (data)", ev("CH_BY_ID.bard.short === '음유시인' && CH_BY_ID.wanderer.short === '붉은검사' && CH_BY_ID.catRogue.short === '도적냥'"))
ev("const __uw = G.battle.units.find(u => u.side==='ally' && u.charId==='wanderer'); __uw.mana = 45; __step(1);")
hot45 = json.loads(ev("JSON.stringify(IN.hotPrev.filter(b=>b.data==='wanderer'&&(b.id==='charSlot'||b.id.indexOf('ult_')===0)).map(b=>b.id))"))
check("not ready -> card click opens detail (charSlot), info icon present", hot45.count("charSlot") == 2 and "ult_wanderer" not in hot45, hot45)
ev("__uw.mana = 100; __step(1);")
hot100 = json.loads(ev("JSON.stringify(IN.hotPrev.filter(b=>b.data==='wanderer'&&(b.id==='charSlot'||b.id.indexOf('ult_')===0)).map(b=>b.id))"))
check("ready -> card click fires ult (ult_ hot) + info icon stays charSlot", "ult_wanderer" in hot100 and hot100.count("charSlot") == 1, hot100)
clicked = ev("__clickXY((()=>{const b=IN.hotPrev.find(x=>x.id==='ult_wanderer'); return b.x+b.w/2;})(), (()=>{const b=IN.hotPrev.find(x=>x.id==='ult_wanderer'); return b.y+b.h/2;})())")
check("ult fired from bench card", clicked == "ok:ult_wanderer" and ev("G.ultBanner && G.ultBanner.skill === '섬광 연참'"), clicked)
check("gauge resets after fire (< 100)", ev("G.battle.units.find(u=>u.charId==='wanderer'&&u.side==='ally').mana < 100"))
check("top HUD ult strip removed", ev("typeof drawUltStrip === 'undefined'"))
check("HUD slimmer (26) and field taller", ev("LAYOUT.hud === 26 && LAYOUT.field.h >= 190"), ev("JSON.stringify(LAYOUT.field)"))

# ── 4) 장비창 UI: 스킬/궁 버튼 → 상세 선택 전환 + 30종 렌더 무오류 ──
ev("G.screen = 'roster'; G.selectedChar = 'wanderer'; UI.slotSel = 'weapon'; UI.skillSel = null; __step(1);")
ev("__clickXY((()=>{const b=IN.hotPrev.find(x=>x.id==='skillSel'&&x.data==='skill'); return b.x+b.w/2;})(), (()=>{const b=IN.hotPrev.find(x=>x.id==='skillSel'&&x.data==='skill'); return b.y+b.h/2;})())")
ev("__step(1)")
check("skillSel click selects skill detail", ev("UI.skillSel === 'skill'"))
ev("__clickXY((()=>{const b=IN.hotPrev.find(x=>x.id==='skillSel'&&x.data==='ult'); return b.x+b.w/2;})(), (()=>{const b=IN.hotPrev.find(x=>x.id==='skillSel'&&x.data==='ult'); return b.y+b.h/2;})())")
ev("__step(1)")
check("skillSel click switches to ult detail", ev("UI.skillSel === 'ult'"))
ev("__clickXY((()=>{const b=IN.hotPrev.find(x=>x.id==='skillSel'&&x.data==='ult'); return b.x+b.w/2;})(), (()=>{const b=IN.hotPrev.find(x=>x.id==='skillSel'&&x.data==='ult'); return b.y+b.h/2;})())")
ev("__step(1)")
check("clicking same skill button toggles back", ev("UI.skillSel === null"))
ev("__click('slotSel')")
check("slot click clears skillSel", ev("UI.skillSel === null && UI.slotSel === 'weapon'"))
ev("""
(()=>{ for (const c of CHARS) SAVE.roster[c.id] = 3; })()
""")
res = json.loads(ev("""JSON.stringify((()=>{ const out=[]; for (const c of CHARS) { G.screen='roster'; G.selectedChar=c.id; for (const sk of ['skill','ult',null]) { UI.skillSel = sk; try { draw(); } catch(e) { out.push(c.id+':'+sk+':'+e); } } } return out; })())"""))
check("all 30 chars render skill/ult/slot panels without error", len(res) == 0, res[:3])

# ── 5) 전투 이동: 중앙선 제거 — 근접이 반대편 원거리까지 넘어가 공격 ──
ev("""
G.screen='battle'; G.selectedChar=null;
SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
const grades = { wanderer: 6, guardian: 5, paladin: 6, dragonKnight: 5, moonElf: 5, saintess: 4, pyromancer: 5, clockwork: 4 };
for (const id in grades) SAVE.roster[id] = grades[id];
G.stage = 12; G.mode = 'stage'; G.replay = false; startBattle('stage'); G.battle.introT = 0;
""")
mv = json.loads(ev("""JSON.stringify((()=>{
  const cx = LAYOUT.field.x + LAYOUT.field.w/2;
  let allyMeleeCross = null, enemyMeleeCross = null, allyMeleeMax = -1, enemyMeleeMin = 1e9;
  for (let i = 0; i < 3000 && G.battle && !G.battle.over; i++) {
    __step(1);
    for (const u of G.battle.units) {
      if (u.dead) continue;
      if (u.side === 'ally' && u.range < 30) { allyMeleeMax = Math.max(allyMeleeMax, u.x); if (!allyMeleeCross && u.x > cx + 5) allyMeleeCross = u.charId; }
      if (u.side === 'enemy' && u.range < 30) { enemyMeleeMin = Math.min(enemyMeleeMin, u.x); if (!enemyMeleeCross && u.x < cx - 5) enemyMeleeCross = 'enemyMelee'; }
    }
  }
  return { cx: Math.round(cx), allyMeleeCross, enemyMeleeCross, allyMeleeMax: Math.round(allyMeleeMax), enemyMeleeMin: Math.round(enemyMeleeMin) };
})())"""))
check("ally melee crosses center line", mv["allyMeleeCross"] is not None and mv["allyMeleeMax"] > mv["cx"] + 5, mv)
check("enemy melee crosses center line", mv["enemyMeleeCross"] is not None and mv["enemyMeleeMin"] < mv["cx"] - 5, mv)

# mobile layout
ctx2 = run(viewport=(390, 844))
ctx2.eval("__step(5)")
check("mobile boots without error", json.loads(ctx2.eval("JSON.stringify({errs:__errors.length, hud:LAYOUT.hud, portrait:LAYOUT.portrait, bench:LAYOUT.bench.h})"))["errs"] == 0)
check("desktop run has zero errors", json.loads(ev("JSON.stringify(__errors.length)")) == 0, ev("JSON.stringify(__errors).slice(0,300)"))

print("RESULT:", "ALL PASS" if not fails else ("FAILS: " + ", ".join(fails)))
