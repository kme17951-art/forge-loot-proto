#!/usr/bin/env python3
"""Facing-flip telemetry + attack motion capture QA for snake-proto.html.

Opens snake-proto.html?squad=redsword,cat,mage,knight, plays with the mouse-chase bot,
samples facing every animation frame (in-page rAF) and reports flips/sec per hero,
attack-lock violations, captures per-hero attack frame sequences (canvas pixels) and
a rich live battle screenshot, then composes an attack-motion strip.

Usage:
  python3 qa/snake_proto_facing_qa.py <base_url> [--tag live|local] [--seconds 80]
      [--strip downloads/snake-proto-atk-fix.png] [--battle downloads/snake-proto-live-battle-v2.png]
"""
import asyncio, base64, json, math, os, sys, time
from pathlib import Path

os.environ['LD_LIBRARY_PATH'] = '/workspace/tmp/sysroot/usr/lib/x86_64-linux-gnu:/workspace/tmp/sysroot/lib/x86_64-linux-gnu'
CHROME = '/workspace/tmp/chrome/chrome-headless-shell-linux64/chrome-headless-shell'
from playwright.async_api import async_playwright

ROOT = Path('/workspace')
REPO = ROOT / 'work/forge-loot-proto'
SHOTS = REPO / 'qa' / 'snake_shots'
SHOTS.mkdir(parents=True, exist_ok=True)
DOWNLOADS = ROOT / 'downloads'
TYPES = ['redsword', 'cat', 'mage', 'knight']
HERO_KO = {'redsword': '붉은 검사', 'cat': '도적냥', 'mage': '화염 법사', 'knight': '철벽 기사'}
FONT = '/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf'


def screen_of(p, wx, wy, w, h):
    return ((wx - p['camera']['x']) * p['zoom'] + w / 2, (wy - p['camera']['y']) * p['zoom'] + h / 2)


def nearest_enemy_to_leader(p):
    sq = p['squad']
    if not sq or not p['enemies']:
        return None
    lx, ly = sq[0]['x'], sq[0]['y']
    return min(p['enemies'], key=lambda e: (e['x'] - lx) ** 2 + (e['y'] - ly) ** 2)


async def probe(pg):
    return await pg.evaluate('window.__snakeProbe()')


async def grab_canvas_clip(pg, x0, y0, cw, ch):
    data = await pg.evaluate(
        """([x0,y0,cw,ch]) => {
            const cv = document.querySelector('#game');
            const d = window.devicePixelRatio || 1;
            const c2 = document.createElement('canvas'); c2.width = cw; c2.height = ch;
            const x = c2.getContext('2d');
            x.fillStyle = '#14101f'; x.fillRect(0, 0, cw, ch);
            x.drawImage(cv, x0 * d, y0 * d, cw * d, ch * d, 0, 0, cw, ch);
            return c2.toDataURL('image/png');
        }""", [x0, y0, cw, ch])
    return base64.b64decode(data.split(',', 1)[1])


async def capture_attack(pg, hero_type, W, H, outdir, n_frames=13, gap_ms=18):
    outdir.mkdir(parents=True, exist_ok=True)
    meta = []
    cw, ch = 250, 230
    t0 = time.time()
    for i in range(n_frames):
        p = await probe(pg)
        us = [s for s in p['squad'] if s['type'] == hero_type]
        if not us:
            break
        su = us[0]
        sx, sy = screen_of(p, su['x'], su['y'], W, H)
        x0 = int(max(0, min(W - cw, sx - cw / 2)))
        y0 = int(max(0, min(H - ch, sy - ch * 0.62)))
        png = await grab_canvas_clip(pg, x0, y0, cw, ch)
        (outdir / f'{hero_type}_{i:02d}.png').write_bytes(png)
        meta.append({'i': i, 'atkAnim': su.get('atkAnim'), 'atkDur': su.get('atkDur'), 'facing': su.get('facing'),
                     'state': p['state'], 'dt': round((time.time() - t0) * 1000)})
        await pg.wait_for_timeout(gap_ms)
    return meta


def analyze(samples, types):
    """facing flips per type over playing time, attack-lock violations, rapid-oscillation windows."""
    out = {t: {'flips': 0, 'play_s': 0.0, 'atk_lock_violations': 0, 'flips_while_atk': 0, 'mid_anim_flips': 0,
               'rapid_windows': 0, 'max_flips_1s': 0, 'seen': 0} for t in types}
    by_type = {t: [] for t in types}
    prev_by_type = {}
    for s in samples:
        for u in s['sq']:
            t = u['t']
            if t not in by_type:
                continue
            by_type[t].append((s['rt'], s['st'], u))
    for t in types:
        seq = by_type[t]
        prev = None
        flip_times = []
        for (rt, st, u) in seq:
            out[t]['seen'] += 1
            if prev is not None:
                prt, pst, pu = prev
                if pst == 'playing' and st == 'playing':
                    out[t]['play_s'] += max(0.0, rt - prt)
                    if u['f'] != pu['f']:
                        out[t]['flips'] += 1
                        flip_times.append(rt)
                        if pu.get('atk', 0) or (pu.get('lock') or 0) > 0:
                            out[t]['atk_lock_violations'] += 1
                        if pu.get('atk', 0):
                            out[t]['flips_while_atk'] += 1
                        if pu.get('atk', 0) and u.get('atk', 0):
                            out[t]['mid_anim_flips'] += 1
            prev = (rt, st, u)
        # rapid windows: 0.5s window with >=2 flips
        rapid = 0
        rapid_last = -999.0
        j = 0
        for i in range(len(flip_times)):
            while flip_times[i] - flip_times[j] > 0.5:
                j += 1
            if i - j + 1 >= 2:
                if not rapid or flip_times[i] - rapid_last >= 0.5:
                    rapid += 1
                    rapid_last = flip_times[i]
        out[t]['rapid_windows'] = rapid
        k = 0
        mx = 0
        for i in range(len(flip_times)):
            while flip_times[i] - flip_times[k] > 1.0:
                k += 1
            mx = max(mx, i - k + 1)
        out[t]['max_flips_1s'] = mx
        ps = out[t]['play_s'] or 1e-6
        out[t]['flips_per_sec'] = round(out[t]['flips'] / ps, 3)
        out[t]['play_s'] = round(out[t]['play_s'], 1)
    return out


def compose_strip(capture_dirs, meta_by_type, out_path, cols=13, scale=1.0):
    from PIL import Image, ImageDraw, ImageFont
    rows = []
    for t in TYPES:
        d = capture_dirs.get(t)
        if not d or not d.exists():
            continue
        files = sorted(d.glob(f'{t}_*.png'))
        if not files:
            continue
        rows.append((t, files))
    if not rows:
        print('no attack frames captured — skip strip')
        return None
    im0 = Image.open(rows[0][1][0])
    fw, fh = im0.size
    fw2, fh2 = int(fw * scale), int(fh * scale)
    pad, top, label_w = 6, 44, 132
    ncols = max(len(f) for _, f in rows)
    W = label_w + ncols * (fw2 + pad) + pad
    H = top + len(rows) * (fh2 + pad) + pad + 26
    canvas = Image.new('RGB', (W, H), (18, 14, 30))
    dr = ImageDraw.Draw(canvas)
    try:
        f_title = ImageFont.truetype(FONT, 22)
        f_lab = ImageFont.truetype(FONT, 20)
        f_sm = ImageFont.truetype(FONT, 13)
    except Exception:
        f_title = f_lab = f_sm = ImageFont.load_default()
    dr.text((pad + 4, 8), '스네이크 분대 — 공격 모션 3단 연속 프레임 (선딜 수축 → 돌진/반동 → 탄성 복귀)', font=f_title, fill=(255, 220, 120))
    for r, (t, files) in enumerate(rows):
        y = top + r * (fh2 + pad)
        dr.text((8, y + fh2 // 2 - 26), HERO_KO.get(t, t), font=f_lab, fill=(255, 255, 255))
        dr.text((8, y + fh2 // 2 - 2), t, font=f_sm, fill=(170, 160, 210))
        for c, fp in enumerate(files[:ncols]):
            im = Image.open(fp).convert('RGB')
            if im.size != (fw, fh):
                im = im.resize((fw, fh))
            if scale != 1.0:
                im = im.resize((fw2, fh2))
            x = label_w + pad + c * (fw2 + pad)
            canvas.paste(im, (x, y))
            dr.rectangle([x - 1, y - 1, x + fw2, y + fh2], outline=(70, 58, 110))
    dr.text((pad + 4, H - 22), '각 칸 = 약 30~60ms 간격 캡처 · 라이브 실전투 캔버스 픽셀', font=f_sm, fill=(150, 140, 190))
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path)
    print('strip saved:', out_path, canvas.size)
    return out_path


async def main():
    args = sys.argv[1:]
    base = args[0] if args and not args[0].startswith('--') else (REPO / '').as_uri()
    if not base.endswith('/'):
        base += '/'
    if base.startswith('/'):
        base = Path(base).as_uri() + '/'
    tag = args[args.index('--tag') + 1] if '--tag' in args else 'local'
    seconds = float(args[args.index('--seconds') + 1]) if '--seconds' in args else 80.0
    strip_path = args[args.index('--strip') + 1] if '--strip' in args else None
    battle_path = args[args.index('--battle') + 1] if '--battle' in args else None
    if strip_path and not os.path.isabs(strip_path):
        strip_path = str(ROOT / strip_path)
    if battle_path and not os.path.isabs(battle_path):
        battle_path = str(ROOT / battle_path)
    shoot_strip = '--no-strip' not in args

    errs = []
    results = {'base': base, 'tag': tag}
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'])
        W, H = 1440, 900
        ctx = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1)
        pg = await ctx.new_page()
        pg.on('console', lambda m: errs.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        url = base + 'snake-proto.html?squad=' + ','.join(TYPES)
        await pg.goto(url)
        await pg.wait_for_function('window.__snakeProbe && window.__snakeProbe().ready === true', timeout=25000)
        await pg.wait_for_timeout(250)
        await pg.click('#startBtn')
        await pg.wait_for_timeout(200)

        await pg.evaluate("""() => {
            window.__fq = { samples: [], on: true, errs: 0 };
            const tick = () => {
                if (!window.__fq.on) return;
                try {
                    const p = window.__snakeProbe();
                    window.__fq.samples.push({ rt: p.runT, st: p.state, w: p.wave,
                        sq: p.squad.map(u => ({ t: u.type, f: u.facing, flips: u.flips, atk: u.atkAnim > 0 ? 1 : 0, lock: u.faceLock || 0 })) });
                } catch (e) { window.__fq.errs++; }
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        }""")

        cap_dirs = {}
        meta_by_type = {}
        captured = set()
        t_start = time.time()
        step = 0
        battle_score = -1
        battle_shot_taken = False
        shots = {'battle': 0}
        last_states = []
        shop_clicks = 0

        while time.time() - t_start < seconds:
            step += 1
            p = await probe(pg)
            st = p['state']
            last_states.append(st)
            if st == 'playing':
                hero_t = p['runT']
                # --- attack capture: fire when a hero just started an attack ---
                for u in p['squad']:
                    if u['type'] in captured:
                        continue
                    dur = u.get('atkDur') or 0.3
                    if u.get('atkAnim', 0) >= dur * 0.86 and (u.get('faceLock') is None or u.get('faceLock', 0) > 0.3):
                        captured.add(u['type'])
                        d = SHOTS / f'atkfix_{tag}' / u['type']
                        meta = await capture_attack(pg, u['type'], W, H, d)
                        cap_dirs[u['type']] = d
                        meta_by_type[u['type']] = meta
                        print(f'captured attack frames: {u["type"]} ({len(meta)} frames, {meta[-1]["dt"] if meta else 0}ms)')
                        p = await probe(pg)
                        if p['state'] != 'playing':
                            break

                # --- drive leader toward nearest enemy with orbit (mouse-follow) ---
                en = nearest_enemy_to_leader(p)
                if en:
                    sx, sy = screen_of(p, en['x'], en['y'] - 20, W, H)
                    sx += math.cos(step * 0.55) * 26
                    sy += math.sin(step * 0.55) * 20
                else:
                    sx = W / 2 + math.cos(step * 0.18) * 160
                    sy = H / 2 + math.sin(step * 0.18) * 110
                sx = min(max(sx, 70), W - 70); sy = min(max(sy, 110), H - 70)
                await pg.mouse.move(sx, sy)

                # --- live battle screenshot candidate ---
                if st == 'playing':
                    lx, ly = p['squad'][0]['x'], p['squad'][0]['y']
                    lsx, lsy = screen_of(p, lx, ly, W, H)
                    vis = 0
                    for e in p['enemies']:
                        ex, ey = screen_of(p, e['x'], e['y'], W, H)
                        if 90 < ex < W - 90 and 130 < ey < H - 90:
                            vis += 1
                    any_atk = any(u.get('atkAnim', 0) > 0 for u in p['squad'])
                    if (len(p['squad']) >= 4 and vis >= 2 and (p['slashes'] > 0 or p['shots'] > 0 or p['pops'] > 0)
                            and 280 < lsx < W - 280 and 220 < lsy < H - 200):
                        sc = len(p['squad']) * 3 + min(vis, 6) * 2 + min(p['slashes'], 4) * 5 + min(p['shots'], 2) * 4 + (6 if any_atk else 0) + min(p['parts'], 80) * 0.04
                        if p['wave'] >= 2:
                            sc += 3
                        if p['slashes'] == 0 and p['shots'] == 0:
                            sc -= 8
                        if sc > battle_score and (time.time() - shots.get('battle_t', 0) > 0.8):
                            battle_score = sc
                            shots['battle'] += 1; shots['battle_t'] = time.time()
                            await pg.screenshot(path=str(SHOTS / f'{tag}_facing_battle.png'))
                            if battle_path:
                                await pg.screenshot(path=str(DOWNLOADS / Path(battle_path).name))
                            battle_shot_taken = True
                await pg.wait_for_timeout(45)
            elif st == 'shop':
                await pg.wait_for_timeout(250)
                try:
                    await pg.click('#nextWaveBtn')
                    shop_clicks += 1
                except Exception:
                    pass
                await pg.wait_for_timeout(300)
            elif st in ('victory', 'defeat'):
                await pg.wait_for_timeout(300)
                if len(captured) < 4 and time.time() - t_start < seconds - 15:
                    # try one more run for missing captures
                    try:
                        await pg.click('#retryBtn')
                        await pg.wait_for_timeout(350)
                        continue
                    except Exception:
                        pass
                break
            else:
                await pg.wait_for_timeout(80)

        samples = await pg.evaluate("() => { window.__fq.on = false; return window.__fq.samples; }")
        fq_errs = await pg.evaluate("() => window.__fq.errs")
        results['metrics'] = analyze(samples, TYPES)
        results['errors'] = errs
        results['sampler_errors'] = fq_errs
        results['samples'] = len(samples)
        results['captured'] = sorted(captured)
        results['battle_shot'] = battle_shot_taken
        results['battle_score'] = battle_score
        results['shop_clicks'] = shop_clicks
        results['elapsed'] = round(time.time() - t_start, 1)
        try:
            results['final'] = await probe(pg)
        except Exception:
            pass
        await b.close()

    if shoot_strip:
        out = strip_path or (str(DOWNLOADS / 'snake-proto-atk-fix.png') if tag == 'live' else str(SHOTS / f'atkfix_{tag}.png'))
        compose_strip(cap_dirs, meta_by_type, out)
        results['strip'] = out
    # strip large samples before writing report
    rep = {k: v for k, v in results.items() if k not in ('final',)}
    outj = SHOTS / f'facing_report_{tag}.json'
    outj.write_text(json.dumps(rep, ensure_ascii=False, indent=2))
    print(json.dumps({
        'tag': tag, 'base': base, 'elapsed': results['elapsed'], 'samples': results['samples'],
        'metrics': results['metrics'], 'captured': results['captured'], 'battle_shot': results['battle_shot'],
        'battle_score': round(battle_score, 1), 'errors': errs[:6], 'sampler_errors': fq_errs,
        'report': str(outj),
    }, ensure_ascii=False, indent=1))


asyncio.run(main())
