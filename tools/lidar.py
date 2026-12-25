#!/usr/bin/env python3
"""Surowa chmura LIDAR (GUGiK, LAZ) → rzeźba terenu co 0,5 m i drzewa w pasie wzdłuż singli i w Bike Parku.

Uruchomienie (opis w docs/lidar.md):
   python lidar.py katalog_z_laz public/tor/dane/miejsca.json public/tor/dane/las

Kolejność plików w katalogu ma znaczenie: nazwa zaczyna się od roku (2024_..., 2022_..., 2019_...).
Grunt: najnowszy nalot, który ma dość punktów w ziemi (PROG). Korony: najnowszy nalot w ogóle.
Wymaga: numpy, scipy, laspy[lazrs], pillow. Wysokości: PL-EVRF2007-NH, układ PUWG 1992.
"""
import gzip, json, math, os, struct, sys
import numpy as np
from scipy import ndimage as nd
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import cKDTree

KROK, KAFEL = 0.5, 64                       # m; kafel = 128 × 128 oczek
PAS = 70                                    # m od osi singla
N = int(KAFEL / KROK)
PROG = {2024: 12}                           # punktów gruntu na m²; nalot z 2024 był we wrześniu, przy liściach, i grunt ma 2× gorszy


def puwg(lat, lon):                         # ten sam szereg co doPuwg w teren.js
    r, a, f, k = math.pi / 180, 6378137, 1 / 298.257222101, .9993
    n = f / (2 - f); A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64)
    al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240]
    p, l, e = lat * r, (lon - 19) * r, 2 * math.sqrt(n) / (1 + n)
    t = math.sinh(math.atanh(math.sin(p)) - e * math.atanh(e * math.sin(p)))
    xi, eta = math.atan2(t, math.cos(l)), math.atanh(math.sin(l) / math.sqrt(1 + t * t)); X, E = xi, eta
    for i, c in enumerate(al):
        j = 2 * (i + 1); X += c * math.sin(j * xi) * math.cosh(j * eta); E += c * math.cos(j * xi) * math.sinh(j * eta)
    return k * A * E + 500000, k * A * X - 5300000


def siatka(P, e0, n0, nx, ny, krok=KROK):
    """Powierzchnia z punktów gruntu. Wiersz 0 = północ; oczko = środek komórki.
    Trójkąty dają bryłę bez błędu na stoku, a szum zdejmuje średnia ważona RESZT wokół gładkiej bryły:
    wąska (0,4 m) tam, gdzie punktów dość, coraz szersza, gdzie laser rzadko dotknął ziemi."""
    gx = e0 + (np.arange(nx) + .5) * krok; gy = n0 - (np.arange(ny) + .5) * krok; GX, GY = np.meshgrid(gx, gy)
    x, y, z = P.T; i = np.floor((x - e0) / krok).astype(int); j = np.floor((n0 - y) / krok).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < nx) & (j < ny); i, j, xo, yo, zo = i[ok], j[ok], x[ok], y[ok], z[ok]
    q = j * nx + i; ile = np.bincount(q, minlength=nx * ny).reshape(ny, nx).astype(float)
    # bryła zgrubna: średnie z kratek 2 m połączone trójkątami
    k2 = np.floor(x / 2).astype(np.int64) * 10_000_000 + np.floor(y / 2).astype(np.int64)
    _, inv = np.unique(k2, return_inverse=True); w = np.bincount(inv); S = np.c_[np.bincount(inv, x) / w, np.bincount(inv, y) / w]; Z = np.bincount(inv, z) / w
    zgr = LinearNDInterpolator(S, Z); B = zgr(GX, GY); r = zo - zgr(xo, yo)
    d = np.isfinite(r); suma = np.bincount(q[d], r[d], minlength=nx * ny).reshape(ny, nx)
    ileR = np.bincount(q[d], minlength=nx * ny).reshape(ny, nx).astype(float)
    wyn = np.zeros((ny, nx)); reszta = np.ones((ny, nx))
    for sig, potrzeba in ((.4, 3.), (.7, 3.), (1.2, 3.), (2.5, 1.), (6., .05)):
        s = sig / krok; norm = 2 * math.pi * s * s
        W = nd.gaussian_filter(ileR, s) * norm; V = nd.gaussian_filter(suma, s) * norm       # W = ile punktów widzi filtr
        u = np.clip(W / potrzeba, 0, 1) ** 2; wyn += reszta * u * V / np.maximum(W, 1e-9); reszta *= 1 - u
    return B + wyn, ile


def drzewa(V, G, e0, n0, nx, ny):
    """Wierzchołki koron z modelu wysokości drzew. V: punkty roślinności, G: grunt. Zwraca x, y, wysokość, promień korony."""
    x, y, z = V.T; i = np.floor((x - e0) / KROK).astype(int); j = np.floor((n0 - y) / KROK).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < nx) & (j < ny); i, j, z = i[ok], j[ok], z[ok]
    H = np.zeros(nx * ny); np.maximum.at(H, j * nx + i, np.nan_to_num(z - G[j, i], nan=0)); H = np.clip(H.reshape(ny, nx), 0, 45)
    H = nd.grey_closing(H, 3); S = nd.gaussian_filter(H, 1.3)
    out = []
    for lo, hi, r in ((3, 8, 1.25), (8, 15, 1.75), (15, 22, 2.25), (22, 46, 2.75)):   # okno rośnie z wysokością
        m = int(r / KROK); yy, xx = np.ogrid[-m:m + 1, -m:m + 1]; mx = nd.maximum_filter(S, footprint=xx * xx + yy * yy <= m * m)
        jj, ii = np.nonzero((S == mx) & (S >= lo) & (S < hi)); out += [(a, b, H[max(0, b - 1):b + 2, max(0, a - 1):a + 2].max()) for a, b in zip(ii, jj)]
    out.sort(key=lambda q: -q[2]); T = []; kt = {}
    for a, b, h in out:                                                            # wyższe wygrywa z bliskim niższym
        u = max(1.3, .09 * h) / KROK; c = (a // 8, b // 8)
        if any(math.hypot(a - p, b - q) < u for dx in (-1, 0, 1) for dy in (-1, 0, 1) for p, q in kt.get((c[0] + dx, c[1] + dy), ())): continue
        kt.setdefault(c, []).append((a, b)); T.append((a, b, h))
    if not T: return np.zeros((0, 4))
    T = np.array(T, float); d = cKDTree(T[:, :2]).query(T[:, :2], k=min(5, len(T)))[0][:, 1:] * KROK if len(T) > 1 else np.zeros((1, 0))
    r = np.clip(np.nanmean(np.where(np.isfinite(d), d, np.nan), axis=1) * .55 if d.size else T[:, 2] * .15, 1.0, np.maximum(1.2, T[:, 2] * .26))
    return np.c_[e0 + (T[:, 0] + .5) * KROK, n0 - (T[:, 1] + .5) * KROK, T[:, 2], r]


def podszyt(V, G, e0, n0, nx, ny):
    """Młode drzewa i krzaki: skupiska wiosennych odbić 0,8–9 m nad gruntem. Zwraca jak drzewa()."""
    x, y, z = V.T; i = np.floor((x - e0) / KROK).astype(int); j = np.floor((n0 - y) / KROK).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < nx) & (j < ny); i, j, x, y = i[ok], j[ok], x[ok], y[ok]; h = np.nan_to_num(z[ok] - G[j, i], nan=0)
    m = (h > .8) & (h < 9); i, j, h = i[m], j[m], h[m]; C = np.bincount(j * nx + i, minlength=nx * ny).reshape(ny, nx).astype(float); s = .7 / KROK
    S = nd.gaussian_filter(C, s) * 2 * math.pi * s * s; w = int(1.75 / KROK); yy, xx = np.ogrid[-w:w + 1, -w:w + 1]
    jj, ii = np.nonzero((S == nd.maximum_filter(S, footprint=xx * xx + yy * yy <= w * w)) & (S >= 9))
    if not len(ii): return np.zeros((0, 4))
    k = cKDTree(np.c_[i, j]); gr = k.query_ball_point(np.c_[ii, jj], 1.5 / KROK); return np.array([(e0 + (a + .5) * KROK, n0 - (b + .5) * KROK, np.percentile(h[q], 92) + .3, .7 + .1 * np.percentile(h[q], 92)) for a, b, q in zip(ii, jj, gr)])


def czytaj_kafel(plik):
    """Kafel z dysku, w zapisie LS1 (0,5 m, stąd) albo LS2 (0,25 m, z rzezba25.py). Zwraca wysokości i pozycję, od której zaczynają się gęstość i drzewa, oraz surowe bajty."""
    b = gzip.decompress(open(plik, 'rb').read()); baza = struct.unpack('<i', b[4:8])[0]
    if b[2:3] == b'1': d = np.frombuffer(b[12:12 + 2 * 128 * 128], '<i2').reshape(128, 128).astype(np.int64).copy(); d[:, 0] = np.cumsum(d[:, 0]); return (np.cumsum(d, 1) + baza) / 100, 12 + 2 * 128 * 128, b
    m = 256 * 256; q = np.frombuffer(b[12:12 + 2 * m], 'u1').reshape(2, m).T.copy().view('<i2').reshape(256, 256).astype(np.int64); return baza + np.cumsum(np.cumsum(q, 0), 1) / 400, 12 + 2 * m, b


def potrzebne(M):
    """Kafle (i, j) = floor(E/64), floor(N/64), których dotyka pas wokół singli albo Bike Park."""
    K = set(); f = lambda e, n: (math.floor(e / KAFEL), math.floor(n / KAFEL))
    for s in M['single']:
        P = [puwg(*q) for q in s['wsp']]
        for (a, b), (c, d) in zip(P, P[1:]):
            m = max(1, int(math.hypot(c - a, d - b) / 10))
            for t in range(m + 1):
                e, n = a + (c - a) * t / m, b + (d - b) * t / m
                for u in range(0, 360, 15):
                    for r in (0, PAS / 2, PAS): K.add(f(e + r * math.cos(math.radians(u)), n + r * math.sin(math.radians(u))))
    b = M['miejsca']['bikepark']
    for i in range(int((b['nx'] - 1) * b['krok'] / 20) + 2):
        for j in range(int((b['nz'] - 1) * b['krok'] / 20) + 2): K.add(f(b['E0'] - b['nx'] / 2 + min(20 * i, b['nx'] - 1), b['N0'] - b['nz'] / 2 + min(20 * j, b['nz'] - 1)))
    return K


def zapisz_kafel(plik, H, T, gest, rok):
    """Nagłówek 'LS1' + rok + podstawa [cm] + liczba drzew; wysokości jako różnice; drzewa po 9 bajtów; gęstość gruntu 16 × 16."""
    c = np.round(H * 100).astype(np.int64); base = int(c.min()); d = c - base; assert d.max() < 65535
    dd = np.diff(np.concatenate([np.zeros((N, 1), np.int64), d], axis=1), axis=1); dd[1:, 0] = np.diff(d[:, 0])
    b = struct.pack('<3sBiHH', b'LS1', rok - 2000, base, len(T), 0) + dd.astype('<i2').tobytes() + np.clip(np.round(gest * 10), 0, 255).astype('u1').tobytes()
    b += b''.join(struct.pack('<HHBB3B', *q) for q in T)
    with open(plik, 'wb') as f: f.write(gzip.compress(b, 9, mtime=0))


def zdjecie(e0, n0, bok, px, warstwa='HighResolution'):
    """Ortofotomapa GUGiK z WMS, północ u góry; zwraca tablicę px × px × 3 albo None."""
    import io, subprocess
    from PIL import Image
    b = f'{n0 - bok},{e0},{n0},{e0 + bok}'
    u = (f'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/{warstwa}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0'
         f'&LAYERS=Raster&STYLES=&CRS=EPSG:2180&BBOX={b}&WIDTH={px}&HEIGHT={px}&FORMAT=image/jpeg')
    for _ in range(3):
        try: return np.asarray(Image.open(io.BytesIO(subprocess.run(['curl', '-sSf', '-m', '90', u], capture_output=True, check=True).stdout)).convert('RGB'), float)
        except Exception as e: blad = e
    print('  brak zdjęcia', e0, n0, blad); return None


def main(laz, miejsca, cel, nowe=None):
    """nowe: plik JSON z listą kafli [[i, j], ...] do dołożenia; bez niego robi od zera wszystkie kafle przy singlach."""
    import laspy
    M = json.load(open(miejsca, encoding='utf-8')); K = {tuple(k) for k in json.load(open(nowe))} if nowe else potrzebne(M); os.makedirs(cel, exist_ok=True); BL = 320
    e = np.array([k[0] for k in K]) * KAFEL; n = np.array([k[1] for k in K]) * KAFEL; mar = 22
    # maska kafli z zapasem, żeby nie trzymać w pamięci całego lasu
    i0, j0 = min(k[0] for k in K) - 1, min(k[1] for k in K) - 1; ma = np.zeros((max(k[1] for k in K) - j0 + 2, max(k[0] for k in K) - i0 + 2), bool)
    for i, j in K: ma[j - j0 - 1:j - j0 + 2, i - i0 - 1:i - i0 + 2] = True
    gr, ro, ni = {}, {}, {}
    for f in sorted(os.listdir(laz)):
        if not f.endswith('.laz'): continue
        rok = int(f[:4]); l = laspy.read(os.path.join(laz, f)); x, y = np.asarray(l.x), np.asarray(l.y); c = np.asarray(l.classification)
        a = np.floor(x / KAFEL).astype(int) - i0; b = np.floor(y / KAFEL).astype(int) - j0
        ok = (a >= 0) & (b >= 0) & (a < ma.shape[1]) & (b < ma.shape[0]); ok[ok] &= ma[b[ok], a[ok]]
        z = np.asarray(l.z); g = ok & (c == 2); v = ok & ((c == 5) | (c == 4) | (c == 12)) & (np.asarray(l.return_number) == 1)
        gr.setdefault(rok, []).append(np.c_[x[g], y[g], z[g]]); ro.setdefault(rok, []).append(np.c_[x[v], y[v], z[v]]); u = ok & ((c == 5) | (c == 4) | (c == 3)) & (np.asarray(l.return_number) == np.asarray(l.number_of_returns)); ni.setdefault(rok, []).append(np.c_[x[u], y[u], z[u]]); print(f, g.sum(), v.sum(), flush=True)
    def koszyki(D):                                                   # punkty posortowane po kaflach, szybki dostęp
        out = {}
        for rok, L in D.items():
            P = np.concatenate(L); k = np.floor(P[:, 0] / KAFEL).astype(np.int64) * 100000 + np.floor(P[:, 1] / KAFEL).astype(np.int64); o = np.argsort(k, kind='stable'); P, k = P[o], k[o]
            u, s = np.unique(k, return_index=True); out[rok] = {int(q): P[a:b] for q, a, b in zip(u, s, list(s[1:]) + [len(P)])}
        return out
    gr, ro, ni = koszyki(gr), koszyki(ro), koszyki(ni)
    def wez(D, rok, i, j):
        L = [D[rok][q] for a in (-1, 0, 1) for b in (-1, 0, 1) if (q := (i + a) * 100000 + j + b) in D.get(rok, {})]
        if not L: return np.zeros((0, 3))
        P = np.concatenate(L); e0, n0 = i * KAFEL, j * KAFEL
        return P[(P[:, 0] > e0 - mar) & (P[:, 0] < e0 + KAFEL + mar) & (P[:, 1] > n0 - mar) & (P[:, 1] < n0 + KAFEL + mar)]
    zdj = {}; idx = {}; bl = []; dr = 0; m = int(mar / KROK); W = N + 2 * m
    for num, (i, j) in enumerate(sorted(K)):
        e0, n1 = i * KAFEL, (j + 1) * KAFEL; ge = {r: len(gr[r].get(i * 100000 + j, ())) / KAFEL ** 2 for r in gr}
        dobre = [r for r in ge if ge[r] >= PROG.get(r, 5)]; rok = max(dobre) if dobre else max(ge, key=ge.get)     # najnowszy wśród dość gęstych, inaczej najgęstszy
        P = wez(gr, rok, i, j)
        if ge[rok] < .3: print('pusty', i, j); continue
        G, ile = siatka(P, e0 - mar, n1 + mar, W, W); H = G[m:m + N, m:m + N]
        if not np.isfinite(H).all():                                   # sam brzeg danych: najbliższa znana wartość
            zly = ~np.isfinite(G); q = nd.distance_transform_edt(zly, return_distances=False, return_indices=True); G = G[tuple(q)]; H = G[m:m + N, m:m + N]
        # walidacja: co dziesiąty punkt odłożony i odczytany z siatki zrobionej z reszty
        if num % 8 == 0:
            t = np.random.default_rng(num).random(len(P)) < .1; g2, _ = siatka(P[~t], e0 - mar, n1 + mar, W, W); Q = P[t]; Q = Q[(Q[:, 0] > e0) & (Q[:, 0] < e0 + KAFEL) & (Q[:, 1] > n1 - KAFEL) & (Q[:, 1] < n1)]
            d = Q[:, 2] - nd.map_coordinates(g2, [(n1 + mar - Q[:, 1]) / KROK - .5, (Q[:, 0] - e0 + mar) / KROK - .5], order=1); bl.append((rok, d[np.isfinite(d)]))
        rv = max((r for r in ro if len(ro[r].get(i * 100000 + j, ())) > 2000), default=rok); T = drzewa(wez(ro, rv, i, j), G, e0 - mar, n1 + mar, W, W); T = np.vstack([T, podszyt(wez(ni, rok, i, j), G, e0 - mar, n1 + mar, W, W)])
        T = T[(T[:, 0] >= e0) & (T[:, 0] < e0 + KAFEL) & (T[:, 1] > n1 - KAFEL) & (T[:, 1] <= n1)]
        kb = (e0 // BL, (n1 - 1) // BL)
        if kb not in zdj: zdj[kb] = zdjecie(kb[0] * BL, (kb[1] + 1) * BL, BL, 1280)
        F = zdj[kb]; out = []
        for x, y, h, r in T:
            c = (90, 100, 60)
            if F is not None:
                a, b = int((x - kb[0] * BL) * 4), int(((kb[1] + 1) * BL - y) * 4); w = max(2, int(r * 2)); c = np.median(F[max(0, b - w):b + w + 1, max(0, a - w):a + w + 1].reshape(-1, 3), axis=0)
            out.append((round((x - e0) * 100), round((n1 - y) * 100), min(255, round(h * 5)), min(255, round(r * 20)), *[int(min(255, q)) for q in c]))
        gest = ile[m:m + N, m:m + N].reshape(16, 8, 16, 8).sum((1, 3)) / 16
        zapisz_kafel(f'{cel}/{i}_{j}.bin', H, out, gest, rok); idx[f'{i}_{j}'] = [rok, round(ge[rok], 1), rv]; dr += len(out)
        if num % 40 == 0: print(num, len(K), rok, round(ge[rok], 1), len(out), flush=True)
    D = np.concatenate([d for _, d in bl]); wal = {}
    for r in sorted({r for r, _ in bl}):
        q = np.concatenate([d for s, d in bl if s == r]); wal[r] = {'punktow': len(q), 'rmse_cm': round(100 * float(np.sqrt((q ** 2).mean())), 1), 'mediana_cm': round(100 * float(np.median(abs(q))), 1), 'p95_cm': round(100 * float(np.percentile(abs(q), 95)), 1)}
    if nowe: I = json.load(open(f'{cel}/index.json')); I['kafle'].update(idx); I['drzew'] += dr; json.dump(I, open(f'{cel}/index.json', 'w'), separators=(',', ':')); print('dołożone', len(idx), wal); return
    json.dump({'krok': KROK, 'kafel': KAFEL, 'drzew': dr, 'walidacja': wal, 'kafle': idx}, open(f'{cel}/index.json', 'w'), separators=(',', ':'))
    print(len(idx), 'kafli', dr, 'drzew', wal, sum(os.path.getsize(f'{cel}/{f}') for f in os.listdir(cel)) / 1e6, 'MB')


if __name__ == '__main__': main(*sys.argv[1:5])
