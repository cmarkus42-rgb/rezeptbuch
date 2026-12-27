import { DIENST, pb } from '../pocketbase';
import type { Ingredient } from '../pocketbase';
import { norm, type Bilder } from './rezept';

/** Einträge des gemeinsamen Bildwörterbuchs für diese Zutaten. Ohne Wörterbuch gelten die Wortregeln. */
export async function ladeBilder(zutaten: Ingredient[]): Promise<Bilder> {
  const texte = [...new Set(zutaten.map((z) => norm(z.zutat)))].filter(Boolean);
  if (!texte.length) return {};
  try {
    // In Stücken: Ein Einkaufszettel hat schnell mehr Zutaten, als in eine Adresse passen
    const stuecke = Array.from({ length: Math.ceil(texte.length / 40) }, (_, i) => texte.slice(i * 40, i * 40 + 40));
    const eintraege = (await Promise.all(stuecke.map((s) => pb.collection('symbole').getFullList<{ zutat: string; bild: string }>({
      filter: s.map((t) => pb.filter('zutat = {:t}', { t })).join(' || '),
      fields: 'zutat,bild',
      requestKey: null,
    })))).flat();
    return Object.fromEntries(eintraege.map((e) => [e.zutat, e.bild || null]));
  } catch {
    return {};
  }
}

/** Lässt das Sprachmodell unbekannte Zutaten zuordnen; das Ergebnis merkt sich das Wörterbuch für alle. */
export async function frageBilder(texte: string[]): Promise<Bilder> {
  const antwort = await fetch(`${DIENST}/api/symbole`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
    body: JSON.stringify({ zutaten: texte.slice(0, 60) }),
    signal: AbortSignal.timeout(60000),
  });
  if (!antwort.ok) throw new Error(`Zuordnung: HTTP ${antwort.status}`);
  return (await antwort.json()).symbole;
}

/** Wünscht ein Bild für diese Zutat. Der Wunsch steht im Bildwörterbuch (Sammlung symbole). */
export async function wuenscheBild(zutat: string): Promise<void> {
  const symbole = pb.collection('symbole'), da = await symbole.getList<{ id: string; wunsch: boolean }>(1, 1, { filter: pb.filter('zutat = {:zutat}', { zutat }), requestKey: null });
  if (!da.items.length) await symbole.create({ zutat, wunsch: true });
  else if (!da.items[0].wunsch) await symbole.update(da.items[0].id, { wunsch: true, gemeldet: false });
}
