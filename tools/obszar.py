"""Zakres mapy w metrach (PUWG 1992): E0, E1, N0, N1. Który teren, mówi zmienna środowiska LAS_TEREN, domyślnie las na północy.
WE: kwadrat, dla którego tools/woda.py liczy spływ wody (E, N, bok, bok)."""
import os
OBSZARY = {
    'las': dict(zakres=(199600, 210600, 629000, 642600), we=(202400, 634400, 5400, 5400)),
    'bukowa': dict(zakres=(205300, 219700, 610500, 621900), we=(207600, 616300, 5400, 5400)),
}
TEREN = os.environ.get('LAS_TEREN', 'las'); E0, E1, N0, N1 = OBSZARY[TEREN]['zakres']; WE = OBSZARY[TEREN]['we']
