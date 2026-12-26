#!/usr/bin/env python3
"""Zdjęcie lotnicze bez liści na teren Lasu 3D: ortofotomapa GUGiK z 30 marca 2021 (piksel 5 cm).
Uwaga: TIME=2022 w usłudze znaczy "stan na 1 stycznia 2022". Nalot z 24 marca 2022 (dzień lasera) to TIME=2023, ale jest ciemniejszy i ma łaty.

python tools/foto.py public/tor/dane/las katalog_roboczy
Robi: f/i_j.webp (kafle 64 m, 12,5 cm), fr/i_j.webp (kafle 512 m, 50 cm) i mapa-wiosna.webp (cały obszar, 3 m).
Północny zachód ma w tym serwisie zdjęcie z marca 2020 (25 cm), niebieskawe: kolory są dopasowane do reszty. Gotowe pliki zostają."""
import io, json, math, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from obszar import TEREN
from PIL import Image, ImageDraw

ADR = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolutionTime?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=Raster&STYLES=&CRS=EPSG:2180&FORMAT=image/jpeg&TIME=2022-01-01T00:00:00.000%2B01:00'
SKALA = {}


def wez(e, n, b, px):
    """Kwadrat o boku b m, lewy dolny róg (e, n), północ u góry. Przeciążony serwer oddaje biały obraz zamiast błędu, więc powtarzamy."""
    for i in range(10):
        try:
            q = np.asarray(Image.open(io.BytesIO(subprocess.run(['curl', '-sSf', '-m', '120', '-A', 'las3d-map-tool/1.0', f'{ADR}&BBOX={n},{e},{n + b},{e + b}&WIDTH={px}&HEIGHT={px}'], capture_output=True, check=True).stdout)).convert('RGB'))
            if (q.min(2) > 251).mean() < .4: return q
        except Exception: pass
        time.sleep(2 + 2 * i)
    print('brak zdjęcia', e, n, b, flush=True); return None


# zasięg starszego zdjęcia: arkusze bez nalotu z 2021 r. (skorowidz GUGiK), a dalej prostokąty do porównania kolorów (E0, N1, E1, N0): stare i nowe zdjęcie tuż obok siebie
STARE, PROBY = {
    'las': ([[(204044, 640039), (203899, 637725), (203753, 635410), (201683, 635540), (199613, 635672), (195000, 635970), (195000, 645000), (202269, 644800), (202123, 642485), (201976, 640170)]],
            ((202400, 638400, 203600, 635900), (204300, 638400, 205000, 637000))),
    'bukowa': ([[(200367, 614706), (204526, 614445), (208685, 614188), (212844, 613935), (217004, 613685), (223243, 613317), (222569, 601741), (199637, 603131)], [(206605, 614316), (206748, 616631), (210906, 616376), (215063, 616124), (214924, 613809), (210765, 614061)], [(219358, 618192), (219495, 620507), (223648, 620263), (223513, 617948)]],
               ((207000, 616450, 211300, 615700), (207000, 617500, 211300, 616750)))}[TEREN]


def wyrownaj(q, e, n, b):
    q = q.astype('f4'); h = q.shape[0]
    if any(min(x for x, _ in S) < e + b and max(x for x, _ in S) > e and min(y for _, y in S) < n + b and max(y for _, y in S) > n for S in STARE):
        m = Image.new('L', (h, h)); d = ImageDraw.Draw(m); [d.polygon([((x - e) * h / b, (n + b - y) * h / b) for x, y in S], fill=255) for S in STARE]; w = np.asarray(m, 'f4')[..., None] / 255; q = q * (1 - w) + ((q - SKALA['z'][0]) * SKALA['z'][1] + SKALA['z'][2]) * w
    j = q.mean(2, keepdims=True); return np.clip((j + (q - j) * 1.12) * 1.16 + 4, 0, 255).astype('u1')


def zapisz(q, plik, jakosc): Image.fromarray(q).save(plik + '.tmp', 'WEBP', quality=jakosc, method=6); os.replace(plik + '.tmp', plik)


def main(las, rob):
    P = json.load(open(f'{las}/przeglad.json')); E0, N1, SZ, WY = P['E0'], P['N1'], P['bokX'], P['bokZ']; [os.makedirs(d, exist_ok=True) for d in (rob, f'{las}/f', f'{las}/fr')]
    # cały obszar: 3 m, i z niego dopasowanie kolorów starszego zdjęcia
    pl = f'{rob}/calosc.npy'; B = 1536; px = 512; nx, ny = math.ceil(SZ / B), math.ceil(WY / B)
    if os.path.exists(pl): C = np.load(pl)
    else:
        C = np.zeros((ny * px, nx * px, 3), 'u1'); cale = True
        with ThreadPoolExecutor(4) as p:
            for (i, j), q in p.map(lambda t: (t, wez(E0 + t[0] * B, N1 - (t[1] + 1) * B, B, px)), [(i, j) for i in range(nx) for j in range(ny)]):
                if q is None: cale = False
                else: C[j * px:(j + 1) * px, i * px:(i + 1) * px] = q
        if cale: np.save(pl, C)                          # z dziurami nie zapisujemy, następne uruchomienie spróbuje jeszcze raz
    f = lambda e0, n1, e1, n0: C[int((N1 - n1) / 3):int((N1 - n0) / 3), int((e0 - E0) / 3):int((e1 - E0) / 3)].reshape(-1, 3).astype('f4')
    a, b = map(lambda r: f(*r), PROBY); SKALA.update(z=(a.mean(0), b.std(0) / a.std(0), b.mean(0))); print(SKALA, flush=True)
    W = np.vstack([np.hstack([wyrownaj(C[j * px:(j + 1) * px, i * px:(i + 1) * px], E0 + i * B, N1 - (j + 1) * B, B) for i in range(nx)]) for j in range(ny)])[:round(WY / 3), :round(SZ / 3)]; zapisz(W, f'{las}/mapa-wiosna.webp', 72); print('całość', W.shape, flush=True)
    # kafle 64 m, pobierane kwadratami 256 m z zapasem 2 px z każdej strony, żeby na styku nie było kreski
    K = {}
    for k in json.load(open(f'{las}/index.json'))['kafle']:
        i, j = map(int, k.split('_'))
        if not os.path.exists(f'{las}/f/{k}.webp'): K.setdefault((i // 4, j // 4), []).append((i, j))
    def blok(t):
        (bi, bj), l = t; q = wez(bi * 256, bj * 256, 256, 2048)
        if q is None: return
        q = wyrownaj(q, bi * 256, bj * 256, 256)
        for i, j in l: y, x = (3 - (j - bj * 4)) * 512, (i - bi * 4) * 512; zapisz(q[y:y + 512, x:x + 512], f'{las}/f/{i}_{j}.webp', 52)
    def duzy(k):
        i, j = map(int, k.split('_')); q = wez(i * 512, j * 512, 512, 1024)
        if q is not None: zapisz(wyrownaj(q, i * 512, j * 512, 512), f'{las}/fr/{k}.webp', 50)
    with ThreadPoolExecutor(4) as p:
        for n, _ in enumerate(p.map(blok, K.items())):
            if n % 40 == 0: print('bloki', n, '/', len(K), flush=True)
        D = [f[:-4] for f in os.listdir(f'{las}/r') if f.endswith('.bin') and not os.path.exists(f'{las}/fr/{f[:-4]}.webp')]
        for n, _ in enumerate(p.map(duzy, D)):
            if n % 60 == 0: print('duże', n, '/', len(D), flush=True)
    for d in ('f', 'fr'): L = os.listdir(f'{las}/{d}'); print(d, len(L), round(sum(os.path.getsize(f'{las}/{d}/{x}') for x in L) / 1e6, 1), 'MB')


if __name__ == '__main__': main(*sys.argv[1:])
