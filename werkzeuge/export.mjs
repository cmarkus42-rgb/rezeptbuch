// Frischer Export für die Veröffentlichung: nur was hier aufgezählt ist, ohne Verlauf.
//   node werkzeuge/export.mjs <leerer zielordner>
// Durchsucht das Ergebnis nach Persönlichem: Benutzername, Heimatverzeichnis und Rechnername dieser Maschine
// und jede Zeile aus .export-sperrliste (nur lokal; „+“ davor erlaubt eine Wendung, die ein gesperrtes Wort enthält). Prüft auch, dass Verweise in den Texten ein Ziel haben.
// Legt nur Dateien an; veröffentlichen bleibt ein eigener Schritt von Hand.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const wurzel = path.resolve(import.meta.dirname, '..'), ziel = process.argv[2] && path.resolve(process.argv[2]);
if (!ziel) { console.error('Aufruf: node werkzeuge/export.mjs <leerer zielordner>'); process.exit(2); }
if (existsSync(ziel) && readdirSync(ziel).length) { console.error(`${ziel} ist nicht leer.`); process.exit(2); }

const MIT = /^(README\.md|README\.de\.md|LICENSE|NOTICE|SECURITY\.md|CONTRIBUTING\.md|CHANGELOG\.md|\.gitignore|\.dockerignore|\.env\.beispiel|docker-compose\.yml|buch|\.github\/.*|docker\/.*|tests\/.*|werkzeuge\/.*|docs\/(betrieb|ki|recht)\.md|docs\/bilder\/.*|store\/.*|ui\/.*|ext\/.*)$/;
// Gehört zur eigenen Küche oder ist überholt
const OHNE = /^(ext\/tests\/test_(warenkunde|kochschule|postfach)\.py|ext\/scripts\/(prompt_validation\.py|validation_report\.md)|ui\/\.env\.(example|production))$/;

const git = (...a) => execFileSync('git', a, { cwd: wurzel, encoding: 'utf8' });
const dateien = git('ls-files', '-z').split('\0').filter((f) => MIT.test(f) && !OHNE.test(f));
const offen = git('status', '--porcelain', '--', ...dateien).trim();
if (offen) console.log(`Achtung, nicht festgeschrieben:\n${offen}\n`);
for (const f of dateien) { mkdirSync(path.dirname(path.join(ziel, f)), { recursive: true }); copyFileSync(path.join(wurzel, f), path.join(ziel, f)); }

const liste = path.join(wurzel, '.export-sperrliste');
if (!existsSync(liste)) { console.error('Es fehlt .export-sperrliste: eine Wendung je Zeile, die nie hinausgehen darf.'); process.exit(1); }
const zeilen = readFileSync(liste, 'utf8').split('\n').map((w) => w.trim().toLowerCase()).filter((w) => w && !w.startsWith('#'));
const erlaubt = zeilen.filter((w) => w.startsWith('+')).map((w) => w.slice(1));
const wendungen = [os.userInfo().username, os.homedir(), os.hostname().split('.')[0], ...zeilen.filter((w) => !w.startsWith('+'))].map((w) => w.toLowerCase());
const muster = wendungen.map((w) => [w, new RegExp(`(?<![a-zäöüß0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-zäöüß0-9])`)]);
const funde = [];
for (const f of dateien) {
  const roh = readFileSync(path.join(ziel, f));
  for (const [w, r] of muster) if (r.test(f.toLowerCase())) funde.push(`${f}: Dateiname enthält „${w}“`);
  const binaer = roh.includes(0), text = roh.toString(binaer ? 'latin1' : 'utf8');
  text.split('\n').forEach((zeile, i) => {
    if ((f === 'LICENSE' || f === 'NOTICE') && zeile.startsWith('Copyright')) return; // Urheberangabe
    const klein = erlaubt.reduce((z, w) => z.replaceAll(w, ''), zeile.toLowerCase());
    for (const [w, r] of muster) if (/* kurze Wörter stehen in Bilddaten zufällig */ (!binaer || w.length > 4) && r.test(klein)) funde.push(`${f}:${i + 1}: „${w}“`);
    if (/BEGIN [A-Z ]*PRIVATE KEY|\b(?:sk-|ghp_|xox[bp]-)[A-Za-z0-9_-]{16,}/.test(zeile)) funde.push(`${f}:${i + 1}: sieht aus wie ein Schlüssel`);
  });
  if (f.endsWith('.md')) for (const [, v] of text.matchAll(/\]\((?!https?:|#)([^)#]+)/g)) if (!existsSync(path.join(ziel, path.dirname(f), v))) funde.push(`${f}: Verweis ins Leere: ${v}`);
}
console.log(`${dateien.length} Dateien nach ${ziel}, geprüft auf ${wendungen.length} Wendungen.`);
if (funde.length) { console.error(`\n${funde.length} Fundstellen:\n${funde.join('\n')}`); process.exit(1); }
console.log('Nichts gefunden. Was die Sperrliste nicht kennt, findet das Skript nicht.');
