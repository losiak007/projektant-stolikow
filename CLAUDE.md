# Projektant stolików — kontekst dla Claude Code

Ten plik ładuje się automatycznie, gdy otworzysz Claude Code w tym repo.
Pełna historia decyzji: [`docs/design-notes.md`](docs/design-notes.md).

## Najpierw przeczytaj (katalog przenoszony na inny komputer od 28.12.2026)
1. `prywatne/STAN.md`: na czym skończyliśmy, co dalej, gdzie co leży. Nie ma go na GitHubie.
2. [`docs/nowy-komputer.md`](docs/nowy-komputer.md): jak uruchomić po skopiowaniu.
3. [`docs/tor-3d.md`](docs/tor-3d.md) i [`docs/lidar.md`](docs/lidar.md): przed zmianami w projektancie 3D i w Lesie 3D.

Przy pierwszym starcie na nowym komputerze puść `node tools/nowy-komputer.mjs`: sprawdza, czy wszystko się
skopiowało, i przywraca notatki pamięci. Potem powiedz Tomkowi krótko, co jest, a czego brakuje.
Katalog zostaje też na starym komputerze: przed pracą `git pull`, po pracy commit i push, żeby kopie się nie rozjechały.

## O projekcie
Tomek (stowarzyszenie "Leśne Ścieżki") buduje stoliki (tabletopy), gapy i trasy rowerowe.
Cel narzędzia: projektować łagodne, "family friendly" skocznie MTB i dawać wymiary koparce.
Rozmowa po polsku, luźnym tonem. Jeden plik: **`public/index.html`** (vanilla JS + SVG, bez builda).

## Jak uruchomić
- Podgląd lokalny: `npx http-server public -p 8653`
- Walidacja modelu: `node tools/selfeval.js` (kotwice do Lee, mtbr, Cutlaps, tabeli Trailism)
- Deploy: `zsh tools/wgraj.sh` (Cloudflare Pages, projekt `stoliki`), zawsze po commicie. NIE samo `wrangler pages deploy`: dane mapy spoza Gita zniknęłyby ze strony
- Na nowej maszynie: `node tools/nowy-komputer.mjs` i [`docs/nowy-komputer.md`](docs/nowy-komputer.md). Stan prac i co dalej: `prywatne/STAN.md` (nie ma go na GitHubie)
- Po zmianie danych poza Gitem albo notatek pamięci: `node tools/nowy-komputer.mjs --spis`
- Live: **https://stoliki.pages.dev** — to JEDYNY adres (decyzja: bez własnej domeny)

## Projektant linii 3D (v9)
Nowe narzędzie w `public/tor/` (three.js, moduły ES, bez builda). Przed zmianami przeczytaj
[`docs/tor-3d.md`](docs/tor-3d.md) i puść `node tools/test-tor.mjs`. `skocznia.js` to kopia 1:1 fizyki
z `public/index.html`, nie zmieniać jej osobno.

## Dane stowarzyszenia (single, Bike Park Warszewo, plan prac)
Są w prywatnym repo `losiak007/lesne-sciezki`, na dysku `~/Projects/LesneSciezki`
(nie ma: `git clone https://github.com/losiak007/lesne-sciezki.git ~/Projects/LesneSciezki`; jest: `git pull`).
Zacznij od **`dla-projektanta/PRZEWODNIK.md`** i trzymaj się go. Z tamtego repo tylko czytamy, nic w nim nie zmieniamy.
To repo jest **publiczne**: przenosimy tu wyłącznie to, na co przewodnik pozwala.

## Zasady, których trzymamy się przy zmianach
1. **Źródła: TYLKO rowerowe** — Trailism (spec główny), Lee Likes Bikes, IMBA, mtbr, Cutlaps,
   mtbtrailbuilding, kalkulator Desmos Trailism. **NIE używać narciarskich PDF-ów** (Levy/Hubbard/
   McNeil) do geometrii — ich wzory zakładają stałą prędkość na przejściu (najazd zjeżdża w dół);
   dla roweru wjeżdżającego z płaskiego to zawyżało najazd ~2×.
2. **Najazd** = przejście o stałym przeciążeniu `κ = a·g/v²` z `v² = v_apr² − 2gy` (promień maleje,
   gdy rower zwalnia pod górę → progresywna lipa). Potem prosta rampa 0,25 s × prędkość na lipie.
3. **Fizyka lotu** = rzut ukośny bez oporu (opór ~1–2 % przy prędkościach MTB — potwierdzone).
   Zgodna z empirią Lee co do 0,1 ft i z tabelą Trailism co do 0,01 ft. NIE ruszać.
4. **Rysunek profilu** = łańcuch segmentów o ciągłych stycznych (G1), helpery `arcPts`/`fillet`/
   `fitFilletR`. NIE wracać do ręcznego sklejania beziera (dawało schodki ±3–13 cm na knucklu).
   Samotest ciągłości: `window.__dbg.world.pts` w konsoli — skoki kąta < 4°.
5. **Design wizualny** (kolory/typografia) — świadomie odłożony na osobną iterację, po ustabilizowaniu
   funkcji. Tomek to potwierdził kilka razy.
6. Przy większych zmianach: tryb planowania + agent-naukowiec do przeglądu; potem weryfikacja
   zrzutami w preview i `node tools/selfeval.js`. Tomek nie znosi "skakania z kwiatka na kwiatek".

## Backlog "zaawansowany" (za zgodą Tomka — zmienia fizykę/UI)
lądowanie constant-EFH (BASE-Bf) · boost/squash już zrobione · prędkość między hopkami w linii ·
więcej wariantów (step-up/down, hip/berm).
