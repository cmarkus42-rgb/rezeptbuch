// Das ganze Buch zum Mitnehmen: JSON-LD, das andere Rezept-Apps und „Neues Rezept“ einlesen können.
import type { APIRoute } from 'astro';
import { alsJsonLd } from '../lib/bilderbuch/jsonld';
import { voll } from '../lib/ki/server';
import { getImageUrl, pb, type Recipe } from '../lib/pocketbase';

export const GET: APIRoute = async () => {
  try {
    const alle = await pb.collection('recipes').getFullList<Recipe>({ sort: 'titel', requestKey: null });
    return new Response(JSON.stringify(alle.map((r) => alsJsonLd(r, voll(getImageUrl(r, null)))), null, 1), {
      headers: { 'Content-Type': 'application/ld+json; charset=utf-8', 'Content-Disposition': `attachment; filename="rezeptbuch-${new Date().toISOString().slice(0, 10)}.json"` },
    });
  } catch {
    return new Response('Die Sammlung ist gerade nicht erreichbar.', { status: 503 });
  }
};
