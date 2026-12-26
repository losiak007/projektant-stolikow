// Rzeźba terenu i drzewa z surowej chmury LIDAR: kafle 64 × 64 m w dane/las/ i dane/bukowa/, zrobione przez tools/lidar.py.
// Współrzędne państwowe PUWG 1992: E = wschód, N = północ. Wysokości bezwzględne [m].
const KAFEL = 64, OCZ = 256, KROK = 0.25;
export { KAFEL };
// Dwa osobne tereny: las na północy (dane/las/) i Puszcza Bukowa (dane/bukowa/). Dzieli je linia N = 625 000.
const terenZ = N => N < 625000 ? "bukowa" : "las", adres = t => new URL(`dane/${t}/`, import.meta.url);
export let TEREN = (l => { if (!l) return "las"; if (new URLSearchParams(l.search).get("t") === "bukowa") return "bukowa"; const m = l.hash.match(/^#tu=[\d.]+,([\d.]+)/); return m ? terenZ(+m[1]) : "las"; })(globalThis.location);
let KAT = adres(TEREN), idx = null;
function ustawTeren(t) { if (t === TEREN) return; TEREN = t; KAT = adres(t); idx = prz = ds = wd = cale = rzL = null; for (const m of [PAK, paki.t, paki.f, kafle, wToku, RZ, rzTok]) m.clear(); oI = NaN; oK = null; }
export async function rozpakuj(plik) {
  const o = await fetch(new URL(plik, KAT)); if (!o.ok) throw new Error(`Nie wczytał się plik ${plik}.`);
  return new Response(o.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
export const json = async plik => { const o = await fetch(new URL(plik, KAT)); if (!o.ok) throw new Error(`Nie wczytał się plik ${plik}.`); return o.json(); };
export const adresLasu = plik => new URL(plik, KAT).href;
// Kafle spoza Gita są sklejone po 4 × 4 w pak/ (tools/paki.py). Gdy tego katalogu nie ma, mapa działa dalej, tylko mniej miejsc ma teren co 25 cm.
const PAK = new Map(), paki = { t: new Map(), f: new Map() };
export async function indeks() {
  return idx ??= Promise.all([json("index.json").catch(() => ({ kafle: {} })), json("pak/index.json").catch(() => ({}))]).then(([I, Q]) => { for (const [k, m] of Object.entries(Q)) { const [a, b] = k.split("_").map(Number); for (let q = 0; q < 16; q++) if (m >> q & 1) { const kk = `${a * 4 + q % 4}_${b * 4 + (q >> 2)}`; if (!Object.hasOwn(I.kafle, kk)) { I.kafle[kk] = [2022]; PAK.set(kk, [k, q]); } } } return I; });
}
async function zPaku(d, k) {
  const [p, q] = PAK.get(k), M = paki[d]; let o = M.get(p); if (o) M.delete(p); else { o = fetch(new URL(`pak/${d}/${p}.bin`, KAT)).then(r => { if (!r.ok) throw new Error("Nie wczytał się kawałek terenu."); return r.arrayBuffer(); }); o.catch(() => M.delete(p)); } M.set(p, o); if (M.size > 14) M.delete(M.keys().next().value);
  const B = await o, L = new Uint32Array(B, 0, 16); let od = 64; for (let i = 0; i < q; i++) od += L[i]; if (!L[q]) throw new Error("Brak kafla."); return new Blob([new Uint8Array(B, od, L[q])]);
}
export const wPaku = k => PAK.has(k);
export const zdjecieZPaku = k => zPaku("f", k);
// telefon nie może trzymać całego lasu naraz: najdalsze kafle wypadają z pamięci
export function odchudz(E, N, ile) { if (kafle.size <= ile) return; const L = [...kafle].map(([k, q]) => [Math.hypot((q.i + 0.5) * KAFEL - E, (q.j + 0.5) * KAFEL - N), k]).sort((a, b) => b[0] - a[0]); for (const [d, k] of L.slice(0, kafle.size - Math.round(ile * 0.8))) if (d > 900) kafle.delete(k); oI = NaN; oK = null; }
export function czytajKafel(buf, i, j) {
  const d = new DataView(buf); if (d.getUint8(0) !== 76 || d.getUint8(1) !== 83 || d.getUint8(2) !== 50) throw new Error("Plik terenu jest uszkodzony.");
  const rok = 2000 + d.getUint8(3), baza = d.getInt32(4, true), n = d.getUint16(8, true), R = new Uint8Array(buf, 12, 2 * OCZ * OCZ), H = new Float32Array(OCZ * OCZ);
  const S = new Int32Array(OCZ), M = OCZ * OCZ;                          // drugie różnice co 2,5 mm: najpierw młodsze bajty, potem starsze
  for (let r = 0, q = 0; r < OCZ; r++) for (let c = 0, v = 0; c < OCZ; c++, q++) { v += (R[q] | R[q + M] << 8) << 16 >> 16; S[c] += v; H[q] = baza + S[c] / 400; }
  const p0 = 12 + 2 * OCZ * OCZ, gest = new Uint8Array(buf, p0, 256), drz = [], E0 = i * KAFEL, N1 = (j + 1) * KAFEL;
  for (let k = 0, p = p0 + 256; k < n; k++, p += 9) drz.push({ E: E0 + d.getUint16(p, true) / 100, N: N1 - d.getUint16(p + 2, true) / 100, h: d.getUint8(p + 4) / 5, r: d.getUint8(p + 5) / 20, c: [d.getUint8(p + 6), d.getUint8(p + 7), d.getUint8(p + 8)] });
  return { i, j, rok, H, gest, drz };
}
const kafle = new Map(), wToku = new Map();
export const klucz = (E, N) => `${Math.floor(E / KAFEL)}_${Math.floor(N / KAFEL)}`;
export const kafelZ = k => kafle.get(k);
export async function wczytajKafel(k) {
  if (kafle.has(k)) return kafle.get(k); if (wToku.has(k)) return wToku.get(k);
  const o = (async () => { const I = await indeks(); if (!Object.hasOwn(I.kafle, k)) return null; const [i, j] = k.split("_").map(Number), q = czytajKafel(PAK.has(k) ? await new Response((await zPaku("t", k)).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : await rozpakuj(`${k}.bin`), i, j); kafle.set(k, q); return q; })();
  wToku.set(k, o); try { return await o; } finally { wToku.delete(k); }
}
// wysokość w dowolnym punkcie z wczytanych kafli (dwuliniowo, też na szwach); NaN = nie ma danych
let oI = NaN, oJ = NaN, oK = null, oN = -1;                               // ostatni kafel pod ręką, bo pytania idą zwykle obok siebie
const oczko = (a, b) => { const i = Math.floor(a / OCZ), j = Math.floor(b / OCZ); if (i !== oI || j !== oJ || oN !== kafle.size) { oI = i; oJ = j; oN = kafle.size; oK = kafle.get(`${i}_${j}`); } return oK ? oK.H[(OCZ - 1 - (b - j * OCZ)) * OCZ + a - i * OCZ] : NaN; };
export function wysokosc(E, N) {
  const u = E / KROK - 0.5, v = N / KROK - 0.5, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b;
  return (oczko(a, b) * (1 - f) + oczko(a + 1, b) * f) * (1 - g) + (oczko(a, b + 1) * (1 - f) + oczko(a + 1, b + 1) * f) * g;
}
// ile razy laser dotknął ziemi na m² (oczka 4 m); 0 = brak danych
export function gestosc(E, N) { const k = kafle.get(klucz(E, N)); return k ? k.gest[(15 - Math.floor((N - k.j * KAFEL) / 4)) * 16 + Math.floor((E - k.i * KAFEL) / 4)] / 10 : 0; }

/* ---------- rzeźba całego obszaru: kafle 512 m, wysokość co 1 m ---------- */
const RZ = new Map(), rzTok = new Map(), RK = 512, RS = 1, RN = RK / RS + 3; let rzL = null;
export const rzezbaZ = k => RZ.get(k);
export async function wczytajRzezbe(k) {
  if (RZ.has(k)) return RZ.get(k); rzL ??= new Set((await przeglad()).rzezba.lista); if (!rzL.has(k)) return null; if (rzTok.has(k)) return rzTok.get(k);
  const o = rozpakuj(`r/${k}.bin`).then(b => { const B = new Uint8Array(b), n = RN * RN, H = new Float32Array(n), g = new Int32Array(RN); for (let r = 0, q = 0; r < RN; r++) { let w = 0; for (let c = 0; c < RN; c++, q++) { w += (B[q] | B[q + n] << 8) << 16 >> 16; g[c] += w; H[q] = g[c] / 100; } } RZ.set(k, H); return H; });
  rzTok.set(k, o); try { return await o; } finally { rzTok.delete(k); }
}
// Otwartość terenu w 8 kierunkach: + grzbiet, − rynna. Równy stok daje zero, więc widać formy, a nie pochylenie.
// H: siatka w×w co kr m z zapasem pz oczek; wynik n×n co `co` oczek, w dwóch skalach: drobne (koleiny, ścieżki) i większe (rynny, wąwozy)
export function otwartosc(H, w, pz, n, co, kr) {
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], O = new Float32Array(n * n * 2), skala = [[1, 2, 3], [5, 8, 12]].map(L => [...new Set(L.map(m => Math.max(1, Math.round(m / kr))))].filter(m => m <= pz)), at = t => t / (1 + 0.28 * t * t);
  const K = skala.map(S => D.map(([a, b]) => S.map(m => { const l = a && b ? Math.max(1, Math.round(m * 0.707)) : m; return [(b * w + a) * l, 1 / (l * kr * (a && b ? Math.SQRT2 : 1))]; })));
  for (let r = 0, q = 0; r < n; r++) for (let c = 0; c < n; c++, q++) { const p = (r * co + pz) * w + c * co + pz, h = H[p]; for (let s = 0; s < 2; s++) { let sum = 0; for (const L of K[s]) { let mx = -9, mn = 9; for (let i = 0; i < L.length; i++) { const t = (H[p + L[i][0]] - h) * L[i][1]; if (t > mx) mx = t; if (t < mn) mn = t; } sum += at(mx) + at(mn); } O[2 * q + s] = -sum / 16; } }
  return O;
}
export function wysokoscRzezby(E, N) {
  const i = Math.floor(E / RK), j = Math.floor(N / RK), H = RZ.get(`${i}_${j}`); if (!H) return NaN;
  const u = (E - i * RK) / RS + 1, v = ((j + 1) * RK - N) / RS + 1, a = Math.min(u | 0, RN - 2), b = Math.min(v | 0, RN - 2), f = u - a, g = v - b, q = b * RN + a; return (H[q] * (1 - f) + H[q + 1] * f) * (1 - g) + (H[q + RN] * (1 - f) + H[q + RN + 1] * f) * g;
}

/* ---------- podgląd całego lasu: siatka co 10 m z NMT ---------- */
let prz = null;
export async function przeglad() {
  if (prz) return prz;
  const m = await json("przeglad.json"), D = new Int16Array(await rozpakuj("przeglad.bin")), H = new Float32Array(m.nx * m.nz);
  let w = 0; for (let r = 0; r < m.nz; r++) { w += D[r * m.nx]; let v = w; H[r * m.nx] = v / 100; for (let c = 1; c < m.nx; c++) { v += D[r * m.nx + c]; H[r * m.nx + c] = v / 100; } }
  const h = (E, N) => { const u = Math.min(Math.max((E - m.E0) / m.krok, 0), m.nx - 1.001), v = Math.min(Math.max((m.N1 - N) / m.krok, 0), m.nz - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * m.nx + i; return (H[q] * (1 - f) + H[q + 1] * f) * (1 - g) + (H[q + m.nx] * (1 - f) + H[q + m.nx + 1] * f) * g; };
  return prz = { ...m, H, h };
}
// drzewostany z Banku Danych o Lasach: raster numerów (0 = brak, 65535 = woda) i lista [oddział, gatunek, wiek, siedlisko]
let ds = null;
export const drzewostany = () => ds ??= Promise.all([json("drzewostany.json"), rozpakuj("drzewostany.bin")]).then(([m, b]) => ({ ...m, R: new Uint16Array(b) }));
// drzewa całego obszaru w porcjach po 1 km; w porcji kolejność jest losowa, więc początek listy to równa próbka
export async function drzewaCale(P) {
  const b = new Uint8Array(await rozpakuj("drzewa.bin")), n = P.drzew, k = i => b.subarray(i * n, i * n + n), X = k(0), x = k(1), Y = k(2), y = k(3), h = k(4), r = k(5), C = k(6), c = k(7); let o = 0;
  return P.porcje.map(([ci, cj, ile]) => { const o0 = o; o += ile; return { E0: P.E0 + ci * P.porcja, N1: P.N1 - cj * P.porcja, ile, daj: i => { const q = o0 + i, v = C[q] << 8 | c[q]; return { E: P.E0 + ci * P.porcja + (X[q] << 8 | x[q]) / 5, N: P.N1 - cj * P.porcja - (Y[q] << 8 | y[q]) / 5, h: h[q] / 5, r: r[q] / 20, c: [(v >> 11) * 8 + 4, (v >> 5 & 63) * 4 + 2, (v & 31) * 8 + 4] }; } }; });
}
export async function budynki(P) {
  const b = await rozpakuj("budynki.bin"), [n, m] = new Uint32Array(b, 0, 2); let o = 8; const w = (T, k) => { const a = new T(b.slice(o, o + k * T.BYTES_PER_ELEMENT)); o += k * T.BYTES_PER_ELEMENT; return a; };
  const X = w(Int32Array, n), Y = w(Int32Array, n), dx = w(Int16Array, m), dy = w(Int16Array, m), c = w(Uint16Array, n), nv = w(Uint8Array, n), ok = w(Uint8Array, n), ka = w(Uint8Array, n), W = [], N0 = P.N1 - P.bokZ; let q = 0;
  for (let i = 0; i < n; i++) { const e = P.E0 + X[i] / 10, nn = N0 + Y[i] / 10, p = [[e, nn]]; for (let k = 1; k < nv[i]; k++, q++) p.push([e + dx[q] / 10, nn + dy[q] / 10]); W.push({ p, ok: ok[i] / 4, ka: ka[i] / 4, c: [(c[i] >> 11) * 8 + 4, (c[i] >> 5 & 63) * 4 + 2, (c[i] & 31) * 8 + 4] }); }
  return W;
}
// powierzchnia zlewni [m²] w oczkach 2 m wokół singli (tools/woda.py)
let wd = null;
export const woda = () => wd ??= (async () => {
  const P = await przeglad(), [E0, N1, bx, bz, k] = P.woda, o = await fetch(adresLasu("woda.webp")); if (!o.ok) throw new Error("Nie wczytała się mapa spływu."); const b = await createImageBitmap(await o.blob(), { colorSpaceConversion: "none" }), w = bx / k, h = bz / k, c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0); const d = x.getImageData(0, 0, w, h).data, V = new Uint8Array(w * h); for (let q = 0; q < V.length; q++) V[q] = d[4 * q]; c.width = c.height = 1; b.close();
  return { V, w, h, pole: [E0, N1, bx, bz], m2: (E, N) => { const i = Math.floor((E - E0) / k), j = Math.floor((N1 - N) / k), v = i < 0 || j < 0 || i >= w || j >= h ? 0 : V[j * w + i]; return v ? 10 ** (v / 45 + 0.5) : 0; } };
})();
export const wLesie = async (E, N) => Object.hasOwn((await indeks()).kafle, klucz(E, N));

/* ---------- wycinek dla projektanta ---------- */
let cale = null;
// Prostokąt o środku w (E, N). Gdzie nie ma kafli 0,5 m, wchodzi rzeźba co 2 m, drzewa z mapy całości i gęstość 0.
// wysokości kafla z zapasem pz oczek dookoła, prosto z sąsiednich kafli; gdzie ich brak, pyta funkcję zapas(E, N)
export function kafelZZapasem(k, pz, zapas) {
  const w = OCZ + 2 * pz, B = new Float32Array(w * w), a0 = k.i * OCZ - pz, b0 = (k.j + 1) * OCZ - 1 + pz, S = {}; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) S[`${a}_${b}`] = kafle.get(`${k.i + a}_${k.j - b}`)?.H;
  for (let r = 0, q = 0; r < w; r++) { const y = r - pz, b = y < 0 ? -1 : y >= OCZ ? 1 : 0; for (let c = 0; c < w; c++, q++) { const x = c - pz, a = x < 0 ? -1 : x >= OCZ ? 1 : 0, T = S[`${a}_${b}`]; B[q] = T ? T[(y - b * OCZ) * OCZ + x - a * OCZ] : (r | c) & 3 ? NaN : zapas((a0 + c + 0.5) * KROK, (b0 - r + 0.5) * KROK); } }
  for (let r = 0, q = 0; r < w; r++) for (let c = 0; c < w; c++, q++) if (B[q] !== B[q]) { const v = B[(r & ~3) * w + (c & ~3)]; B[q] = v === v ? v : B[q - 1] === B[q - 1] ? B[q - 1] : B[q - w]; }
  return B;
}
const WK = 0.5;                                                          // projektant dostaje teren co 0,5 m
export async function wycinek(E, N, bokX = 160, bokZ = 160) {
  ustawTeren(terenZ(N));
  const E0 = Math.floor(E) + 0.25, N0 = Math.floor(N) + 0.25, nx = Math.round(bokX / WK) + 1, nz = Math.round(bokZ / WK) + 1, px = (nx - 1) * WK / 2, pz = (nz - 1) * WK / 2, L = [];
  for (let i = Math.floor((E0 - px - 1) / KAFEL); i <= Math.floor((E0 + px + 1) / KAFEL); i++) for (let j = Math.floor((N0 - pz - 1) / KAFEL); j <= Math.floor((N0 + pz + 1) / KAFEL); j++) L.push(`${i}_${j}`);
  const K = (await Promise.all(L.map(wczytajKafel))).filter(Boolean), P = await przeglad(), zE = [E0 - px, E0, E0 + px], zN = [N0 - pz, N0, N0 + pz];
  if (E0 - px < P.E0 || E0 + px > P.E0 + P.bokX || N0 + pz > P.N1 || N0 - pz < P.N1 - P.bokZ) throw new Error("To miejsce jest poza mapą lasu.");
  await Promise.all([...new Set(zE.flatMap(e => zN.map(n => `${Math.floor(e / RK)}_${Math.floor(n / RK)}`)))].map(wczytajRzezbe));
  const zgr = (e, n) => { const r = wysokoscRzezby(e, n); return r === r ? r : P.h(e, n); }, H = new Float32Array(nx * nz);
  for (let r = 0; r < nz; r++) for (let c = 0; c < nx; c++) { const e = E0 - px + c * WK, n = N0 + pz - r * WK, v = wysokosc(e, n); H[r * nx + c] = v === v ? v : zgr(e, n); }
  const npm = H[((nz - 1) / 2 | 0) * nx + ((nx - 1) / 2 | 0)]; for (let q = 0; q < H.length; q++) H[q] -= npm;
  let D2 = K.flatMap(k => k.drz);
  if (K.length < L.length) { const I = await indeks(), brak = new Set(L.filter(k => !Object.hasOwn(I.kafle, k))); for (const c of await (cale ??= drzewaCale(P))) if (c.E0 < E0 + px && c.E0 + P.porcja > E0 - px && c.N1 > N0 - pz && c.N1 - P.porcja < N0 + pz) for (let i = 0; i < c.ile; i++) { const d = c.daj(i); if (brak.has(klucz(d.E, d.N))) D2.push(d); } }
  const drzewa = D2.map(d => ({ x: d.E - E0, z: N0 - d.N, h: d.h, r: d.r, c: d.c })).filter(d => Math.abs(d.x) < px && Math.abs(d.z) < pz);
  return { nx, nz, krok: WK, E0, N0, npm, H, drzewa, dokladny: K.length === L.length, lata: [...new Set(K.map(k => k.rok))].sort(), gest: (x, z) => gestosc(E0 + x, N0 - z) };
}
