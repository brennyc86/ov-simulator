// Rooktest: draait het hele spel in Node met linkedom en een nep-MapLibre.
// Gebruik (vanuit de repo-root, met data/ uitgepakt van de data-tak):
//   node tests/rook.mjs [jaar] [vervoerder-id]
//   bv. node tests/rook.mjs 2026 gtfs:IFF:NS   |   node tests/rook.mjs 1925
import fs from 'fs';
import { parseHTML } from 'linkedom';
const jaarIn = process.argv[2] || '2026', wilVervoerder = process.argv[3];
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

await import('../js/main.js');
const j = document.getElementById('s-jaar');
// data laden kan op een drukke machine lang duren: blijf het jaar zetten tot er vervoerders verschijnen
const geladen = await tot(() => { j.value = jaarIn; j.oninput?.(); return document.querySelectorAll('input[name="vervoerder"]').length > 0; }, +(process.env.WACHT || 400000));
log(geladen ? 'data geladen' : 'FOUT: na het wachten nog geen vervoerders');
document.querySelector('#s-soort [data-v="bestaand"]').click();
await wacht(200);
const r = [...document.querySelectorAll('input[name="vervoerder"]')];
log('vervoerders', jaarIn, r.length, r.slice(0, 8).map(x => x.value).join(' '));
const kies = r.find(x => x.value === wilVervoerder) || r.find(x => /NS$|:NS|^SS|HSM/.test(x.value)) || r[0];
if (!kies) { console.log('FOUT: geen vervoerders\n' + fouten.slice(0, 5).join('\n---\n')); process.exit(1); }
r.forEach(x => { x.checked = false; x.removeAttribute('checked'); }); kies.checked = true; kies.setAttribute('checked', ''); // linkedom: :checked kijkt naar het attribuut
await document.getElementById('s-start').onclick();
await tot(() => !document.getElementById('start').open, 60000);
log('gestart als', kies.value, '→', document.getElementById('b-naam').textContent, document.getElementById('b-geld').textContent);
for (const p of ['lijnen', 'vloot', 'controle', 'geld', 'kaart', 'verzoeken', 'stations']) {
  document.querySelector(`[data-paneel="${p}"]`).click();
  const h = document.getElementById('paneel-inhoud').innerHTML;
  log('paneel', p, h.length, 'tekens');
  document.querySelector(`[data-paneel="${p}"]`).click();
}
// subsidies: filter op land en provincie, treinsubsidies alleen waar spoor is
{ document.querySelector('[data-paneel="subsidies"]').click(); await wacht(30);
  const tel = () => document.getElementById('paneel-inhoud').textContent.match(/(\d+) van (\d+) aanbiedingen/)?.slice(1).join('/');
  log('subsidies alle landen:', tel(), '| landen:', [...document.querySelectorAll('[data-wijzig="sub-land"] option')].map(o => o.textContent).join(', '));
  const sel = document.querySelector('[data-wijzig="sub-land"]'); sel.value = 'BE'; sel.dispatchEvent(new window.Event('change', { bubbles: true })); await wacht(30);
  log('subsidies België:', tel(), '|', document.getElementById('paneel-inhoud').textContent.match(/Provincies in België[^:]*/)?.[0]);
  document.querySelector('[data-actie="sub-meer"]')?.click(); await wacht(50);
  log('na zoeken in België:', tel(), '| treinaanbiedingen in beeld:', (document.getElementById('paneel-inhoud').textContent.match(/Trein: /g) || []).length);
  const s2 = document.querySelector('[data-wijzig="sub-land"]'); s2.value = ''; s2.dispatchEvent(new window.Event('change', { bubbles: true })); await wacht(30);
  document.querySelector('[data-paneel="subsidies"]').click(); }
for (const t of ['lijn', 'halte', 'station', 'perron', 'spoor', 'kijk']) document.querySelector(`[data-tool="${t}"]`).click();
// inzoomen op Hilversum, AI-lijnen laten laden, tijd naar spits
globalThis.__map.easeTo({ center: process.env.CENTER ? JSON.parse(process.env.CENTER) : [5.1815, 52.2257], zoom: +(process.env.ZOOM || 12.5) });
// klok een uur vooruit (spits), dan normaal tempo
const snel = [...document.querySelectorAll('.snelheid [data-s]')].sort((a, b) => b.dataset.s - a.dataset.s)[0];
snel?.click(); const k0 = document.getElementById('b-klok').textContent;
await tot(() => { const [h, m] = document.getElementById('b-klok').textContent.split(':').map(Number); return h * 60 + m >= 7 * 60 + 15; }, 120000);
document.querySelector('.snelheid [data-s="1"]')?.click();
log('klok', k0, '→', document.getElementById('b-klok').textContent);
await wacht(2500);
const f0 = frame; await tot(() => frame > f0 + 30, 120000);
const zl = globalThis.__ovTest?.zichtLijnen || [];
log('kaart', JSON.stringify(globalThis.__map.c), 'zoom', globalThis.__map.z.toFixed(1), zl.slice(0, 3).map(v => `${v.lijn?.naam} @${v.px|0},${v.py|0}`).join(' ; '));
log('status in beeld', JSON.stringify(zl.reduce((a, v) => (a[v.wacht || 'rijdt'] = (a[v.wacht || 'rijdt'] || 0) + 1, a), {})));
{ const AIm = await import('../js/ai.js'); const L = AIm.AI.lijnen; log('trolleylijnen:', L.filter(l => l._trolley).map(l => l.nr).filter((x, i, a) => a.indexOf(x) === i).join(','), '| lijnen met tunnelstukken:', [...L, ...globalThis.__ovTest.spel.lijnen].filter(l => l._tunnel).map(l => l.nr + ' ' + (l._tunnel.length / 2) + 'x').slice(0, 8).join(', '), '| voertuigen trolley in beeld:', zl.filter(v => v.lijn._typ === 'trolley').length); }
log('frames', frame, 'voertuigen in beeld:', zl.length, [...new Set(zl.map(v => v.lijn?.naam || v.lijn?.id))].slice(0, 6).join(' | '));
{ const sp = globalThis.__ovTest.spel, tm = sp.tijd; const S = await import('../js/spel.js'); const vt = [];
  for (const l of sp.lijnen) if (l.actief) S.voertuigenOp(l, tm, vt);
  log('eigen lijnen', sp.lijnen.length, 'actief', sp.lijnen.filter(l => l.actief).length, 'rijdend nu', vt.length, 'met rijbanen', sp.lijnen.filter(l => l._banen).length,
    'voorbeeld', vt.slice(0, 2).map(v => `${v.lijn.naam} ${Math.round(v.x)},${Math.round(v.y)}`).join(' ; ')); }
if (process.env.DETAIL) { const sp = globalThis.__ovTest.spel;
  const per = {}; for (const l of sp.lijnen) { const n = l.vertrek[0].length + l.vertrek[1].length; per[l.modus] = (per[l.modus] || 0) + n; }
  console.log('vertrekken per modus per dag', JSON.stringify(per), 'duur(min) voorbeeld', sp.lijnen.slice(0, 5).map(l => `${l.naam}: ${Math.round(l.duur / 60)}min ${l.vertrek[0].slice(0, 4).map(v => (v / 60 | 0) + ':' + String(Math.round(v % 60)).padStart(2, 0)).join(',')}`).join(' | '));
  console.log('soorten', JSON.stringify(sp.lijnen.reduce((a, l) => (a[l.modus] = (a[l.modus] || 0) + 1, a), {})), 'tijd', sp.tijd); }
if (process.env.VRAAG) { const S = await import('../js/spel.js'); const sp = globalThis.__ovTest.spel; let tot = 0; const r = [];
  for (const l of sp.lijnen) { const v = S.vraagLijn(l, globalThis.__ovTest.plaatsen, 0); tot += v.perDag; r.push([Math.round(v.perDag), l.naam, l.vertrek[0].length + l.vertrek[1].length]); }
  r.sort((a, b) => b[0] - a[0]); console.log('vraag per dag totaal eigen lijnen', Math.round(tot), 'lijnen', sp.lijnen.length, JSON.stringify(r.slice(0, 8))); }
if (process.env.JAARCHECK) { const net = globalThis.__ovTest.net, j = +process.env.JAARCHECK; const tel = {};
  for (const t of net.takken) { const x = t.pts[0], y = t.pts[1]; if (x < 131000 || x > 160000 || y < 474000 || y > 500000 || t.soort !== 0) continue;
    const k = (net.namen[t.naam] || '(naamloos)') + (net.bestaat(t, j) ? ' BESTAAT' : ' nog niet'); tel[k] = (tel[k] || 0) + 1;
    if (!net.namen[t.naam] && net.bestaat(t, j)) (tel._plek ||= []).push(Math.round(x / 1000) + ',' + Math.round(y / 1000) + (t.start ? '@' + t.start : '')); }
  if (tel._plek) tel._plek = [...new Set(tel._plek)].join(' ');
  console.log('spoor rond Almere/Weesp in', j, JSON.stringify(tel)); }
// omlopen: elk voertuig bestaat op elk moment van de dag precies één keer
{ const O = await import('../js/omloop.js'); let groepen = 0, voertuigen = 0, fout = 0; const st = {};
  for (const [g, c] of globalThis.__ovTest.omlopen) { groepen++; voertuigen += c.om.voertuigen.length;
    for (let tm = 240; tm < 1740; tm += 23) { const uit = O.voertuigenOmloop(c.om, tm, [], null, () => 20);
      if (uit.length !== c.om.voertuigen.length) { if (fout++ < 3) fouten.push(`omloop ${g} om ${tm}: ${uit.length} van ${c.om.voertuigen.length} voertuigen`); }
      if (tm === 470) for (const u of uit) st[u.wacht || 'rijdt'] = (st[u.wacht || 'rijdt'] || 0) + 1; } }
  if (process.env.DETAIL) for (const [g, c] of [...globalThis.__ovTest.omlopen].slice(0, 12)) { const V = c.om.voertuigen;
    console.log(g, c.lijnen[0].naam, c.lijnen[0].modus, 'lijnen', c.lijnen.length, 'ritten', c.om.ritten, 'voertuigen', V.length, 'eerste ritten:', V.slice(0, 6).map(v => v.ritten.length + 'x@' + Math.round(v.ritten[0].dep) + ' ' + v.ritten[0].van.naam + '>' + v.ritten[0].naar.naam).join(' | '),
      'eindes:', [...new Set(c.lijnen.map(l => l.haltes[0].naam + '>' + l.haltes[l.haltes.length - 1].naam))].slice(0, 4).join(', ')); }
  if (process.env.DETAIL) for (const [g, c] of [...globalThis.__ovTest.omlopen].slice(0, 3)) { const h = {}; for (const v of c.om.voertuigen) { const u = Math.floor(v.ritten[0].dep / 60); h[u] = (h[u] || 0) + 1; }
    console.log('eerste rit per uur', g, JSON.stringify(h)); const laat = c.om.voertuigen.filter(v => v.ritten[0].dep > 600).slice(0, 4);
    for (const v of laat) console.log('  laat', v.ritten.map(x => `${Math.round(x.dep)}-${Math.round(x.arr)} ${x.van.naam}>${x.naar.naam}`).join(' ; ').slice(0, 300)); }
  log('omlopen', groepen, 'groepen,', voertuigen, 'voertuigen; om 07:50:', JSON.stringify(st), fout ? `; ${fout} keer een voertuig kwijt` : '; nooit een voertuig kwijt'); }
// eigen lijnpaneel: trajecten en geld
{ const sp = globalThis.__ovTest.spel; const l = sp.lijnen.find(x => x.actief && x.modus === "trein" && x.haltes.length > 6) || sp.lijnen.find(x => x.actief); if (l) {
  document.querySelector('[data-paneel="lijnen"]').click(); document.querySelector(`[data-actie="toon-lijn"][data-id="${l.id}"]`)?.click(); await wacht(200);
  const t = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  log('eigen lijnpaneel', l.naam, '|', t.slice(t.indexOf('Drukte en'), t.indexOf('Drukte en') + 260), '|', t.slice(t.indexOf('Deze maand'), t.indexOf('Deze maand') + 200));
  // lijnnummer wijzigen, ritschema: eerste rit in het ritme en later vertrekken bij een halte (alles erna schuift mee)
  const wz = (sel, v) => { const i = document.querySelector(sel); if (!i) { fouten.push('niet gevonden: ' + sel); return; } i.value = v; i.dispatchEvent(new window.Event('change')); };
  const nrOud = l.nr; wz(`[data-wijzig="lijn-nr"][data-id="${l.id}"]`, 'X' + nrOud); await wacht(50);
  if (l.nr !== 'X' + nrOud) fouten.push(`lijnnummer niet gewijzigd: ${l.nr}`);
  const S1 = await import('../js/spel.js'), hT = m => { const u = Math.floor(m / 60 + 1e-9); return `H${u ? '+' + u : ''}:${String(Math.floor(m - u * 60 + 1e-9)).padStart(2, '0')}`; };
  const ritOud = l.vertrek[0].length; wz(`[data-wijzig="schema-eerste"][data-id="${l.id}"][data-r="0"]`, '06:10'); await wacht(50);
  const tt0 = S1.ritTijden(l, 0), b0 = l.vertrek[0][0] % 60, k = Math.min(2, tt0.length - 2);
  wz(`[data-wijzig="schema-weg"][data-id="${l.id}"][data-r="0"][data-i="${k}"]`, hT(b0 + tt0[k].weg + 3)); await wacht(50);
  const tt1 = S1.ritTijden(l, 0), schuif = tt1.at(-1).aan - tt0.at(-1).aan;
  const tp = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' '), hp = tp.indexOf('Dit schema');
  log('schema', tp.slice(hp, hp + 70), '| eerste heen', S1.klok(l.vertrek[0][0]), '| ritten heen', ritOud, '→', l.vertrek[0].length, '| vertrek halte', k, '+3 → eindpunt', schuif.toFixed(1), 'min later | wacht', JSON.stringify(l.halteWacht));
  if (!l.vertrek[0].some(v => v % 60 === 10) || Math.abs(schuif - 3) > 0.6 || hp < 0) fouten.push('ritschema niet toegepast');
  log('schema klaar | nr', l.nr, '| fouten tot nu:', fouten.length ? fouten.slice(0, 3).join(' || ').slice(0, 400) : 'geen');
  // perronsporen: keuzelijst in het lijnschema, stationsdienstregeling met aankomst/vertrek/spoor, spoor kiezen vanuit het station
  const inLijn = document.querySelectorAll(`#paneel-inhoud [data-wijzig="perron"][data-id="${l.id}"]`).length;
  const h1 = l.haltes[1], st1 = globalThis.__ovTest.stations.filter(x => x.s === 'trein').sort((a, b) => Math.hypot(a.x - h1.x, a.y - h1.y) - Math.hypot(b.x - h1.x, b.y - h1.y))[0];
  globalThis.__ovTest.openPaneel('station', { naam: st1.n, p: st1.p, x: st1.x, y: st1.y }); await wacht(100);
  const ts = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' '), kiesSt = document.querySelector(`#paneel-inhoud [data-wijzig="perron"][data-id="${l.id}"]`);
  const rijenSt = document.querySelectorAll('#paneel-inhoud table tr').length;
  const keus = kiesSt?.querySelectorAll('option')[1]?.getAttribute('value');
  if (kiesSt) { kiesSt.value = keus; kiesSt.dispatchEvent(new window.Event('change')); await wacht(80); }
  const kiesNa = document.querySelector(`#paneel-inhoud [data-wijzig="perron"][data-id="${l.id}"]`);
  log('sporen: in lijnschema', inLijn, 'keuzelijsten | station', st1.n, rijenSt, 'rijen |', ts.slice(ts.indexOf(' Aan'), ts.indexOf(' Aan') + 160), '| perron', JSON.stringify(l.perron), '| na kiezen', kiesNa?.value);
  if (!inLijn || !kiesSt || !l.perron || !Object.values(l.perron).map(String).includes(keus) || kiesNa?.value !== keus) fouten.push('perronspoor kiezen werkt niet');
  // echte perronsporen uit de dienstregeling, en zelf het aantal zetten
  for (const naam of ['Hilversum', 'Utrecht Centraal', 'Naarden-Bussum', 'Baarn', 'Stavoren']) { const st = globalThis.__ovTest.stations.find(x => x.n === naam && x.s === 'trein'); if (!st) { log('station niet gevonden', naam); continue; }
    globalThis.__ovTest.openPaneel('station', { naam: st.n, p: st.p, x: st.x, y: st.y }); await wacht(50);
    const t2 = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' '), m = t2.match(/(\d+) perronsporen \(([^)]*)\)/);
    log('station', naam, '| osm-sporen', st.p, '|', m ? `${m[1]} perronsporen (${m[2].slice(0, 90)})` : 'geen treinen in beeld', '| botsingen ⚠', (t2.match(/⚠/g) || []).length - 1);
    if (naam === 'Hilversum') { if (m && m[1] !== '5') fouten.push('Hilversum heeft geen 5 perronsporen');
      const inv = document.querySelector('#paneel-inhoud [data-wijzig="sporen-aantal"]'); if (inv) { inv.value = '6'; inv.dispatchEvent(new window.Event('change')); await wacht(50);
        const t3 = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' '); log('Hilversum zelf 6:', (t3.match(/\d+ perronsporen \([^)]*\)/) || ['?'])[0]); if (!/6 perronsporen \(zelf/.test(t3)) fouten.push('eigen aantal sporen werkt niet');
        const inv2 = document.querySelector('#paneel-inhoud [data-wijzig="sporen-aantal"]'); inv2.value = ''; inv2.dispatchEvent(new window.Event('change')); await wacht(50); } } }
  log('sporen klaar | fouten tot nu:', fouten.length ? fouten.slice(0, 3).join(' || ').slice(0, 400) : 'geen'); wz(`[data-wijzig="lijn-nr"][data-id="${l.id}"]`, nrOud); } }
  // rijden naar het gekozen perronspoor (Hilversum heen spoor 5, terug spoor 1): over de wissels, niet door een perron;
  // de lijn op de kaart splitst alleen waar heen en terug echt uit elkaar gaan
  { const T = globalThis.__ovTest, sp = T.spel, hv = T.stations.find(x => x.n === 'Hilversum' && x.s === 'trein'), { rijBanen } = await import('../js/spoorvolg.js');
    const hl = hv && sp.lijnen.find(x => x.modus === 'trein' && x.actief && x.vertrek?.[1]?.length && x.haltes.some(h => h.naam === 'Utrecht Centraal') && x.haltes.some((h, k) => k > 0 && k < x.haltes.length - 1 && Math.hypot(h.x - hv.x, h.y - hv.y) < 300));
    if (!hl) log('geen eigen treinlijn Hilversum-Utrecht'); // van en naar Utrecht is elk spoor bereikbaar, vanuit Baarn niet
    else { const hi = hl.haltes.findIndex(h => Math.hypot(h.x - hv.x, h.y - hv.y) < 300), hn = hl.haltes[hi].naam, st = { naam: hv.n, x: hv.x, y: hv.y, p: hv.p };
      hl.perron = { ...(hl.perron || {}), [`0:${hn}`]: '5', [`1:${hn}`]: '1' };
      const t5 = T.spoorTak(st, '5'), t1 = T.spoorTak(st, '1');
      rijBanen(T.net, hl, sp.jaar, T.perronDoel(hl));
      const meet = (pts, doel) => { let bd = Infinity, door = 0, n = 0; for (let k = 2; k < pts.length; k += 2) { const ax = pts[k - 2], ay = pts[k - 1], L = Math.hypot(pts[k] - ax, pts[k + 1] - ay);
          if (Math.hypot(ax - hv.x, ay - hv.y) > 600) continue;
          for (let f = 0; f < 1; f += Math.min(1, 2 / (L || 1))) { const x = ax + (pts[k] - ax) * f, y = ay + (pts[k + 1] - ay) * f; n++; const nx = -(pts[k + 1] - ay) / (L || 1), ny = (pts[k] - ax) / (L || 1); if ([-1, 1].every(z => T.perronOp(x + nx * z, y + ny * z, 0.8))) door++; if (doel) bd = Math.min(bd, Math.hypot(x - doel.x, y - doel.y)); } }
        return { bd: Math.round(bd * 10) / 10, door, n }; };
      const mh = hl._banen && meet(hl._banen[0].route.pts, t5), mt = hl._banen && meet(hl._banen[1].route.pts, t1), v = T.lijnVorm(hl);
      const lengte = c => c.reduce((s2, [lo, la], k) => k ? s2 + Math.hypot((lo - c[k - 1][0]) * 68000, (la - c[k - 1][1]) * 111000) : 0, 0);
      const delen = v.coordinates?.map(c => Math.round(lengte(c))) || [];
      log('Hilversum', hl.nr, hn, '| OSM-spoor 5:', !!t5, '1:', !!t1, '| heen tot spoor 5:', mh?.bd, 'm, door perron', mh?.door, 'van', mh?.n, '| terug tot spoor 1:', mt?.bd, 'm, door perron', mt?.door, '| lijn in', delen.length, 'delen, m:', delen.slice(0, 8).join(','));
      if (t5 && t1 && (!(mh?.bd < 3) || !(mt?.bd < 3) || mh.door > 2 || mt.door > 2)) fouten.push('rijdt niet over het gekozen perronspoor in Hilversum'); } }
// nieuwe lijn bouwen: trein Amersfoort Centraal -> Amsterdam Centraal, met 'overal stoppen'
if (process.env.BOUW !== '0') { const G = await import('../js/geo.js'); const S0 = await import('../js/spel.js'); const sp = globalThis.__ovTest.spel;
  const st = n => globalThis.__ovTest.stations.find(s => s.n === n);
  const a = st('Amersfoort Centraal') || st('Amersfoort'), b = st('Amsterdam Centraal');
  if (a && b) {
    globalThis.__map.easeTo({ center: [5.15, 52.3], zoom: 9.5 }); await wacht(200);
    document.querySelector('[data-tool="lijn"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Trein').click();
    for (const s2 of [a, b]) { const [la, lo] = G.rdNaarWgs(s2.x, s2.y); const p = globalThis.__map.project([lo, la]); globalThis.__map.vuur('click', { point: p }); await wacht(50); }
    await [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Klaar').onclick(); await wacht(300);
    let t = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
    log('nieuwe lijn:', t.slice(0, 260));
    const vink = document.querySelector('[data-wijzig="nl-overal"]');
    if (vink) { vink.checked = !vink.checked; vink.dispatchEvent(new window.Event('change')); await wacht(100); t = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' '); log('na vinkje:', t.slice(t.indexOf('Stoppen op'), t.indexOf('Stoppen op') + 400)); }
    // eerst als eenmalige rit (vervalt na die dag), daarna dezelfde route nog eens als gewone lijn
    { document.querySelector('[data-actie="nl-freq"][data-w="eenmalig"]').click(); await wacht(100);
      document.querySelector('[data-actie="lijn-maak"]')?.click(); await wacht(150);
      const el = sp.lijnen.find(l => l.dienst === 'eenmalig'); log('eenmalige rit:', el ? `${el.naam} ${JSON.stringify(el.ritten)}` : 'NIET GEMAAKT');
      const d0 = sp.dag; for (let k = d0; el && k <= el.ritten[0].dag; k++) { sp.tijd = 29 * 60; globalThis.__ovTest.dagVoorbij(); }
      log('na', sp.dag - d0, 'dagen: eenmalige lijn vervallen:', el ? !sp.lijnen.includes(el) : '-');
      document.querySelector('[data-tool="lijn"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Trein').click();
      for (const s2 of [a, b]) { const [la, lo] = G.rdNaarWgs(s2.x, s2.y); const p = globalThis.__map.project([lo, la]); globalThis.__map.vuur('click', { point: p }); await wacht(50); }
      await [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Klaar').onclick(); await wacht(300); }
    const n0 = sp.lijnen.length; document.querySelector('[data-actie="lijn-maak"]')?.click(); await wacht(200);
    const nl = sp.lijnen[sp.lijnen.length - 1]; log('lijn gemaakt:', sp.lijnen.length > n0, nl?.naam, nl?.haltes.length, 'haltes', Math.round(nl?.duur / 60), 'min');
    if (nl) { const S = await import('../js/spel.js'); const voor = nl.tr[0].map(x => Math.round(x / 60));
      nl.aankomstWens = { '0:3': nl.trMin[0][3] + 300 }; nl.halteWacht = { '0:2': 2 }; S.herbereken(nl);
      log('rijtijden heen (min) voor:', voor.join(','), '| na +5 min aankomst halte 3 en 2 min wachten halte 2:', nl.tr[0].map(x => Math.round(x / 60)).join(','));
      log('vroegst per halte:', nl.trMin[0].map(x => Math.round(x / 60)).join(','), '| haltes', nl.haltes.map(h => h.naam).join(' > ')); }
    // station toevoegen aan een bestaande eigen lijn (Amersfoort – Amsterdam): Hilversum komt op de goede plek
    { const lijn = sp.lijnen.filter(x => x.modus === 'trein' && x.haltes.length === 2).at(-1), hv = st('Hilversum');
      if (lijn && hv) { document.querySelector('[data-paneel="lijnen"]').click(); document.querySelector(`[data-actie="toon-lijn"][data-id="${lijn.id}"]`)?.click(); await wacht(80);
        document.querySelector('[data-actie="halte-erbij"]')?.click(); await wacht(30);
        const [la9, lo9] = G.rdNaarWgs(hv.x, hv.y); globalThis.__map.easeTo({ center: [lo9, la9], zoom: 13 }); await wacht(40);
        globalThis.__map.vuur('click', { point: globalThis.__map.project([lo9, la9]) }); await wacht(300);
        log('concept na klik (lijn zelf nog ongewijzigd):', lijn.haltes.length, 'haltes |', lijn._concept?.haltes.map(h => h.naam).join(' > '));
        if (lijn.haltes.length !== 2) fouten.push('halte toevoegen veranderde de lijn al vóór "Rit updaten"');
        document.querySelector('[data-tool="kijk"]')?.click(); document.querySelector(`[data-actie="toon-lijn"][data-id="${lijn.id}"]`)?.click(); await wacht(50);
        log('conceptblok:', document.querySelector('.kaartje.concept')?.textContent.replace(/\s+/g, ' ').slice(0, 200));
        document.querySelector('[data-actie="concept-toepassen"]')?.click(); await wacht(100);
        log('na toevoegen Hilversum:', lijn.haltes.map(h => h.naam).join(' > '), Math.round(lijn.duur / 60), 'min');
        if (lijn.haltes.length !== 3 || lijn._concept) fouten.push('Rit updaten paste het concept niet toe');
        document.querySelector('[data-tool="kijk"]')?.click(); } }
    // nieuwe lijn: interieur aanpassen en kopen, terug naar de lijn met de serie gekozen
    { document.querySelector('[data-tool="lijn"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Trein').click();
      for (const s2 of [a, b]) { const [la, lo] = G.rdNaarWgs(s2.x, s2.y); globalThis.__map.vuur('click', { point: globalThis.__map.project([lo, la]) }); await wacht(50); }
      await [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Klaar').onclick(); await wacht(300);
      const nr = document.getElementById('nl-nr'); nr.value = 'IC99';
      log('materieel nieuwe lijn:', document.querySelector('.mixblok')?.textContent.replace(/\s+/g, ' ').slice(0, 220));
      if (!document.querySelector('.mixblok')) fouten.push('nieuwe lijn: geen materieeloverzicht');
      document.querySelector('[data-actie="mix-tweedehands"][data-doel="nl"]')?.click(); await wacht(30);
      log('tweedehands in nieuwe lijn:', document.querySelector('.mixblok .kaartje')?.textContent.replace(/\s+/g, ' ').slice(0, 120));
      document.querySelector('[data-actie="mix-bouwer"][data-doel="nl"]')?.click(); await wacht(50);
      log('interieur vanuit nieuwe lijn:', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').slice(0, 160));
      const e0 = document.querySelector('[data-wijzig="bw-type"][data-i="0"]'); e0.value = [...e0.options].find(o => /SNG|FLIRT|ICNG/.test(o.textContent))?.value || e0.options[1].value; e0.dispatchEvent(new window.Event('change')); await wacht(40);
      document.getElementById('bw-aantal').value = 3; document.querySelector('[data-actie="bw-koop"]')?.click(); await wacht(80);
      const sel = { value: (paneelMix => paneelMix)(document.querySelector('.mixtabel')?.textContent.replace(/\s+/g, ' ').slice(0, 120)) }; log('terug bij lijn: mix', sel?.value, '| nr', document.getElementById('nl-nr')?.value, '|', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').match(/Rijtijd.{0,140}/)?.[0]);
      document.querySelector('[data-actie="lijn-annuleer"]')?.click(); await wacht(30); }
    // richtingen: eenrichting Amersfoort -> Amsterdam met terugweg via Utrecht, en een rondlijn
    const u = st('Utrecht Centraal'); const klikSt = async s2 => { const [la, lo] = G.rdNaarWgs(s2.x, s2.y); globalThis.__map.vuur('click', { point: globalThis.__map.project([lo, la]) }); await wacht(50); };
    if (u) {
      document.querySelector('[data-tool="lijn"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Trein').click();
      await klikSt(a); await klikSt(b); await [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Klaar').onclick(); await wacht(300);
      const r = document.querySelector('[data-wijzig="nl-richting"][value="heen"]'); r.checked = true; r.dispatchEvent(new window.Event('change')); await wacht(100);
      log('terug-vinkje aanwezig:', !!document.getElementById('nl-terug')); document.getElementById('nl-terug').checked = true;
      document.querySelector('[data-actie="lijn-maak"]')?.click(); await wacht(200);
      const heen = sp.lijnen[sp.lijnen.length - 1];
      log('hint terugweg:', document.getElementById('hint').textContent.slice(0, 120));
      await klikSt(u); await klikSt(a); await [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Klaar').onclick(); await wacht(300);
      log('paneel terugweg:', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').slice(0, 200));
      document.querySelector('[data-actie="lijn-maak"]')?.click(); await wacht(200);
      const terug = sp.lijnen[sp.lijnen.length - 1];
      log('heen', heen.nr, heen.richting, heen.vertrek.map(x => x.length), 'paar', heen.paar === terug.id, '| terug', terug.nr, terug.haltes.map(h => h.naam).join(' > '), terug.vertrek.map(x => x.length), Math.round(terug.lengteKm), 'km');
      // rondlijn
      document.querySelector('[data-tool="lijn"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Trein').click();
      await klikSt(a); await klikSt(u); await klikSt(b); await klikSt(a); await wacht(400);
      log('rondlijn paneel:', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').slice(0, 220));
      document.querySelector('[data-actie="lijn-maak"]')?.click(); await wacht(200);
      const ring = sp.lijnen[sp.lijnen.length - 1];
      log('ring', ring.naam, ring.richting, ring.haltes.length, 'haltes', ring.vertrek.map(x => x.length), Math.round(ring.lengteKm), 'km, nodig', ring.nodig);
      // eenrichting zonder terugweg: voertuigen rijden leeg terug
      heen.paar = null; heen.actief = true; ring.actief = true; S0.herbereken(heen);
      const O = await import('../js/omloop.js'); const om = O.maakOmloop([heen]);
      log('eenrichting zonder terugweg:', heen.vertrek[0].length, 'ritten,', om.voertuigen.length, 'voertuigen, lege ritten', om.voertuigen.reduce((n, v) => n + v.ritten.filter(x => x.leeg).length, 0), ', nodig', heen.nodig);
      const omr = O.maakOmloop([ring]); log('ring:', ring.vertrek[0].length, 'ritten,', omr.voertuigen.length, 'voertuigen');
      const omp = O.maakOmloop([heen, terug].map(x => (x.actief = true, x)), true); heen.paar = terug.id; S0.herbereken(heen); log('heen + aparte terugweg:', omp.voertuigen.length, 'voertuigen, lege ritten', omp.voertuigen.reduce((n, v) => n + v.ritten.filter(x => x.leeg).length, 0));
    }
  } else log('stations niet gevonden voor bouwtest'); }
// aangeboden subsidies: aanbod, lijn bouwen via de knop, koppelen en eisen toetsen
{ const sp = globalThis.__ovTest.spel, tekst = () => document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  log('aanbiedingen:', (sp.aanbiedingen || []).length, (sp.aanbiedingen || []).map(a => `${a.modus} ${a.a.naam}–${a.b.naam}`).join(' | '));
  document.querySelector('[data-paneel="verzoeken"]').click(); await wacht(30); log('overleg:', tekst().slice(0, 200));
  document.querySelector('[data-paneel="subsidies"]').click(); await wacht(30);
  { const c = document.querySelector('[data-wijzig="sub-modus"][value="trein"]'); c.checked = true; c.dispatchEvent(new window.Event('change')); await wacht(30);
    const pv = document.querySelector('[data-wijzig="sub-prov"]'); log('subsidies: provincies', document.querySelectorAll('[data-wijzig="sub-prov"]').length, '|', tekst().match(/\d+ van \d+ aanbiedingen passen/)?.[0]);
    if (pv) { const ut = [...document.querySelectorAll('[data-wijzig="sub-prov"]')].find(x => x.parentElement.textContent.includes('Utrecht')) || pv; ut.checked = true; ut.dispatchEvent(new window.Event('change')); await wacht(30); }
    log('subsidies gefilterd:', tekst().match(/\d+ van \d+ aanbiedingen passen/)?.[0], '|', [...sp.aanbiedingen].slice(-3).map(x => `${x.modus} ${x.a.naam}–${x.b.naam} ${x.provincies}`).join(' ; '));
    log('raming:', tekst().match(/Raming provincie.{0,200}/)?.[0]); }
  const knopA = document.querySelector('[data-actie="aanbod-bouw"]'), a = knopA && sp.aanbiedingen.find(x => x.id === knopA.dataset.sub);
  if (a) { document.querySelector(`[data-actie="aanbod-bouw"][data-sub="${a.id}"]`).click(); await wacht(400);
    // tussenstations aanklikken: ze moeten vanzelf tussen begin en eind komen; een station voorbij het eind wordt het nieuwe eind
    const G7 = await import('../js/geo.js'), klikOp = async s => { globalThis.__map.vuur('click', { point: globalThis.__map.project(G7.rdNaarWgs(s.x, s.y).reverse()) }); await wacht(60); };
    const bd = globalThis.__ovTest.bouwData, stn = globalThis.__ovTest.stations.filter(s => s.s === 'trein');
    const mid = { x: (a.a.x + a.b.x) / 2, y: (a.a.y + a.b.y) / 2 }, dichtst = p => stn.filter(s => s.n !== a.a.naam && s.n !== a.b.naam).sort((u, w) => Math.hypot(u.x - p.x, u.y - p.y) - Math.hypot(w.x - p.x, w.y - p.y))[0];
    const tus = dichtst(mid), voorbij = dichtst({ x: a.b.x + (a.b.x - a.a.x) * 0.4, y: a.b.y + (a.b.y - a.a.y) * 0.4 });
    if (bd?.punten) { bd.punten.splice(0, bd.punten.length, { ...a.a }, { ...a.b }); }
    globalThis.__ovTest.kaart.map.jumpTo({ center: G7.rdNaarWgs(mid.x, mid.y).reverse(), zoom: 9 }); await wacht(30);
    log('invoegen:', bd ? [a.a.naam, a.b.naam].join(' → ') : 'geen bouw', '| +', tus?.n, '+', voorbij?.n);
    if (bd && tus && voorbij) { await klikOp(tus); await klikOp(voorbij); log('volgorde:', globalThis.__ovTest.bouwData?.punten.map(p => p.naam).join(' → '));
      await klikOp(voorbij); log('na nog eens klikken:', globalThis.__ovTest.bouwData?.punten.map(p => p.naam).join(' → ')); }
    [...document.querySelectorAll('#hint button')].find(b => b.textContent === 'Klaar')?.click(); await wacht(400);
    log('nieuwe subsidielijn:', tekst().match(/Aanmelden voor de subsidie.{0,160}/)?.[0] || 'GEEN AANMELDVINKJE', '|', tekst().match(/Ruimte op het spoor.{0,60}/)?.[0]);
    const v = document.getElementById('nl-aanbod'); if (v) v.checked = true;
    document.querySelector('[data-actie="lijn-maak"]')?.click(); await wacht(200);
    const l = sp.lijnen.at(-1); log('lijn', l.nr, 'actief', l.actief, 'wacht', l.wacht, '| aanbod', JSON.stringify(l.aanbod), 'ok', l.aanbodOk, '| melding:', document.getElementById('meldingen')?.textContent?.slice(-200)); } }
// nieuw station met sporen en perrons (Weesp-achtig: 2 doorgaand + aan weerszijden een eiland)
{ const sp = globalThis.__ovTest.spel, tekst = () => document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  const t = globalThis.__ovTest.net.takken.find(x => x.soort === 0 && x.dienst === 0 && x.lengte > 3000 && x.sporen >= 2);
  if (t) { const m = t.pts.length >> 1 & ~1; const G4 = await import('../js/geo.js'), [la, lo] = G4.rdNaarWgs(t.pts[m], t.pts[m + 1]); globalThis.__map.easeTo({ center: [lo, la], zoom: 16 }); await wacht(50);
    document.querySelector('[data-tool="station"]').click(); globalThis.__map.vuur('click', { point: { x: 600, y: 400 } }); await wacht(60);
    log('nieuw station:', tekst().slice(0, 300));
    const zs = document.querySelector('[data-wijzig="ns-sporen"]'); if (!zs) { log('geen stationspaneel (spoor bestaat niet in dit jaar)'); } else { zs.value = '6'; zs.dispatchEvent(new window.Event('change')); await wacht(40);
    const dg = document.querySelector('[data-wijzig="ns-doorgaand"]'); dg.checked = true; dg.dispatchEvent(new window.Event('change')); await wacht(40);
    log('weesp-variant:', tekst().match(/Doorsnede.{0,160}/)?.[0]);
    const h0 = sp.haltes.length, s0 = sp.spoor.length; document.querySelector('[data-actie="station-zelf"]').click(); await wacht(50);
    log('gebouwd: station', sp.haltes.length - h0, 'sporen', sp.spoor.length - s0, 'perrons', (sp.perronVormen || []).filter(v => v.station === sp.haltes.at(-1)?.naam).length, '| projecten', document.getElementById('b-bouw')?.textContent);
    sp.tijd += 125; globalThis.__ovTest.bouwOpleveren(); log('na 2 uur: station klaar', !!sp.haltes.at(-1)?.opgeleverd, 'sporen klaar', sp.spoor.slice(s0).every(x => x.klaar)); } }
  document.querySelector('[data-tool="kijk"]')?.click(); }
// nieuw station op het traject van een sprinter: daarna stopt die er; intercity's niet
{ const sp = globalThis.__ovTest.spel, AIx = globalThis.__ovTest.ai;
  const cand = [...sp.lijnen, ...AIx.lijnen].filter(a => a.modus === 'trein' && a.actief !== false && a.haltes.length >= 4 && /SPR|Sprinter/i.test(`${a.nr} ${a.naam}`));
  let gedaan = false;
  for (const a of cand.slice(0, 30)) {
    // midden tussen halte 1 en 2, op de route
    const pts = a.route.pts, h1 = a.haltes[1], h2 = a.haltes[2]; let bi = 0, bd = 1e9;
    for (let k = 0; k < pts.length; k += 2) { const d = Math.abs(Math.hypot(pts[k] - h1.x, pts[k + 1] - h1.y) - Math.hypot(pts[k] - h2.x, pts[k + 1] - h2.y)) + Math.hypot(pts[k] - (h1.x + h2.x) / 2, pts[k + 1] - (h1.y + h2.y) / 2) * 0.2; if (d < bd) { bd = d; bi = k; } }
    if (Math.hypot(h1.x - h2.x, h1.y - h2.y) < 2500) continue;
    const G5 = await import('../js/geo.js'), [la, lo] = G5.rdNaarWgs(pts[bi], pts[bi + 1]); globalThis.__map.easeTo({ center: [lo, la], zoom: 16 }); await wacht(40);
    document.querySelector('[data-tool="station"]').click(); globalThis.__map.vuur('click', { point: { x: 600, y: 400 } }); await wacht(50);
    const naamIn = document.getElementById('ns-naam'); if (!naamIn) continue; naamIn.value = 'Teststation Midden'; naamIn.dispatchEvent(new window.Event('change'));
    document.querySelector('[data-actie="station-zelf"]').click(); await wacht(40);
    const voor = a.haltes.length, ic = [...sp.lijnen, ...AIx.lijnen].filter(x => x.modus === 'trein' && !/SPR|Sprinter/i.test(`${x.nr} ${x.naam}`) && x.route?.pts && x.haltes.length >= 2);
    sp.tijd += 125; globalThis.__ovTest.bouwOpleveren();
    log('station op traject', a.nr, a.naam, ':', voor, '→', a.haltes.length, 'haltes; nu:', a.haltes.slice(0, 4).map(h => h.naam).join(' > '), '| intercity\'s met Teststation:', ic.filter(x => x.haltes.some(h => h.naam === 'Teststation Midden')).length, '| melding:', [...document.querySelectorAll('#meldingen *')].map(e => e.textContent).filter(t => /Teststation/.test(t)).slice(-1)[0]?.slice(0, 200));
    gedaan = true; break; }
  if (!gedaan) log('geen sprinter gevonden voor stationstest; kandidaten', cand.length, 'treinlijnen', AIx.lijnen.filter(a => a.modus === 'trein').length, AIx.lijnen.filter(a => a.modus === 'trein').slice(0, 5).map(a => a.nr + '/' + a.haltes.length).join(' '));
  document.querySelector('[data-tool="kijk"]')?.click(); }
// stationsgebouw plaatsen
{ const sp = globalThis.__ovTest.spel, st = globalThis.__ovTest.stations.find(x => x.n === 'Naarden-Bussum') || globalThis.__ovTest.stations.find(x => x.s === 'trein');
  const tekst = () => document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  const G6 = await import('../js/geo.js'), [la, lo] = G6.rdNaarWgs(st.x + 40, st.y + 40); globalThis.__map.easeTo({ center: [lo, la], zoom: 16 }); await wacht(40);
  globalThis.__map.vuur('click', { point: globalThis.__map.project(G6.rdNaarWgs(st.x, st.y).reverse()) }); await wacht(60);
  document.querySelector('[data-actie="gebouw-kies"]')?.click(); await wacht(40);
  log('gebouwpaneel:', tekst().slice(0, 400));
  const r = [...document.querySelectorAll('[data-wijzig="gb-stijl"]')].at(-1); if (r) { r.checked = true; r.dispatchEvent(new window.Event('change')); await wacht(30); }
  document.querySelector('[data-actie="gebouw-plaats"]')?.click(); await wacht(30);
  globalThis.__map.vuur('click', { point: { x: 600, y: 400 } }); await wacht(60);
  document.querySelector('[data-actie="gebouw-draai"]')?.click(); await wacht(30);
  document.querySelector('[data-actie="gebouw-bouw"]')?.click(); await wacht(40);
  sp.tijd += 125; globalThis.__ovTest.bouwOpleveren();
  log('gebouw:', JSON.stringify((sp.gebouwen || []).map(g => [g.station, g.stijl, g.grootte, g.pts.length, g.opgeleverd])));
  // busstation
  globalThis.__map.vuur('click', { point: globalThis.__map.project(G6.rdNaarWgs(st.x, st.y).reverse()) }); await wacht(60);
  document.querySelector('[data-actie="bus-kies"]')?.click(); await wacht(30);
  for (const op of ['rij', 'zaagtand', 'hoekjes', 'naast']) { const r2 = document.querySelector(`[data-wijzig="bs-op"][value="${op}"]`); if (!r2) { log('busstation-ontwerp niet beschikbaar:', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').slice(0, 160)); break; } r2.checked = true; r2.dispatchEvent(new window.Event('change')); await wacht(20); }
  document.querySelector('[data-actie="bus-plaats"]')?.click(); await wacht(20); globalThis.__map.vuur('click', { point: { x: 640, y: 420 } }); await wacht(40);
  document.querySelector('[data-actie="bus-draai"][data-g="15"]')?.click(); await wacht(20);
  const h0 = sp.haltes.length; document.querySelector('[data-actie="bus-bouw"]')?.click(); await wacht(30);
  sp.tijd += 125; globalThis.__ovTest.bouwOpleveren();
  log('busstation:', sp.haltes.slice(h0).map(h => h.naam).join(', '), '| perrons', (sp.perronVormen || []).filter(v => v.bus).length); }
// spoor tekenen: automatisch tracé om de bebouwing heen, bestaand spoor hergebruiken, soorten
{ const sp = globalThis.__ovTest.spel, tekst = () => document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  const G7 = await import('../js/geo.js'), klikRD = async (x, y) => { const [la, lo] = G7.rdNaarWgs(x, y); globalThis.__map.vuur('click', { point: globalThis.__map.project([lo, la]) }); await wacht(30); };
  const spoorTest = async (soort, punten, label) => {
    globalThis.__map.easeTo({ center: G7.rdNaarWgs(...punten[0]).reverse(), zoom: 9 }); await wacht(30);
    document.querySelector('[data-tool="spoor"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === soort).click();
    for (const p of punten) await klikRD(...p);
    [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Klaar').onclick(); await wacht(80);
    log(label, '→', tekst().slice(0, 260));
    return sp.spoor.length; };
  // Amersfoort -> Harderwijk-achtig, via weiland (2 klikken)
  await spoorTest('Treinspoor', [[155000, 463000], [172000, 482000]], 'auto-tracé');
  log('ankers', globalThis.__ovTest.paneel?.ankers?.length);
  sp.geld += 300e6; const s0 = sp.spoor.length; document.querySelector('[data-actie="spoor-zelf"]')?.click(); await wacht(40); log('aangelegd: stukken', sp.spoor.length - s0, 'soort', sp.spoor.at(-1)?.soort);
  // langs bestaand spoor Amersfoort - Baarn: moet grotendeels hergebruikt worden
  const am = globalThis.__ovTest.stations.find(x => x.n === 'Amersfoort Centraal'), ba = globalThis.__ovTest.stations.find(x => x.n === 'Baarn');
  if (am && ba) { await spoorTest('Treinspoor', [[am.x, am.y], [(am.x + ba.x) / 2, (am.y + ba.y) / 2], [ba.x, ba.y]], 'langs bestaand'); document.querySelector('[data-actie="spoor-stop"]')?.click(); }
  await spoorTest('Tramspoor', [[121000, 487000], [123000, 489000]], 'tram'); document.querySelector('[data-actie="spoor-stop"]')?.click();
  await spoorTest('Trolleybus-bovenleiding', [[190000, 444000], [192000, 446000]], 'trolley'); document.querySelector('[data-actie="spoor-zelf"]')?.click(); await wacht(30);
  sp.tijd += 125; globalThis.__ovTest.bouwOpleveren(); log('na 2 uur: bovenleiding klaar', (sp.bovenleiding || []).every(b => b.klaar), 'spoor klaar', sp.spoor.slice(s0).every(x => x.klaar));
  document.querySelector('[data-tool="kijk"]')?.click(); }
// ongelijkvloerse kruisingen: bestaande op de kaart, zelf een kruising ombouwen
{ const sp = globalThis.__ovTest.spel; const src = globalThis.__map.src.kruisingen?.data?.features || [];
  log('kruisingen op de kaart:', src.length, src.slice(0, 3).map(f => f.properties.t + ' @' + f.geometry.coordinates.map(c => c.toFixed(3)).join(',')).join(' | '));
  const nb = globalThis.__ovTest.stations.find(x => x.n === 'Weesp'); const G8 = await import('../js/geo.js');
  globalThis.__map.easeTo({ center: G8.rdNaarWgs(nb.x, nb.y).reverse(), zoom: 14 }); await wacht(30);
  document.querySelector('[data-tool="spoor"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Kruising ongelijkvloers maken').click();
  globalThis.__map.vuur('click', { point: { x: 600, y: 400 } }); await wacht(40);
  log('kruisingpaneel:', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').slice(0, 160));
  document.querySelector('[data-actie="kruising-bouw"][data-s="flyover"]')?.click(); await wacht(30); log('eigen kruisingen:', JSON.stringify(sp.kruisingen || [])); document.querySelector('[data-tool="kijk"]')?.click(); }
// elektrificatie: baanvak van een eigen treinlijn ombouwen naar 25 kV, conflicten, sleeploc
{ const sp = globalThis.__ovTest.spel, tekst = () => document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  const l = sp.lijnen.find(x => !x.bijzonder && x.modus === 'trein' && x.route?.takken?.length && !x.echt);
  if (l) { const net = globalThis.__ovTest.net, t = net.takken[l.route.takken[Math.floor(l.route.takken.length / 2)]] || net.eigen[l.route.takken[0] - 1e6];
    const m = (t.pts.length >> 2) * 2, G9 = await import('../js/geo.js'), [la, lo] = G9.rdNaarWgs(t.pts[m], t.pts[m + 1]);
    globalThis.__map.easeTo({ center: [lo, la], zoom: 16 }); await wacht(30); globalThis.__ovTest.open('spoorvak', { ti: t.i }); await wacht(40);
    log('spoorvak:', tekst().slice(0, 500));
    const r = document.querySelector('[data-wijzig="sv-kies"][value="25kVAC"]'); if (r) { r.checked = true; r.dispatchEvent(new window.Event('change')); await wacht(40); }
    log('25 kV kiezen:', tekst().match(/Deze lijnen.{0,300}/)?.[0] || tekst().slice(-200));
    document.querySelector('[data-actie="sv-zet"]')?.click(); await wacht(40);
    log('lijn', l.nr, 'actief', l.actief, 'wacht', l.wacht, JSON.stringify(l._stroom?.probleem));
    document.querySelector('[data-paneel="lijnen"]').click(); document.querySelector(`[data-actie="toon-lijn"][data-id="${l.id}"]`)?.click(); await wacht(60);
    const sel = document.getElementById(`sleep-${l.id}`); if (sel) { sel.value = 'loc193'; } document.querySelector(`[data-actie="sleeploc"][data-id="${l.id}"]`)?.click(); await wacht(40);
    log('na sleeploc:', l.sleeploc, 'actief', l.actief, 'wacht', l.wacht); } }
// bovenleiding: kort gat (uitrollen) is geen probleem; lang stuk zonder wel, en 'overal aanleggen' lost het op
{ const sp = globalThis.__ovTest.spel, net = globalThis.__ovTest.net;
  const l = sp.lijnen.find(x => !x.bijzonder && x.modus === 'trein' && x.route?.takken?.length > 20 && x.actief);
  if (l) { const S1 = await import('../js/stroom.js'); const tk = l.route.takken.map(i => i >= 1e6 ? net.eigen[i - 1e6] : net.takken[i]).filter(t => t && !t.dienst);
    const kort = tk.find(t => t.lengte > 80 && t.lengte < 400 && !l.haltes.some(h => Math.hypot(t.pts[0] - h.x, t.pts[1] - h.y) < 600)), lang = []; let m = 0;
    for (const t of tk.slice(5)) { if (m > 2000) break; lang.push(t); m += t.lengte; }
    sp.spanning = sp.spanning || {}; if (kort) sp.spanning[kort.i] = 0;
    log('kort gat', kort ? Math.round(kort.lengte) + ' m' : '-', '→', JSON.stringify(S1.stroomCheck(sp, net, l)).slice(0, 120));
    for (const t of lang) sp.spanning[t.i] = 0; l.echt = null; l.aangepast = true;
    document.querySelector('[data-paneel="lijnen"]').click(); document.querySelector(`[data-actie="toon-lijn"][data-id="${l.id}"]`)?.click(); await wacht(80);
    const t1 = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' '); log('lang stuk:', t1.match(/Kan niet rijden.{0,220}/)?.[0]);
    document.querySelector(`[data-actie="stroom-toon"][data-id="${l.id}"]`)?.click(); await wacht(30); log('gestippeld:', globalThis.__map.src['perron-voorstel']?.data?.features?.length);
    document.querySelector(`[data-actie="stroom-aanleg"][data-id="${l.id}"]`)?.click(); await wacht(40);
    log('na aanleg:', JSON.stringify(S1.stroomCheck(sp, net, l)).slice(0, 80), 'actief', l.actief, l.wacht); } }
// voertuig samenstellen: loc + 3 dubbeldeksrijtuigen + stuurstand (1990), kopen, kopiëren
{ const sp = globalThis.__ovTest.spel, tekst = () => document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  document.querySelector('[data-paneel="vloot"]').click(); await wacht(30);
  document.querySelector('[data-actie="bouwer-open"][data-m="trein"]')?.click(); await wacht(30);
  const zet = async (i, v) => { const e = document.querySelector(`[data-wijzig="bw-type"][data-i="${i}"]`); if (!e) { log('geen kaart', i); return; } e.value = v; e.dispatchEvent(new window.Event('change')); await wacht(30); };
  const los = (await import('../js/vloot.js')).beschikbaarLos(sp.jaar), loc = los.find(x => x.soort === 'loc'), rt = los.find(x => x.soort === 'rijtuig'), st = los.find(x => x.soort === 'stuurstand');
  if (loc && rt) { document.querySelector('[data-actie="bw-opbouw"][data-w="loc"]')?.click(); await wacht(30);
    await zet(0, loc.id); document.querySelector('[data-actie="bw-erbij"]').click(); await wacht(30); await zet(1, rt.id);
    document.querySelector('[data-actie="bw-erbij"]').click(); await wacht(30); document.querySelector(`[data-actie="bw-cat"][data-i="2"][data-w="${st ? 'stuurstand' : 'loc'}"]`)?.click(); await wacht(30);
    await zet(2, st ? st.id : loc.id); log('aandrijving kaart 0:', document.querySelector('.bouwkaart .aandrijving')?.textContent.replace(/\s+/g, ' '));
    const n = document.querySelector('[data-wijzig="bw-n"][data-i="1"]'); n.value = 3; n.dispatchEvent(new window.Event('change')); await wacht(30);
    log('bouwer:', tekst().slice(tekst().indexOf('Topsnelheid') - 120, tekst().indexOf('Topsnelheid') + 260));
    log('foto/tekening kaart 0:', document.querySelector('.bouwkaart .foto')?.innerHTML.slice(0, 60));
    document.querySelector('[data-actie="bw-ink"][data-i="1"]')?.click(); await wacht(30); log('interieur in bouwer:', tekst().slice(0, 100));
    document.querySelector('[data-actie="sw-splits"][data-w="0"]')?.click(); await wacht(20); document.querySelector('[data-actie="serie-kies"]')?.click(); await wacht(30);
    log('na interieur: kaart 1 =', sp.series.find(x => x.id === document.querySelector('[data-wijzig="bw-type"][data-i="1"]')?.value)?.naam);
    sp.geld += 100e6; document.getElementById('bw-aantal').value = 2; document.querySelector('[data-actie="bw-koop"]')?.click(); await wacht(40);
    log('gekocht samenstelling:', JSON.stringify(sp.samenstellingen), '| vloot:', tekst().match(/Samengestelde treinen.{0,160}/)?.[0]);
    document.querySelector('[data-actie="bouwer-open"][data-type]')?.click(); await wacht(30); log('kopie:', tekst().match(/Topsnelheid.{0,80}/)?.[0]); } }
// drukte: provincie waarschuwt en trekt na 7 dagen de subsidie in
{ const sp = globalThis.__ovTest.spel, l = sp.lijnen.find(x => !x.bijzonder && x.actief);
  if (l) { l.concessie = true; const r = [];
    for (let k = 0; k < 9; k++) { l.dag = { vraag: 2000, achter: 300 }; sp.tijd = 29 * 60; globalThis.__ovTest.dagVoorbij(); r.push(`${k}:${l.drukSinds != null ? 'w' : '-'}${l.concessie ? 'c' : 'X'}`); }
    log('drukte', l.nr, r.join(' ')); } }
// lening afsluiten en aflossen
{ const sp = globalThis.__ovTest.spel; const g0 = sp.geld; document.querySelector('[data-paneel="geld"]').click(); await wacht(30);
  document.querySelector('[data-actie="lenen"][data-b="10000000"]')?.click(); await wacht(20);
  log('lening:', sp.lening, 'geld +', Math.round(sp.geld - g0), '|', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').match(/Geleend.{0,120}/)?.[0]);
  document.querySelector('[data-actie="aflossen"][data-b="5000000"]')?.click(); await wacht(20); log('na aflossen:', sp.lening); }
// perrons: vormen, eilandperron bouwen, voortgang, versneld bouwen; enkelspoor verdubbelen
{ const sp = globalThis.__ovTest.spel, st = globalThis.__ovTest.stations.find(x => x.n === 'Naarden-Bussum') || globalThis.__ovTest.stations.find(x => x.s === 'trein');
  const tekst = () => document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  const G3 = await import('../js/geo.js'), [la, lo] = G3.rdNaarWgs(st.x, st.y); globalThis.__map.easeTo({ center: [lo, la], zoom: 16 }); await wacht(50);
  document.querySelector('[data-tool="perron"]')?.click(); globalThis.__map.vuur('click', { point: { x: 600, y: 400 } }); await wacht(80);
  log('perronvoorstel:', tekst().slice(0, 300));
  for (const v of ['eiland', 'kop', 'kop2', 'langs', 'kopLangs']) { const r = document.querySelector(`[data-wijzig="perron-vorm"][value="${v}"]`); if (!r) { log('vorm niet aangeboden:', v); continue; } r.checked = true; r.dispatchEvent(new window.Event('change')); await wacht(40); log('vorm', v, '→', tekst().match(/Kosten.{0,60}/)?.[0]); }
  const r = document.querySelector('[data-wijzig="perron-vorm"][value="eiland"]'); r.checked = true; r.dispatchEvent(new window.Event('change')); await wacht(40);
  const n0 = sp.spoor.length; document.querySelector('[data-actie="perron-bouw"]')?.click(); await wacht(50);
  log('gebouwd: sporen erbij', sp.spoor.length - n0, '| bouw-teller', document.getElementById('b-bouw')?.textContent);
  document.querySelector('[data-paneel="bouw"]').click(); await wacht(30); log('bouwpaneel:', tekst().slice(0, 300));
  document.querySelector('[data-actie="spoed"]')?.click(); await wacht(30); log('na versnellen:', tekst().match(/Klaar om.{0,80}/)?.[0]);
  // verdubbelen: een stuk enkelspoor zoeken
  const t = globalThis.__ovTest.net.takken.find(x => x.sporen === 1 && x.dienst === 0 && x.soort === 0 && x.lengte > 2000 && x.lengte < 6000 && !x.eind);
  if (t) { const m = t.pts.length >> 1 & ~1; const [la2, lo2] = G3.rdNaarWgs(t.pts[m], t.pts[m + 1]); globalThis.__map.easeTo({ center: [lo2, la2], zoom: 15 }); await wacht(50);
    document.querySelector('[data-tool="spoor"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Spoor erbij (2e, 3e, 4e spoor)').click();
    globalThis.__map.vuur('click', { point: { x: 600, y: 400 } }); await wacht(60); log('verdubbelvoorstel:', tekst().slice(0, 260));
    document.querySelector('[data-actie="perron-bouw"]')?.click(); await wacht(40);
    const t0 = sp.tijd; sp.tijd += 130; globalThis.__ovTest.bouwOpleveren(); globalThis.__ovTest.hud();
    log('na 130 spelminuten: tak sporen', t.sporen, '| open projecten', document.getElementById('b-bouw')?.hidden ? 0 : document.getElementById('b-bouw')?.textContent); }
  else log('geen enkelspoor gevonden');
  document.querySelector('[data-tool="kijk"]')?.click(); }
// nieuwe bushalte: echte naam (halte uit de dienstregeling in de buurt, of straat uit de kaart)
{ const sp = globalThis.__ovTest.spel; globalThis.__map.querySourceFeatures = (src, o) => o.sourceLayer === 'transportation_name' ? [{ properties: { name: 'Stationsplein', class: 'minor' }, geometry: { type: 'LineString', coordinates: [[globalThis.__map.c.lng - 0.001, globalThis.__map.c.lat], [globalThis.__map.c.lng + 0.001, globalThis.__map.c.lat]] } }] : [];
  const G2 = await import('../js/geo.js'), [bla, blo] = G2.rdNaarWgs(153760, 462290);
  for (const [lng, lat] of [[5.3880, 52.1550], [5.4012, 52.1601], [blo, bla]]) { globalThis.__map.easeTo({ center: [lng, lat], zoom: 16 }); await wacht(50);
    document.querySelector('[data-tool="halte"]').click(); [...document.querySelectorAll('#hint button')].find(x => x.textContent === 'Bushalte').click();
    globalThis.__map.vuur('click', { point: { x: 600, y: 400 } }); await wacht(50); log('nieuwe bushalte:', sp.haltes.at(-1)?.naam); }
  delete globalThis.__map.querySourceFeatures; document.querySelector('[data-tool="kijk"]')?.click(); }
// interieur: nieuwe serie met premium (massagestoelen) en restauratie kopen, lijn erop zetten, catering en restauratie per lijn, verbouwen
{ const sp = globalThis.__ovTest.spel, l = sp.lijnen.filter(x => !x.bijzonder && x.modus === 'trein').at(-1);
  if (l) { const tekst = () => document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
    const basis = (await import('../js/comfort.js')).basisId(l.typeId); sp.voertuigen[basis] = Math.max(4, sp.voertuigen[basis] || 0);
    document.querySelector('[data-paneel="vloot"]').click(); await wacht(50);
    document.querySelector(`[data-actie="serie-open"][data-type="${basis}"]`).click(); await wacht(50);
    log('serie-paneel:', tekst().slice(0, 160));
    const zet = async (sel, v, chk) => { const e = document.querySelector(sel); if (!e) { log('NIET GEVONDEN', sel); return; } if (chk) e.checked = true; else e.value = v; e.dispatchEvent(new window.Event('change')); await wacht(30); };
    document.querySelector('[data-actie="sw-splits"][data-w="0"]').click(); await wacht(30);
    await zet('[data-wijzig="sw"][data-w="0"][data-d="1"][data-veld="soort"]', 'rest');
    await zet('[data-wijzig="sw"][data-w="1"][data-d="0"][data-veld="klasse"]', 'P');
    await zet('[data-wijzig="sw"][data-w="1"][data-d="0"][data-veld="stoel"]', 'massage');
    if (document.querySelector('[data-wijzig="sw"][data-w="2"][data-d="0"][data-veld="klasse"]')) await zet('[data-wijzig="sw"][data-w="2"][data-d="0"][data-veld="klasse"]', '4');
    await zet('[data-wijzig="sv"][data-v="koffie"]', 0, true);
    log('ontwerp:', tekst().match(/Per voertuig:.{0,200}/)?.[0], '| naam', document.getElementById('sn-naam')?.value);
    document.querySelector('[data-actie="serie-koop"]').click(); await wacht(50);
    const serie = sp.series.at(-1); log('gekocht:', serie?.naam, sp.voertuigen[serie?.id], '| vloot heeft rij:', (document.querySelector('[data-paneel="vloot"]').click(), await wacht(30), tekst().includes(serie?.naam)));
    // verbouwen: 2 standaard naar de nieuwe serie
    document.querySelector(`[data-actie="serie-open"][data-type="${serie.id}"]`).click(); await wacht(30);
    const vs = document.querySelector('[data-wijzig="sn-van"]'); vs.value = basis; vs.dispatchEvent(new window.Event('change')); await wacht(30);
    document.getElementById('sn-n').value = 2; document.querySelector('[data-actie="serie-verbouw"]')?.click(); await wacht(50);
    log('na verbouwen:', basis, sp.voertuigen[basis], serie.naam, sp.voertuigen[serie.id]);
    // samenstelling: loc + losse rijtuigen + stuurstand
    { const V = await import('../js/vloot.js'); const los = V.beschikbaarLos(sp.jaar); const loc = los.find(x => x.soort === 'loc'), rt = los.find(x => x.soort === 'rijtuig'), st = los.find(x => x.soort === 'stuurstand');
      if (loc && rt) { l._sam = [loc.id, rt.id, rt.id, rt.id, ...(st ? [st.id] : [])];
        document.querySelector('[data-paneel="lijnen"]').click(); document.querySelector(`[data-actie="toon-lijn"][data-id="${l.id}"]`)?.click(); await wacht(100);
        log('samenstelling ontwerp:', tekst().match(/Samenstelling.{0,400}/)?.[0]);
        document.querySelector('[data-actie="sam-toepassen"]')?.click(); await wacht(100);
        const T = V.TYPE[l.typeId]; log('lijn rijdt met', l.typeId, T?.vmax, 'km/u acc', T?.acc?.toFixed(2), 'keerExtra', T?.keerExtra, 'nodig', l.nodig, 'inzetbaar', (await import('../js/spel.js')).beschikbaarVoor(sp, l), 'duur', Math.round(l.duur / 60));
        document.querySelector('[data-actie="koop-nodig"]')?.click(); await wacht(50);
        log('na koop: inzetbaar', (await import('../js/spel.js')).beschikbaarVoor(sp, l), 'van', l.nodig, '| capaciteit', (await import('../js/spel.js')).capaciteit(l), '| uiterlijk bakken', (await import('../js/voertuig.js')).uiterlijk(l.typeId, 'trein').bakken.length);
        const O = await import('../js/omloop.js'); log('omloop samenstelling:', O.maakOmloop([l]).voertuigen.length, 'treinen'); } }
    // bezetting: hogere klasse mag lager zitten, niet andersom
    { const R = await import('../js/reizigers.js'); log('bezetting 2e vol:', JSON.stringify(R.bezettingKlassen(100, [{ klasse: '1', zit: 20, sta: 0, aandeel: 0.5 }, { klasse: '2', zit: 30, sta: 10, aandeel: 0.5 }]))); }
    // lijn op de serie zetten, catering en restauratie deels open
    l.typeId = serie.id; l._sam = null; (await import('../js/spel.js')).herbereken(l);
    document.querySelector('[data-paneel="lijnen"]').click(); document.querySelector(`[data-actie="toon-lijn"][data-id="${l.id}"]`)?.click(); await wacht(100);
    const c = document.querySelector('[data-wijzig="lcatering"][data-k="1"]'); if (c) { c.value = '2'; c.dispatchEvent(new window.Event('change')); await wacht(30); }
    const rs = document.querySelector('[data-wijzig="lrest"][data-veld="soort"]'); if (rs) { rs.value = 'deel'; rs.dispatchEvent(new window.Event('change')); await wacht(30); }
    const t = tekst(); log('prijzen en catering:', t.slice(t.indexOf('Prijzen en catering'), t.indexOf('Prijzen en catering') + 600));
    log('capaciteit', (await import('../js/spel.js')).capaciteit(l), 'catering', JSON.stringify(l.catering), 'restauratie', JSON.stringify(l.restauratie)); } }
// heen en terug op eigen spoor? (lijnen die twee richtingen rijden)
{ const gezien = new Set();
  for (const l of [...zl.map(v => v.lijn), ...globalThis.__ovTest.spel.lijnen]) { if (gezien.has(l) || !l._banen) continue; gezien.add(l);
    const [h, t] = l._banen, ds = [];
    let rechts = 0, n2 = 0; const H = h.route.pts, T = t.route.pts;
    for (let i = 2; i < H.length - 2; i += 40) { let bd = 1e9, bk = 0; for (let k = 0; k < T.length; k += 2) { const d = Math.hypot(T[k] - H[i], T[k + 1] - H[i + 1]); if (d < bd) { bd = d; bk = k; } } ds.push(bd);
      if (bd > 2 && bd < 15) { const ux = H[i + 2] - H[i - 2], uy = H[i + 3] - H[i - 1]; n2++; if ((T[bk] - H[i]) * -uy + (T[bk + 1] - H[i + 1]) * ux > 0) rechts++; } } // terug links van heen = beide rechts
    ds.sort((a, b) => a - b);
    log('rijbanen', l.naam, 'afstand heen-terug mediaan', ds[ds.length >> 1].toFixed(1), 'm; deel >2 m:', (ds.filter(d => d > 2).length / ds.length).toFixed(2), '; rechts rijden waar dubbelspoor:', (rechts / (n2 || 1)).toFixed(2));
  }
  log('lijnen met eigen rijbaan per richting:', gezien.size); }
// netjes op het spoor? afstand van getekende rail-voertuigen tot het dichtstbijzijnde spoor
{ const net = globalThis.__ovTest.net, sp = globalThis.__ovTest.spel; const afst = [];
  for (const v of zl) { const m = v.lijn?.modus; if (!['trein', 'metro', 'tram', 'sneltram'].includes(m) || v.verborgen) continue;
    const r = net.dichtsteTak(v.x, v.y, m === 'sneltram' ? 'sneltram' : m, sp.jaar, 60); afst.push(r ? r.d : 60); }
  afst.sort((a, b) => a - b);
  const ergst = zl.filter(v => ['trein', 'metro', 'tram', 'sneltram'].includes(v.lijn?.modus) && !v.verborgen).map(v => ({ v, d: (net.dichtsteTak(v.x, v.y, v.lijn.modus, sp.jaar, 60) || { d: 60 }).d })).filter(x => x.d > 3).sort((a, b) => b.d - a.d).slice(0, 8);
  for (const { v, d } of ergst) log('  naast spoor', d.toFixed(0), 'm:', v.lijn.modus, v.lijn.nr || v.lijn.naam, '| wacht', v.wacht || '-', '| baan', v.baan ? (v.baan === v.lijn._banen?.[0] ? 'heen' : v.baan === v.lijn._banen?.[1] ? 'terug' : 'opstel') : 'route', '| spoor', v.lijn._spoor, '| f', v.f?.toFixed?.(2));
  if (afst.length) log('op het spoor:', afst.length, 'voertuigen; mediaan', afst[afst.length >> 1].toFixed(1), 'm; >3 m:', afst.filter(d => d > 3).length, '; >10 m:', afst.filter(d => d > 10).length, '; ergste', afst.slice(-5).map(d => d.toFixed(0)).join(',')); }
if (zl.length) {
  if (process.env.DETAIL) for (const v of zl.slice(0, 2)) { const l = v.lijn; console.log(JSON.stringify({ naam: l.naam, modus: l.modus, spoor: l._spoor, n: l.route.pts.length / 2, lengte: Math.round(l.route.lengte), bbox: l.bbox, haltes: l.haltes.map(h => [h.naam, Math.round(h.x), Math.round(h.y)]), km: l.km?.map(Math.round), pos: [Math.round(v.x), Math.round(v.y)], vertrek: v.vertrek, r: v.r })); }
  const v = zl.find(v => v.px > 0 && v.px < W && v.py > 0 && v.py < H) || zl[0];
  globalThis.__map.vuur('click', { point: { x: v.px, y: v.py } });
  await wacht(200);
  const t = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ');
  log('ritpaneel:', t.slice(0, 220));
  for (const b of document.querySelectorAll('#paneel-inhoud button')) { try { b.click(); } catch (e) { fouten.push('knop ' + b.textContent + ': ' + e.stack); } await wacht(20); }
  globalThis.__map.vuur('click', { point: { x: v.px, y: v.py } }); await wacht(150);
  { const t = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' '); log('reizigers:', t.indexOf('Reizigers') >= 0 ? t.slice(t.indexOf('Reizigers'), t.indexOf('Reizigers') + 330) : 'NIET GEVONDEN in: ' + t.slice(0, 900)); }
  // ook een trein bekijken (eigen of ander), als die in beeld is
  const trein = zl.find(x => x.lijn.modus === 'trein' && !x.wacht);
  if (trein) { globalThis.__map.vuur('click', { point: { x: trein.px, y: trein.py } }); await wacht(150);
    const t = document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' '); log('trein', trein.lijn.naam, '→', t.slice(t.indexOf('Halteaan'), t.indexOf('Halteaan') + 420), '…', t.slice(t.indexOf('Reizigers'), t.indexOf('Reizigers') + 330)); }
  globalThis.__map.vuur('click', { point: { x: v.px, y: v.py } }); await wacht(100);
  log('alle knoppen in ritpaneel geklikt');
  globalThis.__map.vuur('click', { point: { x: v.px, y: v.py } }); await wacht(100);
  document.querySelector('[data-actie="volg"]')?.click(); await wacht(1500);
  log('volgen: kaart op', JSON.stringify(globalThis.__map.c), 'voertuig', v.lijn.naam);
  document.querySelector('[data-actie="sel-lijn"]')?.click(); await wacht(300);
  log('lijnpaneel na Toon lijn:', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').slice(0, 160), '| selectie-lijnen op kaart:', globalThis.__map.src.selectie?.data?.features?.length, 'haltes:', globalThis.__map.src['selectie-haltes']?.data?.features?.length);
  const rij = document.querySelector('[data-actie="toon-voertuig"]'); log('voertuigen in lijnpaneel:', document.querySelectorAll('[data-actie="toon-voertuig"]').length);
  rij?.click(); await wacht(200); log('na klik op voertuig uit lijst:', document.getElementById('paneel-inhoud').textContent.replace(/\s+/g, ' ').slice(0, 140));
  globalThis.__map.vuur('dragstart'); await wacht(50);
}
document.querySelector('.snelheid [data-s="50"]')?.click();
await wacht(1500);
log('klok', document.getElementById('b-klok').textContent, 'geld', document.getElementById('b-geld').textContent);
rafAan = false;
console.log(fouten.length ? `FOUTEN (${fouten.length}):\n` + fouten.slice(0, 15).join('\n---\n') : 'GEEN FOUTEN');
process.exit(fouten.length ? 1 : 0);
