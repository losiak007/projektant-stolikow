#!/usr/bin/env python3
"""Mapa 3D całego lasu: python las-mapa.py katalog_arkuszy obrys.npy bdl.json katalog_bdot public/tor/dane/miejsca.json public/tor/dane/las
Arkusze: NMT i NMPT GUGiK 1:5000 jako npz {A cm, e, n (lewy górny róg), k}. BDL: wydzielenia z ogcapi.bdl.lasy.gov.pl.
BDOT10k: katalogi SHP powiatów. Uruchamiać po lidar.py (z jego kafli bierze wysokości singla).
Sama rzeźba: python las-mapa.py --rzezba katalog_arkuszy obrys.npy public/tor/dane/las"""
import glob, gzip, json, math, os, struct, sys, time
sys.dont_write_bytecode = True
from concurrent.futures import ThreadPoolExecutor
import numpy as np, shapefile
from PIL import Image, ImageDraw
from pyproj import Transformer
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import lidar as L

E0, E1, N0, N1 = 199600, 210600, 629000, 642600          # obszar, m (obrys jest w środku)
KR, PZ, PM, KG, CH = 10, 1.5, 10 / 3, 5, 1000            # siatka, zdjęcie, mapa, raster drzewostanów, porcja drzew [m]
KT, KS = 512, 1                                          # kafel dokładnej rzeźby i jego krok [m]
ROKI = ('2019', '2022')                                  # NMT: późniejszy na liście wygrywa (oba naloty wczesną wiosną, bez liści)
WE = (202400, 634400, 3000 * 1.8, 5400)                  # dokładniejsza tekstura wokół singli: E, N, bok, bok
Image.MAX_IMAGE_PIXELS = None
SZ, WY = E1 - E0, N1 - N0
GAT = {'SO': 0, 'ŚW': 1, 'MD': 1, 'DG': 1, 'JD': 1, 'BRZ': 3, 'TP': 3, 'OS': 3}     # 0 sosna, 1 stożkowe, 2 liściaste, 3 brzoza i topola


def pole(kat, typ):
    A = np.full((WY, SZ), np.nan, np.float32)
    for p in sorted(glob.glob(f'{kat}/{typ}_*.npz'), key=lambda p: (ROKI.index(p[-8:-4]) if typ == 'nmt' else 0, p)):
        q = np.load(p); a, k = q['A'] / 100, float(q['k'])
        if k < .9:                                       # 0,5 m → 1 m; korony bierzemy z maksimum
            h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2; a = a[:h, :w].reshape(h // 2, 2, w // 2, 2); a = np.fmax.reduce(np.fmax.reduce(a, 3), 1)
        i, j = round(float(q['e']) - E0), round(N1 - float(q['n'])); y0, x0 = max(0, j), max(0, i); b = a[y0 - j:, x0 - i:]; b = b[:max(0, WY - y0), :max(0, SZ - x0)]
        w = A[y0:y0 + b.shape[0], x0:x0 + b.shape[1]]; w[:] = np.where(np.isfinite(b), b, w)
    return A


def warstwa(kat, w, *pola):
    for p in glob.glob(f'{kat}/*/**/*{w}.shp', recursive=True):
        r = shapefile.Reader(p, encoding='utf-8')
        for q in r.iterShapeRecords(fields=list(pola) or None, bbox=[E0, N0, E1, N1]):
            c = list(getattr(q.shape, 'parts', None) or [0]) + [len(q.shape.points)]; yield [q.shape.points[a:b] for a, b in zip(c, c[1:])], q.record


def maska(k=1):
    im = Image.new('L', (int(SZ / k), int(WY / k))); d = ImageDraw.Draw(im); return im, d, lambda P: [((x - E0) / k, (N1 - y) / k) for x, y in P]


def zapisz(a, p, q=80): Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(p, quality=q, method=6)


def kafel(plik): return L.czytaj_kafel(plik)[0]


def rzezba(A, wobr, cel):
    """Kafle 512 m, wysokość co KS m z dokładnością 1 cm, z jednym oczkiem zapasu dookoła."""
    os.makedirs(f'{cel}/r', exist_ok=True); [os.remove(q) for q in glob.glob(f'{cel}/r/*.bin')]; B = nd.gaussian_filter(A, .45 * KS); kr = nd.binary_dilation(wobr, iterations=5); LR = []; q = KT // KS + 3
    for i in range(E0 // KT, E1 // KT + 1):
        for j in range(N0 // KT, N1 // KT + 1):
            m = kr[max(0, (N1 - (j + 1) * KT) // KR):max(0, (N1 - j * KT) // KR + 1), max(0, (i * KT - E0) // KR):max(0, ((i + 1) * KT - E0) // KR + 1)]
            if not m.any(): continue
            r = np.clip(N1 - (j + 1) * KT + (np.arange(q) - 1) * KS, 1, WY - 1); c = np.clip(i * KT - E0 + (np.arange(q) - 1) * KS, 1, SZ - 1)
            Z = np.round((B[np.ix_(r - 1, c - 1)] + B[np.ix_(r, c - 1)] + B[np.ix_(r - 1, c)] + B[np.ix_(r, c)]) / 4 * 100).astype(int); D = np.diff(np.diff(np.pad(Z, ((1, 0), (1, 0))), axis=0), axis=1).astype('<i2').tobytes()
            open(f'{cel}/r/{i}_{j}.bin', 'wb').write(gzip.compress(D[::2] + D[1::2], 9, mtime=0)); LR.append(f'{i}_{j}')
    return LR


def teren(ark, obr):
    """NMT co 1 m bez dziur, wygładzony obrys i maska obrysu co 10 m."""
    O = np.load(obr); x = np.r_[O[-3:], O, O[:3]]; t = np.arange(len(x)); tt = np.arange(3, 3 + len(O), 1 / 8); O = np.c_[[nd.gaussian_filter1d(np.interp(tt, t, x[:, c]), 6, mode='wrap') for c in (0, 1)]].T
    im, d, px = maska(KR); d.polygon(px(O), fill=255); wobr = np.asarray(im) > 0
    A = pole(ark, 'nmt'); im, d, px = maska(1); d.polygon(px(O), fill=255); wew = np.asarray(im) > 0; luki = np.mean(~np.isfinite(A[wew])); print('NMT: luki w obrysie %.3f%%' % (100 * luki), flush=True)
    if luki > .002: sys.exit('Brakuje arkuszy terenu w obrysie. Nie robię mapy, bo w dziurach wyszłyby zmyślone paski.')
    m = nd.zoom(A[::4, ::4], 1, order=0); q = nd.distance_transform_edt(~np.isfinite(m), return_distances=False, return_indices=True); m = m[tuple(q)]; return np.where(np.isfinite(A), A, np.repeat(np.repeat(m, 4, 0), 4, 1)[:WY, :SZ]), O, wobr


def main():
    if sys.argv[1] == '--rzezba': A, _, wobr = teren(sys.argv[2], sys.argv[3]); return print('kafli rzeźby', len(rzezba(A, wobr, sys.argv[4])))
    ark, obr, bdl, bdot, miejsca, cel = sys.argv[1:]; M = json.load(open(miejsca, encoding='utf-8'))
    A, O, wobr = teren(ark, obr)
    # wysokości co 10 m
    G = nd.gaussian_filter(A, 2.5); nx, nz = SZ // KR + 1, WY // KR + 1; yy, xx = np.meshgrid(np.minimum(np.arange(nz) * KR, WY - 1), np.minimum(np.arange(nx) * KR, SZ - 1), indexing='ij'); W = np.round(G[yy, xx] * 100).astype(np.int64)
    dl = nd.binary_dilation(np.pad(wobr, ((0, 1), (0, 1)), mode='edge'), iterations=4); W[~dl] = 0; dd = np.diff(np.c_[np.zeros((nz, 1), np.int64), W], axis=1); dd[1:, 0] = np.diff(W[:, 0]); open(f'{cel}/przeglad.bin', 'wb').write(gzip.compress(dd.astype('<i2').tobytes(), 9, mtime=0)); del G
    LR = rzezba(A, wobr, cel); print('kafli rzeźby', len(LR), flush=True)
    # woda, budynki, linie wysokiego napięcia
    im, d, px = maska(1); [d.polygon(px(r), fill=255 if k == 0 else 0) for P, _ in warstwa(bdot, 'PTWP_A') for k, r in enumerate(P)]; woda = np.asarray(im)
    BU = [(P[0], r) for P, r in warstwa(bdot, 'BUBD_A', 'FUNOGBUD')]; im, d, px = maska(1); [d.polygon(px(P), fill=255, outline=255) for P, _ in BU]
    for P, r in warstwa(bdot, 'SULN_L', 'RODZAJ'):
        if 'rednie' not in r['RODZAJ'] and 'niskie' not in r['RODZAJ']: [d.line(px(q), fill=255, width=34) for q in P]
    zab = nd.binary_dilation(np.asarray(im) > 0, iterations=2) | (woda > 0)
    # zdjęcie 1,5 m
    pl = f'{ark}/zdjecie.npy'
    if os.path.exists(pl): F = np.load(pl)
    else:
        F = np.zeros((int(WY / PZ) + 1, int(SZ / PZ) + 1, 3), np.uint8); b = 1200
        def wez(z):
            e, n = z
            for i in range(12):                          # przeciążony serwer oddaje biały kwadrat zamiast błędu
                q = L.zdjecie(e, n, b, int(b / PZ), 'StandardResolution')
                if q is not None and (q.min(2) > 251).mean() < .3: break
                time.sleep(2 + 2 * i)
            return z, q
        with ThreadPoolExecutor(3) as pool:
            for (e, n), q in pool.map(wez, [(e, n) for e in range(E0, E1, b) for n in range(N1, N0, -b)]):
                if q is None or (q.min(2) > 251).mean() > .3: print('brak zdjęcia', e, n); continue
                y, x = int((N1 - n) / PZ), int((e - E0) / PZ); w = F[y:y + q.shape[0], x:x + q.shape[1]]; w[:] = q[:w.shape[0], :w.shape[1]]
        np.save(pl, F)
    print('zdjęcie', F.shape, flush=True)
    # tekstury: spadki, drobne formy i woda (osobno, w szarości, żeby kompresja ich nie rozmyła) oraz zdjęcia
    def siatka(e, n1, sx, sy, p): return np.meshgrid((np.arange(round(sy / p)) + .5) * p + N1 - n1, (np.arange(round(sx / p)) + .5) * p + e - E0, indexing='ij')
    g = siatka(E0, N1, SZ, WY, PM); Rz = nd.map_coordinates(nd.gaussian_filter(A, 1.3), g, order=1, mode='nearest'); gy, gx = np.gradient(Rz, PM); n = np.sqrt(1 + gx ** 2 + gy ** 2)
    zapisz(127.5 - gx / n * 180, f'{cel}/n-x.webp', 86); zapisz(127.5 - gy / n * 180, f'{cel}/n-z.webp', 86); zapisz(127.5 + (Rz - nd.gaussian_filter(Rz, 14 / PM)) * 80, f'{cel}/n-f.webp', 84); zapisz(nd.map_coordinates(nd.uniform_filter(woda.astype(np.float32), 3), g, order=1), f'{cel}/n-w.webp', 80); del Rz, gx, gy, n
    def foto(naz, e, n1, sx, sy, p):
        g = siatka(e, n1, sx, sy, p); ff = F.astype(np.float32) if p < 2 else nd.uniform_filter(F.astype(np.float32), (2, 2, 1)); Z = np.stack([nd.map_coordinates(ff[..., c], [g[0] / PZ, g[1] / PZ], order=1, mode='nearest') for c in range(3)], -1); j = Z.mean(2, keepdims=True)
        Z = np.clip((j + (Z - j) * 1.15) * 1.22 + 12, 0, 255); c = np.clip(1.25 - j / 150, 0, 1); zapisz(Z * (1 - c) + (Z * (1.12, 1.03, .66) + (8, 6, 0)) * c, f'{cel}/{naz}.webp', 74)     # ciemny las jest na zdjęciu niebieskawy
    foto('mapa-zdjecie', E0, N1, SZ, WY, PM); foto('blisko-zdjecie', WE[0], WE[1] + WE[3], WE[2], WE[3], 1.5)
    # kolory drzew w kaflach lidar.py z tego samego zdjęcia, żeby z bliska i z daleka las był taki sam
    for p in glob.glob(f'{cel}/*_*.bin'):
        i, j = map(int, os.path.basename(p)[:-4].split('_')); _, o, b = L.czytaj_kafel(p); o += 256; D = np.frombuffer(b[o:], np.dtype([('x', '<u2'), ('y', '<u2'), ('h', 'u1'), ('r', 'u1'), ('c', 'u1', 3)])).copy()
        x, y = ((i * 64 + D['x'] / 100 - E0) / PZ).astype(int), ((N1 - (j + 1) * 64 + D['y'] / 100) / PZ).astype(int); D['c'] = F[y, x]; open(p, 'wb').write(gzip.compress(b[:o] + D.tobytes(), 9, mtime=0))
    # drzewostany z BDL
    T = Transformer.from_crs(4326, 2180, always_xy=True); im = Image.new('I', (SZ // KG, WY // KG)); d = ImageDraw.Draw(im); px = lambda P: [((x - E0) / KG, (N1 - y) / KG) for x, y in P]; LS = []; rok = 0
    for f in json.load(open(bdl)):
        p, g = f['properties'], f['geometry']; adr = p['adr_for'].split('-'); rok = max(rok, p['a_year']); nr = (adr[4].strip() + adr[5].strip()); LS.append([nr, p['species_cd'] or '', p['spec_age'] or 0, p['site_type'] or ''])
        for P in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
            e, n = T.transform(*np.array(P[0])[:, :2].T); d.polygon(px(zip(e, n)), fill=len(LS))
    R = np.asarray(im).astype('<u2'); R[woda[KG // 2::KG, KG // 2::KG][:R.shape[0], :R.shape[1]] > 0] = 65535; open(f'{cel}/drzewostany.bin', 'wb').write(gzip.compress(R.tobytes(), 9, mtime=0)); json.dump({'rok': rok, 'krok': KG, 'nx': R.shape[1], 'nz': R.shape[0], 'lista': LS}, open(f'{cel}/drzewostany.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # korony: model pokrycia minus teren
    V = pole(ark, 'nmpt'); print('NMPT: luki w obrysie %.2f%%' % (100 * np.mean(~np.isfinite(V[wew]))), flush=True); H = np.clip(np.nan_to_num(V - A), 0, 45); H0 = H.copy(); H[zab] = 0; H[~wew] = 0; rng = np.random.default_rng(7); kaw, KOL = [], [[] for _ in range(8)]
    kw = lambda c: (c[..., 0].astype(int) >> 3 << 11) | (c[..., 1].astype(int) >> 2 << 5) | (c[..., 2].astype(int) >> 3)
    for cj in range(math.ceil(WY / CH)):
        for ci in range(math.ceil(SZ / CH)):
            mg = 12; y0, x0 = max(0, cj * CH - mg), max(0, ci * CH - mg); h = H[y0:(cj + 1) * CH + mg, x0:(ci + 1) * CH + mg]
            if h.max() < 5: continue
            S = nd.gaussian_filter(h, .8); h = nd.maximum_filter(h, 3); W = []
            for lo, hi, r in ((5, 12, 1.5), (12, 20, 2), (20, 46, 2.6)):
                k = math.ceil(r); a, b = np.ogrid[-k:k + 1, -k:k + 1]; mx = nd.maximum_filter(S, footprint=a * a + b * b <= r * r); W.append(np.argwhere((S == mx) & (S >= lo * .85) & (S < hi)))
            P = np.concatenate(W).astype(float); 
            if len(P) < 3: continue
            zz = h[P[:, 0].astype(int), P[:, 1].astype(int)]; dd = cKDTree(P).query(P, k=min(5, len(P)))[0][:, 1:]; r = np.clip(dd.mean(1) * .55, 1, np.maximum(1.2, zz * .24)); P += rng.random(P.shape); yk, xk = P[:, 0] + y0 - cj * CH, P[:, 1] + x0 - ci * CH; ok = (yk >= 0) & (yk < CH) & (xk >= 0) & (xk < CH) & (zz >= 5)
            i = np.flatnonzero(ok); rng.shuffle(i); X, Y = np.round(xk[i] * 5).astype(int), np.round(yk[i] * 5).astype(int); c = F[np.minimum(((yk[i] + cj * CH) / PZ).astype(int), F.shape[0] - 1), np.minimum(((xk[i] + ci * CH) / PZ).astype(int), F.shape[1] - 1)]; c = kw(c)
            for a, b in zip(KOL, (X >> 8, X & 255, Y >> 8, Y & 255, np.clip(zz[i] * 5, 0, 255).astype(int), np.round(r[i] * 20).astype(int), c >> 8, c & 255)): a.append(b.astype(np.uint8))
            kaw.append([ci, cj, len(i)])
    open(f'{cel}/drzewa.bin', 'wb').write(gzip.compress(b''.join(np.concatenate(k).tobytes() for k in KOL), 9, mtime=0)); nd_ = sum(k[2] for k in kaw); print('drzew', nd_, flush=True)
    # budynki: obrys z BDOT, wysokość okapu i kalenicy z lasera, kolor dachu ze zdjęcia
    B = []
    for P, r in BU:
        P = np.array(P[:-1]); c = P.mean(0)
        if not (E0 + 5 < c[0] < E1 - 5 and N0 + 5 < c[1] < N1 - 5) or not wew[int(N1 - c[1]), int(c[0] - E0)]: continue
        q = [P[0]]
        for k in range(1, len(P)):                       # bez drobnych ząbków
            a, b, z = q[-1], P[k], P[(k + 1) % len(P)]; u = z - a; l = np.hypot(*u)
            if np.hypot(*(b - a)) > .6 and (l < .01 or abs(u[0] * (b - a)[1] - u[1] * (b - a)[0]) / l > .35): q.append(b)
        P = np.array(q)
        if len(P) < 3 or len(P) > 250: continue
        lo, hi = np.floor(P.min(0)).astype(int), np.ceil(P.max(0)).astype(int) + 1; im = Image.new('L', (hi[0] - lo[0], hi[1] - lo[1])); ImageDraw.Draw(im).polygon([(x - lo[0], hi[1] - y) for x, y in P], fill=1); m = np.asarray(im) > 0; y0, x0 = N1 - hi[1], lo[0] - E0
        if y0 < 0 or x0 < 0: continue
        w = H0[y0:y0 + m.shape[0], x0:x0 + m.shape[1]]; m = m[:w.shape[0], :w.shape[1]]
        if m.sum() < 12: continue
        z = w[m]; z = z[z > 1.5]
        if len(z) < 8: continue
        ok, ka = np.percentile(z, 15), np.percentile(z, 90); pole_ = m.sum(); spad = pole_ < 450 and ka - ok > 1.2; ok, ka = (ok, ka + .3) if spad else (np.median(z),) * 2
        f = F[int(y0 / PZ):int((y0 + m.shape[0]) / PZ) + 1, int(x0 / PZ):int((x0 + m.shape[1]) / PZ) + 1].reshape(-1, 3); B.append((P, ok, ka, kw(np.median(f, 0)[None])[0]))
    nv = np.array([len(b[0]) for b in B], 'u1'); C = np.array([b[0][0] for b in B]); X0 = np.round((C - (E0, N0)) * 10).astype('<i4'); dx = [np.round((b[0][1:] - b[0][0]) * 10).astype('<i2') for b in B]; dx = np.concatenate(dx)
    open(f'{cel}/budynki.bin', 'wb').write(gzip.compress(struct.pack('<II', len(B), len(dx)) + X0[:, 0].tobytes() + X0[:, 1].tobytes() + dx[:, 0].tobytes() + dx[:, 1].tobytes() + np.array([b[3] for b in B], '<u2').tobytes() + nv.tobytes() + np.clip([b[1] * 4 for b in B], 6, 255).astype('u1').tobytes() + np.clip([b[2] * 4 for b in B], 6, 255).astype('u1').tobytes(), 9, mtime=0)); print('budynków', len(B), flush=True)
    # nazwy miejscowości
    Nz = {}
    for P, r in warstwa(bdot, 'ADMS_P', 'NAZWA', 'RODZAJ', 'LMIESZKANC'):
        e, n = P[0][0] if P else (0, 0)
        if E0 < e < E1 and N0 < n < N1 and wew[int(N1 - n), int(e - E0)]: Nz.setdefault(r['NAZWA'], [r['NAZWA'], round(e), round(n), r['RODZAJ'], r['LMIESZKANC'] or 0])
    # profil singla co 5 m; z kafli 0,5 m, a gdzie ich brak z NMT
    kaf = {tuple(map(int, os.path.basename(p)[:-4].split('_'))): kafel(p) for p in glob.glob(f'{cel}/*_*.bin')}; roz = [np.median(H.reshape(64, len(H) // 64, 64, len(H) // 64).mean((1, 3)) - A[int(N1 - (j + 1) * 64):int(N1 - j * 64), i * 64 - E0:i * 64 - E0 + 64]) for (i, j), H in kaf.items()]; print('różnica kafli i NMT: mediana %.3f m, najw. %.3f' % (np.median(roz), np.max(np.abs(roz))))
    def wys(e, n):
        k = (math.floor(e / 64), math.floor(n / 64)); H = kaf.get(k); q = len(H) if H is not None else 0; return H[min(q - 1, int(((k[1] + 1) * 64 - n) * q / 64)), min(q - 1, int((e - k[0] * 64) * q / 64))] if q else A[int(N1 - n), int(e - E0)]
    prof = []
    for s in M['single']:
        P = np.array([L.puwg(*q) for q in s['wsp']]); d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; x = np.arange(0, d[-1] + .01, 5); e, n = np.interp(x, d, P[:, 0]), np.interp(x, d, P[:, 1])
        z = nd.gaussian_filter1d(np.array([wys(a, b) for a, b in zip(e, n)]), 1.6, mode='nearest'); dz = np.diff(z); prof.append({'nazwa': s['nazwa'], 'rodzaj': s['rodzaj'], 'dl': round(float(d[-1])), 'wGore': round(float(dz[dz > 0].sum())), 'wDol': round(float(-dz[dz < 0].sum())), 'z': [round(float(q), 1) for q in z]})
    json.dump({'E0': E0, 'N1': N1, 'krok': KR, 'nx': nx, 'nz': nz, 'bokX': SZ, 'bokZ': WY, 'drzew': nd_, 'porcja': CH, 'porcje': kaw, 'budynkow': len(B), 'blisko': [WE[0], WE[1] + WE[3], WE[2], WE[3]], 'obrys': [[round(a), round(b)] for a, b in O], 'nazwy': list(Nz.values()), 'rzezba': {'kafel': KT, 'krok': KS, 'lista': LR}, 'profil': prof}, open(f'{cel}/przeglad.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(list(Nz)); print({os.path.basename(f): os.path.getsize(f) // 1024 for f in glob.glob(f'{cel}/*') if '_' not in os.path.basename(f)}, 'kB')


if __name__ == '__main__': main()
