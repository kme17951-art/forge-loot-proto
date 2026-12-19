import asyncio, sys, os
from playwright.async_api import async_playwright

BASE = "file:///workspace/work/forge-loot-proto/qa/art_preview.html"

async def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "chars"
    out = sys.argv[2] if len(sys.argv) > 2 else f"/workspace/downloads/_art_{mode}.png"
    extra = sys.argv[3] if len(sys.argv) > 3 else ""
    url = f"{BASE}?mode={mode}" + (("&" + extra) if extra else "")
    errs = []
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": 1400, "height": 1000})
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(url)
        await pg.wait_for_timeout(600)
        size = await pg.evaluate("({w: document.getElementById('c').width, h: document.getElementById('c').height})")
        await pg.set_viewport_size({"width": min(1400, size["w"]), "height": min(1000, size["h"])})
        el = await pg.query_selector("#c")
        await el.screenshot(path=out)
        print("saved", out, size, "errors", errs[:5])
        await b.close()

asyncio.run(main())
