// Fizyka i profil pojedynczej hopki — przeniesione 1:1 z public/index.html (v8.4).
// NIE zmieniać wzorów lotu ani najazdu (CLAUDE.md, zasady 2–4). Zgodność z oryginałem
// pilnuje tools/test-tor.mjs.
export const G = 9.81;
const RAD = Math.PI / 180;

function buildTakeoff(vApr, th, aMaxG, tRamp) {
  const pts = [[0, 0]];
  let x = 0, y = 0, ang = 0, v2 = vApr * vApr;
  const ds = 0.02;
  let guard = 0;
  while (ang < th && guard++ < 30000) {
    v2 = Math.max(vApr * vApr - 2 * G * y, 0.4);
    const kappa = aMaxG * G / v2;           // κ = a·g / v²  (stałe przeciążenie)
    ang = Math.min(ang + kappa * ds, th);
    x += Math.cos(ang) * ds; y += Math.sin(ang) * ds;
    pts.push([x, y]);
  }
  const transEnd = { x, y };
  const rEntry = vApr * vApr / (aMaxG * G); // promień na wjeździe (Trailism v²/14,7)
  const rTop = Math.max(v2, 0.4) / (aMaxG * G); // promień tuż pod rampą
  // Prosta rampa: t × prędkość NA LIPIE (Trailism 0,25 s) — punkt stały iteracyjnie,
  // bo prędkość na lipie zależy od wysokości lipy (strata energii na podjeździe)
  let v0 = vApr, Lramp = 0, H = y;
  for (let k = 0; k < 8; k++) {
    Lramp = tRamp * v0;
    H = y + Lramp * Math.sin(th);
    v0 = Math.sqrt(Math.max(vApr * vApr - 2 * G * H, 0.5));
  }
  const tooSlow = vApr * vApr - 2 * G * H < 1.0;
  const lip = { x: x + Lramp * Math.cos(th), y: H };
  pts.push([lip.x, lip.y]);
  return { pts, r: rTop, rEntry, rTop, lip, H, v0, Lramp, tooSlow, transEnd };
}

const GEO = { ds: 0.03, rLip: 0.06, rBack: 0.15, rPit: 0.4, capShare: 0.5 };

function arcPts(S, r, a1, a2, ds = GEO.ds) {
  const sgn = Math.sign(a2 - a1) || 1;
  const C = [S[0] - sgn * r * Math.sin(a1), S[1] + sgn * r * Math.cos(a1)];
  // maks. ~3,5° na cięciwę, żeby małe łuki też były gładkie
  const n = Math.max(2, Math.ceil(Math.abs(a2 - a1) / 0.06), Math.ceil(Math.abs(a2 - a1) * r / ds));
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = a1 + (a2 - a1) * i / n;
    out.push([C[0] + sgn * r * Math.sin(t), C[1] - sgn * r * Math.cos(t)]);
  }
  return out;
}

function fillet(Q, aIn, aOut, r, ds = GEO.ds) {
  const t = r * Math.tan(Math.abs(aOut - aIn) / 2);
  const S = [Q[0] - t * Math.cos(aIn), Q[1] - t * Math.sin(aIn)];
  const pts = arcPts(S, r, aIn, aOut, ds);
  return { S, E: pts[pts.length - 1], t, pts };
}

function fitFilletR(r, aIn, aOut, maxTanIn, maxTanOut) {
  const dA = Math.abs(aOut - aIn);
  if (dA < 1e-6) return 0;
  const tMax = Math.min(maxTanIn, maxTanOut);
  const t = r * Math.tan(dA / 2);
  return t <= tMax ? r : Math.max(0, tMax / Math.tan(dA / 2));
}

export function buildLanding(vx, vy, drop, H, xk, angIn) {
  const tanA0 = Math.sqrt(vy * vy + 2 * G * drop) / vx;   // kąt lotu na poziomie knuckla
  const kq = G / (2 * vx * vx);                           // krzywizna paraboli lotu
  const phiL = -Math.atan(tanA0);
  // knuckle: łuk styczny między dojściem a początkiem paraboli zeskoku
  const maxTanIn = angIn > 0
    ? 0.35 * (H - drop) / Math.sin(Math.max(angIn, 0.1))  // gap: nie zjadaj ściany
    : 0.35 * xk * Math.cos(angIn);                        // stolik: nie zjadaj blatu
  // łuk knuckla nie może zejść poniżej ~połowy wysokości knuckle→grunt
  const maxTanVert = 0.45 * Math.max(H - drop, 0.05) / Math.max(Math.abs(Math.sin(phiL)), 0.15);
  const rK = Math.max(0.05, fitFilletR(
    Math.min(1.0, Math.max(0.3, 0.15 * xk)), angIn, phiL, maxTanIn,
    Math.min(0.35 * xk, maxTanVert)));
  const f = fillet([xk, -drop], angIn, phiL, rK);
  const pts = [f.S, ...f.pts];
  // parabola lotu od końca łuku knuckla
  const vLand2 = vx * vx + vy * vy + 2 * G * H;
  const rf3g = vLand2 / (3 * G);                          // Trailism: lądowanie < 3 g
  const D = f.E[1] + H;                                   // budżet opadu do gruntu
  const du = 0.04;
  let u = 0, x = f.E[0], y = f.E[1], a = -phiL, rFillet = null, thLBot = -phiL;
  for (let i = 0; i < 6000; i++) {
    // bucket: min(promień 3 g, maks. połowa opadu w łuku) — promień dopasowany
    // dokładnie w punkcie triggera, więc łuk kończy się równo na gruncie
    if ((y + H) <= Math.min(rf3g * (1 - Math.cos(a)), GEO.capShare * D) + 1e-9) {
      rFillet = (y + H) / (1 - Math.cos(a));
      thLBot = a;
      break;
    }
    u += du;
    x = f.E[0] + u;
    y = f.E[1] - tanA0 * u - kq * u * u;
    a = Math.atan(tanA0 + 2 * kq * u);
    pts.push([x, y]);
    if (y <= -H) break;                                    // bezpiecznik
  }
  if (rFillet == null) { rFillet = Math.max(0.01, (y + H) / (1 - Math.cos(a))); thLBot = a; }
  const gBottom = vLand2 / (rFillet * G);
  for (const p of arcPts([x, y], rFillet, -a, 0)) pts.push([p[0], Math.max(p[1], -H)]);
  return {
    pts, thLTop: Math.atan(tanA0), thLBot,
    endX: pts[pts.length - 1][0],
    knuckleS: f.S, rKnuckle: rK, rFillet, gBottom,
  };
}

function impactOnSurface(vxi, vyi, shortY, surfPts, xk, faceStart) {
  const tD = (vyi + Math.sqrt(vyi * vyi + 2 * G * shortY)) / G;
  const sweet = vxi * tD;
  if (sweet < xk - 0.02) {
    if (faceStart == null || sweet < faceStart - 0.02)
      return { x: sweet, y: -shortY, onDeck: true, thL: 0 };
    // gap: uderzenie w przednią ścianę lądowania (60°)
    const tanF = Math.tan(60 * RAD);
    for (let x = faceStart; x < xk; x += 0.02) {
      const yT = x * (vyi / vxi) - G * x * x / (2 * vxi * vxi);
      const yF = -shortY + tanF * (x - faceStart);
      if (yT <= yF) return { x, y: yF, onDeck: false, onFace: true, thL: Math.atan(tanF) };
    }
  }
  for (let i = 1; i < surfPts.length; i++) {
    const [px, py] = surfPts[i];
    const yT = px * (vyi / vxi) - G * px * px / (2 * vxi * vxi);
    if (yT <= py + 1e-9) {
      const thL = Math.atan((py - surfPts[i - 1][1]) / (px - surfPts[i - 1][0]));
      return { x: px, y: py, onDeck: false, thL };
    }
  }
  const last = surfPts[surfPts.length - 1];
  return { x: last[0], y: last[1], onDeck: false, thL: 0, past: true };
}

function efhAt(th, x, y, thL) {
  const tanT = Math.tan(th);
  const thJ = Math.atan(2 * y / x - tanT);
  const e = x * x / (4 * (x * tanT - y) * Math.cos(th) ** 2) - y;   // v_J²/2g
  return e * Math.sin(thJ - thL) ** 2;
}

export function liczSkocznie(p) {
  const vKmh = p.vKmh;
  const vApr = vKmh / 3.6;
  const typ = p.typ === "gap" ? "gap" : "table";
  const thetaDeg = p.kat;
  const th = thetaDeg * RAD;
  const aMaxG = p.g;
  const tRamp = (p.tRamp ?? 0.25);

  const dropIn = (p.drop ?? 0.2);
  const wb = (p.wb ?? 1.21);

  const to = buildTakeoff(vApr, th, aMaxG, tRamp);
  const v0 = to.v0, H = to.H;

  // efektywny kąt wybicia: cięciwa ostatniego "rozstawu osi" najazdu
  // (tylne koło opuszcza lipę później — Trailism; przy rampie ≥ rozstaw = θ)
  let thEff = th;
  {
    const p = to.pts;
    let s = 0, i = p.length - 1;
    while (i > 0 && s < wb) {
      s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      i--;
    }
    thEff = Math.max(5 * RAD, Math.atan2(to.lip.y - p[i][1], to.lip.x - p[i][0]));
  }
  const vx = v0 * Math.cos(thEff), vy = v0 * Math.sin(thEff);

  // spadek blatu ograniczony do ~4° pochylenia — krótki stół dostaje
  // proporcjonalnie mniejszy spadek (inaczej blat wygląda jak zjazd)
  const xSweet0 = vx * 2 * vy / G;
  const drop = Math.min(dropIn, Math.max(xSweet0, 1.2) * Math.tan(4 * RAD));

  // blat = dystans lotu przy prędkości projektowej (IMBA/mtbr: gap ≈ lot),
  // liczony z wysokości lipy do poziomu blatu (lipa wystaje o `drop`);
  // rider projektowy przyziemia stycznie tuż za knucklem, wolniejsi lądują
  // płasko na blacie — po to jest stolik
  const tDeck = (vy + Math.sqrt(vy * vy + 2 * G * drop)) / G;
  const xSweet = vx * tDeck;
  const xk = Math.max(1.2, xSweet);

  // gap: dno dziury = grunt (−H), przednia ściana lądowania 60° do knuckla
  const isGap = typ === "gap";
  const shortY = isGap ? H : drop;
  const faceStart = isGap ? xk - (H - drop) / Math.tan(60 * RAD) : null;

  const land = buildLanding(vx, vy, drop, H, xk, isGap ? 60 * RAD : -Math.atan(drop / xk));

  // wachlarz trajektorii
  const family = [0.65, 0.8, 0.9, 1.0].map(f => {
    const v = f * v0;
    return { f, v, imp: impactOnSurface(v * Math.cos(thEff), v * Math.sin(thEff), shortY, land.pts, xk, faceStart) };
  });
  const main = family[family.length - 1];

  // wkład ridera (Trailism): boost do +3 mph (pompowanie), squash do −5 mph
  const MPH = 0.44704;
  const vBoost = v0 + 3 * MPH, vSquash = Math.max(v0 - 5 * MPH, 0.5);
  const boost = { v: vBoost, imp: impactOnSurface(vBoost * Math.cos(thEff), vBoost * Math.sin(thEff), shortY, land.pts, xk, faceStart) };
  const squash = { v: vSquash, imp: impactOnSurface(vSquash * Math.cos(thEff), vSquash * Math.sin(thEff), shortY, land.pts, xk, faceStart) };

  const tLand = main.imp.x / vx;
  const hOverDeck = vy * vy / (2 * G) + drop;       // apex nad poziomem knuckla
  // EFH jako KONTROLA bezpieczeństwa (Trailism: limit ~4,9 ft / 1,5 m):
  // 1) przyziemienie projektowe na zeskoku (powinno być ~0, zeskok styczny)
  const impactEfh = Math.max(0, efhAt(thEff, main.imp.x, main.imp.y, main.imp.thL));
  // 2) najgorszy przypadek skrócenia: stolik = płasko na blat;
  //    gap = wpadnięcie w dziurę z pełnej wysokości lotu
  const caseEfh = isGap ? vy * vy / (2 * G) + H : hOverDeck;

  return {
    vKmh, vApr, v0, thetaDeg, th, thEff, drop, wb, vx, vy, aMaxG, tRamp,
    type: typ, faceStart,
    takeoff: to, H, xk, land, family, main, boost, squash,
    tLand, hOverDeck, hMax: H + vy * vy / (2 * G),
    flightDist: main.imp.x,
    impactEfh, caseEfh,
    landAngleDeg: Math.max(0, -main.imp.thL / RAD),
    caseOnDeck: main.imp.onDeck,
    tooSlow: to.tooSlow,
  };
}

export function profilSkoczni(m) {
  const lipX = m.takeoff.lip.x;
  const pts = [];
  const startX = -Math.max(3, m.vApr * 0.6);
  pts.push([startX, 0]);

  // Approach + Transition + Equilibration (fizyka bez zmian);
  // rampa skrócona o styczną crestu lipy
  const tp = m.takeoff.pts;                       // ostatni punkt = lipa
  const phiD = m.type === "gap" ? 0 : -Math.atan(m.drop / m.xk);
  const rLip = fitFilletR(GEO.rLip, m.th, phiD, 0.3 * Math.max(m.takeoff.Lramp, 0.05), 0.2 * m.xk);
  const crest = rLip > 0.005 ? fillet([lipX, m.H], m.th, phiD, rLip) : null;
  for (let i = 1; i < tp.length - 1; i++) pts.push([tp[i][0], tp[i][1]]);
  if (crest) { pts.push(crest.S); for (const p of crest.pts) pts.push(p); }
  else pts.push([lipX, m.H]);
  const crestE = crest ? crest.E : [lipX, m.H];

  if (m.type === "gap") {
    // półka za lipą → wypukły fillet → ściana tylna → dno → wklęsły fillet
    // → ściana przednia (dokładnie linia 60° z fizyki) → knuckle (w land.pts)
    const faceA = 60 * RAD;
    const kS = [lipX + m.land.knuckleS[0], m.H + m.land.knuckleS[1]];
    const kSy = Math.max(kS[1], 0.05);
    const faceBaseX = kS[0] - kSy / Math.tan(faceA);      // przecięcie ściany z gruntem
    const sc = Math.min(1, m.H / 0.8);                    // małe skoki → mniejsza dziura
    const shelf = 0.15 * sc;
    const rBack = Math.max(0.03, GEO.rBack * sc);
    let backA = 55 * RAD, rPit = GEO.rPit * sc, ok = false, fB, fG, fF;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      const tB = rBack * Math.tan(backA / 2);
      fB = fillet([crestE[0] + shelf + tB, m.H], 0, -backA, rBack);
      const backLen = Math.max(fB.E[1], 0) / Math.sin(backA);
      const rG = Math.max(0.03, fitFilletR(rPit, -backA, 0, 0.9 * backLen, 1e9));
      const groundX = fB.E[0] + fB.E[1] / Math.tan(backA); // ściana tylna do y=0
      fG = fillet([groundX, 0], -backA, 0, rG);
      const faceLen = kSy / Math.sin(faceA);
      const rF = Math.max(0.03, fitFilletR(rPit, 0, faceA, 1e9, 0.5 * faceLen));
      fF = fillet([faceBaseX, 0], 0, faceA, rF);
      if (fF.S[0] >= fG.E[0] + 0.05) ok = true;
      else if (attempt === 0) rPit = Math.max(0.05, rPit * 0.4);
      else backA = 65 * RAD;
    }
    if (ok) {
      pts.push(fB.S); for (const p of fB.pts) pts.push(p);
      pts.push(fG.S); for (const p of fG.pts) pts.push(p);
      pts.push(fF.S); for (const p of fF.pts) pts.push(p);
    } else {
      // dno niemożliwe (pokrywa się z tooSlow): jeden wklęsły łuk tylna→przednia
      console.warn("gap: dno za krótkie — łączę ściany jednym łukiem");
      const tB = GEO.rBack * Math.tan(backA / 2);
      fB = fillet([crestE[0] + 0.15 + tB, m.H], 0, -backA, GEO.rBack);
      pts.push(fB.S); for (const p of fB.pts) pts.push(p);
      // przecięcie linii tylnej (kurs −backA z fB.E) z linią przedniej ściany
      const t1 = Math.tan(-backA), t2 = Math.tan(faceA);
      const ix = (kS[1] - fB.E[1] + t1 * fB.E[0] - t2 * kS[0]) / (t1 - t2);
      const iy = fB.E[1] + t1 * (ix - fB.E[0]);
      const fJ = fillet([ix, Math.max(iy, -0.01)], -backA, faceA, 0.3);
      pts.push(fJ.S); for (const p of fJ.pts) pts.push(p);
    }
  }
  // Deck (stolik): prosta od crestu do początku łuku knuckla — łuk, Landing
  // i Bucket są już w land.pts (verbatim, bez filtrów)
  for (const [x, y] of m.land.pts) pts.push([lipX + x, Math.max(m.H + y, 0)]);

  // Run-out: bucket kończy się dokładnie na gruncie kursem 0
  const endX = lipX + m.land.endX;
  const runout = Math.max(2.5, m.v0 * 0.6);
  pts.push([endX + runout, 0]);
  return { pts, startX, endX: endX + runout, lipX };
}
