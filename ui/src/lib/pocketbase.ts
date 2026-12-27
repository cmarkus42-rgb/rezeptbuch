import PocketBase from 'pocketbase';

// Seite, Datenbank (/api) und Dienst (/ext) liegen unter einer Adresse; welche, steht erst beim Start fest.
// PUBLIC_… beim Bauen gesetzt: getrennte Adressen.
const FEST: string | undefined = import.meta.env.PUBLIC_POCKETBASE_URL || (import.meta.env.DEV ? 'http://127.0.0.1:8090' : undefined);
export const DIENST: string = import.meta.env.PUBLIC_EXT_URL || (import.meta.env.DEV ? 'http://localhost:8042' : '/ext');

export const pb = new PocketBase(
  import.meta.env.SSR ? process.env.POCKETBASE_INTERN || FEST || 'http://127.0.0.1:8090' : FEST || location.origin
);
/** Anmeldung für Anfragen an die eigene Seite; leer, wenn niemand angemeldet ist. */
export const ausweis = (): Record<string, string> => (pb.authStore.token ? { Authorization: pb.authStore.token } : {});

export interface Ingredient {
  menge: string | null;
  einheit: string | null;
  zutat: string;
  rohtext: string;
}

/** Nur bei Grundrezepten der Kochschule gefüllt. */
interface Kochschule { kapitel?: string; lehre?: import('./bilderbuch/schule').Lehre | null }

export interface Recipe extends Kochschule {
  id: string;
  collectionId: string;
  collectionName: string;
  created: string;
  updated: string;
  titel: string;
  bild: string;
  zutaten: Ingredient[];
  schritte: string[];
  tags: string[];
  quell_url: string | null;
  quell_typ: 'url' | 'screenshot' | 'paste' | 'manual';
  kalorien: number | null;
  sprache_quelle: string | null;
  portionen: number | null;
}

export function getImageUrl(
  recipe: Recipe,
  thumb: '400x300' | '800x600' | null = '400x300'
): string {
  if (!recipe.bild) return '';
  const url = `${FEST ?? ''}/api/files/${recipe.collectionName}/${recipe.id}/${recipe.bild}`;
  return thumb ? `${url}?thumb=${thumb}` : url;
}
