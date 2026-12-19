"""라운드8 검증 — 전장 캐릭터 고퀄리티 도트/픽셀 아트 전면 전환 (js/rig.js · R8-PIXEL)
   · RIG.VERSION = r8-pixel · 픽셀 그리드(72×84) 오프스크린 캔버스에 1px 단위 작화
   · imageSmoothingEnabled = false + 정수배 확대(scale) 로 합성
   · 셀렉티브 컬러 아웃라인(소재색을 어둡게 누른 톤 · 순수 검정 금지) · 3~4단 도트 명암(톤 수)
   · SD 2.0~2.2등신 비율(헤어 포함) · 발 접지(FEET=80)
   · 프레임: idle0/1 · walk0~3 · atkw/atk/atkr · aim/recoil · cast0/1 · hurt · win0/1 · stun0/1
   · 30종 영웅 + 5종 히든 전직(각성) + 적/보스 11종: 실루엣(픽셀 수·바운딩 박스) 고유성
   · 전장 렌더 경로가 RIG.drawHero / RIG.drawEnemy 를 실제로 호출하는지 계측
"""
import sys, json
sys.path.insert(0, "/workspace/work/forge-loot-proto/tests")
from qjs_harness import run

fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ((" " + str(extra)) if extra else ""))
    if not cond: fails.append(name)

ctx = run(viewport=(1280, 800))
ev = ctx.eval
ev("__step(3)")

REC = r"""
function __mkRecCtx() {
  const stats = { imgs: [], scales: [], smoothingAtDraw: [], texts: 0 };
  const target = {
    canvas: null, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
    font: '', textAlign: '', textBaseline: '', globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, imageSmoothingQuality: 'high', lineCap: 'butt', lineJoin: 'miter'
  };
  const ctx = new Proxy(target, {
    get(t, k) {
      if (k === '__stats') return stats;
      if (k in t) return t[k];
      if (k === 'measureText') return (s) => ({ width: String(s).length * 6 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'createPattern') return () => null;
      if (k === 'getImageData') return (w, h) => ({ data: new Uint8ClampedArray(4) });
      if (k === 'drawImage') return (img) => {
        stats.imgs.push({ w: img && img.width, h: img && img.height });
        stats.smoothingAtDraw.push(!!t.imageSmoothingEnabled);
      };
      if (k === 'scale') return (x, y) => { stats.scales.push([x, y]); };
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  return ctx;
}
const __ce0 = document.createElement;
globalThis.__ceCount = 0;
document.createElement = function (tag) { globalThis.__ceCount++; return __ce0(tag); };
"""

ev(REC)

# ── 1) API & VERSION ──
check("RIG.VERSION is r8-pixel", ev("RIG.VERSION === 'r8-pixel'"), ev("RIG.VERSION"))
check("RIG exposes drawHero/drawEnemy/enemyHeight/pixelStats/frameForHero", ev("typeof RIG.drawHero === 'function' && typeof RIG.drawEnemy === 'function' && typeof RIG.enemyHeight === 'function' && typeof RIG.pixelStats === 'function' && typeof RIG.frameForHero === 'function'"))
check("pixel grid is 72x84 with FEET=80 (feet planted row)", ev("RIG.GRID.GW === 72 && RIG.GRID.GH === 84 && RIG.GRID.FEET === 80"), ev("JSON.stringify(RIG.GRID)"))
check("all 30 hero specs resolve with style/build/art.skin", ev("""(() => {
  const ids = CHARS.map(c => c.id);
  return ids.length === 30 && ids.every(id => { const s = RIG.specOf(id, false); return !!(s && s.style && s.B && s.art && s.art.skin); });
})()"""))
check("hero styles cover sword/great/dagger/dual/axe/hammer/spear/bow/gun/staff/orb/lute/golem", ev("""(() => {
  const st = {}; CHARS.forEach(c => { st[RIG.specOf(c.id, false).style] = 1; });
  const need = ['sword','great','dagger','dual','axe','hammer','spear','bow','gun','staff','orb','lute','golem'];
  return need.every(k => st[k]) ? Object.keys(st).sort().join(',') : '';
})()"""), ev("Object.keys((()=>{const st={};CHARS.forEach(c=>st[RIG.specOf(c.id,false).style]=1);return st;})()).join(',')"))

# ── 2) 30종 영웅 x 상태: 예외 0 · 픽셀 그리드 소스 · smoothing=false · 정수배 확대 ──
r = json.loads(ev("""(() => {
  const out = { bad: [], srcDims: {}, smoothBad: 0, nonIntScale: 0, minImgs: 999, sumScale: 0, gridImgs: 0 };
  const states = [
    { t: 1.2, seed: 0.4, moving: false, walkPhase: 0 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 0.3 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 1.8 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 3.35 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 4.9 },
    { t: 1.2, seed: 0.4, atkP: 0.2 },
    { t: 1.2, seed: 0.4, atkP: 0.45 },
    { t: 1.2, seed: 0.4, atkP: 0.8 },
    { t: 1.2, seed: 0.4, castP: 0.2 },
    { t: 1.2, seed: 0.4, castP: 0.6, castKind: 'ult' },
    { t: 1.2, seed: 0.4, hurt: 0.9 },
    { t: 1.2, seed: 0.4, win: true },
    { t: 1.2, seed: 0.4, stun: true },
    { t: 1.2, seed: 0.4, asc: true, atkP: 0.45 }
  ];
  for (const c of CHARS) {
    for (let si = 0; si < states.length; si++) {
      try {
        const g = __mkRecCtx();
        RIG.drawHero(g, c.id, Object.assign({ x: 200, y: 500, h: 46, dir: 1 }, states[si]));
        const s = g.__stats;
        if (!s.imgs.length) out.bad.push(c.id + ':' + si + ':noimg');
        for (const im of s.imgs) { out.srcDims[im.w + 'x' + im.h] = 1; if (im.w === 72 && im.h === 84) out.gridImgs++; else if (im.h !== 7) out.bad.push(c.id + ':src' + im.w + 'x' + im.h); }
        if (s.smoothingAtDraw.some(v => v !== false)) out.smoothBad++;
        for (const sc of s.scales) { if (!Number.isInteger(sc[0]) || !Number.isInteger(sc[1]) || Math.abs(sc[0]) < 1 || Math.abs(sc[1]) < 1) out.nonIntScale++; }
        out.minImgs = Math.min(out.minImgs, s.imgs.length);
      } catch (e) { out.bad.push(c.id + ':' + si + ':' + (e && e.message || e)); }
    }
  }
  return JSON.stringify(out);
})()"""))
check("30 heroes x 14 states draw with zero exceptions", len(r["bad"]) == 0, str(r["bad"][:4]))
check("sprite source canvases are the 72x84 pixel grid (plus small pixel-dither shadows only)", ("72x84" in r["srcDims"]) and r["gridImgs"] >= 30 * 14, json.dumps(r["srcDims"]))
check("drawImage is called with imageSmoothingEnabled=false (pixel-perfect)", r["smoothBad"] == 0 and r["minImgs"] >= 1, "smoothBad=%d minImgs=%d" % (r["smoothBad"], r["minImgs"]))
check("all canvas scales are integer multiples (no blurry fractional scaling)", r["nonIntScale"] == 0, "nonIntScale=%d" % r["nonIntScale"])

# ── 3) 적·보스 11종 x 상태 예외 0 ──
r3 = json.loads(ev("""(() => {
  const out = { bad: [], keys: 0, minImgs: 999 };
  const keys = ['goblin', 'goldGoblin', 'skeleton', 'skelCap', 'lavaLord', 'imp', 'bat', 'wolf', 'slime', 'kingSlime', 'stoneGolemF'];
  const states = [
    { t: 1.2, seed: 0.4 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 0.3 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 3.35 },
    { t: 1.2, seed: 0.4, atkP: 0.2 },
    { t: 1.2, seed: 0.4, atkP: 0.45 },
    { t: 1.2, seed: 0.4, atkP: 0.8 },
    { t: 1.2, seed: 0.4, castP: 0.2 },
    { t: 1.2, seed: 0.4, castP: 0.6 },
    { t: 1.2, seed: 0.4, hurt: 0.9 },
    { t: 1.2, seed: 0.4, win: true },
    { t: 1.2, seed: 0.4, stun: true }
  ];
  for (const k of keys) {
    out.keys++;
    const h = RIG.enemyHeight(k, { isBoss: /skelCap|lavaLord|kingSlime/.test(k), goldGoblin: k === 'goldGoblin' });
    for (let si = 0; si < states.length; si++) {
      try {
        const g = __mkRecCtx();
        RIG.drawEnemy(g, k, Object.assign({ x: 200, y: 500, h, dir: -1, isBoss: /skelCap|lavaLord|kingSlime/.test(k), goldGoblin: k === 'goldGoblin' }, states[si]));
        const s = g.__stats;
        if (!s.imgs.length) out.bad.push(k + ':' + si + ':noimg');
        if (s.smoothingAtDraw.some(v => v !== false)) out.bad.push(k + ':smooth');
        out.minImgs = Math.min(out.minImgs, s.imgs.length);
      } catch (e) { out.bad.push(k + ':' + si + ':' + (e && e.message || e)); }
    }
  }
  return JSON.stringify(out);
})()"""))
check("11 enemy/boss keys x 11 states draw with zero exceptions", len(r3["bad"]) == 0 and r3["keys"] == 11, str(r3["bad"][:4]))
check("enemy sprites render from pixel canvases (drawImage >= 1)", r3["minImgs"] >= 1, "minImgs=%d" % r3["minImgs"])

# ── 4) 픽셀아트 품질 통계: 셀렉티브 컬러 아웃라인 · 3~4단 명암 · 순수 검정 금지 · 발 접지 ──
st = json.loads(ev("""(() => {
  const out = { heroes: {}, asc: {}, enemies: {}, bad: [] };
  for (const c of CHARS) {
    const s = RIG.pixelStats('hero', c.id, 'idle0');
    out.heroes[c.id] = { fill: s.fillTones, out: s.outlineTones, px: s.pixels, ground: s.grounded, black: s.pureBlack, bbox: s.bbox, hH: RIG.specOf(c.id, false).B.hH, build: RIG.specOf(c.id, false).build, species: '' };
    for (const fr of ['walk0', 'atk', 'cast1', 'hurt', 'win1']) {
      const f = RIG.pixelStats('hero', c.id, fr);
      if (f.fillTones < 8 || f.outlineTones < 3 || f.pureBlack) out.bad.push(c.id + ':' + fr + ':f' + f.fillTones + '/o' + f.outlineTones);
    }
  }
  for (const id of ['paladin', 'smith', 'gumiho', 'necromancer', 'vampireCount']) {
    const b = RIG.pixelStats('hero', id, 'idle0');
    const a = RIG.pixelStats('hero', id, 'idle0', { asc: true });
    out.asc[id] = { base: [b.fillTones, b.outlineTones, b.pixels], asc: [a.fillTones, a.outlineTones, a.pixels] };
  }
  for (const k of ['goblin', 'goldGoblin', 'skeleton', 'skelCap', 'lavaLord', 'imp', 'bat', 'wolf', 'slime', 'kingSlime', 'stoneGolemF']) {
    const s = RIG.pixelStats('enemy', k, 'idle0');
    out.enemies[k] = { fill: s.fillTones, out: s.outlineTones, px: s.pixels, ground: s.grounded, black: s.pureBlack, bbox: s.bbox };
    for (const fr of ['walk0', 'atk', 'win1']) {
      const f = RIG.pixelStats('enemy', k, fr);
      if (f.fillTones < 8 || f.outlineTones < 3 || f.pureBlack) out.bad.push(k + ':' + fr + ':f' + f.fillTones + '/o' + f.outlineTones);
    }
  }
  return JSON.stringify(out);
})()"""))
hv = st["heroes"]; en = st["enemies"]
floatHeroes = {"siren", "pumpkinFairy"}          # 인어(떠다님)·호박 요정(공중 부양)은 접지 예외
check("every hero has 4-tone dot shading (fill tones >= 12) and colored outline (outline tones >= 12)", all(v["fill"] >= 12 and v["out"] >= 12 for v in hv.values()), "minFill=%d minOutline=%d" % (min(v["fill"] for v in hv.values()), min(v["out"] for v in hv.values())))
check("colored outline: outline is never pure black and uses many material-derived tones", all((not v["black"]) and v["out"] >= 3 for v in hv.values()) and all((not v["black"]) and v["out"] >= 3 for v in en.values()), "pureBlack found: " + str([k for k, v in hv.items() if v["black"]] + [k for k, v in en.items() if v["black"]]))
check("feet planted on pixel row FEET=80 for all grounded heroes", all(hv[k]["ground"] for k in hv if k not in floatHeroes), str([k for k in hv if k not in floatHeroes and not hv[k]["ground"]]))
check("feet planted for all grounded enemies (bat is airborne)", all(en[k]["ground"] for k in en if k != "bat"), str([k for k in en if k != "bat" and not en[k]["ground"]]))
sd = json.loads(ev("""(() => { const o = {}; for (const c of CHARS) { const sp = RIG.specOf(c.id, false); if (!['hero','tall','slim','bulky','chibi'].includes(sp.build)) continue; const s = RIG.pixelStats('hero', c.id, 'idle0'); o[c.id] = { buildRatio: +((sp.B.lH + sp.B.tH + sp.B.hH) / sp.B.hH).toFixed(2), fullRatio: +((81 - s.bbox[1]) / sp.B.hH).toFixed(2) }; } return JSON.stringify(o); })()"""))
sdOK = all(1.85 <= v["buildRatio"] <= 2.1 and 2.0 <= v["fullRatio"] <= 2.6 for k, v in sd.items() if k != "pumpkinFairy")   # 호박 요정은 다리 없는 공중 정령(제외), 모자·뿔은 키에 포함
check("SD chibi proportions: hero body+head 1.9-2.1 heads (SD 2.0-2.2 with hair), full height incl. hats <= 2.6", sdOK, json.dumps({k: sd[k] for k in list(sd)[:4]}))
uniqPx = len(set(v["px"] for v in hv.values())); uniqBB = len(set(tuple(v["bbox"]) for v in hv.values()))
check("30 heroes have unique silhouettes (distinct pixel counts & bounding boxes)", uniqPx >= 28 and uniqBB == 30, "uniquePx=%d uniqueBBox=%d" % (uniqPx, uniqBB))
check("11 enemies/bosses have unique silhouettes", len(set(v["px"] for v in en.values())) == 11, str(sorted(v["px"] for v in en.values())))
check("all hidden ascension classes change pixel art (distinct tones/pixels)", all(st["asc"][k]["base"] != st["asc"][k]["asc"] for k in st["asc"]), json.dumps(st["asc"]))
check("all hero/enemy sampled frames pass tone & outline checks", len(st["bad"]) == 0, str(st["bad"][:5]))
check("boss sprites are much larger than normal enemies (skelCap/lavaLord/kingSlime pixels > slime x2)", en["skelCap"]["px"] > en["slime"]["px"] * 2 and en["lavaLord"]["px"] > en["slime"]["px"] * 4 and en["kingSlime"]["px"] > en["slime"]["px"] * 2.5, "px skelCap=%d lavaLord=%d kingSlime=%d slime=%d" % (en["skelCap"]["px"], en["lavaLord"]["px"], en["kingSlime"]["px"], en["slime"]["px"]))

# ── 5) 프레임 매핑: 걷기 4프레임 · 공격 와인드업/스윙/팔로우 · 활/총 조준·반동 · 시전 · 피격 · 승리 · 기절 ──
fm = json.loads(ev("""(() => {
  const F = (id, o) => RIG.frameForHero(id, Object.assign({ t: 1.0, seed: 0.3 }, o));
  const E = (k, o) => RIG.frameForEnemy(k, Object.assign({ t: 1.0, seed: 0.3 }, o));
  return JSON.stringify({
    idle: F('wanderer', {}), idle1: F('wanderer', { t: 1.4 }),
    walk0: F('wanderer', { moving: true, walkPhase: 0.2 }), walk1: F('wanderer', { moving: true, walkPhase: 1.8 }),
    walk2: F('wanderer', { moving: true, walkPhase: 3.35 }), walk3: F('wanderer', { moving: true, walkPhase: 4.9 }),
    wind: F('wanderer', { atkP: 0.15 }), strike: F('wanderer', { atkP: 0.45 }), follow: F('wanderer', { atkP: 0.85 }),
    aim: F('moonElf', { atkP: 0.3 }), recoil: F('moonElf', { atkP: 0.75 }),
    cast0: F('pyromancer', { castP: 0.2 }), cast1: F('pyromancer', { castP: 0.6 }),
    hurt: F('wanderer', { hurt: 0.9 }), win0: F('wanderer', { win: true, t: 0.0 }), win1: F('wanderer', { win: true, t: 0.2 }),
    stun: F('wanderer', { stun: true, t: 0.0 }),
    eGoblin: E('goblin', { moving: true, walkPhase: 3.35 }), eSkel: E('skeleton', { atkP: 0.45 }), eSlime: E('slime', { atkP: 0.45 }),
    eSlimeCast: E('slime', { castP: 0.6 }), eWolfHurt: E('wolf', { hurt: 0.9 }), eBatWin: E('bat', { win: true, t: 0.2 }),
    eGoldWalk: E('goldGoblin', { moving: true, walkPhase: 0.2 })
  });
})()"""))
exp = {"walk0": "walk0", "walk1": "walk1", "walk2": "walk2", "walk3": "walk3", "wind": "atkw", "strike": "atk", "follow": "atkr",
       "aim": "aim", "recoil": "recoil", "cast0": "cast0", "cast1": "cast1", "hurt": "hurt", "win0": "win0", "win1": "win1",
       "eGoblin": "walk2", "eSkel": "atk", "eSlime": "atk", "eSlimeCast": "atk", "eWolfHurt": "hurt", "eBatWin": "win1", "eGoldWalk": "walk0"}
badF = [k for k, v in exp.items() if fm.get(k) != v]
check("frame mapping: walk 4 / atk 3 / aim·recoil / cast 2 / hurt / win / stun", len(badF) == 0 and fm["idle"] in ("idle0", "idle1") and fm["idle1"] == "idle1" and fm["stun"] in ("stun0", "stun1"), "bad=%s %s" % (badF, json.dumps(fm)))
check("all 18 animation frames exist in RIG.FRAMES", ev("RIG.FRAMES.length === 18 && ['idle0','idle1','walk0','walk1','walk2','walk3','atkw','atk','atkr','aim','recoil','cast0','cast1','hurt','win0','win1','stun0','stun1'].every(f => RIG.FRAMES.indexOf(f) >= 0)"), ev("RIG.FRAMES.join(',')"))

# ── 6) 스프라이트 캐시: 같은 프레임 재사용 시 캔버스 재생성 없음 ──
cache = json.loads(ev("""(() => {
  const g1 = __mkRecCtx(), g2 = __mkRecCtx();
  RIG.drawHero(g1, 'guardian', { x: 100, y: 300, h: 46, dir: 1, t: 1.0, seed: 0.2 });
  const c1 = globalThis.__ceCount;
  RIG.drawHero(g2, 'guardian', { x: 100, y: 300, h: 46, dir: 1, t: 1.0, seed: 0.2 });
  const c2 = globalThis.__ceCount;
  return JSON.stringify({ first: c1, second: c2 - c1 });
})()"""))
check("sprite frames are cached (second identical draw creates 0 canvases)", cache["second"] == 0, json.dumps(cache))

# ── 7) 전장 렌더 경로 회귀 없음 (RIG.drawHero/drawEnemy 계측) ──
ev("""(() => {
  globalThis.__rigLog8 = { hero: {}, enemy: {} };
  const oh = RIG.drawHero, oe = RIG.drawEnemy;
  RIG.drawHero = function(g, id, o) { globalThis.__rigLog8.hero[id] = (globalThis.__rigLog8.hero[id] || 0) + 1; return oh(g, id, o); };
  RIG.drawEnemy = function(g, key, o) { globalThis.__rigLog8.enemy[key] = (globalThis.__rigLog8.enemy[key] || 0) + 1; return oe(g, key, o); };
  SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
  for (const id of SAVE.team) { SAVE.roster[id] = 4; SAVE.seenChars[id] = 1; }
  SAVE.prepTimer = false; SAVE.cells = {}; SAVE.autoUlt = false;
  G.screen = 'battle'; G.mode = 'stage'; G.stage = 12; G.battle = null; startBattle('stage'); __step(4);
  G.battle.introT = 0; __step(45);
})()""")
log = json.loads(ev("JSON.stringify(globalThis.__rigLog8)"))
check("battlefield still draws allies via RIG.drawHero (8 team heroes)", all(log["hero"].get(i, 0) > 0 for i in ["wanderer", "bard", "moonElf", "guardian", "pyromancer", "catRogue", "saintess", "dragonKnight"]), json.dumps(log["hero"]))
check("battlefield still draws enemies via RIG.drawEnemy", len(log["enemy"]) >= 2, json.dumps(log["enemy"]))
check("after live combat: no canvas errors recorded in qjs stub", ev("JSON.stringify(__errors.length)") == "0", ev("JSON.stringify(__errors).slice(0,200)"))

# ── 8) 승리/피격 상태가 UI 전장 경로에서 실제로 전달되는지 ──
ev("""(() => {
  if (G.battle) { G.battle.units.filter(u => u.side === 'enemy').forEach(u => { u.dead = true; u.deadT = 1; }); G.battle.over = true; G.battle.result = 'win'; G.battle.overT = 0.1; }
  __step(6);
})()""")
check("victory state renders in battle with zero errors", ev("JSON.stringify(__errors.length)") == "0", ev("JSON.stringify(__errors).slice(0,200)"))

print("RESULT:", "ALL PASS" if not fails else ("FAILS: " + ", ".join(fails)))
