// Niebo, trawa i drzewa: dla skali i klimatu. Drzewa są zmyślone, dlatego na prawdziwym terenie
// domyślnie ich nie ma (nie wiemy, gdzie rosną).
import * as T from "./vendor/three.js";
const los = z => () => (z = (z * 1664525 + 1013904223) >>> 0) / 2 ** 32;

export function niebo() {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 d;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float s(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 n=normalize(d);float y=max(n.y,0.);vec3 c=mix(vec3(.780,.820,.816),vec3(.42,.58,.68),pow(y,.6));
        vec2 q=n.xz/(n.y+.18)*1.6;float o=s(q)*.55+s(q*2.3)*.3+s(q*5.)*.15;c=mix(c,vec3(.93,.95,.95),smoothstep(.48,.78,o)*smoothstep(.02,.3,y)*.75);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` });
  const k = new T.Mesh(new T.SphereGeometry(600, 32, 16), m); k.renderOrder = -10; k.frustumCulled = false; return k;
}

// Tło do jazdy: dalszy las we mgle, tam gdzie kończą się prawdziwe drzewa ze skanu. Kolor mgły ten sam co w scenie.
export function tloLasu(mgla) {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uM: { value: mgla } },
    vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 d;uniform vec3 uM;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float s(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float pnie(float a,float n,float w){float i=floor(a*n),f=fract(a*n)-.5,o=(h(vec2(i,n))-.5)*.6,g=w*(.5+h(vec2(n,i)));return (1.-smoothstep(g,g+.10,abs(f-o)))*step(.25,h(vec2(i+.5,n)));}
      void main(){ vec3 n=normalize(d); float a=atan(n.z,n.x)/6.2831853+.5,y=n.y; vec3 c=mix(uM,vec3(.86,.93,.90),smoothstep(.0,.5,y));
        float ko=s(vec2(a*170.,y*46.))*.5+s(vec2(a*420.,y*120.))*.3+s(vec2(a*900.,y*260.))*.2, prog=mix(.80,.34,smoothstep(.05,.24,y))+.30*smoothstep(.45,.95,y);
        float p1=pnie(a,340.,.10),p2=pnie(a+.31,190.,.13); float ni=1.-smoothstep(.10,.30,y); c=mix(c,uM*.86,p1*.55*ni); c=mix(c,uM*.74,p2*.6*ni); c=mix(c,uM*vec3(.66,.80,.56),smoothstep(prog-.07,prog+.07,ko)*.72);
        c=mix(uM,c,smoothstep(-.03,.03,y)); gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` });
  const k = new T.Mesh(new T.SphereGeometry(600, 48, 24), m); k.renderOrder = -10; k.frustumCulled = false; k.visible = false; return k;
}

function zlacz(cz) {                                   // [geometria, kolor] → jedna geometria z kolorem wierzchołków
  const P = [], N = [], C = [];
  for (const [g0, kol] of cz) { const g = g0.index ? g0.toNonIndexed() : g0, c = new T.Color(kol); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); return g;
}
const stozek = (r, h, y, n = 9) => new T.ConeGeometry(r, h, n, 1).translate(0, y, 0);
const pien = (r, h) => new T.CylinderGeometry(r * 0.7, r, h, 7).translate(0, h / 2, 0);
const kula = (r, x, y, z) => new T.IcosahedronGeometry(r, 1).translate(x, y, z);
const GAT = () => [
  zlacz([[pien(0.16, 2), 0x5d4a3a], [stozek(1.7, 3.2, 2.9), 0x3b5636], [stozek(1.35, 2.8, 4.5), 0x44623d], [stozek(0.9, 2.4, 6.1), 0x4e6e45]]),
  zlacz([[pien(0.15, 3.4), 0x6b5b49], [kula(1.5, 0, 4.6, 0), 0x5d7a3e], [kula(1.1, 0.95, 3.9, 0.3), 0x55723a], [kula(1.05, -0.8, 4.1, -0.5), 0x668446], [kula(0.95, 0.1, 5.7, 0.2), 0x6f8c4c]]),
];

// prawdziwe drzewa z LIDAR-u: wysokie (7 m w skali 1) i krzak (1 m)
const GATL = () => [zlacz([[pien(0.09, 4.4), 0x7a7264], [kula(1.45, 0, 5.1, 0), 0x5d7a3e], [kula(1.1, 0.8, 4.4, 0.3), 0x55723a], [kula(1.05, -0.7, 4.6, -0.5), 0x668446], [kula(0.9, 0.1, 6, 0.2), 0x6f8c4c]]), zlacz([[kula(0.55, 0, 0.45, 0), 0x74854a], [kula(0.4, 0.4, 0.35, 0.2), 0x6b7c44], [kula(0.4, -0.35, 0.4, -0.25), 0x7d8f52]])];

export class Otoczenie {
  constructor(scena) { this.gr = new T.Group(); scena.add(this.gr); this.mat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }); this.gat = null; this.drz = []; }
  // st: stacje toru (p, pk) — nic nie rośnie na torze ani na skarpie
  buduj(l, st, { las, trawa }) {
    for (const o of [...this.gr.children]) { this.gr.remove(o); o.dispose?.(); if (o.userData.g) o.geometry.dispose(); }
    this.drz = []; const r = los(11), t = l.teren, rzad = st.filter((_, i) => i % 3 === 0);
    const odl = (x, z) => { let m = 1e9; for (const q of rzad) { const d = Math.hypot(x - q.p.x, z - q.p.z) - Math.max(-q.pk[0][0], q.pk[q.pk.length - 1][0]); if (d < m) m = d; } return m; };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of rzad) { x0 = Math.min(x0, q.p.x); x1 = Math.max(x1, q.p.x); z0 = Math.min(z0, q.p.z); z1 = Math.max(z1, q.p.z); }
    const wTer = (x, z) => !t.bokX || (Math.abs(x) < t.bokX / 2 - 1 && Math.abs(z) < t.bokZ / 2 - 1), M = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), c = new T.Color();
    if (las) {
      const praw = !!t.drzewa, mie = [[], []]; if (this.praw !== praw) { this.gat = praw ? GATL() : GAT(); this.praw = praw; }
      if (praw) for (const d of t.drzewa) { if (!wTer(d.x, d.z)) continue; const m = d.h >= 10 ? 0 : 1; mie[m].push({ x: d.x, z: d.z, y: t.h(d.x, d.z) - 0.1, s: m ? Math.max(d.r, d.h * 0.36) : d.r / 1.7, sy: m ? d.h : d.h / 7, o: r() * 6.3 }); }
      else for (let k = 0; k < 2600 && mie[0].length + mie[1].length < 300; k++) {
        const x = x0 - 45 + r() * (x1 - x0 + 90), z = z0 - 45 + r() * (z1 - z0 + 90), d = odl(x, z); if (d < 7 || !wTer(x, z) || r() > 0.25 + d / 40) continue;
        mie[r() < 0.6 ? 0 : 1].push({ x, z, y: t.h(x, z) - 0.1, s: 0.75 + r() * 0.85, o: r() * 6.3 });
      }
      mie.forEach((m, i) => { const im = new T.InstancedMesh(this.gat[i], this.mat, m.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; m.forEach((d, k) => { d.im = im; d.k = k; d.w = 1; im.setMatrixAt(k, this.macierz(d, 1)); im.setColorAt(k, c.setScalar(0.85 + 0.3 * r())); }); this.gr.add(im); this.drz.push(...m); });
    }
    if (trawa) {
      const g = new T.BufferGeometry(), P = []; for (let i = 0; i < 4; i++) { const a = i * 1.57, w = 0.028, h = 0.12 + 0.04 * (i % 2), dx = Math.cos(a), dz = Math.sin(a), e = 0.07; P.push(dx * 0.03 - dz * w, 0, dz * 0.03 + dx * w, dx * 0.03 + dz * w, 0, dz * 0.03 - dx * w, dx * e * 1.6, h, dz * e * 1.6); }
      g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
      const im = new T.InstancedMesh(g, new T.MeshLambertMaterial({ side: T.DoubleSide }), 7000); let n = 0; im.userData.g = true;
      for (let k = 0; k < 16000 && n < 7000; k++) {
        const s = rzad[(r() * rzad.length) | 0], a = r() * 6.3, d = 0.9 + r() ** 1.6 * 11, x = s.p.x + Math.cos(a) * d, z = s.p.z + Math.sin(a) * d; if (!wTer(x, z) || odl(x, z) < 0.12) continue;
        q.setFromAxisAngle(Y, r() * 6.3); const w = 0.6 + r() * 0.9; M.compose(new T.Vector3(x, t.h(x, z) - 0.01, z), q, new T.Vector3(w, w * (0.7 + r() * 0.7), w)); im.setMatrixAt(n, M); im.setColorAt(n, c.setHex(r() < 0.5 ? 0x7d8c50 : 0x92a05f).multiplyScalar(0.8 + r() * 0.35)); n++;
      }
      im.count = n; im.receiveShadow = true; im.frustumCulled = false; this.gr.add(im);
    }
  }
  macierz(d, w) { if (d.sy) return new T.Matrix4().compose(new T.Vector3(d.x, d.y, d.z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), d.o), new T.Vector3(d.s, d.sy, d.s).multiplyScalar(Math.max(w, 0.0001))); return new T.Matrix4().compose(new T.Vector3(d.x, d.y, d.z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), d.o), new T.Vector3().setScalar(d.s * Math.max(w, 0.0001))); }
  // drzewo między kamerą a tym, na co patrzymy, znika
  odslon(k, c) {
    const dx = c.x - k.x, dz = c.z - k.z, L2 = dx * dx + dz * dz || 1; let zm = false;
    for (const d of this.drz) {
      const f = ((d.x - k.x) * dx + (d.z - k.z) * dz) / L2, ff = Math.max(-0.05, Math.min(1, f)), o = Math.hypot(d.x - k.x - dx * ff, d.z - k.z - dz * ff), w = o < 2.5 + 5 * Math.sqrt(L2) / 22 * (1 - 0.6 * Math.max(0, ff)) && f < 0.96 ? 0 : 1;
      if (w !== d.w) { d.w = w; d.im.setMatrixAt(d.k, this.macierz(d, w)); d.im.instanceMatrix.needsUpdate = true; zm = true; }
    } return zm;
  }
}
