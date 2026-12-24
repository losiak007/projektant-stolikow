import * as L from "./linia.js";
import { terenPlaski, terenZSiatki, pobierzTeren, czytajWspolrzedne, adresOrto, znajdzMiejsce } from "./teren.js";
import * as R from "./rysunki.js";
const $ = id => document.getElementById(id), { n1 } = R, st = r => Math.round(r * 57.29578);
const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/* ---------- stan ---------- */
let proj, teren, zazn = null, linia, prz, wer, hist = [], scena = null, widok = "skos";
const WZORY = {
  rodzinna: { t: "Linia rodzinna", o: "Dwa stoliki, garby i banda na łagodnym spadku", v0: 12, spadek: 7, kier: 45, plan: [["prosta", 14], ["stolik"], ["prosta", 10], ["garby", 3, 3.4, 0.3], ["prosta", 5], ["banda", 90], ["prosta", 8], ["stolik"], ["prosta", 10]] },
  hopka: { t: "Jedna hopka", o: "Dojazd, stolik i wybieg", v0: 18, spadek: 3, plan: [["prosta", 10], ["stolik"], ["prosta", 10]] },
  pump: { t: "Pump track, owal", o: "Garby i dwie bandy 180°, zamknięta pętla", v0: 15, spadek: 0, pompuje: true, rowno: true, plan: [["garby", 4, 3, 0.3], ["banda", 180, 3, 0.85], ["garby", 4, 3, 0.3], ["banda", 180, 3, 0.85]] },
};
const predkosci = (p, t, od = p.elementy.length) => {            // prędkości na końcu elementu nr od-1
  if (!od) return L.RIDERZY.map(r => p.v0 / 3.6 * r.start);
  const q = { ...p, elementy: p.elementy.slice(0, od) }, l = L.zbuduj(q, t); return L.przejazdy(l, q).map(x => x.V[x.V.length - 1]);
};
const najszybszy = (v, p) => [v[2], v[1], v[0]].find(Number.isFinite) || p.v0 / 3.6;
function zrob(p, t, typ, i, arg = {}) {
  const v = najszybszy(predkosci(p, t, i), p);
  if (typ === "prosta") return { typ, dl: arg.dl ?? 6 };
  if (typ === "garby") return { typ, n: arg.n ?? 3, dl: arg.dl ?? 3.2, h: arg.h ?? 0.3 };
  if (typ === "banda") { const b = L.dobierzBande(v, arg.kat ?? 90); return arg.r ? { ...b, r: arg.r, h: arg.h } : b; }
  return L.dobierzStolik(v * 1.05, arg.strom ?? "lagodna", spadekPrzy(p, t, i));
}
function spadekPrzy(p, t, i) { const q = { ...p, elementy: [...p.elementy.slice(0, i), { typ: "prosta", dl: 6 }] }, l = L.zbuduj(q, t); return Math.max(-0.12, Math.min(0.15, l.els[i].spadek)); }
function zWzoru(id) {
  const w = WZORY[id], lid = teren?.typ === "lidar", t = lid ? teren : terenPlaski(w.spadek, w.kier || 0);
  const p = { v: 1, nazwa: w.t, v0: w.v0, szer: 1.5, pompuje: !!w.pompuje, rowno: !!w.rowno, start: { x: 0, z: 0, kat: 0 }, teren: lid ? proj.teren : { typ: "plaski", spadek: w.spadek, kier: w.kier || 0 }, elementy: [] };
  if (lid) { const wst = { ...p, start: { x: 0, z: 0, kat: 0 }, elementy: w.plan.map(([typ, a, b, c]) => typ === "prosta" ? { typ, dl: a } : typ === "garby" ? { typ, n: a, dl: b, h: c } : typ === "banda" ? { typ, kat: a, r: b ?? 5, h: c ?? 0.7 } : { typ: "stolik", dl: 2.4, h: 0.6, ug: 0.1, blat: 2 }) }; p.start = miejsce(wst, t) || p.start; }
  for (const [typ, a, b, c] of w.plan) p.elementy.push(zrob(p, t, typ, p.elementy.length, typ === "garby" ? { n: a, dl: b, h: c } : typ === "banda" ? { kat: a, r: b, h: c } : { dl: a }));
  return [p, t];
}
function miejsce(p, t) {
  const S = L.zbuduj({ ...p, start: { x: 0, z: 0, kat: 0 } }, terenPlaski(0)).S, plan = []; let ost = -9; for (const q of S) if (q.s - ost >= 2) { plan.push([q.x, q.z]); ost = q.s; }
  return plan.length > 2 ? znajdzMiejsce(t, plan, p.rowno ? 0 : 0.05) : null;
}
const koduj = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const odkoduj = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
// link może przyjść od kogokolwiek: bierzemy tylko znane pola i liczby w sensownych granicach
function oczysc(o) {
  const l = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, p = { v: 1, nazwa: String(o.nazwa ?? "").slice(0, 60), v0: l(o.v0, 3, 45, 12), szer: l(o.szer, 0.8, 4, 1.5), pompuje: !!o.pompuje, rowno: !!o.rowno, start: { x: l(o.start?.x, -500, 500, 0), z: l(o.start?.z, -500, 500, 0), kat: l(o.start?.kat, -720, 720, 0) } };
  p.teren = o.teren?.typ === "lidar" ? { typ: "lidar", lat: l(o.teren.lat, 48, 55, 53.4), lon: l(o.teren.lon, 14, 25, 14.5), orto: !!o.teren.orto } : { typ: "plaski", spadek: l(o.teren?.spadek, -15, 15, 0), kier: l(o.teren?.kier, -360, 360, 0) };
  p.elementy = (Array.isArray(o.elementy) ? o.elementy : []).slice(0, 60).map(e => {
    const w = e.typ === "stolik" ? { typ: "stolik", dl: l(e.dl, 1, 7, 2.5), h: l(e.h, 0.2, 2.5, 0.6), ug: l(e.ug, 0, 0.8, 0.1), blat: l(e.blat, 1, 12, 2) }
      : e.typ === "garby" ? { typ: "garby", n: Math.round(l(e.n, 1, 15, 3)), dl: l(e.dl, 1.5, 8, 3), h: l(e.h, 0.1, 1, 0.3) }
      : e.typ === "banda" ? { typ: "banda", kat: l(e.kat, -270, 270, 90) || 90, r: l(e.r, 1.8, 20, 4), h: l(e.h, 0.1, 1.5, 0.7) } : { typ: "prosta", dl: l(e.dl, 0.5, 100, 6) };
    if (e.vZm) w.vZm = l(e.vZm, 3, 60, 20); return w;
  });
  return p;
}

/* ---------- przeliczenie ---------- */
let zapis = 0;
function przelicz({ historia = true, adres = true } = {}) {
  linia = L.zbuduj(proj, teren); linia.pompuje = proj.pompuje; prz = L.przejazdy(linia, proj); wer = linia.els.map((_, i) => L.werdykt(linia, prz, i));
  if (zazn != null && zazn >= proj.elementy.length) zazn = proj.elementy.length ? proj.elementy.length - 1 : null;
  scena?.pokaz(linia, prz, wer, zazn); rysujTor(); panel();
  if (historia) { const s = JSON.stringify(proj); if (hist[hist.length - 1] !== s) { hist.push(s); if (hist.length > 80) hist.shift(); } $("b-cofnij").disabled = hist.length < 2; }
  if (adres) { clearTimeout(zapis); zapis = setTimeout(() => { try { localStorage.setItem("tor-projekt", JSON.stringify(proj)); } catch { /* prywatne okno */ } }, 300); }
}
function rysujTor() {
  const b = $("tor"), sx = b.scrollLeft, r = R.rozwiniety(linia, prz, wer, zazn, b.clientWidth - 2, b.clientHeight - 14); b.innerHTML = r.html; b.scrollLeft = sx; b._r = r;
}
function wybierz(i, leci = true) {
  zazn = i; scena?.pokaz(linia, prz, wer, zazn); rysujTor(); panel(); if (leci && i != null && widok === "skos") scena?.naElement(i);
  const o = linia.els[i], b = $("tor"); if (o && b._r) { const x = b._r.X(o.od); if (x < b.scrollLeft || x > b.scrollLeft + b.clientWidth - 60) b.scrollLeft = x - 80; }
}
function kom(t, ms = 3500) { const k = $("kom"); k.textContent = t; k.hidden = !t; clearTimeout(k._t); if (ms) k._t = setTimeout(() => k.hidden = true, ms); }

/* ---------- panel ---------- */
const POLA = {
  prosta: [["dl", "Długość", 1, "m", 0.5, 60, 0.5, 1]],
  stolik: [["dl", "Długość najazdu", 1, "m", 1, 7, 0.05, 2, "Taśma po prostej od podstawy do lipy"], ["h", "Wysokość lipy", 1, "m", 0.2, 2.5, 0.05, 2], ["ug", "Ugięcie", 100, "cm", 0, 0.8, 0.01, 0, "Prześwit pod taśmą w najgłębszym miejscu. 0 to deska"], ["blat", "Długość blatu", 1, "m", 1, 12, 0.1, 2]],
  garby: [["n", "Ile garbów", 1, "szt.", 1, 15, 1, 0], ["dl", "Od szczytu do szczytu", 1, "m", 1.5, 8, 0.1, 2], ["h", "Wysokość", 1, "m", 0.1, 1, 0.05, 2]],
  banda: [["kat", "Skręt", 1, "°", -270, 270, 15, 0, "Plus w prawo, minus w lewo"], ["r", "Promień linii przejazdu", 1, "m", 1.8, 20, 0.5, 2], ["h", "Wysokość ściany", 1, "m", 0.1, 1.5, 0.05, 2]],
};
const pole = (id, naz, j, wart, hint = "") => `<div class="pole"><label for="${id}">${naz}${j ? `, ${j}` : ""}</label><button data-kr="-1" data-f="${id}" aria-label="${naz}: mniej">−</button><input id="${id}" inputmode="decimal" value="${wart}"><button data-kr="1" data-f="${id}" aria-label="${naz}: więcej">+</button>${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
const STAN = ["Mieści się w założeniach modelu", "Uwaga", "Do poprawy"];
const fakty = f => `<dl class="fakty">${f.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
const zakres = v => { const q = v.filter(Number.isFinite).map(x => Math.round(L.kmh(x))); return q.length ? (Math.min(...q) === Math.max(...q) ? `ok. ${q[0]} km/h` : `${Math.min(...q)}–${Math.max(...q)} km/h`) : "nie dojeżdża"; };
function panel() {
  const p = $("panel"), akt = document.activeElement?.id, sc = p.scrollTop; p.innerHTML = zazn == null || !linia.els[zazn] ? panelLinii() : panelElementu(zazn); p.scrollTop = sc;
  if (akt && p.contains($(akt))) $(akt).focus();
}
function panelLinii() {
  const z = L.ziemia(linia), na = z.reduce((s, q) => s + q.nasyp, 0), wy = z.reduce((s, q) => s + q.wykop, 0), zle = wer.map((w, i) => ({ ...w, i })).filter(w => w.p !== 0 && w.poziom > 0).sort((a, b) => b.poziom - a.poziom);
  const S = linia.S, sp = S[0].grunt - S[S.length - 1].grunt, dk = Math.hypot(linia.koniec.x - S[0].x, linia.koniec.z - S[0].z), petla = Math.abs(linia.els.reduce((s, o) => s + (o.e.typ === "banda" ? o.e.kat : 0), 0)) >= 300;
  return `<div class="gora"><h2>Cała linia</h2></div>`
    + (!linia.els.length ? `<p class="wer">Dodaj pierwszy element przyciskami pod widokiem.</p>` : zle.length ? `<p class="wer p${zle[0].poziom}">${zle.length === 1 ? "Jedno miejsce wymaga" : `${zle.length} ${zle.length < 5 ? "miejsca wymagają" : "miejsc wymaga"}`} uwagi.</p><ul class="reszta">${zle.map(w => `<li><a href="#" data-idz="${w.i}">${w.i + 1}. ${L.NAZWY[linia.els[w.i].e.typ]}</a>: ${w.zdanie}</li>`).join("")}</ul>` : `<p class="wer"><small>${STAN[0]}</small>Żaden element nie zgłasza uwag.</p>`)
    + pole("g-v0", "Prędkość na starcie", "km/h", n1(proj.v0, 0), "Średni rider. Wolny rusza 25% wolniej, szybki 25% szybciej") + pole("g-szer", "Szerokość jazdy", "m", n1(proj.szer))
    + `<p><label><input type="checkbox" id="g-pompa" ${proj.pompuje ? "checked" : ""}> Riderzy pompują na garbach <span class="hint">(szacunek)</span></label></p>`
    + `<p><label><input type="checkbox" id="g-rowno" ${proj.rowno ? "checked" : ""}> Wyrównaj teren pod całą linią <span class="hint">(płyta pod pump track)</span></label></p>`
    + fakty([["Długość", `${n1(linia.dlug, 0)} m`], [sp >= 0 ? "Spadek od startu do mety" : "Podjazd od startu do mety", `${n1(Math.abs(sp), 1)} m`], ["Ubita ziemia w nasypach", `${Math.round(na * 0.75)}–${Math.ceil(na * 1.25)} m³`], ["Wykop", `ok. ${n1(wy, 0)} m³`], ...(petla ? [["Do domknięcia pętli brakuje", dk < 0.1 ? "nic, domknięta" : `${n1(dk, 1)} m`]] : [])])
    + (teren.typ === "lidar" ? `<div class="rz"><button data-a="miejsce">Znajdź miejsce na tym terenie</button></div>` : "")
    + `<p class="uwaga">Prędkości to szacunek: toczenia opon po ziemi nikt porządnie nie zmierzył. Zmierz przejazd licznikiem i wpisz go w elemencie, zanim zamówisz koparkę.</p><p class="uwaga"><a href="../">Stary projektant jednej hopki</a></p>`;
}
function panelElementu(i) {
  const o = linia.els[i], e = o.e, w = wer[i], ost = linia.els.length - 1; let rys, f = [["Prędkość na wjeździe", zakres(w.v)]], dob = "", leg = "";
  if (e.typ === "stolik") {
    const k = o.ks, loty = prz.map(p => p.loty.find(q => q.o === o)); rys = R.rysunekStolika(e, 380, loty);
    leg = `<div class="leg">${loty.map((q, j) => `<span><b style="background:var(--v${j})"></b>${L.RIDERZY[j].nazwa}${q ? (q.poza ? ": za linię" : `: ${n1(q.x, 1)} m`) : ": nie wjedzie"}</span>`).join("")}</div>`;
    dob = `<div class="dob" role="group" aria-label="Dobierz wymiary do prędkości"><button data-dob="lagodna">Dobierz: łagodna</button><button data-dob="srednia">średnia</button><button data-dob="stroma">stroma</button></div><p class="uwaga" style="margin-top:4px">Liczy wymiary pod szybkiego ridera z zapasem 5%, żeby wolniejsi siadali na blacie.</p>`;
    const H = Math.max(...loty.filter(q => q && !q.poza).map(q => q.efh), 0);
    f.push(["Kąt lipy (wynik)", `${st(k.th)}°`], ["Rower wybija się pod kątem", `${st(k.thE)}°`], ["Promień najazdu", `${n1(k.R, 1)} m`], ["Hopka zrobiona na", `ok. ${Math.round(L.kmh(k.vProj))} km/h`], ["Najtwardsze lądowanie", `jak z ${n1(H, 1)} m`]);
  } else if (e.typ === "garby") { rys = R.rysunekGarbow(e); f.push(["Proporcja długość : wysokość", `${n1(e.dl / e.h, 0)} : 1`], ["Długość razem", `${n1(o.dlug, 1)} m`]); }
  else if (e.typ === "banda") {
    rys = R.rysunekBandy(e, o, proj.szer); f.push(["Ściana (wynik)", `${st(o.beta)}°`], ["Nie wymaga przyczepności przy", `ok. ${Math.round(L.kmh(Math.sqrt(9.81 * e.r * Math.tan(o.beta))))} km/h`], ["Na śliskim trzyma do", `ok. ${Math.min(60, Math.round(L.kmh(L.vMaxBandy(e.r, o.beta, 0.2))))} km/h`], ["Długość po łuku", `${n1(o.dlug, 1)} m`]);
    dob = `<div class="dob"><button data-dob="banda">Dobierz do prędkości</button><button data-dob="odwroc">Skręć w drugą stronę</button></div>`;
  } else f.push(["Grunt", Math.abs(o.spadek) < 0.005 ? "równy" : `${o.spadek > 0 ? "opada" : "wznosi się"} ${n1(Math.abs(o.spadek) * 100, 0)}%`]);
  if (e.typ !== "prosta") f.push(["Ziemia w nasypie", `ok. ${n1(L.ziemia(linia)[i].nasyp, 1)} m³`]);
  return `<div class="gora"><h2>${i + 1}. ${L.NAZWY[e.typ]}</h2><div><button data-a="lewo" ${i ? "" : "disabled"} title="Przesuń wcześniej">←</button><button data-a="prawo" ${i < ost ? "" : "disabled"} title="Przesuń dalej">→</button><button data-a="usun">Usuń</button><button data-a="linia">Cała linia</button></div></div>
  <p class="wer p${w.poziom}"><small>${STAN[w.poziom]}</small>${w.zdanie}</p>${w.reszta.length ? `<ul class="reszta">${w.reszta.map(t => `<li>${t}</li>`).join("")}</ul>` : ""}
  ${rys ? `<div class="rys">${rys}</div>${leg}` : ""}${dob}`
    + POLA[e.typ].map(([k, n, m, j, , , , d, h]) => pole(`f-${k}`, n, j, n1(e[k] * m, d), h)).join("")
    + pole("f-vZm", "Zmierzona prędkość", "km/h", e.vZm ? n1(e.vZm, 0) : "", "Średni rider na wjeździe. Puste pole: liczy model") + fakty(f);
}
function ustawPole(id, wart) {                                  // wart: liczba w jednostkach pola, null = wyczyść
  const [g, k] = [id.slice(0, 1), id.slice(2)];
  if (g === "g") { if (wart == null) return panel(); proj[k] = k === "v0" ? Math.min(45, Math.max(3, wart)) : Math.min(4, Math.max(0.8, wart)); return przelicz(); }
  const e = proj.elementy[zazn];
  if (k === "vZm") { if (wart) e.vZm = Math.min(60, Math.max(3, Math.round(wart))); else delete e.vZm; return przelicz(); }
  const f = POLA[e.typ].find(q => q[0] === k); if (wart == null) return panel();
  let v = Math.min(f[5], Math.max(f[4], wart / f[2])); if (k === "n") v = Math.round(v); if (k === "kat" && Math.abs(v) < 10) v = e.kat > 0 ? -15 : 15;
  e[k] = Math.round(v * 1000) / 1000;
  if (e.typ === "stolik") { e.h = Math.min(e.h, Math.floor(e.dl * 0.6 * 100) / 100); e.ug = Math.min(e.ug, Math.floor(L.najazd(e.dl, e.h, 9).ugMax * 100) / 100); if (k === "ug" && v > e.ug + 1e-6) kom(`Przy tej długości i wysokości więcej niż ${Math.round(e.ug * 100)} cm ugięcia już podcina ziemię.`); }
  przelicz();
}
const liczba = t => { const v = parseFloat(String(t).replace(",", ".").replace("−", "-")); return Number.isFinite(v) ? v : null; };
$("panel").addEventListener("change", ev => { if (ev.target.id === "g-pompa") { proj.pompuje = ev.target.checked; przelicz(); } else if (ev.target.id === "g-rowno") { proj.rowno = ev.target.checked; przelicz(); } else if (/^[fg]-/.test(ev.target.id)) ustawPole(ev.target.id, liczba(ev.target.value)); });
$("panel").addEventListener("keydown", ev => { if (/^[fg]-/.test(ev.target.id) && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); krok(ev.target.id, ev.key === "ArrowUp" ? 1 : -1); } });
function krok(id, s) {
  const k = id.slice(2), e = proj.elementy[zazn]; if (id === "g-v0") return ustawPole(id, proj.v0 + s); if (id === "g-szer") return ustawPole(id, proj.szer + s * 0.1);
  if (k === "vZm") return ustawPole(id, (e.vZm || Math.round(L.kmh(wer[zazn].v[1] || proj.v0 / 3.6))) + s);
  const f = POLA[e.typ].find(q => q[0] === k); let v = e[k] + s * f[6]; if (k === "kat" && Math.abs(v) < 10) v = s * 15; ustawPole(id, v * f[2]);
}
$("panel").addEventListener("click", ev => {
  const b = ev.target.closest("button,a"); if (!b) return; const d = b.dataset, E = proj.elementy;
  if (d.idz) { ev.preventDefault(); return wybierz(+d.idz); }
  if (d.f) return krok(d.f, +d.kr);
  if (d.dob) {
    const e = E[zazn]; if (d.dob === "odwroc") e.kat = -e.kat;
    else { const v = wer[zazn].v, vm = [v[2], v[1], v[0]].find(Number.isFinite) || proj.v0 / 3.6; const n = d.dob === "banda" ? L.dobierzBande(v ? vm : 5, e.kat) : L.dobierzStolik(vm * 1.05, d.dob, spadekPrzy(proj, teren, zazn)); E[zazn] = { ...n, ...(e.vZm ? { vZm: e.vZm } : {}) }; }
    return przelicz();
  }
  if (d.a === "miejsce") { const m = miejsce(proj, teren); if (!m) return kom("Linia nie mieści się na tym kawałku terenu. Skróć ją."); proj.start = m; przelicz(); return ustawWidok("skos"); }
  if (d.a === "linia") { wybierz(null); if (widok !== "siodlo") ustawWidok(widok); return; } if (d.a === "usun") { E.splice(zazn, 1); zazn = E.length ? Math.min(zazn, E.length - 1) : null; return przelicz(); }
  const c = zazn + (d.a === "lewo" ? -1 : 1); if (d.a && E[c]) { [E[zazn], E[c]] = [E[c], E[zazn]]; zazn = c; przelicz(); }
});

/* ---------- dodawanie, rozwinięty tor ---------- */
$("dodaj").innerHTML = `<span id="dod-op"></span>` + [["prosta", "Prosta"], ["stolik", "Stolik"], ["garby", "Garby"], ["banda-", "Banda w lewo"], ["banda", "Banda w prawo"]].map(([k, n]) => `<button data-d="${k}">${n}</button>`).join("");
$("dod-op").textContent = "Dodaj za zaznaczonym:";
$("dodaj").addEventListener("click", ev => {
  const d = ev.target.dataset.d; if (!d) return; if (proj.elementy.length >= 60) return kom("60 elementów to maksimum.");
  const i = zazn == null ? proj.elementy.length : zazn + 1, typ = d.replace("-", ""); proj.elementy.splice(i, 0, zrob(proj, teren, typ, i, d === "banda-" ? { kat: -90 } : {})); zazn = i; przelicz(); wybierz(i);
});
$("tor").addEventListener("click", ev => { const g = ev.target.closest(".seg"); if (g) return wybierz(+g.dataset.i); });
$("tor").addEventListener("keydown", ev => { const g = ev.target.closest(".seg"); if (g && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); wybierz(+g.dataset.i); $("tor").querySelector(".seg.z")?.focus(); } });

/* ---------- widoki ---------- */
document.querySelector(".widoki").addEventListener("click", ev => { const w = ev.target.dataset.w; if (w) ustawWidok(w); });
function ustawWidok(w) {
  widok = w; document.querySelectorAll(".widoki button").forEach(b => b.setAttribute("aria-pressed", b.dataset.w === w)); $("siodlo").hidden = w !== "siodlo";
  if (w === "siodlo") { const s = zazn != null ? Math.max(0, linia.els[zazn].od - 5) : 0; $("siodlo-s").max = linia.dlug; $("siodlo-s").value = s; jedz(s); } else { kursor(-9); scena?.widok(w); }
}
const kursor = s => { const k = document.getElementById("kursor"), x = s < 0 ? -9 : $("tor")._r.X(s); k?.setAttribute("x1", x); k?.setAttribute("x2", x); };
const jedz = s => { scena?.zSiodla(s); kursor(s); };
$("siodlo-s").addEventListener("input", ev => jedz(+ev.target.value));

/* ---------- teren ---------- */
const klucz = t => `tor-teren-${(+t.lat).toFixed(5)}-${(+t.lon).toFixed(5)}`;
async function dajTeren(o, postep) {
  if (o.typ !== "lidar") return terenPlaski(o.spadek, o.kier || 0);
  try { const z = localStorage.getItem(klucz(o)); if (z) return terenZSiatki(JSON.parse(z)); } catch { /* brak pamięci */ }
  const t = await pobierzTeren(o.lat, o.lon, 120, 2, postep), { n, krok, lat, lon, N0, E0, npm, H } = t;
  try { localStorage.setItem(klucz(o), JSON.stringify({ n, krok, lat, lon, N0, E0, npm, H })); } catch { /* pełna pamięć */ }
  return t;
}
const orto = () => scena?.ustawOrto(teren.typ === "lidar" && proj.teren.orto ? adresOrto(teren) : null);
$("b-teren").onclick = () => { if (proj.teren.typ === "lidar") $("t-gdzie").value = `${proj.teren.lat}, ${proj.teren.lon}`; $("t-orto").checked = !!proj.teren.orto; $("t-orto").disabled = teren.typ !== "lidar"; $("t-stan").textContent = teren.typ === "lidar" ? `Wczytany LIDAR, środek ${n1(teren.npm, 1)} m n.p.m.` : ""; $("d-teren").showModal(); };
$("t-pobierz").onclick = async () => {
  const w = czytajWspolrzedne($("t-gdzie").value), s = $("t-stan"); if (!w) return s.textContent = "Nie rozpoznaję współrzędnych. Przykład: 53.4750, 14.5000"; if (w.pozaPolska) return s.textContent = "To miejsce jest poza Polską, a Geoportal ma tylko nasz teren.";
  $("t-pobierz").disabled = true; s.textContent = "Pobieram teren…";
  try {
    const o = { typ: "lidar", lat: w.lat, lon: w.lon, orto: $("t-orto").checked }, t = await dajTeren(o, p => s.textContent = `Pobieram teren… ${Math.round(p * 100)}%`);
    teren = t; proj.teren = o; const m = miejsce(proj, t); proj.start = m || { x: 0, z: 0, kat: 0 };
    $("t-orto").disabled = false; przelicz(); orto(); ustawWidok("skos"); $("d-teren").close(); kom(m ? "Położyłem linię tam, gdzie spadek jest najrówniejszy. Przesuń ją różowym krążkiem, obróć czarnym. Drzew i granic działek nie znam." : "Linia nie mieści się na tym kawałku terenu. Skróć ją.", 9000);
  } catch (e) { s.textContent = e.message; } finally { $("t-pobierz").disabled = false; }
};
$("t-gps").onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => { $("t-gdzie").value = `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`; }, () => $("t-stan").textContent = "Przeglądarka nie podała położenia. Wklej współrzędne.", { enableHighAccuracy: true }) : $("t-stan").textContent = "Ta przeglądarka nie zna położenia.";
$("t-orto").onchange = ev => { if (teren.typ === "lidar") { proj.teren.orto = ev.target.checked; orto(); przelicz(); } };
$("t-plaski").onclick = () => { const s = Math.min(15, Math.max(-15, liczba($("t-spadek").value) ?? 0)); proj.teren = { typ: "plaski", spadek: s }; proj.start = { x: 0, z: 0, kat: 0 }; teren = terenPlaski(s); przelicz(); orto(); ustawWidok("skos"); $("d-teren").close(); };

/* ---------- góra ---------- */
$("nazwa").onchange = ev => { proj.nazwa = ev.target.value.trim(); przelicz(); };
$("wzory").innerHTML = Object.entries(WZORY).map(([k, w]) => `<button type="button" data-wz="${k}">${w.t}<small>${w.o}</small></button>`).join("");
$("b-wzory").onclick = () => $("d-wzory").showModal();
$("wzory").onclick = ev => { const k = ev.target.closest("button")?.dataset.wz; if (!k) return; [proj, teren] = zWzoru(k); zazn = null; $("nazwa").value = proj.nazwa; przelicz(); orto(); ustawWidok("skos"); $("d-wzory").close(); };
$("b-cofnij").onclick = cofnij;
async function cofnij() { if (hist.length < 2) return; hist.pop(); const b = JSON.stringify(proj.teren); proj = JSON.parse(hist[hist.length - 1]); if (JSON.stringify(proj.teren) !== b) { teren = await dajTeren(proj.teren); orto(); } $("nazwa").value = proj.nazwa; przelicz({ historia: false }); $("b-cofnij").disabled = hist.length < 2; }
addEventListener("keydown", ev => { if ((ev.ctrlKey || ev.metaKey) && ev.key === "z" && !/INPUT/.test(ev.target.tagName)) { ev.preventDefault(); cofnij(); } });
$("b-link").onclick = async () => { const u = location.href.split("#")[0] + "#p=" + koduj(proj); try { await navigator.clipboard.writeText(u); kom("Link skopiowany. Kto go otworzy, zobaczy tę linię."); } catch { prompt("Skopiuj link:", u); } };
const przygotujArkusz = () => $("arkusz").innerHTML = R.arkusz(linia, proj, prz, wer);
$("b-druk").onclick = () => { przygotujArkusz(); print(); }; addEventListener("beforeprint", przygotujArkusz);

/* ---------- start ---------- */
let raf = 0;
async function start() {
  let o = null; const m = location.hash.match(/^#p=(.+)$/);
  try { o = m ? odkoduj(m[1]) : JSON.parse(localStorage.getItem("tor-projekt")); } catch { if (m) kom("Ten link jest uszkodzony. Otwieram przykład.", 6000); }
  if (o?.elementy) { proj = oczysc(o); try { if (proj.teren.typ === "lidar") kom("Pobieram teren…", 0); teren = await dajTeren(proj.teren); kom("", 0); } catch (e) { kom(`${e.message} Pokazuję na równym.`, 8000); proj.teren = { typ: "plaski", spadek: 0 }; teren = terenPlaski(0); } } else { [proj, teren] = zWzoru("rodzinna"); zazn = 1; }
  $("nazwa").value = proj.nazwa;
  try {
    const { Scena } = await import("./scena.js");
    scena = new Scena($("scena"), {
      wybierz: i => wybierz(i, false), blad: kom,
      ciagnij: (co, x, z) => {
        const s = proj.start, a = s.kat * Math.PI / 180;
        if (co === "start") { s.x = x + Math.cos(a) * 1.1; s.z = z + Math.sin(a) * 1.1; } else { const k = Math.atan2(s.z - z, s.x - x); s.kat = Math.round(k * 57.29578); }
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; przelicz({ historia: false, adres: false }); });
      },
      ciagnijKoniec: () => { proj.start.x = Math.round(proj.start.x * 10) / 10; proj.start.z = Math.round(proj.start.z * 10) / 10; przelicz(); },
    });
  } catch (e) { console.error(e); kom("Ta przeglądarka nie pokaże 3D. Rysunki i arkusz działają.", 0); }
  przelicz(); orto(); if (zazn != null) scena?.naElement(zazn); else scena?.widok("skos");
}
new ResizeObserver(() => linia && rysujTor()).observe($("tor"));
window.__tor = { get stan() { return { proj, linia, prz, wer, scena, teren }; } };
start();
