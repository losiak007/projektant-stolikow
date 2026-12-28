# Przenosiny na inny komputer

## 1. Skopiuj katalog
Cały, razem z ukrytymi plikami (`.git`, `.claude`). Zajmuje ok. 3 GB. Może leżeć gdziekolwiek i nazywać się inaczej.

Na GitHubie nie ma dwóch rzeczy:

| Co | Gdzie | Jak odzyskać bez starego komputera |
|---|---|---|
| Dane mapy (teren, budynki, Puszcza Bukowa) | `public/tor/dane/las/pak`, `…/las/bud`, `public/tor/dane/bukowa` | `node tools/nowy-komputer.mjs --pobierz`, ze strony |
| Prywatne: ślady GPX, proponowane linie, notatki, stan prac | `prywatne/` | nie da się, trzeba skopiować |

## 2. Zainstaluj
Node.js 20 lub nowszy, Git, GitHub CLI (`gh`) i Claude Code. Do samego oglądania wystarczy Node.

## 3. Sprawdź
W katalogu projektu:

```sh
node tools/nowy-komputer.mjs
```

Porównuje dane mapy ze spisem i przywraca notatki Claude'a w miejsce, w którym ich szuka. Niczego nie nadpisuje. Na końcu ma być „Wszystko jest”.

## 4. Zaloguj się
Loginy nie przechodzą z katalogiem. Potrzebne tylko do wysyłania zmian:

```sh
gh auth login
```

```sh
npx wrangler login
```

## 5. Odpal

```sh
npx http-server public -p 8653 -c-1
```

Mapa: http://localhost:8653/tor/las.html, projektant linii: http://localhost:8653/tor/, stoliki: http://localhost:8653/

## Tylko z GitHuba, bez kopiowania
Aktualna wersja jest na gałęzi `v9-tor-3d`, nie na `main`:

```sh
git clone -b v9-tor-3d https://github.com/losiak007/projektant-stolikow.git
```

Potem w nowym katalogu `node tools/nowy-komputer.mjs --pobierz`.

## Przeliczanie terenu
Potrzebne tylko przy nowych miejscach. Skany i pliki robocze (ok. 32 GB) są na dysku zewnętrznym w folderze „Las 3D dane”, biblioteki Pythona w `tools/wymagania.txt`.
Linie narysowane w przeglądarce zostają w tamtej przeglądarce: zapisz je przedtem do pliku przyciskiem pod listą „Nowe przebiegi”.
