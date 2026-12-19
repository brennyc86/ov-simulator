// Perronsporen per station. Echte spoornummers komen uit de dienstregeling (GTFS platform_code, data/sporen.json:
// bv. Hilversum 1-5, Utrecht Centraal 1-21 met a/b-helften). Waar die ontbreken: een schatting uit het aantal sporen
// bij het station (~60%, zoals de spoorplanner) plus perrons die je zelf bouwde. Je kunt het aantal zelf zetten.
// Elke trein (lijn + richting) houdt de hele dag hetzelfde spoor: eerst wat je zelf koos, dan het echte spoor uit de
// dienstregeling, de rest automatisch op het hele spoor met de minste overlap (bij gelijkspel het laagste nummer).
export const perronAantal = (p, extra = 0) => Math.max(2, Math.min(20, Math.round((p || 2) * 0.6))) + extra;

// spoor 4 is het hele spoor; 4a en 4b zijn helften: die kunnen tegelijk een trein hebben, maar niet naast een trein op 4
export const basis = c => (String(c).match(/^\d+/) || [String(c)])[0];
export const botsen = (a, b) => a === b || (basis(a) === basis(b) && (a === basis(a) || b === basis(b)));
const natuurlijk = (a, b) => (parseInt(a) || 1e6) - (parseInt(b) || 1e6) || String(a).localeCompare(String(b));

// codes: echte perronsporen (of null); aantal: zelf gekozen aantal hele sporen (of null); schatting: als er niets bekend is
export function spoorIndeling(codes, aantal, schatting) {
  let alle = codes?.length ? codes.map(String) : Array.from({ length: schatting }, (_, i) => String(i + 1));
  let heel = [...new Set(alle.map(basis))].sort(natuurlijk);
  if (aantal > 0 && aantal < heel.length) { heel = heel.slice(0, aantal); const houd = new Set(heel); alle = alle.filter(c => houd.has(basis(c))); }
  else if (aantal > heel.length) { let max = Math.max(0, ...heel.map(Number).filter(Number.isFinite)); while (heel.length < aantal) heel.push(String(++max)); }
  return { alle: [...new Set([...heel, ...alle])].sort(natuurlijk), heel, echt: !!codes?.length };
}

// bezetting van een spoor door één stop (minuten): doorgaand van aankomst tot vertrek, eindpunt en beginpunt
// staan er een paar minuten (keren, instappen)
export const bezetting = (aan, weg) => aan == null ? [weg - 3, weg] : weg == null ? [aan, aan + 3] : [aan, Math.max(weg, aan + 0.5)];

// groepen: Map sleutel -> { vast: zelf gekozen spoor of null, voorkeur: echt spoor of null, tijden: [[van, tot], ...], eerste,
//   groep: lijn (beide richtingen), soort: 'begin' | 'eind' | 'door' }. Een trein die hier eindigt en dezelfde lijn die hier
//   begint, is één trein die keert: die botsen niet met elkaar.
// geeft Map sleutel -> { spoor, auto, echt, botst: [andere sleutels die tegelijk op een botsend spoor staan] }
const keert = (g, h) => !!g.groep && g.groep === h.groep && ((g.soort === 'eind' && h.soort === 'begin') || (g.soort === 'begin' && h.soort === 'eind'));
export function wijsToe(groepen, indeling) {
  const bezet = []; // [van, tot, spoor, sleutel]
  const telOverlap = (g, spoor) => { let n = 0; for (const [a, b] of g.tijden) for (const [c, d, s, k2] of bezet) if (a < d && c < b && botsen(s, spoor) && !keert(g, groepen.get(k2))) n++; return n; };
  const rang = g => g.vast ? 0 : g.voorkeur ? 1 : 2;
  const volgorde = [...groepen.entries()].sort(([, a], [, b]) => rang(a) - rang(b) || a.eerste - b.eerste);
  const uit = new Map();
  for (const [k, g] of volgorde) {
    let spoor = g.vast || g.voorkeur;
    if (!spoor) { let beste = Infinity; for (const s of indeling.heel) { const o = telOverlap(g, s); if (o < beste) { beste = o; spoor = s; } if (!o) break; } }
    spoor = String(spoor ?? '1');
    for (const [a, b] of g.tijden) bezet.push([a, b, spoor, k]);
    uit.set(k, { spoor, auto: !g.vast, echt: !g.vast && !!g.voorkeur, botst: [] });
  }
  for (const [k, x] of uit) {
    const andere = new Set();
    for (const [a, b] of groepen.get(k).tijden) for (const [c, d, s, k2] of bezet) if (k2 !== k && a < d && c < b && botsen(s, x.spoor) && !keert(groepen.get(k), groepen.get(k2))) andere.add(k2);
    x.botst = [...andere];
  }
  return uit;
}
