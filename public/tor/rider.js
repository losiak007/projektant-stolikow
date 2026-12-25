// Ludzik na rowerze. Jedzie dokładnie po tym, co policzył `przejazd` w linia.js: ta sama prędkość,
// ten sam tor lotu, to samo miejsce lądowania. Animacja dokłada tylko pozę (ugięcie nóg od przeciążenia).
import * as T from "./vendor/three.js";
import { G, WB, BANDA, naS, pochylenie } from "./linia.js";

/* ================= NAGRANIE: przejazd → próbki w czasie ================= */
// Każda próbka to punkt styku „środka roweru” z torem. Koła biorą wysokość z tej samej ścieżki,
// więc przód opada w locie za torem lotu sam, bez dodatkowych założeń.
export function nagraj(linia, pr) {
  const { S, teren } = linia, P = [], n = S.length;
  let t = 0, i = 0, koniec = "meta";
  const dod = (p, y, v, w) => {
    const o = P[P.length - 1];
    if (o) { const d = Math.hypot(p.s - o.s, y - o.y); if (d < 1e-6) return; t += d / Math.max(0.3, (v + o.v) / 2); }
    P.push({ t, s: p.s, x: p.x, z: p.z, y, a: p.a, v, lot: w, el: p.el, R: p.R, Rw: p.Rw, beta: p.beta, wsp: p.wsp, strona: p.strona, ziemia: p.y });
  };
  dod(S[0], S[0].y, pr.V[0], false);
  const loty = new Map(pr.loty.map(l => [Math.round(l.s0 * 1e4), l]));
  while (i < n - 1) {
    const L = loty.get(Math.round(S[i].s * 1e4));
    if (L && !P[P.length - 1].lot) {
      if (L.poza) {                                   // leci dalej niż sięga linia: tor do prawdziwego gruntu
        const k = S[n - 1];
        for (let d = 0.05; d < 60; d += 0.05) {
          const s = L.s0 + d, q = s <= k.s ? naS(S, s) : { ...k, s, x: k.x + Math.cos(k.a) * (s - k.s), z: k.z + Math.sin(k.a) * (s - k.s) };
          if (s > k.s) q.y = teren.h(q.x, q.z);
          const y = L.tor(s), vy = L.vy - G * d / L.vx; if (d > 0.12 && y <= q.y) break; dod(q, y, Math.hypot(L.vx, vy), true);
        }
        koniec = "poza"; break;
      }
      for (let k = i + 1; k < L.k; k++) dod(S[k], L.tor(S[k].s), pr.V[k], true);
      dod(S[L.k], S[L.k].y, pr.V[L.k], false); P[P.length - 1].laduje = L; i = L.k; continue;
    }
    if (!Number.isFinite(pr.V[i + 1])) { koniec = "staje"; break; }
    i++; dod(S[i], S[i].y, pr.V[i], false);
  }
  // pozycja na bandzie: tam, gdzie ściana pasuje do pochylenia (jak pas prędkości)
  for (const p of P) {
    p.lean = p.R ? pochylenie(p.v, p.R) : p.Rw && p.wsp ? pochylenie(p.v, p.Rw) * p.wsp : 0;
    const b = p.beta && p.Rw ? Math.min(pochylenie(p.v, p.Rw), p.beta) : 0;
    p.u = b ? p.strona * BANDA.rt * Math.sin(b) * p.wsp : 0; p.h = b ? BANDA.rt * (1 - Math.cos(b)) * p.wsp : 0;
    p.wewn = -p.strona || 0;
  }
  // przeciążenie z krzywizny toru na bazie ±0,25 m
  const N = P.length;
  for (let k = 0, a = 0, b = 0; k < N; k++) {
    const p = P[k]; if (p.lot) { p.g = 0; continue; }
    while (P[a].s < p.s - 0.25 && a < k) a++; while (b < N - 1 && P[b].s < p.s + 0.25) b++;
    const A = P[a], B = P[b]; let kr = 0;
    if (A !== p && B !== p && !A.lot && !B.lot) kr = (Math.atan2(B.y - p.y, B.s - p.s) - Math.atan2(p.y - A.y, p.s - A.s)) / ((B.s - A.s) / 2);
    const pion = 1 + kr * p.v * p.v / G, bok = p.R ? p.v * p.v / (p.R * G) : 0; p.g = Math.max(0, Math.hypot(pion, bok) * Math.sign(pion || 1));
  }
  // wygładzenie w czasie: człowiek nie zmienia pozy skokowo
  let gg = 1, le = 0, sk = 0, po = 0;
  for (let k = 0; k < N; k++) {
    const p = P[k], dt = k ? p.t - P[k - 1].t : 0, f = c => 1 - Math.exp(-dt / c);
    gg += (p.g - gg) * f(0.06); le += (p.lean - le) * f(0.12); po += ((p.lot ? 1 : 0) - po) * f(0.09);
    if (p.laduje) sk = Math.min(1, Math.sqrt(2 * G * p.laduje.efh) / 5);          // dobicie po lądowaniu
    sk *= Math.exp(-dt / 0.28);
    Object.assign(p, { gw: gg, leanw: le, wpow: po, uderz: sk });
  }
  return { P, czas: P[N - 1].t, dlug: P[N - 1].s, koniec, loty: pr.loty, rider: pr.rider };
}

const mix = (a, b, f) => a + (b - a) * f;
function szukaj(P, k, v) { let a = 0, b = P.length - 1; if (v <= P[0][k]) return [P[0], P[0], 0]; if (v >= P[b][k]) return [P[b], P[b], 0]; while (b - a > 1) { const m = (a + b) >> 1; if (P[m][k] <= v) a = m; else b = m; } return [P[a], P[b], (v - P[a][k]) / (P[b][k] - P[a][k] || 1)]; }
export function wChwili(N, t) {
  const [a, b, f] = szukaj(N.P, "t", t), o = { ...a };
  for (const k of ["s", "x", "z", "y", "v", "gw", "leanw", "wpow", "uderz", "u", "h", "ziemia", "g"]) o[k] = mix(a[k], b[k], f);
  o.t = Math.min(t, N.czas); return o;
}
// punkt ścieżki kół w miejscu s (z przesunięciem na ścianę bandy)
function kolo(N, s, cel) {
  const P = N.P, k = P[P.length - 1]; let x, y, z, a, u, h;
  if (s < P[0].s) { const d = s - P[0].s; ({ a, u, h } = P[0]); x = P[0].x + Math.cos(a) * d; z = P[0].z + Math.sin(a) * d; y = P[0].y; }
  else if (s > k.s) { const p = P[Math.max(0, P.length - 6)], d = s - k.s, n = k.lot ? 0 : (k.y - p.y) / (k.s - p.s || 1); ({ a, u, h } = k); x = k.x + Math.cos(a) * d; z = k.z + Math.sin(a) * d; y = k.y + n * d; }
  else { const [p, q, f] = szukaj(P, "s", s); x = mix(p.x, q.x, f); z = mix(p.z, q.z, f); y = mix(p.y, q.y, f); u = mix(p.u, q.u, f); h = mix(p.h, q.h, f); a = p.a; }
  return cel.set(x - Math.sin(a) * u, y + h, z + Math.cos(a) * u);
}

/* ================= MODEL ================= */
const Y = new T.Vector3(0, 1, 0), V = (x, y, z) => new T.Vector3(x, y, z), dV = new T.Vector3(), qv = new T.Quaternion();
function ustaw(m, a, b) { dV.subVectors(b, a); const l = dV.length() || 1e-4; m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.copy(qv.setFromUnitVectors(Y, dV.divideScalar(l))); m.scale.set(1, l, 1); }
// staw środkowy kończyny (łokieć, kolano): dwa odcinki, zgięcie w stronę `ku`
function staw(a, b, l1, l2, ku, cel) {
  const d = cel.subVectors(b, a), L = Math.min(d.length(), (l1 + l2) * 0.999); d.normalize();
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), k = ku.clone().addScaledVector(d, -ku.dot(d)).normalize();
  return cel.multiplyScalar(x).add(a).addScaledVector(k, h);
}
// wiele brył w jednej siatce: kolor w wierzchołkach, jeden przebieg rysowania
class Bryla {
  constructor() { this.V = []; this.N = []; this.C = []; }
  dod(g0, kolor, m = null) { let g = g0.index ? g0.toNonIndexed() : g0.clone(); if (m) g.applyMatrix4(m); const c = new T.Color(kolor), n = g.attributes.position.count; for (let i = 0; i < n * 3; i++) { this.V.push(g.attributes.position.array[i]); this.N.push(g.attributes.normal.array[i]); } for (let i = 0; i < n; i++) this.C.push(c.r, c.g, c.b); return this; }
  // rura z łagodnym przejściem średnicy i spłaszczeniem w poprzek (fz)
  rura(a, b, r1, r2, kolor, fz = 1, n = 14) { const l = a.distanceTo(b), q = new T.Quaternion().setFromUnitVectors(Y, V().subVectors(b, a).normalize()); return this.dod(new T.CylinderGeometry(r2, r1, l, n).scale(1, 1, fz), kolor, new T.Matrix4().compose(V().addVectors(a, b).multiplyScalar(0.5), q, V(1, 1, 1))); }
  kula(p, r, kolor, sx = 1, sy = 1, sz = 1) { return this.dod(new T.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(p.x, p.y, p.z), kolor); }
  luk(P, r, kolor, n = 20) { return this.dod(new T.TubeGeometry(new T.CatmullRomCurve3(P), n, r, 8), kolor); }
  siatka(mat) { const g = new T.BufferGeometry(); for (const [k, a] of [["position", this.V], ["normal", this.N], ["color", this.C]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); const m = new T.Mesh(g, mat); m.castShadow = true; return m; }
}
const lathe = (P, n = 30) => new T.LatheGeometry(P.map(([r, y]) => new T.Vector2(r, y)), n);
// przesuwa część przekroju kończyny do tyłu, żeby mięsień nie był idealnie toczony
const miesien = (m, sr, szer, ile) => { const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i) + 0.5; q.setX(i, x + (x < 0 ? 1 : 0.25) * x * ile * Math.exp(-(((y - sr) / szer) ** 2))); } return m; };
// kończyna o długości 1, środek w zerze: profile [promień, 0..1] z kolorami
const konc = (mat, ...cz) => { const b = new Bryla(); for (const [k, P, sx = 1] of cz) b.dod(lathe(P.map(([r, t]) => [r, t - 0.5])).scale(sx, 1, 1), k); return b.siatka(mat); };
const przyc = (k, f) => new T.Color(k).multiplyScalar(f);

const RAMA = 0x24312e, CZAR = 0x171c1b, GUMA = 0x1e2120, MET = 0xa9b2b0, SKORA = 0xc08a68, SPOD = 0x2a3532, JASNY = 0xeef1ef;
let wspolne = null;
// Tkanina: fałdy liczone w układzie części ciała, więc jadą razem z nią, i drobny splot widoczny z bliska.
function tkanina() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = q => {
    q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vT;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvT=position*vec3(1.,length(modelMatrix[1].xyz),1.);");
    q.fragmentShader = q.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vT; float hT(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      float sT(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hT(i),hT(i+vec3(1,0,0)),f.x),mix(hT(i+vec3(0,1,0)),hT(i+vec3(1,1,0)),f.x),f.y),mix(mix(hT(i+vec3(0,0,1)),hT(i+vec3(1,0,1)),f.x),mix(hT(i+vec3(0,1,1)),hT(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float fT(vec3 p){ vec3 q=p*vec3(9.,17.,9.)+vec3(0.,p.x*7.+p.z*9.,0.); float a=1.-abs(sT(q+40.)*2.-1.); return a*a*.011+sT(p*vec3(26.,34.,26.)+90.)*.0032; }`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { float h=fT(vT); vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),n0=normal,r1=cross(py,n0),r2=cross(n0,px); float de=dot(px,r1); vec3 g=sign(de)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(de)*n0-g); diffuseColor.rgb*=.86+h*17.; }`); };
  m.customProgramCacheKey = () => "tkanina"; return m;
}
// osie modelu: x = przód, y = góra, z = prawa; początek w połowie rozstawu osi na ziemi
export class Ludzik {
  constructor(kolor, skala = 1) {
    this.skala = skala; this.wb = WB * skala; const g = this.g = new T.Group(), w = this.w = new T.Group(); w.scale.setScalar(skala); g.add(w); g.visible = false;
    wspolne ??= { mat: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }), tk: tkanina(), sk: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0 }), lak: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.12 }), szyba: new T.MeshStandardMaterial({ color: 0xb4511a, roughness: 0.16, metalness: 0.35 }) }; const { mat, lak, tk, sk } = wspolne;
    const r = this.r = 0.36, tyl = V(-WB / 2, r, 0), przod = V(WB / 2, r, 0), bb = this.bb = V(-0.09, 0.335, 0);
    // koła: opona z klockami, obręcz, szprychy na krzyż, tarcza
    this.kola = [tyl, przod].map((p, nr) => {
      const b = new Bryla(), m = new T.Matrix4(), k = new T.Group(); k.position.copy(p); b.dod(new T.TorusGeometry(r - 0.031, 0.029, 12, 48), GUMA);
      const kl = new T.BoxGeometry(0.011, 0.012, 0.014); for (let i = 0; i < 52; i++) for (const [o, z, dr] of i % 2 ? [[0, 0.009, 0], [0, -0.009, 0]] : [[0.4, 0.024, -0.009], [0.4, -0.024, -0.009]]) { const a = (i + o) / 52 * Math.PI * 2; m.makeRotationZ(a).multiply(new T.Matrix4().makeTranslation(r - 0.004 + dr, 0, z)); b.dod(kl, 0x121514, m); }
      b.dod(new T.TorusGeometry(r - 0.068, 0.0125, 8, 48).scale(1, 1, 1.15), CZAR); for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, c = a + (i % 4 < 2 ? 0.42 : -0.42), z = i % 2 ? 0.03 : -0.03; b.rura(V(Math.cos(c) * 0.022, Math.sin(c) * 0.022, z), V(Math.cos(a) * (r - 0.075), Math.sin(a) * (r - 0.075), 0), 0.0016, 0.0016, MET, 1, 4); }
      const osz = new T.Matrix4().makeRotationX(Math.PI / 2); b.dod(new T.CylinderGeometry(0.02, 0.02, 0.09, 14), CZAR, osz); for (const z of [-0.034, 0.034]) b.dod(new T.CylinderGeometry(0.031, 0.031, 0.007, 16).rotateX(Math.PI / 2).translate(0, 0, z), CZAR);
      const zt = -0.045; b.dod(new T.RingGeometry(0.062, 0.088, 36).translate(0, 0, zt), MET).dod(new T.RingGeometry(0.062, 0.088, 36).rotateY(Math.PI).translate(0, 0, zt - 0.002), MET); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.rura(V(Math.cos(a) * 0.02, Math.sin(a) * 0.02, zt), V(Math.cos(a + 0.5) * 0.066, Math.sin(a + 0.5) * 0.066, zt), 0.004, 0.004, MET, 1, 6); }
      if (!nr) for (let i = 0; i < 7; i++) b.dod(new T.CylinderGeometry(0.052 - i * 0.0055, 0.052 - i * 0.0055, 0.0035, 22).rotateX(Math.PI / 2).translate(0, 0, 0.034 + i * 0.0048), i % 2 ? 0x767e7c : MET);
      k.add(b.siatka(mat)); w.add(k); return k;
    });
    // rama: aluminiowy hardtail do skakania
    const R = new Bryla(), D = new Bryla(), gl = V(0.352, 0.845, 0), gd = V(0.392, 0.725, 0), su = V(-0.215, 0.665, 0), si = V(-0.262, 0.79, 0), akc = new T.Color(kolor);
    R.rura(V(bb.x + 0.02, bb.y + 0.03, 0), V(gd.x - 0.01, gd.y + 0.01, 0), 0.033, 0.029, RAMA, 0.9).rura(V(su.x + 0.01, su.y - 0.02, 0), V(gl.x - 0.005, gl.y - 0.02, 0), 0.019, 0.026, RAMA, 0.95).rura(bb, su, 0.024, 0.019, RAMA).rura(V(gl.x - 0.004, gl.y + 0.014, 0), V(gd.x + 0.006, gd.y - 0.016, 0), 0.031, 0.034, RAMA);
    R.rura(V(0.06, 0.505, 0), V(0.21, 0.603, 0), 0.0335, 0.0322, akc, 0.92).dod(new T.CylinderGeometry(0.036, 0.036, 0.082, 18).rotateX(Math.PI / 2).translate(bb.x, bb.y, 0), RAMA);
    for (const z of [-1, 1]) { R.luk([V(bb.x - 0.01, bb.y, z * 0.03), V(bb.x - 0.13, bb.y + 0.006, z * 0.047), V(tyl.x + 0.05, tyl.y + 0.002, z * 0.066), V(tyl.x, tyl.y, z * 0.068)], 0.0115, RAMA); R.luk([V(su.x + 0.01, su.y - 0.045, z * 0.02), V(-0.36, 0.52, z * 0.05), V(tyl.x + 0.02, tyl.y + 0.03, z * 0.066), V(tyl.x, tyl.y, z * 0.068)], 0.009, RAMA); D.dod(new T.CylinderGeometry(0.017, 0.017, 0.012, 12).rotateX(Math.PI / 2).translate(tyl.x, tyl.y, z * 0.072), CZAR); }
    // amortyzator: korona, lagi, golenie z mostkiem
    const os = V().subVectors(przod, V(gd.x + 0.012, gd.y - 0.03, 0)), kor = V(gd.x + 0.014, gd.y - 0.035, 0), pol = kor.clone().addScaledVector(os, 0.46);
    for (const z of [-0.064, 0.064]) { const a = V(kor.x, kor.y + 0.012, z), b = V(pol.x, pol.y, z), c = V(przod.x, przod.y, z); R.rura(b, a, 0.0165, 0.0165, 0xb99a63); R.rura(c, V(pol.x, pol.y + 0.012, z), 0.018, 0.0235, CZAR); R.kula(c, 0.021, CZAR); D.kula(a, 0.019, CZAR, 1, 0.6, 1); }
    R.rura(V(kor.x, kor.y, -0.066), V(kor.x, kor.y, 0.066), 0.023, 0.023, CZAR).luk([V(pol.x + 0.012, pol.y - 0.01, -0.064), V(pol.x + 0.03, pol.y + 0.035, -0.035), V(pol.x + 0.03, pol.y + 0.035, 0.035), V(pol.x + 0.012, pol.y - 0.01, 0.064)], 0.011, CZAR); D.dod(new T.BoxGeometry(0.05, 0.03, 0.02).translate(przod.x - 0.055, przod.y + 0.075, -0.055), CZAR).dod(new T.BoxGeometry(0.05, 0.03, 0.02).translate(tyl.x + 0.03, tyl.y + 0.085, -0.055), CZAR);
    // sztyca, siodło, mostek, kierownica z wygięciem, gripy, klamki
    R.rura(su, si, 0.0145, 0.0145, CZAR); R.dod(new T.CylinderGeometry(0.023, 0.023, 0.02, 16).translate(su.x, su.y, 0), akc);
    { const S = new T.SphereGeometry(1, 22, 14), q = S.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), sz = 0.022 + 0.05 * Math.max(0, 0.45 - x) ** 1.15; q.setXYZ(i, x * 0.135, y * (y > 0 ? 0.018 : 0.028) + 0.012 * x * x, z * sz); } S.computeVertexNormals(); D.dod(S, CZAR, new T.Matrix4().makeTranslation(si.x + 0.02, si.y + 0.022, 0)); }
    this.dl = [-1, 1].map(z => V(0.300, 1.0, z * 0.355)); const mo = V(0.388, 0.925, 0); R.rura(gl, V(0.335, 0.915, 0), 0.02, 0.018, CZAR).rura(V(0.334, 0.905, 0), mo, 0.021, 0.019, CZAR).dod(new T.CylinderGeometry(0.022, 0.022, 0.05, 14).rotateX(Math.PI / 2).translate(mo.x, mo.y, 0), CZAR);
    for (const z of [-1, 1]) { const d = this.dl[z > 0 ? 1 : 0]; R.luk([mo, V(0.386, 0.93, z * 0.06), V(0.362, 0.985, z * 0.15), V(0.332, 0.996, z * 0.24), V(d.x - 0.006, d.y, z * 0.405)], 0.0112, CZAR, 28); D.rura(V(0.320, 0.998, z * 0.285), V(d.x - 0.005, d.y, z * 0.408), 0.0165, 0.0165, akc).luk([V(0.337, 0.99, z * 0.255), V(0.385, 0.968, z * 0.275), V(0.372, 0.955, z * 0.345)], 0.0052, MET, 10); D.dod(new T.BoxGeometry(0.026, 0.022, 0.04).translate(0.343, 0.985, z * 0.25), CZAR); }
    D.luk([V(0.345, 0.985, -0.24), V(0.45, 0.93, -0.12), V(0.43, 0.8, -0.05), V(przod.x - 0.06, przod.y + 0.09, -0.066)], 0.0032, CZAR).luk([V(0.345, 0.985, 0.24), V(0.46, 0.94, 0.1), V(0.41, 0.78, 0.045), V(0.2, 0.56, 0.035)], 0.0032, CZAR);
    // korba poziomo (tak się stoi na zjeździe), pedały z kolcami, zębatka, łańcuch, przerzutka
    this.st = [V(bb.x + 0.172, bb.y, -0.13), V(bb.x - 0.172, bb.y, 0.13)];
    const KO = new Bryla(), PD = [new Bryla(), new Bryla()]; this.st.forEach((p, i) => { const z = i ? 0.068 : -0.068, kx = p.x - bb.x; KO.rura(V(0, 0, z), V(kx, 0, z), 0.0165, 0.012, CZAR, 0.6).rura(V(kx, 0, z), V(kx, 0, p.z), 0.007, 0.007, MET); PD[i].dod(new T.BoxGeometry(0.105, 0.017, 0.1), akc); for (const a of [-1, 1]) for (const c of [-1, 0, 1]) PD[i].dod(new T.CylinderGeometry(0.002, 0.002, 0.028, 5).translate(a * 0.045, 0, c * 0.04), MET); });
    { const zb = new T.CylinderGeometry(0.069, 0.069, 0.004, 32).rotateX(Math.PI / 2); KO.dod(zb.translate(0, 0, 0.049), 0x3a4341); for (let i = 0; i < 32; i++) KO.dod(new T.BoxGeometry(0.008, 0.006, 0.003), 0x3a4341, new T.Matrix4().makeRotationZ(i / 32 * Math.PI * 2).setPosition(Math.cos(i / 32 * Math.PI * 2) * 0.071, Math.sin(i / 32 * Math.PI * 2) * 0.071, 0.049)); }
    this.korba = KO.siatka(mat); this.korba.position.copy(bb); w.add(this.korba); this.pedaly = PD.map(q => { const m = q.siatka(mat); w.add(m); return m; });
    const cas = V(tyl.x, tyl.y, 0.048); D.rura(V(bb.x, bb.y + 0.071, 0.049), V(cas.x, cas.y + 0.04, 0.048), 0.0042, 0.0042, 0x5c6462, 0.7, 6).rura(V(bb.x, bb.y - 0.071, 0.049), V(cas.x + 0.03, cas.y - 0.125, 0.05), 0.0042, 0.0042, 0x5c6462, 0.7, 6).rura(V(cas.x + 0.005, cas.y - 0.03, 0.078), V(cas.x + 0.028, cas.y - 0.12, 0.058), 0.013, 0.009, CZAR, 0.6); for (const [x, y] of [[0.012, -0.066], [0.03, -0.122]]) D.dod(new T.CylinderGeometry(0.0185, 0.0185, 0.006, 14).rotateX(Math.PI / 2).translate(cas.x + x, cas.y + y, 0.052), 0x3a4341);
    w.add(R.siatka(lak), D.siatka(mat));
    // człowiek
    const ciem = przyc(kolor, 0.42), jas = new T.Color(kolor).lerp(new T.Color(JASNY), 0.75), dol = V(0, 0, 0), czesc = m => { w.add(m); return m; }; void dol;
    this.tulow = czesc(konc(tk, [kolor, [[0.12, -0.06], [0.176, -0.085], [0.180, -0.065], [0.172, 0.0], [0.156, 0.12], [0.150, 0.3], [0.160, 0.52], [0.182, 0.72], [0.192, 0.86], [0.180, 0.96], [0.135, 1.04], [0.085, 1.09], [0.045, 1.12]], 0.72], [jas, [[0.1655, 0.545], [0.1685, 0.57], [0.1765, 0.655], [0.179, 0.68]], 0.728], [ciem, [[0.1815, 0.692], [0.1838, 0.712], [0.1860, 0.735]], 0.728]));
    this.biodra = czesc(new Bryla().kula(V(-0.028, -0.028, 0), 0.148, SPOD, 0.98, 0.9, 1.1).kula(V(-0.045, -0.052, -0.066), 0.108, SPOD).kula(V(-0.045, -0.052, 0.066), 0.108, SPOD).siatka(tk)); this.barki = czesc(new Bryla().kula(V(-0.004, -0.008, 0), 0.085, kolor, 0.98, 0.9, 2.05).siatka(tk)); this.szyja = czesc(konc(mat, [SKORA, [[0.062, -0.2], [0.055, 0.4], [0.054, 1.1]]], [kolor, [[0.090, -0.3], [0.072, 0.06], [0.064, 0.07]]]));
    const but = new T.Shape(); but.moveTo(-0.105, -0.03); but.lineTo(-0.108, 0.02); but.quadraticCurveTo(-0.112, 0.075, -0.075, 0.082); but.lineTo(-0.012, 0.082); but.quadraticCurveTo(0.02, 0.05, 0.075, 0.036); but.quadraticCurveTo(0.155, 0.026, 0.163, -0.004); but.lineTo(0.163, -0.03); but.closePath();
    const pod = new T.Shape(); pod.moveTo(-0.112, -0.045); pod.lineTo(-0.112, -0.026); pod.lineTo(0.17, -0.026); pod.quadraticCurveTo(0.176, -0.042, 0.15, -0.045); pod.closePath(); const wyc = (q, sz, f) => new T.ExtrudeGeometry(q, { depth: sz - 2 * f, bevelEnabled: true, bevelThickness: f, bevelSize: f * 0.6, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, -(sz - 2 * f) / 2);
    this.konczyny = [0, 1].map(i => {
      const s = i ? 1 : -1, B = new Bryla().dod(wyc(but, 0.092, 0.024), 0x2d3331).dod(wyc(pod, 0.1, 0.006), JASNY); for (let k = 0; k < 4; k++) B.rura(V(0.004 + k * 0.02, 0.077 - k * 0.011, -0.028), V(0.004 + k * 0.02, 0.077 - k * 0.011, 0.028), 0.0035, 0.0035, jas, 1, 6);
      const dlon = new Bryla(); dlon.dod(new T.CapsuleGeometry(0.027, 0.045, 4, 12).rotateX(Math.PI / 2).scale(1.25, 0.8, 1), CZAR, new T.Matrix4().makeTranslation(-0.022, 0.018, 0)); for (let k = 0; k < 4; k++) dlon.dod(new T.TorusGeometry(0.0265, 0.0105, 8, 14, 3.9).rotateZ(-2.2).translate(0, 0, -0.034 + k * 0.0215), k % 2 ? 0x232928 : CZAR); dlon.dod(new T.TorusGeometry(0.0265, 0.0115, 8, 12, 2.6).rotateZ(2.5).rotateX(s * 0.35).translate(0, -0.002, -s * 0.052), CZAR);
      return { udo: czesc(konc(tk, [SPOD, [[0.060, 0.02], [0.080, 0.03], [0.083, 0.06], [0.085, 0.35], [0.097, 0.7], [0.104, 0.9], [0.102, 1.0], [0.088, 1.1], [0.058, 1.19], [0.0, 1.23]]], [jas, [[0.0815, 0.055], [0.0842, 0.075], [0.0846, 0.1]]])), lyd: czesc(miesien(konc(sk, [SKORA, [[0.034, 0.2], [0.038, 0.3], [0.043, 0.4], [0.050, 0.52], [0.0545, 0.62], [0.0555, 0.72], [0.052, 0.84], [0.048, 0.95], [0.046, 1]]], [JASNY, [[0.037, -0.02], [0.037, 0.12], [0.0405, 0.24], [0.0445, 0.35], [0.0425, 0.36]]]), 0.66, 0.17, 0.34)),
        kol: czesc(new Bryla().kula(V(0, 0, 0), 0.062, CZAR, 1, 1.18, 0.95).kula(V(0.022, 0.002, 0), 0.05, 0x3a4341, 1, 1.15, 0.86).siatka(mat)), but: czesc(B.siatka(mat)), ram: czesc(konc(tk, [kolor, [[0.040, -0.02], [0.054, -0.01], [0.056, 0.06], [0.056, 0.4], [0.067, 0.8], [0.072, 0.96], [0.068, 1.08], [0.046, 1.18], [0.0, 1.23]]], [ciem, [[0.0555, 0.03], [0.0575, 0.045], [0.0575, 0.13]]])),
        prz: czesc(konc(sk, [SKORA, [[0.0265, 0.05], [0.031, 0.25], [0.042, 0.66], [0.043, 0.82], [0.037, 1.02]]], [CZAR, [[0.030, 0.02], [0.0335, 0.05], [0.034, 0.16], [0.031, 0.17]]])), lok: czesc(new Bryla().kula(V(0, 0, 0), 0.043, SKORA).siatka(sk)), dlo: czesc(dlon.siatka(mat)) };
    });
    // głowa: twarz, gogle i kask z daszkiem
    const h = this.glowa = new T.Group(), K = new Bryla(), F = new Bryla(); w.add(h);
    F.kula(V(0.004, 0, 0), 0.094, SKORA, 1.02, 1.12, 0.86).kula(V(0.028, -0.058, 0), 0.062, SKORA, 1, 0.86, 0.86).kula(V(0.1, -0.022, 0), 0.0155, SKORA, 1, 1.25, 0.8).kula(V(0.083, -0.062, 0), 0.02, 0x9c6450, 0.55, 0.28, 1.15); for (const z of [-0.079, 0.079]) F.kula(V(-0.008, -0.014, z), 0.022, SKORA, 0.75, 1.25, 0.4).luk([V(0.02, 0.05, z * 1.12), V(0.014, -0.03, z * 1.1), V(0.03, -0.088, z * 0.72), V(0.034, -0.112, 0)], 0.0045, CZAR, 14);
    const skor = (x, y, z) => { const dol = Math.min(1, Math.max(0, (0.75 - y) / 0.9)); return V(x * (x < 0 ? 0.148 : 0.142) - 0.004, y * 0.128 + (x < 0 ? -0.034 : 0.05) * x * x * dol + 0.022, z * 0.117); };
    { const S = new T.SphereGeometry(1, 48, 26, 0, Math.PI * 2, 0, Math.PI * 0.6), q = S.attributes.position; for (let i = 0; i < q.count; i++) { const p = skor(q.getX(i), q.getY(i), q.getZ(i)); q.setXYZ(i, p.x, p.y, p.z); } S.computeVertexNormals(); K.dod(S, kolor); const W = S.clone().scale(0.95, 0.95, 0.95); W.index.array.reverse(); W.computeVertexNormals(); K.dod(W, 0x20201f); }
    { const R = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, r1 = Math.sin(Math.PI * 0.6); R.push(skor(Math.cos(a) * r1, Math.cos(Math.PI * 0.6), Math.sin(a) * r1)); } K.dod(new T.TubeGeometry(new T.CatmullRomCurve3(R, true), 80, 0.0075, 8, true), CZAR); }
    for (const [x, z, l] of [[0.42, 0, 0.03], [-0.12, 0, 0.034], [-0.62, 0, 0.026], [0.3, 0.36, 0.032], [0.3, -0.36, 0.032], [-0.3, 0.38, 0.034], [-0.3, -0.38, 0.034], [0.1, 0.74, 0.03], [0.1, -0.74, 0.03], [-0.42, 0.7, 0.026], [-0.42, -0.7, 0.026]]) {
      const y = Math.sqrt(Math.max(0, 1 - x * x - z * z)), p = skor(x, y, z), n = V(x / 0.145, y / 0.128, z / 0.117).normalize(), tx = V(1, 0, 0).addScaledVector(n, -n.x).normalize(), tz = V().crossVectors(tx, n);
      K.dod(new T.SphereGeometry(1, 16, 8), 0x0d100f, new T.Matrix4().makeBasis(tx, n, tz).scale(V(l, 0.0042, 0.0085)).setPosition(p.addScaledVector(n, -0.0014)));
    }
    { const D2 = new T.PlaneGeometry(1, 1, 8, 14), q = D2.attributes.position; for (let i = 0; i < q.count; i++) { const u = q.getX(i) + 0.5, v = q.getY(i) * 2; q.setXYZ(i, 0.112 + u * (0.112 - 0.03 * v * v) - 0.022 * v * v, 0.096 + u * 0.002 - 0.034 * v * v, v * (0.093 - 0.014 * u)); } D2.computeVertexNormals(); K.dod(D2, ciem); const D3 = D2.clone(); D3.index.array.reverse(); D3.computeVertexNormals(); K.dod(D3.translate(0, -0.004, 0), 0x171c1b); }
    const ram = new T.SphereGeometry(0.098, 24, 12, Math.PI - 0.92, 1.84, 1.16, 0.72); K.dod(ram.clone().scale(1.17, 1.02, 1.03).translate(0.002, 0.0, 0), CZAR); const szy = new T.Mesh(new T.SphereGeometry(0.098, 24, 12, Math.PI - 0.8, 1.6, 1.24, 0.56).scale(1.215, 1.03, 1.06).translate(0.002, 0.0, 0), wspolne.szyba); h.add(F.siatka(sk), K.siatka(lak), szy);
    this.oczy = new T.Vector3();
  }
  // ustawia całość w chwili t; zwraca próbkę do liczników
  // dod (tylko jazda po lesie): { kat: obrót korby, ped: 0..1 jak mocno pedałuje, skret: −1..1, czas }
  poza(N, t, dod = null) {
    const p = wChwili(N, t), wb = this.wb, a = kolo(N, p.s - wb / 2, V()), b = kolo(N, p.s + wb / 2, V());
    const X = V().subVectors(b, a).normalize(), up = V(0, 1, 0).addScaledVector(X, -X.y).normalize(), Z = V().crossVectors(X, up);
    const lean = p.leanw, U = up.clone().multiplyScalar(Math.cos(lean)).addScaledVector(Z, Math.sin(lean) * p.wewn), Zz = V().crossVectors(X, U);
    this.g.position.addVectors(a, b).multiplyScalar(0.5); this.g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(X, U, Zz)); this.g.visible = true;
    const obr = -p.s / (this.r * this.skala); this.kola.forEach(k => k.rotation.z = obr);
    // poza: dociśnięty kuca, w locie podciąga rower do siebie, po lądowaniu amortyzuje
    const doc = Math.min(1, Math.max(0, (p.gw - 1) / 1.6)), ug = Math.min(1, Math.max(doc, p.uderz * 1.2)), lot = p.wpow;
    const kat = dod?.kat ?? 0, pe = (dod?.ped ?? 0) * (1 - lot), dr = dod ? Math.min(1, p.v / 9) : 0, cz = dod?.czas ?? 0, sil = [0, 1].map(i => Math.max(0, -Math.sin(kat + (i ? Math.PI : 0)))), bok = dod ? pe * 0.034 * Math.cos(kat + 0.4) + (dod.skret ?? 0) * 0.05 : 0, dg = dr * (0.007 * Math.sin(cz * 31) + 0.005 * Math.sin(cz * 19 + 1)) * (1 - lot) + pe * 0.012 * Math.cos(kat * 2);
    this.korba.rotation.z = kat; this.pedaly.forEach((m, i) => { const r = i ? -0.172 : 0.172; m.position.set(this.bb.x + Math.cos(kat) * r, this.bb.y + Math.sin(kat) * r, this.st[i].z); m.rotation.z = pe * 0.18 * Math.sin(kat + (i ? Math.PI : 0)); });
    const bio = V(mix(-0.27, -0.33, ug) + pe * 0.05, this.bb.y + mix(mix(0.74, 0.50, ug), 0.56, lot) + dg - pe * 0.02, bok), ph = mix(mix(0.72, 0.42, ug), 0.52, lot);
    const bar = V(bio.x + 0.5 * Math.cos(ph), bio.y + 0.5 * Math.sin(ph) - dg * 0.5, -bok * 0.35 + (dod?.skret ?? 0) * 0.045), gora = bar.clone().addScaledVector(V(Math.cos(ph), Math.sin(ph), 0), 0.02);
    this.biodra.position.copy(bio); this.barki.position.copy(bar); ustaw(this.tulow, bio, bar);
    const gl = V(gora.x + 0.105, gora.y + 0.148 - dg * 0.4, gora.z + (dod?.skret ?? 0) * 0.02); ustaw(this.szyja, gora, gl); this.glowa.position.copy(gl); this.glowa.rotation.z = -Math.asin(Math.max(-1, Math.min(1, X.y))) * 0.6 + dg * 1.5; this.glowa.rotation.y = -(dod?.skret ?? 0) * 0.45; this.glowa.rotation.x = -lean * p.wewn * 0.55 * (dod ? 1 : 0); this.biodra.rotation.x = -bok * 2.4; this.barki.rotation.x = bok * 1.6;
    this.konczyny.forEach((k, i) => {
      const s = i ? 1 : -1, st = this.pedaly[i].position, pal = dod ? pe * (0.16 - 0.42 * sil[1 - i]) + 0.1 : 0, kostka = V(st.x - 0.05 - Math.sin(-pal) * 0.095, st.y + 0.095 + Math.sin(-pal) * -0.05, s * 0.115), B = V(bio.x, bio.y - 0.02 - s * bok * 0.5, bio.z + s * 0.10), R = V(bar.x, bar.y - 0.012 + s * bok * 0.35, bar.z + s * 0.165), D = this.dl[i];
      const kol = staw(B, kostka, 0.43, 0.43, V(1, 0.25, s * (dod ? 0.18 : 0.35)), V()), lok = staw(R, D, 0.30, 0.28, V(-0.25, 0.25, s), V());
      ustaw(k.udo, kol, B); ustaw(k.lyd, kostka, kol); k.kol.position.copy(kol); k.but.position.set(st.x + 0.01, st.y + 0.05, s * 0.125); k.but.rotation.z = -pal; ustaw(k.ram, lok, R); ustaw(k.prz, D, lok); k.lok.position.copy(lok); k.dlo.position.set(D.x + 0.004, D.y, D.z - s * 0.012);
    });
    this.g.updateMatrixWorld(true); this.oczy.set(gl.x + 0.1, gl.y + 0.03, 0).applyMatrix4(this.w.matrixWorld);
    this.X = X; this.U = U; p.nad = Math.max(0, p.y - p.ziemia); return p;
  }
}
