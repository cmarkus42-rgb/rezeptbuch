// Warenkunde aus dem gegengelesenen Katalog (store/warenkunde.json). Was dort fehlt, geht als fertige Frage an eine KI oder Google.
import { pb } from '../pocketbase';
import { TEILE, thema } from './rechercheText';

export interface Aussage { art: string; text: string; zitat: string; quelle: number }
export interface Quelle { nr: number; titel: string; url: string }
export interface Eintrag { aussagen?: Aussage[]; quellen?: Quelle[]; gelesen?: number; von?: 'katalog' }

export async function finde(name: string): Promise<Eintrag | null> {
  const l = await pb.collection('recherchen').getList<{ ergebnis: Eintrag | null }>(1, 1, { filter: pb.filter("art = 'zutat' && thema = {:t}", { t: thema(name) }), skipTotal: true, requestKey: null });
  const e = l.items[0]?.ergebnis;
  return e?.von === 'katalog' ? e : null;
}

/** Aussagen nach Teilen geordnet, nur mit Quellen, die sich gefahrlos verlinken lassen. */
export function geordnet(e: Eintrag | null): { name: string; aussagen: (Aussage & { von: Quelle })[] }[] {
  const quellen = new Map((e?.quellen ?? []).filter((q) => /^https:\/\//.test(q.url)).map((q) => [q.nr, q]));
  const alle = (e?.aussagen ?? []).flatMap((a) => { const von = quellen.get(a.quelle); return von ? [{ ...a, von }] : []; });
  return TEILE.map(([k, name]) => ({ name, aussagen: alle.filter((a) => a.art === k) })).filter((t) => t.aussagen.length);
}
export const seite = (q: Quelle) => new URL(q.url).hostname.replace(/^www\./, '');
