import asyncio, sys, json, os
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/")
PREFIX = os.environ.get("PREFIX", "forge-r3-local-")
MOBILE_ONLY = os.environ.get("MOBILE_ONLY", "0") == "1"

SETUP = """() => {
  SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
  const grades = { wanderer: 5, guardian: 4, paladin: 6, dragonKnight: 4, moonElf: 5, saintess: 3, pyromancer: 4, clockwork: 3 };
  for (const id in grades) { SAVE.roster[id] = grades[id]; SAVE.seenChars[id] = 1; }
  SAVE.gold = 500000; SAVE.shards = 240; SAVE.essence = 88; SAVE.tickets = 3; SAVE.best = 15; SAVE.stage = 15; G.stage = 15;
  SAVE.newChars = {}; SAVE.rows = { wanderer: 'front', guardian: 'front', paladin: 'front', dragonKnight: 'front', moonElf: 'back', saintess: 'back', pyromancer: 'back', clockwork: 'mid' };
  SAVE.inv = [];
  for (const id of SAVE.team) for (const sl of SLOT_ORDER) { const it = makeItem(4, { slot: sl }); it.plus = sl === 'weapon' ? 4 : 2; SAVE.inv.push(it); equipTo(id, it.uid, sl); }
  G.screen = 'battle'; G.mode = 'stage'; G.replay = false; G.autoUlt = true;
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

async def click_hot(pg, id, data=None, wait=160):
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
    await pg.wait_for_timeout(2600)
    report["desktop_env"] = await pg.evaluate("""() => ({
        res: V.res, cw: cv.width, ch: cv.height, cssW: V.cssW, cssH: V.cssH, vw: V.w, vh: V.h,
        smooth: ctx.imageSmoothingEnabled, quality: ctx.imageSmoothingQuality,
        ultLayer: !!document.getElementById('ult-layer'),
        overlayFns: [typeof ultOverlayShow, typeof ultOverlayHide],
        enemies: ['goblin','imp','wolf','goldGoblin','boss'].reduce((o,k)=>{ const im = enemyImg(k); o[k] = im ? im.naturalWidth : 0; return o; }, {}),
        standingsReady: CHARS.filter(c => standingReady(c.id)).length,
        unitsAlly: G.battle.units.filter(u=>u.side==='ally').length,
        unitsEnemy: G.battle.units.filter(u=>u.side==='enemy').length,
        enemyKinds: Array.from(new Set(G.battle.units.filter(u=>u.side==='enemy').map(u=>u.key))),
    })""")
    await pg.screenshot(path=OUT + PREFIX + "battle.png")

    # 근접 전투 액션 순간 포착 (여러 프레임 캡처 후 가장 역동적인 순간 확인용)
    await pg.wait_for_timeout(700)
    await pg.screenshot(path=OUT + PREFIX + "battle2.png")
    await pg.wait_for_timeout(900)
    await pg.screenshot(path=OUT + PREFIX + "battle3.png")

    # 궁극기: 컷인 오버레이 없이 전장 이펙트만
    ult = await pg.evaluate("""() => {
        const u = G.battle.units.find(x => x.side === 'ally' && x.charId === 'pyromancer' && !x.dead) || G.battle.units.find(x => x.side === 'ally' && x.charId && !x.dead);
        if (!u) return null;
        u.mana = 100;
        const ok = fireUlt(u.charId);
        const kinds = (G.battle.fx || []).map(f => f.kind);
        return { ok, charId: u.charId, banner: G.ultBanner ? G.ultBanner.skill : null, fx: kinds.slice(0, 12), ultAura: kinds.includes('ultAura'), layer: !!document.getElementById('ult-layer') };
    }""")
    report["desktop_ult"] = ult
    await pg.wait_for_timeout(260)
    await pg.screenshot(path=OUT + PREFIX + "ult-field.png")
    await pg.wait_for_timeout(1500)

    # 보스 스테이지 (lavaLord / stage 15)
    await pg.evaluate("() => { G.mode = 'stage'; G.stage = 15; startBattle('stage'); }")
    await pg.wait_for_timeout(1700)
    await pg.screenshot(path=OUT + PREFIX + "boss.png")
    report["boss_info"] = await pg.evaluate("() => { const b = G.battle.units.find(u => u.isBoss); return b ? { name: b.name, key: b.key, hp: b.hp } : null; }")
    await pg.wait_for_timeout(900)

    # 던전: 황금 고블린 소굴
    await pg.evaluate("() => { G.screen = 'battle'; }")
    await click_hot(pg, "dungeonOpen", wait=350)
    await click_hot(pg, "dgEnter", "goblin", wait=500)
    await pg.wait_for_timeout(1800)
    await pg.screenshot(path=OUT + PREFIX + "dungeon-battle.png")
    report["dungeon_units"] = await pg.evaluate("() => G.battle ? Array.from(new Set(G.battle.units.filter(u=>u.side==='enemy').map(u=>u.key + (u.goldGoblin?'*':'')))) : null")
    await pg.evaluate("() => { if (G.battle && G.battle.dungeon) { G.dungeonResult = null; G.battle.over = true; G.battle.result = 'lose'; } G.screen = 'battle'; G.mode = 'stage'; startBattle('stage'); }")
    await pg.wait_for_timeout(600)

    # 도감 (미보유 ??? 실루엣 포함)
    await click_hot(pg, "roster", wait=700)
    await pg.screenshot(path=OUT + PREFIX + "roster.png")
    report["roster_info"] = await pg.evaluate("() => ({ open: !!G.rosterOpen, seen: Object.keys(SAVE.seenChars).filter(id=>CH_BY_ID[id]).length, owned: Object.keys(SAVE.roster).length, silhouettes: CHARS.filter(c => !SAVE.seenChars[c.id]).length })")

    # 종이인형 장비창 (캐릭터 상세)
    await click_hot(pg, "charSlot", "guardian", wait=400)
    await pg.wait_for_timeout(700)
    await pg.screenshot(path=OUT + PREFIX + "paperdoll.png")
    report["paperdoll"] = await pg.evaluate("() => ({ screen: G.screen, sel: G.selectedChar })")
    await click_hot(pg, "close", wait=300)
    await click_hot(pg, "close", wait=300)

    # 전 스테이지 유닛 종류 렌더 스모크 (stage 1..15 대표)
    report["stage_smoke"] = await pg.evaluate("""() => {
        const out = [];
        for (const st of [1, 5, 8, 10, 12, 15]) {
            G.mode = 'stage'; G.stage = st; startBattle('stage');
            for (let i = 0; i < 30; i++) draw();
            out.push({ st, enemies: Array.from(new Set(G.battle.units.filter(u=>u.side==='enemy').map(u=>u.key))) });
        }
        startBattle('stage');
        return out;
    }""")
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
    await pg.wait_for_timeout(2600)
    await pg.screenshot(path=OUT + PREFIX + "mobile-battle.png")
    report["mobile_env"] = await pg.evaluate("() => ({ res: V.res, cw: cv.width, ch: cv.height, cssW: V.cssW, cssH: V.cssH, vw: V.w, vh: V.h, portrait: LAYOUT.portrait, smooth: ctx.imageSmoothingEnabled })")
    await pg.wait_for_timeout(500)
    await pg.screenshot(path=OUT + PREFIX + "mobile-battle2.png")
    await pg.evaluate("() => { G.rosterOpen = true; }")
    await pg.wait_for_timeout(700)
    await pg.screenshot(path=OUT + PREFIX + "mobile-roster.png")
    await pg.evaluate("() => { G.rosterOpen = false; G.charFromRoster = true; G.screen = 'roster'; G.selectedChar = 'wanderer'; }")
    await pg.wait_for_timeout(700)
    await pg.screenshot(path=OUT + PREFIX + "mobile-paperdoll.png")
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
