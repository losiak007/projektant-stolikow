#!/usr/bin/env python3
"""Dociąga ślad GPS do rynienki ścieżki widocznej na rzeźbie co 0,25 m (kafle LS2 z public/tor/dane/las).

Linia startowa jest prostowana, a program szuka w pasie po jej bokach najtańszej drogi: dnem rynienki, gładko, blisko startu.
Gdzie rynienki nie widać, droga trzyma się linii startowej. Funkcja dociagnij() zwraca też siłę rynienki w każdym punkcie.

python tools/slady.py wstaw tools/single-w-sladach.json      podmienia przebieg singli w miejsca.json i liczy im profile w przeglad.json
Puszczać po dane-stowarzyszenia.py. Pewne odcinki leżą w śladzie, reszta to dalej linia z mapy stowarzyszenia. Kumak powstał po skanie, więc jest cały z mapy."""
import gzip, json, math, os, struct, sys
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(__file__))

LAS = os.path.join(os.path.dirname(__file__), '..', 'public', 'tor', 'dane', 'las'); KAFEL, N, K, PROG = 64, 256, .25, .01


def kafel(i, j):
    p = f'{LAS}/{i}_{j}.bin'
    if not os.path.exists(p): return None
    b = gzip.open(p).read(); assert b[:3] == b'LS2', p
    baza = struct.unpack('<i', b[4:8])[0]; m = N * N; d = (np.frombuffer(b[12:12 + m], 'u1').astype('u2') | np.frombuffer(b[12 + m:12 + 2 * m], 'u1').astype('u2') << 8).view('<i2').reshape(N, N)
    return np.cumsum(np.cumsum(d.astype(np.int64), 0), 1) / 400 + baza


def mozaika(q, zapas=30):
    """Wysokości wokół punktów q (E, N). Zwraca H, x0, y1: oczko [w, k] ma środek x0+(k+.5)K, y1-(w+.5)K. Braki = nan."""
    i0, j0 = np.floor((q.min(0) - zapas) / KAFEL).astype(int); i1, j1 = np.floor((q.max(0) + zapas) / KAFEL).astype(int); H = np.full(((j1 - j0 + 1) * N, (i1 - i0 + 1) * N), np.nan, 'f4')
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            if np.hypot(*(q - [(i + .5) * KAFEL, (j + .5) * KAFEL]).T).min() < zapas + 46:
                k = kafel(i, j)
                if k is not None: H[(j1 - j) * N:(j1 - j + 1) * N, (i - i0) * N:(i - i0 + 1) * N] = k
    return H, i0 * KAFEL, (j1 + 1) * KAFEL


def rowki(H):
    """Siła rynienki (wklęsłość w poprzek w skali 0,45–1 m) ciągłej na 4 m albo 8 m."""
    brak = ~np.isfinite(H); G = np.where(brak, 0, H)
    if brak.any(): G = H[tuple(nd.distance_transform_edt(brak, return_distances=False, return_indices=True))]
    R = np.zeros(H.shape, 'f4'); best = np.zeros(H.shape, 'f4')
    for s in (.45, .7, 1.):
        g = nd.gaussian_filter(G.astype('f8'), s / K); yy, yx = np.gradient(np.gradient(g, K, axis=0), K); xx = np.gradient(np.gradient(g, K, axis=1), K, axis=1); t = np.sqrt(((xx - yy) / 2) ** 2 + yx ** 2); m = (xx + yy) / 2; R = np.maximum(R, np.clip(m + t - abs(m - t), 0, .25) * s ** 1.2)
    for L, waga in ((8, .85), (17, 1.)):
        for a in np.radians(np.arange(0, 180, 12 if L > 10 else 20)):
            w = np.zeros((2 * L + 1, 2 * L + 1), 'f4')
            for u in np.linspace(-L, L, 4 * L): w[int(round(L - u * math.sin(a))), int(round(L + u * math.cos(a)))] = 1
            best = np.maximum(best, waga * nd.convolve(R, w / w.sum()))
    best[nd.binary_dilation(brak, iterations=6)] = 0; return best


def rowno(q, krok): d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; s = np.linspace(0, d[-1], max(2, int(round(d[-1] / krok)) + 1)); return np.c_[np.interp(s, d, q[:, 0]), np.interp(s, d, q[:, 1])]


def gladko(q, s): z = int(4 * s) + 1; z = min(z, len(q) - 1); k = np.vstack([2 * q[0] - q[1:z + 1][::-1], q, 2 * q[-1] - q[-z - 1:-1][::-1]]); return nd.gaussian_filter1d(k, s, axis=0)[z:-z]


def normalne(q): t = np.gradient(q, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); return np.c_[-t[:, 1], t[:, 0]]


def dociagnij(start, R, x0, y1, bok=8., sig=3.5, krok=.5):
    """Trzy przebiegi: każdy startuje z wyniku poprzedniego, w coraz węższym pasie. Zwraca linię i pewność rynienki (kontrast, który trzyma się przez 20 m)."""
    probka = lambda p: nd.map_coordinates(R, [(y1 - p[..., 1]) / K - .5, (p[..., 0] - x0) / K - .5], order=1, mode='constant')
    baza = q = gladko(rowno(start, krok), 4)
    for n in range(3):
        b, sg = [(bok, sig), (3.5, 3.), (1.5, 2.)][n]; q = rowno(q, krok); o = np.arange(-b, b + .01, K); m = len(o); nrm = normalne(q); r = probka(q[:, None] + o[None, :, None] * nrm[:, None])
        if n == 0: tlo = np.median(r, 1); tlo = nd.gaussian_filter1d(tlo, 10)
        else: tlo = np.interp(np.linspace(0, 1, len(q)), np.linspace(0, 1, len(tlo)), tlo)
        # rynienka ścieżki ma kilka–kilkanaście cm; dużo silniejsza wklęsłość to rów albo dno wąwozu
        r = np.where(r > .16, np.maximum(.16 - (r - .16) * 1.5, .02), r); r = np.clip(r - tlo[:, None], 0, .12)
        C = .02 / (.02 + r) + (o / sg) ** 2 * .12; D = C[0].copy(); skad = np.zeros((len(q), m), 'i2'); ia = np.arange(m)
        for i in range(1, len(q)):
            naj = np.full(m, np.inf); kto = np.zeros(m, 'i2')
            for dk in range(-2, 3):
                z = ia + dk; ok = (z >= 0) & (z < m); v = np.where(ok, D[np.clip(z, 0, m - 1)], np.inf) + .2 * abs(dk) ** 1.5; w = v < naj; naj[w] = v[w]; kto[w] = z[w]
            D = naj + C[i]; skad[i] = kto
        k = [int(D.argmin())]
        for i in range(len(q) - 1, 0, -1): k.append(int(skad[i][k[-1]]))
        k = np.array(k[::-1]); wyn = r[np.arange(len(q)), k]; q = gladko(q + o[k][:, None] * nrm, 3 if n < 2 else 2.5)
    return q, nd.gaussian_filter1d(nd.percentile_filter(wyn, 30, 41, mode='nearest'), 5, mode='nearest')


def zloz(q, pew, zapas, prog=PROG):
    """Gdzie rynienka jest pewna, linia idzie po niej; gdzie nie, wraca łagodnie na linię zapasową. Zwraca linię i maskę pewnych punktów."""
    w = pew > prog; et, ile = nd.label(w)
    for i in range(1, ile + 1):
        if (et == i).sum() < 24: w[et == i] = False                  # krótsze niż 12 m: przypadek
    et, ile = nd.label(~w)
    for i in range(1, ile + 1):
        a = np.nonzero(et == i)[0]
        if len(a) < 40 and a[0] > 0 and a[-1] < len(w) - 1: w[a] = True          # przerwa do 20 m między pewnymi odcinkami
    z = rowno(zapas, .25); i = cKDTree(z).query(q)[1]; u = nd.gaussian_filter1d(nd.binary_erosion(w, iterations=6, border_value=1).astype(float), 5, mode='nearest')[:, None]
    return gladko(rowno(u * q + (1 - u) * z[i], .5), 3), w


def uprosc(q, tol=.08):
    zo = np.zeros(len(q), bool); zo[[0, -1]] = True; st = [(0, len(q) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        d = q[b] - q[a]; l = max(1e-9, float(np.hypot(*d))); o = abs((q[a:b + 1] - q[a]) @ np.array([-d[1], d[0]])) / l; k = int(o.argmax())
        if o[k] > tol: zo[a + k] = True; st += [(a, a + k), (a + k, b)]
    return q[zo]


def wgs(e, n):
    from lidar import puwg
    la, lo = 53.5, 14.5
    for _ in range(6): a, b = puwg(la, lo); la += (n - b) / 111200; lo += (e - a) / (111200 * math.cos(math.radians(la)))
    return round(la, 7), round(lo, 7)


def wstaw(plik):
    from lidar import puwg
    D = json.load(open(plik, encoding='utf-8')); pm, pp = f'{LAS}/../miejsca.json', f'{LAS}/przeglad.json'; M, P = (json.load(open(x, encoding='utf-8')) for x in (pm, pp))
    for s, pr in zip(M['single'], P['profil']):
        assert s['nazwa'] == pr['nazwa']
        if s['nazwa'] in D: q = np.array(D[s['nazwa']]['linia']); s['wsp'] = [list(wgs(*t)) for t in q]; s['sladem'] = D[s['nazwa']]['sladem']
        q = np.array([puwg(*t) for t in s['wsp']]); d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; x = np.arange(0, d[-1] + .01, 5); e, n = np.interp(x, d, q[:, 0]), np.interp(x, d, q[:, 1]); H, x0, y1 = mozaika(q)
        z = nd.map_coordinates(H, [(y1 - n) / K - .5, (e - x0) / K - .5], order=1); assert np.isfinite(z).all(), s['nazwa']; z = nd.gaussian_filter1d(z, 1.6, mode='nearest'); dz = np.diff(z)
        print(s['nazwa'], 'śladem', s.get('sladem', 0), '%, zmiana wysokości na profilu do', round(float(abs(np.interp(np.linspace(0, 1, 50), np.linspace(0, 1, len(z)), z) - np.interp(np.linspace(0, 1, 50), np.linspace(0, 1, len(pr['z'])), pr['z'])).max()), 1), 'm'); pr.update(dl=round(float(d[-1])), wGore=round(float(dz[dz > 0].sum())), wDol=round(float(-dz[dz < 0].sum())), z=[round(float(t), 1) for t in z])
    for x, d in ((pm, M), (pp, P)): json.dump(d, open(x, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__': {'wstaw': wstaw}[sys.argv[1]](sys.argv[2])
