"""라운드9 QA — 픽셀 던전 아레나 배경 · 16비트 도트 눈매 · 성격/특성 · 말풍선 · 🎯 집중 점사 · 용병단 리그
   · 라이브 실전투 풀샷:   {NAME}battle.png   (downloads/forge-r9-live-battle.png)
       - 전투 시작 말풍선 + 적 클릭 🎯 집중 마크 + 리그 HUD + 픽셀 던전 아레나 배경이 한 화면에
   · 확대 클로즈업 합성:   {NAME}closeup.png  (DPR2 실전투 크롭 + 라이브 RIG 픽셀 라인업 · 성격 이름 포함)
   · 상세창(성격 배지) 캡처: {NAME}modal.png
   · 모바일 실전투 + 터치 집중: {NAME}mobile.png
   · pageerror / console.error 0건 검증
   사용: BASE_URL=... OUT_DIR=... NAME=forge-r9-live- python3 qa/r9_check.py
"""
import asyncio, sys, json, os, io, time, base64
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw

BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/")
NAME = os.environ.get("NAME", "forge-r9-live-")
BRAND = os.environ.get("BRAND", "r9")
K = 4

SETUP = """() => {
  SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
  const grades = { wanderer:5, bard:4, moonElf:5, guardian:4, pyromancer:4, catRogue:4, saintess:4, dragonKnight:5 };
  for (const id in grades) { SAVE.roster[id] = grades[id]; SAVE.seenChars[id] = 1; }
  SAVE.gold = 500000; SAVE.shards = 240; SAVE.essence = 88; SAVE.best = 16; SAVE.stage = 12; G.stage = 12;
  SAVE.newChars = {}; SAVE.rows = { wanderer:'front', guardian:'front', dragonKnight:'front', catRogue:'front', bard:'mid', moonElf:'back', saintess:'back', pyromancer:'back' };
  SAVE.inv = []; SAVE.equip = {}; SAVE.autoEquip = true; SAVE.prepTimer = false; SAVE.cells = {};
  SAVE.autoUlt = false; SAVE.traits = {}; ensureTraits();
  G.autoUlt = false; G.auto = false; G.replay = false; G.screen = 'battle'; G.mode = 'stage';
  G.prepDrag = null; G.prepSel = null; G.battle = null; G.leagueUp = null; G.msgT = 0; G.gacha = null;
  startBattle('stage');
}"""

ENEMY_POINT = """() => {
  const b = G.battle; if (!b) return null;
  const foes = b.units.filter(u => u.side === 'enemy' && !u.dead);
  if (!foes.length) return null;
  const f = foes[Math.floor(foes.length / 2)];
  const r = cv.getBoundingClientRect();
  const sx = r.width / V.w, sy = r.height / V.h;
  return { x: r.left + f.x * sx, y: r.top + (f.y - 14) * sy, name: f.name, key: f.key, isBoss: !!f.isBoss, xl: f.x, yl: f.y };
}"""

STATE = """() => {
  const b = G.battle; if (!b) return null;
  const L = leagueOf(SAVE.best);
  const allies = b.units.filter(u => u.side === 'ally' && !u.dead);
  const bubbles = (b.bubbles || []).filter(x => x.t >= 0 && x.t < x.dur);
  return {
    t: +b.t.toFixed(2), introT: +(b.introT || 0).toFixed(2),
    focus: b.focus ? b.focus.name : null, focusAlive: !!(b.focus && !b.focus.dead),
    targetingFocus: b.focus ? allies.filter(u => u.target === b.focus).length : 0, allyAlive: allies.length,
    bubbles: bubbles.length, bubbleTexts: bubbles.map(x => x.text),
    league: { name: L.name, rank: L.rank, total: L.rankTotal, nextBest: L.nextBest, need: L.need },
    traits: SAVE.team.map(id => id + ':' + (traitOf(id) ? traitOf(id).name : '-')),
    rigVersion: RIG.VERSION, rigBuild: RIG.BUILD || '',
    bgKey: (typeof ARENA_BG !== 'undefined') ? ARENA_BG.key : null,
    enemiesAlive: b.units.filter(u => u.side === 'enemy' && !u.dead).length
  };
}"""

EYE_STATS = """() => {
  const special = { stoneGolem: 1, clockwork: 1, pumpkinFairy: 1 };
  const out = { heroes: {}, bad: [] };
  for (const c of CHARS) {
    if (special[c.id]) continue;
    const s = RIG.pixelStats('hero', c.id, 'idle0');
    out.heroes[c.id] = s.eye;
    if (!(s.eye && s.eye.n >= 8 && s.eye.white >= 1 && s.eye.white <= 2 && s.eye.colored >= 7)) out.bad.push(c.id + ':' + JSON.stringify(s.eye));
  }
  return out;
}"""

# 라이브 페이지의 RIG 로 라인업 렌더 (k배 정수 확대 · imageSmoothingEnabled=false · 성격 이름 포함)
LINEUP = """([heroIds, enemyKeys, K]) => {
  const cw = 48 * K, chH = 52 * K, chE = 78 * K;
  const cols = Math.max(heroIds.length, enemyKeys.length);
  const c = document.createElement('canvas');
  c.width = cols * cw + 24 * K; c.height = chH + chE + 12;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#17131f'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#1d1829'; g.fillRect(0, chH + 4, c.width, chE + 4);
  g.font = '700 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
  heroIds.forEach((id, i) => {
    const x = i * cw + 30 * K, y = chH - 4 * K;
    RIG.drawHero(g, id, { x, y, h: 46 * K, dir: 1, t: 1.15, seed: 0.3 + i, moving: false, walkPhase: 0, atkP: null, castP: null });
    const tr = (typeof traitOf === 'function') ? traitOf(id) : null;
    g.fillStyle = (tr && tr.col) || '#cfc8e8';
    g.fillText((CH_BY_ID[id].name || id) + (tr ? ' · ' + tr.name : ''), x - 18 * K + 2, y + 6);
  });
  enemyKeys.forEach((k, i) => {
    const x = i * cw + 30 * K, y = chH + chE - 4 * K + 6;
    const isBoss = /lavaLord|skelCap|kingSlime/.test(k);
    const hh = RIG.enemyHeight(k, { isBoss, goldGoblin: k === 'goldGoblin' });
    RIG.drawEnemy(g, k, { x, y, h: hh * K, dir: 1, t: 1.15, seed: 0.4 + i, moving: false, walkPhase: 0, atkP: null, castP: null, isBoss, goldGoblin: k === 'goldGoblin' });
    g.fillStyle = '#e8b8a8'; g.fillText(k, x - 18 * K + 2, y + 6);
  });
  return c.toDataURL('image/png');
}"""

DENSE_CENTER = """() => {
  const f = LAYOUT.field;
  const us = G.battle.units.filter(u => !u.dead);
  const r = cv.getBoundingClientRect();
  const sx = r.width / V.w, sy = r.height / V.h;
  const allies = us.filter(u => u.side === 'ally'), foes = us.filter(u => u.side === 'enemy');
  let best = null;
  for (const a of allies) for (const e of foes) {
    const d = Math.hypot(a.x - e.x, a.y - e.y);
    if (!best || d < best.d) best = { d, x: (a.x + e.x) / 2, y: (a.y + e.y) / 2 };
  }
  if (!best) best = { d: 0, x: V.w / 2, y: f.y + f.h / 2 };
  return { cx: r.left + best.x * sx, cy: r.top + best.y * sy, n: Math.round(best.d), vw: window.innerWidth, vh: window.innerHeight, sx, sy };
}"""

BENCH_SLOT = """() => {
  const hs = (IN.hotPrev || []).filter(h => h.id === 'charSlot' && h.y >= LAYOUT.bench.y - 2 && h.data);
  if (!hs.length) return null;
  const h = hs[hs.length - 1];
  const r = cv.getBoundingClientRect();
  const sx = r.width / V.w, sy = r.height / V.h;
  return { id: h.data, x: r.left + (h.x + h.w / 2) * sx, y: r.top + (h.y + h.h / 2) * sy, name: CH_BY_ID[h.data].name };
}"""


def dataurl_to_pil(url):
    b64 = url.split(",", 1)[1]
    return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB")


async def main():
    report = {}
    errs, errs2, errs3, errs4 = [], [], [], []
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as pw:
        # ── 1) 데스크톱 실전투 풀샷 (말풍선 + 🎯 집중 마크 + 리그 HUD) ──
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
        await pg.goto(BASE + "index.html?" + BRAND + "=" + str(int(time.time())))
        await pg.wait_for_timeout(900)
        await pg.evaluate(SETUP)
        report["eye_stats"] = await pg.evaluate(EYE_STATS)
        await pg.wait_for_function("() => G.battle && G.battle.phase === 'battle' && G.battle.introT <= 0 && G.battle.t > 1.22", timeout=15000)
        # 적 클릭 → 🎯 집중
        pt = await pg.evaluate(ENEMY_POINT)
        await pg.mouse.click(pt["x"], pt["y"])
        await pg.wait_for_timeout(240)
        report["battle_state"] = await pg.evaluate(STATE)
        report["clicked_enemy"] = pt
        await pg.screenshot(path=OUT + NAME + "battle.png")
        # 집중 해제(현재 집중 중인 적을 다시 클릭) 확인
        report["focus_after_toggle_off"] = await pg.evaluate("() => { const b = G.battle; const f = b.focus; if (!f) return 'none'; onFieldClick({ x: f.x, y: f.y - 12 }); return b.focus ? b.focus.name : null; }")
        report["errors_desktop"] = errs[:10]

        # ── 1b) 덱 카드 호버 툴팁(성격) + 상세창 캡처 ──
        slot = await pg.evaluate(BENCH_SLOT)
        if slot:
            await pg.mouse.move(slot["x"], slot["y"])
            await pg.wait_for_timeout(220)
            report["hover_slot"] = slot
            await pg.screenshot(path=OUT + NAME + "tooltip.png")
            await pg.mouse.click(slot["x"], slot["y"])
            await pg.wait_for_timeout(320)
            report["modal"] = await pg.evaluate("""() => ({ screen: G.screen, selected: G.selectedChar, trait: G.selectedChar && traitOf(G.selectedChar) ? traitOf(G.selectedChar).name : null })""")
            await pg.screenshot(path=OUT + NAME + "modal.png")
        await b.close()

        # ── 2) 줌인 클로즈업 (DPR2 실전투 크롭 + 라이브 RIG 픽셀 라인업) ──
        b = await pw.chromium.launch()
        pg2 = await b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        pg2.on("console", lambda m: errs2.append("console:" + m.text) if m.type == "error" else None)
        pg2.on("pageerror", lambda e: errs2.append("pageerror:" + str(e)))
        await pg2.goto(BASE + "index.html?" + BRAND + "=" + str(int(time.time())))
        await pg2.wait_for_timeout(900)
        await pg2.evaluate(SETUP)
        await pg2.wait_for_function("() => G.battle && G.battle.phase === 'battle' && G.battle.introT <= 0 && G.battle.t > 0.9", timeout=15000)
        pt2 = await pg2.evaluate(ENEMY_POINT)
        await pg2.mouse.click(pt2["x"], pt2["y"])
        await pg2.wait_for_timeout(220)
        c = await pg2.evaluate(DENSE_CENTER)
        cw, ch = 440, 280
        x0 = max(0, min(c["vw"] - cw, c["cx"] - cw / 2))
        y0 = max(0, min(c["vh"] - ch, c["cy"] - ch / 2))
        clip_png = await pg2.screenshot(clip={"x": x0, "y": y0, "width": cw, "height": ch})
        live = Image.open(io.BytesIO(clip_png)).convert("RGB")
        live_big = live.resize((int(live.width * 1.5), int(live.height * 1.5)), Image.LANCZOS)
        lineup_url = await pg2.evaluate(LINEUP, [["wanderer", "bard", "moonElf", "guardian", "pyromancer", "catRogue", "saintess", "dragonKnight"],
                                                 ["goblin", "goldGoblin", "skeleton", "skelCap", "lavaLord", "wolf", "imp", "bat", "slime", "kingSlime"], K])
        lineup = dataurl_to_pil(lineup_url)
        W = max(live_big.width, lineup.width)
        top = 34
        lab = 24
        H = top + live_big.height + lab + lineup.height + 8
        comp = Image.new("RGB", (W, H), (18, 14, 28))
        d = ImageDraw.Draw(comp)
        d.text((10, 8), "R9 LIVE — pixel dungeon arena · 16-bit dot eyes · speech bubbles · 🎯 focus mark · league HUD (DPR2 crop 1.5x)", fill=(255, 226, 122))
        comp.paste(live_big, ((W - live_big.width) // 2, top))
        ly = top + live_big.height + lab
        d.text((10, top + live_big.height + 4), "Live RIG pixel lineups — 8 team heroes with personality (trait) + 10 enemies/bosses (integer zoom x%d)" % K, fill=(207, 200, 232))
        comp.paste(lineup, ((W - lineup.width) // 2, ly))
        comp.save(OUT + NAME + "closeup.png")
        report["closeup"] = {"clip": [round(x0), round(y0), cw, ch], "dense_n": c["n"], "size": [W, H]}
        report["errors_closeup"] = errs2[:10]
        await b.close()

        # ── 3) 모바일 실전투 + 터치 집중 ──
        b = await pw.chromium.launch()
        ctxm = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg3 = await ctxm.new_page()
        pg3.on("console", lambda m: errs3.append("console:" + m.text) if m.type == "error" else None)
        pg3.on("pageerror", lambda e: errs3.append("pageerror:" + str(e)))
        await pg3.goto(BASE + "index.html?" + BRAND + "=" + str(int(time.time())))
        await pg3.wait_for_timeout(900)
        await pg3.evaluate(SETUP)
        await pg3.wait_for_function("() => G.battle && G.battle.phase === 'battle' && G.battle.introT <= 0 && G.battle.t > 0.95", timeout=15000)
        pt3 = await pg3.evaluate(ENEMY_POINT)
        await pg3.touchscreen.tap(pt3["x"], pt3["y"])
        await pg3.wait_for_timeout(240)
        report["mobile_state"] = await pg3.evaluate(STATE)
        await pg3.screenshot(path=OUT + NAME + "mobile.png")
        report["errors_mobile"] = errs3[:10]
        await b.close()

    report["total_errors"] = len(errs) + len(errs2) + len(errs3) + len(errs4)
    print(json.dumps(report, ensure_ascii=False, indent=1))


asyncio.run(main())
