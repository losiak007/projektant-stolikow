// Rysunki techniczne (SVG, zawsze 1:1 w pionie i poziomie) i arkusz do druku.
import { WB, naS, przekroj, ksztaltStolika, ziemia, kmh, dlugoscElementu, NAZWY, SKARPA } from "./linia.js";
export const n1 = (v, d = 2) => (Object.is(v, -0) || Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toFixed(d).replace(".", ",").replace("-", "−");
const st = r => Math.round(r * 57.29578);
const p2 = a => a.map(q => q.map(v => v.toFixed(1)).join(",")).join(" ");
const txt = (x, y, t, k = "", a = "middle", obr = 0) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${a}" class="${k}"${obr ? ` transform="rotate(${obr.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"` : ""}>${t}</text>`;
const lin = (x1, y1, x2, y2, k = "wym") => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${k}"/>`;
const tik = (x, y) => lin(x - 3.5, y + 3.5, x + 3.5, y - 3.5, "tik");
const szer = (t, r = 14) => t.length * r * 0.47;

// łańcuch wymiarów w poziomie; opis, który się nie mieści, schodzi piętro niżej na odnośniku
function lancuch(Y, odc) {
  let s = "", nizej = 0, ost = -1e9;
  for (const [a, b, t] of odc) {
    s += lin(a, Y, b, Y) + tik(a, Y) + tik(b, Y); const c = (a + b) / 2, w = szer(t);
    if (w < b - a - 6) s += txt(c, Y - 5, t);
    else { const x = Math.max(c, ost + w / 2 + 8); s += lin(c, Y, x, Y + 9, "odn") + txt(x, Y + 21, t); ost = x + w / 2; nizej = 1; }
  }
  return { s, dol: Y + (nizej ? 26 : 4) };
}

export function rysunekStolika(e, W = 380, loty = null) {
  const k = ksztaltStolika(e), M = 34, sk = Math.min((W - M - 18) / k.dlug, 105), X = x => M + x * sk;
  const szczyt = loty ? Math.max(0, ...loty.filter(Boolean).map(l => l.szczyt || 0)) : 0;
  const G0 = 40 + Math.max((k.h + szczyt) * sk + 14, k.h * sk + 40), Y = y => G0 - y * sk;
  const lx = X(k.X), ly = Y(k.h), bx = X(k.xKoniecBlatu), kx = X(k.dlug);
  let s = `<polygon class="ziemia" points="${p2([[X(0), G0], ...k.pts.map(p => [X(p[0]), Y(p[1])]), [kx, G0]])}"/>`;
  s += lin(4, G0, W - 4, G0, "grunt") + `<polyline class="kontur" points="${p2(k.pts.map(p => [X(p[0]), Y(p[1])]))}"/>`;
  // tory lotu
  if (loty) loty.forEach((l, i) => {
    if (!l) return; const pt = [], kon = Math.min(l.x ?? 99, (W - 6 - lx) / sk), n = 24, t = k.thE;
    for (let j = 0; j <= n; j++) { const d = kon * j / n; pt.push([lx + d * sk, ly - (d * Math.tan(t) - 9.81 * d * d / (2 * l.vx * l.vx)) * sk]); }
    s += `<polyline class="tor t${i}" points="${p2(pt)}"/>`; if (!l.poza) s += `<circle class="lad t${i}" cx="${pt[n][0].toFixed(1)}" cy="${pt[n][1].toFixed(1)}" r="3.6"/>`;
  });
  // lipa: kąt to wynik
  const gora = 18; s += lin(lx, ly - 3, lx, gora + 6, "odn") + txt(lx, gora, `lipa ${st(k.th)}°`, "", lx > W - 60 ? "end" : "middle");
  // długość po prostej, równolegle nad najazdem
  const a = k.al, ox = -Math.sin(a) * 17, oy = -Math.cos(a) * 17, x0 = X(0) + ox, y0 = G0 + oy, x1 = lx + ox, y1 = ly + oy;
  s += lin(X(0), G0, x0 + ox * 0.25, y0 + oy * 0.25, "odn") + lin(lx, ly, x1 + ox * 0.25, y1 + oy * 0.25, "odn") + lin(x0, y0, x1, y1) + tik(x0, y0) + tik(x1, y1);
  const td = `${n1(e.dl)}`; s += txt((x0 + x1) / 2 - Math.sin(a) * 5, (y0 + y1) / 2 - Math.cos(a) * 5, td, "", "middle", -a * 57.3);
  // cięciwa i ugięcie
  s += lin(X(0), G0, lx, ly, "ciec");
  const px = k.R * Math.sin(k.al), py = k.R * (1 - Math.cos(k.al)), qx = px - Math.sin(k.al) * k.ug, qy = py + Math.cos(k.al) * k.ug;
  s += lin(X(px), Y(py), X(qx), Y(qy), "ug");
  // wysokość lipy: na lewo od rysunku
  const hx = 13; s += lin(lx, ly, hx - 5, ly, "pom") + lin(hx, G0, hx, ly) + tik(hx, G0) + tik(hx, ly) + txt(hx - 3, (G0 + ly) / 2, n1(k.h), "", "middle", -90);
  // ugięcie: opis pod gruntem na odnośniku
  const uo = X(px); s += lin(uo, Y(py) + 1, uo, G0 + 8, "odnj") + txt(Math.max(uo, 48), G0 + 20, `ugięcie ${Math.round(k.ug * 100)} cm`, "ugt");
  const l1 = lancuch(G0 + 44, [[X(0), lx, `najazd ${n1(k.X)}`], [lx, bx, `blat ${n1(k.xk)}`], [bx, kx, `zeskok ${n1(k.dlug - k.xKoniecBlatu)}`]]);
  s += l1.s; for (const x of [X(0), lx, bx, kx]) s += lin(x, G0 + (x === lx ? 26 : 3), x, G0 + 48, "pom");
  const l2 = lancuch(l1.dol + 18, [[X(0), kx, `całość ${n1(k.dlug)} m`]]); s += l2.s;
  return svg(W, l2.dol + 4, s, `Przekrój stolika: najazd ${n1(e.dl)} m, lipa ${n1(e.h)} m, blat ${n1(k.xk)} m`);
}

export function rysunekGarbow(e, W = 380) {
  const M = 34, il = Math.min(e.n, 2), dl = il * e.dl, sk = Math.min((W - M - 18) / dl, 105), X = x => M + x * sk, G0 = 34 + e.h * sk, Y = y => G0 - y * sk;
  const pt = []; for (let i = 0; i <= 80; i++) { const x = dl * i / 80; pt.push([X(x), Y(e.h / 2 * (1 - Math.cos(2 * Math.PI * x / e.dl)))]); }
  let s = `<polygon class="ziemia" points="${p2([[X(0), G0], ...pt, [X(dl), G0]])}"/>` + lin(4, G0, W - 4, G0, "grunt") + `<polyline class="kontur" points="${p2(pt)}"/>`;
  s += lin(X(e.dl / 2), Y(e.h), 8, Y(e.h), "pom") + lin(13, G0, 13, Y(e.h)) + tik(13, G0) + tik(13, Y(e.h)) + txt(10, (G0 + Y(e.h)) / 2, n1(e.h), "", "middle", -90);
  const od = il > 1 ? [[X(e.dl / 2), X(e.dl * 1.5), `szczyt–szczyt ${n1(e.dl)}`]] : [[X(0), X(dl), `długość ${n1(e.dl)}`]];
  for (const [a, b] of od) s += lin(a, Y(e.h), a, G0 + 30, "pom") + lin(b, Y(e.h), b, G0 + 30, "pom");
  const l = lancuch(G0 + 26, od); s += l.s;
  return svg(W, l.dol + 6, s, "Przekrój garbów");
}

export function rysunekBandy(e, o, sz, W = 380) {
  const pk = przekroj({ beta: o.beta, wsp: 1, strona: 1 }, sz), a = pk[0][0], b = pk[pk.length - 1][0], ww = Math.max(...pk.map(p => p[1]));
  const ST = ww * SKARPA, sk = Math.min((W - 60) / (b - a + ST + 0.2), 105), X = x => 44 + (x - a) * sk, G0 = 30 + ww * sk, Y = y => G0 - y * sk;
  let s = `<polygon class="ziemia" points="${p2([[X(a), G0], ...pk.map(p => [X(p[0]), Y(p[1])]), [X(b + ST), G0]])}"/>` + lin(4, G0, W - 4, G0, "grunt")
    + `<polyline class="kontur" points="${p2(pk.map(p => [X(p[0]), Y(p[1])]))}"/>`;
  const kx = Math.min(X(b) + ST * sk + 14, W - 10);
  s += lin(X(b), Y(ww), kx + 4, Y(ww), "pom") + lin(kx, G0, kx, Y(ww)) + tik(kx, G0) + tik(kx, Y(ww)) + txt(kx - 5, (G0 + Y(ww)) / 2, n1(ww), "", "middle", -90);
  s += txt(X(b) - 6, Math.max(14, Y(ww) - 10), `ściana ${st(o.beta)}°`, "", "end");
  s += txt(X(a), G0 - 10, "środek łuku ←", "", "start");
  const l = lancuch(G0 + 26, [[X(a), X(b), `szerokość korony ${n1(b - a)}`]]); s += l.s;
  return svg(W, l.dol + 6, s, "Przekrój bandy w połowie łuku");
}
const svg = (w, h, s, opis) => `<svg viewBox="0 0 ${w} ${Math.ceil(h)}" width="100%" role="img" aria-label="${opis}" class="tech">${s}</svg>`;

/* ================= ROZWINIĘTY TOR ================= */
export function rozwiniety(l, prz, wer, zazn, W, H) {
  const S = l.S; let lo = 1e9, hi = -1e9; for (const p of S) { lo = Math.min(lo, p.grunt, p.y); hi = Math.max(hi, p.y); }
  const gora = 26, dol = 40, sk = Math.max(6, Math.min((W - 24) / l.dlug, (H - gora - dol - 8) / Math.max(0.8, hi - lo), 60)), ww = Math.max(W, l.dlug * sk + 24), hh = Math.max(H, (hi - lo) * sk + gora + dol + 8);
  const x0 = Math.max(12, (ww - l.dlug * sk) / 2), X = s => x0 + s * sk, Yb = hh - dol - 6, Y = y => Yb - (y - lo) * sk;
  const gr = [], to = []; let ost = -9; for (const p of S) if (p.s - ost > 0.8 / sk || p === S[S.length - 1]) { gr.push([X(p.s), Y(p.grunt)]); to.push([X(p.s), Y(p.y)]); ost = p.s; }
  let s = "";
  if (zazn != null && l.els[zazn]) s += `<rect x="${X(l.els[zazn].od)}" y="0" width="${l.els[zazn].dlug * sk}" height="${hh - dol}" class="tlo-z"/>`;
  s += `<polygon class="ziemia" points="${p2([...to, ...gr.slice().reverse()])}"/><polygon class="podgrunt" points="${p2([...gr, [X(l.dlug), hh - dol], [X(0), hh - dol]])}"/><polyline class="kontur" points="${p2(to)}"/>`;
  prz.forEach((pr, r) => pr.loty.forEach(L => { const kon = L.poza ? Math.min(L.s0 + 6, l.dlug) : L.s1, pt = []; for (let j = 0; j <= 16; j++) { const q = L.s0 + (kon - L.s0) * j / 16; pt.push([X(q), Y(L.tor(q))]); } s += `<polyline class="tor t${r}" points="${p2(pt)}"/>`; }));
  let zaj = -1e9;
  l.els.forEach((o, i) => {
    const a = X(o.od), w = o.dlug * sk, naz = `${i + 1} ${NAZWY[o.e.typ]}`, p = wer[i].poziom, y = hh - dol + 4;
    s += `<g class="seg p${p}${i === zazn ? " z" : ""}" data-i="${i}" tabindex="0" role="button" aria-label="${naz}. ${wer[i].zdanie}"><rect x="${a + 0.75}" y="${y}" width="${Math.max(3, w - 1.5)}" height="30"/>`
      + txt(a + w / 2, y + 20, szer(naz, 15) < w - 8 ? naz : w > 14 ? i + 1 : "") + `</g>`;
    const v = wer[i].v.filter(Number.isFinite).map(q => Math.round(kmh(q)));
    if (v.length && a - 2 > zaj) { const t = v.length > 1 ? `${Math.min(...v)}–${Math.max(...v)}` : `${v[0]}`; s += lin(a, 20, a, Y(naS(S, o.od).y) - 3, "odn") + txt(a + 3, 15, t + (i === 0 ? " km/h" : ""), "pred", "start"); zaj = a + szer(t + (i === 0 ? " km/h" : ""), 14) + 8; }
  });
  s += `<line id="kursor" class="kursor" x1="-9" x2="-9" y1="0" y2="${hh - dol}"/>`;
  return { html: `<svg width="${ww}" height="${hh}" class="tech rozw">${s}</svg>`, X, naS: x => (x - x0) / sk };
}

/* ================= ARKUSZ ================= */
const opisEl = e => e.typ === "stolik" ? `najazd ${n1(e.dl)} m po prostej, lipa ${n1(e.h)} m, ugięcie ${Math.round(e.ug * 100)} cm, blat ${n1(e.blat)} m`
  : e.typ === "garby" ? `${e.n} szt., szczyt co ${n1(e.dl)} m, wysokość ${n1(e.h)} m`
  : e.typ === "banda" ? `${Math.abs(e.kat)}° w ${e.kat > 0 ? "prawo" : "lewo"}, promień osi ${n1(e.r)} m, ściana ${n1(e.h)} m` : `${n1(e.dl)} m`;
export { opisEl };
export function paliki(l) {
  const out = [], z = l.S[0].grunt; let nr = 0;
  l.els.forEach((o, i) => {
    const k = o.e.typ === "prosta" ? 5 : o.e.typ === "banda" ? 1 : 0.5, zb = new Set([0]);
    for (let d = k; d < o.dlug - 0.15; d += k) zb.add(+d.toFixed(2));
    if (o.ks) { zb.add(o.ks.xLipa); zb.add(o.ks.xKoniecBlatu); }
    if (o.e.typ === "garby") for (let q = 0; q < o.e.n; q++) zb.add((q + 0.5) * o.e.dl);
    if (i === l.els.length - 1) zb.add(o.dlug);
    [...zb].sort((a, b) => a - b).forEach(d => { const q = naS(l.S, o.od + d); out.push({ nr: nr++, el: i, d, s: o.od + d, x: q.x, zz: q.z, nad: q.dy, wzgl: q.y - z, co: o.ks && d === o.ks.xLipa ? "LIPA" : o.ks && d === o.ks.xKoniecBlatu ? "koniec blatu" : d === 0 ? "początek" : "" }); });
  });
  return out;
}
export function csvPalikow(l) {
  const t = l.teren, g = t.N0 != null;
  return "\ufeffnr;element;od poczatku linii [m];nad gruntem [m];wzgledem palika 0 [m];uwagi" + (g ? ";PUWG92 X polnoc;PUWG92 Y wschod" : ";x [m];y [m]") + "\n"
    + paliki(l).map(p => [p.nr, `${p.el + 1} ${NAZWY[l.els[p.el].e.typ]}`, n1(p.s), n1(p.nad), n1(p.wzgl), p.co, g ? n1(t.N0 - p.zz) : n1(p.x), g ? n1(t.E0 + p.x) : n1(-p.zz)].join(";").replace(/−/g, "-")).join("\n");
}
export function arkusz(l, proj, prz, wer) {
  const zi = ziemia(l), na = zi.reduce((s, q) => s + q.nasyp, 0), wy = zi.reduce((s, q) => s + q.wykop, 0), pal = paliki(l);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of l.S) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const m = 3, sk = Math.min(700 / (x1 - x0 + 2 * m), 330 / (z1 - z0 + 2 * m)), X = x => (x - x0 + m) * sk, Z = z => (z - z0 + m) * sk, PW = (x1 - x0 + 2 * m) * sk, PH = Math.max(60, (z1 - z0 + 2 * m) * sk);
  const pl = l.S.filter((_, i) => i % 4 === 0 || i === l.S.length - 1);
  let s = `<polyline points="${p2(pl.map(p => [X(p.x), Z(p.z)]))}" style="fill:none;stroke:#ccc;stroke-width:${(l.szer * sk).toFixed(1)};stroke-linejoin:round"/><polyline class="kontur" points="${p2(pl.map(p => [X(p.x), Z(p.z)]))}"/>`;
  l.els.forEach((o, i) => { const q = naS(l.S, o.od), c = naS(l.S, o.od + o.dlug / 2), d = l.szer * sk / 2 + 11; s += lin(X(q.x) + Math.sin(q.a) * 7, Z(q.z) - Math.cos(q.a) * 7, X(q.x) - Math.sin(q.a) * 7, Z(q.z) + Math.cos(q.a) * 7, "tik") + txt(X(c.x) + Math.sin(c.a) * d, Z(c.z) - Math.cos(c.a) * d + 5, i + 1); });
  const pn = l.teren.N0 != null ? txt(PW - 12, 14, "N") + lin(PW - 12, 40, PW - 12, 18) + lin(PW - 12, 18, PW - 16, 26) + lin(PW - 12, 18, PW - 8, 26) : "";
  const pas = lin(10, PH - 8, 10 + 5 * sk, PH - 8) + tik(10, PH - 8) + tik(10 + 5 * sk, PH - 8) + txt(10 + 2.5 * sk, PH - 13, "5 m");
  const data = new Date().toLocaleDateString("pl-PL"), esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  let h = `<h1>${esc(proj.nazwa || "Linia bez nazwy")}</h1><p>Arkusz wykonawczy, ${data}. Długość ${n1(l.dlug, 0)} m, szerokość korony ${n1(l.szer)} m, skarpy 1 : ${n1(SKARPA)}.${l.teren.N0 != null ? ` Punkt odniesienia: ${l.teren.lat.toFixed(5)}, ${l.teren.lon.toFixed(5)}.` : ""}</p>
  <p class="wazne">To szacunek z modelu, nie projekt budowlany. Przed koparką: zmierz prędkość na dojeździe, zaniweluj palik 0 oraz początki i końce elementów. Po budowie sprawdź przejazdem, zaczynając wolno.</p>
  <div style="max-width:${Math.ceil(PW)}px">${svg(Math.ceil(PW), PH, s + pn + pas, "Plan linii")}</div>
  <h2>Elementy</h2><table><tr><th>Nr</th><th>Element</th><th>Od</th><th>Do</th><th>Wymiary</th><th>Prędkość na wjeździe</th><th>Nasyp</th><th>Wykop</th></tr>`;
  l.els.forEach((o, i) => { const v = wer[i].v.filter(Number.isFinite).map(q => Math.round(kmh(q))); h += `<tr><td>${i + 1}</td><td>${NAZWY[o.e.typ]}</td><td>${n1(o.od, 1)}</td><td>${n1(o.do, 1)}</td><td>${opisEl(o.e)}</td><td>${v.length ? `ok. ${Math.min(...v)}–${Math.max(...v)} km/h` : "nie dojeżdża"}</td><td>${n1(zi[i].nasyp, 1)}</td><td>${n1(zi[i].wykop, 1)}</td></tr>`; });
  h += `<tr><th colspan="6">Razem ubitej ziemi, m³ (z dokładnością ok. ±25%)</th><th>${n1(na, 1)}</th><th>${n1(wy, 1)}</th></tr></table><p>Ziemi luzem trzeba więcej niż ubitej. Licząc 25% na zagęszczenie (założenie): ok. ${Math.ceil(na * 1.25)} m³.</p>`;
  l.els.forEach((o, i) => {
    if (o.e.typ === "prosta") return; const e = o.e;
    h += `<section><h2>${i + 1}. ${NAZWY[e.typ]}</h2><p>${opisEl(e)}. Początek ${n1(o.od, 1)} m od startu, grunt ${Math.abs(o.spadek) < 0.005 ? "równy" : `${o.spadek > 0 ? "opada" : "wznosi się"} ${n1(Math.abs(o.spadek) * 100, 0)}%`}.</p>`
      + (e.typ === "stolik" ? rysunekStolika(e, 700) : e.typ === "garby" ? rysunekGarbow(e, 700) : rysunekBandy(e, o, l.szer, 700))
      + `<table class="pal"><tr><th>Palik</th><th>Od początku elementu</th><th>Wysokość nad gruntem</th><th>Względem palika 0</th><th></th></tr>`
      + pal.filter(p => p.el === i).map(p => `<tr${p.co === "LIPA" ? ' class="lipa"' : ""}><td>${p.nr}</td><td>${n1(p.d)}</td><td>${n1(p.nad)}</td><td>${n1(p.wzgl)}</td><td>${p.co}</td></tr>`).join("") + "</table>"
      + (e.typ === "stolik" ? `<p>Kontrola po usypaniu: przyłóż prostą łatę od podstawy do lipy (${n1(e.dl)} m). W najgłębszym miejscu ma być ${Math.round(o.ks.ug * 100)} cm prześwitu. Kąt lipy wychodzi wtedy ${st(o.ks.th)}°.</p>` : "") + "</section>";
  });
  return h;
}
void WB; void dlugoscElementu;
