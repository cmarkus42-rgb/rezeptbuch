// Zustimmung von /oauth/verbinden. Das Konto weist sich mit seiner Anmeldung im Kopf aus; fremde Seiten kommen da nicht heran.
import type { APIRoute } from 'astro';
import { antwort, pruefe } from '../../lib/ki/anmeldung';
import { BASIS, frage, json, koerper } from '../../lib/ki/server';

export const POST: APIRoute = async ({ request }) => {
  const token = request.headers.get('authorization') ?? '', text = await koerper(request, 20_000);
  if (!request.headers.get('content-type')?.startsWith('application/json') || !token || text === null) return json({ error: 'invalid_request' }, 400);
  let anfrage: unknown; try { anfrage = JSON.parse(text).anfrage; } catch { /* unten */ }
  if (typeof anfrage !== 'string') return json({ error: 'invalid_request' }, 400);
  const g = pruefe(new URLSearchParams(anfrage), BASIS);
  if ('fehler' in g) return json({ error: g.fehler }, 400);
  try {
    const a = await frage('zusage', { client: g.bitte.client_id, name: g.client.name, ziel: g.bitte.redirect_uri, challenge: g.bitte.code_challenge }, token);
    if (!a.ok) return json({ error: 'access_denied' }, a.status === 401 || a.status === 403 ? 401 : 503);
    return json({ weiter: antwort(g.bitte.redirect_uri, BASIS, { code: (await a.json()).code, state: g.bitte.state }) });
  } catch { return json({ error: 'temporarily_unavailable' }, 503); }
};
