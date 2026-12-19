import sys, json
sys.path.insert(0, "/workspace/work/forge-loot-proto/tests")
from qjs_harness import run

ctx = run(viewport=(1280, 800))
def ev(code): return ctx.eval(code)

ev("__step(3)")
print("boot:", ev("JSON.stringify({battle: !!G.battle, units: G.battle ? G.battle.units.length : 0, team: SAVE.team, roster: Object.keys(SAVE.roster).length})"))

# simulate 12 seconds
ev("__step(720)")
print("after 12s:", ev("JSON.stringify({stage:G.stage, gold:SAVE.gold, kills: G.battle ? G.battle.units.filter(u=>u.side==='enemy'&&u.dead).length : -1, over:G.battle&&G.battle.over, res:G.battle&&G.battle.result})"))

ev("__step(1200)")
print("after 32s:", ev("JSON.stringify({stage:G.stage, gold:SAVE.gold, inv:SAVE.inv.length, best:SAVE.best, errs:__errors.length})"))

# recruit flow
ev("G.recruitChar='necromancer'; G.measure=null; SAVE.gold=5000;")
print("recruit start:", ev("JSON.stringify({ok: startRecruit('necromancer'), measure: !!G.measure, gold: SAVE.gold})"))
ev("__step(140)")
print("measure:", ev("JSON.stringify({phase:G.measure&&G.measure.phase, grade:G.measure&&G.measure.grade, rosterN:Object.keys(SAVE.roster).length})"))
ev("onUIClick({id:'measureOk'})")
print("after ok:", ev("JSON.stringify({measure: !!G.measure, grade: gradeOf('necromancer')})"))

# release
print("release:", ev("JSON.stringify({essence0: SAVE.essence, got: releaseChar('necromancer'), essence: SAVE.essence, has: gradeOf('necromancer')})"))

# fusion
ev("SAVE.inv=[]; const a=makeItem(1,{type:'sword'}); a.rarity=1; const b=makeItem(1,{type:'sword'}); b.rarity=1; SAVE.inv.push(a,b); G.forgeSel=[a.uid,b.uid];")
print("fuse:", ev("JSON.stringify((()=>{const r=doFuse(G.forgeSel[0],G.forgeSel[1]); return r?{rar:r.item.rarity,great:r.great,fusions:SAVE.fusions}:null})())"))

# ascension: smith after 2 fusions
ev("SAVE.char='smith'; SAVE.roster.smith=1; SAVE.fusions=2; checkAscend('smith','fuse');")
print("ascend smith:", ev("JSON.stringify({asc:!!SAVE.asc.smith, grade: gradeOf('smith'), banner: !!G.banner})"))

# arena
ev("G.mode='arena'; startBattle('arena');")
print("arena:", ev("JSON.stringify({vs:G.battle.vsName, units:G.battle.units.length})"))
ev("__step(900)")
print("arena result:", ev("JSON.stringify({over:G.battle&&G.battle.over, rank:SAVE.rank, wins:SAVE.wins})"))

# boss stage
ev("G.mode='stage'; G.stage=5; startBattle('stage');")
print("boss:", ev("JSON.stringify({isBoss:G.battle.info.isBoss, units:G.battle.units.length, bossHp:G.battle.units.find(u=>u.isBoss)&&G.battle.units.find(u=>u.isBoss).maxHp})"))
ev("__step(300)")
print("boss fighting:", ev("JSON.stringify({aliveA:G.battle.units.filter(u=>u.side==='ally'&&!u.dead).length, aliveE:G.battle.units.filter(u=>u.side==='enemy'&&!u.dead).length})"))

# mobile viewport
ctx2 = run(viewport=(390, 844))
ctx2.eval("__step(5)")
print("mobile:", ctx2.eval("JSON.stringify({w:V.w,h:V.h,scale:V.scale,portrait:LAYOUT.portrait,field:LAYOUT.field,bench:LAYOUT.bench,errs:__errors.length})"))
print("ERRORS:", ev("JSON.stringify(__errors).slice(0,600)"))
