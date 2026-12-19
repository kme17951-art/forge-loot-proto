import quickjs, json, os, sys, traceback

BASE = "/workspace/work/forge-loot-proto"

STUB = r"""
// ---- minimal DOM/canvas stub ----
const __errors = [];
const __raf = [];
function __mkctx() {
  const grad = { addColorStop() {} };
  const c = {
    canvas: null, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
    font: '10px sans-serif', textAlign: 'left', textBaseline: 'top',
    globalCompositeOperation: 'source-over', imageSmoothingEnabled: true,
    save(){}, restore(){}, translate(){}, rotate(){}, scale(){}, setTransform(){},
    fillRect(){}, strokeRect(){}, clearRect(){}, fill(){}, stroke(){},
    beginPath(){}, closePath(){}, moveTo(){}, lineTo(){}, arc(){}, ellipse(){}, rect(){},
    drawImage(){}, fillText(){}, strokeText(){}, measureText(s){ return { width: String(s).length * 6 }; },
    createRadialGradient(){ return grad; }, createLinearGradient(){ return grad; },
    createPattern(){ return null; }, putImageData(){}, getImageData(w,h){ return { data: new Uint8ClampedArray(4) }; },
    quadraticCurveTo(){}, bezierCurveTo(){}, clip(){}, setLineDash(){}
  };
  return c;
}
function __mkcanvas() {
  const el = {
    width: 300, height: 150, style: {},
    getContext(){ return this.__ctx || (this.__ctx = __mkctx()); },
    addEventListener(t, f){ (this.__ev = this.__ev || {})[t] = f; },
    removeEventListener(){}, getBoundingClientRect(){ return { left: 0, top: 0, width: this.width, height: this.height }; },
    appendChild(){}, setAttribute(){}, focus(){}
  };
  return el;
}
const document = {
  readyState: 'complete',
  title: 'test',
  body: { appendChild(){}, style: {}, addEventListener(){}, classList: { add(){}, remove(){} } },
  documentElement: { style: {} },
  getElementById(id) { return id === 'game' ? (globalThis.__gameCanvas = globalThis.__gameCanvas || __mkcanvas()) : __mkcanvas(); },
  createElement(tag) { return tag === 'canvas' ? __mkcanvas() : __mkcanvas(); },
  querySelector(){ return null; },
  addEventListener(){}, removeEventListener(){},
  fonts: { ready: Promise.resolve ? null : null }
};
const __store = {};
const localStorage = {
  getItem(k){ return Object.prototype.hasOwnProperty.call(__store, k) ? __store[k] : null; },
  setItem(k, v){ __store[k] = String(v); },
  removeItem(k){ delete __store[k]; }
};
const __listeners = {};
const window = {
  innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
  addEventListener(t, f){ (__listeners[t] = __listeners[t] || []).push(f); },
  removeEventListener(){}, requestAnimationFrame(f){ __raf.push(f); return __raf.length; },
  matchMedia(){ return { matches: false, addListener(){}, addEventListener(){} }; },
  location: { href: 'file:///index.html', search: '' },
  localStorage, document
};
window.window = window;
const globalThisAlias = window;
function requestAnimationFrame(f){ __raf.push(f); return __raf.length; }
function setTimeout(f, t){ return 0; }
function clearTimeout(){}
function alert(){}
const performance = { now(){ return __now; } };
let __now = 0;
const navigator = { userAgent: 'quickjs-test', maxTouchPoints: 0 };
const AudioContext = undefined;
"""

HARNESS = r"""
function __step(frames, dtms) {
  for (let i = 0; i < frames; i++) {
    __now += (dtms || 16.7);
    const cbs = __raf.splice(0, __raf.length);
    for (const cb of cbs) {
      try { cb(__now); } catch (e) { __errors.push('RAF: ' + (e && e.stack ? e.stack : e)); }
    }
  }
}
function __click(id) {
  const b = (typeof uiHot !== 'undefined' ? uiHot : []).find(b => b.id === id);
  if (!b) return 'nohit:' + id;
  try { onUIClick(b); } catch (e) { return 'ERR:' + e; }
  return 'ok';
}
function __clickXY(x, y) {
  const b = hitUI(x, y);
  if (!b) return 'nohit';
  try { onUIClick(b); return 'ok:' + b.id; } catch (e) { return 'ERR:' + e; }
}
"""

def run(script_extra="", viewport=(1280, 800), frames=0):
    ctx = quickjs.Context()
    ctx.set_memory_limit(512 * 1024 * 1024)
    ctx.set_time_limit(60)
    ctx.eval(STUB)
    ctx.eval("window.innerWidth=%d; window.innerHeight=%d;" % viewport)
    for f in ["js/audio.js", "js/sprites.js", "js/art.js", "js/data.js", "js/rig.js", "js/game.js", "js/ui.js"]:
        code = open(os.path.join(BASE, f), encoding="utf-8").read()
        try:
            ctx.eval(code)
        except Exception as e:
            print("LOAD FAIL", f, e)
            raise
    ctx.eval(HARNESS)
    ctx.eval("__step(2);")
    return ctx

if __name__ == "__main__":
    ctx = run()
    out = ctx.eval("JSON.stringify({state:G.state, w:V.w, h:V.h, scale:V.scale, errs:__errors})")
    print(out)
