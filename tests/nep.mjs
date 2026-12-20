// Nep-omgeving voor de tests: linkedom, een nep-MapLibre en lokale data. Gebruikt door rook.mjs en schema.mjs.
import fs from 'fs';
import { parseHTML } from 'linkedom';
const { window, document } = parseHTML(fs.readFileSync('index.html', 'utf8'));
const fouten = [], noop = () => {};
const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const ctxStub = new Proxy({}, { get: (t, k) => k in t ? t[k] : (k === 'measureText' ? () => ({ width: 10 }) : /create.*Gradient|createPattern/.test(k) ? () => ({ addColorStop: noop }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop), set: (t, k, v) => (t[k] = v, true) });
window.HTMLCanvasElement.prototype.getContext = () => ctxStub;
window.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 1200, height: 800, left: 0, top: 0 });
window.HTMLElement.prototype.setPointerCapture = noop;
// linkedom: <select>.value werkt niet; nabootsen via het selected-attribuut
Object.defineProperty((window.HTMLSelectElement || window.HTMLElement).prototype, 'value', { configurable: true,
  get() { if (this.tagName !== 'SELECT') return this.getAttribute('value') ?? ''; const o = this.querySelector('option[selected]') || this.querySelector('option'); return o ? (o.getAttribute('value') ?? o.textContent) : ''; },
  set(v) { if (this.tagName !== 'SELECT') return this.setAttribute('value', v); for (const o of this.querySelectorAll('option')) o.toggleAttribute('selected', (o.getAttribute('value') ?? o.textContent) === String(v)); } });
Object.assign(window.HTMLElement.prototype, {
  showModal() { this.open = true; this.setAttribute('open', ''); }, close() { this.open = false; this.removeAttribute('open'); } });

// nep-MapLibre: web-mercator met 512-pixeltegels, 1200x800 beeld
const W = 1200, H = 800;
class FakeMap {
  constructor(o) { globalThis.__map = this; this.c = { lng: o.center[0], lat: o.center[1] }; this.z = o.zoom; this.h = {}; this.src = {}; this.lagen = [];
    this.touchZoomRotate = { disableRotation: noop }; setTimeout(() => this.vuur('load'), 20); }
  on(e, f) { (this.h[e] ||= []).push(f); } off() {} once(e, f) { this.on(e, f); }
  vuur(e, a = {}) { for (const f of this.h[e] || []) try { f(a); } catch (x) { fouten.push(`map.${e}: ${x.stack}`); } }
  wm(lng, lat) { const s = 512 * 2 ** this.z; const y = Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); return [(lng + 180) / 360 * s, (1 - y / Math.PI) / 2 * s]; }
  project(ll) { const [lng, lat] = Array.isArray(ll) ? ll : [ll.lng, ll.lat]; const [x, y] = this.wm(lng, lat), [cx, cy] = this.wm(this.c.lng, this.c.lat); return { x: x - cx + W / 2, y: y - cy + H / 2 }; }
  unproject([px, py]) { const s = 512 * 2 ** this.z, [cx, cy] = this.wm(this.c.lng, this.c.lat); const x = cx + px - W / 2, y = cy + py - H / 2;
    return { lng: x / s * 360 - 180, lat: (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * y / s))) - Math.PI / 2) * 180 / Math.PI }; }
  getCenter() { return this.c; } getZoom() { return this.z; } getBounds() { const a = this.unproject([0, H]), b = this.unproject([W, 0]); return { getWest: () => a.lng, getSouth: () => a.lat, getEast: () => b.lng, getNorth: () => b.lat }; }
  easeTo(o) { if (o.center) this.c = { lng: o.center[0], lat: o.center[1] }; if (o.zoom != null) this.z = o.zoom; setTimeout(() => this.vuur('moveend'), 1); }
  jumpTo(o) { this.easeTo(o); } flyTo(o) { this.easeTo(o); }
  getSource(id) { return this.src[id]; } addSource(id, s) { if (this.src[id]) throw new Error('bron bestaat al: ' + id); this.src[id] = { ...s, setData(d) { this.data = d; }, setCoordinates: noop }; }
  removeSource(id) { delete this.src[id]; }
  getLayer(id) { return this.lagen.find(l => l.id === id); }
  addLayer(l, voor) { if (this.getLayer(l.id)) throw new Error('laag bestaat al: ' + l.id); if (l.source && typeof l.source === 'string' && !this.src[l.source] && !/^(omt|openmaptiles|pdok|bag)/.test(l.source)) fouten.push('laag zonder bron: ' + l.id + ' -> ' + l.source); this.lagen.push(l); }
  removeLayer(id) { this.lagen = this.lagen.filter(l => l.id !== id); }
  getStyle() { return { layers: this.lagen }; } getFilter(id) { return this.getLayer(id)?.filter; } getLayoutProperty() {} getPaintProperty() {} setFilter() {} setLayoutProperty() {} setPaintProperty() {} setStyle() {} resize() {}
  queryRenderedFeatures() { return []; } triggerRepaint() {} getCanvas() { return document.createElement('canvas'); }
}
Object.assign(globalThis, { window, document, HTMLElement: window.HTMLElement, getComputedStyle: () => ({ getPropertyValue: () => '#eee' }),
  maplibregl: { Map: FakeMap, addProtocol: noop, NavigationControl: class {}, ScaleControl: class {} },
  Path2D: class { moveTo() {} lineTo() {} rect() {} arc() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} arcTo() {} ellipse() {} addPath() {} }, Image: class { set src(v) { setTimeout(() => this.onerror?.(), 1); } },
  devicePixelRatio: 1, matchMedia: () => ({ matches: false }), addEventListener: noop, removeEventListener: noop,
  localStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; }, key(i) { return Object.keys(this._d)[i]; }, get length() { return Object.keys(this._d).length; } },
 });
let frame = 0, rafAan = true;
globalThis.requestAnimationFrame = f => { if (rafAan) setTimeout(() => { try { f(performance.now()); } catch (e) { fouten.push('frame: ' + e.stack); } frame++; }, 15); };
globalThis.fetch = async (p) => { if (/^https?:/.test(p)) throw new Error('offline'); p = p.split('?')[0]; const ok = fs.existsSync(p);
  return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')), text: async () => fs.readFileSync(p, 'utf8') }; };
const origWarn = console.warn; console.warn = (...a) => { if (!/offline|firebase/i.test(String(a[0]))) origWarn(...a); };
process.on('unhandledRejection', e => { const s = String(e?.stack || e); if (!/offline|gstatic|ERR_UNSUPPORTED/.test(s)) fouten.push('rejection: ' + s); });
const wacht = ms => new Promise(r => setTimeout(r, ms));
const tot = async (f, ms = 120000) => { const e = Date.now() + ms; while (Date.now() < e) { if (f()) return true; await wacht(100); } return false; };

export const zetRaf = v => { rafAan = v; }, frames = () => frame;
export { window, document, fouten, noop, log, wacht, tot, W, H };
