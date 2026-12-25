# Las 3D: skąd dane i jak dokładne

Strona `public/tor/las.html` (kod: `mapa.js`, dostęp do danych: `las.js`). Obszar ok. 115 km²: Pilchowo, Police, Skolwin, kawałek Warszewa.

## Trzy poziomy terenu
| Poziom | Siatka | Skąd | Gdzie |
|---|---|---|---|
| dokładny | 0,25 m (siatka 0,5 m, cieniowanie 0,25 m) | chmura punktów LIDAR 2022 (GUGiK), `tools/lidar.py`, potem `tools/rzezba25.py` | pas przy singlach i Bike Park oraz przy innych ścieżkach rowerowych z OpenStreetMap, a wokół Bike Parku cały kwadrat ok. 0,9 × 1 km, razem 1452 kafle po 64 m |
| średni | 1 m (siatka 2 m, cieniowanie 1 m) | NMT 1 m z nalotu 2022, luki z 2019 | cały obszar, 481 kafli po 512 m |
| ogólny | 10 m | jak wyżej | cały obszar, `przeglad.bin` |

## Zmierzona dokładność
- Kafle 0,25 m, sprawdzian na co dziesiątym punkcie odłożonym przed liczeniem: błąd średniokwadratowy 2,5 cm, 95% punktów do 5,0 cm (1452 kafle, 1,30 mln punktów).
- Te same punkty, stara i nowa metoda (48 833 punkty z arkusza koło Garbatej i Celestynki): wszędzie 2,8 → 2,2 cm, na ostrych formach (10% najostrzejszych) 4,4 → 2,9 cm.
- Sprawdzone i odrzucone: dołożenie nalotu 2019 do 2022 pogarsza wynik (2,1 → 2,7 cm), drugi przebieg z odrzucaniem punktów odstających nic nie zmienia, gęstsza siatka niż 0,25 m też nie.
- NMT 1 m względem dawnych kafli 0,5 m: 2022 5,5 cm, 2019 6,4 cm.
- To zgodność z samą chmurą punktów. Błąd całego nalotu względem terenu trzeba sprawdzić w lesie łatą.
- Nalot z września 2024 ma liście i w Bike Parku tylko 2–3 punkty gruntu na m², dlatego grunt bierzemy z marca 2022. Co usypano później, tego nie widać.
- Pień może stać 1–2 m od czubka korony. Na mapie drzewo wypadające na ścieżce jest odsunięte na jej skraj; projektant dostaje pozycje nieprzesunięte.
- Single to ślady GPS (kilka metrów). Trasy Bike Parku: patrz niżej.

## Bike Park Warszewo
- `tools/bikepark.py osie`: tablica Bike Parku ma błąd do kilkunastu metrów, a rynienki tras widać na rzeźbie z lasera. Punkty pośrednie wskazano ręcznie, linię między nimi program prowadzi dnem rynienki. Tak ułożone są trasy 1, 3–6, 9–12, 14 i 15. Pozostałe (2, 7, 8, 13, 16–19 i druga odnoga 12) nie mają czytelnego śladu i zostają z tablicy, na mapie z dopiskiem „z tablicy”. Które ślady to które trasy, trzeba potwierdzić w terenie.
- `tools/bikepark.py bandy`: filtr gruntu GUGiK wyciął czubki band i progi hopek, bo wyglądały jak przedmioty na ziemi. Wróciło 18 miejsc (486 punktów), 16–61 cm nad dziurawą powierzchnią. Laser nie odróżni ziemi od drewna, więc część może być drewniana. Jeden klocek obok trasy pominięty, bo nie wiadomo, co to.
- Kolejność: `dane-stowarzyszenia.py`, `lidar.py`, `rzezba25.py`, na końcu `bikepark.py osie` i `bikepark.py bandy`.

## Jak rysujemy, żeby było widać formy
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
