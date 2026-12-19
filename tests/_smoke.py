import asyncio, sys, json, os
from playwright.async_api import async_playwright

URL = os.environ.get("URL", "file:///workspace/work/forge-loot-proto/index.html")

async def main():
    errs = []
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": 1280, "height": 800})
        pg.on("console", lambda m: errs.append(("console." + m.type, m.text)) if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
        await pg.goto(URL)
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path="downloads/_test_title.png")
        st = await pg.evaluate("({state: G.state, w: V.w, h: V.h, scale: V.scale})")
        print("STATE", st)
        # start
        box = await pg.evaluate("({w: V.w, h: V.h, s: V.scale})")
        # click start button center
        await pg.mouse.click(box["w"] / 2 * box["s"], (box["h"] * 0.62 + 11) * box["s"])
        await pg.wait_for_timeout(400)
        print("STATE2", await pg.evaluate("G.state"))
        await pg.screenshot(path="downloads/_test_select.png")
        # pick first char (card at 5,30)
        await pg.mouse.click(60 * box["s"], 80 * box["s"])
        await pg.wait_for_timeout(600)
        print("STATE3", await pg.evaluate("({s:G.state, char:SAVE.char, enemies:G.enemies.length})"))
        await pg.screenshot(path="downloads/_test_play.png")
        print("ERRORS", json.dumps(errs, ensure_ascii=False)[:3000])
        await b.close()

asyncio.run(main())
