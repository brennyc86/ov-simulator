// Routes van andere vervoerders (vormen uit de dienstregeling) op het echte spoor leggen, zodat
// treinen, metro's en trams netjes over de getekende sporen rijden. In Nederland rijden treinen
// rechts: bij meer sporen naast elkaar kiezen we het spoor rechts van de rijrichting. In België, Luxemburg en
// Frankrijk rijden treinen op het hoofdspoor links (trams en metro's rijden er wel rechts).
import { glad, LINKS } from './net.js';
import { wgsNaarRd } from './geo.js';

const SOORTEN = { trein: [0, 4, 8], sneltram: [1, 3, 2], metro: [2, 1], tram: [3, 1] };

// Elzas en Moezel (Frans, maar het spoor is in de Duitse tijd aangelegd: daar rijden treinen rechts). Grove omtrek.
const ELZAS = [[49.48, 5.94], [49.2, 6.02], [48.95, 6.1], [48.85, 6.3], [48.75, 6.7], [48.55, 6.9], [48.35, 7.1], [48.1, 7.05], [47.75, 6.85],
  [47.42, 7.0], [47.55, 7.6], [48.0, 7.6], [48.97, 8.23], [49.05, 7.9], [49.15, 7.4], [49.11, 7.1], [49.24, 6.95], [49.3, 6.6], [49.47, 6.37]].map(([la, lo]) => wgsNaarRd(la, lo));
export function elzas(x, y) {
  let n = 0;
  for (let i = 0, j = ELZAS.length - 1; i < ELZAS.length; j = i++) {
    const [ax, ay] = ELZAS[j], [bx, by] = ELZAS[i];
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) n++;
  }
  return n % 2 === 1;
}

function herbemonster(pts, stap) {
  const uit = [pts[0], pts[1]];
  let rest = 0;
  for (let k = 2; k < pts.length; k += 2) {
    const ax = pts[k - 2], ay = pts[k - 1], bx = pts[k], by = pts[k + 1], l = Math.hypot(bx - ax, by - ay);
    if (l < 1e-6) continue;
    let s = stap - rest;
    while (s <= l) { uit.push(ax + (bx - ax) * s / l, ay + (by - ay) * s / l); s += stap; }
    rest = l - (s - stap);
  }
  uit.push(pts[pts.length - 2], pts[pts.length - 1]);
  return uit;
}

// geeft nieuwe punten [x,y,...] of null als er geen spoor in de buurt ligt
export function opSpoor(net, pts, modus, jaar) {
  const toegestaan = SOORTEN[modus];
  if (!toegestaan || pts.length < 4) return null;
  const p = herbemonster(pts, 20);
  // eenmalig een klein raster (cellen van 60 m) met de spoorstukken langs deze route: veel sneller dan per punt alle
  // sporen in de buurt doorzoeken
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { bx0 = Math.min(bx0, p[i]); bx1 = Math.max(bx1, p[i]); by0 = Math.min(by0, p[i + 1]); by1 = Math.max(by1, p[i + 1]); }
  const C = 60, cel = new Map(), gezien = new Set();
  const langs = new Set(); for (let i = 0; i < p.length; i += 2) langs.add(Math.floor(p[i] / C) + ',' + Math.floor(p[i + 1] / C));
  const km = new Set(); for (let i = 0; i < p.length; i += 2) { const a = Math.floor(p[i] / 1000), b = Math.floor(p[i + 1] / 1000); for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) km.add((a + da) + ',' + (b + db)); }
  for (const kk of km) {
    for (const t of net.tRaster.get(kk) || []) {
      if (gezien.has(t)) continue; gezien.add(t);
      if (!toegestaan.includes(t.soort) || t.weg || (t.start && t.start > jaar) || (t.eind && t.eind <= jaar)) continue;
      const [x0, y0, x1, y1] = t.bbox;
      if (x1 < bx0 - 30 || x0 > bx1 + 30 || y1 < by0 - 30 || y0 > by1 + 30) continue;
      const q = t.pts;
      for (let k = 2; k < q.length; k += 2) {
        const ax = q[k - 2], ay = q[k - 1], dx = q[k] - ax, dy = q[k + 1] - ay, l2 = dx * dx + dy * dy; if (l2 < 1e-6) continue;
        const seg = { t, ax, ay, dx, dy, l2 };
        for (let cx = Math.floor((Math.min(ax, ax + dx) - 30) / C); cx <= Math.floor((Math.max(ax, ax + dx) + 30) / C); cx++)
          for (let cy = Math.floor((Math.min(ay, ay + dy) - 30) / C); cy <= Math.floor((Math.max(ay, ay + dy) + 30) / C); cy++) {
            const k2 = cx + ',' + cy; if (!langs.has(k2)) continue; // alleen cellen waar de route langs komt
            let l = cel.get(k2); if (!l) cel.set(k2, l = []); l.push(seg);
          }
      }
    }
  }
  const uit = [];
  let vorige = null, geraakt = 0;
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i], y = p[i + 1];
    const j = Math.min(p.length - 2, i + 2), h = Math.max(0, i - 2);
    let ux = p[j] - p[h], uy = p[j + 1] - p[h + 1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    let beste = null, bk = Infinity;
    for (const { t, ax, ay, dx, dy, l2 } of cel.get(Math.floor(x / C) + ',' + Math.floor(y / C)) || []) {
      const f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      const px = ax + dx * f, py = ay + dy * f;
      const d = Math.hypot(x - px, y - py);
      if (d > 30) continue;
      const l = Math.sqrt(l2), richting = Math.abs((dx * ux + dy * uy) / l);
      if (richting < 0.85) continue;                         // dwars liggend spoor (overweg, wissel naar elders)
      let rechts = uy * (px - x) - ux * (py - y);            // > 0: spoor ligt rechts van de rijrichting
      if (LINKS[t.land || 0] && (t.soort === 0 || t.soort === 4) && !elzas(px, py)) rechts = -rechts; // linksrijden
      // rechts houden: het spoor direct rechts krijgt voorrang, maar niet verder dan het naastgelegen spoor
      const kosten = d - 1.25 * Math.max(-6, Math.min(rechts, 6)) + (t.dienst ? 8 : 0) + (vorige && vorige !== t ? 1.5 : 0) + (1 - richting) * 40;
      if (kosten < bk) { bk = kosten; beste = { px, py, t }; }
    }
    if (beste) { uit.push(beste.px, beste.py); vorige = beste.t; geraakt++; }
    else { uit.push(x, y); vorige = null; }
  }
  if (geraakt < (p.length / 2) * 0.5) return null;
  // Punten blijven precies op het spoor (geen gemiddelde: dat snijdt bochten af en legt de trein tussen twee sporen).
  // Alleen waar de trein van spoor wisselt een korte, rechte overgang (zoals over een wissel), ~70 m lang.
  const gl = uit.slice(), n = uit.length / 2, W = 3;
  for (let i = 1; i < n; i++) {
    const sprong = Math.hypot(uit[i * 2] - uit[i * 2 - 2], uit[i * 2 + 1] - uit[i * 2 - 1]);
    if (sprong < 26) continue; // gewone stap (~20 m): zelfde spoor
    const a = Math.max(0, i - 1 - W), b = Math.min(n - 1, i + W);
    for (let k = a + 1; k < b; k++) { const f = (k - a) / (b - a); gl[k * 2] = uit[a * 2] + (uit[b * 2] - uit[a * 2]) * f; gl[k * 2 + 1] = uit[a * 2 + 1] + (uit[b * 2 + 1] - uit[a * 2 + 1]) * f; }
  }
  return glad(gl, 6);
}

// lijn bijwerken: nieuwe route, cumulatieve afstanden en haltes opnieuw op de route geprojecteerd
export function lijnOpSpoor(net, lijn, jaar) {
  // opnieuw proberen als er stukken zonder spoor waren en er intussen meer spoor geladen is
  if (lijn._spoor !== undefined && !(lijn._gaten && lijn._delenN !== (net.delen?.size || 0))) return;
  lijn._spoor = false;
  const ruw = lijn._ruw ||= { pts: lijn.route.pts, cum: lijn.cum }; // de oorspronkelijke vorm bewaren voor een volgende poging
  let gids = ruw.pts, gaten = 0;
  // zonder echte vorm (alleen rechte lijnen tussen haltes): eerst over het spoornet van halte naar halte
  let lengte = 0; for (let k = 2; k < gids.length; k += 2) lengte += Math.hypot(gids[k] - gids[k - 2], gids[k + 1] - gids[k - 1]);
  if (gids.length / 2 < lijn.haltes.length * 3 || lengte / (gids.length / 2) > 400) {
    const pts = [];
    for (let i = 1; i < lijn.haltes.length; i++) {
      const a = lijn.haltes[i - 1], b = lijn.haltes[i];
      const r = net.route([a.x, a.y], [b.x, b.y], lijn.modus, jaar);
      const ok = r && r.lengte < Math.hypot(b.x - a.x, b.y - a.y) * 2.5 + 500;
      if (!ok) gaten++;
      const stuk = ok ? r.pts : [a.x, a.y, b.x, b.y];
      pts.push(...(pts.length ? stuk.slice(2) : stuk));
    }
    if (pts.length >= 4) gids = pts;
  }
  lijn._gaten = gaten; lijn._delenN = net.delen?.size || 0;
  const nieuw = opSpoor(net, gids, lijn.modus, jaar) || (gids !== lijn.route.pts ? glad(gids, 30) : null);
  if (!nieuw) return;
  const cum = [0];
  for (let k = 2; k < nieuw.length; k += 2) cum.push(cum[cum.length - 1] + Math.hypot(nieuw[k] - nieuw[k - 2], nieuw[k + 1] - nieuw[k - 1]));
  // haltes: dichtstbijzijnd punt verder langs de route dan de vorige halte
  const km = [];
  let start = 0;
  for (const h of lijn.haltes) {
    let bd = Infinity, bi = start;
    for (let i = start; i < cum.length; i++) {
      const d = Math.hypot(nieuw[i * 2] - h.x, nieuw[i * 2 + 1] - h.y);
      if (d < bd) { bd = d; bi = i; }
      if (bd < 20 && d > bd + 300) break;
    }
    km.push(cum[bi]); start = bi;
  }
  lijn.route = { ...lijn.route, pts: nieuw, lengte: cum[cum.length - 1] };
  lijn.cum = cum; lijn.km = km; lijn._spoor = true;
}

// Rijbanen voor weergave van lijnen die in twee richtingen rijden (eigen lijnen, nagebouwde lijnen):
// heen en terug elk op het spoor rechts van hun rijrichting. De route zelf (opslag, rijtijden) blijft gelijk.
// lijn._banen = [heen, terug], elk { route: {pts}, cum, km } met km per halte in de volgorde van die rijrichting.
function baanVan(pts, haltes) {
  const cum = [0];
  for (let k = 2; k < pts.length; k += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]));
  const km = [];
  let start = 0;
  for (const h of haltes) {
    let bd = Infinity, bi = start;
    for (let i = start; i < cum.length; i++) {
      const d = Math.hypot(pts[i * 2] - (h.sx ?? h.x), pts[i * 2 + 1] - (h.sy ?? h.y));
      if (d < bd) { bd = d; bi = i; }
      if (bd < 20 && d > bd + 300) break;
    }
    km.push(cum[bi]); start = bi;
  }
  return { route: { pts }, cum, km };
}
// Het stuk rond een halte omleiden over het spoornet naar het gekozen perronspoor: van ~700 m ervoor over de
// wissels naar dat spoor en daarna weer terug naar het spoor van de route (met rijrichting, dus niet door een perron).
// Liggen de wissels verder weg, dan een ruimer stuk. doel(i) geeft { t: tak, x, y } (stopplek op dat spoor) of null.
function afstandTot(p, x, y) { // kleinste afstand van (x,y) tot de lijn p
  let d = Infinity;
  for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2], ay = p[k - 1], dx = p[k] - ax, dy = p[k + 1] - ay, f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-9))); d = Math.min(d, Math.hypot(x - ax - dx * f, y - ay - dy * f)); }
  return d;
}
// extra punten op lange rechte stukken (hooguit 10 m uit elkaar): de stopplek van een trein ligt altijd op een punt
function verdicht(q) {
  const uit = [q[0], q[1]];
  for (let k = 2; k < q.length; k += 2) { const dx = q[k] - q[k - 2], dy = q[k + 1] - q[k - 1], l = Math.hypot(dx, dy); if (l < 0.01) continue;
    const m = Math.ceil(l / 10); for (let f = 1; f <= m; f++) uit.push(q[k - 2] + dx * f / m, q[k - 1] + dy * f / m); }
  return uit;
}
function viaPerron(net, p, n, doel, modus, jaar, mis) {
  for (let i = 0; i < n; i++) {
    let d = doel(i); if (!d) continue;
    const cum = [0]; for (let k = 2; k < p.length; k += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]));
    let j = 0, bd = Infinity; for (let k = 0; k < cum.length; k++) { const e = Math.hypot(p[k * 2] - d.x, p[k * 2 + 1] - d.y); if (e < bd) { bd = e; j = k; } }
    if (bd > 400) continue; // geen halte op deze route
    const langs = t => { for (let k = 0; k < cum.length; k++) if (Math.abs(cum[k] - cum[j]) < 120 && afstandTot(t.pts, p[k * 2], p[k * 2 + 1]) > 1.5) return false; return true; };
    // kant: -1 = aankomst, 1 = vertrek; geeft { k: punt van de route, pts } of null (omweg of geen verbinding)
    const been = kant => { const D = [d.x, d.y]; if (kant < 0 ? !i || !j : i === n - 1 || j === cum.length - 1) return { k: kant < 0 ? 0 : cum.length - 1, pts: D }; // begin- of eindpunt
      for (const af of [700, 1300, 2200]) {
        let k = j; while (k > 0 && k < cum.length - 1 && Math.abs(cum[j] - cum[k]) < af) k += kant;
        const Q = [p[k * 2], p[k * 2 + 1]], L = Math.abs(cum[j] - cum[k]), t = net.dichtsteTak(Q[0], Q[1], modus, jaar, 30)?.t, straal = L * 1.3 + 200;
        const r = t && (kant < 0 ? net.routeRichting(Q, D, modus, jaar, { vanTak: t, naarTak: d.t, straal }) : net.routeRichting(D, Q, modus, jaar, { vanTak: d.t, naarTak: t, straal }));
        if (r && r.lengte < L * 1.3 + 150) return { k, pts: r.pts };
        if (k === 0 || k === cum.length - 1) break;
      }
      return null; };
    let a = null, b = null;
    if (langs(d.t)) continue; // rijdt al langs dat perron
    a = been(-1); b = a && been(1);
    if (!b) { mis.push(i); // geen wissels naar dat spoor vanuit deze richting: dan netjes over het spoor waar hij al rijdt
      const q = net.dichtsteTak(p[j * 2], p[j * 2 + 1], modus, jaar, 30); if (!q || langs(q.t)) continue;
      d = q; a = been(-1); b = a && been(1); if (!b) continue; }
    p = [...p.slice(0, a.k * 2), ...verdicht([...a.pts, ...b.pts.slice(2)]), ...p.slice(b.k * 2 + 2)];
  }
  return p;
}
export function rijBanen(net, lijn, jaar, doel = null) {
  lijn._banenVan = lijn.route.pts; lijn._banen = null;
  const p = lijn.route.pts;
  if (!SOORTEN[lijn.modus] || p.length < 4 || !lijn.vertrek?.[1]?.length) return;
  const omgekeerd = [];
  for (let i = p.length - 2; i >= 0; i -= 2) omgekeerd.push(p[i], p[i + 1]);
  let heen = opSpoor(net, p, lijn.modus, jaar), terug = opSpoor(net, omgekeerd, lijn.modus, jaar);
  if (!heen || !terug) return;
  lijn._perronMis = [[], []]; // per richting de haltes waar het gekozen perronspoor niet te bereiken is
  if (doel) { const n = lijn.haltes.length; heen = viaPerron(net, heen, n, i => doel(0, i), lijn.modus, jaar, lijn._perronMis[0]); terug = viaPerron(net, terug, n, i => doel(1, i), lijn.modus, jaar, lijn._perronMis[1]); }
  lijn._banen = [baanVan(heen, lijn.haltes), baanVan(terug, [...lijn.haltes].reverse())];
}
