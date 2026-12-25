#!/usr/bin/env python3
"""Nieoficjalne trasy na mapę 3D (Tomek zdecydował 25.12.2026, że mają być publiczne).

python tools/inne-trasy.py prywatne/single-dokladne.gpx public/tor/dane/las

Plik wynikowy inne-trasy.json: nazwa, długość w metrach i sama linia w dm od lewego górnego rogu mapy, zapis różnicowy.
Żadnych czasów, dat ani pojedynczych jazd. Przebieg: ślad widoczny na skanie, dalej uśrednione przejazdy albo OpenStreetMap (ODbL)."""
import json, os, re, sys
from html import unescape
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar import puwg
E0, N1 = 199600, 642600


def main(gpx, cel):
    W = []
    for t in open(gpx, encoding='utf-8').read().split('<trk>')[1:]:
        n = unescape(re.search(r'<name>(.*?)</name>', t)[1]).replace(' (dokładnie)', ''); q = np.array([puwg(float(a), float(b)) for a, b in re.findall(r'lat="([\d.]+)" lon="([\d.]+)"', t)])
        d = np.diff(np.round((q - (E0, N1)) * (10, -10)).astype(int), axis=0, prepend=[[0, 0]]); W.append({'n': n, 'm': round(float(np.hypot(*np.diff(q, axis=0).T).sum())), 'l': d.ravel().tolist()})
    W.sort(key=lambda w: ('bez nazwy' in w['n'], [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', w['n'].replace('Z', 'Zz').replace('Zzł', 'Zzzł'))]))
    json.dump(W, open(f'{cel}/inne-trasy.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print(len(W), 'tras,', sum(w['m'] for w in W), 'm'); print([w['n'] for w in W])


if __name__ == '__main__': main(*sys.argv[1:])
