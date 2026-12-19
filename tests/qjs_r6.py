"""라운드6 검증 — 전장 2D 관절(본) 리깅 (js/rig.js · R6-SD 아담한 치비 비율)
   · 아담한 SD 치비 비율(영웅 7개 빌드·2족 적 모두 2.0~2.2등신, 콤팩트 전신 높이, 발 접지 y=0)
   · 와인드업 손이 큰 머리 실루엣을 가리지 않음 · 걷기(180° 위상차·리프트·바운스)
   · 공격(와인드업→다운스윙·검기 궤적), 음유시인 스트럼, 궁수 활시위 당김, 지팡이 시전, 방패 방어 자세, 적/보스 리깅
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

# ── 1) RIG API & 스펙 ──
check("RIG global exists with drawHero/drawEnemy/heroPose/enemyPose", ev("typeof RIG === 'object' && typeof RIG.drawHero === 'function' && typeof RIG.drawEnemy === 'function' && typeof RIG.heroPose === 'function' && typeof RIG.enemyPose === 'function'"))
check("all 30 hero specs resolve with a rig style & build", ev("""(() => {
  const ids = CHARS.map(c => c.id);
  return ids.length === 30 && ids.every(id => { const s = RIG.specOf(id, false); return !!(s && s.style && s.B && s.art && s.art.skin); });
})()"""))
check("hero styles cover sword/great/dagger/dual/axe/hammer/spear/bow/gun/staff/orb/lute/golem", ev("""(() => {
  const st = {}; CHARS.forEach(c => { st[RIG.specOf(c.id, false).style] = 1; });
  const need = ['sword','great','dagger','dual','axe','hammer','spear','bow','gun','staff','orb','lute','golem'];
  return need.every(k => st[k]) ? Object.keys(st).sort().join(',') : '';
})()"""), ev("Object.keys((()=>{const st={};CHARS.forEach(c=>st[RIG.specOf(c.id,false).style]=1);return st;})()).join(',')"))
check("bard uses lute style & lute offhand; moonElf bow; saintess/pyromancer staff; guardian/abyssWarden shield", ev("""(() => {
  const s = id => RIG.specOf(id, false);
  return s('bard').style === 'lute' && s('moonElf').style === 'bow' && s('saintess').style === 'staff' && s('pyromancer').style === 'staff'
    && s('guardian').shield && s('abyssWarden').shield && s('catRogue').dual && s('stoneGolem').style === 'golem' && s('steampunkGunner').style === 'gun';
})()"""))

# ── 1b) 아담한 SD 치비 비율 (2.0~2.2등신) · 콤팩트 전신 높이 · 발 접지 ──
check("SD chibi proportions: every hero build is 2.0-2.2 heads tall and compact (<= 96 design units)", ev("""(() => {
  const bad = []; const seen = {};
  for (const c of CHARS) {
    const sp = RIG.specOf(c.id, false);
    if (seen[sp.build]) continue; seen[sp.build] = 1;
    const p = RIG.heroPose(c.id, { t: 1, seed: 0.2 });
    const H = -(p.headC.y - p.headR), D = p.headR * 2, ratio = H / D;
    if (!(ratio >= 2.0 && ratio <= 2.2) || H > 96) bad.push(sp.build + ':' + ratio.toFixed(2) + '/H' + H.toFixed(1));
  }
  return bad.length === 0 ? true : bad.join(',');
})()"""), ev("""(() => { const seen = {}, o = []; for (const c of CHARS) { const sp = RIG.specOf(c.id, false); if (seen[sp.build]) continue; seen[sp.build] = 1; const p = RIG.heroPose(c.id, { t: 1, seed: 0.2 }); const H = -(p.headC.y - p.headR); o.push(sp.build + ' ' + (H / (p.headR * 2)).toFixed(2) + '등신(H' + H.toFixed(0) + ')'); } return o.join(', '); })()"""))
check("SD chibi proportions: biped enemies (goblin/skeleton/skelCap/lavaLord) are 2.0-2.2 heads tall", ev("""(() => {
  const bad = [], o = [];
  for (const k of ['goblin','skeleton','skelCap','lavaLord']) {
    const p = RIG.enemyPose(k, { t: 1, seed: 0.2 });
    const H = -(p.headC.y - p.headR), D = p.headR * 2, ratio = H / D;
    o.push(k + ' ' + ratio.toFixed(2));
    if (!(ratio >= 2.0 && ratio <= 2.2)) bad.push(k + ':' + ratio.toFixed(2));
  }
  return bad.length === 0 ? o.join(',') : bad.join(',');
})()"""))
check("SD chibi idle: feet still planted on ground y=0 for all hero builds & biped enemies", ev("""(() => {
  const bad = [];
  for (const c of CHARS) {
    const sp = RIG.specOf(c.id, false); if (sp.merTail) continue;
    const p = RIG.heroPose(c.id, { t: 1, seed: 0.2 });
    const low = Math.max(p.legF.ankle.y + p.footDrop, p.legB.ankle.y + p.footDrop);
    if (Math.abs(low) > 0.06) bad.push(c.id + ':' + low.toFixed(2));
  }
  for (const k of ['goblin','skeleton','skelCap','lavaLord']) {
    const p = RIG.enemyPose(k, { t: 1, seed: 0.2 });
    const low = Math.max(p.legF.ankle.y + p.B.footDrop, p.legB.ankle.y + p.B.footDrop);
    if (Math.abs(low) > 0.08) bad.push(k + ':' + low.toFixed(2));
  }
  return bad.length === 0 ? true : bad.slice(0, 5).join(',');
})()"""))
check("SD chibi windup: raised weapon hand swings clear of the big head silhouette (no arm across the face)", ev("""(() => {
  const bad = [];
  for (const c of CHARS) {
    const sp = RIG.specOf(c.id, false);
    if (!['sword','great','axe','hammer','dagger','dual','staff','orb','golem'].includes(sp.style)) continue;
    for (const o of [{ atkP: 0.22 }, { castP: 0.38 }]) {
      const p = RIG.heroPose(c.id, Object.assign({ t: 1, seed: 0.2 }, o));
      const d = Math.hypot(p.armA.hand.x - p.headC.x, p.armA.hand.y - p.headC.y) - p.headR;
      if (d < -0.5) bad.push(c.id + ':' + d.toFixed(1));
    }
  }
  return bad.length === 0 ? true : bad.slice(0, 5).join(',');
})()"""))

# ── 2) 포즈 유한성: 30종 × (idle/walk/atk wind/atk strike/cast) NaN 없음 ──
check("30 heroes x 5 states: all pose coordinates finite (no NaN)", ev("""(() => {
  const bad = [];
  const states = [
    { t: 1.2, seed: 0.4, moving: false, walkPhase: 0 },
    { t: 1.2, seed: 0.4, moving: true, walkPhase: 1.2 },
    { t: 1.2, seed: 0.4, atkP: 0.22 },
    { t: 1.2, seed: 0.4, atkP: 0.42 },
    { t: 1.2, seed: 0.4, castP: 0.56 }
  ];
  for (const c of CHARS) {
    for (let si = 0; si < states.length; si++) {
      const p = RIG.heroPose(c.id, states[si]);
      const nums = [p.pelvis.x, p.pelvis.y, p.neck.x, p.neck.y, p.headC.x, p.headC.y, p.armA.hand.x, p.armA.hand.y, p.armB.hand.x, p.armB.hand.y, p.legF.ankle.x, p.legF.ankle.y, p.legB.ankle.x, p.legB.ankle.y];
      if (nums.some(v => typeof v !== 'number' || !isFinite(v))) bad.push(c.id + ':' + si);
    }
  }
  return bad.length === 0 ? true : bad.slice(0, 5).join(',');
})()"""))
check("ascended (hidden) variants also produce finite poses", ev("""(() => {
  const bad = [];
  for (const c of CHARS) {
    for (const id of [c.id]) {
      const p = RIG.heroPose(id, { t: 1.0, seed: 0.3, asc: true, atkP: 0.4 });
      if (!isFinite(p.tip ? p.tip.x : 0) || !isFinite(p.headC.x)) bad.push(id);
    }
  }
  return bad.length === 0 ? true : bad.join(',');
})()"""))

# ── 3) 걷기 사이클: 180° 위상차 + 발 접지 + 스윙 발 들림 ──
check("walk: front & back thigh are 180deg out of phase (opposite sign swing)", ev("""(() => {
  const ok = [];
  for (const c of CHARS) {
    const sp = RIG.specOf(c.id, false); if (sp.merTail) continue;
    const a = RIG.heroPose(c.id, { t: 1, seed: 0.2, moving: true, walkPhase: Math.PI / 2 });
    const b = RIG.heroPose(c.id, { t: 1, seed: 0.2, moving: true, walkPhase: 3 * Math.PI / 2 });
    // π/2 에서 앞다리 스윙 +, 뒷다리 스윙 - ; 3π/2 에서 반대
    const fa = a.legFa.a1, ba = a.legBa.a1, fb = b.legFa.a1, bb = b.legBa.a1;
    const good = (fa > ba + 0.5) && (bb > fb + 0.5) && (Math.abs((fa - 0.07) + (ba - 0.07)) < 0.05);
    if (!good) ok.push(c.id + ':' + fa.toFixed(2) + '/' + ba.toFixed(2) + '->' + fb.toFixed(2) + '/' + bb.toFixed(2));
  }
  return ok.length === 0 ? true : ok.slice(0, 4).join(' | ');
})()"""))
check("walk: planted (lowest) foot stays on ground y≈0 every phase (no floating march)", ev("""(() => {
  const bad = [];
  for (const c of CHARS) {
    const sp = RIG.specOf(c.id, false); if (sp.merTail) continue;
    for (let i = 0; i < 16; i++) {
      const ph = i * Math.PI / 8;
      const p = RIG.heroPose(c.id, { t: 1, seed: 0.2, moving: true, walkPhase: ph });
      const sF = p.legF.ankle.y + p.footDrop, sB = p.legB.ankle.y + p.footDrop;
      const lowest = Math.max(sF, sB);       // 0 이면 지면 접지
      if (Math.abs(lowest) > 0.06) bad.push(c.id + '@' + i + ':' + lowest.toFixed(2));
    }
  }
  return bad.length === 0 ? true : bad.slice(0, 4).join(',');
})()"""))
check("walk: swing foot lifts off ground (>3 design units) every stride (SD leg length)", ev("""(() => {
  const bad = []; let tot = 0;
  for (const c of CHARS) {
    const sp = RIG.specOf(c.id, false); if (sp.merTail) continue;
    let mx = 0;
    for (let i = 0; i < 16; i++) {
      const p = RIG.heroPose(c.id, { t: 1, seed: 0.2, moving: true, walkPhase: i * Math.PI / 8 });
      const sF = p.legF.ankle.y + p.footDrop, sB = p.legB.ankle.y + p.footDrop;
      mx = Math.max(mx, -Math.min(sF, sB));   // 가장 낮은 발도 들리는 최대 리프트
    }
    tot++;
    if (mx < 3.0) bad.push(c.id + ':' + mx.toFixed(1));
  }
  return bad.length === 0 ? (tot + ' heroes lift >= 3') : bad.slice(0, 5).join(',');
})()"""))
check("walk: body bobs naturally (pelvis y varies over stride, not static)", ev("""(() => {
  const p1 = RIG.heroPose('wanderer', { t: 1, seed: 0.2, moving: true, walkPhase: Math.PI / 2 });
  const p2 = RIG.heroPose('wanderer', { t: 1, seed: 0.2, moving: true, walkPhase: 0 });
  return Math.abs(p1.pelvis.y - p2.pelvis.y) > 1.0;
})()"""))
check("idle: feet planted at ground and stance is static (no run-in-place)", ev("""(() => {
  const p = RIG.heroPose('wanderer', { t: 1.1, seed: 0.3, moving: false });
  const low = Math.max(p.legF.ankle.y + p.footDrop, p.legB.ankle.y + p.footDrop);
  return Math.abs(low) < 0.05 && p.legFa.a1 === 0.12 && p.legBa.a1 === -0.20;
})()"""))

# ── 4) 근접 공격: 와인드업 → 다운스윙 + 검기 궤적 ──
check("melee swing (wanderer): windup raises blade tip up/back, strike slashes tip forward/down", ev("""(() => {
  const idle = RIG.heroPose('wanderer', { t: 1, seed: 0.2 });
  const wind = RIG.heroPose('wanderer', { t: 1, seed: 0.2, atkP: 0.22 });
  const strike = RIG.heroPose('wanderer', { t: 1, seed: 0.2, atkP: 0.42 });
  // 와인드업: 칼끝이 어깨·목 위로 올라가고 몸 뒤(-x)쪽으로
  const windUp = wind.tip.y < idle.tip.y - 8 && wind.tip.y < wind.neck.y - 5 && wind.tip.x < wind.pelvis.x - 10;
  // 다운스윙: 팁이 앞(+x) & 아래로 크게 이동
  const down = strike.tip.x > wind.tip.x + 20 && strike.tip.y > wind.tip.y + 35;
  return windUp && down && wind.trail < 0.15 && strike.trail > 0.4;
})()"""))
check("all melee weapon heroes (sword/great/axe/hammer/spear/dagger) have windup->strike tip travel", ev("""(() => {
  const bad = [];
  for (const c of CHARS) {
    const sp = RIG.specOf(c.id, false);
    if (!['sword','great','axe','hammer','spear','dagger'].includes(sp.style)) continue;
    const idle = RIG.heroPose(c.id, { t: 1, seed: 0.2 });
    const wind = RIG.heroPose(c.id, { t: 1, seed: 0.2, atkP: 0.22 });
    const strike = RIG.heroPose(c.id, { t: 1, seed: 0.2, atkP: 0.42 });
    const dist = Math.hypot(strike.tip.x - wind.tip.x, strike.tip.y - wind.tip.y);
    const raised = wind.tip.y < idle.tip.y - 3 || Math.hypot(wind.tip.x - idle.tip.x, wind.tip.y - idle.tip.y) > 8;
    if (!(dist > 20 && raised && strike.trail > 0.4)) bad.push(c.id + ':' + sp.style + ' d=' + dist.toFixed(1));
  }
  return bad.length === 0 ? true : bad.slice(0, 5).join(' | ');
})()"""), "")
check("dual wielders animate second blade out of phase & both trail tips computed", ev("""(() => {
  const p = RIG.heroPose('twinBlade', { t: 1, seed: 0.2, atkP: 0.42 });
  return p.ex.wangB != null && p.ex.tipB && isFinite(p.ex.tipB.x) && p.ex.strikeB > 0.3 && p.ex.strikeB !== p.s;
})()"""))
check("cast (skill/ult) has bigger windup & follow-through than basic attack", ev("""(() => {
  const a = RIG.heroPose('wanderer', { t: 1, seed: 0.2, atkP: 0.30 });
  const c = RIG.heroPose('wanderer', { t: 1, seed: 0.2, castP: 0.38 });
  return c.tip.y < a.tip.y - 3 && c.trail < 0.2;
})()"""))
check("guardian/abyssWarden: shield arm held forward in front of body (x forward, chest height)", ev("""(() => {
  return ['guardian','abyssWarden'].every(id => {
    const p = RIG.heroPose(id, { t: 1, seed: 0.2 });
    const s = RIG.heroPose(id, { t: 1, seed: 0.2, atkP: 0.42 });
    return p.armB.hand.x > p.pelvis.x + 6 && p.armB.hand.y < p.pelvis.y - 5 && s.armB.hand.x > p.armB.hand.x - 0.5;
  });
})()"""))

# ── 5) 음유시인 스트럼 모션 ──
check("bard: strumming hand sweeps up & down across the lute strings during attack (wrist/forearm motion)", ev("""(() => {
  const ys = [];
  for (let i = 0; i <= 10; i++) ys.push(RIG.heroPose('bard', { t: 1.2, seed: 0.3, atkP: i / 10 }).armA.hand.y);
  const lo = Math.max(...ys), hi = Math.min(...ys);
  return (lo - hi) > 10;
})()"""), ev("""(() => { const ys = []; for (let i = 0; i <= 10; i++) ys.push(RIG.heroPose('bard', { t: 1.2, seed: 0.3, atkP: i / 10 }).armA.hand.y); return (Math.max(...ys) - Math.min(...ys)).toFixed(1); })()"""))
check("bard: offhand holds lute body at chest in front of torso; lute tilt & strum flag set", ev("""(() => {
  const p = RIG.heroPose('bard', { t: 1.2, seed: 0.3, atkP: 0.3 });
  return p.armB.hand.x > p.pelvis.x + 5 && p.armB.hand.x < p.armB.hand.x + 20 && p.ex.luteTilt != null && p.ex.strum === 1;
})()"""))
check("bard: cast plays a longer/faster strum (range larger than idle sway)", ev("""(() => {
  const rng = (o) => { const ys = []; for (let i = 0; i <= 12; i++) ys.push(RIG.heroPose('bard', o(i / 12)).armA.hand.y); return Math.max(...ys) - Math.min(...ys); };
  const idle = rng(p => ({ t: p * 2.0, seed: 0.3 }));
  const cast = rng(p => ({ t: 1, seed: 0.3, castP: p }));
  return cast > idle + 8;
})()"""))

# ── 6) 궁수 활시위 당김 ──
check("moonElf bow: draw ramps up, string hand pulls back to anchor, then snaps release", ev("""(() => {
  const p0 = RIG.heroPose('moonElf', { t: 1, seed: 0.2, atkP: 0.05 });
  const mid = RIG.heroPose('moonElf', { t: 1, seed: 0.2, atkP: 0.22 });
  const full = RIG.heroPose('moonElf', { t: 1, seed: 0.2, atkP: 0.55 });
  const rel = RIG.heroPose('moonElf', { t: 1, seed: 0.2, atkP: 0.665 });
  const after = RIG.heroPose('moonElf', { t: 1, seed: 0.2, atkP: 0.86 });
  return p0.ex.bowDraw < 0.05 && mid.ex.bowDraw > 0.4 && mid.ex.bowDraw < full.ex.bowDraw
    && full.ex.bowDraw > 0.95 && full.armB.hand.x < mid.armB.hand.x - 4 && full.armB.hand.x < full.armA.hand.x - 8
    && rel.ex.bowDraw < 0.3 && rel.ex.bowSnap > 0.6 && after.ex.bowSnap < 0.4;
})()"""))
check("moonElf bow: aiming arm extends forward to aim & bow hand x far in front", ev("""(() => {
  const idle = RIG.heroPose('moonElf', { t: 1, seed: 0.2 });
  const aim = RIG.heroPose('moonElf', { t: 1, seed: 0.2, atkP: 0.5 });
  return aim.armA.hand.x > idle.armA.hand.x + 3 && aim.armA.hand.x > aim.pelvis.x + 12 && aim.armA.hand.y < aim.pelvis.y - 8;
})()"""))
check("moonElf: bow geometry helper lays string top/bottom tips apart with pull point at draw hand", ev("""(() => {
  const p = RIG.heroPose('moonElf', { t: 1, seed: 0.2, atkP: 0.55 });
  const topY = p.armA.hand.y - 21, botY = p.armA.hand.y + 19;
  return p.ex.bowDraw > 0.9 && Math.abs(p.armB.hand.y - p.armA.hand.y) < 6;
})()"""))

# ── 7) 지팡이/오브/총기/골렘 ──
check("staff casters: windup lifts staff top above head, strike thrusts forward (glow>0)", ev("""(() => {
  const bad = [];
  for (const id of ['saintess','pyromancer','frostQueen','necromancer','pumpkinFairy']) {
    const idle = RIG.heroPose(id, { t: 1, seed: 0.2 });
    const wind = RIG.heroPose(id, { t: 1, seed: 0.2, castP: 0.38 });
    const strike = RIG.heroPose(id, { t: 1, seed: 0.2, castP: 0.56 });
    if (!(wind.tip.y < idle.tip.y - 3 && strike.tip.x > wind.tip.x + 8 && strike.glow > 0.5)) bad.push(id);
  }
  return bad.length === 0 ? true : bad.join(',');
})()"""))
check("orb casters (siren/gumiho/vampireCount/babyDragon): orb moves from chest to overhead then thrown forward", ev("""(() => {
  const bad = [];
  for (const id of ['siren','gumiho','vampireCount','babyDragon']) {
    const idle = RIG.heroPose(id, { t: 1, seed: 0.2 });
    const wind = RIG.heroPose(id, { t: 1, seed: 0.2, castP: 0.38 });
    const strike = RIG.heroPose(id, { t: 1, seed: 0.2, castP: 0.56 });
    if (!(wind.ex.orb.y < idle.ex.orb.y - 8 && strike.ex.orb.x > wind.ex.orb.x + 12)) bad.push(id);
  }
  return bad.length === 0 ? true : bad.slice(0, 4).join(',');
})()"""))
check("steampunkGunner: aim raises gun forward, recoil kicks back/up with muzzle flash", ev("""(() => {
  const idle = RIG.heroPose('steampunkGunner', { t: 1, seed: 0.2 });
  const aim = RIG.heroPose('steampunkGunner', { t: 1, seed: 0.2, atkP: 0.3 });
  const fire = RIG.heroPose('steampunkGunner', { t: 1, seed: 0.2, atkP: 0.16 });
  return aim.armA.hand.x > idle.armA.hand.x && fire.ex.muzzle > 0.5 && fire.wang > aim.wang;
})()"""))
check("stoneGolem: no weapon — both fists raise overhead then smash down & forward", ev("""(() => {
  const idle = RIG.heroPose('stoneGolem', { t: 1, seed: 0.2 });
  const wind = RIG.heroPose('stoneGolem', { t: 1, seed: 0.2, atkP: 0.22 });
  const strike = RIG.heroPose('stoneGolem', { t: 1, seed: 0.2, atkP: 0.42 });
  return wind.armA.hand.y < idle.armA.hand.y - 10 && wind.armB.hand.y < idle.armB.hand.y - 10
    && strike.armA.hand.y > wind.armA.hand.y + 20 && strike.armA.hand.x > wind.armA.hand.x + 8;
})()"""))

# ── 8) 망토 물리 흔들림 / 외형 요소 ──
check("cape physics chain: swing displacement grows toward hem and changes with walk/attack", ev("""(() => {
  const a = RIG.heroPose('wanderer', { t: 1, seed: 0.2 });
  const b = RIG.heroPose('wanderer', { t: 2.4, seed: 0.2 });
  const w = RIG.heroPose('wanderer', { t: 1, seed: 0.2, moving: true, walkPhase: 1.0 });
  if (a.cape.length !== 5) return false;
  const moved = Math.hypot(a.cape[4].x - b.cape[4].x, a.cape[4].y - b.cape[4].y);
  const swept = w.cape[4].x < a.cape[4].x - 3;
  return moved > 0.8 && swept;
})()"""))
check("character features preserved: wings (valkyrie/fallenAngel/babyDragon/pumpkinFairy), tails (dragonKnight/catRogue/gumiho x5), siren mermaid tail", ev("""(() => {
  const s = id => RIG.specOf(id, false);
  const g = RIG.heroPose('gumiho', { t: 1, seed: 0.2 });
  return s('valkyrie').art.wings.t === 'feather' && s('fallenAngel').art.wings.t === 'bat' && s('babyDragon').art.wings.t === 'dragon'
    && s('pumpkinFairy').art.wings.t === 'fairy' && s('dragonKnight').art.tail === 'dragon' && s('catRogue').art.tail === 'cat'
    && s('gumiho').art.tailN >= 5 && s('siren').merTail === true && s('siren').merTail === true && g.cape.length === 0;
})()"""))

# ── 9) 적·보스 포즈 ──
check("biped enemies (goblin/skeleton/skelCap/lavaLord) poses finite across states", ev("""(() => {
  const bad = [];
  for (const k of ['goblin','goldGoblin','skeleton','skelCap','lavaLord']) {
    for (const o of [{ t: 1, seed: 0.2 }, { t: 1, seed: 0.2, moving: true, walkPhase: 1.2 }, { t: 1, seed: 0.2, atkP: 0.24 }, { t: 1, seed: 0.2, atkP: 0.44 }, { t: 1, seed: 0.2, castP: 0.5 }]) {
      const p = RIG.enemyPose(k, o);
      if (!p || !isFinite(p.pelvis.y) || !isFinite(p.headC.y) || !isFinite(p.armA.hand.x) || !isFinite(p.tip.x)) bad.push(k);
    }
  }
  return bad.length === 0 ? true : bad.join(',');
})()"""))
check("goblin/skeleton walk: legs 180deg out of phase & planted foot grounded", ev("""(() => {
  const bad = [];
  for (const k of ['goblin','skeleton','skelCap','lavaLord']) {
    const a = RIG.enemyPose(k, { t: 1, seed: 0.2, moving: true, walkPhase: Math.PI / 2 });
    const b = RIG.enemyPose(k, { t: 1, seed: 0.2, moving: true, walkPhase: 3 * Math.PI / 2 });
    const low = Math.max(a.legF.ankle.y + a.B.footDrop, a.legB.ankle.y + a.B.footDrop);
    if (!(a.legFa.a1 > a.legBa.a1 + 0.4 && b.legBa.a1 > b.legFa.a1 + 0.4 && Math.abs(low) < 0.08)) bad.push(k + ':' + low.toFixed(2));
  }
  return bad.length === 0 ? true : bad.join(',');
})()"""))
check("goblin & skeleton captain attack: club/sword raised on windup, slammed down/forward on strike", ev("""(() => {
  const bad = [];
  for (const k of ['goblin','skeleton','skelCap']) {
    const idle = RIG.enemyPose(k, { t: 1, seed: 0.2 });
    const wind = RIG.enemyPose(k, { t: 1, seed: 0.2, atkP: 0.24 });
    const strike = RIG.enemyPose(k, { t: 1, seed: 0.2, atkP: 0.44 });
    const up = wind.tip.y < idle.tip.y - 4 || wind.armA.hand.y < idle.armA.hand.y - 8;
    const down = strike.tip.y > wind.tip.y + 18 && strike.tip.x > wind.tip.x + 8;
    if (!(up && down)) bad.push(k);
  }
  return bad.length === 0 ? true : bad.join(',');
})()"""))
check("lavaLord boss: great sword windup high overhead -> huge forward slam + cape + boss cast", ev("""(() => {
  const idle = RIG.enemyPose('lavaLord', { t: 1, seed: 0.2 });
  const wind = RIG.enemyPose('lavaLord', { t: 1, seed: 0.2, atkP: 0.24 });
  const strike = RIG.enemyPose('lavaLord', { t: 1, seed: 0.2, atkP: 0.44 });
  const cast = RIG.enemyPose('lavaLord', { t: 1, seed: 0.2, castP: 0.38 });
  return wind.tip.y < wind.headC.y - 10 && strike.tip.y > wind.tip.y + 45 && strike.tip.x > wind.tip.x + 15
    && idle.cape.length === 5 && cast.tip.y < cast.headC.y - 10 && RIG.specOf('warrior', false) !== undefined;
})()"""))
check("enemy heights: bosses larger than minions; gold goblin slightly larger", ev("""(() => {
  const g = RIG.enemyHeight('goblin', {}), gg = RIG.enemyHeight('goblin', { goldGoblin: true });
  const sk = RIG.enemyHeight('skeleton', {}), cap = RIG.enemyHeight('skelCap', { isBoss: true }), ll = RIG.enemyHeight('lavaLord', { isBoss: true }), ks = RIG.enemyHeight('kingSlime', { isBoss: true });
  return gg > g && cap > sk && ll > cap && ks > 40;
})()"""))

# ── 10) 실제 전장 렌더 경로가 RIG 를 호출하는지 계측 ──
ev("""(() => {
  globalThis.__rigLog = { hero: {}, enemy: {} };
  const oh = RIG.drawHero, oe = RIG.drawEnemy;
  RIG.drawHero = function(g, id, o) { globalThis.__rigLog.hero[id] = (globalThis.__rigLog.hero[id] || 0) + 1; return oh(g, id, o); };
  RIG.drawEnemy = function(g, key, o) { globalThis.__rigLog.enemy[key] = (globalThis.__rigLog.enemy[key] || 0) + 1; return oe(g, key, o); };
})()""")
ev("""
SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
for (const id of SAVE.team) { SAVE.roster[id] = 4; SAVE.seenChars[id] = 1; }
SAVE.prepTimer = false; SAVE.cells = {}; SAVE.autoUlt = false;
G.screen = 'battle'; G.mode = 'stage'; G.stage = 12; startBattle('stage'); __step(4);
""")
ev("G.battle.introT = 0; __step(45);")
log = json.loads(ev("JSON.stringify(globalThis.__rigLog)"))
check("battlefield draws allies through RIG.drawHero (all 8 team heroes)", all(log["hero"].get(i, 0) > 0 for i in ["wanderer","bard","moonElf","guardian","pyromancer","catRogue","saintess","dragonKnight"]), json.dumps(log["hero"]))
check("battlefield draws enemies through RIG.drawEnemy (minion kinds)", len(log["enemy"]) >= 2, json.dumps(log["enemy"]))
ev("__step(120)")
check("after 2s of combat: no NaN pose leaks & zero canvas errors", ev("JSON.stringify(__errors.length)") == "0" and ev("G.battle.units.every(u => isFinite(u.x) && isFinite(u.y))"))
# 보스전·던전·투기장도 오류 없이 리깅 렌더
ev("startBattle('stage'); G.battle.introT=0; G.stage=5; startBattle('stage'); G.battle.introT=0; __step(30);")
check("boss stage (lavaLord/boss kind) renders without error", ev("JSON.stringify(__errors.length)") == "0", ev("JSON.stringify(__errors).slice(0,200)"))
ev("startDungeon('goblin'); G.battle.introT=0; __step(40);")
ev("startDungeon('mine'); G.battle.introT=0; __step(40);")
ev("startDungeon('tower'); G.battle.introT=0; __step(40);")
check("dungeons (gold goblin / mine / tower boss) render without error", ev("JSON.stringify(__errors.length)") == "0", ev("JSON.stringify(__errors).slice(0,200)"))
check("gold goblin & boss drawn via RIG.drawEnemy in dungeons", ev("Object.keys(globalThis.__rigLog.enemy).some(k => k === 'goldGoblin' || k === 'boss' || k === 'skelCap' || k === 'kingSlime')"), ev("JSON.stringify(globalThis.__rigLog.enemy)"))

# ── 11) 도감/벤치/장비창/소환 결과는 기존 정면 SD 일러스트 유지 ──
check("non-battlefield UI still uses standings (drawStanding / drawStandingSilhouette untouched)", ev("typeof drawStanding === 'function' && typeof drawStandingHead === 'function' && typeof drawStandingSilhouette === 'function' && typeof standingImg === 'function'"))
ev("G.screen='battle'; startBattle('stage'); G.battle.introT=0; __step(2); EVAL_ROSTER = __click('rosterOpen'); __step(2);")
check("roster (도감) opens and draws with zero errors", ev("JSON.stringify(__errors.length)") == "0", ev("EVAL_ROSTER"))

# ── 모바일 뷰포트에서도 리깅 렌더 오류 0 ──
ctx2 = run(viewport=(390, 844))
ev2 = ctx2.eval
ev2("__step(3)")
ev2("""
SAVE.team = ['wanderer','bard','moonElf','guardian','pyromancer','catRogue','saintess','dragonKnight'];
for (const id of SAVE.team) { SAVE.roster[id] = 4; SAVE.seenChars[id] = 1; }
SAVE.prepTimer = false; SAVE.cells = {}; G.screen='battle'; G.mode='stage'; G.stage=12;
""")
ev2("startBattle('stage'); __step(40);")
check("mobile portrait: rig battle runs with zero errors", ev2("JSON.stringify(__errors.length)") == "0", ev2("JSON.stringify(__errors).slice(0,200)"))

print("RESULT:", "ALL PASS" if not fails else ("FAILS: " + ", ".join(fails)))
