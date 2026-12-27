import test from 'node:test';
import assert from 'node:assert/strict';
import { saetze, sprich, sprichZutaten, zahlwort } from '../src/lib/bilderbuch/sprich.ts';

const gleich = (l) => { for (const [ein, aus] of l) assert.equal(sprich(ein), aus); };
test('Zahlwörter', () => {
  assert.deepEqual([0, 1, 12, 17, 21, 30, 99, 100, 101, 180, 250, 1000, 1200, 2500].map(zahlwort), ['null', 'eins', 'zwölf', 'siebzehn', 'einundzwanzig', 'dreißig', 'neunundneunzig', 'einhundert', 'einhunderteins', 'einhundertachtzig', 'zweihundertfünfzig', 'eintausend', 'eintausendzweihundert', 'zweitausendfünfhundert']);
});
test('Mengen und Einheiten', () => gleich([
  ['200 g Mehl unterheben.', 'zweihundert Gramm Mehl unterheben.'],
  ['1 EL Öl in 2 TL Butter geben.', 'einen Esslöffel Öl in zwei Teelöffel Butter geben.'],
  ['Mit 1 EL Öl verrühren.', 'Mit einem Esslöffel Öl verrühren.'],
  ['500 ml Brühe und 1 l Wasser aufkochen.', 'fünfhundert Milliliter Brühe und einen Liter Wasser aufkochen.'],
  ['1 Prise Salz und 1 Msp. Safran zugeben.', 'eine Prise Salz und eine Messerspitze Safran zugeben.'],
  ['1,2 kg Fleisch', 'eins Komma zwei Kilogramm Fleisch'],
]));
test('Brüche und halbe', () => gleich([
  ['½ TL Zimt', 'einen halben Teelöffel Zimt'], ['1/2 TL Zimt', 'einen halben Teelöffel Zimt'], ['1 1/2 EL Öl', 'eineinhalb Esslöffel Öl'], ['2,5 kg Kohl', 'zweieinhalb Kilogramm Kohl'],
  ['¼ l Milch', 'einen viertel Liter Milch'], ['¾ TL Salz', 'drei viertel Teelöffel Salz'], ['½ Zitrone auspressen', 'eine halbe Zitrone auspressen'], ['mit ½ Bund Petersilie', 'mit einem halben Bund Petersilie'],
]));
test('Zeiten, Temperaturen und Bereiche', () => gleich([
  ['Bei 180 °C (Ober-/Unterhitze) 20–25 Min. backen.', 'Bei einhundertachtzig Grad, Ober- und Unterhitze, zwanzig bis fünfundzwanzig Minuten backen.'],
  ['1 Std. ruhen lassen.', 'eine Stunde ruhen lassen.'], ['1 1/2 Stunden schmoren', 'eineinhalb Stunden schmoren'], ['Nach 1 Minute wenden.', 'Nach einer Minute wenden.'],
  ['Gericht ist um 18:30 Uhr fertig.', 'Gericht ist um achtzehn Uhr dreißig fertig.'], ['Ca. 10 Min. Dann wenden.', 'Circa zehn Minuten. Dann wenden.'],
]));
test('Stückzahlen richten sich nach dem Hauptwort', () => gleich([
  ['1 Zwiebel würfeln', 'eine Zwiebel würfeln'], ['1 Apfel schälen', 'einen Apfel schälen'], ['1 Ei trennen', 'ein Ei trennen'], ['1 rote Paprikaschote', 'eine rote Paprikaschote'], ['2 Zehen Knoblauch', 'zwei Zehen Knoblauch'], ['1–2 Chilis', 'ein bis zwei Chilis'],
]));
test('Abkürzungen und Zeichen', () => gleich([
  ['ca. 3 cm große Stücke, z. B. Möhren', 'circa drei Zentimeter große Stücke, zum Beispiel Möhren'], ['Form (20 x 30 cm) fetten.', 'Form, zwanzig mal dreißig Zentimeter, fetten.'], ['Butter/Öl erhitzen', 'Butter oder Öl erhitzen'], ['TK-Erbsen evtl. auftauen', 'Tiefkühl-Erbsen eventuell auftauen'], ['Am 2. Tag weiterkochen', 'Am zweiten Tag weiterkochen'], ['am 2. Tag weiterkochen', 'am zweiten Tag weiterkochen'],
]));
test('Zutaten aus dem Bild', () => {
  assert.equal(sprichZutaten(['200 g Möhren', '1 EL Öl', '½ Bund Dill']), 'Dafür: zweihundert Gramm Möhren, ein Esslöffel Öl und ein halbes Bund Dill.');
  assert.equal(sprichZutaten([]), '');
});
test('nach der Sprechfassung bleiben keine Ziffern und Kürzel', () => {
  for (const s of ['3 EL Öl, 2 TL Salz, 400 g Reis, 1,5 l Fond', '2 × 250 g Tofu je 5 Min. braten', '65–70 °C Kerntemperatur, max. 90 Minuten', '1 Dose (400 g) Kokosmilch', 'Auf 12 cm Ø ausrollen und 1/3 abnehmen']) assert.doesNotMatch(sprich(s), /\d|[¼-¾°×]|(?<!\p{L})(?:EL|TL|g|ml|l|Min|cm)(?!\p{L})/u);
});
test('Sätze trennen', () => assert.deepEqual(saetze('Zwiebeln hacken. In Öl braten! Fertig.'), ['Zwiebeln hacken.', 'In Öl braten!', 'Fertig.']));
