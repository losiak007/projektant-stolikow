import * as L from "./linia.js";
import { terenPlaski, terenZSiatki, pobierzTeren, czytajWspolrzedne, adresOrto, znajdzMiejsce } from "./teren.js";
import * as R from "./rysunki.js";
import { nagraj } from "./rider.js";
import { STOWARZYSZENIE, wczytajMiejsca, terenMiejsca, trasyNaTerenie } from "./miejsca.js";
const $ = id => document.getElementById(id), { n1 } = R, st = r => Math.round(r * 57.29578);
const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/* ---------- stan ---------- */
let proj, teren, zazn = null, linia, prz, wer, hist = [], scena = null, widok = "skos";
const WZORY = {
  rodzinna: { t: "Linia rodzinna", o: "Dwa stoliki, garby i banda na łagodnym spadku", v0: 12, spadek: 6, kier: 45, plan: [["prosta", 14], ["stolik"], ["prosta", 10], ["garby", 3, 3.6, 0.25], ["prosta", 5], ["banda", 90], ["prosta", 10], ["stolik"], ["prosta", 10]] },
  kaskada: { t: "W górę i w dół", o: "Stolik, step-up i step-down z bandą na końcu", v0: 18, spadek: 6, kier: 45, plan: [["prosta", 12], ["stolik"], ["prosta", 11], ["stolik", 0.4], ["prosta", 12], ["stolik", -0.4], ["prosta", 12], ["banda", 90], ["prosta", 10]] },
  hopka: { t: "Jedna hopka", o: "Dojazd, stolik i wybieg", v0: 18, spadek: 3, plan: [["prosta", 10], ["stolik"], ["prosta", 10]] },
  pump: { t: "Pump track, owal", o: "Garby i dwie bandy 180°, zamknięta pętla", v0: 16, spadek: 0, pompuje: true, rowno: true, plan: [["garby", 4, 3, 0.25], ["banda", 180, 4, 0.85], ["garby", 4, 3, 0.25], ["banda", 180, 4, 0.85]] },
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
  if (typ === "banda") { const b = L.dobierzBande(v, arg.kat ?? 90, p.pompuje); return arg.r ? { ...b, r: arg.r, h: arg.h } : b; }
  return L.dobierzWLinii({ ...p, elementy: [...p.elementy.slice(0, i), { ...(arg.rk != null ? { typ: "stolik", dl: 2.4, h: 0.6, ug: 0.1, blat: 2, rk: arg.rk } : { typ: "prosta", dl: 6 }) }, ...p.elementy.slice(i)] }, t, i, arg.strom ?? "lagodna").e;
}
function zWzoru(id) {
  const w = WZORY[id], lid = teren?.typ === "lidar", t = lid ? teren : terenPlaski(w.spadek, w.kier || 0);
  const p = { v: 1, nazwa: w.t, v0: w.v0, szer: 1.5, pompuje: !!w.pompuje, rowno: !!w.rowno, start: { x: 0, z: 0, kat: 0 }, teren: lid ? { ...proj.teren } : { typ: "plaski", spadek: w.spadek, kier: w.kier || 0 }, elementy: [] };
  if (lid) { const wst = { ...p, start: { x: 0, z: 0, kat: 0 }, elementy: w.plan.map(([typ, a, b, c]) => typ === "prosta" ? { typ, dl: a } : typ === "garby" ? { typ, n: a, dl: b, h: c } : typ === "banda" ? { typ, kat: a, r: b ?? 5, h: c ?? 0.7 } : { typ: "stolik", dl: 2.4, h: 0.6, ug: 0.1, blat: 2 }) }; p.start = miejsce(wst, t) || p.start; }
  for (const [typ, a, b, c] of w.plan) p.elementy.push(zrob(p, t, typ, p.elementy.length, typ === "garby" ? { n: a, dl: b, h: c } : typ === "banda" ? { kat: a, r: b, h: c } : typ === "stolik" ? { rk: a } : { dl: a }));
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
  if (!Array.isArray(o?.elementy)) throw new Error("brak elementów");
  const l = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, p = { v: 1, nazwa: String(o.nazwa ?? "").slice(0, 60), v0: l(o.v0, 3, 45, 12), szer: l(o.szer, 0.8, 4, 1.5), pompuje: !!o.pompuje, rowno: !!o.rowno, start: { x: l(o.start?.x, -500, 500, 0), z: l(o.start?.z, -500, 500, 0), kat: l(o.start?.kat, -720, 720, 0) } };
  p.teren = o.teren?.typ === "las" ? { typ: "las", E: Math.round(l(o.teren.E, 1e5, 9e5, 204041)), N: Math.round(l(o.teren.N, 1e5, 9e5, 634829)), orto: !!o.teren.orto } : o.teren?.typ === "miejsce" ? { typ: "miejsce", id: String(o.teren.id).slice(0, 40), orto: !!o.teren.orto } : o.teren?.typ === "lidar" ? { typ: "lidar", lat: l(o.teren.lat, 48, 55, 53.4), lon: l(o.teren.lon, 14, 25, 14.5), orto: !!o.teren.orto } : { typ: "plaski", spadek: l(o.teren?.spadek, -15, 15, 0), kier: l(o.teren?.kier, -360, 360, 0) };
  p.elementy = o.elementy.filter(e => e && typeof e === "object").slice(0, 60).map(L.przytnij);
  return p;
}

/* ---------- przeliczenie ---------- */
let zapis = 0, cudzy = false;        // cudzy: otwarty link albo awaryjny podgląd; nie zapisujemy, dopóki ktoś czegoś nie zmieni
const czytaj = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const odlozMoj = () => {              // poprzedni projekt idzie na listę „Wcześniejsze”, żeby link go nie nadpisał
  const m = czytaj("tor-projekt", null); if (!m?.elementy) return; const s = JSON.stringify(m);
  localStorage.setItem("tor-wczesniejsze", JSON.stringify([{ kiedy: Date.now(), p: m }, ...czytaj("tor-wczesniejsze", []).filter(q => JSON.stringify(q.p) !== s)].slice(0, 10)));
};
function zapisz() {
  clearTimeout(zapis); zapis = 0;
  try {
    if (cudzy) { odlozMoj(); cudzy = false; }
    localStorage.setItem("tor-projekt", JSON.stringify(proj));
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);   // od teraz odświeżenie wczytuje zmiany, nie link
  } catch { /* prywatne okno albo pełna pamięć */ }
}
addEventListener("pagehide", () => zapis && zapisz());
addEventListener("hashchange", () => /^#(p|tu)=/.test(location.hash) && location.reload());
function przelicz({ historia = true, adres = true } = {}) {
  linia = L.zbuduj(proj, teren); prz = L.przejazdy(linia, proj); wer = linia.els.map((_, i) => L.werdykt(linia, prz, i));
  if (zazn != null && zazn >= proj.elementy.length) zazn = proj.elementy.length ? proj.elementy.length - 1 : null;
  scena?.pokaz(linia, prz, wer, zazn); rysujTor(); panel(); jazda();
  if (historia) { const s = JSON.stringify(proj); if (hist[hist.length - 1] !== s) { hist.push(s); if (hist.length > 80) hist.shift(); } $("b-cofnij").disabled = hist.length < 2; }
  if (adres) { clearTimeout(zapis); zapis = setTimeout(zapisz, 300); }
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
  prosta: [["dl", "Długość", 1, "m", ...L.LIMITY.prosta.dl, 0.5, 1]],
  stolik: [["dl", "Długość najazdu", 1, "m", ...L.LIMITY.stolik.dl, 0.05, 2, "Taśma po prostej od podstawy do lipy"], ["h", "Wysokość lipy", 1, "m", ...L.LIMITY.stolik.h, 0.05, 2], ["ug", "Ugięcie", 100, "cm", ...L.LIMITY.stolik.ug, 0.01, 0, "Prześwit pod taśmą w najgłębszym miejscu. 0 to deska"], ["blat", "Długość blatu", 1, "m", ...L.LIMITY.stolik.blat, 0.1, 2], ["rk", "Koniec blatu względem lipy", 100, "cm", -2.25, 2, 0.05, 0, "Plus to step-up, minus to step-down. Puste pole: zwykły stolik"]],
  garby: [["n", "Ile garbów", 1, "szt.", ...L.LIMITY.garby.n, 1, 0], ["dl", "Od szczytu do szczytu", 1, "m", ...L.LIMITY.garby.dl, 0.1, 2], ["h", "Wysokość", 1, "m", ...L.LIMITY.garby.h, 0.05, 2]],
  banda: [["kat", "Skręt", 1, "°", ...L.LIMITY.banda.kat, 15, 0, "Plus w prawo, minus w lewo"], ["r", "Promień linii przejazdu", 1, "m", ...L.LIMITY.banda.r, 0.5, 2], ["h", "Wysokość ściany", 1, "m", ...L.LIMITY.banda.h, 0.05, 2]],
};
const pole = (id, naz, j, wart, hint = "") => `<div class="pole"><label for="${id}">${naz}${j ? `, ${j}` : ""}</label><button data-kr="-1" data-f="${id}" aria-label="${naz}: mniej">−</button><input id="${id}" inputmode="decimal" value="${wart}"><button data-kr="1" data-f="${id}" aria-label="${naz}: więcej">+</button>${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
const STAN = ["Mieści się w założeniach modelu", "Uwaga", "Do poprawy"];
const fakty = f => `<dl class="fakty">${f.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
const zakres = v => { const q = v.filter(Number.isFinite).map(x => Math.round(L.kmh(x))); return q.length ? (Math.min(...q) === Math.max(...q) ? `ok. ${q[0]} km/h` : `${Math.min(...q)}–${Math.max(...q)} km/h`) : "nie dojeżdża"; };
const wymiar = (e, k) => k === "rk" ? e.rk ?? -L.ksztaltStolika(e).drop : e[k];
function panel() {
  const p = $("panel"), akt = document.activeElement?.id, sc = p.scrollTop; p.innerHTML = zazn == null || !linia.els[zazn] ? panelLinii() : panelElementu(zazn); p.scrollTop = sc;
  if (akt && p.contains($(akt))) $(akt).focus();
}
function panelLinii() {
  const z = L.ziemia(linia), na = z.reduce((s, q) => s + q.nasyp, 0), wy = z.reduce((s, q) => s + q.wykop, 0), zle = wer.map((w, i) => ({ ...w, i })).filter(w => w.p !== 0 && w.poziom > 0).sort((a, b) => b.poziom - a.poziom);
  const S = linia.S, sp = S[0].grunt - S[S.length - 1].grunt, dk = Math.hypot(linia.koniec.x - S[0].x, linia.koniec.z - S[0].z), petla = Math.abs(linia.els.reduce((s, o) => s + (o.e.typ === "banda" ? o.e.kat : 0), 0)) >= 300;
  return `<div class="gora"><h2>Cała linia</h2></div>`
    + (!linia.els.length ? `<p class="wer">Dodaj pierwszy element przyciskami pod widokiem.</p>` : zle.length ? `<p class="wer p${zle[0].poziom}">${zle.length === 1 ? "Jedno miejsce wymaga" : `${zle.length} ${zle.length < 5 ? "miejsca wymagają" : "miejsc wymaga"}`} uwagi.</p><ul class="reszta">${zle.map(w => `<li><a href="#" data-idz="${w.i}">${w.i + 1}. ${L.nazwaEl(linia.els[w.i].e)}</a>: ${w.zdanie}</li>`).join("")}</ul>` : `<p class="wer"><small>${STAN[0]}</small>Żaden element nie zgłasza uwag.</p>`)
    + pole("g-v0", "Prędkość na starcie", "km/h", n1(proj.v0, 0), "Średni rider. Wolny rusza 25% wolniej, szybki 25% szybciej") + pole("g-szer", "Szerokość jazdy", "m", n1(proj.szer))
    + `<p><label><input type="checkbox" id="g-pompa" ${proj.pompuje ? "checked" : ""}> Riderzy pompują na garbach <span class="hint">(szacunek)</span></label></p>`
    + `<p><label><input type="checkbox" id="g-rowno" ${proj.rowno ? "checked" : ""}> Wyrównaj teren pod całą linią <span class="hint">(płyta pod pump track)</span></label></p>`
    + fakty([["Długość", `${n1(linia.dlug, 0)} m`], [sp >= 0 ? "Spadek od startu do mety" : "Podjazd od startu do mety", `${n1(Math.abs(sp), 1)} m`], ["Ubita ziemia w nasypach", `${Math.round(na * 0.75)}–${Math.ceil(na * 1.25)} m³`], ["Wykop", `ok. ${n1(wy, 0)} m³`], ...(petla ? [["Do domknięcia pętli brakuje", dk < 0.1 ? "nic, domknięta" : `${n1(dk, 1)} m`]] : [])])
    + (teren.typ === "lidar" ? `<div class="rz"><button data-a="miejsce">Znajdź miejsce na tym terenie</button></div>` : "") + przyDrzewach()
    + (linia.els.length ? `<div class="rz"><button data-a="csv">Pobierz paliki (CSV)</button></div>` : "")
    + `<p class="uwaga">Prędkości to szacunek: toczenia opon po ziemi nikt porządnie nie zmierzył. Zmierz przejazd licznikiem i wpisz go w elemencie, zanim zamówisz koparkę.</p><p class="uwaga"><a href="../">Stary projektant jednej hopki</a></p>`;
}
function panelElementu(i) {
  const o = linia.els[i], e = o.e, w = wer[i], ost = linia.els.length - 1; let rys, f = [["Prędkość na wjeździe", zakres(w.v)]], dob = "", leg = "";
  if (e.typ === "stolik") {
    const k = o.ks, loty = prz.map(p => p.loty.find(q => q.o === o)); rys = R.rysunekStolika(e, 380, loty);
    leg = `<div class="leg">${loty.map((q, j) => `<span><b style="background:var(--v${j})"></b>${L.RIDERZY[j].nazwa}${q ? (q.poza ? ": za linię" : `: ${n1(q.x, 1)} m`) : ": nie wjedzie"}</span>`).join("")}</div>`;
    dob = `<div class="dob" role="group" aria-label="Dobierz wymiary do prędkości"><button data-dob="lagodna">Dobierz: łagodna</button><button data-dob="srednia">średnia</button><button data-dob="stroma">stroma</button></div><p class="uwaga" style="margin-top:4px">Liczy wymiary pod szybkiego ridera z zapasem 5%, żeby wolniejsi siadali na blacie.</p>`;
    const H = Math.max(...loty.filter(q => q && !q.poza).map(q => q.efh), 0);
    const kon = L.kontrola(linia, o); f.push(["Kąt lipy od gruntu (wynik)", `${st(k.th)}°`], ...(st(kon.kat) !== st(k.th) ? [["Kąt lipy na poziomicy", `${st(kon.kat)}°`]] : []), ["Rower wybija się pod kątem", `${st(k.thE)}°`], ["Promień najazdu", `${n1(k.R, 1)} m`], ["Hopka zrobiona na", `ok. ${Math.round(L.kmh(k.vProj))} km/h`], ["Najtwardsze lądowanie", `jak z ${n1(H, 1)} m`]);
  } else if (e.typ === "garby") { rys = R.rysunekGarbow(e); f.push(["Proporcja długość : wysokość", `${n1(e.dl / e.h, 0)} : 1`], ["Długość razem", `${n1(o.dlug, 1)} m`]); }
  else if (e.typ === "banda") {
    rys = R.rysunekBandy(e, o, proj.szer); f.push(["Ściana (wynik)", `${st(o.beta)}°`], ["Nie wymaga przyczepności przy", `ok. ${Math.round(L.kmh(Math.sqrt(9.81 * e.r * Math.tan(o.beta))))} km/h`], ["Na śliskim trzyma do", `ok. ${Math.min(60, Math.round(L.kmh(L.vMaxBandy(e.r, o.beta, 0.2))))} km/h`], ["Długość po łuku", `${n1(o.dlug, 1)} m`], ["Ściana zaczyna się przed łukiem", o.przed ? `${n1(o.przed, 1)} m` : "nie, brak miejsca"]);
    dob = `<div class="dob"><button data-dob="banda">Dobierz do prędkości</button><button data-dob="odwroc">Skręć w drugą stronę</button></div>`;
  } else f.push(["Grunt", Math.abs(o.spadek) < 0.005 ? "równy" : `${o.spadek > 0 ? "opada" : "wznosi się"} ${n1(Math.abs(o.spadek) * 100, 0)}%`]);
  if (e.typ !== "prosta") f.push(["Ziemia w nasypie", `ok. ${n1(L.ziemia(linia)[i].nasyp, 1)} m³`]);
  return `<div class="gora"><h2>${i + 1}. ${L.nazwaEl(e)}</h2><div><button data-a="lewo" ${i ? "" : "disabled"} title="Przesuń wcześniej">←</button><button data-a="prawo" ${i < ost ? "" : "disabled"} title="Przesuń dalej">→</button><button data-a="usun">Usuń</button><button data-a="linia">Cała linia</button></div></div>
  <p class="wer p${w.poziom}"><small>${STAN[w.poziom]}</small>${w.zdanie}</p>${w.reszta.length ? `<ul class="reszta">${w.reszta.map(t => `<li>${t}</li>`).join("")}</ul>` : ""}
  ${rys ? `<div class="rys">${rys}</div>${leg}` : ""}${dob}`
    + POLA[e.typ].map(([k, n, m, j, , , , d, h]) => pole(`f-${k}`, n, j, n1(wymiar(e, k) * m, d), h)).join("")
    + pole("f-vZm", "Zmierzona prędkość", "km/h", e.vZm ? n1(e.vZm, 0) : "", "Średni rider na wjeździe. Puste pole: liczy model") + fakty(f);
}
function ustawPole(id, wart) {                                  // wart: liczba w jednostkach pola, null = wyczyść
  const [g, k] = [id.slice(0, 1), id.slice(2)];
  if (g === "g") { if (wart == null) return panel(); proj[k] = k === "v0" ? Math.min(45, Math.max(3, wart)) : Math.min(4, Math.max(0.8, wart)); return przelicz(); }
  const e = proj.elementy[zazn], stare = { ...e };
  if (k === "vZm") { if (wart) e.vZm = Math.min(60, Math.max(3, Math.round(wart))); else delete e.vZm; return przelicz(); }
  if (k === "rk" && wart == null) { delete e.rk; return przelicz(); }
  const f = POLA[e.typ].find(q => q[0] === k); if (wart == null) return panel();
  let v = Math.min(f[5], Math.max(f[4], wart / f[2])); if (k === "kat" && Math.abs(v) < 15) v = (Math.sign(v) || Math.sign(e.kat)) * 15;
  const n = L.przytnij({ ...e, [k]: v }); Object.assign(e, n);
  if (e.typ === "stolik") {
    if (k === "ug" && v > n.ug + 1e-6) kom(`Przy tej długości i wysokości więcej niż ${Math.round(n.ug * 100)} cm ugięcia już podcina ziemię.`);
    else if (k === "h" && v > n.h + 1e-6) kom(`Przy najeździe ${n1(n.dl)} m lipa może mieć najwyżej ${n1(n.h)} m.`);
    else if (k === "rk" && Math.abs(v - n.rk) > 0.006) kom(v > 0 ? `Przy tej lipie i blacie koniec może być najwyżej ${Math.round(n.rk * 100)} cm wyżej, inaczej lądowałoby się jeszcze w locie do góry.` : `Koniec blatu musi zostać nad gruntem, więc najwyżej ${Math.round(-n.rk * 100)} cm niżej.`, 6000);
    else { const zm = [["h", "Wysokość lipy", 1, "m", 2], ["ug", "Ugięcie", 100, "cm", 0], ["rk", "Koniec blatu względem lipy", 100, "cm", 0]].filter(([q]) => q !== k && stare[q] != null && Math.abs(stare[q] - n[q]) > 1e-6).map(([q, t, m, j, d]) => `${t}: ${n1(stare[q] * m, d)} → ${n1(n[q] * m, d)} ${j}`); if (zm.length) kom(`Zmieniło się też, bo inaczej kształt się nie składa. ${zm.join(", ")}.`, 7000); }
  }
  przelicz();
}
const liczba = t => { const v = parseFloat(String(t).replace(",", ".").replace("−", "-")); return Number.isFinite(v) ? v : null; };
$("panel").addEventListener("change", ev => { if (ev.target.id === "g-pompa") { proj.pompuje = ev.target.checked; przelicz(); } else if (ev.target.id === "g-rowno") { proj.rowno = ev.target.checked; przelicz(); } else if (/^[fg]-/.test(ev.target.id)) ustawPole(ev.target.id, liczba(ev.target.value)); });
$("panel").addEventListener("keydown", ev => { if (/^[fg]-/.test(ev.target.id) && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); krok(ev.target.id, ev.key === "ArrowUp" ? 1 : -1); } });
function krok(id, s) {
  const k = id.slice(2), e = proj.elementy[zazn]; if (id === "g-v0") return ustawPole(id, proj.v0 + s); if (id === "g-szer") return ustawPole(id, proj.szer + s * 0.1);
  if (k === "vZm") return ustawPole(id, (e.vZm || Math.round(L.kmh(wer[zazn].v[1] || proj.v0 / 3.6))) + s);
  const f = POLA[e.typ].find(q => q[0] === k); let v = wymiar(e, k) + s * f[6]; if (k === "kat" && Math.abs(v) < 10) v = s * 15; ustawPole(id, v * f[2]);
}
$("panel").addEventListener("click", ev => {
  const b = ev.target.closest("button,a"); if (!b) return; const d = b.dataset, E = proj.elementy;
  if (d.idz) { ev.preventDefault(); return wybierz(+d.idz); }
  if (d.f) return krok(d.f, +d.kr);
  if (d.dob) {
    const e = E[zazn]; if (d.dob === "odwroc") e.kat = -e.kat;
    else if (d.dob === "banda") { const v = wer[zazn].v, vm = [v[2], v[1], v[0]].find(Number.isFinite) || proj.v0 / 3.6; E[zazn] = { ...L.dobierzBande(vm, e.kat, proj.pompuje), ...(e.vZm ? { vZm: e.vZm } : {}) }; }
    else {
      const w = L.dobierzWLinii(proj, teren, zazn, d.dob); E[zazn] = w.e;
      if (w.w.poziom && !w.w.dob) kom(`${w.w.zdanie} Chcesz miękciej, obniż lipę.`, 7000); else if (w.w.poziom) kom(`Nie znalazłem tu hopki bez uwag. Zostaje: ${w.w.zdanie}`, 9000); else if (w.zmiana) kom(`Zmieniłem hopkę (lipa ${w.kat}°), bo przy zwykłej wersji ktoś z trójki miałby kłopot.`, 7000);
    }
    return przelicz();
  }
  if (d.a === "miejsce") { const m = miejsce(proj, teren); if (!m) return kom("Linia nie mieści się na tym kawałku terenu. Skróć ją."); proj.start = m; przelicz(); return ustawWidok("skos"); }
  if (d.a === "linia") { wybierz(null); ustawWidok(widok); return; } if (d.a === "usun") { E.splice(zazn, 1); zazn = E.length ? Math.min(zazn, E.length - 1) : null; return przelicz(); }
  if (d.a === "csv") return pobierzPaliki();
  const c = zazn + (d.a === "lewo" ? -1 : 1); if (d.a && E[c]) { [E[zazn], E[c]] = [E[c], E[zazn]]; zazn = c; przelicz(); }
});

/* ---------- dodawanie, rozwinięty tor ---------- */
$("dodaj").innerHTML = `<span id="dod-op"></span>` + [["prosta", "Prosta"], ["stolik", "Stolik"], ["up", "Step-up"], ["down", "Step-down"], ["garby", "Garby"], ["banda-", "Banda w lewo"], ["banda", "Banda w prawo"]].map(([k, n]) => `<button data-d="${k}">${n}</button>`).join("");
$("dod-op").textContent = "Dodaj za zaznaczonym:";
$("dodaj").addEventListener("click", ev => {
  const d = ev.target.dataset.d; if (!d) return; if (proj.elementy.length >= 60) return kom("60 elementów to maksimum.");
  const i = zazn == null ? proj.elementy.length : zazn + 1, typ = d === "up" || d === "down" ? "stolik" : d.replace("-", ""); proj.elementy.splice(i, 0, zrob(proj, teren, typ, i, d === "banda-" ? { kat: -90 } : d === "up" ? { rk: 0.4 } : d === "down" ? { rk: -0.4 } : {})); zazn = i; przelicz(); wybierz(i);
});
$("tor").addEventListener("click", ev => { const g = ev.target.closest(".seg"); if (g) return wybierz(+g.dataset.i); });
$("tor").addEventListener("keydown", ev => { const g = ev.target.closest(".seg"); if (g && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); wybierz(+g.dataset.i); $("tor").querySelector(".seg.z")?.focus(); } });

/* ---------- widoki ---------- */
document.querySelector(".widoki").addEventListener("click", ev => { const w = ev.target.dataset.w; if (w) ustawWidok(w); });
function ustawWidok(w) {
  widok = w; document.querySelectorAll(".widoki button").forEach(b => b.setAttribute("aria-pressed", b.dataset.w === w)); $("r-kam").value = "wolna"; scena?.widok(w);
}
const kursor = s => { const k = document.getElementById("kursor"), x = s < 0 || !$("tor")._r ? -9 : $("tor")._r.X(Math.min(s, linia.dlug)); k?.setAttribute("x1", x); k?.setAttribute("x2", x); };
$("w-wym").onchange = ev => { if (scena) { scena.pokazWym = ev.target.checked; wybierz(zazn, false); } };
$("w-las").onchange = ev => { if (scena) { scena.las = ev.target.checked; scena.otocz(); } };

/* ---------- puszczanie riderów ---------- */
const KOLORY = { wolny: 0x9cc3d6, sredni: 0x3c86ad, szybki: 0x0c3154, moj: 0xe0a100 }, css = k => `#${k.toString(16).padStart(6, "0")}`;
let kto = "wszyscy";
function mojPrzejazd() {              // jego prędkość ustawia suwak, więc pomiary z elementów go nie dotyczą
  const l = { ...linia, els: linia.els.map(o => ({ ...o, e: { ...o.e, vZm: undefined } })) }, m = +$("r-m").value;
  return L.przejazd(l, { id: "moj", nazwa: "mój", m, crr: 0.012, cda: 0.42 * (m / 90) ** 0.5, start: 1 }, +$("r-v").value / 3.6, proj.pompuje);
}
function jazda() {
  if (!scena || !linia.els.length) { $("gracz").inert = true; return; } $("gracz").inert = false;
  const wez = kto === "wszyscy" ? [2, 1, 0] : kto === "moj" ? [] : [L.RIDERZY.findIndex(q => q.id === kto)];
  const lista = wez.map((k, i) => ({ id: L.RIDERZY[k].id, nazwa: L.RIDERZY[k].nazwa, kolor: KOLORY[L.RIDERZY[k].id], skala: k === 0 ? 0.86 : 1, start: i * 0.7, nagranie: nagraj(linia, prz[k]) }));
  $("moj").hidden = kto !== "moj";
  if (kto === "moj") {
    const p = mojPrzejazd(); lista.push({ id: "moj", nazwa: "mój rider", kolor: KOLORY.moj, skala: 1, start: 0, nagranie: nagraj(linia, p) });
    $("r-vo").textContent = `${$("r-v").value} km/h`; $("r-mo").textContent = `${$("r-m").value} kg`; const st = p.stopy.find(q => q.powod === "staje");
    $("r-wynik").textContent = [...p.loty.map(q => `${q.o.i + 1}. Stolik: ${q.poza ? "leci poza linię" : `lot ${n1(q.x, 1)} m, ${{ blat: "blat", zeskok: "zeskok", za: "za zeskokiem, na płaskie" }[q.gdzie]}, jak upadek z ${n1(q.efh, 1)} m`}.`), ...(st ? [`Staje po ${n1(st.s, 0)} m.`] : [])].join(" ") || "Dojeżdża do końca.";
  }
  scena.sledzony = kto === "wszyscy" ? "szybki" : kto; scena.ustawRiderow(lista); $("r-czas").max = scena.calosc;
}
function licznik(t, lista, sled) {
  const c = $("r-czas"); if (document.activeElement !== c || scena.gra) c.value = t; $("hud").hidden = !scena.gra && t <= 0; kursor(t > 0 ? sled.p.s : -9); if ($("hud").hidden) return;
  const p = sled.p, lot = sled.nagranie.P.filter(q => q.laduje && q.t <= t - sled.start && q.t > t - sled.start - 2.5).pop()?.laduje, stan = sled.dojechal && sled.nagranie.koniec === "staje" ? "Tu staje." : sled.dojechal && sled.nagranie.koniec === "poza" ? "Przeleciał koniec linii." : p.lot ? `W powietrzu, ${n1(p.nad, 1)} m nad torem` : lot ? `Lot ${n1(lot.x, 1)} m, lądowanie jak z ${n1(lot.efh, 1)} m` : p.leanw > 0.12 ? `Pochylenie ${st(p.leanw)}°` : "";
  $("hud").innerHTML = `<div><b>${sled.dojechal && sled.nagranie.koniec === "staje" ? 0 : Math.round(p.v * 3.6)}</b> km/h &nbsp; <b>${n1(p.lot ? 0 : p.gw, 1)}</b> g</div><p>${stan}</p>` + (lista.length > 1 ? lista.map(q => `<div class="w"><i style="background:${css(q.kolor)}"></i><span>${q.nazwa}</span>${q.dojechal && q.nagranie.koniec === "staje" ? `staje po ${n1(q.nagranie.dlug, 0)} m` : `${Math.round(q.p.v * 3.6)} km/h`}</div>`).join("") : "");
}
const graj = () => { if (!scena || $("gracz").inert) return; if (!scena.gra && $("r-kam").value === "wolna" && scena.czas < 0.05) { $("r-kam").value = "bok"; scena.ustawKamere("bok"); } scena.graj(!scena.gra); };
$("r-graj").onclick = graj;
$("r-czas").oninput = ev => { scena?.graj(false); scena?.ustawCzas(+ev.target.value); };
$("r-kto").onchange = ev => { kto = ev.target.value; jazda(); };
$("r-kam").onchange = ev => { if (ev.target.value === "wolna") scena?.ustawKamere("wolna"); else scena?.ustawKamere(ev.target.value); };
$("r-tempo").onchange = ev => { if (scena) scena.tempo = +ev.target.value; };
$("r-v").oninput = $("r-m").oninput = () => jazda();
addEventListener("keydown", ev => { if (ev.key === " " && !/INPUT|BUTTON|SELECT|A/.test(ev.target.tagName) && !ev.target.closest?.(".seg,dialog")) { ev.preventDefault(); graj(); } });

/* ---------- teren ---------- */
// pnie z LIDAR-u bliżej niż metr od krawędzi toru
function przyDrzewach() {
  if (!teren.drzewa) return ""; const w = proj.szer / 2 + 1, n = teren.drzewa.filter(d => d.h > 5 && linia.S.some((q, i) => i % 4 === 0 && Math.hypot(q.x - d.x, q.z - d.z) < w)).length;
  return `<p>${n ? `<b>Drzewa na linii albo tuż przy niej: ${n}.</b> Przesuń linię. ` : "Na linii nie widzę drzew. "}Pień może stać 1–2 m obok, sprawdź na miejscu.${teren.dokladny ? "" : " Teren jest tu miejscami tylko co 2 m."}</p>`;
}
const klucz = t => `tor-teren-${(+t.lat).toFixed(5)}-${(+t.lon).toFixed(5)}`;
async function dajTeren(o, postep) {
  if (o.typ === "miejsce") return terenMiejsca(o.id);
  document.querySelector('a.przy[href^="las.html"]').href = o.typ === "las" && o.N < 625000 ? "las.html?t=bukowa" : "las.html";      // „Las 3D" wraca do tej puszczy, w której projektujesz
  if (o.typ === "las") { const { wycinek } = await import("./las.js"); return terenZSiatki({ ...await wycinek(o.E, o.N), nazwa: "Las" }); }
  if (o.typ !== "lidar") return terenPlaski(o.spadek, o.kier || 0);
  try { const z = localStorage.getItem(klucz(o)); if (z) return terenZSiatki(JSON.parse(z)); } catch { /* brak pamięci */ }
  const t = await pobierzTeren(o.lat, o.lon, 120, 2, postep), { n, krok, lat, lon, N0, E0, npm, H } = t;
  try { localStorage.setItem(klucz(o), JSON.stringify({ n, krok, lat, lon, N0, E0, npm, H })); } catch { /* pełna pamięć */ }
  return t;
}
const orto = () => {
  if (!scena) return; const lid = teren.typ === "lidar"; const praw = !!teren.drzewa; scena.las = !lid || praw; $("w-las").checked = scena.las; $("w-las").parentElement.title = praw ? "Drzewa z LIDAR-u; pień może stać 1–2 m obok" : lid ? "Drzewa są zmyślone: nie wiemy, gdzie naprawdę rosną" : "";
  const tr = trasyNaTerenie(teren); $("zrodlo").hidden = !lid; $("zrodlo").textContent = `Wysokości: GUGiK, Geoportal.${tr.length ? ` ${teren.uwaga || "Przebieg singli z GPS, z błędem kilku metrów."}` : ""}`;
  scena.ustawTrasy(tr); scena.pokaz(linia, prz, wer, zazn); scena.ustawOrto(lid && proj.teren.orto ? adresOrto(teren) : null);
};
// środek linii w wybranym punkcie singla (0, 0), kierunek jak singiel, w dół
function naSinglu(t, kat) {
  const L0 = L.zbuduj({ ...proj, start: { x: 0, z: 0, kat: 0 } }, terenPlaski(0)).S, q = L0[L0.length - 1], dl = Math.hypot(q.x, q.z), wl = dl > 1 ? Math.atan2(q.z, q.x) : 0, k0 = kat * Math.PI / 180, d = Math.min(15, t.bokX / 3);
  const k = t.h(Math.cos(k0) * d, Math.sin(k0) * d) > t.h(-Math.cos(k0) * d, -Math.sin(k0) * d) ? k0 + Math.PI : k0, a = k - wl;
  return { x: -Math.cos(k) * dl / 2, z: -Math.sin(k) * dl / 2, kat: Math.round(a * 180 / Math.PI) };
}
async function wezTeren(o, s, wzdluz = null) {        // wspólne dla współrzędnych, singli i naszych miejsc
  const t = await dajTeren(o, p => s.textContent = `Pobieram teren… ${Math.round(p * 100)}%`);
  teren = t; proj.teren = o; if (scena) scena.czas = 0;
  const m = wzdluz == null ? miejsce(proj, t) : naSinglu(t, wzdluz); proj.start = m || { x: 0, z: 0, kat: 0 };
  $("t-orto").disabled = false; przelicz(); orto(); ustawWidok("skos"); $("d-teren").close(); kom(wzdluz != null ? "Położyłem linię wzdłuż singla, z górki. Sprawdź uwagi: spadek jest tu taki, jaki jest. Różowy krążek przesuwa, czarny obraca." : m ? "Położyłem linię tam, gdzie spadek jest najrówniejszy. Przesuń ją różowym krążkiem, obróć czarnym. Drzew i granic działek nie znam." : "Linia nie mieści się na tym kawałku terenu. Skróć ją.", 9000);
}
$("b-teren").onclick = () => { if (proj.teren.typ === "lidar") $("t-gdzie").value = `${proj.teren.lat}, ${proj.teren.lon}`; $("t-orto").checked = !!proj.teren.orto; $("t-orto").disabled = teren.typ !== "lidar"; $("t-stan").textContent = teren.typ === "lidar" ? `Wczytany LIDAR, środek ${n1(teren.npm, 1)} m n.p.m.` : ""; $("d-teren").showModal(); };
$("t-pobierz").onclick = async () => {
  const w = czytajWspolrzedne($("t-gdzie").value), s = $("t-stan"); if (!w) return s.textContent = "Nie rozpoznaję współrzędnych. Przykład: 53.4750, 14.5000"; if (w.pozaPolska) return s.textContent = "To miejsce jest poza Polską, a Geoportal ma tylko nasz teren.";
  $("t-pobierz").disabled = true; s.textContent = "Pobieram teren…";
  try {
    await wezTeren({ typ: "lidar", lat: w.lat, lon: w.lon, orto: $("t-orto").checked }, s);
  } catch (e) { s.textContent = e.message; } finally { $("t-pobierz").disabled = false; }
};
// miejsca i single stowarzyszenia
$("stow").textContent = STOWARZYSZENIE.nazwa; document.title = `Projektant linii | ${STOWARZYSZENIE.nazwa}`;
async function nasze() {
  const d = await wczytajMiejsca(); if (!d) return; $("nasze").hidden = false;
  $("n-miejsca").innerHTML = Object.entries(d.miejsca).map(([k, m]) => `<button type="button" data-m="${esc(k)}">${esc(m.nazwa)}</button>`).join("");
  $("n-singiel").innerHTML = d.single.map((q, i) => `<option value="${i}">${esc(q.nazwa)}${q.rodzaj === "lacznik" ? " (łącznik)" : ""}, ok. ${q.m} m</option>`).join("");
  const zm = () => { $("n-m").max = Math.max(10, d.single[$("n-singiel").value].m); $("n-mo").textContent = `${$("n-m").value} m`; }; $("n-singiel").onchange = zm; $("n-m").oninput = zm; zm();
  $("n-miejsca").onclick = async ev => { const id = ev.target.dataset.m; if (!id) return; try { await wezTeren({ typ: "miejsce", id, orto: true }, $("t-stan")); } catch (e) { $("t-stan").textContent = e.message; } };
  $("n-pobierz").onclick = async () => {
    const w = d.single[$("n-singiel").value].wsp; let zost = +$("n-m").value, k = 1, p = w[0], kat = 0;
    for (; k < w.length; k++) { const pn = (w[k][0] - w[k - 1][0]) * 111200, ws = (w[k][1] - w[k - 1][1]) * 111200 * Math.cos(w[k][0] * Math.PI / 180), dl = Math.hypot(pn, ws); if (dl > 0.5) kat = Math.atan2(-pn, ws) * 180 / Math.PI; if (dl >= zost) { const f = zost / (dl || 1); p = [w[k - 1][0] + (w[k][0] - w[k - 1][0]) * f, w[k - 1][1] + (w[k][1] - w[k - 1][1]) * f]; break; } zost -= dl; p = w[k]; }
    $("n-pobierz").disabled = true; $("t-stan").textContent = "Pobieram teren…"; try { await wezTeren({ typ: "lidar", lat: +p[0].toFixed(5), lon: +p[1].toFixed(5), orto: true }, $("t-stan"), kat); } catch (e) { $("t-stan").textContent = e.message; } finally { $("n-pobierz").disabled = false; }
  };
}
$("t-gps").onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => { $("t-gdzie").value = `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`; }, () => $("t-stan").textContent = "Przeglądarka nie podała położenia. Wklej współrzędne.", { enableHighAccuracy: true }) : $("t-stan").textContent = "Ta przeglądarka nie zna położenia.";
$("t-orto").onchange = ev => { if (teren.typ === "lidar") { proj.teren.orto = ev.target.checked; orto(); przelicz(); } };
$("t-plaski").onclick = () => { const s = Math.min(15, Math.max(-15, liczba($("t-spadek").value) ?? 0)); proj.teren = { typ: "plaski", spadek: s }; proj.start = { x: 0, z: 0, kat: 0 }; teren = terenPlaski(s); przelicz(); orto(); ustawWidok("skos"); $("d-teren").close(); };

/* ---------- góra ---------- */
$("nazwa").onchange = ev => { proj.nazwa = ev.target.value.trim(); przelicz(); };
$("wzory").innerHTML = Object.entries(WZORY).map(([k, w]) => `<button type="button" data-wz="${k}">${w.t}<small>${w.o}</small></button>`).join("");
$("b-wzory").onclick = () => {
  const w = czytaj("tor-wczesniejsze", []); $("wczesniejsze").innerHTML = w.length ? `<h3>Wcześniejsze projekty</h3>` + w.map((q, i) => `<button type="button" data-wcz="${i}">${esc(q.p?.nazwa || "Bez nazwy")}<small>${new Date(q.kiedy).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}</small></button>`).join("") : ""; $("d-wzory").showModal();
};
$("wczesniejsze").onclick = async ev => {
  const i = ev.target.closest("button")?.dataset.wcz, q = i != null && czytaj("tor-wczesniejsze", [])[i]; if (!q) return;
  try { const o = oczysc(q.p), t = await dajTeren(o.teren); cudzy = true; proj = o; teren = t; zazn = null; $("nazwa").value = proj.nazwa; przelicz(); orto(); ustawWidok("skos"); $("d-wzory").close(); } catch (e) { $("d-wzory").close(); kom(`Nie otworzę tego projektu. ${e.message}`, 6000); }
};
$("wzory").onclick = ev => { const k = ev.target.closest("button")?.dataset.wz; if (!k) return; [proj, teren] = zWzoru(k); zazn = null; $("nazwa").value = proj.nazwa; przelicz(); orto(); ustawWidok("skos"); $("d-wzory").close(); };
{ const m = $("b-menu"), u = o => m.setAttribute("aria-expanded", o); m.onclick = () => u(m.getAttribute("aria-expanded") !== "true"); $("menu").addEventListener("click", () => u(false)); $("scena").addEventListener("pointerdown", () => u(false)); }   // menu na telefonie
$("b-cofnij").onclick = cofnij;
async function cofnij() {
  if (hist.length < 2) return; $("b-cofnij").disabled = true; const o = JSON.parse(hist[hist.length - 2]);
  if (JSON.stringify(proj.teren) !== JSON.stringify(o.teren)) { try { teren = await dajTeren(o.teren); } catch (e) { $("b-cofnij").disabled = false; return kom(`Nie cofnę zmiany terenu. ${e.message}`, 6000); } proj = o; orto(); } else proj = o;
  hist.pop(); $("nazwa").value = proj.nazwa; przelicz({ historia: false }); $("b-cofnij").disabled = hist.length < 2;
}
function pobierzPaliki() {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([R.csvPalikow(linia)], { type: "text/csv" })); a.download = `paliki-${(proj.nazwa || "linia").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  if (wer.some(w => w.poziom === 2)) kom("Pobrane, ale model zgłasza błędy do poprawy. Nie tycz jeszcze tej linii.", 7000);
}
addEventListener("keydown", ev => { if ((ev.ctrlKey || ev.metaKey) && ev.key === "z" && !/INPUT/.test(ev.target.tagName)) { ev.preventDefault(); cofnij(); } });
$("b-link").onclick = async () => { const u = location.href.split("#")[0] + "#p=" + koduj(proj); try { await navigator.clipboard.writeText(u); kom("Link skopiowany. Kto go otworzy, zobaczy tę linię."); } catch { prompt("Skopiuj link:", u); } };
const przygotujArkusz = () => $("arkusz").innerHTML = R.arkusz(linia, proj, prz, wer);
$("b-druk").onclick = () => { przygotujArkusz(); print(); }; addEventListener("beforeprint", przygotujArkusz);

/* ---------- start ---------- */
let raf = 0;
async function start() {
  await nasze().catch(() => {});
  let o = null; const m = location.hash.match(/^#p=(.+)$/), tu = location.hash.match(/^#tu=([\d.]+),([\d.]+)$/);
  try { if (m) { cudzy = true; o = oczysc(odkoduj(m[1])); } } catch { kom("Ten link jest uszkodzony. Otwieram twój projekt albo przykład.", 6000); }
  if (!o) try { o = oczysc(czytaj("tor-projekt", null)); } catch { /* pierwszy raz albo zepsuty zapis */ }
  if (o) {
    proj = o;
    try { if (proj.teren.typ === "lidar") kom("Pobieram teren…", 0); teren = await dajTeren(proj.teren); if (proj.teren.typ === "lidar") kom("", 0); }
    catch (e) { cudzy = true; kom(`${e.message} Pokazuję na równym. Twój zapis z terenem zostaje.`, 9000); proj.teren = { typ: "plaski", spadek: 0 }; teren = terenPlaski(0); }
  } else { [proj, teren] = zWzoru("rodzinna"); zazn = 1; }
  if (tu) try {                                                      // miejsce wskazane na mapie lasu: linia środkiem przez punkt, w dół stoku
    const t = { typ: "las", E: Math.round(tu[1]), N: Math.round(tu[2]), orto: false }, z = await dajTeren(t), g = [z.h(12, 0) - z.h(-12, 0), z.h(0, 12) - z.h(0, -12)]; cudzy = true; teren = z; proj = { ...proj, teren: t, start: { x: 0, z: 0, kat: 0 } }; proj.start = naSinglu(z, Math.atan2(-g[1], -g[0]) * 180 / Math.PI);
    kom("Położyłem linię w dół stoku przez wskazane miejsce. Różowy krążek przesuwa, czarny obraca. Drzewa są z LIDAR-u.", 9000);
  } catch (e) { kom(e.message, 9000); }
  $("nazwa").value = proj.nazwa;
  try {
    const { Scena } = await import("./scena.js");
    scena = new Scena($("scena"), {
      wybierz: i => wybierz(i, false), blad: kom, licznik, gra: g => $("r-graj").textContent = g ? "Stop" : scena.czas > 0.05 && scena.czas < scena.calosc ? "Jedź dalej" : "Puść riderów",
      ciagnij: (co, x, z) => {
        const s = proj.start, a = s.kat * Math.PI / 180;
        if (co === "start") { s.x = x + Math.cos(a) * 1.1; s.z = z + Math.sin(a) * 1.1; } else { const k = Math.atan2(s.z - z, s.x - x); s.kat = Math.round(k * 57.29578); }
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; przelicz({ historia: false, adres: false }); });
      },
      ciagnijKoniec: () => { proj.start.x = Math.round(proj.start.x * 10) / 10; proj.start.z = Math.round(proj.start.z * 10) / 10; przelicz(); },
    });
  } catch (e) { console.error(e); kom("Ta przeglądarka nie pokaże 3D. Rysunki i arkusz działają.", 0); }
  przelicz({ adres: false }); orto(); if (zazn != null) scena?.naElement(zazn); else scena?.widok("skos");
}
new ResizeObserver(() => linia && rysujTor()).observe($("tor"));
window.__tor = { get stan() { return { proj, linia, prz, wer, scena, teren }; } };
start();
