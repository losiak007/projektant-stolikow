// Cała linia: łańcuch elementów na terenie → kształt w 3D, przejazd trzech riderów, werdykty.
// Konwencje: s = odległość W PLANIE wzdłuż osi [m], y = wysokość, x/z = plan (z = południe).
// Oznaczenia pewności: [Ź] źródło rowerowe, [F] czysta fizyka, [Z] nasze założenie.
import { G, liczSkocznie, buildLanding, profilSkoczni } from "./skocznia.js";

const RAD = Math.PI / 180;
export const WB = 1.21;                      // rozstaw osi (Stumpjumper S3)
export const kmh = v => v * 3.6;
const ogr = (v, a, b) => Math.min(Math.max(v, a), b);
const zaokr = (v, k) => Math.round(v / k) * k;

/* ---------- rider: masa, opory. Crr na ubitej ziemi = założenie [Z], widełki 0,006–0,025 ---------- */
export const RIDERZY = [
  { id: "wolny",  nazwa: "wolny",  m: 45,  crr: 0.025, cda: 0.35, start: 0.75 },
  { id: "sredni", nazwa: "średni", m: 90,  crr: 0.015, cda: 0.45, start: 1 },
  { id: "szybki", nazwa: "szybki", m: 100, crr: 0.008, cda: 0.36, start: 1.25 },
];
const RO = 1.225, MU = 0.35, MU_MOKRO = 0.2; // tarcie boczne opony na ziemi [Z] — nikt tego nie zmierzył dla roweru

/* ================= STOLIK: wymiary budowlańca → kształt ================= */

// Najazd = łuk styczny do ziemi + prosta rampa. Trzy miary z taśmy wyznaczają go
// jednoznacznie: długość po prostej (dl), wysokość lipy (h), ugięcie (ug).
// Kąt i promień są WYNIKIEM. ug = 0 → deska, ug = maks. → sam łuk bez prostej.
export function najazd(dl, h, ug) {
  h = Math.min(h, dl * 0.6);
  const al = Math.asin(h / dl), X = dl * Math.cos(al);
  const ugMax = dl / (2 * Math.sin(al)) * (1 - Math.cos(al));
  const u = ogr(ug, 0.02 * ugMax, ugMax), R = u / (1 - Math.cos(al));
  const Rth = t => (X * Math.sin(t) - h * Math.cos(t)) / (1 - Math.cos(t));
  let a = al, b = 2 * al;
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (Rth(m) < R) a = m; else b = m; }
  const th = (a + b) / 2;
  const L = Math.max(0, (h * Math.sin(th) - X * (1 - Math.cos(th))) / (1 - Math.cos(th)));
  const pts = [[0, 0]], n = Math.max(12, Math.ceil(R * th / 0.05));
  for (let i = 1; i <= n; i++) { const t = th * i / n; pts.push([R * Math.sin(t), R * (1 - Math.cos(t))]); }
  if (L > 0.01) pts.push([X, h]); else pts[pts.length - 1] = [X, h];
  // rower odbija się wzdłuż cięciwy kół, nie stycznej (Trailism) [Ź]
  let thE = th;
  if (L < WB) {
    const r = Math.min((WB - L) / R, th), t = th - r;
    thE = Math.atan2(h - R * (1 - Math.cos(t)), X - R * Math.sin(t));
  }
  return { dl, h, ug: u, ugMax, al, X, th, thE, R, L, pts };
}

export function ksztaltStolika(e) {
  const nj = najazd(e.dl, e.h, e.ug), xk = Math.max(1, e.blat);
  const drop = Math.min(0.2, 0.4 * nj.h, xk * Math.tan(4 * RAD));
  // zeskok prowadzimy po torze tego, kto dolatuje dokładnie do końca blatu
  const vx = Math.sqrt(G * xk * xk / (2 * (xk * Math.tan(nj.thE) + drop)));
  const vy = vx * Math.tan(nj.thE);
  const land = buildLanding(vx, vy, drop, nj.h, xk, -Math.atan(drop / xk));
  const w = profilSkoczni({
    takeoff: { pts: nj.pts, lip: { x: nj.X, y: nj.h }, Lramp: Math.max(nj.L, 0.3) },
    th: nj.th, drop, xk, type: "table", land, H: nj.h, vApr: 1, v0: 1,
  });
  const pts = [[0, 0], ...w.pts.slice(1, -1)];
  const dlug = nj.X + land.endX;
  pts[pts.length - 1] = [dlug, 0];
  const v0 = Math.hypot(vx, vy);
  return { ...nj, xk, drop, land, pts, dlug, xLipa: nj.X, xKoniecBlatu: nj.X + xk, vx, vLipa: v0, vProj: Math.sqrt(v0 * v0 + 2 * G * nj.h) };
}

export const STROMOSC = {
  lagodna: { nazwa: "Łagodna", kat: 20, g: 1.0 },
  srednia: { nazwa: "Średnia", kat: 25, g: 1.25 },
  stroma:  { nazwa: "Stroma",  kat: 30, g: 1.3 },
};

// v = prędkość NAJSZYBSZEGO ridera u podstawy (m/s) z zapasem 5%. Wolniejsi lądują na blacie.
export function dobierzStolik(v, strom = "lagodna", spadek = 0) {
  const p = STROMOSC[strom], m = liczSkocznie({ vKmh: ogr(kmh(v), 11, 45), kat: p.kat, g: p.g, drop: 0.2, wb: WB });
  const h = Math.max(0.3, zaokr(m.H, 0.05)), skala = h / m.H;
  const X = m.takeoff.lip.x * skala, dl = zaokr(Math.hypot(X, h), 0.05);
  const th = p.kat * RAD, al = Math.asin(h / dl), Xz = dl * Math.cos(al);
  const R = (Xz * Math.sin(th) - h * Math.cos(th)) / (1 - Math.cos(th));
  const e = { typ: "stolik", dl, h, ug: Math.max(0.02, zaokr(R * (1 - Math.cos(al)), 0.01)), blat: 2 };
  const nj = najazd(e.dl, e.h, e.ug);
  // lot nad gruntem opadającym o `spadek` (0,08 = 8%): ścinamy układ, parabola zostaje parabolą
  const abs = Math.atan(Math.tan(nj.thE) - spadek);
  const v2 = Math.max(1, v * v - 2 * G * (nj.h - nj.X * spadek)), vx2 = v2 * Math.cos(abs) ** 2, t = Math.tan(nj.thE);
  let xk = 2;
  for (let i = 0; i < 6; i++) {
    const d = Math.min(0.2, 0.4 * h, xk * Math.tan(4 * RAD));
    xk = vx2 / G * (t + Math.sqrt(t * t + 2 * G * d / vx2));
  }
  e.blat = Math.round(Math.max(1.2, Math.ceil(xk * 10 - 0.3) / 10) * 100) / 100;
  for (const k of ["dl", "h", "ug"]) e[k] = Math.round(e[k] * 100) / 100;
  return e;
}

/* ================= BANDA ================= */
export const BANDA = { rt: 1.0, b: 0.6 };    // przekrój: łuk 1 m + prosta ściana 0,6 m [Z]
export function nachylenieBandy(h) {
  let a = 0, b = 80 * RAD;
  for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (BANDA.rt * (1 - Math.cos(m)) + BANDA.b * Math.sin(m) < h) a = m; else b = m; }
  return (a + b) / 2;
}
export const wysokoscBandy = beta => BANDA.rt * (1 - Math.cos(beta)) + BANDA.b * Math.sin(beta);
export const pochylenie = (v, r) => Math.atan(v * v / (G * r));                    // [F]
export const vMaxBandy = (r, beta, mu = MU) => { const k = beta + Math.atan(mu); return k > 1.5 ? 99 : Math.sqrt(G * r * Math.tan(k)); };
export function dobierzBande(v, kat = 90) {
  const r = Math.max(3, Math.ceil(v * v / G * 2) / 2);
  return { typ: "banda", kat, r, h: Math.round(ogr(wysokoscBandy(pochylenie(v, r)), 0.3, 1.4) * 20) / 20 };
}

/* ================= GARBY ================= */
export const garbK = e => 2 * Math.PI ** 2 * e.h / e.dl ** 2;
// Od–do: punkt materialny kontra rower na dwóch kołach (0,85: pierwsze koło puszcza wcześniej) [F/Z]
export function lekkoNaGarbie(e) {
  const k = garbK(e), w = Math.cos(Math.PI * Math.min(WB / e.dl, 0.49));
  return { punkt: Math.sqrt(G / k), rower: 0.85 * Math.sqrt(G / (k * w)) };
}

/* ================= SKŁADANIE LINII ================= */
export const NAZWY = { prosta: "Prosta", stolik: "Stolik", garby: "Garby", banda: "Banda" };
export const dlugoscElementu = e =>
  e.typ === "prosta" ? e.dl : e.typ === "garby" ? e.n * e.dl : e.typ === "banda" ? Math.abs(e.kat) * RAD * e.r : ksztaltStolika(e).dlug;

const DS = 0.05;
export function zbuduj(proj, teren) {
  const S = [], els = [];
  let s0 = 0, x = proj.start.x, z = proj.start.z, a = proj.start.kat * RAD;
  const dodaj = (s, x, z, a, dy, el, extra) => S.push({ s, x, z, a, dy, el, beta: 0, R: 0, strona: 0, ...extra });
  dodaj(0, x, z, a, 0, 0);
  proj.elementy.forEach((e, i) => {
    const o = { i, e, od: s0, x0: x, z0: z, a0: a };
    if (e.typ === "banda") {
      const zn = Math.sign(e.kat) || 1, kat = Math.abs(e.kat) * RAD, L = kat * e.r;
      const beta = nachylenieBandy(e.h), rampa = Math.min(L * 0.3, 2.5);
      const cx = x - zn * e.r * Math.sin(a), cz = z + zn * e.r * Math.cos(a);   // dodatni kąt = w prawo
      const n = Math.max(6, Math.ceil(L / DS));
      for (let k = 1; k <= n; k++) {
        const l = L * k / n, f = a + zn * l / e.r, t = ogr(Math.min(l, L - l) / rampa, 0, 1), w = t * t * (3 - 2 * t);
        dodaj(s0 + l, cx + zn * e.r * Math.sin(f), cz - zn * e.r * Math.cos(f), f, 0, i, { beta: beta * w, wsp: w, R: e.r, strona: -zn });
      }
      a += zn * kat; const q = S[S.length - 1]; x = q.x; z = q.z; s0 += L;
      Object.assign(o, { dlug: L, beta });
    } else {
      let L, dy, ks = null, pkt = null;
      if (e.typ === "stolik") { ks = ksztaltStolika(e); L = ks.dlug; pkt = ks.pts; }
      else if (e.typ === "garby") { L = e.n * e.dl; dy = l => e.h / 2 * (1 - Math.cos(2 * Math.PI * l / e.dl)); }
      else { L = e.dl; dy = () => 0; }
      const ca = Math.cos(a), sa = Math.sin(a);
      if (pkt) {
        for (let k = 1; k < pkt.length; k++) {           // punkty profilu + zagęszczenie do 5 cm
          const [xa, ya] = pkt[k - 1], [xb, yb] = pkt[k], n = Math.max(1, Math.ceil((xb - xa) / DS - 1e-6));
          for (let j = 1; j <= n; j++) {
            const l = xa + (xb - xa) * j / n; if (xb - xa < 1e-6) continue;
            dodaj(s0 + l, x + ca * l, z + sa * l, a, ya + (yb - ya) * j / n, i);
          }
        }
      } else {
        const n = Math.max(1, Math.ceil(L / DS));
        for (let k = 1; k <= n; k++) { const l = L * k / n; dodaj(s0 + l, x + ca * l, z + sa * l, a, dy(l), i); }
      }
      x += ca * L; z += sa * L; s0 += L;
      Object.assign(o, { dlug: L, ks });
      if (ks) o.sLipa = o.od + ks.xLipa;
    }
    Object.assign(o, { do: s0, x1: x, z1: z, a1: a });
    els.push(o);
  });
  podloze(S, teren);
  if (proj.rowno) {                          // równa płyta: średni poziom gruntu pod linią
    const sr = S.reduce((s, p) => s + p.grunt, 0) / S.length;
    for (const p of S) { p.grunt = sr; p.y = sr + p.dy; }
  }
  for (const o of els) {
    const p = naS(S, o.od), k = naS(S, o.do);
    o.spadek = o.dlug > 0 ? (p.grunt - k.grunt) / o.dlug : 0;       // + = w dół
  }
  return { S, els, dlug: s0, koniec: { x, z, a }, teren, szer: proj.szer };
}

// Grunt pod osią: teren wygładzony wzdłuż jazdy (σ = 2 m), żeby kretowisko nie wchodziło w profil
function podloze(S, teren) {
  const L = S[S.length - 1].s, k = 0.5, A = S[0], B = S[S.length - 1], pas = 6;
  const n = Math.ceil((L + 2 * pas) / k), sur = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const s = -pas + i * k;
    let x, z;
    if (s <= 0) { x = A.x + Math.cos(A.a) * s; z = A.z + Math.sin(A.a) * s; }
    else if (s >= L) { x = B.x + Math.cos(B.a) * (s - L); z = B.z + Math.sin(B.a) * (s - L); }
    else { while (S[j + 1].s < s) j++; const t = (s - S[j].s) / (S[j + 1].s - S[j].s || 1); x = S[j].x + (S[j + 1].x - S[j].x) * t; z = S[j].z + (S[j + 1].z - S[j].z) * t; }
    sur.push(teren.h(x, z));
  }
  const g = sur.map((_, i) => {
    let a = 0, w = 0;
    for (let d = -12; d <= 12; d++) { const q = i + d; if (q < 0 || q > n) continue; const c = Math.exp(-d * d * k * k / 8); a += c * sur[q]; w += c; }
    return a / w;
  });
  // na brzegach okno jest niesymetryczne; pas 6 m = 3σ trzyma błąd poza linią
  for (const p of S) {
    const u = (p.s + pas) / k, i = Math.min(u | 0, n - 1), f = u - i;
    const p0 = g[Math.max(0, i - 1)], p1 = g[i], p2 = g[i + 1], p3 = g[Math.min(n, i + 2)];   // Catmull-Rom: gładko
    p.grunt = p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
    p.y = p.grunt + p.dy;
  }
}

export function naS(S, s) {
  let a = 0, b = S.length - 1;
  if (s <= S[0].s) return S[0];
  if (s >= S[b].s) return S[b];
  while (b - a > 1) { const m = (a + b) >> 1; if (S[m].s <= s) a = m; else b = m; }
  const p = S[a], q = S[b], t = (s - p.s) / (q.s - p.s || 1), l = k => p[k] + (q[k] - p[k]) * t;
  return { ...q, s, x: l("x"), z: l("z"), y: l("y"), grunt: l("grunt"), dy: l("dy"), beta: l("beta"), i: a };
}

/* ================= PRZEJAZD ================= */
// d(v²)/ds = −2g·sinθ − 2·Crr·n − (ρCdA/m)v² − strata na bandzie; lot bez oporu;
// lądowanie zabiera składową prostopadłą: v² −= 2g·EFH [F]
export function przejazd(linia, rider, vStart, pompuje = false) {
  const { S, els } = linia, V = new Float64Array(S.length).fill(NaN);
  const B = RO * rider.cda / rider.m, loty = [];
  let v2 = vStart * vStart, i = 0, stop = null;
  V[0] = vStart;
  const lipy = new Map();
  for (const o of els) if (o.ks) { let k = 0; while (k < S.length - 1 && S[k].s < o.sLipa - 1e-3) k++; lipy.set(k, o); }
  const kat = k => { const a = S[Math.max(0, k - 2)], b = S[Math.min(S.length - 1, k + 2)]; return Math.atan2(b.y - a.y, b.s - a.s); };
  while (i < S.length - 1) {
    const o = lipy.get(i);
    if (o) {
      const L = lot(linia, o, i, Math.sqrt(v2));
      // zapas: ten sam rider wjeżdża o 5% szybciej
      const vp = V[Math.max(0, S.findIndex(p => p.s >= o.od))] || 0;
      const Z = lot(linia, o, i, Math.sqrt(v2 + 0.1025 * vp * vp));
      loty.push({ ...L, o, zapas: Z.poza ? 9 : Z.efh });
      if (L.poza) { stop = { s: S[S.length - 1].s, powod: "poza" }; break; }
      for (let k = i + 1; k <= L.k; k++) V[k] = Math.sqrt(Math.max(0, v2 - 2 * G * (L.tor(S[k].s) - S[i].y)));
      v2 = Math.max(0.5, L.v2 - 2 * G * L.efh); i = L.k; V[i] = Math.sqrt(v2);
      continue;
    }
    const zm = S[i + 1].el !== S[i].el || i === 0 ? els[S[i + 1].el]?.e.vZm : 0;
    if (zm) { v2 = (zm / 3.6 * (1 + (rider.start - 1) * 0.5)) ** 2; V[i] = Math.sqrt(v2); }   // pomiar wygrywa z modelem
    const p = S[i], q = S[i + 1], dsP = q.s - p.s, dy = q.y - p.y, ds = Math.hypot(dsP, dy);
    if (ds < 1e-9) { V[i + 1] = V[i]; i++; continue; }
    const kr = i > 0 ? ogr((kat(i + 1) - kat(i)) / ds, -2, 2) : 0;
    let n = Math.max(0, G * dsP / ds + kr * v2), sc = 0;
    if (p.R) {
      const f = Math.atan(v2 / (G * p.R)); n = Math.hypot(G, v2 / p.R);
      sc = n * Math.sin(Math.max(0, f - p.beta)) * 0.03;
    }
    v2 = (v2 - 2 * (rider.crr * n + sc) * ds) * Math.exp(-B * ds) - 2 * G * dy;
    const el = els[q.el];
    if (pompuje && el && el.e.typ === "garby") {           // ruch 10 cm, 2 W/kg [Z]
      const e = el.e, ac = Math.max(0, v2) * garbK(e) * Math.cos(Math.PI * Math.min(WB / e.dl, 0.49));
      v2 += 2 * Math.min(0.2 * Math.min(ac, G), 2 * e.dl / Math.max(1, Math.sqrt(Math.max(1, v2)))) * dsP / e.dl;
    }
    if (v2 < 1) { stop = { s: p.s, powod: "staje", el: p.el }; break; }
    i++; V[i] = Math.sqrt(v2);
  }
  return { V, loty, stop, rider };
}

function lot(linia, o, i, v) {
  const { S } = linia, p = S[i], ks = o.ks;
  // kąt względem poziomu = kąt zbudowany minus spadek gruntu pod lipą
  const a = S[Math.max(0, i - 24)], sp = (a.grunt - p.grunt) / (p.s - a.s || 1);
  const th = Math.atan(Math.tan(ks.thE) - sp), vx = v * Math.cos(th), vy = v * Math.sin(th);
  const tor = s => { const d = s - p.s; return p.y + d * vy / vx - G * d * d / (2 * vx * vx); };
  let k = i + 1;
  while (k < S.length && (S[k].s - p.s < 0.12 || tor(S[k].s) > S[k].y)) k++;
  if (k >= S.length) return { v, vx, vy, tor, poza: true, s0: p.s, s1: S[S.length - 1].s, efh: NaN };
  const x = S[k].s - p.s, vyl = vy - G * x / vx, v2 = vx * vx + vyl * vyl;
  const b = S[k - 1], c = S[Math.min(S.length - 1, k + 1)], pow = Math.atan2(c.y - b.y, c.s - b.s);
  const efh = v2 * Math.sin(Math.atan2(vyl, vx) - pow) ** 2 / (2 * G);
  const szczyt = Math.max(0, vy) ** 2 / (2 * G);
  const gdzie = x <= ks.xk + 0.05 ? "blat" : x < ks.land.endX - 0.05 ? "zeskok" : "za";
  return { v, vx, vy, tor, k, x, s0: p.s, s1: S[k].s, y1: S[k].y, efh, v2, szczyt, gdzie };
}

export function przejazdy(linia, proj) {
  return RIDERZY.map(r => przejazd(linia, r, proj.v0 / 3.6 * r.start, !!proj.pompuje));
}
export const vNa = (linia, pr, s) => { const q = naS(linia.S, s), i = q.i ?? (s <= 0 ? 0 : linia.S.length - 1); return pr.V[i]; };

/* ================= WERDYKTY ================= */
// Zawsze liczone dla najgorszego z trzech riderów. Progi [Z] są nasze — patrz docs/tor-3d.md.
const calk = v => Math.round(kmh(v));
const n1 = (v, d = 1) => v.toFixed(d).replace(".", ",");
export function werdykt(linia, pr, i) {
  const o = linia.els[i], e = o.e, W = [];
  const dodaj = (p, t) => W.push({ p, t });
  const [wol, sre, szy] = pr, v = pr.map(p => vNa(linia, p, o.od));
  const dojazd = pr.map(p => !(p.stop && p.stop.s < o.od));
  if (!dojazd[2]) return wynik([{ p: 2, t: "Nikt tu nie dojedzie. Linia traci prędkość wcześniej." }], v);
  if (!dojazd[1]) dodaj(proj_pompa(linia) ? 1 : 2, "Średni rider tu nie dojedzie bez pedałowania.");
  else if (!dojazd[0]) dodaj(1, "Wolny rider tu nie dojedzie bez pedałowania.");

  if (e.typ === "stolik") {
    const L = pr.map(p => p.loty.find(l => l.o === o)), F = L[2], M = L[1], ks = o.ks;
    pr.forEach((p, k) => { if (dojazd[k] && !L[k]) dodaj(k === 0 ? 1 : 2, `${["Wolny", "Średni", "Szybki"][k]} rider nie podjedzie na lipę.`); });
    const naj = L.filter(Boolean).filter(l => !l.poza).sort((a, b) => b.efh - a.efh)[0];
    if (F?.poza || F?.gdzie === "za") dodaj(2, "Szybki rider przeleci cały zeskok i spadnie na płaskie. Wydłuż blat albo dobierz do prędkości.");
    if (naj && naj.efh > 1.5) dodaj(2, `Twarde lądowanie: jak upadek z ${n1(naj.efh)} m. To ponad granicę 1,5 m.`);
    else if (naj && naj.efh > 1.0) dodaj(2, `Twarde lądowanie: jak upadek z ${n1(naj.efh)} m. To nie jest hopka rodzinna.`);
    else if (naj && naj.efh > 0.6) dodaj(1, `Czuć lądowanie: jak upadek z ${n1(naj.efh)} m.`);
    else if (F && F.zapas > 1.0) dodaj(1, "Mało zapasu: przy prędkości o 5% większej szybki rider ląduje twardo. Wydłuż blat.");
    const kat = ks.th / RAD;
    if (kat > 45) dodaj(2, `Lipa ${Math.round(kat)}° wyrzuca w górę. To hopka dla zaawansowanych.`);
    else if (kat > 30.5) dodaj(1, `Lipa ${Math.round(kat)}° jest stroma jak na początkujących.`);
    const g = Number.isFinite(v[2]) ? v[2] ** 2 / (ks.R * G) : 0;
    if (g > 2) dodaj(2, `Najazd dobije zawieszenie: +${n1(g)} g dla szybkiego. Daj mniejsze ugięcie albo dłuższy najazd.`);
    else if (g > 1.5) dodaj(1, `Najazd mocno dociska: +${n1(g)} g dla szybkiego.`);
    if (F && !F.poza && F.gdzie !== "za" && M && naj.efh <= 0.6)
      dodaj(0, F.gdzie === "blat" ? "Wszyscy lądują na blacie, miękko." : "Szybki trafia w zeskok, wolniejsi siadają na blacie.");
    // rozbieg po lądowaniu
    const nast = linia.els.slice(i + 1).find(q => q.e.typ !== "prosta");
    if (nast && F && !F.poza) {
      const t = (nast.od - o.do) / Math.max(1, Math.sqrt(F.v2));
      if (t < 0.6) dodaj(1, "Za mało miejsca po lądowaniu. Daj prostą przed następnym elementem.");
    }
  }
  if (e.typ === "garby") {
    const c = lekkoNaGarbie(e), vm = Math.max(...pr.map(p => maxNa(linia, p, o)));
    if (vm > c.rower) dodaj(1, `Szybki rider (${calk(vm)} km/h) może odrywać koła na szczytach. Wydłuż garby albo je obniż.`);
    else if (vm > c.punkt) dodaj(0, `Od ok. ${calk(c.punkt)} km/h rower robi się lekki na szczytach. Taki urok garbów.`);
    if (e.dl / e.h < 7) dodaj(1, `Garby są szpiczaste: ${n1(e.dl / e.h, 0)} : 1. Łagodne mają około 10 : 1.`);
    if (e.dl / WB < 2.3) dodaj(1, "Garby są krótsze niż dwa rowery. Dobre tylko dla małych kół.");
    if (!W.length) dodaj(0, "Płynne garby, da się je pompować i przejechać na luzie.");
  }
  if (e.typ === "banda") {
    const vw = maxNa(linia, szy, o), f = pochylenie(vw, e.r), g = Math.hypot(1, vw * vw / (e.r * G)), vm = vMaxBandy(e.r, o.beta);
    if (vw > vm) dodaj(2, `Banda za niska: trzyma do ok. ${calk(vm)} km/h, a szybki wjedzie z ${calk(vw)}. Podnieś ją albo zwiększ promień.`);
    else if (vw > vMaxBandy(e.r, o.beta, MU_MOKRO)) dodaj(1, "Na mokrym szybki rider może się tu uślizgnąć. Podnieś bandę.");
    if (g > 1.8) dodaj(2, `Za ciasno: ${n1(g)} g w zakręcie dla szybkiego. Zwiększ promień.`);
    else if (g > 1.45) dodaj(1, `Mocno wciska w siodło: ${n1(g)} g dla szybkiego.`);
    if (e.r < 2.4) dodaj(1, "Promień poniżej 2,4 m jest za ciasny na linię rodzinną.");
    if (!W.length) dodaj(0, `Banda trzyma do ok. ${Math.min(60, calk(vMaxBandy(e.r, o.beta, MU_MOKRO)))} km/h, także na śliskim.`);
  }
  if (e.typ === "prosta") {
    const vk = pr.map(p => vNa(linia, p, o.do)), d = kmh(vk[1] - v[1]);
    if (Math.max(...vk.filter(Number.isFinite), 0) > 40 / 3.6) dodaj(1, "Robi się szybko jak na linię rodzinną. Rozważ bandę albo garby.");
    if (!W.length && Number.isFinite(d)) dodaj(0, Math.abs(d) < 1 ? "Prędkość się trzyma." : d > 0 ? `Rozpędza o ok. ${Math.round(d)} km/h.` : `Zwalnia o ok. ${Math.round(-d)} km/h.`);
  }
  return wynik(W, v);
}
const proj_pompa = l => !!l.pompuje;
const maxNa = (linia, p, o) => { let m = 0; linia.S.forEach((q, k) => { if (q.s >= o.od && q.s <= o.do && p.V[k] > m) m = p.V[k]; }); return m; };
function wynik(W, v) {
  W.sort((a, b) => b.p - a.p);
  return { poziom: W[0]?.p ?? 0, zdanie: W[0]?.t ?? "", reszta: W.slice(1).filter(w => w.p > 0).map(w => w.t), v };
}

/* ================= PRZEKRÓJ, ZIEMIA ================= */
export const SKARPA = 1.25;                  // skarpa 1 : 1,25 (ok. 39°)
// punkty przekroju [odsunięcie w prawo, wysokość nad osią]; stała liczba punktów
export function przekroj(p, szer) {
  const N = 12, out = [], w = szer / 2;
  for (let i = 0; i <= N; i++) out.push([-w + szer * i / N, 0]);
  if (p.beta > 1e-4) {                       // ściana po stronie zewnętrznej (p.strona: +1 = prawa)
    const b = p.beta, luk = 7, sc = [];
    for (let i = 1; i <= luk; i++) { const t = b * i / luk; sc.push([BANDA.rt * Math.sin(t), BANDA.rt * (1 - Math.cos(t))]); }
    const [ex, ey] = sc[luk - 1];
    sc.push([ex + BANDA.b * Math.cos(b), ey + BANDA.b * Math.sin(b)]);
    const pl = [];                           // wewnątrz: płasko, na zewnątrz: ściana
    for (let i = 0; i <= 4; i++) pl.push([-w + w * i / 4, 0]);
    const f = [...pl, ...sc], k = p.wsp;     // 13 punktów
    for (let i = 0; i <= N; i++) {
      const j = p.strona > 0 ? i : N - i, q = f[i], m = p.strona > 0 ? 1 : -1;
      out[j] = [out[j][0] * (1 - k) + m * q[0] * k, out[j][1] * (1 - k) + q[1] * k];
    }
  }
  return out;
}
// skarpa od krawędzi korony do terenu; zwraca punkt styku
export function stopa(teren, p, off, h, str) {
  const nx = -Math.sin(p.a), nz = Math.cos(p.a), y = p.y + h;
  const T = d => teren.h(p.x + nx * (off + str * d), p.z + nz * (off + str * d));
  const r0 = y - T(0), zn = r0 >= 0 ? 1 : -1;
  let d = 0;
  for (let k = 0; k < 14; k++) { const n = Math.abs(r0) < 1e-3 ? 0 : Math.max(0, zn * (y - T(d))) * SKARPA; if (Math.abs(n - d) < 0.005) { d = n; break; } d = d + 0.7 * (n - d); if (d > 12) { d = 12; break; } }
  return { off: off + str * d, y: T(d) - p.y, nasyp: zn > 0 };
}

// objętości [m³] nasypu i wykopu względem prawdziwego terenu, na element
export function ziemia(linia) {
  const { S, els, teren, szer } = linia, w = els.map(() => ({ nasyp: 0, wykop: 0 }));
  let ost = 0;
  for (let k = 1; k < S.length; k++) {
    if (S[k].s - ost < 0.2 && k < S.length - 1) continue;
    const p = S[k], ds = p.s - ost; ost = p.s;
    const pr = przekroj(p, szer), A = pr[0], B = pr[pr.length - 1];
    const l = stopa(teren, p, A[0], A[1], -1), r = stopa(teren, p, B[0], B[1], 1);
    const pk = [[l.off, l.y], ...pr, [r.off, r.y]], nx = -Math.sin(p.a), nz = Math.cos(p.a);
    let na = 0, wy = 0;
    for (let j = 1; j < pk.length; j++) {
      const [a, ha] = pk[j - 1], [b, hb] = pk[j], n = Math.max(1, Math.ceil((b - a) / 0.3)), dx = (b - a) / n;
      for (let q = 0; q < n; q++) {
        const u = a + dx * (q + 0.5), h = ha + (hb - ha) * (q + 0.5) / n;
        const d = p.y + h - teren.h(p.x + nx * u, p.z + nz * u);
        const jak = p.R ? Math.max(0.1, 1 + (p.strona > 0 ? 1 : -1) * u / p.R) : 1;     // łuk: zewnętrzna dłuższa
        if (d > 0) na += d * dx * jak; else wy -= d * dx * jak;
      }
    }
    w[p.el].nasyp += na * ds; w[p.el].wykop += wy * ds;
  }
  return w;
}
