// node --test tests/   (Node ab 22.18 liest die .ts-Datei direkt)
import test from 'node:test';
import assert from 'node:assert/strict';
import { bildVon, lies, menge, schritte } from '../src/lib/bilderbuch/rezept.ts';

const z = (menge, einheit, zutat) => ({ menge, einheit, zutat, rohtext: '' });
const kurzform = (r, f = 1) => schritte(r, {}, f).map((s) => s.zutaten.map((x) => `${menge(x.menge, x.einheit, f) || '·'} ${x.name}`));
const text = (r, f) => schritte(r, {}, f).map((s) => s.teile.map((t) => t.text).join(''));

test('Mengen lesen', () => {
  assert.deepEqual(['2', '1,5', '1/2', '1 1/2', '½', '2-3', '2 bis 2,5', 'etwas', '', null].map(lies), [[2], [1.5], [0.5], [1.5], [0.5], [2, 3], [2, 2.5], null, null, null]);
});
test('Mengen umrechnen', () => {
  assert.equal(menge('600', 'g', 2), '1,2 kg');
  assert.equal(menge('2-3', 'EL', 2), '4–6 EL');
  assert.equal(menge('1', 'Zehe', 3), '3 Zehen');
  assert.equal(menge('2', 'Zweige', 0.5), '1 Zweig');
  assert.equal(menge('2', 'Zweigen'), '2 Zweige');
  assert.equal(menge('1', 'TL', 0.5), '½ TL');
  assert.equal(menge('1', 'Stück', 1), '1');
  assert.equal(menge('etwas', null, 2), 'etwas');
  assert.equal(menge(null, null, 2), '');
});
test('Teilmengen und Rest', () => {
  const r = { zutaten: [z('250', 'ml', 'Sojasauce'), z('4', 'EL', 'Olivenöl')], schritte: ['150 ml Sojasauce aufkochen. 1 EL Olivenöl dazu.', 'Übrige Sojasauce und Olivenöl einrühren.', 'Die Sauce mit Olivenöl abschmecken.'] };
  assert.deepEqual(kurzform(r), [['150 ml Sojasauce', '1 EL Olivenöl'], ['100 ml Sojasauce', '3 EL Olivenöl'], ['· Olivenöl']]);
});
test('Umrechnung im Text trifft Mengen, nicht Zeiten, Grad oder Größen', () => {
  const r = { zutaten: [z('1', 'Stück', 'frische Chili'), z('1,5', 'EL', 'Chili-Öl')], schritte: ['1 fein gehackte Chili und 1,5 EL Chili-Öl bei 180 °C 10 Minuten in 2 cm Stücken braten.'] };
  assert.equal(text(r, 2)[0], '2 fein gehackte Chili und 3 EL Chili-Öl bei 180 °C 10 Minuten in 2 cm Stücken braten.');
  assert.equal(text(r, 1)[0], r.schritte[0]);
});
test('Uhren', () => {
  const uhr = (s) => schritte({ zutaten: [], schritte: [s] }, {})[0].teile.filter((t) => t.art === 'uhr').map((t) => t.sekunden);
  assert.deepEqual(uhr('Ca. 2 bis 2,5 Stunden schmoren, dann 15–20 Minuten und 60 Sekunden je Seite.'), [7200, 900, 60]);
});
test('Bildwörterbuch geht vor Wortregel, null heißt kein Bild', () => {
  assert.equal(bildVon('Zwiebel', {}), 'zwiebel');
  assert.equal(bildVon(' Zwibel ', { zwibel: 'zwiebel' }), 'zwiebel');
  assert.equal(bildVon('Zwiebel', { zwiebel: null }), 'teller');
  assert.equal(bildVon('Zwiebel', { zwiebel: 'gibtsnicht' }), 'zwiebel');
});
test('„Kein Salz“ und „ohne Öl“ brauchen keins', () => {
  assert.deepEqual(kurzform({ zutaten: [z('25', 'g', 'Salz'), z('2', 'EL', 'Öl')], schritte: ['Kein Salz zugeben, ohne Öl rösten.', 'Mit Salz kochen.'] }), [[], ['25 g Salz']]);
});
