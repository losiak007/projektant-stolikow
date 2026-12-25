// Widok mapy: gesty dwoma palcami i przyciski z boku (północ, 2D/3D, pochylenie, przybliżanie).
// Jeden palec i mysz zostają w OrbitControls. Dwa palce liczymy sami, bo tam przesuwanie, obrót i pochylenie mieszały się ze sobą:
//   oba palce w górę albo w dół = samo pochylenie; szczypanie = skala, obrót i przesuw wokół miejsca między palcami.
import * as T from "./vendor/three.js";
const $ = id => document.getElementById(id), ogr = (v, a, b) => Math.min(b, Math.max(a, v)), PI = Math.PI, zwin = a => Math.atan2(Math.sin(a), Math.cos(a));
const MIN = 0.02, MAX = 1.42, PLASKO = 0.12;                        // pochylenie w radianach od pionu: 0 to widok prosto z góry

// teren(punkt, kierunek): gdzie promień trafia w ziemię {x, y, z}; start(): użytkownik przejął kamerę
export function sterowanie({ st, cam, dom, teren, start }) {
  const pal = new Map(), sf = new T.Spherical(), v = new T.Vector3(), nd = new T.Vector2(), ray = new T.Raycaster(), spokoj = matchMedia("(prefers-reduced-motion: reduce)");
  let g = null, cel = null, wiele = false, ost3D = 0.95, trzyma = 0, odKiedy = 0;
  st.touches.TWO = -1;
  const czyt = () => sf.setFromVector3(v.copy(cam.position).sub(st.target));
  const pisz = () => { sf.phi = ogr(sf.phi, MIN, MAX); sf.radius = ogr(sf.radius, st.minDistance, st.maxDistance); cam.position.setFromSpherical(sf).add(st.target); cam.lookAt(st.target); cam.updateMatrixWorld(); };
  const stop = () => { st._panOffset?.set(0, 0, 0); st._sphericalDelta?.set(0, 0, 0); };                       // resztka rozpędu nie może ciągnąć mapy
  // środek obrotu kładziemy na ziemi w środku ekranu; obraz się przy tym nie rusza, a pochylanie przestaje uciekać
  const kotwica = () => { const d = v.copy(st.target).sub(cam.position).normalize().clone(), q = teren(cam.position, d); if (q) { const o = Math.hypot(q.x - cam.position.x, q.y - cam.position.y, q.z - cam.position.z); if (o > st.minDistance && o < st.maxDistance) st.target.copy(cam.position).addScaledVector(d, o); } };
  const przejmij = () => { start(); stop(); kotwica(); };
  const ziemia = (x, y) => { const b = dom.getBoundingClientRect(); ray.setFromCamera(nd.set((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), cam); const o = ray.ray.origin, d = ray.ray.direction, t = (st.target.y - o.y) / d.y; return t > 0 && t < 5 * sf.radius ? { x: o.x + d.x * t, z: o.z + d.z * t } : null; };

  /* ---------- palce ---------- */
  const para = () => { const A = pal.get(g.a), B = pal.get(g.b); return { A, B, mx: (A.x + B.x) / 2, my: (A.y + B.y) / 2, d: Math.max(20, Math.hypot(B.x - A.x, B.y - A.y)), k: Math.atan2(B.y - A.y, B.x - A.x) }; };
  const zlap = () => { const [a, b] = [...pal.keys()]; for (const q of pal.values()) { q.x0 = q.x; q.y0 = q.y; } g = { a, b, tryb: null, obrot: 0, kreci: false }; g.o = para(); };
  dom.addEventListener("pointerdown", ev => { cel = null; if (ev.pointerType !== "touch") { wiele = false; return; } if (!pal.size) wiele = false; pal.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (pal.size === 2 && st.enabled) { wiele = true; przejmij(); zlap(); } else if (pal.size > 2) g = null; });
  dom.addEventListener("pointermove", ev => { const q = pal.get(ev.pointerId); if (q) { q.x = ev.clientX; q.y = ev.clientY; if (g) g.nowe = true; } });
  const pusc = ev => { if (pal.delete(ev.pointerId)) { g = null; if (pal.size === 2 && st.enabled) zlap(); } };
  dom.addEventListener("pointerup", pusc); dom.addEventListener("pointercancel", pusc); dom.addEventListener("wheel", () => cel = null, { passive: true });
  function gest() {
    g.nowe = false; const n = para(), { A, B } = n;
    if (!g.tryb) {
      const ax = A.x - A.x0, ay = A.y - A.y0, bx = B.x - B.x0, by = B.y - B.y0, a = Math.hypot(ax, ay), b = Math.hypot(bx, by); if (Math.max(a, b) < 8 || (Math.min(a, b) < 3 && Math.max(a, b) < 18)) return;
      const pion = Math.abs(ay + by) / 2, reszta = Math.max(Math.abs(n.d - g.o.d), Math.abs(zwin(n.k - g.o.k)) * n.d / 2, Math.abs(ax + bx) / 2);
      g.tryb = ay * by > 0 && pion > 1.2 * reszta ? "pochyl" : "szczyp"; g.o = n; return;
    }
    const o = g.o; g.o = n; czyt();
    if (g.tryb === "pochyl") { sf.phi -= (n.my - o.my) / innerHeight * 2.6; pisz(); return; }
    const p = ziemia(o.mx, o.my) ?? { x: st.target.x, z: st.target.z }, r0 = sf.radius; let k = zwin(n.k - o.k);
    if (!g.kreci) { g.obrot += k; k = 0; if (Math.abs(g.obrot) > 0.14) g.kreci = true; }                          // drobny skręt palców przy szczypaniu to jeszcze nie obrót
    sf.radius = ogr(r0 * o.d / n.d, st.minDistance, st.maxDistance); sf.theta += k; const f = sf.radius / r0, x = st.target.x - p.x, z = st.target.z - p.z, c = Math.cos(k), s = Math.sin(k);
    st.target.x = p.x + (x * c + z * s) * f; st.target.z = p.z + (z * c - x * s) * f; pisz();
    const q = ziemia(n.mx, n.my); if (q) { const dx = p.x - q.x, dz = p.z - q.z, m = Math.hypot(dx, dz), l = Math.min(1, sf.radius * 0.5 / (m || 1)); st.target.x += dx * l; st.target.z += dz * l; pisz(); }
  }

  /* ---------- przyciski ---------- */
  const po = $("v-po"), b23 = $("v-23"), pn = $("v-pn"), zmien = o => { if (!cel) { przejmij(); cel = {}; } Object.assign(cel, o); };
  b23.onclick = () => { czyt(); const plasko = (cel?.phi ?? sf.phi) < PLASKO; if (!plasko) ost3D = Math.max(0.6, sf.phi); zmien({ phi: plasko ? ost3D : MIN }); };
  pn.onclick = () => zmien({ theta: 0 });
  const skala = f => { zmien({}); czyt(); cel.radius = ogr((cel.radius ?? sf.radius) * f, st.minDistance, st.maxDistance); };
  for (const [id, zn] of [["v-pl", -1], ["v-mi", 1]]) {
    const b = $(id); b.addEventListener("pointerdown", ev => { ev.preventDefault(); b.setPointerCapture(ev.pointerId); skala(zn < 0 ? 1 / 1.6 : 1.6); trzyma = zn; odKiedy = performance.now(); });
    for (const e of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(e, () => trzyma = 0); b.addEventListener("click", ev => { if (!ev.detail) skala(zn < 0 ? 1 / 1.6 : 1.6); });
  }
  const zSuwaka = ev => { const b = po.getBoundingClientRect(); zmien({ phi: MIN + ogr((b.bottom - 14 - ev.clientY) / (b.height - 28), 0, 1) * (MAX - MIN) }); };
  po.addEventListener("pointerdown", ev => { ev.preventDefault(); po.setPointerCapture(ev.pointerId); po.focus({ preventScroll: true }); zSuwaka(ev); }); po.addEventListener("pointermove", ev => { if (po.hasPointerCapture(ev.pointerId)) zSuwaka(ev); });
  po.addEventListener("keydown", ev => { const d = { ArrowUp: 0.09, ArrowRight: 0.09, ArrowDown: -0.09, ArrowLeft: -0.09 }[ev.key]; if (d) { ev.preventDefault(); ev.stopPropagation(); czyt(); zmien({ phi: ogr((cel?.phi ?? sf.phi) + d, MIN, MAX) }); } });
  let znak = "";
  function pokaz() {
    czyt(); const f = ogr((sf.phi - MIN) / (MAX - MIN), 0, 1), pl = sf.phi < PLASKO, z = `${f.toFixed(3)}|${sf.theta.toFixed(3)}`; if (z === znak) return; znak = z;
    po.firstElementChild.style.bottom = `calc(${(f * 100).toFixed(1)}% - ${(f * 28).toFixed(1)}px)`; po.setAttribute("aria-valuenow", Math.round(sf.phi * 180 / PI)); b23.textContent = pl ? "3D" : "2D"; b23.setAttribute("aria-label", pl ? "Pokaż z ukosa, 3D" : "Pokaż prosto z góry, 2D"); pn.firstElementChild.style.transform = `rotate(${(sf.theta * 180 / PI).toFixed(1)}deg)`;
  }
  return {
    get wiele() { return wiele; }, get wRuchu() { return !!(g || cel); }, przerwij() { cel = null; },
    klatka(dt) {
      if (!st.enabled) { cel = g = null; return; } if (g?.nowe) gest();
      if (trzyma && cel && performance.now() - odKiedy > 300) skala(Math.exp(trzyma * dt * 1.5));
      if (cel) {
        czyt(); const e = spokoj.matches ? 1 : 1 - Math.exp(-dt * 9); let r = 0;
        if (cel.phi != null) { const d = cel.phi - sf.phi; sf.phi += d * e; r = Math.max(r, Math.abs(d)); } if (cel.theta != null) { const d = zwin(cel.theta - sf.theta); sf.theta += d * e; r = Math.max(r, Math.abs(d)); } if (cel.radius != null) { const d = Math.log(cel.radius / sf.radius); sf.radius *= Math.exp(d * e); r = Math.max(r, Math.abs(d)); }
        pisz(); if (r < 0.002 && !trzyma) cel = null;
      }
    },
    pokaz };
}
