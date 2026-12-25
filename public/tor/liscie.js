// Zieleń z bliska: tekstury malowane w locie i korony złożone z kart z gałązkami. Bez plików z zewnątrz.
import * as T from "./vendor/three.js";
const losuj = z => () => { z |= 0; z = z + 0x6d2b79f5 | 0; let t = Math.imul(z ^ z >>> 15, 1 | z); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const plotno = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })]; };
// Przezroczyste piksele dostają kolor liścia, inaczej z daleka wychodzi czarna obwódka.
function tekst(c, x, tlo) { const d = x.getImageData(0, 0, c.width, c.height), D = d.data; if (tlo) for (let i = 0; i < D.length; i += 4) if (D[i + 3] < 24) { D[i] = tlo[0]; D[i + 1] = tlo[1]; D[i + 2] = tlo[2]; } const t = new T.DataTexture(new Uint8Array(D.buffer.slice(0)), c.width, c.height); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = true; t.magFilter = 1006; t.minFilter = 1008; t.anisotropy = 4; t.needsUpdate = true; c.width = c.height = 1; return t; }
const sz = v => `rgb(${v | 0},${v | 0},${v | 0})`;

/* ---------- atlas koron: sosna, świerk / liście, brzoza ---------- */
function atlasKoron() {
  const B = 512, [c, x] = plotno(1024, 1024), R = losuj(7); x.lineCap = "round";
  const cela = (i, f) => { x.save(); x.beginPath(); x.rect((i % 2) * B, (i >> 1) * B, B, B); x.clip(); x.translate((i % 2) * B, (i >> 1) * B); f(); x.restore(); };
  const igly = (px, py, r, n, od = 0, zakres = Math.PI * 2) => { for (let i = 0; i < n; i++) { const a = od + (R() - 0.5) * zakres, l = r * (0.65 + 0.35 * R()); x.strokeStyle = sz(135 + 120 * R()); x.lineWidth = 2.6 + R() * 1.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } };
  cela(0, () => { for (let i = 0; i < 26; i++) { const a = R() * 6.3, d = Math.sqrt(R()) * 170, px = 256 + Math.cos(a) * d, py = 256 + Math.sin(a) * d; x.strokeStyle = "rgb(120,96,72)"; x.lineWidth = 5; x.beginPath(); x.moveTo(256, 256); x.lineTo(px, py); x.stroke(); igly(px, py, 74, 64); } });
  cela(1, () => { x.strokeStyle = "rgb(110,90,70)"; x.lineWidth = 7; x.beginPath(); x.moveTo(6, 256); x.lineTo(490, 256); x.stroke(); for (let u = 20; u < 480; u += 21) for (const s of [-1, 1]) { const l = (1 - u / 540) * 205 + 26, a = s * (0.95 - u / 1100), ex = u + Math.cos(a) * l, ey = 256 + Math.sin(a) * l; x.strokeStyle = "rgb(112,92,72)"; x.lineWidth = 4; x.beginPath(); x.moveTo(u, 256); x.lineTo(ex, ey); x.stroke(); for (let t = 0.05; t <= 1; t += 13 / l) igly(u + (ex - u) * t, 256 + (ey - 256) * t, 21, 9, a, 3.4); } });
  const listek = (px, py, l, w, a, k) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = sz(k); x.beginPath(); x.moveTo(-l / 2, 0); x.quadraticCurveTo(-l * 0.1, -w, l / 2, 0); x.quadraticCurveTo(-l * 0.1, w, -l / 2, 0); x.fill(); x.strokeStyle = sz(k * 0.8); x.lineWidth = 1.5; x.beginPath(); x.moveTo(-l / 2, 0); x.lineTo(l / 2, 0); x.stroke(); x.restore(); };
  const kisc = (n, l, w, r, gal) => { for (let i = 0; i < gal; i++) { const a = i / gal * 6.3 + R(); x.strokeStyle = "rgb(105,88,68)"; x.lineWidth = 4; x.beginPath(); x.moveTo(256, 256); x.quadraticCurveTo(256 + Math.cos(a + 0.4) * r * 0.5, 256 + Math.sin(a + 0.4) * r * 0.5, 256 + Math.cos(a) * r, 256 + Math.sin(a) * r); x.stroke(); } for (let i = 0; i < n; i++) { const a = R() * 6.3, d = Math.sqrt(R()) * r, g = i / n; listek(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, l * (0.75 + 0.5 * R()), w * (0.75 + 0.5 * R()), a + (R() - 0.5) * 2.2, 130 + 95 * g + 30 * R()); } };
  cela(2, () => kisc(230, 64, 27, 212, 7)); cela(3, () => kisc(300, 38, 19, 216, 9));
  x.fillStyle = "#fff"; x.fillRect(0, 0, 20, 20);                     // pełne pole dla ciemnego wnętrza korony
  return tekst(c, x, [165, 165, 165]);
}
/* ---------- atlas runa: paproć, trawa, borówka, sucha trawa ---------- */
function atlasRuna() {
  const [c, x] = plotno(1024, 512), R = losuj(21), Bw = 256; x.lineCap = "round"; const cela = (i, f) => { x.save(); x.beginPath(); x.rect(i * Bw, 0, Bw, 512); x.clip(); x.translate(i * Bw, 0); f(); x.restore(); };
  // wiersz 0 danych to dół tekstury, więc rysujemy z korzeniem u góry płótna
  cela(0, () => { for (let p = 0; p < 5; p++) { const kx = (p - 2) * 46, wys = 470 - Math.abs(p - 2) * 80; for (let t = 0.12; t < 1; t += 0.034) { const bx = 128 + kx * t * t * 1.15, by = wys * (t - 0.12 * t * t), l = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.86) * 50 * (1.08 - t * 0.55); for (const s of [-1, 1]) { x.fillStyle = `rgb(${88 + 50 * R()},${120 + 50 * R()},${50 + 25 * R()})`; x.save(); x.translate(bx, by); x.rotate(s > 0 ? 0.32 : Math.PI - 0.32); x.beginPath(); x.moveTo(0, -4.5); x.quadraticCurveTo(l * 0.6, -6.5, l, 0); x.quadraticCurveTo(l * 0.5, 6.5, 0, 4.5); x.fill(); x.restore(); } } } });
  const zdzbla = (n, r, g, b) => { for (let i = 0; i < n; i++) { const x0 = 128 + (R() - 0.5) * 96, pr = (R() - 0.5) * 190, w = 180 + R() * 310, k = 0.7 + 0.5 * R(); x.fillStyle = `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`; x.beginPath(); x.moveTo(x0 - 3.6, 0); x.quadraticCurveTo(x0 + pr * 0.15 - 3, w * 0.55, x0 + pr, w); x.quadraticCurveTo(x0 + pr * 0.15 + 4, w * 0.5, x0 + 3.6, 0); x.fill(); } };
  cela(1, () => zdzbla(85, 118, 138, 66)); cela(3, () => zdzbla(80, 170, 148, 92));
  cela(2, () => { for (let i = 0; i < 16; i++) { const x0 = 128 + (R() - 0.5) * 70, x1 = 128 + (R() - 0.5) * 215, y1 = 190 + R() * 230; x.strokeStyle = "rgb(96,84,52)"; x.lineWidth = 3.5; x.beginPath(); x.moveTo(x0, 0); x.quadraticCurveTo(x0, y1 * 0.6, x1, y1); x.stroke(); for (let t = 0.3; t <= 1; t += 0.075) { const px = x0 + (x1 - x0) * t * t, py = y1 * t; for (let k = 0; k < 2; k++) { x.fillStyle = `rgb(${74 + 52 * R()},${104 + 56 * R()},${44 + 28 * R()})`; x.beginPath(); x.ellipse(px + (R() - 0.5) * 30, py + (R() - 0.5) * 22, 13 + 5 * R(), 7.5, R() * 3.1, 0, 6.3); x.fill(); } } } });
  return tekst(c, x, [104, 118, 62]);
}
/* ---------- kora i ściółka: jasność, którą mnożymy kolor ---------- */
function kora(brzoza) {
  const [c, x] = plotno(128, 512), R = losuj(brzoza ? 5 : 3); x.fillStyle = brzoza ? "#f4f1ea" : "#8f8a84"; x.fillRect(0, 0, 128, 512);
  if (brzoza) { for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(60,54,48,${0.25 + 0.5 * R()})`; x.fillRect(R() * 128, R() * 512, 7 + R() * 30, 1.5 + R() * 3.5); } for (let i = 0; i < 9; i++) { const px = R() * 128, py = R() * 512; x.fillStyle = "rgba(36,32,29,.88)"; x.beginPath(); x.ellipse(px, py, 11 + R() * 13, 4 + R() * 7, 0, 0, 6.3); x.fill(); } }
  else for (let i = 0; i < 330; i++) { const px = R() * 128, py = R() * 512, l = 26 + R() * 74, j = R(); x.strokeStyle = j < 0.45 ? `rgba(44,39,35,${0.35 + 0.4 * R()})` : `rgba(236,230,222,${0.2 + 0.35 * R()})`; x.lineWidth = 2 + R() * 5; for (const dy of [0, -512]) { x.beginPath(); x.moveTo(px, py + dy); x.quadraticCurveTo(px + (R() - 0.5) * 14, py + dy + l / 2, px + (R() - 0.5) * 9, py + dy + l); x.stroke(); } }
  const t = tekst(c, x); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 7); return t;
}
function podloze(ziemia) {
  const N = 512, [c, x] = plotno(N, N), R = losuj(ziemia ? 11 : 13); x.fillStyle = ziemia ? "rgb(150,150,150)" : "rgb(132,132,132)"; x.fillRect(0, 0, N, N); const naKaflu = f => { const px = R() * N, py = R() * N; for (const a of [0, -N]) for (const b of [0, -N]) if (px + a > -40 && py + b > -40) { x.save(); x.translate(px + a + 0, py + b + 0); f(); x.restore(); } };
  const zapas = (n, f) => { for (let i = 0; i < n; i++) { const w = [R(), R(), R(), R()]; naKaflu(() => f(...w)); } };
  if (ziemia) { zapas(260, (a, b, k) => { x.fillStyle = `rgba(${k < 0.5 ? "95,95,95" : "205,205,205"},.13)`; x.beginPath(); x.ellipse(0, 0, 10 + a * 26, 7 + b * 16, k * 6, 0, 6.3); x.fill(); }); zapas(1500, (a, b, k) => { const v = 90 + k * 150; x.fillStyle = `rgba(${v},${v},${v},.6)`; x.beginPath(); x.ellipse(0, 0, 1 + a * 2.6, 1 + b * 2, 0, 0, 6.3); x.fill(); }); zapas(46, (a, b, k) => { x.fillStyle = "rgba(60,60,60,.55)"; x.beginPath(); x.ellipse(1.5, 2, 4 + a * 6, 3 + b * 5, k * 3, 0, 6.3); x.fill(); const v = 165 + k * 70; x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(0, 0, 4 + a * 6, 3 + b * 5, k * 3, 0, 6.3); x.fill(); }); }
  else { zapas(2100, (a, b, k, j) => { const v = 62 + k * 175, l = 9 + a * 13; x.rotate(b * 6.3); x.fillStyle = `rgba(${v * (0.98 + 0.1 * j) | 0},${v | 0},${v * 0.9 | 0},.9)`; x.beginPath(); x.moveTo(-l / 2, 0); x.quadraticCurveTo(0, -l * 0.42, l / 2, 0); x.quadraticCurveTo(0, l * 0.42, -l / 2, 0); x.fill(); }); zapas(80, (a, b) => { x.rotate(b * 6.3); x.strokeStyle = `rgba(${a < 0.5 ? "52,48,44" : "196,190,180"},.9)`; x.lineWidth = 2.2; x.beginPath(); x.moveTo(0, 0); x.lineTo(16 + a * 22, 3); x.stroke(); }); }
  const t = tekst(c, x); t.colorSpace = T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}

/* ---------- bryły z kart ---------- */
class Karty {
  constructor() { this.P = []; this.N = []; this.C = []; this.U = []; }
  // środek c, osie u i v (połówki boków), normalna n, jasność j, pole tekstury [u0, v0, u1, v1]
  dod(c, u, v, n, j, [a, b, d, e]) { for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { this.P.push(c.x + u.x * p + v.x * q, c.y + u.y * p + v.y * q, c.z + u.z * p + v.z * q); this.N.push(n.x, n.y, n.z); this.C.push(j, j, j); this.U.push(p < 0 ? a : d, q < 0 ? b : e); } return this; }
  bryla(g, j) { const q = g.index ? g.toNonIndexed() : g, a = q.attributes.position.array; for (let i = 0; i < a.length; i++) { this.P.push(a[i]); this.N.push(q.attributes.normal.array[i]); } for (let i = 0; i < a.length / 3; i++) { this.C.push(j, j, j); this.U.push(0.006, 0.006); } return this; }
  geo() { const g = new T.BufferGeometry(); for (const [k, a, n] of [["position", this.P, 3], ["normal", this.N, 3], ["color", this.C, 3], ["uv", this.U, 2]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); return g; }
}
const POLA = [[0.004, 0.004, 0.496, 0.496], [0.504, 0.004, 0.996, 0.496], [0.004, 0.504, 0.496, 0.996], [0.504, 0.504, 0.996, 0.996]], v3 = (x, y, z) => new T.Vector3(x, y, z);
// korona jednostkowa (promień 1, wysokość 1); as = promień / wysokość, żeby karty po rozciągnięciu były kwadratowe
function korona(pole, n, bok, as, klaki, rdzen, ziarno) {
  const K = new Karty(), R = losuj(ziarno); for (const [x, y, z, r, h] of klaki) if (rdzen) K.bryla(new T.IcosahedronGeometry(1, 1).scale(r * rdzen, h * rdzen, r * rdzen).translate(x, y, z), 0.24);
  for (let i = 0; i < n; i++) {
    const [x, y, z, r, h] = klaki[i % klaki.length], a = i * 2.39996 + R(), sy = 1 - 2 * ((i / klaki.length | 0) + 0.5) / Math.ceil(n / klaki.length), sr = Math.sqrt(1 - sy * sy), k = v3(Math.cos(a) * sr, sy, Math.sin(a) * sr), d = 0.72 + 0.22 * R(), c = v3(x + k.x * r * d, y + k.y * h * d, z + k.z * r * d);
    const o = k.clone().add(v3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.1)).normalize(), u = v3(R() - 0.5, R() - 0.5, R() - 0.5).cross(o).normalize(), v = o.clone().cross(u), b = bok * (0.8 + 0.4 * R()); u.multiplyScalar(b); v.multiplyScalar(b); u.y *= as; v.y *= as;
    K.dod(c, u, v, v3(k.x, k.y * 0.8 + 0.35, k.z).normalize(), 0.72 + 0.36 * ogr01((c.y - 0.1) * 1.1) + 0.08 * R(), POLA[pole]);
  } return K.geo();
}
const ogr01 = v => Math.min(1, Math.max(0, v));
function swierk(pietra, ram) {
  const K = new Karty().bryla(new T.ConeGeometry(0.42, 0.95, 7, 1, true).translate(0, 0.49, 0), 0.36), R = losuj(17), as = 0.17;
  for (let p = 0; p < pietra; p++) { const t = p / (pietra - 1), r = (1 - t) ** 0.85 * 0.97 + 0.09, y = 0.05 + t * 0.9; for (let i = 0; i < ram; i++) { const a = (i + (p % 2) / 2 + R() * 0.35) / ram * Math.PI * 2, rr = r * (0.85 + 0.25 * R()), ob = (R() - 0.5) * 1.1, os = v3(Math.cos(a), 0, Math.sin(a)), bok = v3(-Math.sin(a), 0, Math.cos(a)), u = os.clone().multiplyScalar(rr / 2).setY(-rr * 0.24 * as * 1.6), v = bok.multiplyScalar(rr * 0.42 * Math.cos(ob)).setY(rr * 0.42 * Math.sin(ob) * as); K.dod(v3(os.x * rr / 2, y - rr * 0.05, os.z * rr / 2), u, v, v3(os.x * 0.75, 0.66, os.z * 0.75).normalize(), 0.74 + 0.3 * t + 0.1 * R(), POLA[1]); } }
  return K.geo();
}
function kepka(pole, szer, n, ziarno) { const K = new Karty(), R = losuj(ziarno), u0 = pole / 4 + 0.004, u1 = (pole + 1) / 4 - 0.004; for (let i = 0; i < n; i++) { const a = i / n * Math.PI + R() * 0.5, p = 0.16 * (R() - 0.5), s = szer * (0.85 + 0.3 * R()); K.dod(v3(p * szer, 0.5, p * szer), v3(Math.cos(a) * s / 2, 0, Math.sin(a) * s / 2), v3(-Math.sin(a) * 0.12, 0.5, Math.cos(a) * 0.12), v3(0, 1, 0), 0.85 + 0.25 * R(), [u0, 0.004, u1, 0.99]); } return K.geo(); }

export function zielen(slaby) {
  const w = slaby ? 0.5 : 1, n = v => Math.round(v * w);
  return {
    kor: [korona(0, n(44), 0.46, 0.37, [[0.1, 0.7, 0, 0.62, 0.27], [0.48, 0.5, 0.25, 0.42, 0.2], [-0.48, 0.55, -0.2, 0.44, 0.2], [-0.1, 0.28, 0.46, 0.38, 0.16]], 0.34, 31), swierk(slaby ? 7 : 11, slaby ? 5 : 7), korona(2, n(60), 0.44, 0.3, [[0, 0.56, 0, 0.72, 0.4], [0.45, 0.4, 0.2, 0.46, 0.27], [-0.4, 0.42, -0.38, 0.46, 0.27], [-0.28, 0.3, 0.46, 0.44, 0.24]], 0.36, 32), korona(3, n(46), 0.42, 0.3, [[0, 0.62, 0, 0.56, 0.36], [0.34, 0.34, 0.2, 0.42, 0.27], [-0.34, 0.38, -0.2, 0.42, 0.27]], 0.32, 33)],
    krzak: korona(3, n(26), 0.5, 0.45, [[0, 0.5, 0, 0.62, 0.42], [0.38, 0.36, 0.2, 0.42, 0.3], [-0.36, 0.38, -0.25, 0.42, 0.3]], 0.36, 34), mlode: korona(2, n(30), 0.5, 0.28, [[0, 0.6, 0, 0.6, 0.38], [0.2, 0.3, 0.12, 0.6, 0.26]], 0.32, 35),
    runo: [kepka(0, 1.25, 4, 41), kepka(1, 0.9, 3, 42), kepka(2, 1.1, 4, 43), kepka(3, 0.9, 3, 44)],
    tKorony: atlasKoron(), tRuno: atlasRuna(), tKora: kora(false), tBrzoza: kora(true), tSciolka: podloze(false), tZiemia: podloze(true),
  };
}
// Karty świecą jak kula, nie jak kartka: normalna zostaje ta z bryły po obu stronach. Z daleka liście nie znikają.
export function lisciasty(m, bok = 1024) {
  const st = m.onBeforeCompile, kl = m.customProgramCacheKey?.() ?? ""; m.side = T.DoubleSide; m.alphaTest = 0.4;
  m.onBeforeCompile = (q, r) => { st?.call(m, q, r); q.fragmentShader = q.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;").replace("#include <alphatest_fragment>", `{ vec2 dx=dFdx(vMapUv)*${bok}.,dy=dFdy(vMapUv)*${bok}.; diffuseColor.a*=1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.28; }\n#include <alphatest_fragment>`); }; m.customProgramCacheKey = () => `lisc-${bok}-${kl}`; return m;
}
// Ściółka i ziemia: rysunek kładziony wprost po współrzędnych terenu, w dwóch skalach, żeby nie było widać powtórek.
export function zRysunkiem(m, t, skala, sila) {
  const st = m.onBeforeCompile; m.onBeforeCompile = (q, r) => { st.call(m, q, r); q.uniforms.uRy = { value: t }; q.fragmentShader = q.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uRy;").replace("#include <opaque_fragment>", "#include <opaque_fragment>").replace("#include <lights_lambert_fragment>", `{ vec2 p=vP.xz/${skala.toFixed(2)}; vec3 a=texture2D(uRy,p).rgb,b=texture2D(uRy,mat2(.8,.6,-.6,.8)*p*.37).rgb; float d=1.-smoothstep(25.,90.,length(vP-cameraPosition)); diffuseColor.rgb*=mix(vec3(1.),(a*.65+b*.35)*1.85,d*${sila.toFixed(2)}); }\n#include <lights_lambert_fragment>`); }; m.customProgramCacheKey = () => `rys-${skala}-${sila}`; return m;
}
