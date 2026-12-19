import asyncio, sys, json, os
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/")
PREFIX = os.environ.get("PREFIX", "forge-r2-")

async def hot_box(pg, id, data=None, data_is_str=False):
    return await pg.evaluate("""([id, data, useData]) => {
        const list = IN.hotPrev || [];
        for (let i = list.length - 1; i >= 0; i--) {
            const b = list[i];
            if (b.id !== id || b.disabled) continue;
            if (useData && b.data !== data) continue;
            return { x: b.x, y: b.y, w: b.w, h: b.h, data: b.data };
        }
        return null;
    }""", [id, data, data_is_str])

async def click_hot(pg, id, data=None, use_data=None, wait=130):
    if use_data is None: use_data = data is not None
    b = await hot_box(pg, id, data, use_data)
    if not b:
        raise RuntimeError(f"hot not found: {id} data={data}")
    pt = await pg.evaluate("""(b) => { const r = cv.getBoundingClientRect(); return { x: r.left + (b.x + b.w/2) * V.scale, y: r.top + (b.y + b.h/2) * V.scale }; }""", b)
    await pg.mouse.click(pt["x"], pt["y"])
    await pg.wait_for_timeout(wait)
    return b

async def main():
    errs = []
    report = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        vw, vh = 1440, 900
        pg = await b.new_page(viewport={"width": vw, "height": vh}, device_scale_factor=1)
        pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
        await pg.goto(BASE + "index.html")
        await pg.wait_for_timeout(900)

        # ── 테스트 세이브 구성: 5슬롯 장비·NEW·재화 ──
        await pg.evaluate("""() => {
            SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
            const grades = { wanderer: 5, guardian: 4, paladin: 6, dragonKnight: 4, moonElf: 5, saintess: 3, pyromancer: 4, clockwork: 3, necromancer: 2, gumiho: 6 };
            for (const id in grades) { SAVE.roster[id] = grades[id]; SAVE.seenChars[id] = 1; }
            SAVE.gold = 500000; SAVE.shards = 240; SAVE.essence = 88; SAVE.tickets = 3; SAVE.best = 15; SAVE.stage = 15; G.stage = 15;
            SAVE.inv = [];
            for (const id of SAVE.team) {
                for (const sl of SLOT_ORDER) {
                    const it = makeItem(3 + (id.length % 3), { slot: sl });
                    if (sl === 'weapon' && id === 'wanderer') it.starFor = 'wanderer', it.name = '진홍의 블러드엣지', it.rarity = 5;
                    it.isNew = false; it.plus = sl === 'weapon' ? 6 : (sl === 'armor' ? 3 : 0);
                    SAVE.inv.push(it);
                    equipTo(id, it.uid, sl);
                }
            }
            for (const sl of SLOT_ORDER) { const it = makeItem(4, { slot: sl }); it.isNew = true; SAVE.inv.push(it); }
            SAVE.newChars = { necromancer: 1 };
            SAVE.sigSeen = { wanderer: 1 };
            STATE_rows_setup: SAVE.rows = { wanderer: 'front', guardian: 'front', paladin: 'front', dragonKnight: 'front', moonElf: 'back', saintess: 'back', pyromancer: 'back', clockwork: 'mid' };
            G.screen = 'battle'; G.mode = 'stage'; G.replay = false;
            startBattle('stage');
        }""")
        await pg.wait_for_timeout(600)

        # ── 1) 실클릭: 도감 열기 (벤치 '도감' 버튼) ──
        await click_hot(pg, "roster")
        await pg.wait_for_timeout(500)
        # NEW 요약 / 출전중 배지 / NEW 글로우 스크린샷
        await pg.screenshot(path=OUT + PREFIX + "roster.png")
        report["roster_state"] = await pg.evaluate("() => ({ open: !!G.rosterOpen, newN: CHARS.filter(c=>SAVE.newChars[c.id]).length })")

        # ── 2) 도감에서 NEW 캐릭터(necromancer) 실제 클릭 → 종이인형 장비창 ──
        await click_hot(pg, "charSlot", "necromancer", use_data=True, wait=350)
        report["char_open"] = await pg.evaluate("() => ({ screen: G.screen, sel: G.selectedChar, newCleared: !SAVE.newChars.necromancer })")
        await pg.wait_for_timeout(700)  # 스탠딩 이미지 로드 대기
        await pg.screenshot(path=OUT + PREFIX + "paperdoll.png")
        # < > 전환 실클릭
        await click_hot(pg, "charNext", wait=300)
        c1 = await pg.evaluate("() => G.selectedChar")
        await click_hot(pg, "charPrev", wait=300)
        c2 = await pg.evaluate("() => G.selectedChar")
        report["char_switch"] = {"next": c1, "prev": c2}
        # 슬롯 선택(무기) + 가방 아이템 클릭 장착 + 강화 + 마법부여 실클릭
        await click_hot(pg, "slotSel", "weapon", use_data=True)
        bag = await hot_box(pg, "bagItem")
        report["bag_visible"] = bool(bag)
        if bag:
            await click_hot(pg, "bagItem", wait=200)
        await click_hot(pg, "slotSel", "weapon", use_data=True)
        before_plus = await pg.evaluate("() => (equippedItem(G.selectedChar,'weapon')||{}).plus || 0")
        await click_hot(pg, "enhanceItem", wait=250)
        after_plus = await pg.evaluate("() => (equippedItem(G.selectedChar,'weapon')||{}).plus || 0")
        await click_hot(pg, "rerollItem", wait=250)
        await click_hot(pg, "rowToggle", wait=200)
        row_after = await pg.evaluate("() => rowOf(G.selectedChar)")
        report["enhance_click"] = {"before": before_plus, "after": after_plus, "row": row_after}
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + PREFIX + "paperdoll-after.png")
        await click_hot(pg, "close", wait=250)   # 상세 닫기 → 도감 복귀
        report["back_to_roster"] = await pg.evaluate("() => ({ roster: !!G.rosterOpen, screen: G.screen })")
        await click_hot(pg, "close", wait=250)   # 도감 닫기

        # ── 3) 던전 모달: 벤치 '던전' 실클릭 → 골드 고블린 입장 ──
        await click_hot(pg, "dungeonOpen", wait=300)
        await pg.wait_for_timeout(250)
        await pg.screenshot(path=OUT + PREFIX + "dungeon.png")
        report["dungeon_modal"] = await pg.evaluate("() => ({ screen: G.screen, farmSel: G.farmSel })")
        await click_hot(pg, "dgEnter", "goblin", use_data=True, wait=400)
        report["dungeon_start"] = await pg.evaluate("() => ({ mode: G.mode, name: G.battle && G.battle.dungeon && G.battle.dungeon.def.name, time: G.battle && G.battle.dungeon && G.battle.dungeon.time, screen: G.screen })")
        await pg.wait_for_timeout(2600)
        await pg.screenshot(path=OUT + PREFIX + "dungeon-battle.png")
        # 골드 고블린 실제 처치 유도(빠른 종료를 위해 시간 단축 후 정산)
        await pg.evaluate("() => { if (G.battle && G.battle.dungeon) { G.battle.introT = 0; G.battle.t = G.battle.dungeon.time + 0.02; } }")
        await pg.wait_for_timeout(600)
        report["dungeon_result"] = await pg.evaluate("() => G.dungeonResult ? ({ type: G.dungeonResult.type, win: G.dungeonResult.win, gold: G.dungeonResult.gold, kills: G.dungeonResult.kills }) : null")
        await pg.screenshot(path=OUT + PREFIX + "dungeon-result.png")
        await click_hot(pg, "dgLeave", wait=500)
        report["after_dungeon"] = await pg.evaluate("() => ({ mode: G.mode, screen: G.screen, battle: G.battle && G.battle.mode })")

        # ── 4) 훈련소 실클릭 단련 ──
        await click_hot(pg, "trainingOpen", wait=300)
        await pg.wait_for_timeout(200)
        t0 = await pg.evaluate("() => SAVE.training.atk || 0")
        await click_hot(pg, "trainUp", "atk", use_data=True, wait=250)
        t1 = await pg.evaluate("() => SAVE.training.atk || 0")
        report["training"] = {"before": t0, "after": t1}
        await pg.screenshot(path=OUT + PREFIX + "training.png")
        await click_hot(pg, "close", wait=250)

        # ── 5) 소환 결과: 큰 등급 배지 + NEW 유지 ──
        await click_hot(pg, "roster", wait=300)
        await pg.evaluate("() => { SAVE.gold = 900000; }")
        await click_hot(pg, "summon10", wait=700)
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=OUT + PREFIX + "gacha.png")
        report["gacha"] = await pg.evaluate("() => ({ open: !!G.gacha, n: G.gacha && G.gacha.results.length, labels: G.gacha ? G.gacha.results.slice(0,4).map(r => gradeBadgeLabel(GRADES[r.grade])) : [], newN: CHARS.filter(c=>SAVE.newChars[c.id]).length })")
        await click_hot(pg, "gachaOk", wait=300)
        report["gacha_after_ok"] = await pg.evaluate("() => ({ open: !!G.gacha, roster: !!G.rosterOpen, newN: CHARS.filter(c=>SAVE.newChars[c.id]).length })")
        await pg.wait_for_timeout(200)
        await pg.screenshot(path=OUT + PREFIX + "roster-new.png")
        await click_hot(pg, "close", wait=250)

        # ── 6) 전장 전투 + 궁극기 HD 컷인 DOM 오버레이 ──
        await pg.evaluate("() => { G.speed = 1; G.autoUlt = false; SAVE.autoUlt = false; startBattle('stage'); }")
        await pg.wait_for_timeout(2200)
        await pg.screenshot(path=OUT + PREFIX + "battle.png")
        # 궁극기 발동 → DOM 오버레이 캡처
        await pg.evaluate("""() => {
            const u = G.battle.units.find(x => x.side === 'ally' && x.charId === 'wanderer') || G.battle.units.find(x => x.side === 'ally' && x.charId);
            if (u) { u.mana = 100; fireUlt(u.charId); }
        }""")
        await pg.wait_for_timeout(260)
        ov = await pg.evaluate("""() => {
            const layer = document.getElementById('ult-layer');
            const img = layer && layer.querySelector('img.ult-art');
            const r = img ? img.getBoundingClientRect() : null;
            return { on: layer ? layer.classList.contains('on') : false, src: img ? img.getAttribute('src') : null, nw: img ? img.naturalWidth : 0,
                     w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
                     canvasCss: (() => { const c = document.getElementById('game'); return Math.round(c.getBoundingClientRect().width); })() };
        }""")
        report["ult_overlay"] = ov
        await pg.screenshot(path=OUT + PREFIX + "ult-cutin.png")
        await pg.wait_for_timeout(1200)
        report["ult_layer_after"] = await pg.evaluate("() => document.getElementById('ult-layer').classList.contains('on')")

        # 2번째 궁극기(마법사) 캡처
        await pg.evaluate("""() => {
            const u = G.battle.units.find(x => x.side === 'ally' && x.charId === 'pyromancer') || G.battle.units.find(x => x.side === 'ally' && x.charId);
            if (u && !u.dead) { u.mana = 100; castUlt(G.battle, u); }
        }""")
        await pg.wait_for_timeout(230)
        await pg.screenshot(path=OUT + PREFIX + "ult-cutin2.png")
        await pg.wait_for_timeout(1300)

        # ── 7) 패배 배너가 소환 오버레이 위로 겹치지 않는지 (레이어 규칙) ──
        await pg.evaluate("""() => {
            g_layering_check: {
                G.screen = 'battle'; G.rosterOpen = true;
                G.msg = { text: '패배 — 덱을 강화해 다시 도전', col: '#ff8a8a', sub: '스테이지 15 재도전' }; G.msgT = 2.5;
                doSummon(1);
            }
        }""")
        await pg.wait_for_timeout(500)
        # 스크린샷에서 모달 위에 패배 배너가 없어야 함 (draw 순서 검증)
        await pg.screenshot(path=OUT + PREFIX + "gacha-overlay-layering.png")
        report["layer_check"] = await pg.evaluate("() => ({ gacha: !!G.gacha, msgT: G.msgT })")
        await pg.evaluate("() => { G.gacha = null; G.rosterOpen = false; }")

        report["errors_desktop"] = errs[:10]

        # ── 8) 모바일 390x844 ──
        pg2 = await b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        e2 = []
        pg2.on("console", lambda m: e2.append("console:" + m.text) if m.type == "error" else None)
        pg2.on("pageerror", lambda e: e2.append("pageerror:" + str(e)))
        await pg2.goto(BASE + "index.html")
        await pg2.wait_for_timeout(900)
        await pg2.evaluate("""() => {
            SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
            for (const id of SAVE.team) { SAVE.roster[id] = 4; SAVE.seenChars[id] = 1; }
            SAVE.gold = 999999; SAVE.shards = 99; SAVE.best = 15; G.stage = 15; SAVE.newChars = { wanderer: 1 };
            for (const id of SAVE.team) for (const sl of SLOT_ORDER) { const it = makeItem(4, { slot: sl }); it.plus = 2; SAVE.inv.push(it); equipTo(id, it.uid, sl); }
            startBattle('stage');
        }""")
        await pg2.wait_for_timeout(500)
        await pg2.evaluate("() => { G.rosterOpen = true; }")
        await pg2.wait_for_timeout(500)
        await pg2.screenshot(path=OUT + PREFIX + "mobile-roster.png")
        await pg2.evaluate("() => { G.rosterOpen = false; G.charFromRoster = true; G.screen = 'roster'; G.selectedChar = 'wanderer'; }")
        await pg2.wait_for_timeout(800)
        await pg2.screenshot(path=OUT + PREFIX + "mobile-paperdoll.png")
        await pg2.evaluate("() => { G.selectedChar = null; G.screen = 'dungeon'; }")
        await pg2.wait_for_timeout(400)
        await pg2.screenshot(path=OUT + PREFIX + "mobile-dungeon.png")
        await pg2.evaluate("() => { G.screen = 'training'; }")
        await pg2.wait_for_timeout(300)
        await pg2.screenshot(path=OUT + PREFIX + "mobile-training.png")
        await pg2.evaluate("() => { G.screen = 'battle'; SAVE.gold = 999999; doSummon(10); }")
        await pg2.wait_for_timeout(1200)
        await pg2.screenshot(path=OUT + PREFIX + "mobile-gacha.png")
        report["errors_mobile"] = e2[:10]
        await b.close()
    print(json.dumps(report, ensure_ascii=False, indent=1))

asyncio.run(main())
