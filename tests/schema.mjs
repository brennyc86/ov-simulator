// Schematest: klopt het ritschema (wat je in het lijnscherm ziet) met de plek van de voertuigen in het spel?
//   node tests/schema.mjs [nieuw|gtfs:IFF:NS]
// Meet per rit en per halte wanneer het voertuig er echt aankomt en vertrekt (plek op de kaart, in stapjes van 5 s)
// en vergelijkt dat met het schema.
import { window, document, fouten, log, wacht, tot, zetRaf } from './nep.mjs';
const wie = process.argv[2] || 'nieuw';
await import('../js/main.js');
const S = await import('../js/spel.js'), P = await import('../js/spoorplan.js');
const j = document.getElementById('s-jaar');
await tot(() => { j.value = '2026'; j.oninput?.(); return document.querySelectorAll('input[name="vervoerder"]').length > 0; }, 400000);
document.querySelector(`#s-soort [data-v="${wie === 'nieuw' ? 'blanco' : 'bestaand'}"]`).click(); await wacht(200);
if (wie !== 'nieuw') { await tot(() => { j.value = '2026'; j.oninput?.(); return [...document.querySelectorAll('input[name="vervoerder"]')].length > 0; }, 100000); const r = [...document.querySelectorAll('input[name="vervoerder"]')]; r.forEach(x => x.removeAttribute('checked')); (r.find(x => x.value === wie) || r.find(x => /NS$|:NS/.test(x.value))).setAttribute('checked', ''); }
await document.getElementById('s-start').onclick(); await tot(() => !document.getElementById('start').open, 60000);
const T = globalThis.__ovTest, sp = T.spel, net = T.net, AI = (await import('../js/ai.js')).AI;
const st = n => T.stations.find(s => s.n === n && s.s === 'trein');
// meet de echte aankomst en het echte vertrek per halte (minuten), uit de plek van het voertuig
export function meet(l, r, v) {
  const n = l.haltes.length, baan = l._banen?.[r]?.km.length === n ? l._banen[r] : l, L = baan === l ? l.km : baan.km, terug = baan === l && r;
  const km = i => terug ? L[n - 1 - i] : L[i], aan = [], weg = []; let i = 0;
  for (let tm = v; tm < v + 600; tm += 1 / 12) { const p = S.ritPositie(l, r, v, tm); if (!p) { if (tm > v + 1) { if (aan[n - 1] == null) aan[n - 1] = tm; break; } continue; }
    const voorbij = k => terug ? p.s <= km(k) + 0.5 : p.s >= km(k) - 0.5, erna = k => terug ? p.s < km(k) - 0.5 : p.s > km(k) + 0.5;
    while (i < n && voorbij(i)) { aan[i] ??= tm; if (!erna(i)) break; weg[i] = Math.max(aan[i], tm - 1 / 12); i++; } }
  return { aan, weg };
}
export function vergelijk(l, perRit = false) {
  const uit = { n: 0, som: 0, max: 0, over: 0, ritten: 0, uitval: 0, gemist: 0 };
  for (let r = 0; r < S.ritRichtingen(l); r++) { const tt = S.ritTijden(l, r);
    for (const v of l.vertrek[r]) { if (l._kruis?.mislukte?.includes(`${r}:${v}`)) { uit.uitval++; continue; } const m = meet(l, r, v); uit.ritten++; let top = 0;
      for (let i = 0; i < tt.length; i++) for (const [a, b] of [[tt[i].aan, m.aan[i]], [tt[i].weg, m.weg[i]]]) { if (a == null) continue; if (b == null) { uit.gemist++; continue; } const d = Math.abs(v + a - b); uit.n++; uit.som += d; uit.max = Math.max(uit.max, d); top = Math.max(top, d); if (d > 0.5) uit.over++; }
      if (perRit) log(`  r${r} ${S.klok(v)} max ${top.toFixed(1)}`); } }
  return `${uit.ritten} ritten${uit.uitval ? ` (+${uit.uitval} vallen uit)` : ''}, gem. verschil ${(uit.som / uit.n).toFixed(2)} min, grootste ${uit.max.toFixed(1)} min, ${(uit.over / uit.n * 100).toFixed(0)}% van de haltetijden > 30 s${uit.gemist ? `, ${uit.gemist} niet gemeten` : ''}`;
}
if (wie === 'nieuw') {
  const lijn = (nr, namen, typeId, extra = {}) => { const h = namen.map(st); const route = net.route([h[0].x, h[0].y], [h.at(-1).x, h.at(-1).y], 'trein', 2026);
    const l = S.maakLijn(sp, { nr, naam: namen[0] + ' - ' + namen.at(-1), modus: 'trein', typeId, haltes: h.map(s => ({ naam: s.n, x: s.x, y: s.y })), route, interval: { vroeg: 30, ochtendspits: 30, dal: 30, avondspits: 30, avond: 30 } }); l.paden = 9; Object.assign(l, extra); S.herbereken(l); return l; };
  const a = lijn('A1', ['Amersfoort Centraal', 'Baarn', 'Hilversum', 'Naarden-Bussum', 'Weesp', 'Amsterdam Centraal'], 'virm6');
  const b = lijn('B2', ['Utrecht Centraal', 'Hollandsche Rading', 'Hilversum', 'Bussum Zuid', 'Naarden-Bussum', 'Weesp', 'Almere Centrum'], 'sng4');
  // tegelijk in Hilversum: elk op een eigen spoor
  const ta = S.ritTijden(a, 0)[2].aan, tb = S.ritTijden(b, 0)[2].aan; S.zetEersteRit(a, 0, 360 + Math.round(60 - ta) ); S.herbereken(a); S.zetEersteRit(b, 0, a.vertrek[0][0] + Math.round(ta - tb)); S.herbereken(b);
  a.perron = { '0:Hilversum': '5', '1:Hilversum': '2' }; b.perron = { '0:Hilversum': '4', '1:Hilversum': '1' };
}
const [lx, ly] = [st('Hilversum').x, st('Hilversum').y], G = await import('../js/geo.js'), [la, lo] = G.rdNaarWgs(lx, ly);
globalThis.__map.easeTo({ center: [lo, la], zoom: 11 });
const lijnen = () => sp.lijnen.filter(l => l.modus === 'trein' && l.actief && (wie === 'nieuw' || l.haltes.some(h => h.naam === 'Hilversum')));
await tot(() => lijnen().every(l => l._kruis !== undefined) && AI.lijnen.length > 50 && lijnen().every(l => l._banen), 300000); await wacht(6000);
await tot(() => !T.planBezig?.(), 600000);
log('lijnen van anderen:', AI.lijnen.length, '| treinlijnen:', AI.lijnen.filter(l => l.modus === 'trein').length);
for (const l of lijnen()) { log(l.nr, l.naam, '|', vergelijk(l), '| plan', JSON.stringify({ ...l._kruis, mislukte: undefined }));
  const per = {}; for (const [sl, w] of l._ritWacht || []) for (const q of w) { const h = q.h >= 0 ? l.haltes[+sl[0] ? l.haltes.length - 1 - q.h : q.h].naam : 'sein'; (per[h] ||= []).push(q.w); } log('   wachten:', Object.entries(per).map(([h, x]) => `${h} ${x.length}x gem ${(x.reduce((a, b) => a + b, 0) / x.length / 60).toFixed(1)} max ${Math.max(...x) / 60}`).join('; ')); }
if (wie === 'nieuw') { // twee treinen tegelijk in Hilversum, te langzaam materieel, knop automatisch, opslaan, oud spel
  const [a, b] = lijnen(), V = await import('../js/vloot.js'), pan = () => document.getElementById('paneel-inhoud'), eis = (ok, t) => { log(ok ? 'goed:' : 'FOUT:', t); if (!ok) fouten.push(t); };
  let samen = 0, ver = 1e9; const hi = l => l.haltes.findIndex(h => h.naam === 'Hilversum');
  for (const v of a.vertrek[0]) { const tm = v + S.ritPlan(a, 0).weg[hi(a)] / 60 - 0.2, w = b.vertrek[0].find(x => Math.abs(x + S.ritPlan(b, 0).weg[hi(b)] / 60 - tm) < 1); if (w == null) continue;
    const p = S.ritPositie(a, 0, v, tm), q = S.ritPositie(b, 0, w, tm); if (p?.staat && q?.staat) { samen++; ver = Math.min(ver, Math.hypot(p.x - q.x, p.y - q.y)); } }
  eis(samen > 10 && ver > 3, `${samen} keer staan twee treinen uit verschillende richtingen tegelijk in Hilversum, minstens ${ver.toFixed(0)} m uit elkaar`);
  const type = a.typeId, traag = Object.values(V.TYPE).find(t => t.id === 'mat36'), tr0 = JSON.stringify(a.tr);
  T.openPaneel('lijn', a); T.materieelZetten(a, { typeId: traag.id }); T.openPaneel('lijn', a); await wacht(50);
  const knop = k => pan().querySelector(`[data-actie="${k}"][data-id="${a.id}"]`);
  eis(a.typeId === type && /haalt dit schema niet/.test(pan().textContent) && knop('wens-opslaan').hasAttribute('disabled'), 'te langzaam materieel: melding, en opslaan kan nog niet');
  eis(JSON.stringify(a.tr) === tr0, 'het schema is niet vanzelf veranderd');
  pan().querySelector('#krap-' + a.id + ' [data-actie="schema-auto"]').click(); await wacht(50);
  eis(!S.teKrap(a, [traag.id]).length && a.typeId === type && !knop('wens-opslaan').hasAttribute('disabled'), 'na de knop past het schema, materieel nog niet opgeslagen');
  knop('wens-opslaan').click(); await wacht(50); eis(a.typeId === traag.id && !a._wens, 'opgeslagen met nieuw materieel');
  const tt = S.ritTijden(a, 0), b0 = a.vertrek[0][0] % 60, inv = pan().querySelector('[data-wijzig="schema-aan"][data-r="0"][data-i="2"]'), zet = v => { inv.value = v; inv.dispatchEvent(new window.Event('change')); };
  const voor = JSON.stringify(a.tr); zet(`H:${String(Math.floor(b0 + tt[2].aan) - 4).padStart(2, '0')}`); await wacht(50); eis(JSON.stringify(a.tr) === voor, 'te vroege aankomst wordt geweigerd');
  // oud spel: tijden zoals versie 1.128 ze na het laden uitrekende
  const fs = await import('fs'), { execSync } = await import('child_process'); fs.writeFileSync('js/_oud_spel.js', execSync('git show d6b1f1c:js/spel.js'));
  try { const O = await import('../js/_oud_spel.js'); O.zetNet(net); O.zetPlaatsenVoorSnelheid(T.plaatsen);
    for (const [modus, typeId, bron] of [['trein', 'virm6', a], ['trein', 'sng4', b], ['bus', 'citealle', b]]) { const basis = () => ({ id: 'x', nr: '1', modus, typeId, haltes: bron.haltes.map(h => ({ ...h })), route: { pts: bron.route.pts, lengte: bron.route.lengte }, interval: { dal: 30 }, eerste: 360, laatste: 1380, offset: 0, halteWacht: { '0:2': 3 }, aankomstWens: { '0:3': 3600 } });
      const x = basis(), y = basis(); O.herbereken(x); y._oud = true; S.herbereken(y); const d = Math.max(...[0, 1].flatMap(r => x.tr[r].map((t, i) => Math.abs(t - y.tr[r][i])))); S.herbereken(y); const z = JSON.parse(JSON.stringify({ ...y, _minima: 0, _plan: 0, _th: 0 })); S.herbereken(z);
      const d2 = Math.max(...[0, 1].flatMap(r => x.tr[r].map((t, i) => Math.abs(t - z.tr[r][i])))); eis(d < 2 && d2 < 2, `oud spel ${modus} ${typeId}: schema hooguit ${d.toFixed(1)} s anders, na opnieuw opslaan en laden ${d2.toFixed(1)} s; te krap: ${S.teKrap(z).length}`); }
  } finally { fs.unlinkSync('js/_oud_spel.js'); } }
zetRaf(false);
console.log(fouten.length ? `FOUTEN (${fouten.length}):\n` + fouten.slice(0, 8).join('\n---\n') : 'GEEN FOUTEN'); process.exit(fouten.length ? 1 : 0);
