import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HILFE, platziere, RUNDGANG, seiteVon } from '../src/lib/bilderbuch/hilfe.ts';

const alle = [...Object.values(HILFE).flat(), ...RUNDGANG];
const quelle = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((f) => /\.(svelte|astro)$/.test(f) && !f.endsWith('Hilfe.svelte')).map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');

test('Jede Adresse hat ihre Erklärung', () => {
  const w = { '/': 'sammlung', '/rezept/neu': 'neu', '/rezept/abc': 'rezept', '/rezept/abc/': 'rezept', '/rezept/abc/bearbeiten': 'aendern', '/rezept/abc/kochansicht': 'kochen', '/menue': 'menues', '/menue/x': 'menue', '/menue/x/ablauf': 'ablauf', '/woche': 'woche', '/kochschule': 'kochschule', '/einkauf': 'einkauf', '/ich': 'ich', '/oauth/verbinden': 'verbinden', '/gibtsnicht': null, '/rezept/a/anders': null };
  for (const [p, s] of Object.entries(w)) assert.equal(seiteVon(p), s, p);
  assert.equal(seiteVon('/menue/x/ablauf', true), 'kochen');
  for (const [s, h] of Object.entries(HILFE)) assert.ok(h.length > 1 && !h[0].ziel, s);
});
test('Was erklärt wird, gibt es noch', () => {
  // Heißt ein Knopf oder eine Klasse um, fiele die Erklärung sonst still weg
  for (const s of new Set(alle.flatMap((h) => [h.ziel ?? [], h.tu ?? []].flat()))) {
    for (const [, art, name] of s.matchAll(/data-n([$^*]?)="([^"]+)"/g)) assert.ok(quelle.includes(art === '^' ? `'${name}` : name), `Knopf „${name}“`);
    for (const [, k] of s.replace(/\[[^\]]*\]/g, '').matchAll(/[.#]([a-z][\w-]*)/g)) assert.match(quelle, new RegExp(`(class(:|="[^"]*|=\\{?[^>]*)|id="|<)(\\b|["' ])?${k}\\b`), `„${k}“ in ${s}`);
  }
});
test('Der Rundgang kommt überall an', () => {
  RUNDGANG.forEach((h, i) => { if (h.href) assert.equal(seiteVon(h.href), h.seite); else assert.ok(RUNDGANG[i - 1].seite === h.seite || RUNDGANG[i - 1].tu, h.titel); });
  assert.ok(!RUNDGANG.at(-1).tu);
});
test('Texte bleiben kurz', () => { for (const h of alle) assert.ok(h.text.length <= 175 && h.titel.length <= 30, `${h.titel}: ${h.text.length}`); });
test('Die Blase bleibt im Bild und verdeckt ihr Ziel nicht', () => {
  for (const [B, H, bb, lang] of [[390, 844, 366, 88], [360, 640, 336, 88], [1180, 820, 420, 116], [820, 1180, 420, 116]]) for (const bh of [170, 260]) {
    for (let x = 0; x < B; x += 37) for (let y = 0; y < H; y += 41) {
      const z = { l: x, r: Math.min(B, x + 56), o: y, u: Math.min(H, y + 56) }, p = platziere(z, B, H, bb, bh, lang);
      assert.ok(p.links >= 0 && p.links + bb <= B && p.oben >= 0 && p.oben + bh <= H, JSON.stringify([B, H, z, p]));
      if (H >= 2 * (bh + lang) + 90) assert.ok(p.oben >= z.u || p.oben + bh <= z.o || p.links >= z.r || p.links + bb <= z.l, 'verdeckt');
    }
    for (const z of [null, { l: 0, r: B, o: -300, u: H + 300 }, { l: 0, r: 50, o: -90, u: -20 }]) { const p = platziere(z, B, H, bb, bh, lang); assert.ok(p.oben >= 0 && p.oben + bh <= H && p.y >= 0 && p.y <= H); }
  }
});
