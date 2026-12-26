#!/bin/zsh
# Wgrywa na stoliki.pages.dev to, co jest w ostatnim commicie, plus dane spoza Gita: sklejone kafle dane/las/pak/, budynki dane/las/bud/ i cała Puszcza Bukowa dane/bukowa/.
# Użycie: zsh tools/wgraj.sh katalog_tymczasowy
set -e
cd "${0:A:h}/.."; K="${1:?podaj katalog tymczasowy}/wyd-stoliki"; L=public/tor/dane/las
rm -rf "$K"; mkdir -p "$K"; git archive HEAD public wrangler.jsonc | tar -x -C "$K"
for P in $L/pak $L/bud public/tor/dane/bukowa; do if [ -f $P/index.json ]; then cp -Rc $P "$K/$P"; else echo "UWAGA: brak $P, na serwer pójdzie mapa bez tych danych"; fi; done
n=$(find "$K/public" -type f | wc -l); echo "plików: $n"; [ $n -lt 20000 ] || { echo "za dużo plików"; exit 1; }
cd "$K"; npx wrangler pages deploy --branch main --commit-dirty=true
