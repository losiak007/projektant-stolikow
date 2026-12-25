// Dane stowarzyszenia. Inne stowarzyszenie podmienia ten plik i folder dane/ (robi go tools/dane-stowarzyszenia.py).
import { doPuwg, terenZSiatki } from "./teren.js";
export const STOWARZYSZENIE = { nazwa: "Leśne Ścieżki", dane: "dane/miejsca.json" };

let D = null;
const url = p => new URL(p, import.meta.url);
export async function wczytajMiejsca() {
  if (D || !STOWARZYSZENIE.dane) return D;
  const o = await fetch(url(STOWARZYSZENIE.dane)); if (!o.ok) return null;
  return D = await o.json();
}
export async function terenMiejsca(id) {
  const d = await wczytajMiejsca(), m = d && Object.hasOwn(d.miejsca, id) ? d.miejsca[id] : null; if (!m) throw new Error("Nie znam tego miejsca.");
  const o = await fetch(url(m.plik)); if (!o.ok) throw new Error("Nie wczytał się teren tego miejsca.");
  const { nx, nz, krok, E0, N0, npm } = m, H = Float32Array.from(new Int16Array(await o.arrayBuffer()), v => v / 100);
  if (H.length !== nx * nz) throw new Error("Plik terenu jest uszkodzony.");
  return terenZSiatki({ nx, nz, krok, E0, N0, npm, H, id, nazwa: m.nazwa, uwaga: m.uwaga });
}
// trasa Bike Parku: oś ze śladu w terenie („os”), a gdzie śladu nie widać, obrys z tablicy
export const przebieg = t => t.os ? [t.os, ...(t.bez ?? []).map(i => t.linie[i])] : t.linie;
export const znakTrasy = t => t.os ? t.os[t.os.length >> 1] : t.znak;
const naLok = (t, [lat, lon]) => { const p = doPuwg(lat, lon); return [p.E - t.E0, t.N0 - p.N]; };
// trasy i single, które przechodzą przez wczytany kawałek terenu, w układzie sceny
export function trasyNaTerenie(t) {
  if (!D || t.N0 == null) return [];
  const w = q => Math.abs(q[0]) < t.bokX / 2 && Math.abs(q[1]) < t.bokZ / 2, out = [];
  const dod = (nazwa, kolor, linie, znak) => { const L = linie.map(l => l.map(q => naLok(t, q))); if (!L.some(l => l.some(w))) return; const s = L.flat().filter(w); out.push({ nazwa, kolor, linie: L, opis: znak ? naLok(t, znak) : s[s.length >> 1] }); };
  for (const m of Object.values(D.miejsca)) for (const q of m.trasy) dod(q.nazwa, q.kolor, przebieg(q), znakTrasy(q));
  for (const s of D.single) dod(s.nazwa, s.rodzaj === "lacznik" ? "#8a8f8c" : "#f2c230", [s.wsp]);
  return out;
}
