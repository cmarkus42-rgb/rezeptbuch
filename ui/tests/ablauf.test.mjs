import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bausteine, ersteZeiten, plane, setzeTag, setzeZeit, tagGeht, TISCH, verteile, zeitbild } from '../src/lib/bilderbuch/ablauf.ts';

// Das mitgelieferte Beispielmenü, dazu ein umfangreicheres, wo es vorliegt (nicht veröffentlicht); Zutaten sind Platzhalter
const lies = (weg) => { try { return JSON.parse(readFileSync(new URL(weg, import.meta.url))); } catch { return null; } };
const { rezepte, menues: [abend] } = lies('../../store/beispiele.json');
const gross = lies('../../docs/entwurf-2026-12-neugestaltung/quelle/bausteine.json');
const MENUES = { Beispiel: abend.gaenge.map(([, nr]) => rezepte[nr].bausteine), ...(gross && { gross: ['suppe:schinken', 'polenta:ente', 'birnen:wein'].map((k) => gross[k]) }) };

for (const [name, teile] of Object.entries(MENUES)) test(name, async (t) => {
const test = (was, wie) => t.test(was, wie);
const gaenge = teile.map((l, i) => ({ gang: (teile.length > 3 ? ['Vorspeise', 'Hauptgang', 'Beilage', 'Dessert'] : ['Vorspeise', 'Hauptgang', 'Dessert'])[i], rezept: { id: `r${i}`, titel: `Gericht ${i}`, portionen: 6, schritte: [], zutaten: Array.from({ length: Math.max(...l.flatMap((b) => b.zutaten.map((z) => z.nr))) }, (_, n) => ({ menge: '100', einheit: 'g', zutat: `Zutat ${n + 1}`, rohtext: '' })) } }));
const roh = bausteine(gaenge, teile, 6, {});
const plan = (art) => ({ personen: 6, zeit: ersteZeiten(gaenge), tag: verteile(roh, art), fest: {} });
const ueber = (a, b, c, d) => a < d && c < b;

function pruefe(p, wo) {
  const { l } = plane(roh, p);
  for (const b of l) {
    for (const v of b.vor) {
      const q = l.find((x) => x.id === v);
      assert.ok(q.tag > b.tag || (q.tag === b.tag && q.ende <= b.start), `${wo}: ${b.titel} braucht ${q.ergebnis} zu früh`);
    }
    if (b.schluss) assert.ok(b.ende <= p.zeit[b.gang], `${wo}: ${b.titel} wird zu spät fertig`);
    if (!b.tag) for (const z of p.zeit) assert.ok(!ueber(b.start, b.start + b.aktiv, z, z + TISCH), `${wo}: beim Servieren sind die Hände frei`);
    for (const x of l) if (x !== b && x.tag === b.tag) {
      assert.ok(!ueber(b.start, b.start + b.aktiv, x.start, x.start + x.aktiv), `${wo}: zwei Hände für ${b.titel} und ${x.titel}`);
      if (b.geraet === 'ofen' && x.geraet === 'ofen' && b.temp !== x.temp) assert.ok(!ueber(b.start + b.aktiv, b.ende, x.start + x.aktiv, x.ende), `${wo}: Ofen mit zwei Temperaturen`);
    }
  }
  return l;
}

await test('jeder Plan geht auf: Reihenfolge, ein Paar Hände, eine Ofentemperatur, pünktlich', () => {
  for (const art of ['tag', 'ausgewogen', 'vorher']) pruefe(plan(art), art);
  assert.equal(new Set(plane(roh, plan('tag')).l.map((b) => b.tag)).size, 1);
  assert.ok(plane(roh, plan('vorher')).tage[0].l.length > plane(roh, plan('ausgewogen')).tage[0].l.length);
});
await test('auch nach beliebigem Schieben zwischen Tagen und Zeiten', () => {
  let z = 7; const zufall = (n) => (z = (z * 48271) % 2147483647) % n; // fester Zufall
  let p = plan('ausgewogen');
  for (let i = 0; i < 150; i++) {
    const b = roh[zufall(roh.length)], t = zufall(3);
    if (zufall(2)) { if (tagGeht(roh, p.tag, b, t)) p = setzeTag(roh, p, b.id, t); } else p = setzeZeit(roh, p, b.id, plane(roh, p).l.find((x) => x.id === b.id).start - 60 + zufall(120));
    pruefe(p, `Schritt ${i}`);
  }
});
await test('Frisches bleibt am Kochtag, das Anrichten immer', () => {
  for (const b of roh) if (b.schluss || (b.haltbar < 24)) assert.equal(tagGeht(roh, {}, b, 1), false, b.titel);
});
await test('Gerichte derselben Runde kommen zusammen auf den Tisch', () => {
  assert.deepEqual(ersteZeiten(['Vorspeise', 'Hauptgang', 'Sauce', 'Beilage', 'Dessert'].map((gang) => ({ gang }))), [1140, 1185, 1185, 1185, 1230]);
  assert.deepEqual(ersteZeiten(['Brühe', 'Protein (Eier)'].map((gang) => ({ gang }))), [1140, 1140]);
});
await test('Teilmengen rechnen mit den Personen', () => {
  const g = [{ gang: '', rezept: { id: 'r', titel: 'Dip', portionen: 2, schritte: [], zutaten: [{ menge: '6', einheit: 'EL', zutat: 'Öl' }, { menge: '1', einheit: 'Bund', zutat: 'Dill' }] } }];
  const t = (id, zutaten, vorprodukte) => ({ id, titel: id, text: '', zutaten, vorprodukte, ergebnis: id, aktiv_min: 5, warten_min: 0, geraet: 'keins', temp_c: 0, haltbar_std: 0, aufwaermen_min: 0 });
  const l = bausteine(g, [[t('b1', [{ nr: 1, anteil: '2 EL' }, { nr: 2, anteil: 'die Hälfte' }], []), t('b2', [{ nr: 1, anteil: 'Rest' }, { nr: 2, anteil: 'einige Spitzen' }], ['b1'])]], 4, {});
  assert.deepEqual(l.map((b) => b.zutaten.map((z) => z.menge)), [['4 EL', '1 Bund'], ['8 EL', 'einige Spitzen']]);
});
await test('im Zeitbild überdeckt sich nichts', () => {
  for (const breite of [390, 1180]) for (const tag of plane(roh, plan('ausgewogen')).tage) {
    const { l } = plane(roh, plan('ausgewogen')), b = zeitbild(tag, l, breite, true, plan('tag').zeit), p = [...b.pos.values()];
    for (const x of p) { assert.ok(x.a >= 0 && x.e <= b.W + 1); for (const q of p) if (q !== x && q.y === x.y) assert.ok(x.e <= q.a || q.e <= x.a); }
  }
});
});
