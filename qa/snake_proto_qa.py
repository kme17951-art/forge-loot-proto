#!/usr/bin/env python3
"""Playwright live/locale QA for snake-proto.html — real play through the whole loop.

Usage:
  python3 qa/snake_proto_qa.py <base_url> [--desktop-only] [--mobile-only] [--tag live|local]

Desktop 1440x900 : mouse-chase bot plays wave1 -> shop (buy/reroll) -> wave2 -> shop -> wave3 boss -> victory.
Mobile  390x844  : CDP touch drag virtual joystick, wave 1 play -> shop (tap buy) -> next wave.
Saves live screenshots to downloads/ when --tag live (else qa/snake_shots/).
"""
import asyncio, json, math, os, sys, time
from pathlib import Path

os.environ['LD_LIBRARY_PATH'] = '/workspace/tmp/sysroot/usr/lib/x86_64-linux-gnu:/workspace/tmp/sysroot/lib/x86_64-linux-gnu'
CHROME = '/workspace/tmp/chrome/chrome-headless-shell-linux64/chrome-headless-shell'
from playwright.async_api import async_playwright

ROOT = Path('/workspace')
REPO = ROOT / 'work/forge-loot-proto'
SHOTS = REPO / 'qa' / 'snake_shots'
SHOTS.mkdir(parents=True, exist_ok=True)
DOWNLOADS = ROOT / 'downloads'


async def probe(pg):
    return await pg.evaluate('window.__snakeProbe()')


def screen_of(p, wx, wy, w, h):
    return ((wx - p['camera']['x']) * p['zoom'] + w / 2, (wy - p['camera']['y']) * p['zoom'] + h / 2)


def nearest_enemy_to_leader(p):
    sq = p['squad']
    if not sq or not p['enemies']:
        return None
    lx, ly = sq[0]['x'], sq[0]['y']
    return min(p['enemies'], key=lambda e: (e['x'] - lx) ** 2 + (e['y'] - ly) ** 2)


async def play_desktop(pw, base, tag, results):
    errs = []
    b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'])
    ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
    pg = await ctx.new_page()
    pg.on('console', lambda m: errs.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))

    W, H = 1440, 900
    await pg.goto(base + 'snake-proto.html')
    await pg.wait_for_function('window.__snakeProbe && window.__snakeProbe().ready === true', timeout=25000)
    await pg.wait_for_timeout(250)
    p_title = await probe(pg)
    await pg.screenshot(path=str(SHOTS / f'{tag}_desktop_title.png'))
    results['title'] = {'state': p_title['state'], 'world': p_title['world']}

    await pg.click('#startBtn')
    await pg.wait_for_timeout(300)
    p = await probe(pg)
    assert p['state'] == 'playing' and p['wave'] == 1, p['state']

    obs = {
        'moved_px': 0, 'leader_start': tuple(p['squad'][0][k] for k in ('x', 'y')),
        'max_squad': 1, 'max_gap': 0, 'min_gap': 999, 'saw_attack_anim': 0, 'shaft_waves': 0,
        'kills_by_wave': {}, 'gems_by_wave': {}, 'shops': [], 'merge_events': 0, 'key_test': None,
        'battle_shot_wave': None, 'boss_shots': 0, 'slashes_max': 0, 'pops_max': 0, 'parts_max': 0,
        'max_disp': 0, 'battle_score': -1,
    }
    last_leader = obs['leader_start']
    key_test_done = False
    t_start = time.time()
    battle_shot_taken = False
    boss_shot_taken = False
    wave_for_kills = 1
    shop_idx = 0
    step = 0

    async def take_battle_shot(sc=None):
        nonlocal battle_shot_taken
        await pg.screenshot(path=str(SHOTS / f'{tag}_desktop_battle.png'))
        if tag == 'live':
            await pg.screenshot(path=str(DOWNLOADS / 'snake-proto-live-battle.png'))
        battle_shot_taken = True
        obs['battle_shot_wave'] = (await probe(pg))['wave']
        if sc is not None:
            obs['battle_score'] = sc

    def battle_score(p, lsx, lsy):
        # rich action moment: squad visible, several enemies, slash fx + damage popups, leader away from HUD & walls
        if len(p['enemies']) < 2 or not (p['slashes'] > 0 or p['pops'] > 0):
            return -1
        if not (150 < lsy < H - 130) or not (170 < lsx < W - 170):
            return -1
        lx, ly = p['squad'][0]['x'], p['squad'][0]['y']
        vis = 0
        for e in p['enemies']:
            sx = (e['x'] - p['camera']['x']) * p['zoom'] + W / 2
            sy = (e['y'] - p['camera']['y']) * p['zoom'] + H / 2
            if 100 < sx < W - 100 and 150 < sy < H - 110:
                vis += 1
            if e['boss']:
                # boss must be visible in frame and not covering the squad
                if not (100 < sx < W - 100 and 150 < sy < H - 110):
                    return -1
                if math.hypot(e['x'] - lx, e['y'] - ly) < 200:
                    return -1
        if vis < 2:
            return -1
        sc = len(p['squad']) * 2 + min(vis, 6) * 2 + min(p['slashes'], 3) * 2 + min(p['pops'], 4)
        if p['wave'] == 2: sc += 6
        elif p['wave'] >= 3: sc += 1
        if len(p['squad']) < 2: sc -= 4
        return sc

    while time.time() - t_start < 330:
        step += 1
        p = await probe(pg)
        st = p['state']
        obs['max_squad'] = max(obs['max_squad'], len(p['squad']))
        if p['avgGap'] is not None:
            obs['max_gap'] = max(obs['max_gap'], p['avgGap']); obs['min_gap'] = min(obs['min_gap'], p['avgGap'])
        obs['slashes_max'] = max(obs['slashes_max'], p['slashes'])
        obs['pops_max'] = max(obs['pops_max'], p['pops'])
        obs['parts_max'] = max(obs['parts_max'], p['parts'])

        # ---- keyboard control check (WASD/arrows) mid wave 1 ----
        if st == 'playing' and not key_test_done and p['runT'] > 2.5:
            key_test_done = True
            bx = p['squad'][0]['x']; by = p['squad'][0]['y']
            await pg.keyboard.down('ArrowRight')
            await pg.wait_for_timeout(600)
            await pg.keyboard.up('ArrowRight')
            await pg.wait_for_timeout(60)
            p2 = await probe(pg)
            obs['key_test'] = {'dx': p2['squad'][0]['x'] - bx, 'dy': p2['squad'][0]['y'] - by, 'state': p2['state']}
            last_leader = (p2['squad'][0]['x'], p2['squad'][0]['y'])
            continue

        if st == 'playing':
            if p['wave'] != wave_for_kills:
                wave_for_kills = p['wave']
            # boss slam telegraph -> dodge out of the circle like a human player
            danger = False
            boss = p['boss']
            if boss and boss['bossState'] == 'windup' and boss.get('slamTarget'):
                lx, ly = p['squad'][0]['x'], p['squad'][0]['y']
                ax, ay = lx - boss['slamTarget']['x'], ly - boss['slamTarget']['y']
                if math.hypot(ax, ay) < boss['slamR'] + 40:
                    lsx, lsy = screen_of(p, lx, ly, W, H)
                    m = math.hypot(ax, ay) or 1
                    sx = lsx + ax / m * 300; sy = lsy + ay / m * 300
                    danger = True
            if not danger:
                # move leader toward nearest enemy (mouse-follow control)
                en = nearest_enemy_to_leader(p)
                if en:
                    sx, sy = screen_of(p, en['x'], en['y'] - 20, W, H)
                    # small orbit offset so pointer is always moving
                    sx += math.cos(step * 0.55) * 26
                    sy += math.sin(step * 0.55) * 20
                else:
                    sx = W / 2 + math.cos(step * 0.18) * 160
                    sy = H / 2 + math.sin(step * 0.18) * 110
            sx = min(max(sx, 70), W - 70); sy = min(max(sy, 110), H - 70)
            await pg.mouse.move(sx, sy)
            if p['slashes'] > 0:
                obs['saw_attack_anim'] += 1
            # boss screenshot
            if p['boss'] and not boss_shot_taken and p['boss']['bossState'] == 'windup':
                await pg.wait_for_timeout(120)
                await pg.screenshot(path=str(SHOTS / f'{tag}_desktop_boss_windup.png'))
                if tag == 'live':
                    await pg.screenshot(path=str(DOWNLOADS / 'snake-proto-live-boss.png'))
                boss_shot_taken = True; obs['boss_shots'] += 1
            # battle screenshot: keep overwriting while the action score improves
            lsy = (p['squad'][0]['y'] - p['camera']['y']) * p['zoom'] + H / 2
            lsx = (p['squad'][0]['x'] - p['camera']['x']) * p['zoom'] + W / 2
            ldx = p['squad'][0]['x'] - obs['leader_start'][0]; ldy = p['squad'][0]['y'] - obs['leader_start'][1]
            obs['max_disp'] = max(obs['max_disp'], round(math.hypot(ldx, ldy)))
            sc = battle_score(p, lsx, lsy)
            if sc > 0 and sc > obs['battle_score'] and (p['wave'] >= 2 or p['runT'] > 6) and obs.get('battle_shots', 0) < 8:
                obs['battle_shots'] = obs.get('battle_shots', 0) + 1
                await take_battle_shot(sc)
            obs['kills_by_wave'][str(p['wave'])] = p['kills']
            obs['gems_by_wave'][str(p['wave'])] = p['gemsCollected']
            await pg.wait_for_timeout(75)

        elif st == 'shop':
            shop_idx += 1
            p = await probe(pg)
            assert p['shopVisible'] and p['offers'] == 4, p
            dom = await pg.evaluate("""() => [...document.querySelectorAll('#shopOffers .offer')].map(o => ({
                name: o.querySelector('.offer-name').textContent,
                btn: o.querySelector('.buy-btn').textContent,
                disabled: o.querySelector('.buy-btn').disabled }))""")
            shop_log = {'wave': p['wave'], 'gold_in': p['gold'], 'hp_in': p['hp'], 'offers': dom, 'buys': [], 'rerolled': False}
            await pg.wait_for_timeout(260)
            if shop_idx == 1:
                await pg.screenshot(path=str(SHOTS / f'{tag}_desktop_shop.png'))
                if tag == 'live':
                    await pg.screenshot(path=str(DOWNLOADS / 'snake-proto-live-shop.png'))
            # buy greedily: match owned 1★ types (esp count 2 -> merge), else cheapest
            rerolled = False
            for _ in range(14):
                p = await probe(pg)
                if p['state'] != 'shop':
                    break
                counts = {}
                for u in p['squad']:
                    if u['star'] == 1:
                        counts[u['type']] = counts.get(u['type'], 0) + 1
                full = len(p['squad']) >= 8
                afford = [o for o in p['offersLeft'] if o['price'] <= p['gold']]
                if full:
                    break
                if not afford:
                    if not rerolled and p['gold'] >= 8 + 30:
                        before = p['gold']
                        await pg.click('#rerollBtn')
                        await pg.wait_for_timeout(280)
                        p_r = await probe(pg)
                        assert p_r['gold'] == before - 8, (before, p_r['gold'])
                        rerolled = True; shop_log['rerolled'] = True
                        continue
                    break
                afford.sort(key=lambda o: (-(counts.get(o['type'], 0)), o['price']))
                o = afford[0]
                before = await probe(pg)
                sel = f'#shopOffers .buy-btn[data-idx="{o["idx"]}"]'
                disabled = await pg.evaluate(f'!!document.querySelector({json.dumps(sel)}).disabled')
                if disabled:
                    break
                await pg.click(sel)
                await pg.wait_for_timeout(260)
                after = await probe(pg)
                shop_log['buys'].append({
                    'type': o['type'], 'price': o['price'], 'gold_before': before['gold'], 'gold_after': after['gold'],
                    'squad_before': len(before['squad']), 'squad_after': len(after['squad']),
                    'merges_before': before['merges'], 'merges_after': after['merges'],
                    'stars': [u['star'] for u in after['squad']],
                })
                obs['merge_events'] = max(obs['merge_events'], after['merges'])
                if after['state'] != 'shop':
                    break
            if shop_idx == 1 and not shop_log['buys']:
                # ensure at least UI responds: click disabled buy & reroll guard
                pass
            p_after = await probe(pg)
            shop_log['gold_out'] = p_after['gold']; shop_log['squad_out'] = [(u['type'], u['star']) for u in p_after['squad']]
            await pg.wait_for_timeout(150)
            await pg.screenshot(path=str(SHOTS / f'{tag}_desktop_shop_after{shop_idx}.png'))
            obs['shops'].append(shop_log)
            await pg.click('#nextWaveBtn')
            await pg.wait_for_timeout(350)
            p_n = await probe(pg)
            assert p_n['state'] == 'playing' and p_n['wave'] == p['wave'] + 1, (p_n['state'], p_n['wave'])

        elif st in ('victory', 'defeat'):
            await pg.wait_for_timeout(350)
            await pg.screenshot(path=str(SHOTS / f'{tag}_desktop_{st}.png'))
            if tag == 'live' and st == 'victory':
                await pg.screenshot(path=str(DOWNLOADS / 'snake-proto-live-victory.png'))
            results['end'] = await probe(pg)
            results['end_dom'] = await pg.evaluate("() => ({title: document.querySelector('#endTitle').textContent, stats: document.querySelector('#endStats').innerText.replace(/\\n/g,' | ')})")
            break
        else:
            await pg.wait_for_timeout(100)

    # movement totals
    p_end = await probe(pg)
    results['desktop'] = {
        'obs': obs, 'final': p_end, 'errors': errs,
        'elapsed': round(time.time() - t_start, 1),
    }
    await b.close()
    return errs


async def play_mobile(pw, base, tag, results):
    errs = []
    b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'])
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                              user_agent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36')
    pg = await ctx.new_page()
    pg.on('console', lambda m: errs.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    W, H = 390, 844
    await pg.goto(base + 'snake-proto.html')
    await pg.wait_for_function('window.__snakeProbe && window.__snakeProbe().ready === true', timeout=25000)
    await pg.wait_for_timeout(250)
    await pg.screenshot(path=str(SHOTS / f'{tag}_mobile_title.png'))
    await pg.tap('#startBtn')
    await pg.wait_for_timeout(350)
    p = await probe(pg)
    assert p['state'] == 'playing', p['state']

    cdp = await ctx.new_cdp_session(pg)
    OX, OY = 96, 660

    async def touch(kind, x=None, y=None):
        pts = [] if kind == 'touchEnd' else [{'x': float(x), 'y': float(y), 'id': 1, 'radiusX': 8, 'radiusY': 8, 'force': 1}]
        await cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': pts})

    obs = {'moved_px': 0, 'max_disp': 0, 'touch_seen': False, 'max_squad': 1, 'saw_attack': 0, 'kills': 0, 'gems': 0,
           'battle_shot': False, 'battle_score': -1, 'buy': None, 'gap': None}
    t0 = time.time(); step = 0
    await touch('touchStart', OX, OY)
    start = None
    battle_taken = False
    shop_done = False

    while time.time() - t0 < 150:
        step += 1
        p = await probe(pg)
        st = p['state']
        if p['touchActive']:
            obs['touch_seen'] = True
        if p['avgGap'] is not None:
            obs['gap'] = p['avgGap']
        obs['max_squad'] = max(obs['max_squad'], len(p['squad']))
        if st == 'playing':
            if start is None:
                start = (p['squad'][0]['x'], p['squad'][0]['y'])
            en = nearest_enemy_to_leader(p)
            lx, ly = p['squad'][0]['x'], p['squad'][0]['y']
            boss = p['boss']
            danger = False
            if boss and boss['bossState'] == 'windup' and boss.get('slamTarget'):
                ax, ay = lx - boss['slamTarget']['x'], ly - boss['slamTarget']['y']
                if math.hypot(ax, ay) < boss['slamR'] + 40:
                    m = math.hypot(ax, ay) or 1
                    tx = OX + ax / m * 56; ty = OY + ay / m * 56
                    danger = True
            if not danger:
                if en:
                    sx, sy = screen_of(p, en['x'], en['y'] - 20, W, H)
                    lsx, lsy = screen_of(p, lx, ly, W, H)
                    dx, dy = sx - lsx, sy - lsy
                    m = math.hypot(dx, dy) or 1
                    tx = OX + dx / m * 56; ty = OY + dy / m * 56
                else:
                    tx = OX + math.cos(step * 0.3) * 45; ty = OY + math.sin(step * 0.3) * 45
            await touch('touchMove', min(max(tx, 8), W - 8), min(max(ty, 120), H - 8))
            if p['slashes'] > 0:
                obs['saw_attack'] += 1
            obs['kills'] = max(obs['kills'], p['kills'])
            obs['gems'] = max(obs['gems'], p['gemsCollected'])
            lsy = (p['squad'][0]['y'] - p['camera']['y']) * p['zoom'] + H / 2
            if start:
                obs['max_disp'] = max(obs['max_disp'], round(math.hypot(lx - start[0], ly - start[1])))
            msc = -1
            if len(p['enemies']) >= 2 and (p['slashes'] > 0 or p['pops'] > 0) and 170 < lsy < H - 190 and start:
                near_d = min(math.hypot(e['x'] - lx, e['y'] - ly) for e in p['enemies'])
                if near_d > 70:   # enemies not stacked on top of the leader sprite
                    msc = min(len(p['enemies']), 5) * 2 + min(p['slashes'], 3) * 3 + min(p['pops'], 3) * 2 + (3 if p['gems'] > 0 else 0)
            if msc > 0 and msc > obs['battle_score'] and obs.get('battle_shots', 0) < 8:
                obs['battle_shots'] = obs.get('battle_shots', 0) + 1
                await pg.wait_for_timeout(40)
                await pg.screenshot(path=str(SHOTS / f'{tag}_mobile_battle.png'))
                if tag == 'live':
                    await pg.screenshot(path=str(DOWNLOADS / 'snake-proto-live-mobile.png'))
                battle_taken = True; obs['battle_shot'] = True; obs['battle_score'] = msc
            await pg.wait_for_timeout(80)
        elif st == 'shop':
            await touch('touchEnd')
            await pg.wait_for_timeout(300)
            p = await probe(pg)
            await pg.screenshot(path=str(SHOTS / f'{tag}_mobile_shop.png'))
            # tap the first affordable buy button (prefer owned type)
            counts = {}
            for u in p['squad']:
                if u['star'] == 1:
                    counts[u['type']] = counts.get(u['type'], 0) + 1
            afford = [o for o in p['offersLeft'] if o['price'] <= p['gold']]
            if afford:
                afford.sort(key=lambda o: (-(counts.get(o['type'], 0)), o['price']))
                o = afford[0]
                before = await probe(pg)
                await pg.tap(f'#shopOffers .buy-btn[data-idx="{o["idx"]}"]')
                await pg.wait_for_timeout(320)
                after = await probe(pg)
                obs['buy'] = {'type': o['type'], 'price': o['price'], 'squad_before': len(before['squad']), 'squad_after': len(after['squad']),
                              'gold_before': before['gold'], 'gold_after': after['gold'], 'merges_before': before['merges'], 'merges_after': after['merges']}
                await pg.screenshot(path=str(SHOTS / f'{tag}_mobile_shop_after.png'))
            await pg.tap('#nextWaveBtn')
            await pg.wait_for_timeout(400)
            p2 = await probe(pg)
            obs['next_wave_state'] = p2['state']; obs['next_wave'] = p2['wave']
            shop_done = True
            break
        elif st in ('victory', 'defeat'):
            break
        else:
            await pg.wait_for_timeout(100)
    try:
        await touch('touchEnd')
    except Exception:
        pass
    if start:
        p_end = await probe(pg)
        obs['moved_px'] = round(math.hypot(p_end['squad'][0]['x'] - start[0], p_end['squad'][0]['y'] - start[1]))
    obs['moved_from_start'] = start
    results['mobile'] = {'obs': obs, 'final': await probe(pg), 'errors': errs, 'elapsed': round(time.time() - t0, 1)}
    await b.close()
    return errs


async def main():
    base = sys.argv[1] if len(sys.argv) > 1 else (REPO / '').as_uri()
    if not base.endswith('/'):
        base += '/'
    if base.startswith('/'):
        base = Path(base).as_uri() + '/'
    tag = 'local'
    if '--tag' in sys.argv:
        tag = sys.argv[sys.argv.index('--tag') + 1]
    desktop_only = '--desktop-only' in sys.argv
    mobile_only = '--mobile-only' in sys.argv
    results = {'base': base, 'tag': tag}
    async with async_playwright() as pw:
        if not mobile_only:
            de = await play_desktop(pw, base, tag, results)
            print('DESKTOP ERRORS:', de[:10])
        if not desktop_only:
            me = await play_mobile(pw, base, tag, results)
            print('MOBILE ERRORS:', me[:10])
    out = SHOTS / f'qa_report_{tag}.json'
    out.write_text(json.dumps(results, ensure_ascii=False, indent=2))
    # compact summary
    download = results.get('desktop', {})
    d = download.get('obs', {})
    print(json.dumps({
        'tag': tag, 'base': base,
        'desktop_end': results.get('end', {}).get('state'),
        'desktop_dom': results.get('end_dom'),
        'desktop_wave': results.get('end', {}).get('wave'),
        'desktop_kills': results.get('end', {}).get('kills'),
        'desktop_gems': results.get('end', {}).get('gemsCollected'),
        'desktop_merges': results.get('end', {}).get('merges'),
        'desktop_squad_end': results.get('end', {}).get('squad'),
        'desktop_shop_buys': [len(s['buys']) for s in d.get('shops', [])],
        'desktop_rerolled': [s['rerolled'] for s in d.get('shops', [])],
        'key_test': d.get('key_test'),
        'gaps': [d.get('min_gap'), d.get('max_gap')],
        'slashes_max': d.get('slashes_max'), 'pops_max': d.get('pops_max'),
        'battle_shot_wave': d.get('battle_shot_wave'),
        'desktop_elapsed': download.get('elapsed'),
        'desktop_errors': download.get('errors', [])[:10],
        'mobile': results.get('mobile', {}).get('obs'),
        'mobile_errors': results.get('mobile', {}).get('errors', [])[:10],
        'report': str(out),
    }, ensure_ascii=False, indent=1))


asyncio.run(main())
