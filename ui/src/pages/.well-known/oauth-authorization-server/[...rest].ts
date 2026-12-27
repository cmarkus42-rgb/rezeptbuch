import type { APIRoute } from 'astro';
import { ausgabestelle } from '../../../lib/ki/anmeldung';
import { BASIS, json } from '../../../lib/ki/server';

export const GET: APIRoute = ({ params }) => (!params.rest || params.rest === 'mcp' ? json(ausgabestelle(BASIS), 200, { 'Cache-Control': 'public, max-age=300' }) : new Response(null, { status: 404 }));
