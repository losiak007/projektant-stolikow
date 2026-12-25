// Teren: płaski, ze stałym spadkiem albo prawdziwy z LIDAR-u GUGiK (Geoportal).
// Układ lokalny: x = wschód, z = południe (jak w three.js), środek działki w (0,0),
// wysokości względem punktu środkowego. Układ państwowy: PUWG 1992 (EPSG:2180).
const URL_NMT = "https://services.gugik.gov.pl/nmt/";
const URL_ORTO = "https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution";
const NA_ZAPYTANIE = 280;      // punktów w jednym adresie (serwer przyjął 300)

// WGS84 → PUWG 1992 (odwzorowanie Gaussa-Krügera, szereg Krügera). N = północ, E = wschód.
export function doPuwg(lat, lon) {
  const r = Math.PI / 180, a = 6378137, f = 1 / 298.257222101, k = 0.9993;
  const n = f / (2 - f), A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  const p = lat * r, l = (lon - 19) * r, e = 2 * Math.sqrt(n) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p)));
  const xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let X = xi, E = eta;
  al.forEach((c, i) => {
    const j = 2 * (i + 1);
    X += c * Math.sin(j * xi) * Math.cosh(j * eta);
    E += c * Math.cos(j * xi) * Math.sinh(j * eta);
  });
  return { N: k * A * X - 5300000, E: k * A * E + 500000 };
}

// PUWG 1992 → WGS84: Newton na powyższym wzorze, dokładność poniżej milimetra
export function zPuwg(E, N) {
  let lat = (N + 5300000) / 111200 + 0.02, lon = 19 + (E - 500000) / (111300 * Math.cos(lat * Math.PI / 180));
  for (let i = 0; i < 8; i++) { const p = doPuwg(lat, lon), a = doPuwg(lat + 1e-5, lon), b = doPuwg(lat, lon + 1e-5), nl = (a.N - p.N) / 1e-5, el = (a.E - p.E) / 1e-5, no = (b.N - p.N) / 1e-5, eo = (b.E - p.E) / 1e-5, W = nl * eo - no * el, dN = N - p.N, dE = E - p.E; lat += (dN * eo - dE * no) / W; lon += (dE * nl - dN * el) / W; if (Math.abs(dN) + Math.abs(dE) < 1e-5) break; }
  return { lat, lon };
}

// "50,1234 19,5678", "50.1234, 19.5678" albo link z Google Maps (@lat,lon)
export function czytajWspolrzedne(tekst) {
  const t = String(tekst).trim();
  const m = t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)
    || t.match(/(-?\d+\.\d+)[\s,;]+(-?\d+\.\d+)/)
    || t.match(/(-?\d+,\d+)[\s;]+(-?\d+,\d+)/);
  if (!m) return null;
  const lat = +m[1].replace(",", "."), lon = +m[2].replace(",", ".");
  if (!(lat > 48.9 && lat < 54.95 && lon > 14 && lon < 24.2)) return { lat, lon, pozaPolska: true };
  return { lat, lon };
}

export function terenPlaski(spadekProc = 0, kierunekDeg = 0) {
  // spadekProc > 0: teren opada w kierunku kierunekDeg (0 = wzdłuż +x)
  const s = spadekProc / 100, k = kierunekDeg * Math.PI / 180;
  const cx = Math.cos(k), cz = Math.sin(k);
  return { typ: "plaski", spadek: spadekProc, h: (x, z) => -s * (x * cx + z * cz) };
}

// Siatka wysokości z odczytem dwuliniowym
export function terenZSiatki(d) {
  const { krok, H } = d, nx = d.nx ?? d.n, nz = d.nz ?? d.n, px = (nx - 1) * krok / 2, pz = (nz - 1) * krok / 2;
  const h = (x, z) => {
    const u = Math.min(Math.max((x + px) / krok, 0), nx - 1.0001);
    const v = Math.min(Math.max((z + pz) / krok, 0), nz - 1.0001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, q = j * nx + i;
    return (H[q] * (1 - fu) + H[q + 1] * fu) * (1 - fv) + (H[q + nx] * (1 - fu) + H[q + nx + 1] * fu) * fv;
  };
  return { typ: "lidar", ...d, bokX: px * 2, bokZ: pz * 2, h };
}

// GUGiK podaje wysokość z dokładnością zapisu 0,1 m — bez wygładzenia łagodna łąka
// wychodzi w schodki. Dwa przejścia filtra 1-2-1 zdejmują schodek, a formy > 4 m zostają.
export function wygladz(H, n, razy = 2) {
  let A = Float64Array.from(H);
  for (let r = 0; r < razy; r++) {
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      const B = Float64Array.from(A);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - di) + Math.max(0, j - dj) * n;
        const b = Math.min(n - 1, i + di) + Math.min(n - 1, j + dj) * n;
        B[j * n + i] = (A[a] + 2 * A[j * n + i] + A[b]) / 4;
      }
      A = B;
    }
  }
  return A;
}

// Luki w danych. Poza Polską serwer zwraca 0,0, ale 0,0 bywa też prawdziwe (Międzyodrze), więc
// plama zer to brak danych tylko wtedy, gdy dookoła niej teren nigdzie nie schodzi w pobliże zera.
// Dziury do 2 oczek od brzegu łatamy z sąsiadów, większych nie zgadujemy (zwraca false).
export function uzupelnij(H, n) {
  const sas = q => { const i = q % n, o = []; if (i) o.push(q - 1); if (i < n - 1) o.push(q + 1); if (q >= n) o.push(q - n); if (q < n * (n - 1)) o.push(q + n); return o; };
  if (H.every(v => v === 0 || Number.isNaN(v))) return false;
  const byl = new Uint8Array(H.length);
  for (let s = 0; s < H.length; s++) {
    if (H[s] !== 0 || byl[s]) continue;
    const pl = [s]; let brzeg = Infinity; byl[s] = 1;
    for (let k = 0; k < pl.length; k++) for (const q of sas(pl[k])) {
      if (H[q] === 0) { if (!byl[q]) { byl[q] = 1; pl.push(q); } } else if (!Number.isNaN(H[q])) brzeg = Math.min(brzeg, Math.abs(H[q]));
    }
    if (brzeg > 0.5) for (const q of pl) H[q] = NaN;
  }
  for (let raz = 0; raz < 2; raz++) {
    const nowe = [];
    H.forEach((v, q) => { if (!Number.isNaN(v)) return; const w = sas(q).map(k => H[k]).filter(Number.isFinite); if (w.length) nowe.push([q, w.reduce((a, b) => a + b) / w.length]); });
    for (const [q, v] of nowe) H[q] = v;
  }
  return !H.some(Number.isNaN);
}

export async function pobierzTeren(lat, lon, bok = 120, krok = 2, postep = () => {}) {
  const s = doPuwg(lat, lon), n = Math.round(bok / krok) + 1, pol = (n - 1) * krok / 2;
  const N0 = Math.round(s.N), E0 = Math.round(s.E);
  const pkt = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pkt.push([N0 + pol - j * krok, E0 - pol + i * krok]);
  const H = new Float64Array(pkt.length).fill(NaN);
  const paczki = [];
  for (let i = 0; i < pkt.length; i += NA_ZAPYTANIE) paczki.push(i);
  let gotowe = 0;
  const robota = async () => {
    while (paczki.length) {
      const od = paczki.shift(), cz = pkt.slice(od, od + NA_ZAPYTANIE);
      const url = `${URL_NMT}?request=GetHByPointList&list=${cz.map(p => `${p[0]}%20${p[1]}`).join(",")}`;
      let txt = null;
      for (let proba = 0; proba < 3 && txt == null; proba++) {
        try {
          const o = await fetch(url);
          if (o.ok) txt = await o.text();
        } catch { /* ponów */ }
        if (txt == null) await new Promise(r => setTimeout(r, 600 * (proba + 1)));
      }
      if (txt == null) throw new Error("Geoportal nie odpowiada. Spróbuj za chwilę.");
      // odpowiedź niesie własne współrzędne — dopasowujemy po nich, nie po kolejności
      for (const w of txt.split(",")) {
        const [a, b, c] = w.trim().split(/\s+/).map(Number);
        const j = Math.round((N0 + pol - a) / krok), i = Math.round((b - E0 + pol) / krok);
        if (i >= 0 && j >= 0 && i < n && j < n && Number.isFinite(c)) H[j * n + i] = c;
      }
      gotowe += cz.length;
      postep(gotowe / pkt.length);
    }
  };
  await Promise.all([robota(), robota(), robota()]);
  if (!uzupelnij(H, n)) throw new Error("Dla tego miejsca Geoportal nie ma pełnych danych wysokości.");
  const G = wygladz(H, n), h0 = G[((n - 1) / 2 | 0) * n + ((n - 1) / 2 | 0)];
  return terenZSiatki({
    n, krok, lat, lon, N0, E0, npm: h0,
    H: Array.from(G, v => Math.round((v - h0) * 1000) / 1000),
  });
}

export function adresOrto(t, px = 2048) {
  const p = t.bokX / 2, q = t.bokZ / 2, py = Math.round(px * q / p);
  return `${URL_ORTO}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=Raster&STYLES=&CRS=EPSG:2180`
    + `&BBOX=${t.N0 - q},${t.E0 - p},${t.N0 + q},${t.E0 + p}&WIDTH=${px}&HEIGHT=${py}&FORMAT=image/jpeg`;
}

// kierunek (rad, w układzie x/z) najszybszego spadku w okolicy punktu
export function kierunekSpadku(t, x = 0, z = 0, r = 15) {
  const gx = (t.h(x + r, z) - t.h(x - r, z)) / (2 * r), gz = (t.h(x, z + r) - t.h(x, z - r)) / (2 * r);
  return { kat: Math.atan2(-gz, -gx), spadek: Math.hypot(gx, gz) };
}

// Szuka na działce położenia linii o zadanym kształcie (punkty planu względem startu, kurs 0):
// równy spadek ok. 5%, bez podjazdów, w całości na wczytanym terenie. Obrót skokiem 10°, start co 6 m (na dużym terenie rzadziej).
// Nie wie nic o drzewach, własności gruntu ani wodzie.
export function znajdzMiejsce(t, plan, cel = 0.05) {
  const p = t.bokX / 2 - 5, pz = t.bokZ / 2 - 5, n = plan.length, kr = Math.max(6, Math.max(p, pz) / 9); let naj = null;
  for (let kat = 0; kat < 360; kat += 10) {
    const c = Math.cos(kat * Math.PI / 180), s = Math.sin(kat * Math.PI / 180), P = plan.map(([x, z]) => [x * c - z * s, x * s + z * c]);
    const mn = [0, 1].map(k => Math.min(...P.map(q => q[k]))), mx = [0, 1].map(k => Math.max(...P.map(q => q[k])));
    for (let x = -p - mn[0]; x <= p - mx[0]; x += kr) for (let z = -pz - mn[1]; z <= pz - mx[1]; z += kr) {
      let kara = 0, h0 = t.h(x + P[0][0], z + P[0][1]);
      for (let i = 1; i < n; i++) {
        const h = t.h(x + P[i][0], z + P[i][1]), d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) || 1, g = (h0 - h) / d; h0 = h;
        kara += (g - cel) ** 2 * (g < 0.01 ? 4 : 1);
        const q = 2, u = -(P[i][1] - P[i - 1][1]) / d, w = (P[i][0] - P[i - 1][0]) / d;      // trawers = dużo kopania
        kara += 0.15 * ((t.h(x + P[i][0] + u * q, z + P[i][1] + w * q) - t.h(x + P[i][0] - u * q, z + P[i][1] - w * q)) / (2 * q)) ** 2;
      }
      if (!naj || kara < naj.kara) naj = { kara, x, z, kat };
    }
  }
  return naj && { x: Math.round(naj.x * 10) / 10, z: Math.round(naj.z * 10) / 10, kat: naj.kat };
}
