#!/usr/bin/env python3
"""Ulice, tory i nazwy z OpenStreetMap na mapę 3D (warstwa „Ulice i drogi").

python ulice.py ulice-osm.json obrys.npy public/tor/dane/las

ulice-osm.json: odpowiedź Overpass API, zapytanie w docs/lidar.md ("out tags geom").
ulice.json, wszystko w dm od lewego górnego rogu mapy, linie zapisem różnicowym:
  l: [rodzaj, ...]         0 droga główna, 1 ulica, 2 dojazd bez nazwy, 3 tor, 4 droga leśna z nazwą
  n: [nazwa, rodzaj, ...]  oś do napisu: 0 droga główna, 1 ulica, 2 droga leśna, 3 strumień albo rzeka
  p: [nazwa, rodzaj, x, y] w woda, g góra, m polana albo uroczysko, u widok, r ruiny i głazy, t tramwaj, b autobus, k parking przy lesie
Singli po nazwie tu nie ma: bierzemy tylko ulice i drogi, bez ścieżek i bez dróg z oznaczeniem mtb.
Dane © autorzy OpenStreetMap, licencja ODbL."""
import gzip, json, os, re, sys, zlib
import numpy as np
from pyproj import Transformer
from sciezki import E0, N1, NIE, uprosc, wew
GL = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary'}


def zloz(W):                                                 # odcinki o tej samej nazwie, stykające się końcami, w jedną oś
    W = list(W); out = []
    while W:
        P = W.pop(0); ruch = True
        while ruch:
            ruch = False
            for i, q in enumerate(W):
                for a, b in ((P, q), (P, q[::-1]), (q, P), (q[::-1], P)):
                    if np.hypot(*(a[-1] - b[0])) < 3: P = np.vstack([a, b[1:]]); W.pop(i); ruch = True; break
                if ruch: break
        out.append(P)
    return out


def main(osm, obrys, cel):
    D = json.load(open(osm)); T = Transformer.from_crs(4326, 2180, always_xy=True); O = np.load(obrys); PR = json.load(open(f'{cel}/przeglad.json')); ZN = {q[0] for q in PR['nazwy']}
    m = lambda G: np.array(T.transform([g['lon'] for g in G if g], [g['lat'] for g in G if g])).T
    dm = lambda P: np.round((P - (E0, N1)) * (10, -10)).astype(int)
    zap = lambda P: np.diff(dm(P), axis=0, prepend=[[0, 0]]).ravel().tolist()
    B = np.frombuffer(gzip.decompress(open(f'{cel}/drzewa.bin', 'rb').read()), np.uint8).reshape(-1, PR['drzew']).astype(float); o = 0; X = []      # las = gdzie stoją drzewa; Bank Danych o Lasach nie zna lasów miejskich
    for i, j, ile in PR['porcje']: q = B[:4, o:o + ile]; X.append(np.c_[E0 + i * 1000 + (q[0] * 256 + q[1]) / 5, N1 - j * 1000 - (q[2] * 256 + q[3]) / 5]); o += ile
    from scipy.spatial import cKDTree
    DR = cKDTree(np.vstack(X)); przyLesie = lambda p, z=70, ile=120: len(DR.query_ball_point(p, z)) > ile
    def kawalki(P):
        w = wew(P, O); i = 0; out = []
        while i < len(P):
            if not w[i]: i += 1; continue
            j = i
            while j < len(P) and w[j]: j += 1
            if j - i > 1: out.append(P[i:j])
            i = j
        return out
    L, NAZ, K, byl = [], {}, [], set()
    for e in D['elements']:
        t = e.get('tags', {}); h = t.get('highway', '').removesuffix('_link'); n = t.get('name', '').strip()
        if e['type'] == 'way' and (h or t.get('railway') in ('rail', 'tram', 'light_rail', 'narrow_gauge') or 'waterway' in t):
            if t.get('area') == 'yes' or t.get('tunnel') == 'yes': continue
            CZ = kawalki(m(e['geometry']))
            if 'waterway' in t: r, z = None, 3
            elif not h: r, z = (None if t.get('service') in ('yard', 'siding') else 3), None
            elif h == 'track': z = None if not n or NIE.search(n) or (any(k.startswith('mtb') for k in t) and not re.search('pożarow', n)) else 2; r = None if z is None else 4
            elif h == 'service': r, z = (1 if n else None if t.get('service') in ('parking_aisle', 'driveway', 'drive-through') or t.get('access') in ('private', 'no') else 2), 1
            else: r = z = 0 if h in GL else 1
            if r is not None: L += [[r, *zap(uprosc(q, 1))] for q in CZ]
            if n and z is not None:
                n = re.sub(r'^dojazd pożarowy( nr)?\s*', 'Dojazd pożarowy nr ', n, flags=re.I); n = n[0].upper() + n[1:]; z = 2 if re.match(r'D\w+ pożarow', n) else z; NAZ.setdefault((n, z), []).extend(CZ)
            continue
        if e['type'] == 'node': p = m([e])[0]
        elif 'geometry' in e: p = m(e['geometry']); p = (p.min(0) + p.max(0)) / 2
        elif 'bounds' in e: b = e['bounds']; p = np.array(T.transform((b['minlon'] + b['maxlon']) / 2, (b['minlat'] + b['maxlat']) / 2))
        else: continue
        r = 'w' if t.get('natural') == 'water' else 'g' if t.get('natural') == 'peak' else 'm' if t.get('place') == 'locality' or t.get('tourism') == 'picnic_site' or t.get('landuse') == 'forest' else 'u' if t.get('tourism') == 'viewpoint' else 't' if t.get('railway') == 'tram_stop' else 'b' if t.get('highway') == 'bus_stop' else 'k' if t.get('amenity') == 'parking' else 'r' if t.get('historic') in ('ruins', 'memorial', 'monument') or t.get('natural') in ('tree', 'stone') else None
        if not r or not wew(p[None], O)[0] or (r != 'k' and (not n or n in ZN or n == 'piaskownik')): continue
        if r == 'k':
            if t.get('access', 'yes') not in ('yes', 'public', 'permissive') or t.get('parking') in ('street_side', 'lane', 'underground') or not przyLesie(p): continue
            n = ''
        if r == 'r' and not (przyLesie(p) and re.match(r'Ruiny|Głaz|Diabelski|Wieża|Dąb|Mścięcińskie|Osówka', n)): continue      # tylko to, co pomaga się odnaleźć w lesie
        if any(q[0] == n and q[1] == r and np.hypot(*(p - q[2])) < (150 if r in 'tb' else 60 if r == 'k' else 400) for q in K): continue
        K.append((n, r, p))
    A = [[n, z, *zap(uprosc(q, 1.5))] for (n, z), W in sorted(NAZ.items()) for q in zloz(W) if np.hypot(*np.diff(q, axis=0).T).sum() > 30]
    json.dump({'data': D['osm3s']['timestamp_osm_base'][:10], 'l': L, 'n': A, 'p': [[n, r, *dm(p).tolist()] for n, r, p in K]}, open(f'{cel}/ulice.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    dl = lambda r: sum(np.hypot(*np.array(q[1:]).reshape(-1, 2)[1:].T).sum() for q in L if q[0] == r) / 1e4
    print(len(L), 'odcinków; km: główne %.0f, ulice %.0f, dojazdy %.0f, tory %.0f, leśne z nazwą %.0f;' % tuple(map(dl, range(5))), len(A), 'osi z nazwą;', {r: sum(k[1] == r for k in K) for r in 'wgmurtbk'}, os.path.getsize(f'{cel}/ulice.json') // 1024, 'kB')
    print('leśne:', sorted({a[0] for a in A if a[1] == 2})); print([(k[0], k[1]) for k in K if k[1] in 'wgmur'])


if __name__ == '__main__': main(*sys.argv[1:])
