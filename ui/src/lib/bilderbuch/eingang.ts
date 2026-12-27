// Neue Rezepte: Eingaben an den Dienst schicken, Entwürfe speichern.
import { DIENST, pb } from '../pocketbase';
import type { Ingredient } from '../pocketbase';

export interface Entwurf {
  titel: string; zutaten: Ingredient[]; schritte: string[]; tags: string[];
  portionen: number | null; kalorien: number | null; sprache_quelle: string | null;
  quell_url: string | null; quell_typ: 'url' | 'screenshot' | 'paste' | 'manual';
  bild_daten?: string | null; bild_url?: string | null;
}
export interface Antwort { rezepte: Entwurf[]; vorhanden: string | null; ohne_text: number[]; uebersprungen: number }

/** Anfrage an den Dienst; der Fehlertext ist für Menschen geschrieben. */
export async function frage<T>(weg: string, koerper: FormData | object, frist = 600_000): Promise<T> {
  const form = koerper instanceof FormData;
  let antwort: Response;
  try {
    antwort = await fetch(`${DIENST}/api/${weg}`, {
      method: 'POST', body: form ? koerper : JSON.stringify(koerper), signal: AbortSignal.timeout(frist),
      headers: { Authorization: pb.authStore.token, ...(form ? {} : { 'Content-Type': 'application/json' }) },
    });
  } catch {
    throw new Error('Der Dienst ist gerade nicht erreichbar. Bitte noch einmal versuchen.');
  }
  const daten = await antwort.json().catch(() => ({}));
  if (!antwort.ok) throw new Error(typeof daten.detail === 'string' ? daten.detail : 'Das hat nicht geklappt. Bitte noch einmal versuchen.');
  return daten as T;
}

export async function alsDatei(daten: string, name = 'titelbild.jpg'): Promise<File> {
  const blob = await (await fetch(daten)).blob();
  return new File([blob], name, { type: blob.type });
}

export async function speichere(e: Entwurf): Promise<string> {
  const form = new FormData();
  for (const feld of ['zutaten', 'schritte', 'tags'] as const) form.append(feld, JSON.stringify(e[feld] ?? []));
  for (const feld of ['titel', 'portionen', 'kalorien', 'sprache_quelle', 'quell_url', 'quell_typ'] as const) if (e[feld]) form.append(feld, String(e[feld]));
  if (e.bild_daten) form.append('bild', await alsDatei(e.bild_daten));
  return (await pb.collection('recipes').create(form)).id;
}
