// Fassungen und Papierkorb. Geschrieben werden die Fassungen in der Datenbank (store/pb_hooks), hier nur gelesen.
import { pb } from '../pocketbase';
import type { Recipe } from '../pocketbase';

type Inhalt = Pick<Recipe, 'titel' | 'zutaten' | 'schritte' | 'tags' | 'kalorien' | 'portionen' | 'bild' | 'kapitel'>;
export interface Fassung { id: string; daten: Inhalt; bild: string; von: string; created: string; updated: string; expand?: { von?: { name: string; benutzername: string } } }

/** Schickt mit, welchen Stand man geöffnet hatte. Hat inzwischen jemand gespeichert, antwortet die Datenbank mit 409. */
export const mitStand = (updated: string) => ({ headers: { 'X-Stand': updated || 'leer' } });
export const ueberholt = (e: unknown) => (e as { status?: number }).status === 409;

export const fassungen = (rezept: string) =>
  pb.collection('versionen').getFullList<Fassung>({ filter: pb.filter('rezept = {:rezept}', { rezept }), sort: '-created', expand: 'von', requestKey: null });
export async function letzteFassung(rezept: string): Promise<Fassung | null> {
  return (await pb.collection('versionen').getList<Fassung>(1, 1, { filter: pb.filter('rezept = {:rezept}', { rezept }), sort: '-created', expand: 'von', requestKey: null })).items[0] ?? null;
}
export const werWar = (f: Fassung) => f.expand?.von?.name || f.expand?.von?.benutzername || (f.von ? 'jemand ohne Namen' : '');
export const wann = (d: string) => new Date(d.replace(' ', 'T')).toLocaleString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const FELDER: [keyof Inhalt, string][] = [['titel', 'Titel'], ['zutaten', 'Zutaten'], ['schritte', 'Zubereitung'], ['portionen', 'Portionen'], ['kalorien', 'Kalorien'], ['tags', 'Tags'], ['bild', 'Bild'], ['kapitel', 'Kapitel']];
/** Was sich von einer Fassung zur nächsten geändert hat, etwa „Zutaten, Tags“. */
export const geaendert = (neu: Inhalt, alt: Inhalt | undefined): string =>
  alt ? FELDER.filter(([k]) => JSON.stringify(neu[k] || null) !== JSON.stringify(alt[k] || null)).map(([, n]) => n).join(', ') : '';

/** Macht eine frühere Fassung wieder zur gültigen. Die jetzige bleibt in der Liste. */
export async function holeZurueck(f: Fassung, rezept: Recipe) {
  const form = new FormData();
  form.append('titel', f.daten.titel);
  for (const k of ['zutaten', 'schritte', 'tags'] as const) form.append(k, JSON.stringify(f.daten[k] ?? []));
  for (const k of ['portionen', 'kalorien'] as const) form.append(k, String(f.daten[k] || ''));
  if (f.daten.kapitel !== undefined) form.append('kapitel', f.daten.kapitel || ''); // ältere Fassungen kennen es nicht
  if (f.daten.bild !== rezept.bild) {
    if (f.bild) {
      const r = await fetch(`${pb.baseUrl}/api/files/versionen/${f.id}/${f.bild}`);
      if (!r.ok) throw new Error('Bild fehlt');
      const blob = await r.blob();
      form.append('bild', new File([blob], f.bild, { type: blob.type }));
    } else form.append('bild', '');
  }
  await pb.collection('recipes').update(rezept.id, form, mitStand(rezept.updated));
}

export const imPapierkorb = () => pb.collection('recipes').getFullList<Recipe & { geloescht: string }>({ filter: 'geloescht != ""', sort: '-geloescht', requestKey: null });
export const inPapierkorb = (id: string) => pb.collection('recipes').update(id, { geloescht: new Date().toISOString() });
export const ausPapierkorb = (id: string) => pb.collection('recipes').update(id, { geloescht: '' });
export const endgueltigWeg = (id: string) => pb.collection('recipes').delete(id);
