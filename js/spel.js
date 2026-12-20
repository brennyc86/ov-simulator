// Spelkern: bedrijf, lijnen, dienstregeling, voertuigposities, geld en reizigers.
import { vluchtProfiel, profielF } from './vlucht.js';
import { MODI, TYPE, standaardType } from './vloot.js';
import { bboxVan } from './net.js';
import { inzetbaar } from './markt.js';
import { inrichtingVan, klassenVan, vraagEffect, uurKosten, haltetijdFactor, nodigPer, nodigLijn } from './comfort.js';
import { heeftMix, toegewezen, inzetbaarMix, verdeling } from './mix.js';

export const TARIEF = {
  // instaptarief + per km (OV-chipkaart 2026, benaderd); trein degressief na 40 km
  bus: [1.08, 0.20], hov: [1.08, 0.20], tram: [1.08, 0.20], metro: [1.08, 0.20], sneltram: [1.08, 0.20],
  belbus: [3.00, 0.25], trein: [2.60, 0.21], veer: [2.50, 0.30], watertaxi: [8.00, 1.20], vlucht: [45, 0.35],
};
// subsidie per dienstregelingsuur bij een concessie (benadering)
export const SUBSIDIE_UUR = { bus: 45, hov: 50, tram: 65, metro: 80, sneltram: 70, belbus: 35, trein: 160, veer: 120, watertaxi: 0, vlucht: 0 };
export const BOETE = 50;
export const LOON = { controleur: 52, conducteur: 50 };
export const PERIODES = [
  { id: 'vroeg', naam: 'Vroeg', van: 5 * 60, tot: 7 * 60, vraag: 0.5 },
  { id: 'ochtendspits', naam: 'Ochtendspits', van: 7 * 60, tot: 9 * 60, vraag: 1.9 },
  { id: 'dal', naam: 'Dal', van: 9 * 60, tot: 16 * 60, vraag: 0.9 },
  { id: 'avondspits', naam: 'Avondspits', van: 16 * 60, tot: 18.5 * 60, vraag: 1.7 },
  { id: 'avond', naam: 'Avond', van: 18.5 * 60, tot: 24.5 * 60, vraag: 0.45 },
  { id: 'nacht', naam: 'Nacht', van: 24.5 * 60, tot: 29 * 60, vraag: 0.04 },
];
// In het weekend geen spits: later op gang, druk overdag en 's avonds (uitjes, familie, winkelen)
export const WEEKEND_VRAAG = { vroeg: 0.2, ochtendspits: 0.55, dal: 1.15, avondspits: 0.9, avond: 0.65, nacht: 0.1 };
// dag 0 van het spel is maandag 1 januari; een speljaar heeft 12 maanden van 30 dagen
export const WEEKDAG = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
export const MAAND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
export const weekdag = dag => ((dag % 7) + 7) % 7;
export const isWeekend = dag => weekdag(dag) >= 5;
export const datumTekst = (dag, kort = false) => {
  const d = ((dag % 360) + 360) % 360, w = WEEKDAG[weekdag(dag)], m = MAAND[Math.floor(d / 30)];
  return kort ? `${w.slice(0, 2)} ${d % 30 + 1} ${m.slice(0, 3)}` : `${w} ${d % 30 + 1} ${m}`;
};
export const vraagFactor = (dag, periode) => periode ? (isWeekend(dag) ? WEEKEND_VRAAG[periode.id] ?? periode.vraag : periode.vraag) : 0;
// zonshoogte (graden) in het midden van Nederland; tijd in minuten na middernacht (wintertijd, zomertijd apr–okt)
export function zonshoogte(dag, minuten) {
  const d = ((dag % 360) + 360) % 360, jd = d * 365 / 360;
  const zomer = d >= 85 && d < 300 ? 60 : 0;
  const dekl = -23.44 * Math.cos(2 * Math.PI * (jd + 10) / 365) * Math.PI / 180;
  const uurhoek = ((minuten - zomer - 60) / 60 - 12 + 5.3 / 15) * 15 * Math.PI / 180; // klok CET, lengte 5,3°O
  const lat = 52.2 * Math.PI / 180;
  return Math.asin(Math.sin(lat) * Math.sin(dekl) + Math.cos(lat) * Math.cos(dekl) * Math.cos(uurhoek)) * 180 / Math.PI;
}
// dienstregeling: in het weekend rijden de spitsritten niet (daldienst)
let weekendDienst = false;
export const zetWeekend = w => { weekendDienst = w; };
// de huidige speldag (voor laagfrequente lijnen: welke ritten rijden vandaag)
let dagNu = 0;
export const zetDag = d => { dagNu = d; };
export const ZWARTRIJDEN_BASIS = { bus: 0.012, hov: 0.02, tram: 0.07, metro: 0.05, sneltram: 0.06, belbus: 0.0, trein: 0.04, veer: 0.03, watertaxi: 0, vlucht: 0 };

export const euro = n => (n < 0 ? '−' : '') + '€ ' + Math.abs(Math.round(n)).toLocaleString('nl-NL');
export const euroKort = n => {
  const a = Math.abs(n), t = n < 0 ? '−' : '';
  if (a >= 1e9) return `${t}€ ${(a / 1e9).toFixed(1).replace('.', ',')} mld`;
  if (a >= 1e6) return `${t}€ ${(a / 1e6).toFixed(1).replace('.', ',')} mln`;
  if (a >= 1e4) return `${t}€ ${Math.round(a / 1e3)}k`;
  return euro(n);
};
export const klok = m => { m = ((Math.floor(m + 1e-6) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

let teller = 1;
export const nieuwId = p => `${p}${Date.now().toString(36)}${(teller++).toString(36)}`;

export function nieuwSpel({ naam, kleur, jaar, start, vervoerder, kapitaal }) {
  return {
    versie: 1, naam, kleur, jaar, start, vervoerder: vervoerder || null,
    dag: 0, tijd: 6 * 60, // minuten sinds middernacht
    geld: kapitaal, historie: [], maand: nieuweMaand(),
    voertuigen: {}, // typeId -> aantal in bezit (ook eigen series)
    series: [], // eigen interieurs: {id, basis, naam, ink}
    lijnen: [], haltes: [], // eigen haltes/stations {id, naam, modus, x, y, perrons, eigen}
    controle: { steekproef: 0, poortjes: false, chauffeur: true, ploegen: [] },
    berichten: [], verzoeken: [], goodwill: {}, spoor: [], prorail: [], volgendeAI: 2 * 1440,
    reputatie: 60,
  };
}
export function nieuweMaand() { return { inkomsten: 0, kaartjes: 0, boetes: 0, subsidie: 0, personeel: 0, energie: 0, afschrijving: 0, gebruik: 0, overig: 0, reizigers: 0, zwart: 0, betrapt: 0 }; }

// ---------------------------------------------------------------- lijnen en dienstregeling
export function maakLijn(spel, { nr, naam, modus, typeId, haltes, route, interval, eerste, laatste, concessie, richting }) {
  const lijn = {
    id: nieuwId('l'), nr, naam, modus, typeId, haltes, richting: richting || 'beide', // beide | heen (alleen deze richting) | rond (rondlijn) // haltes: [{naam,x,y,ref}]
    route, // {pts, lengte}
    interval: interval || { vroeg: 30, ochtendspits: 15, dal: 30, avondspits: 15, avond: 60 },
    eerste: eerste ?? 6 * 60, laatste: laatste ?? 23 * 60, offset: 0, concessie: !!concessie,
    kleur: MODI[modus]?.kleur || '#555', controle: 0, actief: true, startDag: spel.dag ?? 0,
  };
  herbereken(lijn);
  spel.lijnen.push(lijn);
  return lijn;
}

// ---------------------------------------------------------------- baanvaksnelheden
// Het spoornet (voor de maximumsnelheid per baanvak) wordt door main.js gezet.
let NET = null;
export const zetNet = n => { NET = n; };
let BAANJAAR = 2026;
export const zetBaanJaar = j => { BAANJAAR = j; };
// stopplekken langs het perron (main.js kent de perrons); per route eenmalig
let STOPZOEKER = null;
export const zetStopZoeker = f => { STOPZOEKER = f; };
const STANDAARD_V = { 0: 120, 1: 80, 2: 70, 3: 50, 4: 60, 5: 80, 6: 60 };
// stukken [{van, tot, v}] in meters langs de route, met de toegestane snelheid (km/u) van het spoor dat eronder ligt.
// Altijd uit de getekende route (en niet uit route.takken): die is na opslaan en laden hetzelfde, dus het minimum ook.
const baanCache = new WeakMap();
const SPOORMODI = ['trein', 'metro', 'sneltram', 'tram'];
function baanProfiel(lijn, factor) {
  if (!NET || !SPOORMODI.includes(lijn.modus)) return null;
  const pts = lijn.route.pts, sig = `${NET.takken?.length}:${NET.eigen?.length}:${lijn.modus}:${BAANJAAR}`, c = baanCache.get(pts);
  if (c?.sig === sig && c.net === NET) return c.uit;
  const L = lijn.cum[lijn.cum.length - 1], STAP = Math.max(50, Math.min(100, L / 4)), v = [];
  let mis = 0;
  for (let s = STAP / 2; s < L; s += STAP) {
    const [x, y] = puntOp(lijn, s), t = NET.dichtsteTak(x, y, lijn.modus, BAANJAAR, 40)?.t;
    if (!t) { mis++; v.push(null); continue; }
    v.push(t.dienst ? null : t.vmax || (t.soort === 0 ? (t.sporen >= 2 ? 130 : 100) : STANDAARD_V[t.soort] || 100));
  }
  let uit = null;
  if (v.length && mis < v.length / 2) {
    for (let i = 0; i < v.length; i++) if (v[i] == null) v[i] = v[i - 1] ?? v.find(x => x != null) ?? 80;
    // één los meetpunt dat langzamer is dan allebei de buren: een wissel of een spoor ernaast, geen snelheidsbeperking
    for (let i = 1; i < v.length - 1; i++) if (v[i] < v[i - 1] && v[i] < v[i + 1]) v[i] = Math.min(v[i - 1], v[i + 1]);
    uit = [];
    v.forEach((w, i) => { const l = uit[uit.length - 1], tot = i === v.length - 1 ? Infinity : (i + 1) * STAP * factor; if (l && l.v === w) l.tot = tot; else uit.push({ van: i * STAP * factor, tot, v: w }); });
  }
  baanCache.set(pts, { sig, net: NET, uit });
  return uit;
}
// Over de weg (bus, tram op straat): binnen de bebouwde kom 50, in centra en woonwijken 30, daarbuiten 80 km/u;
// snelbussen (HOV) halen buiten de kom 100 op autoweg/snelweg (een gewone streekbus houdt 80 aan). Plaatsen als cirkels.
let PLAATSEN = [];
export const zetPlaatsenVoorSnelheid = p => { PLAATSEN = (p || []).filter(x => x[3] >= 1500).map(x => ({ x: x[1], y: x[2], r: 250 + 9 * Math.sqrt(x[3]), rc: 120 + 3 * Math.sqrt(x[3]) })); };
function wegProfiel(lijn, factor) {
  if (!['bus', 'hov', 'belbus', 'tram'].includes(lijn.modus) || !PLAATSEN.length) return null;
  const pts = lijn.route.pts, cum = lijn.cum, uit = [];
  const buiten = lijn.modus === 'hov' ? 100 : lijn.modus === 'tram' ? 70 : 80;
  for (let i = 1; i < cum.length; i++) {
    const x = (pts[i * 2] + pts[i * 2 - 2]) / 2, y = (pts[i * 2 + 1] + pts[i * 2 - 1]) / 2;
    let v = buiten;
    for (const p of PLAATSEN) { const d = Math.abs(p.x - x) + Math.abs(p.y - y); if (d > p.r * 1.5) continue; const e = Math.hypot(p.x - x, p.y - y); if (e < p.rc) { v = 30; break; } if (e < p.r) v = Math.min(v, 50); }
    const van = cum[i - 1] * factor, tot = cum[i] * factor, l = uit[uit.length - 1];
    if (l && l.v === v) l.tot = tot; else uit.push({ van, tot, v });
  }
  return uit;
}
// Kortst mogelijke rijtijd (s) van a naar b (m langs de route), van stilstand tot stilstand: optrekken en remmen met de
// versnelling van het voertuig, nooit harder dan het voertuig kan of dan er op dat stuk spoor of weg mag.
function kortsteRijtijd(profiel, a, b, type) {
  const acc = type.acc || 0.5, st = [];
  for (const p of profiel) { const lo = Math.max(a, p.van), hi = Math.min(b, p.tot); if (hi > lo) st.push({ l: hi - lo, v: Math.max(5, Math.min(type.vmax, p.v)) / 3.6 }); }
  if (!st.length) return 0;
  // snelheid op de grenzen tussen de stukken: vooruit (optrekken) en terug (remmen)
  const n = st.length, g = new Array(n + 1).fill(0);
  for (let k = 1; k < n; k++) g[k] = Math.min(st[k - 1].v, st[k].v, Math.sqrt(g[k - 1] ** 2 + 2 * acc * st[k - 1].l));
  for (let k = n - 1; k > 0; k--) g[k] = Math.min(g[k], Math.sqrt(g[k + 1] ** 2 + 2 * acc * st[k].l));
  let t = 0;
  for (let k = 0; k < n; k++) {
    const { l, v } = st[k], u = g[k], w = g[k + 1], top = Math.min(v, Math.sqrt(acc * l + (u * u + w * w) / 2));
    t += (2 * top - u - w) / acc + Math.max(0, l - (2 * top * top - u * u - w * w) / (2 * acc)) / Math.max(0.5, top);
  }
  return t;
}
// Al het materieel dat op deze lijn kan rijden: het traagste bepaalt de kortste rijtijd
export const lijnTypen = l => [...new Set([l.typeId, ...(l.mix || []).filter(m => m.n > 0).map(m => m.id), l.altTypeId].filter(id => id && TYPE[id]))];
// kortste rijtijd per stuk (halte j-1 naar j in de volgorde van de lijn) en kortste stop, voor een of meer soorten materieel
export function minima(lijn, typen = lijnTypen(lijn)) {
  const n = lijn.haltes.length, L = lijn.cum[lijn.cum.length - 1], factor = lijn.route.lengte && L ? lijn.route.lengte / L : 1;
  const vlucht = lijn.modus === 'vlucht', profiel = vlucht ? null : baanProfiel(lijn, factor) || wegProfiel(lijn, factor), mod = MODI[lijn.modus];
  const km = lijn._kmRoute || lijn.km, rij = new Array(n).fill(0); let stop = 0;
  for (const id of typen.length ? typen : ['citealle']) {
    const type = TYPE[id] || TYPE.citealle;
    stop = Math.max(stop, Math.round(mod.halteTijd * haltetijdFactor(id)));
    const p = profiel || [{ van: 0, tot: Infinity, v: type.vmax * (['bus', 'belbus'].includes(lijn.modus) ? 0.55 : lijn.modus === 'tram' ? 0.6 : vlucht ? 0.8 : 0.9) }];
    for (let j = 1; j < n; j++) {
      const a = km[j - 1] * factor, b = km[j] * factor;
      rij[j] = Math.max(rij[j], Math.max(15, vlucht ? (b - a) / (type.vmax / 3.6 * 0.8) + 20 * 60 : kortsteRijtijd(p, a, b, type))); // vliegen: taxiën, opstijgen en naderen ~20 min
    }
  }
  return { rij, stop };
}
export const MARGE = 1.07; // speling in een automatisch gemaakt schema, zoals in een echte dienstregeling
// rijtijd zoals het spel die tot en met versie 1.128 na het laden uitrekende: alleen om een oud spel zijn tijden te laten houden
function oudeRijtijd(lijn, factor, j, type) {
  const d = (lijn.km[j] - lijn.km[j - 1]) * factor, a = lijn.km[j - 1] * factor, b = lijn.km[j] * factor, acc = type.acc || 0.5, prof = wegProfiel(lijn, factor);
  if (lijn.modus === 'vlucht') return (d / (type.vmax / 3.6 * 0.8) + 20 * 60) * MARGE;
  if (!prof) { const v = type.vmax / 3.6 * (['bus', 'belbus'].includes(lijn.modus) ? 0.55 : lijn.modus === 'tram' ? 0.6 : 0.8), e = Math.min(v, Math.sqrt(Math.max(1, d) * acc)); return (d / Math.max(2, e) + e / acc) * MARGE; }
  let t = 0, top = 0;
  for (const p of prof) { const l = Math.min(b, p.tot) - Math.max(a, p.van); if (l <= 0) continue; const v = Math.min(type.vmax * 0.97, p.v) / 3.6; t += l / v; top = Math.max(top, v); }
  if (!top) return d / (type.vmax * 0.97 / 3.6) * MARGE;
  return (Math.sqrt(Math.max(1, d) * acc) < top ? 2 * Math.sqrt(Math.max(1, d) / acc) : t + top / acc) * MARGE;
}
// Het ritschema ligt vast (lijn.schema): per stuk de rijtijd (s) en de normale stop. Ander materieel, een nieuwe versie of
// opnieuw laden verandert daar niets aan; alleen jij verandert het. rij: 'r:van>naar' -> [seconden, meters]
const stukSleutel = (lijn, r, i) => { const n = lijn.haltes.length, h = k => lijn.haltes[r ? n - 1 - k : k].naam; return `${r}:${h(i - 1)}>${h(i)}`; };
export const isBus = l => ['bus', 'hov', 'belbus'].includes(l.modus);

// rijtijden per halte (sec), km per halte langs de route en de vertrektijden
export function herbereken(lijn) {
  if (lijn.patroon) oudPatroon(lijn);
  const type = TYPE[lijn.typeId] || TYPE.citealle;
  const mod = MODI[lijn.modus];
  const pts = lijn.route.pts;
  if (STOPZOEKER && !lijn.ai && ['trein', 'metro', 'sneltram', 'tram'].includes(lijn.modus) && lijn._stopVan !== pts) { STOPZOEKER(lijn.haltes, pts); lijn._stopVan = pts; }
  // km van elke halte langs de route (oplopend dichtstbijzijnde punt)
  const cum = [0];
  for (let k = 2; k < pts.length; k += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]));
  const factor = lijn.route.lengte && cum[cum.length - 1] ? lijn.route.lengte / cum[cum.length - 1] : 1;
  let start = 0;
  lijn.km = lijn.haltes.map(h => {
    let beste = start, bd = Infinity;
    for (let i = start; i < cum.length; i++) {
      const d = Math.hypot(pts[i * 2] - (h.sx ?? h.x), pts[i * 2 + 1] - (h.sy ?? h.y)); // sx/sy: stopplek langs het perron
      if (d < bd) { bd = d; beste = i; }
    }
    start = beste;
    return cum[beste];
  });
  lijn.cum = cum;
  const extraHalte = lijn.modus === 'bus' && lijn.chauffeurControle ? 5 : 0, n = lijn.haltes.length;
  const oud = !!lijn._oud; delete lijn._oud; // spel van vóór het vaste schema: zijn tijden overnemen zoals ze waren
  lijn._kmRoute = lijn.km;
  if (lijn.echt?.km && lijn.echt.km.length === n) lijn.km = lijn.echt.km;
  // haltes erbij of eraf: extra wachttijden horen bij de halte, niet bij het volgnummer
  const namen = lijn.haltes.map(x => x.naam);
  if (lijn._hn && lijn.halteWacht && lijn._hn.join('|') !== namen.join('|')) {
    const o = lijn._hn, uit = {};
    for (const [k, m] of Object.entries(lijn.halteWacht)) { const [r, i] = k.split(':').map(Number), q = namen.indexOf(o[r ? o.length - 1 - i : i]); if (q >= 0) uit[`${r}:${r ? n - 1 - q : q}`] = m; }
    lijn.halteWacht = uit;
  }
  lijn._hn = namen;
  const min = lijn._minima = minima(lijn), echtT = lijn.echt?.t?.length === n ? lijn.echt.t : null;
  if (echtT && !lijn.typ0) lijn.typ0 = lijn.typeId;
  const schema = lijn.schema, vast = lijn.id && !lijn.ai && !echtT; // concepten en proefberekeningen (zonder id) leggen niets vast
  const stopT = schema?.h ?? (echtT ? minima(lijn, [lijn.typ0]).stop : oud ? Math.round(mod.halteTijd * haltetijdFactor(lijn.typeId)) : min.stop);
  lijn._halteTijd = stopT;
  const h = stopT + extraHalte;
  // de echte dienstregeling bewijst wat het materieel kan: rijdt die sneller dan onze berekening, dan geldt dat als ijking
  const ijk = new Array(n).fill(1);
  if (echtT) { const m0 = minima(lijn, [lijn.typ0]).rij; for (let j = 1; j < n; j++) ijk[j] = Math.min(1, Math.max(15, echtT[j] - echtT[j - 1] - (j < n - 1 ? h : 0)) / m0[j]); }
  const factorT = TYPE[lijn.typeId] ? type : TYPE.citealle, dw = lijn.halteWacht || {}, wens = lijn.aankomstWens || null;
  // per richting r in rijvolgorde: tr[r][i] = vertrek bij halte i (zonder extra wachten), trMin[r][i] = vroegst mogelijke aankomst,
  // _min[r][i] = kortste rijtijd van halte i-1 naar i
  lijn.tr = [[0], [0]]; lijn.trMin = [[0], [0]]; lijn._min = [[0], [0]];
  const nieuwRij = {};
  for (let r = 0; r < 2; r++) for (let i = 1; i < n; i++) {
    const j = r ? n - i : i, m = min.rij[j] * ijk[j], meter = Math.round((lijn._kmRoute[j] - lijn._kmRoute[j - 1]) * factor), k = stukSleutel(lijn, r, i);
    let rit = echtT ? Math.max(15, echtT[j] - echtT[j - 1] - (j < n - 1 ? h : 0)) : oud ? Math.max(15, oudeRijtijd(lijn, factor, j, factorT)) : m * MARGE;
    const q = schema?.rij?.[k];
    // een andere, langere route tussen deze haltes (omleiding, of de bus volgt nu pas de echte weg): dan geldt de oude tijd niet meer
    if (q && !(q[0] < m && q[1] > 0 && meter > q[1] * 1.05 + 100)) rit = q[0];
    const weg = lijn.tr[r][i - 1] + (dw[`${r}:${i - 1}`] || 0) * 60, w = wens?.[`${r}:${i}`];
    if (w != null) rit = Math.max(rit, Math.min(w - weg, rit + 30 * 60));
    if (vast || q || w != null) nieuwRij[k] = [Math.round(rit * 10) / 10, meter];
    lijn._min[r].push(m); lijn.trMin[r].push(weg + m);
    lijn.tr[r].push(weg + (nieuwRij[k]?.[0] ?? rit) + (i < n - 1 ? h : 0));
  }
  if (lijn.id && !lijn.ai) {
    if (vast) lijn.schema = { h: stopT, rij: nieuwRij };
    else if (schema || Object.keys(nieuwRij).length) lijn.schema = { ...(schema?.h != null ? { h: schema.h } : {}), rij: nieuwRij };
    delete lijn.aankomstWens;
  }
  lijn.t = lijn.tr[0]; if (echtT) lijn.t = echtT;
  lijn._th = [0, 1].map(r => standaardTijdhaltes(lijn, r));
  const t0 = lijn.tr[0], t1 = lijn.tr[1];
  lijn.duur = Math.max(60, t0[n - 1], t1[n - 1]);
  lijn.lengteKm = (lijn.route.lengte || cum[cum.length - 1]) / 1000;
  lijn.bbox = bboxVan(pts);
  lijn.vertrek = lijn.echt?.v && !lijn.aangepast ? lijn.echt.v : vertrekken(lijn);
  lijn.nodig = materieelNodig(lijn);
  // vlucht: per segment en richting het tijd-afstandprofiel (langzaam taxiën, snel vliegen)
  lijn._vf = null;
  if (lijn.modus === 'vlucht' && lijn.route.fasen?.length === n - 1) {
    lijn._vf = [0, 1].map(r => Array.from({ length: n - 1 }, (_, i) => {
      const seg = r ? n - 2 - i : i, duur = (lijn.tr[r][i + 1] - lijn.tr[r][i]) - (i + 1 < n - 1 ? h : 0);
      return vluchtProfiel(lijn.route.fasen[seg], Math.max(60, duur), !!r);
    }));
  }
}

// hoeveel richtingen rijden er: heen en terug, of alleen heen (eenrichting of rondlijn)
export const ritRichtingen = l => l.richting === 'heen' || l.richting === 'rond' ? 1 : 2;
// Frequenties die in een uurpatroon passen (minuten). 0 = geen ritten in die periode.
export const FREQS = [5, 7.5, 10, 15, 20, 30, 60, 90, 120];
// begin van de cyclus (minuut over het uur) per richting; terug standaard een half interval later
// begin van de cyclus per richting (minuten na middernacht, het raster herhaalt zich met het interval). Heen: de
// minuut over het uur; terug standaard een half interval later (bij elke 2 uur dus een uur later). Weergave: % 60.
export const cyclusAnker = (lijn, r) => {
  const m0 = ((lijn.offset || 0) % 60 + 60) % 60 + 60 * (lijn.offsetUur || 0);
  return r ? m0 + Math.round((lijn.interval?.dal || 30) / 2) + (lijn.offsetTerug || 0) : m0;
};
export const cyclusMinuut = (lijn, r) => ((cyclusAnker(lijn, r) % 60) + 60) % 60;
// Schema per rit: aankomst en vertrek bij elke halte, in minuten na het vertrek bij de eerste halte
export function ritTijden(lijn, r) {
  const n = lijn.haltes.length, t = lijn.tr?.[r] || lijn.t, dw = lijn.halteWacht || {};
  const h = (lijn._halteTijd || 0) + (lijn.modus === 'bus' && lijn.chauffeurControle ? 5 : 0);
  return Array.from({ length: n }, (_, i) => ({ aan: i ? (t[i] - (i < n - 1 ? h : 0)) / 60 : null, weg: i < n - 1 ? t[i] / 60 + (dw[`${r}:${i}`] || lijn.dw?.[i] || 0) : null, min: t[i] / 60 }));
}
// Welke stukken zijn te krap voor het materieel (huidig of `typen`)? [{ r, i, van, naar, nu, nodig, stop }] in seconden
export function teKrap(lijn, typen = null) {
  const n = lijn.haltes.length, uit = []; if (lijn.ai || !lijn._min || n < 2) return uit;
  const m = typen ? minima(lijn, typen) : lijn._minima, tt = [0, 1].map(r => ritTijden(lijn, r)), naam = (r, i) => lijn.haltes[r ? n - 1 - i : i].naam;
  for (let r = 0; r < ritRichtingen(lijn); r++) for (let i = 1; i < n; i++) {
    const j = r ? n - i : i, nodig = m.rij[j] * (lijn._min[r][i] / lijn._minima.rij[j]), nu = (tt[r][i].aan - tt[r][i - 1].weg) * 60;
    if (nu < nodig - 1) uit.push({ r, i, van: naam(r, i - 1), naar: naam(r, i), nu, nodig });
    if (i < n - 1) { const st = (tt[r][i].weg - tt[r][i].aan) * 60; if (st < m.stop - 1) uit.push({ r, i, van: naam(r, i), naar: naam(r, i), nu: st, nodig: m.stop, stop: true }); }
  }
  return uit;
}
// Rijtijden aanpassen aan het materieel (alleen op verzoek): de te krappe stukken ruimer, of alles op kortste tijd + marge
export function pasRijtijdenAan(lijn, typen = null, alles = false) {
  const m = typen ? minima(lijn, typen) : lijn._minima, n = lijn.haltes.length, tt = [0, 1].map(r => ritTijden(lijn, r)), rij = { ...(lijn.schema?.rij || {}) };
  const meter = j => { const L = lijn.cum[lijn.cum.length - 1], f = lijn.route.lengte && L ? lijn.route.lengte / L : 1; return Math.round((lijn._kmRoute[j] - lijn._kmRoute[j - 1]) * f); };
  for (let r = 0; r < 2; r++) for (let i = 1; i < n; i++) {
    const j = r ? n - i : i, nodig = m.rij[j] * (lijn._min[r][i] / lijn._minima.rij[j]), nu = (tt[r][i].aan - tt[r][i - 1].weg) * 60;
    if (alles || nu < nodig - 1) rij[stukSleutel(lijn, r, i)] = [Math.ceil(nodig * MARGE / 5) * 5, meter(j)];
  }
  const h = lijn.schema?.h ?? lijn._halteTijd;
  lijn.schema = { h: alles ? m.stop : Math.max(h, m.stop), rij };
  if (alles && isBus(lijn)) for (let r = 0; r < 2; r++) for (let i = 1; i < n - 1; i++) if (isTijdhalte(lijn, r, i) && !lijn.halteWacht?.[`${r}:${i}`]) (lijn.halteWacht ||= {})[`${r}:${i}`] = 1;
  herbereken(lijn);
}
// aankomst bij halte i zetten (s na vertrek bij de eerste halte); geeft 'kort' als dat sneller is dan het voertuig kan
export function zetAankomst(lijn, r, i, aan) {
  const weg = ritTijden(lijn, r)[i - 1].weg * 60, min = lijn._min[r][i], k = stukSleutel(lijn, r, i);
  let rit = aan - weg; const kort = rit <= min - 60;
  if (kort) return 'kort';
  const lang = rit > min + 30 * 60; rit = Math.min(Math.max(rit, min), min + 30 * 60);
  const j = r ? lijn.haltes.length - i : i, L = lijn.cum[lijn.cum.length - 1], f = lijn.route.lengte && L ? lijn.route.lengte / L : 1;
  lijn.schema = { ...(lijn.schema || {}), rij: { ...(lijn.schema?.rij || {}), [k]: [Math.ceil(rit * 10) / 10, Math.round((lijn._kmRoute[j] - lijn._kmRoute[j - 1]) * f)] } };
  return lang ? 'lang' : 'ok';
}

// ---------------------------------------------------------------- tijdhaltes en hoe een rit echt verloopt
// Een bus rijdt onderweg soms iets voor of achter. Bij een tijdhalte wacht hij tot de vertrektijd. Standaard: ongeveer elke
// 12 minuten, liefst bij een station of in een centrum. Per halte aan of uit te zetten (lijn.tijdhalte['r:halte']).
function standaardTijdhaltes(lijn, r) {
  const n = lijn.haltes.length, uit = new Set([0]); if (!isBus(lijn) || lijn.ai) return uit;
  const t = lijn.tr[r], naam = i => lijn.haltes[r ? n - 1 - i : i].naam; let vorig = 0;
  while (true) {
    let b = -1, bs = Infinity;
    for (let i = vorig + 1; i < n - 1; i++) { const d = (t[i] - t[vorig]) / 60; if (d < 7 || (t[n - 1] - t[i]) / 60 < 4) continue; const sc = Math.abs(d - 12) - (/station|centrum|plein|busstat/i.test(naam(i)) ? 5 : 0); if (d <= 17 || b < 0) { if (sc < bs) { bs = sc; b = i; } } }
    if (b < 0) return uit;
    uit.add(b); vorig = b;
  }
}
export function isTijdhalte(lijn, r, i) {
  if (!i) return true; if (!isBus(lijn)) return false;
  const n = lijn.haltes.length, k = lijn.tijdhalte?.[`${r}:${lijn.haltes[r ? n - 1 - i : i].naam}`];
  return k ?? !!lijn._th?.[r]?.has(i);
}
const strooi = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; };
// het schema van een rit in seconden na het vertrek: { aan, weg } per halte in rijvolgorde
export function ritPlan(lijn, r) {
  const t = lijn.tr?.[r] || lijn.t, c = lijn._plan?.[r]; if (c && c.t === t) return c;
  const n = t.length, halte = lijn._halteTijd ?? MODI[lijn.modus]?.halteTijd ?? 30, uit = { t, aan: [0], weg: [], holds: null };
  for (let i = 0; i < n; i++) { if (i) uit.aan.push(Math.max(uit.weg[i - 1], t[i] - (i < n - 1 ? halte + (lijn.modus === 'bus' && lijn.chauffeurControle ? 5 : 0) : 0))); uit.weg.push(i < n - 1 ? Math.max(uit.aan[i], t[i] + (lijn.halteWacht?.[`${r}:${i}`] || lijn.dw?.[i] || 0) * 60) : uit.aan[i]); }
  (lijn._plan ||= [])[r] = uit; return uit;
}
// Hoe de rit echt loopt. Normaal precies het schema. Uitzonderingen: een trein die op enkelspoor op een tegentrein wacht
// (stops uit de spoorplanner: {i, f, w, h}) en daarna met de speling in het schema inloopt, en een bus in het verkeer.
export function ritLoop(lijn, r, v, stops = lijn._ritWacht?.get(`${r}:${v}`)) {
  const P = ritPlan(lijn, r), bus = isBus(lijn) && !lijn.ai && lijn.id && lijn._min;
  if (!stops?.length && !bus) return P;
  const n = P.aan.length, sl = bus ? `${r}:${v}:${dagNu}` : null;
  if (bus) { if (lijn._loopVan !== P.t) { lijn._loop = new Map(); lijn._loopVan = P.t; } const c = lijn._loop.get(sl); if (c) return c; if (lijn._loop.size > 400) lijn._loop.clear(); }
  const min = lijn._min?.[r], uit = { t: P.t, aan: [0], weg: [P.weg[0]], holds: [null] }, bij = i => stops?.find(q => q.h === i)?.w || 0;
  uit.weg[0] += bij(0);
  if (bus) {
    const rnd = strooi(`${lijn.id}|${sl}`), druk = isSpits(dagNu, v) ? 0.07 : 0.01, laat = Math.min(240, ((MODI[lijn.modus].keer || 4) - 1.5) * 60), stop = P.weg[1] != null ? lijn._halteTijd : 0;
    for (let i = 1; i < n; i++) {
      const plan = P.aan[i] - P.weg[i - 1], af = uit.weg[i - 1] - P.weg[i - 1]; // af: zoveel later (of eerder) dan gepland
      let rit = plan * (1.05 + druk + (rnd() - 0.5) * 0.5) - (af > 0 ? Math.min(af * 0.3, plan * 0.15) : 0);
      rit = Math.max(Math.min(plan, min[i]), rit);
      const aan = Math.max(uit.weg[i - 1] + Math.min(plan, min[i]), Math.min(P.aan[i] + laat, Math.max(P.aan[i] - 150, uit.weg[i - 1] + rit)));
      uit.aan.push(aan); uit.holds.push(null);
      const q = rnd(), instap = q < 0.25 ? 3 : stop * (0.6 + q * 1.1); // niemand aan de halte: rijdt door
      uit.weg.push(i === n - 1 ? aan : isTijdhalte(lijn, r, i) ? Math.max(P.weg[i], aan + instap) : aan + instap);
    }
    lijn._loop.set(sl, uit); return uit;
  }
  for (let i = 1; i < n; i++) {
    const plan = P.aan[i] - P.weg[i - 1], m = Math.min(plan, min?.[i] ?? plan), H = [];
    let t = uit.weg[i - 1], f = 0; const tempo = () => Math.max(m, (P.aan[i] - t) / (1 - f || 1));
    for (const q of stops.filter(q => q.h < 0 && q.i === i - 1).sort((a, b) => a.f - b.f)) { t += (q.f - f) * tempo(); f = q.f; H.push({ f, van: t, tot: t + q.w }); t += q.w; }
    uit.aan.push(t + (1 - f) * tempo()); uit.holds.push(H.length ? H : null);
    uit.weg.push(i === n - 1 ? uit.aan[i] : Math.max(P.weg[i], uit.aan[i] + lijn._halteTijd) + bij(i));
  }
  return uit;
}
// tijd (s na vertrek) waarop de rit op fractie f van het stuk van halte i naar i+1 is
export function loopTijd(L, i, f) {
  let t = L.weg[i], f0 = 0;
  for (const q of L.holds?.[i + 1] || []) { if (f <= q.f + 1e-9) return t + (q.van - t) * (f - f0) / Math.max(1e-9, q.f - f0); t = q.tot; f0 = q.f; }
  return t + (L.aan[i + 1] - t) * (f - f0) / Math.max(1e-9, 1 - f0);
}

// eerste rit in het ritme zetten (minuten na middernacht). Heen: het anker mag tot 6 uur na middernacht liggen, zodat
// ook elke 1,5 of 2 uur het juiste uur gekozen kan worden; de terugrichting blijft staan.
export function zetEersteRit(lijn, r, v) {
  if (r) { lijn.offsetTerug = (lijn.offsetTerug || 0) + v - cyclusAnker(lijn, 1); lijn.eersteTerug = v; return; }
  const terug = cyclusAnker(lijn, 1), m = ((v % 360) + 360) % 360;
  lijn.offset = m % 60; lijn.offsetUur = Math.floor(m / 60); lijn.eerste = v;
  lijn.offsetTerug = (lijn.offsetTerug || 0) + terug - cyclusAnker(lijn, 1);
}
// oude saves (19 dec) met een handmatig uurpatroon per minuut: omzetten naar het ritme (eerste vertrek van het patroon)
function oudPatroon(lijn) {
  const p = lijn.patroon; delete lijn.patroon;
  const e = r => p?.[r]?.length ? Math.min(...p[r].map(m => ((m + (lijn.offset || 0) + (r ? lijn.offsetTerug || 0 : 0)) % 60 + 60) % 60)) : null;
  const e0 = e(0), e1 = e(1), terug = cyclusAnker(lijn, 1);
  if (e0 != null) { lijn.offset = e0; lijn.offsetUur = 0; }
  lijn.offsetTerug = (lijn.offsetTerug || 0) + (e1 != null ? e1 - (terug % 60 + 60) % 60 : 0) + terug - cyclusAnker(lijn, 1);
}
export function vertrekken(lijn) {
  // beide richtingen; [richting][minuten]
  const uit = [[], []];
  // laagfrequent: losse ritten met een eigen tijd en eigen dagen (bv. alleen in het weekend, of 1× per week)
  if (lijn.dienst === 'eenmalig') { // één dag: alleen die ritten
    for (const x of lijn.ritten || []) if (x.dag === dagNu && x.r < ritRichtingen(lijn)) uit[x.r].push(x.t);
    return uit;
  }
  if (lijn.dienst === 'laag') {
    const wd = weekdag(dagNu);
    for (const x of lijn.ritten || []) if (x.r < ritRichtingen(lijn) && (!x.dagen || x.dagen.includes(wd))) uit[x.r].push(x.t);
    for (const r of uit) r.sort((a, b) => a - b);
    return uit;
  }
  // hoogfrequent: vast patroon per uur. Elke periode heeft een interval; de ritten liggen op de klok
  // (minuut m over het uur + een veelvoud van het interval), zodat het patroon elk uur terugkomt.
  const iv = tt => { const p = PERIODES.find(p => tt >= p.van && tt < p.tot) || PERIODES[4];
    const id = weekendDienst && (p.id === 'ochtendspits' || p.id === 'avondspits') ? 'dal' : p.id;
    return { i: lijn.interval[id] ?? lijn.interval.avond ?? 60, tot: p.tot }; };
  for (let r = 0; r < ritRichtingen(lijn); r++) {
    const m = cyclusAnker(lijn, r);
    let t = r && lijn.eersteTerug != null ? lijn.eersteTerug : lijn.eerste;
    // eerste rit op of na 'eerste' die in het patroon past
    while (t <= lijn.laatste) {
      const { i, tot } = iv(t);
      if (!i || i >= 999) { t = tot; continue; } // geen ritten in deze periode
      const stap = Math.max(3, i);
      // volgende tijd die op het raster ligt: m + k*stap (vanaf middernacht)
      const k = Math.ceil((t - m - 1e-9) / stap), v = m + k * stap;
      if (v >= tot) { t = tot; continue; }
      if (v > lijn.laatste) break;
      uit[r].push(Math.round(v * 2) / 2);
      t = v + stap;
    }
  }
  return uit;
}

// eenheden per rit: in de spits (werkdagen) rijden treinen met 'spitsDubbel' gekoppeld (2 eenheden)
export const isSpits = (dag, minuten) => !isWeekend(dag) && ((minuten >= 7 * 60 && minuten < 9 * 60) || (minuten >= 16 * 60 && minuten < 18.5 * 60));
export const eenhedenNu = (lijn, dep) => eenheden(lijn, dagNu, dep);
export const eenheden = (lijn, dag, dep) => lijn.modus === 'trein' && (lijn.spitsDubbel ?? !!lijn.ai) && isSpits(dag, dep) ? 2 : 1;
export function materieelNodig(lijn) {
  // precies uitgerekend: alle ritten van een werkdag op volgorde; een voertuig dat aankomt kan na de keertijd de
  // volgende rit vanaf dat eindpunt rijden. Zo telt een lijn die elke 2 uur 55 minuten rijdt maar één voertuig.
  const mod = MODI[lijn.modus];
  const keer = mod.keer + (TYPE[lijn.typeId]?.keerExtra || 0) + (lijn._wissels || 0) * 8; // loc omlopen, loc-wissel aan de grens
  const leegTerug = lijn.richting === 'heen' && !lijn.paar; // eenrichting zonder terugweg: leeg terugrijden
  const ritten = [];
  for (let r = 0; r < 2; r++) {
    const t = lijn.tr?.[r] || lijn.t; if (!t?.length) continue; const duur = t[t.length - 1] / 60;
    for (const v of lijn.vertrek[r] || []) for (let e = 0; e < eenheden(lijn, 0, v); e++)
      ritten.push({ dep: v, arr: v + duur * (leegTerug ? 2 : 1), van: lijn.richting === 'rond' || leegTerug ? 0 : r, naar: lijn.richting === 'rond' || leegTerug ? 0 : 1 - r });
  }
  if (!ritten.length) return 1;
  ritten.sort((a, b) => a.dep - b.dep);
  const wacht = [[], []]; let n = 0;
  for (const rit of ritten) {
    const rij = wacht[rit.van]; let bi = -1;
    for (let k = 0; k < rij.length; k++) if (rij[k] + keer <= rit.dep && (bi < 0 || rij[k] < rij[bi])) bi = k;
    if (bi >= 0) rij.splice(bi, 1); else n++;
    wacht[rit.naar].push(rit.arr);
  }
  return Math.max(1, n);
}

// positie langs de lijn op afstand s (m langs de route-punten)
export function puntOp(lijn, s) { // lijn: alles met .cum en .route.pts (ook een rijbaan)
  const cum = lijn.cum, pts = lijn.route.pts;
  let lo = 0, hi = cum.length - 1;
  while (lo < hi - 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const seg = cum[hi] - cum[lo] || 1, f = Math.max(0, Math.min(1, (s - cum[lo]) / seg));
  const x0 = pts[lo * 2], y0 = pts[lo * 2 + 1], x1 = pts[hi * 2], y1 = pts[hi * 2 + 1];
  return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, Math.atan2(y1 - y0, x1 - x0)];
}

// positie van één rit (richting r, vertrek v in minuten) op tijd tm; null als de rit niet rijdt
export function ritPositie(lijn, r, v, tm, zonderStops = false) {
  if (v > tm) return null;
  const t = lijn.tr?.[r] || lijn.t, n = t.length, el = (tm - v) * 60;
  if (lijn._kruis?.mislukte?.length && lijn._kruis.mislukte.includes(`${r}:${v}`)) return null; // geen pad: rijdt niet
  if (zonderStops) { // lege rit: gelijkmatig door, niet stilstaan bij haltes
    if (el > t[n - 1]) return null;
    const s = el / t[n - 1] * (n - 1), i = Math.min(n - 2, Math.floor(s));
    return ritPlek(lijn, r, i, s - i, v);
  }
  const L = ritLoop(lijn, r, v);
  if (el > L.aan[n - 1]) return null;
  let i = 0;
  while (i < n - 1 && L.aan[i + 1] <= el) i++;
  if (i === n - 1) return ritPlek(lijn, r, n - 2, 1, v);
  if (el <= L.weg[i]) return i ? ritPlek(lijn, r, i - 1, 1, v) : ritPlek(lijn, r, 0, 0, v); // staat bij halte i
  let van = L.weg[i], f0 = 0;
  for (const q of L.holds?.[i + 1] || []) {
    if (el < q.van) return ritPlek(lijn, r, i, f0 + (q.f - f0) * (el - van) / Math.max(1e-6, q.van - van), v);
    if (el <= q.tot) return Object.assign(ritPlek(lijn, r, i, q.f, v), { staat: true });
    van = q.tot; f0 = q.f;
  }
  return ritPlek(lijn, r, i, Math.min(1, f0 + (1 - f0) * (el - van) / Math.max(1e-6, L.aan[i + 1] - van)), v);
}
// plek tussen halte i en i+1 (in rijvolgorde van richting r), fractie f
export function ritPlek(lijn, r, i, f, v) {
  const n = (lijn.tr?.[r] || lijn.t).length;
  const baan = lijn._banen?.[r];
  if (baan && baan.km.length === n) {
    // eigen rijbaan per richting (rechts rijden): altijd vooruit langs de baan
    const ka = baan.km[i], kb = baan.km[i + 1];
    const [x, y, hoek] = puntOp(baan, ka + (kb - ka) * f);
    return { x, y, hoek, lijn, r, vertrek: v, f, staat: f >= 1, s: ka + (kb - ka) * f, baan };
  }
  if (lijn._vf?.[r]?.[i]) f = profielF(lijn._vf[r][i], f); // vlucht: taxiën, opstijgen, vliegen, landen
  const ri = r === 0 ? i : n - 1 - i, rj = r === 0 ? i + 1 : n - 2 - i;
  const ka = lijn.km[ri], kb = lijn.km[rj];
  const [x, y, hoek] = puntOp(lijn, ka + (kb - ka) * f);
  return { x, y, hoek: r ? hoek + Math.PI : hoek, lijn, r, vertrek: v, f, staat: f >= 1, s: ka + (kb - ka) * f };
}
// alle rijdende voertuigen van een lijn op tijd tm (minuten)
export function voertuigenOp(lijn, tm, uit) {
  for (let r = 0; r < 2; r++) for (const v of lijn.vertrek[r]) {
    if (v > tm) break;
    const p = ritPositie(lijn, r, v, tm);
    if (p) uit.push(p);
  }
  return uit;
}

// ---------------------------------------------------------------- vraag naar vervoer
// vangst: inwoners binnen bereik van een halte (exponentiële afname met afstand)
export function vangst(plaatsen, x, y, bereik) {
  let som = 0;
  const max = bereik * 6;
  for (const [, px, py, inw] of plaatsen) {
    const d = Math.hypot(px - x, py - y);
    if (d > max + 4000) continue;
    // grote plaatsen zijn uitgestrekt: hun inwoners liggen gespreid rond het centrum
    const straal = Math.sqrt(inw) * 6;
    som += inw * Math.exp(-Math.max(0, d - straal * 0.3) / (bereik + straal * 0.5)) * Math.min(1, bereik / (straal + 1));
  }
  return som;
}

// factor op het verzorgingsgebied van een halte (stationsgebouw, loket): door main.js gezet
export let halteFactor = () => 1;
export const zetHalteFactor = f => { halteFactor = f; };
export function vraagLijn(lijn, plaatsen, concurrentie = 0) {
  const mod = MODI[lijn.modus];
  if (!lijn._vangst) lijn._vangst = lijn.haltes.map(h => vangst(plaatsen, h.x, h.y, mod.bereik) * halteFactor(h, lijn));
  const V = lijn._vangst, n = V.length;
  let paren = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = Math.abs(lijn.km[j] - lijn.km[i]) / 1000;
    paren += V[i] * V[j] / Math.pow(d + 2, 1.3);
  }
  const enkel = ritRichtingen(lijn) === 1;
  const ritten = (lijn.vertrek[0].length + lijn.vertrek[1].length) * (enkel ? 2 : 1); // frequentie per richting
  const aanbod = 1 - Math.exp(-ritten / 50);
  const lengteKm = lijn.lengteKm ?? (lijn.route?.lengte || 0) / 1000; // lijnen van anderen hebben geen lengteKm
  const snelheid = Math.min(1.3, Math.max(0.4, (lengteKm / (lijn.duur / 3600 || 1)) / 30));
  const schaal = { trein: 0.0016, sneltram: 0.0009, metro: 0.0012, tram: 0.0007, bus: 0.00045, hov: 0.0006, belbus: 0.00005, veer: 0.002, watertaxi: 0.0004, vlucht: 0.0003 }[lijn.modus] || 0.0005;
  // eenrichtingslijn: alleen de reizigers in deze richting (een rondlijn brengt iedereen rond)
  const perDag = Math.sqrt(paren) * schaal * 100 * aanbod * snelheid * (1 - concurrentie * 0.5) * (lijn.richting === 'heen' ? 0.5 : 1);
  // gemiddelde reisafstand: bij twee haltes de hele lijn, bij veel haltes een deel ervan
  const deel = n <= 2 ? 1 : Math.min(1, 0.38 + 0.6 / n);
  return { perDag: isFinite(perDag) ? perDag : 0, gemKm: Math.max(1.5, lengteKm * deel) };
}

// capaciteit per rit
export const capaciteit = lijn => { const t = TYPE[lijn.typeId]; if (!t) return 80; return klassenVan(inrichtingVan(lijn, lijn.typeId), lijn.typeId, lijn.modus).reduce((a, k) => a + k.zit + k.sta, 0); };
// onderhoud en energie per km: materieel dat buiten zijn eigen tijd rijdt (museum) is per km fors duurder
export function kmKosten(type, jaar) {
  if (!type) return 1;
  const oud = jaar > type.tot + 5 ? (type.energie === 'kolen' ? 3.2 : 2.2) : 1;
  return type.km * oud;
}
// vaste onderhoudskosten per voertuig per maand (deels tijd, deels km): museummaterieel staat vooral stil
export function vastOnderhoud(type, jaar) { return !type ? 0 : type.prijs * (jaar > type.tot + 5 ? 0.006 : 0.02) / 12; }
// vergelijkbaar comfort bij de concurrent (standaardmaterieel van die soort)
const COMFORT_CONCURRENT = { trein: 6, metro: 4.5, sneltram: 5, tram: 4.5, bus: 4.5, hov: 6, belbus: 5, veer: 5, watertaxi: 6, vlucht: 6 };

// ---------------------------------------------------------------- geld per uur
// Wordt elk speluur aangeroepen voor het uur dat net voorbij is.
export function verrekenUur(spel, ctx, uurBegin) {
  const m = spel.maand;
  const periode = PERIODES.find(p => uurBegin >= p.van && uurBegin < p.tot);
  for (const lijn of spel.lijnen) {
    if (!lijn.actief || lijn.bijzonder) continue; // bijzondere ritten worden per rit afgerekend
    const type = TYPE[lijn.typeId];
    const mod = MODI[lijn.modus];
    // ritten die in dit uur vertrokken
    // ritten zonder pad (passen niet in het spoorplan, zie spoorplan.js) rijden niet: die vallen uit
    let ritten = 0, geenPad = 0;
    const mislukt = lijn._kruis?.mislukte?.length ? new Set(lijn._kruis.mislukte) : null;
    lijn.vertrek.forEach((rr, ri) => { for (const v of rr) if (v >= uurBegin && v < uurBegin + 60) { if (mislukt?.has(`${ri}:${v}`)) geenPad++; else ritten++; } });
    // voertuiguren: voertuigen in omloop in dit uur
    const actief = periode ? Math.min(lijn.nodig, Math.ceil(ritten * (lijn.duur / 60 + mod.keer) / 60)) : 0;   // (bij een mix: hetzelfde getal als verdeling().nodig)
    if (!ritten && !actief) continue;
    // te weinig materieel: ritten vallen uit
    // met een materieelmix: wat er dit uur nodig is en welk materieel er rijdt (voorrang, spitsmaterieel alleen in de spits)
    const mix = heeftMix(lijn) && !lijn.ai ? verdeling(spel, lijn, spel.dag, uurBegin + 30) : null;
    const inBezit = mix ? mix.rijdt : beschikbaarVoor(spel, lijn);
    const rijdt = mix ? (mix.nodig ? Math.min(1, mix.rijdt / mix.nodig) : 1) : Math.min(1, inBezit / Math.max(1, lijn.nodig));
    // aandeel per soort (gewogen naar het aantal voertuigen dat dit uur rijdt)
    const delen = mix && mix.inzet.length ? mix.inzet.map(x => ({ id: x.id, a: x.n / mix.rijdt })) : [{ id: lijn.typeId, a: 1 }];
    const gemiddeld = f => delen.reduce((s2, x) => s2 + x.a * f(x.id), 0);
    ritten *= rijdt;
    const voertuigUren = actief * rijdt;
    const km = ritten * lijn.lengteKm;

    // reizigers
    const conc = ctx.concurrentie(lijn);
    const eff = vraagEffect(lijn, lijn.typeId, conc > 0 ? COMFORT_CONCURRENT[lijn.modus] : null);
    if (delen.length > 1 || delen[0].id !== lijn.typeId) {        // ander of gemengd materieel: comfort-effect gewogen
      eff.factor = gemiddeld(id => vraagEffect(lijn, id, conc > 0 ? COMFORT_CONCURRENT[lijn.modus] : null).factor);
    }
    lijn._eff = eff;
    let { perDag, gemKm } = vraagLijn(lijn, ctx.plaatsen, 0);
    perDag *= eff.factor * (1 - conc * (1 - eff.marktaandeel));
    const totaalVraag = PERIODES.reduce((s, p) => s + p.vraag * (p.tot - p.van) / 60, 0);
    let reizigers = periode ? perDag * vraagFactor(spel.dag, periode) / totaalVraag : 0;
    const eh = eenheden(lijn, spel.dag, uurBegin + 30);
    reizigers *= 0.6 + 0.4 * (spel.reputatie / 100);
    // capaciteit per klasse (klassen van hoog naar laag): wie in zijn klasse geen plek heeft mag lager staan/zitten;
    // bij drukte koopt een deel een duurder kaartje voor een zitplaats; met het beleid 'opwaarderen' mogen
    // reizigers bij drukte gratis een klasse hoger zitten (minder achterblijvers, wel klachten zonder korting)
    const vraagUur = reizigers, kl = eff.klassen.length ? eff.klassen : [{ zit: capaciteit(lijn), sta: 0, prijs: 1 }];
    const aand = eff.aandeel.length ? eff.aandeel : [1];
    const capFactor = delen.length > 1 || delen[0].id !== lijn.typeId ? gemiddeld(id => capaciteit({ ...lijn, typeId: id })) / Math.max(1, capaciteit(lijn)) : 1;
    const vrij = kl.map(k => (k.zit + k.sta) * eh * ritten * 0.8 * capFactor);
    let over = 0, vervoerd = 0;
    for (let i = 0; i < kl.length; i++) { const nodig = vraagUur * aand[i] + over, mee = Math.min(nodig, vrij[i]); vrij[i] -= mee; over = nodig - mee; vervoerd += mee; }
    const laag = kl[kl.length - 1], pl = Math.max(0.1, laag.prijs || 1);
    let meerPrijs = 0, opgewaardeerd = 0;
    for (let j = kl.length - 2; j >= 0 && over > 0; j--) { // duurder kaartje om mee te kunnen of te zitten
      const w = Math.max(0, Math.min(0.7, 1.6 - 0.6 * (kl[j].prijs || 1) / pl)), koop = Math.min(vrij[j], over * w);
      vrij[j] -= koop; over -= koop; vervoerd += koop; meerPrijs += koop * ((kl[j].prijs || 1) - pl);
    }
    if (spel.beleid?.opwaarderen && over > 0) { const op = Math.min(over, vrij.reduce((a, b) => a + b, 0)); opgewaardeerd = op; over -= op; vervoerd += op; }
    reizigers = vervoerd;
    lijn.dag = lijn.dag || { vraag: 0, achter: 0 }; lijn.dag.vraag += vraagUur; lijn.dag.achter += over;
    const [instap, perKm] = TARIEF[lijn.modus] || TARIEF.bus;
    const ritprijs = instap + perKm * (lijn.modus === 'trein' ? Math.min(gemKm, 40) + Math.max(0, gemKm - 40) * 0.7 : gemKm);
    // zwartrijden en controle
    const pak = pakkans(spel, lijn, uurBegin);
    const basis = ZWARTRIJDEN_BASIS[lijn.modus] ?? 0.03;
    const zwartFractie = basis * (spel.controle.poortjes && (lijn.modus === 'trein' || lijn.modus === 'metro') ? 0.35 : 1)
      * (lijn.modus === 'bus' && spel.controle.chauffeur ? 0.5 : 1) * Math.exp(-pak * 6) * 1.6;
    const zwart = reizigers * zwartFractie;
    const betrapt = zwart * pak;
    // reizigers in een hogere klasse krijgen bij opwaarderen eventueel korting (klachten afkopen)
    const hoger = reizigers * (1 - (aand[aand.length - 1] || 1)), korting = opgewaardeerd > 0 ? (spel.beleid?.korting || 0) : 0;
    const kaartjes = (reizigers - zwart) * ritprijs * eff.gemPrijs + meerPrijs * ritprijs * (1 - zwartFractie) - hoger * ritprijs * eff.gemPrijs * korting;
    if (opgewaardeerd > 0) spel.reputatie = Math.max(0, spel.reputatie - Math.min(0.3, opgewaardeerd / 4000) * (1 - Math.min(1, korting * 3)));
    const boetes = betrapt * (BOETE + ritprijs) * 0.75; // niet elke boete wordt geïnd

    // kosten
    const personeel = voertuigUren * mod.loon * gemiddeld(id => TYPE[id]?.pers || 1) + (lijn.conducteur ? voertuigUren * LOON.conducteur : 0) + voertuigUren * gemiddeld(id => uurKosten(lijn, id));
    const energie = km * eh * gemiddeld(id => kmKosten(TYPE[id], spel.jaar) * (spel._ouderdom?.[(TYPE[id]?.samen || [id])[0]] || 1)); // oud materieel: duurder per km
    // spoorhuur: ProRail per treinkilometer en per stop; tram/metro en trolleybus huren baan en bovenleiding
    const gebruik = lijn.modus === 'trein' ? km * gebruiksvergoeding(spel, lijn) + ritten * lijn.haltes.length * 6
      : ['tram', 'metro', 'sneltram'].includes(lijn.modus) ? (lijn.eigenSpoor ? 0 : km * 0.9)
      : TYPE[lijn.typeId]?.energie === 'bovenleiding' ? km * 0.35
      : lijn.modus === 'vlucht' ? ritten * (lijn.haltes.length - 1) * landingsgeld(lijn, type) : 0;
    // subsidie: per dienstregelingsuur (plus extra afgesproken met de provincie) en eventueel per reiziger
    const subsidie = (lijn.concessie ? voertuigUren * ((SUBSIDIE_UUR[lijn.modus] || 0) + (lijn.subsidieUurExtra || 0)) + reizigers * (lijn.subsidiePerReiziger || 0) : 0)
      // aangeboden subsidie (provincie): alleen zolang de lijn aan de eisen voldoet
      + (lijn.aanbod && lijn.aanbodOk ? voertuigUren * (lijn.aanbod.perUur || 0) + reizigers * (lijn.aanbod.perReiziger || 0) + startBijdrage(spel, lijn, voertuigUren) : 0);

    m.kaartjes += kaartjes; m.boetes += boetes; m.subsidie += subsidie;
    m.personeel += personeel; m.energie += energie; m.gebruik += gebruik;
    m.reizigers += reizigers; m.zwart += zwart; m.betrapt += betrapt;
    lijn.stat = lijn.stat || { reizigers: 0, opbrengst: 0, kosten: 0, ritten: 0, uitval: 0 };
    lijn.stat.vu = (lijn.stat.vu || 0) + voertuigUren; lijn.stat.subsidie = (lijn.stat.subsidie || 0) + subsidie; lijn.stat.kaartjes = (lijn.stat.kaartjes || 0) + kaartjes + boetes;
    lijn.stat.reizigers += reizigers; lijn.stat.opbrengst += kaartjes + boetes + subsidie; lijn.stat.achter = (lijn.stat.achter || 0) + over; lijn.stat.vraag = (lijn.stat.vraag || 0) + vraagUur;
    lijn.stat.kosten += personeel + energie + gebruik; lijn.stat.ritten += ritten;
    lijn.stat.uitval += ritten / Math.max(rijdt, 0.001) - ritten + geenPad;
    lijn.bezetting = ritten ? reizigers / (ritten * capaciteit(lijn)) : 0;
    spel.geld += kaartjes + boetes + subsidie - personeel - energie - gebruik;
  }
  // controleurs (steekproef en ploegen)
  if (periode) {
    const actiefNu = p => p.route?.length ? p.route.some(st => uurBegin >= st.van && uurBegin < st.tot) : uurBegin >= p.van && uurBegin < p.tot; // met een route: alleen in de uren van de route
    const ploegKosten = spel.controle.ploegen.reduce((s, p) => s + (actiefNu(p) ? p.mensen * LOON.controleur : 0), 0);
    const steek = spel.controle.steekproef * 0.01 * spel.lijnen.reduce((s, l) => s + (l.actief ? Math.min(l.nodig, beschikbaarVoor(spel, l)) : 0), 0) * LOON.controleur;
    m.personeel += ploegKosten + steek; spel.geld -= ploegKosten + steek;
  }
}

// startbijdrage van een aangeboden subsidie: de geraamde investering, verdeeld over de eerste 2 dienstdagen
// (18 uur per dag) waarin de lijn aan de eisen voldoet; alleen voor lijnen die na de aanbieding zijn aangelegd
function startBijdrage(spel, lijn, voertuigUren) {
  const a = (spel.aanbiedingen || []).find(x => x.id === lijn.aanbod.id);
  if (!a?.vergoeding?.start || !voertuigUren || !((lijn.startDag ?? -1) >= a.dag - 1)) return 0;
  const rest = a.vergoeding.start - (a.startBetaald || 0); if (rest <= 0) return 0;
  const deel = Math.min(rest, a.vergoeding.start / ((a.vergoeding.aanloopDagen || 2) * 18));
  a.startBetaald = (a.startBetaald || 0) + deel;
  return deel;
}
// landings- en passagiersgelden: groot vliegveld duur, grasveldje bijna gratis
export function landingsgeld(lijn, type) {
  const per = lijn.haltes.map(h => h.landing ?? 60);
  const gem = per.reduce((s, x) => s + x, 0) / Math.max(1, per.length);
  return gem * Math.max(0.15, (type?.zit || 50) / 100);
}

export function gebruiksvergoeding(spel, lijn) {
  // ProRail rekent per treinkilometer; over eigen spoor betaal je niets (benadering)
  return lijn.eigenSpoor ? 0 : 1.95;
}

export function pakkans(spel, lijn, uur = null) {
  let p = spel.controle.steekproef / 100 * 0.7;
  if (lijn.conducteur) p = Math.max(p, 0.85);
  for (const pl of spel.controle.ploegen) {
    if (pl.route?.length) {
      // route: de ploeg zit in dit uur op deze lijn (en controleert al zijn voertuigen daar)
      const stappen = pl.route.filter(st => st.lijnId === lijn.id);
      if (!stappen.length) continue;
      const deel = uur == null ? stappen.reduce((a, st) => a + Math.max(0, st.tot - st.van), 0) / (19 * 60) : stappen.some(st => uur + 30 >= st.van && uur + 30 < st.tot) ? 1 : 0;
      const dekking = pl.mensen * 2 / Math.max(1, lijn.nodig);
      p = Math.max(p, Math.min(0.85, dekking * 0.6) * Math.min(1, deel));
      continue;
    }
    if (!pl.lijnen.includes(lijn.id)) continue;
    // een controleur haalt ongeveer 2 voertuigen per uur, gedeeld over de lijnen van zijn ploeg
    const dekking = pl.mensen * 2 / Math.max(1, pl.lijnen.length * Math.max(1, lijn.nodig));
    p = Math.max(p, Math.min(0.8, dekking * 0.6) * ((pl.tot - pl.van) / (19 * 60)));
  }
  // geen doorloop tussen gekoppelde treinstellen: controleurs wisselen pas op een station van deel; met veel stops
  // gaat dat vaak genoeg, op lange stukken zonder stop (Amersfoort–Zwolle) wordt een deel van de trein niet gecontroleerd
  const t = TYPE[lijn.typeId];
  if (t?.samen && t.doorloop === false) { const delen = 1 + t.samen.filter((c, i) => i > 0 && !TYPE[c]?.soort).length, stopsPerKm = (lijn.haltes?.length || 2) / Math.max(1, lijn.lengteKm || 10); p *= 1 / delen + (1 - 1 / delen) * Math.min(1, stopsPerKm * 4); }
  return Math.min(0.95, p);
}

// welk deel van het benodigde materieel heeft deze lijn (vloot wordt eerlijk verdeeld)
// Een samenstelling (loc + rijtuigen) heeft van elk onderdeel genoeg nodig; onderdelen worden eerlijk verdeeld
// over alle lijnen die ze gebruiken (ook als los treinstel op een andere lijn).
export function eigenDeel(spel, lijn, typeId) {
  const per = nodigPer(typeId), eigen = nodigLijn(lijn, typeId);
  let deel = lijn.nodig, totaal = Infinity, vraag = 0;
  for (const [c, kk] of Object.entries(eigen)) {
    const t = Math.max(0, inzetbaar(spel, c) - toegewezen(spel, c, lijn)), k = Math.max(1, per[c] || kk / Math.max(1, lijn.nodig)); // in revisie telt niet mee; vast toegewezen aan lijnen met een mix ook niet
    const v = spel.lijnen.filter(l => l.actief && !(heeftMix(l) && !l.ai && l !== lijn)).reduce((s, l) => s + (nodigLijn(l, l === lijn ? typeId : l.typeId)[c] || 0), 0) + (lijn.actief ? 0 : kk);
    const d = v <= t ? lijn.nodig : Math.floor(t * lijn.nodig * k / v / k);
    if (d < deel) deel = d;
    totaal = Math.min(totaal, Math.floor(t / k)); vraag = Math.max(vraag, Math.ceil(v / k));
  }
  return { totaal, vraag, deel: Math.max(0, deel) };
}
// hoeveel voertuigen kan deze lijn inzetten (eigen type + eventueel alternatief type dat over is)
export function beschikbaarVoor(spel, lijn) {
  if (heeftMix(lijn) && !lijn.ai) return inzetbaarMix(spel, lijn);
  const e = eigenDeel(spel, lijn, lijn.typeId);
  if (e.deel >= lijn.nodig || !lijn.altTypeId) return e.deel;
  const a = eigenDeel(spel, lijn, lijn.altTypeId);
  const over = Math.max(0, a.totaal - a.vraag);
  // het reservemateriaal wordt verdeeld over de lijnen die het als alternatief hebben
  const delers = spel.lijnen.filter(l => l.actief && l.altTypeId === lijn.altTypeId && eigenDeel(spel, l, l.typeId).deel < l.nodig).length || 1;
  return e.deel + Math.min(lijn.nodig - e.deel, Math.floor(over / delers));
}
// welk deel van de ritten rijdt met het alternatieve materieel
export function altDeel(spel, lijn) {
  if (!lijn.altTypeId || heeftMix(lijn)) return 0;
  const e = eigenDeel(spel, lijn, lijn.typeId).deel;
  if (e >= lijn.nodig) return 0;
  return Math.max(0, (beschikbaarVoor(spel, lijn) - e) / lijn.nodig);
}

// Leeftijd per voertuigtype (jaren): uit de aankopen; wat al in de vloot zat bij de start telt als halverwege zijn tijd
export function leeftijden(spel) {
  const uit = {};
  for (const [id, n] of Object.entries(spel.voertuigen)) {
    if (!n) continue;
    const t = TYPE[id]; if (!t) continue;
    const k = (spel.aankopen || []).filter(a => a.id === id); let som = 0, m = 0;
    for (const a of k) { const nn = Math.min(a.n, n - m); if (nn <= 0) break; som += nn * Math.max(0, spel.jaar - a.jaar + (spel.dag - a.dag) / 360 % 1 + (a.oud || 0)); m += nn; } // oud = leeftijd bij aankoop (tweedehands)
    const oud = Math.max(0, Math.min(t.leven || 30, (spel.jaar - (t.van || spel.jaar)) * 0.5)); // al in de vloot bij de start
    som += (n - m) * oud;
    uit[id] = { gem: som / n, leven: t.leven || 30, n };
  }
  return uit;
}
// onderhoudsfactor door ouderdom: rustig oplopend, na de levensduur flink duurder
export const ouderdomFactor = (gem, leven) => 1 + 0.6 * Math.pow(Math.max(0, gem) / Math.max(1, leven), 2) + Math.max(0, gem - leven) * 0.05;
export function maandAfsluiten(spel) {
  const m = spel.maand;
  // afschrijving van de vloot per maand
  let afschr = 0;
  for (const [id, n] of Object.entries(spel.voertuigen)) {
    const t = TYPE[id]; if (t) afschr += n * t.prijs / t.leven / 12;
  }
  // vast onderhoud per voertuig (kasuitgave)
  let vast = 0;
  const lt = leeftijden(spel); spel._ouderdom = {};
  // stilstand: voertuigen die niet op een lijn rijden roesten (extra onderhoud bij weer in gebruik nemen)
  const gebruikt = {}; for (const l of spel.lijnen) if (l.actief) for (const id of (TYPE[l.typeId]?.samen || [l.typeId])) gebruikt[id] = (gebruikt[id] || 0) + l.nodig;
  let stil = 0;
  for (const [id, n] of Object.entries(spel.voertuigen)) {
    const f = lt[id] ? ouderdomFactor(lt[id].gem, lt[id].leven) : 1; spel._ouderdom[id] = f;
    vast += n * vastOnderhoud(TYPE[id], spel.jaar) * f;
    const ongebruikt = Math.max(0, n - (gebruikt[id] || 0));
    stil += ongebruikt * vastOnderhoud(TYPE[id], spel.jaar) * 0.25;
  }
  m.stilstand = stil; vast += stil;
  m.overig += vast; spel.geld -= vast;
  // poortjes: onderhoud
  const poortjes = spel.controle.poortjes ? spel.haltes.filter(h => h.modus === 'trein' || h.modus === 'metro').length * 4000 : 0;
  m.afschrijving = afschr; m.overig += poortjes;
  // rente op de lening (zelfde formule als in het geldpaneel)
  if (spel.lening) { const rente = spel.lening * spel.lening_rente / 12 || 0; m.rente = rente; m.overig += rente; spel.geld -= rente; }
  spel.geld -= poortjes; // afschrijving is geen kasuitgave: aanschaf is al betaald
  m.inkomsten = m.kaartjes + m.boetes + m.subsidie;
  m.resultaat = m.inkomsten - m.personeel - m.energie - m.gebruik - m.overig - afschr;
  m.dag = spel.dag;
  spel.historie.push(m);
  if (spel.historie.length > 36) spel.historie.shift();
  spel.maand = nieuweMaand();
  for (const l of spel.lijnen) l.stat = null;
}

export function standaardTypeVoor(spel, modus) {
  return standaardType(spel.vervoerder?.naam || '', modus, spel.jaar).id;
}
