// Perronsporen per station. Er is geen spoornummering uit OSM: het aantal perronsporen wordt geschat uit het aantal
// sporen bij het station (zoals de spoorplanner, ~60%) plus perrons die je zelf bouwde. Elke trein (lijn + richting)
// houdt de hele dag hetzelfde spoor. Handmatig gekozen sporen (lijn.perron['r:halte']) gaan voor; de rest krijgt
// automatisch het spoor met de minste overlap in het ritme (bij gelijkspel het laagste nummer).
export const perronAantal = (p, extra = 0) => Math.max(2, Math.min(20, Math.round((p || 2) * 0.6))) + extra;

// bezetting van een spoor door één stop (minuten): doorgaand van aankomst tot vertrek, eindpunt en beginpunt
// staan er een paar minuten (keren, instappen)
export const bezetting = (aan, weg) => aan == null ? [weg - 3, weg] : weg == null ? [aan, aan + 3] : [aan, Math.max(weg, aan + 0.5)];

// groepen: Map sleutel -> { vast: spoornummer of null, tijden: [[van, tot], ...], eerste }
// geeft Map sleutel -> { spoor, auto, botst: [andere sleutels op hetzelfde spoor die tegelijk staan] }
export function wijsToe(groepen, P) {
  const bezet = new Map(); // spoor -> [[van, tot, sleutel]]
  const telOverlap = (spoor, tijden) => { let n = 0; for (const [a, b] of tijden) for (const [c, d] of bezet.get(spoor) || []) if (a < d && c < b) n++; return n; };
  const volgorde = [...groepen.entries()].sort(([, a], [, b]) => (a.vast ? 0 : 1) - (b.vast ? 0 : 1) || a.eerste - b.eerste);
  const uit = new Map();
  for (const [k, g] of volgorde) {
    let spoor = g.vast;
    if (!spoor) { let beste = Infinity; for (let s = 1; s <= P; s++) { const o = telOverlap(s, g.tijden); if (o < beste) { beste = o; spoor = s; } if (!o) break; } }
    if (!bezet.has(spoor)) bezet.set(spoor, []);
    for (const [a, b] of g.tijden) bezet.get(spoor).push([a, b, k]);
    uit.set(k, { spoor, auto: !g.vast, botst: [] });
  }
  for (const [k, x] of uit) {
    const andere = new Set();
    for (const [a, b] of groepen.get(k).tijden) for (const [c, d, k2] of bezet.get(x.spoor)) if (k2 !== k && a < d && c < b) andere.add(k2);
    x.botst = [...andere];
  }
  return uit;
}
