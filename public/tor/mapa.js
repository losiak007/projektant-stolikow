// Las 3D: cały las z lotu ptaka i jazda singlem po prawdziwym terenie.
// Scena: x = E − SE, z = SN − N, y = wysokość × przewyższenie. Daleko siatka 10 m, bliżej rzeźba co 2 m, przy singlach kafle co 0,5 m.
// Obszar jest wycięty po obrysie z danych, jak makieta.
import { menu, MOB } from "./menu.js";
import * as T from "./vendor/three.js";
import * as D from "./las.js";
import { STOWARZYSZENIE, przebieg, wczytajMiejsca, znakTrasy } from "./miejsca.js";
import { doPuwg } from "./teren.js";
import { niebo, tloLasu } from "./otoczenie.js";
import { material } from "./scena.js";
import { Ludzik } from "./rider.js";
import { szkic } from "./szkic.js";
import { przejazd, spadekNa, spadekOk, zapowiedzi } from "./rozped.js";
import { KLASY, klasa } from "./przebieg.js";
import { sterowanie } from "./dotyk.js";
import { Napisy } from "./napisy.js";
import { Poziomice } from "./poziomice.js";
import { budynki3d } from "./budynki.js";
import { zielen, lisciasty, zRysunkiem, lesnaZiemia, podKoronami, uPl, Pole } from "./liscie.js";
const $ = id => document.getElementById(id), n1 = (v, d = 1) => v.toFixed(d).replace(".", ","), ogr = (v, a, b) => Math.min(b, Math.max(a, v)), G = 9.81;
const los = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const kom = (t, ms = 5000) => { const k = $("kom"); k.textContent = t; k.hidden = !t; clearTimeout(k._t); k._t = setTimeout(() => k.hidden = true, ms); };
const KOLORY = ["#f2c230", "#e8743b", "#58a6c9", "#e25d8f", "#8fc15a", "#b58ae0"], LACZ = "#8a8f8c";
const slaby = matchMedia("(pointer:coarse)").matches;
let P, M, SE, SN, ex = 2;
let tryb = "mapa";
const oddech = () => new Promise(f => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); f(); }; c.port2.postMessage(0); });   // oddaje głos przeglądarce, ale bez 1 s kary, którą dostaje setTimeout w ukrytej karcie
const wys = (x, z) => { const h = D.wysokosc(SE + x, SN - z); if (h === h) return h; const r = D.wysokoscRzezby(SE + x, SN - z); return r === r ? r : P.h(SE + x, SN - z); };

/* ---------- scena ---------- */
const r = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); $("sc").append(r.domElement);
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
const s = new T.Scene(), NB = new T.Color(0xc7d1d0); s.background = NB; s.fog = new T.Fog(NB, 9000, 34000);
const kop = niebo(); kop.scale.setScalar(60); s.add(kop); const tlo = tloLasu(s.fog.color); s.add(tlo);
const cam = new T.PerspectiveCamera(45, 1, 0.1, 40000), st = new T.OrbitControls(cam, r.domElement);
Object.assign(st, { enableDamping: true, dampingFactor: 0.1, screenSpacePanning: false, zoomToCursor: true, maxPolarAngle: 1.5, minDistance: 8, maxDistance: 16000, mouseButtons: { LEFT: 2, MIDDLE: 1, RIGHT: 0 }, touches: { ONE: 1, TWO: 3 } });
const hem = new T.HemisphereLight(0xe9f0f2, 0x8d8a6c, 2.0); s.add(hem);
const sl = new T.DirectionalLight(0xfff0d8, 2.4); sl.castShadow = true; sl.shadow.mapSize.set(2048, 2048); sl.shadow.bias = -0.0008; sl.shadow.normalBias = 0.08; Object.assign(sl.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 }); s.add(sl, sl.target);
const teren = new T.Group(); s.add(teren);
const rozmiar = () => { r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; kadr(); cam.updateProjectionMatrix(); profil(); }, kadr = () => { if (!MOB.matches && tryb !== "jazda") cam.setViewOffset(innerWidth, innerHeight, -150, 33, innerWidth, innerHeight); else if (innerWidth <= 760 && innerHeight > innerWidth && tryb !== "jazda") cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.1, innerWidth, innerHeight); else cam.clearViewOffset(); }, naWaski = () => Math.max(1, Math.min(1.9, 1.05 / cam.aspect));   // środek kadru w wolnym polu między panelami
addEventListener("resize", rozmiar);

/* ---------- warstwy do zdejmowania ---------- */
// kolejność od góry; v goni cel, a shadery rysują zdejmowanie: korony odlatują, pnie chowają się w ziemię, zdjęcie zwija się z zachodu
const WAR = [["trasy", "Nasze trasy"], ["inne", "Inne trasy"], ["osm", "Ścieżki i drogi leśne"], ["ulice", "Ulice i nazwy"], ["jazdy", "Moje jazdy"], ["nazwy", "Nazwy miejsc"], ["zdjecie", "Zdjęcie lotnicze"], ["budynki", "Budynki"], ["krzaki", "Podrost"], ["pnie", "Pnie"], ["korony", "Korony"], ["gatunki", "Gatunki drzew"], ["warstwice", "Warstwice"], ["splyw", "Woda po ulewie"], ["stoki", "Nachylenie stoków"], ["przesieka", "Przesieka przy trasach"]];
const WL = ["trasy", "inne", "nazwy", "przesieka"], W = Object.fromEntries(WAR.map(([k]) => [k, { cel: +WL.includes(k), v: { value: +WL.includes(k) } }])), czas = { value: 0 }, uEx = { value: ex }, uM = { value: null }, uGa = { value: null }, uRam = { value: new T.Vector4() }, uK0 = { value: new T.Vector2() }, uSl = { value: new T.Vector3() }, uWd = { value: null }, uWr = { value: new T.Vector4(0, 0, 1, 1) }, uKr = { value: null }, uKo = { value: 0 };
const UBIOR = ["budynki", "krzaki", "pnie", "korony", "zdjecie"];
// Drzewo stoi na wysokości instanceMatrix[3].y × przewyższenie; „dal” znika tam, gdzie leży dokładny kafel.
function zdejmowalny(m, w, jak, dal = false) {
  m.onBeforeCompile = q => { Object.assign(q.uniforms, { uZ: W[w].v, uEx, uM, uGa, uGv: W.gatunki.v, uRam, uK0, uKr, uKo }); q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nuniform float uZ,uEx,uGv,uKo;uniform sampler2D uM,uGa,uKr;uniform vec4 uRam;uniform vec2 uK0;").replace("#include <begin_vertex>", `#include <begin_vertex>
    { vec3 p0=instanceMatrix[3].xyz; float l=fract(sin(dot(p0.xz,vec2(12.9898,78.233)))*43758.5453); float k=clamp((1.-uZ)*1.7-l*.7,0.,1.); k*=k; if(uKo>0.)k=max(k,smoothstep(0.,.12,uKo*smoothstep(.2,.8,texture2D(uKr,(p0.xz-uRam.xy)/uRam.zw).r)-.1-.7*l)); ${jak === "gora" ? "transformed*=1.-k; transformed.y+=k*5.;" : "transformed.y*=1.-k; if(k>.98)transformed*=0.;"}
      transformed.y+=(uEx-1.)*p0.y/length(instanceMatrix[1].xyz); ${dal ? "if(texelFetch(uM,ivec2(floor((vec2(p0.x,-p0.z)-uK0)/64.)),0).r>.9)transformed=vec3(0.,-1e4,0.);" : ""}
      ${jak === "gora" ? "#ifdef USE_INSTANCING_COLOR\nvec4 g=texture2D(uGa,vec2((p0.x-uRam.x)/uRam.z,(p0.z-uRam.y)/uRam.w)); if(g.a<.9&&g.a>.1)vColor.rgb=mix(vColor.rgb,pow(g.rgb,vec3(2.2))*(.8+.6*l),uGv);\n#endif" : ""}
    }`); }; m.customProgramCacheKey = () => `z-${w}-${jak}-${dal}`; return m;
}
function ustawWarstwy(o) {
  ostSr = null; for (const [k, v] of Object.entries(o)) if (W[k]) W[k].cel = v ? 1 : 0; panelWarstw(); dociagnij(); if (o.trasy != null || o.inne != null) { sciezki(); if (o.inne != null) przesieka(); } }
// Z bliska ulice i ścieżki mają osobny, ostry rysunek: kwadrat wokół środka widoku, rysowany od nowa, gdy się od niego oddalisz.
const LIN = [[], []], pusteL = () => { const t = new T.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; }, uBl = [{ value: pusteL() }, { value: pusteL() }], uBr = { value: new T.Vector4(0, 0, 0, 0) }; let ostrT = 0, ostrS = null;
function linia(w, kl, L, i) { const p = new Float32Array(L.length - i), q = { kl, p, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; let a = 0, b = 0; for (let j = 0; j < p.length; j += 2) { a += L[i + j]; b += L[i + j + 1]; const x = p[j] = a / 10, y = p[j + 1] = b / 10; q.x0 = Math.min(q.x0, x); q.x1 = Math.max(q.x1, x); q.y0 = Math.min(q.y0, y); q.y1 = Math.max(q.y1, y); } LIN[w].push(q); }
// szerokość w metrach, kanał, czy z obwódką, czy przerywana
const STYL = [[[8, 0, 1], [5.5, 1, 1], [3.2, 1, 1], [2.5, 2, 0, 1], [3.4, 1, 1]], [[2.6, 0, 0], [1.1, 1, 0], [1.6, 2, 1]]];
function ostreLinie(t, od) {
  const co = ["ulice", "osm"].map((k, w) => W[k].cel && LIN[w].length > 0), n = slaby ? 1024 : 2048; if (od > 1100 || !(co[0] || co[1])) { uBr.value.z = uBr.value.w = 0; ostrS = null; return; }
  const b = Math.max(240, od * (slaby ? 1.9 : 2.4)), x = st.target.x + P.bokX / 2, y = st.target.z + P.bokZ / 2, o = ostrS; if (o && Math.hypot(o.x - x, o.y - y) < 0.2 * o.b && b < 1.3 * o.b && b > 0.55 * o.b && !co.some((q, w) => q && !o.co[w])) return;
  if (o && t - ruchT < 200 && t - ostrT < 700) return; ostrT = t; ostrS = { x, y, b, co }; const px = b / n, X = x - b / 2, Y = y - b / 2;
  co.forEach((jest, w) => {
    if (!jest) return; let T0 = uBl[w].value; if (!T0.isCanvasTexture) { const c = document.createElement("canvas"); c.width = c.height = n; T0.dispose(); T0 = uBl[w].value = new T.CanvasTexture(c); T0.flipY = false; T0.anisotropy = 8; }
    const c = T0.image.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.setLineDash([]); c.globalCompositeOperation = "source-over"; c.fillStyle = "#000"; c.fillRect(0, 0, n, n); c.setTransform(1 / px, 0, 0, 1 / px, -X / px, -Y / px); c.globalCompositeOperation = "lighten"; c.lineJoin = "round";
    const G = STYL[w].map(() => new Path2D()); for (const q of LIN[w]) if (q.x1 > X - 9 && q.x0 < X + b + 9 && q.y1 > Y - 9 && q.y0 < Y + b + 9) for (let j = 0; j < q.p.length; j += 2) G[q.kl][j ? "lineTo" : "moveTo"](q.p[j], q.p[j + 1]);
    STYL[w].forEach(([m, kan, obw, kre], i) => { const s = Math.max(m, 2.6 * px), kol = v => `rgb(${[0, 1, 2].map(k => k === kan ? v : 0)})`; c.lineCap = kre ? "butt" : "round"; c.setLineDash(kre ? [6, 3] : []); if (obw) { c.strokeStyle = kol(153); c.lineWidth = s + 2 * Math.max(0.8, 1.6 * px); c.stroke(G[i]); } c.strokeStyle = kol(255); c.lineWidth = s; c.stroke(G[i]); });
    T0.needsUpdate = true;
  });
  uBr.value.set(X / P.bokX, Y / P.bokZ, P.bokX / b, P.bokZ / b);
}
let tokS = null; const uSc = { value: null };
// ścieżki z OpenStreetMap jako pole odległości: R drogi leśne, G ścieżki, B szlaki i drogi rowerowe. Dzięki temu linia jest ostra z daleka i z bliska.
const teksSciezek = () => tokS ??= D.json("sciezki.json").then(d => {
  const k = slaby ? 6 : 3, c = document.createElement("canvas"); c.width = Math.round(P.bokX / k); c.height = Math.round(P.bokZ / k); const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); x.lineCap = x.lineJoin = "round"; x.globalCompositeOperation = "lighten";
  const G = [new Path2D(), new Path2D(), new Path2D()], dod = (g, L, i) => { linia(1, G.indexOf(g), L, i); let a = 0, b = 0; for (let j = i; j < L.length; j += 2) { a += L[j]; b += L[j + 1]; g[j === i ? "moveTo" : "lineTo"](a / 10 / k, b / 10 / k); } }; for (const L of d.l) dod(G[L[0]], L, 1); for (const z of d.z) for (const L of z.l) dod(G[2], L, 0);
  for (const [m, v] of [[14, 64], [10.5, 128], [7, 192], [3.5, 255]]) G.forEach((g, i) => { x.strokeStyle = `rgb(${[0, 1, 2].map(q => q === i ? v : 0)})`; x.lineWidth = m / k; x.stroke(g); });
  const t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.onUpdate = () => { c.width = c.height = 1; t.onUpdate = null; }; uSc.value.dispose(); uSc.value = t;
}).catch(e => { console.error(e); tokS = null; kom("Ścieżki się nie wczytały."); });
// ulice tak samo: R drogi główne, G ulice i dojazdy, B tory (kreskowane). Napisy wzdłuż ulic rysuje napisy.js.
let tokU = null, nap = null, poz = null; const uUl = { value: new T.DataTexture(new Uint8Array(4), 1, 1) }; uUl.value.needsUpdate = true;
const teksUlic = () => tokU ??= D.json("ulice.json").then(d => {
  const k = slaby ? 6 : 3, c = document.createElement("canvas"); c.width = Math.round(P.bokX / k); c.height = Math.round(P.bokZ / k); const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); x.lineCap = x.lineJoin = "round"; x.globalCompositeOperation = "lighten";
  const G = [0, 1, 2, 3, 4].map(() => new Path2D()); for (const L of d.l) { linia(0, L[0], L, 1); let a = 0, b = 0; for (let j = 1; j < L.length; j += 2) { a += L[j]; b += L[j + 1]; G[L[0]][j === 1 ? "moveTo" : "lineTo"](a / 10 / k, b / 10 / k); } }
  for (const [i, kan, sz] of [[0, 0, [24, 18, 12.5, 7]], [1, 1, [16, 12, 8, 4]], [2, 1, [10, 7.5, 5, 2.5]], [4, 1, [14, 10.5, 7, 3.5]], [3, 2, [11, 8, 5, 2.5]]]) { if (i === 3) { x.lineCap = "butt"; x.setLineDash([16 / k, 9 / k]); } sz.forEach((m, q) => { x.strokeStyle = `rgb(${[0, 1, 2].map(j => j === kan ? [64, 128, 192, 255][q] : 0)})`; x.lineWidth = m / k; x.stroke(G[i]); }); }
  const t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.onUpdate = () => { c.width = c.height = 1; t.onUpdate = null; }; uUl.value.dispose(); uUl.value = t; nap = new Napisy($("napisy"), d, P.bokX, P.bokZ, (x, z) => P.h(SE + x, SN - z));
}).catch(e => { console.error(e); tokU = null; kom("Ulice się nie wczytały."); });
// wczytane jazdy: każda dokłada swoją warstwę do jasności, więc jasność = ile jazd tędy przeszło (do 16)
let saJazdy = false; const uJa = { value: new T.DataTexture(new Uint8Array(4), 1, 1) }; uJa.value.needsUpdate = true;
function narysujJazdy(J) {
  saJazdy = J.length > 0; if (!saJazdy) { W.jazdy.cel = 0; panelWarstw(); return; }
  const k = slaby ? 6 : 3, c = document.createElement("canvas"); c.width = Math.round(P.bokX / k); c.height = Math.round(P.bokZ / k); const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); x.lineCap = x.lineJoin = "round"; x.globalCompositeOperation = "lighter"; x.lineWidth = Math.max(1.6, 7 / k); x.strokeStyle = "rgb(16,16,16)";
  for (const q of J) { const g = new Path2D(); for (const L of q.l) { let a = 0, b = 0; for (let i = 0; i < L.length; i += 2) { a += L[i]; b += L[i + 1]; g[i ? "lineTo" : "moveTo"](a / 2 / k, b / 2 / k); } } x.stroke(g); }
  const t = new T.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.onUpdate = () => { c.width = c.height = 1; t.onUpdate = null; }; uJa.value.dispose(); uJa.value = t; panelWarstw();
}
let tokW = null; const teksWody = () => tokW ??= D.woda().then(w => { const t = new T.DataTexture(w.V, w.w, w.h, 1028, T.UnsignedByteType); t.unpackAlignment = 1; t.magFilter = 1006; t.minFilter = 1008; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; uWd.value = t; }).catch(e => { console.error(e); kom("Mapa spływu się nie wczytała."); });
let tokD = null, tokB = null;                                       // drzewa i domy ściągamy dopiero, gdy ktoś je włączy
function dociagnij() { if (tryb === "jazda" || !P) return; if ((W.korony.cel || W.pnie.cel || W.krzaki.cel) && !tokD) { kom("Wczytuję milion drzew…", 9000); tokD = drzewaDaleko().then(() => kom("")).catch(e => { console.error(e); kom("Drzewa się nie wczytały."); }); } if (W.splyw.cel) teksWody(); if (W.osm.cel) teksSciezek(); if (W.ulice.cel) teksUlic(); if (W.budynki.cel && !tokB) tokB = budujBudynki().catch(e => console.error(e)); }
const men = menu({ profil: () => profil() }); $("j-opc").onclick = () => $("j-opc").setAttribute("aria-expanded", $("jazda").classList.toggle("otw"));
function panelWarstw() {
  $("warstwy").innerHTML = WAR.filter(q => q[0] === "jazdy" ? saJazdy : D.TEREN === "las" || !["trasy", "inne"].includes(q[0])).map(([k, n]) => `<label class="ch"><input type="checkbox" data-w="${k}" ${W[k].cel ? "checked" : ""}> ${n}</label>`).join("");
  let n = 0; while (n < UBIOR.length && W[UBIOR[n]].cel) n++; $("w-roz").value = n; $("w-rozo").textContent = n === UBIOR.length ? "cały las" : n ? `+ ${WAR.find(q => q[0] === UBIOR[n - 1])[1].toLowerCase()}` : "goła rzeźba"; $("j-drz").textContent = W.korony.cel ? "Zdejmij drzewa" : "Załóż drzewa";
}
$("warstwy").onchange = ev => ustawWarstwy({ [ev.target.dataset.w]: ev.target.checked });
$("w-roz").oninput = ev => { const n = +ev.target.value, o = {}; UBIOR.forEach((k, i) => { if (W[k].cel !== (i < n ? 1 : 0)) o[k] = i < n; }); ustawWarstwy(o); };
$("j-drz").onclick = () => { const n = !W.korony.cel; ustawWarstwy({ korony: n, pnie: n, krzaki: n }); };
let legCo = "", legGat = ""; const LEG_JA = [["#ed6b0f", "jechane raz"], ["#a43811", "kilka razy"], ["#5c050d", "12 razy i więcej"]].map(q => `<span><i style="background:${q[0]}"></i>${q[1]}</span>`).join(""); const LEG_OS = [["#5c2b0f", "droga leśna"], ["#0d1714", "ścieżka"], ["#083d9e", "szlak albo droga rowerowa"]].map(q => `<span><i style="background:${q[0]}"></i>${q[1]}</span>`).join("") + ""; const LEG_UL = '<span><i style="background:#fbfbf8;outline:1px solid #14201d"></i>ulica</span><span><i style="background:repeating-linear-gradient(90deg,#14201d 0 5px,#fbfbf8 5px 7px)"></i>tory</span>', LEG_C = '<small>© autorzy <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></small>'; const LEG_ST = [["#a3bccd", "do 4%: płasko, woda stoi"], ["#cfdcb5", "4–10%: łagodnie"], ["#65b487", "10–30%: najlepsze pod trawers"], ["#eebc61", "30–50%: dużo kopania"], ["#be4f55", "ponad 50%: omijaj"]].map(q => `<span><i style="background:${q[0]}"></i>${q[1]}</span>`).join("") + "<small>spadek stoku, nie ścieżki</small>";
function goniWarstwy(dt) {
  czas.value += dt; for (const k in W) { const w = W[k], d = w.cel - w.v.value; w.v.value = Math.abs(d) < 0.004 ? w.cel : w.v.value + Math.sign(d) * Math.min(Math.abs(d), dt / 1.4); }
  const jw = tryb === "jazda", sc = jw; uKo.value = jw ? 0 : W.przesieka.v.value * W.trasy.v.value; { const kr = W.korony.cel ? 0.85 : 0.5; for (const m of spod.values()) m.opacity = kr; szk?.przeswit(kr); } for (const q of blisko.values()) { q.d?.children.forEach(c => c.visible = W[c.userData.w].v.value > 0.004); q.m.material = sc ? mGrunt : q.mat ?? mRzB; } dalekie(jw); if (bud) bud.visible = !jw && W.budynki.v.value > 0.004; { const co = jw ? "" : [W.stoki.cel ? LEG_ST : W.gatunki.cel ? legGat : "", W.osm.cel ? LEG_OS : "", W.ulice.cel ? LEG_UL : "", W.osm.cel || W.ulice.cel ? LEG_C : "", W.jazdy.cel ? LEG_JA : ""].join(""); $("leg").hidden = !co; if (co && co !== legCo) $("leg").innerHTML = legCo = co; }
}
/* ---------- słońce ---------- */
function slonce() { const a = +$("w-az").value * Math.PI / 180, h = +$("w-wy").value * Math.PI / 180, S = ["płn.", "płn.-wsch.", "wsch.", "płd.-wsch.", "płd.", "płd.-zach.", "zach.", "płn.-zach."]; uSl.value.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)); $("w-azo").textContent = S[Math.round(+$("w-az").value / 45) % 8]; $("w-wyo").textContent = `${$("w-wy").value}°`; }
$("w-az").oninput = $("w-wy").oninput = slonce; slonce();

/* ---------- mapa całego lasu ---------- */
let mapa, maska, mw, mh, KI0, KJ0, sdf, obr;
const GRUPY = [["SO", "Sosna", "#d9a441"], ["BK", "Buk", "#5aa469"], ["DB", "Dęby", "#2d7a5f"], ["OL", "Olsza", "#4d86b8"], ["BRZ", "Brzoza", "#e6e0b4"], ["ŚW", "Świerk, modrzew", "#7c5aa6"], ["", "Inne liściaste", "#b8697d"]];
const grupa = g => g.startsWith("DB") ? 2 : g === "MD" || g === "DG" || g === "JD" ? 5 : Math.max(0, GRUPY.findIndex(q => q[0] === g)) || (g === "SO" ? 0 : 6), GN = { SO: "sosna", BK: "buk", "DB.S": "dąb szypułkowy", "DB.B": "dąb bezszypułkowy", "DB.C": "dąb czerwony", OL: "olsza", BRZ: "brzoza", TP: "topola", AK: "robinia", MD: "modrzew", "ŚW": "świerk", KSZ: "kasztanowiec", WB: "wierzba" };
let DS = null; const drzewostan = (E, N) => { if (!DS) return null; const i = Math.floor((E - P.E0) / DS.krok), j = Math.floor((P.N1 - N) / DS.krok), v = i < 0 || j < 0 || i >= DS.nx || j >= DS.nz ? 0 : DS.R[j * DS.nx + i]; return v && v < 65535 ? DS.lista[v - 1] : null; };
const wObrysie = (x, z) => { let c = false; for (let i = 0, j = obr.length - 1; i < obr.length; j = i++) { const [a, b] = obr[i], [d, e] = obr[j]; if ((b > z) !== (e > z) && x < (d - a) * (z - b) / (e - b) + a) c = !c; } return c; };
const teks = async n => { const k = n.startsWith("f/") && n.slice(2), ad = k && D.wPaku(k) ? URL.createObjectURL(await D.zdjecieZPaku(k)) : D.adresLasu(`${n}.webp`), t = await new T.TextureLoader().loadAsync(ad).finally(() => { if (ad.startsWith("blob:")) URL.revokeObjectURL(ad); }); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
// spadki wschód i południe, drobne formy, woda: cztery szare obrazki w jednej teksturze
async function spadki() {
  const L = await Promise.all(["n-x", "n-z", "n-f", "n-w"].map(async n => { const o = await fetch(D.adresLasu(`${n}.webp`)); if (!o.ok) throw new Error("Nie wczytała się rzeźba."); return createImageBitmap(await o.blob()); })), k = slaby ? 2 : 1, w = Math.round(L[0].width / k), h = Math.round(L[0].height / k), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }), B = new Uint8Array(w * h * 4);
  L.forEach((b, i) => { x.drawImage(b, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; for (let q = 0, n = w * h; q < n; q++) B[4 * q + i] = d[4 * q]; b.close(); }); c.width = c.height = 1;
  const t = new T.DataTexture(B, w, h); t.magFilter = 1006; t.minFilter = 1008; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const uF = { value: null }, uKa = { value: new T.Vector3() }, uKb = { value: new T.Vector3() }, uKz = { value: 1 }; let matR = null, mRzB = null; const uOs = { value: 0.6 };
async function budujMape() {
  const kk = slaby ? 2 : 1, krok = P.krok * kk, nx = Math.floor((P.nx - 1) / kk) + 1, nz = Math.floor((P.nz - 1) / kk) + 1, H = P.H, V = new Float32Array(nx * nz * 3), U = new Float32Array(nx * nz * 2), wn = new Uint8Array(nx * nz), I = [];
  obr = P.obrys.map(([e, n]) => [e - SE, SN - n]);
  for (let j = 0, k = 0; j < nz; j++) { const zz = SN - P.N1 + j * krok, c = []; for (let a = 0, b = obr.length - 1; a < obr.length; b = a++) if ((obr[a][1] > zz) !== (obr[b][1] > zz)) c.push(obr[a][0] + (obr[b][0] - obr[a][0]) * (zz - obr[a][1]) / (obr[b][1] - obr[a][1])); c.sort((p, q) => p - q);
    for (let i = 0; i < nx; i++, k++) { const x = P.E0 + i * krok - SE; V[3 * k] = x; V[3 * k + 1] = H[j * kk * P.nx + i * kk]; V[3 * k + 2] = zz; U[2 * k] = i * krok / P.bokX; U[2 * k + 1] = 1 - j * krok / P.bokZ; wn[k] = c.length > 1 && x > c[0] && x < c.at(-1) ? 1 : 0; } }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + nx; if (wn[a] || wn[b] || wn[a + 1] || wn[b + 1]) I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(V, 3)); g.setAttribute("uv", new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(new Uint32Array(I), 1));
  // maska: gdzie leży dokładny kafel, tam mapa robi dziurę
  KI0 = Math.floor(P.E0 / D.KAFEL); KJ0 = Math.floor((P.N1 - P.bokZ) / D.KAFEL); mw = Math.ceil(P.bokX / D.KAFEL) + 2; mh = Math.ceil(P.bokZ / D.KAFEL) + 2;
  maska = new T.DataTexture(new Uint8Array(mw * mh), mw, mh, 1028 /* Red */, T.UnsignedByteType); maska.needsUpdate = true; maska.unpackAlignment = 1; uM.value = maska; uK0.value.set(KI0 * 64 - SE, KJ0 * 64 - SN); uRam.value.set(P.E0 - SE, SN - P.N1, P.bokX, P.bokZ);
  // odległość od obrysu: gładkie cięcie krawędzi makiety
  const n = 384, S = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = P.E0 - SE + (i + 0.5) / n * P.bokX, zz = SN - P.N1 + (j + 0.5) / n * P.bokZ; let d = 1e12; for (let a = 0, b = obr.length - 1; a < obr.length; b = a++) { const [px, pz] = obr[a], ux = obr[b][0] - px, uz = obr[b][1] - pz, t = ogr(((x - px) * ux + (zz - pz) * uz) / (ux * ux + uz * uz || 1), 0, 1); d = Math.min(d, (x - px - t * ux) ** 2 + (zz - pz - t * uz) ** 2); } S[j * n + i] = ogr(127.5 + (wObrysie(x, zz) ? 1 : -1) * Math.sqrt(d) * 0.8, 0, 255); }
  sdf = new T.DataTexture(S, n, n, 1028, T.UnsignedByteType); sdf.magFilter = sdf.minFilter = 1006; sdf.unpackAlignment = 1; sdf.needsUpdate = true;
  // gatunki z BDL w kolorach; alfa 0,5 = las, 1 = woda
  DS = await D.drzewostany(); const kol = GRUPY.map(q => { const c = new T.Color(q[2]); return [c.r, c.g, c.b].map(v => Math.round(v * 255)); }), gl = DS.lista.map(q => q[1] ? grupa(q[1]) : -1), GT = new Uint8Array(DS.nx * DS.nz * 4); DS.R.forEach((v, i) => { if (v === 65535) GT[4 * i + 3] = 255; else if (v && gl[v - 1] >= 0) { GT.set(kol[gl[v - 1]], 4 * i); GT[4 * i + 3] = 128; } });
  uGa.value = new T.DataTexture(GT, DS.nx, DS.nz); uGa.value.needsUpdate = true; legGat = GRUPY.map(q => `<span><i style="background:${q[2]}"></i>${q[1]}</span>`).join("") + `<small>gatunek panujący, BDL ${DS.rok}</small>`;
  const [tN, tZ] = await Promise.all([spadki(), teks("mapa-wiosna")]); uF.value = tZ; const u = { uM, uGa, uN: { value: tN }, uSl, uSd: { value: sdf }, uZd: W.zdjecie.v, uWa: W.warstwice.v, uGv: W.gatunki.v, uT: czas, uF, uKa, uKb, uKz, uRam, uWd, uWr, uSc, uSo: W.osm.v, uUl, uUo: W.ulice.v, uBu: uBl[0], uBs: uBl[1], uBr, uJa, uJo: W.jazdy.v, uSp: W.splyw.v, uSt: W.stoki.v, uOs };
  // dok: 0 mapa 10 m, 1 rzeźba 2 m, 2 kafel 0,5 m. Światło liczone z nachylenia, więc słońce można przesuwać.
  const mat = (dok, wl = null) => { const m = new T.MeshBasicMaterial(); m.wl = wl; m.onBeforeCompile = q => { Object.assign(q.uniforms, u, wl); q.vertexShader = q.vertexShader.replace("#include <common>", `#include <common>\nvarying vec2 vK,vS;varying float vH;varying vec3 vNn;uniform vec4 uRam;${dok === 1 ? "varying vec2 vT,vF;uniform vec3 uT0,uFq;" : dok ? "varying vec3 vO;attribute vec3 aO;" : ""}`).replace("#include <begin_vertex>", `#include <begin_vertex>\nvK=vec2(position.x+${(SE - KI0 * 64).toFixed(2)},${(SN - KJ0 * 64).toFixed(2)}-position.z)/64.;vH=position.y;vS=(position.xz-uRam.xy)/uRam.zw;vNn=normal;${dok === 1 ? "vT=(position.xz-uT0.xy)*uT0.z;vF=(position.xz-uFq.xy)*uFq.z;" : dok ? "vO=aO;" : ""}`);
    q.fragmentShader = q.fragmentShader.replace("#include <common>", `#include <common>
      varying vec2 vK,vS;varying float vH;varying vec3 vNn;uniform sampler2D uM,uN,uF,uGa,uSd;uniform float uZd,uWa,uT,uGv;uniform vec4 uWr;uniform vec3 uSl,uKa,uKb;uniform float uKz;uniform sampler2D uWd;uniform sampler2D uSc,uJa,uUl,uBu,uBs;uniform vec4 uBr;uniform float uSo,uJo,uUo,uSp,uOs,uSt;${dok === 1 ? "varying vec2 vT,vF;uniform sampler2D uTn,uFt;uniform float uGr,uFm;" : dok ? "varying vec3 vO;" : ""}
      float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float ss(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
      vec3 barwa(float h){ vec3 a=vec3(.40,.52,.45),b=vec3(.56,.62,.45),c=vec3(.76,.71,.54),d=vec3(.90,.84,.71); float t=clamp(h/130.,0.,1.)*3.; return pow(t<1.?mix(a,b,t):t<2.?mix(b,c,t-1.):mix(c,d,t-2.),vec3(2.2)); }
      float war(float h,float co,float gr){ float d=fwidth(h),f=abs(fract(h/co-.5)-.5)*co; return (1.-smoothstep(0.,d*gr,f))*(1.-smoothstep(co*.22,co*.5,d)); }`).replace("#include <map_fragment>", `vec2 st=vS; ${dok < 2 ? `if(texelFetch(uM,ivec2(floor(vK)),0).r>${dok ? "uGr" : ".25"})discard;` : ""} if(texture2D(uSd,st).r<.5)discard;
      { vec4 t=texture2D(uN,st); ${dok === 1 ? "vec4 tn=texture2D(uTn,vT);vec2 g=tn.rg*2.-1.;g=sign(g)*g*g*1.5;vec3 n=normalize(vec3(-g.x,1.,-g.y));vec2 op=(tn.ba*255.-127.5)/vec2(750.,520.);" : dok ? "vec3 n=normalize(vNn);vec2 op=vO.xy;" : "vec2 g=(t.rg*255.-127.5)/180.; vec3 n=vec3(g.x,sqrt(max(.04,1.-dot(g,g))),g.y);"} float fo=(t.b*255.-127.5)/80.,wo=t.a;
        ${dok === 1 ? "vec2 g2=texture2D(uTn,vT,2.5).rg*2.-1.;g2*=abs(g2)*1.5;float nch=length(g2);" : dok ? "float nch=vO.z;" : "float nch=length(n.xz)/n.y;"} n=normalize(vec3(n.xz/n.y*2.1,1.).xzy); vec3 bok=normalize(vec3(uSl.z,1.1,-uSl.x)); float pl=.72*uSl.y+.28*bok.y, sw=(.72*max(dot(n,uSl),0.)+.28*max(dot(n,bok),0.))/pl; sw=clamp(mix(1.,sw,.92)+clamp(fo*.24,-.2,.2),.16,1.5); sw=sw>1.?1.+(sw-1.)*.55:sw;
        vec3 R=barwa(vH)*sw;${dok ? "{ vec2 o=clamp(op*vec2(6.5,4.2),-1.,1.)*(1.-wo); float c=clamp(o.x+o.y,-1.3,1.3)*uOs, st2=1.-n.y; R*=1.-smoothstep(.02,.42,st2)*.35*uOs; R=c<0.?R*mix(vec3(1.),vec3(.30,.27,.30),min(1.,-c)):R*(1.+.62*c)+vec3(.05,.045,.035)*c; }" : ""} R=mix(R,vec3(.09,.21,.28),wo); vec4 ga=texture2D(uGa,st); if(ga.a>.1&&ga.a<.9)R=mix(R,pow(ga.rgb,vec3(2.2))*(.2+.9*sw),uGv*.8);
        if(uSt>0.){ float e2=max(fwidth(nch),.004); vec3 s2=mix(vec3(.36,.50,.62),vec3(.62,.74,.46),smoothstep(.04-e2,.04+e2,nch)); s2=mix(s2,vec3(.13,.46,.24),smoothstep(.10-e2,.10+e2,nch)); s2=mix(s2,vec3(.86,.50,.12),smoothstep(.30-e2,.30+e2,nch)); s2=mix(s2,vec3(.52,.08,.09),smoothstep(.50-e2,.50+e2,nch)); R=mix(R,s2*(.25+.85*sw)*(1.+clamp(${dok ? "op.x*6.5" : "0."},-.5,.4)*uOs),uSt*.85*(1.-wo)); }
        vec3 F=texture2D(uF,vec2(st.x,1.-st.y)).rgb; ${dok === 1 ? "vec3 F5=texture2D(uFt,vec2(vF.x,1.-vF.y)).rgb; if(uFm>1.5){ F5=pow(F5,vec3(1./2.2)); float j5=dot(F5,vec3(1./3.)); F5=pow(clamp((j5+(F5-j5)*1.12)*1.16+.0157,0.,1.),vec3(2.2)); } F=mix(F,F5,min(uFm,1.));" : ""} if(uKb.r>0.)F=pow(clamp((pow(F,vec3(1./2.2))-uKa)*uKb,0.,1.),vec3(1.9)); F*=mix(1.,sw,.55);${dok ? "F*=1.+clamp(op.x*6.5+op.y*4.2,-1.,1.)*(1.-wo)*.55*uOs;" : ""} F=mix(F,F*.6+vec3(.03,.08,.1),wo);
        float w=smoothstep(0.,.06,uZd*1.12-.06-(st.x+.03*ss(vK*.6))); float kf=(uZd>=1.?1.:uZd<=0.?0.:w)*(1.-uGv)*uKz; vec3 K=mix(R,F,kf);
        if(wo>.5){ float f=ss(vK*5.+vec2(uT*.35,uT*.12))*ss(vK*9.-vec2(uT*.22,uT*.4)); K+=vec3(.3,.36,.4)*smoothstep(.42,.75,f)*.25*(1.-smoothstep(.02,.2,fwidth(vK.x))); }
        K=mix(K,mix(vec3(.07,.1,.09),vec3(.93,.86,.62),smoothstep(.45,.75,kf)),uWa*max(.8*war(vH,25.,1.9),max(mix(.7,.52,kf)*war(vH,5.,1.4),mix(.36,.24,kf)*war(vH,1.,1.1)))*(1.-wo)); if(uSp>0.){ vec2 q=(st-uWr.xy)/uWr.zw; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ float a=texture2D(uWd,q).r*5.667+.5, k=smoothstep(2.9,4.3,a); K=mix(K*mix(1.,.8,uSp),mix(vec3(.10,.42,.62),vec3(.01,.12,.42),smoothstep(3.6,5.2,a)),uSp*k*.92); } } vec2 qb=(st-uBr.xy)*uBr.zw, qe=min(qb,1.-qb); float wb=uBr.z>0.?smoothstep(.0,.04,min(qe.x,qe.y)):0.; if(uUo>0.){ vec3 l=texture2D(uUl,st).rgb, lb=texture2D(uBu,qb).rgb, eb=max(fwidth(lb)*.8,vec3(.06)), e=max(fwidth(l)*.8,vec3(.06)); float mp=fwidth(st.x)*${P.bokX.toFixed(1)}, pr=mix(.8,.45,smoothstep(.3,3.,mp)); vec3 a=smoothstep(pr-e,pr+e,l), o=smoothstep(pr-.32-e,pr-.32+e,l); a=mix(a,smoothstep(.8-eb,.8+eb,lb),wb); o=mix(o,smoothstep(.3-eb,.3+eb,lb),wb); float ma=1.-.4*smoothstep(6.,14.,mp); K=mix(K,vec3(.03,.06,.05),uUo*max(o.r*.8,o.g*.6*ma)); K=mix(K,vec3(.86,.87,.83),uUo*a.g*.9*ma); K=mix(K,vec3(.97,.96,.92),uUo*a.r); K=mix(K,vec3(.90,.90,.86),uUo*o.b*.6*(1.-a.r)); K=mix(K,vec3(.02,.04,.04),uUo*a.b); }
        if(uSo>0.){ vec3 lb=texture2D(uBs,qb).rgb, eb=max(fwidth(lb)*.8,vec3(.06)), l=texture2D(uSc,st).rgb, e=max(fwidth(l)*.8,vec3(.06)), pr=vec3(mix(.88,.5,smoothstep(.15,2.5,fwidth(st.x)*${P.bokX.toFixed(1)}))), a=mix(smoothstep(pr-e,pr+e,l),smoothstep(.8-eb,.8+eb,lb),wb)*uSo; K=mix(K,vec3(.98,.97,.92),.8*uSo*mix(smoothstep(pr.b-.3-e.b,pr.b-.3+e.b,l.b),smoothstep(.3-eb.b,.3+eb.b,lb.b),wb)); K=mix(K,vec3(.36,.17,.06),a.r*.85); K=mix(K,vec3(.05,.09,.08),a.g*.75); K=mix(K,vec3(.03,.24,.62),a.b); } if(uJo>0.){ float a=texture2D(uJa,st).r*15.9, t=clamp(log2(max(a,1.))/3.6,0.,1.); K=mix(K,mix(vec3(.93,.42,.06),vec3(.36,.02,.05),t),uJo*smoothstep(.35,.9,a)*mix(.72,.95,t)); } diffuseColor.rgb=K; }`); }; m.customProgramCacheKey = () => `teren-${dok}`; return m; };
  const m = mat(0); matR = mat; mRzB = mat(2);
  uWr.value.set((P.woda[0] - P.E0) / P.bokX, (P.N1 - P.woda[1]) / P.bokZ, P.woda[2] / P.bokX, P.woda[3] / P.bokZ); uWd.value = new T.DataTexture(new Uint8Array(4), 1, 1); uWd.value.needsUpdate = true; uSc.value = new T.DataTexture(new Uint8Array(4), 1, 1); uSc.value.needsUpdate = true;
  mapa = new T.Mesh(g, m); mapa.frustumCulled = false; teren.add(mapa); cokol();
}
// cokół: las jak makieta na stole
function cokol() {
  const V = [], I = [], C = [], war = [[0, 0x5b4632], [-3, 0x7a5a3c], [-14, 0x8a6a48], [-40, 0x4a3628], [-70, 0x33271f]].map(([d, k]) => [d, new T.Color(k)]), L = []; obr.forEach((a, i) => { const b = obr[(i + 1) % obr.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); for (let k = 0; k < n; k++) L.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }); L.push(L[0]); const m = war.length;
  L.forEach(([x, zz], i) => { const h = P.h(SE + x, SN - zz); war.forEach(([d, c], k) => { V.push(x, k === m - 1 ? -70 : k ? h * (1 - k * 0.25) + d : h + 0.6, zz); C.push(c.r, c.g, c.b); if (i && k) { const a = (i - 1) * m + k - 1, b = i * m + k - 1; I.push(a, a + 1, b, b, a + 1, b + 1); } }); });
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(V, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.setIndex(I); const q = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })); q.frustumCulled = false; teren.add(q);
}

/* ---------- budynki: obrys z BDOT10k, wysokość okapu i kalenicy z lasera ---------- */
let bud = null, bud3 = null; const uMapa = { value: 1 }, mBud = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
mBud.onBeforeCompile = q => { Object.assign(q.uniforms, { uEx, uZ: W.budynki.v, uMs: { value: bud3.maska }, uMq: { value: new T.Vector4(...bud3.siatkaMaski) } }); q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nattribute float aB;attribute vec2 aO;uniform float uEx,uZ;uniform sampler2D uMs;uniform vec4 uMq;").replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y=aB*uEx+position.y*uZ-(1.-uZ)*3.;").replace("#include <project_vertex>", "#include <project_vertex>\nif(texture2D(uMs,vec2((aO.x-uMq.x)*uMq.z,(uMq.y-aO.y)*uMq.w)).r>.5)gl_Position=vec4(0.,0.,-2.,1.);"); };
async function budujBudynki() {
  bud3 = budynki3d({ s, P, SE, SN, uEx, uZ: W.budynki.v, uSl, uMapa, slaby }); const B = await D.budynki(P), G = new Map(); bud = new T.Group();
  for (const q of B) {
    const p = q.p.map(([e, n]) => [e - SE, SN - n]), kk = `${Math.floor(p[0][0] / 1500)}_${Math.floor(p[0][1] / 1500)}`; if (!G.has(kk)) G.set(kk, { V: [], N: [], C: [], B: [], O: [] }); const g = G.get(kk), baza = P.h(q.p[0][0], q.p[0][1]), ox = p.reduce((a, b) => a + b[0], 0) / p.length, oz = p.reduce((a, b) => a + b[1], 0) / p.length;
    let A = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; A += a[0] * b[1] - b[0] * a[1]; }); if (A < 0) p.reverse();
    const sc = 0.82 + 0.16 * los(p[0][0], p[0][1]), wal = [sc * 0.8, sc * 0.76, sc * 0.68], rc = new T.Color().setRGB(q.c[0] / 255 * 1.12, q.c[1] / 255 * 1.05, q.c[2] / 255, T.SRGBColorSpace), da = [rc.r, rc.g, rc.b];
    const tr = (a, b, c, k) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; for (const t of [a, b, c]) { g.V.push(...t); g.N.push(n[0] / l, n[1] / l, n[2] / l); g.C.push(...k); g.B.push(baza); g.O.push(ox, oz); } };
    const o = (a, h) => [a[0], h, a[1]]; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; tr(o(a, -4), o(b, q.ok), o(b, -4), wal); tr(o(a, -4), o(a, q.ok), o(b, q.ok), wal); });
    if (q.ka > q.ok + 0.5) {                                     // kalenica wzdłuż najdłuższej ściany, każda ściana dostaje swoją połać
      let m = [0, 0, 1]; p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > m[0]) m = [l, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; }); const [, ux, uz] = m, S = p.map(a => a[0] * ux + a[1] * uz), T2 = p.map(a => -a[0] * uz + a[1] * ux), t = (Math.min(...T2) + Math.max(...T2)) / 2, k = i => [S[i] * ux - t * uz, q.ka, S[i] * uz + t * ux];
      p.forEach((a, i) => { const j = (i + 1) % p.length, b = p[j]; tr(o(a, q.ok), k(j), o(b, q.ok), da); tr(o(a, q.ok), k(i), k(j), da); });
    } else for (const [a, b, c] of T.ShapeUtils.triangulateShape(p.map(a => new T.Vector2(a[0], a[1])), [])) tr(o(p[a], q.ok), o(p[c], q.ok), o(p[b], q.ok), da);
  }
  for (const g of G.values()) { const b = new T.BufferGeometry(); for (const [k, a, n] of [["position", g.V, 3], ["normal", g.N, 3], ["color", g.C, 3], ["aB", g.B, 1], ["aO", g.O, 2]]) b.setAttribute(k, new T.Float32BufferAttribute(a, n)); b.computeBoundingSphere(); b.boundingSphere.radius += 300; bud.add(new T.Mesh(b, mBud)); }
  s.add(bud);
}

/* ---------- rzeźba co 1 m wokół patrzącego: siatka co 2 m, a światło i drobne formy z tekstury co 1 m ---------- */
const rzez = new Map(), RN = 515, co = 2, NW = 512 / co + 1, PZ = 12; let idxR = null, rzNr = 0, rzSr = null;
const roboty = Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 2)) }, () => { const w = new Worker(new URL("./robot.js", import.meta.url), { type: "module" }); w.onmessage = ({ data }) => { zlec.get(data.id)?.(data.C); zlec.delete(data.id); }; return w; }), zlec = new Map(); let nrZ = 0;
async function obrazRzezby(k, H) {                                      // R, G: nachylenie; B: drobne formy; A: większe formy
  const [i, j] = k.split("_").map(Number), n = 513, w = n + 2 * PZ, B = new Float32Array(w * w), S = {}; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) S[`${a}_${b}`] = D.rzezbaZ(`${i + a}_${j - b}`);
  for (let r = 0, q = 0; r < w; r++) { const y = r - PZ, b = y < 0 ? -1 : y > 512 ? 1 : 0; for (let c = 0; c < w; c++, q++) { const x = c - PZ, a = x < 0 ? -1 : x > 512 ? 1 : 0, T0 = S[`${a}_${b}`]; B[q] = T0 ? T0[(y - b * 512 + 1) * RN + x - a * 512 + 1] : H[(ogr(y, -1, 513) + 1) * RN + ogr(x, -1, 513) + 1]; } }
  return obrazZRobota(B, n, PZ, 1);
}
async function obrazZRobota(B, n, pz, kr) {
  const C = await new Promise(f => { const id = nrZ++; zlec.set(id, f); roboty[id % roboty.length].postMessage({ id, B, n, pz, kr }, [B.buffer]); });
  const t = new T.DataTexture(C, n, n); t.magFilter = 1006; t.minFilter = 1008; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t;
}
function siatkaRzezby(k, H, obraz) {
  const [i, j] = k.split("_").map(Number), x0 = i * 512 - SE, z0 = SN - (j + 1) * 512, n = NW * NW, ob = 4 * NW, V = new Float32Array((n + ob) * 3), N = new Float32Array((n + ob) * 3); let mn = 1e9, mx = -1e9;
  for (let r = 0, q = 0; r < NW; r++) for (let c = 0; c < NW; c++, q++) { const p = (r * co + 1) * RN + c * co + 1, h = H[p]; V[3 * q] = x0 + c * co; V[3 * q + 1] = h; V[3 * q + 2] = z0 + r * co; N[3 * q + 1] = 1; if (h < mn) mn = h; if (h > mx) mx = h; }
  const br = []; for (let c = 0; c < NW; c++) br.push(c); for (let r = 0; r < NW; r++) br.push(r * NW + NW - 1); for (let c = NW - 1; c >= 0; c--) br.push((NW - 1) * NW + c); for (let r = NW - 1; r >= 0; r--) br.push(r * NW);
  br.forEach((q, a) => { const o = 3 * (n + a); for (let d = 0; d < 3; d++) { V[o + d] = V[3 * q + d]; N[o + d] = N[3 * q + d]; } V[o + 1] -= 4; });   // fartuch zasłania szpary na styku siatek
  idxR ??= [1, 2, 4].map(kk => { const I = []; for (let r = 0; r < NW - 1; r += kk) for (let c = 0; c < NW - 1; c += kk) { const a = r * NW + c, b = a + kk * NW; I.push(a, b, a + kk, b, b + kk, a + kk); } const e = [...br.keys()].filter(a => a % NW % kk === 0); for (let q = 0; q < e.length - 1; q++) { const a = e[q], b = e[q + 1]; if (br[a] !== br[b]) I.push(br[a], br[b], n + a, br[b], n + b, n + a); } return new T.BufferAttribute(new Uint32Array(I), 1); });
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(V, 3)); g.setAttribute("normal", new T.BufferAttribute(N, 3)); g.setIndex(idxR[0]); g.boundingSphere = new T.Sphere(new T.Vector3(x0 + 256, (mn + mx) / 2, z0 + 256), Math.hypot(362, (mx - mn) / 2 + 4)); const m = new T.Mesh(g, matR(1, { uTn: { value: obraz }, uT0: { value: new T.Vector3(x0 - 0.5, z0 - 0.5, 1 / 513) }, uGr: { value: 0.75 }, ...bezFoty() })); m.userData.t = true; return m;
}
function lodRzezby() { const c = cam.position; for (const m of rzez.values()) { const b = m.geometry.boundingSphere.center, d = Math.hypot(Math.max(0, Math.hypot(c.x - b.x, c.z - b.z) - 300), c.y - b.y * ex), i = idxR[d < 450 ? 0 : d < 1300 ? 1 : 2]; if (m.geometry.index !== i) m.geometry.setIndex(i); }
  for (const { m, mat } of blisko.values()) { const b = m.geometry.boundingSphere.center, d = Math.hypot(c.x - b.x, c.y - b.y * ex, c.z - b.z), i = indeksy(m.userData.W)[m.userData.W > 200 ? (d < (slaby ? 100 : 150) ? 0 : d < (slaby ? 260 : 450) ? 1 : 2) : !mat || d < (slaby ? 140 : 260) ? 0 : d < (slaby ? 420 : 700) ? 1 : 2]; if (m.geometry.index !== i) m.geometry.setIndex(i); } }
const sasiedzi = k => { const [i, j] = k.split("_").map(Number), L = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (a || b) L.push(`${i + a}_${j + b}`); return L; };
/* ---------- zdjęcie lotnicze: własne kafle (marzec 2021) albo inny rocznik prosto z Geoportalu ---------- */
// Rok w serwisie GUGiK znaczy "stan na 1 stycznia". a i b wyrównują kolory: (kolor - a) * b, policzone z całego obszaru.
const ZDJ = [["Marzec 2021, bez liści (najostrzejsze)"], ["Marzec 2022, bez liści", 2023, [0.141, 0.18, 0.205], [1.736, 1.948, 2.113]], ["Maj 2023, młode liście", 2024, [0.214, 0.277, 0.34], [1.915, 2.175, 2.667]], ["Wrzesień 2024", 2025, [0.099, 0.161, 0.163], [1.577, 1.764, 1.867]], ["Czerwiec 2025, najnowsze", 2026, [-0.046, 0.149, 0.278], [1.098, 1.534, 1.982]], ["Październik 2012", 2013, [0.096, 0.163, 0.181], [1.659, 1.882, 2.018]], ["Rok 2003", 2005, [0.09, 0.203, 0.221], [1.723, 2.263, 3.2]]]; if (D.TEREN === "bukowa") { ZDJ[0][0] = "Marzec 2021 (poza miastem 2020), bez liści"; ZDJ[1][0] = "Marzec 2022 (poza miastem 2020), bez liści"; ZDJ[4][0] = "Rok 2025, najnowsze"; }
const foto = new Map(), pusta = new T.DataTexture(new Uint8Array(4), 1, 1), bezFoty = () => ({ uFt: { value: pusta }, uFq: { value: new T.Vector3(0, 0, 1) }, uFm: { value: 0 } }); let fotoT = 0, fotoN = 0, zdj = 0, zdjN = 0, tWlasna = null; pusta.needsUpdate = true;
async function zGeoportalu(rok, e, n, bx, by, px, py) {
  for (let i = 0; i < 4; i++) {
    const t = await new T.TextureLoader().loadAsync(`https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolutionTime?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=Raster&STYLES=&CRS=EPSG:2180&FORMAT=image/jpeg&TIME=${rok}-01-01T00:00:00.000%2B01:00&BBOX=${n},${e},${n + by},${e + bx}&WIDTH=${px}&HEIGHT=${py}`).catch(() => null);
    if (t) { const c = document.createElement("canvas"); c.width = c.height = 8; const x = c.getContext("2d"); x.drawImage(t.image, 0, 0, 8, 8); if (x.getImageData(0, 0, 8, 8).data.some(q => q < 248)) { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; } t.dispose(); }   // przeciążony serwer oddaje biały obraz
    await new Promise(f => setTimeout(f, 1200 * (i + 1)));
  }
  throw new Error("Geoportal nie oddał zdjęcia.");
}
const zdejmij = t => { for (const m of [...[...rzez.values()].map(a => a.material), ...[...blisko.values()].map(a => a.mat)]) if (m?.wl && (!t || m.wl.uFt.value === t)) { m.wl.uFt.value = pusta; m.wl.uFm.value = 0; } };
async function ustawZdjecie(i) {
  const nr = ++zdjN, [nazwa, rok, a, b] = ZDJ[i]; let t = tWlasna ??= uF.value; $("w-zdj").value = i; if (!W.zdjecie.cel) ustawWarstwy({ zdjecie: true });
  if (rok) { kom(`Wczytuję z Geoportalu: ${nazwa}…`, 40000); try { const k = 5.5; t = await zGeoportalu(rok, P.E0, P.N1 - P.bokZ, P.bokX, P.bokZ, Math.round(P.bokX / k), Math.round(P.bokZ / k)); } catch (e) { console.error(e); if (nr === zdjN) { kom("Geoportal teraz nie odpowiada. Spróbuj za chwilę, zostaje poprzednie zdjęcie."); $("w-zdj").value = zdj; } return; } if (nr !== zdjN) return t.dispose(); kom(""); }
  const st0 = uF.value; uF.value = t; uKa.value.set(...(a ?? [0, 0, 0])); uKb.value.set(...(b ?? [0, 0, 0])); zdj = i; zdejmij(); for (const q of foto.values()) q.t?.dispose(); foto.clear(); fotoT = 0; if (st0 !== t && st0 !== tWlasna) st0.dispose();
}
$("w-zdj").innerHTML = ZDJ.map((q, i) => `<option value="${i}">${q[0]}</option>`).join(""); $("w-zdj").onchange = ev => ustawZdjecie(+ev.target.value); $("w-kr").oninput = ev => { uKz.value = ev.target.value / 100; $("w-kro").textContent = `${ev.target.value}%`; if (!W.zdjecie.cel) ustawWarstwy({ zdjecie: true }); };
function foty(t) {
  if (t - fotoT < 200 || (slaby && t - ruchT < 200)) return; fotoT = t; const uz = new Set(), jest = tryb !== "jazda" && W.zdjecie.v.value + W.zdjecie.cel > 0, rok = ZDJ[zdj][1], MB = rok ? 128 : 64, c = st.target;
  const daj = (m, x, z, b, pelne = false) => {                                          // zdjęcie o boku b pod punktem (x, z), w metrach PUWG
    const i = Math.floor(x / b), j = Math.floor(z / b), bb = b === 64 && W.budynki.cel, n = `${pelne ? "5cm" : b}|${i}|${j}${bb ? "|b" : ""}`; uz.add(n); let q = foto.get(n);
    if (!q) { if (fotoN >= (slaby ? 3 : rok ? 4 : 6)) return false; q = { t: null }; foto.set(n, q); fotoN++; const w = q; (pelne ? zGeoportalu(2022, i * b, j * b, b, b, slaby ? 1024 : 1280, slaby ? 1024 : 1280) : rok ? zGeoportalu(rok, i * b, j * b, b, b, 1024, 1024) : teks(`${b === 64 ? "f" : "fr"}/${i}_${j}`)).then(o => bb && bud3 ? bud3.zalataj(o, i, j, pelne) : o).then(o => { if (foto.get(n) !== w) return o.dispose(); w.t = o; }, () => {}).finally(() => fotoN--); }
    if (!q.t) return false; const w = m.wl; w.uFt.value = q.t; w.uFq.value.set(i * b - SE, SN - (j + 1) * b, 1 / b); w.uFm.value = pelne ? 2 : 1; return true; };
  const kol = (M, b, mat) => [...M].filter(q => mat(q[1])).map(([k, q]) => { const [i, j] = k.split("_").map(Number), x = (i + 0.5) * b, z = (j + 0.5) * b; return [Math.hypot(x - SE - c.x, SN - z - c.z), x, z, mat(q)]; }).sort((a, b2) => a[0] - b2[0]);
  if (jest) { const B = kol(blisko, 64, q => q.mat); for (const [, x, z, m] of kol(rzez, 512, q => q.material)) daj(m, x, z, 512); for (const [d, x, z, m] of B) if ((d > (slaby ? 170 : 330) || !daj(m, x, z, MB)) && !daj(m, x, z, 512)) m.wl.uFm.value = 0;
    // z bliska to samo zdjęcie w pełnej ostrości, 5 cm, prosto z Geoportalu; barwy poprawia shader tak jak tools/foto.py. Północny zachód ma źródło 25 cm, tam nie ma po co.
    if (!rok && cam.position.distanceTo(c) < (slaby ? 200 : 260)) for (const [d, x, z, m] of B) if (d < (slaby ? 70 : 130) && !(x < 204044 && z > 635410)) daj(m, x, z, 64, true); }
  for (const [n, q] of foto) if (!uz.has(n)) { foto.delete(n); if (q.t) { zdejmij(q.t); q.t.dispose(); } }
}
async function dorzuc(x, z, R) {
  if (rzSr && Math.hypot(rzSr[0] - x, rzSr[1] - z) < 60 && Math.abs(rzSr[2] - R) < 0.15 * R + 1) return; rzSr = [x, z, R]; const nr = ++rzNr, E = SE + x, N = SN - z, L = [];
  if (R) for (let i = Math.floor((E - R) / 512); i <= Math.floor((E + R) / 512); i++) for (let j = Math.floor((N - R) / 512); j <= Math.floor((N + R) / 512); j++) { const d = Math.hypot(ogr(E, i * 512, i * 512 + 512) - E, ogr(N, j * 512, j * 512 + 512) - N); if (d < R) L.push([d, `${i}_${j}`]); }
  L.sort((a, b) => a[0] - b[0]); const set = new Set(L.map(q => q[1])), plam = (k, v) => { const [i, j] = k.split("_").map(Number); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const kk = `${i * 8 + a}_${j * 8 + b}`; if (!blisko.has(kk)) zazn(kk, v); } }; let zm = false;
  for (const [k, m] of rzez) if (!set.has(k)) { const [i, j] = k.split("_").map(Number); if (R && Math.hypot((i + 0.5) * 512 - E, (j + 0.5) * 512 - N) < R * 1.5) continue; teren.remove(m); m.geometry.index = null; m.geometry.dispose(); m.material.wl.uTn.value.dispose(); m.material.dispose(); rzez.delete(k); plam(k, 0); }
  for (const [, k] of L) sasiedzi(k).forEach(q => D.wczytajRzezbe(q).catch(() => null));
  let nast = 0; const robota = async () => { while (nast < L.length && nr === rzNr) await zrob(L[nast++][1]); }, zrob = async k => { if (rzez.has(k)) return; const [H] = await Promise.all([k, ...sasiedzi(k)].map(q => D.wczytajRzezbe(q).catch(() => null))); if (!H || nr !== rzNr || rzez.has(k)) return; const ob = await obrazRzezby(k, H); if (nr !== rzNr || rzez.has(k)) return ob.dispose(); const m = siatkaRzezby(k, H, ob); teren.add(m); rzez.set(k, m); plam(k, 128); zm = true; }; await Promise.all(roboty.map(robota));
  if (zm && nr === rzNr) sciezki();
}

/* ---------- dokładne kafle wokół patrzącego ---------- */
const ZIE = zielen(slaby), pole = new Pole(), mGrunt = podKoronami(lesnaZiemia(material({ vertexColors: true }, false), ZIE, pole)), blisko = new Map(), PROM = slaby ? 110 : 150;
const szum = (x, z) => { const h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }, i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
const brzeg = W => { const br = []; for (let c = 0; c < W; c++) br.push(c); for (let q = 1; q < W; q++) br.push(q * W + W - 1); for (let c = W - 2; c >= 0; c--) br.push((W - 1) * W + c); for (let q = W - 2; q >= 0; q--) br.push(q * W); return br; };
const idxK = new Map();                                           // trójkąty kafla: każde oczko, co drugie, co czwarte; wspólne dla wszystkich kafli
function indeksy(W) {
  if (!idxK.has(W)) { const br = brzeg(W), n0 = W * W; idxK.set(W, [1, 2, 4].map(k => { const I = []; for (let j = 0; j < W - 1; j += k) for (let i = 0; i < W - 1; i += k) { const a = j * W + i, b = a + k * W; I.push(a, b, a + k, b, b + k, a + k); } for (let q = k; q < br.length; q += k) I.push(br[q - k], br[q], n0 + q - k, br[q], n0 + q, n0 + q - k); return new T.BufferAttribute(new Uint32Array(I), 1); })); } return idxK.get(W);
}
uPl.t.value = ZIE.tPlamy;
const gesto = () => tryb === "jazda" ? (slaby ? 14 : 40) : slaby ? 50 : 80;   // tyle metrów od środka widoku siatka ma pełne 25 cm
async function siatkaKafla(k, zObrazem, gesto) {
  const n = k.map ? 64 : gesto ? 256 : slaby && !zObrazem ? 64 : 128, dych = j => (tryb === "jazda" || slaby) && (j & 31) === 31 ? oddech() : null, kr = 64 / n, x0 = k.i * 64 - SE, z0 = SN - (k.j + 1) * 64, W = n + 1, og = i => n === 256 && i > 0 && i < n ? i * kr - 0.125 : i * kr /* gęsta siatka trafia prosto w pomiary, które leżą w środkach oczek */, V = new Float32Array(W * W * 3), N = new Float32Array(W * W * 3), C = new Float32Array(W * W * 3), pz = 2, W2 = W + 2 * pz, H = new Float32Array(W2 * W2);
  for (let j = 0; j < W2; j++) for (let i = 0; i < W2; i++) { const pr = i < pz - 1 || j < pz - 1 || i > W + pz || j > W + pz; H[j * W2 + i] = pr && ((i | j) & 1) ? NaN : wys(x0 + og(i - pz), z0 + og(j - pz)); if (i === W2 - 1 && dych(j)) await oddech(); }   // zapas co drugie oczko
  for (let j = 0; j < W2; j++) for (let i = 0; i < W2; i++) if (H[j * W2 + i] !== H[j * W2 + i]) H[j * W2 + i] = H[(j & ~1) * W2 + (i & ~1)];
  const lisc = [0x7a, 0x62, 0x45], mech = [0x6d, 0x77, 0x46], gleba = [0x5f, 0x49, 0x35], liC = q => q.map(v => (v / 255) ** 2.2), A = liC(lisc), B = liC(mech), Z = liC(gleba);
  for (let j = 0, q = 0; j < W; j++) for (let i = 0; i < W; i++, q++) {
    const p = (j + pz) * W2 + i + pz, x = x0 + og(i), z = z0 + og(j), gx = (H[p + 1] - H[p - 1]) / (2 * kr), gz = (H[p + W2] - H[p - W2]) / (2 * kr), l = Math.hypot(gx, 1, gz);
    V[3 * q] = x; V[3 * q + 1] = H[p]; V[3 * q + 2] = z; N[3 * q] = -gx / l; N[3 * q + 1] = 1 / l; N[3 * q + 2] = -gz / l;
    // wypukłości jaśniejsze, dołki ciemniejsze: muldy i koleiny widać też w cieniu
    const lap = (H[p + 1] + H[p - 1] + H[p + W2] + H[p - W2] - 4 * H[p]) / (kr * kr), m = ogr(szum(x / 9, z / 9) * 1.6 - 0.5 + (szum(x / 2.1, z / 2.1) - 0.5) * 0.6, 0, 1), t = ogr((Math.hypot(gx, gz) - 0.35) * 2, 0, 1), jas = ogr(1 - lap * 0.32, 0.6, 1.45) * (0.86 + 0.28 * szum(x * 1.3, z * 1.3));
    for (let c = 0; c < 3; c++) C[3 * q + c] = ((A[c] * (1 - m) + B[c] * m) * (1 - t) + Z[c] * t) * jas;
    if (i === W - 1 && dych(j)) await oddech();
  }
  const br = brzeg(W);
  const n0 = W * W, dok = A => { const B = new Float32Array(A.length + br.length * 3); B.set(A); br.forEach((q, i) => B.set(A.subarray(3 * q, 3 * q + 3), 3 * (n0 + i))); return B; }, V2 = dok(V); br.forEach((_, i) => { V2[3 * (n0 + i) + 1] -= 1.5; });
  const g = new T.BufferGeometry(); for (const [k2, a] of [["position", V2], ["normal", dok(N)], ["color", dok(C)]]) g.setAttribute(k2, new T.BufferAttribute(a, 3)); g.setIndex(indeksy(W)[0]); g.computeBoundingSphere(); const m = new T.Mesh(g, mGrunt); m.userData.W = W; m.receiveShadow = true; return m;
}

/* ---------- drzewa ---------- */
// jednostkowe bryły: korona ma promień 1 i wysokość 1 (od 0 do 1), pień promień 1 i wysokość 1. Rodzaje: 0 sosna, 1 świerk i modrzew, 2 liściaste, 3 brzoza i topola
const GEO = { daleka: new T.OctahedronGeometry(1, 0).scale(1, 0.5, 1).translate(0, 0.5, 0) }; GEO.daleka.computeVertexNormals(); GEO.srednia = new T.IcosahedronGeometry(1, 0).scale(1, 0.5, 1).translate(0, 0.5, 0);
const mDrz = podKoronami(lisciasty(zdejmowalny(new T.MeshLambertMaterial({ vertexColors: true, map: ZIE.tKorony }), "korony", "gora")), 0.45), mKrz = podKoronami(lisciasty(zdejmowalny(new T.MeshLambertMaterial({ vertexColors: true, map: ZIE.tKorony }), "krzaki", "dol"))), mRuno = podKoronami(lisciasty(new T.MeshLambertMaterial({ vertexColors: true, map: ZIE.tRuno }), 512)), mPniak = podKoronami(zdejmowalny(new T.MeshLambertMaterial({ vertexColors: true, ...ZIE.kora[1] }), "krzaki", "dol")), mPien = ZIE.kora.map(k => podKoronami(zdejmowalny(new T.MeshLambertMaterial({ vertexColors: true, ...k }), "pnie", "dol"))), mDal = zdejmowalny(new T.MeshLambertMaterial({ flatShading: true }), "korony", "gora", true);
const kolKor = (c, w = 1) => { const g = Math.min(0.95, c[1] / 255 * 1.5 + 0.09), r2 = Math.min(1, Math.max(c[0] / 255 * 1.75 + 0.05, g * 0.62)); return new T.Color().setRGB(r2, g, Math.min(c[2] / 255 * 1.1, Math.min(r2, g) * 0.72), T.SRGBColorSpace).multiplyScalar(w); };   // cienie na zdjęciu są granatowe, a las nie jest
const mt = new T.Matrix4(), qq = new T.Quaternion(), OY = new T.Vector3(0, 1, 0);
const RODZ = { SO: 0, "ŚW": 1, MD: 1, DG: 1, JD: 1, BRZ: 3, TP: 3, "DB.S": 4, "DB.B": 4, "DB.C": 4, OL: 4, AK: 4 }, DOL = [0.66, 0.2, 0.42, 0.42, 0.42], PNI = [[0x9c7a60, 0x8c705a], [0x7e6654, 0x725c4a], [0x94938a, 0x84857c], [0xe4e0d6, 0xd4cfc4], [0x7c6e5e, 0x6e6254]];   // DOL: gdzie zaczyna się korona
// Ślad z GPS i pień z LIDAR-u mają po 1–2 m błędu, więc drzewo wypadające na ścieżce odsuwamy na jej skraj, a krzak pomijamy.
let osie = null, osJ = []; const oczko = (x, z) => `${Math.floor(x / 4)}_${Math.floor(z / 4)}`;
function odSciezki(x, z) {
  if (!osie) { osie = new Map(); for (const O of [...trasy.map(t => t.O), ...inne.map(t => t.O), ...osJ]) for (const q of O) { const k = oczko(q.x, q.z); if (!osie.has(k)) osie.set(k, []); osie.get(k).push(q); } }
  let n = null, m = 1e9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of osie.get(oczko(x + i * 4, z + j * 4)) ?? []) { const d = Math.hypot(x - q.x, z - q.z); if (d < m) { m = d; n = q; } } return [m, n];
}
// jedziemy nowym przebiegiem: z niego też odsuwamy drzewa, a kafle, przez które przechodzi, sadzimy od nowa
function osieJazdy(L) {
  if (L.length === osJ.length && L.every(O => osJ.includes(O))) return; osJ = L; osie = null; const K = new Set(); for (const O of L) for (const q of O) for (const a of [-3, 3]) for (const b of [-3, 3]) K.add(D.klucz(SE + q.x + a, SN - q.z + b));
  for (const k of K) { const b = blisko.get(k); if (b?.d) { s.remove(b.d); b.d.children.forEach(c => c.dispose()); b.d = null; zazn(k, 210); } }
}
function zeSciezki(drz) {
  const L = []; for (const d of drz) { const x = d.E - SE, z = SN - d.N, [m, q] = odSciezki(x, z); if (d.h < 4 ? m < 1 + d.h * 0.3 : false) continue; const w = d.h < 10 ? 1.7 : 1.3; if (m >= w) { L.push(d); continue; } const k = m > 0.05 ? 1 : 0, a = k ? Math.atan2(z - q.z, x - q.x) : los(d.E, d.N) * 6.3; const X = q.x + Math.cos(a) * w, Z = q.z + Math.sin(a) * w; if (odSciezki(X, Z)[0] < 0.9) continue; L.push({ ...d, E: SE + X, N: SN - Z }); } return L;   // między dwiema bliskimi ścieżkami nie ma gdzie go odsunąć
}
function drzewaKafla(drz) {
  drz = zeSciezki(drz);
  const g = new T.Group(), im = (w, geo, mat, L, f, cien, geoD) => { if (!L.length) return; const q = new T.InstancedMesh(geo, mat, L.length); L.forEach((d, i) => { const { p, sk, c, o } = f(d); q.setMatrixAt(i, mt.compose(p, qq.setFromAxisAngle(OY, o), sk)); q.setColorAt(i, c); }); q.castShadow = cien; q.receiveShadow = true; q.frustumCulled = false; q.userData.w = w; if (geoD) q.userData.lod = [geo, geoD]; g.add(q); };
  const pz = d => { const x = d.E - SE, z = SN - d.N; return new T.Vector3(x, wys(x, z), z); }, K = [[], [], [], [], []], nis = [], mlo = [];
  for (const d of drz) { if (d.h < 10) { (d.h < 4 ? nis : mlo).push(d); continue; } const q = drzewostan(d.E, d.N); K[q ? RODZ[q[1]] ?? 2 : 2].push(d); }
  K.forEach((L, t) => {
    im("pnie", ZIE.pien[t], mPien[t], L, d => { const l = los(d.E, d.N), R = 0.1 + d.h * 0.0085; return { p: pz(d), sk: new T.Vector3(R, d.h * (DOL[t] + 0.2), R), o: l * 6.3, c: new T.Color(PNI[t][l < 0.5 ? 0 : 1]).multiplyScalar([2.9, 2.7, 1.9, 1.15, 2.6][t] * (0.8 + 0.4 * los(d.N, d.E))) }; }, true, ZIE.pienDal);
    im("korony", ZIE.kor[t], mDrz, L, d => { const p = pz(d), l = los(d.E, d.N), R = d.r * (t === 0 ? 1.15 : 1.25); p.y += d.h * DOL[t]; return { p, sk: new T.Vector3(R, d.h * (1.02 - DOL[t]), R), o: l * 6.3, c: kolKor(d.c, 1.75 + 0.6 * los(d.N, d.E)) }; }, false, ZIE.korDal[t]);
  });
  const zie = d => new T.Color(0x7c8f4e).multiplyScalar(1.5 + 0.7 * los(d.N, d.E));
  im("krzaki", ZIE.krzak, mKrz, nis, d => ({ p: pz(d).setY(wys(d.E - SE, SN - d.N) - d.h * 0.12), sk: new T.Vector3(d.h * 0.42, d.h * 1.1, d.h * 0.42), o: los(d.E, d.N) * 6.3, c: zie(d) }), true);
  im("krzaki", ZIE.mlody, mPniak, mlo, d => { const R = 0.03 + d.h * 0.008; return { p: pz(d), sk: new T.Vector3(R, d.h * 0.6, R), o: 0, c: new T.Color(0x8a7e6c).multiplyScalar(2.2) }; }, true);   // młode drzewa 4–10 m: cienki pień i wąska korona
  im("krzaki", ZIE.mlode, mKrz, mlo, d => { const p = pz(d), R = Math.min(d.r, d.h * 0.24) * 1.2; p.y += d.h * 0.3; return { p, sk: new T.Vector3(R, d.h * 0.72, R), o: los(d.E, d.N) * 6.3, c: zie(d) }; }, true); return g;
}
// cały las z daleka: porcje po 1 km, im dalej, tym mniej drzew, za to większych
let POR = null; const dalG = new T.Group(); s.add(dalG);
async function drzewaDaleko() {
  POR = await D.drzewaCale(P); const sk = new T.Vector3(), p = new T.Vector3();
  for (const c of POR) {
    const n = slaby ? Math.ceil(c.ile * 0.4) : c.ile, q = new T.InstancedMesh(GEO.daleka, mDal, n), po = slaby ? 1.4 : 1; let yy = 0; for (let i = 0; i < n; i++) { const d = c.daj(i), y = P.h(d.E, d.N), R = d.r * 1.25 * po, l = d.h < 10 ? 0 : 0.42; yy = Math.max(yy, y); q.setMatrixAt(i, mt.compose(p.set(d.E - SE, y + d.h * l, SN - d.N), qq.identity(), sk.set(R, d.h * (1 - l), R))); q.setColorAt(i, kolKor(d.c, 1)); }
    q.userData = { x: c.E0 + 500 - SE, z: SN - c.N1 + 500, n }; q.boundingSphere = new T.Sphere(new T.Vector3(q.userData.x, yy, q.userData.z), 1100); dalG.add(q); await oddech();
  }
  ostSr = null;
}
let ruchT = 0, zyjeT = 0, dogT = 0, klN = 0, ostrosc = 0.75; const popP = new T.Vector3(), popQ = new T.Quaternion();
let moc = 1, wolne = 0;                                          // na słabszym komputerze rysujemy mniej drzew, zanim zacznie się zacinać
function dalekie(jw) { dalG.visible = !jw && W.korony.v.value > 0.004; if (!dalG.visible) return; const c = cam.position; for (const q of dalG.children) { const u = q.userData, d = Math.hypot(Math.max(0, Math.hypot(c.x - u.x, c.z - u.z) - 600), c.y); q.count = Math.ceil(u.n * ogr(3000 / Math.max(d, 1), 0.25, 1) * moc); q.geometry = d < 1300 && !slaby ? GEO.srednia : GEO.daleka; } }
// drzewa jednego kafla 64 m z mapy całości: tam, gdzie nie ma chmury punktów
const szuf = new Map();
function drzewaZMapy(k) { const [i, j] = k.split("_").map(Number); return (POR ?? []).filter(c => i * 64 < c.E0 + 1000 && i * 64 + 64 > c.E0 && j * 64 < c.N1 && j * 64 + 64 > c.N1 - 1000).flatMap(c => { if (!szuf.has(c)) { const S = new Map(); for (let q = 0; q < c.ile; q++) { const d = c.daj(q), kk = D.klucz(d.E, d.N); if (!S.has(kk)) S.set(kk, []); S.get(kk).push(d); } szuf.set(c, S); if (szuf.size > 9) szuf.delete(szuf.keys().next().value); } return szuf.get(c).get(k) ?? []; }); }
const wLas = k => { const [i, j] = k.split("_").map(Number); let n = 0; for (let a = 8; a < 64; a += 16) for (let b = 8; b < 64; b += 16) if (drzewostan(i * 64 + a, j * 64 + b)) n++; return n >= 14; };
let dogr = 0, ostSr = null;
function usunKafel(k) { const q = blisko.get(k); teren.remove(q.m); q.m.geometry.index = null; q.m.geometry.dispose(); if (q.mat) { q.mat.wl.uTn.value.dispose(); q.mat.dispose(); } if (q.d) { s.remove(q.d); q.d.children.forEach(c => c.dispose()); } blisko.delete(k); const [i, j] = k.split("_"); zazn(k, rzez.has(`${Math.floor(i / 8)}_${Math.floor(j / 8)}`) ? 128 : 0); }
// dalsze drzewa mają mniej gałązek, dalszy grunt rzadsze trójkąty
const lodKafla = (b, odl) => { b.d?.children.forEach(c => { const l = c.userData.lod; if (l) c.geometry = l[odl < (slaby ? 20 : 42) ? 0 : 1]; }); if (tryb === "jazda") b.m.geometry.setIndex(indeksy(b.m.userData.W)[b.m.userData.W > 200 && odl > (slaby ? 16 : 48) ? 1 : 0]); };
async function dograj(x, z, prom = PROM) {                       // kafle wokół (x, z); dalsze zwalniamy
  if (ostSr && Math.hypot(ostSr[0] - x, ostSr[1] - z) < 14 && ostSr[2] === prom) return; ostSr = [x, z, prom]; const nr = ++dogr, E = SE + x, N = SN - z, chce = [];
  if (prom) for (let i = Math.floor((E - prom) / 64); i <= Math.floor((E + prom) / 64); i++) for (let j = Math.floor((N - prom) / 64); j <= Math.floor((N + prom) / 64); j++) { const d = Math.hypot(ogr(E, i * 64, i * 64 + 64) - E, ogr(N, j * 64, j * 64 + 64) - N); if (d < prom) chce.push([d, `${i}_${j}`]); }
  chce.sort((a, b) => a[0] - b[0]); const set = new Set(chce.map(q => q[1])); let zm = false;
  for (const k of [...blisko.keys()]) if (!set.has(k)) { usunKafel(k); zm = true; }
  await Promise.all(chce.map(q => D.wczytajKafel(q[1]).catch(() => null)));
  for (const [odl, k] of chce) {
    if (nr !== dogr) break; const ub = prom <= 260 && (tryb === "jazda" || W.korony.cel || W.pnie.cel || W.krzaki.cel); if (blisko.has(k)) { const b = blisko.get(k); if (odl < gesto() && prom <= 260 && (b.mat || tryb === "jazda") && b.m.userData.W < 257) { const q = D.kafelZ(k); if (q) { const m = await siatkaKafla(q, true, true); if (nr !== dogr || blisko.get(k) !== b) { m.geometry.index = null; m.geometry.dispose(); break; } m.material = b.m.material; teren.remove(b.m); b.m.geometry.index = null; b.m.geometry.dispose(); teren.add(m); b.m = m; await oddech(); } } if (ub && !b.d && b.l) { b.d = drzewaKafla(b.l); s.add(b.d); zazn(k, 255); await oddech(); } else if (b.d && prom > 260) { s.remove(b.d); b.d.children.forEach(c => c.dispose()); b.d = null; zazn(k, 210); } lodKafla(b, odl); continue; } let q = D.kafelZ(k), l = q?.drz; if (!q) { if (!POR || !ub || prom > 260 || !wLas(k)) continue; const [i, j] = k.split("_").map(Number); q = { i, j, map: true }; l = drzewaZMapy(k); }
    let mat = null; if (!q.map && tryb !== "jazda") { const ob = await obrazZRobota(D.kafelZZapasem(q, 49, (e, n) => wys(e - SE, SN - n)), 258, 48, 0.25); if (nr !== dogr || blisko.has(k)) { ob.dispose(); continue; } mat = matR(1, { uTn: { value: ob }, uT0: { value: new T.Vector3(q.i * 64 - SE - 0.25, SN - (q.j + 1) * 64 - 0.25, 1 / 64.5) }, uGr: { value: 2 }, ...bezFoty() }); }   // obraz co 0,25 m, liczony w tle
    const m = await siatkaKafla(q, !!mat, odl < gesto() && prom <= 260); if (nr !== dogr || blisko.has(k)) { m.geometry.index = null; m.geometry.dispose(); mat?.wl.uTn.value.dispose(); mat?.dispose(); break; } const d = ub ? drzewaKafla(l) : null; teren.add(m); if (d) s.add(d); blisko.set(k, { m, d, l, mat, map: q.map }); if (mat) m.material = mat; lodKafla(blisko.get(k), odl); zazn(k, d ? 255 : 210); zm = true; await oddech();
  }
  if (nr === dogr && tryb !== "jazda") D.odchudz(E, N, slaby ? 420 : 1600); if (zm && nr === dogr) { sciezki(); }
}
const zazn = (k, v) => { const [i, j] = k.split("_").map(Number), a = i - KI0, b = j - KJ0; if (a >= 0 && b >= 0 && a < mw && b < mh) { maska.image.data[b * mw + a] = v; maska.needsUpdate = true; } };

/* ---------- trasy ---------- */
let trasy = [], inne = [], wyb = 0; const INNE = "#2f5bd0";
// ślad GPS drży: gładka oś co 0,5 m
function gladka(pkt, sig = 3) {
  const O = [pkt[0]]; let ost = pkt[0]; for (const q of pkt) if (Math.hypot(q[0] - ost[0], q[1] - ost[1]) > 0.7) { O.push(q); ost = q; }
  const dl = [0]; for (let i = 1; i < O.length; i++) dl.push(dl[i - 1] + Math.hypot(O[i][0] - O[i - 1][0], O[i][1] - O[i - 1][1])); const L = dl.at(-1), n = Math.max(2, Math.round(L / 0.5)), R = []; let k = 1;
  for (let i = 0; i <= n; i++) { const d = L * i / n; while (k < O.length - 1 && dl[k] < d) k++; const f = (d - dl[k - 1]) / (dl[k] - dl[k - 1] || 1); R.push([O[k - 1][0] + (O[k][0] - O[k - 1][0]) * f, O[k - 1][1] + (O[k][1] - O[k - 1][1]) * f]); }
  const w = Math.round(sig * 3 / 0.5), W = Array.from({ length: 2 * w + 1 }, (_, i) => Math.exp(-(((i - w) * 0.5) ** 2) / (2 * sig * sig))), X = R.map((_, i) => { let a = 0, b = 0, c = 0; const m = Math.min(w, i, n - i); for (let d = -m; d <= m; d++) { const g = W[d + w]; a += g * R[i + d][0]; b += g * R[i + d][1]; c += g; } return [a / c, b / c]; });
  const Q = []; let ss = 0; X.forEach((q, i) => { if (i) ss += Math.hypot(q[0] - X[i - 1][0], q[1] - X[i - 1][1]); Q.push({ s: ss, x: q[0], z: q[1] }); });
  Q.forEach((q, i) => { const a = Q[Math.max(0, i - 2)], b = Q[Math.min(Q.length - 1, i + 2)]; q.a = Math.atan2(b.z - a.z, b.x - a.x); });
  Q.forEach((q, i) => { const a = Q[Math.max(0, i - 4)], b = Q[Math.min(Q.length - 1, i + 4)]; let d = b.a - a.a; d = Math.atan2(Math.sin(d), Math.cos(d)); q.k = d / (b.s - a.s || 1); }); return Q;
}
const lok = q => { const p = doPuwg(q[0], q[1]); return [p.E - SE, SN - p.N]; };
const naO = (O, s) => { let a = 0, b = O.length - 1; if (s <= 0) return O[0]; if (s >= O[b].s) return O[b]; while (b - a > 1) { const m = (a + b) >> 1; if (O[m].s <= s) a = m; else b = m; } const p = O[a], q = O[b], f = (s - p.s) / (q.s - p.s || 1); let d = Math.atan2(Math.sin(q.a - p.a), Math.cos(q.a - p.a)); return { s, x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f, a: p.a + d * f, k: p.k + (q.k - p.k) * f }; };
// z daleka trasa jest grubsza, żeby było ją widać
let grT = null, szerT = 9, szk = null;const mTr = new Map();
// las rozstępuje się przy trasach, żeby było widać ziemię: jasność = bliskość trasy, oczko 5 m
function przesieka() {
  const k = 5, w = Math.round(P.bokX / k), h = Math.round(P.bokZ / k), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#000"; x.fillRect(0, 0, w, h); x.lineJoin = x.lineCap = "round"; const L = [...trasy.map(t => t.O), ...(W.inne.cel ? inne.map(t => t.O) : []), ...(szk?.osie() ?? [])];
  for (const [sz, j] of [[84, 60], [62, 130], [46, 255]]) { x.strokeStyle = `rgb(${j},${j},${j})`; x.lineWidth = sz / k; for (const O of L) { x.beginPath(); O.forEach((q, i) => { if (i % 6 === 0 || i === O.length - 1) x.lineTo((q.x + P.bokX / 2) / k, (q.z + P.bokZ / 2) / k); }); x.stroke(); } }
  const d = x.getImageData(0, 0, w, h).data, V = new Uint8Array(w * h); for (let q = 0; q < V.length; q++) V[q] = d[4 * q]; uKr.value?.dispose(); const t = new T.DataTexture(V, w, h, 1028, T.UnsignedByteType); t.unpackAlignment = 1; t.magFilter = t.minFilter = 1006; t.needsUpdate = true; uKr.value = t;
}
function wstega(O, w, unies, h, mat, poprz = 1) {                 // pas po terenie: poprz+1 punktów w poprzek
  const V = [], I = [], W = poprz + 1; O.forEach((q, i) => { const nx = -Math.sin(q.a), nz = Math.cos(q.a); for (let j = 0; j < W; j++) { const u = (j / poprz - 0.5) * w, x = q.x + nx * u, z = q.z + nz * u; V.push(x, h(x, z) + unies, z); } if (i) for (let j = 0; j < poprz; j++) { const a = (i - 1) * W + j, b = i * W + j; I.push(a, a + 1, b, b, a + 1, b + 1); } });
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(V, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new T.Mesh(g, mat); m.frustumCulled = false; return m;
}
const mSc = zRysunkiem(material({ color: 0xa88560, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, false), ZIE.tSciezka, 2.1, 0.95);
const spod = new Map();
function sciezki() {
  if (grT) { teren.remove(grT); grT.traverse(q => q.geometry?.dispose()); } grT = new T.Group(); teren.add(grT);
  const zbl = (x, z) => (tryb === "jazda" || szerT <= 1.1) && blisko.has(D.klucz(SE + x, SN - z));
  if (tryb !== "jazda") [...trasy, ...inne].forEach((t, i) => { const wl = t.inna ? W.inne.cel : W.trasy.cel;
    if (!mTr.has(t.kol)) mTr.set(t.kol, new T.MeshBasicMaterial({ color: t.kol, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    let cz = [], jak = null; const oddaj = () => { if (cz.length > 1) { if (jak) { const m = wstega(cz, 1.0, 0.04, wys, mSc, 4); m.receiveShadow = true; grT.add(m); if (tryb !== "jazda" && wl) grT.add(wstega(cz, 0.22, 0.12, wys, mTr.get(t.kol))); } else if (wl && tryb !== "jazda") grT.add(wstega(cz.filter((_, k) => k % 4 === 0 || k === cz.length - 1), szerT * (i === wyb ? 1.5 : t.inna ? 0.7 : 1), Math.min(2.2, szerT * 0.4), wys, mTr.get(t.kol), 2)), (() => { if (!spod.has(t.kol)) spod.set(t.kol, new T.MeshBasicMaterial({ color: t.kol, side: T.DoubleSide, transparent: true, opacity: 0.5, depthTest: false })); const m = new T.Mesh(grT.children.at(-1).geometry, spod.get(t.kol)); m.frustumCulled = false; m.renderOrder = 5; grT.add(m); })(); } };
    if ((tryb === "jazda" && !t.wJezdzie) || (t.inna && !wl)) return; for (const q of t.O) { const z = zbl(q.x, q.z); if (z !== jak) { if (cz.length) cz.push(q); oddaj(); cz = []; jak = z; } cz.push(q); } oddaj();
  });
  szk?.rysuj(); if (tryb === "jazda" && J?.pr) liniaNaZiemi();
  if (tryb !== "jazda" && W.trasy.cel) for (const t of M.miejsca.bikepark?.trasy ?? []) { const mat = mTr.get(t.kolor) ?? mTr.set(t.kolor, new T.MeshBasicMaterial({ color: t.kolor, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })).get(t.kolor); for (const l of przebieg(t)) { const O = l.map(lok).map((q, i, a) => { const b = a[Math.min(a.length - 1, i + 1)], c = a[Math.max(0, i - 1)]; return { x: q[0], z: q[1], a: Math.atan2(b[1] - c[1], b[0] - c[0]) }; }); if (O.length > 1) grT.add(wstega(O, l === t.os ? 0.45 : 0.25, zbl(O[0].x, O[0].z) ? (l === t.os ? 0.12 : 0.2) : 1.2, wys, mat)); } }
}

/* ---------- runo: paprocie, trawa i borówki tylko w pobliżu kamery ---------- */
const RIL = slaby ? 700 : 2600, RR = slaby ? 17 : 30, OCZ = slaby ? 1.05 : 0.8, runo = ZIE.runo.map(g => { const q = new T.InstancedMesh(g, mRuno, RIL); q.count = 0; q.frustumCulled = false; q.receiveShadow = true; s.add(q); return q; }); let ostR = null;
function posiejRuno(x, z, jest) {
  for (const q of runo) q.visible = jest; if (!jest || (ostR && Math.hypot(ostR[0] - x, ostR[1] - z) < 2.5)) return; ostR = [x, z]; const n = [0, 0, 0, 0], c = new T.Color(), wl = tryb === "jazda", p = new T.Vector3(), sk = new T.Vector3();
  for (let i = Math.floor((x - RR) / OCZ); i * OCZ < x + RR; i++) for (let j = Math.floor((z - RR) / OCZ); j * OCZ < z + RR; j++) {
    const a = los(i, j), b = los(j + 7, i - 3), px = (i + a) * OCZ, pz = (j + b) * OCZ, d = Math.hypot(px - x, pz - z); if (d > RR) continue; const g = szum(px / 7, pz / 7), l = los(i * 3 + 1, j * 5 + 2); if (l > g * 1.15 - 0.12) continue;
    const m = odSciezki(px, pz)[0]; if (Math.min(m, wl ? pole.odl(px, pz) : 9) < 0.85) continue; const f = szum(px / 13 + 40, pz / 13 - 20), t = m < 1.7 ? (b < 0.7 ? 1 : 3) : f > 0.6 ? 0 : f > 0.36 ? 2 : b < 0.55 ? 1 : 3; if (n[t] >= RIL) continue;
    const w = [0.62, 0.36, 0.34, 0.42][t] * (0.65 + 0.7 * a) * Math.min(1, (RR - d) / 6); p.set(px, wys(px, pz) - 0.03, pz); runo[t].setMatrixAt(n[t], mt.compose(p, qq.setFromAxisAngle(OY, a * 6.3), sk.set(w * 1.1, w, w * 1.1))); runo[t].setColorAt(n[t]++, c.setRGB(0.62 + 0.34 * b, 0.58 + 0.26 * b, 0.55 + 0.2 * b));
  }
  runo.forEach((q, t) => { q.count = n[t]; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; });
}

/* ---------- etykiety ---------- */
let et = []; const BUK = D.TEREN === "bukowa", GORY = BUK ? [["Bukowiec", 209976, 616963, 149], ["Jezioro Szmaragdowe", 209072, 620740]] : [["Wielka Cebula", 203783, 636545, 99], ["Wielecka Góra", 203715, 634967, 131]];     // szczyty ze skanu, nazwy z OpenStreetMap
function etykiety() {
  et = trasy.map(t => { const q = naO(t.O, t.dl / 2); return { x: q.x, z: q.z, t: t.nazwa, k: t.lacz ? "tr lacz" : "tr", p: t.lacz ? 2 : 0 }; });
  for (const t of inne) { const q = naO(t.O, t.dl / 2); et.push({ x: q.x, z: q.z, t: t.nazwa, k: "inna", w0: "inne", ...(/bez nazwy/.test(t.nazwa) ? { p: 5.5, bl: 900 } : { p: 1, bl: 9000 }) }); }
  const b = M.miejsca.bikepark; if (b) { et.push({ x: b.E0 - SE, z: SN - b.N0, t: b.nazwa, k: "zazn", p: -1 }); for (const t of b.trasy) { const q = lok(znakTrasy(t)); et.push({ x: q[0], z: q[1], t: t.nazwa + (t.os ? "" : " (z tablicy)"), k: "trasa", p: 5, bl: 700 }); } }
  for (const [n, e, nn, m] of GORY) et.push({ x: e - SE, z: SN - nn, t: m ? `${n} ${m} m` : n, k: m ? "gora" : "miejsc", p: -0.5, m: 1, dy: m ? 26 : 0 });
  for (const [n, e, nn, r, lu] of P.nazwy) if (r !== "czescMiasta" || lu > 0 || /Skolwin|Stołczyn|Warszewo|Golęcino|Gocław|Bukowo|Żelechowa|Niebuszewo|Niemierzyn|Osów|Głębokie|Jasienica|Mścięcino|Krzekowo|Zdroje|Podjuchy|Klęskowo|Kijewko|Płonia|Śmierdnica/.test(n)) et.push({ x: e - SE, z: SN - nn, t: n, k: r === "miasto" ? "miejsc duze" : "miejsc", p: r === "miasto" ? 0.5 : 1.5, m: 1 });
  et.push(...(szk?.etykiety() ?? []));
  et.sort((a, b2) => a.p - b2.p); $("etyk").innerHTML = et.map(e => `<span class="${e.k}"></span>`).join(""); [...$("etyk").children].forEach((d, i) => { d.textContent = et[i].t; et[i].d = d; et[i].w = d.offsetWidth; });
}
const vv = new T.Vector3();
function ulozEtykiety() {
  if (cam.near > 0) cam.updateMatrixWorld();
  const zaj = tryb === "jazda" ? [] : ["lewy", "karta", "profil", "leg", "pasek", "widok"].map(i => $(i).getBoundingClientRect()).filter(b => b.width).map(b => [b.left, b.top, b.width, b.height]); zaj.push([0, 0, innerWidth, 48]);
  for (const e of et) { vv.set(e.x, wys(e.x, e.z) * ex + 6, e.z); const od = vv.distanceTo(cam.position); vv.project(cam); const x = (vv.x + 1) / 2 * innerWidth - e.w / 2, y = (1 - vv.y) / 2 * innerHeight - 26 - (e.dy ?? 0), w = tryb !== "jazda" && W[e.w0 ?? (e.m ? "nazwy" : "trasy")].cel && vv.z < 1 && (!e.bl || od < e.bl) && x > 2 && y > 50 && x + e.w < innerWidth && !zaj.some(z => x < z[0] + z[2] + 4 && x + e.w + 4 > z[0] && y < z[1] + z[3] + 2 && y + 23 > z[1]); e.d.style.visibility = w ? "visible" : "hidden"; if (w) { zaj.push([x, y, e.w, 21]); e.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }
  poz?.rysuj(cam, st.target, ex, tryb === "jazda" || lotK ? 0 : W.warstwice.v.value, W.zdjecie.v.value * uKz.value > 0.55, zaj, blisko.size && ostSr ? ostSr[2] + blisko.size : 0);
  nap?.rysuj(cam, ex, tryb === "jazda" ? 0 : W.ulice.v.value, zaj);
}

/* ---------- profil na dole ---------- */
let prof = { L: 0 };
function profil() {
  if (!P?.profil || !$("profil").clientWidth) return; if (!P.profil.length && !szk?.profil()) { $("profil").innerHTML = '<p class="pusty">Narysuj „Nowy przebieg” albo wczytaj ślad GPX, a zobaczysz tu profil.</p>'; prof = { L: 0 }; return; } const wl = tryb === "jazda" && !J?.wl ? null : szk?.profil(); if (wl) { prof = wl; return; } const b = $("profil"), W = b.clientWidth, H = b.clientHeight, L = P.profil.reduce((a, q) => a + q.dl, 0), z = P.profil.flatMap(q => q.z), mn = Math.min(...z) - 4, mx = Math.max(...z) + 6, X = d => 40 + d / L * (W - 52), Y = v => H - 22 - (v - mn) / (mx - mn) * (H - 40); let o = 0, h = "";
  for (const v of [20, 60, 100].filter(v => v > mn && v < mx)) h += `<line x1="40" x2="${W - 12}" y1="${Y(v)}" y2="${Y(v)}" stroke="#c5cecb"/><text class="os" x="34" y="${Y(v) + 4}" text-anchor="end">${v} m</text>`;
  P.profil.forEach((q, i) => { const p = q.z.map((v, k) => `${X(o + Math.min(q.dl, k * 5)).toFixed(1)},${Y(v).toFixed(1)}`); h += `<polygon points="${X(o).toFixed(1)},${H - 20} ${p.join(" ")} ${X(o + q.dl).toFixed(1)},${H - 20}" fill="${trasy[i]?.kol ?? LACZ}" opacity="${i === wyb ? 1 : 0.55}"/><polyline points="${p.join(" ")}" fill="none" stroke="#14201d" stroke-width="1.4"/>`; const w = X(o + q.dl) - X(o); if (w > q.nazwa.length * 6.6) h += `<text x="${(X(o) + w / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${q.nazwa}</text>`; o += q.dl; });
  b.innerHTML = `<svg role="img" aria-label="Profil wysokości singla od Bike Parku do Polic">${h}<line id="pk" y1="4" y2="${H - 20}" x1="-9" x2="-9" stroke="#d6126b" stroke-width="2"/></svg>`; prof = { L, X, W };
}
const znacznik = d => { const k = document.getElementById("pk"), x = d == null || !prof.X ? -9 : prof.X(d); k?.setAttribute("x1", x); k?.setAttribute("x2", x); };
const odPocz = i => P.profil.slice(0, i).reduce((a, q) => a + q.dl, 0);
$("profil").addEventListener("click", ev => { if (!prof.X) return; if (prof.wl) { if (tryb !== "jazda") szk.klikProfil(ogr((ev.clientX - 46) / (prof.W - 60), 0, 1) * prof.L); return; } let d = ogr((ev.clientX - 40) / (prof.W - 52), 0, 1) * prof.L, i = 0; while (i < trasy.length - 1 && d > P.profil[i].dl) d -= P.profil[i++].dl; if (tryb === "jazda") { ustawJazde(i, d / P.profil[i].dl * trasy[i].dl); return; } wybierz(i, false); const q = naO(trasy[i].O, d / P.profil[i].dl * trasy[i].dl); lec(q.x, q.z, 260); karta(q.x, q.z); });

/* ---------- wybór, przelot, karta miejsca ---------- */
let lotK = null, przel = null;
const zaznL = () => { const q = szk?.stan, obcy = q && (q.typ === "szkic" || q.nr != null || q.inna); [...$("inne-l").children].forEach((b, i) => b.setAttribute("aria-pressed", !!q?.inna && q.inna === inne[i])); [...$("lista").children].forEach((b, i) => b.setAttribute("aria-pressed", i === wyb && !obcy)); };   // otwarty własny ślad gasi singiel na liście
function lista() {
  $("lista").innerHTML = trasy.map((t, i) => `<button aria-pressed="${i === wyb}" data-i="${i}"><i style="background:${t.kol}"></i><span></span><small>ok. ${n1(t.m / 1000)} km</small></button>`).join(""); [...$("lista").children].forEach((b, i) => { b.children[1].textContent = trasy[i].nazwa; b.hidden = trasy[i].lacz; }); zaznL();
}
function listaInnych() {
  $("inne").hidden = !inne.length; $("inne-l").innerHTML = inne.map(t => `<button aria-pressed="false"><i style="background:${t.kol}"></i><span></span><small>ok. ${n1(t.m / 1000)} km</small></button>`).join(""); [...$("inne-l").children].forEach((b, i) => { b.children[1].textContent = inne[i].nazwa; b.onclick = () => { przel = null; if (!W.inne.cel) ustawWarstwy({ inne: true }); szk.sprawdzInna(inne[i]); }; });
}
function wybierz(i, leci = true) {
  pin.visible = false; wyb = i; lista(); profil(); sciezki(); const t = trasy[i], q = P.profil[i]; if (!leci) return; const b = new T.Box3(); t.O.forEach(p => b.expandByPoint(vv.set(p.x, 0, p.z))); const c = b.getCenter(new T.Vector3()); lec(c.x, c.z, Math.max(320, b.getSize(vv).length() * 1.05) * naWaski());
  $("karta").hidden = false; $("karta").innerHTML = `<button class="zam">Zamknij</button><h2></h2><p>Ok. ${n1(t.m / 1000)} km, w dół ${q.wDol} m, w górę ${q.wGore} m.</p><div class="rz mob"><button class="gl">Jedź rowerem</button><button>Sprawdź singiel</button></div>`; $("karta").querySelector("h2").textContent = t.nazwa; const [a, s2] = $("karta").querySelectorAll(".mob button"); a.onclick = () => $("b-jedz").click(); s2.onclick = () => $("b-spr").click();
}
$("lista").onclick = ev => { const b = ev.target.closest("button"); if (b) { przel = null; const sp = szk.stan?.typ === "ocena"; if (szk.stan) szk.zamknij(); wybierz(+b.dataset.i); if (sp) szk.sprawdz(+b.dataset.i); } };
$("b-spr").onclick = () => { przel = null; const i = wyb; wybierz(i); szk.sprawdz(i); }; $("b-now").onclick = () => { przel = null; szk.nowy(); pin.visible = false; if (cam.position.distanceTo(st.target) > 2500) { const c = trasy.length ? naO(trasy[wyb].O, trasy[wyb].dl / 2) : st.target; lec(c.x, c.z, 700); } kom("Klikaj po terenie, a powstanie linia. Mapę przesuwasz jak zwykle.", 7000); }; $("b-pop").onclick = () => { przel = null; pin.visible = false; if (inne.length && !W.inne.cel) ustawWarstwy({ inne: true }); szk.popraw(); };
// Pokazuje odcinek O tak, żeby zmieścił się w części mapy, której nie zasłaniają panele, z początkiem po lewej i końcem po prawej, jak na profilu.
function lecOdcinek(O) {
  const tel = innerWidth <= 760, a = O[0], b = O.at(-1), l0 = Math.hypot(b.x - a.x, b.z - a.z) || 1, e = cam.matrixWorld.elements, le = Math.hypot(e[0], e[2]) || 1, px = tel ? e[0] / le : (b.x - a.x) / l0, pz = tel ? e[2] / le : (b.z - a.z) / l0;
  let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9; for (const q of O) { const u = q.x * px + q.z * pz, w = q.z * px - q.x * pz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); }
  // wolne pole w pikselach i to, gdzie wypada środek kadru (kadr() przesuwa go na komputerze o 150 w prawo)
  const [x0, x1, y0, y1] = tel ? [0, innerWidth, 60, innerHeight * 0.5] : MOB.matches ? [0, innerWidth - 510, 60, innerHeight - 100] : [305, innerWidth - 510, 60, innerHeight - 110], sx = innerWidth / 2 + (!tel && !MOB.matches ? 150 : 0), sy = innerHeight * (tel ? 0.4 : 0.5), t = 2 * Math.tan(cam.fov * Math.PI / 360) / innerHeight;
  const od = Math.max(260, (u1 - u0) / (0.86 * Math.max(200, x1 - x0) * t), (w1 - w0) * 0.7 / (0.7 * (y1 - y0) * t)), m = od * t, dx = (sx - (x0 + x1) / 2) * m, dy = (sy - (y0 + y1) / 2) * m * 1.4, u = (u0 + u1) / 2 + dx, w = (w0 + w1) / 2 + dy;
  lec(u * px - w * pz, u * pz + w * px, od, Math.atan2(px, -pz));
}
function lec(x, z, od, kat = null, pion = 0.75, ms = 1100) {
  const y = wys(x, z) * ex, d = vv.copy(cam.position).sub(st.target), a = kat ?? Math.atan2(d.z, d.x), c = new T.Vector3(x, y, z), p = new T.Vector3(x + Math.cos(a) * od * Math.cos(pion), y + od * Math.sin(pion), z + Math.sin(a) * od * Math.cos(pion));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) { cam.position.copy(p); st.target.copy(c); return; } lotK = { t0: performance.now(), p0: cam.position.clone(), p1: p, c0: st.target.clone(), c1: c, ms };
}
// środek obrotu zostaje w obrysie
st.addEventListener("change", () => { if (obr && tryb === "mapa" && !wObrysie(st.target.x, st.target.z)) { const f = 0.985; const dx = st.target.x * (f - 1), dz = st.target.z * (f - 1); st.target.x += dx; st.target.z += dz; cam.position.x += dx; cam.position.z += dz; } });
st.addEventListener("start", () => { lotK = null; if (przel) { przel = null; $("b-lec").textContent = "Przeleć"; znacznik(null); } });
$("b-lec").onclick = () => { if (przel) { przel = null; $("b-lec").textContent = "Przeleć"; znacznik(null); return; } lotK = null; $("karta").hidden = true; przel = { i: wyb, s: 0, p: null }; $("b-lec").textContent = "Zatrzymaj lot"; if (MOB.matches) men.zamknij(); };
function trafienie(ev) {
  const b = r.domElement.getBoundingClientRect(), ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2((ev.clientX - b.left) / b.width * 2 - 1, 1 - (ev.clientY - b.top) / b.height * 2), cam); return promien(ray.ray.origin, ray.ray.direction);
}
function promien(o, d) {                                           // marsz po promieniu: szybciej niż badanie miliona trójkątów
  let a = 0;
  for (let t = 0; t < 30000;) { const x = o.x + d.x * t, z = o.z + d.z * t, w = Math.abs(x) < P.bokX / 2 && Math.abs(z) < P.bokZ / 2 && wObrysie(x, z), h = o.y + d.y * t - (w ? wys(x, z) * ex : -1e3); if (w && h < 0) { let c = a, e = t; for (let k = 0; k < 24; k++) { const m = (c + e) / 2, mx = o.x + d.x * m, mz = o.z + d.z * m; if (o.y + d.y * m < wys(mx, mz) * ex) e = m; else c = m; } return { x: o.x + d.x * e, z: o.z + d.z * e }; } a = t; t += w ? Math.max(0.5, Math.min(40, h * 0.4)) : 30; } return null;
}
const widok = sterowanie({ st, cam, dom: r.domElement, start: () => st.dispatchEvent({ type: "start" }), teren: (o, d) => { const q = promien(o, d); return q && { x: q.x, y: wys(q.x, q.z) * ex, z: q.z }; } });
let dol = null; r.domElement.addEventListener("pointerdown", ev => dol = [ev.clientX, ev.clientY]); r.domElement.addEventListener("pointerup", ev => { if (!dol || Math.hypot(ev.clientX - dol[0], ev.clientY - dol[1]) > 5 || tryb !== "mapa" || widok.wiele) return; if (men.bylo && (men.bylo !== "karta" || (szk.stan && !szk.rysuje))) return; const q = trafienie(ev); if (!q) return; if (szk.rysuje) szk.dodaj(q.x, q.z); else { if (szk.stan) szk.zamknij(); karta(q.x, q.z); } });
const pin = new T.Group(); { const m = new T.MeshBasicMaterial({ color: 0xd6126b, depthTest: false }), a = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 1, 8).translate(0, 0.5, 0), m), b = new T.Mesh(new T.SphereGeometry(0.09, 16, 12).translate(0, 1, 0), m); a.renderOrder = b.renderOrder = 30; pin.add(a, b); pin.visible = false; s.add(pin); }
const najblizej = (x, z) => { let n = { d: 1e9 }; trasy.forEach((t, i) => t.O.forEach(q => { const d = Math.hypot(q.x - x, q.z - z); if (d < n.d) n = { d, i, s: q.s }; })); return n; };
async function karta(x, z) {
  pin.visible = true; pin.userData = { x, z }; const n = najblizej(x, z), E = SE + x, N = SN - z, w = await D.wLesie(E, N), R = 8, gx = (wys(x + R, z) - wys(x - R, z)) / (2 * R), gz = (wys(x, z + R) - wys(x, z - R)) / (2 * R), sp = Math.hypot(gx, gz), str = ["wschód", "południowy wschód", "południe", "południowy zachód", "zachód", "północny zachód", "północ", "północny wschód"][(Math.round(Math.atan2(-gz, -gx) / (Math.PI / 4)) + 8) % 8];
  const q0 = drzewostan(E, N), dd = q0 && q0[1] ? `Drzewostan ${q0[0]}: ${GN[q0[1]] ?? "inne"}, ${q0[2]} lat (BDL).` : ""; const k = $("karta"); k.hidden = false; k.innerHTML = `<button class="zam">Zamknij</button><h2></h2><p>${Math.round(wys(x, z))} m n.p.m. ${sp < 0.015 ? "Prawie płasko." : `Teren opada ${Math.round(sp * 100)}% na ${str}.`}${w ? "" : " Tu teren jest co 1 m, z gotowego modelu."}</p>${dd ? `<p>${dd}</p>` : ""}<div class="rz"></div>`; k.querySelector("h2").textContent = n.d < 60 ? `${trasy[n.i].nazwa}, ${Math.round(n.s / 10) * 10} m od początku` : "Wybrane miejsce"; const rz = k.lastChild;
  if (n.d < 60) { const b = document.createElement("button"); b.className = "gl"; b.textContent = "Jedź rowerem stąd"; b.onclick = () => { wyb = n.i; ustawJazde(n.i, n.s); }; rz.append(b); }
  { const u = W.ulice.cel && nap?.najblizsza(x, z); if (u) { const p = document.createElement("p"); p.textContent = `Najbliższa droga z nazwą: ${u.t}, ${u.d < 15 ? "tuż obok" : `ok. ${Math.round(u.d / 10) * 10} m`}.`; k.insertBefore(p, rz); } }
  const a = document.createElement("a"); a.className = "przy"; a.textContent = "Zaprojektuj tu linię"; a.href = `./#tu=${E.toFixed(1)},${N.toFixed(1)}`; rz.append(a);
}

/* ================= JAZDA ================= */
const kl2 = {}; let J = null, Jg = null, ludz = null, szysz = null, auto = true, kam = 0; const KAM = ["zza pleców", "z siodła", "z boku", "z góry"];
$("b-jedz").onclick = () => { const q = szk?.stan; q?.inna ? ustawJazde(0, 0, { O: q.O, nazwa: q.nazwa, istnieje: true }) : ustawJazde(wyb, 0); };
let przedJ = null;
// w lesie światło jest inne niż na makiecie: mniej nieba, mocniejsze słońce w prześwitach i zielonkawa mgła
function swiatloJazdy(tak) { r.toneMapping = tak ? T.ACESFilmicToneMapping : T.NoToneMapping; r.toneMappingExposure = 1.05; hem.intensity = tak ? 2.1 : 2.0; sl.intensity = tak ? 3.6 : 2.4; s.fog.color.set(tak ? 0xc3d0c0 : NB); s.background = tak ? s.fog.color : NB; kop.visible = !tak; tlo.visible = tak; if (!tak) { uPl.ile.value = 0; pole.wylacz(); } }
async function ustawJazde(i, od, wl = null) {
  men.zamknij(); przel = null; lotK = null; $("lad").hidden = false; $("lad").firstElementChild.textContent = "Stawiam las…"; if (tryb !== "jazda") { przedJ = Object.fromEntries(UBIOR.map(k => [k, W[k].cel])); for (const k of ["korony", "pnie", "krzaki"]) W[k].cel = 1; panelWarstw(); } tryb = "jazda"; dorzuc(0, 0, 0); document.body.classList.add("jedzie"); pin.visible = false;
  // jedziemy do końca singla od Bike Parku: wszystkie kolejne odcinki w jednej osi
  if (wl) { if (!J?.wl) Jg = J; J = { wl: true, para: wl.para, istnieje: wl.istnieje, O: wl.O, dl: wl.O.at(-1).s, gr: [0], T: [{ nazwa: wl.nazwa, dl: wl.O.at(-1).s }] }; if (szysz) { s.remove(szysz); szysz = null; } } else if (J?.wl) { J = Jg; if (szysz) { s.remove(szysz); szysz = null; } }
  if (!J) { const pk = [], gr = []; trasy.forEach((t, k) => { gr.push(pk.length); t.wJezdzie = true; pk.push(...t.surowe); }); const O = gladka(pk, 1.6); J = { O, dl: O.at(-1).s, gr: trasy.map(t => { let n = [1e9, 0]; for (const q of O) { const d = Math.hypot(q.x - t.O[0].x, q.z - t.O[0].z); if (d < n[0]) n = [d, q.s]; } return n[1]; }) }; }
  const t = (J.T ?? trasy)[i], a = J.gr[i], b = J.gr[i + 1] ?? J.dl; Object.assign(J, { s: ogr(a + (b - a) * od / t.dl, 1, J.dl - 5), u: 0, v: wl?.v ?? 3, air: false, vy: 0, tAir: 0, t: 0, lean: 0, gw: 1, po: 0, ud: 0, top: 0, skok: 0, skoki: 0, szy: 0, ost: "", ostT: -9, droga: 0 });
  // na długiej trasie rzeźba co 1 m dochodzi w tle, więc spadki liczymy drugi raz, gdy już jest cała
  { const j = J, licz = () => { j.pr = przejazd(j.O, hMapy); j.zap = zapowiedzi(j.pr); if (j.para) j.para.pr = przejazd(j.para.O, hMapy); }; licz(); wczytajRz([...j.O, ...(j.para?.O ?? [])]).then(() => { licz(); if (J === j && tryb === "jazda") sciezki(); }); } osieJazdy(J.wl ? [J.O, ...(J.para ? [J.para.O] : [])] : []); $("j-zam").hidden = !J.para; if (J.para) $("j-zam").textContent = J.para.stara ? "Przesiądź się na obecną" : "Przesiądź się na nową"; linNap();
  J.osie = [J.O, ...(J.para ? [J.para.O] : []), ...(J.wl ? trasy.map(t => t.O) : []), ...(W.inne.cel ? inne.filter(t => t.O !== J.O).map(t => t.O) : [])]; swiatloJazdy(true); for (const b of blisko.values()) b.m.material = mGrunt;
  exUstaw(1); const q = naO(J.O, J.s); pole.licz(q.x, q.z, J.osie); ostSr = null; await dograj(q.x, q.z); J.y = grunt(J.s, 0); if (!ludz) { ludz = new Ludzik(0xe0a100, 1); new Set(ludz.g.getObjectsByProperty("isMesh", true).map(m => m.material)).forEach(m => podKoronami(m, 0.8)); } s.add(ludz.g); szyszki(); sciezki(); profil();
  kadr(); cam.near = 0.1; s.fog.near = slaby ? 45 : 60; s.fog.far = slaby ? 120 : 165; st.enabled = false; kg = null; r.setPixelRatio(Math.min(devicePixelRatio, 2)); ["hud2", "jazda", "ster"].forEach(k => $(k).hidden = false); $("lad").hidden = true; autoNap();
  if (wl?.v) kom(`Jedziesz: ${wl.nazwa}.`, 4000); else kom(slaby ? "Rower jedzie sam. Dotknij przycisku, a przejmiesz kierownicę." : "Rower jedzie sam. Strzałki: pedałuj, hamuj, skręcaj. Spacja: hop. C: kamera.", 8000);
}
async function wczytajRz(p, zap = 40) { const K = new Set(); for (const q of p) for (const a of [-zap, 0, zap]) for (const b of [-zap, 0, zap]) K.add(`${Math.floor((SE + q.x + a) / 512)}_${Math.floor((SN - q.z + b) / 512)}`); await Promise.all([...K].map(k => D.wczytajRzezbe(k).catch(() => null))); }
// ta sama wysokość, z której liczy się tabela przy przebiegach
const hMapy = (x, z) => { const v = D.wysokoscRzezby(SE + x, SN - z); return v === v ? v : P.h(SE + x, SN - z); };
// linia na ziemi: dwa paski w kolorach spadku, a obok obecna (albo nowa) trasa jasnym paskiem. Na istniejących trasach domyślnie zgaszona.
const lin = { nowa: true, jest: false }, ktoraLin = () => J?.wl && !J.istnieje ? "nowa" : "jest", mLin = [...KLASY.map(q => q[2]), "#f2f5f4"].map(c => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
const linNap = () => $("j-lin").textContent = `Linia na ziemi: ${lin[ktoraLin()] ? "tak" : "nie"}`; const przelLin = () => { const k = ktoraLin(); lin[k] = !lin[k]; linNap(); sciezki(); }; $("j-lin").onclick = przelLin;
function liniaNaZiemi() {
  if (!lin[ktoraLin()]) return; const pas = (O, mat, sz, boki) => { let cz = [], ost = -1; const oddaj = () => { if (ost >= 0 && cz.length > 1) for (const u of boki) grT.add(wstega(cz.map(q => ({ x: q.x - Math.sin(q.a) * u, z: q.z + Math.cos(q.a) * u, a: q.a })), sz, 0.03, wys, mLin[ost])); };
    for (const q of O) { const m = J.wl || blisko.has(D.klucz(SE + q.x, SN - q.z)) ? mat(q) : -1; if (m !== ost) { if (ost >= 0) cz.push(q); oddaj(); cz = []; ost = m; } cz.push(q); } oddaj(); };
  pas(J.O, q => klasa(spadekOk(J.pr, q.s)), 0.13, [-0.6, 0.6]); if (J.para) pas(J.para.O, () => KLASY.length, 0.2, [0]);
}
$("j-zam").onclick = () => { const p = J?.para; if (!p || !$("lad").hidden) return; const w = punkt(J.s, 0), q = p.O.reduce((a, b) => Math.hypot(b.x - w.x, b.z - w.z) < Math.hypot(a.x - w.x, a.z - w.z) ? b : a); ustawJazde(0, q.s, { O: p.O, nazwa: p.nazwa, v: J.v, para: { O: J.O, nazwa: J.T[0].nazwa, stara: !p.stara } }); };
const autoNap = () => $("j-auto").textContent = auto ? "Jedzie sam: tak" : "Jedzie sam: nie"; $("j-auto").onclick = () => { auto = !auto; autoNap(); };
const nastKam = () => { kam = (kam + 1) % 4; kg = null; $("j-kam").textContent = `Kamera: ${KAM[kam]}`; }; $("j-kam").onclick = nastKam;
$("j-kon").onclick = () => { if (!$("lad").hidden) return; tryb = "mapa"; swiatloJazdy(false); for (const [k, b] of [...blisko]) if (b.mat) b.m.material = b.mat; else if (!b.map) usunKafel(k); kadr(); if (przedJ) ustawWarstwy(przedJ); rzSr = null; document.body.classList.remove("jedzie"); ["hud2", "jazda", "ster"].forEach(k => $(k).hidden = true); st.enabled = true; ludz.g.visible = false; if (szysz) szysz.visible = false; s.fog.near = 9000; s.fog.far = 34000; cam.up.set(0, 1, 0); cam.fov = 45; cam.updateProjectionMatrix(); const q = naO(J.O, J.s); exUstaw(+$("w-ex").value); cam.position.set(q.x - 120, J.y * ex + 120, q.z + 120); st.target.set(q.x, J.y * ex, q.z); lec(q.x, q.z, J.wl ? 200 : 420); profil(); znacznik(null); sciezki(); if (szk.stan) szk.wroc(); };
addEventListener("keydown", ev => { if (tryb !== "jazda" || /INPUT|SELECT/.test(ev.target.tagName)) return; const k = { w: "ArrowUp", s: "ArrowDown", a: "ArrowLeft", d: "ArrowRight" }[ev.key.toLowerCase()] ?? ev.key; if (k.toLowerCase() === "c") return nastKam(); if (k.toLowerCase() === "l") return przelLin(); if (k === "Escape") return $("j-kon").click(); if (/^Arrow| $/.test(k)) { ev.preventDefault(); if (document.activeElement?.tagName === "BUTTON") document.activeElement.blur(); wcis(k); } });
addEventListener("keyup", ev => { const k = { w: "ArrowUp", s: "ArrowDown", a: "ArrowLeft", d: "ArrowRight" }[ev.key.toLowerCase()] ?? ev.key; kl2[k] = false; });
const wcis = k => { if (auto && k !== " ") { auto = false; autoNap(); } if (k === " " && !kl2[k]) hop(); kl2[k] = true; };
for (const b of $("ster").querySelectorAll("button")) { b.addEventListener("pointerdown", ev => { ev.preventDefault(); wcis(b.dataset.k); }); for (const e of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(e, () => kl2[b.dataset.k] = false); }
const hop = () => { if (J && !J.air) { J.air = true; J.tAir = 0; J.vy = J.v * Math.sin(J.th || 0) + 2.4; J.s0 = J.s; J.max = 0; } };
const punkt = (s2, u) => { const q = naO(J.O, s2); return { x: q.x - Math.sin(q.a) * u, z: q.z + Math.cos(q.a) * u, a: q.a, k: q.k }; };
// koło nie wpada w pojedyncze oczko siatki: wysokość uśredniona na 0,8 m
function grunt(s2, u) { let h = 0; for (const [d, w] of [[-0.4, 0.25], [0, 0.5], [0.4, 0.25]]) { const p = punkt(s2 + d, u); h += w * wys(p.x, p.z); } return h; }
function szyszki() {
  if (!szysz) { const n = Math.floor(J.dl / 45); szysz = new T.InstancedMesh(new T.OctahedronGeometry(0.16, 1).scale(1, 1.5, 1), new T.MeshLambertMaterial({ color: 0xe0a100, emissive: 0x5a3c00, flatShading: true }), n); szysz.frustumCulled = false; s.add(szysz); J.szp = Array.from({ length: n }, (_, i) => ({ s: 30 + i * 45, u: Math.sin(i * 2.4) * 0.8 })); }
  szysz.visible = true; J.szp.forEach(q => q.mam = false); J.sz0 = J.szp.filter(q => q.s > J.s).length;
}
const teSame = (O, W) => [0, -1].every(i => Math.hypot(O.at(i).x - W.at(i).x, O.at(i).z - W.at(i).z) < 60);   // czasy porównujemy tylko między tymi samymi końcami
const czasT = t => `${Math.floor(Math.round(t) / 60)}:${String(Math.round(t) % 60).padStart(2, "0")}`;
// co zaraz będzie: najpierw stromizna do 45 m przed rowerem, potem podjazd, a na spokojnym kawałku tyle, ile jeszcze zostało w dół
function coDalej() {
  const s0 = J.s, t = J.zap.find(q => q.typ !== "podjazd" && q.b > s0 && q.a < s0 + 45), g = J.zap.find(q => q.typ === "podjazd" && q.b > s0 && q.a < s0 + 45), d = m => Math.max(5, Math.round(m / 5) * 5);
  if (t && !(g && g.a < t.a && g.b > s0)) return t.a > s0 ? `Za ${d(t.a - s0)} m ${t.typ}, ${Math.round(t.maks * 100)}%` : `${t.typ[0].toUpperCase()}${t.typ.slice(1)}, jeszcze ${Math.max(1, Math.round(t.b - s0))} m`;
  if (g) return g.a > s0 ? `Za ${d(g.a - s0)} m podjazd, ${n1(g.dh)} m w górę` : `Podjazd, jeszcze ${Math.max(1, Math.round(g.b - s0))} m`;
  const P = J.pr.P; let w = 0; for (let i = Math.max(1, Math.ceil(s0 / J.pr.dl * (P.length - 1))); i < P.length; i++) w += Math.max(0, P[i - 1].y - P[i].y); return w >= 1 ? `Zostało ${Math.round(w)} m w dół` : "Końcówka";
}
function licznik() {
  const g = spadekNa(J.pr, J.s), p = Math.round(Math.abs(g) * 100), k = Math.tan(Math.min(0.6, Math.atan(Math.abs(g)))) * 40, y1 = g < 0 ? 28 - k : 28, y2 = g < 0 ? 28 : 28 - k;
  return `<div class="lic"><div><b>${Math.round(J.v * 3.6)}</b> km/h</div><div><svg viewBox="0 0 44 30" aria-hidden="true"><path d="M2 ${y1.toFixed(1)}L42 ${y2.toFixed(1)}V29H2Z" fill="${KLASY[klasa(g)][2]}"/><path d="M2 ${y1.toFixed(1)}L42 ${y2.toFixed(1)}" stroke="#fff" stroke-width="2.5" fill="none"/></svg><b>${p}</b>% ${p < 2 ? "płasko" : g < 0 ? "w dół" : "w górę"}</div></div>`;
}
function krokJazdy(dt) {
  if (J.s >= J.dl - 2) { J.v = Math.max(0, J.v - 5 * dt); if (!J.koniec) { J.koniec = true; kom(`${J.wl ? "Koniec przebiegu." : "Meta w Policach!"} Najszybciej ${Math.round(J.top * 3.6)} km/h, szyszek ${J.szy}.${J.para && teSame(J.O, J.para.O) ? ` Z obliczeń: ${J.para.stara ? "nowa" : "obecna"} ${czasT(J.pr.czas)}, ${J.para.stara ? "obecna" : "nowa"} ${czasT(J.para.pr.czas)}.` : ""}`, 12000); } if (J.v < 0.1) return; } else J.koniec = false;
  const g = grunt(J.s, J.u), th = J.th = Math.atan2(grunt(J.s + 0.6, J.u) - grunt(J.s - 0.6, J.u), 1.2); let kr = 0; for (let d = 0; d <= 14; d += 2) kr = Math.max(kr, Math.abs(naO(J.O, J.s + d).k)); const lim = Math.min(12, Math.sqrt(0.62 * G / Math.max(kr, 0.004)));
  let ped = 0, ham = 0, sk = 0; if (auto) { ped = J.v < Math.min(6.2, lim * 0.85) ? 1 : 0; ham = J.v > lim ? 0.8 : 0; const c = J.szp.find(q => !q.mam && q.s > J.s && q.s < J.s + 14); sk = ogr(((c ? c.u : 0) - J.u) * 1.5, -1, 1); } else { ped = kl2.ArrowUp ? 1 : 0; ham = kl2.ArrowDown ? 1 : 0; sk = (kl2.ArrowRight ? 1 : 0) - (kl2.ArrowLeft ? 1 : 0); if (J.v > lim * 1.25) ham = Math.max(ham, 0.5); }
  J.ped = ped; J.sk = (J.sk ?? 0) + (sk - (J.sk ?? 0)) * Math.min(1, dt * 6); J.u = ogr(J.u + J.sk * Math.min(2.2, J.v * 0.5) * dt, -1.6, 1.6);
  const ds = J.v * (J.air ? 1 : Math.cos(th)) * dt;
  if (J.air) { J.tAir += dt; J.y += J.vy * dt; J.vy -= G * dt; J.s += ds; const h = grunt(J.s, J.u); J.max = Math.max(J.max ?? 0, J.y - h); if (J.y <= h) { const vp = J.vy * Math.cos(th) - J.v * Math.sin(th), efh = vp * vp / (2 * G); if (J.tAir > 0.22) { const l = J.s - (J.s0 ?? J.s); J.skoki++; J.skok = Math.max(J.skok, l); J.ost = `Lot ${n1(l)} m, lądowanie jak z ${n1(efh)} m`; J.ostT = J.t; J.ud = Math.min(1, Math.sqrt(2 * G * efh) / 5); } J.v = Math.max(1, J.v - Math.min(0.25 * Math.abs(vp), J.v * 0.3)); J.air = false; J.y = h; } }
  else {
    const P1 = 270 / 95 / Math.max(J.v, 1.6); J.v += (-G * Math.sin(th) - 0.022 * G - 0.0029 * J.v * J.v + ped * Math.min(2.3, P1) - ham * 4.2) * dt; J.v = Math.max(auto || ped ? 1.2 : 0, J.v); J.s += ds; const h = grunt(J.s, J.u), vy = J.v * Math.sin(th), yb = g + vy * dt - G * dt * dt / 2;
    if (J.v > 3.5 && yb > h + 0.004 && grunt(J.s + J.v * 0.12, J.u) < g + vy * 0.12 - G * 0.0072 - 0.035) { J.air = true; J.tAir = 0; J.vy = vy; J.s0 = J.s; J.max = 0; J.y = yb; } else J.y = h;
  }
  J.t += dt; J.droga += ds; J.top = Math.max(J.top, J.v); for (const q of J.szp) if (!q.mam && Math.abs(q.s - J.s) < 0.8 && Math.abs(q.u - J.u) < 0.6) { q.mam = true; J.szy++; }
}
let kg = null;
function jazda(dt) {
  for (let n = Math.ceil(dt / 0.008), i = 0; i < n; i++) krokJazdy(dt / n);
  const p = punkt(J.s, J.u), c = naO(J.O, J.s), f = t => 1 - Math.exp(-dt / t), nach = Math.atan(J.v * J.v * c.k / G) + (J.sk ?? 0) * 0.12; dograj(p.x, p.z); pole.licz(p.x + Math.cos(p.a) * 40, p.z + Math.sin(p.a) * 40, J.osie); uPl.czas.value = J.t; { const las = POR ? +!!drzewostan(SE + p.x, SN - p.z) : 1; uPl.ile.value += ((las ? 1 : 0.25) - uPl.ile.value) * f(1.2); }
  J.lean += (nach - J.lean) * f(0.18); const kr = (Math.atan2(grunt(J.s + 0.6, J.u) - grunt(J.s, J.u), 0.6) - Math.atan2(grunt(J.s, J.u) - grunt(J.s - 0.6, J.u), 0.6)) / 0.6, gz = J.air ? 0 : ogr(Math.hypot(1 + kr * J.v * J.v / G, J.v * J.v * c.k / G), 0, 3.5); J.gw += (gz - J.gw) * f(0.08); J.po += ((J.air && J.tAir > 0.06 ? 1 : 0) - J.po) * f(0.08); J.ud *= Math.exp(-dt / 0.28); J.pe = (J.pe ?? 0) + ((J.ped && !J.air ? 1 : 0) - (J.pe ?? 0)) * f(0.22); { const c2 = naO(J.O, J.s + 5), d = Math.atan2(Math.sin(c2.a - c.a), Math.cos(c2.a - c.a)); J.skr = (J.skr ?? 0) + (ogr(d * 1.3 + (J.sk ?? 0) * 0.35, -1, 1) - (J.skr ?? 0)) * f(0.25); }
  // krótki wycinek „nagrania” wokół roweru, żeby użyć tego samego ludzika co w projektancie
  const N = []; for (let k = -4; k <= 4; k++) { const d = k * 0.3, q = punkt(J.s + d, J.u), h = grunt(J.s + d, J.u); N.push({ t: k + 4, s: J.s + d, x: q.x, z: q.z, a: q.a, y: J.air ? Math.max(h, J.y + d * Math.tan(ogr(Math.atan2(J.vy, Math.max(2, J.v)), -0.5, 0.5))) : h, v: J.v, gw: J.gw, leanw: Math.abs(J.lean), wewn: Math.sign(J.lean) || 1, wpow: J.po, uderz: J.ud, u: 0, h: 0, ziemia: h, g: J.gw, R: 0, lot: J.air }); }
  ludz.poza({ P: N, czas: 8, dlug: J.s + 1.2 }, 4, { kat: J.kat = (J.kat ?? 0) - J.pe * dt * ogr(J.v * 1.35, 3, 9.4), ped: J.pe, skret: J.skr, czas: J.t }); ludz.glowa.visible = kam !== 1; const w = ludz.g.position, a = p.a;
  let po, ce, fo = 62; if (kam === 1) { po = ludz.oczy.clone(); ce = po.clone().add(vv.set(Math.cos(a) * 8, ogr(ludz.X.y, -0.45, 0.35) * 5 - 1.1, Math.sin(a) * 8)); fo = 78; } else if (kam === 0) { const b = punkt(J.s - 4.6, J.u * 0.6), d = punkt(J.s + 4, J.u * 0.6); po = new T.Vector3(b.x, Math.max(w.y + 1.9, wys(b.x, b.z) + 1.1), b.z); ce = new T.Vector3(d.x, w.y + 0.75, d.z); } else if (kam === 2) { po = new T.Vector3(w.x + Math.sin(a) * 6 + Math.cos(a) * 1.5, w.y + 1.2, w.z - Math.cos(a) * 6 + Math.sin(a) * 1.5); po.y = Math.max(po.y, wys(po.x, po.z) + 0.6); ce = w.clone().add(vv.set(0, 0.8, 0)); fo = 50; } else { po = new T.Vector3(w.x - Math.cos(a) * 9, w.y + 13, w.z - Math.sin(a) * 9); ce = w.clone().add(vv.set(Math.cos(a) * 4, 0, Math.sin(a) * 4)); }
  if (kam === 1 || !kg) kg = { p: po, c: ce }; else { kg.p.lerp(po, f(0.12)); kg.c.lerp(ce, f(0.09)); } cam.position.copy(kg.p); cam.up.set(0, 1, 0); if (kam === 1) cam.up.lerp(ludz.U, 0.4).normalize(); if (cam.fov !== fo) { cam.fov = fo; cam.updateProjectionMatrix(); } cam.lookAt(kg.c);
  sl.target.position.copy(w); sl.position.set(w.x - 50, w.y + 85, w.z - 38); sl.target.updateMatrixWorld();
  J.szp.forEach((q, i) => { const bl = Math.abs(q.s - J.s) < 160 && !q.mam; if (bl) { const e = punkt(q.s, q.u); mt.compose(vv.set(e.x, wys(e.x, e.z) + 0.55 + 0.08 * Math.sin(J.t * 3 + i), e.z), qq.setFromAxisAngle(OY, J.t * 2 + i), new T.Vector3(1, 1, 1)); } else mt.makeScale(0, 0, 0); szysz.setMatrixAt(i, mt); }); szysz.instanceMatrix.needsUpdate = true;
  const TT = J.T ?? trasy; let i = TT.length - 1; while (i > 0 && J.s < J.gr[i]) i--; const m = J.s - J.gr[i], dl = (J.gr[i + 1] ?? J.dl) - J.gr[i];
  $("hud2").innerHTML = `${licznik()}<p>${TT[i].nazwa.replace(/[&<>]/g, "")}, ${Math.round(m)} z ${Math.round(dl)} m &nbsp; szyszki ${J.szy}</p><p>${J.air && J.tAir > 0.15 ? `W powietrzu, ${n1(J.y - grunt(J.s, J.u))} m nad ziemią` : J.t - J.ostT < 3 ? J.ost : coDalej()}</p>`; znacznik(J.wl ? m : odPocz(i) + m / dl * P.profil[i].dl);
}

/* ---------- pętla i przełączniki ---------- */
function exUstaw(v) { if (v === ex) return; const y = st.target.y / ex; ex = v; teren.scale.y = ex; const d = y * ex - st.target.y; st.target.y += d; cam.position.y += d; uEx.value = ex; }
$("w-os").oninput = ev => { uOs.value = ev.target.value / 100; $("w-oso").textContent = `${ev.target.value}%`; }; $("w-oso").textContent = "60%";
$("w-ex").oninput = ev => $("w-exo").textContent = `${n1(+ev.target.value)}×`; $("w-ex").onchange = ev => exUstaw(+ev.target.value);
let tp = performance.now();
function klatka() {
  requestAnimationFrame(klatka); const t = performance.now(), sur = (t - tp) / 1000, dt = Math.min(0.1, sur); tp = t; if (sur < 0.4 && !document.hidden) { wolne += (sur - wolne) * 0.05; if (wolne > (tryb === "jazda" ? 0.036 : 0.048) && (moc > 0.15 || tryb === "jazda")) { if (tryb === "jazda") { const p = r.getPixelRatio(); if (p > 1.2) { r.setPixelRatio(Math.max(1.2, p - 0.25)); r.setSize(innerWidth, innerHeight); } } else moc *= 0.85; wolne = 0.028; } else if (wolne < 0.036 && moc < 1) moc = Math.min(1, moc + sur * 0.02); }
  if (tryb === "jazda") { if (J?.O && $("lad").hidden) jazda(dt); }
  else {
    if (lotK) { const k = lotK, f = Math.min(1, (t - k.t0) / k.ms), e = f < 0.5 ? 4 * f ** 3 : 1 - (2 - 2 * f) ** 3 / 2; cam.position.lerpVectors(k.p0, k.p1, e); st.target.lerpVectors(k.c0, k.c1, e); if (f >= 1) lotK = null; }
    if (przel) { przel.s += 42 * dt; let T0 = trasy[przel.i]; if (przel.s > T0.dl) { if (przel.i < trasy.length - 1) { przel.i++; przel.s = 0; T0 = trasy[przel.i]; } else { $("b-lec").click(); } } if (przel) { const c = naO(T0.O, przel.s + 60), a = naO(T0.O, przel.s), yc = wys(c.x, c.z) * ex, k = new T.Vector3(a.x - Math.cos(a.a) * 90, yc + 75, a.z - Math.sin(a.a) * 90), e = 1 - Math.exp(-dt / 1.1); cam.position.lerp(k, e); st.target.lerp(vv.set(c.x, yc, c.z), e); znacznik(odPocz(przel.i) + przel.s / T0.dl * P.profil[przel.i].dl); } }
    widok.klatka(dt); st.update(); const m = wys(cam.position.x, cam.position.z) * ex + 2; if (cam.position.y < m) cam.position.y = m;
    const od = cam.position.distanceTo(st.target), bl = ogr(Math.min(od, (cam.position.y - wys(cam.position.x, cam.position.z) * ex) * 1.5) * 0.02, 0.1, 40); if (Math.abs(bl - cam.near) > 0.2 * cam.near) { cam.near = bl; cam.updateProjectionMatrix(); } const cl = lotK?.c1 ?? st.target, oc = lotK ? lotK.p1.distanceTo(lotK.c1) : od; if (!slaby || t - ruchT > 140 || t - dogT > 900) { dogT = t; dograj(cl.x, cl.z, slaby ? (oc < 200 ? PROM : oc < 420 ? 200 : oc < 1000 ? 280 : 0) : oc < 200 ? PROM : oc < 420 ? 260 : oc < 1400 ? ogr(oc * 0.75, 260, 800) : 0); dorzuc(cl.x, cl.z, oc > (slaby ? 2600 : 5200) ? 0 : ogr(oc * 0.85, 500, slaby ? 900 : 1900)); } lodRzezby(); foty(t); ostreLinie(t, od); const sz = od > 5000 ? 13 : od > 2000 ? 7 : od > 1000 ? 4.2 : od > 450 ? 2.8 : 1.1; if (sz !== szerT) { szerT = sz; sciezki(); }
    if (pin.visible) { const q = pin.userData; pin.position.set(q.x, wys(q.x, q.z) * ex, q.z); pin.scale.setScalar(cam.position.distanceTo(pin.position) * 0.05); }
    sl.target.position.copy(st.target); sl.position.copy(st.target).add(vv.copy(uSl.value).setY(Math.max(0.35, uSl.value.y)).multiplyScalar(110)); sl.target.updateMatrixWorld();
  }
  if (tryb === "jazda" && J?.O) { const q = punkt(J.s + RR * 0.5, 0); posiejRuno(q.x, q.z, W.krzaki.v.value > 0.5); } else posiejRuno(st.target.x, st.target.z, W.krzaki.v.value > 0.5 && ex === 1 && cam.position.distanceTo(st.target) < 90);
  uMapa.value = tryb === "jazda" ? 0 : 1; bud3?.klatka(t, st.target, tryb === "jazda" ? 0 : cam.position.distanceTo(st.target), W.budynki.cel > 0); szk.klatka(); goniWarstwy(dt); kop.position.copy(cam.position); tlo.position.copy(cam.position); if (!rysowac(t)) return; r.render(s, cam); ulozEtykiety(); if (tryb !== "jazda") widok.pokaz();
}
// telefon i tablet: w ruchu mapa ma niższą rozdzielczość, a gdy stoi, pełną i tylko kilkanaście klatek na sekundę
function rysowac(t) {
  if (cam.position.distanceTo(popP) > 1e-5 * cam.position.distanceTo(st.target) || 1 - Math.abs(cam.quaternion.dot(popQ)) > 1e-10) { ruchT = zyjeT = t; popP.copy(cam.position); popQ.copy(cam.quaternion); }
  if (!slaby || tryb === "jazda") return true; for (const k in W) if (W[k].v.value !== W[k].cel) zyjeT = t;
  const pelna = Math.min(devicePixelRatio, 2), rusza = t - ruchT < 180; if (rusza) { if (wolne > 0.026) ostrosc = Math.max(0.5, ostrosc - 0.01); else if (wolne < 0.018) ostrosc = Math.min(1, ostrosc + 0.004); }
  const chce = rusza ? pelna * Math.round(ostrosc * 8) / 8 : pelna; if (Math.abs(r.getPixelRatio() - chce) > 0.01) { r.setPixelRatio(chce); return true; } return t - zyjeT < 1500 || ++klN % 4 === 0;
}
async function start() {
  $("stow").textContent = STOWARZYSZENIE.nazwa; document.title = `Las 3D | ${STOWARZYSZENIE.nazwa}`; $("w-exo").textContent = "2,0×";
  [P, M] = await Promise.all([D.przeglad(), BUK ? { single: [], miejsca: {} } : wczytajMiejsca()]); SE = P.E0 + P.bokX / 2; SN = P.N1 - P.bokZ / 2; teren.scale.y = ex; let k = 0;
  trasy = M.single.map(q => { const surowe = q.wsp.map(lok), O = gladka(surowe, q.sladem ? 1.2 : 3); return { nazwa: q.nazwa, m: q.m, lacz: q.rodzaj === "lacznik", kol: q.rodzaj === "lacznik" ? LACZ : /^Julietta, część [23]/.test(q.nazwa) ? KOLORY[(k - 1) % 6] : KOLORY[k++ % 6], O, dl: O.at(-1).s, surowe }; });
 inne = (await (BUK ? Promise.resolve([]) : D.json("inne-trasy.json")).catch(() => [])).map(t => { const p = []; let a = 0, b = 0; for (let i = 0; i < t.l.length; i += 2) { a += t.l[i]; b += t.l[i + 1]; p.push([a / 10 - P.bokX / 2, b / 10 - P.bokZ / 2]); } const O = gladka(p, 1.2); return { nazwa: t.n, m: t.m, inna: 1, kol: INNE, O, dl: O.at(-1).s }; });
  przesieka(); szk = szkic({ pam: BUK ? "-bukowa" : "", cam, wys, wstega, przesieka, wObrysie, warstwa: k => W[k].cel, wybierz: i => wybierz(i), zaznL, pokazJazdy: (J, wlacz) => { narysujJazdy(J); if (wlacz) ustawWarstwy({ jazdy: true }); }, rog: () => [P.E0, P.N1], trafienie, lec: (x, z, od) => lec(x, z, od * naWaski()), lecOdcinek, kom, gladka, naO, profil, etykiety, SE: () => SE, SN: () => SN, ex: () => ex, szer: () => szerT, trasy: () => trasy, jedzie: () => tryb === "jazda", wolno: (x, z) => wObrysie(x, z) && !(DS && (v => v === 65535)(DS.R[Math.floor((SN - z - P.N1) / -DS.krok) * DS.nx + Math.floor((SE + x - P.E0) / DS.krok)])),
    naObecnej: () => tryb === "jazda" && !!J?.para && !J.para.stara, h: hMapy, prog: () => Math.max(2.5, cam.position.distanceTo(st.target) * 0.012), jedz: (O, nazwa, st) => ustawJazde(0, 0, { O, nazwa, para: st && { O: st.O, nazwa: st.nazwa, stara: true } }), woda: async () => { const w = await D.woda(); return (x, z) => w.m2(SE + x, SN - z); },
    wczytaj: wczytajRz,
    async drzewa(p, zap = 5) { POR ??= await D.drzewaCale(P); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of p) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); } const L = []; for (let i = Math.floor((SE + x0 - zap) / 64); i <= Math.floor((SE + x1 + zap) / 64); i++) for (let j = Math.floor((SN - z1 - zap) / 64); j <= Math.floor((SN - z0 + zap) / 64); j++) { const k = `${i}_${j}`, q = await D.wczytajKafel(k).catch(() => null); for (const d of q ? q.drz : drzewaZMapy(k)) L.push({ x: d.E - SE, z: SN - d.N, h: d.h }); } return L; },
    inne: () => inne }); teren.add(szk.gr); przesieka();
  if (!trasy.length) { $("rz-tras").hidden = $("b-spr").hidden = true; $("lewy").querySelector("h1").textContent = "Puszcza Bukowa"; $("lista").innerHTML = "<p>Na razie sam teren, bez naszych tras. Park Leśny Zdroje i okolice Jeziora Szmaragdowego są co 25 cm, reszta co 1 m.</p>"; } [...$("tereny").children][+BUK].setAttribute("aria-current", "page");
  await budujMape(); poz = new Poziomice($("poziomice"), wys); panelWarstw(); listaInnych(); if (trasy.length) lista(); rozmiar(); sciezki(); etykiety(); const I = await D.indeks(), ile = Object.keys(I.kafle).length;
  $("zrod").textContent = `Wysokości, zdjęcie i laser: GUGiK, Geoportal. Budynki i woda: BDOT10k. Drzewostany: Bank Danych o Lasach. Ścieżki, ulice i nazwy: © autorzy OpenStreetMap. ${Math.round(P.drzew / 1000)} tys. drzew z modelu koron. ${BUK ? "W Parku Leśnym Zdroje i przy Jeziorze Szmaragdowym teren" : "Teren"} co 25 cm (${ile} kafli, błąd względem punktów lasera ok. 2–3 cm)${BUK ? ", w reszcie co 1 m" : ""}. Stan z marca 2022. Pień może stać 1–2 m obok. ${BUK ? "Czego zbudowano później, tego tu nie widać. Zdjęcia: własne z marca 2021, poza granicą miasta z marca 2020, pozostałe lata wczytuje Geoportal." : `Single i inne trasy leżą na dnie śladu tam, gdzie widać go na skanie, a poza tym mają błąd do kilku metrów. Inne trasy są nieoficjalne, stowarzyszenie się nimi nie opiekuje. Kumak powstał jesienią 2026, po skanie, więc rzeźba pokazuje tam teren sprzed budowy. Zdjęcia: własne z marca 2021 (północny zachód z marca 2020), pozostałe lata wczytuje Geoportal.`}${M.miejsca.bikepark ? ` Bike Park: ${M.miejsca.bikepark.uwaga}` : ""}`;
  cam.position.set(-5200, 9800, 15500); st.target.set(-300, 0, 600); st.update(); $("lad").hidden = true; klatka();
  const m = location.hash.match(/^#(jedz|tu)=(\d+)(?:,(\d+))?/), l = location.hash.match(/^#szkic=([\w-]+)$/); if (l) try { await szk.zLinku(l[1]); const o = szk.stan.O; lec((o[0].x + o.at(-1).x) / 2, (o[0].z + o.at(-1).z) / 2, Math.max(200, szk.stan.oc.dl * 1.1)); return; } catch (e) { console.error(e); kom("Ten link jest uszkodzony."); } if (m?.[1] === "jedz" && trasy[+m[2]]) ustawJazde(+m[2], +(m[3] ?? 0)); else if (m?.[1] === "tu") { lec(+m[2] - SE, SN - m[3], 260); karta(+m[2] - SE, SN - m[3]); } else if (BUK) lec(208800 - SE, SN - 620600, 2600 * naWaski(), 2.0, 0.72, 3200); else { const c = naO(trasy[wyb].O, trasy[wyb].dl); lec(c.x * 0.4, c.z * 0.4, 7600, 2.0, 0.72, 3200); }
}
window.__las = { st, get bud3() { return bud3; }, r, s, cam, blisko, widok, wolne: () => wolne, get szk() { return szk; }, get nap() { return nap; }, get stan() { return { P, trasy, J, blisko, cam, st, s, r, ex, tryb }; }, krokJazdy, jazda, klucze: kl2 };
start().catch(e => { console.error(e); $("lad").hidden = false; $("lad").firstElementChild.textContent = `Las się nie wczytał. ${e.message}`; });
