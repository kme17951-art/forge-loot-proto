"""라운드7 QA — 리깅 캐릭터 고디테일 비주얼 업그레이드 라이브 실전 검증 + 줌인 비교 캡처
   · 실전투 풀샷: {PREFIX}battle.png
   · 줌인 캐릭터 비교: {PREFIX}closeup.png (실전투 DPR2 크롭 확대 + 영웅 8종·적 5종 RIG 라인업)
   · 모바일 실전투: {PREFIX}mobile.png
   · pageerror / console.error 0건, RIG.VERSION 확인, rig 호출 계측
   사용: BASE_URL=... PREFIX=forge-r7-live- python3 qa/r7_check.py
"""
import asyncio, sys, json, os, io, time, base64
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw

BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/")
PREFIX = os.environ.get("PREFIX", "forge-r7-local-")
SKIP_MOBILE = os.environ.get("SKIP_MOBILE", "0") == "1"
BRAND = os.environ.get("BRAND", "r7")

SETUP = """() => {
  SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
  const grades = { wanderer:5, bard:4, moonElf:5, guardian:4, pyromancer:4, catRogue:4, saintess:4, dragonKnight:5 };
  for (const id in grades) { SAVE.roster[id] = grades[id]; SAVE.seenChars[id] = 1; }
  SAVE.gold = 500000; SAVE.shards = 240; SAVE.essence = 88; SAVE.best = 16; SAVE.stage = 12; G.stage = 12;
  SAVE.newChars = {}; SAVE.rows = { wanderer:'front', guardian:'front', dragonKnight:'front', catRogue:'front', bard:'mid', moonElf:'back', saintess:'back', pyromancer:'back' };
  SAVE.inv = []; SAVE.equip = {}; SAVE.autoEquip = true; SAVE.prepTimer = false; SAVE.cells = {};
  SAVE.autoUlt = false; G.autoUlt = false; G.auto = false; G.replay = false; G.screen = 'battle'; G.mode = 'stage';
  G.prepDrag = null; G.prepSel = null; G.battle = null;
  startBattle('stage');
}"""

INSTALL_WRAP = """() => {
  if (globalThis.__r7wrapped) return;
  globalThis.__r7wrapped = true;
  globalThis.__rigLog = { hero: {}, enemy: {} };
  const oh = RIG.drawHero, oe = RIG.drawEnemy;
  RIG.drawHero = function(g, id, o) { globalThis.__rigLog.hero[id] = (globalThis.__rigLog.hero[id] || 0) + 1; return oh(g, id, o); };
  RIG.drawEnemy = function(g, key, o) { globalThis.__rigLog.enemy[key] = (globalThis.__rigLog.enemy[key] || 0) + 1; return oe(g, key, o); };
}"""

# 전장에서 유닛이 가장 밀집한 영역의 CSS 픽셀 중심을 찾는다 (줌인 크롭용)
DENSE_CENTER = """() => {
  const f = LAYOUT.field;
  const us = G.battle.units.filter(u => !u.dead);
  const sx = window.innerWidth / V.w, sy = window.innerHeight / V.h;
  // 가장 가까이 붙은 아군—적군 한 쌍의 중점을 찾아 양쪽 캐릭터가 함께 보이게 한다
  const allies = us.filter(u => u.side === 'ally'), foes = us.filter(u => u.side === 'enemy');
  let best = null;
  for (const a of allies) for (const e of foes) {
    const d = Math.hypot(a.x - e.x, a.y - e.y);
    if (!best || d < best.d) best = { d, x: (a.x + e.x) / 2, y: (a.y + e.y) / 2 };
  }
  if (!best) best = { d: 0, x: V.w / 2, y: f.y + f.h / 2 };
  return { cx: best.x * sx, cy: best.y * sy, n: Math.round(best.d), vw: window.innerWidth, vh: window.innerHeight, sx, sy };
}"""

# 라이브 페이지의 RIG 로 영웅·적 라인업을 큰 해상도로 렌더해 dataURL 로 돌려준다
LINEUP = """([heroIds, enemyKeys, h]) => {
  const c = document.createElement('canvas');
  const cols = 10, rows = 2, cw = 104, ch = h + 44;
  const DPR = 1.5;
  c.width = cols * cw * DPR; c.height = rows * ch * DPR;
  const g = c.getContext('2d');
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.fillStyle = '#17131f'; g.fillRect(0, 0, cols * cw, rows * ch);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const cell = (i) => ({ x: (i % cols) * cw + cw / 2, y: Math.floor(i / cols) * ch + ch - 26 });
  heroIds.forEach((id, i) => {
    const p = cell(i);
    g.fillStyle = 'rgba(0,0,0,0.30)'; g.beginPath(); g.ellipse(p.x, p.y, 34, 8, 0, 0, Math.PI * 2); g.fill();
    RIG.drawHero(g, id, { x: p.x, y: p.y, h, dir: 1, t: 1.15, seed: 0.3 + i, moving: false, walkPhase: 0, atkP: null, castP: null });
    g.font = '700 9px sans-serif'; g.fillStyle = '#cfc8e8'; g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillText(CH_BY_ID[id].name || id, p.x, Math.floor(i / cols) * ch + ch - 20);
  });
  enemyKeys.forEach((k, i) => {
    const p = cell(cols + i);
    g.fillStyle = 'rgba(0,0,0,0.30)'; g.beginPath(); g.ellipse(p.x, p.y, 32, 8, 0, 0, Math.PI * 2); g.fill();
    const isBoss = /lavaLord|skelCap|kingSlime/.test(k);
    RIG.drawEnemy(g, k, { x: p.x, y: p.y, h: h * (isBoss ? 0.86 : 0.74), dir: 1, t: 1.15, seed: 0.4 + i, moving: false, walkPhase: 0, atkP: null, castP: null, isBoss, goldGoblin: k === 'goldGoblin' });
  });
  return c.toDataURL('image/png');
}"""


def dataurl_to_pil(url):
    b64 = url.split(',', 1)[1]
    return Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB')


async def main():
    report = {}
    errs, errs2, errs3 = [], [], []
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as pw:
        # ── 1) 데스크톱 실전투 풀샷 ──
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
        await pg.goto(BASE + "index.html?" + BRAND + "=" + str(int(time.time())))
        await pg.wait_for_timeout(900)
        await pg.evaluate(INSTALL_WRAP)
        await pg.evaluate(SETUP)
        await pg.wait_for_timeout(300)
        report["env"] = await pg.evaluate("""() => ({
            vw: V.w, vh: V.h, scale: V.scale, res: V.res, field: LAYOUT.field,
            units: G.battle.units.length, rigVersion: RIG.VERSION,
            enemyKeys: [...new Set(G.battle.units.filter(u => u.side === 'enemy').map(u => u.key))],
            teamStyles: SAVE.team.map(id => id + ':' + RIG.specOf(id, false).style)
        })""")
        await pg.wait_for_function("() => G.battle && G.battle.introT <= 0 && G.battle.t > 0.9", timeout=15000)
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + PREFIX + "battle.png")
        report["battle_state"] = await pg.evaluate("""() => ({
            t: +G.battle.t.toFixed(2), alive: G.battle.units.filter(u => !u.dead).length,
            moving: G.battle.units.filter(u => u.state === 'move').length,
            attacking: G.battle.units.filter(u => u.atkAnim > 0).length,
            rigCalls: globalThis.__rigLog
        })""")
        await pg.wait_for_timeout(1200)
        report["battle_state_later"] = await pg.evaluate("""() => ({
            t: +G.battle.t.toFixed(2), hpDropped: G.battle.units.filter(u => u.hp < u.maxHp - 1).length, over: G.battle.over,
            rigCalls: { hero: Object.keys(globalThis.__rigLog.hero).length, enemy: Object.keys(globalThis.__rigLog.enemy).length }
        })""")
        report["errors_desktop"] = errs[:10]
        await b.close()

        # ── 2) 줌인 캐릭터 비교 (DPR2 실전투 크롭 + 라이브 RIG 라인업) ──
        b = await pw.chromium.launch()
        pg2 = await b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        pg2.on("console", lambda m: errs2.append("console:" + m.text) if m.type == "error" else None)
        pg2.on("pageerror", lambda e: errs2.append("pageerror:" + str(e)))
        await pg2.goto(BASE + "index.html?" + BRAND + "=" + str(int(time.time())))
        await pg2.wait_for_timeout(900)
        await pg2.evaluate(SETUP)
        await pg2.wait_for_function("() => G.battle && G.battle.introT <= 0 && G.battle.t > 0.72", timeout=15000)
        await pg2.wait_for_timeout(60)
        c = await pg2.evaluate(DENSE_CENTER)
        cw, ch = 440, 280
        x0 = max(0, min(c["vw"] - cw, c["cx"] - cw / 2))
        y0 = max(0, min(c["vh"] - ch, c["cy"] - ch / 2))
        clip_png = await pg2.screenshot(clip={"x": x0, "y": y0, "width": cw, "height": ch})
        live = Image.open(io.BytesIO(clip_png)).convert("RGB")
        # 크롭(DPR2 → 880×560)을 1.5배 확대해 크게 보여준다
        live_big = live.resize((int(live.width * 1.5), int(live.height * 1.5)), Image.LANCZOS)
        # 라이브 RIG 라인업
        lineup_url = await pg2.evaluate(LINEUP, [["wanderer", "bard", "moonElf", "guardian", "pyromancer", "catRogue", "saintess", "dragonKnight"],
                                                 ["goblin", "skeleton", "skelCap", "wolf", "imp", "bat", "slime", "kingSlime", "lavaLord", "goldGoblin"], 150])
        lineup = dataurl_to_pil(lineup_url)
        # 합성: 위 = 줌인 실전투, 아래 = 라인업
        W = max(live_big.width, lineup.width)
        top = 34
        lab = 24
        H = top + live_big.height + lab + lineup.height + 8
        comp = Image.new("RGB", (W, H), (18, 14, 28))
        d = ImageDraw.Draw(comp)
        d.text((10, 8), "RIG R7 zoom-in — live battle crop (DPR2, 1.5x)  |  hero & enemy closeups rendered by live RIG", fill=(255, 226, 122))
        comp.paste(live_big, ((W - live_big.width) // 2, top))
        ly = top + live_big.height + lab
        d.text((10, top + live_big.height + 4), "Live RIG closeups — 8 team heroes + 10 enemies/bosses (h=150)", fill=(207, 200, 232))
        comp.paste(lineup, ((W - lineup.width) // 2, ly))
        comp.save(OUT + PREFIX + "closeup.png")
        report["closeup"] = {"clip": [round(x0), round(y0), cw, ch], "dense_n": c["n"], "size": [W, H]}
        report["errors_closeup"] = errs2[:10]
        await b.close()

        # ── 3) 모바일 실전투 ──
        if not SKIP_MOBILE:
            b = await pw.chromium.launch()
            ctxm = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
            pg3 = await ctxm.new_page()
            pg3.on("console", lambda m: errs3.append("console:" + m.text) if m.type == "error" else None)
            pg3.on("pageerror", lambda e: errs3.append("pageerror:" + str(e)))
            await pg3.goto(BASE + "index.html?" + BRAND + "=" + str(int(time.time())))
            await pg3.wait_for_timeout(900)
            await pg3.evaluate(SETUP)
            await pg3.wait_for_function("() => G.battle && G.battle.introT <= 0 && G.battle.t > 0.9", timeout=15000)
            await pg3.wait_for_timeout(300)
            await pg3.screenshot(path=OUT + PREFIX + "mobile.png")
            report["mobile_state"] = await pg3.evaluate("() => ({ t: +G.battle.t.toFixed(2), portrait: LAYOUT.portrait, field: LAYOUT.field })")
            report["errors_mobile"] = errs3[:10]
            await b.close()

    report["total_errors"] = len(errs) + len(errs2) + len(errs3)
    print(json.dumps(report, ensure_ascii=False, indent=1))


asyncio.run(main())
