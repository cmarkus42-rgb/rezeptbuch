// Rezepte als schema.org/Recipe: lesen andere Rezept-Apps und unser eigener Import.
import type { Recipe } from '../pocketbase';
import type { Naehrwerte } from './naehrwerte';
import { tagName } from './tags';

export function alsJsonLd(r: Recipe, bild: string, n: Naehrwerte | null = null) {
  return {
    '@context': 'https://schema.org', '@type': 'Recipe', name: r.titel, inLanguage: 'de',
    recipeIngredient: (r.zutaten ?? []).map((z) => [z.menge, z.einheit, z.zutat].filter(Boolean).join(' ')),
    recipeInstructions: (r.schritte ?? []).map((text) => ({ '@type': 'HowToStep', text })),
    ...(r.tags?.length && { keywords: r.tags.map(tagName).join(', '), tags: r.tags }),
    ...(r.portionen && { recipeYield: String(r.portionen) }),
    ...((r.kalorien || n) && { nutrition: { '@type': 'NutritionInformation', calories: `${r.kalorien || Math.round(n!.je.kcal)} kcal`, ...(n && { proteinContent: `${Math.round(n.je.eiweiss)} g`, fatContent: `${Math.round(n.je.fett)} g`, carbohydrateContent: `${Math.round(n.je.kohlenhydrate)} g` }) } }),
    ...(r.quell_url && { url: r.quell_url }), ...(bild && { image: bild }),
  };
}
