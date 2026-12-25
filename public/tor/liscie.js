// Zieleń, kora i ziemia z bliska: tekstury liczone w locie i bryły z kart. Bez plików z zewnątrz.
import * as T from "./vendor/three.js";
const losuj = z => () => { z |= 0; z = z + 0x6d2b79f5 | 0; let t = Math.imul(z ^ z >>> 15, 1 | z); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const plotno = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })]; };
// Przezroczyste piksele dostają kolor liścia, inaczej z daleka wychodzi czarna obwódka.
function tekst(c, x, tlo, powt = false) { const d = x.getImageData(0, 0, c.width, c.height), D = d.data; if (tlo) for (let i = 0; i < D.length; i += 4) if (D[i + 3] < 24) { D[i] = tlo[0]; D[i + 1] = tlo[1]; D[i + 2] = tlo[2]; } const t = dane(new Uint8Array(D.buffer.slice(0)), c.width, c.height, powt); t.colorSpace = T.SRGBColorSpace; c.width = c.height = 1; return t; }
function dane(B, w, h, powt) { const t = new T.DataTexture(B, w, h); t.generateMipmaps = true; t.magFilter = 1006; t.minFilter = 1008; t.anisotropy = 8; if (powt) t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; return t; }
const sz = v => `rgb(${v | 0},${v | 0},${v | 0})`, v3 = (x, y, z) => new T.Vector3(x, y, z), ogr01 = v => Math.min(1, Math.max(0, v));

/* ---------- atlas koron: sosna, świerk / buk i dąb, brzoza ---------- */
// Pole to jedna gałązka widziana z góry: oś, boczne pędy i liście ułożone tak, jak rosną.
function atlasKoron(S) {
  const B = S / 2, f = B / 512, [c, x] = plotno(S, S), R = losuj(7); x.lineCap = "round";
  const cela = (i, g) => { x.save(); x.beginPath(); x.rect((i % 2) * B, (i >> 1) * B, B, B); x.clip(); x.translate((i % 2) * B, (i >> 1) * B); x.scale(f, f); g(); x.restore(); };
  const kreska = (a, b, d, e, w, k) => { x.strokeStyle = k; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo((a + d) / 2 + (R() - 0.5) * 12, (b + e) / 2 + (R() - 0.5) * 12, d, e); x.stroke(); };
  const igly = (px, py, r, n, od = 0, zak = Math.PI * 2) => { for (let i = 0; i < n; i++) { const a = od + (R() - 0.5) * zak, l = r * (0.6 + 0.4 * R()), k = 95 + 145 * (i / n) + 15 * R(); x.strokeStyle = sz(k); x.lineWidth = 1.7 + R() * 0.9; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a + 0.12) * l * 0.5, py + Math.sin(a + 0.12) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } };
  // sosna: pęczki długich igieł na końcach pędów
  cela(0, () => { for (let i = 0; i < 34; i++) { const a = i * 2.4, d = Math.sqrt((i + 0.5) / 34) * 196, px = 256 + Math.cos(a) * d, py = 256 + Math.sin(a) * d; kreska(256 + Math.cos(a) * d * 0.2, 256 + Math.sin(a) * d * 0.2, px, py, 4, "rgb(118,92,68)"); igly(px, py, 52, 78, a, 5); } });
  // świerk: płaska gałąź z krótkimi igłami
  cela(1, () => { kreska(6, 256, 490, 256, 7, "rgb(110,90,70)"); for (let u = 14; u < 486; u += 15) for (const s of [-1, 1]) { const l = (1 - u / 540) * 205 + 26, a = s * (0.95 - u / 1100), ex = u + Math.cos(a) * l, ey = 256 + Math.sin(a) * l; kreska(u, 256, ex, ey, 3, "rgb(112,92,72)"); for (let t = 0.05; t <= 1; t += 8 / l) igly(u + (ex - u) * t, 256 + (ey - 256) * t, 15, 8, a, 3.2); } });
  // liść z nerwem i połówkami o różnej jasności; zab: ząbkowany brzeg brzozy
  const listek = (px, py, l, w, a, k, zab) => { x.save(); x.translate(px, py); x.rotate(a); for (const s of [-1, 1]) { x.fillStyle = sz(k * (s > 0 ? 1.07 : 0.93)); x.beginPath(); x.moveTo(0, 0); if (zab) { x.lineTo(l * 0.18, s * w * 0.8); x.lineTo(l * 0.36, s * w); x.lineTo(l * 0.7, s * w * 0.45); x.lineTo(l, 0); } else x.bezierCurveTo(l * 0.18, s * w * 1.15, l * 0.72, s * w * 1.1, l, 0); x.fill(); } x.strokeStyle = sz(k * 0.74); x.lineWidth = 1.1; x.beginPath(); x.moveTo(0, 0); x.lineTo(l * 0.94, 0); x.stroke(); x.restore(); };
  const kisc = (galezi, l, w, zab, przerwa) => {
    for (let war = 0; war < 2; war++) for (let i = 0; i < galezi; i++) {
      const a = (i + war * 0.5 + R() * 0.5) / galezi * 6.283, dl = 236 * (0.72 + 0.28 * R()), wyg = (R() - 0.5) * 0.9, P = t => [256 + Math.cos(a + wyg * t) * dl * t, 256 + Math.sin(a + wyg * t) * dl * t], K = 108 + war * 62;
      x.strokeStyle = "rgb(104,86,66)"; x.lineWidth = 3.4; x.beginPath(); for (let t = 0; t <= 1; t += 0.1) x.lineTo(...P(t)); x.stroke();
      for (let t = 0.16, n = 0; t <= 1; t += przerwa / dl, n++) { const [px, py] = P(t), s = n % 2 ? 1 : -1, kat = a + wyg * t * 2 + s * (0.85 - 0.35 * t) + (R() - 0.5) * 0.5, sk = 0.75 + 0.4 * R(); if (t < 0.8 && n % 3 === 0) { const L2 = (1 - t) * 105 + 22, qx = px + Math.cos(kat) * L2, qy = py + Math.sin(kat) * L2; x.strokeStyle = "rgb(110,92,70)"; x.lineWidth = 1.8; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); for (let u = 0.25, m = 0; u <= 1; u += przerwa / L2, m++) listek(px + (qx - px) * u, py + (qy - py) * u, l * sk, w * sk, kat + (m % 2 ? 0.7 : -0.7) + (R() - 0.5) * 0.4, K + 60 * R(), zab); } listek(px, py, l * sk, w * sk, kat, K + 60 * R(), zab); }
    } };
  cela(2, () => kisc(8, 40, 13, false, 13)); cela(3, () => kisc(9, 27, 10, true, 11));
  return tekst(c, x, [150, 150, 150]);
}
/* ---------- atlas runa: liść paproci, trawa, borówka, sucha trawa ---------- */
function atlasRuna() {
  const [c, x] = plotno(1024, 512), R = losuj(21), Bw = 256; x.lineCap = "round"; const cela = (i, f) => { x.save(); x.beginPath(); x.rect(i * Bw, 0, Bw, 512); x.clip(); x.translate(i * Bw, 0); f(); x.restore(); };
  // wiersz 0 danych to dół tekstury, więc rysujemy z korzeniem u góry płótna
  cela(0, () => { x.fillStyle = "rgb(104,112,52)"; x.fillRect(125.5, 0, 5, 500); for (let y = 58; y < 502; y += 11.5) { const t = (y - 58) / 444, l = 112 * Math.min(1, 0.45 + t * 3.2) * (1 - t) ** 0.72 + 5, k = 0.85 + 0.3 * R(); for (const s of [-1, 1]) { const w = 6.2, kat = 0.2 + 0.32 * t; for (let u = 0.02; u < 1; u += 7 / l) { const px = 128 + s * Math.cos(kat) * l * u, py = y + Math.sin(kat) * l * u, d = w * (1 - u * 0.72) + 1.2; x.fillStyle = `rgb(${(92 + 26 * R()) * k | 0},${(128 + 34 * R()) * k | 0},${(52 + 16 * R()) * k | 0})`; for (const q of [-1, 1]) { x.beginPath(); x.ellipse(px + s * 1.6, py + q * d * 0.55, 3.7, d * 0.78, s * 0.25, 0, 6.3); x.fill(); } } } } });
  const zdzbla = (n, r, g, b) => { for (let i = 0; i < n; i++) { const x0 = 128 + (R() - 0.5) * 74, pr = (R() - 0.5) * 215, w = 150 + R() * 345, k = 0.62 + 0.6 * i / n, gr = 1.6 + R() * 1.5; x.fillStyle = `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`; x.beginPath(); x.moveTo(x0 - gr, 0); x.quadraticCurveTo(x0 + pr * 0.12 - gr, w * 0.6, x0 + pr, w); x.quadraticCurveTo(x0 + pr * 0.12 + gr, w * 0.55, x0 + gr, 0); x.fill(); } };
  cela(1, () => zdzbla(120, 112, 136, 62)); cela(3, () => zdzbla(105, 172, 150, 98));
  cela(2, () => { for (let i = 0; i < 22; i++) { const x0 = 128 + (R() - 0.5) * 60, x1 = 128 + (R() - 0.5) * 215, y1 = 170 + R() * 270; x.strokeStyle = "rgb(92,82,48)"; x.lineWidth = 2.4; x.beginPath(); x.moveTo(x0, 0); x.quadraticCurveTo(x0, y1 * 0.6, x1, y1); x.stroke(); for (let t = 0.24; t <= 1; t += 0.05) { const px = x0 + (x1 - x0) * t * t, py = y1 * t, k = 0.7 + 0.5 * R(); for (const s of [-1, 1]) { x.fillStyle = `rgb(${92 * k | 0},${126 * k | 0},${56 * k | 0})`; x.beginPath(); x.ellipse(px + s * 8, py + (R() - 0.5) * 10, 9.5, 5, s * (0.5 + R() * 0.5), 0, 6.3); x.fill(); } } } });
  return tekst(c, x, [98, 116, 58]);
}
/* ---------- kora: wysokość → kolor i normalna ---------- */
// rodzaj 0 sosna (płytki), 1 buk (gładka, szara), 2 brzoza, 3 dąb i olsza (podłużne bruzdy)
function kora(rodzaj) {
  const w = 256, h = 1024, H = new Float32Array(w * h), K = new Float32Array(w * h), R = losuj(41 + rodzaj);
  const siatka = (nx, ny) => { const G = new Float32Array(nx * ny); for (let i = 0; i < G.length; i++) G[i] = R(); return (u, v) => { const a = u * nx, b = v * ny, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), q = (p, r) => G[((r % ny) + ny) % ny * nx + ((p % nx) + nx) % nx]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; }; };
  // komórki rozciągnięte w pionie: różnica dwóch najbliższych środków daje szczeliny między płytkami
  const plytki = (nx, ny) => { const X = Float32Array.from({ length: nx * ny }, R), Y = Float32Array.from({ length: nx * ny }, R), Z = Float32Array.from({ length: nx * ny }, R); return (u, v) => { const a = u * nx, b = v * ny, i = Math.floor(a), j = Math.floor(b); let m = 9, n = 9, z = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q) % ny + ny) % ny * nx + ((i + p) % nx + nx) % nx, d = Math.hypot(i + p + X[k] - a, j + q + Y[k] - b); if (d < m) { n = m; m = d; z = Z[k]; } else if (d < n) n = d; } return [n - m, z]; }; };
  const d1 = siatka(6, 14), d2 = siatka(24, 60), d3 = siatka(80, 200), pl = plytki(rodzaj === 3 ? 10 : 8, rodzaj === 3 ? 8 : 15);
  for (let y = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, q++) {
    const u = x / w, v = y / h, a = d1(u, v), b = d2(u, v), c = d3(u, v); let g = 0, k = 0;
    if (rodzaj === 0 || rodzaj === 3) { const [r, z] = pl(u + (b - 0.5) * 0.16 + (c - 0.5) * 0.03, v + (a - 0.5) * 0.05 + (b - 0.5) * 0.02), s = ogr01((r + (c - 0.5) * 0.12) / (rodzaj ? 0.5 : 0.36)); g = s * (0.6 + 0.3 * z) + b * 0.2 + c * 0.14; k = 0.33 + 0.33 * s + (z - 0.5) * 0.16 + (c - 0.5) * 0.3 + (b - 0.5) * 0.26 + (a - 0.5) * 0.14; }
    else if (rodzaj === 1) { g = a * 0.25 + b * 0.05 + c * 0.03; const pr = ogr01(1 - Math.abs(d2(u * 0.25, v * 1.7) - 0.5) * 24) * ogr01(a * 2 - 0.7); g -= pr * 0.05; k = 0.6 + (a - 0.5) * 0.34 + (b - 0.5) * 0.12 + (c - 0.5) * 0.1 - pr * 0.16; if (d2(u + 0.4, v * 0.6) > 0.7 && a > 0.5) k += 0.14; }
    else { const p = ogr01((d2(u * 0.34, v * 2.4) - 0.7) * 9), cz = ogr01((a - 0.72) * 9) * ogr01((b - 0.35) * 5); g = 0.5 - p * 0.12 - cz * 0.4 + c * 0.05; k = 0.88 + (b - 0.5) * 0.1 - p * 0.42 - cz * 0.72; }
    H[q] = g; K[q] = ogr01(k);
  }
  const C = new Uint8Array(w * h * 4), N = new Uint8Array(w * h * 4), sila = [3.4, 1.5, 1.6, 3.8][rodzaj]; for (let y = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, q++) { const l = H[y * w + (x + w - 1) % w], r = H[y * w + (x + 1) % w], d = H[(y + h - 1) % h * w + x], g = H[(y + 1) % h * w + x], a = (l - r) * sila, b = (d - g) * sila, n = 1 / Math.hypot(a, b, 1), v = Math.round(255 * K[q]); C.set([v, v, v, 255], 4 * q); N.set([127.5 + 127.5 * a * n, 127.5 + 127.5 * b * n, 127.5 + 127.5 * n, 255], 4 * q); }
  const t = dane(C, w, h, true), n = dane(N, w, h, true); t.colorSpace = T.SRGBColorSpace; t.repeat.set(2, 5); n.repeat.set(2, 5); return { map: t, normalMap: n };
}
/* ---------- ziemia: ściółka i ubita ścieżka, w kolorze; w kanale A wysokość do cieni ---------- */
function podloze(sciezka) {
  const N = 1024, [c, x] = plotno(N, N), R = losuj(sciezka ? 11 : 13); x.fillStyle = sciezka ? "rgb(122,98,74)" : "rgb(88,68,50)"; x.fillRect(0, 0, N, N);
  const wszedzie = (n, f) => { for (let i = 0; i < n; i++) { const px = R() * N, py = R() * N, g = losuj(i * 7919 + 5), z = [g(), g(), g(), g(), g()]; for (const a of [0, -N]) for (const b of [0, -N]) if (px + a > -70 && py + b > -70) { x.save(); x.translate(px + a, py + b); f(...z, i / n); x.restore(); } } };
  const lisc = (l, w, kol, cien) => { if (cien) { x.fillStyle = "rgba(24,16,10,.5)"; x.beginPath(); x.ellipse(l * 0.1, w * 0.55, l * 0.56, w * 0.75, 0, 0, 6.3); x.fill(); } x.fillStyle = kol; x.beginPath(); x.moveTo(-l / 2, 0); x.bezierCurveTo(-l * 0.25, -w, l * 0.25, -w, l / 2, 0); x.bezierCurveTo(l * 0.25, w, -l * 0.25, w, -l / 2, 0); x.fill(); x.strokeStyle = "rgba(40,24,12,.4)"; x.lineWidth = 1; x.beginPath(); x.moveTo(-l / 2, 0); x.lineTo(l / 2, 0); x.stroke(); };
  if (sciezka) {
    wszedzie(420, (a, b, k) => { x.rotate(k * 6); x.fillStyle = k < 0.5 ? "rgba(80,60,44,.16)" : "rgba(170,142,110,.14)"; x.beginPath(); x.ellipse(0, 0, 20 + a * 48, 12 + b * 26, 0, 0, 6.3); x.fill(); });
    wszedzie(9000, (a, b, k) => { const v = 0.6 + k * 0.85; x.fillStyle = `rgba(${128 * v | 0},${102 * v | 0},${78 * v | 0},.55)`; x.beginPath(); x.ellipse(0, 0, 0.8 + a * 2, 0.8 + b * 1.6, k, 0, 6.3); x.fill(); });
    wszedzie(170, (a, b, k) => { x.fillStyle = "rgba(38,26,18,.5)"; x.beginPath(); x.ellipse(1.5, 2.5, 3 + a * 7, 2.5 + b * 5, k * 3, 0, 6.3); x.fill(); const v = 0.8 + k * 0.4; x.fillStyle = `rgb(${142 * v | 0},${130 * v | 0},${116 * v | 0})`; x.beginPath(); x.ellipse(0, 0, 3 + a * 7, 2.5 + b * 5, k * 3, 0, 6.3); x.fill(); });
    wszedzie(150, (a, b, k) => { x.rotate(b * 6.3); lisc(15 + a * 13, 4 + a * 3, `rgb(${120 + 60 * k | 0},${84 + 42 * k | 0},${48 + 22 * k | 0})`, true); });
  } else {
    wszedzie(5200, (a, b, k, j, m, p) => { const v = (0.5 + 0.62 * p) * (0.75 + 0.5 * j), l = 17 + a * 15; x.rotate(b * 6.3); const q = m < 0.55 ? [146, 106, 70] : m < 0.85 ? [124, 94, 66] : [166, 136, 96]; lisc(l, l * 0.29, `rgb(${q[0] * v | 0},${q[1] * v | 0},${q[2] * v | 0})`, p > 0.4); });
    wszedzie(170, (a, b, k) => { x.rotate(b * 6.3); const l = 30 + a * 90; x.strokeStyle = "rgba(24,16,10,.5)"; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 2.5); x.quadraticCurveTo(l / 2, 8 * k + 2, l, 2); x.stroke(); x.strokeStyle = k < 0.5 ? "rgb(92,74,58)" : "rgb(138,120,98)"; x.lineWidth = 2.6; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l / 2, 8 * k, l, 0); x.stroke(); });
  }
  const D = x.getImageData(0, 0, N, N).data, B = new Uint8Array(D.length); for (let i = 0; i < D.length; i += 4) { B[i] = D[i]; B[i + 1] = D[i + 1]; B[i + 2] = D[i + 2]; B[i + 3] = D[i] * 0.35 + D[i + 1] * 0.5 + D[i + 2] * 0.15; } c.width = c.height = 1; const t = dane(B, N, N, true); t.colorSpace = T.SRGBColorSpace; return t;
}
// plamy słońca pod koronami: jasność 0..1, bez szwów
function plamySlonca() {
  const N = 256, [c, x] = plotno(N, N), R = losuj(77); x.fillStyle = "#1c1c1c"; x.fillRect(0, 0, N, N); x.globalCompositeOperation = "lighter";
  for (let i = 0; i < 150; i++) { const px = R() * N, py = R() * N, r = 5 + R() ** 2 * 26, k = 0.16 + 0.42 * R(); for (const a of [-N, 0, N]) for (const b of [-N, 0, N]) { const g = x.createRadialGradient(px + a, py + b, 0, px + a, py + b, r); g.addColorStop(0, `rgba(255,255,255,${k})`); g.addColorStop(0.55, `rgba(255,255,255,${k * 0.7})`); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.beginPath(); x.arc(px + a, py + b, r, 0, 6.3); x.fill(); } }
  const t = tekst(c, x, null, true); t.colorSpace = T.NoColorSpace; return t;
}

/* ---------- bryły z kart ---------- */
class Karty {
  constructor() { this.P = []; this.N = []; this.C = []; this.U = []; }
  // środek c, osie u i v (połówki boków), normalna n, jasność j, pole tekstury [u0, v0, u1, v1]
  dod(c, u, v, n, j, [a, b, d, e]) { for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { this.P.push(c.x + u.x * p + v.x * q, c.y + u.y * p + v.y * q, c.z + u.z * p + v.z * q); this.N.push(n.x, n.y, n.z); this.C.push(j, j, j); this.U.push(p < 0 ? a : d, q < 0 ? b : e); } return this; }
  // wygięty liść: oś z punktów, szerokość w poprzek b
  pas(O, b, n, jas, [a, v0, d, v1]) { for (let i = 1; i < O.length; i++) { const A = O[i - 1], B = O[i], t0 = v0 + (v1 - v0) * (i - 1) / (O.length - 1), t1 = v0 + (v1 - v0) * i / (O.length - 1); for (const [p, s, u, t] of [[A, -1, a, t0], [A, 1, d, t0], [B, 1, d, t1], [A, -1, a, t0], [B, 1, d, t1], [B, -1, a, t1]]) { this.P.push(p.x + b.x * s, p.y + b.y * s, p.z + b.z * s); this.N.push(n.x, n.y, n.z); const j = jas * (0.55 + 0.45 * (t - v0) / (v1 - v0)); this.C.push(j, j, j); this.U.push(u, t); } } return this; }
  geo() { const g = new T.BufferGeometry(); for (const [k, a, n] of [["position", this.P, 3], ["normal", this.N, 3], ["color", this.C, 3], ["uv", this.U, 2]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); return g; }
}
const POLA = [[0.002, 0.002, 0.498, 0.498], [0.502, 0.002, 0.998, 0.498], [0.002, 0.502, 0.498, 0.998], [0.502, 0.502, 0.998, 0.998]];
// Korona jednostkowa (promień 1, wysokość 1); as = promień / wysokość, żeby karty po rozciągnięciu były kwadratowe.
// Gałązki leżą warstwami jak u buka, a te w środku są ciemne, więc korona ma głębię bez pełnej bryły w środku.
function korona(pole, n, bok, as, klaki, ziarno, plasko = 0.55) {
  const K = new Karty(), R = losuj(ziarno);
  for (let i = 0; i < n; i++) {
    const [x, y, z, r, h] = klaki[i % klaki.length], a = i * 2.39996 + R(), sy = 1 - 2 * ((i / klaki.length | 0) + 0.5) / Math.ceil(n / klaki.length), sr = Math.sqrt(1 - sy * sy), k = v3(Math.cos(a) * sr, sy, Math.sin(a) * sr), d = i % 4 === 3 ? 0.3 + 0.3 * R() : 0.7 + 0.28 * R(), c = v3(x + k.x * r * d, y + k.y * h * d, z + k.z * r * d);
    const o = k.clone().add(v3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.2)).lerp(v3(0, 1, 0), R() * plasko).normalize(), u = v3(R() - 0.5, R() - 0.5, R() - 0.5).cross(o).normalize(), v = o.clone().cross(u), b = bok * (0.75 + 0.5 * R()); u.multiplyScalar(b); v.multiplyScalar(b); u.y *= as; v.y *= as;
    const gleb = ogr01((d - 0.3) / 0.6), dol = ogr01((c.y - 0.05) * 1.2); K.dod(c, u, v, v3(k.x, k.y * 0.8 + 0.35, k.z).normalize(), (0.34 + 0.42 * gleb) * (0.72 + 0.62 * dol) * (0.82 + 0.36 * R()), POLA[pole]);
  } return K.geo();
}
function swierk(pietra, ram) {
  const K = new Karty(), R = losuj(17), as = 0.17;
  for (let p = 0; p < pietra; p++) { const t = p / (pietra - 1), r = (1 - t) ** 0.85 * 0.97 + 0.09, y = 0.05 + t * 0.9; for (let i = 0; i < ram; i++) { const a = (i + (p % 2) / 2 + R() * 0.35) / ram * Math.PI * 2, rr = r * (0.85 + 0.25 * R()), ob = (R() - 0.5) * 1.1, os = v3(Math.cos(a), 0, Math.sin(a)), bok = v3(-Math.sin(a), 0, Math.cos(a)), u = os.clone().multiplyScalar(rr / 2).setY(-rr * 0.24 * as * 1.6), v = bok.multiplyScalar(rr * 0.42 * Math.cos(ob)).setY(rr * 0.42 * Math.sin(ob) * as); K.dod(v3(os.x * rr / 2, y - rr * 0.05, os.z * rr / 2), u, v, v3(os.x * 0.75, 0.66, os.z * 0.75).normalize(), 0.5 + 0.4 * t + 0.14 * R(), POLA[1]); } }
  return K.geo();
}
const poleR = p => [p / 4 + 0.004, 0.004, (p + 1) / 4 - 0.004, 0.99];
function kepka(pole, szer, n, ziarno) { const K = new Karty(), R = losuj(ziarno); for (let i = 0; i < n; i++) { const a = i / n * Math.PI + R() * 0.5, p = 0.2 * (R() - 0.5), s = szer * (0.85 + 0.3 * R()) / 2, poch = (R() - 0.5) * 0.5, o = v3(p * szer, 0, p * szer), w = v3(-Math.sin(a) * poch, 1, Math.cos(a) * poch); K.pas([o, o.clone().addScaledVector(w, 0.55), o.clone().addScaledVector(w, 0.95).add(v3(w.x * 0.3, 0, w.z * 0.3))], v3(Math.cos(a) * s, 0, Math.sin(a) * s), v3(0, 1, 0), 0.9 + 0.25 * R(), poleR(pole)); } return K.geo(); }
// paproć: wachlarz łukowatych liści z jednego korzenia
function paproc(n, ziarno) { const K = new Karty(), R = losuj(ziarno); for (let i = 0; i < n; i++) { const a = (i + R() * 0.6) / n * 6.283, l = 0.8 + 0.4 * R(), wzn = 0.95 + 0.35 * R(), O = [0, 0.3, 0.6, 0.85, 1].map(t => v3(Math.cos(a) * l * t * (0.35 + 0.6 * t), l * wzn * (t * 1.25 - 0.72 * t * t * t), Math.sin(a) * l * t * (0.35 + 0.6 * t))), b = 0.19 * l; K.pas(O, v3(-Math.sin(a) * b, 0, Math.cos(a) * b), v3(Math.cos(a) * 0.25, 0.95, Math.sin(a) * 0.25), 0.85 + 0.35 * R(), poleR(0)); } return K.geo(); }
// Pień jednostkowy (promień 1, wysokość 1): rozszerzona szyja korzeniowa, lekkie wygięcie, stopa schowana w ziemi. gal: konary w koronie.
function pien(bok, pieter, gal, ziarno) {
  const P = [], U = [], I = [], C = [], R = losuj(ziarno), H = 60, fx = t => 0.9 * Math.sin(t * 5 + ziarno) * t * (1 - t * 0.4), fz = t => 0.8 * Math.sin(t * 4 + ziarno * 2) * t * (1 - t * 0.4);   // H: typowa wysokość w promieniach pnia
  const T0 = [-0.035, 0, 0.008, 0.022, 0.05]; for (let i = 1; i <= pieter; i++) T0.push(0.05 + 0.95 * i / pieter);
  T0.forEach((t, j) => { const r0 = 1 - 0.62 * Math.max(0, t) ** 0.9, st = Math.exp(-Math.max(0, t) * H / 1.7); for (let i = 0; i <= bok; i++) { const a = i / bok * Math.PI * 2, r = r0 * (1 + st * (0.42 + 0.3 * Math.cos(a * 5 + ziarno)) + 0.035 * Math.sin(a * 3 + t * 9)); P.push(Math.cos(a) * r + fx(Math.max(0, t)), t, Math.sin(a) * r + fz(Math.max(0, t))); U.push(i / bok, t); const k = 1 - 0.45 * st; C.push(k, k, k); if (j && i) { const q = j * (bok + 1) + i, p = q - bok - 1; I.push(p - 1, q - 1, p, p, q - 1, q); } } });
  for (let g = 0; g < gal; g++) { const t = 0.62 + 0.34 * g / gal, a = g * 2.4 + R(), l = 7 + 6 * R() * (1.3 - t), gr = 0.3 * (1.35 - t), w = P.length / 3, k0 = [fx(t), t, fz(t)]; for (let j = 0; j <= 2; j++) { const s = j / 2, rr = gr * (1 - 0.75 * s), cx = k0[0] + Math.cos(a) * l * s, cz = k0[2] + Math.sin(a) * l * s, cy = t + (l * s * 0.45 + 1.2 * s * s) / H; for (let i = 0; i <= 5; i++) { const b = i / 5 * Math.PI * 2; P.push(cx - Math.sin(a) * Math.cos(b) * rr, cy + Math.sin(b) * rr / H, cz + Math.cos(a) * Math.cos(b) * rr); U.push(i / 10, t + s * 0.12); C.push(0.8, 0.8, 0.8); if (j && i) { const q = w + j * 6 + i, p = q - 6; I.push(p - 1, p, q - 1, p, q, q - 1); } } } }
  const g = new T.BufferGeometry(); for (const [k, a, n] of [["position", P, 3], ["uv", U, 2], ["color", C, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); g.setIndex(I);
  // normalne liczymy w prawdziwych proporcjach (promień 0,3 m, wysokość 18 m), a potem przeliczamy na bryłę jednostkową
  const q = g.clone().scale(1, H, 1); q.computeVertexNormals(); const N = q.attributes.normal; for (let i = 0; i < N.count; i++) { const a = v3(N.getX(i), N.getY(i) * H, N.getZ(i)).normalize(); N.setXYZ(i, a.x, a.y, a.z); } for (let j = 0; j < T0.length; j++) { const a = j * (bok + 1), b = a + bok, m = v3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z); } g.setAttribute("normal", N); return g;
}

export function zielen(slaby) {
  const w = slaby ? 0.6 : 1, n = v => Math.round(v * w), bk = slaby ? 1.18 : 1, SO = [[0.1, 0.7, 0, 0.62, 0.27], [0.48, 0.5, 0.25, 0.42, 0.2], [-0.48, 0.55, -0.2, 0.44, 0.2], [-0.1, 0.28, 0.46, 0.38, 0.16]], LI = [[0, 0.56, 0, 0.74, 0.42], [0.45, 0.4, 0.2, 0.5, 0.3], [-0.4, 0.42, -0.38, 0.5, 0.3], [-0.28, 0.3, 0.46, 0.48, 0.27]], BR = [[0, 0.62, 0, 0.56, 0.36], [0.34, 0.34, 0.2, 0.42, 0.27], [-0.34, 0.38, -0.2, 0.42, 0.27]];
  const zestaw = (q, b) => [korona(0, n(64 * q), 0.36 * b * bk, 0.37, SO, 31), swierk(q < 1 ? 7 : 12, q < 1 ? 5 : slaby ? 6 : 8), korona(2, n(120 * q), 0.34 * b * bk, 0.3, LI, 32, 0.8), korona(3, n(84 * q), 0.33 * b * bk, 0.3, BR, 33)];
  const P0 = [5, 0, 7, 5, 7].map((g, i) => pien(slaby ? 10 : 14, slaby ? 4 : 7, g, i + 1)); { const p = P0[0].attributes.position, c = P0[0].attributes.color; for (let i = 0; i < p.count; i++) { const f = ogr01((p.getY(i) - 0.3) / 0.35); c.setXYZ(i, c.getX(i) * (1 + 0.45 * f), c.getY(i) * (1 + 0.02 * f), c.getZ(i) * (1 - 0.3 * f)); } }   // sosna w górze jest rudopomarańczowa
  const blis = zestaw(1, 1), dal = zestaw(0.4, 1.5); blis.push(blis[2]); dal.push(dal[2]);
  return {
    kor: blis, korDal: dal, pien: P0, pienDal: pien(6, 2, 0, 3), mlody: pien(6, 3, 0, 4),
    krzak: korona(3, n(44), 0.36, 0.45, [[0, 0.5, 0, 0.62, 0.42], [0.38, 0.36, 0.2, 0.42, 0.3], [-0.36, 0.38, -0.25, 0.42, 0.3]], 34), mlode: korona(2, n(52), 0.4, 0.28, [[0, 0.6, 0, 0.6, 0.38], [0.2, 0.3, 0.12, 0.6, 0.26]], 35, 0.8),
    runo: [paproc(9, 41), kepka(1, 0.8, 4, 42), kepka(2, 1.1, 4, 43), kepka(3, 0.8, 4, 44)],
    tKorony: atlasKoron(2048), tRuno: atlasRuna(), kora: [kora(0), kora(0), kora(1), kora(2), kora(3)], tSciolka: podloze(false), tSciezka: podloze(true), tPlamy: plamySlonca(),
  };
}

/* ---------- światło pod koronami ---------- */
// Wspólne dla ziemi, pni, zieleni i roweru: plamy słońca padają wzdłuż promieni i lekko się ruszają. ile = 0 wyłącza.
export const uPl = { t: { value: null }, ile: { value: 0 }, czas: { value: 0 }, sl: { value: new T.Vector2(-0.59, -0.45) } };
export function podKoronami(m, moc = 1) {
  const st = m.onBeforeCompile, kl = m.customProgramCacheKey?.() ?? "";
  m.onBeforeCompile = (q, r) => { st?.call(m, q, r); Object.assign(q.uniforms, { uPt: uPl.t, uPi: uPl.ile, uPc: uPl.czas, uPs: uPl.sl });
    q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPl;").replace("#include <project_vertex>", "#include <project_vertex>\n{ vec4 w4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw4=instanceMatrix*w4;\n#endif\nvPl=(modelMatrix*w4).xyz; }");
    q.fragmentShader = q.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vPl;uniform sampler2D uPt;uniform float uPi,uPc;uniform vec2 uPs;").replace("#include <opaque_fragment>", `if(uPi>0.){ vec2 p=vPl.xz-vPl.y*uPs; float a=texture2D(uPt,p/9.+vec2(sin(uPc*.5)*.008,cos(uPc*.4)*.008)).r,b=texture2D(uPt,p.yx/23.+vec2(cos(uPc*.3)*.004,.3)).r; float g=smoothstep(.12,.75,a*.75+b*.55); outgoingLight*=mix(vec3(1.),mix(vec3(.60,.68,.70),vec3(1.62,1.50,1.24),g),uPi*${moc.toFixed(2)}); }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => `pl${moc}-${kl}`; return m;
}
// Karty świecą jak kula, nie jak kartka: normalna zostaje ta z bryły po obu stronach. Z daleka liście nie znikają, a pod słońce prześwitują.
export function lisciasty(m, bok = 1024) {
  const st = m.onBeforeCompile, kl = m.customProgramCacheKey?.() ?? ""; m.side = T.DoubleSide; m.alphaTest = 0.4; m.alphaToCoverage = true;
  m.onBeforeCompile = (q, r) => { st?.call(m, q, r); q.fragmentShader = q.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;").replace("#include <alphatest_fragment>", `{ vec2 dx=dFdx(vMapUv)*${bok}.,dy=dFdy(vMapUv)*${bok}.; diffuseColor.a*=1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.28; }\n#include <alphatest_fragment>`)
    .replace("#include <opaque_fragment>", "#if NUM_DIR_LIGHTS>0\n{ float t=max(dot(normalize(-vViewPosition),directionalLights[0].direction),0.); outgoingLight+=diffuseColor.rgb*vec3(1.,1.02,.42)*(.05+.7*t*t*t); }\n#endif\n#include <opaque_fragment>"); }; m.customProgramCacheKey = () => `lisc-${bok}-${kl}`; return m;
}

/* ---------- ziemia i ścieżka ---------- */
// Ścieżka to pole odległości od osi trasy (oczko 25 cm, do 4 m), a nie osobny pas: leży dokładnie na skanie i ma naturalny brzeg w liściach.
const PB = 640, PK = 0.25, PZAS = 4;
export class Pole {
  constructor() { this.D = new Uint8Array(PB * PB).fill(255); this.t = new T.DataTexture(this.D, PB, PB, 1028, T.UnsignedByteType); this.t.unpackAlignment = 1; this.t.magFilter = this.t.minFilter = 1006; this.t.needsUpdate = true; this.u = { t: { value: this.t }, o: { value: new T.Vector3(0, 0, 0) } }; this.sr = null; }
  // osie: listy punktów {x, z} co ok. 0,5 m
  licz(x, z, osie) {
    if (this.sr && Math.hypot(this.sr[0] - x, this.sr[1] - z) < 18 && this.sr[2] === osie) return; this.sr = [x, z, osie]; const x0 = Math.round((x - PB * PK / 2) / PK) * PK, z0 = Math.round((z - PB * PK / 2) / PK) * PK, D = this.D.fill(255), n = Math.ceil(PZAS / PK);
    for (const O of osie) for (let i = 1; i < O.length; i++) { const a = O[i - 1], b = O[i], ax = (a.x - x0) / PK - 0.5, az = (a.z - z0) / PK - 0.5; if (ax < -n || az < -n || ax > PB + n || az > PB + n) continue; const dx = (b.x - a.x) / PK, dz = (b.z - a.z) / PK, l = dx * dx + dz * dz || 1;
      for (let j = Math.max(0, Math.floor(az) - n); j <= Math.min(PB - 1, Math.ceil(az) + n); j++) for (let k = Math.max(0, Math.floor(ax) - n); k <= Math.min(PB - 1, Math.ceil(ax) + n); k++) { const t = ogr01(((k - ax) * dx + (j - az) * dz) / l), v = Math.hypot(k - ax - t * dx, j - az - t * dz) * PK / PZAS * 255; if (v < D[j * PB + k]) D[j * PB + k] = v; } }
    this.x0 = x0; this.z0 = z0; this.t.needsUpdate = true; this.u.o.value.set(x0, z0, 1 / (PB * PK));
  }
  odl(x, z) { const k = Math.floor((x - this.x0) / PK), j = Math.floor((z - this.z0) / PK); return k < 0 || j < 0 || k >= PB || j >= PB ? PZAS : this.D[j * PB + k] / 255 * PZAS; }
  wylacz() { this.u.o.value.z = 0; this.sr = null; }
}
// Materiał `m` musi mieć vP (położenie w terenie). Kolor wierzchołków przechodzi w liście, mech i gołą ziemię na stromym.
export function lesnaZiemia(m, Z, pole) {
  const st = m.onBeforeCompile; m.onBeforeCompile = (q, r) => { st.call(m, q, r); Object.assign(q.uniforms, { uLi: { value: Z.tSciolka }, uSc: { value: Z.tSciezka }, uPo: pole.u.t, uPp: pole.u.o });
    q.fragmentShader = q.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uLi,uSc,uPo;uniform vec3 uPp;").replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
    { float od=length(vP-cameraPosition),bl=1.-smoothstep(22.,80.,od); vec2 p=vP.xz/1.9,p2=mat2(.8,.6,-.6,.8)*vP.xz/2.6,s1=vP.xz/2.1;
      vec4 a=texture2D(uLi,p),b=texture2D(uLi,p2); float mx=smoothstep(.35,.65,sz(vP.xz*.45)); vec4 li=mix(a,b,mx);
      vec3 mech=vec3(.105,.135,.038)*(.55+.9*li.a+.4*sz(vP.xz*9.)); float zi=smoothstep(.02,.16,vColor.g-vColor.r*.80); vec3 kol=mix(li.rgb,mech,zi*.85); float lum=dot(vColor.rgb,vec3(.3,.6,.1)); kol*=mix(1.,clamp(lum/.115,.55,1.6),.8);
      float h=li.a*(1.-zi*.4),dr=0.,sc=0.; if(uPp.z>0.){ vec2 u=(vP.xz-uPp.xy)*uPp.z; if(all(greaterThan(u,vec2(.01)))&&all(lessThan(u,vec2(.99))))dr=texture2D(uPo,u).r*4.; else dr=4.;
        float n=sz(vP.xz*1.3)*.34+sz(vP.xz*4.7)*.16-.25; sc=1.-smoothstep(.40,.74,dr+n+(li.a-.4)*.55); float sk=1.-smoothstep(.5,1.9,dr+n*1.6); vec4 g=texture2D(uSc,s1); float wil=.80+.34*sz(vP.xz*.21); float sr=exp(-pow((dr-.02)/.2,2.));
        vec3 zc=g.rgb*wil*mix(1.,1.16,sr)*mix(1.,clamp(lum/.115,.7,1.35),.6); kol=mix(kol,mix(kol,g.rgb*.62,.55),sk*(1.-sc)); kol=mix(kol,zc,sc); h=mix(h,g.a*.8,sc); }
      kol*=mix(.88,.75+.5*sz(q*.12),.8); diffuseColor.rgb=mix(kol,mix(vec3(dot(kol,vec3(.33))),kol,.9)*1.02,1.-bl);
      vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),n0=normal; float hx=dFdx(h),hy=dFdy(h); vec3 r1=cross(py,n0),r2=cross(n0,px); float de=dot(px,r1); vec3 gr=sign(de)*(hx*r1+hy*r2); normal=normalize(abs(de)*n0-gr*.028*bl*mix(1.,.6,sc)); }`); }; m.customProgramCacheKey = () => "lesna-ziemia"; return m;
}
export function zRysunkiem(m, t, skala, sila) {
  const st = m.onBeforeCompile; m.onBeforeCompile = (q, r) => { st.call(m, q, r); q.uniforms.uRy = { value: t }; q.fragmentShader = q.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uRy;").replace("#include <lights_lambert_fragment>", `{ vec2 p=vP.xz/${skala.toFixed(2)}; vec3 a=texture2D(uRy,p).aaa,b=texture2D(uRy,mat2(.8,.6,-.6,.8)*p*.37).aaa; float d=1.-smoothstep(25.,90.,length(vP-cameraPosition)); diffuseColor.rgb*=mix(vec3(1.),(a*.65+b*.35)*2.3,d*${sila.toFixed(2)}); }\n#include <lights_lambert_fragment>`); }; m.customProgramCacheKey = () => `rys-${skala}-${sila}`; return m;
}
