#!/usr/bin/env python3
"""Bike Park Warszewo dokładniej: osie tras w rynienkach widocznych z lasera i bandy wycięte przez filtr gruntu.

python tools/bikepark.py osie  katalog_z_laz        dopisuje „os” do tras w public/tor/dane/miejsca.json
python tools/bikepark.py bandy katalog_z_laz        poprawia kafle LS2 w public/tor/dane/las (po rzezba25.py)

Puszczać po dane-stowarzyszenia.py (tamto pisze miejsca.json od nowa, bez osi).
Tablica Bike Parku ma błąd do kilkunastu metrów. Punkty pośrednie poniżej wskazano ręcznie na cieniowanej rzeźbie z 2022 r.,
a program prowadzi między nimi linię dnem rynienki. Tras bez czytelnej rynienki nie ruszamy: zostają z tablicy.
Współrzędne w TRASY: oczka 0,25 m, x na wschód od X0, y na południe od Y1. „!” = odcinek po najeździe i stoliku, prosto przez punkty."""
import heapq, json, math, os, sys
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(__file__))
from lidar import puwg
from rzezba25 import KAFEL, loess, robota

X0, X1, Y0, Y1, K = 203670, 204100, 634600, 634970, .25; NX, NY = int((X1 - X0) / K), int((Y1 - Y0) / K)
DANE = os.path.join(os.path.dirname(__file__), '..', 'public', 'tor', 'dane')
GORA = [(815, 538), (775, 548), (762, 570), (768, 605), (776, 635), (790, 649), (828, 648), (845, 657), (850, 675), (850, 700), (862, 712), (880, 714)]
TRASY = {
    1: [[(815, 538), (760, 543), (700, 541), (640, 548), (590, 572), (556, 592), (540, 620), (534, 650), (545, 690), (555, 730), (553, 780), (564, 815), (578, 850), (590, 885), (600, 915), (612, 945), (622, 970), (655, 987), (687, 1008), (717, 1035), (750, 1060), (766, 1075), (805, 1125), (850, 1170), (890, 1190), (940, 1187), (975, 1172), (993, 1150)]],
    3: [[(850, 700), (862, 712), (880, 716), (892, 735), (889, 760), (887, 785), (897, 803), (915, 812), (932, 822), (936, 840), (930, 870), (915, 888), (900, 900), (893, 930), (890, 965), (893, 1000), (896, 1040), (897, 1085), (905, 1115)]],
    4: [GORA, '!', [(880, 714), (905, 703), (940, 700), (965, 706), (985, 711), (1010, 717), (1040, 722), (1080, 728), (1115, 745), (1147, 765)]],
    5: [[(815, 538), (835, 552), (855, 580), (872, 610), (890, 638), (915, 650), (945, 643), (975, 640), (1005, 640), (1040, 630), (1075, 623), (1090, 608), (1105, 600)]],
    6: [[(1147, 765), (1155, 800), (1160, 830), (1170, 860), (1180, 900), (1196, 930), (1210, 965), (1225, 1008), (1242, 1038), (1258, 1070), (1290, 1105), (1320, 1142), (1345, 1190), (1360, 1220), (1420, 1253)]],
    9: [[(925, 880), (919, 900), (917, 918), (925, 938), (942, 948), (956, 962), (958, 985), (952, 1010), (945, 1040), (938, 1065), (935, 1085), (925, 1115)]],
    10: [[(1147, 765), (1120, 795), (1085, 840), (1060, 875), (1042, 900), (1020, 920), (1003, 942), (996, 970), (987, 1000), (980, 1025), (965, 1055), (935, 1095), (905, 1127)]],
    11: ['!', [(1147, 765), (1130, 800), (1110, 840), (1092, 880), (1082, 910), (1079, 950), (1083, 980), (1088, 1000), (1094, 1022), (1102, 1050), (1111, 1080), (1118, 1108), (1121, 1130), (1124, 1160), (1129, 1195), (1135, 1228), (1142, 1270), (1145, 1310), (1150, 1350), (1165, 1368), (1185, 1358), (1195, 1335), (1190, 1300), (1178, 1260), (1165, 1220), (1160, 1190)]],
    12: [[(1150, 870), (1158, 900), (1161, 940), (1160, 970), (1160, 1000), (1162, 1030), (1180, 1060), (1200, 1085), (1215, 1112), (1245, 1150), (1290, 1195), (1330, 1235), (1370, 1255)]],
    14: ['!', [(815, 538), (845, 548), (868, 560), (880, 577), (895, 598), (912, 610), (932, 619), (948, 627), (962, 631), (976, 630), (987, 622), (998, 614), (1012, 609), (1030, 598), (1060, 589), (1080, 581), (1092, 570), (1100, 558)]],
    15: [[(895, 515), (912, 517), (940, 519), (965, 521), (985, 530), (992, 518), (1003, 512), (1020, 512), (1040, 516), (1070, 507), (1110, 500)]]}
BEZ = {12: [1]}                             # odnogi tras z osią, których nie widać w terenie: zostają z tablicy
POMIN = [(886, 960)]                        # zwarty klocek obok trasy, nie wiadomo co to


def punkty(laz):
    import laspy
    o = []
    for f in sorted(os.listdir(laz)):
        if not (f.startswith('2022_') and f.endswith('.laz')): continue
        l = laspy.read(os.path.join(laz, f)); x, y = np.asarray(l.x), np.asarray(l.y); w = (x > X0 - 70) & (x < X1 + 70) & (y > Y0 - 70) & (y < Y1 + 70)
        o.append(np.c_[x[w], y[w], np.asarray(l.z)[w], np.asarray(l.classification)[w], (np.asarray(l.return_number) == np.asarray(l.number_of_returns))[w]])
    return np.vstack(o)


def oczka(): X, Y = np.meshgrid(X0 + (np.arange(NX) + .5) * K, Y1 - (np.arange(NY) + .5) * K); return np.c_[X.ravel(), Y.ravel()]


def rowki(H):
    """Siła rynienki: wklęsłość w poprzek w skali 0,45–1 m, ciągła na 8 m w jedną stronę."""
    R = np.zeros(H.shape); best = np.zeros(H.shape); L = 17
    for s in (.45, .7, 1.):
        g = nd.gaussian_filter(H, s / K); yy, yx = np.gradient(np.gradient(g, K, axis=0), K); xy, xx = np.gradient(np.gradient(g, K, axis=1), K)
        t = np.sqrt(((xx - yy) / 2) ** 2 + xy ** 2); R = np.maximum(R, np.clip((xx + yy) / 2 + t - abs((xx + yy) / 2 - t), 0, None) * s ** 1.2)
    for a in np.radians(np.arange(0, 180, 12)):
        w = np.zeros((2 * L + 1, 2 * L + 1))
        for u in np.linspace(-L, L, 4 * L): w[int(round(L - u * math.sin(a))), int(round(L + u * math.cos(a)))] = 1
        best = np.maximum(best, nd.convolve(np.minimum(R, .25), w / w.sum()))
    return best


def droga(KO, a, b, bok=6):
    """Najtańsza droga dnem rynienki, najdalej 1,5 m od odcinka a–b."""
    x0, x1, y0, y1 = min(a[0], b[0]) - 10, max(a[0], b[0]) + 11, min(a[1], b[1]) - 10, max(a[1], b[1]) + 11; Q = [(0, a, None)]; sk = {}; u = np.subtract(b, a); L = np.hypot(*u)
    while Q:
        c, p, z = heapq.heappop(Q)
        if p in sk: continue
        sk[p] = z
        if p == b: break
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                q = (p[0] + dx, p[1] + dy)
                if q in sk or not (x0 <= q[0] < x1 and y0 <= q[1] < y1): continue
                d = abs(u[0] * (q[1] - a[1]) - u[1] * (q[0] - a[0])) / L
                if d <= bok: heapq.heappush(Q, (c + math.hypot(dx, dy) * (KO[q[1], q[0]] + d * .6), q, p))
    o = []; p = b
    while p: o.append(p); p = sk[p]
    return o[::-1]


def os_trasy(R, czesci):
    KO = 1 / (.015 + np.clip(R, 0, .15)); o = []; wprost = False
    def dno(p, r=5):
        y, x = np.mgrid[-r:r + 1, -r:r + 1]; v = np.minimum(R[p[1] - r:p[1] + r + 1, p[0] - r:p[0] + r + 1], .15) - .004 * np.hypot(x, y); j, i = np.unravel_index(v.argmax(), v.shape)
        return (int(p[0] + i - r), int(p[1] + j - r)) if v.max() > .03 else p
    for w in czesci:
        if w == '!': wprost = True; continue
        if not wprost: w = [w[0]] + [dno(p) for p in w[1:-1]] + [w[-1]]
        if not o: o = [w[0]]
        for a, b in zip(w, w[1:]):
            if a != b: o += [b] if wprost else droga(KO, a, b)[1:]
        wprost = False
    o = np.array(o, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(o, axis=0).T))]; s = np.linspace(0, d[-1], int(d[-1] / 2) + 1); o = np.c_[np.interp(s, d, o[:, 0]), np.interp(s, d, o[:, 1])]
    k = np.vstack([2 * o[0] - o[1:13][::-1], o, 2 * o[-1] - o[-13:-1][::-1]]); return nd.gaussian_filter1d(k, 3, axis=0)[12:-12]


def geo(E, N):
    """Odwrotność puwg: kilka kroków Newtona."""
    la, lo = 53.46, 14.54
    for _ in range(8):
        e, n = puwg(la, lo); a, b = puwg(la + 1e-5, lo), puwg(la, lo + 1e-5); J = np.array([[a[0] - e, b[0] - e], [a[1] - n, b[1] - n]]) / 1e-5; d = np.linalg.solve(J, [E - e, N - n]); la += d[0]; lo += d[1]
    return [round(float(la), 7), round(float(lo), 7)]


def osie(laz):
    P = punkty(laz); H = loess(P[P[:, 3] == 2][:, :3], oczka()).reshape(NY, NX); R = rowki(H); plik = f'{DANE}/miejsca.json'; M = json.load(open(plik, encoding='utf-8')); B = M['miejsca']['bikepark']
    for t in B['trasy']:
        nr = int(t['nazwa'].split('.')[0]); t.pop('os', None); t.pop('bez', None)
        if nr not in TRASY: continue
        o = os_trasy(R, TRASY[nr]); q = o[::2] if len(o) % 2 else np.vstack([o[::2], o[-1:]]); t['os'] = [geo(X0 + (x + .5) * K, Y1 - (y + .5) * K) for x, y in q]
        if nr in BEZ: t['bez'] = BEZ[nr]
        print(t['nazwa'], round(len(o) * .5), 'm, rynienka na', round(100 * float((nd.map_coordinates(R, [o[:, 1], o[:, 0]], order=1) > .03).mean())), '% długości')
    B['uwaga'] = 'Trasy 1, 3–6, 9–12, 14 i 15 ułożone w śladach widocznych w terenie, pozostałe z tablicy, z błędem do kilkunastu metrów.'
    json.dump(M, open(plik, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


def bandy(laz):
    """Filtr gruntu GUGiK wyciął czubki band i progi hopek. Wracają zwarte, gładkie skupiska ostatnich odbić (8 cm–1,3 m nad resztą), do 4 m od osi trasy."""
    P = punkty(laz); G = P[P[:, 3] == 2][:, :3]; w = (P[:, 0] > X0) & (P[:, 0] < X1) & (P[:, 1] > Y0) & (P[:, 1] < Y1); D = P[w]; H = loess(G, oczka()).reshape(NY, NX)
    T = cKDTree([puwg(*q) for t in json.load(open(f'{DANE}/miejsca.json', encoding='utf-8'))['miejsca']['bikepark']['trasy'] for q in t.get('os', [])])
    r = D[:, 2] - nd.map_coordinates(H, [(Y1 - D[:, 1]) / K - .5, (D[:, 0] - X0) / K - .5], order=1, mode='nearest'); mx, my = NX // 2, NY // 2; q = ((Y1 - D[:, 1]) / .5).astype(int) * mx + ((D[:, 0] - X0) / .5).astype(int); c = D[:, 3]
    gr = np.bincount(q[(c == 2) | ((c == 12) & (abs(r) < .08))], minlength=mx * my); v = (c != 2) & (r > .08) & (r < 1.6) & (D[:, 4] == 1); n = np.bincount(q[v], minlength=mx * my); m = np.bincount(q[v], r[v], minlength=mx * my) / np.maximum(n, 1)
    sd = np.sqrt(np.maximum(0, np.bincount(q[v], r[v] ** 2, minlength=mx * my) / np.maximum(n, 1) - m ** 2)); ob = ((gr == 0) & (n >= 3) & (sd < .12)).reshape(my, mx); et, ile = nd.label(ob, np.ones((3, 3))); m = m.reshape(my, mx); dob = np.zeros_like(ob)
    for i in range(1, ile + 1):
        a = et == i; y, x = np.nonzero(a); px, py = (x.mean() + .5) * 2, (y.mean() + .5) * 2; med = float(np.median(m[a]))
        if len(x) < 3 or med >= 1.3 or T.query([X0 + px * K, Y1 - py * K])[0] > 4 or any(math.hypot(px - a_, py - b_) < 6 for a_, b_ in POMIN): continue
        dob |= a; print(f'x {px:.0f}, y {py:.0f}: {len(x) * .25:.1f} m2, {med:.2f} m nad resztą')
    z = dob.ravel()[q] & v; Q = np.vstack([G, D[z][:, :3]]); kafle = {(int(e // KAFEL) + a, int(s // KAFEL) + b) for e, s in D[z][:, :2] for a, b in ((0, 0), *(((e + dx) // KAFEL - e // KAFEL, (s + dy) // KAFEL - s // KAFEL) for dx in (-3, 3) for dy in (-3, 3)))}
    for i, j in sorted((int(a), int(b)) for a, b in kafle):
        w = (Q[:, 0] > i * KAFEL - 8) & (Q[:, 0] < (i + 1) * KAFEL + 8) & (Q[:, 1] > j * KAFEL - 8) & (Q[:, 1] < (j + 1) * KAFEL + 8); robota((i, j, Q[w], f'{DANE}/las', False))
    print(int(z.sum()), 'punktów wróciło,', len(kafle), 'kafli')


if __name__ == '__main__': {'osie': osie, 'bandy': bandy}[sys.argv[1]](sys.argv[2])
