// Rzeźba terenu i drzewa z surowej chmury LIDAR: kafle 64 × 64 m w dane/las/, zrobione przez tools/lidar.py.
// Współrzędne państwowe PUWG 1992: E = wschód, N = północ. Wysokości bezwzględne [m].
const KAT = new URL("dane/las/", import.meta.url), KAFEL = 64, OCZ = 128, KROK = 0.5;
export { KAFEL };
let idx = null;
export async function rozpakuj(plik) {
  const o = await fetch(new URL(plik, KAT)); if (!o.ok) throw new Error(`Nie wczytał się plik ${plik}.`);
  return new Response(o.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
export const json = async plik => { const o = await fetch(new URL(plik, KAT)); if (!o.ok) throw new Error(`Nie wczytał się plik ${plik}.`); return o.json(); };
export const adresLasu = plik => new URL(plik, KAT).href;
export async function indeks() { return idx ??= await json("index.json").catch(() => ({ kafle: {} })); }
export function czytajKafel(buf, i, j) {
  const d = new DataView(buf); if (d.getUint8(0) !== 76 || d.getUint8(1) !== 83) throw new Error("Plik terenu jest uszkodzony.");
  const rok = 2000 + d.getUint8(3), baza = d.getInt32(4, true), n = d.getUint16(8, true), R = new Int16Array(buf, 12, OCZ * OCZ), H = new Float32Array(OCZ * OCZ);
  let w = 0; for (let r = 0; r < OCZ; r++) { w += R[r * OCZ]; let v = w; H[r * OCZ] = (baza + v) / 100; for (let c = 1; c < OCZ; c++) { v += R[r * OCZ + c]; H[r * OCZ + c] = (baza + v) / 100; } }
  const p0 = 12 + 2 * OCZ * OCZ, gest = new Uint8Array(buf, p0, 256), drz = [], E0 = i * KAFEL, N1 = (j + 1) * KAFEL;
  for (let k = 0, p = p0 + 256; k < n; k++, p += 9) drz.push({ E: E0 + d.getUint16(p, true) / 100, N: N1 - d.getUint16(p + 2, true) / 100, h: d.getUint8(p + 4) / 5, r: d.getUint8(p + 5) / 20, c: [d.getUint8(p + 6), d.getUint8(p + 7), d.getUint8(p + 8)] });
  return { i, j, rok, H, gest, drz };
}
const kafle = new Map(), wToku = new Map();
export const klucz = (E, N) => `${Math.floor(E / KAFEL)}_${Math.floor(N / KAFEL)}`;
export const kafelZ = k => kafle.get(k);
export async function wczytajKafel(k) {
  if (kafle.has(k)) return kafle.get(k); if (wToku.has(k)) return wToku.get(k);
  const o = (async () => { const I = await indeks(); if (!Object.hasOwn(I.kafle, k)) return null; const [i, j] = k.split("_").map(Number), q = czytajKafel(await rozpakuj(`${k}.bin`), i, j); kafle.set(k, q); return q; })();
  wToku.set(k, o); try { return await o; } finally { wToku.delete(k); }
}
// wysokość w dowolnym punkcie z wczytanych kafli (dwuliniowo, też na szwach); NaN = nie ma danych
const oczko = (a, b) => { const i = Math.floor(a / OCZ), j = Math.floor(b / OCZ), k = kafle.get(`${i}_${j}`); return k ? k.H[(OCZ - 1 - (b - j * OCZ)) * OCZ + a - i * OCZ] : NaN; };
export function wysokosc(E, N) {
  const u = E / KROK - 0.5, v = N / KROK - 0.5, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b;
  return (oczko(a, b) * (1 - f) + oczko(a + 1, b) * f) * (1 - g) + (oczko(a, b + 1) * (1 - f) + oczko(a + 1, b + 1) * f) * g;
}
// ile razy laser dotknął ziemi na m² (oczka 4 m); 0 = brak danych
export function gestosc(E, N) { const k = kafle.get(klucz(E, N)); return k ? k.gest[(15 - Math.floor((N - k.j * KAFEL) / 4)) * 16 + Math.floor((E - k.i * KAFEL) / 4)] / 10 : 0; }

/* ---------- rzeźba całego obszaru: kafle 512 m, wysokość co 2 m ---------- */
const RZ = new Map(), rzTok = new Map(), RK = 512, RS = 2, RN = RK / RS + 3; let rzL = null;
export const rzezbaZ = k => RZ.get(k);
export async function wczytajRzezbe(k) {
  if (RZ.has(k)) return RZ.get(k); rzL ??= new Set((await przeglad()).rzezba.lista); if (!rzL.has(k)) return null; if (rzTok.has(k)) return rzTok.get(k);
  const o = rozpakuj(`r/${k}.bin`).then(b => { const B = new Uint8Array(b), n = RN * RN, H = new Float32Array(n), g = new Int32Array(RN); for (let r = 0, q = 0; r < RN; r++) { let w = 0; for (let c = 0; c < RN; c++, q++) { w += (B[q] | B[q + n] << 8) << 16 >> 16; g[c] += w; H[q] = g[c] / 50; } } RZ.set(k, H); return H; });
  rzTok.set(k, o); try { return await o; } finally { rzTok.delete(k); }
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
export const wLesie = async (E, N) => Object.hasOwn((await indeks()).kafle, klucz(E, N));

/* ---------- wycinek dla projektanta ---------- */
let cale = null;
// Prostokąt o środku w (E, N). Gdzie nie ma kafli 0,5 m, wchodzi rzeźba co 2 m, drzewa z mapy całości i gęstość 0.
export async function wycinek(E, N, bokX = 160, bokZ = 160) {
  const E0 = Math.floor(E) + 0.25, N0 = Math.floor(N) + 0.25, nx = Math.round(bokX / KROK) + 1, nz = Math.round(bokZ / KROK) + 1, px = (nx - 1) * KROK / 2, pz = (nz - 1) * KROK / 2, L = [];
  for (let i = Math.floor((E0 - px - 1) / KAFEL); i <= Math.floor((E0 + px + 1) / KAFEL); i++) for (let j = Math.floor((N0 - pz - 1) / KAFEL); j <= Math.floor((N0 + pz + 1) / KAFEL); j++) L.push(`${i}_${j}`);
  const K = (await Promise.all(L.map(wczytajKafel))).filter(Boolean), P = await przeglad(), zE = [E0 - px, E0, E0 + px], zN = [N0 - pz, N0, N0 + pz];
  if (E0 - px < P.E0 || E0 + px > P.E0 + P.bokX || N0 + pz > P.N1 || N0 - pz < P.N1 - P.bokZ) throw new Error("To miejsce jest poza mapą lasu.");
  await Promise.all([...new Set(zE.flatMap(e => zN.map(n => `${Math.floor(e / RK)}_${Math.floor(n / RK)}`)))].map(wczytajRzezbe));
  const zgr = (e, n) => { const r = wysokoscRzezby(e, n); return r === r ? r : P.h(e, n); }, H = new Float32Array(nx * nz), a0 = Math.round((E0 - px) / KROK - 0.5), b0 = Math.round((N0 + pz) / KROK - 0.5);
  for (let r = 0; r < nz; r++) for (let c = 0; c < nx; c++) { const v = oczko(a0 + c, b0 - r); H[r * nx + c] = v === v ? v : zgr(E0 - px + c * KROK, N0 + pz - r * KROK); }
  const npm = H[((nz - 1) / 2 | 0) * nx + ((nx - 1) / 2 | 0)]; for (let q = 0; q < H.length; q++) H[q] -= npm;
  let D2 = K.flatMap(k => k.drz);
  if (K.length < L.length) { const I = await indeks(), brak = new Set(L.filter(k => !Object.hasOwn(I.kafle, k))); for (const c of await (cale ??= drzewaCale(P))) if (c.E0 < E0 + px && c.E0 + P.porcja > E0 - px && c.N1 > N0 - pz && c.N1 - P.porcja < N0 + pz) for (let i = 0; i < c.ile; i++) { const d = c.daj(i); if (brak.has(klucz(d.E, d.N))) D2.push(d); } }
  const drzewa = D2.map(d => ({ x: d.E - E0, z: N0 - d.N, h: d.h, r: d.r, c: d.c })).filter(d => Math.abs(d.x) < px && Math.abs(d.z) < pz);
  return { nx, nz, krok: KROK, E0, N0, npm, H, drzewa, dokladny: K.length === L.length, lata: [...new Set(K.map(k => k.rok))].sort(), gest: (x, z) => gestosc(E0 + x, N0 - z) };
}
