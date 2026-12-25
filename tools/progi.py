#!/usr/bin/env python3
"""Bandy i hopki, które filtr gruntu GUGiK wyciął przy singlach (ta sama zasada co bikepark.py bandy, na całej długości tras).

python tools/progi.py szukaj katalog_z_laz kandydaci.json slad.gpx ...      lista zwartych, gładkich garbów do 3 m od trasy
python tools/progi.py wstaw  katalog_z_laz kandydaci.json                   przelicza kafle LS2, w których są przyjęte garby ("ok": true)

Single stowarzyszenia bierze zawsze z public/tor/dane/miejsca.json, pliki GPX tylko wskazują, gdzie szukać."""
import json, math, os, re, sys
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(__file__))
from lidar import puwg
from rzezba25 import KAFEL, robota
from slady import kafel, rowno, LAS

OCZKO, DALEKO = .5, 3.


def linie(pliki):
    M = json.load(open(f'{LAS}/../miejsca.json', encoding='utf-8')); o = [[puwg(*p[:2]) for p in t['wsp']] for t in M['single']]
    for f in pliki:
        for seg in re.findall(r'<trkseg>(.*?)</trkseg>', open(f, encoding='utf-8').read(), re.S): o.append([puwg(float(a), float(b)) for a, b in re.findall(r'lat="([-\d.]+)" lon="([-\d.]+)"', seg)])
    return [np.array(q, 'f8') for q in o if len(q) > 1]


def arkusze(laz): return [os.path.join(laz, f) for f in sorted(os.listdir(laz)) if f.startswith('2022_') and f.endswith('.laz')]


def wczytaj(plik, wybor):
    import laspy
    with laspy.open(plik) as h: x0, y0 = h.header.mins[:2]; x1, y1 = h.header.maxs[:2]
    if not wybor(None, None, (x0, y0, x1, y1)): return None
    l = laspy.read(plik); x, y = np.asarray(l.x), np.asarray(l.y); w = wybor(x, y, None); return np.c_[x[w], y[w], np.asarray(l.z)[w], np.asarray(l.classification)[w], (np.asarray(l.return_number) == np.asarray(l.number_of_returns))[w]]


def szukaj(laz, cel, *gpx):
    L = np.vstack([rowno(q, 1.) for q in linie(gpx)]); T = cKDTree(L); KA = {tuple(k) for k in np.unique(np.floor(L / KAFEL).astype(int), axis=0)}; print(len(L), 'm tras', len(KA), 'kafli', flush=True)
    def wybor(x, y, b):
        if b: return bool(((L[:, 0] > b[0] - 8) & (L[:, 0] < b[2] + 8) & (L[:, 1] > b[1] - 8) & (L[:, 1] < b[3] + 8)).any())
        g = np.unique(np.floor(L / 8).astype(int), axis=0); ma = np.zeros((int(np.ptp(g[:, 0])) + 5, int(np.ptp(g[:, 1])) + 5), bool); a0, b0 = g.min(0) - 2
        for da in (-1, 0, 1):
            for db in (-1, 0, 1): ma[g[:, 0] - a0 + da, g[:, 1] - b0 + db] = True
        a, c = np.floor(x / 8).astype(int) - a0, np.floor(y / 8).astype(int) - b0; ok = (a >= 0) & (c >= 0) & (a < ma.shape[0]) & (c < ma.shape[1]); ok[ok] &= ma[a[ok], c[ok]]; return ok
    CZ = [q for f in arkusze(laz) if (q := wczytaj(f, wybor)) is not None]; P = np.vstack(CZ); P = P[np.unique(P[:, :3], axis=0, return_index=True)[1]]; print(len(P), 'punktów', flush=True)
    r = np.full(len(P), np.nan); kk = np.floor(P[:, :2] / KAFEL).astype(int); kod = kk[:, 0] * 100000 + kk[:, 1]; o = np.argsort(kod, kind='stable'); P, kod = P[o], kod[o]; u, s = np.unique(kod, return_index=True); r = r[o]
    for q, a, b in zip(u, s, [*s[1:], len(P)]):
        i, j = int(q // 100000), int(q % 100000); H = kafel(i, j)
        if H is not None: r[a:b] = P[a:b, 2] - nd.map_coordinates(H, [((j + 1) * KAFEL - P[a:b, 1]) / .25 - .5, (P[a:b, 0] - i * KAFEL) / .25 - .5], order=1, mode='nearest')
    w = np.isfinite(r); P, r = P[w], r[w]; c = P[:, 3]; X0, Y0 = P[:, 0].min(), P[:, 1].min(); a, b = ((P[:, 0] - X0) / OCZKO).astype(np.int64), ((P[:, 1] - Y0) / OCZKO).astype(np.int64); nb = int(b.max()) + 1; kom, q = np.unique(a * nb + b, return_inverse=True); m = len(kom)
    gr = np.bincount(q[(c == 2) | ((c == 12) & (abs(r) < .08))], minlength=m); v = (c != 2) & (r > .08) & (r < 1.6) & (P[:, 4] == 1); n = np.bincount(q[v], minlength=m); sr = np.bincount(q[v], r[v], minlength=m) / np.maximum(n, 1); sd = np.sqrt(np.maximum(0, np.bincount(q[v], r[v] ** 2, minlength=m) / np.maximum(n, 1) - sr ** 2)); ob = (gr == 0) & (n >= 3) & (sd < .12)
    zb = {int(k): i for i, k in enumerate(kom) if ob[i]}; wid = set(); K = []
    for k0 in zb:
        if k0 in wid: continue
        st, cz = [k0], []; wid.add(k0)
        while st:
            k = st.pop(); cz.append(k)
            for d in (nb, -nb, 1, -1, nb + 1, nb - 1, -nb + 1, -nb - 1):
                if k + d in zb and k + d not in wid: wid.add(k + d); st.append(k + d)
        if len(cz) < 6: continue
        ii = [zb[k] for k in cz]; med = float(np.median(sr[ii])); e, nn = X0 + (np.mean([k // nb for k in cz]) + .5) * OCZKO, Y0 + (np.mean([k % nb for k in cz]) + .5) * OCZKO; od = float(T.query([e, nn])[0])
        if od > DALEKO or med > 1.2: continue
        pk = v & np.isin(q, ii); Q = P[pk]; M = np.c_[np.ones(len(Q)), Q[:, 0] - e, Q[:, 1] - nn, (Q[:, 0] - e) ** 2, (Q[:, 1] - nn) ** 2, (Q[:, 0] - e) * (Q[:, 1] - nn)]; gl = float(np.std(Q[:, 2] - M @ np.linalg.lstsq(M, Q[:, 2], rcond=None)[0])); D = np.array([[k // nb, k % nb] for k in cz], 'f8') * OCZKO; D -= D.mean(0); W, V = np.linalg.eigh(np.cov(D.T)); sz, dl = [round(float(np.ptp(D @ V[:, t])) + OCZKO, 1) for t in (0, 1)]
        K.append(dict(e=round(float(e), 1), n=round(float(nn), 1), m2=len(cz) * OCZKO ** 2, h=round(med, 2), od=round(od, 1), gl=round(gl, 3), sz=sz, dl=dl, pkt=int(pk.sum()), kom=[[int(k // nb), int(k % nb)] for k in cz], x0=float(X0), y0=float(Y0)))
    K.sort(key=lambda t: -t['m2']); json.dump(K, open(cel, 'w')); print(len(K), 'kandydatów'); [print({a: b for a, b in t.items() if a not in ('kom', 'x0', 'y0')}) for t in K[:60]]


def wstaw(laz, plik):
    K = [t for t in json.load(open(plik)) if t.get('ok')]; kafle = set()
    for t in K:
        for a, b in t['kom']: e, n = t['x0'] + (a + .5) * OCZKO, t['y0'] + (b + .5) * OCZKO; kafle |= {(int((e + dx) // KAFEL), int((n + dy) // KAFEL)) for dx in (-3, 3) for dy in (-3, 3)}
    kafle = {k for k in kafle if os.path.exists(f'{LAS}/{k[0]}_{k[1]}.bin')}; wst = 0; Z = []
    def wybor(x, y, b):
        if b: return any(i * KAFEL - 8 < b[2] and (i + 1) * KAFEL + 8 > b[0] and j * KAFEL - 8 < b[3] and (j + 1) * KAFEL + 8 > b[1] for i, j in kafle)
        w = np.zeros(len(x), bool)
        for i, j in kafle: w |= (x > i * KAFEL - 8) & (x < (i + 1) * KAFEL + 8) & (y > j * KAFEL - 8) & (y < (j + 1) * KAFEL + 8)
        return w
    P = np.vstack([q for f in arkusze(laz) if (q := wczytaj(f, wybor)) is not None]); P = P[np.unique(P[:, :3], axis=0, return_index=True)[1]]
    for t in K:
        a, b = np.floor((P[:, 0] - t['x0']) / OCZKO).astype(int), np.floor((P[:, 1] - t['y0']) / OCZKO).astype(int); s = {tuple(k) for k in t['kom']}; bl = np.nonzero((abs(P[:, 0] - t['e']) < 25) & (abs(P[:, 1] - t['n']) < 25) & (P[:, 3] != 2) & (P[:, 4] == 1))[0]; bl = np.array([k for k in bl if (a[k], b[k]) in s], int)
        i, j = int(t['e'] // KAFEL), int(t['n'] // KAFEL); g = P[bl, 2]; w = abs(g - np.median(g)) < 1.2; Z.append(P[bl[w]]); wst += int(w.sum())
    Q = np.vstack([P[P[:, 3] == 2], *Z])[:, :3]
    for i, j in sorted(kafle): w = (Q[:, 0] > i * KAFEL - 8) & (Q[:, 0] < (i + 1) * KAFEL + 8) & (Q[:, 1] > j * KAFEL - 8) & (Q[:, 1] < (j + 1) * KAFEL + 8); robota((i, j, Q[w], LAS, False))
    print(len(K), 'garbów,', wst, 'punktów wróciło,', len(kafle), 'kafli')


if __name__ == '__main__': {'szukaj': szukaj, 'wstaw': wstaw}[sys.argv[1]](*sys.argv[2:])
