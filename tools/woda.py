"""Dokąd spływa woda: powierzchnia zlewni każdego oczka 2 m, z NMT 1 m.
Użycie: python woda.py katalog_arkuszy public/tor/dane/las
Wynik: woda.webp (bezstratny, wartość = (log10(m2) - 0,5) * 45, zero poniżej 200 m2) i wpis "woda" w przeglad.json.
Metoda: zalanie bezodpływowych dołków kolejką priorytetową, potem rozdział spływu na niższych sąsiadów wagą spadek^3.
Nie wie o przepustach pod drogami i o wsiąkaniu, więc pokazuje, gdzie woda MA dokąd iść, nie ile jej będzie.
"""
import sys, json, heapq, importlib.util, os
import numpy as np
import scipy.ndimage as nd
from numba import njit
from PIL import Image
sp = importlib.util.spec_from_file_location('m', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'las-mapa.py')); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
K, ZAP = 2, 900                                      # oczko i zapas dookoła wyniku [m]


@njit
def zalej(Z):
    h, w = Z.shape; F = Z.copy(); byl = np.zeros((h, w), np.uint8); kol = np.empty(h * w, np.int32); rodz = np.full(h * w, -1, np.int32); n = 0; q = [(Z[0, 0], 0)]; byl[0, 0] = 1
    for r in range(h):
        for c in range(w):
            if (r in (0, h - 1) or c in (0, w - 1)) and not byl[r, c]: byl[r, c] = 1; heapq.heappush(q, (Z[r, c], r * w + c))
    while q:
        z, k = heapq.heappop(q); kol[n] = k; n += 1; r, c = k // w, k % w
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                a, b = r + dr, c + dc
                if 0 <= a < h and 0 <= b < w and not byl[a, b]:
                    byl[a, b] = 1; F[a, b] = max(Z[a, b], z + 1e-4); rodz[a * w + b] = k; heapq.heappush(q, (F[a, b], a * w + b))
    return F, kol, rodz


@njit
def splyw(F, kol, rodz, pole):
    h, w = F.shape; A = np.full((h, w), pole)
    for i in range(len(kol) - 1, -1, -1):
        k = kol[i]; r, c = k // w, k % w; s = 0.0
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                a, b = r + dr, c + dc
                if (dr or dc) and 0 <= a < h and 0 <= b < w and F[a, b] < F[r, c]: s += ((F[r, c] - F[a, b]) / np.sqrt(dr * dr + dc * dc)) ** 3
        if s > 1e-10:
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    a, b = r + dr, c + dc
                    if (dr or dc) and 0 <= a < h and 0 <= b < w and F[a, b] < F[r, c]: A[a, b] += A[r, c] * ((F[r, c] - F[a, b]) / np.sqrt(dr * dr + dc * dc)) ** 3 / s
        elif rodz[k] >= 0: A[rodz[k] // w, rodz[k] % w] += A[r, c]
    return A


if __name__ == '__main__':
    ark, cel = sys.argv[1:]; A = m.pole(ark, 'nmt'); e, n, bx, bz = map(int, m.WE)
    y0, y1, x0, x1 = m.N1 - (n + bz) - ZAP, m.N1 - n + ZAP, e - ZAP - m.E0, e + bx + ZAP - m.E0; y0, x0 = max(0, y0), max(0, x0); Z = A[y0:y1, x0:x1]; Z = Z[:Z.shape[0] // K * K, :Z.shape[1] // K * K]
    br = ~np.isfinite(Z); print('luki %.2f%%' % (100 * br.mean())); Z = Z[tuple(nd.distance_transform_edt(br, return_distances=False, return_indices=True))] if br.any() else Z
    Z = nd.gaussian_filter(Z, .7).reshape(Z.shape[0] // K, K, Z.shape[1] // K, K).mean((1, 3)).astype(np.float64)
    F, kol, rodz = zalej(Z); W = splyw(F, kol, rodz, float(K * K)); r, c = (m.N1 - n - bz - y0) // K, (e - m.E0 - x0) // K; W = W[r:r + bz // K, c:c + bx // K]
    V = np.where(W < 200, 0, np.clip((np.log10(np.maximum(W, 1)) - .5) * 45, 0, 255)).round().astype('u1'); Image.fromarray(V).save(f'{cel}/woda.webp', lossless=True, method=6)
    j = json.load(open(f'{cel}/przeglad.json', encoding='utf-8')); j['woda'] = [e, n + bz, bx, bz, K]; json.dump(j, open(f'{cel}/przeglad.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('woda.webp', V.shape, os.path.getsize(f'{cel}/woda.webp') // 1024, 'kB; ponad 1000 m2: %.1f%%, ponad 1 ha: %.1f%%' % (100 * (W > 1000).mean(), 100 * (W > 1e4).mean())); Image.fromarray(255 - V).save(os.path.join(ark, '..', 'woda.png'))
