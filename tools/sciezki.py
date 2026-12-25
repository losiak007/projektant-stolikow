#!/usr/bin/env python3
"""Ścieżki i drogi leśne z OpenStreetMap na mapę 3D.

python sciezki.py osm.json obrys.npy public/tor/dane/las [prywatne/single-osm.gpx]

osm.json: odpowiedź Overpass API (highway=path|track|cycleway|bridleway|footway i szlaki, "out tags geom").
sciezki.json (publiczny): same linie, bez nazw singli, w dm od lewego górnego rogu mapy, zapis różnicowy.
Rodzaje: 0 droga leśna, 1 ścieżka, 2 droga rowerowa; po "z" numery znakowanych szlaków z nazwą i rodzajem.
Czwarty argument: plik GPX z nazwanymi singlami, tylko do oglądania u siebie (prywatne/ jest poza gitem i poza stroną).
Dane © autorzy OpenStreetMap, licencja ODbL."""
import json, os, re, sys
import numpy as np
from pyproj import Transformer
E0, E1, N0, N1 = 199600, 210600, 629000, 642600
NIE = re.compile(r'Leśny Drapak|Leśny nowy|^Drapak|Celestyna|Garbat|Julietta|Gwiazda')      # to już mamy jako nasze trasy


def uprosc(P, t):
    if len(P) < 3: return P
    a, b = P[0], P[-1]; d = b - a; l = np.hypot(*d); r = P[1:-1] - a; o = np.abs(d[0] * r[:, 1] - d[1] * r[:, 0]) / l if l > 1e-6 else np.hypot(*r.T); k = int(o.argmax())
    return np.vstack([uprosc(P[:k + 2], t)[:-1], uprosc(P[k + 1:], t)]) if o[k] > t else np.vstack([a, b])


def wew(P, O):
    x, y = P.T; w = np.zeros(len(P), bool)
    for (a, b), (c, d) in zip(O, np.roll(O, -1, 0)): w ^= ((b > y) != (d > y)) & (x < (c - a) * (y - b) / (d - b + 1e-12) + a)
    return w


def main(osm, obrys, cel, gpx=None):
    D = json.load(open(osm)); T = Transformer.from_crs(4326, 2180, always_xy=True); O = np.load(obrys); L, S, NAZ = [], [], {}
    m = lambda G: np.array(T.transform([g['lon'] for g in G if g], [g['lat'] for g in G if g])).T
    zap = lambda P: np.diff(np.round((P - (E0, N1)) * (10, -10)).astype(int), axis=0, prepend=[[0, 0]]).ravel().tolist()
    def kawalki(P):                                          # tylko to, co leży w obrysie mapy
        w = wew(P, O); i = 0; out = []
        while i < len(P):
            if not w[i]: i += 1; continue
            j = i
            while j < len(P) and w[j]: j += 1
            if j - i > 1: out.append(P[i:j])
            i = j
        return out
    for e in D['elements']:
        t = e.get('tags', {})
        if e['type'] == 'way':
            if t.get('access') == 'private' or t['highway'] == 'footway': continue
            P = m(e['geometry']); r = {'track': 0, 'path': 1, 'bridleway': 1, 'cycleway': 2}[t['highway']]; L += [[r, *zap(uprosc(q, .6))] for q in kawalki(P)]
            if t.get('route') == 'mtb' or 'mtb:scale' in t:
                n = t.get('name', 'Singiel bez nazwy')
                if not NIE.search(n) and 'dojazd' not in n.lower() and wew(P, O).any(): NAZ.setdefault(n, []).append((P, e['geometry']))
        elif t.get('route') in ('bicycle', 'mtb') and not NIE.search(t.get('name', '')):
            q = [zap(uprosc(k, .6)) for w in e['members'] if w['type'] == 'way' and w.get('geometry') for k in kawalki(m(w['geometry']))]
            if q: S.append({'n': t.get('name', t.get('ref', 'Szlak rowerowy')), 'l': q})
    json.dump({'data': D['osm3s']['timestamp_osm_base'][:10], 'l': L, 'z': S}, open(f'{cel}/sciezki.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    dl = lambda r: sum(np.hypot(*np.array(q[1:]).reshape(-1, 2)[1:].T).sum() for q in L if q[0] == r) / 1e4; print(len(L), 'odcinków; km: drogi %.0f, ścieżki %.0f, rowerowe %.0f' % tuple(map(dl, (0, 1, 2))), [q['n'] for q in S], os.path.getsize(f'{cel}/sciezki.json') // 1024, 'kB')
    if gpx:
        from scipy.spatial import cKDTree
        NASZE = cKDTree(np.array([T.transform(q[1], q[0]) for s in json.load(open(f'{cel}/../miejsca.json'))['single'] for q in s['wsp']]))
        os.makedirs(os.path.dirname(gpx), exist_ok=True); X = ['<?xml version="1.0" encoding="UTF-8"?>', '<gpx version="1.1" creator="Las 3D" xmlns="http://www.topografix.com/GPX/1/1">', '<metadata><copyright author="OpenStreetMap contributors"><license>https://www.openstreetmap.org/copyright</license></copyright></metadata>']
        for n, W in sorted(NAZ.items()):
            W = list(W); G = [W.pop(0)]                       # odcinki stykające się końcami łączymy w jeden ślad
            while W:
                k = next((i for i, q in enumerate(W) if np.hypot(*(G[-1][0][-1] - q[0][0])) < 15), None)
                if k is None: k = 0; G.append(W.pop(0)); continue
                q = W.pop(k); G[-1] = (np.vstack([G[-1][0], q[0]]), G[-1][1] + q[1])
            G = [q for q in G if (l := np.hypot(*np.diff(q[0], axis=0).T).sum()) > 150 and np.mean(NASZE.query(q[0])[0] < 15) < .6]      # bez strzępów i bez tego, co mamy jako nasze trasy
            for i, (P, g) in enumerate(G):
                naz = n + (f' {i + 1}' if len(G) > 1 else ''); X.append(f'<trk><name>{naz}</name><trkseg>' + ''.join(f'<trkpt lat="{q["lat"]}" lon="{q["lon"]}"/>' for q in g) + '</trkseg></trk>'); print('  ', naz, round(np.hypot(*np.diff(P, axis=0).T).sum()), 'm')
        open(gpx, 'w', encoding='utf-8').write('\n'.join(X + ['</gpx>\n']))


if __name__ == '__main__': main(*sys.argv[1:])
