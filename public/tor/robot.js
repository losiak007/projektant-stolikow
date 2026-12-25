// Pomocnik w tle: z wysokości co 1 m robi obraz światła i drobnych form dla jednego kafla rzeźby, żeby mapa się nie zacinała.
import { otwartosc } from "./las.js";
onmessage = ({ data: { id, B, n, pz, kr = 1 } }) => {
  const w = n + 2 * pz, O = otwartosc(B, w, pz, n, 1, kr), C = new Uint8Array(n * n * 4), ogr = v => v < 0 ? 0 : v > 255 ? 255 : v, ko = g => ogr(Math.round(127.5 + 127.5 * Math.sign(g) * Math.sqrt(Math.min(1, Math.abs(g) / 1.5))));
  for (let r = 0, q = 0; r < n; r++) for (let c = 0; c < n; c++, q++) { const p = (r + pz) * w + c + pz; C[4 * q] = ko((B[p + 1] - B[p - 1]) / 2 / kr); C[4 * q + 1] = ko((B[p + w] - B[p - w]) / 2 / kr); C[4 * q + 2] = ogr(127.5 + O[2 * q] * 750); C[4 * q + 3] = ogr(127.5 + O[2 * q + 1] * 520); }
  postMessage({ id, C }, [C.buffer]);
};
