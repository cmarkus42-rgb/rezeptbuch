// Eigene KI: MCP-Adresse des Rezeptbuchs. Jede Anfrage braucht einen Zugang aus /oauth/token.
import type { APIRoute } from 'astro';
import { antworte } from '../lib/ki/protokoll';
import { BASIS, datenbank, frage, json, koerper, type Wer } from '../lib/ki/server';
import { ANLEITUNG, WERKZEUGE } from '../lib/ki/werkzeuge';

export const POST: APIRoute = async ({ request }) => {
  const zugang = request.headers.get('authorization')?.match(/^Bearer (\S{1,200})$/i)?.[1];
  let a: Response | null = null;
  if (zugang) try { a = await frage('ausweis', { zugang }); } catch { return json({ error: 'temporarily_unavailable' }, 503); }
  if (a && a.status !== 200 && a.status !== 401) return json({ error: 'temporarily_unavailable' }, 503);
  if (!a?.ok) return json({ error: zugang ? 'invalid_token' : 'unauthorized' }, 401, { 'WWW-Authenticate': `Bearer ${zugang ? 'error="invalid_token", ' : ''}resource_metadata="${BASIS}/.well-known/oauth-protected-resource/mcp", scope="rezeptbuch"` });
  const wer: Wer = await a.json(), text = await koerper(request, 300_000);
  if (text === null) return json({ error: 'request_too_large' }, 413);
  const r = await antworte(text, request.headers, WERKZEUGE, ANLEITUNG, { pb: datenbank(wer.token), ich: wer.id, basis: BASIS });
  return r.daten === undefined ? new Response(null, { status: r.status }) : json(r.daten, r.status);
};
/** Wer die Adresse im Browser öffnet, bekommt die Anleitung; Programme erfahren, dass es keinen Datenstrom gibt. */
export const ALL: APIRoute = ({ request }) => (request.method === 'GET' && request.headers.get('accept')?.includes('text/html')
  ? new Response(null, { status: 302, headers: { Location: '/ich#ki' } })
  : new Response(null, { status: 405, headers: { Allow: 'POST' } }));
