import assert from 'node:assert/strict';
import test from 'node:test';
import { auftrag, google, thema, ware } from '../src/lib/bilderbuch/rechercheText.ts';

test('Schlüssel gleich gebaut wie im Dienst', () => {
  assert.equal(thema('  Phở   Bò '), 'phở bò');
  assert.equal(thema('Lomo „Saltado“'), 'lomo saltado');
  assert.equal(thema('x'.repeat(100)).length, 80);
});
test('Auftrag für andere KIs nennt Gericht, Zutaten und verlangt Quellen', () => {
  const a = auftrag('gericht', 'Lomo Saltado', ['Rinderfilet', 'Ají amarillo']);
  assert.match(a, /„Lomo Saltado“/); assert.match(a, /Rinderfilet, Ají amarillo/); assert.match(a, /Quelle mit Link/);
  assert.doesNotMatch(auftrag('gericht', 'Pho'), /Mein Rezept verwendet/);
  assert.match(auftrag('zutat', 'Fischsauce'), /Zutat „Fischsauce“/);
});
test('Google bekommt eine kurze Frage, sauber verpackt', () => {
  const q = (a, n) => new URL(google(a, n)).searchParams.get('q');
  assert.match(q('zutat', 'Salz & Pfeffer #1'), /^Salz & Pfeffer #1 in der Küche: .*\?$/);
  assert.match(q('gericht', 'Phở bò'), /^Phở bò: .*\?$/);
  assert.ok(q('zutat', 'Kreuzkümmel').length < 200);
});
test('Warenname ohne Zehe, Wasser fällt weg', () => {
  assert.deepEqual(['Knoblauchzehen', 'Knoblauchzehe', 'Zehe', 'Wasser', 'kaltes Wasser', 'Rosenwasser', 'Eiswürfel', 'Reis'].map(ware), ['Knoblauch', 'Knoblauch', 'Zehe', '', '', 'Rosenwasser', '', 'Reis']);
});
