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
const TUSZ = 0x14201d, OPONA = 0x1b1f1e;
const lam = k => new T.MeshLambertMaterial({ color: k });
const Y = new T.Vector3(0, 1, 0);
// rura między dwoma punktami; ten sam obiekt przestawiamy co klatkę
function rura(gr, mat, r1, r2 = r1) { const m = new T.Mesh(new T.CylinderGeometry(r2, r1, 1, 10), mat); m.castShadow = true; gr.add(m); return m; }
const dV = new T.Vector3(), qv = new T.Quaternion();
function ustaw(m, a, b) { dV.subVectors(b, a); const l = dV.length() || 1e-4; m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.copy(qv.setFromUnitVectors(Y, dV.divideScalar(l))); m.scale.set(1, l, 1); }
// staw środkowy kończyny (łokieć, kolano): dwa odcinki, zgięcie w stronę `ku`
function staw(a, b, l1, l2, ku, cel) {
  const d = cel.subVectors(b, a), L = Math.min(d.length(), (l1 + l2) * 0.999); d.normalize();
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), k = ku.clone().addScaledVector(d, -ku.dot(d)).normalize();
  return cel.multiplyScalar(x).add(a).addScaledVector(k, h);
}
const V = (x, y, z) => new T.Vector3(x, y, z);

// osie modelu: x = przód, y = góra, z = prawa; początek w połowie rozstawu osi na ziemi
export class Ludzik {
  constructor(kolor, skala = 1) {
    this.skala = skala; this.wb = WB * skala; const g = this.g = new T.Group(), w = this.w = new T.Group(); w.scale.setScalar(skala); g.add(w); g.visible = false;
    const M = { rama: lam(0xf2f5f4), czarny: lam(TUSZ), guma: lam(OPONA), kosz: lam(kolor), spod: lam(0x2c3835), skora: lam(0xb98262), but: lam(0x2a2320), met: lam(0x8f9b97) };
    const r = this.r = 0.36, tyl = V(-WB / 2, r, 0), przod = V(WB / 2, r, 0);
    // koła
    this.kola = [tyl, przod].map(p => {
      const k = new T.Group(); k.position.copy(p);
      const op = new T.Mesh(new T.TorusGeometry(r - 0.03, 0.032, 10, 36), M.guma); op.castShadow = true; k.add(op);
      k.add(new T.Mesh(new T.TorusGeometry(r - 0.075, 0.011, 6, 36), M.met));
      for (let i = 0; i < 8; i++) { const s = new T.Mesh(new T.CylinderGeometry(0.0035, 0.0035, 2 * (r - 0.08), 4), M.met); s.rotation.z = i * Math.PI / 8; s.position.z = i % 2 ? 0.012 : -0.012; k.add(s); }
      const o = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.11, 10), M.czarny); o.rotation.x = Math.PI / 2; k.add(o); w.add(k); return k;
    });
    // rama: suport, główka, siodło
    const bb = this.bb = V(-0.09, 0.335, 0), gl = V(0.36, 0.86, 0), gd = V(0.40, 0.72, 0), su = V(-0.24, 0.74, 0), si = V(-0.27, 0.80, 0);
    const st = (a, b, m, r1, r2) => ustaw(rura(w, m, r1, r2), a, b);
    st(bb, gd, M.rama, 0.030, 0.027); st(su, gl, M.rama, 0.020, 0.024); st(bb, su, M.rama, 0.021); st(gl, gd, M.rama, 0.032);
    for (const z of [-0.06, 0.06]) { st(V(bb.x, bb.y, z * 0.6), V(tyl.x, tyl.y, z), M.rama, 0.013); st(V(su.x + 0.02, su.y - 0.06, z * 0.4), V(tyl.x, tyl.y, z), M.rama, 0.011); st(V(gd.x + 0.015, gd.y - 0.03, z), V(przod.x, przod.y, z), M.czarny, 0.019); }
    st(V(gd.x + 0.015, gd.y - 0.03, -0.075), V(gd.x + 0.015, gd.y - 0.03, 0.075), M.czarny, 0.02); st(su, si, M.met, 0.014);
    const sio = new T.Mesh(new T.CapsuleGeometry(0.045, 0.17, 4, 10), M.czarny); sio.rotation.z = Math.PI / 2; sio.scale.set(0.55, 1, 1.25); sio.position.copy(si).add(V(0, 0.02, 0)); sio.castShadow = true; w.add(sio);
    const ks = V(0.335, 1.0, 0); st(gl, V(0.345, 0.95, 0), M.czarny, 0.018); this.dl = [-1, 1].map(z => V(0.30, 1.02, z * 0.36));
    this.dl.forEach((d, i) => { st(V(0.375, 0.965, 0), V(0.36, 1.0, (i ? 1 : -1) * 0.15), M.czarny, 0.013); st(V(0.36, 1.0, (i ? 1 : -1) * 0.15), d, M.czarny, 0.013); }); void ks;
    // korby poziomo: tak się stoi na zjeździe
    this.st = [V(bb.x + 0.172, bb.y, -0.13), V(bb.x - 0.172, bb.y, 0.13)];
    this.st.forEach((p, i) => { const z = i ? 0.06 : -0.06; st(V(bb.x, bb.y, z), V(p.x, p.y, z), M.met, 0.012); const pd = new T.Mesh(new T.BoxGeometry(0.1, 0.018, 0.1), M.czarny); pd.position.copy(p); w.add(pd); });
    const zeb = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 0.008, 20), M.czarny); zeb.rotation.x = Math.PI / 2; zeb.position.copy(bb).add(V(0, 0, 0.045)); w.add(zeb);
    // człowiek
    const kul = (rr, m, sx = 1, sy = 1, sz = 1) => { const q = new T.Mesh(new T.SphereGeometry(rr, 18, 14), m); q.scale.set(sx, sy, sz); q.castShadow = true; w.add(q); return q; };
    this.tulow = rura(w, M.kosz, 0.125, 0.165); this.biodra = kul(0.135, M.spod, 1, 0.9, 1.15); this.barki = kul(0.15, M.kosz, 0.85, 0.8, 1.35); this.szyja = rura(w, M.skora, 0.05);
    this.konczyny = [0, 1].map(() => ({ udo: rura(w, M.spod, 0.062, 0.085), lyd: rura(w, M.skora, 0.038, 0.055), kol: kul(0.064, M.spod), but: new T.Mesh(new T.BoxGeometry(0.27, 0.075, 0.095), M.but), ram: rura(w, M.kosz, 0.042, 0.056), prz: rura(w, M.skora, 0.030, 0.040), lok: kul(0.043, M.kosz), dlo: kul(0.046, M.czarny) }));
    this.konczyny.forEach(k => { k.but.castShadow = true; w.add(k.but); });
    const h = this.glowa = new T.Group(); w.add(h);
    const twarz = new T.Mesh(new T.SphereGeometry(0.098, 18, 14), M.skora); twarz.scale.set(1, 1.15, 0.92); h.add(twarz);
    const kask = new T.Mesh(new T.SphereGeometry(0.135, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), M.kosz); kask.scale.set(1.14, 1, 0.98); kask.position.y = 0.025; kask.castShadow = true; h.add(kask);
    const das = new T.Mesh(new T.BoxGeometry(0.12, 0.012, 0.17), M.czarny); das.position.set(0.175, 0.075, 0); das.rotation.z = 0.12; h.add(das);
    const gog = new T.Mesh(new T.BoxGeometry(0.03, 0.05, 0.16), M.czarny); gog.position.set(0.092, 0.012, 0); h.add(gog);
    this.oczy = new T.Vector3();
  }
  // ustawia całość w chwili t; zwraca próbkę do liczników
  poza(N, t) {
    const p = wChwili(N, t), wb = this.wb, a = kolo(N, p.s - wb / 2, V()), b = kolo(N, p.s + wb / 2, V());
    const X = V().subVectors(b, a).normalize(), up = V(0, 1, 0).addScaledVector(X, -X.y).normalize(), Z = V().crossVectors(X, up);
    const lean = p.leanw, U = up.clone().multiplyScalar(Math.cos(lean)).addScaledVector(Z, Math.sin(lean) * p.wewn), Zz = V().crossVectors(X, U);
    this.g.position.addVectors(a, b).multiplyScalar(0.5); this.g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(X, U, Zz)); this.g.visible = true;
    const obr = -p.s / (this.r * this.skala); this.kola.forEach(k => k.rotation.z = obr);
    // poza: dociśnięty kuca, w locie podciąga rower do siebie, po lądowaniu amortyzuje
    const doc = Math.min(1, Math.max(0, (p.gw - 1) / 1.6)), ug = Math.min(1, Math.max(doc, p.uderz * 1.2)), lot = p.wpow;
    const bio = V(mix(-0.27, -0.33, ug), this.bb.y + mix(mix(0.74, 0.50, ug), 0.56, lot), 0), ph = mix(mix(0.72, 0.42, ug), 0.52, lot);
    const bar = V(bio.x + 0.5 * Math.cos(ph), bio.y + 0.5 * Math.sin(ph), 0), gora = bar.clone().addScaledVector(V(Math.cos(ph), Math.sin(ph), 0), 0.02);
    this.biodra.position.copy(bio); this.barki.position.copy(bar); ustaw(this.tulow, bio, bar);
    const gl = V(gora.x + 0.13, gora.y + 0.19, 0); ustaw(this.szyja, gora, gl); this.glowa.position.copy(gl); this.glowa.rotation.z = -Math.asin(Math.max(-1, Math.min(1, X.y))) * 0.6;
    this.konczyny.forEach((k, i) => {
      const s = i ? 1 : -1, st = this.st[i], kostka = V(st.x - 0.05, st.y + 0.095, s * 0.115), B = V(bio.x, bio.y - 0.02, s * 0.10), R = V(bar.x, bar.y - 0.01, s * 0.19), D = this.dl[i];
      const kol = staw(B, kostka, 0.43, 0.43, V(1, 0.25, s * 0.35), V()), lok = staw(R, D, 0.30, 0.28, V(-0.25, 0.25, s), V());
      ustaw(k.udo, kol, B); ustaw(k.lyd, kostka, kol); k.kol.position.copy(kol); k.but.position.set(st.x + 0.01, st.y + 0.05, s * 0.125); ustaw(k.ram, lok, R); ustaw(k.prz, D, lok); k.lok.position.copy(lok); k.dlo.position.copy(D);
    });
    this.g.updateMatrixWorld(true); this.oczy.set(gl.x + 0.1, gl.y + 0.03, 0).applyMatrix4(this.w.matrixWorld);
    this.X = X; this.U = U; p.nad = Math.max(0, p.y - p.ziemia); return p;
  }
}
