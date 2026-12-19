import asyncio, sys, json
from playwright.async_api import async_playwright

async def check(pw, base, label, mobile=False):
    b = await pw.chromium.launch()
    res = {"label": label, "base": base}
    # 1) 게임 본편
    vp = {"width": 390, "height": 844} if mobile else {"width": 1280, "height": 800}
    pg = await b.new_page(viewport=vp, device_scale_factor=1)
    errs = []
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
    await pg.goto(base + "index.html")
    await pg.wait_for_timeout(900)
    boot = await pg.evaluate("({battle: !!G.battle, units: G.battle ? G.battle.units.length : 0, w: V.w, h: V.h, scale: V.scale, state: G.screen})")
    res["boot"] = boot
    if not mobile:
        await pg.evaluate("""() => {
            SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
            for (const id of SAVE.team) if (SAVE.roster[id] == null) SAVE.roster[id] = 4;
            SAVE.gold = 5000; SAVE.stage = 12; G.stage = 12; startBattle('stage');
        }""")
        await pg.wait_for_timeout(6000)   # 실제 시간 6초 방치 전투
        fight = await pg.evaluate("""() => {
            const us = G.battle ? G.battle.units : [];
            return {t: +(G.battle ? G.battle.t : 0).toFixed(1), aliveA: us.filter(u=>u.side==='ally'&&!u.dead).length, aliveE: us.filter(u=>u.side==='enemy'&&!u.dead).length,
                    over: G.battle ? G.battle.over : null, stage: G.stage, gold: SAVE.gold, kills: us.filter(u=>u.side==='enemy'&&u.dead).length};
        }""")
        res["fight6s"] = fight
        # 오버레이(로스터·상세·투기장·모루) 순회 중 콘솔 에러 0
        await pg.evaluate("() => { G.screen='battle'; G.rosterOpen=true; }"); await pg.wait_for_timeout(250)
        await pg.evaluate("() => { G.rosterOpen=false; G.charFromRoster=true; G.screen='roster'; G.selectedChar='wanderer'; }"); await pg.wait_for_timeout(250)
        await pg.evaluate("() => { G.selectedChar=null; G.screen='arena'; }"); await pg.wait_for_timeout(250)
        await pg.evaluate("() => { G.screen='forge'; }"); await pg.wait_for_timeout(250)
        await pg.evaluate("() => { G.screen='battle'; }"); await pg.wait_for_timeout(200)
        res["errors_game"] = errs[:8]
        await pg.close()

        # 2) 도감 페이지
        pg2 = await b.new_page(viewport={"width": 1400, "height": 1150})
        e2 = []
        pg2.on("console", lambda m: e2.append("console:" + m.text) if m.type == "error" else None)
        pg2.on("pageerror", lambda e: e2.append("pageerror:" + str(e)))
        await pg2.goto(base + "characters.html")
        await pg2.wait_for_timeout(900)
        doc = await pg2.evaluate("""() => {
            const cs = [...document.querySelectorAll('#grid canvas')];
            let nonBlank = 0;
            for (const c of cs) {
                const x = c.getContext('2d');
                try {
                    const d = x.getImageData(0, 0, c.width, c.height).data;
                    let n = 0; for (let i = 3; i < d.length; i += 40) if (d[i] > 200) n++;
                    if (n > 30) nonBlank++;
                } catch (e) {}
            }
            return {cards: cs.length, nonBlank, names: document.querySelectorAll('#grid .n').length, hidden: document.querySelectorAll('#grid .c.hidden').length};
        }""")
        res["codex"] = doc
        res["errors_codex"] = e2[:8]
        await pg2.close()
    else:
        await pg.wait_for_timeout(1500)
        res["errors_mobile"] = errs[:8]
        await pg.close()
    await b.close()
    return res

async def main():
    base = sys.argv[1] if len(sys.argv) > 1 else "file:///workspace/work/forge-loot-proto/"
    if not base.endswith("/"): base += "/"
    async with async_playwright() as pw:
        r1 = await check(pw, base, "desktop")
        print(json.dumps(r1, ensure_ascii=False))
        r2 = await check(pw, base, "mobile", mobile=True)
        print(json.dumps(r2, ensure_ascii=False))

asyncio.run(main())
