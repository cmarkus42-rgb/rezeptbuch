import { pb } from './pocketbase';
import type { Recipe } from './pocketbase';

export interface Menue {
  id: string;
  titel: string;
  personen: number;
  gaenge: { gang: string; rezept: string }[];
  notizen: string;
}

export interface Gang {
  gang: string;
  rezept: Recipe | null; // null: Rezept wurde gelöscht
}

export async function ladeGaenge(menue: Menue): Promise<Gang[]> {
  const ids = [...new Set((menue.gaenge ?? []).map(g => g.rezept))].filter(id => /^[a-z0-9]+$/i.test(id));
  const rezepte = ids.length
    ? await pb.collection('recipes').getFullList<Recipe>({
        filter: ids.map(id => `id = "${id}"`).join(' || '),
        requestKey: null,
      })
    : [];
  const nachId = new Map(rezepte.map(r => [r.id, r]));
  return (menue.gaenge ?? []).map(g => ({ gang: g.gang, rezept: nachId.get(g.rezept) ?? null }));
}
