// Menu na telefonie i tablecie: mapa na cały ekran, panele otwiera pasek przycisków, a chowa dotknięcie mapy.
const $ = id => document.getElementById(id), B = document.body;
export const MOB = matchMedia("(max-width:1100px),(pointer:coarse)");
export function menu({ profil }) {
  let co = null, bylo = null; const pasek = $("pasek"), karta = $("karta");
  const pokaz = n => {
    co = n; n ? B.dataset.menu = n : delete B.dataset.menu; if (n && n !== "karta") { $("lewy").scrollTop = 0; $("lewy").hidden = false; }
    for (const b of pasek.children) b.setAttribute("aria-pressed", b.dataset.m === "profil" ? B.classList.contains("zprof") : b.dataset.m === n);
  };
  pasek.onclick = ev => { const m = ev.target.closest("button")?.dataset.m; if (!m) return; if (m === "profil") { B.classList.toggle("zprof"); pokaz(co); profil(); } else pokaz(co === m ? null : m); };
  // nowa treść karty sama się pokazuje, zamknięta karta znika z paska
  new MutationObserver(L => { const b = pasek.querySelector("[data-m=karta]"), nowa = L.some(m => m.type === "childList" || m.attributeName === "hidden"); b.hidden = karta.hidden; const rys = B.classList.contains("szkicuje"); b.textContent = rys ? "Edycja" : "Opis"; if (rys && innerWidth <= 760 && L.some(m => m.type === "childList") && $("haki").childElementCount < 2) return pokaz(null);     // przy rysowaniu najpierw potrzebna jest mapa
    if (karta.hidden) { if (co === "karta") pokaz(null); } else if (nowa && L.some(m => m.type === "attributes") || co && co !== "karta" && co !== "warstwy") pokaz("karta"); }).observe(karta, { attributes: true, attributeFilter: ["hidden"], childList: true });
  $("sc").addEventListener("pointerdown", () => { bylo = MOB.matches ? co : null; if (bylo) pokaz(null); }, true);
  addEventListener("keydown", ev => { if (ev.key === "Escape" && MOB.matches && co) pokaz(null); });
  if (innerWidth > 760 && innerHeight > 500) B.classList.add("zprof"); pokaz(null);
  return { zamknij: () => pokaz(null), get bylo() { return bylo; } };                // bylo: panel schowany ostatnim dotknięciem mapy
}
