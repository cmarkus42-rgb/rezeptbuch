// Einkaufszettel: Zutaten vieler Rezepte zusammenfassen und nach Regal ordnen. Ohne DOM und Datenbank.
import type { Ingredient } from '../pocketbase';
import { bildVon, kurz, lies, menge, type Bilder } from './rezept.ts';
import { regalVon } from './zeichnungen.js';

export interface Posten { id: string; zutat: string; menge: string; einheit: string; quelle: string; herkunft: string; erledigt: boolean }
export interface Zeile { key: string; name: string; bild: string; menge: string; ids: string[]; erledigt: boolean; herkunft: string[] }
export interface Regal { icon: string; name: string; zeilen: Zeile[] }

// Reihenfolge wie im Laden; was im Zeichensatz schon ein Regal hat, geht vor
const REGALE: [string, string, RegExp][] = [
  ['karotte', 'Gemüse, Obst, Kräuter', /^(moehre|pastinake|petersilwurzel|rosenkohl|apfel|birne|zwiebel|schalotte|knoblauch|pilz|zitrone|orange|thymian|rosmarin|tomate|gurke|zucchini|aubergine|paprika|brokkoli|blumenkohl|kohl|rotkohl|wirsing|salat|blattgruen|lauch|sellerie|staudensellerie|kartoffel|suesskartoffel|kuerbis|rotebete|radieschen|fenchel|spargel|erbsen|bohnen|ingwer|chili|avocado|kohlrabi|gemuese|banane|limette|erdbeere|himbeere|brombeere|heidelbeere|cranberry|kirsche|pflaume|pfirsich|traube|ananas|mango|melone|rhabarber|granatapfel|kiwi|obst|petersilie|basilikum|minze|schnittlauch|dill|salbei)$/],
  ['fleisch', 'Fleisch und Fisch', /^(ente|huhn|brisket|schinken|hack|steak|schwein|keule|wurst|salami|fisch|lachs|garnele|muschel)$/],
  ['kuehl', 'Kühlregal', /^(butter|milch|kaese|creme|joghurt|ei|mozzarella|feta|tofu|becher|teig)$/],
  ['vorrat', 'Vorrat und Getränke', /^(?!(gewuerz|kurkuma|kuemmel|kraeuter|lorbeer|nelke|muskat|salz|pfeffer|zimt|vanille|sternanis)$)/],
  ['gewuerz', 'Gewürze', /./],
];
const EINHEIT = /^(?:g|kg|ml|cl|dl|l|liter|gramm|el|tl|prisen?|bund|dosen?|packung(?:en)?|päckchen|pck|flaschen?|gläser|glas|becher|zehen?|stangen?|scheiben?|stück|kisten?|tüten?)$/i;

/** „2 l Milch, Eier und Brot“ → drei Posten. */
export function ausText(text: string): Pick<Posten, 'zutat' | 'menge' | 'einheit'>[] {
  return text.replace(/(\d),(\d)/g, '$1.$2').split(/[\n,;]+|\s+und\s+/).map((t) => t.trim().replace(/[.!]$/, '')).filter(Boolean).map((t) => {
    const w = t.split(/\s+/);
    if (/^\d+(?:kg|g|ml|l)$/i.test(w[0])) w.splice(0, 1, ...w[0].match(/^(\d+)(\D+)$/)!.slice(1));
    if (w.length < 2 || !lies(w[0])) return { zutat: t, menge: '', einheit: '' };
    const einheit = w.length > 2 && EINHEIT.test(w[1]) ? w[1] : '';
    return { zutat: w.slice(einheit ? 2 : 1).join(' '), menge: w[0], einheit };
  });
}

/** Menge mal Faktor; Unlesbares („etwas“) bleibt. */
export const mal = (menge: string | null | undefined, faktor: number) => lies(menge)?.map((n) => String(+(n * faktor).toFixed(3))).join('-') ?? menge ?? '';

/** Zutaten eines Rezepts, auf die Personenzahl umgerechnet. */
export const fuerPersonen = (zutaten: Ingredient[], faktor: number) => zutaten.filter((z) => z.zutat?.trim()).map((z) => ({
  zutat: z.zutat, einheit: z.einheit ?? '', menge: mal(z.menge, faktor),
}));

const GRUND: Record<string, [string, number]> = { kg: ['g', 1000], l: ['ml', 1000], liter: ['ml', 1000], gramm: ['g', 1], cl: ['ml', 10], dl: ['ml', 100] };

export function ordne(posten: Posten[], bilder: Bilder): Regal[] {
  const gruppen = new Map<string, { p: Posten[]; summe: number[] | null; einheit: string }>();
  for (const p of posten) {
    const [einheit, mal] = GRUND[p.einheit.toLowerCase()] ?? [p.einheit, 1];
    const n = lies(p.menge)?.map((x) => x * mal) ?? null;
    const key = [kurz(p.zutat).toLowerCase(), einheit.toLowerCase().replace(/n$/, ''), n ? '#' : p.menge].join('|');
    const g = gruppen.get(key);
    if (!g) gruppen.set(key, { p: [p], summe: n, einheit });
    else { g.p.push(p); if (n && g.summe) g.summe = [g.summe[0] + n[0], g.summe[g.summe.length - 1] + n[n.length - 1]]; }
  }
  const regale: Regal[] = REGALE.map(([icon, name]) => ({ icon, name, zeilen: [] }));
  for (const [key, { p, summe, einheit }] of gruppen) {
    const bild = bildVon(p[0].zutat, bilder);
    const wo = /getrocknet/.test(p[0].zutat) ? 4 : REGALE.findIndex(([, name, muster]) => (regalVon[bild] ? name === regalVon[bild] : muster.test(bild)));
    const zahl = summe && (summe[0] === summe[summe.length - 1] ? [summe[0]] : summe).map((n) => String(+n.toFixed(3))).join('-');
    regale[Math.max(0, wo)].zeilen.push({
      key, bild, name: kurz(p[0].zutat), menge: menge(zahl ?? p[0].menge, einheit), ids: p.map((x) => x.id),
      erledigt: p.every((x) => x.erledigt), herkunft: [...new Set(p.map((x) => x.herkunft).filter(Boolean))],
    });
  }
  for (const r of regale) r.zeilen.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return regale.filter((r) => r.zeilen.length);
}
