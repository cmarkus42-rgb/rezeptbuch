import type { APIRoute } from 'astro';
import { kennung, registriere } from '../../lib/ki/anmeldung';
import { json, koerper } from '../../lib/ki/server';

export const POST: APIRoute = async ({ request }) => {
  let d: unknown; try { d = JSON.parse((await koerper(request, 20_000)) ?? ''); } catch { return json({ error: 'invalid_client_metadata' }, 400); }
  const c = registriere(d);
  if (!c || kennung(c).length > 3000) {
    // Ändert ein Dienst seine Adresse, steht es hier; der Rest des Pfads kann eine Kontonummer tragen und bleibt weg
    const r = (d as { redirect_uris?: unknown } | null)?.redirect_uris;
    console.warn('KI abgewiesen:', JSON.stringify((Array.isArray(r) ? r : []).slice(0, 5).map((z) => { try { const u = new URL(String(z)); return (u.origin + u.pathname.slice(0, 25)).slice(0, 120); } catch { return '?'; } })));
    return json({ error: 'invalid_redirect_uri', error_description: 'Erlaubt sind Claude, ChatGPT, Gemini und Programme auf dem eigenen Rechner.' }, 400);
  }
  return json({ client_id: kennung(c), client_id_issued_at: Math.floor(Date.now() / 1000), client_name: c.name, redirect_uris: c.ziele, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: 'rezeptbuch offline_access' }, 201);
};
