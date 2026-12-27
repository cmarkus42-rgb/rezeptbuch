// MCP über HTTP, zustandslos und nur mit Werkzeugen. Bedient die Fassungen mit initialize (bis 2025-11-25) und die ohne (2026-07-28).
import { mangel, type Schema } from './schema.ts';

export interface Werkzeug<K> { name: string; title: string; description: string; inputSchema: Schema; annotations: Record<string, boolean>; tu: (ein: any, k: K) => Promise<unknown> }
/** Fehler, den die KI lesen und beheben kann. */
export class Hinweis extends Error {}

export const NEU = '2026-07-28', ALT = ['2025-11-25', '2025-06-18', '2025-03-26'];
const META = 'io.modelcontextprotocol/', SERVER = { name: 'rezeptbuch', title: 'Rezeptbuch', version: '1.1.0' };
const STUNDE = 3600_000;
export interface Antwort { status: number; daten?: unknown }

export async function antworte<K>(text: string, kopf: Headers, werkzeuge: Werkzeug<K>[], anleitung: string, kontext: K): Promise<Antwort> {
  let id: unknown = null;
  const fehler = (status: number, code: number, message: string, data?: unknown): Antwort => ({ status, daten: { jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } } });
  let n: any;
  try { n = JSON.parse(text); } catch { return fehler(400, -32700, 'Kein gültiges JSON'); }
  if (!n || typeof n !== 'object' || Array.isArray(n) || n.jsonrpc !== '2.0') return fehler(400, -32600, 'Keine einzelne JSON-RPC-Nachricht');
  if (typeof n.method !== 'string') return 'result' in n || 'error' in n ? { status: 202 } : fehler(400, -32600, 'method fehlt');
  if (n.id === undefined || n.id === null) return { status: 202 }; // Benachrichtigung
  if (typeof n.id !== 'string' && typeof n.id !== 'number') return fehler(400, -32600, 'id muss Text oder Zahl sein');
  id = n.id;
  const p = n.params ?? {}, imKopf = kopf.get('mcp-protocol-version');
  if (typeof p !== 'object' || Array.isArray(p)) return fehler(400, -32602, 'params muss ein Objekt sein');
  const fassung = p._meta?.[`${META}protocolVersion`], neu = fassung !== undefined || imKopf === NEU || n.method === 'server/discover';
  const gut = (r: object): Antwort => ({ status: 200, daten: { jsonrpc: '2.0', id, result: neu ? { resultType: 'complete', ...r, _meta: { [`${META}serverInfo`]: SERVER } } : r } });

  if (neu) {
    if (fassung !== undefined && fassung !== NEU) return fehler(400, -32022, 'Unsupported protocol version', { supported: [NEU, ...ALT], requested: fassung });
    if (fassung === undefined || typeof p._meta[`${META}clientCapabilities`] !== 'object') return fehler(400, -32602, 'In _meta fehlen protocolVersion oder clientCapabilities');
    if (imKopf !== NEU || kopf.get('mcp-method') !== n.method || (n.method === 'tools/call' && kopf.get('mcp-name') !== p.name)) return fehler(400, -32020, 'Header und Nachricht passen nicht zusammen');
  } else if (n.method !== 'initialize' && imKopf && !ALT.includes(imKopf)) return fehler(400, -32022, 'Unsupported protocol version', { supported: [NEU, ...ALT], requested: imKopf });

  switch (n.method) {
    case 'initialize':
      return gut({ protocolVersion: ALT.includes(p.protocolVersion) ? p.protocolVersion : ALT[0], capabilities: { tools: {} }, serverInfo: SERVER, instructions: anleitung });
    case 'server/discover':
      return gut({ supportedVersions: [NEU, ...ALT], capabilities: { tools: {} }, instructions: anleitung, ttlMs: STUNDE, cacheScope: 'public' });
    case 'ping': return gut({});
    case 'tools/list':
      return gut({ tools: werkzeuge.map(({ tu, ...w }) => w), ...(neu && { ttlMs: STUNDE, cacheScope: 'public' }) });
    case 'tools/call': {
      const w = werkzeuge.find((x) => x.name === p.name);
      if (!w) return fehler(neu ? 400 : 200, -32602, `Unbekanntes Werkzeug: ${String(p.name).slice(0, 60)}`);
      const sage = (t: string, isError: boolean) => gut({ content: [{ type: 'text', text: t }], isError });
      const ein = p.arguments ?? {}, falsch = mangel(w.inputSchema, ein);
      if (falsch) return sage(falsch, true);
      try { return sage(JSON.stringify(await w.tu(ein, kontext)), false); }
      catch (e) {
        if (e instanceof Hinweis) return sage(e.message, true);
        console.error('KI-Werkzeug', w.name, (e as Error)?.message);
        return sage('Das Rezeptbuch konnte das gerade nicht ausführen. Bitte später noch einmal versuchen.', true);
      }
    }
    default: return fehler(neu ? 404 : 200, -32601, `Unbekannte Methode: ${n.method.slice(0, 60)}`);
  }
}
