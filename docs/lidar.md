# Las 3D: skąd dane i jak dokładne

Strona `public/tor/las.html` (kod: `mapa.js`, dostęp do danych: `las.js`). Obszar ok. 115 km²: Pilchowo, Police, Skolwin, kawałek Warszewa.

## Trzy poziomy terenu
| Poziom | Siatka | Skąd | Gdzie |
|---|---|---|---|
| dokładny | 0,5 m | chmura punktów LIDAR 2022 (GUGiK), `tools/lidar.py` | pas przy singlach i Bike Park, 474 kafle po 64 m |
| średni | 2 m | NMT 1 m z nalotu 2022, luki z 2019 | cały obszar, 481 kafli po 512 m |
| ogólny | 10 m | jak wyżej | cały obszar, `przeglad.bin` |

## Zmierzona dokładność
- Kafle 0,5 m, sprawdzian na punktach odłożonych przed liczeniem: błąd średniokwadratowy 2,8 cm, 95% punktów do 5,6 cm.
- NMT 1 m względem tych kafli: 2022 5,5 cm, 2019 6,4 cm.
- To zgodność z samą chmurą punktów. Błąd całego nalotu względem terenu trzeba sprawdzić w lesie łatą.
- Nalot z września 2024 ma liście i w Bike Parku tylko 2–3 punkty gruntu na m², dlatego grunt bierzemy z marca 2022. Co usypano później, tego nie widać.
- Pień może stać 1–2 m od czubka korony. Na mapie drzewo wypadające na ścieżce jest odsunięte na jej skraj; projektant dostaje pozycje nieprzesunięte.
- Single to ślady GPS (kilka metrów), trasy Bike Parku mogą być przesunięte o kilkanaście.

## Pozostałe źródła
Ortofotomapa i budynki (BDOT10k): GUGiK. Drzewostany: Bank Danych o Lasach, publiczne API.

## Przebudowa danych
`python tools/las-mapa.py katalog_arkuszy obrys.npy bdl.json katalog_bdot public/tor/dane/miejsca.json public/tor/dane/las` (ok. 3 min).
Skrypt odmawia pracy, gdy w obrysie brakuje więcej niż 0,2% wysokości. Arkusze NMT i LAZ (ok. 5 GB) nie są w repo.

## Projektant
`./#tu=E,N` (PUWG 1992) otwiera projektanta w tym miejscu: `wycinek()` daje teren 160 × 160 m co 0,5 m i drzewa. Panel liczy drzewa bliżej niż metr od krawędzi linii.
