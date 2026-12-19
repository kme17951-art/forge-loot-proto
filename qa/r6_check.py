"""라운드6 QA — 전장 2D 관절(본) 리깅 실전 검증 + 프레임 연속 캡처
   · 걷기(앞발/뒷발 교차) · 근접 공격(와인드업→다운스윙) · 음유시인 스트럼 · 궁수 활당김 · 지팡이 시전
   · 적(고블린/해골/늑대/임프/박쥐) · 보스(킹슬라임/해골대장/용암군주) · 모바일
   · pageerror / console.error 0건 확인
   사용: BASE_URL=... PREFIX=forge-r6-live- python3 qa/r6_check.py
"""
import asyncio, sys, json, os, io, time
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw

BASE = os.environ.get("BASE_URL", "file:///workspace/work/forge-loot-proto/")
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/")
PREFIX = os.environ.get("PREFIX", "forge-r6-local-")
MOBILE_ONLY = os.environ.get("MOBILE_ONLY", "0") == "1"

SETUP = """() => {
  SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
  const grades = { wanderer:5, bard:4, moonElf:5, guardian:4, pyromancer:4, catRogue:4, saintess:4, dragonKnight:5 };
  for (const id in grades) { SAVE.roster[id] = grades[id]; SAVE.seenChars[id] = 1; }
  SAVE.gold = 500000; SAVE.shards = 240; SAVE.essence = 88; SAVE.best = 16; SAVE.stage = 12; G.stage = 12;
  SAVE.newChars = {}; SAVE.rows = { wanderer:'front', guardian:'front', dragonKnight:'front', catRogue:'front', bard:'mid', moonElf:'back', saintess:'back', pyromancer:'back' };
  SAVE.inv = []; SAVE.equip = {}; SAVE.autoEquip = true; SAVE.prepTimer = false; SAVE.cells = {};
  SAVE.autoUlt = false; G.autoUlt = false; G.auto = false; G.replay = false; G.screen = 'battle'; G.mode = 'stage';
  G.prepDrag = null; G.prepSel = null;
  G.battle = null;
  startBattle('stage');
}"""

INSTALL_WRAP = """() => {
  if (globalThis.__r6wrapped) return;
  globalThis.__r6wrapped = true;
  globalThis.__rigLog = { hero: {}, enemy: {} };
  const oh = RIG.drawHero, oe = RIG.drawEnemy;
  RIG.drawHero = function(g, id, o) { globalThis.__rigLog.hero[id] = (globalThis.__rigLog.hero[id] || 0) + 1; return oh(g, id, o); };
  RIG.drawEnemy = function(g, key, o) { globalThis.__rigLog.enemy[key] = (globalThis.__rigLog.enemy[key] || 0) + 1; return oe(g, key, o); };
}"""

# 정지된 새 전투 시작(히트스톱으로 updateBattle을 완전히 멈춤 → 효과음/이펙트/데미지 텍스트 없는 깨끗한 포즈 캡처용)
FRESH_FROZEN = """([stage, prep, isolate]) => {
  G.stage = stage; SAVE.stage = stage; SAVE.prepTimer = !!prep; SAVE.cells = {};
  G.battle = null; startBattle('stage');
  if (G.battle) {
    if (prep) { G.battle.phase = 'prep'; G.battle.prepT = 9.9; G.hitstop = 0; }
    else {
      G.battle.phase = 'battle'; G.battle.introT = 0; G.battle.prepT = 0; G.hitstop = 999;
      if (isolate) G.battle.units.forEach(u => { u.x = -400; u.y = -400; });   // 캡처용: 다른 유닛은 화면 밖으로
    }
  }
}"""

RESUME = """() => { G.hitstop = 0; }"""

# 유닛 상태를 원하는 리그 포즈로 강제(프레임 고정)
SET_UNIT = """([sel, kind, p]) => {
  let u = null;
  if (sel.side === 'ally') {
    const list = G.battle.units.filter(x => x.side === 'ally' && x.charId === sel.id && !x.dead);
    u = list.sort((a, b) => b.y - a.y)[0];
  } else {
    const list = G.battle.units.filter(x => x.side === 'enemy' && (x.key === sel.key || (sel.gold && x.goldGoblin)) && !x.dead);
    u = list.sort((a, b) => b.y - a.y)[0];
  }
  if (!u) return null;
  u.state = 'attack';
  u.stunT = 0; u.hurtT = 0; u.hitFlash = 0; u.target = null;
  if (kind === 'walk') { u.state = 'move'; u.walk = p; u.atkAnim = 0; u.castT = 0; }
  else if (kind === 'atk') { u.atkAnim = 0.24 * (1 - p); u.castT = 0; }
  else if (kind === 'cast') { u.castDur = 0.55; u.castKind = 'ult'; u.castT = 0.55 * (1 - p); u.atkAnim = 0; }
  else if (kind === 'idle') { u.state = 'attack'; u.atkAnim = 0; u.castT = 0; }
  if (sel.side === 'ally') { u.dir = 1; } else { u.dir = -1; }
  if (sel.place) { const f = LAYOUT.field; G.battle.units.forEach(x => { if (x !== u) { x.x = -400; x.y = -400; } }); u.x = f.x + f.w * sel.place[0]; u.y = f.y + f.h * sel.place[1]; }
  return { id: u.charId || u.key, x: u.x, y: u.y };
}"""

CROP_BOX = """([sel, w, h]) => {
  let u = null;
  if (sel.side === 'ally') {
    const list = G.battle.units.filter(x => x.side === 'ally' && x.charId === sel.id && !x.dead);
    u = list.sort((a, b) => b.y - a.y)[0];
  } else {
    const list = G.battle.units.filter(x => x.side === 'enemy' && (x.key === sel.key || (sel.gold && x.goldGoblin)) && !x.dead);
    u = list.sort((a, b) => b.y - a.y)[0];
  }
  if (!u) return null;
  const r = cv.getBoundingClientRect();
  const sx = r.width / V.w, sy = r.height / V.h;
  const gy = u.y + 5;
  const dir = u.dir === -1 ? -1 : 1;
  const cx = u.x + dir * (u.isBoss ? 4 : 8);
  let x0 = r.left + (cx - w / 2) * sx, y0 = r.top + (gy - h + 10) * sy;
  const W = window.innerWidth, H = window.innerHeight;
  x0 = Math.max(0, Math.min(W - w * sx, x0));
  y0 = Math.max(0, Math.min(H - h * sy, y0));
  return { x: x0, y: y0, width: w * sx, height: h * sy };
}"""

def compose_strip(frames, labels, out_path, title=""):
    imgs = [Image.open(io.BytesIO(b)).convert("RGB") for b in frames]
    w = sum(i.width for i in imgs)
    top = 48 if title else 24
    h = max(i.height for i in imgs) + top
    canvas = Image.new("RGB", (w, h), (18, 14, 28))
    d = ImageDraw.Draw(canvas)
    if title:
        d.text((8, 5), title, fill=(255, 226, 122))
    x = 0
    for im, lab in zip(imgs, labels):
        canvas.paste(im, (x, top))
        d.text((x + 8, top - 17), lab, fill=(232, 224, 255))
        d.line([(x, 0), (x, h)], fill=(60, 50, 86), width=1)
        x += im.width
    canvas.save(out_path)
    return out_path

async def capture_frames(pg, sel, kind, values, w=104, h=84):
    frames = []
    for v in values:
        ok = await pg.evaluate(SET_UNIT, [sel, kind, v])
        if not ok:
            return None
        await pg.wait_for_timeout(75)
        box = await pg.evaluate(CROP_BOX, [sel, w, h])
        if not box:
            return None
        frames.append(await pg.screenshot(clip=box))
    return frames

async def strip(pg, sel, kind, values, labels, name, title="", w=104, h=84):
    frames = await capture_frames(pg, sel, kind, values, w, h)
    if not frames:
        return None
    path = OUT + name
    compose_strip(frames, labels, path, title)
    return path

async def desktop(pw, report, errs):
    b = await pw.chromium.launch()
    pg = await b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
    await pg.goto(BASE + "index.html?r6=" + str(int(time.time())))
    await pg.wait_for_timeout(900)
    await pg.evaluate(INSTALL_WRAP)
    await pg.evaluate(SETUP)
    await pg.wait_for_timeout(400)
    report["env"] = await pg.evaluate("""() => ({
        vw: V.w, vh: V.h, scale: V.scale, res: V.res, field: LAYOUT.field,
        units: G.battle.units.length, phase: G.battle.phase, rigVersion: RIG.VERSION,
        enemyKeys: [...new Set(G.battle.units.filter(u => u.side === 'enemy').map(u => u.key))],
        teamStyles: SAVE.team.map(id => id + ':' + RIG.specOf(id, false).style)
    })""")

    # ── A) 실전투(라이브) 진행 + 풀샷 ──
    await pg.wait_for_function("() => G.battle && G.battle.introT <= 0 && G.battle.t > 0.8", timeout=15000)
    await pg.wait_for_timeout(350)
    await pg.screenshot(path=OUT + PREFIX + "battle.png")
    report["battle_state"] = await pg.evaluate("""() => ({
        t: +G.battle.t.toFixed(2), alive: G.battle.units.filter(u => !u.dead).length,
        moving: G.battle.units.filter(u => u.state === 'move').length,
        attacking: G.battle.units.filter(u => u.atkAnim > 0).length,
        rigCalls: globalThis.__rigLog
    })""")
    await pg.wait_for_timeout(900)
    report["battle_state_later"] = await pg.evaluate("""() => ({
        t: +G.battle.t.toFixed(2), alive: G.battle.units.filter(u => !u.dead).length,
        hpDropped: G.battle.units.filter(u => u.hp < u.maxHp - 1).length, over: G.battle.over,
        rigCalls: { hero: Object.keys(globalThis.__rigLog.hero).length, enemy: Object.keys(globalThis.__rigLog.enemy).length }
    })""")

    # ── B) 깨끗한 프레임 스트립(정지된 새 전투) ──
    S_ALLY = {"place": [0.5, 0.80]}
    S_ENEMY = {"place": [0.5, 0.80]}

    def ally(id): return dict(side="ally", id=id, **S_ALLY)
    def enemy(k): return dict(side="enemy", key=k, **S_ENEMY)

    await pg.evaluate(FRESH_FROZEN, [12, False, True])
    await pg.wait_for_timeout(180)
    report["walk_strip"] = await strip(pg, ally("wanderer"), "walk",
        [0, 1.5708, 3.1416, 4.7124], ["walk 0°", "walk 90°", "walk 180°", "walk 270°"],
        PREFIX + "walk.png", "RIG walk cycle — wanderer (front/back leg 180° out of phase, planted foot stays on ground)")
    report["walk_cat"] = await strip(pg, ally("catRogue"), "walk",
        [0, 1.5708, 3.1416, 4.7124], ["walk 0°", "walk 90°", "walk 180°", "walk 270°"],
        PREFIX + "walk-cat.png", "RIG walk cycle — catRogue (chibi build)")
    report["atk_strip"] = await strip(pg, ally("wanderer"), "atk",
        [0, 0.10, 0.22, 0.31, 0.42, 0.56], ["idle", "p0.10 raise", "p0.22 windup", "p0.31 swing", "p0.42 strike", "p0.56 follow"],
        PREFIX + "atk.png", "RIG attack — wanderer (windup → downswing → follow-through + blade trail)")
    report["atk_guardian"] = await strip(pg, ally("guardian"), "atk",
        [0, 0.22, 0.34, 0.42, 0.56], ["idle", "windup", "swing", "strike", "follow"],
        PREFIX + "atk-guardian.png", "RIG attack — guardian (shield forward + sword overhead chop)")
    report["atk_spear"] = await strip(pg, ally("dragonKnight"), "atk",
        [0, 0.22, 0.36, 0.44, 0.6], ["idle", "windup", "thrust", "strike", "follow"],
        PREFIX + "atk-spear.png", "RIG attack — dragonKnight (spear thrust)")
    report["atk_dual"] = await strip(pg, ally("catRogue"), "atk",
        [0, 0.16, 0.28, 0.38, 0.5], ["idle", "windup", "swing", "strike", "follow"],
        PREFIX + "atk-dual.png", "RIG attack — catRogue (dual daggers)")
    report["strum_strip"] = await strip(pg, ally("bard"), "atk",
        [0.0, 0.10, 0.22, 0.34, 0.46, 0.60], ["p0.0", "p0.10", "p0.22 strum low", "p0.34 strum high", "p0.46", "p0.60 strum high"],
        PREFIX + "bard-strum.png", "RIG attack — bard (holds lute, right arm/wrist strums the strings up & down)", 104, 88)
    # 궁수: 시위 당김 수치 라벨 포함
    bow_frames, bow_labels = [], []
    for p in [0.0, 0.18, 0.34, 0.5, 0.64, 0.70]:
        await pg.evaluate(SET_UNIT, [ally("moonElf"), "atk", p])
        await pg.wait_for_timeout(75)
        st = await pg.evaluate("""() => { const u = G.battle.units.filter(x => x.side === 'ally' && x.charId === 'moonElf' && !x.dead)[0]; const pp = RIG.heroPose('moonElf', Object.assign({t:u.t, seed:u.bob, dir:1}, battleAnimParams(u))); return { draw: +pp.ex.bowDraw.toFixed(2), snap: +pp.ex.bowSnap.toFixed(2) }; }""")
        bow_labels.append("p%.2f draw=%s snap=%s" % (p, st["draw"], st["snap"]))
        box = await pg.evaluate(CROP_BOX, [ally("moonElf"), 108, 86])
        bow_frames.append(await pg.screenshot(clip=box))
    report["bow_strip"] = compose_strip(bow_frames, bow_labels, OUT + PREFIX + "bow-draw.png", "RIG attack — moonElf (bow arm extended, string pulled to anchor then snapped release)")
    report["staff_strip"] = await strip(pg, ally("pyromancer"), "cast",
        [0.0, 0.2, 0.38, 0.48, 0.56, 0.72], ["cast 0.0", "cast 0.2", "cast 0.38 raise", "cast 0.48 thrust", "cast 0.56 burst", "cast 0.72"],
        PREFIX + "staff-cast.png", "RIG cast — pyromancer (staff raised overhead → thrust forward + magic glow)", 104, 90)

    # 적 리깅 스트립
    report["enemy_goblin"] = await strip(pg, enemy("goblin"), "atk",
        [0, 0.24, 0.36, 0.44, 0.58], ["idle", "windup", "swing", "strike", "follow"],
        PREFIX + "enemy-goblin.png", "RIG enemy — goblin club smash")
    report["enemy_skeleton"] = await strip(pg, enemy("skeleton"), "atk",
        [0, 0.24, 0.36, 0.44, 0.58], ["idle", "windup", "swing", "strike", "follow"],
        PREFIX + "enemy-skeleton.png", "RIG enemy — skeleton sword chop")
    report["enemy_wolf"] = await strip(pg, enemy("wolf"), "walk",
        [0, 1.5708, 3.1416, 4.7124], ["trot 0°", "90°", "180°", "270°"],
        PREFIX + "enemy-wolf.png", "RIG enemy — wolf quadruped trot cycle", 112, 86)
    report["enemy_wolf_atk"] = await strip(pg, enemy("wolf"), "atk",
        [0, 0.26, 0.4, 0.5, 0.64], ["idle", "crouch", "leap", "bite", "land"],
        PREFIX + "enemy-wolf-bite.png", "RIG enemy — wolf bite pounce", 124, 92)
    report["enemy_imp"] = await strip(pg, enemy("imp"), "atk",
        [0, 0.26, 0.38, 0.44, 0.6], ["idle", "windup", "throw", "fire", "recover"],
        PREFIX + "enemy-imp.png", "RIG enemy — imp fireball throw")

    # 박쥐/슬라임(스테이지 16 풀에 등장하는 박쥐 + 슬라임은 보스전 풀에는 없으므로 던전/스테이지 1에서)
    await pg.evaluate(FRESH_FROZEN, [16, False, True])
    await pg.wait_for_timeout(150)
    report["enemy_bat"] = await strip(pg, enemy("bat"), "walk",
        [0, 0.8, 1.6, 2.4], ["flap 0", "0.8", "1.6", "2.4"],
        PREFIX + "enemy-bat.png", "RIG enemy — bat wing flap cycle", 100, 82)
    await pg.evaluate(FRESH_FROZEN, [2, False, True])     # 스테이지 2: 슬라임·고블린
    await pg.wait_for_timeout(150)
    report["enemy_slime"] = await strip(pg, enemy("slime"), "atk",
        [0, 0.26, 0.34, 0.44, 0.6], ["idle", "squash", "hop", "stretch", "recover"],
        PREFIX + "enemy-slime.png", "RIG enemy — slime squash & stretch", 96, 78)

    # 보스 3종
    for stg, nm in [(15, "lavaLord"), (10, "skelCap"), (5, "kingSlime")]:
        await pg.evaluate(FRESH_FROZEN, [stg, False, True])
        await pg.wait_for_timeout(150)
        sel = dict(side="enemy", key=nm, place=[0.5, 0.82])
        w, h = (130, 112) if nm == "lavaLord" else ((120, 106) if nm == "skelCap" else (110, 96))
        report["boss_" + nm] = await strip(pg, sel, "atk",
            [0, 0.24, 0.38, 0.44, 0.58], ["idle", "windup", "swing", "strike", "follow"],
            PREFIX + "boss-" + nm + ".png", "RIG boss — " + nm, w, h)

    # ── C) 보스 실전투 풀샷 (용암 군주 스테이지 15) ──
    await pg.evaluate(RESUME)
    await pg.evaluate("""() => { G.stage = 15; SAVE.stage = 15; SAVE.prepTimer = false; SAVE.cells = {}; G.battle = null; G.hitstop = 0; startBattle('stage'); }""")
    await pg.wait_for_timeout(300)
    await pg.evaluate("() => { if (G.battle) { G.battle.introT = 0; } }")
    await pg.wait_for_timeout(1300)
    await pg.screenshot(path=OUT + PREFIX + "boss-live.png")
    report["boss_live_state"] = await pg.evaluate("() => ({ boss: (G.battle.units.find(u => u.isBoss) || {}).name, t: +G.battle.t.toFixed(2) })")

    # ── D) 준비(prep) 단계: 셀 격자 위 리깅 스탠딩 ──
    await pg.evaluate("""() => { G.stage = 12; SAVE.stage = 12; SAVE.prepTimer = true; SAVE.cells = {}; G.battle = null; G.hitstop = 0; startBattle('stage'); }""")
    await pg.wait_for_timeout(600)
    await pg.screenshot(path=OUT + PREFIX + "prep.png")
    report["prep_phase"] = await pg.evaluate("() => G.battle && G.battle.phase")

    # ── E) 스테이지 16 실전투(박쥐 포함) 풀샷 ──
    await pg.evaluate("""() => { G.stage = 16; SAVE.stage = 16; SAVE.prepTimer = false; SAVE.cells = {}; G.battle = null; startBattle('stage'); }""")
    await pg.wait_for_timeout(300)
    await pg.evaluate("() => { if (G.battle) G.battle.introT = 0; }")
    await pg.wait_for_timeout(1200)
    await pg.screenshot(path=OUT + PREFIX + "battle-stage16.png")
    report["stage16_keys"] = await pg.evaluate("() => [...new Set(G.battle.units.filter(u => u.side === 'enemy').map(u => u.key))]")

    # ── F) 도감(로스터)은 기존 정면 SD 일러스트 유지 확인용 캡처 ──
    try:
        await pg.evaluate("() => { G.battle.over = true; G.screen = 'battle'; G.rosterOpen = true; }")
        await pg.wait_for_timeout(250)
        await pg.screenshot(path=OUT + PREFIX + "roster.png")
        await pg.evaluate("() => { G.rosterOpen = false; }")
    except Exception as e:
        report["roster_shot_error"] = str(e)

    report["errors_desktop"] = errs[:10]
    await b.close()

async def mobile(pw, report, errs2):
    b = await pw.chromium.launch()
    ctxm = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = await ctxm.new_page()
    pg.on("console", lambda m: errs2.append("console:" + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs2.append("pageerror:" + str(e)))
    await pg.goto(BASE + "index.html?r6=" + str(int(time.time())))
    await pg.wait_for_timeout(900)
    await pg.evaluate(INSTALL_WRAP)
    await pg.evaluate(SETUP)
    await pg.wait_for_timeout(400)
    report["mobile_env"] = await pg.evaluate("() => ({ vw: V.w, vh: V.h, portrait: LAYOUT.portrait, field: LAYOUT.field })")
    await pg.wait_for_function("() => G.battle && G.battle.introT <= 0 && G.battle.t > 0.8", timeout=15000)
    await pg.wait_for_timeout(300)
    await pg.screenshot(path=OUT + PREFIX + "mobile-battle.png")
    report["mobile_state"] = await pg.evaluate("""() => ({ t: +G.battle.t.toFixed(2), alive: G.battle.units.filter(u => !u.dead).length,
        rigCalls: { hero: Object.keys(globalThis.__rigLog.hero).length, enemy: Object.keys(globalThis.__rigLog.enemy).length } })""")
    report["errors_mobile"] = errs2[:10]
    await b.close()

async def main():
    report = {}
    errs, errs2 = [], []
    async with async_playwright() as pw:
        if not MOBILE_ONLY:
            await desktop(pw, report, errs)
        await mobile(pw, report, errs2)
    report["errors_desktop"] = errs[:10]
    report["errors_mobile"] = errs2[:10]
    report["total_errors"] = len(errs) + len(errs2)
    print(json.dumps(report, ensure_ascii=False, indent=1))

asyncio.run(main())
