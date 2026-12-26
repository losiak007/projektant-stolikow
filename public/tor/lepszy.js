// „Popraw trasę": bierze odcinek istniejącej trasy, szuka w tle czterech innych przebiegów i zestawia je z obecnym. Liczy rozped.js, rysuje i trzyma stan szkic.js.
import { siatkaDo, STYLE, zmierz, zBokami, werdykt, widelki, zakres, wspolne } from "./rozped.js";
const KTORE = Object.keys(STYLE), MIN = 60, MAKS = 1400, $ = id => document.getElementById(id);
export const WYROK = { tak: "Warto obejrzeć w terenie", zalezy: "Coś za coś", remis: "Różnica mieści się w błędzie", nie: "Obecna linia jest lepsza" };

// liczby z fizyki w rozped.js: opór toczenia 0,022 i powietrze 0,0029 v²; sprawdza je tools/test-tor.mjs
export const FIZYKA = `<details class="fiz"><summary>Jak to liczę i ile trzeba spadku</summary>
<p>Rower sam trzyma prędkość, gdy spadek pokrywa opory: 15 km/h przy ok. 2,7%, 20 km/h przy 3,1%, 25 km/h przy 3,6%, 30 km/h przy 4,3%. To na ubitej ścieżce. Na korzeniach i miękkim dolicz 1–2%, dlatego flow buduje się zwykle ze średnią 5–6%.</p>
<p>Z rozpędu na podjazd 8% wjedziesz ok. 0,8 m w górę z 20 km/h, 1,4 m z 25 km/h i 2,1 m z 30 km/h. Wyżej trzeba już kręcić.</p>
<p>„Kręcenie” to miejsca, gdzie rozpęd spada poniżej 11 km/h. Stromy zjazd liczę od 15%, ściankę od 25%. „Fale” to zjazdy, po których jest podjazd o co najmniej metr.</p>
<p>Obecną trasę liczę trzy razy, także 3 m w lewo i w prawo, bo tyle może mylić się ślad. Stąd zakresy. Wzniesienia są ze skanu z marca 2022. Korzeni, błota i własności gruntu komputer nie widzi, więc przed kopaniem trzeba tam pójść. Podczas jazdy drzewa z linii odsuwam na jej skraj, bo ich miejsce znam z dokładnością do 1–2 m.</p></details>`;

// odcinek trasy od a do b, w razie potrzeby odwrócony (wtedy zakręty też zmieniają stronę)
export const wytnij = (O, a, b, odwr) => { const W = O.filter(q => q.s >= a && q.s <= b).map(q => ({ ...q, s: q.s - a })); if (odwr) { const L = W.at(-1).s; W.reverse().forEach(q => { q.s = L - q.s; q.a += Math.PI; q.k = -q.k; }); const d = W[0].s; W.forEach(q => q.s -= d); } return W; };

export function lepszy(K) {                                                     // K: { A, woda(), wodaF(), dane, drzew, zrodla, tabela, txt, odswiez, nowy, stan(), ustaw(s) }
  const { A, txt } = K; let roboty = [], nr = 0;
  const S = () => K.stan(), dys = (x, z, q) => Math.hypot(q.x - x, q.z - z);
  const naj = (O, x, z) => { let m = 1e9, s = 0; for (const q of O) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < m) { m = d; s = q.s; } } return { d: Math.sqrt(m), s }; };

  async function start(zr = null, s0 = null) {
    await K.woda(); K.ustaw({ typ: "lepszy", nazwa: zr?.nazwa ?? "Popraw trasę", zr, a: 0, b: 0, odwr: false, przez: [], W: {}, wyb: null, licze: false, zazn: null, O: null, oc: null }); const s = S();
    if (zr) { const L = zr.O.at(-1).s; await K.dane(zr.O); if (S() !== s) return; if (s0 != null) { s.a = Math.max(0, s0 - 250); s.b = Math.min(L, s0 + 250); } else if (L <= MAKS) s.b = L; else { s.a = L / 2 - 400; s.b = L / 2 + 400; } if (s.b - s.a < MIN) { s.a = 0; s.b = L; } obecny(); }
    pokaz(); if (zr) { A.lecOdcinek(s.ob.O); liczDrzewa(); }
  }
  // obecny odcinek po zmianie końców; stare propozycje przestają pasować
  function obecny(szybko = false) { const s = S(); s.ob = { nazwa: "teraz", O: wytnij(s.zr.O, s.a, s.b, s.odwr) }; s.W = {}; s.wyb = null; stop(); s.O = s.ob.O; if (!szybko) s.ob.S = zBokami(s.ob.O, A.h, K.wodaF()); const m = szybko ? zmierz(s.ob.O, A.h, K.wodaF()) : s.ob.S[0]; s.ob.oc = m.oc; s.ob.pr = m.pr; s.oc = m.oc; s.pr = m.pr; s.stary = null; s.przes = 0; }
  const liczDrzewa = () => { const s = S(), o = s.ob; K.drzew(o.O).then(n => { if (S() === s && s.ob === o) { o.drz = n; panel(); } }); };
  function stop() { nr++; if (S()?.licze) { for (const r of roboty) r.terminate(); roboty = []; } if (S()) S().licze = false; }
  function pokaz() { K.odswiez(); panel(); }
  function wybierz(k) { const s = S(), w = s.W[k]; if (!w?.O) return; s.wyb = k; s.O = w.O; s.oc = w.oc; s.pr = w.pr; s.stary = s.ob; s.przes = w.wolny ? w.od : 0; pokaz(); }

  async function szukaj() {
    const s = S(); stop(); const id = nr; s.licze = true; s.W = {}; s.wyb = null; s.O = s.ob.O; s.oc = s.ob.oc; s.pr = s.ob.pr; s.stary = null; s.przes = 0; pokaz();
    try {
      const o = s.ob.O, G = [o[0], ...s.przez.map(p => ({ x: p[0], z: p[1], s: naj(o, p[0], p[1]).s })).sort((a, b) => a.s - b.s), o.at(-1)], okolo = o.filter((_, i) => i % 40 === 0);
      await A.wczytaj([...G, ...okolo], 220); const D = await A.drzewa([...G, ...okolo], 170); if (id !== nr || S() !== s) return;
      const dotyk = matchMedia("(pointer:coarse)").matches, siatka = siatkaDo(G, { h: A.h, woda: K.wodaF(), wolno: A.wolno, drzewa: D, okolo, ile: dotyk ? 30000 : 60000 });
      const ilu = dotyk ? 2 : Math.min(KTORE.length, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 1)); while (roboty.length < ilu) roboty.push(new Worker(new URL("./szukacz.js", import.meta.url), { type: "module" }));
      const awaria = () => { if (S() === s && id === nr) { stop(); A.kom("Szukanie się nie powiodło. Odśwież stronę i spróbuj jeszcze raz.", 7000); pokaz(); } };
      const odbior = async ({ data }) => {
        if (data.id !== nr || S() !== s) return; const w = s.W[data.styl] = { pkt: data.pkt, blad: data.blad };
        if (data.pkt) { w.O = A.gladka(data.pkt.map(q => [q[0], q[1]]), 2); Object.assign(w, zmierz(w.O, A.h, K.wodaF()), { nazwa: STYLE[data.styl].nazwa, wsp: wspolne(w.O, s.ob.O) }); w.wer = werdykt(w, s.ob.S, data.styl); w.wolny = STYLE[data.styl].wolny; w.od = naj(s.ob.O, w.O[0].x, w.O[0].z).s; w.start = s.odwr ? s.b - w.od : s.a + w.od; }
        if (Object.keys(s.W).length === KTORE.length) { s.licze = false; const D = KTORE.filter(k => s.W[k].O), ocena = k => ({ tak: 0, zalezy: 1, remis: 2, nie: 3 })[s.W[k].wer.typ] * 10 + KTORE.indexOf(k); if (!D.length) { A.kom(s.W[KTORE.at(-1)].blad, 7000); return pokaz(); } if (s.wyb == null) wybierz(D.sort((a, b) => ocena(a) - ocena(b))[0]); else pokaz(); for (const k of D) { const n = await K.drzew(s.W[k].O); if (S() !== s || id !== nr) return; s.W[k].drz = n; } K.drzew(s.ob.O).then(n => { if (S() === s && id === nr) { s.ob.drz = n; panel(); } }); }
        pokaz();
      };
      roboty.forEach((r, i) => { r.onerror = awaria; r.onmessage = odbior; r.postMessage({ id, s: siatka, style: KTORE.filter((_, k) => k % ilu === i) }); });
    } catch (e) { if (S() === s && id === nr) { s.licze = false; A.kom(e.message, 7000); pokaz(); } }
  }

  function panel() {
    const s = S(), k = $("karta"); if (s?.typ !== "lepszy") return; k.hidden = false; const mam = KTORE.filter(q => s.W[q]?.O); k.classList.toggle("srednia", mam.length > 0);
    if (!s.zr) { k.innerHTML = `<button class="zam" aria-label="Zamknij">Zamknij</button><h2>Popraw trasę</h2><p>Kliknij na mapie trasę w miejscu, które chcesz zmienić. Może być nasza, nieoficjalna albo wczytana z GPX.</p>`; return; }
    if (!s.ob) { k.innerHTML = `<button class="zam" aria-label="Zamknij">Zamknij</button><h2></h2><p>Wczytuję teren…</p>`; k.querySelector("h2").textContent = s.nazwa; return; }
    const sp = s.ob.pr.P[0].y - s.ob.pr.P.at(-1).y, w = s.wyb && s.W[s.wyb], gora = sp < -3;
    let h = `<button class="zam" aria-label="Zamknij">Zamknij</button><h2></h2><p>Odcinek od ${Math.round(s.a)} do ${Math.round(s.b)} m. Z końca na koniec jest ${Math.abs(sp) < 1 ? "równo" : `${Math.round(Math.abs(sp))} m ${sp > 0 ? "w dół" : "w górę"}`}.${gora ? " Jeśli jeździ się w drugą stronę, odwróć kierunek." : ""}</p>`;
    if (!mam.length) h += `<p class="uw">Końce A i B przesuniesz po trasie palcem albo myszą. Kliknij w terenie, jeśli nowa linia ma iść przez konkretne miejsce.</p>`;
    h += `<div class="rz dw"><button class="${mam.length ? "" : "gl"}" data-l="szukaj" ${s.licze ? "disabled" : ""}>${s.licze ? `Szukam, ${Object.keys(s.W).length} z ${KTORE.length}` : mam.length ? "Szukaj jeszcze raz" : "Szukaj lepszej linii"}</button><button data-l="odwroc">Odwróć kierunek</button>${s.zazn > 1 ? `<button data-l="usun">Usuń punkt</button>` : ""}</div>`;
    if (w) h += `<h3>${STYLE[s.wyb].nazwa}: ${WYROK[w.wer.typ].toLowerCase()}</h3><p>${STYLE[s.wyb].opis[0].toUpperCase()}${STYLE[s.wyb].opis.slice(1)}. ${w.wolny ? `Zaczyna się na ${Math.round(w.start / 10) * 10}. metrze trasy. ` : ""}${[...w.wer.plusy, ...w.wer.minusy, ...w.wer.uwagi].join(" ") || "Nie widać różnicy większej niż błąd śladu."}</p>`;
    h += K.tabela([{ n: "teraz", ...s.ob }, ...mam.map(q => ({ n: STYLE[q].krotko, id: q, wyb: q === s.wyb, ...s.W[q] }))]);
    if (w) h += `<div class="rz dw"><button class="gl" data-l="popraw">Popraw ręcznie</button><button data-l="jedz">Przejedź rowerem</button></div>`;
    h += FIZYKA;
    k.innerHTML = h; k.querySelector("h2").textContent = s.nazwa;
  }

  const DZ = {
    szukaj, odwroc() { const s = S(); s.odwr = !s.odwr; obecny(); pokaz(); liczDrzewa(); }, usun() { const s = S(); s.przez.splice(s.zazn - 2, 1); s.zazn = null; obecny(); pokaz(); liczDrzewa(); },
    popraw() { const s = S(), w = s.W[s.wyb]; K.nowy(w.pkt.map(q => [q[0], q[1], q[2] ? 1 : 0]), `${s.nazwa}, ${w.nazwa.toLowerCase()}`, s.nazwa, { a: Math.round(s.a), b: Math.round(s.b), odwr: s.odwr ? 1 : 0, przes: Math.round(s.przes), kon: [w.O[0], w.O.at(-1)].flatMap(q => [Math.round(A.SE() + q.x), Math.round(A.SN() - q.z)]) }, s.wyb); }, jedz() { const s = S(); A.jedz(s.O, `${s.nazwa}, ${s.W[s.wyb].nazwa.toLowerCase()}`, { O: s.ob.O, nazwa: s.nazwa }); },
  };
  return {
    start, panel, wybierz, stop, klik: b => { if (b.dataset.l) DZ[b.dataset.l]?.(); else if (b.dataset.w) wybierz(b.dataset.w); },
    usun: () => { if (S().zazn > 1) DZ.usun(); },
    // klik na mapie: wybór trasy, wybór innej propozycji albo punkt, przez który ma iść
    async mapa(x, z) {
      const s = S(), pr = Math.max(8, A.prog() * 1.6); if (!s.zr) { let m = { d: 1e9 }; for (const q of K.zrodla()) { const n = naj(q.O, x, z); if (n.d < m.d) m = { ...n, q }; } if (m.d > pr * 1.5) return A.kom("Tu nie ma żadnej trasy. Kliknij bliżej linii.", 5000); return start(m.q, m.s); }
      if (!s.ob) return;
      for (const k of KTORE) if (k !== s.wyb && s.W[k]?.O && naj(s.W[k].O, x, z).d < pr) return wybierz(k);
      if (s.przez.length >= 6) return A.kom("Wystarczy sześć punktów. Dłuższą linię lepiej dopracować ręcznie.", 6000); await K.dane([{ x, z }]); if (S() !== s) return; s.przez.push([x, z]); s.zazn = s.przez.length + 1; obecny(); pokaz(); A.kom("Nowa linia przejdzie przez ten punkt. Naciśnij „Szukaj lepszej linii”.", 5000);
    },
    // uchwyty: A i B jeżdżą po trasie, pozostałe swobodnie
    pkty() { const s = S(); return s.zr && s.ob ? [[s.ob.O[0].x, s.ob.O[0].z, 1, "A"], [s.ob.O.at(-1).x, s.ob.O.at(-1).z, 1, "B"], ...s.przez.map(p => [p[0], p[1], 1])] : []; },
    przesun(i, x, z) { const s = S(); if (i > 1) { s.przez[i - 2] = [x, z]; if (s.wyb) obecny(true); return; } const n = naj(s.zr.O, x, z).s, od = (i === 0) !== s.odwr; if (od) s.a = Math.max(0, s.b - MAKS, Math.min(n, s.b - MIN)); else s.b = Math.min(s.zr.O.at(-1).s, s.a + MAKS, Math.max(n, s.a + MIN)); obecny(true); },
    async puszczony() { const s = S(); await K.dane([...s.ob.O.filter((_, i) => i % 40 === 0), ...s.przez.map(p => ({ x: p[0], z: p[1] }))]); if (S() === s) { obecny(); pokaz(); liczDrzewa(); } },
    inne() { const s = S(); return s?.typ === "lepszy" ? KTORE.filter(k => k !== s.wyb && s.W[k]?.O).map(k => ({ nazwa: STYLE[k].nazwa, O: s.W[k].O })) : []; },
  };
}
