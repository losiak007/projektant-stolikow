#!/usr/bin/env python3
"""Buduje public/tor/dane/ z repo stowarzyszenia (tylko czyta). Uruchom po zmianie tras:
   python3 tools/dane-stowarzyszenia.py ~/Projects/LesneSciezki
Bierze wyłącznie to, na co pozwala dla-projektanta/PRZEWODNIK.md: teren GUGiK, dane.js (same przebiegi), bikepark.js.
Potem tools/bikepark.py osie, bo ten skrypt kasuje osie tras Bike Parku."""
import json, struct, sys, os
R = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Projects/LesneSciezki')
C = os.path.join(os.path.dirname(__file__), '..', 'public', 'tor', 'dane')
def js(plik, nazwa):
    s = open(f'{R}/strona-stowarzyszenia/prototyp/wspolne/{plik}', encoding='utf-8').read(); p = f'window.{nazwa} = '
    return json.loads(s[s.index(p) + len(p):].rstrip().rstrip(';'))
f = open(f'{R}/dla-projektanta/bikepark-teren-1m.tif', 'rb').read()
assert f[:4] == b'II*\0'
p = struct.unpack('<I', f[4:8])[0]; T = {}
for i in range(struct.unpack('<H', f[p:p + 2])[0]):
    t, ty, n, v = struct.unpack('<HHII', f[p + 2 + 12 * i:p + 14 + 12 * i]); T[t] = (ty, n, v)
def lista(t):
    ty, n, v = T[t]; z, r = {3: ('H', 2), 4: ('I', 4), 12: ('d', 8)}[ty]
    return [v] if n * r <= 4 else list(struct.unpack(f'<{n}{z}', f[v:v + n * r]))
nx, nz = T[256][2], T[257][2]; assert T[259][2] == 1 and T[258][2] == 32
raw = b''.join(f[a:a + n] for a, n in zip(lista(273), lista(279))); H = struct.unpack(f'<{nx * nz}f', raw)
krok = lista(33550)[0]; tp = lista(33922); E, N = tp[3], tp[4]      # lewy górny róg
E0, N0 = E + nx * krok / 2, N - nz * krok / 2; npm = H[(nz // 2) * nx + nx // 2]
assert min(H) > -50 and max(H) < 2500
open(f'{C}/bikepark-wys.bin', 'wb').write(struct.pack(f'<{nx * nz}h', *[round((h - npm) * 100) for h in H]))
o6 = lambda q: [round(q[0], 6), round(q[1], 6)]
BP, LS = js('bikepark.js', 'BP'), js('dane.js', 'LS')
# robocze dopiski („L1 · co zrobić") zostają u nas; kawałki o tej samej nazwie dostają numer
ile = {}
def nazwa(o):
    n = o['nazwa'].split(' · ')[0]; r = [q for q in LS['odcinki'] if q['nazwa'] == o['nazwa']]
    if len(r) > 1: ile[n] = ile.get(n, 0) + 1; return f"{n}, część {ile[n]}"
    return n
json.dump({'miejsca': {'bikepark': {'nazwa': BP['nazwa'], 'plik': 'dane/bikepark-wys.bin', 'nx': nx, 'nz': nz, 'krok': krok, 'E0': E0, 'N0': N0, 'npm': round(npm, 2),
    'uwaga': 'Położenie tras z tablicy, z błędem do kilkunastu metrów.',
    'trasy': [{'nazwa': f"{t['nr']}. {t['nazwa']}", 'kolor': BP['poziomy'][t['poziom']]['kolor'], 'znak': o6(t['znaczniki'][0]), 'linie': [[o6(q) for q in l] for w in t['ksztalt'] for l in w]} for t in BP['trasy']]}},
  'single': [{'nazwa': nazwa(o), 'rodzaj': o['rodzaj'], 'm': round(o['m']), 'wsp': [o6(q) for q in o['wsp']]} for o in LS['odcinki']]},
  open(f'{C}/miejsca.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(nx, nz, krok, E0, N0, round(npm, 2), round(min(H), 1), round(max(H), 1))
