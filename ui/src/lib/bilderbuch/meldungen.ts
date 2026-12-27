// Briefkasten für Wünsche und Fehler. Der Wächter holt neue Meldungen in den Ordner postfach/ des Projekts.
import { pb } from '../pocketbase';

export type MeldeArt = 'wunsch' | 'fehler';
export interface Meldung { id: string; art: MeldeArt; text: string; stand: '' | 'geplant' | 'erledigt' | 'abgelehnt'; antwort: string; created: string }
export const STAND: Record<Meldung['stand'], string> = { '': 'Angekommen', geplant: 'Geplant', erledigt: 'Erledigt', abgelehnt: 'Machen wir nicht' };

export async function sende(art: MeldeArt, text: string, bilder: File[], seite: string): Promise<void> {
  const f = new FormData();
  f.append('von', pb.authStore.model!.id); f.append('art', art); f.append('text', text.trim());
  if (seite) f.append('seite', seite);
  if (art === 'fehler') f.append('geraet', navigator.userAgent.slice(0, 300));
  for (const b of bilder) f.append('bilder', b, b.name);
  await pb.collection('meldungen').create(f);
}

/** Alle Meldungen, für Konten mit dem Recht „postfach“. */
export interface Eingegangen extends Meldung { wer: string; seite: string; bilder: string[] }
export async function eingang(): Promise<Eingegangen[]> {
  const l = (await pb.collection('meldungen').getList(1, 200, { sort: '-created', expand: 'von', requestKey: null })).items;
  const schein = l.some((m) => m.bilder?.length) ? await pb.files.getToken({ requestKey: null }) : '';
  return l.map((m) => ({ ...(m as unknown as Meldung), wer: m.expand?.von?.name || m.expand?.von?.benutzername || 'Unbekannt', seite: m.seite ?? '', bilder: (m.bilder ?? []).map((b: string) => pb.files.getUrl(m, b, { token: schein })) }));
}
export const antworte = (id: string, stand: Exclude<Meldung['stand'], ''>, antwort: string) => pb.collection('meldungen').update(id, { stand, antwort: antwort.trim() }, { requestKey: null });
export const meine = async () => (await pb.collection('meldungen').getList<Meldung>(1, 50, { filter: pb.filter('von = {:ich}', { ich: pb.authStore.model!.id }), sort: '-created', requestKey: null })).items;
