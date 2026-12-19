import sys, json
sys.path.insert(0, "/workspace/work/forge-loot-proto/tests")
from qjs_harness import run

# 30종 + 각성 + 몬스터/보스 전 프레임 렌더 회귀 (quickjs 캔버스 스텁에서 예외 0 확인)
ctx = run(viewport=(1280, 800))
out = ctx.eval(r"""
(function(){
  let calls = 0, fail = 0, errs = [];
  const ts = [0.01, 0.2, 0.35, 0.5, 0.8];
  const anims = ['idle', 'walk'];
  const atks = [null, 0.15, 0.5, 0.85];
  const faces = [1, -1];
  try {
    for (const def of CHARS) {
      for (const asc of [false, true]) {
        for (const anim of anims) for (const atk of atks) for (const cast of [false, true]) for (const fc of faces) {
          const t = ts[calls % ts.length];
          ART.drawFighter(ctx, def, { x: 120, y: 120, s: 1, facing: fc, t, anim, atk, cast, asc, flash: (calls % 7 === 0) ? 0.5 : 0, hurt: (calls % 5 === 0) ? 0.5 : 0, aura: asc ? (def.hidden && def.hidden.aura) || null : null, sil: (calls % 11 === 0) });
          calls++;
        }
      }
    }
    for (const key of ['slime', 'goblin', 'skeleton', 'imp', 'wolf', 'bat', 'kingSlime', 'skelCap', 'lavaLord', 'stoneGolemF']) {
      for (const anim of anims) for (const atk of atks) for (const cast of [false, true]) for (const fc of [1, -1]) {
        const t = ts[calls % ts.length];
        ART.drawEnemy(ctx, key, { x: 120, y: 120, s: 1, facing: fc, t, anim, atk, cast, flash: (calls % 3 === 0) ? 0.4 : 0 });
        calls++;
      }
    }
    // 투기장 상대 영웅(charId 키)도 정상 렌더
    for (const id of ['guardian', 'moonElf_asc', 'clockwork']) { ART.drawEnemy(ctx, id, { x: 100, y: 100, s: 1, facing: -1, t: 0.3, anim: 'walk' }); calls++; }
    // 아이콘 배율(정수/축소) 경로
    for (const s of [0.51, 0.6, 0.83, 0.88, 0.96, 1.0, 1.32, 2.35, 2.74]) { ART.drawFighter(ctx, CHARS[0], { x: 50, y: 50, s, facing: 1, t: 0.2, anim: 'idle' }); calls++; }
  } catch (e) { fail++; errs.push(String(e) + ' ' + (e && e.stack ? e.stack : '')); }
  return JSON.stringify({ calls, fail, errs, rafErrors: (typeof __errors !== 'undefined' ? __errors.length : -1), cacheFrames: (typeof CACHE === 'undefined') ? -1 : -1 });
})()
""")
print("ART REGRESSION:", out)
print("RAF ERRORS:", ctx.eval("JSON.stringify((typeof __errors !== 'undefined') ? __errors.slice(0,3) : [])"))
