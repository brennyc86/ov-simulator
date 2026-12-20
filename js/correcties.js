// Historische correcties op de kaartdata. OpenStreetMap kent alleen de huidige situatie; hier staan
// wijzigingen met een bron of een melding van een speler. Afstanden in RD-meters t.o.v. het stationspunt.
export const CORRECTIES = [
  // Hilversum: het derde perron (eilandperron aan de oostkant) is gebouwd in 2006–2007 (bron: Wikipedia, Station Hilversum)
  { station: 'Hilversum', soort: 'perron', oostVan: 45, van: 2007 },
  // Naarden-Bussum: het perron van spoor 2 (westkant, vroeger een eilandperron met spoor 3 aan de andere kant) ontbreekt in
  // OpenStreetMap. Spoor 3 is weg; het jaartal 2022 is een aanname van Brendan, geen bron. Ligging geschat: evenwijdig aan
  // spoor 2, aan de kant van het parkeerterrein. De andere opstelsporen op dat terrein staan er niet in (ligging onbekend).
  { station: 'Naarden-Bussum', soort: 'perronvlak', pts: [28.3, -110, 22.1, -112, -29.4, 122.6, -23.2, 124] },
  { station: 'Naarden-Bussum', soort: 'nummer', ref: '2', pts: [31.2, -115, -23.5, 134] },
  { station: 'Naarden-Bussum', soort: 'nummer', ref: '3', tot: 2022, pts: [21.4, -117, -33.3, 132] },
  { station: 'Naarden-Bussum', soort: 'spoor', ref: '3', tot: 2022, v: 80, punten: [[54.8, -222], [27.8, -146], [-34.4, 137], [-39, 198]] },
];
export const correctiesVoor = (soort, station = null) => CORRECTIES.filter(c => c.soort === soort && (!station || c.station === station));
// beginjaar van een perronvlak volgens de correcties (0 = geen correctie)
export function perronVanaf(stations, pts) {
  let cx = 0, cy = 0; const n = pts.length / 2;
  for (let i = 0; i < pts.length; i += 2) { cx += pts[i]; cy += pts[i + 1]; }
  cx /= n; cy /= n;
  let van = 0;
  for (const c of CORRECTIES) {
    if (c.soort !== 'perron') continue;
    if (!c._st || c._lijst !== stations) { c._lijst = stations; c._st = stations.find(s => s.n === c.station && s.s === 'trein') || null; } // eenmalig opzoeken
    const st = c._st; if (!st || Math.hypot(cx - st.x, cy - st.y) > 400) continue;
    if (c.oostVan != null && cx - st.x > c.oostVan) van = Math.max(van, c.van);
  }
  return van;
}
