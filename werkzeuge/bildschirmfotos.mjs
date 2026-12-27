// Macht die Bildschirmfotos für README und Website aus einem laufenden Rezeptbuch mit Beispielen.
//   ./buch konto anlegen anna && ./buch beispiele laden && ./buch warenkunde && ./buch kochschule laden
//   cd ui && npm ci && cd .. && node werkzeuge/bildschirmfotos.mjs http://localhost:8480 anna <passwort>
// Prüft nebenbei, dass jede Seite ohne Fehler in der Konsole lädt.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../ui/package.json', import.meta.url))('playwright-core');

const [seite, name, passwort, ziel = 'docs/bilder'] = process.argv.slice(2);
if (!passwort) { console.error('Aufruf: node werkzeuge/bildschirmfotos.mjs <adresse> <benutzername> <passwort> [ordner]'); process.exit(2); }
mkdirSync(ziel, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chrome' });
const fehler = [];
const GROESSE = { tablet: { width: 1180, height: 820 }, handy: { width: 390, height: 844 } };

async function fenster(art, dunkel = false) {
  const k = await browser.newContext({ viewport: GROESSE[art], deviceScaleFactor: 2, colorScheme: dunkel ? 'dark' : 'light', locale: 'de-DE', reducedMotion: 'reduce' });
  k.setDefaultTimeout(8000);
  await k.addInitScript(() => localStorage.setItem('rezeptbuch-rundgang-gesehen', '1'));
  const s = await k.newPage();
  s.on('pageerror', (e) => fehler.push(`${s.url()}: ${e.message}`));
  s.on('console', (m) => m.type() === 'error' && fehler.push(`${s.url()}: ${m.text()} ${m.location().url ?? ''}`));
  return s;
}
async function gehe(s, weg) {
  await s.goto(seite + weg);
  await s.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await s.evaluate(() => document.fonts.ready);
  await s.waitForTimeout(400);
}
const foto = async (s, datei) => { await s.screenshot({ path: `${ziel}/${datei}.png` }); console.log(datei); };

// Der Weg, den jeder geht: Rezept öffnen, an der Tür zur Anmeldung, danach beim Rezept ankommen
const t = await fenster('tablet');
await t.goto(seite + '/rezept/beispielr000001');
await t.waitForURL(/\/ich\?weiter=/);
await t.locator('input[autocomplete="username"]').fill(name);
await t.locator('input[type="password"]').fill(passwort);
await t.keyboard.press('Enter');
await t.waitForURL(/\/rezept\/beispielr000001$/);
await t.getByRole('heading', { name: 'Shakshuka' }).waitFor();
console.log('Tür, Anmeldung und Rückweg: gut');
const stand = await t.context().storageState();
const angemeldet = async (art, dunkel) => { const s = await fenster(art, dunkel); await s.context().addInitScript((l) => l.forEach(({ name, value }) => localStorage.getItem(name) ?? localStorage.setItem(name, value)), stand.origins[0].localStorage); return s; };

await gehe(t, '/'); await foto(t, 'sammlung');
await gehe(t, '/rezept/beispielr000001'); await foto(t, 'rezept');
await gehe(t, '/menue/beispielm000000'); await foto(t, 'menue');
await gehe(t, '/menue/beispielm000000/ablauf'); await t.locator('.ab-gaenge').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().bottom + scrollY + 14)); await foto(t, 'ablauf');
await gehe(t, '/rezept/beispielr000001/kochansicht'); await foto(t, 'kochen');
await gehe(t, '/kochschule'); await t.locator('#fonds').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 96)); await t.waitForTimeout(300); await foto(t, 'kochschule');
await gehe(t, '/kochschule'); await t.getByRole('button', { name: /^Ablöschen/ }).click(); await t.getByRole('dialog').getByRole('heading').first().waitFor(); await t.waitForTimeout(500); await foto(t, 'technik');
await gehe(t, '/rezept/neu');
await gehe(t, '/einkauf'); await gehe(t, '/woche'); await gehe(t, '/papierkorb'); await gehe(t, '/ich');
const d = await angemeldet('tablet', true);
await gehe(d, '/rezept/beispielr000003'); await foto(d, 'rezept-dunkel');
const h = await angemeldet('handy');
await gehe(h, '/'); await foto(h, 'handy-sammlung');
await gehe(h, '/rezept/beispielr000001'); await foto(h, 'handy-rezept');
await browser.close();
if (fehler.length) { console.error('\nFehler in der Konsole:\n' + [...new Set(fehler)].join('\n')); process.exit(1); }
