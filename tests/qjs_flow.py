import sys, json
sys.path.insert(0, "/workspace/work/forge-loot-proto/tests")
from qjs_harness import run

results = {}
ctx = run()
def ev(code):
    return ctx.eval(code)

# 1) title → select → play (smith)
print("click start:", ev("__click('start')"))
ev("__step(1)")
print("state:", ev("G.state"))
print("pick smith:", ev("__click('pickchar')") if False else ev("selectChar('smith'); G.state"))
ev("__step(2)")
results['state_after_pick'] = ev("G.state")
print("state:", ev("G.state"), "char:", ev("SAVE.char"), "enemies:", ev("G.enemies.length"), "hp:", ev("P.hp"), "arena:", ev("G.arena.w + 'x' + G.arena.h"))

# 2) movement
p0 = ev("JSON.stringify([Math.round(P.x),Math.round(P.y)])")
ev("K['d']=true")
ev("__step(60)")
ev("K['d']=false")
p1 = ev("JSON.stringify([Math.round(P.x),Math.round(P.y)])")
results['move'] = [p0, p1]
print("move:", p0, "->", p1)

# 3) teleport near an enemy and attack
ev("""
const e0 = G.enemies[0];
e0.x = P.x + 14; e0.y = P.y;
P.dir='right'; P.dirX=1; P.dirY=0;
""")
hp0 = ev("G.enemies[0].hp")
ev("doAttack(playerStats()); __step(20)")
hp1 = ev("G.enemies[0] ? G.enemies[0].hp : 'gone'")
print("enemy hp:", hp0, "->", hp1)

# 4) kill all enemies to produce drops
ev("""
for (const e of G.enemies.slice()) { damageEnemy(e, 9999, 0, playerStats()); }
""")
ev("__step(90)")
print("pickups:", ev("G.pickups.length"), "gold:", ev("SAVE.gold"), "inv:", ev("SAVE.inv.length"), "kills:", ev("G.floorKills"))

# 5) weapon drop & equip
ev("dropItem(P.x, P.y, {})")
ev("for (const p of G.pickups) { p.landed = true; }")
ev("__step(30)")
results['inv'] = ev("SAVE.inv.length")
print("inv:", ev("SAVE.inv.length"), "equipped:", ev("!!SAVE.equipped"))

# 6) forge fusion: give 2 same rarity
ev("""
SAVE.inv = [];
SAVE.equipped = null;
const a = makeItem(1, {type:'sword'}); a.rarity=1;
const b = makeItem(1, {type:'sword'}); b.rarity=1;
SAVE.inv.push(a, b);
UI.sel = [a.uid, b.uid];
G.modal='forge';
""")
print("fuse:", ev("doFuse(); SAVE.inv.length + '/' + SAVE.inv[0].rarity + '/' + SAVE.inv[0].name"))
print("fusions:", ev("G.fusions"), "asc smith:", ev("!!SAVE.asc.smith"), "banner:", ev("!!G.ascBanner"))

# 7) shop buy
ev("G.modal='shop'; SAVE.gold = 5000;")
print("buy hp:", ev("__click('buy_hp')"), "up.hp:", ev("SAVE.up.hp"), "maxHp:", ev("Math.round(playerStats().maxHp)"))

# 8) boss
ev("G.modal=null; startBoss(); __step(30)")
print("boss:", ev("G.boss ? G.boss.name + ' ' + Math.round(G.boss.hp) + '/' + G.boss.maxHp : 'none'"))
ev("__step(240)")
print("boss after wait:", ev("G.boss ? (G.boss.state + ' hp ' + Math.round(G.boss.hp)) : 'none'"), "hazards:", ev("G.hazards.length"), "bullets:", ev("G.bullets.length"))
# kill boss
ev("if (G.boss) { damageBoss(99999, 0, playerStats()); }")
ev("__step(60)")
print("after boss kill: bossDefeated", ev("G.bossDefeated"), "portal", ev("!!G.portal"), "pickups", ev("G.pickups.length"), "state", ev("G.state"))

# 9) next floor
ev("__click('nextfloor')")
ev("__step(10)")
print("floor:", ev("G.floor"), "theme:", ev("G.theme"), "state:", ev("G.state"))

# 10) death & respawn
ev("damagePlayer(999999, P.x+10, P.y); __step(5)")
print("dead state:", ev("G.state"), "hp:", ev("P.hp"))
ev("__click('respawn')")
ev("__step(5)")
print("respawn:", ev("G.state"), "floor:", ev("G.floor"), "hp:", ev("P.hp"))

# 11) other characters + ascension checks
for cid, trig in [("wanderer", "boss"), ("paladin", "boss"), ("hunter", "chest")]:
    ev("SAVE.char='%s'; SAVE.asc['%s']=false;" % (cid, cid))
    if cid == "wanderer":
        ev("G.bossNoHit=true; G.floor=1; checkAscend('boss');")
    if cid == "paladin":
        ev("const w=makeItem(4); SAVE.inv.push(w); SAVE.equipped=w.uid; G.floor=1; checkAscend('boss');")
    if cid == "hunter":
        ev("G.chestsOpened=2; G.floor=1; checkAscend('chest');")
    print(cid, "asc:", ev("!!SAVE.asc['%s']" % cid), "trait:", ev("playerStats().maxHp"))

# 12) mobile viewport rebuild
print("ERRORS:", ev("JSON.stringify(__errors)")[:2000])
print("HUD hot count:", ev("uiHot.length"))
