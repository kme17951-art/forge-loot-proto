"""라운드9 검증 — 픽셀 던전 아레나 배경 · 16비트 도트 눈매 · 성격/특성 · 말풍선 · 집중 점사 · 용병단 리그
   · TRAITS 8종(저돌적·철벽·재빠름·행운아·명석함·다정함·침착함·욕심쟁이) + 실제 스탯 보정
   · 기존 세이브(특성 없음) 자동 부여 · 신규 소환 특성 부여
   · 🎯 집중 타겟 지정/해제/사망 해제 · 아군 우선 타겟 · 집중 피해 +10%
   · 말풍선: 전투 시작 · 소환 · 승리/보스 격파, 최대 2개 · 겹침 방지 · 수명 만료
   · 용병단 리그 5단계(브론즈→실버→골드→플래티넘→챔피언스) · 순위/승격 목표 · 승격 토스트
   · 픽셀 아레나 배경 캐시 · 픽셀 화로 · 27종 도트 점눈(작은 하이라이트)
"""
import sys, json
sys.path.insert(0, "/workspace/work/forge-loot-proto/tests")
from qjs_harness import run

fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ((" " + str(extra)) if extra else ""))
    if not cond: fails.append(name)

ctx = run(viewport=(1280, 800))
ev = ctx.eval
ev("__step(3)")

# ── 1) 성격·특성 데이터 ──
tr = json.loads(ev("""(() => {
  const names = TRAIT_ORDER.map(id => TRAITS[id] && TRAITS[id].name);
  const allMod = TRAIT_ORDER.every(id => {
    const t = TRAITS[id], m = traitMods(id);
    return t && t.name && t.desc && typeof m.atkMul === 'number' && typeof m.hpMul === 'number' && typeof m.haste === 'number';
  });
  // 30종 영웅 기본 배정 분포
  const dist = {};
  CHARS.forEach(c => { const id = traitDefaultFor(c.id); dist[id] = (dist[id] || 0) + 1; });
  const valid = CHARS.every(c => !!traitDef(traitDefaultFor(c.id)));
  return JSON.stringify({ n: TRAIT_ORDER.length, names, allMod, dist, valid, keys: Object.keys(TRAITS).length });
})()"""))
check("R9: 8 personality traits defined with names/desc/modifiers", tr["n"] == 8 and tr["keys"] == 8 and tr["allMod"], json.dumps(tr["names"], ensure_ascii=False))
needNames = ["저돌적", "철벽", "재빠름", "행운아", "명석함", "다정함"]
check("R9: trait names include 저돌적·철벽·재빠름·행운아·명석함·다정함", all(n in tr["names"] for n in needNames), str(tr["names"]))
check("R9: every one of the 30 heroes maps to a valid default trait, all 8 used (>=2 each)", tr["valid"] and len(tr["dist"]) == 8 and min(tr["dist"].values()) >= 2, json.dumps(tr["dist"]))

# ── 2) 기존 세이브 호환: 특성 없는 세이브에 자동 부여 ──
mig = json.loads(ev("""(() => {
  const backup = JSON.parse(JSON.stringify(SAVE));
  try {
    // 특성이 없던 구버전 세이브를 localStorage 에 넣고 loadSave() 재현
    const old = JSON.parse(JSON.stringify(SAVE));
    delete old.traits;
    old.roster = { wanderer: 3, guardian: 2, paladin: 1, catRogue: 0 };
    old.team = ['wanderer', 'guardian', 'paladin', 'catRogue'];
    localStorage.setItem(SAVE_KEY, JSON.stringify(old));
    loadSave();
    const after = { hasAll: ['wanderer','guardian','paladin','catRogue'].every(id => !!traitDef(SAVE.traits[id])), traits: SAVE.traits,
                    ensureAgain: ensureTraits() === false };
    // 특성이 이미 있는 영웅의 값은 유지
    SAVE.traits.wanderer = 'lucky';
    ensureTraits();
    after.kept = SAVE.traits.wanderer === 'lucky';
    // 로드 직후 배운 값 복원
    localStorage.setItem(SAVE_KEY, JSON.stringify(backup));
    SAVE = backup;
    return JSON.stringify(after);
  } catch (e) { return JSON.stringify({ err: String(e) }); }
})()"""))
check("R9: old save without traits gets traits auto-assigned on load", mig.get("hasAll") is True and mig.get("ensureAgain") is True, json.dumps(mig, ensure_ascii=False))
check("R9: existing trait values are preserved by ensureTraits()", mig.get("kept") is True)

# 신규 영웅: ensureTrait / rollSummonOne
newtr = json.loads(ev("""(() => {
  const backup = JSON.parse(JSON.stringify(SAVE));
  try {
    delete SAVE.traits.paladin;
    ensureTrait('paladin');
    const a = traitDef(SAVE.traits.paladin) ? SAVE.traits.paladin : null;
    SAVE.gold = 999999; SAVE.roster = {}; SAVE.traits = {}; SAVE.team = [];
    for (let i = 0; i < 40; i++) { SAVE.gold = 999999; rollSummonOne(); }
    const owned = Object.keys(SAVE.roster);
    const all = owned.length > 0 && owned.every(id => !!traitDef(SAVE.traits[id]));
    SAVE = backup;
    return JSON.stringify({ a, ownedN: owned.length, all });
  } catch (e) { SAVE = backup; return JSON.stringify({ err: String(e) }); }
})()"""))
check("R9: new hero (ensureTrait / rollSummonOne) receives a trait", bool(newtr.get("a")) and newtr.get("all") is True and newtr.get("ownedN", 0) > 0, json.dumps(newtr))

# ── 3) 특성 실수치 보정 (makeAllyUnit · charStatSummary) ──
eff = json.loads(ev("""(() => {
  const backup = JSON.parse(JSON.stringify(SAVE));
  const _rnd = Math.random;
  try {
    Math.random = () => 0.5;                       // manaRate 등 랜덤 롤을 고정해 특성 배율만 비교
    SAVE.team = ['wanderer']; SAVE.roster = { wanderer: 4 }; SAVE.stars = {}; SAVE.asc = {};
    SAVE.equip = {}; SAVE.inv = []; SAVE.buffs = { atk: 0, hp: 0, spd: 0, crit: 0 }; SAVE.rows = { wanderer: 'mid' };
    const syn = synergyBonus(SAVE.team.filter(id => CH_BY_ID[id]));
    const mk = id => { SAVE.traits.wanderer = id; return makeAllyUnit('wanderer', 0, syn); };
    const lucky = mk('lucky'), reck = mk('reckless'), fort = mk('fortress'), swift = mk('swift'), sage = mk('sage'), kind = mk('kind'), greedy = mk('greedy'), calm = mk('calm');
    const C = CH_BY_ID.wanderer;
    SAVE.traits.wanderer = 'lucky'; const stLucky = charStatSummary(C, syn);
    SAVE.traits.wanderer = 'reckless'; const stReck = charStatSummary(C, syn);
    SAVE.traits.wanderer = 'fortress'; const stFort = charStatSummary(C, syn);
    SAVE.traits.wanderer = 'calm'; const stCalm = charStatSummary(C, syn);
    const out = {
      atkRatio: +(reck.atk / lucky.atk).toFixed(4), hpRatio: +(fort.maxHp / lucky.maxHp).toFixed(4),
      dmgTaken: [calm.dmgTakenMul, reck.dmgTakenMul, fort.dmgTakenMul].map(v => +v.toFixed(4)),
      cdRatio: +(lucky.cd / swift.cd).toFixed(4), speedRatio: +(swift.speed / lucky.speed).toFixed(4),
      critDiff: +(lucky.crit - calm.crit).toFixed(4),
      manaRatio: +(sage.manaRate / lucky.manaRate).toFixed(4),
      dropDiff: +(greedy.dropBonus - calm.dropBonus).toFixed(4),
      healMul: kind.healMul,
      statAtkRatio: +(stReck.atkV / stLucky.atkV).toFixed(4), statHpRatio: +(stFort.hpV / stLucky.hpV).toFixed(4),
      statCritDiff: +(stLucky.critV - stCalm.critV).toFixed(2),
      traitIds: [calm.trait, reck.trait, fort.trait]
    };
    SAVE = backup; Math.random = _rnd;
    return JSON.stringify(out);
  } catch (e) { SAVE = backup; Math.random = _rnd; return JSON.stringify({ err: String(e) }); }
})()"""))
check("R9: trait stat modifiers are real (reckless atk +6%, fortress hp +8%, dmgTaken ±3%)",
      abs(eff["atkRatio"] - 1.06) < 0.011 and abs(eff["hpRatio"] - 1.08) < 0.011 and eff["dmgTaken"] == [0.98, 1.03, 0.97], json.dumps(eff))
check("R9: swift haste/speed, lucky crit +5%, sage mana +8%, greedy drop +6%, kind heal x1.12",
      abs(eff["cdRatio"] - 1.06) < 0.011 and abs(eff["speedRatio"] - 1.05) < 0.011 and abs(eff["critDiff"] - 0.05) < 1e-6
      and abs(eff["manaRatio"] - 1.08) < 0.011 and abs(eff["dropDiff"] - 0.06) < 1e-6 and abs(eff["healMul"] - 1.12) < 1e-6,
      json.dumps({k: eff[k] for k in ("cdRatio", "speedRatio", "critDiff", "manaRatio", "dropDiff", "healMul")}))
check("R9: charStatSummary (detail window numbers) reflects traits too",
      abs(eff["statAtkRatio"] - 1.06) < 0.011 and abs(eff["statHpRatio"] - 1.08) < 0.011 and abs(eff["statCritDiff"] - 5) < 0.6, json.dumps(eff))

# healUnit 실제 회복량: 다정함(kind) +12%
heal = json.loads(ev("""(() => {
  const b = { units: [], fx: [], texts: [], projectiles: [] };
  const tgt = { side: 'ally', hp: 10, maxHp: 1000, x: 10, y: 10, size: 18, dead: false };
  const srcKind = { side: 'ally', healMul: 1.12 }, srcCalm = { side: 'ally', healMul: 1.0 };
  const a = healUnit(b, srcKind, tgt, 100); tgt.hp = 10;
  const c = healUnit(b, srcCalm, tgt, 100);
  return JSON.stringify({ kind: a, calm: c });
})()"""))
check("R9: healUnit applies kind trait heal bonus (+12%)", heal["kind"] == 112 and heal["calm"] == 100, json.dumps(heal))

# ── 4) 🎯 집중 타겟: 지정/해제 · 아군 우선 타격 · +10% 피해 ──
ev("""(() => {
  SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
  for (const id of SAVE.team) { SAVE.roster[id] = 4; SAVE.seenChars[id] = 1; SAVE.traits[id] = 'calm'; }
  SAVE.prepTimer = false; SAVE.cells = {}; SAVE.autoUlt = false; SAVE.best = 12; SAVE.stage = 12;
  G.screen = 'battle'; G.mode = 'stage'; G.stage = 12; G.auto = false; G.replay = false; G.battle = null;
  startBattle('stage'); __step(2);
  G.battle.introT = 0; __step(1);
})()""")
focus = json.loads(ev("""(() => {
  const b = G.battle;
  const foes = b.units.filter(u => u.side === 'enemy' && !u.dead);
  const target = foes[foes.length - 1];          // 가장 먼 적
  const allies = b.units.filter(u => u.side === 'ally' && !u.dead);
  // 기존 타겟 캐시를 일부러 다른 적으로 채워 둔다
  allies.forEach(a => { a.target = foes[0]; });
  const on = setFocusTarget(b, target);
  const allPick = allies.every(a => chooseTarget(b, a) === target);
  const cleared = allies.every(a => a.target === null);
  const out = { on, focusSet: b.focus === target, allPick, cleared, name: target.name };
  // 같은 적을 다시 누르면 집중 해제
  const off = setFocusTarget(b, target);
  out.off = off; out.focusAfterOff = b.focus;
  // 다시 지정 후 피해 +10% 검증 (동일 조건의 두 적)
  setFocusTarget(b, target);
  const src = allies[0];
  const mkT = (hp) => ({ side: 'enemy', name: 'dummy', hp, maxHp: hp, x: 400, y: 100, size: 18, dead: false, dmgTakenMul: 1, guardT: 0, hitFlash: 0, hurtT: 0, isBoss: false, charId: null, key: 'goblin' });
  const plain = mkT(1000), focused = mkT(1000);
  b.focus = focused;
  dealDamage(b, src, plain, 100, false, 'melee');
  dealDamage(b, src, focused, 100, false, 'melee');
  out.plainDmg = 1000 - plain.hp; out.focusDmg = 1000 - focused.hp;
  // 적은 집중 대상이 아군이어도 무시(집중은 아군→적 전용)
  b.focus = plain; const en = b.units.find(u => u.side === 'enemy' && !u.dead);
  out.enemyTargetNotFocus = chooseTarget(b, en) !== plain;
  // 사망 시 집중 해제
  b.focus = focused; focused.hp = 0; focused.dead = true;
  out.focusDeadIgnored = focusTargetOf(b) === null;
  b.focus = null;
  return JSON.stringify(out);
})()"""))
check("R9: clicking an enemy sets 🎯 focus target and all allies prioritize it", focus["on"] is True and focus["focusSet"] is True and focus["allPick"] is True and focus["cleared"] is True, json.dumps(focus, ensure_ascii=False))
check("R9: clicking the same enemy again clears focus", focus["off"] is False and focus["focusAfterOff"] is None, json.dumps(focus))
check("R9: focused target takes +10% damage from allies (100 -> 110)", focus["plainDmg"] == 100 and focus["focusDmg"] == 110, "plain=%s focus=%s" % (focus["plainDmg"], focus["focusDmg"]))
check("R9: focus target death clears focus; enemies are unaffected by focus", focus["focusDeadIgnored"] is True and focus["enemyTargetNotFocus"] is True, json.dumps(focus))

# 실제 클릭(onFieldClick)으로 적 지정 · 아군 클릭은 상세창 유지
click = json.loads(ev("""(() => {
  const b = G.battle;
  // 클릭 전 전투가 끝나지 않도록 아군·적 체력 회복
  b.units.forEach(u => { if (!u.dead) u.hp = u.maxHp; });
  const foe = b.units.find(u => u.side === 'enemy' && !u.dead && !u.isBoss);
  onFieldClick({ x: foe.x, y: foe.y - 12 });
  const viaClick = b.focus === foe;
  const offClick = (onFieldClick({ x: foe.x, y: foe.y - 12 }), b.focus === null);
  // 아군 클릭 → 상세창
  const ally = b.units.find(u => u.side === 'ally' && !u.dead && u.charId);
  onFieldClick({ x: ally.x, y: ally.y - 16 });
  const opened = G.screen === 'roster' && G.selectedChar === ally.charId;
  G.screen = 'battle'; G.selectedChar = null; G.charFromRoster = false;
  return JSON.stringify({ viaClick, offClick, opened });
})()"""))
check("R9: onFieldClick enemy -> focus, same enemy -> off; ally click still opens detail", click["viaClick"] is True and click["offClick"] is True and click["opened"] is True, json.dumps(click))

# ── 5) 말풍선 ──
bub = json.loads(ev("""(() => {
  const out = {};
  const b = G.battle;
  b.bubbles = [];
  // 전투 시작 말풍선: 이미 startBattle 에서 1~2개 예약됨 → 새로 시작해 확인
  SAVE.prepTimer = false; startBattle('stage'); __step(2); G.battle.introT = 0;
  const b2 = G.battle;
  out.startCount = b2.bubbles.length;
  out.startRange = b2.bubbles.length >= 1 && b2.bubbles.length <= 2;
  out.startTexts = b2.bubbles.map(x => x.text);
  // 0.8초 뒤 표시(활성) 상태 확인
  __step(55);   // ~0.92s
  const active = b2.bubbles.filter(x => x.t >= 0 && x.t < x.dur);
  out.activeAfter = active.length;
  out.maxActive = active.length <= 2;
  // 최대 2개 제한: 서로 먼 아군 4명에게 추가로 말풍선 시도
  b2.bubbles = [];
  const allies = b2.units.filter(u => u.side === 'ally' && !u.dead && u.charId);
  allies.forEach((u, i) => { u.x = 30 + i * 50; u.y = 150 + (i % 2) * 30; });
  const added = allies.slice(0, 4).map(u => addBubble(b2, u, '테스트 ' + u.charId, 1.5, 0));
  out.addedCount = added.filter(Boolean).length;
  out.liveCount = b2.bubbles.filter(x => x.t < x.dur).length;
  // 겹치는 위치의 다른 영웅은 거부 (현재 살아 있는 말풍선: allies[2], allies[3])
  const near = { side: 'ally', charId: 'bard', dead: false, x: allies[3].x + 10, y: allies[3].y + 5 };
  b2.units.push(near);
  out.overlapRejected = addBubble(b2, near, '겹침', 1.5, 0) === null;
  // 같은 영웅 중복 거부
  out.sameRejected = addBubble(b2, allies[3], '중복', 1.5, 0) === null;
  // 수명 만료: 2.2초 경과 후 모두 사라짐
  __step(140);
  out.afterExpire = b2.bubbles.length;
  // 승리 말풍선
  b2.bubbles = [];
  b2.units.filter(u => u.side === 'enemy').forEach(u => { u.dead = true; u.deadT = 1; });
  endBattle(b2, true);
  out.victoryBubbles = b2.bubbles.length;
  out.victoryTexts = b2.bubbles.map(x => x.text);
  // 소환 말풍선
  const b3 = G.battle; b3.bubbles = [];
  const nm = b3.units.find(u => u.side === 'ally' && !u.dead && u.charId);
  const sb = sayOnSummon([{ charId: nm.charId, dup: false, upgraded: false, grade: 3 }]);
  out.summonBubble = !!sb && b3.bubbles.length === 1;
  // 소환 결과창을 닫으면 말풍선 (G.gacha.sayPending → closeGacha)
  G.gacha = { results: [{ charId: nm.charId, dup: false, upgraded: false, grade: 3 }], t: 1, cost: 0, n: 1, sayPending: true };
  b3.bubbles = [];
  closeGacha();
  out.closeGachaSay = b3.bubbles.length === 1 && G.gacha === null;
  return JSON.stringify(out);
})()"""))
check("R9: battle start shows 1-2 speech bubbles among allies", bub["startRange"] is True and 1 <= bub["activeAfter"] <= 2, json.dumps(bub, ensure_ascii=False))
check("R9: bubbles are capped at 2, never overlap, no duplicate on same hero", bub["addedCount"] == 4 and bub["liveCount"] == 2 and bub["overlapRejected"] is True and bub["sameRejected"] is True, json.dumps(bub))
check("R9: bubbles expire after their short lifetime", bub["afterExpire"] == 0, json.dumps(bub))
check("R9: victory / boss-kill shows speech bubbles", 1 <= bub["victoryBubbles"] <= 2, json.dumps(bub, ensure_ascii=False))
check("R9: summon creates a hero speech bubble (direct + when closing gacha)", bub["summonBubble"] is True and bub["closeGachaSay"] is True, json.dumps(bub))

# ── 6) 용병단 리그 ──
lg = json.loads(ev("""(() => {
  const pts = [1, 5, 9, 10, 15, 16, 19, 20, 25, 29, 30, 35, 39, 40, 45, 49, 60];
  const rows = pts.map(p => { const L = leagueOf(p); return { p, id: L.id, name: L.name, rank: L.rank, total: L.rankTotal, nextBest: L.nextBest, need: L.need, top: L.top, prog: +L.progress.toFixed(2) }; });
  const mono = rows.every((r, i) => i === 0 || LEAGUES.findIndex(x => x.id === r.id) >= LEAGUES.findIndex(x => x.id === rows[i - 1].id));
  const rankIn = [leagueOf(1).rank, leagueOf(5).rank, leagueOf(9).rank];
  const txt = leagueText(leagueOf(16));
  return JSON.stringify({ rows, mono, rankIn, txt, ids: LEAGUES.map(x => x.name) });
})()"""))
rows = {r["p"]: r for r in lg["rows"]}
check("R9: league tiers 브론즈→실버→골드→플래티넘→챔피언스 linked to stage", [r["id"] for r in lg["rows"] if r["p"] in (1, 10, 20, 30, 40)] == ["bronze", "silver", "gold", "platinum", "champions"] and lg["mono"], json.dumps(lg["ids"], ensure_ascii=False))
check("R9: league rank improves as stage rises inside a tier (1 stage: 9th -> 9 stages: 1st)", lg["rankIn"] == [9, 5, 1], str(lg["rankIn"]))
check("R9: next promotion goal & remaining stages are computed", rows[9]["nextBest"] == 10 and rows[9]["need"] == 1 and rows[16]["nextBest"] == 20 and rows[16]["need"] == 4 and rows[49]["top"] is True, json.dumps({k: rows[k] for k in (9, 16, 49)}))
check("R9: leagueText shows rank + promotion goal", ("4위" in lg["txt"]) and ("승격" in lg["txt"]) and ("S20" in lg["txt"]), lg["txt"])

# 리그 승격 토스트: S9 클리어 → S10 도달 → 실버 승격
prom = json.loads(ev("""(() => {
  const backup = JSON.parse(JSON.stringify(SAVE));
  try {
    SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
    for (const id of SAVE.team) { SAVE.roster[id] = 4; SAVE.seenChars[id] = 1; }
    SAVE.best = 9; SAVE.stage = 9; SAVE.gold = 0; SAVE.auto = false;
    G.stage = 9; G.mode = 'stage'; G.replay = false; G.toast = []; G.leagueUp = null;
    const b = { mode: 'stage', over: false, result: null, units: [], projectiles: [], fx: [], texts: [], gained: 0, itemsGained: 0, stage: 9, info: { stage: 9, isBoss: false, name: '스테이지 9', gold: 35, dropChance: 0.34, list: [] }, replay: false, bubbles: [], focus: null };
    endBattle(b, true);
    const out = { best: SAVE.best, league: leagueOf(SAVE.best).id, toast: G.toast.map(t => t.text), leagueUp: G.leagueUp ? G.leagueUp.name : null };
    SAVE = backup; G.leagueUp = null; G.toast = [];
    return JSON.stringify(out);
  } catch (e) { SAVE = backup; return JSON.stringify({ err: String(e) }); }
})()"""))
check("R9: clearing S9 promotes to 실버 리그 with toast + banner", prom.get("best") == 10 and prom.get("league") == "silver" and any("승격" in t and "실버" in t for t in prom.get("toast", [])) and prom.get("leagueUp") == "실버 리그", json.dumps(prom, ensure_ascii=False))

# ── 7) 16비트 도트 눈매 (27종 · 30종 중 골렘/로봇/호박 제외) ──
eyes = json.loads(ev("""(() => {
  const special = { stoneGolem: 1, clockwork: 1, pumpkinFairy: 1 };
  const out = { bad: [], n: 0, whites: [], mins: { n: 99, colored: 99, distinct: 99, white: 0 } };
  for (const c of CHARS) {
    if (special[c.id]) continue;
    const s = RIG.pixelStats('hero', c.id, 'idle0');
    if (!s || !s.eye) { out.bad.push(c.id + ':noeye'); continue; }
    out.n++;
    out.whites.push(s.eye.white);
    out.mins.n = Math.min(out.mins.n, s.eye.n); out.mins.colored = Math.min(out.mins.colored, s.eye.colored);
    out.mins.distinct = Math.min(out.mins.distinct, s.eye.distinct);
    if (!(s.eye.n >= 8 && s.eye.colored >= 7 && s.eye.white >= 1 && s.eye.white <= 2 && s.eye.distinct >= 4)) out.bad.push(c.id + ':' + JSON.stringify(s.eye));
    // 공격 프레임에서도 유지
    const a = RIG.pixelStats('hero', c.id, 'atk');
    if (!a.eye || a.eye.white < 1 || a.eye.white > 2) out.bad.push(c.id + ':atk:' + JSON.stringify(a.eye));
  }
  // 대표 샘플: 감은 표정(승리/피격)은 눈 픽셀 0 (표정 유지)
  out.winEyes = RIG.pixelStats('hero', 'wanderer', 'win1').eye;
  out.hurtEyes = RIG.pixelStats('hero', 'wanderer', 'hurt').eye;
  out.wanderer = RIG.pixelStats('hero', 'wanderer', 'idle0').eye;
  out.pyro = RIG.pixelStats('hero', 'pyromancer', 'idle0').eye;
  out.cat = RIG.pixelStats('hero', 'catRogue', 'idle0').eye;
  out.dragon = RIG.pixelStats('hero', 'dragonborn', 'idle0').eye;
  out.dragonlet = RIG.pixelStats('hero', 'babyDragon', 'idle0').eye;
  return JSON.stringify(out);
})()"""))
check("R9: 27 humanoid/cat/dragon heroes have 16-bit dot eyes (>=8 px, >=7 colored, 1-2 white highlight px)", len(eyes["bad"]) == 0 and eyes["n"] == 27, str(eyes["bad"][:4]))
check("R9: dot eye highlight is small (<=2 white px, never a big white sclera) across all", max(eyes["whites"]) <= 2 and min(eyes["whites"]) >= 1, str(sorted(set(eyes["whites"]))))
check("R9: attack frame keeps dot eyes; win/hurt frames still close eyes (표정 유지)", eyes["hurtEyes"]["n"] == 0 and eyes["winEyes"]["n"] == 0 and eyes["wanderer"]["white"] == 1, json.dumps({"w": eyes["wanderer"], "p": eyes["pyro"], "c": eyes["cat"], "d": eyes["dragon"], "dl": eyes["dragonlet"], "hurt": eyes["hurtEyes"], "win": eyes["winEyes"]}))

# ── 8) 픽셀 던전 아레나 배경 (캐시 · 화로 · 문양) ──
bg = json.loads(ev("""(() => {
  __step(3);
  const f = LAYOUT.field;
  const out = { key: ARENA_BG.key, hasCanvas: !!ARENA_BG.c, dir: [ARENA_BG.c && ARENA_BG.c.width, ARENA_BG.c && ARENA_BG.c.height], field: [f.w, f.h] };
  out.keyMatches = ARENA_BG.key === (f.w + 'x' + f.h);
  const c1 = ARENA_BG.c;
  __step(2);
  out.cached = ARENA_BG.c === c1;                       // 같은 크기면 배경 재생성 없음
  const built = buildArenaBg(f);
  out.builtSize = [built.width, built.height];
  out.fns = ['arenaHash', 'buildArenaBg', 'drawPixelBrazier', 'drawFieldBg'].every(n => typeof globalThis[n] === 'function');
  out.errs = __errors.length;
  return JSON.stringify(out);
})()"""))
check("R9: pixel dungeon arena background is built once & cached per field size", bg["hasCanvas"] and bg["keyMatches"] and bg["cached"] is True and bg["dir"] == bg["field"] and bg["builtSize"] == bg["field"], json.dumps(bg))
check("R9: arena background helpers (tiles/brazier/hash) exist and render with 0 errors", bg["fns"] is True and bg["errs"] == 0, json.dumps(bg))

print("RESULT:", "ALL PASS" if not fails else ("FAILS: " + ", ".join(fails)))
