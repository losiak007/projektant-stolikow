// Ocena przebiegu ścieżki i podpowiadanie nowego. Czysta matematyka, bez three.js (testy: tools/test-tor.mjs).
// Zasady: IMBA Canada, Designing and Building Sustainable Trails: spadek ścieżki nie większy niż połowa spadku stoku,
// najwyżej 15%, średnio poniżej 10%, bez biegu prosto w dół i bez płaskich miejsc, gdzie stoi woda.
export const PROG = { maks: 0.15, sred: 0.10, stok: 0.10, wzdluz: 0.08, zlewnia: 1500, struga: 20000 };
export const KLASY = [[0.05, "do 5%", "#8fc7b5"], [0.10, "5–10%", "#f0cf63"], [0.15, "10–15%", "#e88436"], [9, "ponad 15%", "#ae1f2b"]];
export const klasa = g => KLASY.findIndex(q => Math.abs(g) < q[0]);
export const RODZAJE = {
  stromo: ["Za stromo", "Ponad 15% na dłuższym kawałku. Koła będą to rozrywać, a woda wypłucze rynnę."],
  wdol: ["Prosto w dół stoku", "Ścieżka bierze ponad połowę spadku stoku, więc woda płynie nią, zamiast ją przeciąć."],
  woda: ["Woda płynie ścieżką", "Spływ z góry zbiera się na ścieżce i biegnie razem z nią."],
  struga: ["Przecina spływ", "Tędy po ulewie idzie woda z ponad 2 ha. Potrzebny bród, przepust albo kładka."],
};
const KROK = 5;
// oś co KROK m; h(x, z) wysokość, woda(x, z) powierzchnia zlewni w m²
export function ocen(O, h, woda = () => 0) {
  const dl = O.at(-1).s, n = Math.max(2, Math.round(dl / KROK)), P = []; let k = 0;
  for (let i = 0; i <= n; i++) { const s = dl * i / n; while (k < O.length - 2 && O[k + 1].s < s) k++; const a = O[k], b = O[k + 1], f = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s || 1))), x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f; P.push({ s, x, z, a: Math.atan2(b.z - a.z, b.x - a.x), y: h(x, z) }); }
  // ślad GPS drży w poprzek stoku, więc wysokość najpierw wygładzamy (1-2-1), a spadek liczymy na 10 m
  const Y = P.map((q, i) => (P[Math.max(0, i - 1)].y + 2 * q.y + P[Math.min(n, i + 1)].y) / 4), kr = dl / n; let wDol = 0, wGore = 0;
  P.forEach((q, i) => {
    const a = Math.max(0, i - 1), b = Math.min(n, i + 1); q.g = (Y[b] - Y[a]) / ((b - a) * kr); if (i) { const d = Y[i] - Y[i - 1]; if (d < 0) wDol -= d; else wGore += d; }
    const R = 6, gx = (h(q.x + R, q.z) - h(q.x - R, q.z)) / (2 * R), gz = (h(q.x, q.z + R) - h(q.x, q.z - R)) / (2 * R); q.stok = Math.hypot(gx, gz);
    const nx = -Math.sin(q.a), nz = Math.cos(q.a); q.woda = 0; for (const u of [-2, 0, 2]) q.woda = Math.max(q.woda, woda(q.x + nx * u, q.z + nz * u));
    q.zle = null;
  });
  P.forEach((q, i) => {
    const G = Math.abs(q.g), obok = [P[i - 1], P[i + 1]].filter(Boolean);
    if (G > PROG.maks && obok.some(p => Math.abs(p.g) > PROG.maks * 0.9)) q.zle = "stromo";
    else if (q.woda > PROG.struga) q.zle = "struga";
    else if (q.woda > PROG.zlewnia && G > 0.02 && [P[i - 2], P[i - 1], P[i + 1], P[i + 2]].filter(p => p && p.woda > PROG.zlewnia).length >= 3) q.zle = "woda";
    else if (q.stok > PROG.stok && G > PROG.wzdluz && G > q.stok / 2 && obok.some(p => Math.abs(p.g) > p.stok / 2)) q.zle = "wdol";
  });
  // sąsiednie próbki w jedno miejsce; przerwa do 10 m nie dzieli
  const M = []; for (const q of P) if (q.zle) { const o = M.at(-1); if (o && o.typ === q.zle && q.s - o.do <= 2 * kr + 0.1) { o.do = q.s; o.szczyt = Math.max(o.szczyt, Math.abs(q.g)); o.woda = Math.max(o.woda, q.woda); } else M.push({ typ: q.zle, od: q.s, do: q.s, szczyt: Math.abs(q.g), woda: q.woda }); }
  for (const m of M) { m.od = Math.max(0, m.od - kr / 2); m.do = Math.min(dl, m.do + kr / 2); m.dl = m.do - m.od; m.waga = m.typ === "struga" ? 12 + Math.log10(m.woda) : m.dl * (m.typ === "stromo" ? 1 + (m.szczyt - PROG.maks) * 12 : m.typ === "woda" ? 0.9 : 0.6); }
  const suma = t => M.filter(m => m.typ === t).reduce((a, m) => a + m.dl, 0), strefy = KLASY.map((_, i) => P.filter(q => klasa(q.g) === i).length / P.length);
  return { P, dl, wDol, wGore, sred: (wDol + wGore) / dl, maks: Math.max(...P.map(q => Math.abs(q.g))), miejsca: M, stromo: suma("stromo"), wdol: suma("wdol"), woda: suma("woda"), strugi: M.filter(m => m.typ === "struga").length, strefy };
}

// mniej punktów do przeciągania (Douglas-Peucker), ale nie rzadziej niż co 40 m
export function uprosc(R, tol) {
  const T = new Uint8Array(R.length); T[0] = T[R.length - 1] = 1; const st = [[0, R.length - 1]];
  while (st.length) { const [a, b] = st.pop(), [x, z] = R[a], ux = R[b][0] - x, uz = R[b][1] - z, l = Math.hypot(ux, uz) || 1; let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((R[i][0] - x) * uz - (R[i][1] - z) * ux) / l; if (d > m) { m = d; k = i; } } if (k < 0) continue; if (m > tol || l > 40) { if (m <= tol) k = (a + b) >> 1; T[k] = 1; st.push([a, k], [k, b]); } }
  return R.filter((_, i) => T[i]);
}
export const gpx = (nazwa, pkt) => gpxWiele([[nazwa, pkt]]);
export function gpxWiele(L) {                                         // L: [nazwa, [[lat, lon, wysokość], …]]
  const e = n => String(n).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Las 3D" xmlns="http://www.topografix.com/GPX/1/1">${L.map(([n, pkt]) => `<trk><name>${e(n)}</name><trkseg>\n${pkt.map(([a, b, h]) => `<trkpt lat="${a.toFixed(7)}" lon="${b.toFixed(7)}"><ele>${h.toFixed(1)}</ele></trkpt>`).join("\n")}\n</trkseg></trk>`).join("\n")}</gpx>\n`;
}
