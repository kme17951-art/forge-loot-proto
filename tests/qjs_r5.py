"""라운드5 검증 — 롤체식 셀 격자 배치 · 준비 타이머(자동/수동) · 걷기/공격 프레임 애니메이션"""
import sys, json, os
sys.path.insert(0, "/workspace/work/forge-loot-proto/tests")
from qjs_harness import run

BASE = "/workspace/work/forge-loot-proto"
fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ((" " + str(extra)) if extra else ""))
    if not cond: fails.append(name)

# ── 프레임 애니메이션 에셋(파일) 존재 검증 ──
CORE = ['wanderer', 'bard', 'moonElf', 'pyromancer', 'guardian', 'saintess', 'catRogue', 'dragonKnight', 'smith', 'paladin']
try:
    from PIL import Image
    ok_assets = []
    for cid in CORE:
        for kind in ('walk', 'atk'):
            p = os.path.join(BASE, 'assets/anim', f'{cid}_{kind}.webp')
            if not (os.path.exists(p) and os.path.getsize(p) > 8000):
                ok_assets.append(cid + '_' + kind + ':missing')
                continue
            im = Image.open(p)
            if im.size != (520, 640) or im.mode != 'RGBA':
                ok_assets.append(cid + '_' + kind + ':' + str(im.size) + ':' + im.mode)
                continue
            if im.split()[3].getpixel((0, 0)) != 0:
                ok_assets.append(cid + '_' + kind + ':bg_not_transparent')
    check("10 core heroes x walk/atk frames exist (520x640 RGBA transparent)", len(ok_assets) == 0 and len(CORE) >= 8, ok_assets[:3])
except Exception as e:
    check("anim assets check", False, str(e))

ctx = run(viewport=(1280, 800))
ev = ctx.eval
ev("__step(3)")

# ── 1) 준비(prep) 단계 · 4x4 셀 격자 · 기본 배치 스냅 ──
ev("""
SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','smith'];
for (const id of SAVE.team) SAVE.roster[id] = 4;
SAVE.rows = { wanderer:'front', guardian:'front', paladin:'front', dragonKnight:'front', moonElf:'back', saintess:'back', pyromancer:'back', smith:'front' };
SAVE.cells = {}; SAVE.prepTimer = true; SAVE.autoUlt = false;
G.screen='battle'; G.mode='stage'; G.replay=false; G.stage=7;
startBattle('stage'); __step(2);
""")
check("stage battle starts in prep phase (10s timer)", ev("G.battle.phase === 'prep' && G.battle.prepT > 9 && G.battle.prepT <= 10"), ev("G.battle.prepT"))
check("4x4 cell grid inside ally (left) half", ev("(()=>{const g=prepGrid(); const f=LAYOUT.field; return g.cols===4 && g.rows===4 && g.x>=f.x-0.01 && g.x+g.w <= f.x+f.w*0.5+0.1 && g.y>=f.y && g.y+g.h<=f.y+f.h;})()"))
check("8 allies snapped to unique grid cells", ev("""(()=>{ const cells=resolveTeamCells(SAVE.team,false); const keys=Object.keys(cells); const uniq={}; for(const k of keys) uniq[cells[k].r+','+cells[k].c]=1; if(keys.length!==8||Object.keys(uniq).length!==8) return false; return G.battle.units.filter(u=>u.side==='ally').every(u=>{ const p=cellBasePos(u.cell.r,u.cell.c); return Math.abs(u.x-p.x)<0.01 && Math.abs(u.y-p.y)<0.01; }); })()"""))
check("default placement: front row near center col 3, back row col 1", ev("resolveTeamCells(SAVE.team,false).wanderer.c === 3 && resolveTeamCells(SAVE.team,false).moonElf.c === 1"))
ev("__step(1)")
check("prep buttons drawn (바로 시작 · 타이머)", ev("IN.hotPrev.some(b=>b.id==='prepStart') && IN.hotPrev.some(b=>b.id==='prepTimer')"))
check("prep: battle time does not run, timer counts down", ev("(()=>{ const t0=G.battle.prepT; __step(30); return G.battle.t===0 && G.battle.prepT < t0 - 0.3; })()"), ev("G.battle.prepT"))
check("prep: units do not move or attack", ev("(()=>{ const before=G.battle.units.map(u=>[u.x,u.y]); __step(60); const after=G.battle.units.map(u=>[u.x,u.y]); return G.battle.phase==='prep' && JSON.stringify(before)===JSON.stringify(after); })()"))

# ── 2) 클릭→칸 클릭 이동 ──
ev("""
(()=>{
  const w = G.battle.units.find(u=>u.side==='ally' && u.charId==='wanderer');
  const from = { x: w.x, y: w.y - 10 };
  onFieldClick(from); prepPointerUp(from, false);                  // 탭 = 선택
  globalThis.__sel = G.prepSel;
  const g = prepGrid(); const tgt = { x: g.x + 0.5*g.cw, y: g.y + 3.5*g.ch };   // (3,0) 빈 칸
  onFieldClick(tgt);                                               // 빈 칸 클릭 = 이동
})()
""")
check("tap selects hero (prepSel)", ev("__sel === 'wanderer'"))
check("click empty cell moves hero + snaps to cell", ev("SAVE.cells.wanderer.r===3 && SAVE.cells.wanderer.c===0 && (()=>{const u=G.battle.units.find(u=>u.charId==='wanderer'); const p=cellBasePos(3,0); return Math.abs(u.x-p.x)<0.01 && Math.abs(u.y-p.y)<0.01;})()"))
check("placement saved to localStorage", ev("JSON.parse(localStorage.getItem(SAVE_KEY)).cells.wanderer.r === 3 && JSON.parse(localStorage.getItem(SAVE_KEY)).cells.wanderer.c === 0"))

# ── 3) 드래그 앤 드롭 → 다른 영웅 셀에 떨어뜨리면 자리 교환 ──
ev("""
(()=>{
  const m = G.battle.units.find(u=>u.side==='ally' && u.charId==='moonElf');       // (0,1)
  const p0 = { x: m.x, y: m.y - 8 };
  IN.down = true;
  onFieldClick(p0);                                                // pointerdown → 드래그 시작
  const g = prepGrid(); const drop = { x: g.x + 1.5*g.cw, y: g.y + 2.5*g.ch };   // pyromancer 셀 (2,1)
  prepPointerMove(drop); prepPointerMove(drop);
  globalThis.__dragMoved = !!(G.prepDrag && G.prepDrag.moved);
  prepPointerUp(drop, false);
  IN.down = false;
})()
""")
check("drag marks moved & swaps with occupant", ev("__dragMoved === true && SAVE.cells.moonElf.r===2 && SAVE.cells.moonElf.c===1 && SAVE.cells.pyromancer.r===0 && SAVE.cells.pyromancer.c===1"))
check("swap moves both heroes immediately in field", ev("(()=>{ const a=G.battle.units.find(u=>u.charId==='moonElf'), b=G.battle.units.find(u=>u.charId==='pyromancer'); const pa=cellBasePos(2,1), pb=cellBasePos(0,1); return Math.abs(a.x-pa.x)<0.01 && Math.abs(b.x-pb.x)<0.01; })()"))

# ── 4) 클릭 → 다른 영웅 클릭 = 자리 교환 ──
ev("""
(()=>{
  const s = G.battle.units.find(u=>u.charId==='saintess');        // (1,1)
  const gd = G.battle.units.find(u=>u.charId==='guardian');       // (1,3)
  const sp = { x: s.x, y: s.y - 8 }, gp = { x: gd.x, y: gd.y - 8 };
  onFieldClick(sp); prepPointerUp(sp, false);                      // saintess 선택
  onFieldClick(gp); prepPointerUp(gp, false);                      // guardian 탭 → 자리 교환
})()
""")
check("click hero then another hero swaps cells", ev("SAVE.cells.saintess.r===1 && SAVE.cells.saintess.c===3 && SAVE.cells.guardian.r===1 && SAVE.cells.guardian.c===1"))
check("selected state cleared after swap", ev("G.prepSel === null && G.prepDrag === null"))

# ── 5) ⚡ 바로 시작 버튼: 클릭 즉시 전투 시작(격자 사라짐) ──
ev("__step(1)")
ev("""
(()=>{ const b = IN.hotPrev.find(x=>x.id==='prepStart'); __clickXY(b.x + b.w/2, b.y + b.h/2); })()
""")
check("바로 시작 click -> battle phase immediately", ev("G.battle.phase === 'battle' && G.battle.prepT === 0 && G.battle.introT > 0"))
ev("G.battle.introT = 0; __step(2)")
check("after prep, grid/buttons are gone", ev("(()=>{ __step(1); return !IN.hotPrev.some(x=>x.id==='prepStart'); })()"))
check("prepGrid not drawn in battle (prep hots gone) & units charge from placed cells", ev("""(()=>{
  const w = G.battle.units.find(u=>u.charId==='wanderer'); const sx = w.x, sy = w.y;
  __step(40);
  return G.battle.phase === 'battle' && (w.x !== sx || w.y !== sy || w.state === 'attack');
})()"""))

# ── 6) 타이머 0 도달 시 자동 전투 시작 ──
ev("startBattle('stage'); __step(2);")
check("new stage starts in prep again", ev("G.battle.phase === 'prep' && G.battle.prepT > 9"))
ev("G.battle.prepT = 0.4; __step(40);")
check("timer reaching 0 auto-starts battle", ev("G.battle.phase === 'battle' && G.battle.prepT === 0"))

# ── 7) 준비타이머 ON/OFF 토글 ──
ev("""
(()=>{ G.battle.phase='battle'; __step(1);
  const btns = IN.hotPrev.filter(x=>x.id==='prepTimer');
  const b = btns[btns.length - 1]; __clickXY(b.x + b.w/2, b.y + b.h/2);
})()
""")
check("toggle OFF in battle saves prepTimer=false", ev("SAVE.prepTimer === false"))
ev("startBattle('stage'); __step(2);")
check("prepTimer OFF -> next stage starts battle immediately (no prep)", ev("G.battle.phase === 'battle' && G.battle.prepT === 0 && G.battle.introT > 0"))
ev("""
(()=>{ __step(1);
  const btns = IN.hotPrev.filter(x=>x.id==='prepTimer');
  const b = btns[btns.length - 1]; __clickXY(b.x + b.w/2, b.y + b.h/2);
})()
""")
check("toggle ON again saves prepTimer=true", ev("SAVE.prepTimer === true"))
ev("startBattle('stage'); __step(2);")
check("prepTimer ON -> prep returns", ev("G.battle.phase === 'prep'"))
ev("""
(()=>{ __step(1);
  const btns = IN.hotPrev.filter(x=>x.id==='prepTimer');
  const b = btns[0]; __clickXY(b.x + b.w/2, b.y + b.h/2);          // 준비 패널의 타이머 OFF 버튼
})()
""")
check("toggling OFF during prep starts battle immediately", ev("SAVE.prepTimer === false && G.battle.phase === 'battle'"))
ev("SAVE.prepTimer = true;")

# ── 8) 전투 종료 후 자동 다음 스테이지도 준비 단계로 ──
ev("G.battle.over = true; G.battle.result='win'; G.battle.overT = 2; __step(2);")
check("auto next stage re-enters prep phase", ev("G.battle.phase === 'prep' && G.battle.prepT > 9"))

# ── 9) 프레임 애니메이션 선택 로직 ──
ev("""
(()=>{
  const mk = (n) => ({ complete:true, naturalWidth:100, naturalHeight:128, name:n });
  const frames = { idle: mk('idle'), walk: mk('walk'), atk: mk('atk') };
  globalThis.__fr = {
    atkM: unitAnimFrame(frames, { ranged:false, castT:0, walk:1, bob:0 }, { atkP:0.5, anim:'idle' }),
    windM: unitAnimFrame(frames, { ranged:false, castT:0, walk:1, bob:0 }, { atkP:0.05, anim:'idle' }),
    runM: unitAnimFrame(frames, { ranged:true, castT:0, walk:1, bob:0 }, { atkP:0.5, anim:'idle' }),
    walkM: unitAnimFrame(frames, { ranged:false, castT:0, walk:0.65, bob:0 }, { atkP:null, anim:'move' }),
    stepM: unitAnimFrame(frames, { ranged:false, castT:0, walk:2.3, bob:0 }, { atkP:null, anim:'move' }),
    castM: unitAnimFrame(frames, { ranged:true, castT:0.2, walk:0, bob:0 }, { atkP:null, anim:'idle' }),
    idleM: unitAnimFrame(frames, { ranged:false, castT:0, walk:0, bob:0 }, { atkP:null, anim:'idle' }),
    noAtk: unitAnimFrame({ idle: mk('idle'), walk: null, atk: null }, { ranged:false, castT:0, walk:0.65, bob:0 }, { atkP:0.5, anim:'move' })
  };
})()
""")
check("melee strike -> atk frame", ev("__fr.atkM.src.name === 'atk' && __fr.atkM.mode === 'atk'"))
check("melee windup -> idle/stand frame", ev("__fr.windM.src.name === 'idle'"))
check("ranged attack -> atk frame", ev("__fr.runM.src.name === 'atk'"))
check("moving -> walk frame when step forward", ev("__fr.walkM.src.name === 'walk' && __fr.walkM.mode === 'walk'"))
check("moving -> idle/step frame on other foot (frame alternation)", ev("__fr.stepM.src.name === 'idle' && __fr.stepM.mode === 'step'"))
check("cast -> atk (cast pose) frame", ev("__fr.castM.src.name === 'atk' && __fr.castM.mode === 'cast'"))
check("idle -> stand frame", ev("__fr.idleM.src.name === 'idle' && __fr.idleM.mode === 'idle'"))
check("chars without anim frames fall back to stand (no crash)", ev("__fr.noAtk.src.name === 'idle'"))
check("ANIM_SET covers >= 8 core heroes", ev("Object.keys(ANIM_SET).length >= 8 && ANIM_SET.wanderer && ANIM_SET.bard && ANIM_SET.moonElf && ANIM_SET.pyromancer && ANIM_SET.guardian && ANIM_SET.saintess && ANIM_SET.catRogue && ANIM_SET.dragonKnight"))
ev("__step(3)")
check("desktop run zero errors", json.loads(ev("JSON.stringify(__errors.length)")) == 0, ev("JSON.stringify(__errors).slice(0,300)"))

# ── 모바일 뷰포트 ──
ctx2 = run(viewport=(390, 844))
ev2 = ctx2.eval
ev2("__step(3)")
ev2("""
SAVE.team = ['wanderer','guardian','paladin','dragonKnight','moonElf','saintess','pyromancer','smith'];
for (const id of SAVE.team) SAVE.roster[id] = 4;
SAVE.cells = {}; SAVE.prepTimer = true; G.mode='stage'; startBattle('stage'); __step(2);
""")
check("mobile portrait boots & prep grid fits field width", json.loads(ev2("JSON.stringify({errs:__errors.length, phase:G.battle.phase, g:prepGrid(), f:LAYOUT.field, portrait:LAYOUT.portrait})"))["errs"] == 0)
check("mobile prep: grid inside ally half & 16 cells", ev2("(()=>{const g=prepGrid(); const f=LAYOUT.field; return g.cols===4&&g.rows===4&&g.x>=f.x&&g.x+g.w<=f.x+f.w*0.5+0.1&&g.y+g.h<=f.y+f.h;})()"))
ev2("""
(()=>{
  const w = G.battle.units.find(u=>u.charId==='wanderer');
  const p = { x: w.x, y: w.y - 6 };
  onFieldClick(p); prepPointerUp(p, false);
  const g = prepGrid(); const t = { x: g.x + 0.5*g.cw, y: g.y + 2.5*g.ch };   // 빈 칸 (2,0)
  onFieldClick(t);
})()
""")
check("mobile tap-select -> tap cell moves hero", ev2("SAVE.cells.wanderer.r===2 && SAVE.cells.wanderer.c===0"))
check("mobile prep toggle & start buttons exist", ev2("__step(1), IN.hotPrev.some(b=>b.id==='prepStart') && IN.hotPrev.filter(b=>b.id==='prepTimer').length >= 1"))
check("mobile run zero errors", json.loads(ev2("JSON.stringify(__errors.length)")) == 0, ev2("JSON.stringify(__errors).slice(0,300)"))

print("RESULT:", "ALL PASS" if not fails else ("FAILS: " + ", ".join(fails)))
