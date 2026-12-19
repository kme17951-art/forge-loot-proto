import asyncio, sys, json, os
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/")
PREFIX = os.environ.get("PREFIX", "forge-r4-local-")
MOBILE_ONLY = os.environ.get("MOBILE_ONLY", "0") == "1"

SETUP = """() => {
  SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
  const grades = { wanderer: 5, guardian: 4, paladin: 6, dragonKnight: 4, moonElf: 5, saintess: 3, pyromancer: 4, clockwork: 3 };
  for (const id in grades) { SAVE.roster[id] = grades[id]; SAVE.seenChars[id] = 1; }
  SAVE.gold = 500000; SAVE.shards = 240; SAVE.essence = 88; SAVE.tickets = 3; SAVE.best = 15; SAVE.stage = 15; G.stage = 15;
  SAVE.newChars = {}; SAVE.rows = { wanderer: 'front', guardian: 'front', paladin: 'front', dragonKnight: 'front', moonElf: 'back', saintess: 'back', pyromancer: 'back', clockwork: 'mid' };
  SAVE.inv = []; SAVE.equip = {}; SAVE.autoEquip = true;
  for (const id of SAVE.team) for (const sl of SLOT_ORDER) { const it = makeItem(4, { slot: sl }); it.plus = sl === 'weapon' ? 4 : 2; SAVE.inv.push(it); equipTo(id, it.uid, sl); }
  SAVE.autoUlt = false;
  G.screen = 'battle'; G.mode = 'stage'; G.replay = false; G.autoUlt = false;
  startBattle('stage');
}"""

async def hot_box(pg, id, data=None):
    return await pg.evaluate("""([id, data]) => {
        const list = IN.hotPrev || [];
        for (let i = list.length - 1; i >= 0; i--) {
            const b = list[i];
            if (b.id !== id || b.disabled) continue;
            if (data !== null && b.data !== data) continue;
            return { x: b.x, y: b.y, w: b.w, h: b.h, data: b.data };
        }
        return null;
    }""", [id, data])

async def click_hot(pg, id, data=None, wait=180):
    b = await hot_box(pg, id, data)
    if not b:
        raise RuntimeError(f"hot not found: {id} data={data}")
    pt = await pg.evaluate("""(b) => { const r = cv.getBoundingClientRect(); return { x: r.left + (b.x + b.w/2) * r.width / V.w, y: r.top + (b.y + b.h/2) * r.height / V.h }; }""", b)
    await pg.mouse.click(pt["x"], pt["y"])
    await pg.wait_for_timeout(wait)
    return b

async def desktop(pw, report, errs):
    b = await pw.chromium.launch()
    pg = await b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
    await pg.goto(BASE + "index.html")
    await pg.wait_for_timeout(900)
    await pg.evaluate(SETUP)
    await pg.wait_for_timeout(2200)
    report["desktop_env"] = await pg.evaluate("""() => ({
        hud: LAYOUT.hud, bench: LAYOUT.bench, field: LAYOUT.field, vw: V.w, vh: V.h,
        ultStripGone: typeof drawUltStrip === 'undefined',
        benchLabels: SAVE.team.map(id => (CH_BY_ID[id].short || CH_BY_ID[id].name)),
        unitsAlly: G.battle.units.filter(u=>u.side==='ally').length,
        benchHots: IN.hotPrev.filter(b => b.id === 'charSlot' || b.id.startsWith('ult_')).length,
    })""")
    await pg.screenshot(path=OUT + PREFIX + "battle.png")

    # ── 하단 덱 바 궁극기 게이지 100% → 궁 READY 맥박 + 카드 클릭 발동 ──
    await pg.evaluate("""() => {
        const u = G.battle.units.find(x => x.side === 'ally' && x.charId === 'wanderer');
        u.mana = 100; G.t += 0.2;
    }""")
    await pg.wait_for_timeout(180)
    report["bench_ready"] = await pg.evaluate("""() => {
        const b = IN.hotPrev.find(x => x.id === 'ult_wanderer');
        const info = IN.hotPrev.filter(x => x.id === 'charSlot' && x.data === 'wanderer');
        const u = G.battle.units.find(x => x.side === 'ally' && x.charId === 'wanderer');
        return { readyHot: !!b, infoHot: info.length, mana: Math.round(u.mana), autoUlt: SAVE.autoUlt };
    }""")
    await pg.screenshot(path=OUT + PREFIX + "battle-ready.png")
    ulthot = await hot_box(pg, "ult_wanderer")
    pt = await pg.evaluate("""(b) => { const r = cv.getBoundingClientRect(); return { x: r.left + (b.x + b.w/2) * r.width / V.w, y: r.top + (b.y + b.h/2) * r.height / V.h }; }""", ulthot)
    await pg.mouse.click(pt["x"], pt["y"])
    await pg.wait_for_timeout(260)
    report["bench_ready_click"] = await pg.evaluate("""() => {
        const u = G.battle.units.find(x => x.side === 'ally' && x.charId === 'wanderer');
        return { manaAfter: Math.round(u.mana), ultBanner: G.ultBanner ? G.ultBanner.skill : null, readyHotAfter: !!IN.hotPrev.find(x => x.id === 'ult_wanderer') };
    }""")
    await pg.screenshot(path=OUT + PREFIX + "battle-ult-fired.png")
    await pg.wait_for_timeout(1400)

    # ── 하단 카드의 i(정보) 아이콘 클릭 → 장비창 열림 ──
    info = await pg.evaluate("""() => {
        const arr = IN.hotPrev.filter(x => x.id === 'charSlot' && x.data === 'guardian');
        const b = arr[arr.length - 1];            // 마지막 = 우상단 정보 아이콘
        return { x: b.x, y: b.y, w: b.w, h: b.h };
    }""")
    pt = await pg.evaluate("""(b) => { const r = cv.getBoundingClientRect(); return { x: r.left + (b.x + b.w/2) * r.width / V.w, y: r.top + (b.y + b.h/2) * r.height / V.h }; }""", info)
    await pg.mouse.click(pt["x"], pt["y"])
    await pg.wait_for_timeout(420)
    report["info_icon_opens_modal"] = await pg.evaluate("() => ({ screen: G.screen, sel: G.selectedChar })")
    await pg.screenshot(path=OUT + PREFIX + "paperdoll.png")

    # ── 슬롯 선택(공명석/유물) → 시너지·슬롯 시인성 캡처 ──
    await click_hot(pg, "slotSel", "resonance", wait=260)
    await click_hot(pg, "slotSel", "relic", wait=260)
    await pg.screenshot(path=OUT + PREFIX + "paperdoll-slot.png")

    # ── [스킬] / [궁] 버튼 클릭 → 하단 상세 패널에 스킬명·쿨타임·계수·예상 피해/회복·효과 표시 ──
    await click_hot(pg, "skillSel", "skill", wait=260)
    report["skill_panel"] = await pg.evaluate("""() => {
        const c = CH_BY_ID[G.selectedChar];
        const st = charStatSummary(c, synergyBonus(SAVE.team.filter(id => CH_BY_ID[id])));
        const inf = c.skill.info, hits = inf.hits || 1;
        return { skillSel: UI.skillSel, name: c.skill.name, cd: c.skill.cd, inf,
                 expectPct: Math.round(inf.mul * hits * 100), expectDmg: Math.round(st.atkV * inf.mul * hits), atk: st.atkV };
    }""")
    await pg.screenshot(path=OUT + PREFIX + "paperdoll-skill.png")

    # 캐릭터 전환(실클릭) → 스킬 선택 해제 확인, 성녀 힐 스킬·궁 상세도 확인
    await click_hot(pg, "charNext", wait=260)
    report["skill_panel_next"] = await pg.evaluate("() => ({ sel: G.selectedChar, skillSel: UI.skillSel })")
    await pg.evaluate("() => { G.selectedChar = 'saintess'; UI.skillSel = 'skill'; UI.slotSel = 'weapon'; UI.bagPage = 0; }")
    await pg.wait_for_timeout(260)
    report["heal_panel"] = await pg.evaluate("""() => {
        const c = CH_BY_ID[G.selectedChar];
        const st = charStatSummary(c, synergyBonus(SAVE.team.filter(id => CH_BY_ID[id])));
        return { sel: G.selectedChar, name: c.skill.name, cd: c.skill.cd, info: c.skill.info, atk: st.atkV, expectHeal: Math.round(st.atkV * c.skill.info.healMul) };
    }""")
    await pg.screenshot(path=OUT + PREFIX + "paperdoll-skill2.png")
    await click_hot(pg, "skillSel", "ult", wait=260)
    report["ult_panel"] = await pg.evaluate("() => ({ skillSel: UI.skillSel, sel: G.selectedChar, name: CH_BY_ID[G.selectedChar].ult.name, info: CH_BY_ID[G.selectedChar].ult.info })")
    await pg.screenshot(path=OUT + PREFIX + "paperdoll-ult.png")
    # 슬롯 클릭 → 스킬 선택 해제 + 장비 상세 복귀
    await click_hot(pg, "slotSel", "weapon", wait=200)
    report["slot_restores"] = await pg.evaluate("() => ({ skillSel: UI.skillSel, slotSel: UI.slotSel })")
    await click_hot(pg, "close", wait=240)

    # ── 5슬롯 자동 장착 실클릭 검증: 자동장착 OFF→ON 토글 클릭 ──
    await pg.evaluate("""() => {
        SAVE.autoEquip = false; writeSave();
        SAVE.inv = []; SAVE.equip = {};
        SAVE.roster = { smith: 3, catRogue: 2, guardian: 2, bard: 2, wanderer: 2 };
        SAVE.team = ['smith', 'catRogue', 'guardian', 'bard', 'wanderer'];
        const mk = (slot, o) => { const it = makeItem(2, { slot, type: o.type, stat: o.stat }); Object.assign(it, o); return it; };
        const oldAcc = mk('accessory', { type: 'idol', stat: 'spd', val: 0.05, crit: 0.01, name: '혜진 유리 구슬' });
        const newAcc = mk('accessory', { type: 'ring', stat: 'spd', val: 0.08, crit: 0.005, name: '정예 기사의 반지' });
        const res = mk('resonance', { type: 'orb', stat: 'spd', val: 0.06, crit: 0.02, name: '공명 구슬' });
        const rel = mk('relic', { type: 'grail', atkPct: 0.05, hpPct: 0.06, crit: 0.02, val: 0.05, name: '황금 성배' });
        const arm = mk('armor', { name: '판금갑옷', hp: 90, def: 0.05, crit: 0 });
        const w1 = mk('weapon', { type: 'hammer', name: '강철 망치', atk: 34, crit: 0.03 });
        const w2 = mk('weapon', { type: 'dagger', name: '흑요석 단검', atk: 26, crit: 0.02 });
        SAVE.inv.push(oldAcc, newAcc, res, rel, arm, w1, w2);
        SAVE.equip['smith'] = { accessory: oldAcc.uid };
        writeSave();
        G.screen = 'battle'; G.selectedChar = null; G.rosterOpen = false; G.gacha = null; G.charFromRoster = false;
        for (let i = 0; i < 4; i++) draw();
    }""")
    await pg.wait_for_timeout(200)
    await click_hot(pg, "autoEquip", wait=300)
    report["auto_equip_click"] = await pg.evaluate("""() => {
        const team = SAVE.team.filter(id => CH_BY_ID[id]);
        const rows = team.map(id => SLOT_ORDER.map(sl => { const it = equippedItem(id, sl); return sl + ':' + (it ? it.name + ' (' + Math.round(itemPower(it)) + ')' : '-'); }));
        const accs = team.map(id => { const it = equippedItem(id, 'accessory'); return it ? it.name : null; });
        const resN = team.filter(id => !!equippedItem(id, 'resonance')).length;
        const relN = team.filter(id => !!equippedItem(id, 'relic')).length;
        const smithAcc = equippedItem('smith', 'accessory');
        return { autoEquip: SAVE.autoEquip, rows, accs, resN, relN, smithAcc: smithAcc && smithAcc.name,
                 msg: G.msg && G.msg.text + ' / ' + G.msg.sub };
    }""")
    # 대기 영웅도 장비 분배 확인
    await pg.screenshot(path=OUT + PREFIX + "after-auto-equip.png")

    report["errors_desktop"] = errs[:10]
    await b.close()

async def mobile(pw, report, errs2):
    b = await pw.chromium.launch()
    pg = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    pg.on("console", lambda m: errs2.append("console:" + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs2.append("pageerror:" + str(e)))
    await pg.goto(BASE + "index.html")
    await pg.wait_for_timeout(900)
    await pg.evaluate(SETUP)
    await pg.wait_for_timeout(2200)
    await pg.evaluate("""() => { const u = G.battle.units.find(x => x.side === 'ally' && x.charId === 'wanderer'); if (u) u.mana = 100; }""")
    await pg.wait_for_timeout(200)
    await pg.screenshot(path=OUT + PREFIX + "mobile-battle.png")
    report["mobile_env"] = await pg.evaluate("() => ({ hud: LAYOUT.hud, bench: LAYOUT.bench, field: LAYOUT.field, vw: V.w, vh: V.h, portrait: LAYOUT.portrait })")
    # 모바일 장비창
    await pg.evaluate("() => { G.screen = 'roster'; G.selectedChar = 'wanderer'; G.charFromRoster = false; UI.slotSel = 'weapon'; UI.skillSel = null; }")
    await pg.wait_for_timeout(500)
    await pg.screenshot(path=OUT + PREFIX + "mobile-paperdoll.png")
    await click_hot(pg, "skillSel", "skill", wait=240)
    await pg.screenshot(path=OUT + PREFIX + "mobile-paperdoll-skill.png")
    report["mobile_skill"] = await pg.evaluate("() => ({ skillSel: UI.skillSel })")
    report["errors_mobile"] = errs2[:10]
    await b.close()

async def main():
    report = {}
    errs, errs2 = [], []
    async with async_playwright() as pw:
        if not MOBILE_ONLY:
            await desktop(pw, report, errs)
        else:
            report["errors_desktop"] = []
        await mobile(pw, report, errs2)
    print(json.dumps(report, ensure_ascii=False, indent=1))

asyncio.run(main())
