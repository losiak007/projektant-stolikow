# Projektant linii 3D (`public/tor/`), wersja 9

**Stan 24.12.2026: wersja robocza, nie dawać arkusza koparce.** Najpierw „Znane błędy” na dole.

Cała linia zamiast jednej hopki: proste, stoliki, garby i bandy na równym terenie albo na LIDAR-ze
z Geoportalu. Stary projektant (`public/index.html`) zostaje bez zmian.

## Pliki
| Plik | Co robi |
|---|---|
| `skocznia.js` | Fizyka pojedynczej hopki, skopiowana 1:1 z `public/index.html` v8.4 |
| `linia.js` | Składanie linii, przejazd trzech riderów, werdykty, przekroje, kubatura |
| `teren.js` | WGS84 → PUWG 1992, wysokości i zdjęcie z GUGiK, szukanie miejsca |
| `rysunki.js` | Rysunki SVG 1:1, rozwinięty tor, paliki, arkusz do druku |
| `scena.js` | three.js |
| `app.js` | Stan, panel, link, cofanie |
| `vendor/` | three.js 0.188 (MIT) i Barlow Semi Condensed (OFL), bez CDN |

Test: `node tools/test-tor.mjs`. Importuje te same pliki, których używa strona.

## Decyzje
1. **Łańcuch elementów**, nie rysowanie krzywych. Każdy zaczyna się tam, gdzie kończy się poprzedni.
2. **Wymiary budowlańca:** długość po prostej, wysokość lipy, ugięcie. Najazd to łuk styczny do ziemi
   i prosta rampa; te trzy miary wyznaczają go jednoznacznie. Kąt i promień są wynikiem.
3. **Zbudowane wymiary nie zmieniają się same.** Gdy zmieni się prędkość, zmienia się werdykt.
4. **Stolik wymiarujemy pod szybkiego ridera + 5%.** Zeskok idzie po paraboli jednego ridera, więc
   szybszy przelatuje nad nim. Preset 24 km/h / 30°: lądowanie jak upadek z 0,02 m przy 24 km/h,
   1,06 m przy +5% i 1,47 m przy +10%. To samo dotyczy starego projektanta.
5. **Werdykt liczy się dla najgorszego z trzech riderów.** Nigdzie nie piszemy „bezpieczne”.
6. **Bez gapów w linii.** Przy riderach o różnej prędkości nie da się spełnić obu warunków naraz.

## Fizyka przejazdu
`d(v²)/ds = −2g·sinθ − 2·Crr·n − (ρ·CdA/m)·v² − strata na bandzie`, lot bez oporu,
lądowanie: `v² −= 2g·EFH`. Banda: pochylenie `atan(v²/gR)` (zgodne z tabelą Lee Likes Bikes do 0,6°).
Garby: podniesiony cosinus, proporcja ok. 10 : 1 (USA Cycling za książką McCormacka).

**Założenia bez źródła (nie przedstawiać jako zmierzone):** opór toczenia na ubitej ziemi
(0,025 / 0,015 / 0,008), tarcie boczne opony (0,35, na śliskim 0,2), pompowanie, przekrój bandy, skarpa
1 : 1,25, zapas na zagęszczenie 25%, starty riderów ±25%, progi werdyktów inne niż 1,5 m i 1,5 g (Trailism).

## Teren
Wysokości z siatki 2 m, zapis co 0,1 m, dwukrotnie wygładzone. Wystarcza do położenia linii,
nie wystarcza do tyczenia: palik 0 oraz początki i końce elementów trzeba zniwelować na miejscu.

## Do decyzji Tomka
- **Zeskok łagodniejszy (ok. 16°) i dłuższy o ok. 2 m.** Według rachunku krytyka przy 24 km/h / 30° i +10%
  prędkości daje lądowanie jak z 0,39 m zamiast 1,47 m. Zmienia geometrię zeskoku, więc nie jest zrobiony.
- Warstwa z istniejącymi singlami stowarzyszenia (GPX/KML).

## Znane błędy (przegląd krytyka 24.12.2026, od najgroźniejszego)
1. **Arkusz nie drukuje ostrzeżeń.** Ekran mówi „Do poprawy”, a wydruk milczy.
2. Rider, który staje w środku elementu, nie dostaje ostrzeżenia.
3. „Wysokość nad gruntem” przy palikach liczy się od gruntu wygładzonego albo od płyty, nie od prawdziwego.
   Kolumna „względem palika 0” jest dobra.
4. Kąt lipy jest podany względem gruntu. Na spadku 10% poziomica pokaże 14,6°, a arkusz mówi 20°.
5. Paliki bandy nie mają wysokości ściany, a werdykt nie widzi, że ściana na wejściu dopiero rośnie.
   Ściana ma w rzeczywistości maks. 1,42 m, a pole przyjmuje 1,5 m.
6. Link i odświeżenie strony przycinają bardzo duże hopki do limitów pól. Link może też nieść niemożliwe wymiary.
7. Brak ostrzeżenia, gdy linia wychodzi poza wczytany teren. Braki w danych wysokości wypełnia średnia.
8. Otwarcie cudzego linku nadpisuje własny zapisany projekt, a zmiany w linku giną po odświeżeniu.
9. Zmierzona prędkość nie działa, jeśli model wcześniej uznał, że rider stanął; przy niektórych długościach
   prostej panel jej nie widzi.
10. Wpisanie małego kąta bandy (np. 5) odwraca jej kierunek.
11. „Dobierz” potrafi dać hopkę, do której werdykt ma uwagi (zwykle wolny rider nie podjeżdża na lipę).
12. Drobne: uszkodzony link może dać pustą stronę, eksport palików CSV nie ma przycisku, paliki bywają co 2–4 cm.
