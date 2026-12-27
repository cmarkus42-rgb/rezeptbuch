import type { APIRoute } from 'astro';

/** Ein Buch nur für den Kreis gehört in keine Suchmaschine. */
export const GET: APIRoute = () => new Response(`User-agent: *\n${process.env.LESEN === 'konto' ? 'Disallow: /' : 'Allow: /'}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
