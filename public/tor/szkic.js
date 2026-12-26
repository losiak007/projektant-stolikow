// Sprawdzanie singli i rysowanie nowych przebiegów na mapie lasu. Liczy przebieg.js, tu jest obsługa i rysunek.
import * as T from "./vendor/three.js";
import { ocen, uprosc, gpx, gpxWiele, KLASY, klasa, RODZAJE } from "./przebieg.js";
import { zPuwg, doPuwg } from "./teren.js";
import { siatkaDo, szukaj, STYLE, zmierz, zBokami, werdykt, widelki, zakres, wspolne } from "./rozped.js";
import { lepszy, wytnij, WYROK, FIZYKA } from "./lepszy.js";
const $ = id => document.getElementById(id), n1 = (v, d = 1) => v.toFixed(d).replace(".", ","), pr = v => `${Math.round(v * 100)}%`, txt = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const KOL = KLASY.map(q => new T.Color(q[2])), SLADY = ["#00a3c7", "#e8590c", "#8e5bd0", "#d9a400", "#c2255c", "#2b8a3e", "#3b5bdb", "#a0522d"];

export function szkic(A) {
  const PAM = `las-przebiegi${A.pam}`, PAMJ = `las-jazdy${A.pam}`;             // każdy teren pamięta swoje ślady osobno
  const mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -14 }), matP = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 0.45, depthTest: false }), matO = new T.MeshBasicMaterial({ color: 0x14201d, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
  const matS = new T.MeshBasicMaterial({ color: 0x14201d, side: T.DoubleSide, transparent: true, opacity: 0.8, depthTest: false }), matB = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, transparent: true, opacity: 0.85, depthTest: false });
  const gr = new T.Group(); let stan = null, ruch = null, raf = 0, moje = [], wodaF = () => 0, hak = document.createElement("div"); hak.id = "haki"; document.body.append(hak);
  try { moje = (JSON.parse(localStorage.getItem(PAM)) ?? []).filter(q => Array.isArray(q.pkt) && q.pkt.length > 1).slice(0, 300); } catch { /* prywatne okno */ }
  // długie zapisy (ponad 6 km po lesie) to całe jazdy: idą na wspólną warstwę zamiast na listę. Zapis: przyrosty co pół metra od rogu mapy.
  let jazdy = []; try { jazdy = (JSON.parse(localStorage.getItem(PAMJ)) ?? []).filter(q => Array.isArray(q.l)); } catch { /* prywatne okno */ }
  const zapiszJazdy = () => { try { localStorage.setItem(PAMJ, JSON.stringify(jazdy)); return true; } catch { return false; } };
  const przyrosty = k => { const [E, N] = A.rog(), O = []; let a = 0, b = 0; for (const [x, z] of uprosc(k, 1)) { const p = Math.round((A.SE() + x - E) * 2), q = Math.round((N - A.SN() + z) * 2); O.push(p - a, q - b); a = p; b = q; } return O; };
  const zapamietaj = () => { try { localStorage.setItem(PAM, JSON.stringify(moje)); } catch { /* pełna pamięć */ } };
  // osie zapisanych przebiegów i śladów; liczone raz, do czasu zmiany
  const OS = new Map(), osM = q => { const k = q.pkt; if (!OS.has(k)) OS.set(k, A.gladka(k.map(([e, n]) => [e - A.SE(), A.SN() - n]), q.slad ? 2.5 : 2)); return OS.get(k); }, mM = new Map(), matM = (k, x) => { const kk = k + x; if (!mM.has(kk)) mM.set(kk, new T.MeshBasicMaterial(x ? { color: k, side: T.DoubleSide, transparent: true, opacity: 0.5, depthTest: false } : { color: k, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); return mM.get(kk); }, kolM = q => q.kol ?? "#ffffff", widac = (q, i) => !q.ukryty && stan?.nr !== i;
  // stan: { typ: "ocena" | "szkic" | "lepszy", nazwa, O, oc, i?, pkt?: [x, z, główny], hist, stary }; „lepszy” prowadzi lepszy.js
  const edycja = () => stan?.typ === "szkic" || stan?.typ === "lepszy", pkty = () => stan?.typ === "szkic" ? stan.pkt : stan?.typ === "lepszy" ? lep.pkty() : [];

  /* ---------- rysunek na terenie ---------- */
  function pas(P, w, un, kolor) {
    const V = [], C = [], I = []; let ost = -1;
    P.forEach((q, i) => {
      const k = KOL[klasa(q.g)], nx = -Math.sin(q.a) * w / 2, nz = Math.cos(q.a) * w / 2, dod = c => { for (const [u, x, z] of [[-1, q.x - nx, q.z - nz], [0, q.x, q.z], [1, q.x + nx, q.z + nz]]) { V.push(x, Math.max(A.wys(x, z), A.wys(q.x, q.z) - w * 0.2) + un, z); if (kolor) C.push(c.r, c.g, c.b); void u; } };
      dod(ost >= 0 && kolor ? KOL[ost] : k); if (i) { const b = V.length / 3 - 3, a = b - 3; for (const j of [0, 1]) I.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1); } if (klasa(q.g) !== ost && kolor && i) dod(k); ost = klasa(q.g);
    });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(V, 3)); if (kolor) g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  }
  // gęstsza oś do rysowania: ocena ma próbki co 5 m, a teren bywa bardziej pofałdowany
  const gesta = s => { const L = []; let k = 0; for (let i = 0; i < s.O.length; i += 2) { const q = s.O[i]; while (k < s.oc.P.length - 1 && s.oc.P[k + 1].s <= q.s) k++; const a = s.oc.P[k], b = s.oc.P[Math.min(k + 1, s.oc.P.length - 1)]; L.push({ x: q.x, z: q.z, a: q.a, g: q.s - a.s < b.s - q.s ? a.g : b.g }); } return L; };
  function rysuj() {
    for (const o of [...gr.children]) { gr.remove(o); o.geometry.dispose(); } if (A.jedzie()) return;
    if (A.warstwa("trasy")) moje.forEach((q, i) => { if (!widac(q, i)) return; const O = osM(q), w = A.szer(), m = A.wstega(O.filter((_, j) => j % 4 === 0 || j === O.length - 1), w, Math.min(2.2, w * 0.4), A.wys, matM(kolM(q), 0), 2), p = new T.Mesh(m.geometry, matM(kolM(q), 1)); p.frustumCulled = false; p.renderOrder = 5; gr.add(m, p); });
    // obok wybranego: obecny odcinek i pozostałe propozycje, cienko
    if (edycja()) for (const [O, m] of [...(stan.stary ? [[stan.stary.O, matS]] : []), ...lep.inne().map(q => [q.O, matB])]) { const w = Math.max(0.6, A.szer() * 0.8), g = A.wstega(O.filter((_, j) => j % 4 === 0 || j === O.length - 1), w, Math.min(2.2, w * 0.4) + 0.05, A.wys, m, 2); g.frustumCulled = false; g.renderOrder = 4; gr.add(g); }
    if (!stan?.oc) return; const w = Math.max(0.8, A.szer() * (A.szer() > 1.2 ? 1.5 : 0.9)), L = gesta(stan), un = Math.min(2.2, w * 0.25) + 0.15;
    for (const [g, m, o] of [[pas(L, w * 1.5, un - 0.04, false), matO, 2], [pas(L, w, un, true), mat, 3], [pas(L, w, un, true), matP, 6]]) { const q = new T.Mesh(g, m); q.frustumCulled = false; q.renderOrder = o; gr.add(q); }
  }

  /* ---------- panel ---------- */
  const naKoncach = (O, a, b, r) => { let m = 1e12, n = 1e12, s = 0, t = 0; for (const q of O) { const c = (q.x - a.x) ** 2 + (q.z - a.z) ** 2, d = (q.x - b.x) ** 2 + (q.z - b.z) ** 2; if (c < m) { m = c; s = q.s; } if (d < n) { n = d; t = q.s; } } return m < r * r && n < r * r && Math.abs(s - t) > 20 ? { d: Math.sqrt(m) + Math.sqrt(n), s, t } : null; };
  // z czym porównać szkic: trasy, których odcinek biegnie między tymi samymi okolicami
  function sasiedzi(O) { const L = []; for (const q of zrodla(stan?.nr)) { const k = naKoncach(q.O, O[0], O.at(-1), 150); if (k) L.push({ q, ...k }); } return L.sort((a, b) => a.d - b.d).slice(0, 8); }
  function stara(s) {
    const L = s.sas = sasiedzi(s.O); s.przes = 0;
    // linia z „Popraw trasę” pamięta swój odcinek, dopóki nie przesuniesz jej końców o więcej niż 40 m
    if (s.zr && s.por) { const q = zrodla(s.nr).find(q => q.nazwa === s.por), k = s.zr.kon, d = (p, e, n) => Math.hypot(A.SE() + p.x - e, A.SN() - p.z - n); if (q && d(s.O[0], k[0], k[1]) < 40 && d(s.O.at(-1), k[2], k[3]) < 40) { const O = wytnij(q.O, s.zr.a, s.zr.b, !!s.zr.odwr); if (O.length > 20) { if (!L.some(k => k.q.nazwa === s.por)) L.unshift({ q }); s.przes = s.zr.przes; const S = zBokami(O, A.h, wodaF); return { nazwa: q.nazwa, O, S, ...S[0] }; } } }
    const w = s.por === "" ? null : s.por != null ? L.find(k => k.q.nazwa === s.por) : L[0]?.d < 60 ? L[0] : null; if (!w) return null;
    const O = wytnij(w.q.O, Math.min(w.s, w.t), Math.max(w.s, w.t), w.s > w.t), S = zBokami(O, A.h, wodaF); return { nazwa: w.q.nazwa, O, S, ...S[0] };
  }
  const zrodla = (bez = null) => [...A.trasy().filter(t => !t.lacz).map(t => ({ nazwa: t.nazwa, O: t.O })), ...A.inne().map(t => ({ nazwa: t.nazwa, O: t.O })), ...moje.map((q, i) => [q, i]).filter(([, i]) => i !== bez).map(([q]) => ({ nazwa: q.nazwa, O: osM(q) }))];
  // wspólna tabela: kolumny { n, oc, pr, S?, wsp?, drz?, id?, wyb? }; pierwsza to punkt odniesienia
  function tabelaZ(L) {
    const r = v => Math.round(v), w = (n, f, zle) => `<tr><th>${n}</th>${L.map(q => `<td class="${zle?.(q) ? "zle" : ""}${q.wyb ? " wy" : ""}">${f(q)}</td>`).join("")}</tr>`, kr = q => q.S ? zakres(widelki(q.S, p => p.pr.pedM)) : r(q.pr.pedM / 10) * 10;
    return `<table class="${L.length > 2 ? "por ile" : ""}">${L.length > 1 ? `<tr><th></th>${L.map(q => `<td class="${q.wyb ? "wy" : ""}">${q.id ? `<button data-w="${q.id}" aria-pressed="${!!q.wyb}">${txt(q.n)}</button>` : txt(q.n)}</td>`).join("")}</tr>` : ""}${w("Długość", q => `${r(q.oc.dl)} m`)}${w("W dół, w górę", q => `${r(q.pr.wDol)}, ${r(q.pr.wGore)} m`)}${w("Kręcenie", q => `${kr(q)} m`)}${w("Po płaskim", q => pr(q.pr.plask / q.pr.dl))}${w("Fale", q => q.pr.fale)}${w("Km/h", q => r(q.pr.vSr * 3.6))}${w("Stromy zjazd", q => `${q.S ? zakres(widelki(q.S, p => p.pr.stromy)) : r(q.pr.stromy / 10) * 10} m`)}${w("Ścianki", q => q.S ? zakres(widelki(q.S, p => p.pr.scianki), 1) : q.pr.scianki)}${w("Najstromiej", q => pr(q.pr.najst), q => q.pr.najst > 0.5)}${w("Mokro", q => `${r(q.oc.woda)} m`, q => q.oc.woda > 10)}${w("Spływy", q => `${q.oc.strugi}×`)}${L.some(q => q.wsp != null) ? w("Do zrobienia", q => q.wsp == null ? "" : `${r((1 - q.wsp) * q.oc.dl / 10) * 10} m`) : ""}${w("Drzewa", q => q.drz == null ? "…" : `ok. ${q.drz}`)}</table>`;
  }
  const paski = o => `<div class="strefy" role="img" aria-label="Udział spadków">${o.strefy.map((v, i) => v > 0.004 ? `<i style="flex:${v.toFixed(3)};background:${KLASY[i][2]}"></i>` : "").join("")}</div><p class="klucz">${KLASY.map(q => `<span><i style="background:${q[2]}"></i>${q[1]}</span>`).join("")}</p>`;
  const zdanie = m => { const [t] = RODZAJE[m.typ]; return m.typ === "struga" ? `${t}, ${n1(m.woda / 1e4, m.woda < 1e5 ? 1 : 0)} ha` : m.typ === "woda" ? `${t}, ${Math.round(m.dl)} m` : `${t}, do ${pr(m.szczyt)}, ${Math.round(m.dl)} m`; };
  function panelOceny() {
    const { oc, nazwa } = stan, W = [...oc.miejsca].sort((a, b) => b.waga - a.waga), T7 = W.slice(0, 7).sort((a, b) => a.od - b.od); stan.lista = T7; const k = $("karta"); k.hidden = false;
    k.innerHTML = `<button class="zam" aria-label="Zamknij">Zamknij</button><h2>${txt(nazwa)}</h2><p>Średni spadek ${n1(oc.sred * 100)}%, najstromiej ${pr(oc.maks)}. W dół ${Math.round(oc.wDol)} m, w górę ${Math.round(oc.wGore)} m.</p>${paski(oc)}${T7.length ? `<h3>${W.length > 7 ? `Najważniejsze 7 z ${W.length} miejsc` : "Miejsca do obejrzenia"}</h3><ol class="miejsca">${T7.map((m, i) => `<li><button data-m="${i}" aria-pressed="${stan.m === i}"><b>${Math.round(m.od)} m</b> ${zdanie(m)}</button></li>`).join("")}</ol>` : "<p>Nic nie wymaga poprawki.</p>"}<div id="opis"></div><p class="uw">Ślad GPS ma kilka metrów błędu, a w wąwozie to dużo. Zanim ktoś weźmie łopatę, trzeba tam pójść.</p>${stan.nr != null ? `<div class="rz dw"><button data-a="jedz">Przejedź rowerem</button><button data-a="przerob">Przerób</button><button data-a="gpx">GPX</button><button data-a="kasuj">Usuń ślad</button></div>` : stan.inna ? `<div class="rz dw"><button data-a="jedz">Przejedź rowerem</button><button data-a="gpx">GPX</button></div>` : ""}<div class="rz" style="margin-top:6px"><button class="gl" data-a="lepszy">Szukaj lepszej linii</button></div>`;
    if (stan.m != null) opisz();
  }
  function opisz() { const m = stan.lista[stan.m]; $("opis").innerHTML = `<p>${RODZAJE[m.typ][1]}</p><div class="rz"><button data-a="obejdz">Zaproponuj obejście</button></div>`; }
  function panelSzkicu() {
    const k = $("karta"), f = document.activeElement?.id === "sz-n"; k.hidden = false; k.classList.remove("szeroka", "srednia"); if (f) return tabela();
    k.innerHTML = `<button class="zam" aria-label="Zamknij">Gotowe</button><h2>Nowy przebieg</h2><input id="sz-n" maxlength="60" aria-label="Nazwa przebiegu" spellcheck="false"><div id="tab"></div><h3>Dorysuj linię</h3><div class="rz tr">${Object.entries(STYLE).map(([q, w]) => `<button data-s="${q}">${w.nazwa}</button>`).join("")}</div><p class="uw" id="sz-o"></p><div class="rz dw"><button class="gl" data-a="jedz">Przejedź rowerem</button><button data-a="cof">Cofnij</button><button data-a="usun">Usuń punkt</button><button data-a="link">Link</button><button data-a="gpx">GPX</button></div>${FIZYKA}<button class="kasuj" data-a="kasuj">Skasuj przebieg</button>`; $("sz-n").value = stan.nazwa; $("sz-o").textContent = "Wystarczy początek i koniec, resztę dorysuje. „Najwięcej w dół” sam szuka końca, od ostatniego punktu. Duże punkty zostają na miejscu."; tabela();
  }
  function tabela() {
    const o = stan.oc, S = stan.stary, t = $("tab"); if (!t) return; for (const [a, w] of [["jedz", o && o.dl > 25 && !stan.licze], ["cof", stan.hist.length], ["usun", stan.zazn != null], ["link", o], ["gpx", o]]) { const b = $("karta").querySelector(`[data-a=${a}]`); if (b) b.disabled = !w; } for (const b of $("karta").querySelectorAll("[data-s]")) b.disabled = stan.pkt.length < (STYLE[b.dataset.s].wolny ? 1 : 2) || stan.licze;
    if (!o) return t.innerHTML = `<p>${stan.pkt.length ? "Kliknij, dokąd ma prowadzić. Każdy klik dokłada punkt." : "Kliknij na terenie, gdzie ma się zaczynać."}</p>`; const n = { n: "nowy", oc: o, pr: stan.pr, drz: stan.drz, wsp: stan.wsp }, wer = S && werdykt(n, S.S, stan.styl);
    t.innerHTML = `${stan.sas?.length ? `<label class="cel">Porównaj z<select id="sz-p"><option value="">z niczym</option>${stan.sas.map(k => `<option ${S?.nazwa === k.q.nazwa ? "selected" : ""}>${txt(k.q.nazwa)}</option>`).join("")}</select></label>` : ""}${wer ? `<p><b>${WYROK[wer.typ]}.</b> ${[...wer.plusy, ...wer.minusy, ...wer.uwagi].join(" ")}</p>` : ""}${tabelaZ(S ? [{ n: "teraz", ...S }, { ...n, wyb: true }] : [n])}${paski(o)}`;
  }
  function profil() {
    if (!stan) return null; const b = $("profil"), W = b.clientWidth, H = b.clientHeight, o = stan.oc; if (!o) { b.innerHTML = `<p class="pusty">Tu pojawi się profil nowego przebiegu.</p>`; return { L: 0, W }; }
    const S = stan.stary?.oc, Z = [...o.P, ...(S?.P ?? [])].map(q => q.y); let mn = Math.min(...Z), mx = Math.max(...Z); const zap = Math.max(1.5, (6 - mx + mn) / 2); mn -= zap; mx += zap; const P0 = stan.przes ?? 0, Lm = Math.max(P0 + o.dl, S?.dl ?? 0), X = d => 46 + d / Lm * (W - 60), Xn = d => X(d + P0), Y = v => H - 22 - (v - mn) / (mx - mn) * (H - 38), kr = [1, 2, 5, 10, 20, 50].find(v => (mx - mn) / v <= 4) ?? 100; let h = "";
    // kolory i ciągła linia należą do trasy, którą oglądasz; podczas jazdy po obecnej zamieniają się miejscami
    const ob = S && A.naObecnej(), g = ob ? S : o, Xg = ob ? X : Xn, d2 = ob ? o : S, Xd = ob ? Xn : X;
    for (let v = Math.ceil(mn / kr) * kr; v < mx; v += kr) h += `<line x1="46" x2="${W - 14}" y1="${Y(v)}" y2="${Y(v)}" stroke="#c5cecb"/><text class="os" x="40" y="${Y(v) + 4}" text-anchor="end">${v} m</text>`;
    for (let i = 1; i < g.P.length; i++) { const a = g.P[i - 1], c = g.P[i]; h += `<polygon points="${Xg(a.s)},${H - 20} ${Xg(a.s)},${Y(a.y)} ${Xg(c.s) + 0.4},${Y(c.y)} ${Xg(c.s) + 0.4},${H - 20}" fill="${KLASY[klasa((a.g + c.g) / 2)][2]}"/>`; }
    // czarna kreska nad profilem: tu trzeba kręcić; niżej, przerywana, to samo dla drugiej trasy
    for (const [q, y, k, X] of [[ob ? stan.stary.pr : stan.pr, 5, "", Xg], [ob ? stan.pr : stan.stary?.pr, 11, 'stroke-dasharray="2 2"', Xd]]) if (q) { let a = null; q.P.forEach((p, i) => { if (p.ped) a ??= q.P[Math.max(0, i - 1)].s; if (a != null && (!p.ped || i === q.P.length - 1)) { h += `<line x1="${X(a).toFixed(1)}" x2="${X(p.s).toFixed(1)}" y1="${y}" y2="${y}" stroke="#14201d" stroke-width="3" ${k}/>`; a = null; } }); }
    if (stan.pr) h += `<text class="os" x="40" y="12" text-anchor="end">kręcisz</text>`;
    h += `<polyline points="${g.P.map(q => `${Xg(q.s).toFixed(1)},${Y(q.y).toFixed(1)}`).join(" ")}" fill="none" stroke="#14201d" stroke-width="1.6"/>`; if (d2) h += `<polyline points="${d2.P.map(q => `${Xd(q.s).toFixed(1)},${Y(q.y).toFixed(1)}`).join(" ")}" fill="none" stroke="#14201d" stroke-width="1.4" stroke-dasharray="5 4"/>`;
    const co = [10, 20, 50, 100, 200, 500, 1000].find(v => Lm / v <= W / 110) ?? 2000; for (let v = 0; v <= Lm; v += co) h += `<text x="${X(v)}" y="${H - 5}" text-anchor="middle">${v} m</text>`;
    b.innerHTML = `<svg role="img" aria-label="Profil: ${txt(stan.nazwa)}">${h}<line id="pk" y1="4" y2="${H - 20}" x1="-9" x2="-9" stroke="#d6126b" stroke-width="2"/></svg>`; return { L: Lm, X: A.jedzie() ? Xg : X, W, wl: true };
  }

  /* ---------- przeliczanie ---------- */
  async function dane(p) { await A.wczytaj(p); }
  const licz = O => ocen(O, A.h, wodaF);
  let nrL = 0; const drzew = async O => { let n = 0; for (const d of await A.drzewa(O)) if (d.h > 8 && O.some((q, i) => i % 2 === 0 && Math.abs(q.x - d.x) < 1 && Math.hypot(q.x - d.x, q.z - d.z) < 0.9)) n++; return n; };
  function przelicz(cicho = false) {
    const s = stan; if (s.pkt.length < 2) { s.O = s.oc = null; s.stary = null; } else { s.O = A.gladka(s.pkt.map(q => [q[0], q[1]]), 2); const m = zmierz(s.O, A.h, wodaF); s.oc = m.oc; s.pr = m.pr; if (!cicho) { s.stary = stara(s); s.wsp = s.stary ? wspolne(s.O, s.stary.O) : null; } }
    rysuj(); tabela(); A.profil(); if (cicho) return; s.drz = null; const nr = ++nrL; if (s.oc) drzew(s.O).then(n => { if (nr !== nrL || stan !== s) return; s.drz = n; tabela(); }); if (s.stary) { const S = s.stary; drzew(S.O).then(n => { S.drz = n; if (stan === s && s.stary === S) tabela(); }); } schowaj(); A.etykiety();
  }
  function schowaj() { const s = stan; if (s?.typ !== "szkic" || s.pkt.length < 2) return; const q = { nazwa: s.nazwa, pkt: s.pkt.map(p => [+(A.SE() + p[0]).toFixed(1), +(A.SN() - p[1]).toFixed(1), p[2] ? 1 : 0]), ...(s.por != null ? { por: s.por } : {}), ...(s.zr ? { zr: s.zr } : {}), ...(s.styl ? { styl: s.styl } : {}) }; if (s.nr == null) { s.nr = moje.length; moje.push(q); } else moje[s.nr] = q; zapamietaj(); lista(); }
  const wierszM = (q, i) => `<div class="mw"><button data-p="${i}" aria-pressed="${stan?.nr === i}"><i style="background:${kolM(q)}"></i>${txt(q.nazwa)}<small>${(osM(q).at(-1).s / 1000).toFixed(1).replace(".", ",")} km</small></button><input type="checkbox" data-u="${i}" ${q.ukryty ? "" : "checked"} aria-label="Pokaż: ${txt(q.nazwa)}"></div>`;
  function lista() { A.zaznL(); const b = $("moje"); b.hidden = !moje.length && !jazdy.length; const S = moje.map((q, i) => [q, i]), a = S.filter(z => z[0].slad), c = S.filter(z => !z[0].slad); b.innerHTML = (jazdy.length ? `<h3>Moje jazdy</h3><p class="uw">Na osobnej warstwie: ${jazdy.length}. <button data-j="1">Usuń je z przeglądarki</button></p>` : "") + (a.length ? `<h3>Wczytane ślady</h3>${a.map(z => wierszM(...z)).join("")}` : "") + (c.length ? `<h3>Nowe przebiegi</h3>${c.map(z => wierszM(...z)).join("")}` : "") + (moje.length ? `<p class="uw">Zostają tylko w tej przeglądarce, nigdzie ich nie wysyłam. <button data-z="1">Zapisz wszystkie do pliku</button></p>` : ""); }
  /* ---------- wczytywanie GPX: wszystko dzieje się w przeglądarce ---------- */
  const dlug = k => { let l = 0; for (let i = 1; i < k.length; i++) l += Math.hypot(k[i][0] - k[i - 1][0], k[i][1] - k[i - 1][1]); return l; };
  async function wczytajGpx(pliki) {
    let n = 0, poza = 0, zle = 0, pow = 0, nj = 0; const nowe = [];
    for (const f of pliki) {
      let d; try { d = new DOMParser().parseFromString(await f.text(), "text/xml"); if (d.querySelector("parsererror")) throw 0; } catch { zle++; continue; } const N = d.getElementsByTagNameNS("*", "trk"), T0 = N.length ? [...N] : [...d.getElementsByTagNameNS("*", "rte")]; if (!T0.length) { zle++; continue; }
      for (const t of T0) { const L = []; for (const s of N.length ? t.getElementsByTagNameNS("*", "trkseg") : [t]) {
        // część śladu poza mapą odcinamy; ślad wychodzący i wracający dzieli się na kawałki
        const K = [[]]; for (const p of s.getElementsByTagNameNS("*", N.length ? "trkpt" : "rtept")) { const la = +p.getAttribute("lat"), lo = +p.getAttribute("lon"); if (!(la > 49 && la < 55 && lo > 14 && lo < 24.5)) { if (K.at(-1).length) K.push([]); continue; } const q = doPuwg(la, lo), x = q.E - A.SE(), z = A.SN() - q.N; if (A.wObrysie(x, z)) K.at(-1).push([x, z]); else if (K.at(-1).length) K.push([]); }
        L.push(...K.filter(k => dlug(k) > 30)); }
        if (!L.length) { poza++; continue; }
        if (L.reduce((a, k) => a + dlug(k), 0) > 6000) { const j = { l: L.map(przyrosty) }, z = JSON.stringify(j); if (jazdy.some(q => JSON.stringify(q) === z)) pow++; else { jazdy.push(j); nj++; } continue; }
        L.forEach((k, i) => { const naz = ([...t.children].find(c => c.localName === "name")?.textContent.trim() || f.name.replace(/\.gpx$/i, "")).slice(0, 50) + (L.length > 1 ? `, część ${i + 1}` : ""), pkt = uprosc(k, 0.4).map(q => [+(A.SE() + q[0]).toFixed(1), +(A.SN() - q[1]).toFixed(1), 1]); if (moje.some(m => m.slad && m.pkt.length === pkt.length && m.pkt[0][0] === pkt[0][0] && m.pkt[0][1] === pkt[0][1])) { pow++; return; } nowe.push({ nazwa: naz, pkt, slad: 1, kol: SLADY[(moje.filter(m => m.slad).length + nowe.length) % SLADY.length] }); n++; });
      }
    }
    let pelna = false; if (nj) { pelna = !zapiszJazdy(); A.pokazJazdy(jazdy, true); lista(); }
    if (n) { moje.push(...nowe); zapamietaj(); lista(); A.przesieka(); rysuj(); A.etykiety(); const X = nowe.flatMap(osM), x0 = Math.min(...X.map(q => q.x)), x1 = Math.max(...X.map(q => q.x)), z0 = Math.min(...X.map(q => q.z)), z1 = Math.max(...X.map(q => q.z)); A.lec((x0 + x1) / 2, (z0 + z1) / 2, Math.max(250, Math.max(x1 - x0, z1 - z0) * 1.3)); }
    A.kom([n ? `Wczytane ślady: ${n}.` : nj ? "" : "Nic nowego nie wczytałem.", nj ? `Jazdy na warstwie „Moje jazdy”: ${jazdy.length}.` : "", pelna ? "Pamięć przeglądarki jest pełna, po odświeżeniu trzeba wczytać je jeszcze raz." : "", pow ? `Już były: ${pow}.` : "", poza ? `Poza mapą: ${poza}.` : "", zle ? `Nie dało się odczytać plików: ${zle}.` : ""].filter(Boolean).join(" "), 7000);
  }
  $("b-gpx").onclick = () => $("gpx").click(); $("gpx").onchange = async ev => { await wczytajGpx([...ev.target.files]); ev.target.value = ""; };
  addEventListener("dragover", ev => { if ([...ev.dataTransfer.types].includes("Files")) ev.preventDefault(); }); addEventListener("drop", ev => { const F = [...ev.dataTransfer.files].filter(f => /\.gpx$/i.test(f.name)); if (ev.dataTransfer.files.length) ev.preventDefault(); if (F.length) wczytajGpx(F); });
  async function sprawdzMoj(i) { const q = moje[i], O = osM(q); await woda(); await dane(O); if (stan) zamknij(); q.ukryty = 0; stan = { typ: "ocena", nr: i, nazwa: q.nazwa, O, oc: licz(O) }; document.body.classList.remove("szkicuje"); rysuj(); panelOceny(); lista(); A.profil(); A.etykiety(); const m = O[O.length >> 1]; A.lec(m.x, m.z, Math.max(220, Math.min(2500, stan.oc.dl * 0.9))); }
  const zapamHist = () => { stan.hist.push(JSON.stringify(stan.pkt)); if (stan.hist.length > 60) stan.hist.shift(); };
  function haki() { hak.innerHTML = pkty().map((p, i) => `<button data-i="${i}" class="${p[2] ? "gw" : ""}${p[3] ? " ko" : ""}" aria-label="${p[3] ? `Koniec ${p[3]}` : `Punkt ${i + 1}`}" aria-pressed="${stan.zazn === i}">${p[3] ?? ""}</button>`).join(""); }

  /* ---------- działania ---------- */
  function zamknij() { lep.stop(); if (stan?.typ === "szkic") { schowaj(); A.przesieka(); } stan = null; rysuj(); haki(); lista(); $("karta").hidden = true; $("karta").classList.remove("szeroka", "srednia"); document.body.classList.remove("szkicuje"); A.profil(); A.etykiety(); }
  async function sprawdz(i) { const t = A.trasy()[i]; A.kom("Sprawdzam spadki i wodę…", 9000); await woda(); await dane(t.O); if (stan?.typ === "szkic") zamknij(); stan = { typ: "ocena", i, nazwa: t.nazwa, O: t.O, oc: licz(t.O) }; document.body.classList.remove("szkicuje"); rysuj(); panelOceny(); A.profil(); A.etykiety(); A.kom(""); }
  async function sprawdzInna(t) { await woda(); await dane(t.O); if (stan) zamknij(); stan = { typ: "ocena", inna: t, nazwa: t.nazwa, O: t.O, oc: licz(t.O) }; document.body.classList.remove("szkicuje"); rysuj(); panelOceny(); lista(); A.profil(); A.etykiety(); const m = t.O[t.O.length >> 1]; A.lec(m.x, m.z, Math.max(220, Math.min(2500, stan.oc.dl * 0.9))); }
  let wW = null; const woda = () => wW ??= A.woda().then(f => { wodaF = f; });
  async function nowy(pkt = [], nazwa = null, nr = null, por = null, zr = null, styl = null) { await woda(); if (stan) zamknij(); let k = 1; while (moje.some(q => q.nazwa === `Przebieg ${k}`)) k++; stan = { typ: "szkic", nazwa: nazwa ?? `Przebieg ${k}`, pkt, hist: [], zazn: null, nr, por, zr, styl, O: null, oc: null }; document.body.classList.add("szkicuje"); if (pkt.length) await dane(pkt.map(p => ({ x: p[0], z: p[1] }))); panelSzkicu(); haki(); przelicz(); lista(); }
  async function dodaj(x, z) {
    if (stan?.typ === "lepszy") return lep.mapa(x, z); await dane([{ x, z }]); if (stan?.typ !== "szkic") return; zapamHist(); const p = [x, z, 1], O = stan.O; let gdzie = stan.pkt.length;
    if (O) { let m = 1e9, s = 0; for (const q of O) { const d = Math.hypot(q.x - x, q.z - z); if (d < m) { m = d; s = q.s; } } if (m < A.prog() && s > 3 && s < O.at(-1).s - 3) { gdzie = 1; let ss = 0; for (let i = 1; i < stan.pkt.length; i++) { let best = [1e9, 0]; for (const q of O) { const d = Math.hypot(q.x - stan.pkt[i][0], q.z - stan.pkt[i][1]); if (d < best[0]) best = [d, q.s]; } ss = best[1]; if (ss > s) { gdzie = i; break; } } } }   // klik na linii wstawia punkt, obok dokłada na końcu
    stan.pkt.splice(gdzie, 0, p); stan.zazn = gdzie; haki(); przelicz();
  }
  // prowadzi linię przez duże punkty w wybranym stylu; małe punkty po poprzednim prowadzeniu znikają
  async function podp(styl) {
    const s = stan, byly = JSON.stringify(s.pkt), G = s.pkt.filter((p, i) => p[2] || i === 0 || i === s.pkt.length - 1).map(p => ({ x: p[0], z: p[1] })); s.licze = true; tabela(); A.kom("Szukam linii…", 9000);
    try {
      await A.wczytaj(G.flatMap((p, i) => { const b = G[i + 1], n = b ? Math.ceil(Math.hypot(b.x - p.x, b.z - p.z) / 300) : 1; return Array.from({ length: n }, (_, t) => b ? { x: p.x + (b.x - p.x) * t / n, z: p.z + (b.z - p.z) * t / n } : p); }), 350); const D = await A.drzewa(G, STYLE[styl].wolny ? 330 : 170); if (stan !== s) return; if (JSON.stringify(s.pkt) !== byly) throw new Error("Punkty się zmieniły, więc przerwałem szukanie. Naciśnij jeszcze raz."); await new Promise(r => setTimeout(r, 30)); const W = szukaj(siatkaDo(G, { h: A.h, woda: wodaF, wolno: A.wolno, drzewa: D, ile: 26000, dalej: STYLE[styl].wolny ? 320 : 0 }), styl);
      zapamHist(); s.pkt = W.map(q => [q[0], q[1], q[2] ? 1 : 0]); s.zazn = null; s.styl = styl; A.kom("Gotowe. Przeciągnij punkty tam, gdzie wiesz lepiej.", 6000);
    } catch (e) { A.kom(e.message, 7000); } finally { s.licze = false; } if (stan === s) { haki(); przelicz(); }
  }
  async function obejdz() {
    const m = stan.lista[stan.m], t = stan, L = t.O.at(-1).s, zap = Math.max(35, 60 - m.dl / 2), a = A.naO(t.O, Math.max(0, m.od - zap)), b = A.naO(t.O, Math.min(L, m.do + zap)); await nowy([[a.x, a.z, 1], [b.x, b.z, 1]], `${t.nazwa}, obejście ${Math.round(m.od)} m`); await podp("trawers"); A.lec((a.x + b.x) / 2, (a.z + b.z) / 2, Math.max(180, (m.dl + 2 * zap) * 1.7));
  }
  const wsp = q => { const g = zPuwg(A.SE() + q.x, A.SN() - q.z); return [g.lat, g.lon, A.h(q.x, q.z)]; }, pobierz = (t, n) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type: "application/gpx+xml" })); a.download = `${n.replace(/[^\p{L}\p{N}]+/gu, "-")}.gpx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const kopiuj = async (t, k) => { try { await navigator.clipboard.writeText(t); A.kom(k, 6000); } catch { A.kom("Przeglądarka nie pozwoliła skopiować.", 6000); } };
  /* ---------- porównanie wszystkich tras ---------- */
  async function porownaj() {
    A.kom("Liczę wszystkie trasy…", 9000); await woda(); const L = [...A.trasy().filter(t => !t.lacz).map((t, i) => ({ n: t.nazwa, kol: t.kol, O: t.O, s: A.trasy().indexOf(t), i })), ...moje.map((q, i) => ({ n: q.nazwa, kol: kolM(q), O: osM(q), p: i }))]; for (const q of L) { await dane(q.O); q.o = licz(q.O); }
    if (stan) zamknij(); L.sort((a, b) => zlo(a.o) - zlo(b.o)); const k = $("karta"), P = v => `${Math.round(v * 100)}%`; k.hidden = false; k.classList.add("szeroka"); A.kom("");
    k.innerHTML = `<button class="zam" aria-label="Zamknij">Zamknij</button><h2>Porównanie tras</h2><p>Od najmniej do najbardziej kłopotliwej.</p><table class="por"><tr><th>Trasa</th><td>km</td><td>średnio</td><td>najstr.</td><td>za stromo</td><td>w dół stoku</td><td>spływy</td></tr>${L.map(q => `<tr><th><button ${q.p != null ? `data-pp="${q.p}"` : `data-ps="${q.s}"`}><i style="background:${q.kol}"></i>${txt(q.n)}</button></th><td>${n1(q.o.dl / 1000)}</td><td>${n1(q.o.sred * 100)}%</td><td>${P(q.o.maks)}</td><td class="${q.o.stromo / q.o.dl > 0.05 ? "zle" : ""}">${P(q.o.stromo / q.o.dl)}</td><td class="${q.o.wdol / q.o.dl > 0.1 ? "zle" : ""}">${P(q.o.wdol / q.o.dl)}</td><td>${q.o.strugi}</td></tr>`).join("")}</table><p class="uw">Procenty to udział w długości trasy. Ślad GPS ma kilka metrów błędu, więc krótkie strome kawałki na zboczach mogą być pozorne.</p>`;
  }
  const zlo = o => (o.stromo * 1.5 + o.wdol + o.woda) / o.dl;
  $("b-por").onclick = () => porownaj().catch(e => { console.error(e); A.kom("Nie udało się policzyć porównania."); });
  const DZ = {
    przerob() { const O = stan.O, p = uprosc(O.filter((_, i) => i % 4 === 0 || i === O.length - 1).map(q => [q.x, q.z]), 1.5).map(q => [q[0], q[1], 1]); nowy(p, `${stan.nazwa}, nowa wersja`); },
    obejdz, lepszy() { const s = stan; lep.start({ nazwa: s.nazwa, O: s.O }); }, cof() { if (stan.hist.length) { stan.pkt = JSON.parse(stan.hist.pop()); stan.zazn = null; haki(); przelicz(); } }, usun() { if (stan.zazn == null) return; zapamHist(); stan.pkt.splice(stan.zazn, 1); stan.zazn = null; haki(); przelicz(); },
    jedz() { if (stan.typ === "szkic") schowaj(); A.jedz(stan.O, stan.nazwa, stan.stary); }, link() { const q = [stan.nazwa, stan.pkt.map(p => [Math.round((A.SE() + p[0]) * 2), Math.round((A.SN() - p[1]) * 2), p[2] ? 1 : 0])]; kopiuj(`${location.href.split("#")[0]}#szkic=${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(q)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`, "Link do przebiegu skopiowany."); },
    gpx() { const t = gpx(stan.nazwa, stan.O.filter((_, i) => i % 6 === 0 || i === stan.O.length - 1).map(wsp)); if (self !== top) return kopiuj(t, "Skopiowałem GPX. Wklej go do pliku z końcówką .gpx."); pobierz(t, stan.nazwa); },
    kasuj() { const n = stan.nr, s = stan; stan.nr = null; stan.pkt = []; if (n != null) moje.splice(n, 1); zapamietaj(); if (s.typ === "ocena") s.typ = "x"; zamknij(); A.przesieka(); A.kom(`Skasowany: ${s.nazwa}.`); },
  };
  $("karta").addEventListener("click", ev => { const b = ev.target.closest("button"); if (!b) return; if (b.className === "zam") return zamknij(); if (stan?.typ === "lepszy") return void lep.klik(b); if (b.dataset.s) return void podp(b.dataset.s); if (b.dataset.pp) { const q = moje[+b.dataset.pp]; $("karta").classList.remove("szeroka", "srednia"); return void (q.slad ? sprawdzMoj(+b.dataset.pp) : otworz(+b.dataset.pp)); } if (b.dataset.ps) { $("karta").classList.remove("szeroka", "srednia"); A.wybierz(+b.dataset.ps); return void sprawdz(+b.dataset.ps); } if (!stan) return; if (b.dataset.m != null) { stan.m = +b.dataset.m; const m = stan.lista[stan.m], q = A.naO(stan.O, (m.od + m.do) / 2); panelOceny(); A.lec(q.x, q.z, Math.max(140, m.dl * 2.2)); return; } DZ[b.dataset.a]?.(); });
  $("karta").addEventListener("input", ev => { if (stan?.typ !== "szkic") return; if (ev.target.id === "sz-n") { stan.nazwa = ev.target.value.slice(0, 60) || "Bez nazwy"; schowaj(); } if (ev.target.id === "sz-p") { stan.por = ev.target.value; przelicz(); } });
  $("moje").addEventListener("click", ev => { if (ev.target.dataset.j) { jazdy = []; zapiszJazdy(); A.pokazJazdy(jazdy); lista(); return; } if (ev.target.dataset.z) { const t = gpxWiele(moje.map(q => [q.nazwa, osM(q).filter((_, i, a) => i % 6 === 0 || i === a.length - 1).map(wsp)])); if (self !== top) kopiuj(t, "Skopiowałem GPX."); else pobierz(t, "przebiegi"); return; } const b = ev.target.closest("[data-p]"); if (b) { const i = +b.dataset.p; moje[i].slad ? sprawdzMoj(i) : otworz(i); } });
  $("moje").addEventListener("change", ev => { const i = ev.target.dataset.u; if (i == null) return; moje[i].ukryty = ev.target.checked ? 0 : 1; zapamietaj(); A.przesieka(); rysuj(); A.etykiety(); });
  async function otworz(i) { const q = moje[i], p = q.pkt.map(([e, n, g]) => [e - A.SE(), A.SN() - n, g]); await nowy(p, q.nazwa, i, q.por ?? null, q.zr ?? null, q.styl ?? null); const o = stan.O; A.lec((o[0].x + o.at(-1).x) / 2, (o[0].z + o.at(-1).z) / 2, Math.max(200, stan.oc.dl * 1.1)); }
  hak.addEventListener("pointerdown", ev => { const i = ev.target.dataset.i; if (i == null) return; ev.preventDefault(); hak.setPointerCapture(ev.pointerId); ruch = { i: +i, x: ev.clientX, y: ev.clientY, byl: false }; stan.zazn = +i; [...hak.children].forEach((b, k) => b.setAttribute("aria-pressed", k === +i)); stan.typ === "szkic" ? tabela() : lep.panel(); });
  hak.addEventListener("pointermove", ev => { if (!ruch) return; if (!ruch.byl) { if (Math.hypot(ev.clientX - ruch.x, ev.clientY - ruch.y) < 4) return; ruch.byl = true; if (stan.typ === "szkic") zapamHist(); } const q = A.trafienie(ev); if (!q) return; if (stan.typ === "lepszy") { lep.przesun(ruch.i, q.x, q.z); if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (stan?.typ === "lepszy") { rysuj(); A.profil(); } }); return; } const p = stan.pkt[ruch.i]; p[0] = q.x; p[1] = q.z; if (!p[2]) { p[2] = 1; hak.children[ruch.i].className = "gw"; } if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (stan?.typ === "szkic") przelicz(true); }); });
  const pusc = async () => { if (!ruch) return; const b = ruch.byl; ruch = null; if (b && stan?.typ === "lepszy") return lep.puszczony(); if (b) { const p = stan.pkt[stan.zazn]; await dane([{ x: p[0], z: p[1] }]); przelicz(); } }; hak.addEventListener("pointerup", pusc); hak.addEventListener("pointercancel", pusc);
  addEventListener("keydown", ev => { if (stan?.typ === "lepszy" && !A.jedzie() && !/INPUT|SELECT/.test(ev.target.tagName)) { if (ev.key === "Escape") zamknij(); else if (ev.key === "Delete" || ev.key === "Backspace") lep.usun(); return; } if (stan?.typ !== "szkic" || A.jedzie() || /INPUT|SELECT/.test(ev.target.tagName)) return; if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") { ev.preventDefault(); DZ.cof(); } else if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); DZ.usun(); } else if (ev.key === "Escape") zamknij(); });
  const v = new T.Vector3();
  function klatka() { if (!edycja() || A.jedzie()) { if (hak.style.display !== "none") hak.style.display = "none"; return; } if (hak.style.display) hak.style.display = ""; const PK = pkty(); [...hak.children].forEach((b, i) => { const p = PK[i]; if (!p) return; v.set(p[0], A.wys(p[0], p[1]) * A.ex() + 0.5, p[1]); const d = v.distanceTo(A.cam.position); v.project(A.cam); const w = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && (p[2] || d < 900); b.style.display = w ? "" : "none"; if (w) b.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px)`; }); }
  const lep = lepszy({ A, txt, woda: () => woda(), wodaF: () => wodaF, dane, drzew, zrodla, tabela: tabelaZ, stan: () => stan, odswiez() { rysuj(); haki(); A.profil(); A.etykiety(); }, nowy: (p, n, por, zr, styl) => nowy(p, n, null, por, zr, styl), ustaw(s) { if (stan) zamknij(); stan = s; document.body.classList.add("szkicuje"); lista(); } });
  lista(); if (jazdy.length) A.pokazJazdy(jazdy);
  return {
    gr, rysuj, profil, klatka, sprawdz, sprawdzInna, nowy, dodaj, zamknij, get stan() { return stan; }, get rysuje() { return edycja(); }, popraw: () => lep.start(),
    klikProfil(d) { if (!stan?.oc) return; const q = A.naO(stan.O, d - (stan.przes ?? 0)); A.lec(q.x, q.z, 160); },
    osie: () => moje.filter(q => !q.ukryty).map(osM), przeswit(o) { matP.opacity = Math.min(0.75, o); for (const m of mM.values()) if (m.transparent) m.opacity = o; },
    etykiety: () => [...moje.flatMap((q, i) => { if (!widac(q, i) || !A.warstwa("trasy")) return []; const O = osM(q), m = O[O.length >> 1]; return [{ x: m.x, z: m.z, t: q.nazwa, k: "", ...(/bez nazwy/i.test(q.nazwa) ? { p: 1.8, bl: 2500 } : { p: 0.6, bl: 12000 }) }]; }), ...(stan?.typ === "lepszy" ? [...lep.inne(), ...(stan.wyb ? [{ nazwa: STYLE[stan.wyb].nazwa, O: stan.O, w: 1 }, { nazwa: "teraz", O: stan.ob.O }] : [])].map((q, i) => { const m = q.O[Math.floor(q.O.length * (0.3 + 0.13 * i))]; return { x: m.x, z: m.z, t: q.nazwa, k: q.w ? "wyb" : "", p: 0.1, bl: 4000 }; }) : []), ...(stan?.typ === "ocena" ? stan.oc.miejsca.filter(m => stan.lista?.includes(m)).map(m => { const q = A.naO(stan.O, (m.od + m.do) / 2); return { x: q.x, z: q.z, t: `${Math.round(m.od)} m: ${RODZAJE[m.typ][0].toLowerCase()}`, k: "zle", p: 0.2, bl: 3000 }; }) : [])],
    zLinku(b) { const [n, p] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)))); const L = p.slice(0, 400).map(([e, nn, g]) => [e / 2 - A.SE(), A.SN() - nn / 2, g ? 1 : 0]).filter(q => Number.isFinite(q[0] + q[1]) && A.wolno(q[0], q[1])); if (L.length < 2) throw new Error("Ten link jest uszkodzony."); return nowy(L, String(n).slice(0, 60)); },
    wroc() { if (!stan) return; if (stan.typ === "ocena") panelOceny(); else if (stan.typ === "lepszy") lep.panel(); else panelSzkicu(); haki(); rysuj(); A.profil(); },
  };
}
