# Las 3D: skąd dane i jak dokładne

Strona `public/tor/las.html` (kod: `mapa.js`, dostęp do danych: `las.js`). Są dwa osobne tereny z przełącznikiem w panelu „Trasy”:
Puszcza Wkrzańska (ok. 115 km²: Pilchowo, Police, Skolwin, Warszewo, Las Arkoński) i Puszcza Bukowa (ok. 111 km², `las.html?t=bukowa`, patrz niżej).

## Trzy poziomy terenu
| Poziom | Siatka | Skąd | Gdzie |
|---|---|---|---|
| dokładny | 0,25 m (siatka 0,25 m do 80 m od środka widoku, dalej 0,5 m; cieniowanie 0,25 m) | chmura punktów LIDAR 2022 (GUGiK), `tools/lidar.py`, potem `tools/rzezba25.py` | cały obszar północny (26 767 kafli po 64 m, z tego 5931 w Gicie, reszta w `pak/`); dziury są tylko na Odrze, Głębokim, stawach i dwóch dużych halach |
| średni | 1 m (siatka 2 m, cieniowanie 1 m) | NMT 1 m z nalotu 2022, luki z 2019 | cały obszar, 481 kafli po 512 m |
| ogólny | 10 m | jak wyżej | cały obszar, `przeglad.bin` |

## Zmierzona dokładność
- Kafle 0,25 m, sprawdzian na co dziesiątym punkcie odłożonym przed liczeniem: błąd średniokwadratowy 2,5 cm, 95% punktów do 5,0 cm (1452 kafle, 1,30 mln punktów). Dołożone 374 kafle wokół Gubałówki: 2,5 cm i 5,1 cm (1,66 mln punktów). Po dołożeniu 2999 kafli (Las Arkoński, Skolwin, Stołczyn, Przęsocin) a potem 1106 kafli na Warszewie całość: 2,5 cm i 5,0 cm (5931 kafli, 5,78 mln punktów). Pod budynkami laser nie widzi gruntu, więc zostają tam gwiaździste wgłębienia; zakrywa je warstwa „Budynki”. Sześć kafli pominięto, bo laser dał tam za mało punktów gruntu; zostaje teren co 1 m.
- Reszta obszaru północnego (20 836 kafli policzonych w nocy 25/26.12.2026), 17,6 mln odłożonych punktów: średnio 2,5 cm, najgorsza partia 3,3 cm.
- Siatka 0,5 m rysowana wcześniej przy kamerze gubiła względem danych do 5 cm (99% oczek), na krawędziach miejscami ponad 40 cm. Dlatego z bliska jest teraz pełne 0,25 m.
- Te same punkty, stara i nowa metoda (48 833 punkty z arkusza koło Garbatej i Celestynki): wszędzie 2,8 → 2,2 cm, na ostrych formach (10% najostrzejszych) 4,4 → 2,9 cm.
- Sprawdzone i odrzucone: dołożenie nalotu 2019 do 2022 pogarsza wynik (2,1 → 2,7 cm), drugi przebieg z odrzucaniem punktów odstających nic nie zmienia, gęstsza siatka niż 0,25 m też nie.
- NMT 1 m względem dawnych kafli 0,5 m: 2022 5,5 cm, 2019 6,4 cm.
- To zgodność z samą chmurą punktów. Błąd całego nalotu względem terenu trzeba sprawdzić w lesie łatą.
- Nalot z września 2024 ma liście i w Bike Parku tylko 2–3 punkty gruntu na m², dlatego grunt bierzemy z marca 2022. Co usypano później, tego nie widać.
- Pień może stać 1–2 m od czubka korony. Na mapie drzewo wypadające na ścieżce jest odsunięte na jej skraj; projektant dostaje pozycje nieprzesunięte.
- Single: patrz niżej. Trasy Bike Parku: patrz niżej.

## Bike Park Warszewo
- `tools/bikepark.py osie`: tablica Bike Parku ma błąd do kilkunastu metrów, a rynienki tras widać na rzeźbie z lasera. Punkty pośrednie wskazano ręcznie, linię między nimi program prowadzi dnem rynienki. Tak ułożone są trasy 1, 3–6, 9–12, 14 i 15. Pozostałe (2, 7, 8, 13, 16–19 i druga odnoga 12) nie mają czytelnego śladu i zostają z tablicy, na mapie z dopiskiem „z tablicy”. Które ślady to które trasy, trzeba potwierdzić w terenie.
- `tools/bikepark.py bandy`: filtr gruntu GUGiK wyciął czubki band i progi hopek, bo wyglądały jak przedmioty na ziemi. Wróciło 18 miejsc (486 punktów), 16–61 cm nad dziurawą powierzchnią. Laser nie odróżni ziemi od drewna, więc część może być drewniana. Jeden klocek obok trasy pominięty, bo nie wiadomo, co to.
- Kolejność: `dane-stowarzyszenia.py`, `lidar.py`, `rzezba25.py`, na końcu `bikepark.py osie` i `bikepark.py bandy`.

## Single w śladach z lasera
- `tools/slady.py wstaw tools/single-w-sladach.json`: gdzie na rzeźbie widać rynienkę ścieżki, linia leży na jej dnie. Reszta to dalej linia z mapy stowarzyszenia, z błędem do kilku metrów. Śladem idzie: Julietta 1 87%, Julietta 3 79%, L2 79%, Gwiazda 69%, Leśny Drapak 44%, Garbata 37%, Celestynka 21%, Julietta 2 13%.
- Wybór rynienki sprawdzono z przejazdami, żeby linia nie wskoczyła na drogę obok. Wąwóz przy Celestynce i odcinki przy drogach wykluczono ręcznie.
- Kumak powstał jesienią 2026, po skanie z marca 2022: linia jest z mapy, a rzeźba pokazuje teren sprzed budowy.
- `tools/progi.py`: bandy i hopki wycięte przez filtr gruntu, jak w Bike Parku, tylko na całej długości tras. Z 33 podejrzanych miejsc wróciło 7 gładkich garbów (13–19 cm). Reszta to raczej krzaki i kłody.
- Kolejność: `dane-stowarzyszenia.py`, `lidar.py`, `rzezba25.py`, `progi.py`, `slady.py wstaw`.

## Zdjęcia lotnicze
- Własne: `tools/foto.py`, ortofotomapa GUGiK z 30 marca 2021 (piksel 5 cm, bez liści; północny zachód z marca 2020, 25 cm, kolory dopasowane). Kafle `f/` 12,5 cm, `fr/` 50 cm, cały obszar `mapa-wiosna.webp` 3 m. Z bliska (kamera do 260 m, na telefonie do 200 m) strona dociąga to samo zdjęcie w pełnej ostrości 5 cm prosto z Geoportalu; gdy serwer nie odpowie, zostaje własne 12,5 cm.
- Pozostałe lata wczytuje przeglądarka prosto z Geoportalu (usługa StandardResolutionTime). Rok w usłudze znaczy „stan na 1 stycznia”: TIME=2023 daje nalot z marca 2022, 2024 z maja 2023, 2026 z czerwca 2025. Brakujące arkusze usługa uzupełnia starszymi, stąd widoczne łaty.

## Jak rysujemy, żeby było widać formy
- „Warstwice": co 25, 5 i 1 m, wysokości na liniach dopisuje `poziomice.js`.
- „Wyostrzenie form": otwartość dodatnia minus ujemna w 8 kierunkach, dwie skale (1–3 m i 5–12 m). Grzbiet jaśnieje, rynna ciemnieje niezależnie od strony światła. Liczone w tle (`robot.js`).
- „Nachylenie stoków": spadek terenu z promieniem 3 m, progi 4, 10, 30 i 50%.
- „Woda po ulewie": powierzchnia zlewni co 2 m, `tools/woda.py`. Nie wie o przepustach i wsiąkaniu.
- „Ścieżki i drogi leśne": OpenStreetMap (ODbL), `tools/sciezki.py`. W pliku publicznym są same linie, bez nazw singli.
- „Ulice i nazwy": OpenStreetMap (ODbL), `tools/ulice.py`. Linie idą do tekstury jak ścieżki, napisy wzdłuż ulic rysuje `napisy.js` na płótnie nad sceną. Są też dojazdy pożarowe z numerami, strumienie, stawy, wzgórza, polany, przystanki i parkingi przy lesie. Ścieżek i dróg z oznaczeniem mtb tu nie ma. Zapytanie do Overpass API:
  ```
  [out:json][timeout:180][bbox:53.439,14.46,53.570,14.642]; ( way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|service|road)(_link)?$"]; way[highway=track][name]; way[railway~"^(rail|tram|light_rail|narrow_gauge)$"]; way[natural=water][name];relation[natural=water][name]; way[waterway~"^(river|stream|canal)$"][name]; nwr[place=locality][name];nwr[natural~"^(peak|spring|stone|tree)$"][name]; nwr[tourism~"^(viewpoint|attraction|picnic_site)$"];nwr[amenity~"^(parking|shelter)$"]; nwr[leisure=park][name];nwr[leisure=nature_reserve][name];nwr[landuse=forest][name]; node[railway=tram_stop];node[highway=bus_stop][name]; nwr[historic][name]; ); out tags geom;
  ```

## Pozostałe źródła
Ortofotomapa i budynki (BDOT10k): GUGiK. Drzewostany: Bank Danych o Lasach, publiczne API. Ścieżki, ulice i nazwy: © autorzy OpenStreetMap.

## Przebudowa danych
`python tools/las-mapa.py katalog_arkuszy obrys.npy bdl.json katalog_bdot public/tor/dane/miejsca.json public/tor/dane/las` (ok. 3 min).
Po niej zawsze `tools/woda.py`, bo tamta nadpisuje `przeglad.json`. Sama rzeźba 1 m: `python tools/las-mapa.py --rzezba katalog_arkuszy obrys.npy public/tor/dane/las`.
Nowe miejsce z dokładnym terenem: `tools/lidar.py katalog_z_laz public/tor/dane/miejsca.json public/tor/dane/las nowe.json` (lista kafli `[[i, j], …]`), potem `tools/rzezba25.py katalog_z_laz public/tor/dane/las` (przelicza tylko nieprzeliczone).
Skrypt odmawia pracy, gdy w obrysie brakuje więcej niż 0,2% wysokości. Arkusze NMT i LAZ (ok. 5 GB) nie są w repo.

## Projektant
`./#tu=E,N` (PUWG 1992) otwiera projektanta w tym miejscu: `wycinek()` daje teren 160 × 160 m co 0,5 m i drzewa. Panel liczy drzewa bliżej niż metr od krawędzi linii.

## Kafle spoza Gita (pak/)
Reszta obszaru nie mieści się w limicie 20 tys. plików na serwerze ani rozsądnie w repo, więc `tools/paki.py` skleja kafle po 4 × 4
(256 m) w `public/tor/dane/las/pak/`: `t/` teren, `f/` zdjęcia, `index.json` z maską 16 bitów. Katalog jest w `.gitignore`.
Wgrywanie zawsze przez `tools/wgraj.sh`, bo samo `git archive` pominęłoby te kafle. Bez `pak/` mapa działa, tylko dokładnych miejsc jest mniej.

## Budynki z bliska (bud/)
Na razie próba na części Warszewa (1266 budynków). `tools/dachy.py` dzieli punkty lasera z klasy „budynek” na płaszczyzny połaci i składa z nich
wielokąty o wspólnych krawędziach, do tego kominy. Ściany stoją na obrysie z BDOT10k, a tam, gdzie go nie ma, na brzegu dachu.
Dachówka pochodzi ze zdjęcia lotniczego. Samolot widzi domy z ukosa, więc dla każdego domu liczymy, o ile metrów na metr wysokości zdjęcie jest
przesunięte, i prostujemy je. Ta sama liczba mówi, gdzie na ziemi leży „rozlany” dach: tam idzie łata z najbliższego otoczenia (`…g.webp`).
Okna i ich rozstaw są umowne, bo elewacji z góry prawie nie widać. Kolor tynku to przybliżenie ze zdjęcia. Rysuje to `public/tor/budynki.js`.

## Puszcza Bukowa
Osobny zestaw danych `public/tor/dane/bukowa/` (ten sam układ plików co `dane/las/`), w całości poza Gitem, bo waży ok. 320 MB. Wgrywa go `tools/wgraj.sh`.
- Zakres i wybór terenu: `tools/obszar.py`. Wszystkie skrypty czytają zmienną `LAS_TEREN` (domyślnie `las`, drugi teren `bukowa`). Strona wybiera teren po `?t=bukowa` albo po współrzędnej N w `#tu=` (granica N = 625 000).
- Całość co 1 m, a Park Leśny Zdroje i okolice Jeziora Szmaragdowego (E 208000–211000, N 618000–621300) co 25 cm: 2443 kafle, sprawdzian na 2,47 mln odłożonych punktów: 2,5 cm, 95% do 4,9 cm. Laser z marca 2022, więc nowszych tras tu nie widać.
- Zdjęcia: 30 marca 2021 (5 cm) w granicach miasta, marzec 2020 (25 cm) na południu i wschodzie. Granice starszych arkuszy i dopasowanie kolorów są w `tools/foto.py`. Kafle 25 cm leżą dziś tylko na nowszym zdjęciu. Przy dokładaniu kafli na południu trzeba w `mapa.js` wyłączyć tam dociąganie ostrości 5 cm z Geoportalu, bo wróci fioletowe zdjęcie.
- Kolejność: `lidar.py`, `las-mapa.py`, `rzezba25.py`, `woda.py` (potrzebuje numba), `sciezki.py`, `ulice.py`, `foto.py`, `paki.py`.
- Nie ma tu żadnych naszych ani nieoficjalnych tras. Dokładamy je tylko za zgodą budujących.
