import assert from 'node:assert/strict';
import test from 'node:test';
import { frei, pruefer, TUER } from '../src/lib/tuer.ts';

test('nur Seiten ohne Inhalte stehen offen', () => {
  for (const p of ['/ich', '/einladung', '/mcp', '/oauth/token', '/.well-known/oauth-protected-resource/mcp', '/robots.txt']) assert.ok(frei(p), p);
  for (const p of ['/', '/rezept/abc', '/rezept/neu', '/menue', '/sammlung.json', '/rezeptbuch.json', '/papierkorb', '/kochschule', '/ich/../rezept/a', '/ichx', '/mcp2']) assert.ok(!frei(p), p);
});
test('eine gültige Anmeldung gilt eine Minute, eine ungültige nie', async () => {
  let zeit = 0, gefragt = 0;
  const gilt = pruefer(async (t) => { gefragt++; return t === 'gut'; }, 60_000, () => zeit);
  assert.equal(await gilt(null), false); assert.equal(gefragt, 0);
  assert.equal(await gilt('gut'), true); assert.equal(await gilt('gut'), true); assert.equal(gefragt, 1);
  assert.equal(await gilt('falsch'), false); assert.equal(await gilt('falsch'), false); assert.equal(gefragt, 3);
  zeit = 60_001; assert.equal(await gilt('gut'), true); assert.equal(gefragt, 4);
});
test('die Tür verrät nichts und lädt nichts von fremden Adressen', () => assert.doesNotMatch(TUER, /https?:\/\//));
