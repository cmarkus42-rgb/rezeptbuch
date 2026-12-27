// OAuth für die eigene KI, soweit ohne Netz und Datenbank: Wer darf wohin zurück? Einzeln testbar.
import { createHash } from 'node:crypto';

export const BEREICHE = ['rezeptbuch', 'offline_access'];
export interface Client { name: string; ziele: string[] }

/** Nur bekannte KI-Dienste und Programme auf dem eigenen Rechner bekommen einen Zugang zugeschickt, keine beliebige Adresse. */
const DIENSTE = ['claude.ai', 'claude.com', 'chatgpt.com'];
/** Über diese Weiterleitung läuft bei Google jedes Projekt. Frei ist nur der Pfad, den die Gemini-App für eigene Verbindungen je Konto vergibt. */
const GEMINI = /^https:\/\/oauth-redirect\.googleusercontent\.com\/r\/user_bound_custom-mcp-[\w.-]+$/;
const EIGENER_RECHNER = ['localhost', '127.0.0.1', '[::1]'];
export function erlaubt(ziel: string): boolean {
  if (ziel.length > 500 || !URL.canParse(ziel)) return false;
  const u = new URL(ziel);
  if (u.username || u.password || u.hash) return false;
  return GEMINI.test(ziel) || (u.protocol === 'https:' && !u.port && DIENSTE.includes(u.hostname)) || (u.protocol === 'http:' && EIGENER_RECHNER.includes(u.hostname));
}
export const aufEigenemRechner = (ziel: string) => EIGENER_RECHNER.includes(new URL(ziel).hostname);
/** Wem der Zugang zugeschickt wird, in Worten für die Zustimmungsseite; leer: ein Programm auf diesem Gerät. */
export const empfaenger = (ziel: string) => (aufEigenemRechner(ziel) ? '' : GEMINI.test(ziel) ? 'Google (Gemini)' : new URL(ziel).hostname);

/** Die Kennung trägt die Anmeldedaten selbst: Registrieren darf jeder, also gibt es nichts zu speichern oder zu unterschreiben. */
export const kennung = (c: Client) => `rb1.${Buffer.from(JSON.stringify([c.name, c.ziele])).toString('base64url')}`;
export function client(id: string | null | undefined): Client | null {
  if (!id?.startsWith('rb1.') || id.length > 3000) return null;
  try {
    const [name, ziele] = JSON.parse(Buffer.from(id.slice(4), 'base64url').toString());
    return typeof name === 'string' && Array.isArray(ziele) && ziele.length && ziele.every((z) => typeof z === 'string' && erlaubt(z)) ? { name: sauber(name), ziele } : null;
  } catch { return null; }
}
/** Der Name kommt von außen und steht auf der Zustimmungsseite. */
export const sauber = (name: unknown) => (typeof name === 'string' ? name.replace(/[^\p{L}\p{N} ._()-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40) : '') || 'Eine KI';

export function registriere(d: unknown): Client | null {
  const { client_name, redirect_uris: r } = (d ?? {}) as { client_name?: unknown; redirect_uris?: unknown };
  if (!Array.isArray(r) || !r.length || r.length > 5 || !r.every((z) => typeof z === 'string' && erlaubt(z))) return null;
  return { name: sauber(client_name), ziele: r };
}
/** Genau die registrierte Adresse; auf dem eigenen Rechner darf der Port wechseln (RFC 8252). */
export function passtZiel(c: Client, ziel: string | null | undefined): ziel is string {
  if (!ziel || !erlaubt(ziel)) return false;
  const ohnePort = (z: string) => { const u = new URL(z); u.port = ''; return u.href; };
  return c.ziele.some((z) => z === ziel || (aufEigenemRechner(z) && ohnePort(z) === ohnePort(ziel)));
}
export const s256 = (wort: string) => createHash('sha256').update(wort).digest('base64url');

export interface Bitte { client_id: string; redirect_uri: string; code_challenge: string; state: string }
/** Prüft die Anfrage einer KI. Ohne `zurueck` ist das Ziel nicht vertrauenswürdig: Fehler nur anzeigen, nie weiterleiten. */
export function pruefe(p: URLSearchParams, basis: string): { bitte: Bitte; client: Client } | { fehler: string; zurueck?: string } {
  const c = client(p.get('client_id')), ziel = p.get('redirect_uri') ?? (c?.ziele.length === 1 ? c.ziele[0] : null);
  if (!c || !passtZiel(c, ziel)) return { fehler: 'invalid_client' };
  const state = p.get('state') ?? '', challenge = p.get('code_challenge') ?? '';
  const ab = (fehler: string) => ({ fehler, zurueck: antwort(ziel, basis, { error: fehler, state }) });
  if (state.length > 2000) return { fehler: 'invalid_request' };
  if (p.get('response_type') !== 'code') return ab('unsupported_response_type');
  if (p.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return ab('invalid_request');
  if (!passtRessource(p.get('resource'), basis)) return ab('invalid_target');
  return { client: c, bitte: { client_id: p.get('client_id')!, redirect_uri: ziel, code_challenge: challenge, state } };
}
export const passtRessource = (r: string | null | undefined, basis: string) => !r || [basis, `${basis}/mcp`].includes(r.replace(/\/$/, ''));
export function antwort(ziel: string, basis: string, felder: Record<string, string>): string {
  const u = new URL(ziel);
  for (const [k, v] of Object.entries({ ...felder, iss: basis })) if (v) u.searchParams.set(k, v);
  return u.href;
}
export const beschreibung = (basis: string) => ({ resource: `${basis}/mcp`, authorization_servers: [basis], scopes_supported: ['rezeptbuch'], bearer_methods_supported: ['header'], resource_name: 'Rezeptbuch' });
export const ausgabestelle = (basis: string) => ({
  issuer: basis, authorization_endpoint: `${basis}/oauth/verbinden`, token_endpoint: `${basis}/oauth/token`, registration_endpoint: `${basis}/oauth/registrieren`,
  response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], token_endpoint_auth_methods_supported: ['none'],
  code_challenge_methods_supported: ['S256'], scopes_supported: BEREICHE, authorization_response_iss_parameter_supported: true,
});
