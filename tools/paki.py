#!/usr/bin/env python3
"""Skleja kafle terenu i zdjęć po 4 × 4 (256 m) w jeden plik, bo serwer przyjmuje najwyżej 20 tys. plików.

python tools/paki.py katalog_roboczy_las public/tor/dane/las
Bierze kafle z katalogu roboczego, których nie ma w index.json w public (te z Gita zostają osobno).
Wynik: pak/t/I_J.bin (teren), pak/f/I_J.bin (zdjęcia), pak/index.json {"I_J": maska 16 bitów}. I = i // 4, J = j // 4, miejsce = (j % 4) * 4 + i % 4.
Plik: 16 długości uint32 little-endian, potem dane po kolei; długość 0 = brak kafla. Katalog pak/ nie idzie do Gita."""
import json, os, struct, sys


def main(rob, publ):
    mam = set(json.load(open(f'{publ}/index.json'))['kafle']); P = {}
    for k in json.load(open(f'{rob}/index.json'))['kafle']:
        if k not in mam and os.path.exists(f'{rob}/{k}.bin'): i, j = map(int, k.split('_')); P.setdefault((i // 4, j // 4), {})[(j % 4) * 4 + i % 4] = k
    for d in 'tf': os.makedirs(f'{publ}/pak/{d}', exist_ok=True)
    I = {}; bez = 0; raz = 0
    for (a, b), m in sorted(P.items()):
        for d, sc in (('t', '{}.bin'), ('f', 'f/{}.webp')):
            C = [open(p, 'rb').read() if q in m and os.path.exists(p := f'{rob}/' + sc.format(m[q])) else b'' for q in range(16)]; bez += d == 'f' and sum(q in m and not C[q] for q in range(16))
            B = struct.pack('<16I', *map(len, C)) + b''.join(C); p = f'{publ}/pak/{d}/{a}_{b}.bin'; raz += len(B); open(p + '.tmp', 'wb').write(B); os.replace(p + '.tmp', p)
        I[f'{a}_{b}'] = sum(1 << q for q in m)
    for d in 'tf':
        for f in os.listdir(f'{publ}/pak/{d}'):
            if f[:-4] not in I: os.remove(f'{publ}/pak/{d}/{f}')
    json.dump(I, open(f'{publ}/pak/index.json', 'w'), separators=(',', ':')); print('paki', len(I), 'kafli', sum(map(len, P.values())), 'bez zdjęcia', bez, round(raz / 1e6), 'MB')


if __name__ == '__main__': main(*sys.argv[1:])
