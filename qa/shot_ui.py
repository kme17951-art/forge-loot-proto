import asyncio, sys
from playwright.async_api import async_playwright

GAME = "file:///workspace/work/forge-loot-proto/index.html"

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        errs = []
        pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
        await pg.goto(GAME)
        await pg.wait_for_timeout(600)
        await pg.evaluate("""() => {
            SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
            for (const id of SAVE.team) if (SAVE.roster[id] == null) SAVE.roster[id] = 4;
            SAVE.gold = 99999; SAVE.stage = 12; G.stage = 12; startBattle('stage');
        }""")
        await pg.wait_for_timeout(300)
        # 1) 로스터
        await pg.evaluate("() => { G.screen='battle'; G.rosterOpen = true; G.selectedChar=null; }")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path="/workspace/downloads/_ui_roster.png")
        # 2) 캐릭터 상세
        await pg.evaluate("() => { G.rosterOpen=false; G.charFromRoster=true; G.screen='roster'; G.selectedChar='wanderer'; UI.charScroll=0; }")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path="/workspace/downloads/_ui_modal.png")
        # 3) 투기장
        await pg.evaluate("() => { G.selectedChar=null; G.screen='arena'; }")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path="/workspace/downloads/_ui_arena.png")
        # 4) 모루
        await pg.evaluate("() => { G.screen='forge'; }")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path="/workspace/downloads/_ui_forge.png")
        print("errors", errs[:5])
        await b.close()

asyncio.run(main())
