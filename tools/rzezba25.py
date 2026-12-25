#!/usr/bin/env python3
"""Najdokładniejsza rzeźba przy singlach: wysokość co 0,25 m prosto z punktów lasera.

python rzezba25.py katalog_z_laz public/tor/dane/las        (po lidar.py; podmienia same wysokości, drzewa zostają)

W każdym oczku dopasowujemy paraboloidę do 20 najbliższych punktów gruntu. Na punktach odłożonych do sprawdzenia
daje to na ostrych formach błąd (RMSE) 2,9 cm zamiast 4,4 cm wcześniejszej średniej ważonej, a wszędzie razem 2,2 zamiast 2,8.
Sprawdzone i odrzucone, bo nie pomagały: dokładanie nalotu z 2019 i drugi przebieg z pomijaniem punktów odstających.
Plik kafla LS2: nagłówek 12 B, wysokości 256 × 256 jako drugie różnice co 2,5 mm (najpierw młodsze bajty, potem starsze), gęstość, drzewa."""
import gzip, json, math, os, struct, sys
from multiprocessing import Pool
import numpy as np
from scipy.spatial import cKDTree

KAFEL, KROK, N, JEDN, K, H0 = 64, .25, 256, 400, 20, .8


def loess(P, Q, k=K, h0=H0):
    """Wysokość w punktach Q (x, y) z punktów gruntu P (x, y, z)."""
    out = np.empty(len(Q)); drz = cKDTree(P[:, :2]); I6 = np.eye(6) * 1e-4; I6[0, 0] = 0
    for s in range(0, len(Q), 20000):
        q = Q[s:s + 20000]; d, i = drz.query(q[:, :2], k=k); h = np.maximum(d[:, -1] * 1.001, h0)[:, None]; w0 = (1 - np.minimum(d / h, 1) ** 3) ** 3
        X = (P[i, 0] - q[:, :1]) / h; Y = (P[i, 1] - q[:, 1:2]) / h; Z = P[i, 2]; z0 = np.median(Z, 1)[:, None]; A = np.stack([np.ones_like(X), X, Y, X * X, X * Y, Y * Y], -1)
        Aw = A * w0[..., None]; M = np.einsum('nki,nkj->nij', Aw, A) + I6 * w0.sum(1)[:, None, None]
        # im rzadsze punkty, tym sztywniejsza powierzchnia: w dziurach zostaje płaszczyzna, bez wymyślonych fal
        kara = np.clip((h[:, 0] - 1.2) / 1.5, 0, 1) * w0.sum(1) * .5; M[:, 3, 3] += kara; M[:, 4, 4] += kara; M[:, 5, 5] += kara
        b = np.linalg.solve(M, np.einsum('nki,nk->ni', Aw, Z - z0)[..., None])[..., 0]
        blisko = np.take_along_axis(Z, np.argsort(d, 1)[:, :8], 1); out[s:s + 20000] = np.clip(b[:, 0] + z0[:, 0], blisko.min(1) - .15, blisko.max(1) + .15)
    return out


def oczka(i, j): x = i * KAFEL + (np.arange(N) + .5) * KROK; y = (j + 1) * KAFEL - (np.arange(N) + .5) * KROK; X, Y = np.meshgrid(x, y); return np.c_[X.ravel(), Y.ravel()]


def drugie(Z): return np.diff(np.diff(np.pad(Z, ((1, 0), (1, 0))), axis=0), axis=1)


def robota(a):
    i, j, P, cel, spr = a; plik = f'{cel}/{i}_{j}.bin'; b = gzip.decompress(open(plik, 'rb').read()); st = 128 if b[2:3] == b'1' else 256; ogon = b[12 + 2 * st * st:]
    H = loess(P, oczka(i, j)).reshape(N, N); baza = int(math.floor(H.min())); D = drugie(np.round((H - baza) * JEDN).astype(np.int64)).astype('<i2').tobytes()
    open(plik, 'wb').write(gzip.compress(struct.pack('<2sBBiHH', b'LS', 50, b[3], baza, *struct.unpack('<HH', b[8:12])) + D[::2] + D[1::2] + ogon, 9, mtime=0))
    if not spr: return None
    t = np.random.default_rng(i * 7 + j).random(len(P)) < .1; Q = P[t]; w = (Q[:, 0] > i * KAFEL) & (Q[:, 0] < (i + 1) * KAFEL) & (Q[:, 1] > j * KAFEL) & (Q[:, 1] < (j + 1) * KAFEL); return Q[w][:, 2] - loess(P[~t], Q[w])


def main(laz, cel):
    import laspy
    I = json.load(open(f'{cel}/index.json')); ka = {tuple(map(int, k.split('_'))): v[0] for k, v in I['kafle'].items()}; ka = {k: r for k, r in ka.items() if gzip.open(f'{cel}/{k[0]}_{k[1]}.bin').read(3) == b'LS1'}; G = {}      # gotowe kafle LS2 zostają
    i0, j0 = min(k[0] for k in ka) - 1, min(k[1] for k in ka) - 1; ma = np.zeros((max(k[1] for k in ka) - j0 + 2, max(k[0] for k in ka) - i0 + 2), bool)
    for i, j in ka: ma[j - j0 - 1:j - j0 + 2, i - i0 - 1:i - i0 + 2] = True
    for f in sorted(os.listdir(laz)):
        rok = int(f[:4]) if f.endswith('.laz') else 0
        if rok not in ka.values(): continue
        l = laspy.read(os.path.join(laz, f)); g = np.asarray(l.classification) == 2; x, y, z = np.asarray(l.x)[g], np.asarray(l.y)[g], np.asarray(l.z)[g]; a, b = np.floor(x / KAFEL).astype(int) - i0, np.floor(y / KAFEL).astype(int) - j0
        ok = (a >= 0) & (b >= 0) & (a < ma.shape[1]) & (b < ma.shape[0]); ok[ok] &= ma[b[ok], a[ok]]; G.setdefault(rok, []).append(np.c_[x[ok], y[ok], z[ok]]); print(f, ok.sum(), flush=True)
    for r in G: P = np.concatenate(G[r]); G[r] = P[np.argsort(P[:, 0])]
    def praca():
        for n, ((i, j), rok) in enumerate(sorted(ka.items())):
            P = G[rok]; a, b = np.searchsorted(P[:, 0], [i * KAFEL - 8, (i + 1) * KAFEL + 8]); P = P[a:b]; P = P[(P[:, 1] > j * KAFEL - 8) & (P[:, 1] < (j + 1) * KAFEL + 8)]
            yield i, j, P, cel, n % 6 == 0
    with Pool(max(1, os.cpu_count() - 2)) as pool: B = [q for q in pool.imap_unordered(robota, praca()) if q is not None]
    d = np.concatenate(B); I['krok'] = KROK; stare = I.get('walidacja'); I['walidacja'] = {'punktow': len(d), 'rmse_cm': round(100 * float(np.sqrt((d ** 2).mean())), 1), 'mediana_cm': round(100 * float(np.median(abs(d))), 1), 'p95_cm': round(100 * float(np.percentile(abs(d), 95)), 1)}
    if 'rmse_cm' in (stare or {}): a, b = stare['punktow'], len(d); print('nowe kafle', I['walidacja']); I['walidacja'] = {'punktow': a + b, 'rmse_cm': round(math.sqrt((a * stare['rmse_cm'] ** 2 + b * I['walidacja']['rmse_cm'] ** 2) / (a + b)), 1), **{k: round((a * stare[k] + b * I['walidacja'][k]) / (a + b), 1) for k in ('mediana_cm', 'p95_cm')}}
    json.dump(I, open(f'{cel}/index.json', 'w'), separators=(',', ':')); print(len(ka), 'kafli', I['walidacja'], sum(os.path.getsize(f'{cel}/{i}_{j}.bin') for i, j in ka) / 1e6, 'MB')


if __name__ == '__main__': main(*sys.argv[1:])
