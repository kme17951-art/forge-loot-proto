#!/usr/bin/env python3
"""Small live QA: verify shop reroll (8 gold, new offers) + main game index.html still loads clean.

Usage: python3 qa/snake_proto_reroll_qa.py <base_url>
"""
import asyncio, json, math, os, sys, time
from pathlib import Path

os.environ['LD_LIBRARY_PATH'] = '/workspace/tmp/sysroot/usr/lib/x86_64-linux-gnu:/workspace/tmp/sysroot/lib/x86_64-linux-gnu'
CHROME = '/workspace/tmp/chrome/chrome-headless-shell-linux64/chrome-headless-shell'
from playwright.async_api import async_playwright

REPO = Path('/workspace/work/forge-loot-proto')
SHOTS = REPO / 'qa' / 'snake_shots'


async def main():
    base = sys.argv[1] if len(sys.argv) > 1 else 'https://kme17951-art.github.io/forge-loot-proto/'
    if not base.endswith('/'):
        base += '/'
    out = {}
    errs = []
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, device_scale_factor=1)
        pg = await ctx.new_page()
        pg.on('console', lambda m: errs.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        W, H = 1280, 800
        # 1) main game untouched sanity
        await pg.goto(base + 'index.html')
        await pg.wait_for_timeout(1200)
        out['index_ok'] = await pg.evaluate("({canvas: !!document.querySelector('#game'), title: document.title})")
        await pg.goto(base + 'snake-proto.html')
        await pg.wait_for_function('window.__snakeProbe && window.__snakeProbe().ready === true', timeout=25000)
        await pg.click('#startBtn')
        await pg.wait_for_timeout(300)
        t0 = time.time(); step = 0
        while time.time() - t0 < 70:
            step += 1
            p = await pg.evaluate('window.__snakeProbe()')
            if p['state'] == 'shop':
                break
            en = None
            if p['enemies'] and p['squad']:
                lx, ly = p['squad'][0]['x'], p['squad'][0]['y']
                en = min(p['enemies'], key=lambda e: (e['x'] - lx) ** 2 + (e['y'] - ly) ** 2)
            if en:
                sx = (en['x'] - p['camera']['x']) * p['zoom'] + W / 2 + math.cos(step * 0.5) * 24
                sy = (en['y'] - p['camera']['y']) * p['zoom'] + H / 2 + math.sin(step * 0.5) * 18
            else:
                sx = W / 2 + math.cos(step * 0.2) * 150; sy = H / 2 + math.sin(step * 0.2) * 100
            await pg.mouse.move(min(max(sx, 60), W - 60), min(max(sy, 110), H - 70))
            await pg.wait_for_timeout(70)
        p = await pg.evaluate('window.__snakeProbe()')
        assert p['state'] == 'shop', p['state']
        offers_before = [(o['type'], o['price']) for o in p['offersList']]
        gold_before = p['gold']
        btn_disabled_before = await pg.evaluate("document.querySelector('#rerollBtn').disabled")
        await pg.click('#rerollBtn')
        await pg.wait_for_timeout(350)
        p2 = await pg.evaluate('window.__snakeProbe()')
        offers_after = [(o['type'], o['price']) for o in p2['offersList']]
        out['reroll'] = {
            'gold_before': gold_before, 'gold_after': p2['gold'], 'cost': gold_before - p2['gold'],
            'offers_before': offers_before, 'offers_after': offers_after,
            'changed': offers_before != offers_after, 'btn_disabled_before': btn_disabled_before,
            'shop_still_open': p2['state'] == 'shop',
            'gold_dom': await pg.evaluate("document.querySelector('#shopGold').textContent"),
        }
        await pg.screenshot(path=str(SHOTS / 'live_shop_rerolled.png'))
        # disabled-state check: buy until gold < 8 -> reroll disabled
        for _ in range(6):
            p3 = await pg.evaluate('window.__snakeProbe()')
            aff = [o for o in p3['offersLeft'] if o['price'] <= p3['gold']]
            if not aff:
                break
            aff.sort(key=lambda o: o['price'])
            await pg.click(f'#shopOffers .buy-btn[data-idx="{aff[0]["idx"]}"]')
            await pg.wait_for_timeout(240)
        p4 = await pg.evaluate('window.__snakeProbe()')
        out['reroll_after_spend'] = {
            'gold': p4['gold'], 'disabled': await pg.evaluate("document.querySelector('#rerollBtn').disabled"),
            'squad': [(u['type'], u['star']) for u in p4['squad']], 'state': p4['state'],
        }
        await pg.click('#nextWaveBtn')
        await pg.wait_for_timeout(350)
        out['after_next'] = (await pg.evaluate('window.__snakeProbe()'))['state']
        await b.close()
    out['errors'] = errs
    print(json.dumps(out, ensure_ascii=False, indent=1))
    (SHOTS / 'qa_reroll_live.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))


asyncio.run(main())
