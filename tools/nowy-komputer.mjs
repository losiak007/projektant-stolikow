#!/usr/bin/env node
// Po przeniesieniu katalogu na inny komputer: sprawdza, czy wszystko jest, i przywraca to, co leży poza nim.
//   node tools/nowy-komputer.mjs             sprawdza pliki i narzędzia, przywraca notatki Claude'a
//   node tools/nowy-komputer.mjs --pobierz   dodatkowo dociąga brakujące dane mapy ze stoliki.pages.dev
//   node tools/nowy-komputer.mjs --spis      (na starym) odświeża spis danych poza Gitem i kopię notatek Claude'a
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { createHash } from "node:crypto"; import { execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const KAT = fs.realpathSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..")), W = (...p) => path.join(KAT, ...p), op = new Set(process.argv.slice(2));
const POZA = ["tor/dane/las/pak", "tor/dane/las/bud", "tor/dane/bukowa"], SPIS = W("tools", "dane-poza-gitem.json"), KOPIA = W("prywatne", "pamiec-claude");
const PAMIEC = path.join(os.homedir(), ".claude", "projects", KAT.replace(/[^A-Za-z0-9]/g, "-"), "memory");
const skrot = b => createHash("sha256").update(b).digest("hex").slice(0, 12), md = k => fs.existsSync(k) ? fs.readdirSync(k).filter(f => f.endsWith(".md")) : [];
let zle = 0; const ok = t => console.log("  ok     " + t), brak = t => { zle++; console.log("  BRAK   " + t); };

if (op.has("--spis")) {
  const S = {}; const idz = r => { for (const d of fs.readdirSync(W("public", r), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) { const p = r + "/" + d.name; if (d.name.startsWith(".")) continue; d.isDirectory() ? idz(p) : S[p] = skrot(fs.readFileSync(W("public", p))); } };
  for (const r of POZA) { if (!fs.existsSync(W("public", r))) { console.error("nie ma public/" + r + ", spisu nie ruszam"); process.exit(1); } idz(r); }
  fs.writeFileSync(SPIS, JSON.stringify(S, null, 0).replaceAll('","', '",\n"') + "\n");
  let n = 0; for (const f of md(PAMIEC)) { fs.mkdirSync(KOPIA, { recursive: true }); fs.copyFileSync(path.join(PAMIEC, f), path.join(KOPIA, f)); n++; }
  console.log(`spis: ${Object.keys(S).length} plików, notatki: ${n}`); process.exit(0);
}

console.log("Narzędzia"); const wer = (c, a, opis) => { try { ok(c + " " + execFileSync(c, a, { shell: process.platform === "win32", stdio: ["ignore", "pipe", "ignore"] }).toString().split("\n")[0]); } catch { brak(c + ": " + opis); } };
+process.versions.node.split(".")[0] >= 20 ? ok("node " + process.version) : brak("node jest za stary, potrzebny 20 lub nowszy");
wer("git", ["--version"], "zainstaluj Git"); wer("gh", ["--version"], "zainstaluj GitHub CLI, potem gh auth login (potrzebne do wysyłania na GitHub)");

console.log("Dane mapy poza Gitem"); const S = JSON.parse(fs.readFileSync(SPIS)); const zla = [];
for (const [p, s] of Object.entries(S)) { const q = W("public", p); if (!fs.existsSync(q) || skrot(fs.readFileSync(q)) !== s) zla.push(p); }
if (zla.length && op.has("--pobierz")) {
  console.log(`  pobieram ${zla.length} plików`); let i = 0, n = 0; const zostaly = [];
  await Promise.all(Array.from({ length: 12 }, async () => { while (i < zla.length) { const p = zla[i++]; let dobrze = false;
    for (let t = 0; t < 3 && !dobrze; t++) try { const r = await fetch("https://stoliki.pages.dev/" + p, { headers: { "User-Agent": "las3d-map-tool/1.0" } }), b = Buffer.from(await r.arrayBuffer()); if (r.ok && skrot(b) === S[p]) { fs.mkdirSync(path.dirname(W("public", p)), { recursive: true }); fs.writeFileSync(W("public", p), b); dobrze = true; } } catch { /* jeszcze raz */ }
    if (!dobrze) zostaly.push(p); if (++n % 250 === 0) console.log(`  ${n} z ${zla.length}`); } }));
  zla.splice(0, zla.length, ...zostaly);
}
zla.length ? brak(`${zla.length} z ${Object.keys(S).length} plików (np. ${zla[0]}). Pomoże: node tools/nowy-komputer.mjs --pobierz`) : ok(`${Object.keys(S).length} plików, wszystkie zgodne`);

console.log("Prywatne"); fs.existsSync(W("prywatne")) ? ok("prywatne/ (ślady GPX, linie, notatki)") : brak("prywatne/: tego nie ma na GitHubie, skopiuj ze starego komputera");
const N = md(KOPIA); if (N.length) { fs.mkdirSync(PAMIEC, { recursive: true }); let n = 0; for (const f of N) { const c = path.join(PAMIEC, f); if (!fs.existsSync(c)) { fs.copyFileSync(path.join(KOPIA, f), c); n++; } } ok(`notatki Claude'a: ${n} przywróconych, ${N.length - n} już było`); } else brak("prywatne/pamiec-claude/");
const LS = path.join(os.homedir(), "Projects", "LesneSciezki"); fs.existsSync(LS) ? ok("dane stowarzyszenia w ~/Projects/LesneSciezki") : console.log("  uwaga  nie ma ~/Projects/LesneSciezki (tylko do odświeżania singli): git clone https://github.com/losiak007/lesne-sciezki.git ~/Projects/LesneSciezki");
console.log(zle ? `\nDo uzupełnienia: ${zle}` : "\nWszystko jest. Podgląd: npx http-server public -p 8653 -c-1, potem http://localhost:8653/tor/las.html"); process.exitCode = zle ? 1 : 0;
