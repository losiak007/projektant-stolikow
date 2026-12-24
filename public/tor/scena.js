// Widok 3D: teren, ziemia, pas prędkości, tory lotu.
import * as T from "./vendor/three.js";
import { przekroj, stopa, naS, pochylenie, BANDA, RIDERZY } from "./linia.js";

export const KOL = {
  niebo: 0xc7d1d0, trawa: 0x7f8c5c, ziemia: 0x94623f, wykop: 0x5b3e2e, warstwica: 0x4f5a34,
  zazn: 0xd6126b, uwaga: 0xb93a00, wolno: 0xd9e8ef, srednio: 0x3c86ad, szybko: 0x0c3154,
};
const KR = [new T.Color(KOL.wolno), new T.Color(KOL.srednio), new T.Color(KOL.szybko)];
export function kolorPredkosci(v, c = new T.Color()) {          // 8 → 32 km/h
  const t = Math.min(1, Math.max(0, (v * 3.6 - 8) / 24)) * 2;
  return t < 1 ? c.copy(KR[0]).lerp(KR[1], t) : c.copy(KR[1]).lerp(KR[2], t - 1);
}

// faktura liczona z położenia w terenie: warstwice na trawie, drobne ziarno wszędzie
function material(opcje, warstwice) {
  const m = new T.MeshLambertMaterial(opcje);
  m.userData.w = { value: warstwice ? 1 : 0 };
  m.onBeforeCompile = s => {
    s.uniforms.uW = m.userData.w;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vP; uniform float uW;
      float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float sz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      float war(float y,float k){float f=abs(fract(y/k-.5)-.5)*k;return 1.-smoothstep(0.,fwidth(y)*1.3,f);}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      vec2 q=vP.xz+vP.y*.7; float bl=1.-smoothstep(.01,.06,fwidth(vP.x)+fwidth(vP.z));
      float zi=sz(q*.35)*.5+sz(q*1.7)*.3+sz(q*14.)*.35*bl;
      diffuseColor.rgb*=.80+.34*zi;
      if(uW>.5){float l=max(war(vP.y,.5)*.38,war(vP.y,2.5)*.7);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.10,.045),l);}`);
  };
  return m;
}

export class Scena {
  constructor(el, zdarzenia) {
    this.el = el; this.zd = zdarzenia;
    const r = this.r = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
    el.prepend(r.domElement);
    const s = this.s = new T.Scene(); s.background = new T.Color(KOL.niebo); s.fog = new T.Fog(KOL.niebo, 90, 320);
    this.cam = new T.PerspectiveCamera(42, 1, 0.1, 900);
    this.ster = new T.OrbitControls(this.cam, r.domElement);
    Object.assign(this.ster, { maxPolarAngle: 1.53, minDistance: 2.5, maxDistance: 240, enableDamping: true, dampingFactor: 0.12, screenSpacePanning: false });
    this.ster.addEventListener("change", () => this.brudna = true);
    this.ster.addEventListener("start", () => { this.lotK = null; });
    s.add(new T.HemisphereLight(0xe9f0f2, 0x8d8a6c, 2.1));
    const sl = this.slonce = new T.DirectionalLight(0xfff4e2, 2.3); sl.castShadow = true; sl.shadow.mapSize.set(2048, 2048);
    sl.shadow.bias = -0.0006; sl.shadow.normalBias = 0.04; sl.shadow.radius = 5; s.add(sl, sl.target);
    this.mTraw = material({ color: KOL.trawa }, true);
    this.mZiem = material({ vertexColors: true, side: T.DoubleSide }, false);
    this.gr = new T.Group(); s.add(this.gr);
    this.etyk = document.createElement("div"); this.etyk.className = "etykiety"; el.append(this.etyk);
    this.ray = new T.Raycaster(); this.wskaznik();
    new ResizeObserver(() => this.rozmiar()).observe(el); this.rozmiar();
    const krok = () => { requestAnimationFrame(krok); this.klatka(); }; krok();
  }
  rozmiar() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return;
    this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.brudna = true;
  }
  klatka() {
    if (this.lotK) {
      const k = this.lotK, t = Math.min(1, (performance.now() - k.t0) / 550), e = 1 - (1 - t) ** 3;
      this.cam.position.lerpVectors(k.p0, k.p1, e); this.ster.target.lerpVectors(k.c0, k.c1, e); this.brudna = true;
      if (t >= 1) this.lotK = null;
    }
    if (!this.siodlo) this.ster.update();
    if (!this.brudna) return;
    this.brudna = false; this.r.render(this.s, this.cam); this.ulozEtykiety();
  }
  leciDo(p, c) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) { this.cam.position.copy(p); this.ster.target.copy(c); this.lotK = null; this.brudna = true; return; }
    this.lotK = { t0: performance.now(), p0: this.cam.position.clone(), p1: p, c0: this.ster.target.clone(), c1: c };
  }

  /* ---------- budowa ---------- */
  ustawOrto(url) {
    this.mTraw.map?.dispose(); this.mTraw.map = null; this.mTraw.color.set(KOL.trawa); this.mTraw.userData.w.value = 1;
    const nr = this.nrOrto = (this.nrOrto || 0) + 1;                 // spóźnione zdjęcie nie może wskoczyć po wyłączeniu
    if (url) new T.TextureLoader().setCrossOrigin("anonymous").load(url, t => {
      if (nr !== this.nrOrto) return t.dispose();
      t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; this.mTraw.map = t; this.mTraw.color.set(0xffffff); this.mTraw.userData.w.value = 0; this.mTraw.needsUpdate = true; this.brudna = true;
    }, undefined, () => this.zd.blad?.("Zdjęcie lotnicze się nie wczytało."));
    this.mTraw.needsUpdate = true; this.brudna = true;
  }
  pokaz(linia, prz, wer, zazn) {
    this.linia = linia; this.prz = prz; this.wer = wer; this.zazn = zazn;
    for (const o of [...this.gr.children]) { this.gr.remove(o); o.geometry?.dispose(); if (o.userData.wlasny) o.material.dispose(); }
    const st = this.stacje(linia);
    this.gr.add(this.siatkaTerenu(linia, st), this.siatkaToru(linia, st));
    this.pasPredkosci(linia, prz[1]);
    this.loty(prz);
    this.zaznaczenie(linia, st, wer, zazn);
    this.uchwyty(linia);
    this.etykiety(linia, prz, zazn);
    const b = this.box = new T.Box3(); st.forEach(q => b.expandByPoint(new T.Vector3(q.p.x, q.p.y, q.p.z)));
    const c = b.getCenter(new T.Vector3()), R = Math.max(14, b.getSize(new T.Vector3()).length() / 2 + 4), sl = this.slonce;
    sl.position.set(c.x - R * 0.8, c.y + R * 1.25, c.z - R * 0.55); sl.target.position.copy(c); sl.target.updateMatrixWorld();
    Object.assign(sl.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: R * 4 }); sl.shadow.camera.updateProjectionMatrix();
    this.brudna = true;
  }
  stacje(l) {
    const out = []; let ost = -9;
    l.S.forEach((p, i) => {
      const o = l.els[p.el], gesto = o && o.e.typ !== "prosta";
      const lipa = o?.ks && Math.abs(p.s - o.sLipa) < 0.13;
      if (i === 0 || i === l.S.length - 1 || lipa || p.s - ost >= (gesto ? 0.1 : 0.4) || (l.S[i + 1] && l.S[i + 1].el !== p.el)) {
        const pr = przekroj(p, l.szer), n = pr.length - 1;
        const L = stopa(l.teren, p, pr[0][0], pr[0][1], -1), P = stopa(l.teren, p, pr[n][0], pr[n][1], 1);
        // pobocze: ubita ziemia schodzi w trawę co najmniej 35 cm za koroną
        const pob = (q, kr, str) => { const off = str < 0 ? Math.min(q.off, kr - 0.35) : Math.max(q.off, kr + 0.35), nx = -Math.sin(p.a), nz = Math.cos(p.a); return [off, l.teren.h(p.x + nx * off, p.z + nz * off) - p.y]; };
        const pl = pob(L, pr[0][0], -1), pp = pob(P, pr[n][0], 1);
        out.push({ p, i, L, P, pk: [pl, ...pr, pp], wl: pl[1] - pr[0][1] > 0.12, wp: pp[1] - pr[n][1] > 0.12 }); ost = p.s;
      }
    });
    return out;
  }
  siatkaTerenu(l, st) {
    const t = l.teren; let x0, z0, x1, z1;
    if (t.bok) { x0 = z0 = -t.bok / 2; x1 = z1 = t.bok / 2; }
    else { x0 = z0 = 1e9; x1 = z1 = -1e9; for (const q of st) { x0 = Math.min(x0, q.p.x); x1 = Math.max(x1, q.p.x); z0 = Math.min(z0, q.p.z); z1 = Math.max(z1, q.p.z); } x0 -= 60; z0 -= 60; x1 += 60; z1 += 60; }
    const nx = Math.min(480, Math.ceil((x1 - x0) / 0.35)), nz = Math.min(480, Math.ceil((z1 - z0) / 0.35));
    const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz, W = nx + 1, N = W * (nz + 1);
    const P = new Float32Array(N * 3), U = new Float32Array(N * 2), D = new Float32Array(N).fill(1e9);
    for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) {
      const x = x0 + i * dx, z = z0 + j * dz; P[3 * k] = x; P[3 * k + 1] = t.h(x, z); P[3 * k + 2] = z;
      U[2 * k] = i / nx; U[2 * k + 1] = 1 - j / nz;
    }
    // pod torem teren schodzi pod ziemię, żeby nie przebijał przez ubitą powierzchnię
    for (const q of st) {
      const { p, pk } = q, zas = Math.max(-pk[0][0], pk[pk.length - 1][0]) + 0.5, nxv = -Math.sin(p.a), nzv = Math.cos(p.a);
      const i0 = Math.max(0, Math.floor((p.x - zas - x0) / dx)), i1 = Math.min(nx, Math.ceil((p.x + zas - x0) / dx));
      const j0 = Math.max(0, Math.floor((p.z - zas - z0) / dz)), j1 = Math.min(nz, Math.ceil((p.z + zas - z0) / dz));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * W + i, ex = P[3 * k] - p.x, ez = P[3 * k + 2] - p.z, wz = Math.abs(ex * Math.cos(p.a) + ez * Math.sin(p.a));
        if (wz > 0.45) continue;
        const u = ex * nxv + ez * nzv; if (u < pk[0][0] + 0.02 || u > pk[pk.length - 1][0] - 0.02 || wz > D[k]) continue;
        D[k] = wz; let h = 1e9;
        for (let m = 1; m < pk.length; m++) if (u <= pk[m][0] || m === pk.length - 1) { const [a, ha] = pk[m - 1], [b, hb] = pk[m]; const f = Math.min(1, Math.max(0, (u - a) / (b - a || 1))); h = p.y + ha + (hb - ha) * f; break; }
        P[3 * k + 1] = Math.min(t.h(P[3 * k], P[3 * k + 2]), h - 0.12);
      }
    }
    const I = new Uint32Array(nx * nz * 6);
    for (let j = 0, m = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * W + i, b = a + W; I.set([a, b, a + 1, b, b + 1, a + 1], m); m += 6; }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("uv", new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1)); g.computeVertexNormals();
    const m = new T.Mesh(g, this.mTraw); m.receiveShadow = true; m.userData.teren = true; this.mTeren = m; return m;
  }
  siatkaToru(l, st) {
    const M = st[0].pk.length, P = [], C = [], I = [], z = new T.Color(KOL.ziemia), w = new T.Color(KOL.wykop), ja = z.clone().lerp(new T.Color(0xc39a72), 0.35), c = new T.Color();
    this.elNaTroj = [];
    // skarpy i korona mają osobne wierzchołki, żeby krawędź była krawędzią, a nie rozmytym cieniem
    const pasy = [[0, 1, "L"], [1, M - 2, "K"], [M - 2, M - 1, "P"]];
    for (const [od, d, co] of pasy) {
      const W = d - od + 1, baza = P.length / 3;
      for (const q of st) {
        const nx = -Math.sin(q.p.a), nz = Math.cos(q.p.a);
        for (let j = od; j <= d; j++) {
          const [u, h] = q.pk[j]; P.push(q.p.x + nx * u, q.p.y + h + (co === "K" ? 0.03 : j === 0 || j === M - 1 ? -0.03 : 0.03), q.p.z + nz * u);
          c.copy(co === "K" ? ja : (co === "L" ? q.wl : q.wp) ? w : z); C.push(c.r, c.g, c.b);
        }
      }
      for (let k = 0; k < st.length - 1; k++) for (let j = 0; j < W - 1; j++) {
        const a = baza + k * W + j, b = a + W; I.push(a, a + 1, b, b, a + 1, b + 1); this.elNaTroj.push(st[k + 1].p.el, st[k + 1].p.el);
      }
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = this.mTor = new T.Mesh(g, this.mZiem); m.castShadow = m.receiveShadow = true; return m;
  }
  // wstążka na powierzchni; punkt = {p, u: odsunięcie, h: wysokość, c: kolor}
  wstega(pk, szer, unies, kolor) {
    if (pk.length < 2) return; const P = [], C = [], I = [], c = new T.Color(kolor ?? 0xffffff);
    pk.forEach((q, k) => {
      const nx = -Math.sin(q.p.a), nz = Math.cos(q.p.a), cb = Math.cos(q.b || 0), sb = Math.sin(q.b || 0) * (q.p.strona || 1);
      for (const e of [-1, 1]) { const u = q.u + e * szer / 2 * cb; P.push(q.p.x + nx * u, q.p.y + q.h + unies + e * szer / 2 * sb, q.p.z + nz * u); const k2 = q.c || c; C.push(k2.r, k2.g, k2.b); }
      if (k && !q.nowy) { const a = 2 * k - 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setIndex(I);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.userData.wlasny = true; this.gr.add(m); return m;
  }
  // rider na bandzie jedzie tam, gdzie ściana pasuje do jego pochylenia
  naBandzie(p, v) {
    if (!p.beta) return { u: 0, h: 0, b: 0 };
    const b = Math.min(pochylenie(v, p.Rw), p.beta); return { u: p.strona * BANDA.rt * Math.sin(b) * p.wsp, h: BANDA.rt * (1 - Math.cos(b)) * p.wsp, b };
  }
  pasPredkosci(l, pr) {
    const wLocie = s => pr.loty.some(L => s > L.s0 + 0.02 && s < L.s1 - 0.02), pk = []; let przerwa = true, ost = -9;
    l.S.forEach((p, i) => {
      if (!Number.isFinite(pr.V[i]) || wLocie(p.s)) { przerwa = true; return; }
      if (p.s - ost < 0.1 && !przerwa) return; ost = p.s;
      pk.push({ p, ...this.naBandzie(p, pr.V[i]), c: kolorPredkosci(pr.V[i]).clone(), nowy: przerwa }); przerwa = false;
    });
    this.wstega(pk.map(q => ({ ...q, c: null })), 0.3, 0.045, 0xf2f5f4); this.wstega(pk, 0.2, 0.06);
  }
  loty(prz) {
    const kol = [KOL.wolno, KOL.srednio, KOL.szybko];
    prz.forEach((pr, r) => pr.loty.forEach(L => {
      const S = this.linia.S, pt = [], n = 28, kon = L.poza ? L.s0 + 6 : L.s1, a = naS(S, L.s0);
      for (let k = 0; k <= n; k++) { const s = L.s0 + (kon - L.s0) * k / n, d = s - L.s0; pt.push(new T.Vector3(a.x + Math.cos(a.a) * d, L.tor(s) + 0.06, a.z + Math.sin(a.a) * d)); }
      if (pt[0].distanceTo(pt[n]) < 0.05) return;
      const kr = new T.CatmullRomCurve3(pt), m = new T.Mesh(new T.TubeGeometry(kr, 40, 0.026, 6), new T.MeshBasicMaterial({ color: kol[r] }));
      m.userData.wlasny = true; this.gr.add(m);
      if (!L.poza) { const e = new T.Mesh(new T.SphereGeometry(0.085, 14, 10), new T.MeshBasicMaterial({ color: kol[r] })); e.position.copy(pt[n]); e.userData.wlasny = true; this.gr.add(e); }
    }));
  }
  zaznaczenie(l, st, wer, zazn) {
    l.els.forEach((o, i) => {
      if (wer[i]?.poziom === 2 && i !== zazn) this.obrys(st, i, KOL.uwaga, 0.07);
    });
    if (zazn == null || !l.els[zazn]) return;
    this.obrys(st, zazn, KOL.zazn, 0.08);
    // tyczka 2 m, pasy co 50 cm: jedyna rzecz w scenie, która służy do oceny skali
    const o = l.els[zazn], s = o.ks ? o.sLipa : o.od + o.dlug / 2, q = naS(l.S, s), pk = przekroj(q, l.szer);
    const str = q.strona > 0 ? 1 : -1, u = (str > 0 ? pk[0][0] : pk[pk.length - 1][0]) - str * 0.55;
    const x = q.x - Math.sin(q.a) * u, z = q.z + Math.cos(q.a) * u, y = l.teren.h(x, z);
    for (let k = 0; k < 4; k++) { const m = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.5, 10), new T.MeshLambertMaterial({ color: k % 2 ? 0xf4f4f0 : 0xb3261e })); m.position.set(x, y + 0.25 + k * 0.5, z); m.castShadow = true; m.userData.wlasny = true; this.gr.add(m); }
    this.tyczka = new T.Vector3(x, y + 2.1, z);
  }
  obrys(st, i, kolor, szer) {
    const q = st.filter((x, k) => x.p.el === i || st[k + 1]?.p.el === i); if (q.length < 2) return;
    const kr = f => q.map(x => { const [u, h] = f(x.pk); return { p: x.p, u, h }; });
    this.wstega(kr(k => k[1]), szer, 0.05, kolor); this.wstega(kr(k => k[k.length - 2]), szer, 0.05, kolor);
  }
  uchwyty(l) {
    const s = l.S[0], g = (kol, x, z, y, co) => {
      const m = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.12, 28), new T.MeshLambertMaterial({ color: kol })); m.position.set(x, y + 0.12, z); m.userData.uchwyt = co; m.userData.wlasny = true; this.gr.add(m); return m;
    };
    this.uch = [];
    const d = 2.2, x = s.x - Math.cos(s.a) * 1.1, z = s.z - Math.sin(s.a) * 1.1;
    this.uch.push(g(KOL.zazn, x, z, l.teren.h(x, z), "start"));
    const x2 = s.x - Math.cos(s.a) * (1.1 + d), z2 = s.z - Math.sin(s.a) * (1.1 + d);
    this.uch.push(g(0x14201d, x2, z2, l.teren.h(x2, z2), "kierunek"));
  }

  /* ---------- etykiety: HTML nad sceną, nigdy nie zachodzą na siebie ---------- */
  etykiety(l, prz, zazn) {
    this.et = [];
    const dodaj = (p, html, kl, pri) => this.et.push({ p, html, kl, pri });
    const s = this.uch;
    dodaj(s[0].position.clone().setY(s[0].position.y + 0.5), "przesuń", "uch", 1); dodaj(s[1].position.clone().setY(s[1].position.y + 0.5), "obróć", "uch", 2);
    l.els.forEach((o, i) => {
      const q = naS(l.S, o.ks ? o.sLipa : o.od + o.dlug / 2), v = prz[1].V[naS(l.S, o.od).i ?? 0];
      dodaj(new T.Vector3(q.x, q.y + 0.9, q.z), `${i + 1}${i === zazn && Number.isFinite(v) ? ` · ok. ${Math.round(v * 3.6)} km/h na wjeździe` : ""}`, i === zazn ? "zazn" : "", i === zazn ? 0 : 3 + i);
    });
    if (zazn != null && this.tyczka) dodaj(this.tyczka, "2 m", "miara", 2.5);
    this.et.sort((a, b) => a.pri - b.pri);
    this.etyk.innerHTML = this.et.map(e => `<span class="${e.kl}">${e.html}</span>`).join("");
    [...this.etyk.children].forEach((d, k) => { this.et[k].d = d; this.et[k].w = d.offsetWidth; this.et[k].h = d.offsetHeight; });
  }
  ulozEtykiety() {
    if (!this.et) return; const W = this.el.clientWidth, H = this.el.clientHeight, zaj = [], v = new T.Vector3();
    for (const e of this.et) {
      v.copy(e.p).project(this.cam); const x = (v.x + 1) / 2 * W - e.w / 2, y = (1 - v.y) / 2 * H - e.h;
      const w = !this.siodlo && v.z < 1 && x > 2 && y > 2 && x + e.w < W - 2 && y + e.h < H - 2 && !zaj.some(z => x < z[0] + z[2] + 4 && x + e.w + 4 > z[0] && y < z[1] + z[3] + 3 && y + e.h + 3 > z[1]);
      e.d.style.visibility = w ? "visible" : "hidden"; if (w) { zaj.push([x, y, e.w, e.h]); e.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
    }
  }

  /* ---------- wskaźnik ---------- */
  promien(ev) {
    const b = this.r.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new T.Vector2((ev.clientX - b.left) / b.width * 2 - 1, 1 - (ev.clientY - b.top) / b.height * 2), this.cam); return this.ray;
  }
  wskaznik() {
    const c = this.r.domElement; let dol = null, ciag = null;
    c.addEventListener("pointerdown", ev => {
      dol = [ev.clientX, ev.clientY]; if (this.siodlo) return;
      const u = this.promien(ev).intersectObjects(this.uch || [])[0];
      if (u) { ciag = u.object.userData.uchwyt; this.ster.enabled = false; c.setPointerCapture(ev.pointerId); ev.stopImmediatePropagation(); }
    }, true);
    c.addEventListener("pointermove", ev => {
      if (ciag) { const t = this.promien(ev).intersectObject(this.mTeren)[0]; if (t) this.zd.ciagnij(ciag, t.point.x, t.point.z); return; }
      if (ev.buttons || this.siodlo) return;
      c.style.cursor = this.promien(ev).intersectObjects(this.uch || []).length ? "grab" : this.ray.intersectObject(this.mTor || new T.Object3D()).length ? "pointer" : "default";
    });
    const koniec = ev => {
      if (ciag) { ciag = null; this.ster.enabled = true; this.zd.ciagnijKoniec(); return; }
      if (!dol || Math.hypot(ev.clientX - dol[0], ev.clientY - dol[1]) > 5 || this.siodlo || !this.mTor) return;
      const t = this.promien(ev).intersectObject(this.mTor)[0]; if (t) this.zd.wybierz(this.elNaTroj[t.faceIndex]);
    };
    c.addEventListener("pointerup", koniec); c.addEventListener("pointercancel", () => { ciag = null; this.ster.enabled = true; });
  }

  /* ---------- widoki ---------- */
  widok(co) {
    const b = this.box; if (!b) return; this.siodlo = false; this.cam.fov = 42; this.cam.updateProjectionMatrix();
    const c = b.getCenter(new T.Vector3()), l = this.linia, a = l.S[0], z = l.koniec;
    const kier = Math.hypot(z.x - a.x, z.z - a.z) > 3 ? Math.atan2(z.z - a.z, z.x - a.x) : a.a;
    const pas = (dir, gora) => {                                    // odległość, przy której cała linia mieści się w kadrze
      const f = Math.tan(this.cam.fov * Math.PI / 360), p = dir.clone().multiplyScalar(-1), pr = new T.Vector3().crossVectors(p, gora).normalize(), up = new T.Vector3().crossVectors(pr, p);
      let d = 6; for (const q of l.S) { const v = new T.Vector3(q.x, q.y, q.z).sub(c), g = v.dot(p); d = Math.max(d, (Math.abs(v.dot(pr)) + 2) / (f * this.cam.aspect) - g, (Math.abs(v.dot(up)) + 1.6) / f - g); } return d;
    };
    let d; const Y = new T.Vector3(0, 1, 0);
    if (co === "gora") d = new T.Vector3(-Math.cos(kier - Math.PI / 2) * 0.001, 1, 0.02).normalize();
    else if (co === "bok") d = new T.Vector3(-Math.sin(kier), 0.09, Math.cos(kier)).normalize();
    else d = new T.Vector3(-Math.sin(kier) * 0.85 - Math.cos(kier) * 0.55, 0.55, Math.cos(kier) * 0.85 - Math.sin(kier) * 0.55).normalize();
    this.leciDo(c.clone().addScaledVector(d, pas(d, co === "gora" ? new T.Vector3(0, 0, -1) : Y) * 1.02), c);
  }
  naElement(i) {
    const o = this.linia.els[i]; if (!o || this.siodlo) return; const q = naS(this.linia.S, o.od + o.dlug / 2), R = Math.max(4, o.dlug * 0.62);
    const c = new T.Vector3(q.x, q.y + 0.2, q.z), str = q.strona || 1, k = R / Math.tan(this.cam.fov * Math.PI / 360) / Math.min(1.6, this.cam.aspect);
    this.leciDo(new T.Vector3(q.x + Math.sin(q.a) * str * k * 0.86 - Math.cos(q.a) * k * 0.4, q.y + k * 0.36, q.z - Math.cos(q.a) * str * k * 0.86 - Math.sin(q.a) * k * 0.4), c);
  }
  zSiodla(s) {
    const S = this.linia.S, q = naS(S, s), d = naS(S, s + 6); this.siodlo = true; this.lotK = null;
    this.cam.fov = 62; this.cam.updateProjectionMatrix(); this.cam.position.set(q.x, q.y + 1.55, q.z);
    const kon = s + 6 > this.linia.dlug; this.cam.lookAt(kon ? q.x + Math.cos(q.a) * 6 : d.x, (kon ? q.y : d.y) + 0.45, kon ? q.z + Math.sin(q.a) * 6 : d.z); this.brudna = true;
  }
}
export { RIDERZY };
