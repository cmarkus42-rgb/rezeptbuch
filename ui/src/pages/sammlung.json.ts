import type { APIRoute } from 'astro';
import { suche } from '../lib/bilderbuch/sammlung';

export const GET: APIRoute = async ({ url }) => Response.json(await suche(url.searchParams), { headers: { 'Cache-Control': 'no-store' } });
