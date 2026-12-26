// Szukanie lepszego przebiegu z rozpędem: zjazd, podjazd siłą rozpędu, znowu zjazd. Czysta matematyka, bez three.js.
// Fizyka ta sama co w jeździe po mapie: opór toczenia 0,022 (zmierzony na trasie XC z oponami 29", pomiary między 0,0205 a 0,0237)
// i powietrze 0,0029 v². Energię trzymamy w metrach: e = v²/2g, czyli „na jaką wysokość wjedziesz z samego rozpędu".
// Wahadło nie daje energii za darmo. Między tymi samymi punktami różnica wysokości jest ta sama, zmienia się zabawa i ile metrów trzeba dokręcić.
import { PROG, ocen, uprosc } from "./przebieg.js";
const G = 9.81, e = v => v * v / (2 * G), ogr = (v, a, b) => Math.min(b, Math.max(a, v));
export const FIZ = { crr: 0.022, pow: 0.0029, vMin: 3.2, vMaks: 8.5, mu: 0.45 };     // 11,5 km/h: poniżej trzeba kręcić; 31 km/h: szybciej już się hamuje; mu: skręt na ziemi bez bandy
const eMin = e(FIZ.vMin), eMaks = e(FIZ.vMaks);
const krokE = (en, dh, L, gora = eMaks) => { let q = en - dh - L * FIZ.crr - 2 * FIZ.pow * en * L, ped = 0, ham = 0; if (q < eMin) { ped = eMin - q; q = eMin; } if (q > gora) { ham = q - gora; q = Math.max(gora, eMin); } return [q, ped, ham]; };

/* ---------- przejazd po gotowej osi: te same zasady dla starej i nowej trasy ---------- */
// O: oś {x, z, s}. Zwraca, ile metrów trzeba dokręcać, ile się hamuje i jak bardzo trasa faluje.
export function przejazd(O, h, e0 = e(4.5)) {
  const dl = O.at(-1).s, n = Math.max(4, Math.round(dl / 2)), kr = dl / n, X = [], Z = []; let k = 0;
  for (let i = 0; i <= n; i++) { const s = dl * i / n; while (k < O.length - 2 && O[k + 1].s < s) k++; const a = O[k], b = O[k + 1], f = ogr((s - a.s) / (b.s - a.s || 1), 0, 1); X.push(a.x + (b.x - a.x) * f); Z.push(a.z + (b.z - a.z) * f); }
  // wysokość wygładzona na ok. 10 m: ślad drży w poprzek stoku, a drżenie to nie są podjazdy
  const okno = (V, i, r) => { let s = 0, w = 0; for (let j = -r; j <= r; j++) { const q = r + 1 - Math.abs(j); s += V[ogr(i + j, 0, n)] * q; w += q; } return s / w; }, r = Math.max(1, Math.round(5 / kr)), surowe = X.map((x, i) => h(x, Z[i])), Y = surowe.map((_, i) => okno(surowe, i, r)), d = Math.max(1, Math.round(6 / kr));
  let en = e0, ped = 0, pedM = 0, hamE = 0, t = 0, wDol = 0, wGore = 0, zjazd = 0, plask = 0, top = 0; const P = [{ s: 0, y: Y[0], v: Math.sqrt(2 * G * en), ped: 0 }];
  for (let i = 1; i <= n; i++) {
    const a = Math.max(0, i - d), b = Math.min(n, i + d), k1 = Math.atan2(Z[i] - Z[a], X[i] - X[a]), k2 = b > i ? Math.atan2(Z[b] - Z[i], X[b] - X[i]) : k1, kat = Math.abs(Math.atan2(Math.sin(k2 - k1), Math.cos(k2 - k1))), R = (b - a) * kr / 2 / Math.max(kat, 0.01), dh = Y[i] - Y[i - 1], g = dh / kr;
    const [q, p, m] = krokE(en, dh, kr, Math.min(eMaks, FIZ.mu * R / 2)); en = q; ped += p; hamE += m; if (p > 0.002 * kr) pedM += kr; if (dh < 0) wDol -= dh; else wGore += dh; if (g < -0.03) zjazd += kr; if (Math.abs(g) < 0.02) plask += kr;
    const v = Math.sqrt(2 * G * en); t += kr / v; top = Math.max(top, v); P.push({ s: i * kr, y: Y[i], v, ped: p > 0.002 * kr ? 1 : 0 });
  }
  // stromizny z 4 m, bez wygładzania: stromy zjazd od 15%, ścianka od 25% i co najmniej 1 m w dół
  let stromy = 0, scianki = 0, sp = 0, najst = 0; for (let i = 1; i <= n; i++) { const g = (surowe[Math.min(n, i + 1)] - surowe[i - 1]) / ((Math.min(n, i + 1) - i + 1) * kr); najst = Math.max(najst, -g); if (g < -0.15) stromy += kr; if (g < -0.25) sp -= g * kr; if (g >= -0.25 || i === n) { if (sp >= 1) scianki++; sp = 0; } }
  // fale: ile razy zjazd o co najmniej metr przechodzi w podjazd o co najmniej metr
  let fale = 0, szczyt = Y[0], dol = Y[0], wdol = false; for (const y of Y) { if (!wdol) { szczyt = Math.max(szczyt, y); if (y < szczyt - 1) { wdol = true; dol = y; } } else { dol = Math.min(dol, y); if (y > dol + 1) { fale++; wdol = false; szczyt = y; } } }
  P.forEach((p, i) => { const a = Math.max(0, i - 1), b = Math.min(n, i + 1); p.g = (surowe[b] - surowe[a]) / ((b - a) * kr); });
  return { dl, P, ped, pedM, hamE, czas: t, vSr: dl / t, top, wDol, wGore, zjazd, plask, fale, stromy, scianki, najst };
}

/* ---------- to, co widać podczas jazdy: spadek pod rowerem i zapowiedź następnego miejsca ---------- */
export function spadekNa(pr, s) { const n = pr.P.length - 1, i = ogr(s / pr.dl * n, 0, n), a = Math.floor(i), b = Math.min(n, a + 1); return pr.P[a].g + (pr.P[b].g - pr.P[a].g) * (i - a); }
// to samo wygładzone jak kolory profilu; do malowania linii na ziemi
export function spadekOk(pr, s, r = 3) { const n = pr.P.length - 1, i = s / pr.dl * n, d = Math.max(1, Math.round(r / pr.dl * n)), a = Math.round(ogr(i - d, 0, n)), b = Math.round(ogr(i + d, 0, n)); return b > a ? (pr.P[b].y - pr.P[a].y) / (pr.P[b].s - pr.P[a].s) : 0; }
// stromo: zjazd od 15%, co najmniej metr w dół; ścianka: gdy sięga 25%. podjazd: co najmniej metr w górę, licząc od najniższego miejsca
export function zapowiedzi(pr) {
  const P = pr.P, n = P.length - 1, W = []; let a = -1; for (let i = 0; i <= n + 1; i++) { const st = i <= n && P[i].g < -0.15; if (st && a < 0) a = i; if (!st && a >= 0) { const b = Math.min(i, n), dh = P[a].y - P[b].y, m = Math.max(...P.slice(a, b + 1).map(p => -p.g)); if (dh >= 0.8) W.push({ typ: m >= 0.25 ? "ścianka" : "stromy zjazd", a: P[a].s, b: P[b].s, dh, maks: m }); a = -1; } }
  let d = 0, g = 0; for (let i = 1; i <= n + 1; i++) { if (i <= n && P[i].y > P[g].y) g = i; if (i > n || P[i].y < P[g].y - 0.5) { if (P[g].y - P[d].y >= 1) W.push({ typ: "podjazd", a: P[d].s, b: P[g].s, dh: P[g].y - P[d].y, maks: 0 }); if (i <= n) d = g = i; } else if (P[i].y < P[d].y) d = g = i; }
  return W.sort((p, q) => p.a - q.a);
}

/* ---------- siatka terenu do szukania; liczy ją strona, a szukanie idzie w tle ---------- */
// G: punkty po kolei [{x, z}], pierwszy i ostatni to końce, środkowe to miejsca, przez które trasa ma przejść. okolo: obecna trasa, żeby zmieściła się w obszarze.
// dalej: tyle metrów w promieniu ostatniego punktu wolno szukać wolnego końca; wystarczy wtedy jeden punkt.
export function siatkaDo(G, { h, woda = () => 0, wolno = () => true, drzewa = [], okolo = [], ile = 60000, dalej = 0 }) {
  const A = G[0], B = G.at(-1); if (Math.hypot(B.x - A.x, B.z - A.z) > 1500) throw new Error("Za długi odcinek. Szukam do 1,5 km naraz.");
  const W = [...G, ...okolo, ...(dalej ? [[-1, -1], [1, 1]].map(([a, b]) => ({ x: B.x + a * dalej, z: B.z + b * dalej })) : [])], od = Math.max(...W.map(q => Math.hypot(q.x - A.x, q.z - A.z))); if (od < 25) throw new Error("Punkty są za blisko siebie. Weź dłuższy odcinek.");
  const zap = dalej ? 20 : Math.min(170, 60 + od * 0.3), xs = W.map(q => q.x), zs = W.map(q => q.z), x0 = Math.min(...xs) - zap, z0 = Math.min(...zs) - zap, sx = Math.max(...xs) + zap - x0, sz = Math.max(...zs) + zap - z0, kr = Math.max(3.5, Math.sqrt(sx * sz / ile)); if (kr > 9) throw new Error("Punkty są za daleko od siebie. Podziel trasę na krótsze odcinki.");
  const nx = Math.ceil(sx / kr) + 1, nz = Math.ceil(sz / kr) + 1, n = nx * nz, H = new Float32Array(n), Y = new Float32Array(n), S = new Float32Array(n), C = new Float32Array(n);
  for (let j = 0, q = 0; j < nz; j++) for (let i = 0; i < nx; i++, q++) { const x = x0 + i * kr, z = z0 + j * kr; Y[q] = h(x, z); C[q] = wolno(x, z) && Number.isFinite(Y[q]) ? 0 : 1e6; if (!Number.isFinite(Y[q])) Y[q] = 0; }
  for (let j = 0, q = 0; j < nz; j++) for (let i = 0; i < nx; i++, q++) { const a = i ? q - 1 : q, b = i < nx - 1 ? q + 1 : q, c = j ? q - nx : q, d = j < nz - 1 ? q + nx : q; H[q] = (4 * Y[q] + Y[a] + Y[b] + Y[c] + Y[d]) / 8; }
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i, st = S[q] = Math.hypot(H[q + 1] - H[q - 1], H[q + nx] - H[q - nx]) / (2 * kr), w = woda(x0 + i * kr, z0 + j * kr); C[q] += (w > PROG.struga ? 4 : w > PROG.zlewnia ? 1.2 : 0) + (st < 0.02 ? 0.3 : 0); }
  for (const d of drzewa) { const i = Math.round((d.x - x0) / kr), j = Math.round((d.z - z0) / kr); if (i >= 0 && j >= 0 && i < nx && j < nz && d.h > 8) C[j * nx + i] += 0.25; }
  const wezly = []; for (const p of G) { const q = Math.round((p.z - z0) / kr) * nx + Math.round((p.x - x0) / kr); if (C[q] > 1e5) throw new Error("Jeden z punktów leży w wodzie albo poza mapą."); if (wezly.at(-1)?.q !== q) wezly.push({ q, p: [p.x, p.z] }); }
  if (wezly.length < 2 && !dalej) throw new Error("Punkty są za blisko siebie. Weź dłuższy odcinek."); const ktory = p => Math.round((p.z - z0) / kr) * nx + Math.round((p.x - x0) / kr); return { H, S, C, nx, nz, kr, x0, z0, wezly, trasa: [...new Set([...G.slice(0, 1), ...okolo].map(ktory))].filter(q => C[q] < 1e5), dalej };
}

/* ---------- szukanie: stan to oczko, kierunek jazdy i zapas rozpędu ---------- */
const KIER = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]], KL = 6;
// Koszt w „metrach nudy". dl: każdy metr; ped: metr wysokości dokręcony nogami; ham: metr wysokości zmarnowany na hamulcu; plask: metr po płaskim
// stromo: tyle kosztuje metr, który nie leci w dół co najmniej `pelny`; kres: stromiej niż tyle już nie prowadzimy; prosto: kara za jazdę prosto w dół stoku
export const STYLE = {
  enduro: { nazwa: "Enduro", krotko: "Enduro", opis: "stromo i w dół stoku, po ściankach, jak najmniej po płaskim", dl: 0.15, ped: 7, ham: 0.2, plask: 0.8, wolno: 0, stromo: 2.4, pelny: 0.22, kres: 0.45, stok: 0.7 },
  zjazd: { nazwa: "Najwięcej w dół", krotko: "W dół", opis: "najlepszy zjazd, jaki zaczyna się na tym odcinku; szuka miejsca, do którego zjedziesz najniżej bez dokręcania", wolny: 1, dl: 0.15, ped: 14, ham: 0.4, plask: 0.8, wolno: 0, stromo: 0.8, pelny: 0.18, kres: 0.45, stok: 0.7 },
  wahadlo: { nazwa: "XC flow", krotko: "XC flow", opis: "wahadło: zjazd, podjazd z rozpędu, znowu zjazd, żeby nie gubić prędkości", dl: 0.25, ped: 14, ham: 10, plask: 1.5, wolno: 0.5, kres: 0.2, stok: 0.45, prosto: 1 },
  trawers: { nazwa: "Równy trawers", krotko: "Trawers", opis: "w poprzek stoku, powoli traci wysokość, ale cały czas w dół", dl: 0.5, ped: 26, ham: 8, plask: 0.8, wolno: 0, cel: 0.06, gora: 9, kres: 0.15, stok: 0.45, prosto: 1 },
};
// Zwraca punkty [x, z, 1 = punkt zadany]. Przez punkty pośrednie przechodzi z tym rozpędem i w tę stronę, z jaką do nich dojechał.
export function szukaj(s, styl) {
  const { nx, kr, x0, z0, wezly } = s, N = s.H.length * 16 * KL, R = { K: new Float32Array(N), En: new Float32Array(N), sk: new Int32Array(N), zam: new Uint8Array(N) }, T = [[...wezly[0].p, 1]]; let st = { en: e(4.5), d: -1 };
  const W0 = STYLE[styl], M = W0.wolny ? wezly.slice(0, s.dalej ? undefined : -1) : wezly; if (W0.wolny) M.push(null); const prosta = wezly.slice(1).reduce((a, w, i) => a + Math.hypot(w.p[0] - wezly[i].p[0], w.p[1] - wezly[i].p[1]), 0);
  for (let i = 1; i < M.length; i++) { const o = odcinek(s, W0, M[i - 1].q, M[i]?.q ?? -1, st, R, s.dalej ? s.dalej * 2 : Math.max(250, prosta * 1.3)); if (!M[i] && i === 1 && !s.dalej) T[0] = [x0 + (o.T[0] % nx) * kr, z0 + (o.T[0] / nx | 0) * kr, 1]; for (const q of o.T.slice(1, -1)) T.push([x0 + (q % nx) * kr, z0 + (q / nx | 0) * kr, 0]); const kq = o.T.at(-1); T.push(M[i] ? [...M[i].p, 1] : [x0 + (kq % nx) * kr, z0 + (kq / nx | 0) * kr, 1]); st = o; }
  for (let t = 0; t < 3; t++) { let po = T[0]; for (let i = 1; i < T.length - 1; i++) { const c = T[i]; if (!c[2]) T[i] = [(po[0] + 2 * c[0] + T[i + 1][0]) / 4, (po[1] + 2 * c[1] + T[i + 1][1]) / 4, 0]; po = c; } }
  const W = [T[0]]; let a = 0; for (let i = 1; i < T.length; i++) if (T[i][2]) { W.push(...uprosc(T.slice(a, i + 1), 0.8).slice(1)); a = i; } return W;
}
// b0 = -1: rusza z dowolnego miejsca obecnej trasy i kończy, gdzie chce; wygrywa miejsce, do którego jest najwięcej w dół bez dokręcania, na trasie nie dłuższej niż maksDl
function odcinek({ H, S, C, nx, nz, kr, trasa }, W, a0, b0, st0, { K, En, sk, zam }, maksDl) {
  K.fill(Infinity); sk.fill(-1); zam.fill(0); const bx = b0 % nx, bz = b0 / nx | 0;
  const kl = v => Math.min(KL - 1, Math.floor((v - eMin) / (eMaks - eMin) * KL));
  let hk = new Int32Array(1 << 16), hp = new Float32Array(1 << 16), m = 0;
  const wloz = (k, v) => { if (m === hk.length) { const a = new Int32Array(2 * m), b = new Float32Array(2 * m); a.set(hk); b.set(hp); hk = a; hp = b; } let i = m++; while (i) { const p = (i - 1) >> 1; if (hp[p] <= v) break; hp[i] = hp[p]; hk[i] = hk[p]; i = p; } hp[i] = v; hk[i] = k; };
  const wez = () => { const k = hk[0], v = hp[--m], kk = hk[m]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hp[c + 1] < hp[c]) c++; if (hp[c] >= v) break; hp[i] = hp[c]; hk[i] = hk[c]; i = c; } hp[i] = v; hk[i] = kk; return k; };
  const Dl = b0 < 0 ? new Float32Array(K.length) : null, Pe = b0 < 0 ? new Float32Array(K.length) : null, Hs = b0 < 0 ? new Float32Array(K.length) : null; let naj = 2; const he = q => b0 < 0 ? 0 : W.dl * Math.hypot((q % nx) - bx, (q / nx | 0) - bz) * kr; for (const a of b0 < 0 && st0.d < 0 ? trasa : [a0]) for (let d = 0; d < 16; d++) { if (st0.d >= 0 && d !== st0.d) continue; const k = (a * 16 + d) * KL + kl(st0.en); K[k] = 0; En[k] = st0.en; if (Hs) Hs[k] = H[a]; wloz(k, he(a)); }
  let kon = -1;
  while (m) {
    const k = wez(); if (zam[k]) continue; zam[k] = 1; const kd = Math.floor(k / KL), q = kd >> 4, d0 = kd & 15; if (q === b0) { kon = k; break; } if (Dl) { const w = Hs[k] - H[q] - 0.008 * Dl[k] - 1.5 * Pe[k]; if (w > naj && Dl[k] > 60) { naj = w; kon = k; } if (Dl[k] > maksDl) continue; } const i = q % nx, j = q / nx | 0, en = En[k];
    for (let dd = -3; dd <= 3; dd++) {
      const d = (d0 + dd + 16) & 15, a = i + KIER[d][0], b = j + KIER[d][1]; if (a < 1 || b < 1 || a >= nx - 1 || b >= nz - 1) continue; const p = b * nx + a; if (C[p] > 1e5) continue;
      const L = Math.hypot(KIER[d][0], KIER[d][1]) * kr, dh = H[p] - H[q], g = dh / L, Gg = Math.abs(g), st = (S[p] + S[q]) / 2, R = dd ? L / (Math.abs(dd) * 0.3927) : 99, [en2, ped, ham] = krokE(en, dh, L, Math.min(eMaks, FIZ.mu * R / 2));
      let ko = L * (W.dl + (C[p] + C[q]) / 2) + ped * W.ped + ham * W.ham + dd * dd * 0.7;
      if (Gg < 0.05) ko += L * W.plask * (1 - Gg / 0.05); if (W.wolno) ko += L * W.wolno * (1 - (en2 - eMin) / (eMaks - eMin));
      if (W.prosto && Gg > W.kres * 0.75) ko += L * ((Gg - W.kres * 0.75) / 0.03) ** 2 * 0.5; if (Gg > W.kres) ko += L * (8 + (Gg - W.kres) * 150); if (g > 0.2) ko += L * (g - 0.2) * 60; if (st > W.stok) ko += L * Math.min(6, (st - W.stok) * 15); if (W.stromo) ko += L * W.stromo * ogr(1 + g / W.pelny, 0, 1);
      if (W.prosto && st > 0.08 && Gg > 0.05 && Gg > st / 2) ko += L * Math.min(3, (Gg - st / 2) / 0.04);   // stromo i prosto w dół stoku
      if (W.cel && Gg > W.cel) ko += L * ((Gg - W.cel) / 0.03) ** 2 * 0.5; if (W.gora && dh > 0) ko += dh * W.gora;
      const kk = (p * 16 + d) * KL + kl(en2), kos = K[k] + ko; if (!zam[kk] && kos < K[kk]) { K[kk] = kos; En[kk] = en2; sk[kk] = k; if (Dl) { Dl[kk] = Dl[k] + L; Pe[kk] = Pe[k] + ped; Hs[kk] = Hs[k]; } wloz(kk, kos + he(p)); }
    }
  }
  if (kon < 0) throw new Error(b0 < 0 ? "Z tego odcinka nie da się nigdzie zjechać niżej." : "Nie znalazłem przejścia między tymi punktami.");
  const T = []; for (let k = kon; k >= 0; k = sk[k]) T.push(Math.floor(k / KL) >> 4); return { T: T.reverse(), en: En[kon], d: Math.floor(kon / KL) & 15 };
}
// jaka część przebiegu O leży bliżej niż r od trasy B
export const wspolne = (O, B, r = 4) => { let n = 0, w = 0; for (let i = 0; i < O.length; i += 3) { n++; for (let j = 0; j < B.length; j += 2) if (Math.abs(O[i].x - B[j].x) < r && Math.hypot(O[i].x - B[j].x, O[i].z - B[j].z) < r) { w++; break; } } return w / n; };

/* ---------- czy warto ---------- */
// Ślad obecnej trasy bywa o kilka metrów obok, a na zboczu to od razu fałszywe górki i stromizny. Dlatego liczymy go trzy razy:
// tak jak leży i 3 m w bok z obu stron. Zysk uznajemy dopiero wtedy, gdy nowy przebieg jest lepszy od wszystkich trzech.
export const zmierz = (O, h, woda) => ({ pr: przejazd(O, h), oc: ocen(O, h, woda) });
export const zBokami = (O, h, woda) => [0, -3, 3].map(b => zmierz(b ? O.map(q => ({ ...q, x: q.x - Math.sin(q.a) * b, z: q.z + Math.cos(q.a) * b })) : O, h, woda));
export const widelki = (S, f) => { const V = S.map(f); return [Math.min(...V), Math.max(...V)]; };
export const zakres = ([a, b], k = 10) => { const p = Math.round(a / k) * k, q = Math.round(b / k) * k; return p === q ? `${p}` : `${p}–${q}`; };
// styl: czego szukaliśmy. Trawers i XC flow mają być łagodniejsze, więc mniej stromego nie jest tam wadą.
export function werdykt(n, S, styl = null) {
  const wolny = !!STYLE[styl]?.wolny, lagodny = styl === "trawers" || styl === "wahadlo";
  const m = v => `${Math.round(v / 10) * 10} m`, w = f => widelki(S, f), P = [], M = [], U = [], dl = n.pr.dl, a = n.oc;
  // wszystko jako udział w długości, bo krótsza linia zawsze ma mniej metrów czegokolwiek
  const kr = n.pr.pedM / dl, K = w(q => q.pr.pedM / q.pr.dl), pl = n.pr.plask / dl, F = w(q => q.pr.plask / q.pr.dl), se = n.pr.stromy / dl, SE = w(q => q.pr.stromy / q.pr.dl), sc = w(q => q.pr.scianki), wo = w(q => q.oc.woda), sp = w(q => q.oc.strugi), wd = w(q => q.oc.wdol), dol = w(q => q.pr.wDol - q.pr.wGore), nd = n.pr.wDol - n.pr.wGore, pc = v => `${Math.round(v * 100)}%`;
  if (wolny && nd > dol[1] + 3) P.push(dol[1] <= 0 ? `Schodzi ${Math.round(nd)} m w dół, a ten odcinek teraz w ogóle nie schodzi.` : `Schodzi ${Math.round(nd)} m w dół, a teraz ${zakres(dol.map(v => Math.max(0, v)), 1)} m.`);
  if (wolny && nd < dol[0] - 2) M.push(`Schodzi tylko ${Math.round(nd)} m w dół, a cały odcinek ${zakres(dol, 1)} m.`);
  if (wolny && dl < S[0].pr.dl * 0.75) U.push(`To krótszy zjazd: ${m(dl)} zamiast całych ${m(S[0].pr.dl)}.`);
  if (kr < K[0] * 0.8 && K[0] - kr > 0.05) P.push(n.pr.pedM < 10 ? `Nie trzeba kręcić, a teraz kręcisz przez ${zakres(K.map(v => v * 100), 1)}% trasy.` : `Kręcisz przez ${pc(kr)} trasy zamiast ${zakres(K.map(v => v * 100), 1)}%.`); else if (kr > K[1] * 1.2 && kr - K[1] > 0.05) M.push(`Kręcisz więcej: ${pc(kr)} trasy zamiast ${zakres(K.map(v => v * 100), 1)}%.`);
  if (pl < F[0] - 0.08) P.push("Mniej płaskiego."); else if (pl > F[1] + 0.08) M.push("Więcej płaskiego.");
  // stromo jest tu zaletą: szukamy zjazdu, nie ścieżki spacerowej
  if (se > SE[1] * 1.2 + 0.03) P.push(`Stromy zjazd przez ${pc(se)} trasy zamiast ${zakres(SE.map(v => v * 100), 1)}%${n.pr.scianki > sc[1] ? `, ścianek ${n.pr.scianki} zamiast ${zakres(sc, 1)}` : ""}.`); else if (se < SE[0] * 0.7 - 0.02) (styl === "trawers" ? P : lagodny ? U : M).push(`Mniej stromego zjazdu: ${pc(se)} trasy zamiast ${zakres(SE.map(v => v * 100), 1)}%.`);
  if (!wolny && dl < S[0].pr.dl * 0.75) M.push(`Trasa krótsza o ok. ${m(S[0].pr.dl - dl)}. Jeśli nie chcesz skrótu, kliknij w terenie, którędy ma iść.`);
  if (a.strugi > sp[1] || a.woda > wo[1] + 15) M.push("Więcej miejsc z wodą.");
  if (n.pr.najst > 0.5) U.push(`Najstromiej ${pc(n.pr.najst)}, to już tylko dla wprawnych.`);
  if (a.wdol > wd[1] + 30) U.push("Prosto w dół stoku woda szybko robi rynnę, więc trzeba częściej naprawiać.");
  return { typ: P.length ? M.length ? "zalezy" : "tak" : M.length ? "nie" : "remis", plusy: P, minusy: M, uwagi: U };
}
