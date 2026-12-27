import assert from 'node:assert/strict';
import { test } from 'node:test';
import { antwort, client, empfaenger, erlaubt, kennung, passtRessource, passtZiel, pruefe, registriere, s256, sauber } from '../src/lib/ki/anmeldung.ts';
import { ALT, antworte, Hinweis, NEU } from '../src/lib/ki/protokoll.ts';
import { mangel } from '../src/lib/ki/schema.ts';

const B = 'https://buch.example', ZIEL = 'https://claude.ai/api/mcp/auth_callback', CH = s256('w'.repeat(50));
test('Zugänge gehen nur an bekannte Dienste und den eigenen Rechner', () => {
  for (const z of [ZIEL, 'https://chatgpt.com/connector/oauth/abc', 'http://localhost:3118/callback', 'http://127.0.0.1/x', 'http://[::1]:9/x']) assert.ok(erlaubt(z), z);
  for (const z of ['https://boese.example/', 'http://claude.ai/x', 'https://claude.ai.boese.example/', 'https://claude.ai@boese.example/', 'https://boese.example/claude.ai', 'https://claude.ai:8443/x', 'javascript:alert(1)', 'https://localhost.boese.example/', 'cursor://x', '', 'https://claude.ai/#x', 'http://localhost.boese.example/']) assert.ok(!erlaubt(z), z);
});
test('Gemini: nur der Pfad für eigene Verbindungen, nicht Googles ganze Weiterleitung', () => {
  const g = 'https://oauth-redirect.googleusercontent.com/r/', gut = `${g}user_bound_custom-mcp-1234567890-buch_example`;
  assert.ok(erlaubt(gut)); assert.equal(empfaenger(gut), 'Google (Gemini)'); assert.equal(empfaenger(ZIEL), 'claude.ai'); assert.equal(empfaenger('http://localhost:7777/oauth/callback'), '');
  for (const z of [g, `${g}boeses-projekt`, `${g}user_bound_custom-mcp-`, `${gut}/../../boeses`, `${gut}/x`, `${gut}?a=1`, `${gut}%2f..`, gut.replace('https', 'http'), gut.replace('.com/', '.com:8443/'), gut.replace('.com/', '.com.boese.example/'), `${gut}\n`]) assert.ok(!erlaubt(z), z);
});
test('Registrieren und Kennung', () => {
  const c = registriere({ client_name: 'Claude <b>\n', redirect_uris: [ZIEL] });
  assert.deepEqual(client(kennung(c)), { name: 'Claude b', ziele: [ZIEL] });
  assert.equal(registriere({ redirect_uris: [ZIEL, 'https://boese.example/'] }), null);
  for (const d of [null, {}, { redirect_uris: [] }, { redirect_uris: 'x' }, { redirect_uris: [1] }]) assert.equal(registriere(d), null);
  assert.equal(client(kennung({ name: 'x', ziele: ['https://boese.example/'] })), null);
  for (const k of ['', null, 'rb1.', 'rb1.%%%', 'abc', `rb1.${'a'.repeat(4000)}`]) assert.equal(client(k), null);
  assert.equal(sauber({}), 'Eine KI');
});
test('Zurück geht es nur an die registrierte Adresse; lokal darf der Port wechseln', () => {
  assert.ok(passtZiel({ name: '', ziele: [ZIEL] }, ZIEL));
  assert.ok(!passtZiel({ name: '', ziele: [ZIEL] }, 'https://claude.ai/anderswo'));
  const lokal = { name: '', ziele: ['http://localhost:1/callback'] };
  assert.ok(passtZiel(lokal, 'http://localhost:2/callback')); assert.ok(!passtZiel(lokal, 'http://localhost:2/anders')); assert.ok(!passtZiel(lokal, 'http://127.0.0.1:2/callback'));
});
test('Anfrage prüfen', () => {
  const p = (x = {}) => new URLSearchParams({ client_id: kennung({ name: 'Claude', ziele: [ZIEL] }), redirect_uri: ZIEL, response_type: 'code', code_challenge: CH, code_challenge_method: 'S256', state: 's&1', resource: `${B}/mcp`, ...x });
  assert.equal(pruefe(p(), B).bitte.state, 's&1');
  assert.deepEqual(pruefe(p({ redirect_uri: 'https://boese.example/' }), B), { fehler: 'invalid_client' }); // nie weiterleiten
  for (const [x, f] of [[{ code_challenge_method: 'plain' }, 'invalid_request'], [{ code_challenge: '' }, 'invalid_request'], [{ response_type: 'token' }, 'unsupported_response_type'], [{ resource: 'https://anders.example/mcp' }, 'invalid_target']]) {
    const u = new URL(pruefe(p(x), B).zurueck);
    assert.deepEqual([u.origin, u.searchParams.get('error'), u.searchParams.get('state'), u.searchParams.get('iss')], ['https://claude.ai', f, 's&1', B]);
  }
  assert.ok(passtRessource(`${B}/`, B) && passtRessource(null, B) && !passtRessource(`${B}.boese.example`, B));
  assert.equal(antwort(`${ZIEL}?a=1`, B, { code: 'x', state: '' }), `${ZIEL}?a=1&code=x&iss=${encodeURIComponent(B)}`);
  assert.equal(s256('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'); // Beispiel aus RFC 7636
});
test('Eingaben gegen das Schema', () => {
  const s = { type: 'object', additionalProperties: false, required: ['a'], properties: { a: { type: 'string', maxLength: 3, pattern: '\\S' }, n: { type: ['number', 'null'], minimum: 1, maximum: 9 }, l: { type: 'array', minItems: 1, maxItems: 2, items: { type: 'string', enum: ['x'] } } } };
  assert.equal(mangel(s, { a: 'ok', n: 2, l: ['x'] }), null); assert.equal(mangel(s, { a: 'ok', n: null }), null);
  for (const w of [null, [], 'x', {}, { a: 1 }, { a: ' ' }, { a: 'lang' }, { a: 'x', n: 0 }, { a: 'x', n: '2' }, { a: 'x', l: [] }, { a: 'x', l: ['y'] }, { a: 'x', l: ['x', 'x', 'x'] }, { a: 'x', b: 1 }, JSON.parse('{"a":"x","__proto__":1}')]) assert.ok(mangel(s, w), JSON.stringify(w));
});

const W = [{ name: 'echo', title: 'Echo', description: 'd', annotations: {}, inputSchema: { type: 'object', properties: { t: { type: 'string' } }, required: ['t'], additionalProperties: false }, tu: async (e, k) => { if (e.t === 'h') throw new Hinweis('so nicht'); if (e.t === 'f') throw new Error('geheim'); return { t: e.t, k }; } }];
const ruf = (n, kopf = {}) => antworte(typeof n === 'string' ? n : JSON.stringify({ jsonrpc: '2.0', id: 1, ...n }), new Headers(kopf), W, 'Anleitung', 7);
test('Protokoll mit initialize', async () => {
  for (const v of ALT) assert.equal((await ruf({ method: 'initialize', params: { protocolVersion: v } })).daten.result.protocolVersion, v);
  assert.equal((await ruf({ method: 'initialize', params: { protocolVersion: '2030-01-01' } })).daten.result.protocolVersion, ALT[0]);
  assert.deepEqual(await antworte('{"jsonrpc":"2.0","method":"notifications/initialized"}', new Headers(), W, '', 0), { status: 202 });
  const l = (await ruf({ method: 'tools/list' }, { 'mcp-protocol-version': ALT[0] })).daten.result;
  assert.deepEqual(Object.keys(l), ['tools']); assert.ok(!('tu' in l.tools[0]));
  assert.deepEqual((await ruf({ method: 'tools/call', params: { name: 'echo', arguments: { t: 'a' } } })).daten.result, { content: [{ type: 'text', text: '{"t":"a","k":7}' }], isError: false });
  assert.equal((await ruf({ method: 'tools/list' }, { 'mcp-protocol-version': '1999-01-01' })).status, 400);
});
test('Fehler: lesbar für die KI, ohne Inneres preiszugeben', async (t) => {
  t.mock.method(console, 'error', () => {});
  const r = async (a) => (await ruf({ method: 'tools/call', params: { name: 'echo', arguments: a } })).daten.result;
  assert.deepEqual([(await r({ t: 'h' })).content[0].text, (await r({ t: 'h' })).isError], ['so nicht', true]);
  assert.ok(!(await r({ t: 'f' })).content[0].text.includes('geheim')); assert.match((await r({})).content[0].text, /„t“ fehlt/);
  assert.equal((await ruf({ method: 'tools/call', params: { name: 'x' } })).daten.error.code, -32602);
  assert.equal((await ruf({ method: 'x' })).daten.error.code, -32601);
  for (const n of ['{', '[]', 'null', '[{"jsonrpc":"2.0"}]', '{"id":1}', '{"jsonrpc":"2.0","id":1,"method":"ping","params":[]}']) assert.equal((await ruf(n)).status, 400, n);
});
test('Protokoll ohne initialize (2026-07-28)', async () => {
  const _meta = { 'io.modelcontextprotocol/protocolVersion': NEU, 'io.modelcontextprotocol/clientCapabilities': {} }, k = (m, n) => ({ 'mcp-protocol-version': NEU, 'mcp-method': m, ...(n && { 'mcp-name': n }) });
  const d = (await ruf({ method: 'server/discover', params: { _meta } }, k('server/discover'))).daten.result;
  assert.equal(d.resultType, 'complete'); assert.ok(d.supportedVersions.includes(NEU) && d.ttlMs && d.cacheScope);
  const l = (await ruf({ method: 'tools/list', params: { _meta } }, k('tools/list'))).daten.result; assert.ok(l.ttlMs && l.cacheScope === 'public' && l.resultType);
  assert.equal((await ruf({ method: 'tools/call', params: { _meta, name: 'echo', arguments: { t: 'a' } } }, k('tools/call', 'echo'))).daten.result.resultType, 'complete');
  const code = async (n, h) => { const a = await ruf(n, h); return [a.status, a.daten.error.code]; };
  assert.deepEqual(await code({ method: 'tools/list', params: { _meta } }, k('tools/call')), [400, -32020]);
  assert.deepEqual(await code({ method: 'tools/call', params: { _meta, name: 'echo' } }, k('tools/call', 'anders')), [400, -32020]);
  assert.deepEqual(await code({ method: 'tools/list', params: { _meta: { ..._meta, 'io.modelcontextprotocol/protocolVersion': '2030-01-01' } } }, k('tools/list')), [400, -32022]);
  assert.deepEqual(await code({ method: 'tools/list' }, k('tools/list')), [400, -32602]);
  assert.deepEqual(await code({ method: 'gibtsnicht', params: { _meta } }, k('gibtsnicht')), [404, -32601]);
});
