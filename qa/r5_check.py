import asyncio, sys, json, os
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/")
PREFIX = os.environ.get("PREFIX", "forge-r5-local-")
MOBILE_ONLY = os.environ.get("MOBILE_ONLY", "0") == "1"

SETUP = """() => {
  SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','clockwork'];
  const grades = { wanderer: 5, guardian: 4, paladin: 6, dragonKnight: 4, moonElf: 5, saintess: 3, pyromancer: 4, clockwork: 3 };
  for (const id in grades) { SAVE.roster[id] = grades[id]; SAVE.seenChars[id] = 1; }
  SAVE.gold = 500000; SAVE.shards = 240; SAVE.essence = 88; SAVE.tickets = 3; SAVE.best = 12; SAVE.stage = 12; G.stage = 12;
  SAVE.newChars = {}; SAVE.rows = { wanderer: 'front', guardian: 'front', paladin: 'front', dragonKnight: 'front', moonElf: 'back', saintess: 'back', pyromancer: 'back', clockwork: 'mid' };
  SAVE.inv = []; SAVE.equip = {}; SAVE.autoEquip = true;
  SAVE.prepTimer = true; SAVE.cells = {};
  SAVE.autoUlt = false; G.autoUlt = false;
  G.screen = 'battle'; G.mode = 'stage'; G.replay = false; G.autoUlt = false; G.auto = true;
  G.prepDrag = null; G.prepSel = null;
  startBattle('stage');
}"""

# 프레임 전환 계측: unitAnimFrame 이 고른 프레임/모드를 기록 (새로고침 후 재설치용)
INSTALL_WRAP = """() => {
  globalThis.__frameLog = {}; globalThis.__frameSrc = {};
  if (!globalThis.__uafWrapped) {
    globalThis.__uafWrapped = true;
    const __uaf = unitAnimFrame;
    unitAnimFrame = function(frames, u, ap) {
      const r = __uaf(frames, u, ap);
      const k = (u.charId || u.key || 'x') + ':' + r.mode;
      globalThis.__frameLog[k] = (globalThis.__frameLog[k] || 0) + 1;
      if (r.src === frames.walk) globalThis.__frameSrc.walk = (globalThis.__frameSrc.walk || 0) + 1;
      if (r.src === frames.atk) globalThis.__frameSrc.atk = (globalThis.__frameSrc.atk || 0) + 1;
      if (r.src === frames.idle) globalThis.__frameSrc.idle = (globalThis.__frameSrc.idle || 0) + 1;
      return r;
    };
  }
}"""

# logical(canvas) → viewport px
TO_PX = """(p) => { const r = cv.getBoundingClientRect(); return { x: r.left + p.x * r.width / V.w, y: r.top + p.y * r.height / V.h }; }"""

async def hot_box(pg, id, data=None, pick="last"):
    return await pg.evaluate("""([id, data, pick]) => {
        const list = IN.hotPrev || [];
        let found = null;
        for (let i = 0; i < list.length; i++) {
            const b = list[i];
            if (b.id !== id || b.disabled) continue;
            if (data !== null && b.data !== data) continue;
            if (pick === 'first') return { x: b.x, y: b.y, w: b.w, h: b.h, data: b.data };
            found = { x: b.x, y: b.y, w: b.w, h: b.h, data: b.data };
        }
        return found;
    }""", [id, data, pick])

async def click_hot(pg, id, data=None, wait=180, pick="last"):
    b = await hot_box(pg, id, data, pick)
    if not b:
        raise RuntimeError(f"hot not found: {id} data={data}")
    pt = await pg.evaluate(TO_PX, {"x": b["x"] + b["w"] / 2, "y": b["y"] + b["h"] / 2})
    await pg.mouse.click(pt["x"], pt["y"])
    await pg.wait_for_timeout(wait)
    return b

async def cell_px(pg, r, c, frac=0.5):
    return await pg.evaluate("""([r, c, frac]) => {
        const g = prepGrid(); const p = { x: g.x + (c + frac) * g.cw, y: g.y + (r + frac) * g.ch };
        const rr = cv.getBoundingClientRect(); return { x: rr.left + p.x * rr.width / V.w, y: rr.top + p.y * rr.height / V.h };
    }""", [r, c, frac])

async def drag_canvas(pg, x0, y0, x1, y1, steps=10):
    await pg.mouse.move(x0, y0)
    await pg.mouse.down()
    for i in range(1, steps + 1):
        await pg.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps)
        await pg.wait_for_timeout(16)
    await pg.mouse.up()
    await pg.wait_for_timeout(120)

async def desktop(pw, report, errs):
    b = await pw.chromium.launch()
    pg = await b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
    await pg.goto(BASE + "index.html")
    await pg.wait_for_timeout(800)
    await pg.evaluate(SETUP)
    await pg.wait_for_timeout(500)

    report["prep_env"] = await pg.evaluate("""() => ({
        phase: G.battle.phase, prepT: +G.battle.prepT.toFixed(2),
        grid: prepGrid(), field: LAYOUT.field, vw: V.w, vh: V.h,
        cells: JSON.parse(JSON.stringify(SAVE.cells)),
        allyCellPos: G.battle.units.filter(u => u.side === 'ally').map(u => ({ id: u.charId, cell: u.cell, x: Math.round(u.x), y: Math.round(u.y) })),
        hots: IN.hotPrev.map(b => b.id).filter((v, i, a) => a.indexOf(v) === i),
        prepStart: !!IN.hotPrev.find(b => b.id === 'prepStart'), prepTimerHots: IN.hotPrev.filter(b => b.id === 'prepTimer').length,
        animReady: Object.keys(ANIM_SET).map(id => id + ':' + (animReady(id, 'walk') ? 'w' : '-') + (animReady(id, 'atk') ? 'a' : '-')),
    })""")
    await pg.screenshot(path=OUT + PREFIX + "prep-grid.png")

    # ── 1) 실마우스 드래그: wanderer (0,3) → 빈 칸 (3,0) ──
    box0 = await hot_box(pg, "prepStart")
    u0 = await pg.evaluate("""() => { const u = G.battle.units.find(u => u.side === 'ally' && u.charId === 'wanderer'); return { x: u.x, y: u.y - 10 }; }""")
    p0 = await pg.evaluate(TO_PX, u0)
    p1 = await cell_px(pg, 3, 0, 0.5)
    await drag_canvas(pg, p0["x"], p0["y"], p1["x"], p1["y"])
    report["drag_move"] = await pg.evaluate("""() => {
        const c = JSON.parse(localStorage.getItem(SAVE_KEY)).cells.wanderer;
        const u = G.battle.units.find(u => u.side === 'ally' && u.charId === 'wanderer');
        const p = cellBasePos(3, 0);
        return { stored: c, cell: u.cell, snapped: Math.abs(u.x - p.x) < 0.01 && Math.abs(u.y - p.y) < 0.01, phase: G.battle.phase };
    }""")

    # ── 2) 클릭 선택 → 빈 칸 클릭 이동: moonElf (0,1) → (3,2) ──
    m0 = await pg.evaluate("""() => { const u = G.battle.units.find(u => u.side === 'ally' && u.charId === 'moonElf'); return { x: u.x, y: u.y - 10 }; }""")
    mp = await pg.evaluate(TO_PX, m0)
    await pg.mouse.click(mp["x"], mp["y"])
    await pg.wait_for_timeout(80)
    sel = await pg.evaluate("() => G.prepSel")
    tp = await cell_px(pg, 3, 2, 0.5)
    await pg.mouse.click(tp["x"], tp["y"])
    await pg.wait_for_timeout(120)
    report["click_move"] = await pg.evaluate("""() => ({
        selWas: null, sel: G.prepSel, cell: SAVE.cells.moonElf,
        unitCell: (G.battle.units.find(u => u.charId === 'moonElf') || {}).cell,
        stored: JSON.parse(localStorage.getItem(SAVE_KEY)).cells.moonElf,
    })""")
    report["click_move"]["selWas"] = sel

    # ── 3) 클릭 → 다른 영웅 클릭 = 자리 교환: pyromancer (2,1) ↔ saintess (1,1) ──
    py0 = await pg.evaluate("""() => { const u = G.battle.units.find(u => u.side === 'ally' && u.charId === 'pyromancer'); return { x: u.x, y: u.y - 10 }; }""")
    st0 = await pg.evaluate("""() => { const u = G.battle.units.find(u => u.side === 'ally' && u.charId === 'saintess'); return { x: u.x, y: u.y - 10 }; }""")
    a = await pg.evaluate(TO_PX, py0); c2 = await pg.evaluate(TO_PX, st0)
    await pg.mouse.click(a["x"], a["y"]); await pg.wait_for_timeout(80)
    await pg.mouse.click(c2["x"], c2["y"]); await pg.wait_for_timeout(120)
    report["click_swap"] = await pg.evaluate("""() => ({ pyro: SAVE.cells.pyromancer, saint: SAVE.cells.saintess, sel: G.prepSel })""")
    await pg.screenshot(path=OUT + PREFIX + "prep-grid-placed.png")

    # ── 4) 카운트다운 감소 확인 ──
    t_a = await pg.evaluate("() => G.battle.prepT")
    await pg.wait_for_timeout(500)
    t_b = await pg.evaluate("() => G.battle.prepT")
    report["countdown"] = {"before": round(t_a, 2), "after": round(t_b, 2), "delta": round(t_a - t_b, 2)}

    # ── 5) 새로고침 후에도 셀 배치 유지(localStorage) ──
    saved = await pg.evaluate("() => JSON.parse(localStorage.getItem(SAVE_KEY)).cells")
    await pg.reload()
    await pg.wait_for_timeout(900)
    await pg.evaluate(INSTALL_WRAP)
    report["persist_reload"] = await pg.evaluate("""() => ({
        phase: G.battle.phase, cells: JSON.parse(JSON.stringify(SAVE.cells)),
        wandererCell: (G.battle.units.find(u => u.charId === 'wanderer') || {}).cell,
        wandererX: Math.round((G.battle.units.find(u => u.charId === 'wanderer') || {}).x || 0),
        team: SAVE.team.slice(),
    })""")
    report["persist_reload"]["savedBefore"] = saved
    await pg.wait_for_timeout(200)

    # ── 6) ⚡ 바로 시작 버튼 실클릭 → 즉시 전투 ──
    sb = await click_hot(pg, "prepStart", wait=140)
    report["start_click"] = await pg.evaluate("""() => ({ phase: G.battle.phase, prepT: G.battle.prepT, introT: +(G.battle.introT || 0).toFixed(2) })""")
    await pg.wait_for_timeout(900)
    report["after_start_hots"] = await pg.evaluate("() => ({ prepStart: !!IN.hotPrev.find(b => b.id === 'prepStart'), phase: G.battle.phase })")

    # ── 7) 전투 중 프레임 전환(걷기·공격) + 스크린샷 ──
    try:
        await pg.wait_for_function("""() => {
            const L = globalThis.__frameLog || {};
            const w = Object.keys(L).filter(k => k.endsWith(':walk')).reduce((s, k) => s + L[k], 0);
            if (w <= 20) return false;
            return G.battle.units.some(u => {
                if (u.side !== 'ally' || !u.charId || u.dead || !ANIM_SET[u.charId]) return false;
                const fr = allyAnimFrames(u.charId); const ch = unitAnimFrame(fr, u, battleAnimParams(u));
                return ch.mode === 'walk' && ch.src === fr.walk;
            });
        }""", timeout=15000)
        # 걷기 프레임 순간에 프리즈(히트스톱) 후 캡처
        await pg.evaluate("""() => {
            const us = G.battle.units.filter(x => {
                if (x.side !== 'ally' || !x.charId || x.dead || !ANIM_SET[x.charId]) return false;
                const fr = allyAnimFrames(x.charId); const ch = unitAnimFrame(fr, x, battleAnimParams(x));
                return ch.mode === 'walk' && ch.src === fr.walk;
            });
            const u = us.find(x => x.charId === 'wanderer') || us[0];
            globalThis.__walkFrozenId = u ? u.charId : null;
            globalThis.__walkMode = u ? 'walk' : null;
            G.hitstop = 2.5;
        }""")
        await pg.wait_for_timeout(100)
        await pg.screenshot(path=OUT + PREFIX + "walk.png")
        report["walk_freeze"] = await pg.evaluate("() => ({ id: globalThis.__walkFrozenId, mode: globalThis.__walkMode })")
        await pg.evaluate("() => { G.hitstop = 0; }")
        # 공격 프레임 순간에 프리즈 후 캡처
        await pg.wait_for_function("""() => G.battle.units.some(u => {
            if (u.side !== 'ally' || !u.charId || u.dead || !ANIM_SET[u.charId]) return false;
            const fr = allyAnimFrames(u.charId);
            const ch = unitAnimFrame(fr, u, battleAnimParams(u));
            return ch.mode === 'atk' && ch.src === fr.atk;
        })""", timeout=20000)
        fr_state = await pg.evaluate("""() => {
            G.hitstop = 2.5;
            const us = G.battle.units.filter(u => u.side === 'ally' && u.charId && !u.dead && (u.atkAnim > 0.02 || u.castT > 0.02));
            return us.map(u => {
                const fr = allyAnimFrames(u.charId); const ch = unitAnimFrame(fr, u, battleAnimParams(u));
                return { id: u.charId, atkAnim: +u.atkAnim.toFixed(2), castT: +u.castT.toFixed(2), mode: ch.mode, isAtkImg: ch.src === fr.atk };
            });
        }""")
        await pg.wait_for_timeout(80)
        await pg.screenshot(path=OUT + PREFIX + "atk.png")
        await pg.screenshot(path=OUT + PREFIX + "battle-anim.png")
        report["atk_freeze"] = fr_state
        await pg.evaluate("() => { G.hitstop = 0; }")
    except Exception as e:
        report["frame_wait_error"] = str(e)

    await pg.wait_for_timeout(600)
    report["frame_log"] = await pg.evaluate("() => ({ modes: globalThis.__frameLog, src: globalThis.__frameSrc })")
    await pg.screenshot(path=OUT + PREFIX + "battle.png")
    report["battle_state"] = await pg.evaluate("""() => ({ phase: G.battle.phase, t: +G.battle.t.toFixed(2), over: G.battle.over,
        alive: G.battle.units.filter(u => !u.dead).length,
        killing: G.battle.units.filter(u => u.hp < u.maxHp - 1).length,
        anims: Object.keys(ANIM.img).map(k => k + ':' + (imgReady(ANIM.img[k]) ? 'ok' : 'no')) })""")

    # ── 8) 타이머 자동 시작: prepT 0 도달 → 전투 ──
    await pg.evaluate("() => { SAVE.prepTimer = true; G.auto = false; startBattle('stage'); }")
    await pg.wait_for_timeout(500)
    pre = await pg.evaluate("() => ({ phase: G.battle.phase, prepT: +G.battle.prepT.toFixed(2) })")
    t1 = await pg.evaluate("() => G.battle.prepT")
    await pg.wait_for_timeout(400)
    t2 = await pg.evaluate("() => G.battle.prepT")
    await pg.evaluate("() => { G.battle.prepT = 0.35; }")
    await pg.wait_for_timeout(700)
    post = await pg.evaluate("() => ({ phase: G.battle.phase, prepT: G.battle.prepT, introT: +(G.battle.introT || 0).toFixed(2) })")
    report["auto_start"] = {"pre": pre, "t1": round(t1, 2), "t2": round(t2, 2), "post": post}

    # ── 9) 준비타이머 ON/OFF: OFF → 즉시 전투 시작, 다음 스테이지도 바로 전투 ──
    await pg.evaluate("() => { G.battle.phase = 'battle'; G.battle.introT = 0; }")
    await pg.wait_for_timeout(200)
    await click_hot(pg, "prepTimer", wait=220)     # 벤치 바의 타이머 토글 (마지막 hot)
    off1 = await pg.evaluate("() => ({ prepTimer: SAVE.prepTimer, stored: JSON.parse(localStorage.getItem(SAVE_KEY)).prepTimer })")
    await pg.evaluate("() => { startBattle('stage'); }")
    await pg.wait_for_timeout(300)
    off2 = await pg.evaluate("() => ({ phase: G.battle.phase, prepT: G.battle.prepT, introT: +(G.battle.introT || 0).toFixed(2) })")
    await pg.wait_for_timeout(200)
    await click_hot(pg, "prepTimer", wait=220)     # 다시 ON
    on1 = await pg.evaluate("() => ({ prepTimer: SAVE.prepTimer })")
    await pg.evaluate("() => { startBattle('stage'); }")
    await pg.wait_for_timeout(300)
    on2 = await pg.evaluate("() => ({ phase: G.battle.phase, prepT: +G.battle.prepT.toFixed(2) })")
    report["timer_toggle"] = {"off1": off1, "off2_immediate": off2, "on1": on1, "on2_prep": on2}
    # 벤치 바 캡처(토글 버튼 포함)
    await pg.screenshot(path=OUT + PREFIX + "prep-toggle.png")

    report["errors_desktop"] = errs[:10]
    await b.close()

async def mobile(pw, report, errs2):
    b = await pw.chromium.launch()
    ctxm = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = await ctxm.new_page()
    pg.on("console", lambda m: errs2.append("console:" + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs2.append("pageerror:" + str(e)))
    await pg.goto(BASE + "index.html")
    await pg.wait_for_timeout(800)
    await pg.evaluate(SETUP)
    await pg.evaluate(INSTALL_WRAP)
    await pg.wait_for_timeout(500)
    report["mobile_env"] = await pg.evaluate("""() => ({
        phase: G.battle.phase, prepT: +G.battle.prepT.toFixed(2), portrait: LAYOUT.portrait,
        grid: prepGrid(), field: LAYOUT.field, vw: V.w, vh: V.h,
        prepStart: !!IN.hotPrev.find(b => b.id === 'prepStart'), prepTimerHots: IN.hotPrev.filter(b => b.id === 'prepTimer').length,
        benchTimerHot: IN.hotPrev.some(b => b.id === 'prepTimer' && b.y > LAYOUT.field.y + LAYOUT.field.h - 5),
    })""")
    await pg.screenshot(path=OUT + PREFIX + "mobile-prep.png")

    # 모바일 터치 탭: wanderer 선택 → 빈 칸 (3,0) 탭 → 이동
    w0 = await pg.evaluate("""() => { const u = G.battle.units.find(u => u.side === 'ally' && u.charId === 'wanderer'); return { x: u.x, y: u.y - 8 }; }""")
    wp = await pg.evaluate(TO_PX, w0)
    await pg.touchscreen.tap(wp["x"], wp["y"])
    await pg.wait_for_timeout(120)
    sel = await pg.evaluate("() => G.prepSel")
    tc = await cell_px(pg, 3, 0, 0.5)
    await pg.touchscreen.tap(tc["x"], tc["y"])
    await pg.wait_for_timeout(150)
    report["mobile_touch_place"] = await pg.evaluate("""() => ({ selBefore: null, cell: SAVE.cells.wanderer,
        unitCell: (G.battle.units.find(u => u.charId === 'wanderer') || {}).cell, stored: JSON.parse(localStorage.getItem(SAVE_KEY)).cells.wanderer })""")
    report["mobile_touch_place"]["selBefore"] = sel

    # 모바일 터치 드래그 (CDP 터치 이벤트): moonElf (0,1) → 빈 칸 (3,2)
    try:
        m0 = await pg.evaluate("""() => { const u = G.battle.units.find(u => u.side === 'ally' && u.charId === 'moonElf'); return { x: u.x, y: u.y - 8 }; }""")
        mp = await pg.evaluate(TO_PX, m0)
        dp = await cell_px(pg, 3, 2, 0.5)
        cdp = await ctxm.new_cdp_session(pg)
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": mp["x"], "y": mp["y"], "id": 1}]})
        for i in range(1, 9):
            await cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": mp["x"] + (dp["x"] - mp["x"]) * i / 8, "y": mp["y"] + (dp["y"] - mp["y"]) * i / 8, "id": 1}]})
            await pg.wait_for_timeout(20)
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        await pg.wait_for_timeout(200)
        report["mobile_touch_drag"] = await pg.evaluate("""() => ({ cell: SAVE.cells.moonElf, unitCell: (G.battle.units.find(u => u.charId === 'moonElf') || {}).cell })""")
    except Exception as e:
        report["mobile_touch_drag_error"] = str(e)

    # ⚡ 바로 시작 탭 → 전투
    b0 = await hot_box(pg, "prepStart")
    pt = await pg.evaluate(TO_PX, {"x": b0["x"] + b0["w"] / 2, "y": b0["y"] + b0["h"] / 2})
    await pg.touchscreen.tap(pt["x"], pt["y"])
    await pg.wait_for_timeout(200)
    report["mobile_start"] = await pg.evaluate("() => ({ phase: G.battle.phase, introT: +(G.battle.introT || 0).toFixed(2) })")
    await pg.wait_for_timeout(1500)
    try:
        await pg.wait_for_function("""() => G.battle.units.some(u => u.side === 'ally' && u.charId && !u.dead && (u.atkAnim > 0.12 || u.castT > 0.08))""", timeout=12000)
        await pg.evaluate("() => { G.hitstop = 2.5; }")
        await pg.wait_for_timeout(80)
    except Exception as e:
        report["mobile_atk_wait_error"] = str(e)
    await pg.screenshot(path=OUT + PREFIX + "mobile-battle.png")
    await pg.evaluate("() => { G.hitstop = 0; }")
    report["mobile_state"] = await pg.evaluate("() => ({ phase: G.battle.phase, t: +G.battle.t.toFixed(2), frames: globalThis.__frameSrc })")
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
