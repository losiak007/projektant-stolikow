#!/usr/bin/env python3
"""Usuwa z gotowych kafli terenu fałszywe szpice: laser trafił w koronę albo pień, a w danych zapisano to jako grunt.

python tools/szpice.py public/tor/dane/las [public/tor/dane/bukowa] [--napraw]
Szpic to miejsce do 100 m², które wystaje co najmniej PROG metrów ponad otoczenie i na większości obwodu ma pionowy uskok
(ponad metr na pół metra). Skarpa, wał ani górka tego nie spełniają. Bez --napraw tylko wypisuje i nic nie zmienia.
Naprawa wstawia gładką powierzchnię z otoczenia do kafli co 25 cm (osobnych i sklejonych w pak/) i do rzeźby co 1 m (r/)."""
import glob, gzip, json, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy import ndimage as nd
O = 256; M = O * O; PROG = 4; Z = 64; RK = 512; RN = RK + 3
KAT = None; GDZIE = None


def zacznij(kat, gdzie):
    global KAT, GDZIE; KAT, GDZIE = kat, gdzie


def bajty(k):
    if k not in GDZIE: return None
    p, q = GDZIE[k]; b = open(p, 'rb').read()
    if q is None: return b
    L = struct.unpack('<16I', b[:64]); o = 64 + sum(L[:q]); return b[o:o + L[q]]


def czytaj(b):
    B = gzip.decompress(b); R = np.frombuffer(B, 'u1', 2 * M, 12); D = (R[:M].astype('i4') | R[M:].astype('i4') << 8).astype('i2').astype('i4').reshape(O, O)
    return B, np.cumsum(np.cumsum(D, 1), 0) + struct.unpack('<i', B[4:8])[0] * 400          # wysokość w 2,5 mm


def pisz(B, V):
    V = V - struct.unpack('<i', B[4:8])[0] * 400; D = np.diff(np.diff(V, axis=0, prepend=0), axis=1, prepend=0); assert abs(D).max() < 32768; D = D.astype('i2').view('u2').ravel()
    return gzip.compress(B[:12] + (D & 255).astype('u1').tobytes() + (D >> 8).astype('u1').tobytes() + B[12 + 2 * M:], 9, mtime=0)


def szukaj(H):
    """maski szpiców na siatce co 25 cm; zwraca [(maska z zapasem, okno, wysokość)]"""
    if (H - nd.grey_opening(H, size=(41, 41), mode='nearest')).max() < PROG: return []
    d = H - nd.grey_opening(H, size=(41, 41), mode='nearest'); L, n = nd.label(d > .7); W = []
    for k, w in enumerate(nd.find_objects(L), 1):
        s = tuple(slice(max(0, a.start - 14), a.stop + 14) for a in w); m = L[s] == k; g = d[s][m].max()
        if g < PROG or m.sum() > 1600 or m[0].any() or m[-1].any() or m[:, 0].any() or m[:, -1].any(): continue
        # uskok na obwodzie: najwyższy punkt 50 cm do środka minus najniższy 50 cm na zewnątrz
        h = H[s]; br = m & ~nd.binary_erosion(m); u = (nd.maximum_filter(h, 5) - nd.minimum_filter(h, 5))[br]
        if np.mean(u > 1.2) < .9 or m.sum() < 64: continue
        # grzbiet w dziurze bez pomiaru (pod budynkiem, na wodzie) ciągnie się dalej; samotny słup ma dookoła zwykły, równy grunt
        ob = nd.binary_dilation(m, iterations=12) & ~nd.binary_dilation(m, iterations=4)
        if np.mean(d[s][ob] > .5) > .02 or np.percentile(nd.maximum_filter(h, 5)[ob] - nd.minimum_filter(h, 5)[ob], 95) > 1.5: continue
        W.append((nd.binary_dilation(m, iterations=3), s, float(g)))
    return W


def lataj(H, W):
    G = H.copy()
    for m, s, _ in W:
        h = G[s]; r, c = np.nonzero(~m); q = max(h.shape); f = lambda r, c: np.stack([np.ones(len(r)), r / q, c / q, (r / q) ** 2, r * c / q / q, (c / q) ** 2], 1); w = np.linalg.lstsq(f(r, c), h[r, c], rcond=None)[0]; R, C = np.indices(h.shape); t = (f(R.ravel(), C.ravel()) @ w).reshape(h.shape)
        # reszta z brzegu rozlana do środka, żeby łata nie miała krawędzi
        e = np.where(m, 0, h - t); a, b = np.zeros_like(h), np.zeros_like(h)
        for sg in (1.5, 4, 10): x, y = nd.gaussian_filter(e, sg), nd.gaussian_filter((~m).astype(float), sg); v = np.clip(y * 3, 0, 1) * (1 - b); a += v * x / np.maximum(y, 1e-6); b += v
        h[m] = (t + a)[m]
    return G


def kafel(k):
    b = bajty(k); i, j = map(int, k.split('_')); B, V = czytaj(b); T = np.full((O + 2 * Z, O + 2 * Z), np.nan); T[Z:-Z, Z:-Z] = V / 400
    if (T[Z:-Z, Z:-Z] - nd.grey_opening(T[Z:-Z, Z:-Z], size=(41, 41), mode='nearest')).max() < PROG * .6: return None
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            if (di or dj) and (c := bajty(f'{i + di}_{j + dj}')):
                v = czytaj(c)[1] / 400; a = {-1: (slice(0, Z), slice(O - Z, O)), 0: (slice(Z, Z + O), slice(0, O)), 1: (slice(Z + O, None), slice(0, Z))}; T[a[-dj][0], a[di][0]] = v[a[-dj][1], a[di][1]]
    if np.isnan(T).any(): T = T[tuple(nd.distance_transform_edt(np.isnan(T), return_distances=False, return_indices=True))]
    W = [w for w in szukaj(T) if w[0][max(0, Z - w[1][0].start):, max(0, Z - w[1][1].start):][:max(0, Z + O - max(Z, w[1][0].start)), :max(0, Z + O - max(Z, w[1][1].start))].any()]
    if not W: return None
    G = lataj(T, W)[Z:-Z, Z:-Z]; m = np.zeros(T.shape, bool); L = []
    for q, s, g in W:
        m[s] |= q; r, c = nd.center_of_mass(q); r += s[0].start - Z; c += s[1].start - Z
        if 0 <= r < O and 0 <= c < O: L.append((round(g, 1), round(float(q.sum()) / 16), round(i * 64 + c / 4, 1), round((j + 1) * 64 - r / 4, 1)))
    m = m[Z:-Z, Z:-Z]; V2 = np.where(m, np.round(G * 400), V).astype(int); r, c = np.nonzero(m)
    return k, L, pisz(B, V2), np.stack([i * 64 + (c + .5) / 4, (j + 1) * 64 - (r + .5) / 4, V2[m] / 400], 1)


def zapisz(p, b): open(p + '.tmp', 'wb').write(b); os.replace(p + '.tmp', p)


def main(kat, nap):
    G = {os.path.basename(p)[:-4]: (p, None) for p in glob.glob(f'{kat}/*_*.bin')}
    for p in glob.glob(f'{kat}/pak/t/*.bin'):
        a, b = map(int, os.path.basename(p)[:-4].split('_')); L = struct.unpack('<16I', open(p, 'rb').read(64))
        for q in range(16):
            if L[q]: G.setdefault(f'{a * 4 + q % 4}_{b * 4 + q // 4}', (p, q))
    with ProcessPoolExecutor(max(1, os.cpu_count() - 2), initializer=zacznij, initargs=(kat, G)) as E: R = [r for r in E.map(kafel, sorted(G), chunksize=32) if r]
    S = sorted((s for r in R for s in r[1]), reverse=True); print(kat, 'kafli', len(G), 'szpiców', len(S), 'w kaflach', len(R)); [print(*s) for s in S[:40]]
    if os.environ.get('SPIS'): json.dump(S, open(os.environ['SPIS'], 'w'))
    if not nap or not R: return
    P = {}
    for k, _, b, _ in R: P.setdefault(G[k][0], []).append((G[k][1], b))
    for p, L in P.items():
        if L[0][0] is None: zapisz(p, L[0][1]); continue
        b = open(p, 'rb').read(); D = struct.unpack('<16I', b[:64]); C = [b[64 + sum(D[:q]):64 + sum(D[:q + 1])] for q in range(16)]
        for q, x in L: C[q] = x
        zapisz(p, struct.pack('<16I', *map(len, C)) + b''.join(C))
    # rzeźba co 1 m: próbki, które wypadły na szpicu
    X = np.concatenate([r[3] for r in R]); n1 = 0
    for p in glob.glob(f'{kat}/r/*.bin'):
        i, j = map(int, os.path.basename(p)[:-4].split('_')); u = (X[:, 0] - i * RK) + 1; v = ((j + 1) * RK - X[:, 1]) + 1; a, b = np.round(u).astype(int), np.round(v).astype(int); t = (a >= 0) & (b >= 0) & (a < RN) & (b < RN) & (abs(u - a) < .8) & (abs(v - b) < .8)
        if not t.any(): continue
        B = np.frombuffer(gzip.decompress(open(p, 'rb').read()), 'u1'); n = RN * RN; D = (B[:n].astype('i4') | B[n:].astype('i4') << 8).astype('i2').astype('i4').reshape(RN, RN); H = np.cumsum(np.cumsum(D, 1), 0); s = np.zeros((RN, RN)); c = np.zeros((RN, RN)); np.add.at(s, (b[t], a[t]), X[t, 2]); np.add.at(c, (b[t], a[t]), 1); m = c > 0; H[m] = np.round(s[m] / c[m] * 100)
        D = np.diff(np.diff(H, axis=0, prepend=0), axis=1, prepend=0); assert abs(D).max() < 32768; D = D.astype('i2').view('u2').ravel(); zapisz(p, gzip.compress((D & 255).astype('u1').tobytes() + (D >> 8).astype('u1').tobytes(), 9, mtime=0)); n1 += int(m.sum())
    print('naprawione pliki', len(P), 'próbek rzeźby', n1)


if __name__ == '__main__':
    for a in sys.argv[1:]:
        if a != '--napraw': main(a, '--napraw' in sys.argv)
