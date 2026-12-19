"""라운드8 QA — 전장 캐릭터 고퀄리티 도트/픽셀 아트 전면 전환 (js/rig.js · R8-PIXEL)
   · 라이브 실전투 풀샷:   {PREFIX}battle.png
   · 확대 클로즈업 합성:   {PREFIX}closeup.png  (DPR2 실전투 크롭 + 라이브 RIG 픽셀 라인업 k=4)
   · 걷기/공격 프레임 시트: {PREFIX}motion.png   (라이브 RIG 프레임 전개)
   · 모바일 실전투:         {PREFIX}mobile.png
   · pageerror / console.error 0건, RIG.VERSION = r8-pixel, 픽셀 통계(셀렉티브 아웃라인·톤 수·접지) 확인
   사용: BASE_URL=... PREFIX=forge-r8-pixel- python3 qa/r8_check.py
"""
import asyncio, sys, json, os, io, time, base64
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw

BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/")
PREFIX = os.environ.get("PREFIX", "forge-r8-pixel-")
SKIP_MOBILE = os.environ.get("SKIP_MOBILE", "0") == "1"
BRAND = os.environ.get("BRAND", "r8")
K = 4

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
  if (globalThis.__r8wrapped) return;
  globalThis.__r8wrapped = true;
  globalThis.__rigLog = { hero: {}, enemy: {} };
  const oh = RIG.drawHero, oe = RIG.drawEnemy;
  RIG.drawHero = function(g, id, o) { globalThis.__rigLog.hero[id] = (globalThis.__rigLog.hero[id] || 0) + 1; return oh(g, id, o); };
  RIG.drawEnemy = function(g, key, o) { globalThis.__rigLog.enemy[key] = (globalThis.__rigLog.enemy[key] || 0) + 1; return oe(g, key, o); };
}"""

DENSE_CENTER = """() => {
  const f = LAYOUT.field;
  const us = G.battle.units.filter(u => !u.dead);
  const sx = window.innerWidth / V.w, sy = window.innerHeight / V.h;
  const allies = us.filter(u => u.side === 'ally'), foes = us.filter(u => u.side === 'enemy');
  let best = null;
  for (const a of allies) for (const e of foes) {
    const d = Math.hypot(a.x - e.x, a.y - e.y);
    if (!best || d < best.d) best = { d, x: (a.x + e.x) / 2, y: (a.y + e.y) / 2 };
  }
  if (!best) best = { d: 0, x: V.w / 2, y: f.y + f.h / 2 };
  return { cx: best.x * sx, cy: best.y * sy, n: Math.round(best.d), vw: window.innerWidth, vh: window.innerHeight, sx, sy };
}"""

# 라이브 페이지의 RIG 로 라인업 렌더 (k배 정수 확대 · imageSmoothingEnabled=false)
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
    g.fillStyle = '#cfc8e8'; g.fillText(CH_BY_ID[id].name || id, x - 18 * K + 2, y + 6);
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

# 라이브 RIG 로 프레임 전개(걷기 4프레임 · 공격 와인드업/스윙/팔로우 · 시전 · 피격 · 승리) 렌더
MOTION = """([heroes, enemies, K]) => {
  const cols = ['idle0', 'walk0', 'walk1', 'walk2', 'walk3', 'wind', 'strike', 'follow', 'cast1', 'hurt', 'win'];
  const cw = 48 * K, ch = 54 * K;
  const rows = heroes.length + enemies.length;
  const c = document.createElement('canvas');
  c.width = cols.length * cw + 24 * K; c.height = rows * ch + 8;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#17131f'; g.fillRect(0, 0, c.width, c.height);
  g.font = '700 10px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
  const pose = (col) => {
    const o = { t: 1.0, seed: 0.3, moving: false, walkPhase: 0, atkP: null, castP: null };
    if (col === 'walk0') { o.moving = true; o.walkPhase = 0.25; }
    else if (col === 'walk1') { o.moving = true; o.walkPhase = 1.8; }
    else if (col === 'walk2') { o.moving = true; o.walkPhase = 3.35; }
    else if (col === 'walk3') { o.moving = true; o.walkPhase = 4.9; }
    else if (col === 'wind') o.atkP = 0.2;
    else if (col === 'strike') o.atkP = 0.45;
    else if (col === 'follow') o.atkP = 0.8;
    else if (col === 'cast1') o.castP = 0.6;
    else if (col === 'hurt') o.hurt = 0.9;
    else if (col === 'win') { o.win = true; o.t = 0.1; }
    return o;
  };
  heroes.forEach((id, r) => {
    cols.forEach((col, ci) => {
      const x = ci * cw + 30 * K, y = r * ch + ch - 4 * K;
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(x, y, 13 * K, 3.2 * K, 0, 0, Math.PI * 2); g.fill();
      RIG.drawHero(g, id, Object.assign({ x, y, h: 46 * K, dir: 1 }, pose(col)));
      g.fillStyle = '#cfc8e8'; g.fillText(cols[ci] + (ci === 0 ? ' · ' + id : ''), ci * cw + 3, r * ch + 2);
    });
  });
  enemies.forEach((k, ei) => {
    const r = heroes.length + ei;
    cols.forEach((col, ci) => {
      const x = ci * cw + 30 * K, y = r * ch + ch - 4 * K;
      const isBoss = /lavaLord|skelCap|kingSlime/.test(k);
      const hh = RIG.enemyHeight(k, { isBoss, goldGoblin: k === 'goldGoblin' });
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(x, y, 13 * K, 3.2 * K, 0, 0, Math.PI * 2); g.fill();
      RIG.drawEnemy(g, k, Object.assign({ x, y, h: hh * K, dir: 1, isBoss, goldGoblin: k === 'goldGoblin' }, pose(col)));
      g.fillStyle = '#e8b8a8'; g.fillText(cols[ci] + (ci === 0 ? ' · ' + k : ''), ci * cw + 3, r * ch + 2);
    });
  });
  return c.toDataURL('image/png');
}"""

PIXEL_STATS = """() => {
  const out = { version: RIG.VERSION, grid: RIG.GRID, heroes: {}, enemies: {} };
  const hs = ['wanderer','guardian','paladin','bard','moonElf','saintess','pyromancer','catRogue','dragonKnight','stoneGolem','clockwork','pumpkinFairy','babyDragon','siren','gumiho','vampireCount'];
  for (const id of hs) {
    let worst = null, asc = null;
    for (const fr of ['idle0','walk0','atk','cast1','hurt','win1']) {
      const s = RIG.pixelStats('hero', id, fr);
      if (!worst || s.fillTones < worst.fillTones) worst = Object.assign({ fr }, s);
    }
    asc = RIG.pixelStats('hero', id, 'idle0', { asc: true });
    out.heroes[id] = { fillTones: worst.fillTones, outlineTones: worst.outlineTones, grounded: worst.grounded, pixels: worst.pixels, ascOutlineTones: asc.outlineTones };
  }
  for (const k of ['goblin','goldGoblin','skeleton','skelCap','lavaLord','imp','bat','wolf','slime','kingSlime','stoneGolemF']) {
    const s = RIG.pixelStats('enemy', k, 'idle0');
    out.enemies[k] = { fillTones: s.fillTones, outlineTones: s.outlineTones, grounded: s.grounded, pixels: s.pixels };
  }
  return out;
}"""


def dataurl_to_pil(url):
    b64 = url.split(",", 1)[1]
    return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB")


async def main():
    report = {}
    errs, errs2, errs3, errs4 = [], [], [], []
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
        report["pixel_stats"] = await pg.evaluate(PIXEL_STATS)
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

        # ── 2) 줌인 캐릭터 비교 (DPR2 실전투 크롭 + 라이브 RIG 픽셀 라인업) ──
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
        d.text((10, 8), "R8 PIXEL ART — live battle crop (DPR2, 1.5x)  |  pixel-grid sprites (nearest-neighbor, 1px colored outline)", fill=(255, 226, 122))
        comp.paste(live_big, ((W - live_big.width) // 2, top))
        ly = top + live_big.height + lab
        d.text((10, top + live_big.height + 4), "Live RIG pixel lineups — 8 team heroes + 10 enemies/bosses (integer zoom x%d)" % K, fill=(207, 200, 232))
        comp.paste(lineup, ((W - lineup.width) // 2, ly))
        comp.save(OUT + PREFIX + "closeup.png")
        report["closeup"] = {"clip": [round(x0), round(y0), cw, ch], "dense_n": c["n"], "size": [W, H]}
        report["errors_closeup"] = errs2[:10]

        # ── 3) 걷기/공격 프레임 시트 ──
        KM = 3
        motion_url = await pg2.evaluate(MOTION, [["wanderer", "guardian", "moonElf", "bard", "pyromancer", "catRogue"],
                                                 ["goblin", "skeleton", "wolf", "imp", "lavaLord"], KM])
        motion = dataurl_to_pil(motion_url)
        m = Image.new("RGB", (max(motion.width, 960), motion.height + 30), (18, 14, 28))
        dd = ImageDraw.Draw(m)
        dd.text((10, 8), "R8 PIXEL motion frames — idle · walk0-3 · atk wind/strike/follow · cast · hurt · win (live RIG, integer x%d)" % KM, fill=(255, 226, 122))
        m.paste(motion, (0, 30))
        m.save(OUT + PREFIX + "motion.png")
        report["motion"] = {"size": list(m.size)}
        await b.close()

        # ── 4) 모바일 실전투 ──
        if not SKIP_MOBILE:
            b = await pw.chromium.launch()
            ctxm = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
            pg3 = await ctxm.new_page()
            pg3.on("console", lambda msg: errs3.append("console:" + msg.text) if msg.type == "error" else None)
            pg3.on("pageerror", lambda e: errs3.append("pageerror:" + str(e)))
            await pg3.goto(BASE + "index.html?" + BRAND + "=" + str(int(time.time())))
            await pg3.wait_for_timeout(900)
            await pg3.evaluate(SETUP)
            await pg3.wait_for_function("() => G.battle && G.battle.introT <= 0 && G.battle.t > 0.9", timeout=15000)
            await pg3.wait_for_timeout(300)
            await pg3.screenshot(path=OUT + PREFIX + "mobile.png")
            report["mobile_state"] = await pg3.evaluate("() => ({ t: +G.battle.t.toFixed(2), portrait: LAYOUT.portrait, field: LAYOUT.field, rig: RIG.VERSION })")
            report["errors_mobile"] = errs3[:10]
            await b.close()

    report["total_errors"] = len(errs) + len(errs2) + len(errs3) + len(errs4)
    print(json.dumps(report, ensure_ascii=False, indent=1))


asyncio.run(main())
