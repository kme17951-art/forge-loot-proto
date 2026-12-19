"""라운드7 검증 — 리깅 캐릭터 고디테일 비주얼 업그레이드 (js/rig.js · R7-HD)
   · 30종 영웅 × (idle/walk/atk/cast/asc) + 적·보스 전원을 기록용 Proxy 캔버스로 그려
     예외 0 · 그리기 연산/그라데이션/클립 밀도가 고디테일 기준을 넘는지 검사
   · RIG.VERSION = r7-rig-hd
   · 기존 SD 비율·포즈·동작(qjs_r6)은 별도 테스트가 그대로 담당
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
  const stats = { ops: 0, fills: 0, strokes: 0, grads: 0, clips: 0, arcs: 0, ellipses: 0, gradStyles: 0 };
  const grad = { addColorStop() {} };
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
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return (...a) => { stats.grads++; stats.ops++; return grad; };
      if (k === 'createPattern') return () => null;
      if (k === 'getImageData') return (w, h) => ({ data: new Uint8ClampedArray(4) });
      return (...a) => {
        stats.ops++;
        if (k === 'fill') stats.fills++;
        if (k === 'stroke') stats.strokes++;
        if (k === 'clip') stats.clips++;
        if (k === 'ellipse') stats.ellipses++;
        if (k === 'arc') stats.arcs++;
      };
    },
    set(t, k, v) { t[k] = v; if (k === 'fillStyle' && v && typeof v === 'object') stats.gradStyles++; return true; }
  });
  return ctx;
}
"""

ev(REC)

check("RIG.VERSION is r7-rig-hd", ev("RIG.VERSION === 'r7-rig-hd'"), ev("RIG.VERSION"))

# ── 1) 30종 영웅: 모든 상태에서 예외 0 + 고디테일 연산 밀도 ──
r = json.loads(ev("""(() => {
  const out = { bad: [], min: 1e9, max: 0, sumOps: 0, n: 0, minGrads: 1e9, minClips: 1e9, minFills: 1e9 };
  const states = [
    { t: 1.2, seed: 0.4, moving: false, walkPhase: 0 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 1.2 },
    { t: 1.2, seed: 0.4, atkP: 0.22 },
    { t: 1.2, seed: 0.4, atkP: 0.42 },
    { t: 1.2, seed: 0.4, castP: 0.56 },
    { t: 1.2, seed: 0.4, asc: true, atkP: 0.42 }
  ];
  for (const c of CHARS) {
    for (let si = 0; si < states.length; si++) {
      try {
        const g = __mkRecCtx();
        RIG.drawHero(g, c.id, Object.assign({ x: 200, y: 500, h: 240, dir: 1 }, states[si]));
        const s = g.__stats;
        if (si === 0) {
          out.min = Math.min(out.min, s.ops); out.max = Math.max(out.max, s.ops); out.sumOps += s.ops; out.n++;
          out.minGrads = Math.min(out.minGrads, s.grads); out.minClips = Math.min(out.minClips, s.clips); out.minFills = Math.min(out.minFills, s.fills);
        }
        if (s.ops < 400) out.bad.push(c.id + ':' + si + ':ops' + s.ops);
      } catch (e) { out.bad.push(c.id + ':' + si + ':' + (e && e.message || e)); }
    }
  }
  out.avg = Math.round(out.sumOps / Math.max(1, out.n));
  return JSON.stringify(out);
})()"""))
check("30 heroes x 6 states draw with zero exceptions", len(r["bad"]) == 0, str(r["bad"][:4]))
check("every hero idle issues high-detail drawing work (ops >= 400)", r["min"] >= 400, "min=%d avg=%d max=%d" % (r["min"], r["avg"], r["max"]))
check("every hero uses gradients (>= 8) and fills (>= 40)", r["minGrads"] >= 8 and r["minFills"] >= 40, "minGrads=%d minFills=%d" % (r["minGrads"], r["minFills"]))

# ── 2) 얼굴·눈: 눈 홍채 클립(고디테일 SD 눈)이 동작 ──
r2 = json.loads(ev("""(() => {
  const out = { minClips: 1e9, bad: [] };
  for (const c of CHARS) {
    const sp = RIG.specOf(c.id, false);
    const a = sp.art || {};
    if (a.pumpkin || sp.body === 'rock' || sp.body === 'robot' || sp.body === 'dragon') continue;   // 특수 머리 제외
    const g = __mkRecCtx();
    RIG.drawHero(g, c.id, { x: 200, y: 500, h: 240, dir: 1, t: 1.1, seed: 0.3 });
    const s = g.__stats;
    out.minClips = Math.min(out.minClips, s.clips);
    if (s.clips < 2) out.bad.push(c.id + ':' + s.clips);
  }
  return JSON.stringify(out);
})()"""))
check("standard-head heroes draw layered eyes with iris clipping (>= 2 clips each)", len(r2["bad"]) == 0, "minClips=%d bad=%s" % (r2["minClips"], str(r2["bad"][:4])))

# ── 3) 적·보스 전원 고디테일 렌더 ──
r3 = json.loads(ev("""(() => {
  const out = { bad: [], min: 1e9, list: {} };
  const keys = ['goblin', 'goldGoblin', 'skeleton', 'skelCap', 'lavaLord', 'imp', 'bat', 'wolf', 'slime', 'kingSlime'];
  const states = [
    { t: 1.2, seed: 0.4, moving: false, walkPhase: 0 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 1.2 },
    { t: 1.2, seed: 0.4, atkP: 0.24 },
    { t: 1.2, seed: 0.4, atkP: 0.44 },
    { t: 1.2, seed: 0.4, castP: 0.5 }
  ];
  for (const k of keys) {
    for (let si = 0; si < states.length; si++) {
      try {
        const g = __mkRecCtx();
        RIG.drawEnemy(g, k, Object.assign({ x: 200, y: 500, h: 240, dir: -1, isBoss: /skelCap|lavaLord|kingSlime/.test(k), goldGoblin: k === 'goldGoblin' }, states[si]));
        const s = g.__stats;
        if (si === 0) { out.min = Math.min(out.min, s.ops); out.list[k] = s.ops; }
        if (s.ops < 55) out.bad.push(k + ':' + si + ':ops' + s.ops);
      } catch (e) { out.bad.push(k + ':' + si + ':' + (e && e.message || e)); }
    }
  }
  return JSON.stringify(out);
})()"""))
check("all enemies/bosses x 5 states draw with zero exceptions", len(r3["bad"]) == 0, str(r3["bad"][:4]))
check("enemies/bosses issue detailed drawing work (all >= 55 ops, 2족 적/보스 >= 320)", r3["min"] >= 55 and r3["list"]["goblin"] >= 350 and r3["list"]["skeleton"] >= 350 and r3["list"]["skelCap"] >= 450 and r3["list"]["lavaLord"] >= 500 and r3["list"]["imp"] >= 300 and r3["list"]["wolf"] >= 350, "min=%d list=%s" % (r3["min"], json.dumps(r3["list"])))

# ── 4) 전장 렌더 경로 회귀 없음 (RIG.drawHero/drawEnemy 계측) ──
ev("""(() => {
  globalThis.__rigLog7 = { hero: {}, enemy: {} };
  const oh = RIG.drawHero, oe = RIG.drawEnemy;
  RIG.drawHero = function(g, id, o) { globalThis.__rigLog7.hero[id] = (globalThis.__rigLog7.hero[id] || 0) + 1; return oh(g, id, o); };
  RIG.drawEnemy = function(g, key, o) { globalThis.__rigLog7.enemy[key] = (globalThis.__rigLog7.enemy[key] || 0) + 1; return oe(g, key, o); };
  SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
  for (const id of SAVE.team) { SAVE.roster[id] = 4; SAVE.seenChars[id] = 1; }
  SAVE.prepTimer = false; SAVE.cells = {}; SAVE.autoUlt = false;
  G.screen = 'battle'; G.mode = 'stage'; G.stage = 12; G.battle = null; startBattle('stage'); __step(4);
  G.battle.introT = 0; __step(45);
})()""")
log = json.loads(ev("JSON.stringify(globalThis.__rigLog7)"))
check("battlefield still draws allies via RIG.drawHero (8 team heroes)", all(log["hero"].get(i, 0) > 0 for i in ["wanderer", "bard", "moonElf", "guardian", "pyromancer", "catRogue", "saintess", "dragonKnight"]), json.dumps(log["hero"]))
check("battlefield still draws enemies via RIG.drawEnemy", len(log["enemy"]) >= 2, json.dumps(log["enemy"]))
check("after live combat: no canvas errors recorded in qjs stub", ev("JSON.stringify(__errors.length)") == "0", ev("JSON.stringify(__errors).slice(0,200)"))

print("RESULT:", "ALL PASS" if not fails else ("FAILS: " + ", ".join(fails)))
