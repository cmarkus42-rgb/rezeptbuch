import { defineMiddleware } from 'astro:middleware';
import { frei, pruefer, TUER } from './lib/tuer';

const NUR_KONTO = process.env.LESEN === 'konto';
const DATENBANK = (process.env.POCKETBASE_INTERN || 'http://127.0.0.1:8090').replace(/\/$/, '');
const gilt = pruefer(async (token) => (await fetch(`${DATENBANK}/api/collections/users/auth-refresh`, { method: 'POST', headers: { Authorization: token }, signal: AbortSignal.timeout(8000) })).ok);
const ZU = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', Vary: 'Authorization' };

export const onRequest = defineMiddleware(async ({ request, url }, next) => {
  if (!NUR_KONTO || frei(url.pathname)) return next();
  let drin = false;
  try { drin = await gilt(request.headers.get('authorization')); } catch { return new Response('Das Rezeptbuch ist gerade nicht erreichbar.', { status: 503, headers: ZU }); }
  if (!drin) {
    const seite = request.method === 'GET' && !request.headers.has('authorization') && !url.pathname.endsWith('.json');
    return seite ? new Response(TUER, { headers: { ...ZU, 'Content-Type': 'text/html; charset=utf-8' } }) : new Response('Bitte anmelden.', { status: 401, headers: ZU });
  }
  const antwort = await next();
  for (const [k, v] of Object.entries(ZU)) antwort.headers.set(k, v);
  return antwort;
});
