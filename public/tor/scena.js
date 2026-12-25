// Widok 3D: teren, ziemia, pas prędkości, tory lotu.
import * as T from "./vendor/three.js";
import { przekroj, stopa, naS, pochylenie, sciana, kontrola, zeskok, BANDA, RIDERZY } from "./linia.js";
import { Ludzik } from "./rider.js";
import { Otoczenie, niebo } from "./otoczenie.js";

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
export function material(opcje, warstwice) {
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
    const s = this.s = new T.Scene(); s.background = new T.Color(KOL.niebo); s.fog = new T.Fog(KOL.niebo, 90, 320); this.kopula = niebo(); s.add(this.kopula);
    this.cam = new T.PerspectiveCamera(42, 1, 0.1, 1400);
    this.ster = new T.OrbitControls(this.cam, r.domElement);
    Object.assign(this.ster, { maxPolarAngle: 1.53, minDistance: 2.5, maxDistance: 420, enableDamping: true, dampingFactor: 0.12, screenSpacePanning: false });
    this.ster.addEventListener("change", () => this.brudna = true);
    this.ster.addEventListener("start", () => { this.lotK = null; });
    s.add(new T.HemisphereLight(0xe9f0f2, 0x8d8a6c, 2.1));
    const sl = this.slonce = new T.DirectionalLight(0xfff4e2, 2.3); sl.castShadow = true; sl.shadow.mapSize.set(2048, 2048);
    sl.shadow.bias = -0.0006; sl.shadow.normalBias = 0.04; sl.shadow.radius = 5; s.add(sl, sl.target);
    this.mTraw = material({ color: KOL.trawa }, true);
    this.mZiem = material({ vertexColors: true, side: T.DoubleSide }, false);
    this.gr = new T.Group(); s.add(this.gr); this.ot = new Otoczenie(s); this.wym = new T.Group(); s.add(this.wym); this.pokazWym = true; this.las = true; this.kamera = "wolna";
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
    if (this.gra) this.grajKlatke();
    if (this.kamera === "wolna") this.ster.update();
    if (!this.brudna) return;
    this.brudna = false; this.kopula.position.copy(this.cam.position); this.ot.odslon(this.cam.position, this.kamera === "wolna" ? this.ster.target : this.cel ?? this.ster.target); this.r.render(this.s, this.cam); this.ulozEtykiety();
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
      t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; this.mTraw.map = t; this.mTraw.color.set(0xffffff); this.mTraw.userData.w.value = 0; this.mTraw.needsUpdate = true; this.otocz(); this.brudna = true;
    }, undefined, () => this.zd.blad?.("Zdjęcie lotnicze się nie wczytało."));
    this.mTraw.needsUpdate = true; this.otocz(); this.brudna = true;
  }
  pokaz(linia, prz, wer, zazn) {
    this.linia = linia; this.prz = prz; this.wer = wer; this.zazn = zazn;
    for (const o of [...this.gr.children]) { this.gr.remove(o); o.geometry?.dispose(); if (o.userData.wlasny) o.material.dispose(); }
    const st = this.stacje(linia);
    this.gr.add(this.siatkaTerenu(linia, st), this.siatkaToru(linia, st)); this.warstwaTras(linia);
    this._st = st; this.otocz();
    this.pasPredkosci(linia, prz[1]);
    this.loty(prz);
    this.zaznaczenie(linia, st, wer, zazn); this.wymiary3D(linia, zazn);
    this.uchwyty(linia);
    this.etykiety(linia, prz, zazn);
    const b = this.box = new T.Box3(); st.forEach(q => b.expandByPoint(new T.Vector3(q.p.x, q.p.y, q.p.z)));
    const c = b.getCenter(new T.Vector3()), R = Math.max(14, b.getSize(new T.Vector3()).length() / 2 + 4), sl = this.slonce;
    sl.position.set(c.x - R * 0.8, c.y + R * 1.25, c.z - R * 0.55); sl.target.position.copy(c); sl.target.updateMatrixWorld();
    Object.assign(sl.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: R * 4 }); sl.shadow.camera.updateProjectionMatrix();
    this.brudna = true;
  }
  otocz() { clearTimeout(this._ot); this._ot = setTimeout(() => { if (!this._st) return; this.ot.buduj(this.linia, this._st, { las: this.las, trawa: !this.mTraw.map }); this.brudna = true; }, this._ot ? 220 : 0); }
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
    let a0 = 1e9, b0 = 1e9, a1 = -1e9, b1 = -1e9; for (const q of st) { a0 = Math.min(a0, q.p.x); a1 = Math.max(a1, q.p.x); b0 = Math.min(b0, q.p.z); b1 = Math.max(b1, q.p.z); }
    if (t.bokX) { x0 = -t.bokX / 2; x1 = -x0; z0 = -t.bokZ / 2; z1 = -z0; } else { x0 = a0 - 60; z0 = b0 - 60; x1 = a1 + 60; z1 = b1 + 60; }
    // gęsto przy linii, coraz rzadziej dalej: 400 m Bike Parku bez zadyszki
    const os = (od, d, p, k) => { const kr = Math.max(0.28, (Math.min(k, d) - Math.max(p, od) + 8) / 360), O = []; for (let x = od; x < d;) { O.push(x); const o = Math.max(0, p - 4 - x, x - k - 4); x += Math.min(Math.max(1, t.krok ?? 2), kr + o * 0.09); if (x > d - kr * 0.5) break; } O.push(d); return O; };
    const OX = os(x0, x1, a0, a1), OZ = os(z0, z1, b0, b1), nx = OX.length - 1, nz = OZ.length - 1, W = nx + 1, N = W * (nz + 1);
    const gdzie = (O, v) => { let a = 0, b = O.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (O[m] <= v) a = m; else b = m; } return a; };
    const P = new Float32Array(N * 3), U = new Float32Array(N * 2), D = new Float32Array(N).fill(1e9);
    for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) {
      const x = OX[i], z = OZ[j]; P[3 * k] = x; P[3 * k + 1] = t.h(x, z); P[3 * k + 2] = z;
      U[2 * k] = (x - x0) / (x1 - x0); U[2 * k + 1] = 1 - (z - z0) / (z1 - z0);
    }
    this.s.fog.near = Math.max(90, (x1 - x0) * 0.5); this.s.fog.far = Math.max(320, (x1 - x0) * 1.7);
    // pod torem teren schodzi pod ziemię, żeby nie przebijał przez ubitą powierzchnię
    for (const q of st) {
      const { p, pk } = q, zas = Math.max(-pk[0][0], pk[pk.length - 1][0]) + 0.5, nxv = -Math.sin(p.a), nzv = Math.cos(p.a);
      const i0 = gdzie(OX, p.x - zas), i1 = gdzie(OX, p.x + zas) + 1, j0 = gdzie(OZ, p.z - zas), j1 = gdzie(OZ, p.z + zas) + 1;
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
    for (const [p, h, k] of this.opisy || []) dodaj(p, h, k ? `wym ${k}` : "wym", 0.5);
    (this.opisyTras || []).forEach(([p, h], i) => dodaj(p, h, "trasa", 40 + i));
    if (zazn != null && this.tyczka) dodaj(this.tyczka, "2 m", "miara", 2.5);
    this.et.sort((a, b) => a.pri - b.pri);
    this.etyk.innerHTML = this.et.map(e => `<span class="${e.kl}">${e.html}</span>`).join("");
    [...this.etyk.children].forEach((d, k) => { this.et[k].d = d; this.et[k].w = d.offsetWidth; this.et[k].h = d.offsetHeight; });
  }
  ulozEtykiety() {
    if (!this.et) return; const W = this.el.clientWidth, H = this.el.clientHeight, b0 = this.el.getBoundingClientRect(), v = new T.Vector3();
    // przyciski i liczniki nad sceną też zajmują miejsce
    const zaj = [...document.querySelectorAll(".widoki,.warstwy,.legenda,#hud,#moj,#kom,#zrodlo,#gracz")].map(d => d.getBoundingClientRect()).filter(b => b.width).map(b => [b.left - b0.left, b.top - b0.top, b.width, b.height]);
    for (const e of this.et) {
      v.copy(e.p).project(this.cam); const x = (v.x + 1) / 2 * W - e.w / 2, y = (1 - v.y) / 2 * H - e.h;
      const w = this.kamera !== "oczy" && !((this.gra || this.kamera !== "wolna") && (this.gra || !e.kl.startsWith("wym"))) && v.z < 1 && x > 2 && y > 2 && x + e.w < W - 2 && y + e.h < H - 2 && !zaj.some(z => x < z[0] + z[2] + 4 && x + e.w + 4 > z[0] && y < z[1] + z[3] + 3 && y + e.h + 3 > z[1]);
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
      dol = [ev.clientX, ev.clientY]; if (this.kamera !== "wolna") return;
      const u = this.promien(ev).intersectObjects(this.uch || [])[0];
      if (u) { ciag = u.object.userData.uchwyt; this.ster.enabled = false; c.setPointerCapture(ev.pointerId); ev.stopImmediatePropagation(); }
    }, true);
    c.addEventListener("pointermove", ev => {
      if (ciag) { const t = this.promien(ev).intersectObject(this.mTeren)[0]; if (t) this.zd.ciagnij(ciag, t.point.x, t.point.z); return; }
      if (ev.buttons || this.kamera !== "wolna") return;
      c.style.cursor = this.promien(ev).intersectObjects(this.uch || []).length ? "grab" : this.ray.intersectObject(this.mTor || new T.Object3D()).length ? "pointer" : "default";
    });
    const koniec = ev => {
      if (ciag) { ciag = null; this.ster.enabled = true; this.zd.ciagnijKoniec(); return; }
      if (!dol || Math.hypot(ev.clientX - dol[0], ev.clientY - dol[1]) > 5 || this.kamera !== "wolna" || !this.mTor) return;
      const t = this.promien(ev).intersectObject(this.mTor)[0]; if (t) this.zd.wybierz(this.elNaTroj[t.faceIndex]);
    };
    c.addEventListener("pointerup", koniec); c.addEventListener("pointercancel", () => { ciag = null; this.ster.enabled = true; });
  }

  /* ---------- widoki ---------- */
  widok(co) {
    const b = this.box; if (!b) return; this.ustawKamere("wolna");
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
    const o = this.linia.els[i]; if (!o || this.kamera !== "wolna") return; const q = naS(this.linia.S, o.od + o.dlug / 2), R = Math.max(4, o.dlug * 0.62);
    const c = new T.Vector3(q.x, q.y + 0.2, q.z), str = q.strona || 1, k = R / Math.tan(this.cam.fov * Math.PI / 360) / Math.min(1.6, this.cam.aspect);
    this.leciDo(new T.Vector3(q.x + Math.sin(q.a) * str * k * 0.86 - Math.cos(q.a) * k * 0.4, q.y + k * 0.36, q.z - Math.cos(q.a) * str * k * 0.86 - Math.sin(q.a) * k * 0.4), c);
  }

  /* ---------- wymiary w 3D: te same liczby co na rysunku, na prawdziwej bryle ---------- */
  wymiary3D(l, zazn) {
    for (const o of [...this.wym.children]) { this.wym.remove(o); o.geometry.dispose(); }
    this.opisy = []; const o = l.els[zazn]; if (!o || !this.pokazWym) return;
    this.mWym ??= new T.MeshBasicMaterial({ color: 0x14201d, depthTest: false, transparent: true }); this.mWymJ ??= new T.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }); this.mKat ??= new T.MeshBasicMaterial({ color: KOL.zazn, depthTest: false, transparent: true, opacity: 0.34, side: T.DoubleSide });
    const n1 = (v, d = 2) => v.toFixed(d).replace(".", ","), st = r => Math.round(r * 57.29578), Y = new T.Vector3(0, 1, 0);
    const kreska = (a, b, g = 0.011) => { const d = b.clone().sub(a), L = d.length(); if (L < 1e-3) return; for (const [m, r, ro] of [[this.mWymJ, g * 2.3, 20], [this.mWym, g, 21]]) { const q = new T.Mesh(new T.CylinderGeometry(r, r, L, 6), m); q.position.copy(a).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(Y, d.clone().divideScalar(L)); q.renderOrder = ro; this.wym.add(q); } };
    const przer = (a, b) => { const L = a.distanceTo(b), n = Math.max(2, Math.round(L / 0.16)); for (let i = 0; i < n; i += 2) kreska(a.clone().lerp(b, i / n), a.clone().lerp(b, Math.min(1, (i + 1) / n)), 0.008); };
    const wym = (a, b, t, k) => { kreska(a, b); for (const p of [a, b]) kreska(p.clone().add(new T.Vector3(0, 0.06, 0)), p.clone().add(new T.Vector3(0, -0.06, 0)), 0.014); this.opisy.push([a.clone().lerp(b, 0.5).add(new T.Vector3(0, 0.1, 0)), t, k]); };
    // punkt na bliższej krawędzi toru
    const str = this.strona = (naS(l.S, o.od + o.dlug / 2).strona || 1), wB = l.szer / 2 + 0.04;
    const pkt = (s, y, u = -str * wB) => { const q = naS(l.S, s); return new T.Vector3(q.x - Math.sin(q.a) * u, y ?? q.y, q.z + Math.cos(q.a) * u); };
    // kąt: wycinek między poziomem a kierunkiem, w pionowej płaszczyźnie jazdy
    const klin = (c, kx, kz, od, doK, r, t, k) => {
      const P = [c.x, c.y, c.z], I = [], n = 16, p = a => new T.Vector3(c.x + kx * Math.cos(a) * r, c.y + Math.sin(a) * r, c.z + kz * Math.cos(a) * r);
      for (let i = 0; i <= n; i++) { const q = p(od + (doK - od) * i / n); P.push(q.x, q.y, q.z); if (i) I.push(0, i, i + 1); }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = new T.Mesh(g, this.mKat); m.renderOrder = 19; this.wym.add(m);
      kreska(c, p(od).sub(c).multiplyScalar(1.15).add(c), 0.008); kreska(c, p(doK).sub(c).multiplyScalar(1.3).add(c), 0.014);
      this.opisy.push([p((od + doK) / 2).sub(c).multiplyScalar(1.25).add(c), t, k]);
    };
    const e = o.e, S = l.S, ca = Math.cos(o.a0), sa = Math.sin(o.a0);
    if (o.ks) {
      const k = o.ks, kon = kontrola(l, o), A = pkt(o.od), B = pkt(o.sLipa), C = pkt(o.od + k.xKoniecBlatu), g = naS(S, o.sLipa).grunt, z = zeskok(l, o);
      wym(new T.Vector3(B.x, g, B.z), B, `${n1(k.h)} m`);
      const gora = new T.Vector3(0, 0.05, 0); przer(A.clone().add(gora), B.clone().add(gora)); this.opisy.push([A.clone().lerp(B, 0.42).add(new T.Vector3(0, 0.12, 0)), `najazd ${n1(kon.dl)} m, ugięcie ${Math.round(kon.ug * 100)} cm`]);
      klin(B, ca, sa, 0, kon.kat, Math.max(0.8, k.h * 1.1), `lipa ${st(kon.kat)}° od poziomu`, "kat");
      wym(B.clone().add(gora), C.clone().add(gora), `blat ${n1(k.xk)} m`);
      if (e.rk != null) { const Cg = naS(S, o.od + k.xKoniecBlatu).grunt; wym(new T.Vector3(C.x, Cg, C.z), C, `${n1(C.y - Cg)} m`); }
      if (z.kat > 0.02) klin(pkt(z.s), ca, sa, 0, -z.kat, 0.75, `zeskok ${st(z.kat)}° od poziomu`, "kat");
    } else if (e.typ === "garby") {
      const s1 = o.od + e.dl / 2, q = naS(S, s1), B = pkt(s1), up = new T.Vector3(0, 0.05, 0); wym(new T.Vector3(B.x, q.grunt, B.z), B, `${n1(e.h)} m`);
      if (e.n > 1) wym(B.clone().add(up), pkt(s1 + e.dl).add(up), `co ${n1(e.dl)} m`);
      let mk = 0, ms = s1; for (let d = 0.1; d < e.dl / 2; d += 0.05) { const a = naS(S, o.od + d - 0.05), b = naS(S, o.od + d + 0.05), kt = Math.atan2(b.y - a.y, 0.1); if (kt > mk) { mk = kt; ms = o.od + d; } }
      klin(pkt(ms), ca, sa, 0, mk, 0.7, `stok ${st(mk)}°`, "kat");
    } else if (e.typ === "banda") {
      const q = naS(S, o.od + o.dlug / 2), w = sciana(q, l.szer), zn = q.strona, nx = -Math.sin(q.a) * zn, nz = Math.cos(q.a) * zn, P = (u, y) => new T.Vector3(q.x + nx * u, q.y + y, q.z + nz * u);
      const pk = przekroj(q, l.szer), podst = Math.abs((zn > 0 ? pk[pk.length - 2] : pk[1])[0]), py = (zn > 0 ? pk[pk.length - 2] : pk[1])[1];
      wym(P(w.od, 0), P(w.od, w.h), `${n1(w.h)} m`); klin(P(podst, py), nx, nz, 0, w.kat, 0.6, `ściana ${st(w.kat)}°`, "kat");
      przer(P(-e.r, 0.05), P(0, 0.05)); this.opisy.push([P(-e.r * 0.45, 0.15), `promień ${n1(e.r, 1)} m`]);
    } else {
      const A = pkt(o.od), B = pkt(o.do), sp = Math.atan2(A.y - B.y, o.dlug), up = new T.Vector3(0, 0.06, 0); wym(A.add(up), B.add(up), `${n1(e.dl, 1)} m`);
      if (Math.abs(sp) > 0.005) this.opisy.push([pkt(o.od + o.dlug * 0.25).add(new T.Vector3(0, 0.12, 0)), `${sp > 0 ? "w dół" : "pod górę"} ${n1(Math.abs(Math.tan(sp)) * 100, 0)}%`, "kat"]);
    }
  }

  /* ---------- istniejące trasy jako kontury na terenie ---------- */
  ustawTrasy(t) { this.trasy = t; }
  warstwaTras(l) {
    this.opisyTras = []; if (!this.trasy?.length || !l.teren.N0) return;
    for (const tr of this.trasy) {
      this._mt ??= {}; const mat = this._mt[tr.kolor] ??= new T.MeshBasicMaterial({ color: tr.kolor, side: T.DoubleSide }), P = [];
      for (const lam of tr.linie) for (let i = 1; i < lam.length; i++) { const [a, b] = [lam[i - 1], lam[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let k = 0; k < n; k++) for (const f of [k / n, (k + 1) / n]) { const x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f; if (Math.abs(x) < l.teren.bokX / 2 && Math.abs(z) < l.teren.bokZ / 2) P.push(x, l.teren.h(x, z) + 0.3, z); else P.push(NaN, NaN, NaN); } }
      const Q = []; for (let i = 0; i < P.length; i += 6) if (Number.isFinite(P[i] + P[i + 3])) Q.push(...P.slice(i, i + 6)); if (!Q.length) continue;
      const W = [], w = l.teren.bokX > 200 ? 0.3 : 0.12;
      for (let i = 0; i < Q.length; i += 6) { const [ax, ay, az, bx, by, bz] = Q.slice(i, i + 6), d = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / d * w, uz = (bz - az) / d * w, A = [ax - ux - uz, ay, az - uz + ux], B = [ax - ux + uz, ay, az - uz - ux], C = [bx + ux - uz, by, bz + uz + ux], D = [bx + ux + uz, by, bz + uz - ux]; W.push(...A, ...B, ...C, ...B, ...D, ...C); }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(W, 3)); this.gr.add(new T.Mesh(g, mat));
      if (tr.opis && Math.abs(tr.opis[0]) < l.teren.bokX / 2 && Math.abs(tr.opis[1]) < l.teren.bokZ / 2) this.opisyTras.push([new T.Vector3(tr.opis[0], l.teren.h(...tr.opis) + 1.2, tr.opis[1]), tr.nazwa]);
    }
  }

  /* ---------- puszczanie riderów ---------- */
  // lista: [{ nagranie, kolor, skala, start }]; start = opóźnienie w sekundach
  ustawRiderow(lista) {
    this.rid ??= new Map(); const uz = new Set();
    this.jazda = lista.map(q => { const k = q.id; uz.add(k); let m = this.rid.get(k); if (!m) { m = new Ludzik(q.kolor, q.skala); this.rid.set(k, m); this.s.add(m.g); } return { ...q, m }; });
    for (const [k, m] of this.rid) if (!uz.has(k)) m.g.visible = false;
    this.calosc = Math.max(0.1, ...lista.map(q => q.start + q.nagranie.czas)) + 0.8; this.czas = Math.min(this.czas ?? 0, this.calosc); this.pozy();
  }
  pozy() {
    if (!this.jazda) return; let sled = null;
    for (const q of this.jazda) { q.p = q.m.poza(q.nagranie, this.czas - q.start); q.dojechal = this.czas - q.start >= q.nagranie.czas; if (q.id === this.sledzony) sled = q; }
    this.sled = sled ?? this.jazda[0]; this.zaRiderem(); this.zd.licznik?.(this.czas, this.jazda, this.sled); this.brudna = true;
  }
  graj(tak) { this.gra = tak; this._tk = performance.now(); if (tak && this.czas >= this.calosc - 0.01) { this.czas = 0; this.kamG = null; } this.zd.gra?.(tak); this.brudna = true; }
  grajKlatke() {
    const t = performance.now(), dt = Math.min(0.25, (t - this._tk) / 1000) * (this.tempo ?? 1); this._tk = t; this.dtK = dt; this.czas += dt;
    if (this.czas >= this.calosc) { this.czas = this.calosc; this.graj(false); } this.pozy();
  }
  ustawCzas(t) { this.czas = Math.min(this.calosc, Math.max(0, t)); this.kamG = null; this.pozy(); }
  ustawKamere(co) {
    this.kamera = co; this.lotK = null; this.kamG = null; this.ster.enabled = co === "wolna"; this.cam.up.set(0, 1, 0); const f = co === "oczy" ? 74 : co === "wolna" ? 42 : 48;
    if (this.cam.fov !== f) { this.cam.fov = f; this.cam.updateProjectionMatrix(); } for (const q of this.jazda || []) { q.m.glowa.visible = true; }
    if (co !== "wolna") this.pozy(); this.brudna = true;
  }
  zaRiderem() {
    const q = this.sled; if (!q || this.kamera === "wolna") return; const p = q.p, X = q.m.X, h = this.linia.teren.h, a = p.a, sr = q.m.g.position;
    q.m.glowa.visible = this.kamera !== "oczy"; this.cel = sr;
    let poz, cel;
    if (this.kamera === "oczy") { poz = q.m.oczy.clone(); cel = poz.clone().addScaledVector(new T.Vector3(Math.cos(a), Math.max(-0.45, Math.min(0.3, X.y)) * 0.6 - 0.16, Math.sin(a)), 8); this.cam.up.copy(new T.Vector3(0, 1, 0).lerp(q.m.U, 0.45).normalize()); }
    else {
      this.cam.up.set(0, 1, 0); const str = q.p.strona || 1, tyl = this.kamera === "tyl";
      poz = tyl ? new T.Vector3(sr.x - Math.cos(a) * 4.2, sr.y + 2.0, sr.z - Math.sin(a) * 4.2) : new T.Vector3(sr.x + Math.sin(a) * 5.2 * (this.bokK ?? str) + Math.cos(a) * 1.1, sr.y + 1.15, sr.z - Math.cos(a) * 5.2 * (this.bokK ?? str) + Math.sin(a) * 1.1);
      cel = new T.Vector3(sr.x + Math.cos(a) * (tyl ? 2.2 : 0.4), sr.y + (tyl ? 0.75 : 0.8), sr.z + Math.sin(a) * (tyl ? 2.2 : 0.4));
      const k = this.kamG; if (k) { const f = 1 - Math.exp(-(this.dtK ?? 0.016) / 0.16), g = 1 - Math.exp(-(this.dtK ?? 0.016) / 0.07); k.p.lerp(poz, f); k.c.lerp(cel, g); } else this.kamG = { p: poz, c: cel };
      poz = this.kamG.p.clone(); cel = this.kamG.c; poz.y = Math.max(poz.y, h(poz.x, poz.z) + 0.5);
    }
    this.cam.position.copy(poz); this.cam.lookAt(cel);
    if (this.kamera !== "oczy") this.ster.target.copy(cel);
  }
}
export { RIDERZY };
