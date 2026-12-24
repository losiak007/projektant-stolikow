// Cała linia: łańcuch elementów na terenie → kształt w 3D, przejazd trzech riderów, werdykty.
// Konwencje: s = odległość W PLANIE wzdłuż osi [m], y = wysokość, x/z = plan (z = południe).
// Oznaczenia pewności: [Ź] źródło rowerowe, [F] czysta fizyka, [Z] nasze założenie.
import { G, liczSkocznie, buildLanding, profilSkoczni } from "./skocznia.js";

export { G };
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

/* ---------- granice wymiarów: jedne dla pól, „Dobierz” i linków ---------- */
export const LIMITY = {
  prosta: { dl: [0.5, 100] },
  stolik: { dl: [1, 7], h: [0.2, 2.5], ug: [0, 0.8], blat: [1, 12] },
  garby: { n: [1, 15], dl: [1.5, 8], h: [0.1, 1] },
  banda: { kat: [-270, 270], r: [1.8, 20], h: [0.1, 1.4] },   // przekrój bandy kończy się na 1,42 m
};
const DOMYSLNE = { prosta: { dl: 6 }, stolik: { dl: 2.5, h: 0.6, ug: 0.1, blat: 2 }, garby: { n: 3, dl: 3, h: 0.3 }, banda: { kat: 90, r: 4, h: 0.7 } };
export function przytnij(e) {
  const typ = Object.hasOwn(LIMITY, e?.typ) ? e.typ : "prosta", w = { typ };
  for (const [k, [a, b]] of Object.entries(LIMITY[typ])) {
    const v = e?.[k] == null || e[k] === "" || !Number.isFinite(+e[k]) ? DOMYSLNE[typ][k] : +e[k];
    w[k] = Math.round(ogr(v, a, b) * 1000) / 1000;
  }
  if (typ === "garby") w.n = Math.round(w.n);
  if (typ === "banda" && Math.abs(w.kat) < 15) w.kat = (Math.sign(w.kat) || 1) * 15;
  if (typ === "stolik") {
    const dol = v => Math.floor(v * 100 + 1e-6) / 100;
    w.h = Math.min(w.h, dol(w.dl * 0.6)); w.ug = Math.min(w.ug, dol(najazd(w.dl, w.h, 9).ugMax));
  }
  if (typ === "stolik" && e?.rk != null && e.rk !== "" && Number.isFinite(+e.rk)) { const [a, b] = granicaRk(w); w.rk = Math.round(ogr(+e.rk, a, b) * 100) / 100; }
  if (+e?.vZm > 0) w.vZm = ogr(+e.vZm, 3, 60);
  return w;
}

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

// Koniec blatu względem lipy (rk): brak = zwykły stolik, blat lekko opada; plus = step-up, minus = step-down.
const opadBlatu = (h, xk) => Math.min(0.2, 0.4 * h, xk * Math.tan(4 * RAD));
const KNUCKLE = 0.25;                        // koniec blatu co najmniej tyle nad gruntem, inaczej nie ma zeskoku [Z]
export function granicaRk(e) {
  const nj = najazd(e.dl, e.h, e.ug), c = v => Math.floor(v * 100 + 1e-6) / 100;
  return [-c(Math.max(nj.h - KNUCKLE, opadBlatu(nj.h, e.blat))), c(0.3 * e.blat * Math.tan(nj.thE))];   // w górę: lądowanie już po szczycie lotu
}
export function ksztaltStolika(e) {
  const nj = najazd(e.dl, e.h, e.ug), xk = Math.max(1, e.blat);
  const drop = e.rk != null ? -e.rk : opadBlatu(nj.h, xk);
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
  for (let i = 1; i < pts.length - 1;) if (pts[i][0] >= dlug - 1e-6 || pts[i][0] <= pts[i - 1][0]) pts.splice(i, 1); else i++;
  const v0 = Math.hypot(vx, vy);
  return { ...nj, xk, drop, land, pts, dlug, xLipa: nj.X, xKoniecBlatu: nj.X + xk, vx, vLipa: v0, vProj: Math.sqrt(v0 * v0 + 2 * G * nj.h) };
}

export const STROMOSC = {
  lagodna: { nazwa: "Łagodna", kat: 20, g: 1.0 },
  srednia: { nazwa: "Średnia", kat: 25, g: 1.25 },
  stroma:  { nazwa: "Stroma",  kat: 30, g: 1.3 },
};

// v = prędkość NAJSZYBSZEGO ridera u podstawy (m/s) z zapasem 5%. Wolniejsi lądują na blacie.
export function dobierzStolik(v, strom = "lagodna", spadek = 0, rk = null) {
  const p = STROMOSC[strom] ?? strom, m = liczSkocznie({ vKmh: ogr(kmh(v), 11, 45), kat: p.kat, g: p.g, drop: 0.2, wb: WB });
  const h = Math.max(0.3, zaokr(m.H, 0.05), rk < 0 ? KNUCKLE - rk : 0), skala = h / m.H;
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
    if (rk > 0) e.rk = Math.min(rk, Math.floor(60 * vx2 * t * t / (2 * G)) / 100); else if (rk != null) e.rk = rk;   // step-up: najwyżej 60% szczytu lotu
    const d = e.rk != null ? -e.rk : opadBlatu(h, xk);
    xk = vx2 / G * (t + Math.sqrt(t * t + 2 * G * d / vx2));
  }
  e.blat = Math.round(Math.max(1.2, Math.ceil(xk * 10 - 0.3) / 10) * 100) / 100;
  for (const k of ["dl", "h", "ug"]) e[k] = Math.round(e[k] * 100) / 100;
  return przytnij(e);
}

// Dobór w linii: liczy hopkę, pyta werdykt i jeśli ma uwagi, kładzie lipę, aż przestanie.
// Zwraca najlepszą znalezioną; `zmiana` mówi, że zeszliśmy z wybranej stromości.
export function dobierzWLinii(proj, teren, i, strom = "lagodna") {
  const stary = proj.elementy[i], vZm = stary?.vZm ? { vZm: stary.vZm } : {};
  const z = e => { const q = { ...proj, elementy: proj.elementy.with(i, e) }, l = zbuduj(q, teren); return { l, pr: przejazdy(l, q) }; };
  const pusty = z({ typ: "prosta", dl: 6, ...vZm }), o = pusty.l.els[i];
  const vs = pusty.pr.map(p => vNa(pusty.l, p, o.od)), v = [vs[2], vs[1], vs[0]].find(Number.isFinite) || proj.v0 / 3.6;
  const sp = ogr(o.spadek, -0.12, 0.15), p = STROMOSC[strom]; let naj = null;
  // drugi obieg: ciaśniejszy łuk (do 1,5 g), czyli niższa lipa przy tym samym kącie
  szukaj: for (const g of [p.g, 1.5]) for (let kat = p.kat; kat >= 10; kat -= kat > 14 ? 3 : 2) {
    const e = { ...dobierzStolik(v * 1.05, { kat, g }, sp, stary?.rk ?? null), ...vZm }, { l, pr } = z(e), w = werdykt(l, pr, i);
    if (!naj || w.dob < naj.w.dob || (w.dob === naj.w.dob && w.ileDob < naj.w.ileDob)) naj = { e, w, kat: Math.round(l.els[i].ks.th / RAD), zmiana: kat !== p.kat || g !== p.g };
    if (w.dob === 0) break szukaj;
  }
  return naj;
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
// Progi z wytycznych, zebrane w docs/literatura.md
export const PROGI = {
  promien: 4, promienPump: 2.5,              // oś łuku: Tyrol, trasa zielona; pumptrack: Gryzonia [Ź]
  zaBanda: 10,                               // m do następnego elementu, Tyrol, zielona i niebieska [Ź]
  doLipy: 7,                                 // m od końca zeskoku do lipy, IMBA Canada podaje 6,7–7,9 [Ź]
  czuc: 0.3,                                 // m, od kiedy mówimy „czuć lądowanie” [Z] na podstawie Phillips 2015
};
export function dobierzBande(v, kat = 90, pump = false) {
  const r = Math.max(pump ? 3 : PROGI.promien, Math.ceil(v * v * 1.1 / G * 2) / 2);      // zapas 5% prędkości, ok. 1,4 g
  return przytnij({ typ: "banda", kat, r, h: Math.round(ogr(wysokoscBandy(pochylenie(v, Math.min(r, 20))), 0.3, 1.4) * 20) / 20 });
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
export const nazwaEl = e => e.typ === "stolik" && e.rk > 0.02 ? "Step-up" : e.typ === "stolik" && e.rk < -0.2 ? "Step-down" : NAZWY[e.typ];
export const dlugoscElementu = e =>
  e.typ === "prosta" ? e.dl : e.typ === "garby" ? e.n * e.dl : e.typ === "banda" ? Math.abs(e.kat) * RAD * e.r : ksztaltStolika(e).dlug;

const DS = 0.05;
export function zbuduj(proj, teren) {
  const S = [], els = [];
  let s0 = 0, x = proj.start.x, z = proj.start.z, a = proj.start.kat * RAD;
  const dodaj = (s, x, z, a, dy, el, extra) => S.push({ s, x, z, a, dy, el, beta: 0, wsp: 0, R: 0, Rw: 0, strona: 0, ...extra });
  // ostatnia stacja elementu leży dokładnie na jego końcu (inaczej zaokrąglenie gubi pomiar prędkości)
  const domknij = () => { S[S.length - 1].s = s0; };
  dodaj(0, x, z, a, 0, 0);
  proj.elementy.forEach((e, i) => {
    const o = { i, e, od: s0, x0: x, z0: z, a0: a };
    if (e.typ === "banda") {
      const zn = Math.sign(e.kat) || 1, kat = Math.abs(e.kat) * RAD, L = kat * e.r;
      const beta = nachylenieBandy(e.h);
      const cx = x - zn * e.r * Math.sin(a), cz = z + zn * e.r * Math.cos(a);   // dodatni kąt = w prawo
      const n = Math.max(6, Math.ceil(L / DS));
      for (let k = 1; k <= n; k++) {
        const l = L * k / n, f = a + zn * l / e.r;
        dodaj(s0 + l, cx + zn * e.r * Math.sin(f), cz - zn * e.r * Math.cos(f), f, 0, i, { R: e.r, strona: -zn });
      }
      a += zn * kat; const q = S[S.length - 1]; x = q.x; z = q.z; s0 += L; domknij();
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
      x += ca * L; z += sa * L; s0 += L; domknij();
      Object.assign(o, { dlug: L, ks });
      if (ks) o.sLipa = o.od + ks.xLipa;
    }
    Object.assign(o, { do: s0, x1: x, z1: z, a1: a });
    els.push(o);
  });
  const petla = els.length > 1 && Math.hypot(x - proj.start.x, z - proj.start.z) < 0.3 && Math.cos(a - proj.start.kat * RAD) > 0.98;
  scianyBand(S, els, petla ? s0 : 0);
  podloze(S, teren);
  for (const o of els) o.spadekTerenu = o.dlug > 0 ? (naS(S, o.od).grunt - naS(S, o.do).grunt) / o.dlug : 0;
  if (proj.rowno) {                          // równa płyta: średni poziom gruntu pod linią
    const sr = S.reduce((s, p) => s + p.grunt, 0) / S.length;
    for (const p of S) { p.grunt = sr; p.y = sr + p.dy; }
  }
  for (const o of els) {
    const p = naS(S, o.od), k = naS(S, o.do);
    o.spadek = o.dlug > 0 ? (p.grunt - k.grunt) / o.dlug : 0;       // + = w dół
    o.poza = false;
  }
  if (teren.bokX) { const g = teren.bokX / 2 - 1, gz = teren.bokZ / 2 - 1; for (const p of S) if (Math.abs(p.x) > g || Math.abs(p.z) > gz) els[p.el] && (els[p.el].poza = true); }
  return { S, els, dlug: s0, koniec: { x, z, a }, teren, szer: proj.szer, petla, rowno: !!proj.rowno, pompuje: !!proj.pompuje };
}

// Ściana bandy rośnie na 2,5 m. Jeśli przed łukiem (i za nim) jest prosta albo garby, robi to tam,
// żeby w łuk wjeżdżać już na pełną ścianę. Czego brakuje, dorasta w samym łuku.
export const ROZBIEG_BANDY = 2.5;
function scianyBand(S, els, obw) {           // obw > 0: zamknięta pętla o tej długości, koniec sąsiaduje z początkiem
  const n = els.length, obok = k => els[k] ?? (obw ? els[(k + n) % n] : null);
  const miejsce = q => q && (q.e.typ === "prosta" || q.e.typ === "garby") ? Math.min(ROZBIEG_BANDY, q.dlug / 2) : 0;
  els.forEach((o, j) => {
    if (o.e.typ !== "banda") return;
    const L = o.dlug, zn = Math.sign(o.e.kat) || 1, a = miejsce(obok(j - 1)), b = miejsce(obok(j + 1));
    const wa = Math.min(ROZBIEG_BANDY - a, 0.3 * L), wb = Math.min(ROZBIEG_BANDY - b, 0.3 * L);
    Object.assign(o, { przed: a, za: b });
    for (const p of S) for (const prz of obw ? [0, obw, -obw] : [0]) {
      const d = p.s - o.od + prz; if (d < -a || d > L + b || (p.el !== j && !a && d <= 0) || (p.el !== j && d > 0 && !b)) continue;
      const t = ogr(Math.min((d + a) / (a + wa), (L + b - d) / (b + wb)), 0, 1), w = t * t * (3 - 2 * t);
      if (w > 0) Object.assign(p, { beta: o.beta * w, wsp: w, strona: -zn, Rw: o.e.r, banda: j });
    }
  });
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
  return { ...q, s, x: l("x"), z: l("z"), y: l("y"), grunt: l("grunt"), dy: l("dy"), beta: l("beta"), wsp: l("wsp"), i: a };
}

/* ================= PRZEJAZD ================= */
// d(v²)/ds = −2g·sinθ − 2·Crr·n − (ρCdA/m)v² − strata na bandzie; lot bez oporu;
// lądowanie zabiera składową prostopadłą: v² −= 2g·EFH [F]
export function przejazd(linia, rider, vStart, pompuje = false) {
  const { S, els } = linia, V = new Float64Array(S.length).fill(NaN);
  const B = RO * rider.cda / rider.m, loty = [];
  let v2 = vStart * vStart, i = 0, zmierzony = -1;
  const stopy = [];                          // gdzie rider staje i skąd (zmierzona prędkość) rusza dalej
  V[0] = vStart;
  const pomiar = j => (zmierzony = j, v2 = (els[j].e.vZm / 3.6 * (1 + (rider.start - 1) * 0.5)) ** 2);
  // po postoju wznawiamy od następnego elementu ze zmierzoną prędkością
  const dalej = (s, powod) => {
    const el = S[Math.min(i + 1, S.length - 1)].el, n = els.find(o => o.i > el && o.e.vZm);
    stopy.push({ s, powod, do: n ? n.od : Infinity }); if (!n) return false;
    i = S.findIndex(p => p.s >= n.od - 1e-9); return true;
  };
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
      if (L.poza) { stopy.push({ s: S[S.length - 1].s, powod: "poza", do: Infinity }); break; }
      for (let k = i + 1; k <= L.k; k++) V[k] = Math.sqrt(Math.max(0, v2 - 2 * G * (L.tor(S[k].s) - S[i].y)));
      v2 = Math.max(0.5, L.v2 - 2 * G * L.efh); i = L.k; V[i] = Math.sqrt(v2);
      continue;
    }
    const el1 = S[i + 1].el;
    if (el1 !== zmierzony && els[el1]?.e.vZm) { pomiar(el1); V[i] = Math.sqrt(v2); }   // pomiar wygrywa z modelem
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
    if (v2 < 1) { if (dalej(p.s, "staje")) continue; break; }
    i++; V[i] = Math.sqrt(v2);
  }
  return { V, loty, stopy, rider };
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
  const dodaj = (p, t, lek = false) => W.push({ p, t, lek });      // lek: sama informacja, „Dobierz” jej nie omija
  const [wol, sre, szy] = pr, v = pr.map(p => vNa(linia, p, o.od));
  const dojazd = pr.map(p => !p.stopy.some(q => q.s < o.od - 1e-9 && o.od < q.do - 1e-9));
  if (o.poza) dodaj(2, "Wychodzi poza wczytany teren. Wysokości są tu zmyślone. Przesuń linię.");
  if (!dojazd[2]) return wynik([...W, { p: 2, t: "Nikt tu nie dojedzie. Linia traci prędkość wcześniej." }], v);
  if (!dojazd[1]) dodaj(linia.pompuje ? 1 : 2, "Średni rider tu nie dojedzie bez pedałowania.");
  else if (!dojazd[0]) dodaj(1, "Wolny rider tu nie dojedzie bez pedałowania.");

  // staje w środku elementu: mówimy o najszybszym z tych, co stają. Na końcowej prostej to tylko uwaga.
  const wybieg = e.typ === "prosta" && i === linia.els.length - 1;
  for (const k of [2, 1, 0]) {
    const q = dojazd[k] && pr[k].stopy.find(q => q.powod === "staje" && q.s >= o.od - 1e-9 && q.s < o.do - 1e-9);
    if (!q || (e.typ === "stolik" && !pr[k].loty.some(l => l.o === o))) continue;
    dodaj(k === 0 || wybieg || (linia.pompuje && k === 1) ? 1 : 2, `${KTO[k]} rider staje tu po ok. ${n1(q.s - o.od, 0)} m.`); break;
  }

  if (e.typ === "stolik") {
    const L = pr.map(p => p.loty.find(l => l.o === o)), F = L[2], M = L[1], ks = o.ks;
    pr.forEach((p, k) => { if (dojazd[k] && !L[k]) dodaj(k === 0 ? 1 : 2, `${KTO[k]} rider nie podjedzie na lipę.`); });
    const naj = L.filter(Boolean).filter(l => !l.poza).sort((a, b) => b.efh - a.efh)[0];
    if (F?.poza || F?.gdzie === "za") dodaj(2, "Szybki rider przeleci cały zeskok i spadnie na płaskie. Wydłuż blat albo dobierz do prędkości.");
    if (naj && naj.efh > 1.5) dodaj(2, `Twarde lądowanie: jak upadek z ${n1(naj.efh)} m. To ponad granicę 1,5 m.`);
    else if (naj && naj.efh > 1.0) dodaj(2, `Twarde lądowanie: jak upadek z ${n1(naj.efh)} m. To nie jest hopka rodzinna.`);
    else if (naj && naj.efh > PROGI.czuc) dodaj(1, `Czuć lądowanie: jak upadek z ${n1(naj.efh)} m.`, naj.efh <= 0.6);
    else if (F && F.zapas > 1.0) dodaj(1, "Mało zapasu: przy prędkości o 5% większej szybki rider ląduje twardo. Wydłuż blat.");
    const kat = ks.th / RAD;
    if (kat > 45) dodaj(2, `Lipa ${Math.round(kat)}° wyrzuca w górę. To hopka dla zaawansowanych.`);
    else if (kat > 30.5) dodaj(1, `Lipa ${Math.round(kat)}° jest stroma jak na początkujących.`);
    const g = Number.isFinite(v[2]) ? v[2] ** 2 / (ks.R * G) : 0;
    if (g > 2) dodaj(2, `Najazd dobije zawieszenie: +${n1(g)} g dla szybkiego. Daj mniejsze ugięcie albo dłuższy najazd.`);
    else if (g > 1.5) dodaj(1, `Najazd mocno dociska: +${n1(g)} g dla szybkiego.`);
    if (F && !F.poza && F.gdzie !== "za" && M && naj.efh <= PROGI.czuc)
      dodaj(0, F.gdzie === "blat" ? "Wszyscy lądują na blacie, miękko." : "Szybki trafia w zeskok, wolniejsi siadają na blacie.");
    // rozbieg po lądowaniu
    const nast = linia.els.slice(i + 1).find(q => q.e.typ !== "prosta");
    if (nast && F && !F.poza) {
      const t = (nast.od - o.do) / Math.max(1, Math.sqrt(F.v2));
      if (t < 0.6) dodaj(1, "Za mało miejsca po lądowaniu. Daj prostą przed następnym elementem.");
      else if (nast.ks && nast.sLipa - o.do < PROGI.doLipy - 0.05) dodaj(1, `Od końca zeskoku do następnej lipy jest ${n1(nast.sLipa - o.do)} m. Daj co najmniej ${PROGI.doLipy} m.`);
    }
  }
  if (e.typ === "garby") {
    const c = lekkoNaGarbie(e), vm = Math.max(...pr.map(p => maxNa(linia, p, o)));
    if (vm > c.rower) dodaj(1, `Szybki rider (${calk(vm)} km/h) może odrywać koła na szczytach. Wydłuż garby albo je obniż.`);
    else if (vm > c.punkt) dodaj(0, `Od ok. ${calk(c.punkt)} km/h rower robi się lekki na szczytach. Taki urok garbów.`);
    if (e.dl / e.h < 7) dodaj(2, `Garby są szpiczaste: ${n1(e.dl / e.h, 0)} : 1. Łagodne mają około 10 : 1.`);
    if (e.dl / WB < 2.3) dodaj(1, "Garby są krótsze niż dwa rowery. Dobre tylko dla małych kół.");
    if (!W.length) dodaj(0, "Płynne garby, da się je pompować i przejechać na luzie.");
  }
  if (e.typ === "banda") {
    const vw = maxNa(linia, szy, o), f = pochylenie(vw, e.r), g = Math.hypot(1, vw * vw / (e.r * G)), vm = vMaxBandy(e.r, o.beta);
    if (vw > vm) dodaj(2, `Banda za niska: trzyma do ok. ${calk(vm)} km/h, a szybki wjedzie z ${calk(vw)}. Podnieś ją albo zwiększ promień.`);
    else if (vw > vMaxBandy(e.r, o.beta, MU_MOKRO)) dodaj(1, "Na mokrym szybki rider może się tu uślizgnąć. Podnieś bandę.");
    // tam, gdzie ściana jeszcze rośnie, trzyma słabiej niż w środku łuku
    let slabo = 0; if (vw <= vm) linia.S.forEach((q, k) => { if (q.el === i && k && szy.V[k] > vMaxBandy(e.r, katSciany(q, linia.szer))) slabo += q.s - linia.S[k - 1].s; });
    if (slabo > 0.3) dodaj(1, `Na brzegach łuku ściana dopiero rośnie i przez ok. ${n1(slabo, 1)} m nie trzyma szybkiego. Daj prostą co najmniej ${2 * ROZBIEG_BANDY} m przed bandą i za nią.`);
    if (g > 1.8) dodaj(2, `Za ciasno: ${n1(g)} g w zakręcie dla szybkiego. Zwiększ promień.`);
    else if (g > 1.45) dodaj(1, `Mocno wciska w siodło: ${n1(g)} g dla szybkiego.`);
    const rMin = linia.pompuje ? PROGI.promienPump : PROGI.promien;
    if (e.r < rMin) dodaj(1, linia.pompuje ? `Promień poniżej ${n1(rMin)} m jest za ciasny nawet na pumptrack.` : `Promień poniżej ${rMin} m jest za ciasny na łatwą linię.`);
    // pumptrack to z zasady banda przy garbach, więc wymóg prostej go nie dotyczy
    const dal = linia.els.slice(i + 1).find(q => q.e.typ !== "prosta");
    if (!linia.pompuje && dal && dal.od - o.do < PROGI.zaBanda - 0.05) dodaj(1, `Za bandą jest ${n1(dal.od - o.do)} m do następnego elementu. Daj co najmniej ${PROGI.zaBanda} m prostej.`);
    if (!W.length) dodaj(0, `Banda trzyma do ok. ${Math.min(60, calk(vMaxBandy(e.r, o.beta, MU_MOKRO)))} km/h, także na śliskim.`);
  }
  if (e.typ === "prosta") {
    const vk = pr.map(p => vNa(linia, p, o.do)), d = kmh(vk[1] - v[1]);
    if (Math.max(...vk.filter(Number.isFinite), 0) > 40 / 3.6) dodaj(1, "Robi się szybko jak na linię rodzinną. Rozważ bandę albo garby.");
    if (!W.length && Number.isFinite(d)) dodaj(0, Math.abs(d) < 1 ? "Prędkość się trzyma." : d > 0 ? `Rozpędza o ok. ${Math.round(d)} km/h.` : `Zwalnia o ok. ${Math.round(-d)} km/h.`);
    if (!W.length) dodaj(0, "Średni rider może tu być jeszcze w powietrzu.");
  }
  return wynik(W, v);
}
const KTO = ["Wolny", "Średni", "Szybki"];
const maxNa = (linia, p, o) => { let m = 0; linia.S.forEach((q, k) => { if (q.s >= o.od && q.s <= o.do && p.V[k] > m) m = p.V[k]; }); return m; };
function wynik(W, v) {
  W.sort((a, b) => b.p - a.p);
  return { poziom: W[0]?.p ?? 0, zdanie: W[0]?.t ?? "", ile: W.filter(w => w.p > 0).length, dob: Math.max(0, ...W.filter(w => !w.lek).map(w => w.p)), ileDob: W.filter(w => w.p > 0 && !w.lek).length, reszta: W.slice(1).filter(w => w.p > 0).map(w => w.t), v };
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
// ściana w danym miejscu: wysokość szczytu nad osią, jego odsunięcie od osi, nachylenie
export function sciana(p, szer) {
  if (!(p.beta > 1e-4)) return { h: 0, od: 0, kat: 0 };
  const pk = przekroj(p, szer), [a, b] = p.strona > 0 ? pk.slice(-2) : [pk[1], pk[0]];
  return { h: b[1], od: Math.abs(b[0]), kat: Math.atan2(b[1] - a[1], Math.abs(b[0] - a[0])) };
}
const katSciany = (p, szer) => sciana(p, szer).kat;

// Co pokażą taśma, łata i poziomica na gotowym najeździe, także na spadku
export function zeskok(linia, o) {
  const P = linia.S.filter(p => p.s >= o.od + o.ks.xKoniecBlatu && p.s <= o.do), b = 0.3; let naj = { kat: 0, s: o.do };
  for (const p of P) { const q = naS(linia.S, p.s + b); if (q.s > o.do) break; const kat = Math.atan2(p.y - q.y, q.s - p.s); if (kat > naj.kat) naj = { kat, s: p.s + b / 2 }; }
  return naj;
}
export function kontrola(linia, o) {
  const P = linia.S.filter(p => p.s >= o.od - 1e-9 && p.s <= o.sLipa + 1e-3), A = P[0], B = P[P.length - 1];
  const dx = B.s - A.s, dy = B.y - A.y, dl = Math.hypot(dx, dy);
  const ug = Math.max(0, ...P.map(p => ((p.s - A.s) * dy - (p.y - A.y) * dx) / dl));
  const q = naS(linia.S, B.s - 0.3), sp = (q.grunt - B.grunt) / 0.3;
  return { dl, ug, kat: Math.atan(Math.tan(o.ks.th) - sp), h: dy };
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
    const e = w[p.banda ?? p.el]; e.nasyp += na * ds; e.wykop += wy * ds;   // ściana na prostej należy do bandy
  }
  return w;
}
