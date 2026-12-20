// Omlopen: elk voertuig rijdt een reeks ritten achter elkaar en verdwijnt nooit.
// Na aankomst blijft het staan en keert het voor de volgende rit (vaak dezelfde lijn terug). Bij een lange
// pauze en 's nachts gaat een trein, metro of tram naar een opstelspoor in de buurt en komt op tijd terug.
// Bussen blijven bij hun eindhalte staan. Omlopen worden per pool berekend: alle lijnen van één vervoerder
// met hetzelfde soort vervoer en materieel, zodat een trein na aankomst ook op een andere lijn verder kan.
import { ritPositie, ritPlek, ritLoop, isBus, puntOp, eenhedenNu } from './spel.js';
import { MODI, TYPE } from './vloot.js';

const SPOOR = ['trein', 'metro', 'sneltram', 'tram'];
const LANG = { trein: 40, metro: 30, sneltram: 30, tram: 35, bus: 30, hov: 30, belbus: 30 }; // langer: naar opstelspoor/stalling
const RANGEER_V = 25 / 3.6;                                       // m/s bij rangeren (kort stuk)
const LEEG_V = 60 / 3.6;                                          // m/s leeg naar een verder opstelterrein
const rangeerV = lengte => lengte > 2000 ? LEEG_V : RANGEER_V;
const ZOEK = { trein: 12000, metro: 6000, sneltram: 5000, tram: 5000 };

const tijden = (l, r) => l.tr?.[r] || l.t;
const eindVan = (l, r) => { const h = l.haltes; return r ? h[0] : h[h.length - 1]; };
const beginVan = (l, r) => { const h = l.haltes; return r ? h[h.length - 1] : h[0]; };

// alle ritten van een groep; omloop: [{ritten:[...], }]
export function maakOmloop(lijnen) {
  const ritten = [];
  for (const l of lijnen) {
    if (l.actief === false || !l.vertrek) continue;
    for (let r = 0; r < 2; r++) {
      const t = tijden(l, r);
      if (!t?.length) continue;
      const duur = t[t.length - 1] / 60, bus = isBus(l);
      for (const v of l.vertrek[r]) {
        if (l._kruis?.mislukte?.includes(`${r}:${v}`)) continue;
        const echt = ritLoop(l, r, v).aan.at(-1) / 60; // arr: echte aankomst; klaar: waar de omloop op rekent (bussen: volgens schema, want die lopen elke dag anders)
        const rit = { l, r, dep: v, arr: v + echt, klaar: v + (bus ? duur : echt), van: beginVan(l, r), naar: eindVan(l, r) };
        ritten.push(rit);
        // in de spits gekoppeld: een tweede eenheid rijdt dezelfde rit mee (komt van het opstelspoor en gaat erheen terug)
        for (let e = 1; e < eenhedenNu(l, v); e++) ritten.push({ ...rit, koppel: e });
      }
    }
  }
  ritten.sort((a, b) => a.dep - b.dep);
  const keer = (MODI[lijnen[0]?.modus]?.keer ?? 5) + Math.max(0, ...lijnen.map(l => TYPE[l.typeId]?.keerExtra || 0)); // loc omlopen kost tijd
  const voertuigen = [];
  // wachtende voertuigen per eindpunt (stationsnaam); best passend = kortste keertijd
  const wachtrij = new Map();
  for (const rit of ritten) {
    const rij = wachtrij.get(rit.van.naam) || [];
    let bi = -1;
    for (let k = 0; k < rij.length; k++) {
      const laatst = rij[k].ritten[rij[k].ritten.length - 1];
      if ((laatst.klaar ?? laatst.arr) + keer > rit.dep) continue;
      if (bi < 0 || laatst.arr > rij[bi].ritten[rij[bi].ritten.length - 1].arr) bi = k;
    }
    let v;
    if (bi >= 0) v = rij.splice(bi, 1)[0];
    else v = leegErheen(wachtrij, rit, keer);
    if (!v) { v = { nr: voertuigen.length + 1, ritten: [] }; voertuigen.push(v); }
    v.ritten.push(rit);
    const doel = rit.naar.naam;
    if (!wachtrij.has(doel)) wachtrij.set(doel, []);
    wachtrij.get(doel).push(v);
  }
  return { voertuigen, ritten: ritten.length };
}

// Geen voertuig bij het beginpunt: een voertuig dat elders klaarstaat rijdt leeg (zonder reizigers) terug
// over de lijn waarmee het kwam, als dat precies naar dit beginpunt leidt (eenrichtingslijnen, ongelijke
// heen- en terugweg). Zo verdwijnt het niet en komt er geen nieuw voertuig bij.
function leegErheen(wachtrij, rit, keer) {
  let beste = null;
  for (const [plek, rij] of wachtrij) {
    if (plek === rit.van.naam) continue;
    for (let k = 0; k < rij.length; k++) {
      const laatst = rij[k].ritten[rij[k].ritten.length - 1], terug = 1 - laatst.r;
      if (laatst.leeg || beginVan(laatst.l, laatst.r).naam !== rit.van.naam || !tijden(laatst.l, terug)?.length) continue;
      const dep = laatst.arr + keer, duur = tijden(laatst.l, terug).at(-1) / 60 * 0.85; // zonder stops iets sneller
      if (dep + duur + keer > rit.dep) continue;
      if (!beste || laatst.arr > beste.laatst.arr) beste = { rij, k, laatst, terug, dep, duur };
    }
  }
  if (!beste) return null;
  const v = beste.rij.splice(beste.k, 1)[0], l = beste.laatst.l;
  v.ritten.push({ l, r: beste.terug, dep: beste.dep, arr: beste.dep + beste.duur, van: beginVan(l, beste.terug), naar: eindVan(l, beste.terug), leeg: true, snel: 0.85 });
  return v;
}

// ---------------------------------------------------------------- opstelsporen
function eindPunt(rit) {
  // de plek waar het voertuig na deze rit stilstaat (einde van zijn rijbaan of route)
  const p = ritPlek(rit.l, rit.r, (tijden(rit.l, rit.r).length) - 2, 1, rit.dep);
  return p;
}
function beginPunt(rit) { return ritPlek(rit.l, rit.r, 0, 0, rit.dep); }

// Opstelplek zoeken: dichtstbijzijnd opstel- of rangeerspoor (siding/yard) dat over het net bereikbaar is.
// Per opsteltak worden plekken uitgedeeld zodat voertuigen niet op elkaar staan.
export class Opstel {
  constructor(net, jaar) { this.net = net; this.jaar = jaar; this.cache = new Map(); this.bezet = new Map(); }
  wis() { this.cache.clear(); this.bezet.clear(); }
  // geeft {heen: baan, terug: baan, park: baan, s} of null
  plek(x, y, modus, lengte, sleutel, forceer = false) {
    const k = sleutel;
    if (this.cache.has(k)) return this.cache.get(k);
    if (!forceer) {
      if (this.budget !== undefined && this.budget-- <= 0) return undefined; // later; niet onthouden
      if (this.tot && performance.now() > this.tot) return undefined;    // tijd op voor dit beeld: later
      if (this.volgende && performance.now() < this.volgende) return undefined; // hooguit één zoektocht per 0,3 s
      this.volgende = performance.now() + 300;
    }
    let uit = null;
    const net = this.net, max = ZOEK[modus] || 3000;
    const kand = [];
    const ci = Math.floor(x / 1000), cj = Math.floor(y / 1000), rr = Math.ceil(max / 1000), gezien = new Set();
    for (let i = ci - rr; i <= ci + rr; i++) for (let j = cj - rr; j <= cj + rr; j++) for (const t of net.tRaster.get(i + ',' + j) || []) {
      if (gezien.has(t)) continue; gezien.add(t);
      if ((t.dienst !== 1 && t.dienst !== 2 && t.dienst !== 3) || t.lengte < 60 || !net.rijdbaar(t, modus, this.jaar)) continue;
      const mx = t.pts[(t.pts.length >> 2) * 2], my = t.pts[(t.pts.length >> 2) * 2 + 1];
      const d = Math.hypot(mx - x, my - y);
      if (d < max) kand.push({ t, d });
    }
    kand.sort((a, b) => a.d - b.d);
    for (const { t } of kand.slice(0, 4)) {
      if (!forceer && this.tot && performance.now() > this.tot + 20) { this.cache.delete(k); return undefined; }
      const al = this.bezet.get(t) || 0;
      const s = 15 + al * (lengte + 8) + lengte / 2;
      if (s + lengte / 2 > t.lengte - 5) continue;           // vol
      const [px, py] = net.stuk(t, s, s).slice(0, 2);
      const heen = net.route([x, y], [px, py], modus, this.jaar);
      if (!heen || heen.lengte > Math.hypot(px - x, py - y) * 3 + 1500) continue;
      const terug = net.route([px, py], [x, y], modus, this.jaar);
      if (!terug) continue;
      this.bezet.set(t, al + 1);
      uit = { heen: baan(heen.pts), terug: baan(terug.pts), x: px, y: py, dienst: t.dienst, naam: t.naam >= 0 ? net.namen?.[t.naam] : null };
      break;
    }
    this.cache.set(k, uit);
    return uit;
  }
}
function baan(pts) {
  const cum = [0];
  for (let k = 2; k < pts.length; k += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]));
  return { route: { pts }, cum, lengte: cum[cum.length - 1] };
}

// ---------------------------------------------------------------- posities op tijd tm
// Geeft per voertuig één positie: rijdend, wachtend bij een halte, rangerend of opgesteld.
export function voertuigenOmloop(omloop, tm, uit, opstel, lengteVan, inZicht = null) {
  for (const v of omloop.voertuigen) {
    const R = v.ritten;
    // rit die nu loopt of de laatste die al begonnen is
    let i = -1;
    for (let k = 0; k < R.length; k++) { if (R[k].dep <= tm) i = k; else break; }
    const nu = i >= 0 ? R[i] : null;
    if (inZicht && !inZicht((nu || R[0]).l) && !(R[i + 1] && inZicht(R[i + 1].l))) continue;
    if (nu && tm <= nu.arr) {
      // lege rit: zonder te stoppen over de lijn, iets sneller dan de dienstregeling
      const p = nu.leeg ? ritPositie(nu.l, nu.r, nu.dep, nu.dep + (tm - nu.dep) / nu.snel, true) : ritPositie(nu.l, nu.r, nu.dep, tm);
      if (p) {
        p.omloop = v; if (nu.leeg) Object.assign(p, { wacht: 'leeg', staat: false, volgende: R[i + 1] || null });
        if (nu.koppel) { // gekoppelde eenheid: direct achter de voorste, zelfde rit
          const L = (lengteVan(nu.l) + 1) * nu.koppel, baanR = p.baan || nu.l, achter = p.baan || !nu.r ? p.s - L : p.s + L;
          const [x, y] = puntOp(baanR, Math.max(0, Math.min(baanR.cum.at(-1), achter))); Object.assign(p, { x, y, koppel: nu.koppel });
        }
        uit.push(p); continue;
      }
    }
    const vorige = nu, volgende = R[i + 1] || null;
    const l = (vorige || volgende).l, modus = l.modus;
    const wacht = vorige && volgende ? volgende.dep - vorige.arr : Infinity;
    // kort keren: blijven staan op het eindpunt van de vorige rit
    if (vorige && wacht <= (LANG[modus] ?? Infinity)) { const p = eindPunt(vorige); if (p) { uit.push(Object.assign(p, { staat: true, wacht: 'keren', omloop: v, volgende })); } continue; }
    // lang wachten, 's nachts of nog niet begonnen: opstellen (alleen spoor)
    const anker = vorige ? eindPunt(vorige) : beginPunt(volgende);
    if (!anker) continue;
    const sleutel = `${v.nr}:${omloop.id}:${Math.round(anker.x / 50)},${Math.round(anker.y / 50)}`;
    const plek = SPOOR.includes(modus) && opstel ? opstel.plek(anker.x, anker.y, modus, lengteVan(l), sleutel) : null;
    if (!plek) {
      // geen opstelplek (of een bus): blijven staan waar het voertuig is, bij het eindpunt van de vorige rit (perron of
      // eindhalte); vóór de eerste rit van de dag klaar bij het beginpunt. Een voertuig dat rijdt, verdwijnt nooit.
      const wachtPlek = vorige ? eindPunt(vorige) : anker;
      if (wachtPlek) uit.push(Object.assign(wachtPlek, { staat: true, wacht: vorige ? (volgende && tm > volgende.dep - 5 ? 'instappen' : 'wacht') : 'klaar', omloop: v, volgende }));
      continue;
    }
    const vH = rangeerV(plek.heen.lengte), vT = rangeerV(plek.terug.lengte);
    const duurH = plek.heen.lengte / vH / 60, duurT = plek.terug.lengte / vT / 60;
    // past heen en terug niet in de pauze: dan blijft het voertuig bij het perron wachten
    if (vorige && volgende && duurH + duurT + 8 > wacht) { uit.push(Object.assign(eindPunt(vorige), { staat: true, wacht: 'wacht', omloop: v, volgende })); continue; }
    let baanNu, s;
    if (vorige && tm < vorige.arr + 3) { uit.push(Object.assign(eindPunt(vorige), { staat: true, wacht: 'wacht', omloop: v, volgende })); continue; }
    if (vorige && tm < vorige.arr + 3 + duurH) { baanNu = plek.heen; s = (tm - vorige.arr - 3) * 60 * vH; }
    else if (volgende && tm > volgende.dep - 5 - duurT) {
      if (tm > volgende.dep - 5) { uit.push(Object.assign(beginPunt(volgende), { staat: true, wacht: 'instappen', omloop: v, volgende })); continue; }
      baanNu = plek.terug; s = (tm - (volgende.dep - 5 - duurT)) * 60 * vT;
    } else { baanNu = plek.heen; s = plek.heen.lengte; }
    s = Math.max(0, Math.min(baanNu.lengte, s));
    const [x, y, hoek] = puntOp(baanNu, s);
    uit.push({ x, y, hoek, lijn: l, r: 0, vertrek: (volgende || vorige).dep, f: 0, staat: s >= baanNu.lengte || s <= 0, s, baan: baanNu, omloop: v, volgende,
      wacht: s >= baanNu.lengte && baanNu === plek.heen ? 'opgesteld' : 'rangeert' });
  }
  return uit;
}

// ---------------------------------------------------------------- planning van één voertuig (voor het voertuigscherm)
// Lijst van wat het voertuig vandaag doet: ritten, lege ritten, keren, wachten bij het perron, rangeren naar een
// opstelplek en terug. Opstelplekken worden hier zo nodig meteen uitgerekend (één voertuig, dus weinig werk).
function opstelVoor(v, omloopId, anker, l, opstel, lengteVan) {
  if (!anker || !SPOOR.includes(l.modus) || !opstel) return null;
  const sleutel = `${v.nr}:${omloopId}:${Math.round(anker.x / 50)},${Math.round(anker.y / 50)}`;
  try { return opstel.plek(anker.x, anker.y, l.modus, lengteVan(l), sleutel, true) || null; } catch { return null; }
}
export function planningVan(v, omloopId, opstel, lengteVan) {
  const R = v.ritten, uit = [];
  if (!R.length) return uit;
  // vóór de eerste rit: vanaf de opstelplek naar het beginpunt
  const eerste = R[0], a0 = beginPunt(eerste), p0 = opstelVoor(v, omloopId, a0, eerste.l, opstel, lengteVan);
  if (p0) { const dT = p0.terug.lengte / rangeerV(p0.terug.lengte) / 60; uit.push({ soort: 'opgesteld', tot: eerste.dep - 5 - dT, plek: p0 }, { soort: 'naarStart', van: eerste.dep - 5 - dT, tot: eerste.dep - 5, naar: eerste.van.naam }); }
  else uit.push({ soort: 'klaar', tot: eerste.dep, plek: eerste.van.naam });
  for (let i = 0; i < R.length; i++) {
    const rit = R[i], volg = R[i + 1], l = rit.l, wacht = volg ? volg.dep - rit.arr : Infinity;
    uit.push({ soort: rit.leeg ? 'leeg' : 'rit', rit, van: rit.dep, tot: rit.arr, koppel: rit.koppel });
    if (volg && wacht <= (LANG[l.modus] ?? Infinity)) { uit.push({ soort: 'keren', van: rit.arr, tot: volg.dep, plek: rit.naar.naam }); continue; }
    const plek = opstelVoor(v, omloopId, eindPunt(rit), l, opstel, lengteVan);
    if (!plek) { uit.push({ soort: volg ? 'wacht' : 'nacht', van: rit.arr, tot: volg?.dep, plek: rit.naar.naam }); continue; }
    const dH = plek.heen.lengte / rangeerV(plek.heen.lengte) / 60, dT = plek.terug.lengte / rangeerV(plek.terug.lengte) / 60;
    if (volg && dH + dT + 8 > wacht) { uit.push({ soort: 'wacht', van: rit.arr, tot: volg.dep, plek: rit.naar.naam }); continue; }
    uit.push({ soort: 'rangeer', van: rit.arr + 3, tot: rit.arr + 3 + dH, van2: rit.naar.naam, plek });
    uit.push({ soort: volg ? 'opgesteld' : 'nachtOpgesteld', van: rit.arr + 3 + dH, tot: volg ? volg.dep - 5 - dT : null, plek });
    if (volg) uit.push({ soort: 'naarStart', van: volg.dep - 5 - dT, tot: volg.dep - 5, naar: volg.van.naam, plek });
  }
  return uit;
}
