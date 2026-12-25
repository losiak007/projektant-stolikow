#!/bin/zsh
# Wgrywa na stoliki.pages.dev to, co jest w ostatnim commicie, plus sklejone kafle z dane/las/pak/, których nie ma w Gicie.
# Użycie: zsh tools/wgraj.sh katalog_tymczasowy
set -e
cd "${0:A:h}/.."; K="${1:?podaj katalog tymczasowy}/wyd-stoliki"; P=public/tor/dane/las/pak
rm -rf "$K"; mkdir -p "$K"; git archive HEAD public wrangler.jsonc | tar -x -C "$K"
if [ -f $P/index.json ]; then cp -Rc $P "$K/$P"; else echo "UWAGA: brak $P, na serwer pójdzie mapa bez tych kafli"; fi
n=$(find "$K/public" -type f | wc -l); echo "plików: $n"; [ $n -lt 20000 ] || { echo "za dużo plików"; exit 1; }
cd "$K"; npx wrangler pages deploy --branch main --commit-dirty=true
