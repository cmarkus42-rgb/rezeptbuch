import test from 'node:test';
import assert from 'node:assert/strict';
import { gramm, naehrwerte, satzVon } from '../src/lib/bilderbuch/naehrwerte.ts';
import { ZEICHNUNG } from '../src/lib/bilderbuch/zeichnungen.js';
import DATEN from '../src/lib/bilderbuch/naehrwerte.json' with { type: 'json' };
import { bildVon } from '../src/lib/bilderbuch/rezept.ts';

const z = (menge, einheit, zutat) => ({ menge, einheit, zutat, rohtext: '' });
const g = (m, e, t) => { const b = bildVon(t, {}); return gramm(m, e, t, b, satzVon(t, e ?? '', b)); };

test('jedes Bild hat einen Datensatz', () => assert.deepEqual(Object.keys(ZEICHNUNG).filter((n) => n !== 'teller' && !DATEN.bilder[n]), []));
test('Werte sind in sich stimmig', () => {
  for (const [n, [w, stueck, dichte]] of [...Object.entries(DATEN.bilder), ...DATEN.varianten.map((v) => [v[1], v[2]])]) {
    const [kcal, eiweiss, fett, gesaettigt, kh, zucker, ballast] = w, gerechnet = eiweiss * 4 + fett * 9 + kh * 4 + ballast * 2;
    assert.ok(w.length === DATEN.felder.length && w.every((x) => x >= 0) && stueck >= 0 && dichte > 0, n);
    assert.ok(kcal <= 905 && eiweiss + fett + kh <= 103 && gesaettigt <= fett + 0.5 && zucker <= kh + 2, `${n}: ${w}`);
    // Alkohol und Säuren (Wein, Schnaps, Essig, Vanilleextrakt) liefern Energie außerhalb dieser drei
    if (!/^(?:wein|bier|schnaps|sake|vanille|limettetrocken)$|wei\[|port|sekt|mirin|lik|schote/.test(n)) assert.ok(Math.abs(kcal - gerechnet) <= Math.max(25, kcal * 0.35), `${n}: ${kcal} statt ${gerechnet.toFixed(0)}`);
  }
});
test('Gewichte aus Küchenmaßen', () => {
  assert.equal(g('500', 'g', 'Möhren'), 500); assert.equal(g('1.5', 'kg', 'Kartoffeln'), 1500);
  assert.ok(Math.abs(g('2', 'EL', 'Olivenöl') - 27.6) < 0.1); assert.equal(g('2', 'Zehen', 'Knoblauch'), 8); assert.equal(g('3', null, 'Eier'), 165);
  assert.equal(g('1', 'Dose', 'Kichererbsen'), 240); assert.equal(g('1', 'Dose', 'Kokosmilch'), 400); assert.equal(g('2-4', 'Stück', 'Zwiebeln'), 270); assert.equal(g('etwas', null, 'Butter'), null);
});
test('Knochen, Klammern und Frittierfett', () => {
  assert.equal(g('1000', 'g', 'Hähnchenschenkel'), 670); assert.equal(g('1000', 'g', 'Hähnchenschenkel ohne Knochen'), 1000);
  assert.equal(g('1', 'Stück', 'Brisket (ca. 2–4 kg)'), 3000); assert.equal(g('2', 'Dosen', 'Kichererbsen (à 250 g)'), 500); assert.equal(g('2', null, 'Zwiebeln (ca. 300 g)'), 300);
  const oel = (schritte) => naehrwerte({ portionen: 1, schritte, zutaten: [z('1', 'l', 'Öl'), z('500', 'g', 'Kartoffeln')] }, {}).anteile.find((a) => a.bild === 'oel').gramm;
  assert.equal(Math.round(oel(['Kartoffeln frittieren.'])), 138); assert.equal(oel(['Schmoren.']), 920);
});
test('Varianten: Sahne ist nicht Milch', () => {
  const kcal = (t, e = '') => satzVon(t, e, bildVon(t, {}))[0][0];
  assert.ok(kcal('Schlagsahne') > 250 && kcal('Milch') < 70 && kcal('Mascarpone') > 350 && kcal('Kichererbsen', 'Dose') < 150 && kcal('getrocknete Kichererbsen') > 300);
});
test('Rezept je Portion', () => {
  const n = naehrwerte({ portionen: 4, zutaten: [z('400', 'g', 'Spaghetti'), z('4', null, 'Eier'), z('150', 'g', 'Pancetta'), z('100', 'g', 'Parmesan'), z(null, null, 'Salz und Pfeffer'), z('etwas', null, 'Olivenöl')] }, {});
  assert.ok(n.je.kcal > 550 && n.je.kcal < 750, String(n.je.kcal)); assert.ok(n.je.eiweiss > 25 && n.je.eiweiss < 45);
  assert.deepEqual(n.offen, ['Olivenöl']); assert.equal(n.anteile[0].bild, 'spaghetti');
});
test('fehlt zu viel, gibt es keine Summe', () => assert.equal(naehrwerte({ portionen: 2, zutaten: [z('1', 'EL', 'Öl'), z(null, null, 'Hähnchen'), z(null, null, 'Reis')] }, {}), null));
