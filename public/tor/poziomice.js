// Wysokości na warstwicach. Same linie rysuje shader terenu, tu są tylko liczby: ustawione wzdłuż linii, w miejscach, gdzie linia biegnie prosto.
// Kotwice stoją w terenie i zmieniają się dopiero wtedy, gdy patrzący wyraźnie się przesunie, więc liczby nie skaczą przy obracaniu.
import * as T from "./vendor/three.js";
const v = new T.Vector3();

export function kotwice(h, cx, cz, od) {
  const co = od < 130 ? 1 : od < 1100 ? 5 : od < 3000 ? 10 : 25, R = Math.min(od * 0.85, 4200), n = 22, m = 110, d = Math.max(0.5, R / 500), L = [];
  for (let a = 0; a < n; a++) {
    const u = Math.cos((a + 0.5) / n * 2 * Math.PI), w = Math.sin((a + 0.5) / n * 2 * Math.PI); let p = h(cx, cz), s0 = 0;
    for (let i = 1; i <= m; i++) {
      const s = R * i / m, q = h(cx + u * s, cz + w * s), k = Math.floor(Math.max(p, q) / co);
      if (Number.isFinite(p) && Number.isFinite(q) && Math.floor(p / co) !== Math.floor(q / co)) {
        let A = s0, B = s; const H = k * co, r = p > q; for (let t = 0; t < 12; t++) { const M = (A + B) / 2; if (h(cx + u * M, cz + w * M) >= H === r) A = M; else B = M; }
        const x = cx + u * A, z = cz + w * A, gx = h(x + d, z) - h(x - d, z), gz = h(x, z + d) - h(x, z - d), g = Math.hypot(gx, gz) / (2 * d), l = 9 * d, tx = -gz / (g * 2 * d || 1), tz = gx / (g * 2 * d || 1);
        // za płasko albo linia zakręca pod liczbą: szukamy dalej
        if (g > 0.02 && [-l, l].every(f => Math.abs(h(x + tx * f, z + tz * f) - H) < g * l * 0.35 + 0.02)) L.push({ x, z, y: H, tx, tz, t: String(H), w: (H % (co * 5) ? 1 : 0) + s / R });
      }
      p = q; s0 = s;
    }
  }
  return L.sort((a, b) => a.w - b.w);
}

export class Poziomice {
  constructor(plotno, h) { this.c = plotno; this.x = plotno.getContext("2d"); this.h = h; this.byl = ""; this.L = []; this.gdzie = null; }
  rysuj(cam, cel, ex, moc, naZdjeciu, zaj, dokl) {
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1), e = cam.matrixWorld.elements, znak = moc < 0.01 ? "" : [...e, cam.projectionMatrix.elements[0], ex, moc, dokl].map(q => q.toFixed(3)).join() + `|${W}|${H}|${naZdjeciu}|${zaj.length}`;
    if (znak === this.byl) return; this.byl = znak; const { c, x } = this; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); if (!znak) return;
    const od = cam.position.distanceTo(cel), g = this.gdzie; if (!g || g[3] !== dokl || Math.hypot(g[0] - cel.x, g[1] - cel.z) > od * 0.15 || Math.abs(Math.log(g[2] / od)) > 0.2) { this.gdzie = [cel.x, cel.z, od, dokl]; this.L = kotwice(this.h, cel.x, cel.z, od); }
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.font = "600 12px Barlow, sans-serif"; x.lineWidth = 3; x.strokeStyle = naZdjeciu ? "rgba(20,32,29,.72)" : "rgba(242,245,244,.8)"; x.fillStyle = naZdjeciu ? "#f6efd2" : "#2b3a35"; x.globalAlpha = moc;
    const rzut = (a, y, b) => { v.set(a, y * ex, b).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z]; }, P = [], C = cam.position; let n = 0;
    for (const q of this.L) {
      if (n >= 34) break; const [a, b, z] = rzut(q.x, q.y, q.z); if (z >= 1 || a < 14 || a > W - 14 || b < 60 || b > H - 14 || zaj.some(k => a > k[0] - 16 && a < k[0] + k[2] + 16 && b > k[1] - 9 && b < k[1] + k[3] + 9) || P.some(k => Math.hypot(k[0] - a, k[1] - b) < (k[2] === q.t ? 150 : 62))) continue;
      const l = od * 0.02, A = rzut(q.x - q.tx * l, q.y, q.z - q.tz * l), B = rzut(q.x + q.tx * l, q.y, q.z + q.tz * l); if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 9) continue;
      let zasl = false; for (let i = 1; i < 14 && !zasl; i++) { const f = i / 14, wx = q.x + (C.x - q.x) * f, wz = q.z + (C.z - q.z) * f; zasl = this.h(wx, wz) * ex > q.y * ex + (C.y - q.y * ex) * f + 0.3; } if (zasl) continue;   // za górką
      let kat = Math.atan2(B[1] - A[1], B[0] - A[0]); if (kat > Math.PI / 2) kat -= Math.PI; if (kat < -Math.PI / 2) kat += Math.PI;
      P.push([a, b, q.t]); n++; x.save(); x.translate(a, b); x.rotate(kat); x.strokeText(q.t, 0, 0.5); x.fillText(q.t, 0, 0.5); x.restore();
    }
  }
}
