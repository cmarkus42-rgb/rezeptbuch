import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lies, werteAus } from '../src/lib/bilderbuch/auswahl.ts';
import { finder, GRUPPEN, KAPITEL, markiere } from '../src/lib/bilderbuch/schule.ts';
import { ZEICHNUNG } from '../src/lib/bilderbuch/zeichnungen.js';

const F = finder([{ thema: 'ablöschen', formen: ['ablösch*', 'abgelöscht*'] }, { thema: 'scharf anbraten', formen: ['anbraten', 'scharf anbraten'] }, { thema: 'schmoren', formen: ['schmor*'] }]);
const themen = (t) => markiere(t, F).flatMap((s) => s.thema ?? []);

test('Techniken im Schritt, je Schritt nur einmal, der Text bleibt ganz', () => {
  const t = 'Fleisch scharf  anbraten, mit Wein ablöschen und schmoren. Ablöschen und nochmals schmoren.';
  assert.deepEqual(themen(t), ['scharf anbraten', 'ablöschen', 'schmoren']);
  assert.equal(markiere(t, F).map((s) => s.text).join(''), t);
  assert.equal(markiere(t, F)[1].text, 'scharf  anbraten');
});
test('Keine Treffer mitten im Wort und ohne Techniken', () => {
  assert.deepEqual(themen('Den Verschmorten beiseite, Löschzwerg'), []);
  assert.deepEqual(markiere('Schmoren', finder([])), [{ text: 'Schmoren' }]);
});
test('Hitze reduzieren ist kein Einkochen', () => {
  const r = finder([{ thema: 'reduzieren', formen: ['reduzier*'] }]), da = (t) => markiere(t, r).some((s) => s.thema);
  assert.equal(da('Die Hitze etwas reduzieren.'), false); assert.equal(da('Hitze klein, die Sauce reduzieren.'), true);
});
test('Glasig anbraten ist kein scharfes Anbraten', () => assert.deepEqual([themen('Zwiebeln glasig anbraten'), themen('Fleisch anbraten')], [[], ['scharf anbraten']]));
test('Pasten anbraten und „wie frittiert“ sind nicht gemeint', () => {
  assert.deepEqual([themen('Chilipaste anbraten: Öl erhitzen.'), themen('Die Paste ist fertig. Fleisch anbraten')], [[], ['scharf anbraten']]);
  const r = finder([{ thema: 'frittieren', formen: ['frittiert'] }]), da = (t) => markiere(t, r).some((s) => s.thema);
  assert.deepEqual([da('knusprig wie frittiert'), da('goldgelb frittiert')], [false, true]);
});
test('Grundrezepte stehen nur in der Kochschule und in der Wortsuche', () => {
  const e = (id, kapitel) => ({ karte: { id, kapitel }, tags: new Set(['japanisch']), text: `suppe ${id}` }), alle = [e('ramen'), e('dashi', 'fonds')];
  const frage = (s) => werteAus(alle, lies(new URLSearchParams(s)));
  assert.deepEqual(frage('').karten.map((k) => k.id), ['ramen']);
  assert.deepEqual([frage('').alle, frage('').schule, frage('').zahlen.japanisch, frage('tag=japanisch').gesamt], [1, 1, 1, 1]);
  assert.equal(frage('q=suppe').gesamt, 2); assert.equal(frage('alles=1').gesamt, 2);
});
test('Kapitel heißen überall gleich und haben ein Bild', () => {
  const lies = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'), k = KAPITEL.map(([id]) => id);
  for (const [p, muster] of [['kueche/rezeptbuch.py', /KAPITEL = \(([^)]+)\)/], ['store/pb_migrations/1798000012_kochschule.js', /"kapitel", maxSelect: 1, values: \[([^\]]+)\]/]].filter(([p]) => existsSync(new URL(`../../${p}`, import.meta.url)))) assert.deepEqual([...lies(p).match(muster)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]), k);
  for (const [, , bild] of KAPITEL) assert.ok(bild in ZEICHNUNG, bild);
});
test('Mitgelieferte Kochschule ist in sich stimmig', () => {
  const lies = (p) => JSON.parse(readFileSync(new URL(`../../store/${p}`, import.meta.url), 'utf8')), d = lies('kochschule.json'), tags = JSON.stringify(lies('tagset.json'));
  const themen = new Set(d.techniken.map((t) => t.thema)), gruppen = GRUPPEN.map(([id]) => id), kapitel = KAPITEL.map(([id]) => id);
  const belegt = (e, wo) => { const nr = new Set(e.quellen.map((q) => q.nr)); assert.ok(e.quellen.every((q) => q.url.startsWith('https://')) && e.aussagen.every((a) => a.text && nr.has(a.quelle) && !('zitat' in a)), wo); };
  for (const { thema, ergebnis: e } of d.techniken) { belegt(e, thema); assert.ok(gruppen.includes(e.gruppe) && e.bild in ZEICHNUNG && e.verwandt.every((v) => themen.has(v)), thema); }
  for (const r of d.rezepte) { belegt(r.lehre, r.titel); assert.ok(/^[a-z0-9]{15}$/.test(r.id) && kapitel.includes(r.kapitel) && r.schritte.length && r.tags.every((t) => tags.includes(`"${t}"`)), r.titel); }
  assert.equal(new Set(d.rezepte.map((r) => r.id)).size, d.rezepte.length);
});
