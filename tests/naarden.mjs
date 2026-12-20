// Naarden-Bussum: 3 perronsporen tot 2022, daarna 2; de trein rijdt over het gekozen spoor en niet door het perron.
import { document, fouten, log, wacht, tot, zetRaf } from './nep.mjs';
const jaar = +(process.argv[2] || 2015);
await import('../js/main.js'); const S = await import('../js/spel.js'), { rijBanen } = await import('../js/spoorvolg.js');
const j = document.getElementById('s-jaar');
await tot(() => { j.value = String(jaar); j.oninput?.(); return document.querySelectorAll('input[name="vervoerder"]').length > 0; }, 400000);
document.querySelector('#s-soort [data-v="blanco"]').click(); await document.getElementById('s-start').onclick(); await wacht(500);
const T = globalThis.__ovTest, sp = T.spel, net = T.net, st = n => T.stations.find(s => s.n === n && s.s === 'trein'), nb = st('Naarden-Bussum'), eis = (ok, t) => { log(ok ? 'goed:' : 'FOUT:', t); if (!ok) fouten.push(t); };
const h = ['Hilversum', 'Naarden-Bussum', 'Weesp'].map(st), route = net.route([h[0].x, h[0].y], [h[2].x, h[2].y], 'trein', jaar);
const l = S.maakLijn(sp, { nr: 'N1', naam: 'test', modus: 'trein', typeId: jaar < 2000 ? 'planv' : 'virm6', haltes: h.map(s => ({ naam: s.n, x: s.x, y: s.y })), route });
const s0 = { naam: nb.n, x: nb.x, y: nb.y, p: nb.p }; T.openPaneel('station', s0); await wacht(50);
const t = document.getElementById('paneel-inhoud').textContent, n = +t.match(/(\d+) perronsporen/)?.[1]; eis(n === (jaar < 2022 ? 3 : 2), `${jaar}: ${n} perronsporen`);
for (const sp2 of jaar < 2022 ? ['1', '2', '3'] : ['1', '2']) {
  l.perron = { '0:Naarden-Bussum': sp2, '1:Naarden-Bussum': sp2 }; const tak = T.spoorTak(s0, sp2); if (!tak) { eis(false, 'geen tak voor spoor ' + sp2); continue; }
  rijBanen(net, l, jaar, T.perronDoel(l));
  for (const r of [0, 1]) { const P = l._banen?.[r].route.pts; if (!P) { eis(false, 'geen rijbaan'); continue; } let bd = 1e9, door = 0;
    for (let k = 2; k < P.length; k += 2) { const L = Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1]); for (let f = 0; f < 1; f += Math.min(1, 2 / (L || 1))) { const x = P[k - 2] + (P[k] - P[k - 2]) * f, y = P[k - 1] + (P[k + 1] - P[k - 1]) * f; if (Math.hypot(x - nb.x, y - nb.y) > 300) continue; bd = Math.min(bd, Math.hypot(x - tak.x, y - tak.y)); if (T.perronOp(x, y)) door++; } }
    log(`spoor ${sp2} ${r ? 'terug' : 'heen'}: ${bd.toFixed(1)} m van het spoor, ${door} punten door een perron, niet bereikbaar: ${JSON.stringify(l._perronMis?.[r])}`); if (door > 2) fouten.push('door perron'); if (sp2 === '3' && r && bd > 3) fouten.push('spoor 3 niet bereikt');  /* alleen vanuit Weesp: vanuit Hilversum liggen er geen wissels naartoe */ } }
zetRaf(false); console.log(fouten.length ? 'FOUTEN: ' + fouten.slice(0, 6).join('\n') : 'GEEN FOUTEN'); process.exit(fouten.length ? 1 : 0);
