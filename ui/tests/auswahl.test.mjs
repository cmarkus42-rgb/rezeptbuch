import test from 'node:test';
import assert from 'node:assert/strict';
import { glatt, lies, trifft, werteAus, worteVon } from '../src/lib/bilderbuch/auswahl.ts';

const e = (id, text, ...tags) => ({ karte: { id }, tags: new Set(tags), text: glatt(text) });
const alle = [
  e('ramen', 'Ramen mit Nori', 'japanisch', 'schwein', 'hauptgericht'),
  e('bibimbap', 'Bibimbap mit Rindfleisch', 'koreanisch', 'rind', 'hauptgericht', 'glutenfrei'),
  e('dashi', 'Dashi für Suppe', 'japanisch', 'vegan', 'vegetarisch', 'glutenfrei', 'suppe_eintopf'),
  e('kaese', 'Käsespätzle', 'schweizerisch', 'vegetarisch', 'hauptgericht'),
];
const frage = (s) => werteAus(alle, lies(new URLSearchParams(s)));
const ids = (s) => frage(s).karten.map((k) => k.id);

test('im selben Fach oder, über Fächer hinweg und', () => {
  assert.deepEqual(ids('tag=japanisch&tag=koreanisch'), ['ramen', 'bibimbap', 'dashi']);
  assert.deepEqual(ids('tag=japanisch&tag=koreanisch&tag=rind'), ['bibimbap']);
});
test('Ernährung: alle müssen zutreffen', () => assert.deepEqual(ids('tag=vegetarisch&tag=glutenfrei'), ['dashi']));
test('die Zahl am Tag stimmt mit dem überein, was er zeigt', () => {
  for (const basis of ['', 'tag=japanisch', 'tag=vegetarisch', 'tag=japanisch&tag=hauptgericht', 'q=mit']) {
    const { zahlen, anfrage } = frage(basis);
    for (const t of ['koreanisch', 'glutenfrei', 'hauptgericht', 'rind', 'suppe_eintopf']) {
      if (anfrage.tags.includes(t)) continue;
      const fachOder = anfrage.tags.filter((x) => (x === 'japanisch' && t === 'koreanisch') || (x === 'hauptgericht' && t === 'suppe_eintopf'));
      const danach = frage(`${basis}&tag=${t}`).gesamt - (fachOder.length ? frage(basis).gesamt : 0);
      assert.equal(zahlen[t] ?? 0, danach, `${basis} + ${t}`);
    }
  }
});
test('Volltext: alle Wörter, Umlaute egal, Unbekanntes bricht nichts', () => {
  assert.deepEqual(ids('q=kasespatzle'), ['kaese']);
  assert.deepEqual(ids('q=NORI%20ramen'), ['ramen']);
  assert.deepEqual(ids('q=gibtsnicht'), []);
  assert.equal(frage('tag=unsinn&seite=99').anfrage.seite, 1);
});
test('Kochschule: alle Wörter, gleich in welcher Reihenfolge und ohne Umlautpunkte', () => {
  const text = glatt('Butter bräunen in der Pfanne');
  assert.ok(trifft(worteVon('  Braunen BUTTER '), text) && trifft(worteVon(''), text));
  assert.ok(!trifft(worteVon('butter ofen'), text));
});
