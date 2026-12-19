import asyncio, sys
from playwright.async_api import async_playwright

import os
BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
GAME = BASE + "index.html"
CHARS = BASE + "characters.html"

async def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "/workspace/downloads/forge-loot-hd2d-battle.png"
    sout = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/forge-loot-hd2d-chars.png"
    vw, vh = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (1440, 900)
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": vw, "height": vh}, device_scale_factor=1)
        errs = []
        pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
        await pg.goto(GAME)
        await pg.wait_for_timeout(700)
        await pg.evaluate("""() => {
            SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
            for (const id of SAVE.team) if (SAVE.roster[id] == null) SAVE.roster[id] = 4;
            SAVE.gold = 99999; SAVE.stage = 12; G.stage = 12;
            G.clearPopup = null; G.tactical = null; G.auto = true;
            startBattle('stage');
        }""")
        cand = 0
        for i in range(220):
            await pg.wait_for_timeout(70)
            st = await pg.evaluate("""() => {
                if (!G.battle) return null;
                const us = G.battle.units.filter(u => !u.dead);
                const a = us.filter(u => u.side==='ally' && u.atkAnim > 0.05).length;
                const e = us.filter(u => u.side==='enemy' && u.atkAnim > 0.05).length;
                const cast = us.filter(u => u.castT > 0).length;
                const mid = us.filter(u => u.x > 70 && u.x < V.w*0.62).length;
                return {t: +G.battle.t.toFixed(2), a, e, cast, mid, over: G.battle.over, intro: G.battle.introT, fx: G.battle.fx.length};
            }""")
            if st and st["intro"] <= 0 and not st["over"] and st["mid"] >= 6 and (st["a"] + st["e"] + st["cast"]) >= 4 and st["fx"] < 12:
                cand += 1
                path = out if cand == 1 else out.replace(".png", f"_c{cand}.png")
                await pg.screenshot(path=path)
                print("battle shot", cand, st, path)
                if cand >= 3:
                    break
        if cand == 0:
            await pg.screenshot(path=out)
            print("battle fallback shot")
        st2 = await pg.evaluate("({w:V.w,h:V.h,scale:V.scale})")
        print("view", st2, "errors", errs[:5])

        pg2 = await b.new_page(viewport={"width": 1400, "height": 1150}, device_scale_factor=2)
        e2 = []
        pg2.on("console", lambda m: e2.append("console:" + m.text) if m.type == "error" else None)
        pg2.on("pageerror", lambda e: e2.append("pageerror:" + str(e)))
        await pg2.goto(CHARS)
        await pg2.wait_for_timeout(900)
        await pg2.screenshot(path=sout, full_page=True)
        print("chars errors", e2[:5], "saved", sout)
        await b.close()

asyncio.run(main())
