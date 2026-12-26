// Testy silnika linii: node tools/test-tor.mjs
import { liczSkocznie, profilSkoczni, G } from "../public/tor/skocznia.js";
import * as L from "../public/tor/linia.js";
import { terenPlaski, terenZSiatki, uzupelnij, doPuwg } from "../public/tor/teren.js";
import { przebieg } from "../public/tor/miejsca.js";
import { arkusz, paliki, csvPalikow } from "../public/tor/rysunki.js";
let zle = 0;
const ok = (n, w, opis = "") => { console.log(`${w ? "OK " : "ZLE"} ${n} ${opis}`); if (!w) zle++; };
const bl = (a, b, t) => Math.abs(a - b) <= t;
// 1. zgodność z obecnym narzędziem (wartości odczytane z window.__dbg wersji v8.4)
for (const [v, k, g, d, H, lot, vl, dl] of [[27,25,1.5,.2,.990,3.355,21.85,7.886],[16,20,1,.15,.412,.913,12.30,3.345],[24,30,1.3,.2,1.046,2.408,17.61,6.624],[33,38,1.8,.25,1.956,4.960,24.32,11.516]]) {
  const m = liczSkocznie({ vKmh: v, kat: k, g, drop: d }), w = profilSkoczni(m);
  ok(`v8.4 ${v} km/h ${k}°`, bl(m.H, H, .001) && bl(m.flightDist, lot, .001) && bl(m.v0 * 3.6, vl, .01) && bl(w.lipX + m.land.endX, dl, .001));
}
// 2. najazd: trzy miary taśmą odtwarzają się z rysunku
for (const [dl, h, ug] of [[3, .9, .2], [2.5, .5, .08], [4, 1.2, .31], [2, .4, 0]]) {
  const n = L.najazd(dl, h, ug), e = n.pts.at(-1);
  const zm = Math.max(...n.pts.map(([x, y]) => (x * Math.sin(n.al) - y * Math.cos(n.al))));
  ok(`najazd ${dl}/${h}/${ug}`, bl(Math.hypot(...e), dl, .001) && bl(e[1], h, .001) && bl(zm, n.ug, .004), `lipa ${(n.th * 57.296).toFixed(1)}° R ${n.R.toFixed(1)} rampa ${n.L.toFixed(2)}`);
}
// 3. profil stolika: ciągły, bez zadziorów
let najg = 0;
for (const v of [14, 18, 22, 26, 30]) for (const st of ["lagodna", "srednia", "stroma"]) {
  const e = L.dobierzStolik(v / 3.6, st), k = L.ksztaltStolika(e);
  for (let i = 1; i < k.pts.length; i++) if (k.pts[i][0] < k.pts[i - 1][0] - 1e-9) ok(`x rośnie ${v} ${st}`, false);
  // kąt mierzony na bazie 10 cm: czuły na schodki, nieczuły na gęstość próbek; lipa jest ostra z założenia
  const y = x => { let i = 1; while (i < k.pts.length - 1 && k.pts[i][0] < x) i++; const [a, b] = k.pts[i - 1], [c, d] = k.pts[i]; return b + (d - b) * (x - a) / (c - a || 1); };
  for (let x = .1; x < k.dlug - .1; x += .02) if (Math.abs(x - k.xLipa) > .25) {
    const a = Math.atan((y(x) - y(x - .1)) / .1), b = Math.atan((y(x + .1) - y(x)) / .1); najg = Math.max(najg, Math.abs(a - b) * 57.3);
  }
  if (st === "lagodna") console.log(`    ${v} km/h ${st}: dł ${e.dl} h ${e.h} ug ${e.ug} blat ${e.blat} | lipa ${(k.th * 57.3).toFixed(0)}° zrobiony na ${(k.vProj * 3.6).toFixed(1)} km/h, całość ${k.dlug.toFixed(1)} m`);
}
ok("załamania profilu poza lipą", najg < 25, `maks. ${najg.toFixed(1)}° na 10 cm (mały promień knuckla)`);
// 4. dobór: rider, pod którego liczono, siada przy końcu blatu; +10% nie ląduje za zeskokiem
const linia = (els, sp = 0, v0 = 20) => { const t = terenPlaski(sp), p = { start: { x: 0, z: 0, kat: 0 }, szer: 1.5, v0, elementy: els }; const l = L.zbuduj(p, t); return { l, p, pr: L.przejazdy(l, p) }; };
for (const sp of [0, 5, 10]) for (const v of [18, 24, 28]) {
  const e = L.dobierzStolik(v / 3.6, "lagodna", sp / 100), { l } = linia([{ typ: "prosta", dl: .5 }, e, { typ: "prosta", dl: 20 }], sp);
  const bez = { m: 1e6, crr: 0, cda: 0 }, r = L.przejazd(l, bez, v / 3.6 - .5 * sp / 100 * G / (v / 3.6)).loty[0];
  ok(`dobór ${v} km/h, spadek ${sp}%`, r.x > e.blat - .35 && r.efh < .3 && r.gdzie !== "za", `lot ${r.x.toFixed(2)} blat ${e.blat} EFH ${r.efh.toFixed(2)}`);
}
// 5. energia: bez oporów na garbach prędkość wraca
{ const { l } = linia([{ typ: "garby", n: 6, dl: 3, h: .3 }]); const p = L.przejazd(l, { m: 1e6, crr: 0, cda: 0 }, 6); ok("energia na garbach", bl(p.V.at(-1), 6, .001), p.V.at(-1).toFixed(4)); }
{ const { l } = linia([{ typ: "prosta", dl: 40 }], 5); const B = 1.225 * .45 / 90, A = 2 * G * Math.sin(Math.atan(.05)) - 2 * .015 * G * Math.cos(Math.atan(.05)), d = 40 / Math.cos(Math.atan(.05)); const z = Math.sqrt((49 - A / B) * Math.exp(-B * d) + A / B); const p = L.przejazd(l, L.RIDERZY[1], 7); ok("zjazd 5% wzór zamknięty", bl(p.V.at(-1), z, .02), `${(p.V.at(-1) * 3.6).toFixed(2)} / ${(z * 3.6).toFixed(2)}`); }
// 6. banda: tabela Lee R = 4 ft
for (const [mph, st] of [[5, 23], [10, 59], [13.5, 72], [15, 75]]) ok(`Lee ${mph} mph`, bl(L.pochylenie(mph * .44704, 1.2192) * 57.296, st, .6));
ok("ściana bandy 40° ≈ 2 ft", bl(L.wysokoscBandy(40 / 57.296), .61, .03));
// 7. owal się domyka
{ const { l } = linia([{ typ: "garby", n: 4, dl: 3, h: .3 }, { typ: "banda", kat: 180, r: 3, h: .8 }, { typ: "garby", n: 4, dl: 3, h: .3 }, { typ: "banda", kat: 180, r: 3, h: .8 }]); ok("owal domknięty", Math.hypot(l.koniec.x, l.koniec.z) < .02); }
// 8. ziemia: prosty wał kontra wzór
{ const { l } = linia([{ typ: "stolik", dl: 2.4, h: .5, ug: .08, blat: 2 }]); const k = l.els[0].ks; let A = 0; for (let i = 1; i < k.pts.length; i++) { const h = (k.pts[i][1] + k.pts[i - 1][1]) / 2; A += (k.pts[i][0] - k.pts[i - 1][0]) * (h * 1.5 + h * h * L.SKARPA); } const z = L.ziemia(l)[0]; ok("kubatura stolika", bl(z.nasyp, A, A * .04), `${z.nasyp.toFixed(2)} / ${A.toFixed(2)} m³`); }
ok("PUWG Śnieżka", bl(doPuwg(50.73604, 15.73985).N, 323853.4, .5));

/* ---------- usterki z przeglądu 24.12.2026: każda ma tu swój test ---------- */
const ocen = (els, { sp = 0, v0 = 20, teren = terenPlaski(sp), ...r } = {}) => { const p = { nazwa: "t", start: { x: 0, z: 0, kat: 0 }, szer: 1.5, v0, elementy: els, ...r }, l = L.zbuduj(p, teren), pr = L.przejazdy(l, p), w = l.els.map((_, i) => L.werdykt(l, pr, i)); return { p, l, pr, w, html: () => arkusz(l, p, pr, w) }; };
const pr = dl => ({ typ: "prosta", dl });
{ // 1. arkusz drukuje każde ostrzeżenie
  const o = ocen([pr(5), { typ: "stolik", dl: 3, h: .9, ug: .2, blat: 2 }, pr(15)], { sp: 3, v0: 30 }), h = o.html();
  ok("1 arkusz ma ostrzeżenia", o.w[1].poziom === 2 && h.includes("NIE BUDOWAĆ") && o.w.every(w => !w.poziom || [w.zdanie, ...w.reszta].every(t => h.includes(t))));
}
{ // 2. rider, który staje w środku
  const a = ocen([pr(30)], { v0: 10 }).w[0], b = ocen([pr(20), pr(5)], { v0: 6, sp: -5 }).w[0], c = ocen([{ typ: "garby", n: 6, dl: 3, h: .3 }, pr(5)], { v0: 12 }).w[0];
  ok("2 staje w środku", a.poziom === 1 && b.poziom === 2 && c.poziom === 2, a.zdanie + " | " + b.zdanie);
}
{ // 3. paliki od prawdziwego terenu, także przy płycie
  const n = 61, H = Array.from({ length: n * n }, (_, q) => -.05 * ((q % n) * 2 - 60) + .15 * Math.sin(q * 1.7)), t = terenZSiatki({ n, krok: 2, H });
  for (const rowno of [false, true]) { const { l } = ocen([{ typ: "garby", n: 4, dl: 3, h: .3 }, pr(6)], { teren: t, rowno }), P = paliki(l); ok(`3 paliki od terenu, płyta: ${rowno}`, P.every(p => bl(p.nad, P[0].wzgl + l.S[0].y + p.wzgl - t.h(p.x, p.zz), 1e-6)) && (!rowno || P.some(p => p.nad < -.05))); }
}
{ // 4. to, co pokaże poziomica i taśma na spadku
  for (const [sp, kat, dl] of [[0, 20, 3.2], [10, 14.6, 3.137], [15, 11.9, 3.116]]) { const { l, html } = ocen([pr(5), { typ: "stolik", dl: 3.2, h: .8, ug: .16, blat: 3 }, pr(10)], { sp }), k = L.kontrola(l, l.els[1]); ok(`4 lipa na spadku ${sp}%`, bl(k.kat * 57.296, kat, .6) && bl(k.dl, dl, .01) && html().includes(`pokaże ${Math.round(k.kat * 57.296)}°`), `${(k.kat * 57.296).toFixed(1)}° taśma ${k.dl.toFixed(3)}`); }
}
{ // 5. banda: ściana w tabeli i pełna na wejściu w łuk, gdy jest dojazd
  const b = L.dobierzBande(25 / 3.6), z = ocen([pr(6), b, pr(6)], { v0: 19 }), bez = ocen([b, pr(6)], { v0: 19 }), S = paliki(z.l).filter(p => p.el === 1), pocz = S.find(p => p.co === "początek łuku");
  ok("5 ściana na wejściu", bl(pocz.sciana.h, b.h, .02) && S[0].d < 0 && S[0].sciana.h < .01 && z.w[1].poziom === 0, `${pocz.sciana.h.toFixed(2)} z ${b.h}`);
  ok("5 bez dojazdu ostrzega", bez.w[0].poziom > 0, bez.w[0].zdanie);
  ok("5 najwyższa ściana jest do zbudowania", L.przytnij({ typ: "banda", kat: 90, r: 4, h: 9 }).h === 1.4 && bl(L.sciana(L.naS(ocen([pr(6), { typ: "banda", kat: 90, r: 4, h: 1.4 }, pr(6)]).l.S, 9), 1.5).h, 1.4, .01));
}
{ // 6. granice: dobór i link dają to samo
  let zl = 0; for (let v = 10; v <= 45; v += 2.5) for (const st of ["lagodna", "srednia", "stroma"]) { const e = L.dobierzStolik(v / 3.6, st); if (JSON.stringify(L.przytnij(e)) !== JSON.stringify(e)) zl++; }
  const e = L.przytnij({ typ: "stolik", dl: 1, h: 2.5, ug: .8, blat: 3 }), k = L.ksztaltStolika(e); ok("6 granice wspólne", !zl && bl(e.h, k.h, .001) && bl(e.ug, k.ug, .011), JSON.stringify(e));
}
{ // 7. teren
  const n = 61, sk = () => new Float64Array(n * n).fill(12), a = sk(); a[500] = NaN; a[900] = 0; const A = uzupelnij(a, n);
  const b = sk(); for (let q = 0; q < n * n; q++) if (q % n < 24) b[q] = 0; const c = Float64Array.from({ length: n * n }, (_, q) => Math.max(0, Math.round((q % n) - 20) / 10));
  ok("7 luki w terenie", A && a[500] === 12 && a[900] === 12 && !uzupelnij(b, n) && uzupelnij(c, n) && !uzupelnij(new Float64Array(n * n), n));
  const t = terenZSiatki({ n, krok: 2, H: Array(n * n).fill(0) }), o = ocen([pr(10), pr(40)], { teren: t, start: { x: 40, z: 0, kat: 0 } }); ok("7 wyjście poza teren", o.w[1].poziom === 2 && /poza wczytany/.test(o.w[1].zdanie) && o.html().includes("poza wczytany"));
}
{ // 9. zmierzona prędkość wygrywa zawsze
  const a = ocen([pr(40), { ...pr(5), vZm: 25 }, pr(5)], { v0: 8 }); ok("9 pomiar po postoju", a.w[1].v.every(Number.isFinite) && bl(a.w[1].v[1] * 3.6, 25, .01));
  let zl = 0; for (let c = 50; c <= 3000; c += 7) { const o = ocen([pr(c / 100), { typ: "stolik", dl: 3, h: .8, ug: .15, blat: 3, vZm: 30 }, pr(3)]); if (!bl(o.w[1].v[1] * 3.6, 30, .01)) zl++; } ok("9 pomiar na każdej długości", !zl, `${zl} chybionych`);
}
{ // 11. „Dobierz” nie daje hopki, do której sam ma uwagi, jeśli da się inaczej
  let n = 0, zl = 0; for (let sp = -4; sp <= 12; sp += 4) for (let v0 = 12; v0 <= 32; v0 += 4) for (const st of ["lagodna", "srednia", "stroma"]) { n++; const p = { start: { x: 0, z: 0, kat: 0 }, szer: 1.5, v0, elementy: [pr(5), pr(6), pr(20)] }, w = L.dobierzWLinii(p, terenPlaski(sp), 1, st); if (w.w.dob) { zl++; if (process.env.WIECEJ) console.log(sp, v0, st, w.w.zdanie); } } // zostaje wolny dojazd po równym i pod górę: wolny rider nie wjeżdża, a program to mówi
  ok("11 dobór bez uwag", zl <= 12, `${zl} z ${n} z uwagami`);
  ok("11 szpiczaste garby", ocen([{ typ: "garby", n: 3, dl: 1.5, h: 1 }]).w[0].poziom === 2);
}
{ // pętla: ściana przechodzi przez miejsce sklejenia
  const g = { typ: "garby", n: 4, dl: 3, h: .25 }, b = { typ: "banda", kat: 180, r: 4, h: .85 }, { l } = ocen([g, b, g, b], { v0: 16, pompuje: true }); ok("pętla ma pełną ścianę na sklejeniu", l.petla && bl(L.sciana(l.S.at(-1), 1.5).h, .85, .02) && l.els[3].za === 2.5 && paliki(l).every(p => p.s >= 0 && p.s <= l.dlug + 1e-6));
}
{ // 12. paliki nie stoją jeden na drugim, CSV kompletne
  const { l } = ocen([pr(7.3), L.dobierzStolik(6), pr(6), { typ: "garby", n: 3, dl: 3.4, h: .3 }, pr(6), L.dobierzBande(6), pr(8)]), P = paliki(l); let mn = 9; for (let i = 0; i < l.els.length; i++) { const Q = P.filter(p => p.el === i); for (let j = 1; j < Q.length; j++) mn = Math.min(mn, Q[j].d - Q[j - 1].d); }
  ok("12 odstęp palików", mn >= .149 && P.every((p, i) => p.nr === i && (!i || p.s >= P[i - 1].s)) && csvPalikow(l).split("\n").length === P.length + 1, `najmniej ${mn.toFixed(2)} m`);
}
{ // step-up i step-down: rider na wymiar dolatuje dokładnie do końca blatu i ląduje po torze zeskoku
  const zw = { typ: "stolik", dl: 2.6, h: .7, ug: .12, blat: 3 }, A = JSON.stringify(L.ksztaltStolika(zw).pts), k0 = L.ksztaltStolika(zw);
  ok("zwykły stolik bez zmian", JSON.stringify(L.ksztaltStolika(L.przytnij(zw)).pts) === A && !("rk" in L.przytnij(zw)));
  let zly = ""; for (const rk of [-.4, -.2, .1, .25]) { const k = L.ksztaltStolika(L.przytnij({ ...zw, rk })), y = q => k.pts.reduce((b, p) => Math.abs(p[0] - q) < Math.abs(b[0] - q) ? p : b)[1], t = Math.tan(k.thE), yk = k.h + 3 * t - 9.81 * 9 / (2 * k.vx ** 2);
    if (!bl(yk, .7 + rk, .002)) zly += ` tor ${rk}`; if (!bl(y(k.xKoniecBlatu), .7 + rk, .12)) zly += ` blat ${rk}`; if (k.pts.some((p, i) => i && p[0] <= k.pts[i - 1][0]) || k.pts.some(p => !Number.isFinite(p[0] + p[1]) || p[1] < -1e-9)) zly += ` profil ${rk}`; } ok("step-up/down: tor kończy się na końcu blatu", !zly, zly);
  const g = L.przytnij({ ...zw, rk: 9 }), d = L.przytnij({ ...zw, rk: -9 }); ok("step-up/down: granice", g.rk > .2 && g.rk < .6 && bl(d.rk, -.45, .011) && L.nazwaEl(g) === "Step-up" && L.nazwaEl(d) === "Step-down");
  let n = 0, uw = 0, tw = 0; for (const rk of [.4, -.4]) for (const sp of [0, 4, 8]) for (const v0 of [16, 20, 24, 28]) { const p = { start: { x: 0, z: 0, kat: 0 }, szer: 1.5, v0, elementy: [pr(6), { ...zw, rk }, pr(20)] }, w = L.dobierzWLinii(p, terenPlaski(sp), 1); n++; if (w.w.poziom) { uw++; console.log("   uwaga", rk, sp, v0, JSON.stringify(w.e), w.w.zdanie); } if (w.w.poziom === 2) tw++; }
  ok("step-up/down: dobór", tw === 0, `${uw} z ${n} z uwagami`);
}
{ // progi z wytycznych: tuż pod progiem ostrzega, na progu milczy
  const b = r => ({ typ: "banda", kat: 90, r, h: 1 }), uw = (els, i, o) => { const w = ocen(els, { v0: 14, ...o }).w[i]; return [w.zdanie, ...w.reszta].join(" "); };
  ok("promień bandy 4 m, pumptrack 2,5 m", /za ciasny/.test(uw([pr(6), b(3.9), pr(12)], 1)) && !/za ciasny/.test(uw([pr(6), b(4), pr(12)], 1)) && !/za ciasny/.test(uw([pr(6), b(2.5), pr(12)], 1, { pompuje: true })) && /za ciasny/.test(uw([pr(6), b(2.4), pr(12)], 1, { pompuje: true })) && L.dobierzBande(3).r === 4 && L.dobierzBande(3, 90, true).r === 3);
  const g = { typ: "garby", n: 2, dl: 4, h: .2 }; ok("10 m za bandą", /Za bandą/.test(uw([pr(6), b(5), pr(9.5), g, pr(5)], 1)) && !/Za bandą/.test(uw([pr(6), b(5), pr(10), g, pr(5)], 1)) && !/Za bandą/.test(uw([pr(6), b(5), pr(3)], 1)) && !/Za bandą/.test(uw([pr(6), b(5), g], 1, { pompuje: true })));
  const s = L.dobierzStolik(20 / 3.6), x = L.ksztaltStolika(s).xLipa; ok("7 m do następnej lipy", /do następnej lipy/.test(uw([pr(8), s, pr(6.5 - x), s, pr(8)], 1, { v0: 16 })) && !/do następnej lipy/.test(uw([pr(8), s, pr(7 - x), s, pr(8)], 1, { v0: 16 })));
}
{ // uwaga „czuć lądowanie” od 0,3 m nie spłaszcza hopek z „Dobierz”
  const p = { start: { x: 0, z: 0, kat: 0 }, szer: 1.5, v0: 28, elementy: [pr(6), pr(6), pr(20)] }, w = L.dobierzWLinii(p, terenPlaski(4), 1, "stroma");
  ok("próg 0,3 m ostrzega, nie zmienia wymiarów", w.w.poziom === 1 && w.w.dob === 0 && /Czuć/.test(w.w.zdanie) && w.e.h === 1.35 && w.e.dl === 5.2);
}
{ // przejazd ludzika: te same loty co w obliczeniach, bez dziur w czasie
  const { nagraj, wChwili } = await import("../public/tor/rider.js");
  const linie = [["hopka", [pr(10), L.dobierzStolik(6.5), pr(10)], 18], ["za szybko", [pr(5), { typ: "stolik", dl: 3, h: .9, ug: .2, blat: 2 }, pr(3)], 32], ["banda", [pr(6), L.dobierzBande(6.5), pr(6)], 18], ["staje", [pr(40)], 8]];
  let zly = "", poza = 0; for (const [nazwa, els, v0] of linie) { const { l, pr: P } = ocen(els, { v0 }); for (const q of P) {
    const N = nagraj(l, q), lad = N.P.filter(p => p.laduje);
    if (N.P.some((p, i) => Object.values(p).some(v => typeof v === "number" && !Number.isFinite(v)) || i && p.t <= N.P[i - 1].t)) zly += ` ${nazwa}: czas lub liczby`;
    if (lad.length !== q.loty.filter(f => !f.poza).length || lad.some(p => !bl(p.s, p.laduje.s1, .06))) zly += ` ${nazwa}: lądowania`;
    if (N.koniec === "poza") poza++; if (nazwa === "staje" && q.rider.id !== "szybki" && N.koniec !== "staje") zly += " miał stanąć";
    if (!bl(wChwili(N, N.czas).s, N.dlug, 1e-6)) zly += ` ${nazwa}: koniec`;
  } } ok("ludzik zgodny z przejazdem", !zly && poza > 0, zly || `${poza} razy poza linię`);
}
{ // teren prostokątny i dane stowarzyszenia
  const nx = 31, nz = 11, H = Float32Array.from({ length: nx * nz }, (_, i) => (i % nx) * .1 + (i / nx | 0)), t = terenZSiatki({ nx, nz, krok: 1, H });
  ok("teren prostokątny", bl(t.h(0, 0), 1.5 + 5, 1e-4) && bl(t.h(-15, 5), 10, 1e-2) && t.bokX === 30 && t.bokZ === 10);
  const fs = await import("node:fs"), d = JSON.parse(fs.readFileSync(new URL("../public/tor/dane/miejsca.json", import.meta.url))), b = d.miejsca.bikepark, w = fs.readFileSync(new URL("../public/tor/dane/bikepark-wys.bin", import.meta.url));
  const p = doPuwg(...b.trasy[0].znak); ok("Bike Park: trasy leżą na terenie", w.length === b.nx * b.nz * 2 && b.trasy.length === 19 && Math.abs(p.E - b.E0) < 200 && Math.abs(p.N - b.N0) < 175);
  const zO = b.trasy.filter(t => t.os), roz = t => { const q = t.os.map(z => doPuwg(...z)); return { q, max: Math.max(...q.slice(1).map((z, i) => Math.hypot(z.E - q[i].E, z.N - q[i].N))) }; };
  ok("Bike Park: osie w śladach", zO.length === 11 && zO.every(t => { const { q, max } = roz(t), L = t.linie.flat().map(z => doPuwg(...z)); return max < 1.2 && q.every(z => L.some(y => Math.hypot(z.E - y.E, z.N - y.N) < 30)); }) && przebieg(zO.at(-1))[0] === zO.at(-1).os);
  ok("dane bez roboczych dopisków", !JSON.stringify(d).includes(" · "));
}
{ // wycinek lasu dla projektanta: przy singlach i w głębi lasu, gdzie są tylko dane z mapy całości
  const fs = await import("node:fs"), stary = globalThis.fetch; globalThis.fetch = async u => fs.existsSync(new URL(u)) ? new Response(fs.readFileSync(new URL(u))) : new Response(null, { status: 404 });
  const { wycinek } = await import("../public/tor/las.js"), bez = t => t.H.every(Number.isFinite) && Math.abs(t.h?.(0, 0) ?? 0) < .01;
  const a = await wycinek(204041, 634829), buk = fs.existsSync(new URL("../public/tor/dane/bukowa/index.json", import.meta.url)), zd = buk ? await wycinek(208520, 620560) : null, b = buk ? await wycinek(213000, 616000) : await wycinek(202500, 637500); let skok = 0; if (zd) for (let i = 1, E = i => 208520 + (i % zd.nx - (zd.nx - 1) / 2) * zd.krok; i < zd.H.length; i++) if (i % zd.nx && Math.floor(E(i) / 64) !== Math.floor(E(i - 1) / 64)) skok = Math.max(skok, Math.abs(zd.H[i] - zd.H[i - 1]));     // tam stoją prawdziwe murki, więc tylko styki kafli
  for (const t of [a, b]) for (let i = 1; i < t.H.length; i++) if (i % t.nx) skok = Math.max(skok, Math.abs(t.H[i] - t.H[i - 1]));
  ok("wycinek lasu: Bike Park", bez(a) && a.drzewa.length > 50, `${a.drzewa.length} drzew, ${a.npm.toFixed(1)} m n.p.m.`);
  ok("wycinek lasu: bez kafli 0,5 m też są drzewa", bez(b) && !b.dokladny && b.drzewa.length > 100, `${b.drzewa.length} drzew, ${b.npm.toFixed(1)} m n.p.m.`);
  if (buk) ok("wycinek: Puszcza Bukowa, Park Leśny Zdroje co 25 cm", bez(zd) && zd.dokladny && zd.drzewa.length > 100, `${zd.drzewa.length} drzew, ${zd.npm.toFixed(1)} m n.p.m.`); else console.log("pominięte: brak dane/bukowa/ (nie ma jej w Gicie)");
  ok("wycinek lasu: bez uskoków na stykach", skok < 1.5, `najw. ${skok.toFixed(2)} m na 0,5 m`);
  let poza = false; try { await wycinek(190000, 634829); } catch { poza = true; } ok("wycinek poza mapą odmawia", poza); globalThis.fetch = stary;
}
{ // ocena przebiegu, podpowiedź trasy, otwartość terenu i GPX
  const B = await import("../public/tor/przebieg.js"), { otwartosc } = await import("../public/tor/las.js"), { zPuwg } = await import("../public/tor/teren.js");
  const os = p => { let s = 0; const O = []; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); for (let t = i > 1 ? 1 : 0; t <= Math.ceil(l); t++) { const f = t / Math.ceil(l); O.push({ x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, z: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f, s: s + l * f }); } s += l; } return O; };
  const stok = x => -0.2 * x, h = (x, z) => stok(x), wDol = B.ocen(os([[0, 0], [200, 0]]), h), skos = B.ocen(os([[0, 0], [60, 200]]), h), poziom = B.ocen(os([[0, 0], [0, 200]]), h);
  ok("ocena: w dół stoku 20%", bl(wDol.sred, .2, .003) && wDol.stromo > 180, `śr. ${(wDol.sred * 100).toFixed(1)}%, za stromo ${wDol.stromo.toFixed(0)} m`);
  ok("ocena: trawers w porządku", !skos.miejsca.length && !poziom.miejsca.length && skos.maks < .08, `maks. ${(skos.maks * 100).toFixed(1)}%`);
  const pol = B.ocen(os([[0, 0], [150, 100]]), x => -0.14 * x); ok("ocena: zasada połowy stoku", pol.wdol > 100 && !pol.stromo, `${pol.wdol.toFixed(0)} m prosto w dół`);
  const st = B.ocen(os([[0, 0], [0, 200]]), h, (x, z) => Math.abs(z - 100) < 3 ? 50000 : 0); ok("ocena: przecina spływ", st.strugi === 1 && st.miejsca.length === 1);
const Z = await import("../public/tor/rozped.js"), linia = (G, styl, o) => os(Z.szukaj(Z.siatkaDo(G, { h, ...o }), styl)), pk = (...L) => L.map(([x, z]) => ({ x, z }));
  const t = B.ocen(linia(pk([0, 0], [150, 60]), "trawers"), h); ok("szukanie: łagodniej niż na wprost", t.maks < .15 && t.stromo === 0 && t.dl > 200, `${t.dl.toFixed(0)} m, maks. ${(t.maks * 100).toFixed(0)}%`);
  { // rozpęd: bilans energii, dolinka bez pedałowania, widełki i wyrok
    const pr = Z.przejazd(os([[0, 0], [300, 0]]), x => -.05 * x), pl = Z.przejazd(os([[0, 0], [300, 0]]), () => 0), k = .05 * 300 + Z.przejazd(os([[0, 0], [300, 0]]), x => .05 * x).ped;
    ok("rozpęd: z górki nie trzeba kręcić, po równym trzeba", pr.pedM === 0 && pr.vSr > 5 && pl.pedM > 200 && pl.plask > 290 && k > 30, `${(pr.vSr * 3.6).toFixed(0)} km/h, po równym ${pl.pedM.toFixed(0)} m kręcenia`);
    for (const [v, sp] of [[15, .027], [20, .031], [25, .036], [30, .043]]) { const u = v / 3.6; ok(`rozpęd: ${v} km/h trzyma się na spadku ${(sp * 100).toFixed(1)}%`, bl(Z.FIZ.crr + Z.FIZ.pow * u * u / 9.81, sp, .0006)); }
    const dol = Z.przejazd(os([[0, 0], [120, 0]]), x => 1.3 * Math.cos(x * Math.PI / 60) - .03 * x); ok("rozpęd: wahadło przejeżdża samo", dol.fale === 1 && dol.pedM < 10, `kręci ${dol.pedM.toFixed(0)} m`);
    // płaskowyż (z < 40) i pofałdowany stok niżej: linia ma zejść z płaskiego i wrócić
    const teren = (x, z) => z < 40 ? 20 - .01 * x : 20 - .01 * x - 2.2 * Math.sin(Math.min(1, (z - 40) / 40) * Math.PI / 2) * (1 - Math.cos(x * Math.PI / 50)), O = os([[0, 0], [400, 0]]).map(q => ({ ...q, a: 0 })), S = Z.zBokami(O, teren, () => 0), N = Z.zmierz(os(Z.szukaj(Z.siatkaDo(pk([0, 0], [400, 0]), { h: teren }), "wahadlo")), teren, () => 0), w = Z.werdykt(N, S);
    ok("szukanie: z płaskiego na fale", N.pr.fale >= 2 && N.pr.plask / N.pr.dl < S[0].pr.plask / S[0].pr.dl - .1, `fale ${N.pr.fale}, płasko ${(100 * N.pr.plask / N.pr.dl).toFixed(0)}% zamiast ${(100 * S[0].pr.plask / S[0].pr.dl).toFixed(0)}%, wyrok ${w.typ}`);
    { // zbocze ze ścianką w pasie x 60–72 i łagodnym obejściem: enduro ma zjechać ścianką, a „w dół" zejść poniżej końca
      const G2 = (x, z) => -.06 * x - (Math.abs(z) < 60 ? 3 : 0) * Math.min(1, Math.max(0, (x - 60) / 12)) - (z > 60 ? .1 * (z - 60) : 0), si = Z.siatkaDo(pk([0, 0], [200, 0]), { h: G2 }), P2 = k => { const q = os(Z.szukaj(si, k)); return [q, Z.przejazd(q, G2)]; }, [, en] = P2("enduro"), [wq, wd] = P2("zjazd");
      ok("enduro: jedzie ścianką", en.scianki >= 1 && en.najst > .25 && en.pedM < 60, `ścianek ${en.scianki}, najstromiej ${(en.najst * 100).toFixed(0)}%`); ok("najwięcej w dół: kończy niżej", wd.wDol - wd.wGore > en.wDol - en.wGore + 2 && wq.at(-1).s < 300, `${(wd.wDol - wd.wGore).toFixed(1)} m zamiast ${(en.wDol - en.wGore).toFixed(1)} m`); }
    { const pr = d => os([[0, 0], [d, 0]]).map(q => ({ ...q, a: 0, k: 0 })), kop = Z.zBokami(pr(200), x => 40 - .2 * x), lag = Z.zmierz(pr(200), x => 40 - .08 * x); ok("wyrok: łagodny trawers nie przegrywa za to, że jest łagodny", Z.werdykt(lag, kop, "trawers").typ !== "nie" && Z.werdykt(lag, kop, "enduro").minusy.length > 0); const kr = Z.zmierz(pr(100), x => 40 - .1 * x); ok("wyrok: krótki zjazd niżej nie zjeżdża", Z.werdykt(kr, kop, "zjazd").minusy.some(q => /Schodzi tylko/.test(q)) && Z.werdykt(kr, kop, "zjazd").uwagi.some(q => /100 m zamiast całych 200 m/.test(q))); }
    ok("wyrok: ta sama linia to remis", Z.werdykt(S[0], S).typ === "remis"); const via = Z.szukaj(Z.siatkaDo(pk([0, 0], [200, 90], [400, 0]), { h: teren }), "trawers"); ok("szukanie: idzie przez zadany punkt", via.filter(q => q[2]).length === 3 && via.some(q => q[0] === 200 && q[1] === 90));
    const prosta = Array.from({ length: 101 }, (_, i) => ({ x: i * 2, z: 0, s: i * 2, a: 0, k: 0 })), prz = Z.przejazd(prosta, x => x < 60 ? 20 : x < 80 ? 20 - (x - 60) * .3 : x < 120 ? 14 : x < 150 ? 14 + (x - 120) * .1 : 17), zp = Z.zapowiedzi(prz);
    ok("jazda: spadek pod rowerem", bl(Z.spadekNa(prz, 70), -.3, .03) && bl(Z.spadekNa(prz, 20), 0, .001)); ok("jazda: zapowiada ściankę i podjazd", zp.length === 2 && zp[0].typ === "ścianka" && Math.abs(zp[0].a - 60) <= 4 && zp[1].typ === "podjazd" && bl(zp[1].dh, 3, .2), JSON.stringify(zp.map(q => [q.typ, Math.round(q.a), Math.round(q.b)])));
    const sam = Z.szukaj(Z.siatkaDo(pk([0, 0]), { h: (x, z) => -.1 * x, dalej: 200 }), "zjazd"); ok("najwięcej w dół z jednego punktu", sam[0][0] === 0 && sam.at(-1)[0] > 150, `do x = ${sam.at(-1)[0].toFixed(0)} m`);
    let bl2 = 0; for (const G of [pk([0, 0], [5, 0]), pk([0, 0], [1700, 0])]) try { Z.siatkaDo(G, { h }); } catch { bl2++; } ok("szukanie: za blisko i za daleko to błąd", bl2 === 2);
  }
  const g = zPuwg(doPuwg(53.5, 14.5).E, doPuwg(53.5, 14.5).N); ok("PUWG tam i z powrotem", bl(g.lat, 53.5, 1e-8) && bl(g.lon, 14.5, 1e-8)); ok("GPX: znaki specjalne", B.gpx("A<B&C", [[53.5, 14.5, 80]]).includes("A&lt;B&amp;C"));
  const w = 65, H = new Float32Array(w * w), O = f => { for (let i = 0; i < H.length; i++) H[i] = f(i % w - 32, (i / w | 0) - 32); const r = otwartosc(H, w, 12, 41, 1, 1); return [r[2 * (20 * 41 + 20)], r[2 * (20 * 41 + 20) + 1]]; };
  const ro = O((x, z) => .3 * z - .3 * Math.exp(-x * x / 2)), gr = O((x, z) => .3 * z + .3 * Math.exp(-x * x / 2)), pl = O((x, z) => .3 * z + .1 * x); ok("otwartość: rynna ciemna, grzbiet jasny, równy stok zero", ro[0] < -.03 && gr[0] > .03 && bl(pl[0], 0, 1e-6) && bl(pl[1], 0, 1e-6), `${ro[0].toFixed(3)} / ${gr[0].toFixed(3)}`);
}
{ // ulice z OpenStreetMap: linie i napisy mieszczą się na mapie, a nieoficjalne single nie wyciekają po nazwie
  const { readFileSync } = await import("node:fs"), U = JSON.parse(readFileSync(new URL("../public/tor/dane/las/ulice.json", import.meta.url))), P = JSON.parse(readFileSync(new URL("../public/tor/dane/las/przeglad.json", import.meta.url)));
  let poza = 0; for (const L of [...U.l.map(q => q.slice(1)), ...U.n.map(q => q.slice(2))]) { let a = 0, b = 0; for (let i = 0; i < L.length; i += 2) { a += L[i]; b += L[i + 1]; if (a < 0 || b < 0 || a > P.bokX * 10 || b > P.bokZ * 10) poza++; } }
  ok("ulice: wszystko na mapie", !poza && U.l.length > 3000 && U.n.length > 1000, `${U.l.length} odcinków, ${U.n.length} napisów`);
  const zakaz = [...U.n, ...U.p].map(q => q[0]).filter(n => /hash|singiel|singl|\(z jazd\)|bez nazwy/i.test(n)); ok("ulice: bez nazw singli", !zakaz.length, zakaz.join());
}
{ // inne trasy: na mapie, bez niczego poza nazwą, długością i linią
  const { readFileSync } = await import("node:fs"), I = JSON.parse(readFileSync(new URL("../public/tor/dane/las/inne-trasy.json", import.meta.url))), P = JSON.parse(readFileSync(new URL("../public/tor/dane/las/przeglad.json", import.meta.url)));
  let zla = 0; for (const t of I) { let a = 0, b = 0, m = 0; for (let i = 0; i < t.l.length; i += 2) { a += t.l[i]; b += t.l[i + 1]; if (i) m += Math.hypot(t.l[i], t.l[i + 1]) / 10; if (a < 0 || b < 0 || a > P.bokX * 10 || b > P.bokZ * 10) zla++; } if (Math.abs(m - t.m) > 3 + t.m * .01 || Object.keys(t).join() !== "n,m,l") zla++; }
  ok("inne trasy: na mapie i tylko nazwa, długość, linia", I.length === 30 && !zla, `${I.length} tras`);
}
console.log(zle ? `\n${zle} BŁĘDÓW` : "\nWszystko przechodzi"); process.exit(zle ? 1 : 0);
