import test from 'node:test';
import assert from 'node:assert/strict';
import { ausText, fuerPersonen, ordne } from '../src/lib/bilderbuch/einkauf.ts';

let n = 0;
const p = (menge, einheit, zutat, mehr = {}) => ({ id: `p${++n}`, zutat, menge, einheit, quelle: '', herkunft: '', erledigt: false, ...mehr });
const kurzform = (l) => ordne(l, {}).map((r) => [r.name, ...r.zeilen.map((z) => `${z.menge} ${z.name}`.trim())]);

test('gleiche Zutaten zählen zusammen, auch über g und kg', () => {
  assert.deepEqual(kurzform([p('800', 'g', 'Möhren'), p('0.5', 'kg', 'Möhren, geschält'), p('2-3', '', 'Zwiebeln'), p('1', '', 'Zwiebeln')]), [['Gemüse, Obst, Kräuter', '1,3 kg Möhren', '3–4 Zwiebeln']]);
});
test('verschiedene Einheiten und unlesbare Mengen bleiben getrennt', () => {
  assert.deepEqual(kurzform([p('2', 'EL', 'Butter'), p('100', 'g', 'Butter'), p('etwas', '', 'Butter'), p('', '', 'Butter')])[0].slice(1).sort(), ['100 g Butter', '2 EL Butter', 'Butter', 'etwas Butter']);
});
test('erledigt ist eine Zeile erst, wenn alle Teile erledigt sind', () => {
  const zeile = (a, b) => ordne([p('1', '', 'Ei', { erledigt: a }), p('2', '', 'Ei', { erledigt: b })], {})[0].zeilen[0];
  assert.equal(zeile(true, false).erledigt, false);
  assert.equal(zeile(true, true).erledigt, true);
  assert.equal(zeile(true, true).ids.length, 2);
});
test('Regale in Ladenreihenfolge', () => {
  assert.deepEqual(ordne([p('', '', 'Zimt'), p('', '', 'Milch'), p('', '', 'Tomaten'), p('', '', 'Hackfleisch'), p('', '', 'Reis')], {}).map((r) => r.icon), ['karotte', 'fleisch', 'kuehl', 'vorrat', 'gewuerz']);
});
test('Zuruf wird zu Posten', () => {
  assert.deepEqual(ausText('2 l Milch, Eier und 500g Mehl.\n1,5 kg Kartoffeln').map((x) => [x.menge, x.einheit, x.zutat]), [['2', 'l', 'Milch'], ['', '', 'Eier'], ['500', 'g', 'Mehl'], ['1.5', 'kg', 'Kartoffeln']]);
});
test('auf Personen umrechnen', () => {
  assert.deepEqual(fuerPersonen([{ menge: '1/2', einheit: 'TL', zutat: 'Salz' }, { menge: '2–3', einheit: null, zutat: 'Eier' }, { menge: null, einheit: null, zutat: 'Pfeffer' }], 2).map((x) => x.menge), ['1', '4-6', '']);
});
