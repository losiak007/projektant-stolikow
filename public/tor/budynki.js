// Budynki z bliska: połacie dachów z chmury lasera, dachówka i część elewacji ze zdjęcia lotniczego. Dane: dane/las/bud/, poza Gitem jak pak/.
// Kwadraty 128 m wokół patrzącego. Dalej zostają proste bryły z budynki.bin; tam, gdzie kwadrat jest wczytany, proste bryły znikają (maska).
import * as T from "./vendor/three.js";
import * as D from "./las.js";
const B = 128;
export function budynki3d({ s, P, SE, SN, uEx, uZ, uSl, uMapa, slaby }) {
  const gr = new T.Group(), bl = new Map(); s.add(gr); let spis = null, tG = 0, wToku = 0;
  const i0 = Math.floor(P.E0 / B), j0 = Math.floor((P.N1 - P.bokZ) / B), nx = Math.ceil(P.bokX / B) + 1, ny = Math.ceil(P.bokZ / B) + 1, maska = new T.DataTexture(new Uint8Array(nx * ny), nx, ny, T.RedFormat); maska.unpackAlignment = 1; maska.needsUpdate = true;
  D.json("bud/index.json").then(q => { spis = q; }, () => { spis = {}; });
  const pusta = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); pusta.needsUpdate = true;
  const material = () => {
    const m = new T.MeshLambertMaterial({ side: T.DoubleSide }), u = { uEx, uZ, uSl, uMapa, uTx: { value: pusta }, uJest: { value: 0 } }; m.wl = u; m.customProgramCacheKey = () => "bud3d";
    m.onBeforeCompile = q => {
      Object.assign(q.uniforms, u);
      q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nattribute float aB,aT;attribute vec2 aU;attribute vec3 aK;attribute vec4 aS;uniform float uEx,uZ;varying float vT;varying vec2 vU;varying vec3 vK,vG;varying vec4 vS;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvT=aT;vU=aU;vK=aK;vS=aS;vG=normal;transformed.y=aB*uEx+position.y*uZ-(1.-uZ)*3.;");
      q.fragmentShader = q.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uTx;uniform float uJest,uMapa;uniform vec3 uSl;varying float vT;varying vec2 vU;varying vec3 vK,vG;varying vec4 vS;")
        .replace("#include <map_fragment>", `vec3 bk=vK*vK; float zd=0.;
        if(vU.x>=0.&&uJest>0.){ bk=mix(bk,texture2D(uTx,vU).rgb,uJest); zd=uJest; }
        if(vT>.5&&vT<1.5&&vS.z>2.4&&vS.w>2.3){                     // okna na ścianach, których nie widać z samolotu: rozstaw umowny, liczba pięter z wysokości
          float n=max(1.,floor(vS.w/2.75+.25)), fh=vS.w/n, k=max(1.,floor(vS.z/2.9)), cw=vS.z/k; vec2 c=vec2(fract(vS.x/cw)*cw-cw*.5, vS.y-floor(vS.y/fh)*fh-1.55), e=max(fwidth(vec2(vS.x,vS.y)),vec2(.01)), pol=vec2(.62,.7);
          vec2 a=smoothstep(pol+.09+e,pol+.09-e,abs(c)), b=smoothstep(pol+e,pol-e,abs(c)); float ram=a.x*a.y*step(0.,vS.y)*step(vS.y,vS.w), sz=b.x*b.y*step(0.,vS.y)*step(vS.y,vS.w)*(1.-.8*smoothstep(.035+e.x,.035-e.x,abs(c.x))); float dal=1.-smoothstep(.35,1.1,e.x);
          bk=mix(bk,vec3(.72,.71,.68),ram*dal*.9); bk=mix(bk,vec3(.055,.075,.09)+.05*smoothstep(-.6,.7,c.y),sz*dal); }
        if(vT>.5&&vT<2.5) bk*=mix(.72,1.,smoothstep(-.1,1.2,vS.y));  // ciemniejszy cokół osadza dom w ziemi
        diffuseColor.rgb=bk;`)
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nif(zd>0.) normal=normalize(mix(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),.6*zd));")   // zdjęcie ma już w sobie światło, więc cieniujemy je słabiej
        .replace("#include <opaque_fragment>", "vec3 gn=normalize(vG); float ld=max(0.,dot(gn,normalize(uSl))); outgoingLight=mix(outgoingLight,diffuseColor.rgb*mix(.62+.5*ld,.9+.14*ld,zd),uMapa);\n#include <opaque_fragment>");
    };
    return m;
  };
  function siatka(k, d) {
    const [I, J] = k.split("_").map(Number), ox = I * B - SE, oz = SN - J * B, V = [], N = [], U = [], K = [], S = [], TT = [], GG = [];
    for (const b of d.b) {
      const g = b.g / 100, x = i => b.v[2 * i] / 100, y = i => b.v[2 * i + 1] / 100, h = (l, a, c) => b.p[l - 1][0] * a + b.p[l - 1][1] * c + b.p[l - 1][2] / 100 - g, los = Math.abs(Math.sin(b.v[0] * 12.9 + b.v[1] * 7.3)), [tx, ty, tf, px, py, pw, ph] = b.t, co = Math.cos(tf), si = Math.sin(tf);
      const uv = (a, c) => [(px + (a * co + c * si - tx / 100) / (b.s[0] / 100) * pw) / 1024, (py + (-a * si + c * co - ty / 100) / (b.s[1] / 100) * ph) / d.h];
      const dach = b.d.map(v => v / 255); let sc = b.c.map(v => v / 255); { const mx = Math.max(...sc), w = [[0.86, 0.82, 0.73], [0.84, 0.83, 0.8], [0.82, 0.76, 0.64], [0.78, 0.78, 0.76]][Math.floor(los * 3.99)]; sc = mx < 0.2 ? w : sc.map((v, i) => 0.45 * w[i] + 0.55 * Math.min(0.92, v / mx * 0.86)); }
      const p3 = (a, hh, c, uu, kk, ss, t) => { V.push(ox + a, hh, oz - c); U.push(...uu); K.push(...kk); S.push(...ss); TT.push(t); GG.push(g); };
      const tr = (A, C, E, uu, kk, ss, t) => { const u1 = C.map((v, i) => v - A[i]), u2 = E.map((v, i) => v - A[i]), n = [u1[1] * -u2[2] + u1[2] * u2[1], -u1[2] * u2[0] + u1[0] * u2[2], 0]; n[0] = u1[1] * (-u2[2]) - (-u1[2]) * u2[1]; n[1] = (-u1[2]) * u2[0] - u1[0] * (-u2[2]); n[2] = u1[0] * u2[1] - u1[1] * u2[0]; const l = Math.hypot(...n); if (l < 1e-6) return; [A, C, E].forEach((q, i) => { p3(q[0], q[1], q[2], uu[i], kk, ss[i], t); N.push(n[0] / l, n[1] / l, n[2] / l); }); };
      const BU = [-1, -1], ZS = [0, 9, 0, 0];
      for (const [l, R] of b.r) {                                 // połacie
        const pt = R.map(r => r.map(i => new T.Vector2(x(i), y(i)))), ar = pt.map(r => T.ShapeUtils.area(r)), zew = pt.filter((_, i) => ar[i] > 0.05), dz = pt.filter((_, i) => ar[i] < -0.05);
        for (const z of zew) {
          const wn = zew.length === 1 ? dz : dz.filter(q => { const { x: a, y: c } = q[0]; let w = false; for (let i = 0, j = z.length - 1; i < z.length; j = i++) if ((z[i].y > c) !== (z[j].y > c) && a < (z[j].x - z[i].x) * (c - z[i].y) / (z[j].y - z[i].y) + z[i].x) w = !w; return w; }), W = [z, ...wn].flat();
          for (const f of T.ShapeUtils.triangulateShape(z, wn)) { const q = f.map(i => W[i]); tr(...q.map(a => [a.x, h(l, a.x, a.y), a.y]), q.map(a => uv(a.x, a.y)), dach, [ZS, ZS, ZS], 0); }
        }
      }
      const pas = (a, c, x1, y1, x2, y2, h1a, h1b, h2a, h2b, uu, kk, t) => { const A = [x1, h1a, y1], C = [x2, h2a, y2], E = [x2, h2b, y2], F = [x1, h1b, y1]; tr(A, C, E, [uu, uu, uu], kk, [ZS, ZS, ZS], t); tr(A, E, F, [uu, uu, uu], kk, [ZS, ZS, ZS], t); };
      const kraw = dach.map(v => v * 0.8);
      for (const [i, j, l, p] of b.e) {                           // brzeg dachu i uskoki między połaciami
        const a = [x(i), y(i)], c = [x(j), y(j)]; if (l && p) { const u1 = h(l, ...a), u2 = h(l, ...c), w1 = h(p, ...a), w2 = h(p, ...c), m = Math.max(Math.abs(u1 - w1), Math.abs(u2 - w2)); if (m > 0.02) pas(0, 0, ...a, ...c, w1, u1, w2, u2, BU, m < 0.6 ? kraw : sc, 3); }
        else { const e = l || p, u1 = h(e, ...a), u2 = h(e, ...c); pas(0, 0, ...a, ...c, u1 - 0.2, u1, u2 - 0.2, u2, BU, kraw, 3); }
      }
      for (const w of b.w) {                                      // ściany
        const [x1, y1, x2, y2] = w.map ? w.slice(0, 4).map(v => v / 100) : w, tt = w[4], L = Math.hypot(x2 - x1, y2 - y1), n = tt.length / 2; let mx = -9; for (let i = 0; i < n; i++) mx = Math.max(mx, tt[2 * i + 1] / 100 - g);
        const hw = a => { let i = 0; while (i < n - 2 && tt[2 * i + 2] < a) i++; const f = Math.min(1, (a - tt[2 * i]) / Math.max(1, tt[2 * i + 2] - tt[2 * i])); return (tt[2 * i + 1] + (tt[2 * i + 3] - tt[2 * i + 1]) * f) / 100 - g; }, mn = Math.min(hw(L * 14), hw(L * 86));   // okna sięgają okapu, nie szczytu
        const foto = w.length > 5, t = foto ? 2 : 1, u = (a, hh) => foto ? [(w[5] + 0.5 + a / L * (w[7] - 1)) / 1024, (w[6] + 0.5 + Math.min(1, Math.max(0, hh / mx)) * (w[8] - 1)) / d.h] : BU, q = (a, hh) => [x1 + (x2 - x1) * a / L, hh, y1 + (y2 - y1) * a / L], ss = (a, hh) => [a, hh, L, mn];
        for (let i = 0; i < n - 1; i++) { const a = Math.min(L, tt[2 * i] / 100), c = Math.min(L, tt[2 * i + 2] / 100), ha = tt[2 * i + 1] / 100 - g, hc = tt[2 * i + 3] / 100 - g; for (const f of [[[a, 0], [c, 0], [c, hc]], [[a, 0], [c, hc], [a, ha]], [[a, -4], [c, -4], [c, 0]], [[a, -4], [c, 0], [a, 0]]]) tr(...f.map(z => q(...z)), f.map(z => u(...z)), sc, f.map(z => ss(...z)), t); }
      }
      for (const [kx, ky, w, dd, f, z, z0] of b.k) {                  // kominy
        const c = Math.cos(f), e = Math.sin(f), H = z / 100 - g, H0 = z0 / 100 - g, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, o]) => [kx / 100 + (a * w * c - o * dd * e) / 200, ky / 100 + (a * w * e + o * dd * c) / 200]), kk = [0.62, 0.5, 0.43];
        q.forEach((a, i) => { const o = q[(i + 1) % 4]; pas(0, 0, ...a, ...o, H0, H, H0, H, BU, kk, 3); }); const G4 = q.map(a => [a[0], H, a[1]]); tr(G4[0], G4[1], G4[2], [BU, BU, BU], [0.4, 0.38, 0.37], [ZS, ZS, ZS], 3); tr(G4[0], G4[2], G4[3], [BU, BU, BU], [0.4, 0.38, 0.37], [ZS, ZS, ZS], 3);
      }
    }
    const G = new T.BufferGeometry(); for (const [n, a, q] of [["position", V, 3], ["normal", N, 3], ["aU", U, 2], ["aS", S, 4], ["aT", TT, 1], ["aB", GG, 1]]) G.setAttribute(n, new T.Float32BufferAttribute(a, q)); G.setAttribute("aK", new T.Uint8BufferAttribute(K.map(v => Math.round(255 * Math.min(1, v))), 3, true));
    G.computeBoundingSphere(); G.boundingSphere.radius += 300; return G;
  }
  const ust = (k, v) => { const [i, j] = k.split("_").map(Number); maska.image.data[(j - j0) * nx + i - i0] = v; maska.needsUpdate = true; };
  const zwolnijT = q => { if (q.t?.isTexture) { q.t.dispose(); q.t.image?.close?.(); } q.t = null; if (q.m) { q.m.material.wl.uTx.value = pusta; q.m.material.wl.uJest.value = 0; } };
  // Łata na zdjęciu terenu: samolot widział domy z ukosa, więc obok ścian leży na zdjęciu kawałek dachu. o = tekstura zdjęcia kwadratu 64 m (i, j).
  const laty = new Map();
  const lata = k => { let q = laty.get(k); if (!q) { q = new Promise((f, z) => { const m = new Image(); m.onload = () => f(m); m.onerror = z; m.src = D.adresLasu(`bud/${k}g.webp`); }); laty.set(k, q); q.catch(() => laty.delete(k)); if (laty.size > 40) laty.delete(laty.keys().next().value); } return q; };
  async function zalataj(o, i, j, surowe) {
    const k = `${Math.floor(i / 2)}_${Math.floor(j / 2)}`; if (!spis?.[k]?.[1]) return o; const m = await lata(k).catch(() => null), im = o.image; if (!m) return o;
    const w = im.width, c = document.createElement("canvas"); c.width = c.height = w; const x = c.getContext("2d"); if (!o.flipY) { x.translate(0, w); x.scale(1, -1); } x.drawImage(im, 0, 0, w, w); x.setTransform(1, 0, 0, 1, 0, 0);
    let L = m, sx = (i & 1) * 512, sy = (j & 1 ? 0 : 1) * 512;
    if (surowe) { L = document.createElement("canvas"); L.width = L.height = 512; const y = L.getContext("2d"); y.drawImage(m, sx, sy, 512, 512, 0, 0, 512, 512); const B4 = y.getImageData(0, 0, 512, 512), d = B4.data; for (let q = 0; q < d.length; q += 4) if (d[q + 3]) { const v = (d[q] + d[q + 1] + d[q + 2]) / 3, u = (v - 4) / 1.16; for (let e = 0; e < 3; e++) d[q + e] = u + (d[q + e] - v) / 1.2992; } y.putImageData(B4, 0, 0); sx = sy = 0; }
    x.drawImage(L, sx, sy, 512, 512, 0, 0, w, w); const t = new T.CanvasTexture(c); t.colorSpace = o.colorSpace; t.anisotropy = o.anisotropy; t.wrapS = o.wrapS; t.wrapT = o.wrapT; o.dispose(); return t;
  }
  return { zalataj, maska, siatkaMaski: [i0 * B - SE, SN - j0 * B, 1 / (nx * B), 1 / (ny * B)], bl,
    klatka(t, c, od, wlaczone) {
      gr.visible = uZ.value > 0; for (const q of bl.values()) if (q.t?.isTexture && q.m) { const u = q.m.material.wl.uJest; if (u.value < 1) u.value = Math.min(1, u.value + 0.08); }
      if (!spis || t - tG < 250) return; tG = t; const R = !wlaczone || od > (slaby ? 1300 : 2600) ? 0 : slaby ? 420 : 900, RT = slaby ? 200 : 420, E = SE + c.x, N = SN - c.z, L = [];
      if (R) for (let i = Math.floor((E - R) / B); i <= (E + R) / B; i++) for (let j = Math.floor((N - R) / B); j <= (N + R) / B; j++) { const k = `${i}_${j}`; if (spis[k]?.[0]) { const d = Math.hypot((i + 0.5) * B - E, (j + 0.5) * B - N); if (d < R) L.push([d, k]); } }
      L.sort((a, b) => a[0] - b[0]); const chce = new Map(L.map(([d, k]) => [k, d]));
      for (const [k, q] of bl) { const [i, j] = k.split("_").map(Number), d = Math.hypot((i + 0.5) * B - E, (j + 0.5) * B - N); if (!R || d > R * 1.25) { if (q.m) { gr.remove(q.m); q.m.geometry.dispose(); zwolnijT(q); q.m.material.dispose(); ust(k, 0); } q.precz = true; bl.delete(k); } else if (d > RT * 1.4 && q.t?.isTexture) zwolnijT(q); }
      for (const [d, k] of L) {
        if (wToku >= 4) break; let q = bl.get(k);
        if (!q) { bl.set(k, q = {}); wToku++; const w = q; D.rozpakuj(`bud/${k}.bin`).then(b => { if (w.precz) return; const m = new T.Mesh(siatka(k, JSON.parse(new TextDecoder().decode(b))), material()); w.m = m; gr.add(m); ust(k, 255); }).catch(e => console.error("budynki", k, e)).finally(() => wToku--); }
        else if (q.m && !q.t && d < RT) { q.t = "ładuje"; wToku++; const w = q; new T.TextureLoader().loadAsync(D.adresLasu(`bud/${k}.webp`)).then(x => { if (w.precz || w.t !== "ładuje") return x.dispose(); x.flipY = false; x.colorSpace = T.SRGBColorSpace; x.anisotropy = 8; w.t = x; w.m.material.wl.uTx.value = x; }).catch(() => { }).finally(() => wToku--); }
      }
    } };
}
