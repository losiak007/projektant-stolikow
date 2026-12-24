// Testy silnika linii: node tools/test-tor.mjs
import { liczSkocznie, profilSkoczni, G } from "../public/tor/skocznia.js";
import * as L from "../public/tor/linia.js";
import { terenPlaski, doPuwg } from "../public/tor/teren.js";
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
console.log(zle ? `\n${zle} BŁĘDÓW` : "\nWszystko przechodzi"); process.exit(zle ? 1 : 0);
