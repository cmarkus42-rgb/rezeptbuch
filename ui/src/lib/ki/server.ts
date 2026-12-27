// Verbindung zwischen Webserver und Datenbank für die eigene KI.
import PocketBase from 'pocketbase';

const offen = (import.meta.env.PUBLIC_POCKETBASE_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
/** Öffentliche Adresse des Rezeptbuchs; live liegen Seite und Datenbank unter derselben. */
export const BASIS = (process.env.SEITE_URL || offen).replace(/\/$/, '');
const INTERN = (process.env.POCKETBASE_INTERN || 'http://127.0.0.1:8090').replace(/\/$/, '');

/** Adresse mit Rechnername, für alles, was die Seite verlässt. */
export const voll = (pfad: string) => (pfad.startsWith('/') ? BASIS + pfad : pfad);

export interface Wer { id: string; name: string; token: string }
export const datenbank = (token: string) => { const pb = new PocketBase(INTERN); pb.autoCancellation(false); pb.authStore.save(token, null); return pb; };
export const frage = (weg: 'zusage' | 'token' | 'ausweis', daten: unknown, token = '') =>
  fetch(`${INTERN}/api/ki/${weg}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: token }) }, body: JSON.stringify(daten), signal: AbortSignal.timeout(8000) });

const OHNE_SPEICHER = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };
export const json = (d: unknown, status = 200, kopf: Record<string, string> = {}) => Response.json(d, { status, headers: { ...OHNE_SPEICHER, ...kopf } });

/** Liest den Körper bis zu einer Obergrenze; null, wenn er größer ist. */
export async function koerper(r: Request, hoechstens: number): Promise<string | null> {
  if (Number(r.headers.get('content-length')) > hoechstens) return null;
  const teile: Uint8Array[] = []; let n = 0;
  if (r.body) for await (const t of r.body as unknown as AsyncIterable<Uint8Array>) { if ((n += t.length) > hoechstens) return null; teile.push(t); }
  return Buffer.concat(teile).toString('utf8');
}
