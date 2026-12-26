# Projektant linii 3D (`public/tor/`), wersja 9

**Stan 24.12.2026:** usterki z przeglądu poprawione, każda ma test. Model nie był jeszcze porównany
z prawdziwą, zmierzoną hopką, więc pierwszy arkusz sprawdźcie taśmą i licznikiem, zanim wjedzie koparka.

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

- `rider.js`: ludzik. `nagraj(linia, przejazd)` zamienia wynik `przejazd` w próbki w czasie, `Ludzik` ustawia rower i ciało.
- `otoczenie.js`: niebo, trawa, drzewa. Drzewa są zmyślone, więc na terenie z LIDAR-u domyślnie wyłączone.
- `miejsca.js` + `dane/`: nazwa stowarzyszenia, jego miejsca i single. **Inne stowarzyszenie podmienia tylko to.**
  `dane/` buduje `tools/dane-stowarzyszenia.py` z prywatnego repo (tylko czyta, bierze to, na co pozwala przewodnik, wycina robocze dopiski z nazw).

## Ludzik i kamery
- Jedzie dokładnie po policzonym torze: ta sama prędkość, lot i lądowanie. Animacja dokłada tylko pozę (przeciążenie ugina nogi,
  w locie podciąga rower). Pochył w zakręcie = atan(v²/gR). Oba koła biorą wysokość z tej samej ścieżki, więc przód opada w locie sam.
- „Mój rider”: własna prędkość na starcie i waga. **Nie wpływa na werdykty** i pomija zmierzone prędkości z elementów.
- Przeciążenie na liczniku to krzywizna toru na bazie 0,5 m, wygładzona o 0,06 s. To szacunek, nie pomiar.

## Step-up i step-down
Ten sam element co stolik, jedno pole więcej: `rk` = o ile koniec blatu leży wyżej (+) albo niżej (−) niż lipa. Brak pola = zwykły
stolik, wymiary jak dotąd (test pilnuje). Zeskok dalej idzie po torze tego, kto dolatuje do końca blatu [F]. Granice [Z]: w górę
najwyżej 0,3 × blat × tg kąta wybicia (ląduje się już po szczycie lotu), w dół koniec blatu zostaje 25 cm nad gruntem.
Nie ma dropów, gapów, hipów i wallride'ów: model jedzie punktem, a przy progu bez wybicia ważne jest osobne spadanie przedniego koła.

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

**Progi z wytycznych** (`PROGI` w `linia.js`, źródła w `literatura.md`; Tomek zatwierdził 24.12.2026): promień bandy co najmniej 4 m
w osi (pumptrack 2,5 m), 10 m prostej za bandą (nie dotyczy pumptracka), 7 m od końca zeskoku do następnej lipy, „czuć lądowanie”
od 0,3 m zamiast 0,6 m. Wszystkie dają żółtą uwagę. Lądowanie
0,3–0,6 m jest tylko informacją: „Dobierz” go nie omija, bo wtedy od 24 km/h „stroma” wychodziła bardziej płaska niż „łagodna”.

## Teren
Wysokości z siatki 2 m, zapis co 0,1 m, dwukrotnie wygładzone. Wystarcza do położenia linii,
nie wystarcza do tyczenia: palik 0 oraz początki i końce elementów trzeba zniwelować na miejscu.

## Do decyzji Tomka
- **Zeskok łagodniejszy (ok. 16°) i dłuższy o ok. 2 m.** Według rachunku krytyka przy 24 km/h / 30° i +10%
  prędkości daje lądowanie jak z 0,39 m zamiast 1,47 m. Zmienia geometrię zeskoku, więc nie jest zrobiony.
- **Propozycje z literatury** (`docs/literatura.md`, rozdz. 3): większy opór toczenia, limity pochylenia band i wysokości stolika.
  Opór toczenia zmieni wyniki istniejących projektów, więc najpierw pomiar.

## Przegląd krytyka z 24.12.2026 (poprawione, testy na końcu `tools/test-tor.mjs`)
1. Arkusz drukuje wszystkie ostrzeżenia, a przy błędach nagłówek „NIE BUDOWAĆ W TEJ POSTACI”.
2. Werdykt mówi, gdzie rider staje w środku elementu.
3. „Nad terenem” przy palikach liczy się od prawdziwego terenu, minus to wykop.
4. Arkusz podaje kąt lipy na poziomicy, długość taśmy i prześwit już z uwzględnieniem spadku (`kontrola`).
5. Ściana bandy rośnie na 2,5 m przed łukiem (na prostej albo garbach) i ma wysokości przy palikach.
   Bez dojazdu werdykt ostrzega. Najwyższa ściana to 1,40 m.
6. Jedne granice wymiarów dla pól, „Dobierz” i linków (`LIMITY`, `przytnij`).
7. Wyjście linii poza wczytany teren to „Do poprawy”. Małe luki w wysokościach łatane z sąsiadów, duże odrzucane.
8. Cudzy link nie rusza zapisanego projektu, dopóki ktoś nic nie zmieni; stary trafia do „Wcześniejszych projektów”.
9. Zmierzona prędkość wygrywa z modelem zawsze, także po miejscu, gdzie model kazał stanąć.
10. Mały kąt bandy nie odwraca kierunku.
11. „Dobierz” pyta werdykt i kładzie lipę, aż uwagi znikną; gdy się nie da, mówi dlaczego (`dobierzWLinii`).
12. Uszkodzony link nie daje pustej strony, jest eksport palików CSV, paliki stoją co najmniej 15 cm od siebie.

Świadomie zostaje: pompowanie to szacunek i wpływa na prędkości, dlatego arkusz o nim uprzedza.

## Las 3D
Mapa lasu z LIDAR-u i przejście do projektanta (`#tu=E,N`): [`lidar.md`](lidar.md).

- `mapa.js` scena, warstwy, jazda; `las.js` dane i obliczenia terenu; `robot.js` obrazy rzeźby w tle; `liscie.js` rośliny rysowane z kodu; `rider.js` ludzik.
- `przebieg.js` ocena trasy (spadki, spływ wody, kolory); `szkic.js` panele „Sprawdź singiel", „Nowy przebieg", „Porównaj trasy" i wczytywanie GPX.
- `rozped.js` fizyka przejazdu i szukanie linii: energia w metrach (e = v²/2g), opór toczenia 0,022, powietrze 0,0029 v², poniżej 11,5 km/h trzeba kręcić. Cztery style (`STYLE`): Enduro, Najwięcej w dół (sam szuka końca, wystarczy jeden punkt), XC flow, Równy trawers. Stromizna jest zaletą, nie wadą (Tomek, 26.12.2026). Szukanie idzie w tle przez `szukacz.js`.
- `lepszy.js` „Popraw trasę": odcinek istniejącej trasy kontra cztery nowe linie. Obecną trasę mierzymy trzy razy (±3 m w bok), a zysk liczy się dopiero poza tym zakresem, bo drżenie GPS udaje stromizny.
- Narysowany przebieg sam porównuje się z trasą, która ma początek i koniec w tych samych miejscach (suma odległości końców do 60 m).
- Jazda: spadek pod rowerem i zapowiedź następnego miejsca (`spadekNa`, `zapowiedzi`), linia na ziemi w kolorach profilu, „Przesiądź się na obecną" w tym samym miejscu trasy.
- `tools/szpice.py` usuwa fałszywe słupy z terenu (punkt z korony drzewa zapisany w skanie jako grunt). 27.12.2026 usunięte trzy, wysokie na 18–23 m: na Kumaku, na Wieleckim 2 i koło 206990, 637423. Puścić po każdym dołożeniu kafli.
- Ślad dłuższy niż 6 km po lesie to cała jazda: trafia na wspólną warstwę „Moje jazdy" (im więcej jazd, tym ciemniejsza linia, `narysujJazdy`), nie na listę.
- Wczytane ślady i szkice siedzą tylko w `localStorage` przeglądarki. Pliki do użytku własnego leżą w `prywatne/` (poza gitem).
- „Inne trasy": 30 nieoficjalnych tras, publiczne decyzją Tomka z 25.12.2026. `tools/inne-trasy.py` robi z nich `dane/las/inne-trasy.json`: nazwa, długość i linia (ślad na skanie, dalej uśrednione przejazdy albo OpenStreetMap). Pojedynczych jazd, dat i czasów tam nie ma i nie dodajemy ich.
- Link do szkicu: `#szkic=…` (cała trasa jest w linku, nic nie idzie na serwer).
- Drzewa ze średniej odległości są celowo kanciaste, a las rozsuwa się przy trasach. Tomek to zatwierdził 25.12.2026.


### Telefon i tablet
- `menu.js`: do 1100 px szerokości albo na ekranie dotykowym mapa zajmuje cały ekran, a „Trasy", „Warstwy", „Narzędzia", „Profil" i „Opis" otwiera pasek przycisków (na telefonie na dole, na tablecie w nagłówku). Dotknięcie mapy chowa panel i nic więcej nie robi. Układ jest w jednym bloku na końcu `las.css`.
- Zawartość panelu dzieli atrybut `data-g` w `las.html`; na szerokim ekranie widać wszystko naraz jak dotąd.
- Projektant na telefonie: menu pod przyciskiem, przyciski elementów w jednym przewijanym rzędzie, a scena stoi na górze, gdy zmienia się wymiary.
- Szczyty (`GORY` w `mapa.js`): nazwy z OpenStreetMap, położenie i wysokość z najwyższego punktu skanu.

### Jazda po lesie: ziemia, ścieżka, zieleń, kolarz
- Ścieżka nie jest osobnym pasem. `Pole` w `liscie.js` trzyma odległość od osi trasy (oczko 25 cm, 160 × 160 m wokół roweru), a shader ziemi rysuje z niej ubitą ziemię, naniesione liście i brzeg. Kształt terenu zostaje dokładnie taki jak na skanie. Pole obejmuje też trasy nieoficjalne.
- Przebieg ścieżki jest prawdziwy, a jej szerokość i wygląd (kamyki, liście) są umowne. Paprocie i trawa też są dekoracją; drzewa stoją tam, gdzie widzi je LiDAR, a gatunek idzie z BDL.
- Tekstury kory, liści i ściółki liczy przeglądarka przy starcie, w repo nie ma plików graficznych.
- `podKoronami` dokłada plamy słońca (`uPl.ile`: 1 w drzewostanie, 0,25 poza nim, 0 na mapie). W jeździe działa mapowanie tonów ACES, na mapie nie.
- Drzewa mają dwa poziomy szczegółów (`userData.lod`), a grunt 25 cm wokół roweru. Gdy klatka trwa dłużej niż ok. 36 ms, jazda sama obniża rozdzielczość.
- Telefon dostaje na mapie te same kafle 25 cm i cieniowanie co komputer, tylko w mniejszym promieniu.
- `Ludzik.poza(N, t, dod)`: trzeci argument (korba, pedałowanie, skręt) podaje tylko jazda. Projektant go nie używa, więc poza na stolikach się nie zmieniła.

### Sterowanie widokiem i płynność (`dotyk.js`)
- Panel z boku: północ, 2D/3D, suwak „Pochyl”, przybliżanie. Działa też na komputerze i z klawiatury.
- Jeden palec i mysz obsługuje OrbitControls. Dwa palce liczy `dotyk.js`: oba w górę lub w dół to samo pochylenie, szczypanie to skala, obrót i przesuw wokół punktu między palcami. Tryb wybiera się po pierwszych kilku pikselach i nie zmienia do puszczenia palców.
- Przed każdym gestem środek obrotu trafia na ziemię w środku ekranu (`kotwica`). Bez tego pochylanie uciekało, bo środek wisiał nad terenem albo pod nim.
- Telefon i tablet: w ruchu niższa rozdzielczość dobierana do szybkości urządzenia, w spoczynku pełna i co czwarta klatka; kafle doczytują się po zatrzymaniu, a w długim ruchu co 0,9 s (`rysowac`, `klatka`).
- Ulice i ścieżki bliżej niż 1100 m mają osobny ostry rysunek wokół środka widoku (`ostreLinie`), dalej zostaje jedna tekstura całego obszaru.
