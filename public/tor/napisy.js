// Napisy z OpenStreetMap na mapie 3D: nazwy ulic wzdłuż ich osi, a do tego stawy, wzgórza, polany, przystanki i parkingi.
// Rysowane na płótnie nad sceną, i tylko wtedy, gdy kamera się ruszy. Napis pojawia się, gdy ulica na ekranie jest dość długa, żeby go zmieścić.
import * as T from "./vendor/three.js";
const TUSZ = "#14201d", WODA = "#0f4668", LAS = "#1d4b3e", TLO = "rgba(242,245,244,.92)";
//          rozmiar, grubość, kolor, z ilu metrów widać, co ile metrów powtórka
const OSIE = [[14.5, 600, TUSZ, 9000, 900], [13, 500, TUSZ, 3000, 420], [13, 600, LAS, 6500, 700], [13, 500, WODA, 5500, 900]];
const PKT = { w: [13, 500, WODA, 5000], g: [13.5, 600, TUSZ, 7000], m: [13.5, 600, LAS, 6000], u: [13, 500, TUSZ, 4000], r: [12.5, 500, TUSZ, 2600], t: [12.5, 500, TUSZ, 2600], b: [12.5, 500, TUSZ, 1100], k: [12.5, 600, TUSZ, 3500] };
const WAGA = { g: 0, m: 0, w: 1, k: 1.5, u: 2, r: 3, t: 3, b: 5 };
const v = new T.Vector3(), naOsi = (O, s) => { let a = 0, b = O.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (O[m].s <= s) a = m; else b = m; } const p = O[a], q = O[b], f = Math.min(1, Math.max(0, (s - p.s) / (q.s - p.s || 1))); return [p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f]; };

export class Napisy {
  constructor(plotno, dane, bokX, bokZ, h) {
    this.c = plotno; this.x = plotno.getContext("2d"); this.h = h; this.byl = ""; this.szer = new Map(); this.L = [];
    this.osie = dane.n.map(([t, r, ...d]) => { const O = []; let a = 0, b = 0, s = 0; for (let i = 0; i < d.length; i += 2) { a += d[i]; b += d[i + 1]; const x = a / 10 - bokX / 2, z = b / 10 - bokZ / 2, p = O.at(-1); if (p) s += Math.hypot(x - p.x, z - p.z); O.push({ x, z, s }); } return { t, r, O, dl: s }; });
    // kotwice: środek ulicy, a na długich powtórki
    for (const u of this.osie) { const n = Math.max(1, Math.round(u.dl / OSIE[u.r][4])); for (let i = 0; i < n; i++) { const s = u.dl * (i + 0.5) / n, [x, z] = naOsi(u.O, s); this.L.push({ t: u.t, st: OSIE[u.r], w: u.r === 0 ? 0.5 : u.r === 2 ? 0.8 : u.r === 3 ? 2.5 : 4, u, s, x, z, y: h(x, z) }); } }
    for (const [t, r, a, b] of dane.p) { const x = a / 10 - bokX / 2, z = b / 10 - bokZ / 2; this.L.push({ t, r, st: PKT[r], w: WAGA[r], x, z, y: h(x, z) }); }
    document.fonts?.load("600 14px Barlow").then(() => { this.szer.clear(); this.byl = ""; });
  }
  font(st) { return `${st[1]} ${st[0]}px Barlow, sans-serif`; }
  mierz(t, st) { const k = `${st[0]}|${st[1]}|${t}`; let w = this.szer.get(k); if (w == null) { this.x.font = this.font(st); this.szer.set(k, w = this.x.measureText(t).width); } return w; }
  najblizsza(x, z) {
    let n = null; for (const u of this.osie) if (u.r !== 3) for (let i = 1; i < u.O.length; i++) { const a = u.O[i - 1], b = u.O[i], ux = b.x - a.x, uz = b.z - a.z, f = Math.min(1, Math.max(0, ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz || 1))), d = Math.hypot(x - a.x - f * ux, z - a.z - f * uz); if (!n || d < n.d) n = { t: u.t, d }; } return n && n.d < 1500 ? n : null;
  }
  // zaj: prostokąty już zajęte przez etykiety tras i panele [x, y, szer., wys.]
  rysuj(cam, ex, moc, zaj) {
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1), e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, znak = moc < 0.01 ? "" : [...e, p[0], p[5], p[8], p[9]].map(q => q.toFixed(4)).join() + `|${ex}|${moc.toFixed(2)}|${W}|${H}|${dpr}|${zaj.length}|${zaj.slice(0, 4).join()}`;
    if (znak === this.byl) return; this.byl = znak; const { c, x } = this; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); if (!znak) return; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.globalAlpha = moc; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    const C = cam.position, rzut = (a, y, b) => { v.set(a, y * ex + 1.5, b).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z]; }, K = [];
    for (const q of this.L) { const d = Math.hypot(q.x - C.x, q.y * ex - C.y, q.z - C.z); if (d > q.st[3]) continue; const [a, b, g] = rzut(q.x, q.y, q.z); if (g >= 1 || a < 0 || a > W || b < 50 || b > H) continue; K.push([q.w + d / 4000, q, a, b]); }
    K.sort((a, b) => a[0] - b[0]); const P = zaj.slice(), mam = new Map(), wolne = (x0, y0, w, h) => x0 > 0 && x0 + w < W && !P.some(z => x0 < z[0] + z[2] && x0 + w > z[0] && y0 < z[1] + z[3] && y0 + h > z[1]); let n = 0;
    for (const [, q, a, b] of K) {
      if (n > 110) break; const st = q.st, w = q.t ? this.mierz(q.t, st) : 0, wy = st[0] + 3; let px = a, py = b, kat = 0;
      if (q.u) {
        if (mam.get(q.t)?.some(m => Math.hypot(m[0] - a, m[1] - b) < 320)) continue;
        const kr = Math.min(20, q.u.dl / 2), [x0, z0] = naOsi(q.u.O, q.s - kr), [x1, z1] = naOsi(q.u.O, q.s + kr), A = rzut(x0, q.y, z0), B = rzut(x1, q.y, z1), m1 = Math.hypot(B[0] - A[0], B[1] - A[1]) / (2 * kr); if (m1 < 0.02) continue;
        const pol = w / m1 / 2; if (pol * 2 > q.u.dl * (q.u.r === 1 ? 1.05 : 0.9)) continue;          // ulica na ekranie krótsza niż jej nazwa
        const s = Math.min(Math.max(q.s, pol), q.u.dl - pol), [a0, c0] = naOsi(q.u.O, s - pol), [a1, c1] = naOsi(q.u.O, s + pol), h0 = pol > 60 ? this.h(a0, c0) : q.y, h1 = pol > 60 ? this.h(a1, c1) : q.y, D = rzut(a0, h0, c0), E = rzut(a1, h1, c1), [mx, mz] = naOsi(q.u.O, s), M = rzut(mx, pol > 60 ? this.h(mx, mz) : q.y, mz), cie = Math.hypot(E[0] - D[0], E[1] - D[1]); if (cie < w * 0.72 || D[2] >= 1 || E[2] >= 1) continue;   // zbyt kręty kawałek
        px = (M[0] + (D[0] + E[0]) / 2) / 2; py = (M[1] + (D[1] + E[1]) / 2) / 2; kat = Math.atan2(E[1] - D[1], E[0] - D[0]); if (kat > Math.PI / 2) kat -= Math.PI; if (kat < -Math.PI / 2) kat += Math.PI;
      } else if (q.t) py = q.r === "w" || q.r === "m" ? b : b - 13;
      // miejsce napisu jako kilka kwadratów wzdłuż, żeby ukośny nie blokował całego prostokąta
      const cs = Math.cos(kat), sn = Math.sin(kat), kw = [], m = Math.max(1, Math.ceil(w / (wy * 1.6))); for (let i = 0; i < m; i++) { const f = ((i + 0.5) / m - 0.5) * w, bx = Math.abs(cs) * w / m / 2 + Math.abs(sn) * wy / 2 + 2, by = Math.abs(sn) * w / m / 2 + Math.abs(cs) * wy / 2 + 2; kw.push([px + cs * f - bx, py + sn * f - by, 2 * bx, 2 * by]); }
      if (!q.u && q.r !== "w" && q.r !== "m") kw.push([a - 7, b - 7, 14, 14]); if (!kw.every(z => wolne(...z))) continue; P.push(...kw); n++; if (q.u) { if (!mam.has(q.t)) mam.set(q.t, []); mam.get(q.t).push([a, b]); }
      if (!q.u) this.znaczek(q.r, a, b); if (!q.t) continue;
      x.save(); x.translate(px, py); x.rotate(kat); x.font = this.font(st); x.lineWidth = 3.5; x.strokeStyle = TLO; x.strokeText(q.t, 0, 0); x.fillStyle = st[2]; x.fillText(q.t, 0, 0); x.restore();
    }
  }
  znaczek(r, a, b) {
    const x = this.x; x.lineWidth = 1.5; x.strokeStyle = TLO; x.fillStyle = TUSZ; x.beginPath();
    if (r === "g") { x.moveTo(a, b - 5); x.lineTo(a + 5.5, b + 4); x.lineTo(a - 5.5, b + 4); x.closePath(); } else if (r === "u") { x.arc(a, b, 4.5, 0, 7); x.stroke(); x.fill(); x.beginPath(); x.arc(a, b, 1.8, 0, 7); x.fillStyle = "#f2f5f4"; x.fill(); return; } else if (r === "k") { x.rect(a - 7, b - 7, 14, 14); x.stroke(); x.fillStyle = "#1f5fa8"; x.fill(); x.fillStyle = "#fff"; x.font = "600 12px Barlow, sans-serif"; x.fillText("P", a, b + 0.5); return; } else if (r === "r") x.rect(a - 3, b - 3, 6, 6); else if (r === "t" || r === "b") x.arc(a, b, 3, 0, 7); else return;
    x.stroke(); x.fill();
  }
}
