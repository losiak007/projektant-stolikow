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

/* ---------- podpowiedź: najtańsza droga po siatce, z kierunkiem jazdy, żeby nie łamała się w zygzak ---------- */
const KIER = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]];
export function podpowiedz(A, B, { h, woda = () => 0, wolno = () => true, drzewa = [], cel = 0.07 }) {
  const od = Math.hypot(B.x - A.x, B.z - A.z); if (od < 12) throw new Error("Punkty są za blisko siebie."); if (od > 1500) throw new Error("Za daleko. Podpowiadam do 1,5 km naraz.");
  const zap = Math.min(260, 90 + od * 0.45), kr = Math.max(4, Math.ceil(Math.sqrt((Math.abs(B.x - A.x) + 2 * zap) * (Math.abs(B.z - A.z) + 2 * zap) / 45000))), x0 = Math.min(A.x, B.x) - zap, z0 = Math.min(A.z, B.z) - zap, nx = Math.ceil((Math.abs(B.x - A.x) + 2 * zap) / kr) + 1, nz = Math.ceil((Math.abs(B.z - A.z) + 2 * zap) / kr) + 1, n = nx * nz;
  const H = new Float32Array(n), Y = new Float32Array(n), S = new Float32Array(n), C = new Float32Array(n);
  for (let j = 0, q = 0; j < nz; j++) for (let i = 0; i < nx; i++, q++) { const x = x0 + i * kr, z = z0 + j * kr; Y[q] = h(x, z); C[q] = wolno(x, z) ? 0 : 1e6; }
  for (let j = 0, q = 0; j < nz; j++) for (let i = 0; i < nx; i++, q++) { const a = i ? q - 1 : q, b = i < nx - 1 ? q + 1 : q, c = j ? q - nx : q, d = j < nz - 1 ? q + nx : q; H[q] = (4 * Y[q] + Y[a] + Y[b] + Y[c] + Y[d]) / 8; }
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i; S[q] = Math.hypot(H[q + 1] - H[q - 1], H[q + nx] - H[q - nx]) / (2 * kr); const w = woda(x0 + i * kr, z0 + j * kr); C[q] += (w > PROG.struga ? 4 : w > PROG.zlewnia ? 1.2 : 0) + (S[q] < 0.02 ? 0.35 : 0); }
  for (const d of drzewa) { const i = Math.round((d.x - x0) / kr), j = Math.round((d.z - z0) / kr); if (i >= 0 && j >= 0 && i < nx && j < nz && d.h > 8) C[j * nx + i] += 0.5; }
  const ktory = p => Math.round((p.z - z0) / kr) * nx + Math.round((p.x - x0) / kr), a0 = ktory(A), b0 = ktory(B), bx = b0 % nx, bz = b0 / nx | 0, K = new Float32Array(n * 16).fill(Infinity), sk = new Int32Array(n * 16).fill(-1), zamk = new Uint8Array(n * 16);
  if (C[a0] > 1e5 || C[b0] > 1e5) throw new Error("Jeden z punktów leży w wodzie albo poza mapą.");
  const hp = [], hk = []; const wloz = (k, v) => { let i = hk.length; hk.push(k); hp.push(v); while (i) { const p = (i - 1) >> 1; if (hp[p] <= v) break; hp[i] = hp[p]; hk[i] = hk[p]; i = p; } hp[i] = v; hk[i] = k; };
  const wez = () => { const k = hk[0], v = hp.pop(), kk = hk.pop(), m = hk.length; if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hp[c + 1] < hp[c]) c++; if (hp[c] >= v) break; hp[i] = hp[c]; hk[i] = hk[c]; i = c; } hp[i] = v; hk[i] = kk; } return k; };
  const he = q => Math.max(Math.hypot((q % nx) - bx, (q / nx | 0) - bz) * kr, Math.abs(H[q] - H[b0]) / 0.16); for (let d = 0; d < 16; d++) { K[a0 * 16 + d] = 0; wloz(a0 * 16 + d, he(a0)); }
  let kon = -1; const opada = H[a0] > H[b0];
  while (hk.length) {
    const k = wez(); if (zamk[k]) continue; zamk[k] = 1; const q = k >> 4, d0 = k & 15; if (q === b0) { kon = k; break; } const i = q % nx, j = q / nx | 0;
    for (let dd = -3; dd <= 3; dd++) {
      const d = (d0 + dd + 16) & 15, a = i + KIER[d][0], b = j + KIER[d][1]; if (a < 1 || b < 1 || a >= nx - 1 || b >= nz - 1) continue; const p = b * nx + a, kk = p * 16 + d; if (zamk[kk] || C[p] > 1e5) continue;
      const L = Math.hypot(KIER[d][0], KIER[d][1]) * kr, g = (H[p] - H[q]) / L, G = Math.abs(g), st = (S[p] + S[q]) / 2; let m = 1 + (C[p] + C[q]) / 2;
      if (G > cel) m += ((G - cel) / 0.03) ** 2 * 0.5; if (G > PROG.maks) m += 12 + (G - PROG.maks) * 150; if (st > 0.08 && G > 0.05 && G > st / 2) m += Math.min(4, (G - st / 2) / 0.03); if (opada ? g > 0.01 : g < -0.01) m += 0.6 + G * 6;
      const kos = K[k] + L * m + dd * dd * 0.9; if (kos < K[kk]) { K[kk] = kos; sk[kk] = k; wloz(kk, kos + he(p)); }
    }
  }
  if (kon < 0) throw new Error("Nie znalazłem przejścia między tymi punktami."); const R = []; for (let k = kon; k >= 0; k = sk[k]) R.push([x0 + ((k >> 4) % nx) * kr, z0 + ((k >> 4) / nx | 0) * kr]); R.reverse(); R[0] = [A.x, A.z]; R[R.length - 1] = [B.x, B.z];
  for (let t = 0; t < 2; t++) for (let i = 1; i < R.length - 1; i++) R[i] = [(R[i - 1][0] + 2 * R[i][0] + R[i + 1][0]) / 4, (R[i - 1][1] + 2 * R[i][1] + R[i + 1][1]) / 4];
  return uprosc(R, 1.1);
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
