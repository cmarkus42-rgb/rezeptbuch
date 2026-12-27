import type { APIRoute } from 'astro';
import { client, passtRessource, s256 } from '../../lib/ki/anmeldung';
import { BASIS, frage, json, koerper } from '../../lib/ki/server';

const nein = (error: string, status = 400) => json({ error }, status);
export const POST: APIRoute = async ({ request }) => {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded')) return nein('invalid_request');
  const text = await koerper(request, 20_000);
  if (text === null) return nein('invalid_request');
  const p = new URLSearchParams(text), id = p.get('client_id'), c = client(id), art = p.get('grant_type');
  if (!c) return nein('invalid_client', 401);
  if (!passtRessource(p.get('resource'), BASIS)) return nein('invalid_target');
  let daten: Record<string, string>;
  if (art === 'authorization_code') {
    const code = p.get('code'), wort = p.get('code_verifier') ?? '', ziel = p.get('redirect_uri') ?? (c.ziele.length === 1 ? c.ziele[0] : '');
    if (!code || !/^[A-Za-z0-9._~-]{43,128}$/.test(wort)) return nein('invalid_request');
    daten = { code, client: id!, ziel, challenge: s256(wort) };
  } else if (art === 'refresh_token') {
    const erneuern = p.get('refresh_token');
    if (!erneuern) return nein('invalid_request');
    daten = { erneuern, client: id! };
  } else return nein('unsupported_grant_type');
  let a: Response;
  try { a = await frage('token', daten); } catch { return nein('temporarily_unavailable', 503); }
  if (a.status === 400) return nein('invalid_grant');
  if (!a.ok) return nein('temporarily_unavailable', 503);
  const t = await a.json();
  return json({ access_token: t.zugang, token_type: 'Bearer', expires_in: t.sekunden, refresh_token: t.erneuern, scope: 'rezeptbuch offline_access' });
};
