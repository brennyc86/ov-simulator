// Bustest (zonder data): hoe ver loopt een bus voor of achter, en vertrekt hij bij een tijdhalte nooit te vroeg?
import * as S from '../js/spel.js';
const n = 30, haltes = Array.from({ length: n }, (_, i) => ({ naam: i === 14 ? 'Station' : 'Halte ' + i, x: i * 500, y: 0 })), pts = haltes.flatMap(h => [h.x, h.y]);
const l = { id: 'bus1', nr: '1', modus: 'bus', typeId: 'citealle', haltes, route: { pts, lengte: (n - 1) * 500 }, interval: { vroeg: 15, ochtendspits: 15, dal: 15, avondspits: 15, avond: 15 }, eerste: 360, laatste: 1380, offset: 0 };
S.herbereken(l);
for (const i of l._th[0]) if (i) (l.halteWacht ||= {})[`0:${i}`] = 1;
S.herbereken(l);
let fout = 0, teVroeg = 0; const eind = [], onderweg = [], perTh = new Map();
for (let dag = 0; dag < 7; dag++) { S.zetDag(dag); const P = S.ritPlan(l, 0);
  for (const v of l.vertrek[0]) { const L = S.ritLoop(l, 0, v); for (let i = 1; i < n; i++) { onderweg.push((L.aan[i] - P.aan[i]) / 60); if (L.aan[i] < L.weg[i - 1]) fout++;
      if (i < n - 1 && S.isTijdhalte(l, 0, i)) { if (L.weg[i] < P.weg[i] - 0.01) teVroeg++; if (!perTh.has(i)) perTh.set(i, [0, 0, 0, 0]); const q = perTh.get(i); q[0]++; q[1] += Math.abs(L.aan[i] - P.aan[i]) / 60; q[2] += Math.abs(L.weg[i] - P.weg[i]) / 60; } }
    eind.push((L.aan[n - 1] - P.aan[n - 1]) / 60); const p = S.ritPositie(l, 0, v, v + L.aan[10] / 60 + 0.01); if (!p || Math.abs(p.x - haltes[10].x) > 1) fout++; } }
const g = a => `gem ${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)}, van ${Math.min(...a).toFixed(1)} tot ${Math.max(...a).toFixed(1)} min`;
console.log('rit', Math.round(l.duur / 60), 'min | onderweg:', g(onderweg), '| eindpunt:', g(eind));
for (const [i, q] of perTh) console.log(`tijdhalte ${haltes[i].naam}: aankomst gem ${(q[1] / q[0]).toFixed(1)} min naast het schema, vertrek ${(q[2] / q[0]).toFixed(1)}`);
console.log(teVroeg || fout ? `FOUT: ${teVroeg} te vroeg, ${fout} onlogisch` : 'GEEN FOUTEN'); process.exit(teVroeg || fout ? 1 : 0);
